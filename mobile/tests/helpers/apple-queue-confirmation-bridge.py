"""Fictional actual queued-receipt handler fixture; no live service requests."""
from lib import native_purchase_eligibility
import json,sys,time
from tests.test_apple_queue_confirmation import AppleQueueConfirmationTests
f=AppleQueueConfirmationTests();f.setUp()
try:
    environment=sys.argv[1];state=sys.argv[2]
    if environment=='Production':
        f.f.environment=environment;f.settings.update(NATIVE_APPLE_ENVIRONMENT=environment,NATIVE_APPLE_APP_ID='1234567890')
    now=int(time.time()*1000)
    changes={'active':(1,{},{}),'expired':(2,{'expiresDate':now-1000},{}),'revoked':(5,{'revocationDate':now-1000},{}),
        'superseded':(1,{'isUpgraded':True},{}),'billing_retry':(3,{'expiresDate':now-1000},{'isInBillingRetryPeriod':True}),
        'grace_period':(4,{'expiresDate':now-1000},{'isInBillingRetryPeriod':True,'gracePeriodExpiresDate':now+600000})}
    code,tx,renewal=changes[state];f.f.set_body(code,tx,renewal,environment=environment)
    f.signed=f.f.chain.sign(f.f.tx)
    eligibility=native_purchase_eligibility.load({'id':f.f.binding.user_id},'apple',lambda owner:{'effectiveSubscriptionVersion':1,'userId':owner,'source':'none','verificationRequired':False,'subscription':None},lambda params:[],env=f.settings)
    print(json.dumps({'eligibility':eligibility,'signedTransaction':f.signed,'receiptTransactionId':f.f.tx['transactionId']}),flush=True)
    wire=json.loads(sys.stdin.readline())
    assert wire['path']=='/api/create-billing-portal?scope=native_apple_queue_confirmation'
    assert wire['method']=='POST' and wire['authorization']=='Bearer fictional-user'
    result=f.request(raw=wire['body'].encode())
    print(json.dumps({**result,'rpcCalls':f.f.rpc_names,'providerCalls':len(f.f.events),'ocspCalls':f.f.ocsp.call_count}),flush=True)
finally:f.doCleanups()
