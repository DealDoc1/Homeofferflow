import base64
import copy
import importlib.util
import io
import json
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch
from pypdf import PdfWriter
from lib.owned_packet_input import owned_packet_input, OwnedPacketConflict
from lib.owned_packet_store import OwnedPacketStore

ROOT = Path(__file__).resolve().parents[1]
OWNER = '11111111-1111-4111-8111-111111111111'
OFFER = '22222222-2222-4222-8222-222222222222'
DOC = '33333333-3333-4333-8333-333333333333'
VERSION = '2026-12-08T12:00:00Z'


def pdf():
    writer = PdfWriter(); writer.add_blank_page(width=612, height=792)
    output = io.BytesIO(); writer.write(output); return output.getvalue()


def upload():
    raw = pdf()
    return {'name': 'QA.pdf', 'type': 'other', 'size': len(raw), 'mimeType': 'application/pdf',
            'base64': base64.b64encode(raw).decode(), 'needsBuyerSignature': False, 'needsBuyerInitials': False}


class OwnedPacketInputTests(unittest.TestCase):
    def setUp(self):
        self.record = {'id': OFFER, 'user_id': OWNER, 'last_updated': VERSION, 'status': 'Draft',
                       'offer_data': {'buyer1': 'QA Buyer', 'price': 100000, 'uploadedDocNames': ['QA.pdf'],
                                      '_paragraph4_source_pdf_bytes': {'fake': 'never authority'}}}
        self.payload = {'action': 'prepare_offer_packet', 'offerId': OFFER, 'expectedLastUpdated': VERSION,
                        'uploadedDisclosureDocs': [upload()], 'includeIabs': False, 'expectedIabs': None}
        self.load = Mock(return_value=self.record)

    def call(self, **kwargs):
        return owned_packet_input(self.payload, OWNER, load=self.load, **kwargs)

    def test_uses_server_answers_and_copies_exact_attachment_bytes(self):
        original = copy.deepcopy(self.record)
        offer, version = self.call()
        self.assertEqual(offer['buyer1'], 'QA Buyer'); self.assertEqual(version, VERSION)
        self.assertEqual(offer['_hofOfferId'], OFFER)
        self.assertNotIn('_paragraph4_source_pdf_bytes', offer)
        self.assertEqual(offer['uploadedDisclosureDocs'], self.payload['uploadedDisclosureDocs'])
        offer['uploadedDisclosureDocs'][0]['name'] = 'Changed.pdf'
        self.assertEqual(self.record, original)
        self.assertEqual(self.payload['uploadedDisclosureDocs'][0]['name'], 'QA.pdf')
        self.load.assert_called_once_with(OFFER, OWNER)

    def test_invalid_ids_unknown_client_answers_and_missing_version_never_read(self):
        for change in ({'offerId': '../other'}, {'offerData': {'price': 1}}, {'expectedLastUpdated': ''}):
            payload = {**self.payload, **change}
            with self.assertRaises(ValueError): owned_packet_input(payload, OWNER, load=self.load)
        payload = dict(self.payload); payload.pop('expectedLastUpdated')
        with self.assertRaises(ValueError): owned_packet_input(payload, OWNER, load=self.load)
        self.load.assert_not_called()

    def test_other_owner_deleted_prepared_or_stale_row_never_reaches_generation(self):
        for change in ({'user_id': DOC}, {'id': DOC}, {'deleted_at': VERSION}):
            self.load.return_value = {**self.record, **change}
            with self.assertRaises(PermissionError): self.call()
        for change in ({'last_updated': 'new'}, {'status': 'Generated'}, {'generated_at': VERSION}, {'signwell_document_id': 'provider'}):
            self.load.return_value = {**self.record, **change}
            with self.assertRaises(OwnedPacketConflict): self.call()

    def test_file_names_missing_bytes_and_forged_receipts_are_not_accepted(self):
        for change in ({'name': 'Other.pdf'}, {'base64': ''}, {'size': 1}, {'homeOfferFlowDisclosureReceipt': {'fake': True}}, {'needsBuyerSignature': True}):
            self.payload['uploadedDisclosureDocs'] = [{**upload(), **change}]
            with self.assertRaises(ValueError): self.call()

    def test_legacy_null_version_is_explicit_and_does_not_disable_ownership(self):
        self.payload['expectedLastUpdated'] = None; self.record['last_updated'] = None
        self.assertIsNone(self.call()[1])
        self.record['last_updated'] = 'new'
        with self.assertRaises(OwnedPacketConflict): self.call()

    def test_explicit_iabs_choice_reads_only_expected_owned_profile_and_preserves_packet_limits(self):
        self.payload.update(includeIabs=True, expectedIabs={'id': DOC, 'updated_at': VERSION})
        raw = pdf(); metadata = {'id': DOC, 'updated_at': VERSION, 'user_id': OWNER,
                                'byte_size': len(raw), 'original_filename': 'My IABS.pdf'}
        loader = Mock(return_value=(raw, metadata)); offer, _ = self.call(load_iabs=loader)
        self.assertEqual(offer['uploadedDisclosureDocs'][-1]['type'], 'agent_iabs')
        self.assertEqual(base64.b64decode(offer['uploadedDisclosureDocs'][-1]['base64']), raw)
        loader.assert_called_once_with(OWNER, self.payload['expectedIabs'])
        loader.return_value = (raw, {**metadata, 'user_id': OFFER})
        with self.assertRaises(OwnedPacketConflict): self.call(load_iabs=loader)


class OwnedPacketStoreTests(unittest.TestCase):
    def test_queries_are_exact_owner_reads_and_iabs_path_cannot_be_redirected(self):
        metadata = {'id': DOC, 'user_id': OWNER, 'document_type': 'iabs', 'storage_bucket': 'agent-documents',
            'storage_path': OWNER + '/iabs.pdf', 'mime_type': 'application/pdf', 'byte_size': len(pdf()), 'updated_at': VERSION}
        client = Mock(); client.get.side_effect = [SimpleNamespace(status_code=200, json=lambda: [metadata]),
            SimpleNamespace(status_code=200, content=pdf()), SimpleNamespace(status_code=200, json=lambda: [metadata])]
        store = OwnedPacketStore(url='https://project.invalid', key='fictional-service-key', client=client)
        raw, _ = store.iabs(OWNER, {'id': DOC, 'updated_at': VERSION})
        self.assertTrue(raw.startswith(b'%PDF-')); self.assertEqual(client.get.call_count, 3)
        self.assertEqual(client.get.call_args_list[0].kwargs['params']['user_id'], 'eq.' + OWNER)
        self.assertEqual(client.get.call_args_list[1].args[0], 'https://project.invalid/storage/v1/object/agent-documents/' + OWNER + '/iabs.pdf')
        client.get.reset_mock(); client.get.side_effect = [SimpleNamespace(status_code=200, json=lambda: [{**metadata, 'storage_path': OFFER + '/secret.pdf'}])]
        with self.assertRaises(OwnedPacketConflict): store.iabs(OWNER, {'id': DOC, 'updated_at': VERSION})
        self.assertEqual(client.get.call_count, 1)


class OwnedPacketApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = importlib.util.spec_from_file_location('owned_packet_api', ROOT / 'api/fill-pdf.py')
        cls.api = importlib.util.module_from_spec(spec); spec.loader.exec_module(cls.api)

    def request(self, user=OWNER, result=None, error=None):
        body = json.dumps({'action': 'prepare_offer_packet', 'offerId': OFFER, 'expectedLastUpdated': VERSION}).encode()
        fake = SimpleNamespace(headers={'Content-Length': str(len(body))}, rfile=io.BytesIO(body), wfile=io.BytesIO(),
            send_response=Mock(), send_header=Mock(), end_headers=Mock(), _json=Mock(), _verified_user=Mock(return_value=user))
        result = result or (pdf(), {'id': OFFER, 'user_id': OWNER, 'last_updated': 'new-version'}, {'status': 'recorded'}, [])
        with patch.object(self.api, 'prepare_owned_offer_packet', return_value=result, side_effect=error) as prepare, \
             patch.object(self.api, 'create_signwell_signature_request', side_effect=AssertionError('No invitations')) as signing, \
             patch.object(self.api, 'send_email', side_effect=AssertionError('No email')) as email, \
             patch.object(self.api, 'handle_checkout', side_effect=AssertionError('No checkout')):
            self.api.handler.do_POST(fake)
            signing.assert_not_called(); email.assert_not_called()
        return fake, prepare

    def test_authenticated_preparation_returns_bound_pdf_and_records_no_invitation_claim(self):
        response, prepare = self.request()
        prepare.assert_called_once(); response.send_response.assert_called_once_with(200)
        headers = dict(call.args for call in response.send_header.call_args_list)
        self.assertEqual(headers['X-HomeOfferFlow-Offer-Id'], OFFER)
        self.assertEqual(headers['X-HomeOfferFlow-Packet-Usage'], 'recorded')
        self.assertEqual(headers['Cache-Control'], 'private, no-store')
        self.assertTrue(response.wfile.getvalue().startswith(b'%PDF-'))

    def test_unsigned_and_conflicting_requests_cannot_prepare_or_invite(self):
        response, prepare = self.request(user=None); prepare.assert_not_called(); self.assertEqual(response._json.call_args.args[0], 401)
        response, _ = self.request(error=OwnedPacketConflict('Changed draft')); self.assertEqual(response._json.call_args.args[0], 409)
        response, _ = self.request(error=PermissionError('other')); self.assertEqual(response._json.call_args.args[0], 404)

    def test_version_guard_rejects_before_persistence_and_preserves_legacy_unversioned_calls(self):
        record = {'id': OFFER, 'user_id': OWNER, 'status': 'Draft', 'last_updated': 'new-version', 'offer_data': {}}
        with patch.object(self.api, 'SUPABASE_URL', 'https://project.invalid'), \
             patch.object(self.api, 'SUPABASE_SERVICE_ROLE_KEY', 'fictional-service-key'), \
             patch.object(self.api.httpx, 'get', return_value=SimpleNamespace(status_code=200, json=lambda: [record])), \
             patch.object(self.api, 'save_generated_offer_to_supabase') as save:
            with self.assertRaises(OwnedPacketConflict):
                self.api.prepare_offer_signing_record({'_hofOfferId': OFFER}, '', user_id=OWNER, packet_ready=False, expected_version=VERSION)
            save.assert_not_called()
            self.assertEqual(self.api.prepare_offer_signing_record({'_hofOfferId': OFFER}, '', user_id=OWNER, packet_ready=False), record)

    def test_prepare_uses_existing_allowance_renderer_with_no_free_generation_path(self):
        record = {'id': OFFER, 'user_id': OWNER, 'status': 'Generated', 'last_updated': 'new-version'}
        source = {'id': OFFER, 'user_id': OWNER, 'status': 'Draft', 'last_updated': VERSION,
                  'offer_data': {'buyer1': 'QA Buyer', 'price': 100000, 'uploadedDocNames': []}}
        with patch('lib.owned_packet_store.OwnedPacketStore') as Store, \
             patch.object(self.api, 'validate_supported_offer'), patch.object(self.api, 'hydrate_paragraph4_sources'), \
             patch.object(self.api, 'render_subscribed_packet', return_value=(pdf(), record, {'status': 'recorded'})) as render:
            Store.return_value.offer.return_value = source
            result = self.api.prepare_owned_offer_packet({'action': 'prepare_offer_packet', 'offerId': OFFER,
                'expectedLastUpdated': VERSION, 'uploadedDisclosureDocs': []}, OWNER)
            self.assertEqual(result[1]['id'], OFFER)
            self.assertEqual(render.call_args.kwargs['expected_version'], VERSION)
            self.assertEqual(render.call_args.args[0]['buyer1'], 'QA Buyer')


    def test_native_version_guards_survive_rendering_and_conflicts_do_not_reach_signing(self):
        record = {'id': OFFER, 'user_id': OWNER, 'status': 'Draft', 'last_updated': VERSION, 'offer_data': {}}
        with patch.object(self.api, 'prepare_offer_signing_record', side_effect=[record, OwnedPacketConflict('Changed during render')]) as prepare, \
             patch.object(self.api, 'render_packet_with_usage', return_value={'pdf_bytes': pdf(), 'usage': {'status': 'recorded'}}), \
             patch.object(self.api, 'PacketGenerationStore'), \
             patch.object(self.api, 'create_signwell_signature_request') as signing:
            with self.assertRaises(OwnedPacketConflict):
                self.api.render_subscribed_packet({'_hofOfferId': OFFER}, OWNER, expected_version=VERSION)
            self.assertEqual([call.kwargs['expected_version'] for call in prepare.call_args_list], [VERSION, VERSION])
            signing.assert_not_called()
