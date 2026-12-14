"""Actual official RSA OAuth + intercepted Google acknowledgement and owned receipts."""
from copy import deepcopy
from dataclasses import asdict,replace
from datetime import datetime,timezone,timedelta
from email.utils import format_datetime
import json
import time
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs,quote

import httpx
import jwt
from lib import google_purchase_acknowledgement as service,google_subscription_status as google
from tests import test_google_purchase_ownership as owned,test_google_subscription_status as provider

NONCE='11111111-1111-4111-8111-111111111111'
LEASE='22222222-2222-4222-8222-222222222222'


class GoogleAcknowledgementTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):owned.GooglePurchaseOwnershipTests.setUpClass()

    def setUp(self):
        self.fixture=owned.GooglePurchaseOwnershipTests();self.fixture.setUp();self.addCleanup(self.fixture.doCleanups)
        self.binding=self.fixture.bind();self.account=self.fixture.account
        self.env={**self.fixture.env,'ENABLE_NATIVE_GOOGLE_ACKNOWLEDGEMENT':'true'}
        self.value=deepcopy(self.fixture.fixture.value);self.value['acknowledgementState']='ACKNOWLEDGEMENT_STATE_PENDING'
        self.calls=[];self.requests=[];self.post_mode='success';self.post_code=200;self.ack_on_post=True
        self.lost=None;self.change={};self.issued=False;self.confirmed=None;self.known=None;self.http_failure=None
        self.transport=httpx.MockTransport(self.handle);self.addCleanup(self.transport.close)
        self.enterContext(patch.object(google.httpx,'HTTPTransport',return_value=self.transport))

    def rpc(self,name,args):
        self.calls.append((name,deepcopy(args)))
        if name=='hof_get_google_subscription_owner':value=self.fixture.stored
        elif name=='hof_prepare_google_purchase_check':
            now=datetime.now(timezone.utc)
            value={'googlePurchaseCheckVersion':1,'claimed':True,'userId':provider.OWNER,'intentId':owned.INTENT,
                'appAccountToken':provider.ACCOUNT,'environment':'Production','purchaseTokenSha256':self.binding.purchase_token_sha256,
                'leaseToken':LEASE,'leaseUntil':(now+timedelta(minutes=4)).isoformat(),
                'checkNonce':NONCE,'checkStartedAt':now.isoformat(),'acknowledgedAt':self.known}
        elif name in ('hof_claim_google_acknowledgement','hof_confirm_google_purchase_acknowledgement'):
            value={'googleAcknowledgementVersion':1,'userId':provider.OWNER,'intentId':owned.INTENT,'environment':'Production',
                'purchaseTokenSha256':self.binding.purchase_token_sha256,'checkNonce':NONCE}
            if name=='hof_claim_google_acknowledgement':
                value['issued']=not self.issued;self.issued=True
            else:
                self.confirmed=self.confirmed or args['p_checked_at'];value.update(confirmed=True,acknowledgedAt=self.confirmed,checkedAt=args['p_checked_at'])
        elif name=='hof_finish_store_verification':value=True
        else:self.fail('Unexpected RPC '+name)
        if name==self.lost:raise TimeoutError('PRIVATE_RPC_DETAIL '+provider.PURCHASE)
        return {**value,**self.change.get(name,{})} if isinstance(value,dict) else value

    def handle(self,request):
        self.requests.append(request)
        self.assertLessEqual(len(self.requests),6,'At most GET+POST+GET with one OAuth per operation; no retries')
        self.assertEqual(request.headers['accept-encoding'],'identity')
        self.assertEqual(request.extensions['timeout'],{'connect':15.0,'read':15.0,'write':15.0,'pool':15.0})
        if self.http_failure==len(self.requests):raise httpx.ReadTimeout('PRIVATE_HTTP_DETAIL '+provider.PURCHASE)
        date=format_datetime(datetime.now(timezone.utc),usegmt=True)
        if str(request.url)==google.TOKEN_URI:
            self.assertEqual(request.method,'POST');self.assertNotIn('authorization',request.headers)
            form=parse_qs(request.content.decode());self.assertEqual(set(form),{'assertion','grant_type'})
            claims=jwt.decode(form['assertion'][0],self.fixture.fixture.key.public_key(),algorithms=['RS256'],audience=google.TOKEN_URI)
            self.assertEqual(claims['scope'],google.SCOPE);self.assertEqual(claims['iss'],self.env['NATIVE_GOOGLE_SERVICE_ACCOUNT_EMAIL'])
            return httpx.Response(200,json=self.fixture.fixture.oauth,headers={'date':date})
        self.assertEqual(request.headers['authorization'],'Bearer '+provider.ACCESS)
        get_url=google.API_ROOT+google.PACKAGE_NAME+'/purchases/subscriptionsv2/tokens/'+quote(provider.PURCHASE,safe='')
        ack_url=google.API_ROOT+google.PACKAGE_NAME+'/purchases/subscriptions/'+self.binding.first_product_id+'/tokens/'+quote(provider.PURCHASE,safe='')+':acknowledge'
        if request.method=='GET':
            self.assertEqual(str(request.url),get_url);self.assertEqual(request.content,b'')
            return httpx.Response(200,json=self.value,headers={'date':date})
        self.assertEqual(request.method,'POST');self.assertEqual(str(request.url),ack_url)
        self.assertEqual(request.content,b'{}');self.assertEqual(request.headers['content-type'],'application/json')
        self.assertTrue(self.issued,'Provider POST must follow persisted write fence')
        if self.ack_on_post:self.value['acknowledgementState']='ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'
        if self.post_mode=='lost':raise httpx.ReadTimeout('PRIVATE_LOST_REPLY '+provider.PURCHASE)
        return httpx.Response(self.post_code,content=b'not empty' if self.post_mode=='body' else b'',headers={'date':date})

    def run_check(self,**kwargs):
        return service.check_owned_acknowledgement(kwargs.get('user',{'id':provider.OWNER}),kwargs.get('account',self.account),
            kwargs.get('token_hash',self.binding.purchase_token_sha256),self.rpc,env=kwargs.get('env',self.env))

    def posts(self):return [r for r in self.requests if r.method=='POST' and str(r.url)!=google.TOKEN_URI]

    def test_real_oauth_get_fence_post_empty_success_fresh_get_and_confirmation(self):
        with self.assertNoLogs('httpx',level='DEBUG'):result=self.run_check()
        self.assertEqual(result.state,'acknowledged');self.assertFalse(result.access_granted);self.assertFalse(result.financial_reservation_released)
        self.assertEqual(len(self.requests),6);self.assertEqual(len(self.posts()),1)
        self.assertEqual([n for n,a in self.calls],['hof_get_google_subscription_owner','hof_prepare_google_purchase_check',
            'hof_claim_google_acknowledgement','hof_confirm_google_purchase_acknowledgement','hof_finish_store_verification'])
        self.assertEqual(self.calls[-1][1],{'p_owner':provider.OWNER,'p_intent':owned.INTENT,'p_lease_token':LEASE})
        for call in self.calls:
            for value in (provider.PURCHASE,provider.ACCESS,self.fixture.fixture.pem):self.assertNotIn(value,json.dumps(call))
        for value in (provider.PURCHASE,provider.ACCESS,self.fixture.fixture.pem):self.assertNotIn(value,repr(result)+json.dumps(asdict(result)))

    def test_lost_post_response_recovered_by_fresh_get_without_second_post(self):
        self.post_mode='lost';result=self.run_check()
        self.assertEqual(result.state,'acknowledged');self.assertEqual(len(self.posts()),1);self.assertEqual(len(self.requests),6)

    def test_post_success_does_not_prove_acknowledgement_or_retry_when_fresh_get_pending(self):
        self.ack_on_post=False;result=self.run_check()
        self.assertEqual(result.state,'unconfirmed');self.assertEqual(len(self.posts()),1)
        self.assertFalse(any('hof_confirm' in n for n,a in self.calls))

    def test_already_acknowledged_get_confirms_without_write_fence_or_post(self):
        self.value['acknowledgementState']='ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'
        result=self.run_check();self.assertEqual(result.state,'acknowledged');self.assertEqual(len(self.requests),2);self.assertEqual(self.posts(),[])
        self.assertFalse(any('hof_claim' in n for n,a in self.calls))

    def test_default_off_and_bad_identity_or_credentials_do_not_spend_budget_or_make_http(self):
        for kwargs in ({'env':{**self.env,'ENABLE_NATIVE_GOOGLE_ACKNOWLEDGEMENT':'false'}},
                       {'env':{**self.env,'NATIVE_GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY':'bad'}},
                       {'user':{'id':provider.OTHER}},{'account':{}},{'token_hash':'bad'}):
            with self.subTest(keys=list(kwargs)),self.assertRaises(service.GoogleAcknowledgementError):self.run_check(**kwargs)
        self.assertEqual(self.calls,[]);self.assertEqual(self.requests,[])

    def test_pending_paused_hold_expired_canceled_and_grace_do_not_acknowledge(self):
        baseline=deepcopy(self.value)
        for raw,state in google.STATES.items():
            if state=='active':continue
            self.calls.clear();self.requests.clear();self.value=deepcopy(baseline);self.value['subscriptionState']=raw
            if state in ('pending','pending_canceled'):
                self.value.pop('startTime');self.value['lineItems'][0].pop('expiryTime')
            if state=='expired':self.value['lineItems'][0]['expiryTime']=(datetime.now(timezone.utc)-timedelta(minutes=1)).isoformat()
            if state=='canceled':self.value['lineItems'][0]['autoRenewingPlan']['autoRenewEnabled']=False
            with self.subTest(state=state):
                self.assertEqual(self.run_check().state,'pending');self.assertEqual(self.posts(),[])
                self.assertFalse(any(n.startswith('hof_claim') or n.startswith('hof_confirm') for n,a in self.calls))
                self.assertEqual(self.calls[-1][0],'hof_finish_store_verification')

    def test_lost_prepare_reply_never_makes_provider_request_or_finishes_unvalidated_lease(self):
        self.lost='hof_prepare_google_purchase_check'
        with self.assertRaises(service.GoogleAcknowledgementError):self.run_check()
        self.assertEqual(len(self.calls),2);self.assertEqual(self.requests,[])

    def test_lost_claim_reply_never_sends_ack_post_or_retries_claim(self):
        self.lost='hof_claim_google_acknowledgement'
        with self.assertRaises(service.GoogleAcknowledgementError):self.run_check()
        self.assertTrue(self.issued);self.assertEqual(len(self.requests),2);self.assertEqual(self.posts(),[])
        self.assertEqual(self.calls[-1][0],'hof_finish_store_verification')

    def test_lost_confirm_reply_not_reported_confirmed_or_retried(self):
        self.lost='hof_confirm_google_purchase_acknowledgement'
        with self.assertRaises(service.GoogleAcknowledgementError):self.run_check()
        self.assertIsNotNone(self.confirmed);self.assertEqual(len(self.posts()),1)
        self.assertEqual(sum(n=='hof_confirm_google_purchase_acknowledgement' for n,a in self.calls),1)

    def test_lost_finish_reply_does_not_change_verified_result_or_trigger_retries(self):
        self.lost='hof_finish_store_verification'
        self.assertEqual(self.run_check().state,'acknowledged')
        self.assertEqual(sum(n=='hof_finish_store_verification' for n,a in self.calls),1)

    def test_confirmed_ledger_with_pending_google_does_not_authorize_new_post(self):
        self.known=datetime.now(timezone.utc).isoformat()
        self.assertEqual(self.run_check().state,'unconfirmed');self.assertEqual(self.posts(),[])
        self.assertFalse(any(n.startswith('hof_claim') for n,a in self.calls))

    def test_denied_write_receipt_returns_unconfirmed_without_post(self):
        self.issued=True
        self.assertEqual(self.run_check().state,'unconfirmed');self.assertEqual(self.posts(),[])

    def test_foreign_context_bad_lease_and_old_nonce_receipts_fail_closed(self):
        for name,changes in [('hof_prepare_google_purchase_check',{'userId':provider.OTHER}),
            ('hof_prepare_google_purchase_check',{'appAccountToken':provider.OTHER}),
            ('hof_prepare_google_purchase_check',{'googlePurchaseCheckVersion':True}),
            ('hof_prepare_google_purchase_check',{'checkNonce':'bad'}),
            ('hof_prepare_google_purchase_check',{'leaseToken':'bad'}),
            ('hof_prepare_google_purchase_check',{'leaseUntil':(datetime.now(timezone.utc)+timedelta(minutes=8)).isoformat()}),
            ('hof_claim_google_acknowledgement',{'checkNonce':provider.OTHER}),
            ('hof_claim_google_acknowledgement',{'issued':1}),
            ('hof_confirm_google_purchase_acknowledgement',{'checkedAt':'2000-01-01T00:00:00Z'}),
            ('hof_confirm_google_purchase_acknowledgement',{'confirmed':False})]:
            self.calls.clear();self.requests.clear();self.issued=False;self.confirmed=None
            self.value['acknowledgementState']='ACKNOWLEDGEMENT_STATE_PENDING';self.change={name:changes}
            with self.subTest(name=name,changes=changes),self.assertRaises(service.GoogleAcknowledgementError):self.run_check()
            if name!='hof_confirm_google_purchase_acknowledgement':self.assertEqual(self.posts(),[])

    def test_throttled_prepare_returns_429_before_google_and_no_lease_finish(self):
        self.change={'hof_prepare_google_purchase_check':{'claimed':False}}
        with self.assertRaises(service.GoogleAcknowledgementError) as caught:self.run_check()
        self.assertEqual(caught.exception.status_code,429);self.assertEqual(self.requests,[]);self.assertEqual(len(self.calls),2)

    def test_foreign_provider_account_or_changed_product_and_link_never_reach_write_fence(self):
        baseline=deepcopy(self.value)
        for mode in ('account','product','link'):
            self.calls.clear();self.requests.clear();self.value=deepcopy(baseline)
            if mode=='account':self.value['externalAccountIdentifiers']['obfuscatedExternalAccountId']=provider.OTHER
            if mode=='product':
                self.value['lineItems'][0].update(productId='hof.google.annual',offerDetails={'basePlanId':'annual'})
            if mode=='link':self.value['linkedPurchaseToken']='fictional-linked-token-12345'
            with self.subTest(mode=mode),self.assertRaises(service.GoogleAcknowledgementError):self.run_check()
            self.assertFalse(any(n.startswith('hof_claim') for n,a in self.calls));self.assertEqual(self.posts(),[])

    def test_failed_recheck_never_reports_acknowledged_after_successful_post(self):
        self.http_failure=6
        with self.assertRaises(service.GoogleAcknowledgementError) as caught:self.run_check()
        self.assertNotIn('PRIVATE',str(caught.exception));self.assertNotIn(provider.PURCHASE,str(caught.exception));self.assertIsNone(caught.exception.__cause__)
        self.assertEqual(len(self.posts()),1);self.assertFalse(any(n.startswith('hof_confirm') for n,a in self.calls))

    def test_empty_success_204_and_ambiguous_post_errors_require_same_fresh_read(self):
        for mode,code in [('success',204),('body',200),('success',302),('success',400),('success',500)]:
            self.calls.clear();self.requests.clear();self.issued=False;self.confirmed=None
            self.value['acknowledgementState']='ACKNOWLEDGEMENT_STATE_PENDING';self.post_mode=mode;self.post_code=code
            with self.subTest(mode=mode,code=code):
                self.assertEqual(self.run_check().state,'acknowledged');self.assertEqual(len(self.posts()),1);self.assertEqual(len(self.requests),6)

    def test_invalid_stale_or_no_longer_active_typed_evidence_never_authorizes_a_write(self):
        for change in ({'checked_at_ms':int(time.time()*1000)-121000},{'checked_at_ms':True},
            {'user_id':provider.OTHER},{'environment':'Sandbox'},{'app_account_token_sha256':'b'*64},
            {'provider_allows_access':1},{'access_until_ms':int(time.time()*1000)-1},{'auto_renew_enabled':False}):
            self.calls.clear();self.requests.clear()
            with self.subTest(change=change),patch.object(google,'read_current_subscription',return_value=replace(
                self.fixture.evidence,acknowledged=False,**change)),self.assertRaises(service.GoogleAcknowledgementError):self.run_check()
            self.assertFalse(any(n.startswith('hof_claim') for n,a in self.calls));self.assertEqual(self.posts(),[])

    def test_oauth_failure_before_post_is_not_retried_and_get_still_checks_pending_state(self):
        self.http_failure=3
        self.assertEqual(self.run_check().state,'unconfirmed');self.assertEqual(self.posts(),[]);self.assertEqual(len(self.requests),5)
        self.assertFalse(any(n.startswith('hof_confirm') for n,a in self.calls))

    def test_provider_period_expiring_during_oauth_does_not_receive_acknowledgement_post(self):
        epoch=time.time
        self.value['lineItems'][0]['expiryTime']=(datetime.now(timezone.utc)+timedelta(seconds=1)).isoformat()
        original=self.rpc
        def advanced(name,args):
            value=original(name,args)
            if name=='hof_claim_google_acknowledgement':self.enterContext(patch.object(service.time,'time',side_effect=lambda:epoch()+2))
            return value
        with patch.object(self,'rpc',side_effect=advanced),self.assertRaises(service.GoogleAcknowledgementError):self.run_check()
        self.assertEqual(self.posts(),[]);self.assertFalse(any(n.startswith('hof_confirm') for n,a in self.calls))

    def test_old_check_leaves_time_for_confirmation_instead_of_posting_near_lease_end(self):
        now=datetime.now(timezone.utc)
        self.change={'hof_prepare_google_purchase_check':{'checkStartedAt':(now-timedelta(seconds=100)).isoformat(),
            'leaseUntil':(now+timedelta(seconds=140)).isoformat()}}
        self.assertEqual(self.run_check().state,'unconfirmed');self.assertEqual(self.posts(),[])

    def test_empty_response_rejects_redirect_compression_nonempty_stale_date_and_late_completion(self):
        stamp=format_datetime(datetime.now(timezone.utc),usegmt=True)
        cases=[(302,b'',{'date':stamp}),(200,b'x',{'date':stamp}),
            (200,b'',{'date':stamp,'content-encoding':'gzip'}),(200,b'',{'date':stamp,'content-length':'1'}),
            (200,b'',{'date':format_datetime(datetime.now(timezone.utc)-timedelta(minutes=6),usegmt=True)})]
        for code,body,headers in cases:
            response=httpx.Response(code,content=body,headers=headers)
            try:
                with self.subTest(code=code,headers=headers),self.assertRaises(service.GoogleAcknowledgementError):service._empty_response(response,time.monotonic())
            finally:response.close()
        response=httpx.Response(200,content=b'',headers={'date':stamp})
        try:
            with self.assertRaises(service.GoogleAcknowledgementError):service._empty_response(response,time.monotonic()-21)
        finally:response.close()


if __name__=='__main__':unittest.main()
