"""Actual GET handler/shared services, synthetic transports only; no sockets."""
import base64
import importlib.util
from io import BytesIO
import json
from pathlib import Path
import sys
ROOT=Path(__file__).resolve().parents[3]
sys.path.insert(0,str(ROOT))
spec=importlib.util.spec_from_file_location('billing_history_bridge',ROOT/'api/create-billing-portal/index.py')
api=importlib.util.module_from_spec(spec);spec.loader.exec_module(api)
api.STRIPE_SECRET_KEY='fictional';api.SUPABASE_URL='https://fictional.invalid';api.SUPABASE_SERVICE_ROLE_KEY='fictional'
request=json.load(sys.stdin);owner='11111111-1111-4111-8111-111111111111'
handler=object.__new__(api.handler);handler.path=request['path'];handler.headers={'authorization':request['authorization']}
handler._verified_user=lambda header:{'id':owner} if header=='Bearer fictional' else None
handler._billing_history_rows=lambda params:[{'user_id':owner,'stripe_customer_id':'cus_fixtureOwner'}]
def invoice(n):
    return {'object':'invoice','id':'in_fixture'+str(n),'customer':'cus_fixtureOwner','status':'paid',
        'amount_paid':2499 if n==1 else 500,'currency':'usd' if n==1 else 'jpy',
        'number':'INV–'+str(n),'created':1796688000,'status_transitions':{'paid_at':1796688000},
        'customer_email':'private@example.invalid','invoice_pdf':'https://pay.stripe.com/invoice/fictional/pdf'}
def stripe_get(path,params):
    if path!='/v1/invoices':return invoice(int(path.rsplit('fixture',1)[1]))
    return {'object':'list','data':[invoice(3)] if 'starting_after' in params else [invoice(1),invoice(2)],'has_more':'starting_after' not in params}
handler._billing_history_stripe_get=stripe_get
result={'status':None,'body':None,'headers':{}}
handler._json=lambda status,body:result.update(status=status,body=body)
handler.send_response=lambda status:result.update(status=status)
handler.send_header=lambda key,value:result['headers'].update({key.lower():value})
handler.end_headers=lambda:None
handler.wfile=BytesIO()
actual_pdf=api.billing_invoice_pdf.load_original
api.billing_invoice_pdf.load_original=lambda *args:actual_pdf(*args,download_pdf=lambda url:b'%PDF-1.7\nFICTIONAL INVOICE QA ONLY\n%%EOF\n')
api.handler.do_GET(handler)
if handler.wfile.getvalue():result['pdfBase64']=base64.b64encode(handler.wfile.getvalue()).decode()
print(json.dumps(result))
