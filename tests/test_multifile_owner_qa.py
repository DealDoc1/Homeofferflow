"""Fixed two-file owner QA; no live credentials or provider requests."""
import asyncio
import base64
from copy import deepcopy
from hashlib import sha256
import json
import os
from pathlib import Path
import unittest
from unittest.mock import AsyncMock,patch
from lib import multifile_package_signing_qa as qa
from lib.buyer_representation_signing_qa import load_sources,IABS_SHA256
from tests.test_operator_purchase_signing_qa import MODULE,USER,DOCUMENT_ID,SCENARIO,response


def specimen():
    fields=[[{'api_id':'agreement','type':'signature','recipient_id':'1','page':2,'x':20,'y':30,'width':100,'height':24,'required':True}],
            [{'api_id':'notice','type':'signature','recipient_id':'associate','page':6,'x':20,'y':30,'width':100,'height':24,'required':True}]]
    return b'%PDF-fictional-preview',{'test_mode':True,'draft':True,'apply_signing_order':False,'reminders':False,
        'name':qa.DOCUMENT_PREFIX+qa.REVIEWED_SOURCE_COMMIT[:12],'recipients':list(deepcopy(qa.QA_RECIPIENTS)),
        'files':[{'name':'agreement.pdf','file_base64':'JVBERg=='},{'name':'notice.pdf','file_base64':'JVBERg=='}],
        'fields':fields,'metadata':{'qa_revision':qa.QA_REVISION,'release_sha':qa.REVIEWED_SOURCE_COMMIT,'layout_sha256':qa.LAYOUT_SHA256}},[]


class MultifileOwnerCoordinatorTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.packet,self.payload,self.cases=specimen();self.client=AsyncMock();self.client.__aenter__.return_value=self.client
        self.sources=AsyncMock(return_value={});self.build=patch.object(qa,'build',return_value=(self.packet,self.payload,self.cases))
        self.get=AsyncMock(side_effect=[SCENARIO,[]]);self.checkpoint=AsyncMock()
        self.patches=[patch.object(MODULE,'SIGNWELL_ENABLED',True),patch.object(MODULE,'SIGNWELL_API_KEY','PRIVATE_KEY'),
            patch.object(MODULE,'_is_platform_admin',AsyncMock(return_value=True)),patch.object(MODULE,'_get',self.get),
            patch.object(MODULE,'_patch',self.checkpoint),patch.object(MODULE,'_verify_multifile_metadata_rejection',AsyncMock()),patch.object(MODULE,'_buyer_package_qa_sources',self.sources),
            patch.object(MODULE.httpx,'AsyncClient',return_value=self.client),self.build]
        for item in self.patches:item.start();self.addCleanup(item.stop)
        self.client.get.return_value=response(200,{**deepcopy(self.payload),'id':DOCUMENT_ID,'status':'draft'})
        self.client.post.side_effect=[response(201,[{'id':'qa-run'}]),response(201,{'id':DOCUMENT_ID,'test_mode':True,'status':'draft'}),response(200,{'id':DOCUMENT_ID,'test_mode':True,'status':'sent'})]
    async def test_fixed_plan_reserves_before_create_verifies_both_files_and_sends_once(self):
        result=await MODULE._multifile_package_signing_qa(USER,send=True);self.assertEqual(result['phase'],'created')
        calls=self.client.post.call_args_list;self.assertEqual(len(calls),3);self.assertIn('/rest/v1/hof_qa_runs',calls[0].args[0]);self.assertEqual(calls[0].kwargs['json']['release_name'],qa.QA_REVISION)
        payload=calls[1].kwargs['json'];self.assertEqual(payload,self.payload);self.assertEqual(len(payload['files']),2);self.assertEqual(len(payload['fields']),2)
        self.assertEqual(calls[1].kwargs['headers']['X-TestMode-Enabled'],'true');self.assertFalse(calls[1].kwargs['follow_redirects'])
        self.assertTrue(calls[2].args[0].endswith('/'+DOCUMENT_ID+'/send'));self.assertTrue(calls[2].kwargs['json']['test_mode'])
        notes=[json.loads(c.kwargs.get('payload',c.args[2] if len(c.args)>2 else {})['notes']) for c in self.checkpoint.call_args_list]
        self.assertTrue(any(n['phase']=='draft_unverified' and n['document_id']==DOCUMENT_ID for n in notes));self.assertTrue(any(n['phase']=='send_started' for n in notes))
        self.get.side_effect=[SCENARIO,[{'id':'qa-run','notes':json.dumps(notes[-1])}]]
        again=await MODULE._multifile_package_signing_qa(USER,send=True);self.assertEqual(again['document_id'],DOCUMENT_ID);self.assertEqual(self.client.post.await_count,3)
        self.assertNotIn('PRIVATE_KEY',json.dumps(result))
    async def test_wrong_file_readback_retains_identity_without_invitations(self):
        doc=deepcopy(self.client.get.return_value.json());doc['fields'].reverse();self.client.get.return_value=response(200,doc)
        result=await MODULE._multifile_package_signing_qa(USER,send=True);self.assertEqual(result['phase'],'draft_unverified');self.assertEqual(result['document_id'],DOCUMENT_ID);self.assertEqual(self.client.post.await_count,2)
        self.assertFalse(any(json.loads(c.args[2]['notes']).get('phase')=='send_started' for c in self.checkpoint.call_args_list))
    async def test_read_only_not_started_check_does_not_build_or_create(self):
        result=await MODULE._multifile_package_signing_qa(USER);self.assertEqual(result['phase'],'not_started');self.sources.assert_not_awaited();self.client.post.assert_not_awaited()
    async def test_nonowner_or_nonadmin_cannot_read_sources_or_reserve_attempt(self):
        with self.assertRaises(PermissionError):await MODULE._multifile_package_signing_qa({**USER,'email':'other@example.test'},send=True)
        with patch.object(MODULE,'_is_platform_admin',AsyncMock(return_value=False)),self.assertRaises(PermissionError):await MODULE._multifile_package_signing_qa(USER,send=True)
        self.sources.assert_not_awaited();self.client.post.assert_not_awaited()
    async def test_uncertain_create_cannot_send_and_preserves_one_attempt(self):
        self.client.post.side_effect=[response(201,[{'id':'qa-run'}]),TimeoutError('PRIVATE provider body')]
        result=await MODULE._multifile_package_signing_qa(USER,send=True);self.assertEqual(result['phase'],'unconfirmed');self.assertEqual(self.client.post.await_count,2);self.assertNotIn('PRIVATE',json.dumps(result))
        notes=self.checkpoint.call_args_list[-1].args[2]['notes'];self.get.side_effect=[SCENARIO,[{'id':'qa-run','notes':notes}]]
        await MODULE._multifile_package_signing_qa(USER,send=True);self.assertEqual(self.client.post.await_count,2)
    def test_body_controls_cannot_override_test_settings_or_private_source_inputs(self):
        from io import BytesIO
        for extra in [{'test_mode':False},{'recipients':[]},{'files':[]},{'sourceId':'customer'},{'draftId':DOCUMENT_ID}]:
            data={'action':'send_multifile_package_signing_test',**extra};raw=json.dumps(data).encode();h=MODULE.handler.__new__(MODULE.handler);h.path='/api/admin-dashboard';h.headers={'authorization':'Bearer fictional','Content-Length':str(len(raw))};h.rfile=BytesIO(raw);out=[]
            with patch.object(MODULE,'SUPABASE_URL','https://fixture.supabase.test'),patch.object(MODULE,'SUPABASE_SERVICE_ROLE_KEY','fictional'),patch.object(MODULE,'_verified_user',AsyncMock(return_value=USER)),patch.object(MODULE,'_json',side_effect=lambda _,code,value:out.append((code,value))),patch.object(MODULE,'_multifile_package_signing_qa',AsyncMock()) as action:h.do_POST()
            self.assertEqual(out[0][0],400);action.assert_not_awaited()


@unittest.skipUnless(os.environ.get('HOF_BUYER_QA_SOURCE_DIR'),'Private sources not supplied')
class MultifileActualSourceTests(unittest.TestCase):
    def test_pins_exact_actual_api_file_bytes_fields_and_recipients_without_shipping_private_files(self):
        sources=load_sources(Path(os.environ['HOF_BUYER_QA_SOURCE_DIR']),IABS_SHA256)
        packet,payload,cases=qa.build(sources)
        self.assertEqual(sha256(packet).hexdigest(),qa.PACKET_SHA256);self.assertEqual([len(group) for group in payload['fields']],[6,9]);self.assertEqual(len(payload['files']),2)
        self.assertEqual(tuple(sha256(base64.b64decode(f['file_base64'])).hexdigest() for f in payload['files']),qa.FILE_SHA256)
        self.assertTrue(all(isinstance(v,str) for v in payload['metadata'].values()));self.assertEqual(payload['metadata']['layout_sha256'],qa.LAYOUT_SHA256);self.assertNotIn('custom_document_package_id',payload['metadata'])
        self.assertNotIn('checkbox_groups',payload);self.assertFalse(payload['reminders']);self.assertFalse(payload['apply_signing_order']);self.assertTrue(payload['draft']);self.assertTrue(payload['test_mode'])
        self.assertEqual(payload['recipients'],list(qa.QA_RECIPIENTS));self.assertEqual([c['field_count'] for c in cases],[6,9])
        for key in sources:
            wrong={**sources,key:b'%PDF-wrong'}
            with self.subTest(key=key),self.assertRaises(ValueError):qa.build(wrong)
        with patch.object(qa,'LAYOUT_SHA256','0'*64),self.assertRaises(ValueError):qa.build(sources)


class MultifileOwnerControlTests(unittest.TestCase):
    def test_actual_control_actions_and_uncertain_states_never_enable_another_attempt(self):
        import subprocess
        subprocess.run(['node','tests/multifile_owner_control.runtime.cjs'],check=True,capture_output=True,text=True)


class CorrectedMetadataAttemptGateTests(unittest.IsolatedAsyncioTestCase):
    def rejected(self):
        notes={'qa_revision':qa.PREVIOUS_REVISION,'phase':'unconfirmed','test_mode':True,
            'http_status':422,'reviewed_source_commit':qa.REVIEWED_SOURCE_COMMIT,
            'layout_sha256':qa.LAYOUT_SHA256,'create_rejection':{
            'http_status':422,'category':'request_validation','fields':['metadata']}}
        return {'id':qa.PREVIOUS_RUN_ID,'release_name':qa.PREVIOUS_REVISION,
            'executed_by':USER['id'],'notes':json.dumps(notes)}
    async def test_only_exact_no_document_metadata_rejection_permits_corrected_attempt(self):
        row=self.rejected(); original=deepcopy(row)
        with patch.object(MODULE,'_is_platform_admin',AsyncMock(return_value=True)),patch.object(MODULE,'_get',AsyncMock(return_value=[row])):
            await MODULE._verify_multifile_metadata_rejection(USER)
        self.assertEqual(row,original)
    async def test_uncertainty_or_existing_document_never_permits_new_attempt(self):
        for key,value in [('document_id',DOCUMENT_ID),('http_status',500),('phase','started'),
            ('error_type','TimeoutError'),('test_mode',False),('layout_sha256','changed'),
            ('reviewed_source_commit','changed'),('qa_revision','wrong'),
            ('create_rejection',{'http_status':422,'category':'signature_fields','fields':['fields']})]:
            row=self.rejected();notes=json.loads(row['notes']);notes[key]=value;row['notes']=json.dumps(notes)
            with self.subTest(key=key),patch.object(MODULE,'_is_platform_admin',AsyncMock(return_value=True)),patch.object(MODULE,'_get',AsyncMock(return_value=[row])),self.assertRaises(ValueError):
                await MODULE._verify_multifile_metadata_rejection(USER)
        for key,value in [('id','wrong'),('executed_by','other-owner'),('release_name','wrong'),('notes','bad-json')]:
            row=self.rejected();row[key]=value
            with self.subTest(key=key),patch.object(MODULE,'_is_platform_admin',AsyncMock(return_value=True)),patch.object(MODULE,'_get',AsyncMock(return_value=[row])),self.assertRaises(ValueError):
                await MODULE._verify_multifile_metadata_rejection(USER)
    async def test_nonowner_gate_reads_nothing(self):
        with patch.object(MODULE,'_get',AsyncMock()) as get, self.assertRaises(PermissionError):
            await MODULE._verify_multifile_metadata_rejection({**USER,'email':'other@example.test'})
        get.assert_not_awaited()
    async def test_failed_prior_gate_prevents_coordinator_and_source_reads(self):
        with patch.object(MODULE,'_verify_multifile_metadata_rejection',AsyncMock(side_effect=ValueError('held'))),patch.object(MODULE,'_purchase_signing_qa',AsyncMock()) as coordinator,patch.object(MODULE,'_buyer_package_qa_sources',AsyncMock()) as sources,self.assertRaises(ValueError):
            await MODULE._multifile_package_signing_qa(USER,send=True)
        coordinator.assert_not_awaited();sources.assert_not_awaited()
