"""Actual listing handlers/composer and JS projection; all HTTP is intercepted."""
import asyncio
from copy import deepcopy
from io import BytesIO
import json
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch
from tests import test_txr1101_api as sale
from tests import test_txr1102_draft_api as lease
from tests.test_txr1102_preview_api import pdf

api=sale.api

class NativeListingSigningReviewTests(unittest.TestCase):
    setUpClass=classmethod(sale.Txr1101ApiTests.setUpClass.__func__)
    setUp=sale.Txr1101ApiTests.setUp
    post=sale.Txr1101ApiTests.post

    def create(self,code='TXR-1101',role='associate',count=2):
        if code=='TXR-1101':body=sale.payload()
        else:
            self.store.source.update(form_code=code,source_revision='01-05-26')
            body=lease.payload()
            self.stack.enter_context(patch('lib.txr_1102.render_txr_1102',return_value=pdf(11)))
        body['agreementData']['signer_plan']='clients_and_'+role
        body['clientNames']=body['clientNames'][:count]
        if count==1:body['agreementData']['client_email_2']=''
        status,result=self.post(body);self.assertEqual(status,201,result)

    def body(self,**changes):
        return {'action':'review_native_listing_signing','nativeListingSigningReviewVersion':1,
            'agreementId':self.store.record['id'],'expectedAgreementVersion':self.store.record['updated_at'],**changes}

    def review(self,**changes):
        status,value=self.post(self.body(**changes));self.assertEqual(status,200,value);return value

    def assert_read_only(self,before):
        self.assertEqual(self.store.record,before);self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)
        self.assertFalse(any(request.url.host=='www.signwell.com' for request in self.store.requests))
        self.assertFalse(any(request.method in {'PATCH','DELETE'} for request in self.store.requests))

    def test_both_forms_roles_and_signer_counts_match_native_projection_without_writes(self):
        for code in ('TXR-1101','TXR-1102'):
            for role in ('associate','broker'):
                for count in (1,2):
                    with self.subTest(code=code,role=role,count=count):
                        self.store.record=None;self.create(code,role,count);before=deepcopy(self.store.record)
                        result=self.review();self.assertFalse(result['readyForDelivery']);self.assertFalse(result['applySigningOrder']);self.assertEqual(result['recipients'][-1]['id'],role)
                        self.assertEqual(result['packet']['included'][0]['code'],code)
                        agreement=api._native_listing_projection(sale.USER,self.store.record,self.store.record['id'])
                        script=Path(__file__).resolve().parents[1]/'mobile/tests/listing-signing-review-contract.runtime.mjs'
                        child=subprocess.run(['node',str(script)],input=json.dumps({'review':result,'agreement':agreement,'userId':sale.USER['id']}),text=True,capture_output=True,timeout=15)
                        self.assertEqual(child.returncode,0,child.stderr);self.assertEqual(json.loads(child.stdout)['reviewFingerprint'],result['reviewFingerprint'])
                        self.assert_read_only(before)

    def test_confirmed_contacts_and_exact_packet_pdf_are_bound_without_reserving_or_sending(self):
        self.create();before=deepcopy(self.store.record);contacts={'clientEmails':['first@example.test','second@example.test']}
        review=self.review(**contacts);self.assertTrue(review['readyForDelivery'])
        body=self.body(action='preview_native_listing_signing',**contacts,confirmedPacketFingerprint=review['packetFingerprint'],confirmedReviewFingerprint=review['reviewFingerprint'])
        result,headers=asyncio.run(api._native_listing_signing_review(sale.USER,body,include_pdf=True));self.assertTrue(result.startswith(b'%PDF'));self.assertEqual(headers['X-HomeOfferFlow-Review-Fingerprint'],review['reviewFingerprint']);self.assert_read_only(before)

    def test_contacts_change_review_proof_and_stale_pdf_proof_rejects_without_writes(self):
        self.create();first=self.review(clientEmails=['one@example.test','two@example.test']);second=self.review(clientEmails=['changed@example.test','two@example.test'])
        self.assertEqual(first['packetFingerprint'],second['packetFingerprint']);self.assertNotEqual(first['reviewFingerprint'],second['reviewFingerprint'])
        body=self.body(action='preview_native_listing_signing',clientEmails=['changed@example.test','two@example.test'],confirmedPacketFingerprint=first['packetFingerprint'],confirmedReviewFingerprint=first['reviewFingerprint'])
        with self.assertRaisesRegex(ValueError,'contacts changed'):asyncio.run(api._native_listing_signing_review(sale.USER,body,include_pdf=True))
        self.assertEqual(self.store.provider_creates,0)

    def test_pending_iabs_and_other_documents_stay_truthful_in_review(self):
        self.create();self.store.record['agreement_data']['addenda']=['A'];self.store.record['agreement_data']['other_documents']='Separate survey review';before=deepcopy(self.store.record)
        review=self.review();self.assertEqual(review['packet']['pending'][0]['code'],'A');self.assertEqual(review['packet']['otherDocuments'],'Separate survey review');self.assert_read_only(before)

    def test_owner_version_existing_journal_and_foreign_status_cannot_be_bypassed(self):
        self.create();base=deepcopy(self.store.record)
        for change in ('owner','version','provider','journal','foreign','form'):
            self.store.record=deepcopy(base);body=self.body()
            if change=='owner':self.store.record['agent_user_id']='other'
            elif change=='version':body['expectedAgreementVersion']='2026-01-01T00:00:00Z'
            elif change=='provider':self.store.record['signwell_document_id']='retained'
            elif change=='journal':self.store.record['agreement_data']['_hof_signature_delivery']={}
            elif change=='foreign':self.store.record['agreement_data']['foreign_person']='unanswered'
            else:self.store.record['form_code']='TXR-1507'
            with self.subTest(change=change):self.assertIn(self.post(body)[0],(400,403));self.assertEqual(self.store.provider_creates,0)

    def test_strict_protocol_and_contacts_reject_before_provider_and_disable_gates_remain_intact(self):
        self.create()
        for changes in ({'nativeListingSigningReviewVersion':True},{'nativeListingSigningReviewVersion':2},{'clientEmails':[]},{'clientEmails':['same@example.test','same@example.test']},{'brokerSigner':{'name':'Injected','email':'b@example.test'}},{'agent_user_id':'other'},{'expectedAgreementVersion':'2026-12-08T00:00:00Z\r\nInjected: yes'}):
            with self.subTest(changes=changes):self.assertEqual(self.post(self.body(**changes))[0],400)
        with patch.object(api,'TXR_SIGNING_ENABLED',False):self.assertEqual(self.post(self.body())[0],403)
        self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)

    def test_changed_owned_row_during_render_never_confirms_review(self):
        self.create();real=api._render_owned_representation_agreement
        async def changed(*args,**kw):
            result=await real(*args,**kw);self.store.record['agreement_data']['listing_price']='Changed';return result
        with patch.object(api,'_render_owned_representation_agreement',side_effect=changed):self.assertEqual(self.post(self.body())[0],400)
        self.assertEqual(self.store.provider_creates,0)

    def test_legacy_listing_and_representation_allowlists_do_not_change(self):
        self.create();legacy=asyncio.run(api._standalone_signing_recipient_preview(sale.USER,self.store.record['id']));self.assertNotIn('nativeListingSigningReviewVersion',legacy)
        with self.assertRaises(ValueError):asyncio.run(api._standalone_signing_recipient_preview(sale.USER,self.store.record['id'],review_packet=True,expected_version=self.store.record['updated_at']))

    def test_included_saved_iabs_is_information_only_and_keeps_its_original_bytes(self):
        self.create();self.store.record['agreement_data']['addenda']=['A'];self.store.iabs_bytes=pdf(1)
        self.store.iabs={'id':'saved-iabs','user_id':sale.USER['id'],'document_type':'iabs','storage_bucket':'agent-documents','storage_path':sale.USER['id']+'/iabs.pdf','mime_type':'application/pdf','byte_size':len(self.store.iabs_bytes)}
        before=deepcopy(self.store.record);review=self.review();item=review['packet']['included'][-1];self.assertEqual(item['code'],'A');self.assertTrue(item['informationOnly']);self.assertFalse(review['packet']['pending']);self.assertEqual(len(review['recipients']),3);self.assert_read_only(before)

    def test_volatile_pdf_metadata_does_not_invalidate_the_same_legal_packet_proof(self):
        from pypdf import PdfReader,PdfWriter
        self.create();first=self.review();real=api._render_owned_representation_agreement
        async def metadata(*args,**kw):
            raw=await real(*args,**kw);writer=PdfWriter();writer.append(PdfReader(BytesIO(raw)),import_outline=False);writer.add_metadata({'/CreationDate':'D:20261209000000Z'});stream=BytesIO();writer.write(stream);return stream.getvalue()
        with patch.object(api,'_render_owned_representation_agreement',side_effect=metadata):second=self.review()
        self.assertEqual(first['reviewFingerprint'],second['reviewFingerprint'])

    def test_actual_preview_http_route_returns_private_pdf_with_all_review_headers(self):
        from unittest.mock import Mock
        self.create();contacts={'clientEmails':['one@example.test','two@example.test']};review=self.review(**contacts)
        body=self.body(action='preview_native_listing_signing',**contacts,confirmedPacketFingerprint=review['packetFingerprint'],confirmedReviewFingerprint=review['reviewFingerprint'])
        raw=json.dumps(body).encode();handler=api.handler.__new__(api.handler);handler.path='/api/admin-dashboard';handler.headers={'authorization':'Bearer qa-token','Content-Length':str(len(raw))};handler.rfile=BytesIO(raw)
        output=Mock()
        with patch.object(api,'_pdf_response',output),patch.object(api,'_json') as json_response:handler.do_POST()
        json_response.assert_not_called();output.assert_called_once();self.assertTrue(output.call_args.args[1].startswith(b'%PDF'));self.assertEqual(output.call_args.kwargs['review_headers']['X-HomeOfferFlow-Review-Fingerprint'],review['reviewFingerprint'])
        self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)

class NativeLeaseReviewCompositionTests(unittest.TestCase):
    from tests.test_txr1102_preview_api import LeasePreviewTests as _Fixture
    setUp=_Fixture.setUp
    handle=_Fixture.handle
    tearDown=_Fixture.tearDown
    post=sale.Txr1101ApiTests.post

    def test_actual_lease_disclosures_keep_included_pages_and_separate_actions(self):
        for key,value in [('TXR_SIGNING_ENABLED',True),('SIGNWELL_ENABLED',True),('SIGNWELL_API_KEY','fictional-only')]:self.stack.enter_context(patch.object(api,key,value))
        body={'action':'review_native_listing_signing','nativeListingSigningReviewVersion':1,'agreementId':self.store.record['id'],'expectedAgreementVersion':self.store.record['updated_at']}
        before=deepcopy(self.store.record);status,result=self.post(body);self.assertEqual(status,200,result);packet=result['packet'];self.assertEqual([r['code'] for r in packet['included']],['TXR-1102','B','C']);self.assertEqual(packet['pageCount'],13);self.assertIn('Landlord review required',packet['remainingActions']);self.assertTrue(any('Lead pamphlet' in v for v in packet['remainingActions']));self.assertEqual(self.store.record,before);self.assertEqual(self.store.provider_creates,0)
