"""Package creation must be durably claimed before the first provider POST."""
import asyncio
from copy import deepcopy
from unittest import IsolatedAsyncioTestCase
from unittest.mock import AsyncMock, patch
from urllib.parse import parse_qs, urlsplit

import httpx
from tests import test_signwell_delivery_adapter as adapter


class PackageCreationReservationTests(IsolatedAsyncioTestCase):
    def setUp(self):
        self.fixture = adapter.DeliveryFixture(self, 'hof_custom_document_packages')
        self.fixture.row[self.fixture.field] = None
        self.api = adapter.MODULE
        self.fingerprint = self.api.signwell_delivery.request_fingerprint(self.fixture.payload, self.fixture.context)
        self.patches = [patch.object(self.api, 'TXR_SIGNING_ENABLED', True), patch.object(self.api, 'SIGNWELL_ENABLED', True),
            patch.object(self.api, 'SIGNWELL_API_KEY', 'fictional'),
            patch.object(self.api, '_prepare_agent_document_package_signing', AsyncMock(side_effect=self.prepare)),
            patch.object(self.api, '_agent_document_package_signing_context', return_value=self.fixture.context),
            patch.object(self.api, '_get', AsyncMock(side_effect=self.fixture.lookup)),
            patch.object(self.api.httpx, 'AsyncClient')]
        for item in self.patches: item.start()
        self.api.httpx.AsyncClient.return_value.__aenter__.return_value = self.fixture.client
        self.addCleanup(self.stop_patches)

    def stop_patches(self):
        for item in reversed(self.patches): item.stop()

    async def prepare(self, *args, **kwargs):
        return self.fixture.row['id'], deepcopy(self.fixture.row), [], deepcopy(self.fixture.payload)

    async def send(self):
        return await self.api._send_agent_document_package(adapter.USER, self.fixture.row['id'], [], self.fingerprint)

    async def test_lost_provider_create_response_keeps_one_reserved_attempt_and_no_invitation(self):
        original = self.fixture.post
        async def lose_create(url, **kwargs):
            result = await original(url, **kwargs)
            if url == 'https://www.signwell.com/api/v1/documents':
                raise httpx.ReadTimeout('fictional accepted create response lost')
            return result
        self.fixture.client.post.side_effect = lose_create
        for _ in range(2):
            with self.assertRaises((httpx.HTTPError, RuntimeError)): await self.send()
        self.assertEqual((self.fixture.creates, self.fixture.sends), (1, 0))
        self.assertEqual(self.fixture.row['signwell_delivery_journal']['phase'], 'creating')
        self.assertIsNone(self.fixture.row.get('signwell_document_id'))
        self.assertEqual(self.fixture.row['content_fingerprint'], self.fingerprint)

    async def test_success_claims_current_package_version_before_creating_private_document(self):
        original = self.fixture.post; initial_version = self.fixture.row['version']
        async def observe(url, **kwargs):
            if url == 'https://www.signwell.com/api/v1/documents':
                row = self.fixture.row
                self.assertEqual(row['version'], initial_version + 1)
                self.assertEqual(row['signwell_delivery_journal']['phase'], 'creating')
                self.assertEqual(row['content_fingerprint'], self.fingerprint)
                self.assertIsNone(row.get('signwell_document_id'))
                self.assertTrue(kwargs['json']['draft']); self.assertFalse(kwargs['json']['apply_signing_order'])
            return await original(url, **kwargs)
        self.fixture.client.post.side_effect = observe
        result = await self.send()
        self.assertEqual((self.fixture.creates, self.fixture.sends), (1, 1))
        self.assertEqual(result['status'], 'sent'); self.assertFalse(result['recovered'])
        self.assertEqual(self.fixture.row['signwell_document_id'], 'doc-1')
        self.assertIsNotNone(self.fixture.row['sent_at'])

    async def test_zero_row_or_lost_reservation_acknowledgement_never_calls_provider(self):
        original = self.fixture.persist
        async def lose_after_acceptance(url, **kwargs):
            await original(url, **kwargs)
            raise httpx.ReadTimeout('fictional database checkpoint acknowledgement lost')
        self.fixture.client.patch.side_effect = lose_after_acceptance
        with self.assertRaises(RuntimeError): await self.send()
        self.assertEqual(self.fixture.row['signwell_delivery_journal']['phase'], 'creating')
        with self.assertRaises(RuntimeError): await self.send()
        self.assertEqual((self.fixture.creates, self.fixture.sends), (0, 0))
        self.fixture.row['signwell_delivery_journal'] = None; self.fixture.reject_claim = True
        self.fixture.client.patch.side_effect = original
        with self.assertRaises(RuntimeError): await self.send()
        self.assertEqual((self.fixture.creates, self.fixture.sends), (0, 0))

    async def test_two_stale_callers_cannot_create_two_private_drafts(self):
        ready = asyncio.Event(); calls = 0; original_prepare = self.prepare
        async def stale(*args, **kwargs):
            nonlocal calls
            result = await original_prepare(); calls += 1
            if calls == 2: ready.set()
            await ready.wait(); return result
        self.api._prepare_agent_document_package_signing.side_effect = stale
        original = self.fixture.persist
        async def compare_and_set(url, **kwargs):
            expected = parse_qs(urlsplit(url).query).get('version')
            if expected and expected != ['eq.' + str(self.fixture.row['version'])]: return self.fixture.response([])
            return await original(url, **kwargs)
        self.fixture.client.patch.side_effect = compare_and_set
        results = await asyncio.gather(self.send(), self.send(), return_exceptions=True)
        self.assertEqual(sum(isinstance(row, dict) and row['status'] == 'sent' for row in results), 1)
        self.assertEqual((self.fixture.creates, self.fixture.sends), (1, 1))
        self.assertTrue(any(isinstance(row, RuntimeError) for row in results))

    async def test_existing_unsent_document_retry_reuses_id_without_reserving_creation_again(self):
        self.fixture.failure = 'rejected'
        with self.assertRaises(self.api.signwell_delivery.DeliveryUnsent): await self.send()
        self.fixture.failure = None
        result = await self.send()
        phases = [call.kwargs['json'].get('signwell_delivery_journal', {}).get('phase')
                  for call in self.fixture.client.patch.await_args_list]
        self.assertEqual(phases.count('creating'), 1)
        self.assertEqual((self.fixture.creates, self.fixture.sends), (1, 2))
        self.assertTrue(result['recovered']); self.assertEqual(result['status'], 'sent')

    async def test_lost_send_response_reconciles_same_id_and_never_sends_twice(self):
        self.fixture.failure = 'timeout_sent'
        result = await self.send()
        self.assertEqual(result['status'], 'sent')
        self.assertEqual((self.fixture.creates, self.fixture.sends), (1, 1))
        self.assertEqual(self.fixture.row['signwell_document_id'], 'doc-1')
