import copy
import hashlib
from io import BytesIO
import json
import unittest
from unittest.mock import Mock, patch
from lib import billing_invoice_pdf as pdf
from lib import native_billing_history as history
from tests.test_native_billing_history import API,OWNER,invoice

URL='https://pay.stripe.com/invoice/fictional/pdf?opaque=fictional'
BODY=b'%PDF-1.7\nFICTIONAL INVOICE QA ONLY\n%%EOF\n'
class BillingInvoicePdfTests(unittest.TestCase):
    def setUp(self):
        self.original=invoice(invoice_pdf=URL)
        self.rows=Mock(return_value=[{'user_id':OWNER,'stripe_customer_id':'cus_fixtureOwner'}])
        self.stripe=Mock(side_effect=lambda *_:copy.deepcopy(self.original))
        self.download=Mock(return_value=BODY)
        self.request={'nativeBillingPdfVersion':1,'invoiceId':self.original['id'],'detailsHash':history._invoice(self.original,'cus_fixtureOwner')['detailsHash']}
    def load(self,request=None,user=None):return pdf.load_original(user or {'id':OWNER},request or self.request,self.rows,self.stripe,self.download)
    def test_owned_original_is_byte_identical_with_content_digest_and_rechecked_details(self):
        result=self.load();self.assertEqual(result['bytes'],BODY);self.assertEqual(result['sha256'],hashlib.sha256(BODY).hexdigest());self.assertEqual(result['detailsHash'],self.request['detailsHash']);self.assertEqual(self.stripe.call_count,2);self.download.assert_called_once_with(URL)
        self.assertNotIn('http',json.dumps({k:v for k,v in result.items() if k!='bytes'}))
    def test_details_hash_ignores_private_metadata_and_url_capability_rotation(self):
        row=copy.deepcopy(self.original);row['customer_email']='other-private@example.invalid';row['metadata']={'private':'changed'};row['invoice_pdf']=URL+'&rotated=fictional'
        self.assertEqual(history._invoice(row,'cus_fixtureOwner')['detailsHash'],self.request['detailsHash'])
        self.stripe.side_effect=[self.original,row];self.assertEqual(self.load()['bytes'],BODY)
    def test_reviewed_terms_changed_before_transfer_are_rejected_without_download(self):
        self.original['amount_paid']=1234
        with self.assertRaises(history.BillingHistoryError) as caught:self.load()
        self.assertEqual(caught.exception.status,409);self.download.assert_not_called()
    def test_ownership_status_or_details_changed_during_transfer_cannot_return_bytes(self):
        for changes in [{'customer':'cus_other'},{'status':'void'},{'amount_paid':1234},{'invoice_pdf':None}]:
            latest={**self.original,**changes};self.stripe.side_effect=[copy.deepcopy(self.original),latest]
            with self.assertRaises(history.BillingHistoryError):self.load()
    def test_no_foreign_or_unpaid_invoice_can_reach_pdf_download(self):
        for changes in [{'id':'in_other'},{'customer':'cus_other'},{'status':'open'},{'invoice_pdf':'https://evil.invalid/invoice'},{'invoice_pdf':None}]:
            self.stripe.side_effect=[{**self.original,**changes}];self.download.reset_mock()
            with self.assertRaises(history.BillingHistoryError):self.load()
            self.download.assert_not_called()
    def test_client_cannot_override_owner_url_or_unreviewed_identity(self):
        for changes in [{'nativeBillingPdfVersion':True},{'nativeBillingPdfVersion':2},{'invoiceId':'in_bad/escape'},{'detailsHash':'bad'},{'url':URL},{'customer':'cus_other'}]:
            with self.assertRaises(history.BillingHistoryError):self.load(request={**self.request,**changes})
        self.rows.assert_not_called();self.stripe.assert_not_called();self.download.assert_not_called()
        with self.assertRaises(history.BillingHistoryError):self.load(user={'id':'00000000-0000-0000-0000-000000000000'})
        self.rows.assert_not_called()
    def test_missing_mapping_does_not_call_stripe_or_download(self):
        self.rows.return_value=[]
        with self.assertRaises(history.BillingHistoryError) as caught:self.load()
        self.assertEqual(caught.exception.status,404);self.stripe.assert_not_called();self.download.assert_not_called()
    def test_source_domain_scheme_credentials_controls_and_ports_fail_closed(self):
        for value in ['http://pay.stripe.com/invoice','https://pay.stripe.com.evil.invalid/invoice','https://evil.invalid/invoice','https://pay.stripe.com:444/invoice','https://user:secret@pay.stripe.com/invoice','https://@pay.stripe.com/invoice','https://pay.stripe.com/invoice#fragment','https://pay.stripe.com/invoice\n','https://pay.stripe.com\\@evil.invalid/invoice','file:///private/invoice',None]:
            with self.subTest(value=value),self.assertRaises(history.BillingHistoryError):pdf.safe_url(value)
        for host in ['pay.stripe.com','invoice.stripe.com','files.stripe.com']:
            self.assertEqual(pdf.safe_url('https://'+host+'/fictional/pdf'),'https://'+host+'/fictional/pdf')
    def test_unreadable_or_oversized_transport_body_never_returns(self):
        for body in [b'HTML instead',b'%PDF',bytearray(BODY),b'%PDF-'+b'x'*pdf.MAX_BYTES]:
            self.download.return_value=body
            with self.assertRaises(history.BillingHistoryError):self.load()
    def transport(self,responses):
        factory=patch.object(pdf.httpx,'Client');mock=factory.start();self.addCleanup(factory.stop)
        client=mock.return_value.__enter__.return_value
        contexts=[]
        for status,headers,chunks in responses:
            response=Mock(status_code=status,headers=headers);response.iter_bytes.return_value=iter(chunks)
            context=Mock();context.__enter__=Mock(return_value=response);context.__exit__=Mock(return_value=False);contexts.append(context)
        client.stream.side_effect=contexts
        return mock,client
    def test_streamed_source_keeps_bytes_and_never_forwards_bearer_or_service_headers(self):
        factory,client=self.transport([(200,{'content-type':'application/pdf','content-length':str(len(BODY))},[BODY[:10],BODY[10:]])])
        self.assertEqual(pdf.download_original(URL),BODY);factory.assert_called_once_with(timeout=5,follow_redirects=False)
        args=client.stream.call_args;self.assertEqual(args.args,('GET',URL));self.assertEqual(args.kwargs['headers'],{'Accept':'application/pdf','Accept-Encoding':'identity'})
    def test_each_redirect_is_revalidated_and_no_foreign_host_is_requested(self):
        _,client=self.transport([(302,{'location':'https://evil.invalid/secret'},[])])
        with self.assertRaises(history.BillingHistoryError):pdf.download_original(URL)
        self.assertEqual(client.stream.call_count,1)
        _,client=self.transport([(302,{'location':'https://files.stripe.com/fictional/pdf'},[]),(200,{'content-type':'application/pdf'},[BODY])])
        self.assertEqual(pdf.download_original(URL),BODY);self.assertEqual(client.stream.call_count,2)
    def test_stream_checks_media_length_size_and_redirect_budget(self):
        for status,headers,chunks in [(200,{'content-type':'text/html'},[BODY]),(200,{'content-type':'application/pdf','content-length':'invalid'},[BODY]),(200,{'content-type':'application/pdf','content-length':'5'},[BODY]),(200,{'content-type':'application/pdf','content-encoding':'gzip'},[BODY]),(200,{'content-type':'application/pdf'},[b'%PDF-'+b'x'*pdf.MAX_BYTES]),(403,{},[]),(302,{},[])]:
            self.transport([(status,headers,chunks)])
            with self.assertRaises(history.BillingHistoryError):pdf.download_original(URL)
        _,client=self.transport([(302,{'location':'/invoice/fictional/pdf'},[])]*4)
        with self.assertRaises(history.BillingHistoryError):pdf.download_original(URL)
        self.assertEqual(client.stream.call_count,4)
    def test_elapsed_deadline_and_network_errors_hide_private_capabilities(self):
        self.transport([(200,{'content-type':'application/pdf'},[BODY])])
        with patch.object(pdf.time,'monotonic',side_effect=[0,0,21]),self.assertRaises(history.BillingHistoryError):pdf.download_original(URL)
        with patch.object(pdf.httpx,'Client',side_effect=RuntimeError('PRIVATE_SIGNED_URL')),self.assertRaises(history.BillingHistoryError) as caught:pdf.download_original(URL)
        self.assertNotIn('PRIVATE',str(caught.exception))
    def test_valid_real_pdf_is_preserved_without_rewriting_pages_or_metadata(self):
        from reportlab.pdfgen import canvas
        from pypdf import PdfReader
        stream=BytesIO();doc=canvas.Canvas(stream,pagesize=(300,200));doc.drawString(20,160,'FICTIONAL PAID INVOICE - QA ONLY');doc.drawString(20,130,'USD 24.99');doc.showPage();doc.save()
        original=stream.getvalue();self.download.return_value=original;result=self.load()
        self.assertEqual(result['bytes'],original);self.assertEqual(len(PdfReader(BytesIO(result['bytes'])).pages),1)

class BillingInvoicePdfRouteTests(unittest.TestCase):
    setUp=BillingInvoicePdfTests.setUp
    transport=BillingInvoicePdfTests.transport
    def get(self,path=None,user=True):
        handler=object.__new__(API.handler)
        handler.path=path or '/api/create-billing-portal?scope=native_billing_invoice_pdf&nativeBillingPdfVersion=1&invoice_id=in_fixture1&details_hash='+self.request['detailsHash']
        handler.headers={'authorization':'Bearer fictional'};handler.wfile=BytesIO();handler._json=Mock()
        handler._verified_user=Mock(return_value={'id':OWNER} if user else None)
        handler.send_response=Mock();handler.send_header=Mock();handler.end_headers=Mock()
        with patch.multiple(API,STRIPE_SECRET_KEY='fictional',SUPABASE_URL='https://fictional.invalid',SUPABASE_SERVICE_ROLE_KEY='fictional'),patch.object(handler,'_billing_history_rows',self.rows),patch.object(handler,'_billing_history_stripe_get',self.stripe):
            API.handler.do_GET(handler)
        return handler
    def test_real_get_returns_original_pdf_and_private_integrity_headers(self):
        self.transport([(200,{'content-type':'application/pdf'},[BODY])]);handler=self.get()
        handler._json.assert_not_called();handler.send_response.assert_called_once_with(200)
        headers=dict(call.args for call in handler.send_header.call_args_list)
        self.assertEqual(headers['Content-Type'],'application/pdf');self.assertEqual(headers['Cache-Control'],'private, no-store')
        self.assertEqual(headers['X-HOF-PDF-SHA256'],hashlib.sha256(BODY).hexdigest());self.assertEqual(headers['X-HOF-Invoice-Details-Hash'],self.request['detailsHash'])
        self.assertEqual(headers['X-HOF-Invoice-Id'],'in_fixture1');self.assertEqual(handler.wfile.getvalue(),BODY)
        self.assertNotIn('https',str(headers));self.assertNotIn('fictional',str(headers))
    def test_signed_out_invalid_or_client_url_request_cannot_read_or_download(self):
        handler=self.get(user=False);self.assertEqual(handler._json.call_args.args[0],401)
        for query in ['scope=native_billing_invoice_pdf','scope=native_billing_invoice_pdf&nativeBillingPdfVersion=2&invoice_id=in_fixture1&details_hash='+self.request['detailsHash'],'scope=native_billing_invoice_pdf&nativeBillingPdfVersion=1&invoice_id=in_fixture1&details_hash='+self.request['detailsHash']+'&url=https://evil.invalid']:
            handler=self.get('/api/create-billing-portal?'+query);self.assertEqual(handler._json.call_args.args[0],400)
        self.rows.assert_not_called();self.stripe.assert_not_called()
    def test_provider_errors_do_not_expose_private_invoice_urls(self):
        self.stripe.side_effect=RuntimeError('PRIVATE_SIGNED_CAPABILITY')
        handler=self.get();status,body=handler._json.call_args.args;self.assertEqual(status,503);self.assertNotIn('PRIVATE',str(body));self.assertEqual(handler.wfile.getvalue(),b'')
