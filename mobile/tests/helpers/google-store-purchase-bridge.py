"""Actual HTTP/Auth/start/confirmation/RSA/AES path with intercepted fixtures.

Each operation uses fictional RPC fixtures, not persistent Postgres or live Auth.
The client's actual start fingerprint is forwarded to receipt confirmation.
"""
from pathlib import Path
import json
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from tests.test_google_purchase_start import GooglePurchaseStartTests
from tests.test_google_purchase_confirmation import GooglePurchaseConfirmationTests

request = json.load(sys.stdin)
assert request['method'] == 'POST'
assert request['authorization'] == 'Bearer fictional-user'
start = request['path'] == '/api/create-billing-portal?scope=native_google_purchase_start'
assert start or request['path'] == '/api/create-billing-portal?scope=native_google_confirmation'
kind = GooglePurchaseStartTests if start else GooglePurchaseConfirmationTests
kind.setUpClass()
fixture = kind()
fixture.setUp()
try:
    if not start:
        fixture.claim_change = {'requestHash': json.loads(request['body'])['requestHash']}
    result = fixture.request(raw=request['body'].encode())
    print(json.dumps({**result,
        'providerCalls': len(fixture.fixture.requests) if start else len(fixture.a.requests),
        'providerAcknowledgements': 0 if start else len(fixture.a.posts())}))
finally:
    fixture.doCleanups()
