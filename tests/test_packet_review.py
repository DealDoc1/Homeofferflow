"""Fictional, offline review/print/send contract checks; no provider calls."""
import copy
import importlib.util
import io
import json
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch
from lib.owned_packet_input import OwnedPacketConflict
from lib.packet_review_identity import packet_review_identity

ROOT = Path(__file__).resolve().parents[1]
OWNER = '11111111-1111-4111-8111-111111111111'
OFFER = '22222222-2222-4222-8222-222222222222'
VERSION = '2026-12-08T12:00:00Z'


class PacketReviewTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = importlib.util.spec_from_file_location('packet_review_api', ROOT / 'api/fill-pdf.py')
        cls.api = importlib.util.module_from_spec(spec); spec.loader.exec_module(cls.api)

    def setUp(self):
        self.answers = {'buyer1': 'QA Buyer', 'buyerEmail': 'qa@example.com', 'price': 100000,
            '_signing_source_hashes': {'contract': 'source-v1'}, '_signing_render_revisions': {'contract': 1}}
        self.row = {'id': OFFER, 'user_id': OWNER, 'status': 'Generated', 'last_updated': VERSION,
                    'offer_data': self.answers, 'generated_at': VERSION}
        self.payload = {'action': 'describe_prepared_offer', 'offerId': OFFER, 'expectedLastUpdated': VERSION}

    def describe(self):
        with patch('lib.owned_packet_store.OwnedPacketStore') as store, \
             patch.object(self.api, 'build_signwell_fields', side_effect=AssertionError('No PDF fields in a recipient read')), \
             patch.object(self.api.httpx, 'post', side_effect=AssertionError('No provider call')):
            store.return_value.offer.return_value = self.row
            return self.api.describe_owned_offer_packet(self.payload, OWNER)

    def test_manifest_uses_actual_signer_plan_without_provider_key_or_egress(self):
        original = copy.deepcopy(self.row)
        with patch.object(self.api, 'SIGNWELL_ENABLED', False), patch.object(self.api, 'SIGNWELL_API_KEY', ''):
            result = self.describe()
        self.assertEqual(result['recipients'], [{'id': '1', 'name': 'QA Buyer', 'email': 'qa@example.com'}])
        self.assertFalse(result['applySigningOrder']); self.assertTrue(result['readyForDelivery'])
        self.assertEqual(result['packetFingerprint'], packet_review_identity(self.answers))
        self.assertEqual(self.row, original)

    def test_cobuyer_and_seller_addendum_recipients_reuse_production_selection(self):
        self.answers.update(buyer2='QA Two', buyer2Email='qa2@example.com', seller='QA Seller',
            seller1Name='QA Seller', seller1Email='seller@example.com',
            sellerTemporaryLease='yes', possession='sellerTemporaryLease')
        result = self.describe()
        self.assertEqual([row['email'] for row in result['recipients']],
                         ['qa@example.com', 'qa2@example.com', 'seller@example.com'])

    def test_owner_id_deleted_version_and_prepared_state_cannot_be_forged(self):
        for changes, error in [({'user_id': OFFER}, PermissionError), ({'id': OWNER}, PermissionError),
            ({'deleted_at': VERSION}, PermissionError), ({'last_updated': 'new'}, OwnedPacketConflict),
            ({'status': 'Draft'}, ValueError), ({'status': 'Generating'}, ValueError),
            ({'status': 'Generation Failed', 'generated_at': None}, ValueError)]:
            original = self.row; self.row = {**original, **changes}
            with self.assertRaises(error): self.describe()
            self.row = original
        self.payload['offerData'] = {'buyerEmail': 'attacker@example.com'}
        with self.assertRaises(ValueError): self.describe()

    def test_existing_signing_journal_or_provider_request_is_not_send_ready(self):
        self.row['signwell_document_id'] = 'existing'; self.assertFalse(self.describe()['readyForDelivery'])
        self.row.pop('signwell_document_id'); self.answers[self.api.signwell_delivery.JOURNAL_KEY] = {}
        self.assertFalse(self.describe()['readyForDelivery'])

    def test_review_identity_binds_terms_upload_bytes_source_and_renderer_but_not_bookkeeping(self):
        before = packet_review_identity(self.answers)
        for changes in [{'price': 2}, {'uploadedDisclosureDocs': [{'base64': 'changed'}]},
                        {'_signing_source_hashes': {'contract': 'new'}}, {'_signing_render_revisions': {'contract': 2}}]:
            self.assertNotEqual(packet_review_identity({**self.answers, **changes}), before)
        self.assertEqual(packet_review_identity({**self.answers, 'signwell': {'private': True},
            'generatedAt': 'new', self.api.signwell_delivery.JOURNAL_KEY: {'status': 'sent'}}), before)

    def retry(self, fingerprint=None, renderer=None):
        fingerprint = fingerprint or packet_review_identity(self.answers)
        with patch.object(self.api, 'SUPABASE_URL', 'https://project.invalid'), \
             patch.object(self.api, 'SUPABASE_SERVICE_ROLE_KEY', 'fictional'), \
             patch.object(self.api.httpx, 'get', return_value=SimpleNamespace(status_code=200, json=lambda: [self.row])), \
             patch.object(self.api, 'hydrate_paragraph4_sources'), patch.object(self.api, 'validate_supported_offer'), \
             patch.object(self.api, 'fill_and_merge', side_effect=renderer or (lambda _: b'%PDF-QA')), \
             patch.object(self.api, 'create_signwell_signature_request', return_value={'ok': True, 'document_id': OFFER, 'delivery_state': 'sent'}) as send:
            result = self.api.retry_unsent_offer_signature(OFFER, OWNER, expected_version=VERSION, expected_fingerprint=fingerprint)
            return result, send

    def test_send_accepts_matching_review_and_rejects_changed_answers_before_provider(self):
        result, send = self.retry(); self.assertTrue(result['ok']); self.assertEqual(result['offerId'], OFFER)
        send.assert_called_once()
        with self.assertRaises(OwnedPacketConflict): self.retry('b' * 64)
        self.row['last_updated'] = 'new'
        with self.assertRaises(OwnedPacketConflict): self.retry()

    def test_rendered_source_change_blocks_send_and_never_mutates_saved_answers(self):
        before = copy.deepcopy(self.row)
        def render(offer):
            offer['_signing_render_revisions']['contract'] = 2
            return b'%PDF-QA'
        with self.assertRaises(OwnedPacketConflict): self.retry(renderer=render)
        self.assertEqual(self.row, before)

    def test_retry_rejects_unowned_or_deleted_returned_rows_before_provider(self):
        for change in ({'user_id': OFFER}, {'deleted_at': VERSION}, {'id': OWNER}):
            before = self.row; self.row = {**before, **change}
            with self.assertRaises(PermissionError): self.retry()
            self.row = before

    def test_print_guard_rejects_stale_version_before_render(self):
        with patch.object(self.api, 'SUPABASE_URL', 'https://project.invalid'), \
             patch.object(self.api, 'SUPABASE_SERVICE_ROLE_KEY', 'fictional'), \
             patch.object(self.api.httpx, 'get', return_value=SimpleNamespace(status_code=200, json=lambda: [self.row])), \
             patch.object(self.api, 'fill_and_merge', side_effect=AssertionError('No stale PDF render')):
            with self.assertRaises(OwnedPacketConflict):
                self.api.print_owned_offer(OFFER, OWNER, expected_version='stale', expected_fingerprint=packet_review_identity(self.answers))

    def test_manifest_route_requires_auth_and_returns_private_bound_metadata(self):
        body = json.dumps(self.payload).encode()
        for user in (None, OWNER):
            fake = SimpleNamespace(headers={'Content-Length': str(len(body))}, rfile=io.BytesIO(body),
                wfile=io.BytesIO(), send_response=Mock(), send_header=Mock(), end_headers=Mock(),
                _json=Mock(), _verified_user=Mock(return_value=user))
            with patch.object(self.api, 'describe_owned_offer_packet', return_value={'offerId': OFFER}) as describe:
                self.api.handler.do_POST(fake)
            if user is None:
                fake._json.assert_called_once(); self.assertEqual(fake._json.call_args.args[0], 401); describe.assert_not_called()
            else:
                fake.send_response.assert_called_once_with(200)
                self.assertIn(('Cache-Control', 'private, no-store'), [call.args for call in fake.send_header.call_args_list])
