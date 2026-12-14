"""Reservation types and no automatic effect retries; no provider calls."""
from dataclasses import FrozenInstanceError, replace
from datetime import datetime, timedelta, timezone
import unittest
from unittest.mock import Mock
from lib import native_purchase_reservation as service
from lib.store_purchase_ownership import StoreAccountIdentity

OWNER='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
TOKEN='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
INTENT='cccccccc-cccc-4ccc-8ccc-cccccccccccc'
OTHER='dddddddd-dddd-4ddd-8ddd-dddddddddddd'
ENV={'NATIVE_APPLE_ENVIRONMENT':'Sandbox','NATIVE_GOOGLE_ENVIRONMENT':'Sandbox',
     'NATIVE_APPLE_AGENT_MONTHLY_PRODUCT_ID':'qa.apple.monthly','NATIVE_APPLE_AGENT_ANNUAL_PRODUCT_ID':'qa.apple.annual',
     'NATIVE_GOOGLE_AGENT_MONTHLY_PRODUCT_ID':'qa.google.monthly','NATIVE_GOOGLE_AGENT_ANNUAL_PRODUCT_ID':'qa.google.annual'}


def receipt(arguments):
    now=datetime.now(timezone.utc)
    return {'nativePurchaseReservationVersion':1,'intentId':INTENT,'userId':arguments['p_owner'],
            'requestHash':arguments['p_request_hash'],'appAccountToken':arguments['p_app_account_token'],
            'store':arguments['p_store'],'environment':arguments['p_environment'],'productId':arguments['p_product_id'],
            'billing':arguments['p_billing'],'createdAt':now.isoformat(),'expiresAt':(now+timedelta(hours=24)).isoformat(),
            'startedAt':None,'created':True}


class NativePurchaseReservationTests(unittest.TestCase):
    def setUp(self):self.account=StoreAccountIdentity(OWNER,TOKEN,'2026-12-10T12:00:00Z')
    def reserve(self,rpc=None,store='apple',billing='monthly',env=None,account=None):
        return service.reserve(OWNER,self.account if account is None else account,store,'Sandbox',billing,
                               rpc or (lambda _,arguments:receipt(arguments)),env=ENV if env is None else env)

    def test_server_product_account_and_domain_hash_are_stable_and_private(self):
        rpc=Mock(side_effect=lambda _,arguments:{**receipt(arguments),'storeLaunchAvailable':True})
        first=self.reserve(rpc);second=self.reserve(rpc)
        self.assertEqual(first.request_hash,second.request_hash)
        self.assertEqual(rpc.call_args.args[0],'hof_reserve_native_purchase')
        self.assertEqual(rpc.call_args.args[1]['p_product_id'],'qa.apple.monthly')
        self.assertEqual(rpc.call_args.args[1]['p_app_account_token'],TOKEN)
        self.assertFalse(first.store_launch_available);self.assertNotIn(TOKEN,repr(first))
        self.assertEqual(len({first.request_hash,self.reserve(store='google').request_hash,self.reserve(billing='annual').request_hash}),3)
        with self.assertRaises(FrozenInstanceError):first.product_id='changed'

    def test_no_untrusted_owner_product_store_or_environment_reaches_rpc(self):
        cases=[{'account':{}},{'account':replace(self.account,user_id=OTHER)},{'store':'other'}, {'billing':'unknown'},
               {'env':{}},{'env':{**ENV,'NATIVE_APPLE_ENVIRONMENT':'Production'}},
               {'env':{**ENV,'NATIVE_APPLE_AGENT_MONTHLY_PRODUCT_ID':'sk_test_PRIVATE'}}]
        for changes in cases:
            rpc=Mock()
            with self.subTest(fields=list(changes)),self.assertRaises(service.NativeReservationError):self.reserve(rpc,**changes)
            rpc.assert_not_called()

    def test_missing_foreign_or_malformed_reservation_reply_is_not_permission(self):
        for change in ({'userId':OTHER},{'intentId':'bad'},{'requestHash':'bad'}, {'appAccountToken':OTHER},
                       {'nativePurchaseReservationVersion':True},{'store':'google'},{'productId':'other'},
                       {'created':'true'},{'expiresAt':'2020-01-01T00:00:00Z'},{'startedAt':'bad'},
                       {'startedAt':'9999-12-31T12:00:00Z'}):
            with self.subTest(fields=list(change)),self.assertRaises(service.NativeReservationError):
                self.reserve(lambda _,arguments:{**receipt(arguments),**change})
        for value in (None,[],{}):
            with self.assertRaises(service.NativeReservationError):self.reserve(lambda *_:value)

    def test_begin_requires_exact_response_and_lost_reply_does_not_automatically_relaunch(self):
        reservation=self.reserve()
        def started(newly):return {'nativePurchaseStartVersion':1,'intentId':INTENT,'userId':OWNER,
                                  'requestHash':reservation.request_hash,'startedAt':datetime.now(timezone.utc).isoformat(),'newlyStarted':newly}
        rpc=Mock(side_effect=[RuntimeError('PRIVATE provider URL'),started(False)])
        with self.assertRaises(service.NativeReservationError) as error:service.begin(OWNER,reservation,rpc)
        self.assertEqual(rpc.call_count,1);self.assertNotIn('PRIVATE',str(error.exception));self.assertIsNone(error.exception.__cause__)
        self.assertFalse(service.begin(OWNER,reservation,rpc));self.assertEqual(rpc.call_count,2)
        self.assertTrue(service.begin(OWNER,reservation,Mock(return_value=started(True))))
        for change in ({'newlyStarted':'true'},{'userId':OTHER},{'requestHash':'bad'},{'nativePurchaseStartVersion':True}):
            with self.assertRaises(service.NativeReservationError):service.begin(OWNER,reservation,Mock(return_value={**started(True),**change}))

    def test_abandon_requires_real_boolean_and_owned_exact_identity(self):
        reservation=self.reserve()
        for value in (True,False):
            rpc=Mock(return_value=value)
            self.assertIs(service.abandon_before_start(OWNER,reservation,rpc),value)
            rpc.assert_called_once_with('hof_abandon_unstarted_native_purchase',{
                'p_owner':OWNER,'p_intent':INTENT,'p_request_hash':reservation.request_hash,'p_app_account_token':TOKEN})
        for value in (None,{},'true',1):
            with self.assertRaises(service.NativeReservationError):service.abandon_before_start(OWNER,reservation,Mock(return_value=value))
        for action in (service.begin,service.abandon_before_start):
            rpc=Mock()
            with self.assertRaises(service.NativeReservationError):action(OTHER,reservation,rpc)
            rpc.assert_not_called()

    def test_lost_reservation_reply_has_no_automatic_retry_or_generated_fallback(self):
        rpc=Mock(side_effect=RuntimeError('PRIVATE database URL'))
        with self.assertRaises(service.NativeReservationError) as error:self.reserve(rpc)
        rpc.assert_called_once();self.assertNotIn('PRIVATE',str(error.exception));self.assertIsNone(error.exception.__cause__)


if __name__=='__main__':unittest.main()
