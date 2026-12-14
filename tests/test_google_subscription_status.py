"""Official Google OAuth signing + bounded intercepted HTTP; no live credentials."""
from copy import deepcopy
from dataclasses import asdict
from datetime import datetime,timezone,timedelta
from email.utils import format_datetime
import hashlib
import importlib.metadata
import json
from pathlib import Path
import time
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs,quote

import httpx
import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa,ec
from lib import google_subscription_status as service
from lib.store_purchase_ownership import StoreAccountIdentity

OWNER='cccccccc-cccc-4ccc-8ccc-cccccccccccc'
OTHER='dddddddd-dddd-4ddd-8ddd-dddddddddddd'
ACCOUNT='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
PURCHASE='fictional.private/token+only_123456789'
ACCESS='fictional-access-token-for-qa-only'


class GoogleSubscriptionStatusTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.key=rsa.generate_private_key(public_exponent=65537,key_size=2048)
        cls.pem=cls.key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()).decode()

    def setUp(self):
        self.env={'NATIVE_GOOGLE_ENVIRONMENT':'Production',
            'NATIVE_GOOGLE_AGENT_MONTHLY_PRODUCT_ID':'hof.google.monthly','NATIVE_GOOGLE_AGENT_ANNUAL_PRODUCT_ID':'hof.google.annual',
            'NATIVE_GOOGLE_AGENT_MONTHLY_BASE_PLAN_ID':'monthly','NATIVE_GOOGLE_AGENT_ANNUAL_BASE_PLAN_ID':'annual',
            'NATIVE_GOOGLE_SERVICE_ACCOUNT_EMAIL':'qa-reader@fictional-project.iam.gserviceaccount.com',
            'NATIVE_GOOGLE_SERVICE_ACCOUNT_KEY_ID':'a'*40,'NATIVE_GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY':self.pem}
        self.account=StoreAccountIdentity(OWNER,ACCOUNT,'2026-12-10T00:00:00Z')
        now=datetime.now(timezone.utc)
        self.value={'kind':'androidpublisher#subscriptionPurchaseV2',
            'startTime':(now-timedelta(hours=1)).isoformat(),'subscriptionState':'SUBSCRIPTION_STATE_ACTIVE',
            'acknowledgementState':'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
            'externalAccountIdentifiers':{'obfuscatedExternalAccountId':ACCOUNT,'externalAccountId':'PRIVATE_EMAIL'},
            'lineItems':[{'productId':'hof.google.monthly','expiryTime':(now+timedelta(days=1)).isoformat(),
                'offerDetails':{'basePlanId':'monthly'},'autoRenewingPlan':{'autoRenewEnabled':True}}],
            'subscribeWithGoogleInfo':{'emailAddress':'PRIVATE_EMAIL'}}
        self.oauth={'access_token':ACCESS,'token_type':'Bearer','expires_in':3600}
        self.requests=[];self.codes=[200,200];self.raw={};self.extra={};self.no_length=False;self.network_fail=None
        self.transport=httpx.MockTransport(self.handle);self.addCleanup(self.transport.close)
        self.transport_factory=self.enterContext(patch.object(service.httpx,'HTTPTransport',return_value=self.transport))

    def handle(self,request):
        self.requests.append(request);index=len(self.requests)-1
        self.assertLess(index,2,'No OAuth/Google API retries or linked-token traversal')
        if self.network_fail==index:raise httpx.ReadTimeout('PRIVATE_TRANSPORT_DETAIL')
        self.assertEqual(request.headers['accept-encoding'],'identity')
        self.assertEqual(request.headers['cache-control'],'no-store, no-cache')
        self.assertEqual(request.extensions['timeout'],{'connect':15.0,'read':15.0,'write':15.0,'pool':15.0})
        if index==0:
            self.assertEqual(str(request.url),service.TOKEN_URI);self.assertEqual(request.method,'POST')
            self.assertNotIn('authorization',request.headers)
            form=parse_qs(request.content.decode());self.assertEqual(set(form),{'assertion','grant_type'})
            self.assertEqual(form['grant_type'],['urn:ietf:params:oauth:grant-type:jwt-bearer'])
            claims=jwt.decode(form['assertion'][0],self.key.public_key(),algorithms=['RS256'],audience=service.TOKEN_URI,
                issuer=self.env['NATIVE_GOOGLE_SERVICE_ACCOUNT_EMAIL'])
            self.assertEqual(claims['scope'],service.SCOPE);self.assertNotIn('sub',claims)
            self.assertEqual(claims['exp']-claims['iat'],3600)
            self.assertEqual(jwt.get_unverified_header(form['assertion'][0])['kid'],'a'*40)
            value=self.oauth
        else:
            self.assertEqual(request.method,'GET');self.assertEqual(request.content,b'')
            self.assertEqual(str(request.url),service.API_ROOT+service.PACKAGE_NAME+'/purchases/subscriptionsv2/tokens/'+quote(PURCHASE,safe=''))
            self.assertEqual(request.headers['authorization'],'Bearer '+self.oauth['access_token']);value=self.value
        headers={'date':format_datetime(datetime.now(timezone.utc),usegmt=True),'content-type':'application/json',**self.extra.get(index,{})}
        response=httpx.Response(self.codes[index],content=self.raw.get(index,json.dumps(value).encode()),headers=headers)
        if self.no_length:del response.headers['content-length']
        return response

    def read(self,**kwargs):
        return service.read_current_subscription(kwargs.get('owner',OWNER),kwargs.get('account',self.account),kwargs.get('token',PURCHASE),env=kwargs.get('env',self.env))

    def test_pinned_official_credentials_sign_real_rsa_and_make_only_oauth_plus_exact_google_get(self):
        self.assertEqual(importlib.metadata.version('google-auth'),'2.63.5')
        self.assertEqual(importlib.metadata.version('cryptography'),'50.0.2')
        result=self.read();self.assertEqual(len(self.requests),2)
        self.assertEqual(self.transport_factory.call_count,2)
        for call in self.transport_factory.call_args_list:self.assertEqual(call.kwargs,{'verify':True,'trust_env':False,'retries':0})
        self.assertEqual((result.user_id,result.product_id,result.base_plan_id,result.billing),(OWNER,'hof.google.monthly','monthly','monthly'))
        self.assertTrue(result.provider_allows_access);self.assertTrue(result.production_access_eligible);self.assertFalse(result.access_granted)
        self.assertEqual(result.purchase_token_sha256,hashlib.sha256(PURCHASE.encode()).hexdigest())
        self.assertEqual(service.PACKAGE_NAME,json.loads(Path('mobile/app.json').read_text())['expo']['android']['package'])

    def test_test_purchase_is_explicit_and_never_production_eligible(self):
        self.value['testPurchase']={}
        with self.assertRaises(service.GoogleStatusError):self.read()
        self.requests.clear();self.env['NATIVE_GOOGLE_ENVIRONMENT']='Sandbox'
        result=self.read();self.assertEqual(result.environment,'Sandbox');self.assertTrue(result.provider_allows_access);self.assertFalse(result.production_access_eligible)

    def test_shared_product_with_distinct_google_base_plans_uses_exact_pair_for_cadence(self):
        self.env['NATIVE_GOOGLE_AGENT_ANNUAL_PRODUCT_ID']='hof.google.monthly'
        self.value['lineItems'][0]['offerDetails']['basePlanId']='annual'
        result=self.read();self.assertEqual(result.billing,'annual');self.assertEqual(result.base_plan_id,'annual')
        self.requests.clear()
        self.env.update(NATIVE_GOOGLE_AGENT_MONTHLY_PRODUCT_ID='1hof.subscription',NATIVE_GOOGLE_AGENT_ANNUAL_PRODUCT_ID='1hof.subscription')
        self.value['lineItems'][0]['productId']='1hof.subscription'
        self.assertEqual(self.read().billing,'annual')
        self.requests.clear();self.env['NATIVE_GOOGLE_AGENT_ANNUAL_BASE_PLAN_ID']='monthly'
        with self.assertRaises(service.GoogleStatusError):self.read()
        self.assertEqual(self.requests,[])

    def test_all_provider_states_keep_current_access_separate_from_renewal_and_financial_authority(self):
        baseline=deepcopy(self.value)
        for raw,state in service.STATES.items():
            self.requests.clear();self.value=deepcopy(baseline);self.value['subscriptionState']=raw
            if state in ('pending','pending_canceled'):
                self.value.pop('startTime');self.value['lineItems'][0].pop('expiryTime')
            if state=='expired':self.value['lineItems'][0]['expiryTime']=(datetime.now(timezone.utc)-timedelta(minutes=1)).isoformat()
            if state=='canceled':self.value['lineItems'][0]['autoRenewingPlan']['autoRenewEnabled']=False
            with self.subTest(state=state):
                result=self.read();self.assertEqual(result.state,state);self.assertEqual(result.provider_allows_access,state in ('active','grace_period','canceled'))
                self.assertEqual(result.access_until_ms is not None,result.provider_allows_access);self.assertFalse(result.access_granted)
                self.assertEqual(len(self.requests),2)

    def test_pending_ack_and_linked_purchase_require_further_coordinator_proof_without_provider_mutations(self):
        self.value['acknowledgementState']='ACKNOWLEDGEMENT_STATE_PENDING'
        result=self.read();self.assertTrue(result.provider_allows_access);self.assertFalse(result.acknowledged);self.assertFalse(result.production_access_eligible)
        self.requests.clear();self.value['acknowledgementState']='ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'
        linked='fictional-other-private-token-123456';self.value['linkedPurchaseToken']=linked
        result=self.read();self.assertEqual(result.linked_purchase_token_sha256,hashlib.sha256(linked.encode()).hexdigest())
        self.assertFalse(result.production_access_eligible);self.assertEqual(len(self.requests),2)

    def test_snapshot_repr_serialization_and_errors_do_not_expose_tokens_keys_or_google_profile(self):
        result=self.read();public=json.dumps(asdict(result))+repr(result)
        for value in (PURCHASE,ACCESS,self.pem,'PRIVATE_EMAIL',ACCOUNT):self.assertNotIn(value,public)
        self.requests.clear();self.value['externalAccountIdentifiers']['obfuscatedExternalAccountId']=OTHER
        with self.assertRaises(service.GoogleStatusError) as caught:self.read()
        self.assertEqual(str(caught.exception),'Current Google Play subscription could not be verified. No access was changed.')
        self.assertIsNone(caught.exception.__cause__)

    def test_invalid_owned_identity_token_and_server_configuration_make_no_http_request(self):
        for args in ({'owner':OTHER},{'account':{}},{'account':StoreAccountIdentity(OWNER,'bad','irrelevant')},
                     {'token':'https://untrusted.invalid/path'},{'token':'x'*4097}):
            with self.assertRaises(service.GoogleStatusError):self.read(**args)
        for key,value in [('NATIVE_GOOGLE_ENVIRONMENT','Unknown'),('NATIVE_GOOGLE_AGENT_MONTHLY_BASE_PLAN_ID','wrong/base'),
            ('NATIVE_GOOGLE_SERVICE_ACCOUNT_EMAIL','client@example.test'),('NATIVE_GOOGLE_SERVICE_ACCOUNT_KEY_ID','invalid'),
            ('NATIVE_GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY','bad'),('NATIVE_GOOGLE_AGENT_ANNUAL_PRODUCT_ID',''),
            ('NATIVE_GOOGLE_AGENT_MONTHLY_PRODUCT_ID','a'*41),('NATIVE_GOOGLE_AGENT_MONTHLY_BASE_PLAN_ID','monthly-')]:
            with self.subTest(key=key),self.assertRaises(service.GoogleStatusError):self.read(env={**self.env,key:value})
        ec_key=ec.generate_private_key(ec.SECP256R1()).private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()).decode()
        with self.assertRaises(service.GoogleStatusError):self.read(env={**self.env,'NATIVE_GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY':ec_key})
        self.assertEqual(self.requests,[])

    def test_foreign_account_product_base_plan_environment_and_unknown_state_fail_closed(self):
        baseline=deepcopy(self.value)
        cases=[{'externalAccountIdentifiers':{'obfuscatedExternalAccountId':OTHER}},
            {'subscriptionState':'ACTIVE'},{'subscriptionState':'SUBSCRIPTION_STATE_FUTURE'},
            {'acknowledgementState':'UNKNOWN'},{'testPurchase':False},{'kind':'other'},
            {'lineItems':[]},{'lineItems':[baseline['lineItems'][0]]*2},
            {'lineItems':[{**baseline['lineItems'][0],'productId':'foreign'}]},
            {'lineItems':[{**baseline['lineItems'][0],'offerDetails':{'basePlanId':'annual'}}]},
            {'lineItems':[{**baseline['lineItems'][0],'prepaidPlan':{}}]},
            {'lineItems':[{**baseline['lineItems'][0],'autoRenewingPlan':{'autoRenewEnabled':1}}]},
            {'linkedPurchaseToken':PURCHASE}]
        for changes in cases:
            self.requests.clear();self.value={**deepcopy(baseline),**changes}
            with self.subTest(fields=list(changes)),self.assertRaises(service.GoogleStatusError):self.read()
            self.assertEqual(len(self.requests),2)

    def test_invalid_dates_missing_paid_period_and_contradictory_state_cannot_produce_access(self):
        baseline=deepcopy(self.value)
        for field,value in [('expiryTime','2026-02-30T12:00:00Z'),('expiryTime',None),
            ('expiryTime','2020-01-01T00:00:00Z'),('expiryTime','2026-12-11T25:00:00Z')]:
            self.requests.clear();self.value=deepcopy(baseline);self.value['lineItems'][0][field]=value
            with self.subTest(value=value),self.assertRaises(service.GoogleStatusError):self.read()
        for state,renew in [('ACTIVE',False),('CANCELED',True),('EXPIRED',True)]:
            self.requests.clear();self.value=deepcopy(baseline);self.value['subscriptionState']='SUBSCRIPTION_STATE_'+state
            self.value['lineItems'][0]['autoRenewingPlan']['autoRenewEnabled']=renew
            with self.subTest(state=state),self.assertRaises(service.GoogleStatusError):self.read()

    def test_oauth_errors_invalid_token_or_redirect_never_retry_or_contact_google_subscription_api(self):
        baseline=deepcopy(self.oauth)
        for code in (301,401,429,500,503):
            self.requests.clear();self.codes=[code,200]
            with self.subTest(code=code),self.assertRaises(service.GoogleStatusError):self.read()
            self.assertEqual(len(self.requests),1)
        self.codes=[200,200]
        for value in ({'access_token':'bad\nvalue'},{'expires_in':True},{'expires_in':3601},{'token_type':'Other'}):
            self.requests.clear();self.oauth={**baseline,**value}
            with self.assertRaises(service.GoogleStatusError):self.read()
            self.assertEqual(len(self.requests),1)

    def test_provider_failures_bad_transport_json_duplicates_and_oversize_never_fallback_or_retry(self):
        for index in (0,1):
            for mode in ('http','network','date','mime','encoding','duplicate','nan','oversize','oversize_stream','wrong_length'):
                self.requests.clear();self.codes=[200,200];self.raw={};self.extra={};self.no_length=False
                self.network_fail=index if mode=='network' else None
                if mode=='http':self.codes[index]=503
                if mode=='date':self.extra[index]={'date':'Thu, 01 Jan 1970 00:00:00 GMT'}
                if mode=='mime':self.extra[index]={'content-type':'text/html'}
                if mode=='encoding':self.extra[index]={'content-encoding':'gzip'}
                if mode=='duplicate':self.raw[index]=b'{"access_token":"first","access_token":"second"}'
                if mode=='nan':self.raw[index]=b'{"amount":NaN}'
                if mode.startswith('oversize'):self.raw[index]=b' '*(70000);self.no_length=mode=='oversize_stream'
                if mode=='wrong_length':self.extra[index]={'content-length':'7'}
                with self.subTest(index=index,mode=mode),self.assertRaises(service.GoogleStatusError):self.read()
                self.assertEqual(len(self.requests),index+1)

    def test_rfc3339_nanoseconds_are_supported_without_changing_period_day(self):
        future=datetime.now(timezone.utc)+timedelta(days=1)
        self.value['lineItems'][0]['expiryTime']=future.strftime('%Y-%m-%dT%H:%M:%S')+'.123456789Z'
        result=self.read();self.assertEqual(result.access_until_ms%1000,123)

    def test_opaque_bearer_padding_is_accepted_and_observed_late_body_does_not_retry(self):
        self.oauth['access_token']=ACCESS+'=='
        self.assertTrue(self.read().provider_allows_access)
        self.requests.clear();self.oauth['access_token']=ACCESS
        original=self.handle
        elapsed=[0]
        def delayed(request):
            value=original(request);elapsed[0]=30;return value
        with patch.object(self.transport,'handler',side_effect=delayed),patch.object(service.time,'monotonic',side_effect=lambda:elapsed[0]):
            with self.assertRaises(service.GoogleStatusError):self.read()
        self.assertEqual(len(self.requests),1)


if __name__=='__main__':unittest.main()
