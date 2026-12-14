"""Read-only native store discovery through the real billing handler; no purchases."""
from copy import deepcopy
import json
import unittest
from unittest.mock import patch

import httpx
from lib import agent_subscription as policy
from lib import native_purchase_eligibility as service
from tests.test_subscription_lifecycle_security import portal as api

OWNER='11111111-1111-4111-8111-111111111111'
OTHER='22222222-2222-4222-8222-222222222222'
PENDING={'id':'44444444-4444-4444-8444-444444444444','owner_id':OWNER,'closed_at':None}
ENV={name:'hof.'+store+'.'+billing for store,names in service.PRODUCT_ENV.items() for billing,name in zip(('monthly','annual'),names)}
CLIENT=httpx.Client


def projection(status=None, *, source='legacy', verification=False):
    row=None if status is None else {'role':'agent','plan':'agent_starter_monthly','status':status,'packet_limit':10,
        'trial_ends_at':None,'current_period_end':'2099-01-01T00:00:00Z','cancel_at_period_end':False,'cancel_at':None}
    return {'effectiveSubscriptionVersion':1,'userId':OWNER,'source':source if row else 'none',
            'subscription':row,'verificationRequired':verification}


class NativePurchaseEligibilityTests(unittest.TestCase):
    def test_apple_recovery_capability_requires_exact_flag_and_configured_apple_products(self):
        settings={**ENV,'ENABLE_NATIVE_APPLE_PURCHASE_RECOVERY':'true'}
        result,calls=self.request(snapshot=projection(),pending=[],env=settings)
        self.assertEqual(result['status'],200)
        self.assertIs(result['payload']['appleRecoveryAvailable'],True)
        self.assertEqual(result['payload']['appleRecoveryVersion'],1)
        self.assertFalse(result['payload']['purchaseAvailable']);self.assertFalse(result['payload']['restoreAvailable'])
        self.assertEqual(len(calls),3)
        for env in ({**ENV,'ENABLE_NATIVE_APPLE_PURCHASE_RECOVERY':'TRUE'},ENV,{'ENABLE_NATIVE_APPLE_PURCHASE_RECOVERY':'true'}):
            result,_=self.request(snapshot=projection(),pending=[],env=env)
            self.assertNotIn('appleRecoveryAvailable',result['payload'])
        path='/api/create-billing-portal?scope=native_purchase_eligibility&nativePurchaseEligibilityVersion=1&store=google'
        result,_=self.request(snapshot=projection(),pending=[],env=settings,path=path)
        self.assertNotIn('appleRecoveryAvailable',result['payload'])

    def test_pending_apple_capability_requires_both_exact_flags_and_never_enables_purchases(self):
        settings={**ENV,'ENABLE_NATIVE_APPLE_PURCHASE_RECOVERY':'true','ENABLE_NATIVE_APPLE_PURCHASE_CONFIRMATION':'true'}
        for snapshot,pending in ((projection(),[PENDING]),(projection('free_admin'),[])):
            result,calls=self.request(snapshot=snapshot,pending=pending,env=settings)
            self.assertEqual(result['status'],200)
            self.assertEqual(result['payload']['applePendingRecoveryVersion'],1)
            self.assertIs(result['payload']['applePendingRecoveryAvailable'],True)
            self.assertEqual(result['payload']['appleQueueContextVersion'],2)
            self.assertEqual(result['payload']['appleQueueConfirmationVersion'],1)
            self.assertIs(result['payload']['appleQueueRecoveryAvailable'],True)
            self.assertFalse(result['payload']['purchaseAvailable']);self.assertFalse(result['payload']['restoreAvailable'])
            self.assertTrue(all(call.url.host=='fictional.invalid' for call in calls))
        for changes in ({'ENABLE_NATIVE_APPLE_PURCHASE_RECOVERY':'TRUE'}, {'ENABLE_NATIVE_APPLE_PURCHASE_CONFIRMATION':'TRUE'},
                {'ENABLE_NATIVE_APPLE_PURCHASE_RECOVERY':''}, {'ENABLE_NATIVE_APPLE_PURCHASE_CONFIRMATION':''},
                {name:'' for name in service.PRODUCT_ENV['apple']}):
            result,_=self.request(snapshot=projection(),pending=[],env={**settings,**changes})
            self.assertNotIn('applePendingRecoveryAvailable',result['payload'])
            self.assertNotIn('appleQueueRecoveryAvailable',result['payload'])
        result,_=self.request(snapshot=projection(),pending=[],env=settings,
            path='/api/create-billing-portal?scope=native_purchase_eligibility&nativePurchaseEligibilityVersion=1&store=google')
        self.assertNotIn('applePendingRecoveryAvailable',result['payload'])

    def request(self,*,snapshot=None,pending=None,path=None,env=None,authenticated=True,failure=False):
        calls=[]
        def respond(request):
            calls.append(request)
            self.assertEqual(request.url.host,'fictional.invalid')
            if request.url.path=='/auth/v1/user':
                self.assertEqual(request.method,'GET')
                return httpx.Response(200 if authenticated else 401,json={'id':OWNER,'email':'private@example.test'})
            if failure:raise httpx.ReadTimeout('PRIVATE_PROVIDER_URL_OR_KEY')
            if request.url.path=='/rest/v1/rpc/hof_effective_agent_subscription':
                self.assertEqual(request.method,'POST')
                self.assertEqual(json.loads(request.content),{'p_owner':OWNER})
                self.assertEqual(dict(request.url.params),{})
                return httpx.Response(200,json=deepcopy(snapshot))
            self.assertEqual(request.method,'GET')
            self.assertEqual(request.url.path,'/rest/v1/hof_subscription_checkout_intents')
            self.assertEqual(dict(request.url.params),{'owner_id':'eq.'+OWNER,'closed_at':'is.null','select':'id,owner_id,closed_at','limit':'2'})
            return httpx.Response(200,json=deepcopy(pending))
        handler=object.__new__(api.handler)
        handler.path=path or '/api/create-billing-portal?scope=native_purchase_eligibility&nativePurchaseEligibilityVersion=1&store=apple'
        handler.headers={'authorization':'Bearer fictional-user'}
        result={};handler._json=lambda status,payload:result.update(status=status,payload=payload)
        with patch.multiple(api,STRIPE_SECRET_KEY='',SUPABASE_URL='https://fictional.invalid',SUPABASE_SERVICE_ROLE_KEY='private-fixture'),patch.dict(service.os.environ,ENV if env is None else env,clear=True),patch.object(api.httpx,'Client',side_effect=lambda **options:CLIENT(transport=httpx.MockTransport(respond),**options)):
            handler.do_GET()
        return result,calls

    def google_v2_settings(self):
        return {**ENV,'NATIVE_GOOGLE_ENVIRONMENT':'Production',
            'NATIVE_GOOGLE_AGENT_MONTHLY_PRODUCT_ID':'hof.subscription','NATIVE_GOOGLE_AGENT_ANNUAL_PRODUCT_ID':'hof.subscription',
            'NATIVE_GOOGLE_AGENT_MONTHLY_BASE_PLAN_ID':'monthly','NATIVE_GOOGLE_AGENT_ANNUAL_BASE_PLAN_ID':'annual'}

    def test_google_v2_shared_product_base_plans_are_read_only_and_v1_shape_stays_exact(self):
        path='/api/create-billing-portal?scope=native_purchase_eligibility&nativePurchaseEligibilityVersion=2&store=google'
        result,calls=self.request(snapshot=projection(),pending=[],path=path,env=self.google_v2_settings())
        self.assertEqual(result['status'],200);value=result['payload'];self.assertEqual(value['nativePurchaseEligibilityVersion'],2)
        self.assertEqual([r['basePlanId'] for r in value['products']],['monthly','annual'])
        self.assertEqual(len({r['productId'] for r in value['products']}),1)
        self.assertNotIn('googleRecoveryAvailable',value);self.assertFalse(value['purchaseAvailable']);self.assertFalse(value['restoreAvailable'])
        self.assertEqual(len(calls),3)
        settings={**ENV,**{flag:'true' for flag in ('ENABLE_NATIVE_GOOGLE_PURCHASE_RECOVERY','ENABLE_NATIVE_GOOGLE_COMPLETION','ENABLE_NATIVE_GOOGLE_ACKNOWLEDGEMENT')}}
        v1=path.replace('Version=2','Version=1')
        a,_=self.request(snapshot=projection(),pending=[],path=v1,env=ENV)
        b,_=self.request(snapshot=projection(),pending=[],path=v1,env=settings)
        self.assertEqual(a['payload'],b['payload']);self.assertNotIn('basePlanId',str(b['payload']))

    def test_google_v2_recovery_requires_all_exact_flags_and_configured_pairs(self):
        path='/api/create-billing-portal?scope=native_purchase_eligibility&nativePurchaseEligibilityVersion=2&store=google'
        flags=('ENABLE_NATIVE_GOOGLE_PURCHASE_RECOVERY','ENABLE_NATIVE_GOOGLE_COMPLETION','ENABLE_NATIVE_GOOGLE_ACKNOWLEDGEMENT')
        settings={**self.google_v2_settings(),**{flag:'true' for flag in flags}}
        result,_=self.request(snapshot=projection(),pending=[],path=path,env=settings)
        self.assertIs(result['payload']['googleRecoveryAvailable'],True);self.assertEqual(result['payload']['googleRecoveryVersion'],1)
        for flag in flags:
            result,_=self.request(snapshot=projection(),pending=[],path=path,env={**settings,flag:'TRUE'})
            self.assertNotIn('googleRecoveryAvailable',result['payload'])
        result,_=self.request(snapshot=projection(),pending=[],path=path,env={flag:'true' for flag in flags})
        self.assertFalse(result['payload']['productsConfigured']);self.assertNotIn('googleRecoveryAvailable',result['payload'])

    def test_google_v2_ambiguous_incomplete_or_secret_catalog_fails_before_effective_rpc(self):
        path='/api/create-billing-portal?scope=native_purchase_eligibility&nativePurchaseEligibilityVersion=2&store=google'
        for change in ({'NATIVE_GOOGLE_AGENT_ANNUAL_BASE_PLAN_ID':'monthly'},{'NATIVE_GOOGLE_AGENT_MONTHLY_BASE_PLAN_ID':''},
            {'NATIVE_GOOGLE_AGENT_MONTHLY_PRODUCT_ID':'sk_test_private'},{'NATIVE_GOOGLE_ENVIRONMENT':'unknown'}):
            result,calls=self.request(snapshot=projection(),pending=[],path=path,env={**self.google_v2_settings(),**change})
            self.assertEqual(result['status'],503);self.assertEqual(len(calls),1)
            self.assertNotIn('private',json.dumps(result))

    def test_configured_catalog_uses_verified_owner_without_prices_or_payment_capability(self):
        result,calls=self.request(snapshot=projection(),pending=[])
        self.assertEqual(result['status'],200)
        self.assertEqual(result['payload'],{'nativePurchaseEligibilityVersion':1,'userId':OWNER,'store':'apple','decision':'eligible',
            'productsConfigured':True,'products':[{'plan':'agent','billing':'monthly','productId':'hof.apple.monthly'},
                {'plan':'agent','billing':'annual','productId':'hof.apple.annual'}],'purchaseAvailable':False,'restoreAvailable':False})
        self.assertEqual(len(calls),3)
        self.assertNotIn('private',json.dumps(result));self.assertNotIn('price',json.dumps(result).lower())

    def test_both_stores_use_separate_server_mappings_and_absent_config_never_invents_products(self):
        for store in ('apple','google'):
            path='/api/create-billing-portal?scope=native_purchase_eligibility&nativePurchaseEligibilityVersion=1&store='+store
            result,_=self.request(snapshot=projection(),pending=[],path=path)
            self.assertTrue(all('.'+store+'.' in row['productId'] for row in result['payload']['products']))
            result,_=self.request(snapshot=projection(),pending=[],path=path,env={})
            self.assertEqual(result['payload']['products'],[]);self.assertIs(result['payload']['productsConfigured'],False)
            self.assertIs(result['payload']['purchaseAvailable'],False);self.assertIs(result['payload']['restoreAvailable'],False)

    def test_all_current_statuses_share_the_existing_access_and_duplicate_purchase_rules(self):
        for status in (*policy.RECOVERABLE_SUBSCRIPTION_STATUSES,*policy.INACTIVE_SUBSCRIPTION_STATUSES):
            with self.subTest(status=status):
                result,calls=self.request(snapshot=projection(status),pending=[])
                self.assertEqual(result['status'],200)
                decision='has_access' if status in policy.ACCESS_SUBSCRIPTION_STATUSES else 'billing_recovery_required' if status in policy.RECOVERABLE_SUBSCRIPTION_STATUSES else 'eligible'
                self.assertEqual(result['payload']['decision'],decision)
                self.assertEqual(len(calls),3 if decision=='eligible' else 2)
                self.assertIs(result['payload']['purchaseAvailable'],False)

    def test_unresolved_checkout_blocks_even_if_old_or_expired_time_is_present(self):
        result,_=self.request(snapshot=projection(),pending=[{**PENDING,'expires_at':'2020-01-01T00:00:00Z'}])
        self.assertEqual(result['payload']['decision'],'checkout_pending')
        self.assertNotIn('expires_at',json.dumps(result));self.assertNotIn(PENDING['id'],json.dumps(result))

    def test_malformed_unknown_or_foreign_effective_snapshot_is_not_eligibility(self):
        bad=[None,{},[None],projection('active',source='unknown'),
             {**projection(),'userId':OTHER},{**projection(),'effectiveSubscriptionVersion':True},
             {key:value for key,value in projection().items() if key!='subscription'},projection('PRIVATE_UNKNOWN')]
        for value in bad:
            result,calls=self.request(snapshot=value,pending=[])
            self.assertEqual(result['status'],503);self.assertNotIn('decision',result['payload']);self.assertEqual(len(calls),2)
            self.assertNotIn('PRIVATE',json.dumps(result))

    def test_apple_only_access_and_uncertain_store_recovery_use_the_shared_snapshot(self):
        for value,decision in [(projection('active',source='apple'),'has_access'),
                               (projection('active',source='google'),'has_access'),
                               (projection(verification=True),'billing_recovery_required'),
                               (projection('canceled',verification=True),'billing_recovery_required')]:
            result,calls=self.request(snapshot=value,pending=[])
            self.assertEqual(result['status'],200);self.assertEqual(result['payload']['decision'],decision)
            self.assertEqual(len(calls),2)
            self.assertFalse(result['payload']['purchaseAvailable']);self.assertFalse(result['payload']['restoreAvailable'])
            self.assertNotIn('/hof_subscriptions',str([str(call.url) for call in calls]))

    def test_pending_checkout_reply_requires_exact_owned_unclosed_singleton_identity(self):
        for pending in (None,{},[None],[{}],[PENDING,PENDING],[{**PENDING,'owner_id':OTHER}],
            [{**PENDING,'closed_at':'2026-12-01T00:00:00Z'}],[{**PENDING,'id':'bad'}]):
            result,_=self.request(snapshot=projection(),pending=pending)
            self.assertEqual(result['status'],503);self.assertNotIn('decision',result['payload'])

    def test_no_store_key_setting_or_untrusted_flag_can_enable_purchase_or_restore(self):
        result,_=self.request(snapshot=projection(),pending=[],env={**ENV,'ENABLE_NATIVE_STORE_PURCHASES':'true','ENABLE_NATIVE_STORE_RESTORE':'true'})
        self.assertIs(result['payload']['purchaseAvailable'],False);self.assertIs(result['payload']['restoreAvailable'],False)

    def test_partial_duplicated_invalid_or_secret_like_product_ids_are_not_exposed(self):
        monthly,annual=service.PRODUCT_ENV['apple']
        for env in ({monthly:'one'},{monthly:'same',annual:'same'}, {**ENV,monthly:'https://store.invalid'},
            {**ENV,monthly:'sk_test_PRIVATE'},{**ENV,monthly:'price_wrong_provider'},{**ENV,monthly:'line\nbreak'}, {**ENV,monthly:'a'*256}):
            result,calls=self.request(snapshot=projection(),pending=[],env=env)
            self.assertEqual(result['status'],503);self.assertNotIn('PRIVATE',json.dumps(result));self.assertEqual(len(calls),1)

    def test_forged_owner_duplicate_query_unknown_platform_or_version_fail_before_auth(self):
        base='/api/create-billing-portal?scope=native_purchase_eligibility&nativePurchaseEligibilityVersion=1&store=apple'
        for path in (base+'&userId='+OTHER,base+'&store=google',base.replace('=apple','=web'),base.replace('Version=1','Version=2'),base+'&scope=native_billing_history'):
            result,calls=self.request(path=path)
            self.assertEqual(result['status'],400);self.assertEqual(calls,[])

    def test_authentication_and_transport_failures_do_not_create_or_leak_billing_state(self):
        result,calls=self.request(authenticated=False)
        self.assertEqual(result['status'],401);self.assertEqual(len(calls),1)
        result,_=self.request(snapshot=projection(),pending=[],failure=True)
        self.assertEqual(result['status'],503);self.assertNotIn('PRIVATE',json.dumps(result))


if __name__=='__main__':unittest.main()
