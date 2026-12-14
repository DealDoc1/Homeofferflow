"""Native review never reserves; explicit delivery uses the shared atomic guard."""
import asyncio
import copy
from io import BytesIO
import unittest
from unittest.mock import AsyncMock, patch
from pypdf import PdfReader
from tests import test_representation_packet_selection as packets
from tests import test_txr_render_send_snapshot as fixtures
API=fixtures.MODULE

class NativePackageReservationIntegrationTests(unittest.TestCase):
    def specimen(self):return packets.PacketFixture(self,count=1)
    def body(self,f):return {'reviewProtocolVersion':1,'agreementId':fixtures.RECORD_ID,'expectedAgreementVersion':f.row['updated_at'],'clientEmails':list(f.emails)}
    def prepared(self,f):
        body=self.body(f);review=asyncio.run(API._native_representation_signing_review(fixtures.USER,body))
        return {**body,'confirmedPacketFingerprint':review['packetFingerprint'],'confirmedRecipients':review['recipients']}
    def provider_posts(self,f):return [c.args[0] for c in f.client.post.call_args_list if c.args[0].startswith('https://www.signwell.com/api/v1/documents')]
    def rpc_posts(self,f):return [c for c in f.client.post.call_args_list if '/rest/v1/rpc/hof_reserve_signing_sources' in c.args[0]]
    def test_native_review_pdf_and_recovery_review_are_read_only_but_explicit_delivery_reserves_first(self):
        f=self.specimen()
        with f.offline():
            request=self.prepared(f)
            asyncio.run(API._native_representation_signing_review(fixtures.USER,request,include_pdf=True))
            self.assertEqual(f.client.post.await_count,0);self.assertEqual(f.client.patch.await_count,0)
            original=f.post
            async def reject(url,**kwargs):
                if url.endswith('/send'):return f.response({},422)
                return await original(url,**kwargs)
            f.client.post.side_effect=reject
            with self.assertRaises(API.signwell_delivery.DeliveryUnsent):asyncio.run(API._send_txr_agreement_for_signature(fixtures.USER,request))
            self.assertTrue('/rpc/hof_reserve_signing_sources' in f.client.post.call_args_list[0].args[0]);self.assertEqual(len(self.rpc_posts(f)),1)
            f.client.post.side_effect=f.post;before=copy.deepcopy(f.row);count=f.client.post.await_count;patches=f.client.patch.await_count
            body={'reviewProtocolVersion':1,'recoveryProtocolVersion':1,'agreementId':fixtures.RECORD_ID,'expectedAgreementVersion':f.row['updated_at'],'expectedDocumentId':'provider-id'}
            review=asyncio.run(API._native_representation_signing_recovery(fixtures.USER,body))
            body.update(expectedRequestFingerprint=review['requestFingerprint'],confirmedPacketFingerprint=review['packetFingerprint'],confirmedRecipients=review['recipients'])
            asyncio.run(API._native_representation_signing_recovery(fixtures.USER,body,include_pdf=True))
            self.assertEqual(f.client.post.await_count,count);self.assertEqual(f.client.patch.await_count,patches);self.assertEqual(f.row,before)
            result=asyncio.run(API._native_representation_signing_recovery(fixtures.USER,body,send=True))
            self.assertTrue(result['deliveryConfirmed']);self.assertEqual(result['documentId'],'provider-id');self.assertEqual(len(self.rpc_posts(f)),2)
            self.assertEqual(self.provider_posts(f).count('https://www.signwell.com/api/v1/documents'),1)
    def test_package_claim_rejection_stops_native_delivery_before_provider_creation_or_checkpoint(self):
        f=self.specimen()
        with f.offline():
            request=self.prepared(f);original=f.post
            async def conflict(url,**kwargs):
                if '/rpc/hof_reserve_signing_sources' in url:return f.response({'code':'23505'},409)
                return await original(url,**kwargs)
            f.client.post.side_effect=conflict
            with self.assertRaises(API.signwell_delivery.DeliveryMismatch):asyncio.run(API._send_txr_agreement_for_signature(fixtures.USER,request))
        self.assertEqual(len(self.rpc_posts(f)),1);self.assertEqual(self.provider_posts(f),[]);self.assertEqual(f.client.patch.await_count,0);self.assertIsNone(f.document)
    def test_native_selected_packet_keeps_notice_iabs_and_local_fields_when_prepared_as_one_custom_package_source(self):
        f=self.specimen();package_id='99999999-9999-4999-8999-999999999999'
        package={'id':package_id,'status':'draft','version':1,'transaction_type':'buyer','document_codes':['TXR-1507','TXR-1506','IABS'],'client_info':{'parties':[{'name':f.row['client_names'][0],'email':f.emails[0]}],'profileDocuments':{'IABS':{'id':f.iabs['id'],'updatedAt':f.iabs['updated_at']}}}}
        original=f.lookup
        async def read(query):
            if query.startswith('hof_custom_document_packages?'):return [copy.deepcopy(package)]
            if query.startswith('hof_standalone_agreements?'):
                self.assertIn('agent_user_id=eq.'+fixtures.USER['id'],query);return [copy.deepcopy(f.row)]
            if query.startswith(('hof_signing_source_reservations?','hof_disclosure_signing_reservations?')):return []
            return await original(query)
        f.lookup=read
        with f.offline():
            result=asyncio.run(API._prepare_agent_document_package_signing(fixtures.USER,package_id,[fixtures.RECORD_ID]))
        self.assertEqual(f.client.post.await_count,0);self.assertEqual(f.client.patch.await_count,0)
        # Inspect the real prepared provider files, not a mocked field manifest.
        payload=result[3];self.assertEqual(len(payload['files']),1)
        import base64
        document=PdfReader(BytesIO(base64.b64decode(payload['files'][0]['file_base64'])))
        self.assertEqual(len(document.pages),9)
        self.assertTrue(payload['fields'][0]);self.assertTrue(all(field['page']<9 for field in payload['fields'][0]))
        self.assertFalse(payload['apply_signing_order'])
