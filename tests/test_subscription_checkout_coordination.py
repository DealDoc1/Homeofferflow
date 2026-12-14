"""Actual authenticated checkout handler with fictional HTTP, no billing effects."""
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from io import BytesIO
from pathlib import Path
import json
import threading
import unittest
from unittest.mock import patch

import httpx
from lib import subscription_checkout as coordinator
from tests.subscription_checkout_transport import MemoryCheckoutBackend
from tests.test_subscription_lifecycle_security import checkout as api

OWNER='11111111-1111-4111-8111-111111111111'
OTHER='22222222-2222-4222-8222-222222222222'


class SubscriptionCheckoutCoordinationTests(unittest.TestCase):
    def setUp(self):
        self.backend=MemoryCheckoutBackend()
        self.stack=self.enterContext(patch.multiple(api,STRIPE_SECRET_KEY='sk_test_fictional',
            AGENT_MONTHLY_PRICE_ID='price_monthly',AGENT_ANNUAL_PRICE_ID='price_annual',
            SUPABASE_URL='https://fictional.invalid',SUPABASE_SERVICE_ROLE_KEY='private-fictional'))
        self.enterContext(patch.object(api.httpx,'Client',self.backend.client))

    def request(self,body=None,current=None,owner=OWNER):
        body=body or {'plan':'agent','billing':'monthly','userId':OTHER,'email':'foreign@example.test'}
        raw=json.dumps(body).encode()
        request=object.__new__(api.handler)
        request.headers={'Content-Length':str(len(raw)),'authorization':'Bearer fictional','origin':'https://www.homeofferflow.com'}
        request.rfile=BytesIO(raw)
        request._require_supabase=lambda:None
        request._verified_user=lambda _:{'id':owner,'email':'agent@example.test'}
        request._has_current_subscription=current or (lambda _:False)
        request._has_current_legal_acceptance=lambda _:True
        request._record_checkout_redirect=lambda **_:None
        result={};request._json=lambda code,data:result.update(code=code,data=data)
        request.do_POST()
        return result

    def calls(self,path,method=None):
        return [c for c in self.backend.calls if c[1]==path and (method is None or c[0]==method)]

    def session(self):
        return next(iter(self.backend.sessions.values()))['session']

    def expire(self):
        item=self.backend.intents[OWNER]
        created=datetime.now(timezone.utc)-timedelta(hours=25)
        item.update(createdAt=created.isoformat(),expiresAt=(created+timedelta(hours=24)).isoformat())
        self.session().update(status='expired',expires_at=int((created+timedelta(hours=24)).timestamp()))

    def complete(self,status):
        session=self.session()
        session.update(status='complete',subscription='sub_fictional',customer='cus_fictional',url=None)
        self.backend.subscriptions['sub_fictional']={'id':'sub_fictional','object':'subscription','customer':'cus_fictional',
            'livemode':False,'metadata':deepcopy(session['metadata']),'status':status}

    def test_verified_identity_fixed_parameters_and_fresh_open_session_preserve_public_contract(self):
        result=self.request()
        self.assertEqual(result['code'],200)
        self.assertEqual(set(result['data']),{'url','id','launch','trialDays','brokerage'})
        self.assertIn('#fid_fixture',result['data']['url'])
        calls=self.calls('/v1/checkout/sessions','POST');self.assertEqual(len(calls),1)
        form=calls[0][2]['data'];key=calls[0][2]['headers']['Idempotency-Key']
        self.assertEqual(form['client_reference_id'],OWNER)
        self.assertEqual(form['metadata[user_id]'],OWNER)
        self.assertEqual(form['customer_email'],'agent@example.test')
        self.assertEqual(form['metadata[legal_policy_version]'],api.LEGAL_POLICY_VERSION)
        self.assertEqual(form['metadata[checkout_intent_id]'],self.backend.intents[OWNER]['intentId'])
        self.assertEqual(form['metadata[checkout_request_hash]'],form['subscription_data[metadata][checkout_request_hash]'])
        self.assertTrue(key.startswith('hof.subscription-checkout.v1.'));self.assertLess(len(key),255)
        self.assertNotIn(OWNER,key);self.assertNotIn('agent@',key)
        paths=[p for _,p,_ in self.backend.calls]
        self.assertLess(paths.index('/rest/v1/rpc/hof_attach_subscription_checkout_session'),paths.index('/v1/checkout/sessions/'+result['data']['id']))
        self.assertTrue(self.calls('/v1/checkout/sessions/'+result['data']['id']+'/line_items'))

    def test_server_recovery_instructions_match_the_exact_safe_ondemand_messages(self):
        source=(Path(__file__).resolve().parents[1]/'ondemand.html').read_text()
        for message in (coordinator.UNCERTAIN,coordinator.RECOVER,coordinator.CONFLICT,coordinator.CHANGED):
            self.assertIn(json.dumps(message),source)
            self.assertLessEqual(len(message),220)

    def test_repeated_request_resumes_bound_session_without_another_provider_post(self):
        first=self.request();second=self.request()
        self.assertEqual(first,second)
        self.assertEqual(len(self.calls('/v1/checkout/sessions','POST')),1)
        self.assertEqual(len(self.backend.sessions),1)

    def test_simultaneous_requests_that_all_saw_no_subscription_share_one_provider_identity(self):
        barrier=threading.Barrier(12)
        def run(_):
            count=0
            def current(_owner):
                nonlocal count
                count+=1
                if count==1:barrier.wait(timeout=5)
                return False
            return self.request(current=current)
        with ThreadPoolExecutor(max_workers=12) as pool:results=list(pool.map(run,range(12)))
        self.assertEqual([r['code'] for r in results],[200]*12)
        self.assertEqual(len({r['data']['id'] for r in results}),1)
        self.assertEqual(len(self.backend.sessions),1);self.assertEqual(len(self.backend.keys),1)

    def test_lost_create_reply_retains_intent_and_explicit_retry_uses_exact_provider_key_and_form(self):
        failed=False
        def transform(method,path,value):
            nonlocal failed
            if method=='POST' and path=='/v1/checkout/sessions' and not failed:
                failed=True;raise httpx.ReadTimeout('PRIVATE_PROVIDER_SECRET')
            return value
        self.backend.transform=transform
        first=self.request();self.assertEqual(first['code'],503);self.assertNotIn('PRIVATE',json.dumps(first))
        self.assertIsNone(self.backend.intents[OWNER]['sessionId'])
        self.assertEqual(len(self.calls('/v1/checkout/sessions','POST')),1,'No automatic retry')
        self.assertEqual(self.request()['code'],200)
        attempts=self.calls('/v1/checkout/sessions','POST')
        self.assertEqual(attempts[0][2]['data'],attempts[1][2]['data'])
        self.assertEqual(attempts[0][2]['headers'],attempts[1][2]['headers'])
        self.assertEqual(len(self.backend.sessions),1)

    def test_lost_binding_reply_withholds_url_and_next_request_fetches_bound_session(self):
        failed=False
        def transform(method,path,value):
            nonlocal failed
            if path.endswith('/hof_attach_subscription_checkout_session') and not failed:
                failed=True;raise RuntimeError('PRIVATE_ATTACH_URL')
            return value
        self.backend.transform=transform
        self.assertEqual(self.request()['code'],503)
        self.assertIsNotNone(self.backend.intents[OWNER]['sessionId'])
        self.assertEqual(self.request()['code'],200)
        self.assertEqual(len(self.calls('/v1/checkout/sessions','POST')),1)

    def test_cached_open_create_response_cannot_hide_current_completed_active_subscription(self):
        def lost(method,path,value):
            if method=='POST' and path=='/v1/checkout/sessions':raise httpx.ReadTimeout('fictional')
            return value
        self.backend.transform=lost;self.assertEqual(self.request()['code'],503)
        self.complete('active');self.backend.transform=lambda method,path,value:value
        self.assertEqual(self.request()['code'],409)
        self.assertEqual(len(self.backend.sessions),1)
        self.assertFalse(self.calls('/rest/v1/rpc/hof_close_subscription_checkout'))

    def test_open_checkout_for_different_terms_never_returns_wrong_plan_or_creates_another_session(self):
        self.assertEqual(self.request()['code'],200)
        result=self.request({'plan':'agent','billing':'annual'})
        self.assertEqual(result['code'],409);self.assertNotIn('url',result['data'])
        self.assertIn('different plan details',result['data']['error'])
        self.assertEqual(len(self.backend.sessions),1)

    def test_unbound_different_terms_cannot_replay_a_different_provider_request(self):
        self.backend.transform=lambda method,path,value: (_ for _ in ()).throw(httpx.ReadTimeout('fictional')) if method=='POST' and path=='/v1/checkout/sessions' else value
        self.assertEqual(self.request()['code'],503)
        self.assertEqual(self.request({'plan':'agent','billing':'annual'})['code'],409)
        self.assertEqual(len(self.calls('/v1/checkout/sessions','POST')),1)

    def test_native_owned_global_intent_blocks_normal_and_replace_web_requests_before_stripe(self):
        from lib.native_purchase_reservation import reserve
        from lib.store_purchase_ownership import StoreAccountIdentity
        def native_rpc(name,arguments):
            self.assertEqual(name,'hof_reserve_native_purchase')
            shared=self.backend.handle('POST','https://fictional.invalid/rest/v1/rpc/hof_reserve_subscription_checkout',
                                       json={'p_owner':OWNER,'p_request_hash':arguments['p_request_hash']}).json()
            return {'nativePurchaseReservationVersion':1,'intentId':shared['intentId'],'userId':OWNER,
                'requestHash':shared['requestHash'],'appAccountToken':OTHER,'store':'apple','environment':'Sandbox',
                'productId':'qa.apple.monthly','billing':'monthly','createdAt':shared['createdAt'],
                'expiresAt':shared['expiresAt'],'startedAt':None,'created':True}
        intent=reserve(OWNER,StoreAccountIdentity(OWNER,OTHER,'2026-12-10T12:00:00Z'),'apple','Sandbox','monthly',native_rpc,
            env={'NATIVE_APPLE_ENVIRONMENT':'Sandbox','NATIVE_APPLE_AGENT_MONTHLY_PRODUCT_ID':'qa.apple.monthly',
                 'NATIVE_APPLE_AGENT_ANNUAL_PRODUCT_ID':'qa.apple.annual'})
        for body in ({'plan':'agent','billing':'monthly'}, {'plan':'agent','billing':'monthly',
                     'replacePendingCheckout':True,'pendingCheckoutIntentId':intent.intent_id}):
            self.assertEqual(self.request(body)['code'],409)
        self.assertFalse(any(path.startswith('/v1/') for _,path,_ in self.backend.calls))
        self.assertEqual(self.backend.intents[OWNER]['requestHash'],intent.request_hash)

    def test_verified_expired_checkout_closes_exact_intent_before_new_plan_creation(self):
        self.request();old=deepcopy(self.backend.intents[OWNER]);self.expire()
        self.assertEqual(self.request({'plan':'agent','billing':'annual'})['code'],200)
        closure=self.calls('/rest/v1/rpc/hof_close_subscription_checkout')[0][2]['json']
        self.assertEqual(closure['p_intent_id'],old['intentId']);self.assertEqual(closure['p_session_id'],old['sessionId'])
        self.assertEqual(closure['p_reason'],'expired_checkout')
        self.assertNotEqual(self.backend.intents[OWNER]['intentId'],old['intentId'])
        self.assertEqual(len(self.backend.sessions),2)
        self.assertEqual(self.calls('/v1/checkout/sessions','POST')[-1][2]['data']['line_items[0][price]'],'price_annual')

    def test_elapsed_unbound_intent_never_reuses_prunable_provider_key_or_auto_releases(self):
        self.backend.transform=lambda method,path,value: (_ for _ in ()).throw(httpx.ReadTimeout('fictional')) if method=='POST' and path=='/v1/checkout/sessions' else value
        self.request();item=self.backend.intents[OWNER]
        created=datetime.now(timezone.utc)-timedelta(hours=25)
        item.update(createdAt=created.isoformat(),expiresAt=(created+timedelta(hours=24)).isoformat())
        self.assertEqual(self.request()['code'],503)
        self.assertEqual(len(self.calls('/v1/checkout/sessions','POST')),1)
        self.assertFalse(self.calls('/rest/v1/rpc/hof_close_subscription_checkout'))

    def test_completed_recoverable_subscriptions_block_new_checkout_even_before_webhook_arrives(self):
        for status in ('active','trialing','past_due','incomplete','unpaid','paused'):
            with self.subTest(status=status):
                if not self.backend.sessions:self.request()
                self.complete(status)
                self.assertEqual(self.request()['code'],409)
                self.assertEqual(len(self.backend.sessions),1)
                self.assertFalse(self.calls('/rest/v1/rpc/hof_close_subscription_checkout'))

    def test_only_fresh_owner_bound_ended_subscription_allows_replacement(self):
        for status in ('canceled','incomplete_expired'):
            self.backend=MemoryCheckoutBackend()
            # Replace the bound factory so each scenario is independent.
            with patch.object(api.httpx,'Client',self.backend.client):
                self.request();self.complete(status)
                self.assertEqual(self.request()['code'],200)
                self.assertEqual(self.calls('/rest/v1/rpc/hof_close_subscription_checkout')[0][2]['json']['p_reason'],'ended_subscription')
                self.assertEqual(len(self.backend.sessions),2)

    def test_completed_without_subscription_or_foreign_customer_never_releases_intent(self):
        self.request();self.complete('canceled')
        self.backend.subscriptions['sub_fictional']['customer']='cus_other'
        self.assertEqual(self.request()['code'],503)
        self.session()['subscription']=None
        self.assertEqual(self.request()['code'],409)
        self.assertFalse(self.calls('/rest/v1/rpc/hof_close_subscription_checkout'))

    def test_foreign_or_malformed_provider_session_does_not_return_url_or_close(self):
        self.request();original=deepcopy(self.session())
        mutations=[{'object':'payment_intent'},{'id':'cs_foreign'},{'mode':'payment'},{'client_reference_id':OTHER},
            {'metadata':{}},{'livemode':True},{'livemode':0},{'expires_at':True},{'expires_at':1},{'status':'unknown'}]
        for mutation in mutations:
            with self.subTest(mutation=mutation):
                self.backend.sessions[original['id']]['session']={**original,**mutation}
                self.assertEqual(self.request()['code'],503)
                self.assertEqual(len(self.backend.sessions),1)
        self.assertFalse(self.calls('/rest/v1/rpc/hof_close_subscription_checkout'))

    def test_unsafe_checkout_urls_price_quantity_and_ambiguous_lists_are_not_returned(self):
        self.request();original=deepcopy(self.session())
        for url in ('http://checkout.stripe.com/pay','https://evil.example/pay','https://checkout.stripe.com.evil.example/pay',
                    'https://user:secret@checkout.stripe.com/pay','https://checkout.stripe.com:444/pay','https://checkout.stripe.com/pay\nsecret',None):
            self.session()['url']=url
            self.assertEqual(self.request()['code'],503)
        self.backend.sessions[original['id']]['session']=original
        for value in ({'object':'list','has_more':True,'data':[]},{'object':'list','has_more':False,'data':[{'quantity':2,'price':{'id':'price_monthly'}}]},
                      {'object':'list','has_more':False,'data':[{'quantity':1,'price':{'id':'price_wrong'}}]}):
            self.backend.transform=lambda method,path,result: value if path.endswith('/line_items') else result
            self.assertEqual(self.request()['code'],503)
        self.assertEqual(len(self.calls('/v1/checkout/sessions','POST')),1)

    def test_unverified_reservation_or_binding_never_falls_back_to_legacy_post(self):
        for value in (None,{},[],True,{'error':'PRIVATE_PROVIDER_SECRET'}):
            self.backend.transform=lambda method,path,result: value if path.endswith('/hof_reserve_subscription_checkout') else result
            reply=self.request();self.assertEqual(reply['code'],503);self.assertNotIn('PRIVATE',json.dumps(reply))
        self.assertFalse(self.calls('/v1/checkout/sessions','POST'))
        self.backend.transform=lambda method,path,result: 'true' if path.endswith('/hof_attach_subscription_checkout_session') else result
        self.assertEqual(self.request()['code'],503)

    def test_receipt_identity_version_shape_and_clock_are_verified(self):
        self.request();original=deepcopy(self.backend.intents[OWNER])
        for mutation in ({'userId':OTHER},{'intentId':'bad'},{'sessionId':'https://unsafe.example'},{'requestHash':'bad'},
                         {'checkoutIntentVersion':True},{'created':1},{'createdAt':'bad'},{'expiresAt':original['createdAt']}):
            self.backend.transform=lambda method,path,value: {**value,**mutation} if path.endswith('/hof_reserve_subscription_checkout') else value
            with self.subTest(mutation=mutation):self.assertEqual(self.request()['code'],503)
        self.assertEqual(len(self.calls('/v1/checkout/sessions','POST')),1)

    def test_subscription_appearing_after_reservation_stops_before_provider_creation(self):
        states=iter([False,True])
        self.assertEqual(self.request(current=lambda _:next(states))['code'],409)
        self.assertFalse(self.calls('/v1/checkout/sessions','POST'))

    def test_missing_schema_http_failure_and_deadline_are_sanitized_without_provider_call(self):
        self.backend.transform=lambda method,path,value: httpx.Response(404,json={'error':'PRIVATE_KEY'})
        reply=self.request();self.assertEqual(reply['code'],503);self.assertNotIn('PRIVATE',json.dumps(reply))
        self.assertFalse(self.calls('/v1/checkout/sessions','POST'))
        with patch.object(coordinator.time,'monotonic',side_effect=[0,31]):
            self.assertEqual(self.request()['code'],503)

    def test_failed_closure_or_ambiguous_expired_state_never_creates_replacement(self):
        self.request();self.expire();self.session()['payment_status']='paid'
        self.assertEqual(self.request()['code'],503)
        self.assertFalse(self.calls('/rest/v1/rpc/hof_close_subscription_checkout'))
        self.session()['payment_status']='unpaid'
        self.backend.transform=lambda method,path,value: False if path.endswith('/hof_close_subscription_checkout') else value
        self.assertEqual(self.request()['code'],503)
        self.assertEqual(len(self.backend.sessions),1)


if __name__=='__main__':unittest.main()
