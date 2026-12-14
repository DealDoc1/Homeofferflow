"""Fictional package review: exact shared payload, no send or source mutation."""
import asyncio
import base64
from copy import deepcopy
from io import BytesIO
import json
from types import SimpleNamespace
from unittest import IsolatedAsyncioTestCase, TestCase
from unittest.mock import AsyncMock, patch

from pypdf import PdfWriter
from lib import native_package_review as review
from lib import signwell_delivery
from tests.test_native_package_preparation import package_row, form_row, FORM
from tests.test_native_document_packages import OWNER, PACKAGE, API, Store


def request():
    return {'action': 'review_native_document_package', 'nativePackageReviewVersion': 1,
            'packageId': PACKAGE, 'expectedVersion': 1, 'agreementIds': [FORM], 'disclosureIds': []}


def pdf(pages=2):
    writer = PdfWriter()
    for _ in range(pages): writer.add_blank_page(width=612, height=792)
    stream = BytesIO(); writer.write(stream); return stream.getvalue()


class NativePackageReviewTests(IsolatedAsyncioTestCase):
    def setUp(self):
        self.store = Store(); self.store.rows = [package_row()]
        self.raw = deepcopy(self.store.rows[0]); self.forms = [form_row()]
        self.bytes = pdf()
        self.payload = {'files': [{'name': 'HomeOfferFlow_TXR_1507.pdf', 'file_base64': base64.b64encode(self.bytes).decode()}],
            'fields': [[{'api_id': 'signature', 'page': 1, 'x': 100, 'y': 200}]],
            'recipients': [{'id': 'client', 'name': 'QA Buyer', 'email': 'qa@example.test', 'private': 'omit'}],
            'metadata': {'form_codes': ['TXR-1507'], 'document_content_fingerprints': ['a' * 64],
                         'information_document_codes': [], 'information_document_hashes': {}},
            'apply_signing_order': False}
        self.prepare = AsyncMock(side_effect=self.prepared)

    async def prepared(self, *args, **kwargs):
        return PACKAGE, self.raw, self.forms, self.payload

    async def run_review(self, data=None):
        return await review.review({'id': OWNER}, data or request(), read_rows=self.store.read,
            prepare=self.prepare, signing_context=API._agent_document_package_signing_context, signing_available=False)

    async def test_exact_shared_fingerprint_and_original_payload_are_preserved(self):
        original = deepcopy(self.payload)
        result = await self.run_review()
        expected = signwell_delivery.request_fingerprint(self.payload,
            API._agent_document_package_signing_context({'id': OWNER}, PACKAGE, self.raw, self.forms, self.payload))
        self.assertEqual(result['packageFingerprint'], expected)
        self.assertEqual(self.payload, original)
        document = result['documents'][0]
        self.assertEqual(document['documentCodes'], ['TXR-1507', 'TXR-1506'])
        self.assertEqual((document['pageCount'], document['byteLength'], document['fieldCount']), (2, len(self.bytes), 1))
        self.assertEqual(result['recipients'], [{'id': 'client', 'name': 'QA Buyer', 'email': 'qa@example.test'}])
        self.assertFalse(result['sent']); self.assertFalse(result['providerRequestCreated'])
        self.assertFalse(result['combinedSigningAvailable']); self.assertFalse(result['applySigningOrder'])
        self.prepare.assert_awaited_once_with({'id': OWNER}, PACKAGE, [FORM], disclosure_ids=[])
        self.assertEqual(len(self.store.reads), 2); self.assertEqual(self.store.posts, [])
        self.assertNotIn('file_base64', json.dumps(result)); self.assertNotIn('agreement_data', json.dumps(result))

    async def test_actual_shared_renderer_keeps_iabs_pages_and_signature_map(self):
        proof = {'id': 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'updatedAt': self.raw['updated_at']}
        for row in (self.raw, self.store.rows[0]):
            row['document_codes'] = ['TXR-1507', 'IABS']
            row['client_info']['profileDocuments'] = {'IABS': proof}
        self.forms[0]['agreement_data'] = {'signer_plan': 'clients_only'}
        recipient = {'id': 'client', 'name': 'QA Buyer', 'email': 'qa@example.test'}
        fields = [{'api_id': 'signature', 'type': 'signature', 'recipient_id': 'client', 'page': 2,
                   'x': 120, 'y': 300, 'width': 180, 'height': 24, 'required': True}]
        async def actual(user, package_id, ids, **kwargs):
            return await API._prepare_agent_document_package_signing(user, package_id, ids, **kwargs)
        self.prepare = AsyncMock(side_effect=actual)
        with patch.object(API, '_load_agent_document_package_agreements', AsyncMock(return_value=(PACKAGE, self.raw, self.forms))), \
             patch.object(API, '_standalone_signing_recipients', AsyncMock(return_value=[recipient])), \
             patch.object(API, '_render_owned_representation_agreement', AsyncMock(return_value=self.bytes)), \
             patch.object(API, '_txr_signwell_fields', return_value=[fields]), \
             patch.object(API, '_agent_iabs_profile_pdf', AsyncMock(return_value=(pdf(1), proof))):
            result = await self.run_review()
        self.assertEqual(result['documents'][0]['pageCount'], 3)
        self.assertEqual(result['documents'][0]['documentCodes'], ['TXR-1507', 'IABS'])
        self.assertEqual(result['documents'][0]['informationOnly'], ['IABS'])

    async def test_bad_dto_never_renders(self):
        for changed in ({'nativePackageReviewVersion': True}, {'expectedVersion': 0}, {'agreementIds': [FORM, FORM]},
                        {'agreementIds': []}, {'extra': 'reject'}, {'disclosureIds': [FORM, FORM]}):
            with self.subTest(changed=changed), self.assertRaises(ValueError): await self.run_review({**request(), **changed})
        self.prepare.assert_not_awaited()

    async def test_wrong_owner_or_version_and_existing_delivery_never_render(self):
        for change in ({'agent_user_id': FORM}, {'version': 2}, {'sent_at': self.raw['updated_at']},
                       {'signwell_delivery_journal': {}}, {'status': 'signed'}):
            self.store.rows = [{**package_row(), **change}]
            with self.subTest(change=change), self.assertRaises(PermissionError): await self.run_review()
        self.prepare.assert_not_awaited()

    async def test_stale_prepared_clients_status_or_source_order_rejected(self):
        original = deepcopy(self.raw)
        for field, value in [('client_info', {**self.raw['client_info'], 'propertyAddress': 'Changed'}), ('status', 'failed'), ('version', 2)]:
            self.raw = {**original, field: value}
            with self.subTest(field=field), self.assertRaises(PermissionError): await self.run_review()
        self.raw = original; self.forms[0]['id'] = PACKAGE
        with self.assertRaises(RuntimeError): await self.run_review()

    async def test_package_race_invalidates_review_after_render(self):
        for change in ({'version': 2}, {'client_info': {**self.raw['client_info'], 'propertyAddress': 'Changed'}},
                       {'signwell_delivery_journal': {}}, {'signwell_document_id': 'fictional'}):
            self.store.rows = [package_row()]
            async def race(*args, **kwargs):
                self.store.rows[0].update(change)
                return await self.prepared()
            self.prepare = AsyncMock(side_effect=race)
            with self.subTest(change=change), self.assertRaises(PermissionError): await self.run_review()

    async def test_malformed_pdf_content_identity_signers_or_order_fail_closed(self):
        original = deepcopy(self.payload)
        changes = [lambda p: p['metadata'].pop('document_content_fingerprints'),
                   lambda p: p['metadata'].update(document_content_fingerprints=['bad']),
                   lambda p: p['metadata'].update(information_document_hashes={'IABS': 'bad'}),
                   lambda p: p['files'][0].update(file_base64='not base64'),
                   lambda p: p['files'][0].update(name='../private.pdf'),
                   lambda p: p.update(fields=[]), lambda p: p.update(recipients=[]),
                   lambda p: p['recipients'].append(deepcopy(p['recipients'][0])),
                   lambda p: p.update(apply_signing_order=True)]
        for change in changes:
            self.payload = deepcopy(original); change(self.payload)
            with self.subTest(change=change), self.assertRaises((RuntimeError, PermissionError)): await self.run_review()


class NativePackageReviewRouteTests(TestCase):
    def request(self, failure=None, user=None):
        data = json.dumps(request()).encode()
        handler = SimpleNamespace(path='/api/admin-dashboard', headers={'authorization': 'Bearer fictional', 'Content-Length': str(len(data))}, rfile=BytesIO(data))
        with patch.object(API, 'SUPABASE_URL', 'https://fictional.example'), patch.object(API, 'SUPABASE_SERVICE_ROLE_KEY', 'fictional'), \
             patch.object(API, '_verified_user', AsyncMock(return_value=user)), patch.object(API, '_is_platform_admin', AsyncMock(side_effect=AssertionError('admin gate'))), \
             patch.object(review, 'review', AsyncMock(side_effect=failure, return_value={'nativePackageReviewVersion': 1, 'sent': False})), \
             patch.object(API, '_json') as respond:
            API.handler.do_POST(handler)
            return respond.call_args.args[1:]

    def test_route_authentication_and_sanitized_failures(self):
        self.assertEqual(self.request()[0], 401)
        self.assertEqual(self.request(user={'id': OWNER})[0], 200)
        for failure, status in [(ValueError('PRIVATE'), 400), (PermissionError('PRIVATE'), 409), (RuntimeError('PRIVATE'), 503)]:
            result = self.request(failure, {'id': OWNER})
            self.assertEqual(result[0], status); self.assertNotIn('PRIVATE', json.dumps(result))
