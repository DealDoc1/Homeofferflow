"""Actual billing/Auth/RPC/official Apple SDK, fictional intercepted HTTP only."""
from pathlib import Path
import json
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[3]))
from tests.test_apple_purchase_recovery import ApplePurchaseRecoveryTests

request=json.load(sys.stdin)
fixture=ApplePurchaseRecoveryTests()
fixture.setUp()
try:
    assert request['method']=='POST'
    assert request['path']=='/api/create-billing-portal?scope=native_apple_recovery'
    if request.get('environment')=='Production':
        fixture.environment='Production'
        fixture.settings.update(NATIVE_APPLE_ENVIRONMENT='Production',NATIVE_APPLE_APP_ID='1234567890')
        fixture.set_body(environment='Production')
    if request.get('unmatched'):
        fixture.fail_rpc='hof_claim_apple_purchase_recovery'
        fixture.rpc_error_code='55000'
    result=fixture.request(raw=request['body'].encode(),authorization=request['authorization'],path=request['path'])
    result.update(providerCalls=len(fixture.events),rpcCalls=fixture.rpc_names)
    print(json.dumps(result))
finally:
    fixture.doCleanups()
