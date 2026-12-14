"""One fictional signing chain, native wire request and actual HTTP/Auth/Apple path."""
from pathlib import Path
from dataclasses import replace
import json,sys,time
sys.path.insert(0,str(Path(__file__).resolve().parents[3]))
from tests.test_apple_purchase_confirmation import ApplePurchaseConfirmationTests
f=ApplePurchaseConfirmationTests();f.setUp()
try:
    if len(sys.argv)>1 and sys.argv[1]=='Production':
        f.f.env.update(NATIVE_APPLE_ENVIRONMENT='Production',NATIVE_APPLE_APP_ID='1234567890')
        f.settings.update(f.f.env);f.f.reservation=replace(f.f.reservation,environment='Production')
        f.f.set_body(environment='Production');f.f.signed=f.f.chain.sign(f.f.tx)
    if len(sys.argv)>2 and sys.argv[2]=='session':
        print(json.dumps({'ready':True}),flush=True)
        stage=json.loads(sys.stdin.readline());assert stage['stage']=='receipt'
        context=stage['context']
        assert context['intentId']==f.f.reservation.intent_id and context['userId']==f.f.reservation.user_id
        assert context['productId']==f.f.reservation.product_id and context['environment']==f.f.reservation.environment
        assert context['appAccountToken']==f.f.account.app_account_token
        f.f.reservation=replace(f.f.reservation,request_hash=context['requestHash'],created_at=context['createdAt'],
            expires_at=context['expiresAt'],started_at=context['createdAt'])
        f.claim_change={'requestHash':context['requestHash']}
        f.f.set_body(tx={'purchaseDate':int(time.time()*1000)},environment=f.f.reservation.environment)
        f.f.signed=f.f.chain.sign(f.f.tx)
    print(json.dumps({'signedTransaction':f.f.signed,'receiptTransactionId':f.f.tx['transactionId']}),flush=True)
    request=json.loads(sys.stdin.readline())
    assert request['path']=='/api/create-billing-portal?scope=native_apple_confirmation'
    assert request['method']=='POST' and request['authorization']=='Bearer fictional-user'
    result=f.request(raw=request['body'].encode())
    print(json.dumps({**result,'providerCalls':len(f.f.events),'ocspCalls':f.f.ocsp.call_count,'rpcCalls':f.names}),flush=True)
finally:f.doCleanups()
