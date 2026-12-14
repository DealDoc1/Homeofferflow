"""Actual Auth and owner-scoped closed-purchase GETs; all HTTP intercepted."""
from copy import deepcopy
from datetime import timedelta
import unittest
from tests import test_apple_pending_purchase as base
from lib import apple_pending_purchase as service


class AppleQueueContextTests(unittest.TestCase):
    def setUp(self):
        self.f=base.ApplePendingPurchaseTests();self.f.setUp()
        self.closed={**self.f.parent,'closed_at':(self.f.created+timedelta(seconds=3)).isoformat(),'close_reason':'store_verified_complete'}
        self.entries=[{'owner_id':base.OWNER,'environment':'Sandbox','intent_id':base.INTENT,'app_account_token':base.TOKEN,
            'original_transaction_id':'20000000000000000','checking_original_transaction_id':'20000000000000000','state':'active'}]
        self.bindings=[{key:self.entries[0][key] for key in service.BINDING_FIELDS.split(',')}]
        self.open=[];self.changed_entry=False;self.changed_parent=False;self.new_open=False
        self.counts={};self.reads=[];self.f.read=self.read

    def read(self,table,query):
        self.reads.append((table,deepcopy(query)));self.assertEqual(query['owner_id'],'eq.'+self.f.auth_owner);self.assertEqual(query['limit'],'2')
        if table=='hof_subscription_checkout_intents':
            if 'closed_at' in query:
                key='open';rows=self.open
                if query['select']!=service.PARENT_FIELDS:raise AssertionError('Wrong open projection')
                if 'id' in query:self.assertEqual(query['id'],'eq.'+base.INTENT)
            else:
                key='closed';self.assertEqual(query['select'],service.PARENT_FIELDS+',close_reason');rows=[self.closed]
            self.counts[key]=self.counts.get(key,0)+1
            if key=='closed' and self.changed_parent and self.counts[key]>1:return []
            if key=='open' and self.new_open and self.counts[key]>1:return [self.f.parent]
        elif table=='hof_store_entitlements':
            self.assertEqual(query['select'],service.ENTITLEMENT_FIELDS);self.assertEqual(query['environment'],'eq.Sandbox')
            key='entry';self.counts[key]=self.counts.get(key,0)+1;rows=self.entries
            if self.changed_entry and self.counts[key]>1:return []
        elif table=='hof_native_purchase_reservations':
            self.assertEqual(query['intent_id'],'eq.'+base.INTENT);self.assertEqual(query['select'],service.RESERVATION_FIELDS);rows=self.f.rows
        else:
            self.assertEqual(table,'hof_apple_subscription_owners');self.assertEqual(query['select'],service.BINDING_FIELDS)
            self.assertEqual(query['environment'],'eq.Sandbox');rows=self.bindings
        return deepcopy(rows)

    def request(self,version=2):
        return self.f.request(query='scope=native_apple_pending&nativeApplePendingVersion='+str(version))

    def test_owned_closed_receipt_context_is_read_only_rechecked_and_not_access_or_purchase_permission(self):
        result=self.request();self.assertEqual(result['status'],200)
        value=result['payload'];self.assertEqual(value['nativeApplePendingVersion'],2);self.assertEqual(value['state'],'owned')
        self.assertEqual(value['userId'],base.OWNER);self.assertEqual(value['intentId'],base.INTENT);self.assertEqual(value['appAccountToken'],base.TOKEN)
        self.assertEqual(value['originalTransactionId'],self.entries[0]['original_transaction_id']);self.assertFalse(value['purchaseStarted'])
        self.assertEqual(len(value['products']),2);self.assertNotIn('subscription',value);self.assertNotIn('finishAllowed',value)
        self.assertEqual(len(self.f.requests),9);self.assertTrue(all(request.method=='GET' for request in self.f.requests))
        self.assertEqual(self.counts,{'open':2,'entry':2,'closed':2})

    def test_old_get_contract_does_not_discover_closed_private_identity(self):
        result=self.request(1);self.assertEqual(result['payload']['state'],'none');self.assertEqual(len(self.f.requests),2)
        self.assertNotIn('originalTransactionId',result['payload']);self.assertNotIn('products',result['payload'])

    def test_open_initial_attempt_preserves_existing_context_without_closed_record_lookup(self):
        self.open=[self.f.parent];result=self.request();self.assertEqual(result['status'],200)
        self.assertEqual(result['payload']['state'],'pending');self.assertNotIn('originalTransactionId',result['payload'])
        self.assertNotIn('entry',self.counts)

    def test_absent_or_incomplete_record_has_no_owned_hints(self):
        self.entries=[];result=self.request();self.assertEqual(result['payload']['state'],'none')
        self.setUp();self.entries[0]['state']='checking';result=self.request();self.assertEqual(result['payload']['state'],'unavailable')
        self.assertNotIn('appAccountToken',result['payload'])

    def test_foreign_or_ambiguous_immutable_identity_and_nonverified_close_reason_are_rejected(self):
        changes=[('entry','owner_id',base.OTHER),('entry','environment','Production'),('entry','intent_id','invalid'),
            ('entry','app_account_token',base.OTHER),('entry','original_transaction_id','bad'),('entry','checking_original_transaction_id','99'),
            ('entry','state','unknown'),('closed','owner_id',base.OTHER),('closed','id',base.OTHER),('closed','request_hash','b'*64),
            ('closed','close_reason','store_not_started'),('closed','close_reason','expired_checkout'),('closed','closed_at',None),
            ('closed','stripe_session_id','cs_fictional'),('binding','owner_id',base.OTHER),('binding','original_transaction_id','99'),
            ('binding','app_account_token',base.OTHER),('binding','environment','Production')]
        for obj,key,value in changes:
            with self.subTest(obj=obj,key=key):
                self.setUp();target=self.entries[0] if obj=='entry' else self.bindings[0] if obj=='binding' else self.closed;target[key]=value
                result=self.request();self.assertEqual(result['status'],503);self.assertNotIn('originalTransactionId',result['payload'])
        for field in ('entries','bindings'):
            self.setUp();setattr(self,field,getattr(self,field)*2);self.assertEqual(self.request()['status'],503)
        self.setUp();self.bindings=[];self.assertEqual(self.request()['status'],503)

    def test_changed_entitlement_closed_parent_or_new_open_checkout_suppresses_stale_context(self):
        for name in ('changed_entry','changed_parent','new_open'):
            self.setUp();setattr(self,name,True);self.assertEqual(self.request()['status'],503)
