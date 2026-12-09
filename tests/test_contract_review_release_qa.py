import asyncio
from copy import deepcopy
from io import BytesIO
import json
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch
from pypdf import PdfWriter
from lib import contract_ai_review as review
from lib import contract_review_release_qa as qa
from lib import buyer_qa_send_recovery as recovery
from tests.test_operator_purchase_signing_qa import MODULE, USER

KEY = 'AIza' + 'x' * 35
OWNER = {**USER, 'email': qa.OWNER_EMAIL}


def pdf():
    writer = PdfWriter()
    for _ in range(12): writer.add_blank_page(width=612, height=792)
    body = BytesIO(); writer.write(body); return body.getvalue()


def reviewed():
    return {'form': 'texas_resale', 'pageCount': 12, 'checks': [
        {'key': key, 'label': label, 'status': 'not_visible', 'page': None,
         'note': 'Fictional test observation; inspect the original page.'}
        for key, label in review.CHECK_LABELS.items()]}


class FixedReviewTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.row = None
        self.render = Mock(return_value=pdf())
        self.count = AsyncMock(return_value=4500)
        self.generate = AsyncMock(return_value=reviewed())
        self.claims = []
        async def claim(receipt):
            if self.row: return False
            self.claims.append(deepcopy(receipt))
            self.row = {'id': qa.RUN_ID, 'executed_by': OWNER['id'], 'release_name': qa.REVISION, 'notes': json.dumps(receipt)}
            return True
        async def finish(receipt): self.row['notes'] = json.dumps(receipt)
        self.claim = AsyncMock(side_effect=claim)
        self.finish = AsyncMock(side_effect=finish)
        self.read = AsyncMock(side_effect=lambda: deepcopy(self.row))
        self.payload = {'expectedKeyFingerprint': qa.key_configuration(KEY)['keyFingerprint'], 'confirmFictionalPaidTest': True}

    async def call(self, user=OWNER, payload=None):
        return await qa.run_once(user, KEY, self.payload if payload is None else payload,
            read_run=self.read, render=self.render, count_tokens=self.count,
            claim=self.claim, generate=self.generate, finish=self.finish)

    async def test_one_generation_is_claimed_and_survives_replay(self):
        result = await self.call()
        self.assertEqual(result['phase'], 'review_ready')
        self.assertEqual(len(result['review']['checks']), 6)
        self.assertLess(result['maximumEstimatedCostUsd'], .05)
        self.assertTrue(result['manualReviewRequired'])
        self.assertEqual(self.claims[0]['phase'], 'started')
        self.assertEqual(await self.call(), result)
        self.generate.assert_awaited_once(); self.count.assert_awaited_once()
        self.assertNotIn(KEY, json.dumps(result) + self.row['notes'])

    async def test_owner_key_confirmation_and_fixed_request_precede_access(self):
        for user, payload in [({**OWNER, 'email': 'other@example.test'}, self.payload),
             (OWNER, {**self.payload, 'expectedKeyFingerprint': '0'*64}),
             (OWNER, {**self.payload, 'confirmFictionalPaidTest': 1}),
             (OWNER, {**self.payload, 'pdf': 'customer'}),
             (OWNER, {**self.payload, 'model': 'expensive-model'})]:
            with self.subTest(payload=payload), self.assertRaises((ValueError, PermissionError)):
                await self.call(user, payload)
        self.read.assert_not_awaited(); self.count.assert_not_awaited(); self.generate.assert_not_awaited()

    async def test_token_budget_and_packet_change_stop_before_claim(self):
        for tokens in [None, 0, True, qa.MAX_INPUT_TOKENS + 1]:
            self.count.return_value = tokens
            with self.subTest(tokens=tokens), self.assertRaises(ValueError): await self.call()
        self.claim.assert_not_awaited(); self.generate.assert_not_awaited()
        self.render.return_value = b'%PDF-invalid'
        with self.assertRaises(ValueError): await self.call()
        self.claim.assert_not_awaited()

    async def test_uncertain_claim_or_storage_never_replays_generation(self):
        self.claim.side_effect = None; self.claim.return_value = False
        self.assertEqual((await self.call())['phase'], 'reserved')
        self.generate.assert_not_awaited()
        self.setUp(); self.finish.side_effect = RuntimeError('PRIVATE KEY')
        self.assertEqual((await self.call())['phase'], 'unconfirmed')
        self.assertEqual((await self.call())['phase'], 'started')
        self.generate.assert_awaited_once()

    async def test_failed_generation_is_retained_and_sanitized(self):
        self.generate.side_effect = RuntimeError(KEY + ' PRIVATE RESPONSE')
        result = await self.call(); self.assertEqual(result['phase'], 'unconfirmed')
        self.assertNotIn('PRIVATE', json.dumps(result)); self.assertNotIn(KEY, self.row['notes'])
        self.assertEqual((await self.call())['phase'], 'unconfirmed')
        self.generate.assert_awaited_once()

    async def test_concurrent_checks_cannot_generate_twice(self):
        async def no_row(): await asyncio.sleep(0); return None
        self.read.side_effect = no_row
        results = await asyncio.gather(self.call(), self.call())
        self.assertEqual(sorted(r['phase'] for r in results), ['reserved', 'review_ready'])
        self.generate.assert_awaited_once()

    async def test_foreign_or_changed_receipt_blocks_all_new_work(self):
        self.row = {'id': qa.RUN_ID, 'executed_by': 'another-owner', 'release_name': qa.REVISION, 'notes': '{}'}
        with self.assertRaises(ValueError): await self.call()
        self.render.assert_not_called(); self.generate.assert_not_awaited()


class ContractAndRouteTests(unittest.IsolatedAsyncioTestCase):
    def test_count_and_generate_use_the_same_review_request(self):
        packet = pdf()
        raw = {'form': 'texas_resale', 'checks': [{'key': k, 'status': 'not_visible', 'page': 0, 'note': 'Not visible.'} for k in review.CHECK_LABELS]}
        response = SimpleNamespace(raise_for_status=lambda: None, json=lambda: {'candidates': [{'finishReason': 'STOP', 'content': {'parts': [{'text': json.dumps(raw)}]}}]})
        with patch.object(review.httpx, 'post', return_value=response) as post:
            review.review_pdf(packet, 12, api_key=KEY)
        expected = qa.count_request(packet)['generateContentRequest'].copy(); expected.pop('model')
        self.assertEqual(post.call_args.kwargs['json'], expected)
        self.assertNotIn('tools', expected)
        self.assertEqual(expected['generationConfig']['maxOutputTokens'], 1600)

    def test_configuration_and_provider_states_never_return_credentials_or_raw_provider_values(self):
        for key in ['', ' bad key ', None, 'private key with spaces', 'https://example.test/key']: self.assertIsNone(qa.key_configuration(key)['keyFingerprint'])
        self.assertTrue(qa.key_configuration('QA.' + 'x' * 40)['configured'])
        value = qa.key_configuration(KEY); self.assertEqual(len(value['keyFingerprint']), 64); self.assertNotIn(KEY, json.dumps(value))
        for status in ['created', 'draft', 'completed']:
            self.assertEqual(recovery.provider_state({'status': status, 'draft': True, 'secret': KEY}), {'status': status, 'draft': True})
        self.assertEqual(recovery.provider_state({'status': KEY, 'draft': 1}), {'status': 'unknown', 'draft': None})

    async def test_owner_and_admin_checks_precede_any_key_or_database_access(self):
        for user, admin in [(None, True), ({**OWNER, 'email': 'other@example.test'}, True), (OWNER, False)]:
            with self.subTest(user=user), patch.object(MODULE, '_is_platform_admin', AsyncMock(return_value=admin)), patch.object(MODULE, '_get', AsyncMock()) as get:
                with self.assertRaises(PermissionError): await MODULE._contract_review_release_qa(user, {})
                get.assert_not_awaited()

    async def test_configuration_check_reads_only_the_fixed_receipt_without_rendering_or_transport(self):
        with patch.object(MODULE, '_is_platform_admin', AsyncMock(return_value=True)), patch.object(MODULE, '_get', AsyncMock(return_value=[])) as get, patch.object(MODULE, '_render_contract_review_qa_packet') as render, patch.object(MODULE.httpx, 'AsyncClient') as client, patch.dict(MODULE.os.environ, {'GEMINI_API_KEY': KEY}):
            result = await MODULE._contract_review_release_qa(OWNER, {})
        self.assertEqual(result['receipt']['phase'], 'not_started'); self.assertTrue(result['configuration']['configured'])
        self.assertIn(qa.RUN_ID, get.call_args.args[0]); render.assert_not_called(); client.assert_not_called()


class OperatorTransportTests(unittest.IsolatedAsyncioTestCase):
    async def execute(self, *, claim_status=201, claim_error=False, finish_error=False, token_count=4500, grounding=False):
        client = AsyncMock()
        client.__aenter__.return_value = client
        async def post(url, **kwargs):
            if url.endswith(':countTokens'):
                return SimpleNamespace(status_code=200, json=lambda: {'totalTokens': token_count})
            self.assertTrue(url.endswith('/rest/v1/hof_qa_runs'))
            if claim_error: raise RuntimeError('PRIVATE TRANSPORT')
            row = kwargs['json']
            return SimpleNamespace(status_code=claim_status, json=lambda: [row])
        client.post.side_effect = post
        payload = {'expectedKeyFingerprint': qa.key_configuration(KEY)['keyFingerprint'], 'confirmFictionalPaidTest': True}
        with patch.object(MODULE, '_is_platform_admin', AsyncMock(return_value=True)), \
             patch.object(MODULE, '_get', AsyncMock(side_effect=[[], [{'id': 'fictional-scenario'}]])), \
             patch.object(MODULE, '_patch', AsyncMock(side_effect=RuntimeError('PRIVATE STORAGE') if finish_error else None)) as save, \
             patch.object(MODULE, '_render_contract_review_qa_packet', return_value=pdf()), \
             patch.object(MODULE.httpx, 'AsyncClient', return_value=client), \
             patch.object(review, 'review_pdf', return_value=reviewed()) as generate, \
             patch.dict(MODULE.os.environ, {'GEMINI_API_KEY': KEY}):
            result = await MODULE._contract_review_release_qa(OWNER, payload, run=True, grounding=grounding)
        return result, client, generate, save

    async def test_transport_confirms_claim_before_generation_and_updates_only_its_receipt(self):
        result, client, generate, save = await self.execute()
        self.assertEqual(result['phase'], 'review_ready')
        generate.assert_called_once()
        self.assertEqual(client.post.await_count, 2)
        self.assertIn(':countTokens', client.post.call_args_list[0].args[0])
        query = save.call_args.args[1]
        self.assertIn('id=eq.' + qa.RUN_ID, query)
        self.assertIn('executed_by=eq.' + OWNER['id'], query)
        self.assertIn('&notes=eq.', query)
        self.assertEqual(save.call_args.kwargs['expected_id'], qa.RUN_ID)
        self.assertNotIn(KEY, json.dumps(result))

    async def test_v2_transport_claims_and_finishes_only_its_new_fixed_record(self):
        result, client, generate, save = await self.execute(grounding=True)
        self.assertEqual(result['revision'], qa.GROUNDING_REVISION)
        claimed = client.post.call_args_list[1].kwargs['json']
        self.assertEqual(claimed['id'], qa.GROUNDING_RUN_ID)
        self.assertEqual(claimed['release_name'], qa.GROUNDING_REVISION)
        self.assertEqual(save.call_args.kwargs['expected_id'], qa.GROUNDING_RUN_ID)
        self.assertNotIn(qa.RUN_ID, save.call_args.args[1])
        generate.assert_called_once()

    async def test_conflicting_or_uncertain_claim_stops_generation(self):
        for options in [{'claim_status':409}, {'claim_status':500}, {'claim_error':True}]:
            with self.subTest(options=options):
                result, _, generate, save = await self.execute(**options)
                self.assertEqual(result['phase'], 'reserved')
                generate.assert_not_called(); save.assert_not_awaited()

    async def test_storage_failure_is_uncertain_after_exactly_one_generation(self):
        result, _, generate, _ = await self.execute(finish_error=True)
        self.assertEqual(result['phase'], 'unconfirmed')
        generate.assert_called_once()
        self.assertNotIn('PRIVATE', json.dumps(result))

    async def test_over_budget_count_stops_before_reservation_and_generation(self):
        with self.assertRaises(ValueError): await self.execute(token_count=qa.MAX_INPUT_TOKENS+1)

    def test_fixed_production_renderer_remains_fictional_and_twelve_pages(self):
        from tests.test_controlled_launch import configure_local_forms
        from pypdf import PdfReader
        configure_local_forms()
        packet = MODULE._render_contract_review_qa_packet()
        self.assertEqual(review.pdf_page_count(packet), 12)
        text = '\n'.join(page.extract_text() for page in PdfReader(BytesIO(packet)).pages)
        self.assertIn('FICTIONAL NONBINDING SOFTWARE TEST ONLY', text)
        self.assertIn('June 30 31', text)
