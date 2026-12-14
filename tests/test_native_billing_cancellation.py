import base64
import copy
import json
from unittest.mock import Mock,patch
import unittest
from lib import native_billing_cancellation as cancellation
from tests.test_native_billing_history import API,OWNER
NOW=1796904000
SECRET='fictional-signing-material-'*3
REQUEST={'nativeBillingCancellationVersion':1}
def subscription():
    return {'id':'sub_fixtureOwner','object':'subscription','customer':'cus_fixtureOwner','status':'active',
        'cancel_at':None,'cancel_at_period_end':False,'trial_end':None,'schedule':None,'billing_schedules':[],
        'pause_collection':None,'pending_update':None,'metadata':{'user_id':OWNER,'email':'private@example.invalid'},
        'items':{'object':'list','has_more':False,'data':[{'id':'si_fixture','quantity':1,'current_period_end':NOW+86400,
          'price':{'id':'price_fixture','type':'recurring','recurring':{'usage_type':'licensed','interval':'month'}}}]}}
class NativeBillingCancellationTests(unittest.TestCase):
    def setUp(self):
        self.row={'user_id':OWNER,'stripe_customer_id':'cus_fixtureOwner','stripe_subscription_id':'sub_fixtureOwner'}
        self.rows=Mock(side_effect=lambda params:[copy.deepcopy(self.row)]);self.value=subscription()
        self.stripe=Mock(side_effect=lambda *_:copy.deepcopy(self.value))
    def preview(self,request=None,user=None,**kwargs):return cancellation.preview(user or {'id':OWNER},REQUEST if request is None else request,self.rows,self.stripe,SECRET,now=NOW,enabled=kwargs.get('enabled',True))
    def test_default_disabled_preview_does_not_read_billing_or_offer_mutation(self):
        value=cancellation.preview({'id':OWNER},REQUEST,self.rows,self.stripe,SECRET,now=NOW)
        self.assertFalse(value['available']);self.assertFalse(value['eligibleForCancellation']);self.assertFalse(value['mutationSupported']);self.assertIsNone(value['reviewReceipt']);self.rows.assert_not_called();self.stripe.assert_not_called()
    def test_preview_uses_verified_owner_mapping_and_fixed_read_only_subscription_get(self):
        value=self.preview();self.rows.assert_called_once_with({'user_id':'eq.'+OWNER,'select':'user_id,stripe_customer_id,stripe_subscription_id','limit':'2'})
        self.stripe.assert_called_once_with('/v1/subscriptions/sub_fixtureOwner',{})
        self.assertEqual(value['state'],'eligible');self.assertTrue(value['eligibleForCancellation']);self.assertFalse(value['mutationSupported'])
        self.assertEqual(value['periodEnd'],value['cancellationDate']);self.assertNotIn('cus_',json.dumps(value));self.assertNotIn('sub_',json.dumps(value));self.assertNotIn('private',json.dumps(value));self.assertIsNotNone(value['reviewReceipt'])
    def test_trial_and_past_due_are_reviewed_without_promising_paid_access_or_a_refund(self):
        self.value['status']='trialing';self.value['trial_end']=NOW+86400
        self.assertEqual(self.preview()['state'],'eligible')
        self.value['status']='past_due';self.value['trial_end']=None;value=self.preview();self.assertTrue(value['eligibleForCancellation']);self.assertNotIn('accessUntil',value);self.assertNotIn('refund',value)
    def test_legacy_top_level_period_and_current_item_period_match(self):
        first=self.preview()['periodEnd'];self.value['current_period_end']=NOW+86400
        self.assertEqual(self.preview()['periodEnd'],first)
        self.value['items']['data'][0].pop('current_period_end');self.assertEqual(self.preview()['periodEnd'],first)
    def test_empty_or_unlinked_subscription_returns_honest_no_subscription(self):
        for row in [[],[{'user_id':OWNER,'stripe_subscription_id':None}]]:
            self.rows.side_effect=None;self.rows.return_value=row;value=self.preview();self.assertEqual(value['state'],'no_subscription');self.assertFalse(value['eligibleForCancellation'])
        self.stripe.assert_not_called()
    def test_invalid_identity_or_client_authority_is_rejected_before_lookup(self):
        for user in [{'id':'bad'},{'id':'00000000-0000-0000-0000-000000000000'}]:
            with self.assertRaises(cancellation.CancellationError):self.preview(user=user)
        for request in [[],{}, {'nativeBillingCancellationVersion':True},{'nativeBillingCancellationVersion':2},{**REQUEST,'customer':'cus_other'},{**REQUEST,'userId':OWNER},{**REQUEST,'cancel_at_period_end':True}]:
            with self.assertRaises(cancellation.CancellationError):self.preview(request=request)
        self.rows.assert_not_called();self.stripe.assert_not_called()
    def test_duplicate_foreign_or_malformed_mapping_refuses(self):
        for rows in [[{},{}],[{'user_id':'foreign'}],[None],{},[{**self.row,'stripe_subscription_id':'sub_bad/escape'}],[{**self.row,'stripe_customer_id':'cus_bad/escape'}]]:
            self.rows.side_effect=None;self.rows.return_value=rows
            with self.assertRaises(cancellation.CancellationError):self.preview()
        self.stripe.assert_not_called()
    def test_provider_object_must_match_owner_customer_subscription_and_known_state(self):
        for change in [{'object':'customer'},{'id':'sub_other'},{'customer':'cus_other'},{'metadata':{'user_id':'foreign'}},{'metadata':None},{'status':'future_unknown'},{'cancel_at_period_end':1},{'cancel_at':True},{'trial_end':-1}]:
            self.value={**subscription(),**change}
            with self.assertRaises(cancellation.CancellationError):self.preview()
    def test_missing_legacy_metadata_does_not_create_an_artificial_source_owner_gate(self):
        self.value['metadata']={};self.assertEqual(self.preview()['state'],'eligible')
    def test_existing_cancellation_is_not_overridden_or_issued_another_confirmation(self):
        self.value['cancel_at_period_end']=True
        value=self.preview();self.assertEqual(value['state'],'scheduled');self.assertIsNotNone(value['cancellationDate']);self.assertIsNone(value['reviewReceipt'])
        self.value['cancel_at']=NOW+3600;value=self.preview();self.assertNotEqual(value['cancellationDate'],value['periodEnd']);self.assertEqual(value['state'],'scheduled')
    def test_ended_statuses_never_receive_a_cancellation_receipt(self):
        for status in ['canceled','incomplete_expired']:
            self.value['status']=status;value=self.preview();self.assertEqual(value['state'],'ended');self.assertIsNone(value['reviewReceipt'])
    def test_inactive_statuses_are_read_only(self):
        for status in ['paused','unpaid','incomplete']:
            self.value['status']=status;value=self.preview();self.assertEqual(value['state'],'not_eligible');self.assertEqual(value['reason'],'inactive_subscription')
    def test_managed_or_metered_subscriptions_never_receive_simple_period_receipts(self):
        values=[]
        for field,value in [('schedule','sub_sched_fixture'),('billing_schedules',[{'id':'schedule'}]),('pending_update',{}),('pause_collection',{})]:
            item=subscription();item[field]=value;values.append(item)
        item=subscription();item['items']['data'].append(copy.deepcopy(item['items']['data'][0]));values.append(item)
        item=subscription();item['items']['has_more']=True;values.append(item)
        for value in [0,2,True]:
            item=subscription();item['items']['data'][0]['quantity']=value;values.append(item)
        item=subscription();item['items']['data'][0]['price']['recurring']['usage_type']='metered';values.append(item)
        for value in values:
            self.value=value;result=self.preview();self.assertEqual(result['reason'],'managed_subscription');self.assertFalse(result['eligibleForCancellation']);self.assertIsNone(result['reviewReceipt'])
    def test_missing_stale_or_inconsistent_period_requires_review(self):
        values=[]
        for period in [None,NOW-1]:
            value=subscription();value['items']['data'][0]['current_period_end']=period;values.append(value)
        value=subscription();value['current_period_end']=NOW+100;values.append(value)
        value=subscription();value['status']='trialing';value['trial_end']=NOW+100;values.append(value)
        for value in values:
            self.value=value;result=self.preview();self.assertEqual(result['reason'],'period_needs_review');self.assertIsNone(result['reviewReceipt'])
    def test_receipt_is_short_lived_owner_bound_tamper_protected_and_contains_no_provider_details(self):
        value=self.preview();receipt=value['reviewReceipt'];proof=cancellation.verify_receipt({'id':OWNER},receipt,SECRET,now=NOW)
        self.assertEqual(proof['expiresAt'],NOW+600);self.assertEqual(len(proof['detailsHash']),64)
        payload=json.loads(base64.urlsafe_b64decode(receipt.split('.')[0]+'='*(-len(receipt.split('.')[0])%4)))
        self.assertNotIn('cus_',json.dumps(payload));self.assertNotIn('sub_',json.dumps(payload));self.assertNotIn(OWNER,json.dumps(payload));self.assertNotIn('email',json.dumps(payload))
        for token,user,secret,now in [(receipt,{'id':'22222222-2222-4222-8222-222222222222'},SECRET,NOW),(receipt,{'id':OWNER},SECRET,NOW+600),(receipt,{'id':OWNER},SECRET,NOW-1),(receipt+'x',{'id':OWNER},SECRET,NOW),(receipt,{'id':OWNER},'different-test-secret-'*4,NOW),('invalid',{'id':OWNER},SECRET,NOW)]:
            with self.assertRaises(cancellation.CancellationError):cancellation.verify_receipt(user,token,secret,now=now)
    def test_review_expires_before_the_reviewed_billing_period_can_end(self):
        self.value['items']['data'][0]['current_period_end']=NOW+60
        result=self.preview();proof=cancellation.verify_receipt({'id':OWNER},result['reviewReceipt'],SECRET,now=NOW+59)
        self.assertEqual(proof['expiresAt'],NOW+60)
        with self.assertRaises(cancellation.CancellationError):
            cancellation.verify_receipt({'id':OWNER},result['reviewReceipt'],SECRET,now=NOW+60)
    def test_new_billing_terms_change_fingerprint_and_receipts_have_independent_nonces(self):
        a=self.preview()['reviewReceipt'];b=self.preview()['reviewReceipt'];pa=cancellation.verify_receipt({'id':OWNER},a,SECRET,now=NOW);pb=cancellation.verify_receipt({'id':OWNER},b,SECRET,now=NOW)
        self.assertEqual(pa['detailsHash'],pb['detailsHash']);self.assertNotEqual(pa['nonce'],pb['nonce'])
        self.value['items']['data'][0]['price']['id']='price_changed';c=cancellation.verify_receipt({'id':OWNER},self.preview()['reviewReceipt'],SECRET,now=NOW);self.assertNotEqual(c['detailsHash'],pa['detailsHash'])

class NativeBillingCancellationRouteTests(unittest.TestCase):
    def get(self,path,user=True,enabled=False,error=False):
        handler=object.__new__(API.handler);handler.path=path;handler.headers={'authorization':'Bearer fictional'};handler._json=Mock();handler._verified_user=Mock(return_value={'id':OWNER} if user else None)
        rows=Mock(return_value=[{'user_id':OWNER,'stripe_customer_id':'cus_fixtureOwner','stripe_subscription_id':'sub_fixtureOwner'}]);stripe=Mock(return_value=subscription())
        if error:stripe.side_effect=RuntimeError('PRIVATE_PROVIDER_DETAILS')
        with patch.multiple(API,STRIPE_SECRET_KEY=SECRET,SUPABASE_URL='https://fictional.invalid',SUPABASE_SERVICE_ROLE_KEY='fictional'),patch.dict(API.os.environ,{'ENABLE_NATIVE_BILLING_CANCELLATION':'true' if enabled else ''}),patch.object(handler,'_billing_history_rows',rows),patch.object(handler,'_billing_history_stripe_get',stripe),patch.object(API.httpx,'Client') as http:
            API.handler.do_GET(handler);http.assert_not_called()
        return handler._json.call_args.args,rows,stripe
    def test_default_off_route_has_no_billing_lookup_or_provider_request(self):
        (status,value),rows,stripe=self.get('/api/create-billing-portal?scope=native_billing_cancellation&nativeBillingCancellationVersion=1')
        self.assertEqual(status,200);self.assertFalse(value['available']);self.assertFalse(value['mutationSupported']);rows.assert_not_called();stripe.assert_not_called()
    def test_read_route_auth_and_query_overrides_are_checked(self):
        (status,_),rows,_=self.get('/api/create-billing-portal?scope=native_billing_cancellation&nativeBillingCancellationVersion=1',user=False,enabled=True);self.assertEqual(status,401);rows.assert_not_called()
        for query in ['scope=native_billing_cancellation','scope=native_billing_cancellation&nativeBillingCancellationVersion=2','scope=native_billing_cancellation&nativeBillingCancellationVersion=1&customer=cus_other','scope=native_billing_cancellation&nativeBillingCancellationVersion=1&nativeBillingCancellationVersion=1']:
            (status,_),rows,_=self.get('/api/create-billing-portal?'+query,enabled=True);self.assertEqual(status,400);rows.assert_not_called()
    def test_enabled_preview_only_returns_owned_read_state_and_safe_errors(self):
        path='/api/create-billing-portal?scope=native_billing_cancellation&nativeBillingCancellationVersion=1'
        (status,value),_,stripe=self.get(path,enabled=True);self.assertEqual(status,200);self.assertEqual(value['userId'],OWNER);self.assertTrue(value['mutationSupported']);self.assertEqual(value['nativeBillingCancellationWriteVersion'],1);stripe.assert_called_once_with('/v1/subscriptions/sub_fixtureOwner',{})
        (status,value),_,_=self.get(path,enabled=True,error=True);self.assertEqual(status,503);self.assertNotIn('PRIVATE',json.dumps(value))
