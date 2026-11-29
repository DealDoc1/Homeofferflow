"""Private lease preview transport boundary; all network traffic is mocked."""
import asyncio
from contextlib import ExitStack
from copy import deepcopy
from hashlib import sha256
from io import BytesIO
import os
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import httpx
from pypdf import PdfReader
from reportlab.pdfgen.canvas import Canvas
from tests import test_txr1102_draft_api as drafts
from lib import lease_disclosures, txr_1102

api = drafts.api
OFFICE = '11111111-1111-4111-8111-111111111111'


def pdf(pages):
    stream=BytesIO();canvas=Canvas(stream,pagesize=(612,792))
    for number in range(pages):
        canvas.drawString(40,740,'Fictional preview boundary fixture '+str(number+1));canvas.showPage()
    canvas.save();return stream.getvalue()


class LeasePreviewTests(unittest.TestCase):
    def setUp(self):
        self.store=drafts.Store()
        self.store.source.update(form_code='TXR-1102',source_revision='01-05-26')
        self.primary=pdf(11);self.related=pdf(1);self.source_bytes={}
        self.sources={}
        for index,(code,spec) in enumerate(lease_disclosures.SOURCES.items(),1):
            self.source_bytes[code]=self.related
            self.sources[code]={'id':f'22222222-2222-4222-8222-{index:012d}',
                'brokerage_id':OFFICE,'form_code':code,'source_revision':spec['revision'],
                'status':'approved','authorization_attested':True,'source_sha256':sha256(self.related).hexdigest(),
                'storage_bucket':'brokerage-form-sources','storage_path':OFFICE+'/'+code+'.pdf'}
        self.stack=ExitStack();self.addCleanup(self.stack.close)
        self.stack.enter_context(patch.object(api,'SUPABASE_URL','https://fixture.supabase.test'))
        self.stack.enter_context(patch.object(api,'SUPABASE_SERVICE_ROLE_KEY','fixture-service-key'))
        self.stack.enter_context(patch.object(api.httpx,'AsyncClient',side_effect=lambda *a,**kw:
            drafts.REAL_CLIENT(*a,transport=httpx.MockTransport(self.handle),**kw)))
        specs={code:{**spec,'sha256':sha256(self.related).hexdigest()} for code,spec in lease_disclosures.SOURCES.items()}
        self.spec_patch=self.stack.enter_context(patch.dict(lease_disclosures.SOURCES,specs))
        self.render=self.stack.enter_context(patch.object(txr_1102,'render_txr_1102',return_value=self.primary))
        self.prepare=self.stack.enter_context(patch.object(lease_disclosures,'prepare_lease_disclosure',
            side_effect=lambda code,source,data:SimpleNamespace(pdf=self.related,fields=[],checkbox_groups=[],
                conditional_rules=[],content_fingerprint=sha256(source).hexdigest(),remaining_actions=('Landlord review required',))))
        self.store.record=asyncio.run(api._create_txr_1102_draft(drafts.USER,drafts.payload(addenda=['B','C'])))

    def handle(self,request):
        if request.url.host=='fixture.supabase.test':
            if request.url.path.endswith('/hof_brokerage_form_sources'):
                code=str(request.url.params.get('form_code','')).removeprefix('eq.')
                if code in self.source_bytes:
                    self.store.requests.append(request)
                    return httpx.Response(200,json=[deepcopy(self.sources[code])] if self.sources.get(code) else [])
            for code in self.source_bytes:
                if request.url.path.endswith('/'+OFFICE+'/'+code+'.pdf'):
                    self.store.requests.append(request)
                    return httpx.Response(200,content=self.source_bytes[code])
        return self.store.handle(request)

    def preview(self,**kwargs):
        return asyncio.run(api._render_representation_draft_preview(drafts.USER,drafts.AGREEMENT_ID,**kwargs))

    def tearDown(self):
        self.assertFalse(any(r.url.host=='www.signwell.com' for r in self.store.requests))

    def test_owned_preview_uses_normalized_saved_answers_and_manifest(self):
        context={};before=deepcopy(self.store.record)
        result=self.preview(fingerprint_context=context)
        self.assertEqual(len(PdfReader(BytesIO(result)).pages),13)
        self.assertEqual(self.store.record,before)
        self.assertEqual([r['code'] for r in context['listing_packet']['included']],['TXR-1102','B','C'])
        self.assertFalse(context['listing_packet']['pending'])
        self.assertNotIn('signing_map_revision',self.render.call_args.args[1])
        self.assertEqual(self.render.call_args.args[2]['name'],'Independent QA Realty')
        self.assertEqual(context['render_revision'],txr_1102.REVISION)
        self.assertFalse(any('hof_brokerage_members' in r.url.path for r in self.store.requests))
        self.assertTrue(all(len(call.args)==3 for call in self.prepare.call_args_list))

    def test_wrong_owner_retired_revision_and_changed_parties_fail_closed(self):
        with self.assertRaises(PermissionError):
            asyncio.run(api._render_representation_draft_preview({**drafts.USER,'id':'other-owner'},drafts.AGREEMENT_ID))
        for field,value in [('source_revision','new'),('status','retired')]:
            old=self.store.source[field];self.store.source[field]=value
            with self.subTest(field=field),self.assertRaises(ValueError):self.preview()
            self.store.source[field]=old
        self.store.record['agreement_data']['client_names']=['Changed party']
        with self.assertRaises(ValueError):self.preview()
        self.render.assert_not_called()

    def test_missing_related_sources_remain_explicitly_pending(self):
        self.sources['TXR-2015']=None;context={}
        self.preview(fingerprint_context=context)
        self.assertEqual([r['code'] for r in context['listing_packet']['pending']],['B'])
        self.assertIn('not available',context['listing_packet']['pending'][0]['reason'])

    def test_unapproved_wrong_hash_and_unsafe_paths_are_not_silently_omitted(self):
        source=self.sources['TXR-2015'];original=deepcopy(source)
        for key,value in [('status','retired'),('authorization_attested',False),('source_sha256','wrong'),
                          ('storage_path',OFFICE+'/../elsewhere.pdf'),('storage_bucket','agent-documents'),
                          ('form_code','TXR-2008'),('source_revision','new')]:
            source.clear();source.update(original);source[key]=value
            with self.subTest(key=key),self.assertRaises(ValueError):self.preview()
        source.clear();source.update(original)
        self.source_bytes['TXR-2015']=b'%PDF-tampered'
        with self.assertRaises(RuntimeError):self.preview()

    def test_own_iabs_is_version_checked_and_missing_iabs_is_pending(self):
        self.store.record['agreement_data']['addenda'].append('A');context={}
        self.preview(fingerprint_context=context)
        self.assertEqual([r['code'] for r in context['listing_packet']['pending']],['A'])
        self.store.iabs_bytes=self.related
        self.store.iabs={'id':'own-iabs','user_id':drafts.USER['id'],'document_type':'iabs',
            'storage_bucket':'agent-documents','storage_path':drafts.USER['id']+'/iabs.pdf',
            'mime_type':'application/pdf','byte_size':len(self.related),'updated_at':'2026-11-28T12:00:00Z'}
        context={};self.preview(fingerprint_context=context)
        self.assertEqual([r['code'] for r in context['listing_packet']['included']],['TXR-1102','A','B','C'])
        self.store.iabs_wrong_row=True;self.store.iabs['user_id']='other-owner'
        with self.assertRaises(ValueError):self.preview()

    @unittest.skipUnless(os.environ.get('HOF_TXR1102_SOURCE') and os.environ.get('HOF_LEASE_DISCLOSURE_SOURCES'),
                         'Reviewed private source opt-in')
    def test_actual_sources_match_reviewed_ordinary_packet_controls(self):
        from lib import lease_listing_signing_qa as qa
        primary=Path(os.environ['HOF_TXR1102_SOURCE']).read_bytes()
        self.store.storage_bytes=primary
        paths={'TXR-2015':'TXR-2015-2025-09-01.pdf','TXR-2008':'TXR-2008-2003-10-14.pdf'}
        for code,name in paths.items():
            raw=(Path(os.environ['HOF_LEASE_DISCLOSURE_SOURCES'])/name).read_bytes()
            self.source_bytes[code]=raw;self.sources[code]['source_sha256']=sha256(raw).hexdigest()
            lease_disclosures.SOURCES[code]['sha256']=sha256(raw).hexdigest()
        answers=qa.answers();self.store.record['client_names']=answers.pop('client_names')
        answers.pop('_for_signing');self.store.record['agreement_data']=answers
        self.render.side_effect=txr_1102_render
        self.prepare.side_effect=lease_disclosure_prepare
        professional={'brokerage':{'legal_name':'QA Review Realty','license_number':'0000000',
            'address':'10 Fictional Office Lane','city_state_zip':'Example City, TX 75001',
            'phone':'214-555-0100','email':'qa-office@example.test'},
            'profile':{'agent_name':'QA Signer B','license_number':'0000001'}}
        context={}
        with patch.object(api,'_representation_professional_context',return_value=professional):
            result=self.preview(for_signing=True,fingerprint_context=context)
        fields=[[{**f,'recipient_id':qa._recipient(f['recipient_id'])} for f in context['listing_packet_fields'][0]]]
        self.assertEqual(qa.layout_fingerprint(result,fields),qa.LAYOUT_SHA256)
        self.assertEqual(len(PdfReader(BytesIO(result)).pages),14)
        expected,_,_=qa.build_packet({'TXR-1102':primary,**self.source_bytes})
        actual_reader,expected_reader=PdfReader(BytesIO(result)),PdfReader(BytesIO(expected))
        self.assertEqual([p.extract_text() for p in actual_reader.pages],[p.extract_text() for p in expected_reader.pages])
        if os.environ.get('HOF_LEASE_PREVIEW_OUTPUT'):
            output=Path(os.environ['HOF_LEASE_PREVIEW_OUTPUT'])
            output.mkdir(parents=True,exist_ok=True,mode=0o700)
            (output/'api-preview.pdf').write_bytes(result)
            (output/'reviewed-recipe.pdf').write_bytes(expected)


# Keep real renderers for the opt-in integration case before patching them.
txr_1102_render=txr_1102.render_txr_1102
lease_disclosure_prepare=lease_disclosures.prepare_lease_disclosure
