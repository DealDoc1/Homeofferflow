"""Actual Auth/RPC handler and Apple SDK over intercepted fictional HTTP only."""
from copy import deepcopy
from datetime import datetime, timezone, timedelta
from io import BytesIO
import json
import unittest
from unittest.mock import patch
import httpx
from tests import test_apple_subscription_status as fixtures

from tests.test_subscription_lifecycle_security import portal as API
CLIENT=httpx.Client
INTENT='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
LEASE='ffffffff-ffff-4fff-8fff-ffffffffffff'
NONCE='77777777-7777-4777-8777-777777777777'


class ApplePurchaseRecoveryTests(unittest.TestCase):
    set_body=fixtures.AppleSubscriptionStatusTests.set_body

    def setUp(self):
        fixtures.AppleSubscriptionStatusTests.setUp(self)
        self.rpc_names=[];self.requests=[];self.claim_changes={};self.claimed=True
        self.rpc_error_code='PRIVATE'
        self.fail_rpc=None;self.code=200;self.auth_code=200;self.environment='Sandbox';self.apply=None
        self.settings={**self.env,'SUPABASE_URL':'https://fictional.invalid',
            'SUPABASE_SERVICE_ROLE_KEY':'sb_secret_fictional','ENABLE_NATIVE_APPLE_PURCHASE_RECOVERY':'true'}

    def handle(self,request):
        self.assertEqual(self.rpc_names,['hof_claim_apple_purchase_recovery','hof_prepare_apple_entitlement_check'])
        return fixtures.AppleSubscriptionStatusTests.handle(self,request)

    def transport(self,request):
        self.requests.append(request)
        self.assertEqual(request.url.host,'fictional.invalid')
        if request.url.path=='/auth/v1/user':
            self.assertEqual(request.method,'GET');self.assertEqual(request.headers['authorization'],'Bearer fictional-user')
            return httpx.Response(self.auth_code,json={'id':fixtures.OWNER,'user_metadata':{'userId':fixtures.OTHER}})
        self.assertEqual(request.method,'POST');self.assertNotIn('authorization',request.headers)
        self.assertEqual(request.headers['apikey'],'sb_secret_fictional')
        name=request.url.path.removeprefix('/rest/v1/rpc/');self.rpc_names.append(name)
        args=json.loads(request.content);self.assertEqual(args['p_owner'],fixtures.OWNER)
        if name==self.fail_rpc:return httpx.Response(500,json={'code':self.rpc_error_code,'message':'PRIVATE_CREDENTIAL'})
        now=datetime.now(timezone.utc)
        if name=='hof_claim_apple_purchase_recovery':
            self.assertIn(args['p_intent'],(None,INTENT));self.assertEqual(args['p_environment'],self.environment)
            value={'applePurchaseRecoveryVersion':1,'claimed':self.claimed}
            if self.claimed:value.update({'userId':fixtures.OWNER,'intentId':INTENT,'environment':self.environment,
                'leaseToken':LEASE,'leaseUntil':(now+timedelta(minutes=4)).isoformat(),
                'appAccountToken':fixtures.TOKEN,'accountCreatedAt':now.isoformat(),'requestHash':'c'*64,
                'productId':self.tx['productId'],'billing':'monthly','createdAt':now.isoformat(),
                'expiresAt':(now+timedelta(days=1)).isoformat(),'startedAt':now.isoformat(),
                'originalTransactionId':self.binding.original_transaction_id,'firstReceiptSha256':'a'*64,
                'ownershipCreatedAt':now.isoformat()})
            return httpx.Response(200,json={**value,**self.claim_changes})
        if name=='hof_prepare_apple_entitlement_check':
            self.assertEqual(args['p_intent'],INTENT);self.assertEqual(args['p_app_account_token'],fixtures.TOKEN)
            return httpx.Response(200,json={'appleEntitlementCheckVersion':1,'userId':fixtures.OWNER,'intentId':INTENT,
                'environment':self.environment,'originalTransactionId':self.binding.original_transaction_id,
                'nonce':NONCE,'startedAt':now.isoformat()})
        if name=='hof_apply_apple_entitlement':
            self.assertEqual(args['p_nonce'],NONCE);self.apply=args
            return httpx.Response(200,json={'storeEntitlementVersion':1,'userId':fixtures.OWNER,'intentId':INTENT,
                'environment':self.environment,'originalTransactionId':args['p_original'],'transactionId':args['p_transaction'],
                'productId':args['p_product'],'billing':args['p_billing'],'state':args['p_state'],
                'validUntil':args['p_valid_until'],'checkedAt':args['p_checked_at'],'applied':True,
                'productionAccessEligible':self.environment=='Production' and args['p_state'] in ('active','grace_period'),'accessGranted':False})
        if name=='hof_effective_agent_subscription':
            row=None if self.environment=='Sandbox' or self.apply['p_state'] not in ('active','grace_period') else {
                'role':'agent','plan':'agent_starter_monthly','status':'active','packet_limit':10,'trial_ends_at':None,
                'current_period_end':self.apply['p_valid_until'],'cancel_at_period_end':False,'cancel_at':None}
            return httpx.Response(200,json={'effectiveSubscriptionVersion':1,'userId':fixtures.OWNER,
                'source':'apple' if row else 'none','verificationRequired':False,'subscription':row})
        self.assertEqual(name,'hof_finish_apple_purchase_recovery');self.assertEqual(args,{'p_owner':fixtures.OWNER,'p_intent':INTENT,'p_lease_token':LEASE})
        return httpx.Response(200,json=True)

    def request(self,*,body=None,raw=None,env=None,authorization='Bearer fictional-user',path=None):
        data=raw if raw is not None else json.dumps(body if body is not None else {'nativeAppleRecoveryVersion':1,'intentId':INTENT}).encode()
        handler=object.__new__(API.handler);handler.path=path or '/api/create-billing-portal?scope=native_apple_recovery';handler.headers={'Authorization':authorization,'Content-Type':'application/json','Content-Length':str(len(data))};handler.rfile=BytesIO(data)
        result={};handler._json=lambda code,payload:result.update(status=code,payload=payload)
        with patch.dict(API.os.environ,self.settings if env is None else env,clear=True),patch.object(API.httpx,'Client',side_effect=lambda **kw:CLIENT(transport=httpx.MockTransport(self.transport),**kw)):
            handler.do_POST()
        return result

    def test_default_off_and_strict_request_never_start_auth_database_or_provider_work(self):
        result=self.request(env={});self.assertEqual(result['status'],503);self.assertEqual(self.requests,[])
        for body in ({'nativeAppleRecoveryVersion':True,'intentId':INTENT},
                     {'nativeAppleRecoveryVersion':1,'intentId':INTENT,'userId':fixtures.OTHER},
                     {'nativeAppleRecoveryVersion':1,'intentId':'bad'}, {'nativeAppleRecoveryVersion':1,'intentId':INTENT,'signedTransaction':'untrusted'}):
            self.assertEqual(self.request(body=body)['status'],400)
        self.assertEqual(self.request(raw=b'{"nativeAppleRecoveryVersion":1,"nativeAppleRecoveryVersion":1,"intentId":"'+INTENT.encode()+b'"}')['status'],400)
        self.assertEqual(self.requests,[]);self.assertEqual(self.events,[])

    def test_recovery_scope_rejects_foreign_identity_or_ambiguous_query_before_any_work(self):
        base='/api/create-billing-portal?scope=native_apple_recovery'
        for path in (base+'&userId='+fixtures.OTHER,base+'&scope=native_purchase_eligibility',base+'&scope=native_apple_recovery'):
            self.assertEqual(self.request(path=path)['status'],400)
        self.assertEqual(self.requests,[]);self.assertEqual(self.events,[])

    def test_actual_owned_saved_context_nonce_provider_signatures_apply_and_finish_without_new_purchase(self):
        result=self.request();self.assertEqual(result['status'],200)
        self.assertEqual(self.rpc_names,['hof_claim_apple_purchase_recovery','hof_prepare_apple_entitlement_check',
            'hof_apply_apple_entitlement','hof_effective_agent_subscription','hof_finish_apple_purchase_recovery'])
        self.assertEqual(result['payload']['state'],'active');self.assertIsNone(result['payload']['subscription'])
        self.assertFalse(result['payload']['purchaseStarted']);self.assertEqual(len(self.events),1)
        self.assertGreaterEqual(self.ocsp.call_count,2)
        for private in (fixtures.TOKEN,LEASE,self.binding.original_transaction_id,'firstReceiptSha256','PRIVATE'):
            self.assertNotIn(private,json.dumps(result))

    def test_production_uses_verified_effective_access_and_no_stripe_key(self):
        self.environment='Production';self.settings.update(NATIVE_APPLE_ENVIRONMENT='Production',NATIVE_APPLE_APP_ID='1234567890')
        self.set_body(environment='Production');result=self.request()
        self.assertEqual(result['status'],200);self.assertEqual(result['payload']['subscription']['status'],'active')
        self.assertEqual(result['payload']['subscription']['packet_limit'],10);self.assertFalse(result['payload']['purchaseStarted'])

    def test_fresh_install_can_recover_its_server_owned_purchase_without_a_local_intent_id(self):
        result=self.request(body={'nativeAppleRecoveryVersion':1})
        self.assertEqual(result['status'],200);self.assertEqual(result['payload']['intentId'],INTENT)
        claim=next(request for request in self.requests if request.url.path.endswith('/hof_claim_apple_purchase_recovery'))
        self.assertIsNone(json.loads(claim.content)['p_intent'])

    def test_no_owned_original_is_recovery_needed_without_provider_or_financial_action(self):
        self.fail_rpc='hof_claim_apple_purchase_recovery';self.rpc_error_code='55000'
        result=self.request();self.assertEqual(result['status'],409)
        self.assertEqual(self.events,[]);self.assertEqual(self.rpc_names,['hof_claim_apple_purchase_recovery'])
        self.assertNotIn('PRIVATE',json.dumps(result))

    def test_authentication_budget_and_bad_config_fail_before_provider(self):
        self.assertEqual(self.request(authorization='')['status'],401);self.assertEqual(self.requests,[])
        self.auth_code=401;self.assertEqual(self.request()['status'],401);self.assertEqual(self.rpc_names,[])
        self.auth_code=200;self.claimed=False
        self.assertEqual(self.request()['status'],429);self.assertEqual(self.rpc_names,['hof_claim_apple_purchase_recovery'])
        self.rpc_names.clear();self.settings['NATIVE_APPLE_API_PRIVATE_KEY']='invalid'
        self.assertEqual(self.request()['status'],503);self.assertEqual(self.rpc_names,[]);self.assertEqual(self.events,[])

    def test_foreign_malformed_or_expired_context_cannot_reach_apple_or_finish_another_lease(self):
        for changes in ({'userId':fixtures.OTHER},{'intentId':fixtures.OTHER},{'environment':'Production'},
                        {'appAccountToken':'bad'},{'leaseToken':'bad'},{'requestHash':'bad'}, {'productId':'other'},
                        {'leaseUntil':'2000-01-01T00:00:00Z'},{'originalTransactionId':'http://untrusted'},
                        {'expiresAt':'2000-01-01T00:00:00Z'},{'applePurchaseRecoveryVersion':True}):
            self.rpc_names.clear();self.claim_changes=changes
            with self.subTest(changes=changes):
                result=self.request();self.assertEqual(result['status'],503)
                self.assertEqual(self.rpc_names,['hof_claim_apple_purchase_recovery']);self.assertEqual(self.events,[])

    def test_provider_and_lost_apply_failures_never_repeat_request_or_start_charge(self):
        self.code=503;result=self.request();self.assertEqual(result['status'],503)
        self.assertEqual(self.rpc_names,['hof_claim_apple_purchase_recovery','hof_prepare_apple_entitlement_check','hof_finish_apple_purchase_recovery'])
        self.assertEqual(len(self.events),1)
        self.rpc_names.clear();self.events.clear();self.code=200;self.fail_rpc='hof_apply_apple_entitlement'
        result=self.request();self.assertEqual(result['status'],503);self.assertNotIn('PRIVATE',json.dumps(result))
        self.assertEqual(self.rpc_names.count('hof_apply_apple_entitlement'),1);self.assertEqual(len(self.events),1)
        self.assertEqual(self.rpc_names[-1],'hof_finish_apple_purchase_recovery')

    def test_lost_finish_does_not_hide_verified_result_or_retry_housekeeping(self):
        self.fail_rpc='hof_finish_apple_purchase_recovery';result=self.request()
        self.assertEqual(result['status'],200);self.assertFalse(result['payload']['purchaseStarted'])
        self.assertEqual(self.rpc_names.count('hof_finish_apple_purchase_recovery'),1)


if __name__=='__main__':unittest.main()
