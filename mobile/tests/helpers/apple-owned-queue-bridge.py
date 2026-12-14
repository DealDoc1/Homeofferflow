"""Actual owned context/Auth/queue proof/Apple crypto; all HTTP/rows fictional."""
from datetime import datetime,timezone,timedelta
from io import BytesIO
import hashlib,json,sys
from unittest.mock import patch
import httpx
from tests.test_apple_queue_confirmation import AppleQueueConfirmationTests,API,CLIENT,INTENT
from lib import apple_pending_purchase as context,native_purchase_eligibility as discovery
f=AppleQueueConfirmationTests();f.setUp()
try:
 environment=sys.argv[1];state=sys.argv[2]
 if environment=='Production':f.f.environment=environment;f.settings.update(NATIVE_APPLE_ENVIRONMENT=environment,NATIVE_APPLE_APP_ID='1234567890')
 now=datetime.now(timezone.utc);ms=int(now.timestamp()*1000)
 code,tx={'active':(1,{}),'expired':(2,{'expiresDate':ms-1000}),'superseded':(1,{'isUpgraded':True})}[state]
 f.f.set_body(code,tx,{},environment=environment);f.signed=f.f.chain.sign(f.f.tx)
 owner=f.f.binding.user_id;token=f.f.binding.app_account_token;original=f.f.binding.original_transaction_id
 created=(now-timedelta(days=2)).isoformat();expires=(now-timedelta(days=1)).isoformat();started=(now-timedelta(days=2,seconds=-1)).isoformat()
 descriptor={'namespace':'hof.native-purchase.v1','owner':owner,'token':token,'store':'apple','environment':environment,'billing':'monthly','product':f.f.tx['productId']}
 fingerprint=hashlib.sha256(json.dumps(descriptor,sort_keys=True,separators=(',',':')).encode()).hexdigest()
 f.f.claim_changes={'requestHash':fingerprint,'createdAt':created,'expiresAt':expires,'startedAt':started}
 parent={'id':INTENT,'owner_id':owner,'request_hash':fingerprint,'created_at':created,'expires_at':expires,'closed_at':(now-timedelta(hours=23)).isoformat(),'stripe_session_id':None,'close_reason':'store_verified_complete'}
 reservation={'intent_id':INTENT,'owner_id':owner,'request_hash':fingerprint,'app_account_token':token,'store':'apple','environment':environment,'product_id':f.f.tx['productId'],'billing':'monthly','started_at':started,'abandoned_at':None,'google_base_plan_id':None}
 entry={'owner_id':owner,'environment':environment,'intent_id':INTENT,'app_account_token':token,'original_transaction_id':original,'checking_original_transaction_id':original,'state':state}
 binding={key:entry[key] for key in context.BINDING_FIELDS.split(',')};reads=[]
 def read_transport(request):
  assert request.method=='GET' and request.url.host=='fictional.invalid';reads.append(str(request.url.path))
  if request.url.path=='/auth/v1/user':return httpx.Response(200,json={'id':owner})
  args=dict(request.url.params);assert args['owner_id']=='eq.'+owner and args['limit']=='2'
  table=request.url.path.removeprefix('/rest/v1/')
  if table=='hof_subscription_checkout_intents':rows=[] if 'closed_at' in args else [parent]
  elif table=='hof_native_purchase_reservations':rows=[reservation]
  elif table=='hof_store_entitlements':rows=[entry]
  else:assert table=='hof_apple_subscription_owners';rows=[binding]
  return httpx.Response(200,json=rows)
 capability=discovery.load({'id':owner},'apple',lambda value:{'effectiveSubscriptionVersion':1,'userId':value,'source':'none','verificationRequired':False,'subscription':None},lambda _:[],env=f.settings)
 receipt={'id':f.f.tx['transactionId'],'transactionId':f.f.tx['transactionId'],'productId':f.f.tx['productId'],'store':'apple','storeId':'apple','purchaseState':'purchased','quantity':1,'transactionDate':f.f.tx['purchaseDate'],'purchaseToken':f.signed,'appAccountToken':token,'originalTransactionIdentifierIOS':original,'environmentIOS':environment,'appBundleIdIOS':'com.homeofferflow.agent','isUpgradedIOS':state=='superseded'}
 print(json.dumps({'ready':True,'userId':owner,'capabilities':capability,'receipt':receipt}),flush=True)
 wire=json.loads(sys.stdin.readline());assert wire['method']=='GET' and wire['authorization']=='Bearer fictional-user'
 h=object.__new__(API.handler);h.path=wire['path'];h.headers={'Authorization':wire['authorization']};h.rfile=BytesIO()
 result={};h._json=lambda code,payload:result.update(status=code,payload=payload)
 with patch.dict(API.os.environ,f.settings,clear=True),patch.object(API.httpx,'Client',side_effect=lambda **kw:CLIENT(transport=httpx.MockTransport(read_transport),**kw)):h.do_GET()
 assert result['status']==200 and result['payload']['state']=='owned'
 assert not f.f.events and f.f.ocsp.call_count==0
 print(json.dumps({**result,'reads':reads}),flush=True)
 wire=json.loads(sys.stdin.readline());assert wire['method']=='GET' and 'scope=native_purchase_eligibility' in wire['path']
 print(json.dumps({'status':200,'payload':capability}),flush=True)
 wire=json.loads(sys.stdin.readline());assert wire['method']=='POST' and wire['path']=='/api/create-billing-portal?scope=native_apple_queue_confirmation'
 assert wire['authorization']=='Bearer fictional-user'
 result=f.request(raw=wire['body'].encode())
 print(json.dumps({**result,'providerCalls':len(f.f.events),'ocspCalls':f.f.ocsp.call_count,'rpcCalls':f.f.rpc_names}),flush=True)
finally:f.doCleanups()
