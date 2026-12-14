"""Source-bound unsent-package recovery, using one fictional provider ID."""
import asyncio
import base64
from copy import deepcopy
from io import BytesIO
import json
from types import SimpleNamespace
from unittest import IsolatedAsyncioTestCase, TestCase
from unittest.mock import AsyncMock, patch
from urllib.parse import parse_qs, urlsplit

from lib import native_package_recovery as recovery
from lib import native_package_delivery as delivery
from tests.test_native_package_delivery import NativeDeliveryFixture
from tests import test_signwell_delivery_adapter as adapter


class NativeRecoveryFixture(NativeDeliveryFixture):
    async def start(self, failure='rejected'):
        metadata = await self.review(); self.fx.failure = failure
        try: await self.handle(self.confirmation(metadata))
        except RuntimeError: pass
        return self.request()

    def request(self):
        journal = self.row['signwell_delivery_journal']
        return {'action': 'review_native_document_package_recovery', 'nativePackageRecoveryVersion': 1,
            'packageId': self.row['id'], 'expectedVersion': self.row['version'], 'agreementIds': [self.forms[0]['id']], 'disclosureIds': [],
            'expectedDocumentId': self.row['signwell_document_id'], 'expectedRequestFingerprint': journal['fingerprint']}

    def adapters(self):
        return {'read_rows': self.read, 'prepare': self.api._prepare_agent_document_package_signing,
            'signing_context': self.api._agent_document_package_signing_context, 'signing_available': True,
            'inspect': self.api._inspect_native_package_document, 'matches': self.api._tracked_signwell_fields_match}

    async def describe(self, data): return await recovery.describe(adapter.USER, data, **self.adapters())
    async def preview(self, data): return await recovery.preview(adapter.USER, data, **self.adapters())
    async def recover(self, data):
        return await recovery.send(adapter.USER, data, send_package=self.api._send_agent_document_package, **self.adapters())

    def preview_request(self, request, metadata):
        return {**request, 'action': 'preview_native_document_package_recovery', 'documentIndex': 0,
            'expectedSourceVersion': metadata['documents'][0]['sourceVersion'], 'confirmedRecoveryFingerprint': metadata['recoveryFingerprint']}

    def send_request(self, request, metadata):
        return {**request, 'action': 'recover_native_document_package', 'confirmed': True, 'viewedDocuments': [0],
            'confirmedRecipients': metadata['recipients'], 'confirmedRecoveryFingerprint': metadata['recoveryFingerprint']}


class NativePackageRecoveryTests(IsolatedAsyncioTestCase):
    def setUp(self):
        self.f = NativeRecoveryFixture(self).__enter__(); self.addCleanup(self.f.__exit__, None, None, None)

    async def test_fresh_review_and_original_pdf_resend_only_existing_document(self):
        f = self.f; request = await f.start(); creates, sends = f.fx.creates, f.fx.sends
        saved = await f.handle(f.lookup())
        self.assertEqual(saved['recoverySelection'], {'agreementIds': request['agreementIds'], 'disclosureIds': []})
        metadata = await f.describe(request); content, _, headers = await f.preview(f.preview_request(request, metadata))
        self.assertEqual(content, base64.b64decode(f.fx.payload['files'][0]['file_base64']))
        self.assertEqual(headers['X-HomeOfferFlow-Document-Id'], 'doc-1')
        self.assertEqual(headers['X-HomeOfferFlow-Recovery-Fingerprint'], metadata['recoveryFingerprint'])
        self.assertEqual((f.fx.creates, f.fx.sends), (creates, sends))
        f.fx.failure = None; result = await f.recover(f.send_request(request, metadata))
        self.assertTrue(result['deliveryConfirmed']); self.assertTrue(result['recovered']); self.assertFalse(result['providerRequestCreated'])
        self.assertEqual(result['documentId'], 'doc-1'); self.assertEqual((f.fx.creates, f.fx.sends), (1, 2))
        self.assertNotIn('package_sources', json.dumps(result)); f.fx.client.delete.assert_not_awaited()

    async def test_existing_journal_without_source_order_can_use_explicit_verified_selection(self):
        f = self.f; request = await f.start(); f.row['signwell_delivery_journal'].pop('package_sources')
        self.assertIsNone((await f.handle(f.lookup()))['recoverySelection'])
        metadata = await f.describe(request); f.fx.failure = None
        result = await f.recover(f.send_request(request, metadata)); self.assertEqual(result['documentId'], 'doc-1')
        self.assertEqual(f.fx.creates, 1)

    async def test_source_order_hint_cannot_be_changed_or_used_to_bypass_original_fingerprint(self):
        f = self.f; request = await f.start()
        with self.assertRaises(PermissionError): await f.describe({**request, 'agreementIds': ['dddddddd-dddd-4ddd-8ddd-dddddddddddd']})
        f.fx.payload['metadata']['document_content_fingerprints'] = ['b' * 64]
        with self.assertRaises(ValueError): await f.describe(request)
        self.assertEqual((f.fx.creates, f.fx.sends), (1, 1))

    async def test_stale_version_identity_and_unconfirmed_creation_cannot_recover(self):
        f = self.f; request = await f.start()
        for change, error in [({'expectedVersion': request['expectedVersion'] - 1}, PermissionError),
                ({'expectedDocumentId': 'different-id'}, PermissionError), ({'expectedRequestFingerprint': 'b' * 64}, PermissionError),
                ({'nativePackageRecoveryVersion': True}, ValueError), ({'extra': 'reject'}, ValueError)]:
            with self.subTest(change=change), self.assertRaises(error): await f.describe({**request, **change})
        f.row['signwell_document_id'] = None; f.row['signwell_delivery_journal'].update(phase='creating', document_id='')
        with self.assertRaises(PermissionError): await f.describe(request)
        self.assertEqual((f.fx.creates, f.fx.sends), (1, 1))

    async def test_already_sent_or_changed_provider_fields_or_signers_block_recovery(self):
        f = self.f; request = await f.start(); original = deepcopy(f.fx.documents['doc-1'])
        for mutate in [lambda row: row.update(status='sent'), lambda row: row.update(fields=[]),
                       lambda row: row['recipients'][0].update(email='different@example.test'),
                       lambda row: row.update(id='other-provider-id')]:
            f.fx.documents['doc-1'] = deepcopy(original); mutate(f.fx.documents['doc-1'])
            with self.subTest(mutate=mutate), self.assertRaises((PermissionError, RuntimeError)): await f.describe(request)
        self.assertEqual((f.fx.creates, f.fx.sends), (1, 1))

    async def test_review_attempt_changes_invalidate_old_pdf_and_send_receipts(self):
        f = self.f; request = await f.start(); metadata = await f.describe(request)
        f.row['signwell_delivery_journal']['attempt_id'] = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
        with self.assertRaises(PermissionError): await f.preview(f.preview_request(request, metadata))
        with self.assertRaises(PermissionError): await f.recover(f.send_request(request, metadata))
        self.assertEqual((f.fx.creates, f.fx.sends), (1, 1))

    async def test_all_pdf_indices_and_unchanged_signers_and_explicit_confirmation_are_required(self):
        f = self.f; request = await f.start(); metadata = await f.describe(request); body = f.send_request(request, metadata)
        for change, error in [({'confirmed': False}, ValueError), ({'viewedDocuments': []}, ValueError),
                ({'viewedDocuments': [True]}, ValueError), ({'viewedDocuments': [0, 0]}, ValueError),
                ({'confirmedRecipients': []}, PermissionError), ({'confirmedRecoveryFingerprint': 'b' * 64}, PermissionError)]:
            with self.subTest(change=change), self.assertRaises(error): await f.recover({**body, **change})
        self.assertEqual((f.fx.creates, f.fx.sends), (1, 1))

    async def test_deleted_or_replaced_provider_id_between_review_and_send_never_creates(self):
        f = self.f; request = await f.start(); metadata = await f.describe(request); original = f.api._send_agent_document_package
        async def remove(*args, **kwargs):
            f.row['signwell_document_id'] = None; return await original(*args, **kwargs)
        with patch.object(f.api, '_send_agent_document_package', side_effect=remove), self.assertRaises(PermissionError):
            await f.recover(f.send_request(request, metadata))
        self.assertEqual((f.fx.creates, f.fx.sends), (1, 1))

    async def test_recent_ambiguous_send_keeps_cooldown_and_requires_new_review_when_attempt_changes(self):
        f = self.f; request = await f.start('timeout_draft'); metadata = await f.describe(request)
        with self.assertRaises(RuntimeError): await f.recover(f.send_request(request, metadata))
        self.assertEqual((f.fx.creates, f.fx.sends), (1, 1))
        f.row['signwell_delivery_journal']['started_at'] -= f.api.signwell_delivery.RETRY_COOLDOWN_SECONDS + 1
        fresh = await f.describe(request); f.fx.failure = None
        with self.assertRaises(PermissionError): await f.recover(f.send_request(request, metadata))
        result = await f.recover(f.send_request(request, fresh)); self.assertEqual(result['documentId'], 'doc-1')
        self.assertEqual((f.fx.creates, f.fx.sends), (1, 2))

    async def test_two_concurrent_recovery_callers_send_the_original_request_only_once(self):
        f = self.f; request = await f.start(); metadata = await f.describe(request); f.fx.failure = None
        ready = asyncio.Event(); reads = asyncio.Event(); arrivals = 0; inspections = 0; in_core = False
        original_send = f.api._send_agent_document_package; original_get = f.fx.get; original_patch = f.persist
        async def send(*args, **kwargs):
            nonlocal arrivals, in_core
            arrivals += 1
            if arrivals == 2: ready.set()
            await ready.wait(); in_core = True; return await original_send(*args, **kwargs)
        async def inspect(url, **kwargs):
            nonlocal inspections
            # Freeze each HTTP response before either sender can proceed, so
            # both callers see Draft and must contend on the database claim.
            result = f.fx.response((await original_get(url, **kwargs)).json())
            if in_core:
                inspections += 1
                if inspections == 2: reads.set()
                await reads.wait()
            return result
        async def compare(url, **kwargs):
            query = parse_qs(urlsplit(url).query)
            if query.get('version') and query['version'] != ['eq.' + str(f.row['version'])]: return f.fx.response([])
            return await original_patch(url, **kwargs)
        f.fx.client.get.side_effect = inspect; f.fx.client.patch.side_effect = compare
        with patch.object(f.api, '_send_agent_document_package', side_effect=send):
            result = await asyncio.gather(f.recover(f.send_request(request, metadata)), f.recover(f.send_request(request, metadata)), return_exceptions=True)
        # Both callers may read back the same successful delivery; the provider
        # invocation count, not the count of confirmed receipts, proves safety.
        self.assertGreaterEqual(sum(isinstance(row, dict) and row['deliveryConfirmed'] for row in result), 1)
        for row in result:
            if isinstance(row, dict): self.assertEqual(row['documentId'], 'doc-1')
        self.assertEqual((f.fx.creates, f.fx.sends), (1, 2))


class NativePackageRecoveryRouteTests(TestCase):
    def test_actions_use_authenticated_owner_boundary_and_preview_stream_without_admin_gate(self):
        api = adapter.MODULE
        for action, method in [('review_native_document_package_recovery', 'describe'), ('preview_native_document_package_recovery', 'preview'), ('recover_native_document_package', 'send')]:
            body = json.dumps({'action': action}).encode(); handler = SimpleNamespace(path='/api/admin-dashboard',
                headers={'authorization': 'Bearer fictional', 'Content-Length': str(len(body))}, rfile=BytesIO(body))
            result = (b'%PDF-1.7', 'saved.pdf', {}) if method == 'preview' else {'nativePackageRecoveryVersion': 1}
            with self.subTest(action=action), patch.object(api, 'SUPABASE_URL', 'https://fictional.example'), \
                 patch.object(api, 'SUPABASE_SERVICE_ROLE_KEY', 'fictional'), patch.object(api, '_verified_user', AsyncMock(return_value=adapter.USER)), \
                 patch.object(api, '_is_platform_admin', AsyncMock(side_effect=AssertionError('admin gate'))), \
                 patch.object(recovery, method, AsyncMock(return_value=result)), patch.object(api, '_json') as respond, \
                 patch('lib.native_package_review.stream_pdf') as stream:
                api.handler.do_POST(handler)
                if method == 'preview': stream.assert_called_once_with(handler, *result); respond.assert_not_called()
                else: self.assertEqual(respond.call_args.args[1], 200)
