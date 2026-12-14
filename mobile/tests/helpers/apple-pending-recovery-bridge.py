"""Actual lookup/Auth + receipt signatures/OCSP/status; all HTTP intercepted."""
from dataclasses import replace
from datetime import datetime, timezone, timedelta
from io import BytesIO
import hashlib
import json
import sys
from unittest.mock import patch
import httpx
from tests.test_apple_purchase_confirmation import ApplePurchaseConfirmationTests, API, CLIENT
from lib import apple_pending_purchase

f = ApplePurchaseConfirmationTests(); f.setUp()
try:
    environment = sys.argv[1]
    if environment == 'Production':
        f.f.env.update(NATIVE_APPLE_ENVIRONMENT='Production', NATIVE_APPLE_APP_ID='1234567890')
        f.settings.update(f.f.env)
    now = datetime.now(timezone.utc)
    r = f.f.reservation
    descriptor = {'namespace':'hof.native-purchase.v1','owner':r.user_id,'token':r.app_account_token,
        'store':'apple','environment':environment,'billing':r.billing,'product':r.product_id}
    fingerprint = hashlib.sha256(json.dumps(descriptor,sort_keys=True,separators=(',',':')).encode()).hexdigest()
    r = replace(r, request_hash=fingerprint, environment=environment, created_at=(now-timedelta(days=2)).isoformat(),
        expires_at=(now-timedelta(days=1)).isoformat(), started_at=(now-timedelta(days=2,seconds=-1)).isoformat())
    f.f.reservation = r; f.claim_change = {'requestHash':fingerprint}
    f.f.set_body(tx={'purchaseDate':int(now.timestamp()*1000)},environment=environment)
    f.f.signed = f.f.chain.sign(f.f.tx)
    parent = {'id':r.intent_id,'owner_id':r.user_id,'request_hash':fingerprint,'created_at':r.created_at,
        'expires_at':r.expires_at,'closed_at':None,'stripe_session_id':None}
    row = {'intent_id':r.intent_id,'owner_id':r.user_id,'request_hash':fingerprint,'app_account_token':r.app_account_token,
        'store':'apple','environment':environment,'product_id':r.product_id,'billing':r.billing,'started_at':r.started_at,
        'abandoned_at':None,'google_base_plan_id':None}
    reads=[]
    def transport(request):
        assert request.method == 'GET' and request.url.host == 'fictional.invalid'
        reads.append(str(request.url.path))
        if request.url.path == '/auth/v1/user':
            assert request.headers['Authorization'] == 'Bearer fictional-user'
            return httpx.Response(200,json={'id':r.user_id})
        assert 'Authorization' not in request.headers
        params=dict(request.url.params)
        assert params['owner_id']=='eq.'+r.user_id and params['limit']=='2'
        if request.url.path == '/rest/v1/hof_subscription_checkout_intents':
            assert params['closed_at']=='is.null' and params['select']==apple_pending_purchase.PARENT_FIELDS
            if 'id' in params: assert params['id']=='eq.'+r.intent_id
            return httpx.Response(200,json=[parent])
        assert request.url.path == '/rest/v1/hof_native_purchase_reservations'
        assert params['intent_id']=='eq.'+r.intent_id and params['select']==apple_pending_purchase.RESERVATION_FIELDS
        return httpx.Response(200,json=[row])

    print(json.dumps({'ready':True,'userId':r.user_id}),flush=True)
    wire=json.loads(sys.stdin.readline())
    assert wire['method']=='GET' and wire['authorization']=='Bearer fictional-user'
    h=object.__new__(API.handler);h.path=wire['path'];h.headers={'Authorization':wire['authorization']};h.rfile=BytesIO()
    result={};h._json=lambda code,value:result.update(status=code,payload=value)
    with patch.dict(API.os.environ,f.settings,clear=True),patch.object(API.httpx,'Client',
            side_effect=lambda **kw:CLIENT(transport=httpx.MockTransport(transport),**kw)):
        h.do_GET()
    assert result['status']==200 and result['payload']['requestHash']==fingerprint
    assert not f.f.events and f.f.ocsp.call_count==0
    print(json.dumps({**result,'reads':reads,'receipt':{'id':f.f.tx['transactionId'],'transactionId':f.f.tx['transactionId'],
        'productId':r.product_id,'store':'apple','storeId':'apple','purchaseState':'purchased','quantity':1,'isAutoRenewing':True,
        'transactionDate':f.f.tx['purchaseDate'],'purchaseToken':f.f.signed,'appAccountToken':r.app_account_token,
        'environmentIOS':environment,'appBundleIdIOS':'com.homeofferflow.agent'}}),flush=True)
    wire=json.loads(sys.stdin.readline())
    assert wire['method']=='POST' and wire['path']=='/api/create-billing-portal?scope=native_apple_confirmation'
    assert wire['authorization']=='Bearer fictional-user'
    result=f.request(raw=wire['body'].encode())
    print(json.dumps({**result,'providerCalls':len(f.f.events),'ocspCalls':f.f.ocsp.call_count,'rpcCalls':f.names}),flush=True)
finally:
    f.doCleanups()
