import copy
import json
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from lib import amendment_signing_qa as qa
from tests.test_operator_amendment_signing_qa import MODULE, USER, SCENARIO, DOC


def predecessor():
    receipt = {'qa_revision': qa.PREVIOUS_QA_REVISION, 'phase': 'created', 'test_mode': True,
               'document_id': qa.PREVIOUS_DOCUMENT_ID, 'reviewed_source_commit': qa.REVIEWED_SOURCE_COMMIT,
               'packet_sha256': qa.PREVIOUS_PACKET_SHA256, 'fields_sha256': qa.FIELDS_SHA256}
    run = {'id': qa.PREVIOUS_RUN_ID, 'scenario_id': qa.PREVIOUS_SCENARIO_ID,
           'release_name': qa.PREVIOUS_QA_REVISION, 'environment': 'production',
           'status': 'running', 'notes': json.dumps(receipt)}
    document = {'id': qa.PREVIOUS_DOCUMENT_ID, 'test_mode': True, 'status': 'Expired',
                'name': qa.PREVIOUS_DOCUMENT_PREFIX + qa.REVIEWED_SOURCE_COMMIT[:12],
                'apply_signing_order': False, 'recipients': list(qa.QA_RECIPIENTS),
                'metadata': {'qa_revision': qa.PREVIOUS_QA_REVISION, 'release_sha': qa.REVIEWED_SOURCE_COMMIT}}
    return run, document


class AmendmentExpiredIdentityTests(unittest.TestCase):
    def test_exact_fixed_expired_matrix_matches_without_mutation(self):
        run, document = predecessor()
        before = copy.deepcopy((run, document))
        self.assertTrue(qa.expired_predecessor_matches(run, document))
        self.assertEqual((run, document), before)

    def test_active_completed_and_ambiguous_states_are_not_replacement_authority(self):
        run, document = predecessor()
        for status in ['sent', 'draft', 'created', 'pending', 'completed', 'cancelled', 'declined', None, True]:
            with self.subTest(status=status):
                self.assertFalse(qa.expired_predecessor_matches(run, {**document, 'status': status}))
        for document in [None, [], 'PRIVATE_RESPONSE']:
            self.assertFalse(qa.expired_predecessor_matches(run, document))

    def test_recorded_identity_checksums_and_unreviewed_state_are_required(self):
        run, document = predecessor()
        for key in ['id', 'scenario_id', 'release_name', 'environment', 'status']:
            self.assertFalse(qa.expired_predecessor_matches({**run, key: 'other'}, document), key)
        for notes in ['Historical notes', '{}', '[]', 'null', None]:
            self.assertFalse(qa.expired_predecessor_matches({**run, 'notes': notes}, document))
        receipt = json.loads(run['notes'])
        for key, value in [('qa_revision', 'other'), ('phase', 'unconfirmed'), ('test_mode', 'true'),
            ('document_id', 'other'), ('reviewed_source_commit', 'other'), ('packet_sha256', 'other'),
            ('fields_sha256', 'other'), ('visual_review', 'passed'), ('visual_review', 'failed'),
            ('visual_review', 'unknown'), ('visual_review', True)]:
            self.assertFalse(qa.expired_predecessor_matches(
                {**run, 'notes': json.dumps({**receipt, key: value})}, document), key)

    def test_live_or_foreign_provider_identity_cannot_replace_the_fixed_test(self):
        run, document = predecessor()
        for key, value in [('id', 'other'), ('name', 'Client agreement'), ('test_mode', False),
            ('test_mode', 'true'), ('apply_signing_order', True), ('metadata', {}),
            ('metadata', {'qa_revision': qa.PREVIOUS_QA_REVISION, 'release_sha': 'other'}),
            ('recipients', []), ('recipients', [qa.QA_RECIPIENTS[0]] * 2), ('recipients', [None, {}])]:
            self.assertFalse(qa.expired_predecessor_matches(run, {**document, key: value}), key)
        for key in document:
            changed = dict(document); del changed[key]
            self.assertFalse(qa.expired_predecessor_matches(run, changed), key)


class AmendmentExpiredGateTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.run, self.document = predecessor()
        self.client = AsyncMock(); self.client.__aenter__.return_value = self.client
        self.client.get.return_value = SimpleNamespace(status_code=200, json=lambda: self.document)
        for p in [patch.object(MODULE, '_get', AsyncMock(return_value=[self.run])),
                  patch.object(MODULE, '_patch', AsyncMock()),
                  patch.object(MODULE.httpx, 'AsyncClient', return_value=self.client)]:
            p.start(); self.addCleanup(p.stop)

    async def test_gate_reads_only_fixed_run_and_document_without_redirect_or_writes(self):
        await MODULE._verify_expired_amendment_predecessor()
        self.assertIn('id=eq.' + qa.PREVIOUS_RUN_ID, MODULE._get.await_args.args[0])
        self.assertEqual(self.client.get.await_args.args[0],
                         'https://www.signwell.com/api/v1/documents/' + qa.PREVIOUS_DOCUMENT_ID)
        self.assertFalse(self.client.get.await_args.kwargs['follow_redirects'])
        self.client.post.assert_not_called(); MODULE._patch.assert_not_called()

    async def test_missing_or_duplicate_ledger_record_blocks_provider_access(self):
        for runs in [[], [self.run, self.run]]:
            MODULE._get.return_value = runs
            with self.assertRaisesRegex(ValueError, 'Nothing was sent'):
                await MODULE._verify_expired_amendment_predecessor()
        self.client.get.assert_not_called()

    async def test_provider_errors_are_sanitized_and_never_write(self):
        for response in [SimpleNamespace(status_code=503), SimpleNamespace(status_code=302),
                         SimpleNamespace(status_code=200, json=lambda: [])]:
            self.client.get.return_value = response
            with self.assertRaisesRegex(ValueError, 'Nothing was sent'):
                await MODULE._verify_expired_amendment_predecessor()
        self.client.get.side_effect = RuntimeError('PRIVATE_KEY PRIVATE_PATH')
        with self.assertRaises(ValueError) as caught:
            await MODULE._verify_expired_amendment_predecessor()
        self.assertNotIn('PRIVATE', str(caught.exception))
        self.client.post.assert_not_called(); MODULE._patch.assert_not_called()

    async def test_active_test_blocks_new_send_before_source_access_or_reservation(self):
        self.document['status'] = 'Sent'
        MODULE._get.side_effect = [SCENARIO, [], [self.run]]
        with patch.object(MODULE, '_is_platform_admin', AsyncMock(return_value=True)), \
             patch.object(MODULE, 'SIGNWELL_ENABLED', True), \
             patch.object(MODULE, 'SIGNWELL_API_KEY', 'PRIVATE_KEY'), \
             patch.object(qa, 'build_packet') as build:
            with self.assertRaisesRegex(ValueError, 'Nothing was sent'):
                await MODULE._amendment_signing_qa(USER, send=True)
            build.assert_not_called()
        self.assertEqual(self.client.get.await_count, 1)
        self.client.post.assert_not_called(); MODULE._patch.assert_not_called()

    async def test_verified_expiry_reserves_only_the_new_revision(self):
        source = {'source_revision': '05-04-2026', 'source_sha256': qa.SOURCE_SHA256,
                  'storage_bucket': 'PRIVATE_BUCKET', 'storage_path': 'PRIVATE_PATH'}
        MODULE._get.side_effect = [SCENARIO, [], [self.run], [source]]
        self.client.get.side_effect = [
            SimpleNamespace(status_code=200, json=lambda: self.document),
            SimpleNamespace(status_code=200, content=b'%PDF source')]
        self.client.post.side_effect = [
            SimpleNamespace(status_code=201, json=lambda: [{'id': 'new-reservation'}]),
            SimpleNamespace(status_code=201, json=lambda: {'id': DOC, 'test_mode': True, 'status': 'Sent'})]
        before = copy.deepcopy(self.run)
        with patch.object(MODULE, '_is_platform_admin', AsyncMock(return_value=True)), \
             patch.object(MODULE, 'SIGNWELL_ENABLED', True), \
             patch.object(MODULE, 'SIGNWELL_API_KEY', 'PRIVATE_KEY'), \
             patch.object(qa, 'build_packet', return_value=(b'%PDF synthetic', [[]], [])), \
             patch.object(qa, 'build_payload', return_value={
                 'test_mode': True, 'name': qa.DOCUMENT_PREFIX + 'ee90d4d627b6'}):
            result = await MODULE._amendment_signing_qa(USER, send=True)
        self.assertEqual(result['run_id'], 'new-reservation'); self.assertEqual(result['phase'], 'created')
        self.assertEqual(self.client.post.await_args_list[0].kwargs['json']['release_name'], qa.QA_REVISION)
        self.assertEqual(self.client.post.await_count, 2)
        self.assertTrue(all(call.args[1] == 'id=eq.new-reservation' for call in MODULE._patch.await_args_list))
        self.assertEqual(self.run, before)
