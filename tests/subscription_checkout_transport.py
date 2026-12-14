"""Fictional database/Stripe transport for real checkout-handler tests."""
from copy import deepcopy
from datetime import datetime, timedelta, timezone
import threading
from urllib.parse import urlsplit
import uuid

import httpx


class MemoryCheckoutBackend:
    def __init__(self):
        self.intents = {}
        self.sessions = {}
        self.keys = {}
        self.subscriptions = {}
        self.calls = []
        self.lock = threading.RLock()
        self.transform = lambda method, path, value: value

    def handle(self, method, url, **options):
        with self.lock:
            path = urlsplit(url).path
            self.calls.append((method,path,deepcopy(options)))
            body = options.get('json', {})
            if path.endswith('/hof_reserve_subscription_checkout'):
                owner = body['p_owner']
                if owner not in self.intents:
                    now = datetime.now(timezone.utc)
                    self.intents[owner] = {'checkoutIntentVersion':1,'intentId':str(uuid.uuid4()),'userId':owner,
                        'requestHash':body['p_request_hash'],'sessionId':None,'createdAt':now.isoformat(),
                        'expiresAt':(now+timedelta(hours=24)).isoformat(),'created':True}
                    value = deepcopy(self.intents[owner])
                else:
                    value = {**self.intents[owner],'created':False}
            elif path.endswith('/hof_attach_subscription_checkout_session'):
                row = self.intents.get(body['p_owner'])
                value = bool(row and row['intentId']==body['p_intent_id'] and row['requestHash']==body['p_request_hash'] and row['sessionId'] in (None,body['p_session_id']))
                if value: row['sessionId'] = body['p_session_id']
            elif path.endswith('/hof_close_subscription_checkout'):
                row = self.intents.get(body['p_owner'])
                value = bool(row and row['intentId']==body['p_intent_id'] and row['requestHash']==body['p_request_hash'] and row['sessionId']==body['p_session_id'])
                if value: del self.intents[body['p_owner']]
            elif method=='POST' and path=='/v1/checkout/sessions':
                form = options['data']
                key = options['headers']['Idempotency-Key']
                if key in self.keys:
                    old_form, value = self.keys[key]
                    assert old_form==form, 'Provider retry must preserve exact original parameters'
                else:
                    session_id = 'cs_test_'+uuid.uuid4().hex
                    value = {'id':session_id,'object':'checkout.session','mode':'subscription','status':'open',
                        'livemode':False,'expires_at':int(form['expires_at']),'client_reference_id':form['client_reference_id'],
                        'metadata':{k[9:-1]:v for k,v in form.items() if k.startswith('metadata[')},
                        'customer_email':form['customer_email'],'subscription':None,'payment_status':'unpaid',
                        'url':'https://checkout.stripe.com/c/pay/'+session_id+'#fid_fixture'}
                    self.sessions[session_id] = {'session':deepcopy(value),'price':form['line_items[0][price]']}
                    self.keys[key] = (deepcopy(form),deepcopy(value))
            elif method=='POST' and path.startswith('/v1/checkout/sessions/') and path.endswith('/expire'):
                session_id=path.split('/')[4]
                value=self.sessions[session_id]['session']
                if value['status'] != 'open':
                    return httpx.Response(400,json={'error':'not open'},request=httpx.Request(method,url))
                value.update(status='expired',url=None)
            elif method=='GET' and path.startswith('/v1/checkout/sessions/'):
                session_id = path.split('/')[4]
                stored = self.sessions[session_id]
                value = ({'object':'list','has_more':False,'data':[{'quantity':1,'price':{'id':stored['price']}}]}
                         if path.endswith('/line_items') else stored['session'])
            elif method=='GET' and path.startswith('/v1/subscriptions/'):
                value = self.subscriptions[path.split('/')[-1]]
            else:
                raise AssertionError('Unexpected fictional endpoint '+method+' '+path)
            result = self.transform(method,path,deepcopy(value))
            if isinstance(result,httpx.Response):return result
            return httpx.Response(200,json=result,request=httpx.Request(method,url))

    def client(self, *args, **kwargs):
        return MemoryCheckoutClient(backend=self)


class MemoryCheckoutClient:
    def __init__(self,*args,backend=None,**kwargs):self.backend=backend or MemoryCheckoutBackend()
    def __enter__(self):return self
    def __exit__(self,*args):return False
    def post(self,url,**options):return self.backend.handle('POST',url,**options)
    def get(self,url,**options):return self.backend.handle('GET',url,**options)
