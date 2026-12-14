import copy
import base64
import hashlib
import hmac
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import json
import threading
import unittest
from unittest.mock import Mock,patch
from lib import native_billing_cancellation as cancellation
from tests.test_native_billing_cancellation import OWNER,NOW,SECRET,subscription
from tests.test_native_billing_history import API

class CancellationCoordinatorTests(unittest.TestCase):
    def setUp(self):
        self.value=subscription();self.row={'user_id':OWNER,'stripe_customer_id':'cus_fixtureOwner','stripe_subscription_id':'sub_fixtureOwner'}
        self.rows=Mock(side_effect=lambda _:[copy.deepcopy(self.row)])
        self.get=Mock(side_effect=lambda *_:copy.deepcopy(self.value))
        review=cancellation.preview({'id':OWNER},{'nativeBillingCancellationVersion':1},self.rows,self.get,SECRET,enabled=True,now=NOW)
        self.request={'nativeBillingCancellationWriteVersion':1,'action':'cancel_at_period_end','confirmed':True,'reviewReceipt':review['reviewReceipt']}
        self.rows.reset_mock();self.get.reset_mock();self.update=Mock(side_effect=self.apply)
        self.claimed=set();self.claim_lock=threading.Lock();self.claim=Mock(side_effect=self.claim_once)
    def claim_once(self,owner,review_hash,identity_hash,request_id,expires_at):
        with self.claim_lock:
            if review_hash in self.claimed:return False
            self.claimed.add(review_hash);return True
    def apply(self,subscription_id,parameters,key):
        self.value.update(cancel_at_period_end=True,cancel_at=NOW+86400,canceled_at=NOW,cancellation_details={'reason':'cancellation_requested'})
        return {'private':'provider response is ignored'}
    def confirm(self,request=None,**options):
        return cancellation.confirm({'id':OWNER},self.request if request is None else request,self.rows,self.get,self.update,SECRET,claim_review=self.claim,enabled=options.get('enabled',True),now=options.get('now',NOW))
    def test_explicit_owned_request_only_sets_period_end_with_namespaced_idempotency_and_fresh_readback(self):
        status,value=self.confirm();self.assertEqual(status,200);self.assertEqual(value['outcome'],'scheduled');self.assertEqual(self.get.call_count,2);self.assertEqual(value['current']['state'],'scheduled')
        args=self.update.call_args.args;self.assertEqual(args[:2],('sub_fixtureOwner',{'cancel_at_period_end':'true'}));self.assertRegex(args[2],r'^hof\.cancel-renewal\.v1\.[a-f0-9]{64}$');self.assertLess(len(args[2]),255)
        text=json.dumps(value);self.assertNotIn('cus_',text);self.assertNotIn('sub_',text);self.assertNotIn('private',text);self.assertNotIn('reviewReceipt',text)
    def test_repeat_after_cancellation_reads_existing_state_without_second_update(self):
        self.confirm();status,value=self.confirm();self.assertEqual(status,200);self.assertEqual(value['outcome'],'already_scheduled');self.assertEqual(self.update.call_count,1)
    def test_missing_confirmation_unknown_authority_or_actions_never_reach_provider(self):
        for patch_value in [{'confirmed':False},{'confirmed':1},{'nativeBillingCancellationWriteVersion':True},{'nativeBillingCancellationWriteVersion':2},{'action':'resume'},{'action':'cancel_immediately'},{'customer':'cus_other'},{'invoice_now':True},{'refund':True}]:
            with self.assertRaises(cancellation.CancellationError):self.confirm({**self.request,**patch_value})
        self.rows.assert_not_called();self.get.assert_not_called();self.update.assert_not_called()
    def test_default_off_and_expired_review_cannot_mutate(self):
        with self.assertRaises(cancellation.CancellationError) as caught:self.confirm(enabled=False)
        self.assertEqual(caught.exception.status,403)
        with self.assertRaises(cancellation.CancellationError):self.confirm(now=NOW+600)
        self.rows.assert_not_called();self.get.assert_not_called();self.update.assert_not_called()
    def test_tampered_or_old_read_only_receipts_cannot_authorize_the_new_write(self):
        payload={'version':1,'ownerHash':hashlib.sha256(OWNER.encode()).hexdigest(),'detailsHash':'a'*64,'issuedAt':NOW,'expiresAt':NOW+600,'nonce':'b'*32}
        body=base64.urlsafe_b64encode(json.dumps(payload,sort_keys=True,separators=(',',':')).encode()).decode().rstrip('=')
        signature=base64.urlsafe_b64encode(hmac.new(SECRET.encode(),b'homeofferflow.cancel-renewal.review.v1.'+body.encode(),hashlib.sha256).digest()).decode().rstrip('=')
        for receipt in [body+'.'+signature,self.request['reviewReceipt']+'x','invalid']:
            with self.assertRaises(cancellation.CancellationError):self.confirm({**self.request,'reviewReceipt':receipt})
        self.rows.assert_not_called();self.get.assert_not_called();self.update.assert_not_called()
    def test_replaced_subscription_or_customer_cannot_use_an_old_review(self):
        self.row['stripe_subscription_id']='sub_replaced';self.value['id']='sub_replaced'
        with self.assertRaises(cancellation.CancellationError):self.confirm()
        self.update.assert_not_called()
        self.row['stripe_subscription_id']='sub_fixtureOwner';self.value=subscription();self.row['stripe_customer_id']='cus_replaced';self.value['customer']='cus_replaced'
        with self.assertRaises(cancellation.CancellationError):self.confirm()
        self.update.assert_not_called()
    def test_changed_price_period_or_collection_setup_requires_a_new_review(self):
        for change in ['price','period','pause']:
            self.value=subscription()
            if change=='price':self.value['items']['data'][0]['price']['id']='price_changed'
            elif change=='period':self.value['items']['data'][0]['current_period_end']+=86400
            else:self.value['pause_collection']={}
            with self.assertRaises(cancellation.CancellationError):self.confirm()
        self.update.assert_not_called()
    def test_existing_custom_cancellation_is_not_overridden(self):
        self.value['cancel_at']=NOW+3600
        with self.assertRaises(cancellation.CancellationError):self.confirm()
        self.update.assert_not_called()
    def test_already_ended_owned_subscription_returns_current_fact_without_a_write(self):
        self.value['status']='canceled';status,value=self.confirm();self.assertEqual(status,200);self.assertEqual(value['outcome'],'already_ended');self.update.assert_not_called()
    def test_expiry_during_provider_read_is_rechecked_before_update(self):
        with patch.object(cancellation.time,'time',side_effect=[NOW,NOW,NOW+600]),self.assertRaises(cancellation.CancellationError):self.confirm(now=None)
        self.update.assert_not_called();self.assertEqual(self.get.call_count,1)
    def test_timeout_after_effect_reconciles_once_without_another_update(self):
        def update(*args):self.apply(*args);raise TimeoutError('PRIVATE_PROVIDER_DETAILS')
        self.update.side_effect=update;status,value=self.confirm();self.assertEqual(status,200);self.assertEqual(value['outcome'],'scheduled');self.assertEqual(self.update.call_count,1);self.assertEqual(self.get.call_count,2)
    def test_timeout_without_effect_stays_unconfirmed_and_never_retries(self):
        self.update.side_effect=TimeoutError('PRIVATE_PROVIDER_DETAILS');status,value=self.confirm();self.assertEqual(status,202);self.assertEqual(value['outcome'],'unconfirmed');self.assertEqual(value['current']['state'],'eligible');self.assertEqual(self.update.call_count,1);self.assertEqual(self.get.call_count,2);self.assertNotIn('PRIVATE',json.dumps(value))
    def test_unexecuted_provider_request_cannot_replay_after_external_cancel_and_resume(self):
        self.update.side_effect=TimeoutError('never executed')
        self.assertEqual(self.confirm()[0],202)
        self.apply(None,None,None)  # A separate web action, then a separate resume.
        self.value=subscription()
        self.update.side_effect=self.apply
        status,value=self.confirm()
        self.assertEqual((status,value['outcome']),(202,'unconfirmed'))
        self.assertEqual(self.update.call_count,1)
        self.assertFalse(self.value['cancel_at_period_end'])
    def test_uncertain_or_non_boolean_claim_never_calls_provider(self):
        for result in (False,None,1,'true',{'claimed':True},TimeoutError('PRIVATE_DATABASE')):
            with self.subTest(result=type(result).__name__):
                self.claim.side_effect=result if isinstance(result,Exception) else None
                self.claim.return_value=result
                status,value=self.confirm()
                self.assertEqual((status,value['outcome']),(202,'unconfirmed'))
                self.assertNotIn('PRIVATE',json.dumps(value))
        self.update.assert_not_called()
    def test_claim_contains_only_authenticated_hashes_nonce_and_expiry(self):
        self.confirm()
        owner,review_hash,identity_hash,request_id,expires_at=self.claim.call_args.args
        self.assertEqual(owner,OWNER)
        self.assertEqual(review_hash,hashlib.sha256(self.request['reviewReceipt'].encode()).hexdigest())
        self.assertRegex(identity_hash,r'^[a-f0-9]{64}$');self.assertRegex(request_id,r'^[a-f0-9]{32}$')
        self.assertEqual(expires_at,cancellation._stamp(NOW+600))
    def test_expiry_during_claim_consumes_review_without_provider_update(self):
        with patch.object(cancellation.time,'time',side_effect=[NOW,NOW,NOW,NOW+600,NOW+600]):
            status,value=self.confirm(now=None)
        self.assertEqual(status,202);self.assertEqual(value['outcome'],'unconfirmed')
        self.claim.assert_called_once();self.update.assert_not_called()
    def test_failed_postread_cannot_turn_a_provider_response_into_confirmed_cancellation(self):
        original=self.get.side_effect;calls=0
        def get(*args):
            nonlocal calls
            calls+=1
            if calls>1:raise RuntimeError('PRIVATE_INVOICE_OR_CUSTOMER')
            return original(*args)
        self.get.side_effect=get;status,value=self.confirm();self.assertEqual(status,202);self.assertIsNone(value['current']);self.assertEqual(self.update.call_count,1)
    def test_provider_success_body_without_actual_change_is_not_success(self):
        self.update.side_effect=lambda *_:{'cancel_at_period_end':True};status,value=self.confirm();self.assertEqual(status,202);self.assertEqual(value['outcome'],'unconfirmed')
    def test_mapping_or_period_change_during_update_does_not_claim_the_reviewed_result(self):
        def update(*args):self.apply(*args);self.row['stripe_subscription_id']='sub_new';self.value['id']='sub_new'
        self.update.side_effect=update;status,value=self.confirm();self.assertEqual(status,202);self.assertIsNone(value['current'])
        self.setUp()
        def update_period(*args):self.apply(*args);self.value['items']['data'][0]['current_period_end']+=86400
        self.update.side_effect=update_period;status,value=self.confirm();self.assertEqual(status,202);self.assertEqual(value['outcome'],'unconfirmed')
    def test_provider_replay_cache_cannot_hide_a_later_web_resume(self):
        cache={};effects=[]
        def update(sub,parameters,key):
            if key not in cache:
                effects.append(key);self.apply(sub,parameters,key);cache[key]={'cancel_at_period_end':True}
            return cache[key]
        self.update.side_effect=update;self.confirm();self.value=subscription()
        status,value=self.confirm();self.assertEqual(status,202);self.assertEqual(value['current']['state'],'eligible');self.assertEqual(len(effects),1);self.assertEqual(self.update.call_count,1)
    def test_explicit_duplicate_requests_cannot_retry_a_consumed_review(self):
        self.update.side_effect=TimeoutError('unknown');self.confirm();self.confirm()
        self.assertEqual(self.update.call_count,1);self.assertEqual(self.claim.call_count,2)
    def test_concurrent_same_review_has_one_provider_effect_and_never_uses_a_different_key(self):
        value=subscription();lock=threading.Lock();barrier=threading.Barrier(2);gets=0;effects=[];keys=[];cache={}
        def get(*_):
            nonlocal gets
            with lock:
                gets+=1;n=gets;snapshot=copy.deepcopy(value)
            if n<=2:barrier.wait(timeout=3)
            return snapshot
        def update(sub,parameters,key):
            with lock:
                keys.append(key)
                if key not in cache:
                    effects.append(key);value.update(cancel_at_period_end=True,cancel_at=NOW+86400,canceled_at=NOW);cache[key]={}
                return cache[key]
        def call():return cancellation.confirm({'id':OWNER},self.request,self.rows,get,update,SECRET,claim_review=self.claim,enabled=True,now=NOW)
        with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(lambda _:call(),range(2)))
        self.assertEqual(len(effects),1);self.assertEqual(len(set(keys)),1);self.assertTrue(all(status==200 and body['outcome']=='scheduled' for status,body in results))

class CancellationPutRouteTests(unittest.TestCase):
    setUp=CancellationCoordinatorTests.setUp
    apply=CancellationCoordinatorTests.apply
    claim_once=CancellationCoordinatorTests.claim_once
    def put(self,request=None,user=True,enabled=True,length=None):
        body=json.dumps(self.request if request is None else request).encode();handler=object.__new__(API.handler);handler.headers={'Content-Length':str(len(body) if length is None else length),'authorization':'Bearer fictional'};handler.rfile=BytesIO(body);handler._json=Mock();handler._verified_user=Mock(return_value={'id':OWNER} if user else None)
        with patch.multiple(API,STRIPE_SECRET_KEY=SECRET,SUPABASE_URL='https://fictional.invalid',SUPABASE_SERVICE_ROLE_KEY='fictional'),patch.dict(API.os.environ,{'ENABLE_NATIVE_BILLING_CANCELLATION':'true' if enabled else ''}),patch.object(cancellation.time,'time',return_value=NOW),patch.object(handler,'_billing_history_rows',self.rows),patch.object(handler,'_billing_history_stripe_get',self.get),patch.object(handler,'_billing_subscription_update',self.update),patch.object(handler,'_billing_cancellation_claim',self.claim),patch.object(API.httpx,'Client') as http:
            API.handler.do_PUT(handler);http.assert_not_called()
        return handler._json.call_args.args
    def test_actual_put_uses_verified_owner_and_narrow_coordinator(self):
        status,value=self.put();self.assertEqual(status,200);self.assertEqual(value['outcome'],'scheduled');self.assertEqual(self.update.call_count,1)
    def test_put_default_off_auth_and_bounds_refuse_without_writes(self):
        status,_=self.put(enabled=False);self.assertEqual(status,403)
        status,_=self.put(user=False);self.assertEqual(status,401)
        for length in [0,4097,-1]:
            status,_=self.put(length=length);self.assertEqual(status,400)
        self.update.assert_not_called();self.rows.assert_not_called()
    def test_put_private_transport_errors_are_sanitized(self):
        self.get.side_effect=RuntimeError('PRIVATE_PROVIDER_DETAILS');status,body=self.put();self.assertEqual(status,503);self.assertNotIn('PRIVATE',json.dumps(body));self.update.assert_not_called()
    def test_transport_only_accepts_fixed_true_update_with_exact_idempotency_shape(self):
        handler=object.__new__(API.handler);key='hof.cancel-renewal.v1.'+'a'*64
        with patch.object(API.httpx,'Client') as factory:
            client=factory.return_value.__enter__.return_value
            handler._billing_subscription_update('sub_fixtureOwner',{'cancel_at_period_end':'true'},key)
            call=client.post.call_args;self.assertEqual(call.args[0],'https://api.stripe.com/v1/subscriptions/sub_fixtureOwner');self.assertEqual(call.kwargs['data'],{'cancel_at_period_end':'true'});self.assertEqual(call.kwargs['headers']['Idempotency-Key'],key);factory.assert_called_with(timeout=20,follow_redirects=False)
            for sub,parameters,badkey in [('sub_bad/escape',{'cancel_at_period_end':'true'},key),('sub_fixtureOwner',{'cancel_at_period_end':'false'},key),('sub_fixtureOwner',{'cancel_at_period_end':'true','invoice_now':'true'},key),('sub_fixtureOwner',{'cancel_at_period_end':'true'},'arbitrary')]:
                with self.assertRaises(cancellation.CancellationError):handler._billing_subscription_update(sub,parameters,badkey)
            self.assertEqual(client.post.call_count,1)
    def test_claim_transport_uses_fixed_service_rpc_and_strict_boolean(self):
        handler=object.__new__(API.handler)
        with patch.multiple(API,SUPABASE_URL='https://fictional.invalid',SUPABASE_SERVICE_ROLE_KEY='fictional'),patch.object(API.httpx,'Client') as factory:
            response=factory.return_value.__enter__.return_value.post.return_value
            for value,expected in ((True,True),(False,False),(1,False),({'claimed':True},False)):
                response.json.return_value=value
                self.assertIs(handler._billing_cancellation_claim(OWNER,'a'*64,'b'*64,'c'*32,'2026-12-10T00:00:00Z'),expected)
            call=factory.return_value.__enter__.return_value.post.call_args
            self.assertEqual(call.args[0],'https://fictional.invalid/rest/v1/rpc/hof_claim_billing_cancellation_review')
            self.assertEqual(set(call.kwargs['json']),{'p_owner','p_review_hash','p_identity_hash','p_request_id','p_expires_at'})
            self.assertEqual(call.kwargs['json']['p_owner'],OWNER)
            factory.assert_called_with(timeout=12,follow_redirects=False)
