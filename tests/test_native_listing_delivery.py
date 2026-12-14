"""Native listing delivery through real handlers and a fully intercepted provider."""
import asyncio
import base64
from copy import deepcopy
import json
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch
import httpx
from tests import test_native_listing_signing_review as reviews
from tests import test_txr1101_api as sale
from tests import test_txr1102_preview_api as lease
from tests import test_txr1102_signing_api as lease_signing

api=sale.api

class NativeListingDeliveryTests(unittest.TestCase):
    setUpClass=classmethod(sale.Txr1101ApiTests.setUpClass.__func__)
    setUp=sale.Txr1101ApiTests.setUp
    post=sale.Txr1101ApiTests.post
    create=reviews.NativeListingSigningReviewTests.create
    body=reviews.NativeListingSigningReviewTests.body
    review=reviews.NativeListingSigningReviewTests.review

    def prepared_delivery(self,broker=None):
        contacts={'clientEmails':['one@example.test','two@example.test'][:len(self.store.record['client_names'])]}
        if broker:contacts['brokerSigner']=broker
        review=self.review(**contacts)
        body={**self.body(**contacts),'action':'send_native_listing_for_signature','nativeListingDeliveryVersion':1,'confirmed':True,
            'confirmedPacketFingerprint':review['packetFingerprint'],'confirmedReviewFingerprint':review['reviewFingerprint'],
            'confirmedRecipients':[{key:row[key] for key in ('id','name','email')} for row in review['recipients']]}
        return body,review

    def transport(self,callback):
        original=self.store.handle
        self.stack.enter_context(patch.object(api.httpx,'AsyncClient',side_effect=lambda *a,**kw:sale.REAL_CLIENT(*a,transport=httpx.MockTransport(lambda request:callback(request,original)),**kw)))

    def test_both_forms_roles_and_counts_send_once_after_exact_review_and_atomic_reservation(self):
        for code in ('TXR-1101','TXR-1102'):
            for role in ('associate','broker'):
                for count in (1,2):
                    with self.subTest(code=code,role=role,count=count):
                        self.store.record=None;self.store.provider=None;self.store.provider_creates=0;self.store.provider_sends=0;self.store.requests=[]
                        self.create(code,role,count);body,review=self.prepared_delivery({'name':'QA Broker','email':'broker@example.test'} if role=='broker' else None)
                        preview={key:value for key,value in body.items() if key not in {'nativeListingDeliveryVersion','confirmed','confirmedRecipients'}};preview['action']='preview_native_listing_signing'
                        pdf,_=asyncio.run(api._native_listing_signing_review(sale.USER,preview,include_pdf=True))
                        status,value=self.post(body);self.assertEqual(status,200,value);receipt=value['signwell'];self.assertTrue(receipt['deliveryConfirmed']);self.assertEqual(receipt['reviewFingerprint'],review['reviewFingerprint']);self.assertEqual(receipt['packetFingerprint'],review['packetFingerprint']);self.assertEqual(receipt['nativeListingDeliveryVersion'],1);self.assertEqual(receipt['recipientCount'],count+1)
                        self.assertEqual(base64.b64decode(self.store.provider['files'][0]['file_base64']),pdf);self.assertEqual(self.store.provider['recipients'],body['confirmedRecipients']);self.assertFalse(self.store.provider['apply_signing_order']);self.assertTrue(self.store.provider['draft'])
                        paths=[(r.method,r.url.path) for r in self.store.requests];reserve=paths.index(('POST','/rest/v1/rpc/hof_reserve_signing_sources'));create=paths.index(('POST','/api/v1/documents'));inspect=paths.index(('GET','/api/v1/documents/qa-provider'));send=paths.index(('POST','/api/v1/documents/qa-provider/send'));self.assertLess(reserve,create);self.assertLess(create,inspect);self.assertLess(inspect,send)
                        self.assertEqual(self.post(body)[0],403);self.assertEqual((self.store.provider_creates,self.store.provider_sends),(1,1))

    def test_stale_review_contacts_source_profile_and_version_stop_before_provider_creation(self):
        self.create();original=deepcopy(self.store.record)
        for defect in ('packet','review','recipient','email','version','profile','source','owner','foreign','map'):
            self.store.record=deepcopy(original);self.store.profile['agent_name']='QA Agent';self.store.source['source_revision']='06-15-26';body,_=self.prepared_delivery()
            if defect=='packet':body['confirmedPacketFingerprint']='0'*64
            elif defect=='review':body['confirmedReviewFingerprint']='0'*64
            elif defect=='recipient':body['confirmedRecipients'][0]['name']='Wrong'
            elif defect=='email':body['clientEmails'][0]='changed@example.test';body['confirmedRecipients'][0]['email']='changed@example.test'
            elif defect=='version':self.store.record['updated_at']='2026-12-09T00:00:00Z'
            elif defect=='profile':self.store.profile['agent_name']='Changed account name'
            elif defect=='source':self.store.source['source_revision']='changed'
            elif defect=='owner':self.store.record['agent_user_id']='other'
            elif defect=='foreign':self.store.record['agreement_data']['foreign_person']='unanswered'
            else:self.store.record['agreement_data']['signing_map_revision']='old'
            with self.subTest(defect=defect):self.assertIn(self.post(body)[0],(400,403));self.assertEqual(self.store.provider_creates,0)

    def test_confirmation_protocol_and_authority_overrides_reject_before_writes(self):
        self.create();body,_=self.prepared_delivery();before=deepcopy(self.store.record)
        for patch_data in ({'confirmed':False},{'confirmed':'yes'},{'nativeListingDeliveryVersion':True},{'nativeListingSigningReviewVersion':2},{'agent_user_id':'other'},{'documentId':'injected'}):
            with self.subTest(patch_data=patch_data):self.assertEqual(self.post({**body,**patch_data})[0],400);self.assertEqual(self.store.record,before)
        for key in ('confirmedRecipients','confirmedPacketFingerprint','confirmedReviewFingerprint'):
            copy=deepcopy(body);copy.pop(key);self.assertEqual(self.post(copy)[0],400)
        for flag,value in (('TXR_SIGNING_ENABLED',False),('SIGNWELL_ENABLED',False),('SIGNWELL_API_KEY','')):
            with patch.object(api,flag,value):self.assertIn(self.post(body)[0],(403,503))
        self.assertEqual(self.store.provider_creates,0)

    def test_provider_field_readback_mismatch_keeps_one_private_document_without_inviting_anyone(self):
        self.create();body,_=self.prepared_delivery();self.store.bad_provider_fields=True;status,value=self.post(body);self.assertIn(status,(400,409,503));self.assertEqual(self.store.provider_creates,1);self.assertEqual(self.store.provider_sends,0);self.assertEqual(self.store.record['signwell_document_id'],'qa-provider');self.assertIn(self.post(body)[0],(400,403));self.assertEqual(self.store.provider_creates,1)

    def test_lost_create_or_send_response_cannot_replay_or_replace_the_reserved_request(self):
        self.create();original_record=deepcopy(self.store.record)
        for stage in ('create','send'):
            self.store.record=deepcopy(original_record);self.store.provider=None;self.store.provider_creates=0;self.store.provider_sends=0;body,_=self.prepared_delivery()
            def callback(request,original):
                if stage=='send' and request.method=='GET' and request.url.host=='www.signwell.com' and self.store.provider_sends:
                    return httpx.Response(503,json={'error':'Fictional unavailable readback'})
                response=original(request)
                if request.method=='POST' and request.url.host=='www.signwell.com' and (request.url.path=='/api/v1/documents' if stage=='create' else request.url.path.endswith('/send')):raise httpx.ReadTimeout('Fictional lost response',request=request)
                return response
            with patch.object(api.httpx,'AsyncClient',side_effect=lambda *a,**kw:sale.REAL_CLIENT(*a,transport=httpx.MockTransport(lambda r:callback(r,self.store.handle)),**kw)):
                status,value=self.post(body);self.assertIn(status,(409,503));self.assertTrue(value.get('deliveryUnconfirmed') or value.get('deliveryUnsent'));self.assertIn(self.post(body)[0],(400,403))
            self.assertEqual(self.store.provider_creates,1);self.assertEqual(self.store.provider_sends,0 if stage=='create' else 1);self.assertIn('_hof_signature_delivery',self.store.record['agreement_data'])
            if stage=='create':
                self.assertEqual(self.store.record['agreement_data']['_hof_signature_delivery']['phase'],'creating')
                legacy={**body,'action':'send_txr_agreement_for_signature'};self.assertEqual(self.post(legacy)[0],409);self.assertEqual(self.store.provider_creates,1)

    def test_lost_send_acknowledgment_can_confirm_via_same_provider_readback_without_resending(self):
        self.create();body,_=self.prepared_delivery()
        def callback(request,original):
            response=original(request)
            if request.method=='POST' and request.url.path.endswith('/send'):raise httpx.ReadTimeout('Fictional lost acknowledgment',request=request)
            return response
        self.transport(callback);status,value=self.post(body);self.assertEqual(status,200,value);self.assertTrue(value['signwell']['deliveryConfirmed']);self.assertEqual((self.store.provider_creates,self.store.provider_sends),(1,1))

    def test_failed_creation_checkpoint_and_required_field_mismatch_never_invite(self):
        self.create();body,_=self.prepared_delivery();self.store.empty_update=True;status,_=self.post(body);self.assertEqual(status,409);self.assertEqual(self.store.provider_creates,0)
        self.store.empty_update=False
        def callback(request,original):
            response=original(request)
            if request.method=='POST' and request.url.path=='/api/v1/documents':
                next(field for field in self.store.provider['fields'][0] if field.get('required') is True)['required']=False
                return httpx.Response(201,json=deepcopy(self.store.provider))
            return response
        self.transport(callback);status,_=self.post(body);self.assertEqual(status,400);self.assertEqual(self.store.provider_creates,1);self.assertEqual(self.store.provider_sends,0)

    def test_failed_atomic_reservation_never_calls_provider(self):
        self.create();body,_=self.prepared_delivery()
        def callback(request,original):
            if request.url.path=='/rest/v1/rpc/hof_reserve_signing_sources':return httpx.Response(409,json={'error':'Fictional concurrent edit'})
            return original(request)
        self.transport(callback);status,_=self.post(body);self.assertIn(status,(400,409,503));self.assertEqual(self.store.provider_creates,0);self.assertEqual(self.store.provider_sends,0)

    def test_actual_native_dto_and_sanitized_receipt_match_the_server(self):
        self.create();body,review=self.prepared_delivery();before=deepcopy(self.store.record);status,value=self.post(body);self.assertEqual(status,200,value);agreement=api._native_listing_projection(sale.USER,before,before['id']);value['signwell']['signingUrls']=['https://private.example.test/sign']
        script=Path(__file__).resolve().parents[1]/'mobile/tests/listing-delivery-contract.runtime.mjs'
        child=subprocess.run(['node',str(script)],input=json.dumps({'agreement':agreement,'review':review,'receipt':value,'contacts':{'clientEmails':body['clientEmails']},'userId':sale.USER['id']}),capture_output=True,text=True,timeout=15);self.assertEqual(child.returncode,0,child.stderr);output=json.loads(child.stdout);self.assertEqual(output['body'],body);self.assertEqual(output['delivered']['documentId'],'qa-provider');self.assertNotIn('private.example.test',child.stdout)

class NativeLeaseDisclosureDeliveryTests(unittest.TestCase):
    setUp=lease.LeasePreviewTests.setUp
    handle=lease.LeasePreviewTests.handle
    post=sale.Txr1101ApiTests.post
    body=reviews.NativeListingSigningReviewTests.body
    review=reviews.NativeListingSigningReviewTests.review
    prepared_delivery=NativeListingDeliveryTests.prepared_delivery

    def test_assembled_lease_disclosures_keep_the_same_parallel_recipients_and_confirmed_receipt(self):
        lease_signing.LeaseSigningTests.activate_fixture(self);body,review=self.prepared_delivery();status,value=self.post(body);self.assertEqual(status,200,value);self.assertEqual([r['code'] for r in review['packet']['included']],['TXR-1102','B','C']);self.assertEqual(value['signwell']['recipientCount'],3);self.assertEqual(self.store.provider['recipients'],body['confirmedRecipients']);self.assertFalse(self.store.provider['apply_signing_order']);self.assertEqual((self.store.provider_creates,self.store.provider_sends),(1,1))
