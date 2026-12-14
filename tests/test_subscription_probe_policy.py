"""Real checkout/access handlers with fictional HTTP transports; no charges."""
from tests.subscription_checkout_transport import MemoryCheckoutClient
import copy
from io import BytesIO
import json
import unittest
from unittest.mock import patch
from tests.test_subscription_lifecycle_security import checkout as api

OWNER='11111111-1111-4111-8111-111111111111'
OTHER='22222222-2222-4222-8222-222222222222'
ROW={'id':'33333333-3333-4333-8333-333333333333','user_id':OWNER,'status':'active'}


class SubscriptionProbePolicyTests(unittest.TestCase):
    def request(self,*,rows=None,status='active',raw=False,post=False,membership=True,failure=None,source='legacy'):
        calls=[];writes=[]
        class Client(MemoryCheckoutClient):
            def __enter__(self):return self
            def __exit__(self,*args):pass
            def get(self,url,**options):
                if 'api.stripe.com' in url: return super().get(url,**options)
                calls.append((url,options))
                if failure:raise failure
                value=rows if raw else ([{**ROW,'status':status}] if status in options['params']['status'][4:-1].split(',') else [])
                return type('Reply',(),{'status_code':200,'json':lambda self:copy.deepcopy(value)})()
            def post(self,url,**options):
                if url.endswith('/hof_effective_agent_subscription'):
                    calls.append((url,options))
                    if failure:raise failure
                    value=rows if raw else {'effectiveSubscriptionVersion':1,'userId':OWNER,'source':source,
                        'verificationRequired':False,'subscription':{'role':'agent','plan':'agent_starter_monthly',
                        'status':status,'packet_limit':10,'trial_ends_at':None,'current_period_end':'2099-01-01T00:00:00Z',
                        'cancel_at_period_end':False,'cancel_at':None}}
                    return type('Reply',(),{'status_code':200,'json':lambda self:copy.deepcopy(value)})()
                if url == 'https://api.stripe.com/v1/checkout/sessions': writes.append(url)
                return super().post(url,**options)
        handler=object.__new__(api.handler);handler.path='/api/create-subscription-checkout?launch=ondemand&status=access'
        body=json.dumps({'plan':'agent','billing':'monthly'}).encode()
        handler.headers={'authorization':'Bearer fictional','Content-Length':str(len(body))};handler.rfile=BytesIO(body)
        handler._require_supabase=lambda:None
        handler._verified_user=lambda _:{'id':OWNER,'email':'agent@example.test'}
        handler._get_brokerage=lambda _:{'id':'fictional-brokerage'}
        handler._has_active_brokerage_membership=lambda *_:membership
        handler._has_current_legal_acceptance=lambda _:True
        handler._record_checkout_redirect=lambda **_:None
        captured={};handler._json=lambda code,data:captured.update(code=code,data=data)
        with patch.multiple(api,STRIPE_SECRET_KEY='sk_test_fictional',AGENT_MONTHLY_PRICE_ID='price_fictional',SUPABASE_URL='https://fictional.invalid',SUPABASE_SERVICE_ROLE_KEY='fictional'),patch.object(api.httpx,'Client',Client):
            (handler.do_POST if post else handler.do_GET)()
        return captured,calls,writes

    def test_recoverable_but_inactive_subscriptions_do_not_establish_access(self):
        for status in ('past_due','incomplete','unpaid','paused'):
            with self.subTest(status=status):
                reply,calls,writes=self.request(status=status)
                self.assertEqual(reply['code'],200);self.assertIs(reply['data']['access'],False);self.assertEqual(writes,[])
                self.assertEqual(calls[0][1]['json'],{'p_owner':OWNER});self.assertTrue(calls[0][0].endswith('/hof_effective_agent_subscription'))

    def test_current_access_still_requires_active_membership(self):
        for status in ('active','trialing','free_admin'):
            for membership in (True,False):
                reply,_,writes=self.request(status=status,membership=membership)
                self.assertEqual(reply['code'],200);self.assertIs(reply['data']['access'],membership);self.assertEqual(writes,[])

    def test_verified_apple_access_uses_same_owned_projection_without_a_stripe_row(self):
        reply,calls,writes=self.request(source='apple')
        self.assertEqual(reply['code'],200);self.assertTrue(reply['data']['access'])
        self.assertEqual(calls[0][1]['json'],{'p_owner':OWNER});self.assertEqual(writes,[])

    def test_all_recoverable_statuses_block_duplicate_checkout_without_a_provider_write(self):
        for status in ('active','trialing','free_admin','past_due','incomplete','unpaid','paused'):
            reply,calls,writes=self.request(status=status,post=True)
            self.assertEqual(reply['code'],409);self.assertEqual(writes,[])
            self.assertEqual(calls[0][1]['params']['status'],'in.(active,trialing,free_admin,past_due,incomplete,unpaid,paused)')
            self.assertEqual(calls[0][1]['params']['user_id'],'eq.'+OWNER)

    def test_only_a_confirmed_empty_list_allows_new_checkout(self):
        reply,_,writes=self.request(rows=[],raw=True,post=True)
        self.assertEqual(reply['code'],200);self.assertEqual(len(writes),1)
        for value in (None,{},False,'',0,[None],[{}],[ROW,ROW],[{**ROW,'user_id':OTHER}],[{**ROW,'status':'unknown'}],[{**ROW,'id':'not-an-id'}],[{**ROW,'id':11111111111111111111111111111111}]):
            with self.subTest(shape=type(value).__name__):
                reply,_,writes=self.request(rows=value,raw=True,post=True)
                self.assertEqual(reply['code'],500);self.assertEqual(writes,[])

    def test_malformed_or_foreign_access_rows_never_claim_access(self):
        for value in (None,{},[{}],[{**ROW,'user_id':OTHER}],[{**ROW,'status':'past_due'}],[ROW,ROW]):
            reply,_,writes=self.request(rows=value,raw=True)
            self.assertEqual(reply['code'],500);self.assertNotIn('access',reply['data']);self.assertEqual(writes,[])

    def test_transport_failures_do_not_expose_private_details_or_create_checkout(self):
        for post in (False,True):
            reply,_,writes=self.request(post=post,failure=RuntimeError('PRIVATE_TRANSPORT_OR_CREDENTIAL'))
            self.assertEqual(reply['code'],500);self.assertNotIn('PRIVATE',json.dumps(reply));self.assertEqual(writes,[])

    def test_probe_identity_and_decision_kind_are_validated_before_query_construction(self):
        for owner in ('not-a-uuid','00000000-0000-0000-0000-000000000000',None,11111111111111111111111111111111):
            with self.assertRaises(RuntimeError):api.agent_subscription.subscription_probe_parameters(owner)
        for value in ('true',1,None):
            with self.assertRaises(RuntimeError):api.agent_subscription.subscription_probe_parameters(OWNER,for_access=value)


if __name__=='__main__':unittest.main()
