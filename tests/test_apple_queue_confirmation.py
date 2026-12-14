"""Exact queued receipt proof through real Auth/Apple crypto/status fixture HTTP."""
from io import BytesIO
import json,time,unittest
from unittest.mock import patch
from tests import test_apple_purchase_recovery as saved
API,CLIENT,INTENT=saved.API,saved.CLIENT,saved.INTENT
from tests import test_apple_subscription_status as fixtures
from lib import apple_queue_confirmation as service
import httpx


class AppleQueueConfirmationTests(unittest.TestCase):
    def setUp(self):
        self.f=saved.ApplePurchaseRecoveryTests();self.f.setUp();self.addCleanup(self.f.doCleanups)
        self.settings={**self.f.settings,'ENABLE_NATIVE_APPLE_PURCHASE_CONFIRMATION':'true'}
        self.signed=self.f.chain.sign(self.f.tx)

    def request(self,*,body=None,raw=None,method='POST',path=None,headers=None,settings=None):
        self.f.rpc_names.clear()
        value={'nativeAppleQueueConfirmationVersion':1,'intentId':INTENT,'signedTransaction':self.signed}
        data=raw if raw is not None else json.dumps(value if body is None else body).encode()
        h=object.__new__(API.handler);h.path=path or '/api/create-billing-portal?scope=native_apple_queue_confirmation'
        h.headers={'Authorization':'Bearer fictional-user','Content-Type':'application/json','Content-Length':str(len(data)),**(headers or {})};h.rfile=BytesIO(data)
        result={};h._json=lambda code,payload:result.update(status=code,payload=payload)
        with patch.dict(API.os.environ,self.settings if settings is None else settings,clear=True),patch.object(API.httpx,'Client',
                side_effect=lambda **kw:CLIENT(transport=httpx.MockTransport(self.f.transport),**kw)):
            getattr(h,'do_'+method)()
        return result

    def test_exact_receipt_proof_after_recorded_current_status_no_new_purchase_or_binding(self):
        result=self.request();self.assertEqual(result['status'],200)
        value=result['payload'];self.assertIs(value['finishAllowed'],True);self.assertFalse(value['purchaseStarted'])
        self.assertEqual(value['receiptTransactionId'],self.f.tx['transactionId']);self.assertEqual(value['state'],'active')
        self.assertEqual(self.f.rpc_names,['hof_claim_apple_purchase_recovery','hof_prepare_apple_entitlement_check',
            'hof_apply_apple_entitlement','hof_effective_agent_subscription','hof_finish_apple_purchase_recovery'])
        self.assertEqual(len(self.f.events),1);self.assertGreaterEqual(self.f.ocsp.call_count,2)
        for private in (self.signed,fixtures.TOKEN,'originalTransactionId','leaseToken','firstReceiptSha256','PRIVATE'):
            self.assertNotIn(private,json.dumps(result))

    def test_latest_owned_lookup_and_production_keep_exact_incoming_not_current_transaction_id(self):
        self.f.environment='Production';self.settings.update(NATIVE_APPLE_ENVIRONMENT='Production',NATIVE_APPLE_APP_ID='1234567890')
        self.f.set_body(environment='Production');old={**self.f.tx,'transactionId':'20000000000000002'}
        self.signed=self.f.chain.sign(old)
        result=self.request(body={'nativeAppleQueueConfirmationVersion':1,'signedTransaction':self.signed})
        self.assertEqual(result['status'],200);self.assertEqual(result['payload']['receiptTransactionId'],old['transactionId'])
        self.assertNotEqual(old['transactionId'],self.f.tx['transactionId']);self.assertEqual(self.f.apply['p_transaction'],self.f.tx['transactionId']);self.assertEqual(result['payload']['subscription']['status'],'active')

    def test_verified_inactive_and_replaced_receipts_are_finishable_only_after_current_status_is_recorded(self):
        now=int(time.time()*1000)
        cases=[(2,{'expiresDate':now-1000},{},'expired'),(3,{'expiresDate':now-1000},{'isInBillingRetryPeriod':True},'billing_retry'),
            (5,{'revocationDate':now-1000,'revocationReason':0},{},'revoked'),
            (4,{'expiresDate':now-1000},{'isInBillingRetryPeriod':True,'gracePeriodExpiresDate':now+600000},'grace_period'),
            (1,{'isUpgraded':True},{},'superseded')]
        for code,tx,renewal,state in cases:
            self.f.set_body(code,tx,renewal);self.signed=self.f.chain.sign(self.f.tx)
            result=self.request();self.assertEqual(result['status'],200,result);self.assertEqual(result['payload']['state'],state)
            self.assertTrue(result['payload']['finishAllowed']);self.assertIsNone(result['payload']['subscription'])
        self.f.set_body();self.signed=self.f.chain.sign({**self.f.tx,'isUpgraded':True})
        self.assertEqual(self.request()['status'],200)

    def test_foreign_original_account_product_environment_and_tampered_signatures_never_authorize_finish(self):
        for change in ({'originalTransactionId':'99999'},{'appAccountToken':fixtures.OTHER},{'productId':'other.sku'},
                {'environment':'Production'},{'bundleId':'other.bundle'}):
            self.signed=self.f.chain.sign({**self.f.tx,**change});result=self.request()
            self.assertIn(result['status'],(409,503));self.assertNotIn('finishAllowed',result['payload'])
        self.signed=self.f.chain.sign(self.f.tx)[:-1]+'x';self.assertNotEqual(self.request()['status'],200)
        self.assertEqual(self.f.events,[]);self.assertNotIn('hof_apply_apple_entitlement',self.f.rpc_names)

    def test_budget_or_foreign_context_denial_precedes_apple_work(self):
        self.f.claimed=False;self.assertEqual(self.request()['status'],429)
        self.f.claimed=True;self.f.claim_changes={'userId':fixtures.OTHER};self.assertEqual(self.request()['status'],503)
        self.assertEqual(self.f.ocsp.call_count,0);self.assertEqual(self.f.events,[])
        self.assertNotIn('hof_finish_apple_purchase_recovery',self.f.rpc_names)

    def test_provider_failure_nonce_apply_conflict_or_unknown_effective_state_never_produce_finish_proof(self):
        self.f.code=500;self.assertEqual(self.request()['status'],503);self.assertNotIn('hof_apply_apple_entitlement',self.f.rpc_names)
        self.f.code=200;self.f.fail_rpc='hof_apply_apple_entitlement';self.f.rpc_error_code='55000';self.assertEqual(self.request()['status'],409)
        self.f.fail_rpc=None;self.f.raw=b'{}';self.assertEqual(self.request()['status'],503)
        self.assertEqual(self.f.rpc_names[-1],'hof_finish_apple_purchase_recovery')
        self.f.raw=None
        original=self.f.transport
        def uncertain(request):
            if request.url.path=='/rest/v1/rpc/hof_effective_agent_subscription':
                return httpx.Response(200,json={'effectiveSubscriptionVersion':1,'userId':fixtures.OWNER,'source':'none',
                    'verificationRequired':True,'subscription':None})
            return original(request)
        with patch.object(self.f,'transport',uncertain):
            result=self.request();self.assertEqual(result['status'],409);self.assertNotIn('finishAllowed',result['payload'])


    def test_default_off_auth_strict_json_and_wrong_methods_do_no_provider_work(self):
        for flag in service.FLAGS:self.assertEqual(self.request(settings={**self.settings,flag:'TRUE'})['status'],503)
        for value in ({'nativeAppleQueueConfirmationVersion':True,'signedTransaction':self.signed},
                {'nativeAppleQueueConfirmationVersion':1,'signedTransaction':self.signed,'userId':fixtures.OTHER},
                {'nativeAppleQueueConfirmationVersion':1,'signedTransaction':'bad'},
                {'nativeAppleQueueConfirmationVersion':1,'signedTransaction':self.signed,'intentId':'bad'}):
            self.assertEqual(self.request(body=value)['status'],400)
        self.assertEqual(self.request(raw=b'{"nativeAppleQueueConfirmationVersion":1,"nativeAppleQueueConfirmationVersion":1}')['status'],400)
        self.assertEqual(self.request(headers={'Content-Encoding':'gzip'})['status'],400)
        for method in ('GET','PUT'):self.assertEqual(self.request(method=method)['status'],405)
        self.assertEqual(self.request(path='/api/create-billing-portal?scope=native_apple_queue_confirmation&scope=native_apple_recovery')['status'],400)
        self.assertEqual(self.request(headers={'Authorization':''})['status'],401)
        self.assertEqual(self.f.events,[]);self.assertEqual(self.f.rpc_names,[])
