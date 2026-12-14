"""Actual amendment renderer/coordinator under intercepted owned/provider I/O."""
import asyncio
import base64
from contextlib import ExitStack
from copy import deepcopy
from io import BytesIO
import json
from pathlib import Path
from types import SimpleNamespace
import time
import unittest
from unittest.mock import AsyncMock, patch

from lib import native_amendment_signing_review, native_amendment_delivery
from tests import test_txr_render_send_snapshot as base
from tests.test_native_standalone_forms import payload
from tests.test_txr1101_api import SOURCE_ID
api=base.MODULE


class AmendmentDeliveryFixture(base.RenderSendFixture):
    def __init__(self,test,buyers=1,sellers=1):
        super().__init__(test,'TXR-1507',count=1)
        terms=payload('TREC-39-11')['answers']
        terms.update(buyerNames=['Élodie QA 李','José QA'][:buyers],sellerNames=['Zoë QA','Seller Two QA'][:sellers])
        parsed=api._parse_trec_39_11_draft({'formCode':'TREC-39-11','formSourceId':SOURCE_ID,**terms})
        self.row.update(form_code='TREC-39-11',form_source_id=SOURCE_ID,source_revision='06-15-26',client_names=parsed['client_names'],agreement_data=parsed['agreement_data'])
        self.row['agreement_data']['signing_map_revision']=api.TXR_SIGNING_MAP_REVISIONS['TREC-39-11']
        self.source.update(id=SOURCE_ID,source_revision='06-15-26')
        self.source_bytes=(Path(__file__).parent/'fixtures/trec_39_11_source.pdf').read_bytes()
        self.emails=[f'qa{i}@example.test' for i in range(buyers+sellers)]
        self.events=[]

    def offline(self):
        stack=ExitStack()
        for name,value in [('TXR_SIGNING_ENABLED',True),('SIGNWELL_ENABLED',True),('SIGNWELL_API_KEY','offline-test'),('SIGNWELL_TEST_MODE',True),('_get',AsyncMock(side_effect=self.lookup)),('_get_optional',AsyncMock(return_value=[self.profile]))]:
            stack.enter_context(patch.object(api,name,value))
        stack.enter_context(patch.dict(api.os.environ,{'ENABLE_NATIVE_AMENDMENT_DELIVERY':'true'}))
        factory=stack.enter_context(patch.object(api.httpx,'AsyncClient'));factory.return_value.__aenter__.return_value=self.client
        return stack

    async def post(self,url,*,json,**kwargs):
        self.events.append(('post',url))
        if url.endswith('/documents'):
            self.test.assertEqual(self.row['agreement_data'][api.signwell_delivery.JOURNAL_KEY]['phase'],'creating')
        return await super().post(url,json=json,**kwargs)

    async def get(self,url,**kwargs):
        self.events.append(('get',url))
        return await super().get(url,**kwargs)

    def body(self):
        return {'action':'review_native_amendment_signing','nativeAmendmentSigningReviewVersion':1,
                'agreementId':base.RECORD_ID,'expectedAgreementVersion':self.row['updated_at'],'clientEmails':list(self.emails)}

    def review(self):
        return asyncio.run(native_amendment_signing_review.review(base.USER,self.body(),read_rows=api._get,
            parse=api._parse_trec_39_11_draft,render=api._render_owned_representation_agreement,
            resolve_recipients=api._standalone_signing_recipients,labels=api._standalone_signer_labels,
            fingerprint=api._representation_signing_review_fingerprint))

    def prepared(self):
        review=self.review()
        return {**self.body(),'action':'send_native_amendment_for_signature','nativeAmendmentDeliveryVersion':1,'confirmed':True,
                'confirmedPacketFingerprint':review['packetFingerprint'],
                'confirmedRecipients':[{key:row[key] for key in ('id','name','email')} for row in review['recipients']]},review

    def rejected(self):
        body,review=self.prepared()
        async def reject(url,**kwargs):
            if url.endswith('/send'):return self.response({'error':'Fictional rejection'},422)
            return await self.post(url,**kwargs)
        self.client.post.side_effect=reject
        with self.test.assertRaises(api.signwell_delivery.DeliveryUnsent):
            asyncio.run(api._native_amendment_signing_delivery(base.USER,body))
        self.client.post.side_effect=self.post
        return {'action':'review_native_amendment_recovery','nativeAmendmentDeliveryVersion':1,
                'nativeAmendmentSigningReviewVersion':1,'recoveryProtocolVersion':1,'agreementId':base.RECORD_ID,
                'expectedAgreementVersion':self.row['updated_at'],'expectedDocumentId':'provider-id'}

    def resume(self,body,review,preview=False):
        return {**body,'action':'preview_native_amendment_recovery' if preview else 'recover_native_amendment_for_signature',
                'expectedRequestFingerprint':review['requestFingerprint'],'confirmedPacketFingerprint':review['packetFingerprint'],
                **({} if preview else {'confirmed':True,'confirmedRecipients':[{key:row[key] for key in ('id','name','email')} for row in review['recipients']]})}


class NativeAmendmentDeliveryTests(unittest.TestCase):
    def test_all_party_counts_send_exact_reviewed_pdf_after_reservation_and_required_field_readback(self):
        for buyers,sellers in [(1,1),(1,2),(2,1),(2,2)]:
            with self.subTest(buyers=buyers,sellers=sellers):
                f=AmendmentDeliveryFixture(self,buyers,sellers)
                with f.offline():
                    body,review=f.prepared()
                    pdf,_=asyncio.run(native_amendment_signing_review.review(base.USER,{**f.body(),'action':'preview_native_amendment_signing','confirmedPacketFingerprint':review['packetFingerprint']},read_rows=api._get,parse=api._parse_trec_39_11_draft,render=api._render_owned_representation_agreement,resolve_recipients=api._standalone_signing_recipients,labels=api._standalone_signer_labels,fingerprint=api._representation_signing_review_fingerprint))
                    result=asyncio.run(api._native_amendment_signing_delivery(base.USER,body))
                    self.assertTrue(result['deliveryConfirmed']);self.assertEqual(result['nativeAmendmentDeliveryVersion'],1);self.assertEqual(result['recipientCount'],buyers+sellers);self.assertEqual(result['packetFingerprint'],review['packetFingerprint'])
                    self.assertEqual(base64.b64decode(f.document['files'][0]['file_base64']),pdf);self.assertEqual(f.document['recipients'],body['confirmedRecipients']);self.assertFalse(f.document['apply_signing_order']);self.assertTrue(all(field['required'] for group in f.document['fields'] for field in group));self.assertFalse(any(field['recipient_id'] in {'agent','associate','broker'} for group in f.document['fields'] for field in group))
                    with self.assertRaises((PermissionError,ValueError)):asyncio.run(api._native_amendment_signing_delivery(base.USER,body))
                    self.assertEqual(f.sends,1);self.assertEqual(sum(c.args[0].endswith('/documents') for c in f.client.post.call_args_list),1)
                    events=f.events;reserve=next(i for i,e in enumerate(events) if e[1].endswith('/rpc/hof_reserve_signing_sources'));create=next(i for i,e in enumerate(events) if e[0]=='post' and e[1].endswith('/documents'));inspect=next(i for i,e in enumerate(events) if e[0]=='get' and e[1].endswith('/documents/provider-id'));send=next(i for i,e in enumerate(events) if e[1].endswith('/send'));self.assertLess(reserve,create);self.assertLess(create,inspect);self.assertLess(inspect,send)

    def test_confirmation_protocol_authority_and_changed_evidence_reject_before_provider_create(self):
        for defect in ('confirmation','protocol','broker','owner_override','recipient','email','proof','version','source','owner','other_form'):
            f=AmendmentDeliveryFixture(self)
            with f.offline():
                body,_=f.prepared()
                if defect=='confirmation':body['confirmed']=False
                elif defect=='protocol':body['nativeAmendmentDeliveryVersion']=True
                elif defect=='broker':body['brokerSigner']={'name':'Agent','email':'agent@example.test'}
                elif defect=='owner_override':body['agent_user_id']='other'
                elif defect=='recipient':body['confirmedRecipients'][0]['name']='Wrong buyer'
                elif defect=='email':body['clientEmails'][0]='changed@example.test';body['confirmedRecipients'][0]['email']='changed@example.test'
                elif defect=='proof':body['confirmedPacketFingerprint']='0'*64
                elif defect=='version':f.row['updated_at']='2026-01-01T00:00:00Z'
                elif defect=='source':f.source_bytes+=b'\n% source changed\n'
                elif defect=='owner':f.row['agent_user_id']='other'
                else:f.row['form_code']='TXR-1507'
                with self.subTest(defect=defect),self.assertRaises((ValueError,PermissionError,RuntimeError)):
                    asyncio.run(api._native_amendment_signing_delivery(base.USER,body))
                self.assertEqual(f.client.post.await_count,0);self.assertEqual(f.client.patch.await_count,0)

    def test_feature_disabled_stops_before_reads_provider_or_writes(self):
        f=AmendmentDeliveryFixture(self)
        with f.offline():
            body,_=f.prepared();before=api._get.await_count
            with patch.dict(api.os.environ,{'ENABLE_NATIVE_AMENDMENT_DELIVERY':'false'}):
                self.assertFalse(api._native_amendment_delivery_enabled())
                with self.assertRaises((PermissionError,ValueError)):asyncio.run(api._native_amendment_signing_delivery(base.USER,body))
            self.assertEqual(api._get.await_count,before);self.assertEqual(f.client.post.await_count,0)

    def test_rejected_send_reviews_and_recovers_one_existing_document_without_new_creation(self):
        f=AmendmentDeliveryFixture(self,2,2)
        with f.offline():
            body=f.rejected();before=deepcopy(f.row);posts=f.client.post.await_count;patches=f.client.patch.await_count
            review=asyncio.run(api._native_amendment_signing_recovery(base.USER,body));self.assertEqual(f.row,before);self.assertEqual(f.client.post.await_count,posts);self.assertEqual(f.client.patch.await_count,patches);self.assertEqual(review['nativeAmendmentDeliveryVersion'],1);self.assertTrue(all(not row['emailEditable'] and not row['nameEditable'] for row in review['recipients']))
            pdf,headers=asyncio.run(api._native_amendment_signing_recovery(base.USER,f.resume(body,review,True),include_pdf=True));self.assertEqual(pdf,base64.b64decode(f.document['files'][0]['file_base64']));self.assertEqual(headers['X-HomeOfferFlow-Document-Id'],'provider-id')
            result=asyncio.run(api._native_amendment_signing_recovery(base.USER,f.resume(body,review),send=True));self.assertTrue(result['deliveryConfirmed']);self.assertTrue(result['recovered']);self.assertEqual(result['documentId'],'provider-id');self.assertEqual(f.sends,1);self.assertEqual(sum(c.args[0].endswith('/documents') for c in f.client.post.call_args_list),1)

    def test_existing_field_requiredness_contact_source_or_journal_mismatch_never_retries(self):
        for defect in ('required','geometry','recipient','source','attempt','proof','override'):
            f=AmendmentDeliveryFixture(self)
            with f.offline():
                body=f.rejected();review=asyncio.run(api._native_amendment_signing_recovery(base.USER,body));resume=f.resume(body,review);posts=sum(c.args[0].startswith("https://www.signwell.com/api/v1/documents") for c in f.client.post.call_args_list);patches=f.client.patch.await_count
                if defect=='required':f.document['fields'][0][0]['required']=False
                elif defect=='geometry':f.document['fields'][0][0]['y']+=10
                elif defect=='recipient':f.document['recipients'][0]['email']='changed@example.test'
                elif defect=='source':f.source_bytes+=b'\n% changed\n'
                elif defect=='attempt':f.row['agreement_data'][api.signwell_delivery.JOURNAL_KEY]['attempt_id']='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
                elif defect=='proof':resume['confirmedPacketFingerprint']='f'*64
                else:resume['clientEmails']=f.emails
                with self.subTest(defect=defect),self.assertRaises((ValueError,RuntimeError,PermissionError)):
                    asyncio.run(api._native_amendment_signing_recovery(base.USER,resume,send=True))
                self.assertEqual(sum(c.args[0].startswith("https://www.signwell.com/api/v1/documents") for c in f.client.post.call_args_list),posts);self.assertEqual(f.client.patch.await_count,patches)

    def test_pending_cooldown_refuses_retry_and_sent_provider_reconciles_without_a_second_invitation(self):
        f=AmendmentDeliveryFixture(self)
        with f.offline():
            body=f.rejected();journal=f.row['agreement_data'][api.signwell_delivery.JOURNAL_KEY];journal.update(phase='sending',started_at=time.time())
            with self.assertRaises(api.signwell_delivery.DeliveryPending):asyncio.run(api._native_amendment_signing_recovery(base.USER,body))
            journal['started_at']=time.time()-121;review=asyncio.run(api._native_amendment_signing_recovery(base.USER,body));f.document['status']='sent';posts=sum(c.args[0].startswith('https://www.signwell.com/api/v1/documents') for c in f.client.post.call_args_list)
            result=asyncio.run(api._native_amendment_signing_recovery(base.USER,f.resume(body,review),send=True));self.assertTrue(result['deliveryConfirmed']);self.assertTrue(result['recovered']);self.assertEqual(sum(c.args[0].startswith('https://www.signwell.com/api/v1/documents') for c in f.client.post.call_args_list),posts)

    def test_lost_create_reply_keeps_creation_marker_and_cannot_create_a_replacement(self):
        f=AmendmentDeliveryFixture(self)
        with f.offline():
            body,_=f.prepared()
            async def lost(url,**kwargs):
                response=await f.post(url,**kwargs)
                if url.endswith('/documents'):raise RuntimeError('Fictional lost creation reply')
                return response
            f.client.post.side_effect=lost
            with self.assertRaises(RuntimeError):asyncio.run(api._native_amendment_signing_delivery(base.USER,body))
            self.assertEqual(f.row['agreement_data'][api.signwell_delivery.JOURNAL_KEY]['phase'],'creating')
            before=f.client.post.await_count
            with self.assertRaises((PermissionError,ValueError)):asyncio.run(api._native_amendment_signing_delivery(base.USER,body))
            self.assertEqual(f.client.post.await_count,before);self.assertEqual(f.sends,0)

    def post(self,body):
        data=json.dumps(body).encode();result=[];handler=api.handler.__new__(api.handler);handler.path='/api/admin-dashboard';handler.headers={'authorization':'Bearer fictional','Content-Length':str(len(data))};handler.rfile=BytesIO(data)
        with patch.object(api,'SUPABASE_URL','https://fixture.supabase.test'),patch.object(api,'SUPABASE_SERVICE_ROLE_KEY','fictional-service'),patch.object(api,'_verified_user',AsyncMock(return_value=base.USER)),patch.object(api,'_json',side_effect=lambda h,status,value:result.append((status,value))),patch.object(api,'_pdf_response',side_effect=lambda h,pdf,name,review_headers:result.append((200,{'pdf':pdf,'headers':review_headers}))):handler.do_POST()
        self.assertEqual(len(result),1);return result[0]

    def test_authenticated_send_route_returns_versioned_receipt_and_unconfirmed_error_is_safe(self):
        f=AmendmentDeliveryFixture(self)
        with f.offline():
            body,_=f.prepared();status,value=self.post(body);self.assertEqual(status,200,value);self.assertTrue(value['signwell']['deliveryConfirmed']);self.assertEqual(value['signwell']['nativeAmendmentDeliveryVersion'],1)
        with patch.object(api,'_native_amendment_signing_delivery',AsyncMock(side_effect=RuntimeError('fictional failure'))):
            status,value=self.post(body);self.assertEqual(status,503);self.assertTrue(value['deliveryUnconfirmed']);self.assertNotIn('fictional failure',value['error'])

    def test_protocol_validator_rejects_wrong_recovery_actions_versions_and_extra_authority(self):
        f=AmendmentDeliveryFixture(self)
        with f.offline():body=f.rejected()
        for update in ({'recoveryProtocolVersion':True},{'action':'send_native_amendment_for_signature'},{'brokerSigner':{}},{'expectedDocumentId':'https://invalid.example.test/path'}):
            with self.assertRaises(ValueError):native_amendment_delivery.validate({**body,**update},'review')

    def test_first_required_field_mismatch_keeps_one_draft_and_invites_no_one(self):
        f=AmendmentDeliveryFixture(self)
        with f.offline():
            body,_=f.prepared()
            async def changed(url,**kwargs):
                response=await f.get(url,**kwargs)
                if url.endswith('/documents/provider-id'):
                    value=response.json();value['fields'][0][0]['required']=False;return f.response(value)
                return response
            f.client.get.side_effect=changed
            with self.assertRaises(api.signwell_delivery.DeliveryMismatch):asyncio.run(api._native_amendment_signing_delivery(base.USER,body))
            self.assertEqual(f.sends,0);self.assertEqual(f.row['signwell_document_id'],'provider-id');self.assertEqual(f.row['agreement_data'][api.signwell_delivery.JOURNAL_KEY]['phase'],'prepared')

    def test_failed_source_reservation_never_reaches_provider_creation(self):
        f=AmendmentDeliveryFixture(self)
        with f.offline():
            body,_=f.prepared()
            async def refuse(url,**kwargs):
                if url.endswith('/rpc/hof_reserve_signing_sources'):return f.response(False)
                return await f.post(url,**kwargs)
            f.client.post.side_effect=refuse
            with self.assertRaises((ValueError,RuntimeError)):asyncio.run(api._native_amendment_signing_delivery(base.USER,body))
            self.assertIsNone(f.document);self.assertEqual(f.sends,0);self.assertEqual(f.client.patch.await_count,0)

    def test_authenticated_recovery_routes_keep_same_id_pdf_and_explicit_receipt(self):
        f=AmendmentDeliveryFixture(self)
        with f.offline():
            body=f.rejected();status,review=self.post(body);self.assertEqual(status,200,review)
            status,preview=self.post(f.resume(body,review,True));self.assertEqual(status,200);self.assertEqual(preview['headers']['X-HomeOfferFlow-Document-Id'],'provider-id');self.assertEqual(preview['pdf'],base64.b64decode(f.document['files'][0]['file_base64']))
            status,value=self.post(f.resume(body,review));self.assertEqual(status,200,value);self.assertEqual(value['signwell']['documentId'],'provider-id');self.assertTrue(value['signwell']['recovered']);self.assertEqual(f.sends,1)

    def test_unconfirmed_recovery_route_does_not_offer_a_blind_send_again(self):
        f=AmendmentDeliveryFixture(self)
        with f.offline():
            body=f.rejected();review=asyncio.run(api._native_amendment_signing_recovery(base.USER,body));resume=f.resume(body,review)
            with patch.object(api,'_native_amendment_signing_recovery',AsyncMock(side_effect=RuntimeError('fictional private diagnostic'))):
                status,value=self.post(resume);self.assertEqual(status,503);self.assertTrue(value['deliveryUnconfirmed']);self.assertNotIn('private diagnostic',value['error'])

    def test_catalog_advertises_delivery_and_recovery_only_with_exact_feature_flag_and_signing_config(self):
        with patch.object(api,'_get_optional',AsyncMock(return_value=[])),patch.object(api,'TXR_SIGNING_ENABLED',True),patch.object(api,'SIGNWELL_ENABLED',True),patch.object(api,'SIGNWELL_API_KEY','fictional'):
            for flag in ('false','TRUE','true'):
                with patch.dict(api.os.environ,{'ENABLE_NATIVE_AMENDMENT_DELIVERY':flag}):
                    result=asyncio.run(api._brokerage_form_sources_payload(base.USER,approved_only=True));self.assertEqual(result.get('nativeAmendmentDeliveryVersion'),1 if flag=='true' else None);self.assertEqual(result.get('nativeAmendmentRecoveryVersion'),1 if flag=='true' else None)
            with patch.dict(api.os.environ,{'ENABLE_NATIVE_AMENDMENT_DELIVERY':'true'}),patch.object(api,'SIGNWELL_ENABLED',False):
                self.assertNotIn('nativeAmendmentDeliveryVersion',asyncio.run(api._brokerage_form_sources_payload(base.USER,approved_only=True)))
