import importlib.util
from io import BytesIO
import json
from pathlib import Path
import unittest
from unittest.mock import Mock, patch
from lib import native_billing_history as billing

OWNER='11111111-1111-4111-8111-111111111111'
REQUEST={'action':'load_native_billing_history','nativeBillingHistoryVersion':1}
SPEC=importlib.util.spec_from_file_location('native_billing_history_api',Path(__file__).parents[1]/'api/create-billing-portal/index.py')
API=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(API)
def invoice(index=1,**updates):
    return {'object':'invoice','id':'in_fixture'+str(index),'customer':'cus_fixtureOwner','status':'paid',
            'amount_paid':0,'currency':'usd','number':'INV-'+str(index),'created':1796688000,
            'status_transitions':{'paid_at':1796688000},'customer_email':'private@example.invalid',
            'invoice_pdf':'https://private.example.invalid/secret','metadata':{'private':'omit'},**updates}
def page(rows=None,more=False):return {'object':'list','data':rows if rows is not None else [invoice()], 'has_more':more}
class NativeBillingHistoryTests(unittest.TestCase):
    def setUp(self):
        self.rows=Mock(return_value=[{'user_id':OWNER,'stripe_customer_id':'cus_fixtureOwner'}])
        self.stripe=Mock(return_value=page())
    def load(self,request=None,user=None):return billing.load_history(user or {'id':OWNER}, REQUEST if request is None else request,self.rows,self.stripe)
    def test_exact_projection_reads_only_owner_and_paid_customer_invoices(self):
        value=self.load();self.rows.assert_called_once_with({'user_id':'eq.'+OWNER,'select':'user_id,stripe_customer_id','limit':'2'})
        self.stripe.assert_called_once_with('/v1/invoices',{'customer':'cus_fixtureOwner','status':'paid','limit':10})
        self.assertRegex(value['invoices'][0]['detailsHash'],r'^[a-f0-9]{64}$');self.assertFalse(value['invoices'][0]['pdfAvailable'])
        self.assertEqual([{key:item for key,item in row.items() if key not in {'detailsHash','pdfAvailable'}} for row in value['invoices']],[{'invoiceId':'in_fixture1','number':'INV-1','amountPaid':0,'currency':'usd','createdAt':'2026-12-08T00:00:00Z','paidAt':'2026-12-08T00:00:00Z'}])
        self.assertNotIn('private',json.dumps(value));self.assertNotIn('cus_',json.dumps(value));self.assertFalse(value['hasMore']);self.assertIsNone(value['nextCursor'])
    def test_missing_billing_profile_never_calls_stripe(self):
        for rows in [[],[{'user_id':OWNER,'stripe_customer_id':None}],[{'user_id':OWNER,'stripe_customer_id':''}]]:
            self.rows.return_value=rows;self.assertFalse(self.load()['hasBillingProfile'])
        self.stripe.assert_not_called()
    def test_missing_profile_cannot_apply_cursor(self):
        self.rows.return_value=[]
        with self.assertRaises(billing.BillingHistoryError) as caught:self.load({**REQUEST,'cursor':'in_fixture1'})
        self.assertEqual(caught.exception.status,409);self.stripe.assert_not_called()
    def test_invalid_identity_or_request_refuses_before_any_service_call(self):
        for owner in ['bad','00000000-0000-0000-0000-000000000000','x&or=(true)']:
            with self.assertRaises(billing.BillingHistoryError):self.load(user={'id':owner})
        for body in [{},[],{**REQUEST,'nativeBillingHistoryVersion':True},{**REQUEST,'nativeBillingHistoryVersion':2},{**REQUEST,'customer':'cus_other'},{**REQUEST,'userId':OWNER},{**REQUEST,'limit':100},{**REQUEST,'cursor':'in_bad/../../other'},{**REQUEST,'cursor':''}]:
            with self.assertRaises(billing.BillingHistoryError):self.load(body)
        self.rows.assert_not_called();self.stripe.assert_not_called()
    def test_ambiguous_foreign_or_invalid_profile_fails_closed(self):
        for rows in [[{},{}],{},[None],[{'user_id':'foreign','stripe_customer_id':'cus_fixtureOwner'}],[{'user_id':OWNER,'stripe_customer_id':'cus_bad/'}]]:
            self.rows.return_value=rows
            with self.assertRaises(billing.BillingHistoryError):self.load()
        self.stripe.assert_not_called()
    def test_page_boundary_is_verified_for_same_owner_before_listing(self):
        self.stripe.side_effect=[invoice(10),page([invoice(11)],True)]
        value=self.load({**REQUEST,'cursor':'in_fixture10'})
        self.assertEqual(self.stripe.call_args_list[0].args,('/v1/invoices/in_fixture10',{}))
        self.assertEqual(self.stripe.call_args_list[1].args,('/v1/invoices',{'customer':'cus_fixtureOwner','status':'paid','limit':10,'starting_after':'in_fixture10'}))
        self.assertEqual(value['nextCursor'],'in_fixture11')
    def test_foreign_unpaid_or_mismatched_boundary_never_lists(self):
        for changes in [{'customer':'cus_foreign'},{'id':'in_other'},{'status':'open'}]:
            self.stripe.reset_mock();self.stripe.return_value=invoice(10,**changes)
            with self.assertRaises(billing.BillingHistoryError):self.load({**REQUEST,'cursor':'in_fixture10'})
            self.assertEqual(self.stripe.call_count,1)
    def test_provider_pages_must_be_bounded_unique_and_progressing(self):
        for value in [[],page([],True),page([invoice()]*11),page([invoice(),invoice()]),{**page(),'has_more':1},{**page(),'object':'unexpected'}]:
            self.stripe.return_value=value
            with self.assertRaises(billing.BillingHistoryError):self.load()
        self.stripe.side_effect=[invoice(),page([invoice()])]
        with self.assertRaises(billing.BillingHistoryError):self.load({**REQUEST,'cursor':'in_fixture1'})
    def test_malformed_or_foreign_invoice_rejects_entire_page(self):
        for changes in [{'customer':'cus_foreign'},{'object':'charge'},{'status':'draft'},{'amount_paid':True},{'amount_paid':-1},{'amount_paid':9007199254740992},{'currency':'USD'},{'number':'private\nheader'},{'number':'x'*129},{'created':True},{'created':253402300800},{'status_transitions':{'paid_at':-1}},{'status_transitions':None}]:
            self.stripe.return_value=page([invoice(),invoice(2,**changes)])
            with self.assertRaises(billing.BillingHistoryError):self.load()
    def test_no_invoice_number_or_paid_timestamp_is_not_fabricated(self):
        self.stripe.return_value=page([invoice(number=None,status_transitions={'paid_at':None})])
        result=self.load()['invoices'][0];self.assertIsNone(result['number']);self.assertIsNone(result['paidAt'])
    def post(self,body,user=None,**patches):
        raw=json.dumps(body).encode();handler=object.__new__(API.handler)
        handler.headers={'Content-Length':str(len(raw)),'authorization':'Bearer fictional'}
        handler.rfile=BytesIO(raw);handler._json=Mock();handler._verified_user=Mock(return_value=user)
        with patch.multiple(API,STRIPE_SECRET_KEY='fictional',SUPABASE_URL='https://qa.invalid',SUPABASE_SERVICE_ROLE_KEY='fictional'),patch.object(handler,'_billing_history_rows',self.rows),patch.object(handler,'_billing_history_stripe_get',self.stripe),patch.object(handler,'_customer_id_for_user') as portal,patch.object(API.httpx,'Client') as http:
            API.handler.do_POST(handler)
            portal.assert_not_called();http.assert_not_called()
        return handler._json.call_args.args
    def test_actual_route_authenticates_and_returns_read_projection_without_portal_creation(self):
        status,result=self.post(REQUEST,{'id':OWNER});self.assertEqual(status,200);self.assertEqual(result['userId'],OWNER)
    def test_signed_out_route_does_not_read_billing_records(self):
        status,_=self.post(REQUEST);self.assertEqual(status,401);self.rows.assert_not_called();self.stripe.assert_not_called()
    def test_actual_route_rejects_client_authority_and_sanitizes_transport_failure(self):
        status,_=self.post({**REQUEST,'customer':'cus_other'},{'id':OWNER});self.assertEqual(status,400);self.rows.assert_not_called()
        self.rows.side_effect=RuntimeError('PRIVATE_PROVIDER_URL_OR_CREDENTIAL');status,result=self.post(REQUEST,{'id':OWNER});self.assertEqual(status,503);self.assertNotIn('PRIVATE',str(result))
    def test_private_responses_disable_caching(self):
        handler=object.__new__(API.handler);handler.send_response=Mock();handler.send_header=Mock();handler.end_headers=Mock();handler.wfile=BytesIO();handler._json(200,{'ok':True})
        handler.send_header.assert_any_call('Cache-Control','no-store')
    def test_transport_callbacks_use_only_fixed_get_destinations_and_pinned_version(self):
        handler=object.__new__(API.handler)
        with patch.object(API.httpx,'Client') as factory,patch.multiple(API,STRIPE_SECRET_KEY='fictional',SUPABASE_URL='https://qa.invalid'):
            client=factory.return_value.__enter__.return_value
            handler._billing_history_stripe_get('/v1/invoices',{'customer':'cus_fixtureOwner'})
            args=client.get.call_args;self.assertEqual(args.args[0],'https://api.stripe.com/v1/invoices');self.assertEqual(args.kwargs['headers']['Stripe-Version'],'2026-11-18.endive');client.post.assert_not_called();client.delete.assert_not_called()
            factory.assert_called_with(timeout=12,follow_redirects=False)

class NativeBillingHistoryGetRouteTests(unittest.TestCase):
    setUp = NativeBillingHistoryTests.setUp
    def get(self,path,user=None):
        handler=object.__new__(API.handler);handler.path=path;handler.headers={'authorization':'Bearer fictional'}
        handler._json=Mock();handler._verified_user=Mock(return_value=user)
        with patch.multiple(API,STRIPE_SECRET_KEY='fictional',SUPABASE_URL='https://qa.invalid',SUPABASE_SERVICE_ROLE_KEY='fictional'),patch.object(handler,'_billing_history_rows',self.rows),patch.object(handler,'_billing_history_stripe_get',self.stripe),patch.object(API.httpx,'Client') as http:
            API.handler.do_GET(handler);http.assert_not_called()
        return handler._json.call_args.args
    def test_authenticated_get_uses_same_read_projection(self):
        status,value=self.get('/api/create-billing-portal?scope=native_billing_history&nativeBillingHistoryVersion=1',{'id':OWNER})
        self.assertEqual(status,200);self.assertEqual(value['userId'],OWNER)
    def test_get_cursor_and_auth_are_enforced(self):
        path='/api/create-billing-portal?scope=native_billing_history&nativeBillingHistoryVersion=1&cursor=in_fixture1'
        status,_=self.get(path);self.assertEqual(status,401);self.rows.assert_not_called()
        self.stripe.side_effect=[invoice(),page([invoice(2)])]
        status,value=self.get(path,{'id':OWNER});self.assertEqual(status,200);self.assertEqual(value['invoices'][0]['invoiceId'],'in_fixture2')
    def test_get_rejects_authority_duplicate_and_missing_version_before_lookup(self):
        for query in ['scope=native_billing_history','scope=native_billing_history&nativeBillingHistoryVersion=2','scope=native_billing_history&nativeBillingHistoryVersion=1&cursor=in_fixture1&cursor=in_fixture2','scope=native_billing_history&nativeBillingHistoryVersion=1&customer=cus_other']:
            status,_=self.get('/api/create-billing-portal?'+query,{'id':OWNER});self.assertEqual(status,400)
        self.rows.assert_not_called();self.stripe.assert_not_called()
    def test_legacy_health_get_remains_harmless_and_private_lookup_free(self):
        status,value=self.get('/api/create-billing-portal');self.assertEqual(status,200);self.assertEqual(value,{'ok':True,'route':'create-billing-portal'});self.rows.assert_not_called();self.stripe.assert_not_called()
