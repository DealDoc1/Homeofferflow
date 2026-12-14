"""Native listing identity and owned readback through real handlers, no providers."""
import asyncio
from contextlib import ExitStack
from copy import deepcopy
from io import BytesIO
import json
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch
import uuid
import httpx
from tests.test_txr1101_api import api, Store, USER, SOURCE_ID, payload, REAL_CLIENT, matches
from tests.test_txr_1102 import sample as lease_answers
from lib import standalone_draft_request

REQUEST='dddddddd-dddd-4ddd-8ddd-dddddddddddd'
OTHER='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
ID=str(uuid.uuid5(uuid.NAMESPACE_URL,'homeofferflow:standalone-draft:v1:'+USER['id']+':'+REQUEST))

def native(code='TXR-1101',**changes):
    data=payload() if code=='TXR-1101' else {'formCode':code,'formSourceId':SOURCE_ID,'clientNames':[],'agreementData':lease_answers()}
    if code=='TXR-1102':data['clientNames']=data['agreementData'].pop('client_names')
    data.update(action='create_native_listing_draft',nativeListingDraftVersion=1,requestId=REQUEST,expectedSourceRevision='06-15-26')
    data.update(changes)
    return data

class NativeStore(Store):
    def __init__(self,code='TXR-1101'):
        super().__init__();self.source['form_code']=code;self.inserts=0;self.lost=False;self.race=False;self.bad_insert=False;self.bad_read=False;self.ignore_source=False;self.invalid_json=False
    def handle(self,request):
        path=request.url.path
        if request.method=='GET' and path=='/rest/v1/hof_brokerage_form_sources' and self.ignore_source:
            self.requests.append(request);return httpx.Response(200,json=[deepcopy(self.source)])
        if request.method=='GET' and path=='/rest/v1/hof_standalone_agreements' and self.bad_read:
            self.requests.append(request);return httpx.Response(200,json=None)
        if request.method=='POST' and path=='/rest/v1/hof_standalone_agreements':
            self.requests.append(request);self.inserts+=1;body=json.loads(request.content)
            if self.record:return httpx.Response(409,json={'code':'23505'})
            self.record={**body,'updated_at':'2026-12-08T12:00:00Z'}
            if self.lost:self.lost=False;raise httpx.ReadTimeout('Fictional lost response',request=request)
            if self.race:self.race=False;return httpx.Response(409,json={'code':'23505'})
            if self.invalid_json:return httpx.Response(201,content=b'not-json')
            result=deepcopy(self.record)
            if self.bad_insert:result['client_names']=['Wrong readback party']
            return httpx.Response(201,json=[result])
        return super().handle(request)

class NativeListingDraftApiTests(unittest.TestCase):
    def setUp(self):
        self.store=NativeStore();self.stack=ExitStack();self.addCleanup(self.stack.close)
        self.stack.enter_context(patch.object(api,'SUPABASE_URL','https://fixture.supabase.test'))
        self.stack.enter_context(patch.object(api,'SUPABASE_SERVICE_ROLE_KEY','qa-service-only'))
        transport=httpx.MockTransport(lambda request:self.store.handle(request))
        self.stack.enter_context(patch.object(api.httpx,'AsyncClient',side_effect=lambda *a,**kw:REAL_CLIENT(*a,transport=transport,**kw)))
    def call(self,body=None,agreement_id=ID,token='qa-token'):
        handler=api.handler.__new__(api.handler);handler.path='/api/admin-dashboard' if body is not None else '/api/admin-dashboard?scope=native_listing_draft&agreement_id='+agreement_id
        raw=json.dumps(body).encode() if body is not None else b'';handler.headers={'authorization':'Bearer '+token,'Content-Length':str(len(raw))};handler.rfile=BytesIO(raw);result=[]
        with patch.object(api,'_json',side_effect=lambda _,status,value:result.append((status,value))):
            handler.do_POST() if body is not None else handler.do_GET()
        self.assertEqual(len(result),1);return result[0]
    def test_both_forms_create_once_and_return_sanitized_owned_canonical_answers(self):
        for code in ('TXR-1101','TXR-1102'):
            with self.subTest(code=code):
                self.store=NativeStore(code);status,value=self.call(native(code));self.assertEqual(status,201,value);row=value['agreement']
                self.assertEqual(value['nativeListingDraftVersion'],1);self.assertEqual(row['id'],ID);self.assertEqual(row['userId'],USER['id']);self.assertEqual(row['sourceRevision'],'06-15-26');self.assertEqual(len(row['creationFingerprint']),64)
                self.assertNotIn(standalone_draft_request.FINGERPRINT,row['answers']);self.assertNotIn('brokerage_id',row);self.assertEqual(self.store.inserts,1)
                self.assertEqual(self.call(native(code))[1]['agreement']['id'],ID);self.assertEqual(self.store.inserts,1)
                self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)
    def test_mobile_request_and_projection_match_real_handler_normalization_for_both_forms(self):
        bridge=Path(__file__).resolve().parents[1]/'mobile/tests/listing-drafts-contract.runtime.mjs'
        def node(value):
            result=subprocess.run(['node',str(bridge)],input=json.dumps(value),text=True,capture_output=True,check=True)
            return json.loads(result.stdout)
        for code in ('TXR-1101','TXR-1102'):
            with self.subTest(code=code):
                self.store=NativeStore(code);body=native(code)
                request=node({'mode':'create','input':{'formCode':code,'sourceId':SOURCE_ID,'sourceRevision':body['expectedSourceRevision'],'requestId':REQUEST,'answers':{'clientNames':body['clientNames'],'agreementData':body['agreementData']}}})
                self.assertEqual(request,body)
                status,value=self.call(request);self.assertEqual(status,201,value)
                context={'userId':USER['id'],'agreementId':ID,'formCode':code,'sourceId':SOURCE_ID,'sourceRevision':body['expectedSourceRevision']}
                projected=node({'mode':'project','row':value['agreement'],'context':context})
                self.assertEqual(projected,value['agreement']);self.assertEqual(self.store.inserts,1)
                self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)
    def test_edit_eligibility_excludes_any_existing_delivery_journal_or_provider(self):
        self.call(native())
        self.assertTrue(self.call()[1]['agreement']['canEdit'])
        for patch_data in ({'status':'sent','signwell_document_id':'existing-provider'}, {'signwell_document_id':'existing-provider'},
                           {'agreement_data':{**self.store.record['agreement_data'],api.signwell_delivery.JOURNAL_KEY:{'phase':'creating'}}}):
            before=deepcopy(self.store.record)
            self.store.record.update(patch_data)
            self.assertFalse(self.call()[1]['agreement']['canEdit'])
            self.store.record=before
        self.assertEqual(self.store.provider_creates,0)
        self.assertEqual(self.store.provider_sends,0)

    def test_native_edit_client_matches_actual_legacy_update_and_owned_readback_for_both_forms(self):
        bridge=Path(__file__).resolve().parents[1]/'mobile/tests/listing-edit-contract.runtime.mjs'
        for code in ('TXR-1101','TXR-1102'):
            with self.subTest(code=code):
                self.store=NativeStore(code)
                self.call(native(code))
                base=self.call()[1]['agreement']
                body=native(code)
                body={key:body[key] for key in ('formCode','formSourceId','clientNames','agreementData')}
                body.update(action='update_txr_1101_draft' if code=='TXR-1101' else 'update_txr_1102_draft',agreementId=ID,updatedAt=base['version'])
                body['agreementData']['listing_price']='410000' if code=='TXR-1101' else '2700'
                status,response=self.call(body)
                self.assertEqual(status,200,response)
                current=self.call()[1]['agreement']
                result=subprocess.run(['node',str(bridge)],input=json.dumps({'base':base,'answers':{'clientNames':body['clientNames'],'agreementData':body['agreementData']},'sources':[self.store.source],'response':response,'current':current}),text=True,capture_output=True)
                self.assertEqual(result.returncode,0,result.stderr)
                value=json.loads(result.stdout)
                self.assertEqual(value['row'],current)
                self.assertEqual(value['body'],body)
                self.assertEqual(current['id'],base['id'])
                self.assertEqual(current['creationFingerprint'],base['creationFingerprint'])
                self.assertEqual(self.store.inserts,1)
                self.assertEqual(self.store.provider_creates,0)
                self.assertEqual(self.store.provider_sends,0)

    def test_same_request_never_overwrites_a_later_signing_state(self):
        self.call(native());self.store.record.update(status='sent',signwell_document_id='existing-provider',signwell_status='sent');self.store.record['agreement_data'][api.signwell_delivery.JOURNAL_KEY]={'PRIVATE':'provider-metadata'}
        before=deepcopy(self.store.record);status,value=self.call(native());self.assertEqual(status,201,value);self.assertEqual(value['agreement']['status'],'sent');self.assertEqual(self.store.record,before);self.assertEqual(self.store.inserts,1);self.assertNotIn('PRIVATE',json.dumps(value))
    def test_changed_body_on_same_identity_conflicts_without_a_second_insert(self):
        self.call(native());before=deepcopy(self.store.record);body=native();body['agreementData']['listing_price']='400000';status,value=self.call(body);self.assertEqual(status,409,value);self.assertTrue(value['refreshRequired']);self.assertEqual(self.store.record,before);self.assertEqual(self.store.inserts,1)
    def test_lost_response_is_recovered_by_owned_get_then_idempotent_replay(self):
        self.store.lost=True;status,value=self.call(native());self.assertEqual(status,503);self.assertTrue(value['refreshRequired']);self.assertEqual(self.call()[1]['agreement']['id'],ID);self.assertEqual(self.call(native())[0],201);self.assertEqual(self.store.inserts,1)
    def test_insert_race_recovers_exact_existing_identity(self):
        self.store.race=True;status,value=self.call(native());self.assertEqual(status,201,value);self.assertEqual(value['agreement']['id'],ID);self.assertEqual(self.store.inserts,1)
    def test_bad_insert_readback_and_invalid_json_stay_unconfirmed_and_do_not_create_replacements(self):
        for flag in ('bad_insert','invalid_json'):
            with self.subTest(flag=flag):
                self.store=NativeStore();setattr(self.store,flag,True);status,value=self.call(native());self.assertEqual(status,503,value);self.assertTrue(value['refreshRequired']);self.assertEqual(self.call()[0],200);self.assertEqual(self.store.inserts,1)
    def test_malformed_probe_never_permits_insert(self):
        self.store.bad_read=True;status,value=self.call(native());self.assertEqual(status,503,value);self.assertEqual(self.store.inserts,0)
    def test_protocol_identity_and_authority_overrides_reject_before_writes(self):
        cases=[native(nativeListingDraftVersion=True),native(nativeListingDraftVersion=2),native(requestId='bad'),native(requestId=str(uuid.UUID(int=0))),native(agent_user_id=OTHER),native(documentPackage={}),native(expectedSourceRevision=' '),native(formSourceId=str(uuid.UUID(int=0)))]
        for body in cases:
            with self.subTest(keys=list(body)):
                status,value=self.call(body);self.assertEqual(status,400,value);self.assertEqual(self.store.inserts,0)
    def test_approved_source_revision_and_response_identity_are_verified_at_write_boundary(self):
        for field,value in [('source_revision','changed'),('form_code','TXR-1507'),('status','withdrawn'),('authorization_attested',False),('id',OTHER)]:
            with self.subTest(field=field):
                self.store=NativeStore();self.store.ignore_source=True;self.store.source[field]=value;status,response=self.call(native());self.assertEqual(status,400,response);self.assertEqual(self.store.inserts,0)
    def test_get_is_read_only_and_hides_delivery_and_source_private_metadata(self):
        self.assertEqual(self.call()[0],404);self.call(native());self.store.record['agreement_data'].update({api.signwell_delivery.JOURNAL_KEY:{'PRIVATE':'journal'},'client_emails':['PRIVATE'],'broker_signer':{'PRIVATE':'contact'}});self.store.record['storage_path']='PRIVATE'
        before=deepcopy(self.store.record);status,value=self.call();self.assertEqual(status,200,value);self.assertNotIn('PRIVATE',json.dumps(value));self.assertEqual(self.store.record,before);self.assertEqual(self.store.inserts,1)
        self.store.record['agreement_data']['_for_signing']=False
        self.assertNotIn('_for_signing',self.call()[1]['agreement']['answers'])
    def test_get_rejects_invalid_versions_status_and_forged_owner_results(self):
        self.call(native())
        for field,value in [('updated_at','not-a-version'),('status','signed'),('signwell_document_id','https://private.example'),('source_revision',' ')]:
            before=deepcopy(self.store.record);self.store.record[field]=value;status,response=self.call();self.assertEqual(status,503,response);self.store.record=before
        with patch.object(api,'_get',return_value=[{**self.store.record,'agent_user_id':OTHER}]):
            self.assertEqual(self.call()[0],503)
        self.assertEqual(self.call(agreement_id='bad')[0],400)
    def test_unauthenticated_requests_never_read_or_write_drafts(self):
        self.assertEqual(self.call(native(),token='invalid')[0],401);self.assertEqual(self.call(token='invalid')[0],401);self.assertEqual(self.store.inserts,0);self.assertFalse(any('/hof_standalone_agreements' in str(r.url) for r in self.store.requests))
    def test_large_valid_listing_retains_full_legal_text_and_native_capacity_flag(self):
        body=native()
        for key in ('exclusions','other_compensation','other_fees','financial_exceptions','liens'):
            body['agreementData'][key]='QA text '*240
        body['agreementData']['special_provisions']='QA terms '*430
        self.assertGreater(len(json.dumps(body).encode()),api.MAX_BODY_BYTES);status,value=self.call(body);self.assertEqual(status,201,value);self.assertEqual(value['agreement']['answers']['special_provisions'],body['agreementData']['special_provisions'].strip())
        catalog=asyncio.run(api._brokerage_form_sources_payload(USER,approved_only=True));self.assertEqual(catalog['nativeListingDraftVersion'],1)
    def test_legacy_web_update_preserves_the_original_creation_identity_without_overwriting_later_recovery(self):
        status,value=self.call(native());self.assertEqual(status,201,value);fingerprint=self.store.record['agreement_data'][standalone_draft_request.FINGERPRINT]
        update=payload();update.update(action='update_txr_1101_draft',agreementId=ID,updatedAt=self.store.record['updated_at']);update['agreementData']['listing_price']='425000';status,value=self.call(update);self.assertEqual(status,200,value);self.assertEqual(self.store.record['agreement_data'][standalone_draft_request.FINGERPRINT],fingerprint)
        status,value=self.call(native());self.assertEqual(status,201,value);self.assertEqual(value['agreement']['answers']['listing_price'],'425000');self.assertEqual(self.store.inserts,1)
