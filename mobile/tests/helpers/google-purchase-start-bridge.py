"""Native adapter through actual HTTP/Auth/coordinator, intercepted RPC only."""
from pathlib import Path
import json
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from tests.test_google_purchase_start import GooglePurchaseStartTests

request = json.load(sys.stdin)
GooglePurchaseStartTests.setUpClass()
fixture = GooglePurchaseStartTests()
fixture.setUp()
try:
    assert request['method'] == 'POST'
    assert request['path'] == '/api/create-billing-portal?scope=native_google_purchase_start'
    assert request['authorization'] == 'Bearer fictional-user'
    if request.get('replay'):
        fixture.begin_replay = True
    if request.get('environment') == 'Sandbox':
        fixture.settings['NATIVE_GOOGLE_ENVIRONMENT'] = 'Sandbox'
    value = fixture.request(raw=request['body'].encode())
    print(json.dumps({**value, 'rpcCalls': [name for name, _ in fixture.calls], 'providerCalls': len(fixture.fixture.requests)}))
finally:
    fixture.doCleanups()
