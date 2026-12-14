"""Actual provider evidence and AES-GCM; private RPC fixtures, never live keys."""
import base64
from copy import deepcopy
from dataclasses import replace,asdict
from datetime import datetime,timezone,timedelta
import hashlib
import json
import unittest
from lib import google_purchase_ownership as service
from lib.native_purchase_reservation import NativePurchaseReservation
from tests import test_google_subscription_status as provider

INTENT='ffffffff-ffff-4fff-8fff-ffffffffffff'


def keys():
    return {'NATIVE_STORE_TOKEN_ACTIVE_KEY_ID':'old','NATIVE_STORE_TOKEN_KEYS_JSON':json.dumps({
        'old':base64.urlsafe_b64encode(b'A'*32).decode().rstrip('='),'new':base64.urlsafe_b64encode(b'B'*32).decode().rstrip('=')})}


def reply(args):
    return {'googlePurchaseOwnershipVersion':1,'created':True,'userId':args['p_owner'],'appAccountToken':args['p_app_account_token'],
        'intentId':args['p_intent'],'environment':args['p_environment'],'purchaseTokenSha256':args['p_token_sha256'],
        'linkedPurchaseTokenSha256':args['p_linked_sha256'],'packageName':'com.homeofferflow.agent',
        'encryptionKeyId':args['p_key_id'],'tokenCiphertext':args['p_ciphertext'],'firstProductId':args['p_product'],
        'firstBasePlanId':args['p_base_plan'],'firstBilling':args['p_billing'],'firstObservedAt':args['p_observed_at'],
        'createdAt':datetime.now(timezone.utc).isoformat()}


class GooglePurchaseOwnershipTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):provider.GoogleSubscriptionStatusTests.setUpClass()

    def setUp(self):
        self.fixture=provider.GoogleSubscriptionStatusTests();self.fixture.setUp();self.addCleanup(self.fixture.doCleanups)
        self.env={**self.fixture.env,**keys()};self.account=self.fixture.account
        now=datetime.now(timezone.utc)
        self.reservation=NativePurchaseReservation(INTENT,provider.OWNER,'a'*64,provider.ACCOUNT,'google','Production',
            'hof.google.monthly','monthly',(now-timedelta(seconds=20)).isoformat(),(now+timedelta(days=1,seconds=-20)).isoformat(),(now-timedelta(seconds=10)).isoformat())
        self.evidence=self.fixture.read();self.calls=[];self.stored=None;self.change={};self.lost=False

    def rpc(self,name,args):
        self.calls.append((name,deepcopy(args)))
        if name=='hof_bind_google_subscription_owner':
            value=reply(args) if self.stored is None else {**self.stored,'created':False}
            if self.stored is None:self.stored=deepcopy(value)
            if self.lost:raise TimeoutError('PRIVATE_RPC_DETAIL')
        else:
            self.assertEqual(name,'hof_get_google_subscription_owner');value=deepcopy(self.stored)
        return {**value,**self.change} if value is not None else None

    def bind(self,**kwargs):
        return service.bind_google(provider.OWNER,kwargs.get('account',self.account),kwargs.get('reservation',self.reservation),
            kwargs.get('evidence',self.evidence),kwargs.get('token',provider.PURCHASE),self.rpc,env=kwargs.get('env',self.env))

    def test_real_provider_evidence_is_encrypted_bound_and_read_without_plaintext_rpc_or_access_grant(self):
        binding=self.bind();self.assertEqual(len(self.calls),1)
        self.assertFalse(binding.current_entitlement_verified)
        serialized=json.dumps(self.calls)+json.dumps(asdict(binding))+repr(binding)
        for value in (provider.PURCHASE,provider.ACCESS,self.fixture.pem):self.assertNotIn(value,serialized)
        self.assertEqual(service.open_purchase_token(binding,env=self.env),provider.PURCHASE)
        found=service.get_owned_google(provider.OWNER,self.account,binding.purchase_token_sha256,self.rpc,env=self.env)
        self.assertEqual(found,binding);self.assertEqual(self.calls[-1][1],{'p_owner':provider.OWNER,'p_environment':'Production','p_token_sha256':hashlib.sha256(provider.PURCHASE.encode()).hexdigest()})

    def test_encryption_authenticates_owner_account_intent_environment_hash_link_product_and_key(self):
        binding=self.bind()
        for change in ({'user_id':provider.OTHER},{'app_account_token':provider.OTHER},{'intent_id':provider.OTHER},
                       {'environment':'Sandbox'},{'purchase_token_sha256':'c'*64},{'linked_purchase_token_sha256':'d'*64},
                       {'first_product_id':'foreign'},{'first_base_plan_id':'other'},{'first_billing':'annual'},
                       {'encryption_key_id':'new'},{'package_name':'foreign.package'},
                       {'token_ciphertext':binding.token_ciphertext[:-1]+('A' if binding.token_ciphertext[-1]!='A' else 'B')}):
            with self.subTest(fields=list(change)),self.assertRaises(service.GoogleOwnershipError):
                service.open_purchase_token(replace(binding,**change),env=self.env)

    def test_replay_and_key_rotation_retain_original_ciphertext_and_old_key_support(self):
        first=self.bind();self.assertEqual(self.bind(),first)
        self.assertNotEqual(self.calls[0][1]['p_ciphertext'].split('.')[1],self.calls[1][1]['p_ciphertext'].split('.')[1])
        self.env['NATIVE_STORE_TOKEN_ACTIVE_KEY_ID']='new'
        second=self.bind();self.assertEqual(second,first)
        self.assertEqual(self.calls[-1][1]['p_key_id'],'new')
        self.assertEqual(second.encryption_key_id,'old');self.assertEqual(service.open_purchase_token(second,env=self.env),provider.PURCHASE)
        without_old={**self.env,'NATIVE_STORE_TOKEN_KEYS_JSON':json.dumps({'new':json.loads(self.env['NATIVE_STORE_TOKEN_KEYS_JSON'])['new']})}
        with self.assertRaises(service.GoogleOwnershipError):service.open_purchase_token(second,env=without_old)

    def test_foreign_stale_unstarted_wrong_store_or_mismatched_evidence_fails_before_rpc(self):
        for change in ({'user_id':provider.OTHER},{'app_account_token_sha256':'f'*64},{'environment':'Sandbox'},
                       {'purchase_token_sha256':'f'*64},{'product_id':'wrong'},{'base_plan_id':'wrong'},
                       {'checked_at_ms':int(datetime.now(timezone.utc).timestamp()*1000)-121000}):
            with self.subTest(fields=list(change)),self.assertRaises(service.GoogleOwnershipError):self.bind(evidence=replace(self.evidence,**change))
        for change in ({'started_at':None},{'google_base_plan_id':'annual'},{'store':'apple'},{'user_id':provider.OTHER},{'app_account_token':provider.OTHER}):
            with self.assertRaises(service.GoogleOwnershipError):self.bind(reservation=replace(self.reservation,**change))
        self.assertEqual(self.calls,[])

    def test_bad_encryption_configuration_has_no_rpc_or_generated_fallback_key(self):
        for changes in ({'NATIVE_STORE_TOKEN_KEYS_JSON':''},{'NATIVE_STORE_TOKEN_ACTIVE_KEY_ID':'missing'},
                        {'NATIVE_STORE_TOKEN_KEYS_JSON':'{"old":"bad"}'},{'NATIVE_STORE_TOKEN_KEYS_JSON':'[]'},
                        {'NATIVE_STORE_TOKEN_KEYS_JSON':'{"old":"first","old":"second"}'}):
            with self.assertRaises(service.GoogleOwnershipError):self.bind(env={**self.env,**changes})
        self.assertEqual(self.calls,[])

    def test_lost_rpc_reply_never_retries_or_changes_financial_state(self):
        self.lost=True
        with self.assertRaises(service.GoogleOwnershipError) as caught:self.bind()
        self.assertEqual(len(self.calls),1);self.assertNotIn('PRIVATE',str(caught.exception))
        self.lost=False;recovered=self.bind();self.assertEqual(recovered.token_ciphertext,self.stored['tokenCiphertext'])
        self.assertEqual(len(self.calls),2)

    def test_foreign_malformed_or_corrupt_lookup_is_not_a_saved_purchase(self):
        token_hash=self.evidence.purchase_token_sha256
        self.assertIsNone(service.get_owned_google(provider.OWNER,self.account,token_hash,self.rpc,env=self.env))
        self.bind()
        for change in ({'userId':provider.OTHER},{'intentId':'bad'},{'appAccountToken':provider.OTHER},
                       {'environment':'Sandbox'},{'purchaseTokenSha256':'c'*64},{'created':1},
                       {'googlePurchaseOwnershipVersion':True},{'firstObservedAt':'2000-01-01T00:00:00Z'},
                       {'tokenCiphertext':'v1.'+'A'*16+'.'+'B'*43}):
            self.change=change
            with self.subTest(fields=list(change)),self.assertRaises(service.GoogleOwnershipError):
                service.get_owned_google(provider.OWNER,self.account,token_hash,self.rpc,env=self.env)


if __name__=='__main__':unittest.main()
