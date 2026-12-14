"""Continue an actual tracked fixture through the same provider ID; no network."""
import asyncio
import copy
import base64
import time
import unittest
from unittest.mock import AsyncMock, patch
from tests import test_representation_packet_selection as packets
from tests import test_txr_render_send_snapshot as fixture
API=fixture.MODULE

class NativeRepresentationRecoveryTests(unittest.TestCase):
    def specimen(self,code='TXR-1507',role='associate',count=1,selected=False):
        f=packets.PacketFixture(self,code,role,count,long=count==2)
        if not selected:del f.row['agreement_data']['document_package']
        return f
    def rejected(self,f):
        original=f.post
        async def post(url,**kwargs):
            if url.endswith('/send'):return f.response({'error':'fictional rejection'},422)
            return await original(url,**kwargs)
        f.client.post.side_effect=post
        body={'reviewProtocolVersion':1,'agreementId':fixture.RECORD_ID,'expectedAgreementVersion':f.row['updated_at'],'clientEmails':f.emails}
        review=asyncio.run(API._native_representation_signing_review(fixture.USER,body))
        with self.assertRaises(API.signwell_delivery.DeliveryUnsent):
            asyncio.run(API._send_txr_agreement_for_signature(fixture.USER,{**body,'confirmedRecipients':review['recipients'],'confirmedPacketFingerprint':review['packetFingerprint']}))
        f.client.post.side_effect=f.post
        self.assertEqual(f.row['agreement_data']['_hof_signature_delivery']['phase'],'prepared')
        return {'reviewProtocolVersion':1,'recoveryProtocolVersion':1,'agreementId':fixture.RECORD_ID,
            'expectedAgreementVersion':f.row['updated_at'],'expectedDocumentId':'provider-id'}
    def resume_body(self,body,review):
        return {**body,'expectedRequestFingerprint':review['requestFingerprint'],
            'confirmedPacketFingerprint':review['packetFingerprint'],'confirmedRecipients':review['recipients']}
    def test_recovery_reviews_and_continues_only_the_existing_provider_document_across_both_forms_and_signers(self):
        for code in ('TXR-1507','TXR-1501'):
            for role in ('associate','broker'):
                for count,selected in ((1,False),(2,True)):
                    with self.subTest(code=code,role=role,count=count,selected=selected):
                        f=self.specimen(code,role,count,selected)
                        with f.offline():
                            body=self.rejected(f);before=copy.deepcopy(f.row);posts=f.client.post.await_count;patches=f.client.patch.await_count
                            review=asyncio.run(API._native_representation_signing_recovery(fixture.USER,body))
                            self.assertEqual(f.row,before);self.assertEqual(f.client.post.await_count,posts);self.assertEqual(f.client.patch.await_count,patches)
                            self.assertEqual(review['documentId'],'provider-id');self.assertTrue(all(not r['emailEditable'] and not r['nameEditable'] for r in review['recipients']))
                            pdf,headers=asyncio.run(API._native_representation_signing_recovery(fixture.USER,self.resume_body(body,review),include_pdf=True))
                            self.assertEqual(pdf,base64.b64decode(f.document['files'][0]['file_base64']))
                            self.assertEqual(headers['X-HomeOfferFlow-Document-Id'],'provider-id')
                            result=asyncio.run(API._native_representation_signing_recovery(fixture.USER,self.resume_body(body,review),send=True))
                        self.assertTrue(result['deliveryConfirmed']);self.assertTrue(result['recovered']);self.assertEqual(result['documentId'],'provider-id')
                        self.assertEqual(result['requestFingerprint'],review['requestFingerprint']);self.assertEqual(result['recoveryProtocolVersion'],1)
                        self.assertEqual(sum(c.args[0].endswith('/documents') for c in f.client.post.call_args_list),1);self.assertEqual(f.sends,1)
    def test_existing_provider_and_saved_attempt_mismatches_never_send_or_create(self):
        for defect in ('document','metadata','geometry','recipient','required','extra_controls','source','journal','attempt','version','owner','contact_override'):
            with self.subTest(defect=defect):
                f=self.specimen()
                with f.offline():
                    body=self.rejected(f);posts=f.client.post.await_count;patches=f.client.patch.await_count
                    if defect=='document':f.document['id']='other'
                    if defect=='metadata':f.document['metadata']['hof_request_fingerprint']='a'*64
                    if defect=='geometry':f.document['fields'][0][0]['x']+=10
                    if defect=='recipient':f.document['recipients'][0]['email']='other@example.test'
                    if defect=='required':f.document['fields'][0][0]['required']=False
                    if defect=='extra_controls':f.document['checkbox_groups']=[{'invalid':'injected'}]
                    if defect=='source':f.source_bytes+=b'\n% source changed\n'
                    if defect=='journal':f.row['agreement_data']['_hof_signature_delivery']['fingerprint']='a'*64
                    if defect=='attempt':f.row['agreement_data']['_hof_signature_delivery']['attempt_id']='bad'
                    if defect=='version':body['expectedAgreementVersion']='2026-01-01T00:00:00Z'
                    if defect=='owner':f.row['agent_user_id']='other'
                    if defect=='contact_override':body['clientEmails']=['other@example.test']
                    with self.assertRaises((ValueError,RuntimeError,PermissionError)):
                        asyncio.run(API._native_representation_signing_recovery(fixture.USER,body))
                    self.assertEqual(f.client.post.await_count,posts);self.assertEqual(f.client.patch.await_count,patches)
    def test_pending_attempt_cooldown_and_changed_attempt_invalidate_a_previous_recovery_review(self):
        f=self.specimen()
        with f.offline():
            body=self.rejected(f);journal=f.row['agreement_data']['_hof_signature_delivery'];journal['phase']='sending';journal['started_at']=time.time()
            with self.assertRaises(API.signwell_delivery.DeliveryPending):asyncio.run(API._native_representation_signing_recovery(fixture.USER,body))
            journal['started_at']=time.time()-121
            review=asyncio.run(API._native_representation_signing_recovery(fixture.USER,body));journal['attempt_id']='33333333-3333-4333-8333-333333333333'
            posts=f.client.post.await_count
            with self.assertRaisesRegex(ValueError,'packet or contacts changed'):
                asyncio.run(API._native_representation_signing_recovery(fixture.USER,self.resume_body(body,review),send=True))
            self.assertEqual(f.client.post.await_count,posts)
    def test_already_sent_provider_is_reconciled_without_another_invitation_when_state_changes_after_review(self):
        f=self.specimen()
        with f.offline():
            body=self.rejected(f);review=asyncio.run(API._native_representation_signing_recovery(fixture.USER,body));f.document['status']='sent';posts=sum(c.args[0].startswith('https://www.signwell.com/api/v1/documents') for c in f.client.post.call_args_list)
            result=asyncio.run(API._native_representation_signing_recovery(fixture.USER,self.resume_body(body,review),send=True))
            self.assertEqual(sum(c.args[0].startswith('https://www.signwell.com/api/v1/documents') for c in f.client.post.call_args_list),posts);self.assertTrue(result['deliveryConfirmed']);self.assertTrue(result['recovered'])
    def test_provider_or_record_change_during_review_and_changed_confirmation_pdf_fail_without_writes(self):
        for defect in ('row','proof','request'):
            f=self.specimen()
            with f.offline():
                body=self.rejected(f);review=asyncio.run(API._native_representation_signing_recovery(fixture.USER,body));request=self.resume_body(body,review)
                if defect=='row':
                    original=f.get
                    async def get(url,**kwargs):
                        result=await original(url,**kwargs)
                        if url.endswith('/documents/provider-id'):f.row['updated_at']='2026-12-09T00:00:00Z'
                        return result
                    f.client.get.side_effect=get
                if defect=='proof':request['confirmedPacketFingerprint']='a'*64
                if defect=='request':request['expectedRequestFingerprint']='a'*64
                posts=f.client.post.await_count;patches=f.client.patch.await_count
                with self.assertRaises(ValueError):asyncio.run(API._native_representation_signing_recovery(fixture.USER,request,include_pdf=True))
                self.assertEqual(f.client.post.await_count,posts);self.assertEqual(f.client.patch.await_count,patches)
    def test_actual_server_recovery_review_pdf_and_receipt_work_with_native_api_adapters(self):
        import json
        import subprocess
        for code in ('TXR-1507','TXR-1501'):
            with self.subTest(code=code):
                f=self.specimen(code,selected=True);f.row['form_source_id']='33333333-3333-4333-8333-333333333333';f.source['id']=f.row['form_source_id']
                with f.offline():
                    body=self.rejected(f);review=asyncio.run(API._native_representation_signing_recovery(fixture.USER,body));original=copy.deepcopy(f.row)
                    pdf,headers=asyncio.run(API._native_representation_signing_recovery(fixture.USER,self.resume_body(body,review),include_pdf=True))
                    result=asyncio.run(API._native_representation_signing_recovery(fixture.USER,self.resume_body(body,review),send=True))
                script="""import {readFileSync} from 'node:fs';import {projectRepresentationSource,prepareRepresentationRecovery,loadRepresentationRecoveryPdf,recoverRepresentationPacket} from './mobile/src/api/representation-drafts.mjs';const x=JSON.parse(readFileSync(0,'utf8'));const a=projectRepresentationSource(x.row,{userId:x.user,agreementId:x.row.id});const c={auth:{getSession:async()=>({data:{session:{user:{id:x.user},access_token:'fixture'}}})}};const calls=[];const options={fetchImpl:async(url,init)=>{const b=JSON.parse(init.body);calls.push(b);if(b.action==='preview_native_representation_recovery')return new Response(Buffer.from(x.pdf,'base64'),{headers:{...x.headers,'Content-Type':'application/pdf'}});return new Response(JSON.stringify(b.action==='review_native_representation_recovery'?x.review:{status:'ok',signwell:x.result}),{headers:{'Content-Type':'application/json'}});}};const r=await prepareRepresentationRecovery(c,x.user,a,options);const pdf=await loadRepresentationRecoveryPdf(c,x.user,a,r,options);const sent=await recoverRepresentationPacket(c,x.user,a,r,{...options,confirmed:true});console.log(JSON.stringify({calls,bytes:pdf.length,sent}));"""
                child=subprocess.run(['node','--input-type=module','-e',script],input=json.dumps({'row':original,'review':review,'pdf':base64.b64encode(pdf).decode(),'headers':headers,'result':result,'user':fixture.USER['id']}),text=True,capture_output=True,timeout=15)
                self.assertEqual(child.returncode,0,child.stderr);native=json.loads(child.stdout)
                self.assertEqual(native['bytes'],len(pdf));self.assertTrue(native['sent']['recovered']);self.assertEqual(native['sent']['documentId'],'provider-id')
                self.assertEqual(native['calls'][2]['expectedRequestFingerprint'],review['requestFingerprint']);self.assertEqual(native['calls'][2]['action'],'recover_native_representation_for_signature')
                self.assertNotIn('clientEmails',native['calls'][2]);self.assertNotIn('brokerSigner',native['calls'][2])
    def test_required_controls_changed_after_review_cannot_reach_another_send(self):
        for defect in ('required','controls'):
            f=self.specimen()
            with f.offline():
                body=self.rejected(f);review=asyncio.run(API._native_representation_signing_recovery(fixture.USER,body));posts=sum(c.args[0].startswith('https://www.signwell.com/api/v1/documents') for c in f.client.post.call_args_list);patches=f.client.patch.await_count
                if defect=='required':f.document['fields'][0][0]['required']=False
                else:f.document['checkbox_groups']=[{'invalid':'injected'}]
                with self.assertRaises(API.signwell_delivery.DeliveryMismatch):
                    asyncio.run(API._native_representation_signing_recovery(fixture.USER,self.resume_body(body,review),send=True))
                self.assertEqual(sum(c.args[0].startswith('https://www.signwell.com/api/v1/documents') for c in f.client.post.call_args_list),posts)
                self.assertEqual(f.client.patch.await_count,patches)
    def test_no_tracked_record_or_wrong_protocol_can_ever_create_a_provider_document_in_recovery(self):
        for defect in ('untracked','bool_version','missing_journal'):
            f=self.specimen()
            with f.offline():
                body={'reviewProtocolVersion':1,'recoveryProtocolVersion':1,'agreementId':fixture.RECORD_ID,'expectedAgreementVersion':f.row['updated_at'],'expectedDocumentId':'provider-id'}
                if defect!='untracked':
                    body=self.rejected(f)
                    if defect=='bool_version':body['recoveryProtocolVersion']=True
                    else:del f.row['agreement_data']['_hof_signature_delivery']
                posts=f.client.post.await_count
                with self.assertRaises((ValueError,PermissionError)):
                    asyncio.run(API._native_representation_signing_recovery(fixture.USER,body,send=True))
                self.assertEqual(f.client.post.await_count,posts)
