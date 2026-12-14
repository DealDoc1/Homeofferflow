"""Fictional transport through the actual handler; never contacts a service."""
import json
import sys
from urllib.parse import urlsplit
from tests.test_apple_pending_purchase import ApplePendingPurchaseTests
fixture = ApplePendingPurchaseTests()
fixture.setUp()
wire = json.loads(sys.stdin.read())
result = fixture.request(method=wire['method'], query=urlsplit(wire['url']).query,
    headers={'Authorization': wire['headers']['Authorization']})
print(json.dumps({**result, 'methods': [request.method for request in fixture.requests],
    'paths': [request.url.path for request in fixture.requests]}))
