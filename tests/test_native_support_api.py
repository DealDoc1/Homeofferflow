"""Fictional HTTP storage only: never submit a real support request or email."""
from contextlib import ExitStack
from copy import deepcopy
from io import BytesIO
import json
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch
import httpx
from tests.test_feedback_submission import MODULE as api
from lib import native_support
USER = {'id':'11111111-1111-4111-8111-111111111111','email':'agent@example.test'}
REQUEST='22222222-2222-4222-8222-222222222222'

def body(**patch_data):
    if 'message' in patch_data:patch_data['nativeMessage']=patch_data.pop('message')
    return {'action':'submit_native_feedback','nativeFeedbackVersion':1,'requestId':REQUEST,'issueType':'bug','nativeMessage':'Fictional support note',**patch_data}

class NativeSupportApiTests(unittest.TestCase):
    def setUp(self):
        self.stack=ExitStack();self.addCleanup(self.stack.close);self.user=deepcopy(USER);self.role='agent'
        self.rows={};self.posts=[];self.reads=[];self.lost=False;self.no_insert=False;self.race=False;self.fail_read=False;self.bad_read=None;self.write_readback=False
        self.stack.enter_context(patch.object(api,'SUPABASE_URL','https://fixture.supabase.test'))
        self.stack.enter_context(patch.object(api,'SUPABASE_SERVICE_ROLE_KEY','fictional-service'))
        self.stack.enter_context(patch.object(api,'_verified_user',side_effect=lambda token:self.user if token=='qa-token' else None))
        self.stack.enter_context(patch.object(api,'_authoritative_role',side_effect=lambda user:self.role))
        self.stack.enter_context(patch.object(api.httpx,'get',side_effect=self.get))
        self.stack.enter_context(patch.object(api.httpx,'post',side_effect=self.post))
    def get(self,url,**kwargs):
        request=httpx.Request('GET',url);self.assertEqual(request.url.host,'fixture.supabase.test');self.reads.append(request)
        if self.fail_read:return httpx.Response(500,json={'error':'fictional'})
        if self.bad_read is not None:return httpx.Response(200,json=self.bad_read)
        key=request.url.params['id'].removeprefix('eq.');row=self.rows.get(key)
        return httpx.Response(200,json=[deepcopy(row)] if row and request.url.params['user_id']=='eq.'+row['user_id'] else [])
    def post(self,url,**kwargs):
        self.assertEqual(url,'https://fixture.supabase.test/rest/v1/hof_feedback');data=deepcopy(kwargs['json']);self.posts.append(data)
        if self.race:
            self.race=False;self.rows[data['id']]={**data,'message':'Other concurrent content','created_at':'2026-12-09T01:00:00Z'}
        if data['id'] in self.rows:return httpx.Response(409,json={'code':'23505'})
        row={**data,'created_at':'2026-12-09T01:00:00Z'}
        if not self.no_insert:self.rows[data['id']]=row
        if self.lost:self.lost=False;raise httpx.ReadTimeout('Fictional lost response')
        return httpx.Response(201,json=[] if self.write_readback else [row])
    def call(self,data,token='qa-token'):
        handler=api.handler.__new__(api.handler);raw=json.dumps(data).encode();handler.headers={'Authorization':'Bearer '+token,'Content-Length':str(len(raw))};handler.rfile=BytesIO(raw);result=[]
        with patch.object(api,'_json',side_effect=lambda _,status,value:result.append((status,value))):handler.do_POST()
        self.assertEqual(len(result),1);return result[0]
    def status(self):return self.call({'action':'native_feedback_status','nativeFeedbackVersion':1,'requestId':REQUEST})
    def test_catalog_and_absent_receipt_are_read_only_and_match_canonical_web_topics(self):
        status,value=self.call({'action':'native_feedback_catalog','nativeFeedbackVersion':1});self.assertEqual(status,200);self.assertEqual({r['id'] for r in value['issueTypes']},api.ALLOWED_ISSUE_TYPES)
        from html.parser import HTMLParser
        class Options(HTMLParser):
            def __init__(self):super().__init__();self.open=False;self.labels={};self.key=None
            def handle_starttag(self,tag,attrs):
                attrs=dict(attrs)
                if tag=='select':self.open=attrs.get('id')=='feedbackIssueType'
                if tag=='option' and self.open:self.key=attrs['value']
            def handle_endtag(self,tag):
                if tag=='select':self.open=False
                if tag=='option':self.key=None
            def handle_data(self,text):
                if self.key:self.labels[self.key]=text
        parser=Options();parser.feed((Path(__file__).resolve().parents[1]/'index.html').read_text());self.assertEqual(native_support.ISSUE_LABELS,parser.labels)
        self.assertEqual(self.status()[1]['receipt'],None);self.assertEqual(len(self.posts),0)
    def test_native_wire_body_cannot_be_saved_by_the_legacy_fallback_parser(self):
        with self.assertRaisesRegex(ValueError,'message is required'):
            api._parse_payload(json.dumps(body()).encode())
        self.assertEqual(self.call(body())[0],201)
        self.assertEqual(len(self.posts),1)

    def test_native_submit_and_replay_use_one_owned_id_and_minimal_receipt(self):
        status,value=self.call(body());self.assertEqual(status,201,value);self.assertEqual(value['receipt']['id'],native_support.record_id(USER['id'],REQUEST));self.assertEqual(set(value['receipt']),{'id','userId','issueType','createdAt'})
        self.assertEqual(self.posts[0]['email'],USER['email']);self.assertEqual(self.posts[0]['role'],'agent');self.assertEqual(self.posts[0]['page_url'],native_support.CONTEXT)
        self.assertEqual(self.call(body())[0],200);self.assertEqual(self.status()[1],value);self.assertEqual(len(self.posts),1);self.assertNotIn('Fictional support note',json.dumps(value))
    def test_lost_or_empty_write_response_is_confirmed_only_by_owned_readback(self):
        for flag in ('lost','write_readback'):
            with self.subTest(flag=flag):
                self.rows={};self.posts=[];setattr(self,flag,True);status,value=self.call(body());self.assertEqual(status,201,value);self.assertEqual(len(self.posts),1);self.assertEqual(self.call(body())[0],200);self.assertEqual(len(self.posts),1);setattr(self,flag,False)
    def test_missing_readback_stays_unconfirmed_and_retry_keeps_the_same_primary_key(self):
        self.no_insert=True;status,value=self.call(body());self.assertEqual(status,503);self.assertEqual(self.status()[1]['receipt'],None);key=self.posts[0]['id'];self.no_insert=False;self.assertEqual(self.call(body())[0],201);self.assertEqual(self.posts[1]['id'],key);self.assertEqual(len(self.rows),1)
    def test_changed_content_or_insert_race_conflicts_without_overwriting_or_replacement(self):
        self.call(body());before=deepcopy(self.rows);self.assertEqual(self.call(body(message='Changed'))[0],409);self.assertEqual(self.rows,before);self.assertEqual(len(self.posts),1)
        self.rows={};self.posts=[];self.race=True;status,value=self.call(body());self.assertEqual(status,409,value);self.assertEqual(len(self.posts),1);self.assertEqual(len(self.rows),1);self.assertEqual(self.status()[1]['receipt'],value['receipt'])
    def test_owner_filter_and_identity_validation_reject_foreign_or_malformed_storage(self):
        self.call(body());self.user={**USER,'id':'33333333-3333-4333-8333-333333333333'};self.assertEqual(self.status()[1]['receipt'],None);self.assertEqual(self.call(body())[0],201);self.assertEqual(len(self.rows),2)
        row=deepcopy(next(iter(self.rows.values())));row['user_id']='other';self.bad_read=[row];self.assertEqual(self.status()[0],503);self.assertEqual(len(self.posts),2)
        self.bad_read={};self.assertEqual(self.status()[0],503)
    def test_protocol_auth_validation_and_authority_overrides_fail_before_inserting(self):
        self.assertEqual(self.call(body(),token='bad')[0],401)
        for changes in ({'requestId':'bad'},{'nativeFeedbackVersion':True},{'nativeFeedbackVersion':2},{'role':'brokerage_admin'},{'email':'other@example.test'},{'user_id':'other'},{'pageUrl':'untrusted'},{'message':{}},{'message':'x'*4001},{'issueType':'unknown'}):
            with self.subTest(changes=changes):self.assertEqual(self.call(body(**changes))[0],400)
        self.assertEqual(len(self.posts),0)
    def test_ai_calibration_preserves_authoritative_eligibility_and_anonymization(self):
        self.assertEqual(self.call(body(issueType='ai_review'))[0],400)
        ai=body(issueType='ai_review',anonymized=True,calibrationScenario='AI-CAL-01');self.role=None;self.assertEqual(self.call(ai)[0],403);self.assertEqual(len(self.posts),0)
        self.role='brokerage_admin';self.assertEqual(self.call(ai)[0],201);self.assertEqual(self.posts[0]['role'],'brokerage_admin');self.assertEqual(self.posts[0]['calibration_scenario'],'AI-CAL-01')
    def test_probe_outage_never_causes_an_insert_and_bad_timestamps_are_not_receipts(self):
        self.fail_read=True;self.assertEqual(self.call(body())[0],503);self.assertEqual(len(self.posts),0);self.fail_read=False;self.call(body());row=next(iter(self.rows.values()));row['message']='';self.assertEqual(self.status()[0],503);row['message']='Fictional';row['created_at']='bad';self.assertEqual(self.status()[0],503)
    def test_native_client_roundtrip_uses_real_handler_contract(self):
        bridge=Path(__file__).resolve().parents[1]/'mobile/tests/native-support-contract.runtime.mjs'
        for changes in ({},{'issueType':'ai_review','anonymized':True,'calibrationScenario':'AI-CAL-01'}):
            self.rows={};self.posts=[];data=body(**changes);status,response=self.call(data);catalog=self.call({'action':'native_feedback_catalog','nativeFeedbackVersion':1})[1]
            result=subprocess.run(['node',str(bridge)],input=json.dumps({'body':data,'response':response,'status':status,'catalog':catalog,'userId':USER['id']}),capture_output=True,text=True)
            self.assertEqual(result.returncode,0,result.stderr);value=json.loads(result.stdout);self.assertEqual(value['body'],data);self.assertEqual(value['receipt'],response['receipt'])
