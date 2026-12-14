"""Real OAuth/provider observation before private completion; fixture SQL replies."""
from copy import deepcopy
from dataclasses import replace,asdict
from datetime import datetime,timezone
import json
import unittest
from unittest.mock import patch
from lib import google_subscription_status as google
from lib import google_entitlement_completion as service
from tests import test_google_purchase_acknowledgement as acknowledgement
from tests import test_google_subscription_status as provider


class GoogleCompletionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):acknowledgement.GoogleAcknowledgementTests.setUpClass()

    def setUp(self):
        self.fixture=acknowledgement.GoogleAcknowledgementTests();self.fixture.setUp();self.addCleanup(self.fixture.doCleanups)
        self.env={**self.fixture.env,'ENABLE_NATIVE_GOOGLE_COMPLETION':'true'}
        self.calls=[];self.change={};self.lost=False;self.saved=None

    def rpc(self,name,args):
        self.calls.append((name,deepcopy(args)))
        if name!='hof_apply_google_entitlement':return self.fixture.rpc(name,args)
        until=args['p_valid_until'];active=args['p_state'] in ('active','grace_period','canceled')
        result={'googleStoreEntitlementVersion':1,'userId':args['p_owner'],'intentId':args['p_intent'],
            'environment':args['p_environment'],'purchaseTokenSha256':args['p_token_sha256'],'productId':args['p_product'],
            'basePlanId':args['p_base_plan'],'billing':args['p_billing'],'state':args['p_state'],'acknowledged':args['p_acknowledged'],
            'validUntil':until,'checkedAt':args['p_checked_at'],'applied':True,'accessGranted':False,
            'productionAccessEligible':args['p_environment']=='Production' and args['p_acknowledged'] and active
                and datetime.fromisoformat(until)>datetime.now(timezone.utc)}
        self.saved=result
        if self.lost:raise TimeoutError('PRIVATE_SQL_REPLY '+provider.PURCHASE)
        return {**result,**self.change}

    def complete(self,**kwargs):
        return service.complete_owned_google(kwargs.get('user',{'id':provider.OWNER}),self.fixture.account,
            self.fixture.binding.purchase_token_sha256,self.rpc,env=kwargs.get('env',self.env))

    def test_actual_provider_acknowledgement_is_applied_before_lease_finish_without_public_access_claim(self):
        result=self.complete()
        self.assertTrue(result.applied);self.assertTrue(result.production_access_eligible);self.assertFalse(result.access_granted)
        names=[n for n,a in self.calls]
        self.assertEqual(names[-3:],['hof_confirm_google_purchase_acknowledgement','hof_apply_google_entitlement','hof_finish_store_verification'])
        args=self.calls[-2][1]
        self.assertEqual(args['p_check_nonce'],acknowledgement.NONCE);self.assertEqual(args['p_lease_token'],acknowledgement.LEASE)
        self.assertEqual(len(self.fixture.posts()),1)
        text=json.dumps(self.calls)+json.dumps(asdict(result))+repr(result)
        for value in (provider.PURCHASE,provider.ACCESS,self.fixture.fixture.fixture.pem):self.assertNotIn(value,text)

    def test_annual_actual_provider_and_encrypted_binding_use_the_annual_plan(self):
        owner_fixture=self.fixture.fixture;provider_fixture=owner_fixture.fixture
        provider_fixture.requests.clear()
        provider_fixture.value['lineItems'][0].update(productId='hof.google.annual',offerDetails={'basePlanId':'annual'})
        with patch.object(google.httpx,'HTTPTransport',return_value=provider_fixture.transport):
            owner_fixture.evidence=provider_fixture.read()
        owner_fixture.reservation=replace(owner_fixture.reservation,product_id='hof.google.annual',billing='annual')
        owner_fixture.stored=None;self.fixture.binding=owner_fixture.bind()
        self.fixture.value=deepcopy(provider_fixture.value);self.fixture.value['acknowledgementState']='ACKNOWLEDGEMENT_STATE_PENDING'
        result=self.complete()
        self.assertEqual(result.billing,'annual');self.assertEqual(result.base_plan_id,'annual');self.assertTrue(result.production_access_eligible)
        self.assertIn('/subscriptions/hof.google.annual/tokens/',str(self.fixture.posts()[0].url))

    def test_lost_post_reply_can_still_complete_using_fresh_actual_provider_get(self):
        self.fixture.post_mode='lost'
        self.assertTrue(self.complete().production_access_eligible);self.assertEqual(len(self.fixture.posts()),1)

    def test_lost_application_reply_is_not_automatically_retried_or_reported_completed(self):
        self.lost=True
        with self.assertRaises(service.GoogleCompletionError) as caught:self.complete()
        self.assertIsNotNone(self.saved);self.assertNotIn('PRIVATE',str(caught.exception));self.assertIsNone(caught.exception.__cause__)
        self.assertEqual(sum(n=='hof_apply_google_entitlement' for n,a in self.calls),1)
        self.assertEqual(self.calls[-1][0],'hof_finish_store_verification')

    def test_either_flag_off_prevents_all_database_and_provider_work(self):
        for changes in ({'ENABLE_NATIVE_GOOGLE_COMPLETION':'false'},{'ENABLE_NATIVE_GOOGLE_ACKNOWLEDGEMENT':'false'}):
            with self.assertRaises(service.GoogleCompletionError):self.complete(env={**self.env,**changes})
        self.assertEqual(self.calls,[]);self.assertEqual(self.fixture.requests,[])

    def test_foreign_auth_or_account_stops_before_provider_or_application(self):
        with self.assertRaises(service.GoogleCompletionError):self.complete(user={'id':provider.OTHER})
        self.assertEqual(self.calls,[]);self.assertEqual(self.fixture.requests,[])

    def test_foreign_expired_or_falsely_granted_application_receipt_is_rejected(self):
        for change in ({'userId':provider.OTHER},{'intentId':provider.OTHER},{'environment':'Sandbox'},
            {'purchaseTokenSha256':'c'*64},{'basePlanId':'annual'},{'state':'expired'},{'acknowledged':1},
            {'googleStoreEntitlementVersion':True},{'applied':1},{'accessGranted':True},
            {'productionAccessEligible':False},{'checkedAt':'2000-01-01T00:00:00Z'},{'validUntil':None}):
            self.calls.clear();self.fixture.calls.clear();self.fixture.requests.clear();self.fixture.issued=False;self.fixture.confirmed=None
            self.fixture.value['acknowledgementState']='ACKNOWLEDGEMENT_STATE_PENDING';self.change=change
            with self.subTest(change=change),self.assertRaises(service.GoogleCompletionError):self.complete()
            self.assertEqual(self.calls[-1][0],'hof_finish_store_verification')

    def test_current_expired_acknowledged_provider_status_reaches_refresh_without_access(self):
        self.fixture.value.update(subscriptionState='SUBSCRIPTION_STATE_EXPIRED',acknowledgementState='ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED')
        self.fixture.value['lineItems'][0]['expiryTime']='2026-01-01T00:00:00Z'
        self.fixture.value['startTime']='2025-12-01T00:00:00Z'
        result=self.complete();self.assertEqual(result.state,'expired');self.assertFalse(result.production_access_eligible)
        self.assertIsNone(result.valid_until);self.assertEqual(self.fixture.posts(),[])

    def test_pending_ack_can_refresh_no_access_but_never_manufacture_confirmed_proof(self):
        self.fixture.ack_on_post=False
        result=self.complete();self.assertFalse(result.production_access_eligible);self.assertFalse(result.acknowledged)
        self.assertFalse(any(n=='hof_confirm_google_purchase_acknowledgement' for n,a in self.calls))
        self.assertFalse(self.calls[-2][1]['p_acknowledged'])


if __name__=='__main__':unittest.main()
