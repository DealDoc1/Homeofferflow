"""Explicit unfinished-checkout replacement through the real authenticated route."""
import unittest
from copy import deepcopy
import httpx
from tests import test_subscription_checkout_coordination as common

OWNER=common.OWNER


class CheckoutReplacementTests(unittest.TestCase):
    setUp=common.SubscriptionCheckoutCoordinationTests.setUp
    request=common.SubscriptionCheckoutCoordinationTests.request
    calls=common.SubscriptionCheckoutCoordinationTests.calls
    session=common.SubscriptionCheckoutCoordinationTests.session
    complete=common.SubscriptionCheckoutCoordinationTests.complete

    def annual(self,intent=None):
        body={'plan':'agent','billing':'annual'}
        if intent is not None:body.update(replacePendingCheckout=True,pendingCheckoutIntentId=intent)
        return body

    def pending(self):
        self.assertEqual(self.request()['code'],200)
        result=self.request(self.annual())
        self.assertEqual(result['code'],409)
        recovery=result['data']['checkoutRecovery']
        self.assertEqual(recovery,{'version':1,'intentId':self.backend.intents[OWNER]['intentId'],'canReplace':True})
        return recovery['intentId']

    def expiration_calls(self):
        return [c for c in self.backend.calls if c[0]=='POST' and c[1].endswith('/expire')]

    def test_conflict_offers_exact_intent_but_does_not_expire_without_confirmation(self):
        self.pending()
        self.assertFalse(self.expiration_calls())
        self.assertEqual(len(self.backend.sessions),1)

    def test_exact_confirmed_replacement_expires_fresh_verifies_then_closes_before_creating_new_plan(self):
        intent=self.pending();old=self.session()['id']
        result=self.request(self.annual(intent))
        self.assertEqual(result['code'],200)
        self.assertNotEqual(result['data']['id'],old)
        self.assertEqual(self.backend.sessions[old]['session']['status'],'expired')
        expires=self.expiration_calls();self.assertEqual(len(expires),1)
        self.assertEqual(expires[0][2]['data'],{})
        self.assertTrue(expires[0][2]['headers']['Idempotency-Key'].startswith('hof.subscription-checkout.expire.v1.'))
        self.assertNotIn(OWNER,expires[0][2]['headers']['Idempotency-Key'])
        calls=self.backend.calls;at=calls.index(expires[0])
        self.assertEqual(calls[at+1][:2],('GET','/v1/checkout/sessions/'+old))
        self.assertEqual(calls[at+2][1],'/rest/v1/rpc/hof_close_subscription_checkout')
        self.assertEqual(self.calls('/v1/checkout/sessions','POST')[-1][2]['data']['line_items[0][price]'],'price_annual')

    def test_completed_subscription_during_confirmation_cannot_be_expired_or_replaced(self):
        intent=self.pending();self.complete('active')
        self.assertEqual(self.request(self.annual(intent))['code'],409)
        self.assertFalse(self.expiration_calls());self.assertEqual(len(self.backend.sessions),1)

    def test_completion_between_fresh_read_and_expire_is_refused_by_provider_without_new_checkout(self):
        intent=self.pending();old=self.session()['id']
        def transform(method,path,value):
            if method=='GET' and path=='/v1/checkout/sessions/'+old:self.complete('active')
            return value
        self.backend.transform=transform
        self.assertEqual(self.request(self.annual(intent))['code'],503)
        self.assertEqual(len(self.expiration_calls()),1)
        self.assertFalse(self.calls('/rest/v1/rpc/hof_close_subscription_checkout'))
        self.assertEqual(len(self.backend.sessions),1)

    def test_lost_expire_reply_retains_record_and_next_explicit_request_reconciles_actual_expiry(self):
        intent=self.pending()
        def transform(method,path,value):
            if method=='POST' and path.endswith('/expire'):raise httpx.ReadTimeout('PRIVATE_PROVIDER')
            return value
        self.backend.transform=transform
        self.assertEqual(self.request(self.annual(intent))['code'],503)
        self.assertEqual(self.backend.intents[OWNER]['intentId'],intent)
        self.assertEqual(len(self.backend.sessions),1)
        self.assertEqual(self.request(self.annual(intent))['code'],200)
        self.assertEqual(len(self.expiration_calls()),1)
        self.assertEqual(len(self.backend.sessions),2)

    def test_expire_reply_is_not_proof_when_fresh_get_still_reports_open(self):
        intent=self.pending();original=deepcopy(self.session())
        self.backend.transform=lambda method,path,value: original if method=='GET' and path=='/v1/checkout/sessions/'+original['id'] else value
        self.assertEqual(self.request(self.annual(intent))['code'],503)
        self.assertFalse(self.calls('/rest/v1/rpc/hof_close_subscription_checkout'))
        self.assertEqual(len(self.backend.sessions),1)

    def test_stale_consent_cannot_expire_a_newer_checkout(self):
        intent=self.pending()
        self.assertEqual(self.request(self.annual(intent))['code'],200)
        current=self.backend.intents[OWNER]['intentId']
        self.assertNotEqual(current,intent)
        result=self.request(self.annual(intent))
        self.assertEqual(result['code'],409);self.assertIn('previous checkout changed',result['data']['error'])
        self.assertEqual(self.backend.intents[OWNER]['intentId'],current)
        self.assertEqual(len(self.expiration_calls()),1)
        self.assertEqual(self.request(self.annual())['code'],200)
        self.assertEqual(len(self.backend.sessions),2)

    def test_same_terms_resume_without_unnecessary_expiration_even_with_matching_confirmation(self):
        self.request();intent=self.backend.intents[OWNER]['intentId']
        self.assertEqual(self.request({'plan':'agent','billing':'monthly','replacePendingCheckout':True,'pendingCheckoutIntentId':intent})['code'],200)
        self.assertFalse(self.expiration_calls());self.assertEqual(len(self.backend.sessions),1)

    def test_wrong_intent_and_new_current_subscription_stop_before_expiration(self):
        self.pending()
        result=self.request(self.annual(common.OTHER))
        self.assertEqual(result['code'],409);self.assertFalse(self.expiration_calls())
        states=iter([False,False,True])
        self.assertEqual(self.request(self.annual(self.backend.intents[OWNER]['intentId']),current=lambda _:next(states))['code'],409)
        self.assertFalse(self.expiration_calls())

    def test_malformed_confirmation_is_rejected_before_database_or_provider_work(self):
        for fields in ({'replacePendingCheckout':'true'},{'replacePendingCheckout':1},
            {'replacePendingCheckout':True},{'replacePendingCheckout':True,'pendingCheckoutIntentId':'bad'},
            {'replacePendingCheckout':True,'pendingCheckoutIntentId':'00000000-0000-0000-0000-000000000000'},
            {'pendingCheckoutIntentId':common.OTHER},{'replacePendingCheckout':False,'pendingCheckoutIntentId':common.OTHER}):
            with self.subTest(fields=fields):self.assertEqual(self.request({**self.annual(),**fields})['code'],400)
        self.assertFalse(self.backend.calls)


if __name__=='__main__':unittest.main()
