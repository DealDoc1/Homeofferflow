"""Real cancellation handlers/shared service with fictional in-process transports."""
import importlib.util
from io import BytesIO
import json
import os
from pathlib import Path
import sys
import time
ROOT=Path(__file__).resolve().parents[3]
sys.path.insert(0,str(ROOT))
spec=importlib.util.spec_from_file_location('billing_cancellation_bridge',ROOT/'api/create-billing-portal/index.py')
api=importlib.util.module_from_spec(spec);spec.loader.exec_module(api)
api.STRIPE_SECRET_KEY='fictional-'*8;api.SUPABASE_URL='https://fictional.invalid';api.SUPABASE_SERVICE_ROLE_KEY='fictional'
os.environ['ENABLE_NATIVE_BILLING_CANCELLATION']='true'
request=json.load(sys.stdin);owner='11111111-1111-4111-8111-111111111111'
period=int(time.time()//3600)*3600+86400
value={'object':'subscription','id':'sub_fixtureOwner','customer':'cus_fixtureOwner','status':'active',
 'metadata':{'user_id':owner},'cancel_at_period_end':False,'cancel_at':None,'trial_end':None,
 'items':{'has_more':False,'data':[{'quantity':1,'current_period_end':period,
 'price':{'id':'price_fixture','type':'recurring','recurring':{'usage_type':'licensed'}}}]}}
handler=object.__new__(api.handler);handler.path=request['path']
body=request.get('body','').encode();handler.rfile=BytesIO(body)
handler.headers={'authorization':request['authorization'],'Content-Length':str(len(body))}
handler._verified_user=lambda header:{'id':owner} if header=='Bearer fictional' else None
handler._billing_history_rows=lambda params:[{'user_id':owner,'stripe_customer_id':'cus_fixtureOwner','stripe_subscription_id':'sub_fixtureOwner'}]
handler._billing_history_stripe_get=lambda *_:json.loads(json.dumps(value))
claims=[];updates=[]
handler._billing_cancellation_claim=lambda *args:claims.append(args) is None and not request.get('consumed',False)
def update(*args):
 updates.append(args);value.update(cancel_at_period_end=True,cancel_at=period)
handler._billing_subscription_update=update
result={}
handler._json=lambda status,body:result.update(status=status,body=body)
if request.get('method')=='PUT':api.handler.do_PUT(handler)
else:api.handler.do_GET(handler)
result.update(claims=len(claims),updates=len(updates))
print(json.dumps(result))
