"""Fictional closed context through actual HTTP/Auth handler; no external I/O."""
import json,sys
from urllib.parse import urlsplit
from tests.test_apple_queue_context import AppleQueueContextTests
f=AppleQueueContextTests();f.setUp()
wire=json.loads(sys.stdin.read())
result=f.f.request(method=wire['method'],query=urlsplit(wire['url']).query,headers={'Authorization':wire['headers']['Authorization']})
print(json.dumps({**result,'methods':[request.method for request in f.f.requests]}))
