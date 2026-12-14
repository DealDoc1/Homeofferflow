"""Exact base-plan identity and no-retry private reservation v2."""
from dataclasses import replace
from datetime import datetime,timezone,timedelta
import hashlib,json,unittest
from unittest.mock import Mock
from lib import google_native_purchase_reservation as service,native_purchase_reservation as legacy
from lib.store_purchase_ownership import StoreAccountIdentity

OWNER='11111111-1111-4111-8111-111111111111'
TOKEN='22222222-2222-4222-8222-222222222222'
OTHER='33333333-3333-4333-8333-333333333333'
INTENT='44444444-4444-4444-8444-444444444444'
ENV={'NATIVE_GOOGLE_ENVIRONMENT':'Production','NATIVE_GOOGLE_AGENT_MONTHLY_PRODUCT_ID':'hof.subscription',
 'NATIVE_GOOGLE_AGENT_ANNUAL_PRODUCT_ID':'hof.subscription','NATIVE_GOOGLE_AGENT_MONTHLY_BASE_PLAN_ID':'monthly',
 'NATIVE_GOOGLE_AGENT_ANNUAL_BASE_PLAN_ID':'annual'}


def receipt(args):
    now=datetime.now(timezone.utc)
    return {'nativePurchaseReservationVersion':2,'userId':args['p_owner'],'appAccountToken':args['p_app_account_token'],
        'intentId':INTENT,'requestHash':args['p_request_hash'],'environment':args['p_environment'],'store':'google',
        'productId':args['p_product_id'],'basePlanId':args['p_base_plan_id'],'billing':args['p_billing'],
        'created':True,'createdAt':now.isoformat(),'expiresAt':(now+timedelta(days=1)).isoformat(),'startedAt':None}


class GoogleNativeReservationTests(unittest.TestCase):
    def setUp(self):self.account=StoreAccountIdentity(OWNER,TOKEN,'2026-12-10T00:00:00Z')
    def reserve(self,rpc=None,**changes):
        return service.reserve(changes.get('owner',OWNER),changes.get('account',self.account),changes.get('environment','Production'),
            changes.get('billing','monthly'),rpc or (lambda name,args:receipt(args)),env=changes.get('env',ENV))

    def test_exact_shared_product_base_plan_is_frozen_and_not_launch_permission(self):
        rpc=Mock(side_effect=lambda name,args:receipt(args));result=self.reserve(rpc)
        args=rpc.call_args.args[1];self.assertEqual(rpc.call_args.args[0],'hof_reserve_google_purchase_v2')
        self.assertEqual((result.product_id,result.google_base_plan_id,result.billing),('hof.subscription','monthly','monthly'))
        expected={'namespace':'hof.native-google-purchase.v2','owner':OWNER,'token':TOKEN,'store':'google',
            'environment':'Production','billing':'monthly','product':'hof.subscription','basePlan':'monthly'}
        self.assertEqual(args['p_request_hash'],hashlib.sha256(json.dumps(expected,sort_keys=True,separators=(',',':')).encode()).hexdigest())
        self.assertFalse(result.store_launch_available);self.assertNotIn(TOKEN,repr(result));self.assertEqual(rpc.call_count,1)

    def test_monthly_annual_changed_base_environment_and_owner_have_distinct_identities(self):
        first=self.reserve();self.assertEqual(first.request_hash,self.reserve().request_hash)
        changed=self.reserve(env={**ENV,'NATIVE_GOOGLE_AGENT_MONTHLY_BASE_PLAN_ID':'monthly-new'})
        sandbox=self.reserve(environment='Sandbox',env={**ENV,'NATIVE_GOOGLE_ENVIRONMENT':'Sandbox'})
        other=self.reserve(owner=OTHER,account=replace(self.account,user_id=OTHER))
        self.assertEqual(len({first.request_hash,self.reserve(billing='annual').request_hash,changed.request_hash,sandbox.request_hash,other.request_hash}),5)
        self.assertEqual(self.reserve(billing='annual').google_base_plan_id,'annual')

    def test_invalid_identity_catalog_environment_and_bill_do_not_reach_rpc(self):
        for change in ({'owner':OTHER},{'account':{}},{'billing':'unknown'},{'environment':'Sandbox'},
            {'env':{}},{'env':{**ENV,'NATIVE_GOOGLE_AGENT_ANNUAL_BASE_PLAN_ID':'monthly'}},
            {'env':{**ENV,'NATIVE_GOOGLE_AGENT_MONTHLY_BASE_PLAN_ID':''}},
            {'env':{**ENV,'NATIVE_GOOGLE_AGENT_MONTHLY_PRODUCT_ID':'sk_test_private'}}):
            rpc=Mock()
            with self.subTest(change=change),self.assertRaises(legacy.NativeReservationError):self.reserve(rpc,**change)
            rpc.assert_not_called()

    def test_v1_or_changed_plan_or_identity_reply_is_not_a_v2_reservation(self):
        for change in ({'nativePurchaseReservationVersion':1},{'nativePurchaseReservationVersion':True},
            {'basePlanId':None},{'basePlanId':'annual'},{'userId':OTHER},{'appAccountToken':OTHER},
            {'billing':'annual'},{'requestHash':'f'*64},{'store':'apple'},{'environment':'Sandbox'},{'created':1},
            {'expiresAt':'2026-12-01T00:00:00Z'},{'startedAt':'9999-12-31T00:00:00Z'}):
            with self.subTest(change=change),self.assertRaises(legacy.NativeReservationError):
                self.reserve(lambda name,args:{**receipt(args),**change})

    def test_lost_reply_is_never_retried_or_resolved_with_a_different_namespace(self):
        rpc=Mock(side_effect=TimeoutError('PRIVATE_URL'))
        with self.assertRaises(legacy.NativeReservationError) as caught:self.reserve(rpc)
        self.assertEqual(rpc.call_count,1);self.assertNotIn('PRIVATE',str(caught.exception));self.assertIsNone(caught.exception.__cause__)

    def test_v2_identity_reuses_common_once_only_begin_and_safe_prestart_abandon(self):
        result=self.reserve();args={'nativePurchaseStartVersion':1,'userId':OWNER,'intentId':INTENT,'requestHash':result.request_hash,
            'newlyStarted':False,'startedAt':datetime.now(timezone.utc).isoformat()}
        self.assertFalse(legacy.begin(OWNER,result,Mock(return_value=args)))
        self.assertTrue(legacy.abandon_before_start(OWNER,result,Mock(return_value=True)))


if __name__=='__main__':unittest.main()
