"""Native Apple start through actual Auth/coordinator, all RPC traffic intercepted."""
from pathlib import Path
import json
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from tests.test_apple_purchase_start import ApplePurchaseStartTests

request = json.load(sys.stdin)
assert request['method'] == 'POST'
assert request['path'] == '/api/create-billing-portal?scope=native_apple_purchase_start'
assert request['authorization'] == 'Bearer fictional-user'
fixture = ApplePurchaseStartTests(); fixture.setUp()
try:
    if request.get('environment') == 'Production':
        fixture.settings.update(NATIVE_APPLE_ENVIRONMENT='Production', NATIVE_APPLE_APP_ID='1234567890')
    if request.get('replay'): fixture.replay = True
    result = fixture.request(raw=request['body'].encode())
    print(json.dumps({**result, 'rpcCalls': [name for name, _ in fixture.calls],
        'providerCalls': len(fixture.f.events), 'ocspCalls': fixture.f.ocsp.call_count}))
finally:
    fixture.doCleanups()
