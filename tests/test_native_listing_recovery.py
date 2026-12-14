"""Recover the same intercepted listing provider ID without creating a replacement."""
import asyncio
from copy import deepcopy
import base64
import time
import unittest
from unittest.mock import patch
import httpx
from tests import test_native_listing_delivery as delivery
from tests import test_native_listing_signing_review as review
from tests import test_txr1101_api as sale

api=sale.api

class NativeListingRecoveryTests(unittest.TestCase):
    setUpClass=classmethod(sale.Txr1101ApiTests.setUpClass.__func__)
    setUp=sale.Txr1101ApiTests.setUp
    post=sale.Txr1101ApiTests.post
    create=review.NativeListingSigningReviewTests.create
    body=review.NativeListingSigningReviewTests.body
    review=review.NativeListingSigningReviewTests.review
    prepared_delivery=delivery.NativeListingDeliveryTests.prepared_delivery

    def interrupted(self,code='TXR-1101',role='associate',count=2):
        self.create(code,role,count);body,_=self.prepared_delivery({'name':'QA Broker','email':'broker@example.test'} if role=='broker' else None)
        def reject(request):
            if request.method=='POST' and request.url.path.endswith('/send'):
                self.store.requests.append(request);return httpx.Response(422,json={'error':'Fictional send rejection'})
            return self.store.handle(request)
        with patch.object(api.httpx,'AsyncClient',side_effect=lambda *a,**kw:sale.REAL_CLIENT(*a,transport=httpx.MockTransport(reject),**kw)):
            status,value=self.post(body);self.assertEqual(status,503,value);self.assertTrue(value['deliveryUnsent'])
        self.assertEqual(self.store.provider_creates,1);self.assertEqual(self.store.provider_sends,0)
        return {'action':'review_native_listing_recovery','nativeListingDeliveryVersion':1,'nativeListingSigningReviewVersion':1,'recoveryProtocolVersion':1,'agreementId':self.store.record['id'],'expectedAgreementVersion':self.store.record['updated_at'],'expectedDocumentId':'qa-provider'}

    def prepare_recovery(self,body):
        status,value=self.post(body);self.assertEqual(status,200,value);return value

    def resume(self,body,prepared,action='recover_native_listing_for_signature'):
        return {**body,'action':action,'expectedRequestFingerprint':prepared['requestFingerprint'],'confirmedPacketFingerprint':prepared['packetFingerprint'],'confirmedReviewFingerprint':prepared['reviewFingerprint'],**({'confirmed':True,'confirmedRecipients':[{key:row[key] for key in ('id','name','email')} for row in prepared['recipients']]} if action=='recover_native_listing_for_signature' else {})}

    def test_both_listing_forms_roles_and_counts_review_original_pdf_then_resume_only_same_provider(self):
        for code in ('TXR-1101','TXR-1102'):
            for role in ('associate','broker'):
                for count in (1,2):
                    with self.subTest(code=code,role=role,count=count):
                        self.store.record=None;self.store.provider=None;self.store.provider_creates=0;self.store.provider_sends=0;self.store.requests=[]
                        body=self.interrupted(code,role,count);before=deepcopy(self.store.record);writes=sum(r.method in {'POST','PATCH'} for r in self.store.requests);prepared=self.prepare_recovery(body)
                        self.assertEqual(prepared['documentId'],'qa-provider');self.assertTrue(all(not r['emailEditable'] and not r['nameEditable'] for r in prepared['recipients']))
                        pdf,headers=asyncio.run(api._native_listing_signing_recovery(sale.USER,self.resume(body,prepared,'preview_native_listing_recovery'),include_pdf=True))
                        self.assertEqual(pdf,base64.b64decode(self.store.provider['files'][0]['file_base64']));self.assertEqual(headers['X-HomeOfferFlow-Document-Id'],'qa-provider');self.assertEqual(self.store.record,before);self.assertEqual(sum(r.method in {'POST','PATCH'} for r in self.store.requests),writes)
                        status,value=self.post(self.resume(body,prepared));self.assertEqual(status,200,value);result=value['signwell'];self.assertTrue(result['recovered']);self.assertTrue(result['deliveryConfirmed']);self.assertEqual(result['documentId'],'qa-provider');self.assertEqual(result['requestFingerprint'],prepared['requestFingerprint']);self.assertEqual(result['reviewFingerprint'],prepared['reviewFingerprint']);self.assertEqual((self.store.provider_creates,self.store.provider_sends),(1,1))

    def test_bad_existing_identity_contacts_fields_controls_journal_or_source_never_create_or_send(self):
        body=self.interrupted();record=deepcopy(self.store.record);document=deepcopy(self.store.provider)
        for defect in ('provider','metadata','recipient','required','controls','fingerprint','attempt','owner','source'):
            self.store.record=deepcopy(record);self.store.provider=deepcopy(document);self.store.source['source_revision']='06-15-26';request=deepcopy(body)
            if defect=='provider':request['expectedDocumentId']='other'
            elif defect=='metadata':self.store.provider['metadata']['hof_request_fingerprint']='0'*64
            elif defect=='recipient':self.store.provider['recipients'][0]['email']='other@example.test'
            elif defect=='required':self.store.provider['fields'][0][0]['required']=False
            elif defect=='controls':self.store.provider['checkbox_groups']=[{'invalid':'injected'}]
            elif defect=='fingerprint':self.store.record['agreement_data']['_hof_signature_delivery']['fingerprint']='0'*64
            elif defect=='attempt':self.store.record['agreement_data']['_hof_signature_delivery']['attempt_id']='bad'
            elif defect=='owner':self.store.record['agent_user_id']='other'
            else:self.store.source['source_revision']='changed'
            with self.subTest(defect=defect):self.assertIn(self.post(request)[0],(400,403));self.assertEqual((self.store.provider_creates,self.store.provider_sends),(1,0))

    def test_cooldown_then_changed_attempt_or_confirmed_proof_blocks_resume_without_a_second_send(self):
        body=self.interrupted();journal=self.store.record['agreement_data']['_hof_signature_delivery'];journal.update(phase='sending',started_at=time.time());self.assertEqual(self.post(body)[0],409)
        journal['started_at']=time.time()-121;prepared=self.prepare_recovery(body);resume=self.resume(body,prepared)
        for key in ('confirmedPacketFingerprint','confirmedReviewFingerprint','expectedRequestFingerprint'):
            request=deepcopy(resume);request[key]='0'*64;self.assertEqual(self.post(request)[0],400)
        journal['attempt_id']='33333333-3333-4333-8333-333333333333';self.assertEqual(self.post(resume)[0],400);self.assertEqual((self.store.provider_creates,self.store.provider_sends),(1,0))

    def test_sent_provider_after_review_reconciles_same_id_without_another_invitation(self):
        body=self.interrupted();prepared=self.prepare_recovery(body);self.store.provider['status']='sent';status,value=self.post(self.resume(body,prepared));self.assertEqual(status,200,value);self.assertTrue(value['signwell']['deliveryConfirmed']);self.assertTrue(value['signwell']['recovered']);self.assertEqual((self.store.provider_creates,self.store.provider_sends),(1,0))

    def test_recovery_cannot_override_contacts_protocol_confirmations_or_untracked_creation_marker(self):
        body=self.interrupted();prepared=self.prepare_recovery(body);resume=self.resume(body,prepared)
        for change in ({'clientEmails':['injected@example.test']},{'brokerSigner':{'name':'Wrong'}},{'nativeListingDeliveryVersion':True},{'recoveryProtocolVersion':2},{'confirmed':False},{'confirmedRecipients':[]}):
            with self.subTest(change=change):self.assertEqual(self.post({**resume,**change})[0],400)
        self.assertEqual(self.post({**self.resume(body,prepared,'preview_native_listing_recovery'),'confirmedReviewFingerprint':'ø'*64})[0],400)
        self.store.record['signwell_document_id']=None;self.store.record['agreement_data']['_hof_signature_delivery']['phase']='creating';self.assertEqual(self.post(body)[0],400);self.assertEqual((self.store.provider_creates,self.store.provider_sends),(1,0))

    def test_required_controls_changed_after_review_still_fail_before_resume_mutations(self):
        body=self.interrupted();prepared=self.prepare_recovery(body);self.store.provider['fields'][0][0]['required']=False;before=deepcopy(self.store.record);self.assertEqual(self.post(self.resume(body,prepared))[0],400);self.assertEqual(self.store.record,before);self.assertEqual((self.store.provider_creates,self.store.provider_sends),(1,0))

    def test_actual_native_api_projection_pdf_and_resume_match_the_server_for_both_forms(self):
        import json
        from pathlib import Path
        import subprocess
        for code in ('TXR-1101','TXR-1102'):
            self.store.record=None;self.store.provider=None;self.store.provider_creates=0;self.store.provider_sends=0
            body=self.interrupted(code);prepared=self.prepare_recovery(body);agreement=api._native_listing_projection(sale.USER,self.store.record,self.store.record['id'])
            pdf,headers=asyncio.run(api._native_listing_signing_recovery(sale.USER,self.resume(body,prepared,'preview_native_listing_recovery'),include_pdf=True));status,receipt=self.post(self.resume(body,prepared));self.assertEqual(status,200,receipt)
            script=Path(__file__).resolve().parents[1]/'mobile/tests/listing-recovery-contract.runtime.mjs';child=subprocess.run(['node',str(script)],input=json.dumps({'agreement':agreement,'review':prepared,'pdf':base64.b64encode(pdf).decode(),'headers':headers,'receipt':receipt,'userId':sale.USER['id']}),capture_output=True,text=True,timeout=15);self.assertEqual(child.returncode,0,child.stderr);output=json.loads(child.stdout);self.assertEqual(output['bytes'],len(pdf));self.assertTrue(output['delivered']['recovered']);self.assertEqual(output['delivered']['documentId'],'qa-provider');self.assertEqual(output['calls'][-1],self.resume(body,prepared));self.assertTrue(all('clientEmails' not in call and 'brokerSigner' not in call for call in output['calls']))
