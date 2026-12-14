"""Real billing handler/Auth/RPC protocol and official Google RSA HTTP fixtures."""
from copy import deepcopy
from datetime import datetime,timezone
from io import BytesIO
import json
from dataclasses import replace
from lib import google_subscription_status as google
import unittest
from unittest.mock import patch
import httpx
from lib import google_purchase_recovery as recovery
from tests import test_google_entitlement_completion as fixtures,test_google_subscription_status as provider,test_google_purchase_ownership as ownership
from tests.test_subscription_lifecycle_security import portal as API
CLIENT=httpx.Client


class GooglePurchaseRecoveryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):fixtures.GoogleCompletionTests.setUpClass()

    def setUp(self):
        self.fixture=fixtures.GoogleCompletionTests();self.fixture.setUp();self.addCleanup(self.fixture.doCleanups)
        self.settings={**self.fixture.env,'ENABLE_NATIVE_GOOGLE_PURCHASE_RECOVERY':'true',
            'SUPABASE_URL':'https://fictional.invalid','SUPABASE_SERVICE_ROLE_KEY':'sb_secret_fictional'}
        self.requests=[];self.rpc_names=[];self.context_changes={};self.auth_code=200;self.fail_rpc=None;self.fail_code=None;self.environment='Production'

    def transport(self,request):
        self.requests.append(request);self.assertEqual(request.url.host,'fictional.invalid')
        if request.url.path=='/auth/v1/user':
            self.assertEqual(request.method,'GET');self.assertEqual(request.headers['authorization'],'Bearer fictional-user')
            return httpx.Response(self.auth_code,json={'id':provider.OWNER,'user_metadata':{'userId':provider.OTHER}})
        self.assertEqual(request.method,'POST');self.assertNotIn('authorization',request.headers)
        self.assertEqual(request.headers['apikey'],'sb_secret_fictional')
        name=request.url.path.removeprefix('/rest/v1/rpc/');self.rpc_names.append(name)
        args=json.loads(request.content);self.assertEqual(args['p_owner'],provider.OWNER)
        if name=='hof_google_purchase_recovery_context':
            self.assertIn(args['p_intent'],(None,ownership.INTENT));self.assertEqual(args['p_environment'],self.environment)
            value={'googleRecoveryContextVersion':1,'userId':provider.OWNER,'intentId':ownership.INTENT,
                'environment':self.environment,'appAccountToken':provider.ACCOUNT,'accountCreatedAt':self.fixture.fixture.account.created_at,
                'purchaseTokenSha256':self.fixture.fixture.binding.purchase_token_sha256,**self.context_changes}
        elif name=='hof_effective_agent_subscription':
            saved=self.fixture.saved
            row=None if self.environment=='Sandbox' or saved['state'] not in ('active','grace_period','canceled') or not saved['acknowledged'] else {
                'role':'agent','plan':'agent_starter_'+saved['billing'],'status':'active','packet_limit':10,
                'trial_ends_at':None,'current_period_end':saved['validUntil'],'cancel_at_period_end':False,'cancel_at':None}
            value={'effectiveSubscriptionVersion':1,'userId':provider.OWNER,'source':'google' if row else 'none',
                'subscription':row,'verificationRequired':False}
        else:value=self.fixture.rpc(name,args)
        if name==self.fail_rpc:return httpx.Response(500,json={'code':self.fail_code,'message':'PRIVATE_PROVIDER_CREDENTIAL'})
        return httpx.Response(200,json=value)

    def request(self,*,body=None,raw=None,env=None,authorization='Bearer fictional-user',path=None,headers=None,method='POST'):
        data=raw if raw is not None else json.dumps(body if body is not None else {'nativeGoogleRecoveryVersion':1,'intentId':ownership.INTENT}).encode()
        handler=object.__new__(API.handler);handler.path=path or '/api/create-billing-portal?scope=native_google_recovery'
        handler.headers={'Authorization':authorization,'Content-Type':'application/json','Content-Length':str(len(data)),**(headers or {})}
        handler.rfile=BytesIO(data);result={};handler._json=lambda code,payload:result.update(status=code,payload=payload)
        with patch.dict(API.os.environ,self.settings if env is None else env,clear=True),patch.object(API.httpx,'Client',side_effect=lambda **kw:CLIENT(transport=httpx.MockTransport(self.transport),**kw)):
            getattr(handler,'do_'+method)()
        self.assertEqual(result['payload'].get('nativeGoogleRecoveryVersion'),1)
        return result

    def set_environment(self,environment):
        if environment=='Production':return
        self.environment=environment;ack=self.fixture.fixture;owned=ack.fixture;reader=owned.fixture
        reader.env['NATIVE_GOOGLE_ENVIRONMENT']=environment;reader.value['testPurchase']={};reader.requests.clear()
        with patch.object(google.httpx,'HTTPTransport',return_value=reader.transport):owned.evidence=reader.read()
        owned.env['NATIVE_GOOGLE_ENVIRONMENT']=environment;owned.reservation=replace(owned.reservation,environment=environment)
        owned.stored=None;ack.binding=owned.bind();ack.env['NATIVE_GOOGLE_ENVIRONMENT']=environment
        ack.value=deepcopy(reader.value);ack.value['acknowledgementState']='ACKNOWLEDGEMENT_STATE_PENDING'
        ack.change={name:{'environment':environment} for name in ('hof_prepare_google_purchase_check','hof_claim_google_acknowledgement','hof_confirm_google_purchase_acknowledgement')}
        self.settings['NATIVE_GOOGLE_ENVIRONMENT']=environment

    def test_sandbox_handler_returns_no_production_subscription_or_private_identity(self):
        self.set_environment('Sandbox');result=self.request()
        self.assertEqual(result['status'],200);self.assertEqual(result['payload']['environment'],'Sandbox')
        self.assertIsNone(result['payload']['subscription']);self.assertFalse(result['payload']['purchaseStarted'])

    def test_actual_auth_owned_context_official_google_complete_and_effective_access(self):
        result=self.request();self.assertEqual(result['status'],200)
        self.assertEqual(self.rpc_names,['hof_google_purchase_recovery_context','hof_get_google_subscription_owner',
            'hof_prepare_google_purchase_check','hof_claim_google_acknowledgement','hof_confirm_google_purchase_acknowledgement',
            'hof_apply_google_entitlement','hof_finish_store_verification','hof_effective_agent_subscription'])
        self.assertEqual(result['payload']['subscription']['status'],'active');self.assertFalse(result['payload']['purchaseStarted'])
        self.assertEqual(result['payload']['intentId'],ownership.INTENT);self.assertEqual(len(self.fixture.fixture.posts()),1)
        text=json.dumps(result)
        for private in (provider.PURCHASE,provider.ACCESS,provider.ACCOUNT,'purchaseTokenSha256','tokenCiphertext','encryptionKeyId','checkNonce','leaseToken','PRIVATE'):
            self.assertNotIn(private,text)
        self.assertNotIn('STRIPE_SECRET_KEY',self.settings)

    def test_all_three_flags_must_be_on_before_auth_or_provider_work(self):
        for flag in recovery.FLAGS:
            self.assertEqual(self.request(env={**self.settings,flag:'false'})['status'],503)
        self.assertEqual(self.requests,[]);self.assertEqual(self.fixture.fixture.requests,[])

    def test_fresh_install_recovers_without_a_locally_saved_intent(self):
        result=self.request(body={'nativeGoogleRecoveryVersion':1});self.assertEqual(result['status'],200)
        request=next(r for r in self.requests if r.url.path.endswith('hof_google_purchase_recovery_context'))
        self.assertIsNone(json.loads(request.content)['p_intent'])

    def test_body_rejects_client_identity_tokens_booleans_duplicates_and_bad_uuid_before_auth(self):
        for body in ({'nativeGoogleRecoveryVersion':True},{'nativeGoogleRecoveryVersion':1,'intentId':'bad'},
            {'nativeGoogleRecoveryVersion':1,'userId':provider.OTHER},{'nativeGoogleRecoveryVersion':1,'purchaseToken':'untrusted'},
            {'nativeGoogleRecoveryVersion':1,'acknowledged':True},{'nativeGoogleRecoveryVersion':1,'intentId':None}):
            self.assertEqual(self.request(body=body)['status'],400)
        self.assertEqual(self.request(raw=b'{"nativeGoogleRecoveryVersion":1,"nativeGoogleRecoveryVersion":1}')['status'],400)
        self.assertEqual(self.request(raw=b'{"nativeGoogleRecoveryVersion":NaN}')['status'],400)
        self.assertEqual(self.requests,[])

    def test_body_content_type_encoding_length_and_chunked_are_strictly_bounded(self):
        for headers,status in [({'Content-Type':'text/plain'},400),({'Content-Length':'5000'},413),
            ({'Content-Length':'4096'},400),({'Content-Encoding':'gzip'},400),({'Transfer-Encoding':'chunked'},400)]:
            with self.subTest(headers=headers):self.assertEqual(self.request(headers=headers)['status'],status)
        self.assertEqual(self.requests,[])

    def test_ambiguous_query_and_get_never_reach_auth_or_google(self):
        base='/api/create-billing-portal?scope=native_google_recovery'
        for path in (base+'&scope=native_google_recovery',base+'&scope=native_apple_recovery',base+'&userId='+provider.OTHER):
            self.assertEqual(self.request(path=path)['status'],400)
        self.assertEqual(self.request(method='GET')['status'],405);self.assertEqual(self.requests,[])

    def test_missing_or_rejected_auth_never_uses_editable_identity_metadata(self):
        self.assertEqual(self.request(authorization='')['status'],401);self.assertEqual(self.requests,[])
        self.auth_code=401;self.assertEqual(self.request()['status'],401);self.assertEqual(self.rpc_names,[])

    def test_foreign_malformed_context_cannot_reach_google_or_another_lease(self):
        for changes in ({'userId':provider.OTHER},{'intentId':provider.OTHER},{'environment':'Sandbox'},
            {'appAccountToken':'bad'},{'purchaseTokenSha256':'bad'},{'accountCreatedAt':'2099-01-01T00:00:00Z'},
            {'googleRecoveryContextVersion':True}):
            self.rpc_names.clear();self.context_changes=changes
            with self.subTest(changes=changes):
                self.assertEqual(self.request()['status'],503);self.assertEqual(self.rpc_names,['hof_google_purchase_recovery_context'])
                self.assertEqual(self.fixture.fixture.requests,[])

    def test_missing_saved_purchase_maps_to_recovery_409_without_provider_request(self):
        self.fail_rpc='hof_google_purchase_recovery_context';self.fail_code='55000'
        result=self.request();self.assertEqual(result['status'],409);self.assertNotIn('PRIVATE',json.dumps(result))
        self.assertEqual(self.fixture.fixture.requests,[])

    def test_prepare_budget_denial_remains_429_and_no_google_request(self):
        self.fixture.fixture.change={'hof_prepare_google_purchase_check':{'claimed':False}}
        result=self.request();self.assertEqual(result['status'],429);self.assertEqual(self.fixture.fixture.requests,[])
        self.assertNotIn('hof_finish_store_verification',self.rpc_names)

    def test_lost_apply_never_retries_or_reports_success_but_finish_runs(self):
        self.fail_rpc='hof_apply_google_entitlement'
        result=self.request();self.assertEqual(result['status'],503);self.assertNotIn('PRIVATE',json.dumps(result))
        self.assertIsNotNone(self.fixture.saved);self.assertEqual(self.rpc_names.count(self.fail_rpc),1)
        self.assertEqual(self.rpc_names[-1],'hof_finish_store_verification');self.assertEqual(len(self.fixture.fixture.posts()),1)

    def test_missing_server_key_invalid_origin_and_auth_failure_never_reach_owned_lookup(self):
        for changes in ({'SUPABASE_SERVICE_ROLE_KEY':''},{'SUPABASE_URL':'http://fictional.invalid'},
            {'SUPABASE_URL':'https://fictional.invalid/untrusted'}):
            with self.subTest(changes=changes):self.assertEqual(self.request(env={**self.settings,**changes})['status'],503)
        self.assertEqual(self.requests,[]);self.assertEqual(self.rpc_names,[])
        self.auth_code=500;self.assertEqual(self.request()['status'],503);self.assertEqual(self.rpc_names,[])

    def test_bad_credential_configuration_makes_no_database_or_google_request(self):
        result=self.request(env={**self.settings,'NATIVE_GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY':'bad'})
        self.assertEqual(result['status'],503);self.assertEqual(self.rpc_names,[]);self.assertEqual(self.fixture.fixture.requests,[])


if __name__=='__main__':unittest.main()
