"""Lease recipient/dispatch adapter contracts; the public activation gate stays shut."""
import asyncio
from copy import deepcopy
from io import BytesIO
import os
from pathlib import Path
import unittest
from unittest.mock import patch

from pypdf import PdfReader
from tests import test_txr1102_preview_api as previews
from tests import test_txr1102_draft_api as drafts
from lib import lease_disclosures, txr_1102

api=previews.api
USER,AGREEMENT_ID=drafts.USER,drafts.AGREEMENT_ID


class LeaseSigningTests(unittest.TestCase):
    setUp=previews.LeasePreviewTests.setUp
    handle=previews.LeasePreviewTests.handle
    post=drafts.sale_tests.Txr1101ApiTests.post
    get=drafts.sale_tests.Txr1101ApiTests.get

    def test_actual_recipient_dialog_and_fingerprint_submit_contract(self):
        import subprocess
        result=subprocess.run(['node','--test','tests/txr1102_recipients.runtime.cjs'],
                              cwd=Path(__file__).resolve().parents[1],capture_output=True,text=True)
        self.assertEqual(result.returncode,0,result.stdout+result.stderr)

    def review(self):
        return asyncio.run(api._standalone_signing_recipient_preview(USER,AGREEMENT_ID))

    def send_body(self):
        result=self.review()
        return {'action':'send_txr_agreement_for_signature','agreementId':AGREEMENT_ID,
                'confirmedRecipients':[{key:row[key] for key in ('id','name','email')} for row in result['recipients']],
                'confirmedPacketFingerprint':result['packetFingerprint']}

    def activate_fixture(self):
        # Only this isolated mock environment can exercise the adapter before release.
        for key,value in [('TXR_SIGNING_ENABLED',True),('SIGNWELL_ENABLED',True),
                          ('SIGNWELL_API_KEY','fixture-provider-key'),('SIGNWELL_TEST_MODE',True),
                          ('TXR_SIGNING_FORM_CODES',api.TXR_SIGNING_FORM_CODES|{'TXR-1102'})]:
            self.stack.enter_context(patch.object(api,key,value))

    def test_review_has_landlord_labels_owned_emails_and_separate_account_associate(self):
        status,result=self.get('/api/admin-dashboard?scope=standalone_signing_recipients&agreement_id='+AGREEMENT_ID)
        self.assertEqual(status,200,result)
        contacts=result['recipients'];self.assertEqual([r['label'] for r in contacts],['Landlord 1','Landlord 2','Associate signer (your account)'])
        self.assertEqual(contacts[0]['email'],'landlord-one@example.test')
        self.assertEqual(contacts[-1]['email'],USER['email']);self.assertFalse(contacts[-1]['emailEditable'])
        self.assertEqual(result['packet']['included'],['Lease listing agreement','Rental flood disclosure','Lead-based paint disclosure for a lease'])
        self.assertIn('Landlord review required',result['packet']['remainingActions'])
        self.assertIn('Lead pamphlet and report delivery remain separate from this signing packet.',result['packet']['remainingActions'])
        self.assertEqual(len(result['packetFingerprint']),64)
        self.assertEqual(self.get('/api/admin-dashboard?scope=standalone_signing_recipients&agreement_id='+AGREEMENT_ID,token='other-token')[0],403)
        self.assertEqual(self.store.provider_creates,0)

    def test_global_signing_pause_blocks_lease_send_even_with_reviewed_recipients(self):
        self.assertIn('TXR-1102',api.TXR_SIGNING_FORM_CODES)
        self.stack.enter_context(patch.object(api,'TXR_SIGNING_ENABLED',False))
        self.stack.enter_context(patch.object(api,'SIGNWELL_ENABLED',True))
        self.stack.enter_context(patch.object(api,'SIGNWELL_API_KEY','fixture-key'))
        self.assertEqual(self.post(self.send_body())[0],403)
        self.assertEqual(self.store.provider_creates,0)

    def test_send_uses_parallel_landlords_and_associate_and_one_versioned_provider_record(self):
        self.activate_fixture();status,result=self.post(self.send_body())
        self.assertEqual(status,200,result)
        document=self.store.provider
        self.assertTrue(document['draft']);self.assertFalse(document['apply_signing_order']);self.assertTrue(document['test_mode'])
        self.assertEqual([r['id'] for r in document['recipients']],['1','2','associate'])
        self.assertEqual(self.store.provider_creates,1);self.assertEqual(self.store.provider_sends,1)
        self.assertEqual(self.store.record['signwell_document_id'],'qa-provider')
        self.assertEqual(self.store.record['agreement_data']['client_emails'],['landlord-one@example.test','landlord-two@example.test'])

    def test_missing_packet_confirmation_changed_answers_and_duplicate_emails_fail_before_provider(self):
        self.activate_fixture()
        for mode in ['missing_confirmation','changed_terms','duplicate','changed_contact','stale_map']:
            original=deepcopy(self.store.record);body=self.send_body()
            if mode=='missing_confirmation':body.pop('confirmedPacketFingerprint')
            elif mode=='changed_terms':self.store.record['agreement_data']['listing_price']='2800'
            elif mode=='duplicate':body['clientEmails']=[USER['email'],'landlord-two@example.test'];body['confirmedRecipients'][0]['email']=USER['email']
            elif mode=='changed_contact':body['confirmedRecipients'][-1]['email']='wrong-associate@example.test'
            else:self.store.record['agreement_data']['signing_map_revision']='old-map'
            with self.subTest(mode=mode):
                status,result=self.post(body);self.assertEqual(status,400,result)
                self.assertEqual(self.store.provider_creates,0)
            self.store.record=original

    def test_missing_optional_iabs_is_pending_and_changes_to_its_presence_invalidate_review(self):
        self.activate_fixture();self.store.record['agreement_data']['addenda'].append('A')
        review=self.review();self.assertIn('Information About Brokerage Services',review['packet']['pending'])
        body=self.send_body()
        self.store.iabs_bytes=self.related
        self.store.iabs={'id':'own-iabs','user_id':USER['id'],'document_type':'iabs','storage_bucket':'agent-documents',
            'storage_path':USER['id']+'/iabs.pdf','mime_type':'application/pdf','byte_size':len(self.related),'updated_at':'version-one'}
        self.assertEqual(self.post(body)[0],400);self.assertEqual(self.store.provider_creates,0)

    def test_broker_contact_is_explicit_and_saved_without_a_brokerage_seat(self):
        self.activate_fixture();self.store.record['agreement_data']['signer_plan']='clients_and_broker'
        review=self.review();broker=review['recipients'][-1]
        self.assertEqual(broker['id'],'broker');self.assertTrue(broker['nameEditable']);self.assertEqual(broker['email'],'')
        body=self.send_body();body['brokerSigner']={'name':'QA Broker','email':'broker@example.test'}
        body['confirmedRecipients'][-1].update(body['brokerSigner'])
        status,result=self.post(body);self.assertEqual(status,200,result)
        self.assertEqual(self.store.provider['recipients'][-1],{'id':'broker','name':'QA Broker','email':'broker@example.test'})
        self.assertEqual(self.store.record['agreement_data']['broker_signer'],body['brokerSigner'])

    def test_unconfirmed_delivery_resumes_same_document_without_duplicate_creation(self):
        self.activate_fixture();body=self.send_body();self.store.fail_inspect_once=True
        self.assertEqual(self.post(body)[0],409)
        status,result=self.post(body);self.assertEqual(status,200,result)
        self.assertEqual(self.store.provider_creates,1);self.assertEqual(self.store.provider_sends,1)

    def use_actual_sources(self):
        from lib import lease_listing_signing_qa as qa
        self.activate_fixture()
        self.store.storage_bytes=Path(os.environ['HOF_TXR1102_SOURCE']).read_bytes()
        from hashlib import sha256
        for code,name in [('TXR-2015','TXR-2015-2025-09-01.pdf'),('TXR-2008','TXR-2008-2003-10-14.pdf')]:
            raw=(Path(os.environ['HOF_LEASE_DISCLOSURE_SOURCES'])/name).read_bytes()
            self.source_bytes[code]=raw;self.sources[code]['source_sha256']=sha256(raw).hexdigest();lease_disclosures.SOURCES[code]['sha256']=sha256(raw).hexdigest()
        answers=qa.answers();self.store.record['client_names']=answers.pop('client_names');answers.pop('_for_signing')
        answers['client_email']='qa-landlord@example.test';answers['signing_map_revision']=txr_1102.REVISION
        self.store.record['agreement_data']=answers
        self.render.side_effect=previews.txr_1102_render;self.prepare.side_effect=previews.lease_disclosure_prepare

    @unittest.skipUnless(os.environ.get('HOF_TXR1102_SOURCE') and os.environ.get('HOF_LEASE_DISCLOSURE_SOURCES'),'Reviewed private source opt-in')
    def test_actual_source_controls_are_verified_before_a_mocked_parallel_send(self):
        self.use_actual_sources()
        body=self.send_body()
        self.assertIn('Tenant receipt and signature remain to be completed.',self.review()['packet']['remainingActions'])
        self.store.bad_completion_controls=True
        self.assertEqual(self.post(body)[0],400);self.assertEqual(self.store.provider_sends,0)
        self.assertEqual(self.store.provider_creates,1)

    @unittest.skipUnless(os.environ.get('HOF_TXR1102_SOURCE') and os.environ.get('HOF_LEASE_DISCLOSURE_SOURCES'),'Reviewed private source opt-in')
    def test_actual_source_complete_parallel_mocked_send_keeps_all_disclosure_controls(self):
        import base64
        self.use_actual_sources()
        status,result=self.post(self.send_body());self.assertEqual(status,200,result)
        document=self.store.provider
        self.assertEqual(len(document['fields'][0]),44)
        self.assertEqual(len(document['checkbox_groups']),4)
        self.assertEqual(len(document['conditional_rules']),2)
        self.assertEqual([r['id'] for r in document['recipients']],['1','associate'])
        self.assertFalse(document['apply_signing_order'])
        self.assertEqual(len(PdfReader(BytesIO(base64.b64decode(document['files'][0]['file_base64']))).pages),14)
        self.assertEqual(self.store.provider_creates,1);self.assertEqual(self.store.provider_sends,1)

    def test_changed_packet_cannot_replace_a_reserved_provider_draft_even_after_fresh_review(self):
        self.activate_fixture();body=self.send_body();self.store.fail_inspect_once=True
        self.assertEqual(self.post(body)[0],409)
        self.store.record['agreement_data']['listing_price']='2800'
        status,result=self.post(self.send_body());self.assertEqual(status,400,result)
        self.assertEqual(self.store.provider_creates,1);self.assertEqual(self.store.provider_sends,0)
