"""Owned listing packets retain their actual contents in custom requests."""
import asyncio
import base64
from copy import deepcopy
import hashlib
import os
from pathlib import Path
from io import BytesIO
from types import SimpleNamespace
from pypdf import PdfReader
import unittest
from unittest.mock import AsyncMock, patch

from lib import agent_document_package as rules
from tests.test_custom_document_package_drafts import API
from tests import test_listing_packet as listing_fixtures
from tests.test_listing_packet import pdf
from tests.test_txr_1101 import sample_answers, BROKER, ASSOCIATE
from tests.test_txr_1102 import sample as lease_answers
from tests.test_package_completion_controls import PACKAGE

FIRST = '11111111-1111-4111-8111-111111111111'
SECOND = '22222222-2222-4222-8222-222222222222'
USER = {'id': 'agent-1', 'email': 'qa-agent@example.test'}
PROFESSIONAL = {'brokerage': {'name': 'QA Office', 'contact_name': 'QA Broker', 'contact_email': 'qa-broker@example.test'},
                'profile': {'agent_name': 'QA Associate'}}


class CustomPackageListingAdapterTests(unittest.TestCase):
    def fixture(self, code='TXR-1101', iabs=False, broker=False):
        names = ['QA José Seller', 'QA Zoë Seller']
        answers = (sample_answers(client_names=names, foreign_person='no', addenda=['A'] if iabs else [])
                   if code == 'TXR-1101' else lease_answers(client_names=names, addenda=['A'] if iabs else [], built_before_1978='no'))
        answers['signer_plan'] = 'clients_and_broker' if broker else 'clients_and_associate'
        listing = {'id': FIRST, 'form_code': code, 'agent_user_id': USER['id'], 'brokerage_id': 'office',
                   'source_revision': 'qa-v1', 'status': 'draft', 'signwell_document_id': None,
                   'client_names': names, 'agreement_data': answers}
        notice = {**deepcopy(listing), 'id': SECOND, 'form_code': 'TXR-1506',
                  'agreement_data': {'signer_plan': 'consumers_and_broker' if broker else 'consumers_and_associate'}}
        package = {'id': PACKAGE, 'transaction_type': 'seller' if code == 'TXR-1101' else 'landlord',
                   'document_codes': [code, 'TXR-1506'] + (['IABS'] if iabs else []),
                   'client_info': {'parties': [{'name': name, 'email': f'qa-{i}@example.test'} for i, name in enumerate(names)],
                                   'profileDocuments': {'IABS': {'id': 'iabs-qa', 'updatedAt': 'qa-version'}}}}
        return package, [listing, notice]

    def prepare(self, code='TXR-1101', iabs=False, broker=False, *, mismatch=False, foreign_unanswered=False):
        package, rows = self.fixture(code, iabs, broker)
        if foreign_unanswered:
            rows[0]['agreement_data']['foreign_person'] = 'unanswered'
        primary_fields = [[{'api_id': f'listing_sign_{i}', 'type': 'signature', 'recipient_id': str(i),
                           'page': 10, 'x': 60, 'y': 100, 'width': 100, 'height': 20} for i in (1, 2)]]
        fixture = listing_fixtures.ListingPacketTests()
        packet = fixture.build(documents=[fixture.controlled_component()])
        info = pdf('QA informational IABS')
        iabs_hash = hashlib.sha256(info).hexdigest()
        manifest = deepcopy(packet.manifest)
        manifest['included'][0]['code'] = code
        manifest['pending'] = [{'code': 'B', 'label': 'QA separately prepared disclosure'}]
        manifest['included'][1]['remaining_actions'] = ['QA separate report delivery']
        if iabs:
            manifest['included'].append({'code': 'A', 'label': 'Information About Brokerage Services',
                                        'content_fingerprint': 'changed' if mismatch else iabs_hash})
        async def render(_user, agreement, **options):
            self.assertEqual(options['professional_context'], PROFESSIONAL)
            if agreement['form_code'] == code:
                options['fingerprint_context'].update(listing_packet_fields=packet.fields,
                    listing_packet=manifest, listing_packet_fingerprint=packet.content_fingerprint,
                    listing_packet_checkbox_groups=packet.checkbox_groups,
                    listing_packet_conditional_rules=packet.conditional_rules)
                return packet.pdf
            agreement['_hof_combined_signwell_fields'] = [[
                {**primary_fields[0][0], 'api_id': 'notice_sign', 'page': 1}]]
            return pdf('QA consumer notice')
        built = []
        builder = rules.build_multifile_envelope
        def build(*args, **kwargs):
            payload = builder(*args, **kwargs)
            built.append(payload)
            return payload
        with patch.object(rules, 'build_multifile_envelope', side_effect=build), \
             patch.object(API, '_get', AsyncMock(side_effect=[[package], rows])), \
             patch.object(API, '_representation_professional_context', AsyncMock(return_value=deepcopy(PROFESSIONAL))), \
             patch.object(API, '_render_owned_representation_agreement', side_effect=render) as renderer, \
             patch.object(API, '_txr_signwell_fields') as fallback, \
             patch.object(API, '_agent_iabs_profile_pdf', AsyncMock(return_value=(info, {}))) as iabs_loader:
            preview = asyncio.run(API._preview_agent_document_package_signing(USER, PACKAGE, [FIRST, SECOND]))
        self.assertEqual(built[0]['fields'][0], packet.fields[0])
        self.assertEqual(built[0]['checkbox_groups'], packet.checkbox_groups)
        self.assertEqual(built[0]['conditional_rules'], packet.conditional_rules)
        self.assertEqual(base64.b64decode(built[0]['files'][0]['file_base64']), packet.pdf)
        self.assertIn('completion_controls_sha256', built[0]['metadata'])
        fallback.assert_not_called()
        self.assertEqual(renderer.await_count, 2)
        self.assertEqual(iabs_loader.await_count, int(iabs))
        return preview, packet

    def test_sale_and_lease_packets_use_same_contacts_and_truthful_manifest_review(self):
        for code in ('TXR-1101', 'TXR-1102'):
            for broker in (False, True):
                with self.subTest(code=code, broker=broker):
                    preview, packet = self.prepare(code, broker=broker)
                    self.assertEqual(preview['documents'][0]['fieldCount'], len(packet.fields[0]))
                    review = preview['documents'][0]['listingPacket']
                    self.assertIn('QA separately prepared disclosure', review['pending'])
                    self.assertIn('QA separate report delivery', review['remainingActions'])
                    self.assertEqual(preview['recipients'][-1]['id'], 'broker' if broker else 'associate')
                    self.assertEqual(len(preview['recipients']), 3)
                    self.assertFalse(preview['providerRequestCreated'])
                    self.assertEqual(len(preview['packageFingerprint']), 64)

    def test_embedded_iabs_is_version_checked_and_included_once(self):
        for code in ('TXR-1101', 'TXR-1102'):
            with self.subTest(code=code):
                preview, _ = self.prepare(code, iabs=True)
                self.assertEqual(preview['informationDocuments'], ['IABS'])
                self.assertEqual(preview['documents'][0]['documentCodes'], [code, 'IABS'])
                with self.assertRaisesRegex(ValueError, 'IABS differs'):
                    self.prepare(code, iabs=True, mismatch=True)

    def test_foreign_person_answer_cannot_bypass_standalone_listing_gate(self):
        with self.assertRaisesRegex(ValueError, 'foreign-person'):
            self.prepare(foreign_unanswered=True)

    @unittest.skipUnless(os.environ.get('HOF_TXR1101_SOURCE') and os.environ.get('HOF_TXR1102_SOURCE'),
                         'Exact private listing sources are opt-in.')
    def test_actual_source_adapter_preserves_standalone_pages_and_fields_across_signer_branches(self):
        pins = {'TXR-1101': 'eeec91ef481059834262cf7f842afc045bf17c09b5be9e79fe2508112310b068',
                'TXR-1102': '30ae702ee94d71fc2aec5717f0d1b6d78b4fea53b5b418f7d74b39f658e44657'}
        for code in pins:
            source = Path(os.environ['HOF_' + code.replace('-', '') + '_SOURCE']).read_bytes()
            self.assertEqual(hashlib.sha256(source).hexdigest(), pins[code])
            for broker in (False, True):
                with self.subTest(code=code, broker=broker):
                    package, rows = self.fixture(code, broker=broker)
                    listing = rows[0]
                    if broker:
                        listing['client_names'] = [('QA José 李 ' + 'Long Seller Name ' * 5).strip()]
                        listing['agreement_data']['client_names'] = listing['client_names']
                        listing['agreement_data']['special_provisions'] = 'QA Büro 李 ' * 240
                        package['client_info']['parties'] = [{'name': listing['client_names'][0], 'email': 'qa-single@example.test'}]
                    listing['form_source_id'] = 'aaaaaaaa-1111-4111-8111-111111111111'
                    package['document_codes'] = [code]
                    profile = {'brokerage': {**BROKER, 'contact_name': 'QA Broker', 'contact_email': 'qa-broker@example.test'}, 'profile': ASSOCIATE}
                    async def get(query):
                        if query.startswith('hof_custom_document_packages?'): return [package]
                        if query.startswith('hof_standalone_agreements?'): return [listing]
                        if 'id=eq.' + listing['form_source_id'] in query:
                            return [{'id': listing['form_source_id'], 'source_revision': listing['source_revision'],
                                     'storage_bucket': 'brokerage-form-sources', 'storage_path': 'qa/listing.pdf'}]
                        return []
                    class Client:
                        async def __aenter__(self): return self
                        async def __aexit__(self, *_): return False
                        async def get(self, *_args, **_kwargs):
                            return SimpleNamespace(status_code=200, content=source)
                    with patch.object(API, '_get', side_effect=get), \
                         patch.object(API, '_representation_professional_context', AsyncMock(return_value=deepcopy(profile))), \
                         patch.object(API.httpx, 'AsyncClient', side_effect=lambda **_: Client()):
                        standalone_context = {}
                        standalone = asyncio.run(API._render_owned_representation_agreement(
                            USER, deepcopy(listing), for_signing=True, fingerprint_context=standalone_context))
                        result = asyncio.run(API._prepare_agent_document_package_signing(USER, PACKAGE, [FIRST]))
                    payload = result[3]
                    self.assertEqual(payload['fields'], standalone_context['listing_packet_fields'])
                    a = PdfReader(BytesIO(standalone))
                    b = PdfReader(BytesIO(base64.b64decode(payload['files'][0]['file_base64'])))
                    self.assertEqual(len(a.pages), len(b.pages))
                    for x, y in zip(a.pages, b.pages):
                        self.assertEqual(x.get_contents().get_data(), y.get_contents().get_data())
                    self.assertEqual(payload['recipients'][-1]['id'], 'broker' if broker else 'associate')
                    self.assertFalse(payload['apply_signing_order'])

    def test_listing_contents_must_match_package_and_cannot_mix_representation_agreements(self):
        package, rows = self.fixture(iabs=True)
        self.assertEqual(rules.prepared_document_codes(rows[0]), ['TXR-1101', 'IABS'])
        with self.assertRaises(ValueError):
            rules.validate_package_completeness(['TXR-1101'], rules.prepared_document_codes(rows[0]))
        for other in ('TXR-1507', 'TXR-1102', 'TXR-1508'):
            changed = deepcopy(rows[1]); changed['form_code'] = other
            with self.subTest(other=other), self.assertRaises(ValueError):
                rules.validate_draft_set([rows[0], changed], [FIRST, SECOND], sendable_form_codes=API.TXR_SIGNING_FORM_CODES)


if __name__ == '__main__':
    unittest.main()
