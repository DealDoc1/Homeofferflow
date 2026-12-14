"""Actual Google billing/Auth/RPC handler and official RSA fixtures; no live call."""
from pathlib import Path
import json
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[3]))
from tests.test_google_purchase_recovery import GooglePurchaseRecoveryTests
request=json.load(sys.stdin)
GooglePurchaseRecoveryTests.setUpClass();fixture=GooglePurchaseRecoveryTests();fixture.setUp()
try:
    assert request['method']=='POST'
    assert request['path']=='/api/create-billing-portal?scope=native_google_recovery'
    fixture.set_environment(request.get('environment','Production'))
    result=fixture.request(raw=request['body'].encode(),authorization=request['authorization'])
    print(json.dumps({**result,'providerCalls':len(fixture.fixture.fixture.requests),'rpcCalls':fixture.rpc_names}))
finally:fixture.doCleanups()
