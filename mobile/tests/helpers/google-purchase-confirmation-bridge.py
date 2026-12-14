"""Native client -> actual billing/Auth/RPC/OAuth/AES fixtures, no live services."""
from pathlib import Path
import json
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[3]))
from tests.test_google_purchase_confirmation import GooglePurchaseConfirmationTests
request=json.load(sys.stdin)
GooglePurchaseConfirmationTests.setUpClass();fixture=GooglePurchaseConfirmationTests();fixture.setUp()
try:
    assert request['method']=='POST'
    assert request['path']=='/api/create-billing-portal?scope=native_google_confirmation'
    assert request['authorization']=='Bearer fictional-user'
    if request.get('environment')=='Sandbox':
        fixture.settings['NATIVE_GOOGLE_ENVIRONMENT']='Sandbox';fixture.a.value['testPurchase']={}
        fixture.claim_change={'environment':'Sandbox'};fixture.adopt_change={'environment':'Sandbox'}
        fixture.a.change={name:{'environment':'Sandbox'} for name in ('hof_claim_google_acknowledgement','hof_confirm_google_purchase_acknowledgement')}
        original=fixture.rpc
        def rpc(name,args):
            value=original(name,args)
            if name=='hof_effective_agent_subscription':
                value={**value,'source':'none','subscription':None}
            return value
        fixture.rpc=rpc
    if request.get('state')=='pending':
        fixture.a.value['subscriptionState']='SUBSCRIPTION_STATE_PENDING';fixture.a.value.pop('startTime')
        fixture.a.value['lineItems'][0].pop('expiryTime')
    if request.get('lostAck'):fixture.a.post_mode='lost'
    result=fixture.request(raw=request['body'].encode())
    print(json.dumps({**result,'providerCalls':len(fixture.a.requests),'rpcCalls':fixture.names}))
finally:fixture.doCleanups()
