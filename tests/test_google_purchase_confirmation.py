"""Actual billing/Auth + official RSA/OAuth/provider/AES, fictional RPC fixtures."""
from copy import deepcopy
from datetime import datetime,timezone,timedelta
from io import BytesIO
import json
import unittest
from unittest.mock import patch
import httpx
from lib import google_purchase_confirmation as service,google_subscription_status as google
from tests import test_google_entitlement_completion as fixtures,test_google_subscription_status as provider
from tests import test_google_purchase_ownership as ownership,test_google_purchase_acknowledgement as ack
from tests.test_subscription_lifecycle_security import portal as API
CLIENT=httpx.Client


class GooglePurchaseConfirmationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):fixtures.GoogleCompletionTests.setUpClass()

    def setUp(self):
        self.f=fixtures.GoogleCompletionTests();self.f.setUp();self.addCleanup(self.f.doCleanups)
        self.a=self.f.fixture;self.o=self.a.fixture;self.o.stored=None
        self.settings={**self.f.env,**{f:'true' for f in service.FLAGS},'SUPABASE_URL':'https://fictional.invalid',
            'SUPABASE_SERVICE_ROLE_KEY':'sb_secret_fictional'}
        self.names=[];self.http=[];self.claim_change={};self.adopt_change={};self.fail=None;self.auth_code=200
        self.request_value={'nativeGoogleConfirmationVersion':1,'intentId':ownership.INTENT,'requestHash':'a'*64,'purchaseToken':provider.PURCHASE}
        self.claim=None

    def rpc(self,name,args):
        self.names.append(name);self.assertEqual(args['p_owner'],provider.OWNER)
        if name=='hof_claim_google_initial_verification':
            self.assertEqual(self.a.requests,[],'Budget before first provider HTTP')
            now=datetime.now(timezone.utc);r=self.o.reservation
            self.claim={'googleInitialCheckVersion':1,'claimed':True,'userId':provider.OWNER,'intentId':ownership.INTENT,
                'requestHash':'a'*64,'appAccountToken':provider.ACCOUNT,'accountCreatedAt':self.o.account.created_at,
                'environment':'Production','productId':r.product_id,'basePlanId':'monthly','billing':r.billing,
                'reservationCreatedAt':r.created_at,'reservationExpiresAt':r.expires_at,'reservationStartedAt':r.started_at,
                'leaseToken':ack.LEASE,'checkStartedAt':now.isoformat(),'leaseUntil':(now+timedelta(minutes=4)).isoformat(),**self.claim_change}
            value=self.claim
        elif name=='hof_bind_google_subscription_owner':value=self.o.rpc(name,args)
        elif name=='hof_adopt_google_initial_check':
            self.assertEqual(len(self.a.requests),2,'First official OAuth+GET precedes adoption; no duplicate GET')
            value={'googlePurchaseCheckVersion':1,'claimed':True,'userId':provider.OWNER,'intentId':ownership.INTENT,
                'appAccountToken':provider.ACCOUNT,'environment':'Production','purchaseTokenSha256':self.a.binding.purchase_token_sha256,
                'checkNonce':ack.LEASE,'leaseToken':ack.LEASE,'checkStartedAt':self.claim['checkStartedAt'],
                'leaseUntil':self.claim['leaseUntil'],'acknowledgedAt':None,**self.adopt_change}
        elif name=='hof_effective_agent_subscription':
            row=None if self.f.saved is None else {'role':'agent','plan':'agent_starter_monthly','status':'active','packet_limit':10,
                'trial_ends_at':None,'current_period_end':self.f.saved['validUntil'],'cancel_at_period_end':False,'cancel_at':None}
            value={'effectiveSubscriptionVersion':1,'userId':provider.OWNER,'source':'google' if row else 'none',
                'subscription':row,'verificationRequired':False}
        else:
            value=self.f.rpc(name,args)
            if name in ('hof_claim_google_acknowledgement','hof_confirm_google_purchase_acknowledgement'):
                value={**value,'checkNonce':args['p_check_nonce']}
        if name==self.fail:raise TimeoutError('PRIVATE '+provider.PURCHASE)
        return value

    def transport(self,request):
        self.http.append(request);self.assertEqual(request.url.host,'fictional.invalid')
        if request.url.path=='/auth/v1/user':
            return httpx.Response(self.auth_code,json={'id':provider.OWNER,'user_metadata':{'id':provider.OTHER}})
        self.assertEqual(request.method,'POST');self.assertNotIn('authorization',request.headers)
        try:value=self.rpc(request.url.path.rsplit('/',1)[-1],json.loads(request.content))
        except TimeoutError:return httpx.Response(500,json={'code':'PRIVATE','message':provider.PURCHASE})
        return httpx.Response(200,json=value)

    def request(self,body=None,raw=None,settings=None,path=None,method='POST',headers=None):
        data=raw if raw is not None else json.dumps(self.request_value if body is None else body).encode()
        h=object.__new__(API.handler);h.path=path or '/api/create-billing-portal?scope=native_google_confirmation'
        h.headers={'Authorization':'Bearer fictional-user','Content-Type':'application/json','Content-Length':str(len(data)),**(headers or {})}
        h.rfile=BytesIO(data);result={};h._json=lambda code,payload:result.update(status=code,payload=payload)
        with patch.dict(API.os.environ,self.settings if settings is None else settings,clear=True),patch.object(API.httpx,'Client',side_effect=lambda **kw:CLIENT(transport=httpx.MockTransport(self.transport),**kw)):
            getattr(h,'do_'+method)()
        self.assertEqual(result['payload'].get('nativeGoogleConfirmationVersion'),1)
        return result

    def test_initial_auth_budget_real_provider_bind_adopt_ack_apply_without_extra_budget_or_get(self):
        result=self.request();self.assertEqual(result['status'],200);self.assertEqual(result['payload']['confirmationState'],'completed')
        self.assertEqual(self.names,['hof_claim_google_initial_verification','hof_bind_google_subscription_owner',
            'hof_adopt_google_initial_check','hof_claim_google_acknowledgement','hof_confirm_google_purchase_acknowledgement',
            'hof_apply_google_entitlement','hof_effective_agent_subscription','hof_finish_store_verification'])
        self.assertEqual(len(self.a.requests),6);self.assertEqual(len(self.a.posts()),1)
        self.assertEqual(result['payload']['subscription']['status'],'active');self.assertFalse(result['payload']['purchaseStarted'])
        for text in (provider.PURCHASE,provider.ACCESS,provider.ACCOUNT,'purchaseTokenSha256','tokenCiphertext','checkNonce','leaseToken','PRIVATE'):
            self.assertNotIn(text,json.dumps(result))

    def test_flag_off_before_auth_or_provider(self):
        for flag in service.FLAGS:self.assertEqual(self.request(settings={**self.settings,flag:'false'})['status'],503)
        self.assertEqual(self.http,[]);self.assertEqual(self.a.requests,[])

    def test_invalid_or_oversized_duplicate_compressed_chunked_body_before_auth(self):
        for change in ({'nativeGoogleConfirmationVersion':True},{'purchaseToken':'bad'},{'requestHash':'bad'},
            {'intentId':provider.PURCHASE},{'userId':provider.OTHER},{'acknowledged':True}):
            self.assertEqual(self.request(body={**self.request_value,**change})['status'],400)
        self.assertEqual(self.request(raw=b'{"nativeGoogleConfirmationVersion":1,"nativeGoogleConfirmationVersion":1}')['status'],400)
        self.assertEqual(self.request(raw=b' '*8193)['status'],413)
        for headers in ({'Content-Encoding':'gzip'},{'Transfer-Encoding':'chunked'},{'Content-Type':'text/plain'}):
            self.assertEqual(self.request(headers=headers)['status'],400)
        self.assertEqual(self.http,[])

    def test_missing_auth_or_get_duplicate_or_extra_scope_cannot_verify(self):
        self.assertEqual(self.request(headers={'Authorization':''})['status'],401)
        self.assertEqual(self.request(method='GET')['status'],405)
        for suffix in ('&scope=native_google_confirmation','&extra=1','&scope=native_google_recovery'):
            self.assertEqual(self.request(path='/api/create-billing-portal?scope=native_google_confirmation'+suffix)['status'],400)
        self.assertEqual(self.http,[])

    def test_invalid_credentials_or_encryption_before_claim_or_provider(self):
        for change in ({'NATIVE_STORE_TOKEN_KEYS_JSON':'{}'},{'NATIVE_STORE_TOKEN_ACTIVE_KEY_ID':'missing'},
            {'NATIVE_GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY':'bad'}):
            self.assertEqual(self.request(settings={**self.settings,**change})['status'],503)
        self.assertEqual(self.names,[]);self.assertEqual(self.a.requests,[])

    def test_rate_limit_and_lost_claim_never_contact_provider_or_guess_lease_cleanup(self):
        self.claim_change={'claimed':False};self.assertEqual(self.request()['status'],429)
        self.claim_change={};self.fail='hof_claim_google_initial_verification';self.assertEqual(self.request()['status'],503)
        self.assertEqual(self.names,['hof_claim_google_initial_verification']*2);self.assertEqual(self.a.requests,[])

    def test_foreign_claim_or_wrong_base_plan_does_not_bind_or_contact_google(self):
        for change in ({'userId':provider.OTHER},{'basePlanId':'wrong'},{'requestHash':'b'*64},{'leaseToken':'bad'}):
            self.claim_change=change;self.assertEqual(self.request()['status'],503)
        self.assertEqual(self.names,['hof_claim_google_initial_verification']*4);self.assertEqual(self.a.requests,[])

    def test_lost_bind_or_adopt_finishes_known_lease_without_ack_or_completion(self):
        self.fail='hof_bind_google_subscription_owner';result=self.request();self.assertEqual(result['status'],503)
        self.assertEqual(self.names[-1],'hof_finish_store_verification');self.assertEqual(self.a.posts(),[])

    def test_lost_adopt_does_not_get_another_lease_or_post_ack(self):
        self.fail='hof_adopt_google_initial_check';self.assertEqual(self.request()['status'],503)
        self.assertEqual(self.names[-1],'hof_finish_store_verification');self.assertEqual(self.a.posts(),[])
        self.assertNotIn('hof_prepare_google_purchase_check',self.names)

    def test_mismatched_adopted_lease_cannot_authorize_ack(self):
        self.adopt_change={'checkNonce':ack.NONCE};self.assertEqual(self.request()['status'],503)
        self.assertEqual(self.a.posts(),[]);self.assertEqual(self.names[-1],'hof_finish_store_verification')

    def test_inactive_initial_receipt_is_bound_but_never_completes_or_frees_parent(self):
        self.a.value.update(subscriptionState='SUBSCRIPTION_STATE_EXPIRED')
        self.a.value['lineItems'][0]['expiryTime']=(datetime.now(timezone.utc)-timedelta(minutes=1)).isoformat()
        result=self.request();self.assertEqual(result['status'],200);self.assertEqual(result['payload']['confirmationState'],'recovery_required')
        self.assertIsNone(result['payload']['subscription']);self.assertNotIn('hof_apply_google_entitlement',self.names)
        self.assertEqual(self.a.posts(),[]);self.assertEqual(self.names[-1],'hof_finish_store_verification')

    def test_pending_initial_receipt_never_acknowledges_or_grants_access(self):
        self.a.value.update(subscriptionState='SUBSCRIPTION_STATE_PENDING');self.a.value.pop('startTime')
        self.a.value['lineItems'][0].pop('expiryTime')
        result=self.request();self.assertEqual(result['status'],200);self.assertEqual(result['payload']['confirmationState'],'pending')
        self.assertIsNone(result['payload']['subscription']);self.assertEqual(self.a.posts(),[])
        self.assertNotIn('hof_apply_google_entitlement',self.names)

    def test_lost_ack_response_rechecks_actual_google_once_and_completes(self):
        self.a.post_mode='lost';self.assertEqual(self.request()['payload']['confirmationState'],'completed')
        self.assertEqual(len(self.a.posts()),1)

    def test_unconfirmed_ack_keeps_purchase_pending_without_completion(self):
        self.a.ack_on_post=False;result=self.request();self.assertEqual(result['status'],200)
        self.assertEqual(result['payload']['confirmationState'],'pending');self.assertNotIn('hof_apply_google_entitlement',self.names)

    def test_lost_completion_is_not_retried_or_reported_success(self):
        self.fail='hof_apply_google_entitlement';result=self.request();self.assertEqual(result['status'],503)
        self.assertEqual(self.names.count('hof_apply_google_entitlement'),1);self.assertEqual(self.names[-1],'hof_finish_store_verification')

    def test_auth_rejection_or_transport_failure_never_reaches_provider(self):
        for code,expected in ((401,401),(403,401),(500,503)):
            self.auth_code=code;self.assertEqual(self.request()['status'],expected)
        self.assertEqual(self.names,[]);self.assertEqual(self.a.requests,[])

    def test_already_acknowledged_actual_initial_receipt_completes_without_provider_write(self):
        self.a.value['acknowledgementState']='ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'
        result=self.request();self.assertEqual(result['payload']['confirmationState'],'completed')
        self.assertEqual(len(self.a.requests),2);self.assertEqual(self.a.posts(),[])
        self.assertNotIn('hof_claim_google_acknowledgement',self.names)

    def test_wrong_actual_provider_account_never_binds_or_acknowledges(self):
        self.a.value['externalAccountIdentifiers']['obfuscatedExternalAccountId']=provider.OTHER
        result=self.request();self.assertEqual(result['status'],503)
        self.assertNotIn('hof_bind_google_subscription_owner',self.names);self.assertEqual(self.a.posts(),[])
        self.assertEqual(self.names[-1],'hof_finish_store_verification')
