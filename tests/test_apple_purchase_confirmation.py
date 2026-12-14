"""Actual Auth/Apple signatures/OCSP/status with intercepted private RPC fixtures."""
from dataclasses import replace
from datetime import datetime,timezone,timedelta
from io import BytesIO
import json,time,unittest
from unittest.mock import patch
import httpx
from lib import apple_purchase_confirmation as service
from tests import test_apple_entitlement_completion as fixtures
from tests.test_subscription_lifecycle_security import portal as API

CLIENT=httpx.Client
OWNER=fixtures.fixtures.OWNER
LEASE='77777777-7777-4777-8777-777777777777'


class ApplePurchaseConfirmationTests(unittest.TestCase):
    def setUp(self):
        self.f=fixtures.AppleEntitlementCompletionTests();self.f.setUp();self.addCleanup(self.f.doCleanups)
        now=datetime.now(timezone.utc)
        self.f.reservation=replace(self.f.reservation,created_at=(now-timedelta(seconds=30)).isoformat(),
            expires_at=(now+timedelta(days=1,seconds=-30)).isoformat(),started_at=(now-timedelta(seconds=20)).isoformat())
        self.settings={**self.f.env,**{flag:'true' for flag in service.FLAGS},'SUPABASE_URL':'https://fictional.invalid',
            'SUPABASE_SERVICE_ROLE_KEY':'sb_secret_fictional'}
        self.value={'nativeAppleConfirmationVersion':1,'intentId':fixtures.INTENT,'requestHash':'c'*64,'signedTransaction':self.f.signed}
        self.names=[];self.http=[];self.claim_change={};self.fail_at=None;self.conflict=False;self.applied=None
        self.auth_code=200;self.context=None

    def rpc(self,name,args):
        self.names.append(name);self.assertEqual(args['p_owner'],OWNER)
        if name==self.fail_at:
            error=TimeoutError('PRIVATE')
            if self.conflict:error.sql_code='55000'
            raise error
        if name=='hof_claim_apple_initial_verification':
            self.assertEqual(self.f.events,[]);self.assertEqual(self.f.ocsp.call_count,0)
            now=datetime.now(timezone.utc);r=self.f.reservation
            self.context={'appleInitialCheckVersion':1,'claimed':True,'userId':OWNER,'intentId':fixtures.INTENT,
                'requestHash':'c'*64,'appAccountToken':self.f.account.app_account_token,'accountCreatedAt':self.f.account.created_at,
                'environment':r.environment,'productId':r.product_id,'billing':r.billing,'reservationCreatedAt':r.created_at,
                'reservationExpiresAt':r.expires_at,'reservationStartedAt':r.started_at,'leaseToken':LEASE,
                'checkStartedAt':now.isoformat(),'leaseUntil':(now+timedelta(minutes=4)).isoformat(),**self.claim_change}
            return self.context
        if name in ('hof_bind_apple_subscription_owner','hof_prepare_apple_entitlement_check'):return self.f.rpc(name,args)
        if name=='hof_apply_apple_initial_entitlement':
            self.assertEqual(args['p_lease_token'],LEASE);self.applied=args
            return self.f.rpc('hof_apply_apple_entitlement',{k:v for k,v in args.items() if k!='p_lease_token'})
        if name=='hof_effective_agent_subscription':
            row=None if self.f.reservation.environment=='Sandbox' else {'role':'agent','plan':'agent_starter_monthly',
                'status':'active','packet_limit':10,'trial_ends_at':None,'current_period_end':self.applied['p_valid_until'],
                'cancel_at_period_end':False,'cancel_at':None}
            return {'effectiveSubscriptionVersion':1,'userId':OWNER,'source':'apple' if row else 'none',
                'verificationRequired':False,'subscription':row}
        self.assertEqual(name,'hof_finish_store_verification');self.assertEqual(args['p_lease_token'],LEASE);return True

    def transport(self,request):
        self.http.append(request);self.assertEqual(request.url.host,'fictional.invalid')
        if request.url.path=='/auth/v1/user':return httpx.Response(self.auth_code,json={'id':OWNER,'user_metadata':{'id':'untrusted'}})
        self.assertEqual(request.method,'POST');self.assertNotIn('authorization',request.headers)
        try:value=self.rpc(request.url.path.rsplit('/',1)[-1],json.loads(request.content))
        except TimeoutError as error:return httpx.Response(409 if self.conflict else 500,json={'code':getattr(error,'sql_code','PRIVATE'),'message':'PRIVATE'})
        return httpx.Response(200,json=value)

    def request(self,*,body=None,raw=None,settings=None,headers=None,method='POST',suffix=''):
        raw=raw if raw is not None else json.dumps(self.value if body is None else body).encode()
        h=object.__new__(API.handler);h.path='/api/create-billing-portal?scope=native_apple_confirmation'+suffix
        h.headers={'Authorization':'Bearer fictional-user','Content-Type':'application/json','Content-Length':str(len(raw)),**(headers or {})}
        h.rfile=BytesIO(raw);result={};h._json=lambda code,payload:result.update(status=code,payload=payload)
        with patch.dict(API.os.environ,self.settings if settings is None else settings,clear=True),patch.object(API.httpx,'Client',
                side_effect=lambda **kw:CLIENT(transport=httpx.MockTransport(self.transport),**kw)):
            getattr(h,'do_'+method)()
        self.assertEqual(result['payload']['nativeAppleConfirmationVersion'],1);return result

    def test_real_signatures_ocsp_status_budget_binding_fenced_completion_and_known_finish(self):
        result=self.request();self.assertEqual(result['status'],200);self.assertEqual(result['payload']['confirmationState'],'completed')
        self.assertEqual(self.names,['hof_claim_apple_initial_verification','hof_bind_apple_subscription_owner',
            'hof_prepare_apple_entitlement_check','hof_apply_apple_initial_entitlement','hof_effective_agent_subscription','hof_finish_store_verification'])
        self.assertEqual(len(self.f.events),1);self.assertGreaterEqual(self.f.ocsp.call_count,2)
        self.assertIsNone(result['payload']['subscription']);self.assertFalse(result['payload']['purchaseStarted'])
        self.assertEqual(result['payload']['receiptTransactionId'],self.f.tx['transactionId'])
        for private in (self.f.signed,LEASE,self.f.account.app_account_token,'PRIVATE','originalTransactionId','checkNonce'):
            self.assertNotIn(private,json.dumps(result))

    def test_production_uses_only_verified_effective_subscription(self):
        self.f.env.update(NATIVE_APPLE_ENVIRONMENT='Production',NATIVE_APPLE_APP_ID='1234567890')
        self.settings.update(self.f.env);self.f.reservation=replace(self.f.reservation,environment='Production')
        self.f.set_body(environment='Production');self.f.signed=self.f.chain.sign(self.f.tx);self.value['signedTransaction']=self.f.signed
        result=self.request();self.assertEqual(result['status'],200);self.assertEqual(result['payload']['subscription']['status'],'active')

    def test_default_off_before_auth_or_signature_work(self):
        for flag in service.FLAGS:self.assertEqual(self.request(settings={**self.settings,flag:'false'})['status'],503)
        self.assertEqual(self.http,[]);self.assertEqual(self.f.ocsp.call_count,0)

    def test_strict_bounded_json_duplicate_keys_types_and_authority_before_auth(self):
        for changes in ({'nativeAppleConfirmationVersion':True},{'signedTransaction':'bad'},{'intentId':'bad'},
                {'requestHash':'A'*64},{'userId':OWNER},{'environment':'Production'},{'status':'active'}):
            self.assertEqual(self.request(body={**self.value,**changes})['status'],400)
        self.assertEqual(self.request(raw=b'{"x":NaN}')['status'],400)
        self.assertEqual(self.request(raw=b'{"nativeAppleConfirmationVersion":1,"nativeAppleConfirmationVersion":1}')['status'],400)
        self.assertEqual(self.request(raw=b' '*36001)['status'],413)
        for headers in ({'Content-Type':'text/plain'},{'Content-Length':'36000'},{'Content-Encoding':'gzip'},{'Transfer-Encoding':'chunked'}):
            self.assertEqual(self.request(headers=headers)['status'],400)
        self.assertEqual(self.http,[])

    def test_explicit_method_scope_and_auth_guards(self):
        for method in ('GET','PUT'):self.assertEqual(self.request(method=method)['status'],405)
        for suffix in ('&scope=native_apple_confirmation','&extra=1','&scope=native_apple_recovery'):
            self.assertEqual(self.request(suffix=suffix)['status'],400)
        self.assertEqual(self.request(headers={'Authorization':''})['status'],401);self.assertEqual(self.http,[])
        self.auth_code=401;self.assertEqual(self.request()['status'],401);self.assertEqual(self.names,[])

    def test_invalid_local_provider_configuration_never_spends_budget(self):
        self.assertEqual(self.request(settings={**self.settings,'NATIVE_APPLE_API_PRIVATE_KEY':'bad'})['status'],503)
        self.assertEqual(self.names,[]);self.assertEqual(self.f.ocsp.call_count,0)

    def test_rate_limit_and_lost_claim_make_no_provider_calls_or_guessed_cleanup(self):
        self.claim_change={'claimed':False};self.assertEqual(self.request()['status'],429)
        self.claim_change={};self.fail_at='hof_claim_apple_initial_verification';self.assertEqual(self.request()['status'],503)
        self.assertEqual(self.names,['hof_claim_apple_initial_verification']*2);self.assertEqual(self.f.ocsp.call_count,0)

    def test_foreign_malformed_or_unowned_context_never_reaches_signature_verification(self):
        for change in ({'userId':'bad'},{'productId':'foreign'},{'billing':None},{'leaseToken':'bad'},{'requestHash':'a'*64}):
            self.claim_change=change;self.assertEqual(self.request()['status'],503)
        self.assertEqual(self.f.ocsp.call_count,0);self.assertNotIn('hof_finish_store_verification',self.names)

    def test_wrong_reserved_plan_or_stale_receipt_is_rejected_before_binding(self):
        for changed in ({'purchaseDate':int(time.time()*1000)-86400000},{'productId':self.settings['NATIVE_APPLE_AGENT_ANNUAL_PRODUCT_ID']}):
            self.names.clear();self.f.calls.clear();self.f.ocsp.reset_mock();self.f.set_body(tx=changed);self.value['signedTransaction']=self.f.chain.sign(self.f.tx)
            self.assertEqual(self.request()['status'],409);self.assertNotIn('hof_bind_apple_subscription_owner',self.names)
            self.assertEqual(self.names[-1],'hof_finish_store_verification')

    def test_lost_bind_prepare_apply_or_effective_reply_never_retries_or_claims_success(self):
        for name in ('hof_bind_apple_subscription_owner','hof_prepare_apple_entitlement_check',
                'hof_apply_apple_initial_entitlement','hof_effective_agent_subscription'):
            self.names.clear();self.f.calls.clear();self.f.events.clear();self.f.ocsp.reset_mock();self.fail_at=name
            self.assertEqual(self.request()['status'],503);self.assertEqual(self.names.count(name),1)
            self.assertEqual(self.names[-1],'hof_finish_store_verification')

    def test_database_expired_lease_conflict_returns_recovery_and_known_only_finish(self):
        self.fail_at='hof_apply_apple_initial_entitlement';self.conflict=True
        self.assertEqual(self.request()['status'],409);self.assertEqual(self.names[-1],'hof_finish_store_verification')


if __name__=='__main__':unittest.main()
