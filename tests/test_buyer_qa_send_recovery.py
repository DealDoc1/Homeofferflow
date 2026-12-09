from copy import deepcopy
import json
import os
from pathlib import Path
import unittest
from unittest.mock import AsyncMock, patch

from lib import buyer_qa_send_recovery as recovery
from tests.test_operator_purchase_signing_qa import MODULE, USER, response


def retained_run():
    # Preserved November 27 receipt; the failed send is never erased.
    notes = {'qa_revision': 'ordinary-buyer-notice-iabs-omit-empty-groups-2026-11-27-v1',
        'phase': 'unconfirmed', 'test_mode': True,
        'reviewed_source_commit': '0e1e390bbd328980023ed983b9d7fc6052c8da01',
        'render_revision': 'txr1507-v3-txr1506-composed-2026-11-04',
        'packet_sha256': '92a27bf2e5f7b3c4448a7e92e8b42faf48430a5787951b9a25c9dddca8c00faa',
        'fields_sha256': '0e651327b843808129a0900dde4f58ea92ba8e61021f35c340d7dd9d07c1a958',
        'cases': [{'case': 'ordinary-buyer-notice-iabs', 'source_pages': list(range(1, 10)),
                   'output_pages': list(range(1, 10)), 'field_count': 15}],
        'layout_sha256': '82092c5ca574ff4a10d7fdd42e6d815a5ace9b16ac2c57f3505d84059c6cfdfd',
        'completion_controls_sha256': '18dfccc60f66acf6e73f186552ac5f6dda3a7fc450c81c6b722c44be54af1816',
        'document_id': 'fdaf5aae-6ddd-48af-a76d-d1dc0e2d4136', 'provider_status': 'created',
        'controls_verified': True, 'http_status': 422}
    return {'id': recovery.RUN_ID, 'release_name': recovery.REVISION, 'notes': json.dumps(notes)}


class RecoveryBoundaryTests(unittest.IsolatedAsyncioTestCase):
    async def test_every_original_receipt_property_is_required_before_source_or_provider_access(self):
        original = retained_run()
        for key in json.loads(original['notes']):
            run = deepcopy(original)
            value = json.loads(run['notes']); value[key] = None; run['notes'] = json.dumps(value)
            build, client, checkpoint = AsyncMock(), AsyncMock(), AsyncMock()
            with self.subTest(key=key), self.assertRaises(ValueError):
                await recovery.recover(run, build=build, client=client, api_key='PRIVATE', checkpoint=checkpoint, send=True)
            build.assert_not_awaited(); client.get.assert_not_awaited(); client.post.assert_not_awaited()
            checkpoint.assert_not_awaited()
        for key in ['id', 'release_name']:
            with self.subTest(key=key), self.assertRaises(ValueError):
                recovery.retained_receipt({**original, key: 'wrong'})
        value = json.loads(original['notes']); value['test_mode'] = 1
        with self.assertRaises(ValueError):
            recovery.retained_receipt({**original, 'notes': json.dumps(value)})

    async def test_reserved_recovery_never_reads_sources_or_resends(self):
        run = retained_run(); value = json.loads(run['notes']); value['send_recovery'] = {'phase': 'send_started'}
        run['notes'] = json.dumps(value)
        build, client, checkpoint = AsyncMock(), AsyncMock(), AsyncMock()
        result = await recovery.recover(run, build=build, client=client, api_key='PRIVATE', checkpoint=checkpoint, send=True)
        self.assertEqual(result['phase'], 'reserved')
        build.assert_not_awaited(); client.get.assert_not_awaited(); client.post.assert_not_awaited()

    async def test_owner_and_admin_checks_precede_run_or_source_access(self):
        for user, admin in [(None, True), ({**USER, 'email': 'other@example.test'}, True), (USER, False)]:
            with patch.object(MODULE, '_is_platform_admin', AsyncMock(return_value=admin)), \
                 patch.object(MODULE, '_get', AsyncMock()) as get:
                with self.assertRaises(PermissionError):
                    await MODULE._buyer_package_signing_qa(user, recover=True, send=True)
                get.assert_not_awaited()

    def test_route_is_fixed_admin_only_and_ui_requires_ready_check(self):
        code = Path('api/admin-dashboard.py').read_text()
        start = code.index('if data.get("action") in {"recover_retained_buyer_signing_test"')
        self.assertLess(code.index('if not asyncio.run(_is_platform_admin(user)):', code.index('def do_POST')), start)
        self.assertIn('if set(data) != {"action"}', code[start:start + 500])
        page = Path('index.html').read_text()
        self.assertIn('id="adminBuyerRecoverySigningTestSend"', page)
        self.assertIn("scope === 'buyer-recovery' ? 'ready' : 'not_started'", page)

    async def test_adapter_uses_exact_notes_compare_and_set_without_new_run(self):
        run = retained_run()
        async def exercise(row, **kwargs):
            self.assertEqual(row, run)
            await kwargs['checkpoint']('old & = notes', 'new')
            return {'phase': 'ready'}
        with patch.object(MODULE, '_is_platform_admin', AsyncMock(return_value=True)), \
             patch.object(MODULE, '_get', AsyncMock(return_value=[run])) as get, \
             patch.object(MODULE, '_patch', AsyncMock()) as checkpoint, \
             patch.object(MODULE, '_purchase_signing_qa', AsyncMock()) as create, \
             patch.object(MODULE, 'SIGNWELL_ENABLED', True), \
             patch.object(MODULE, 'SIGNWELL_API_KEY', 'PRIVATE'), \
             patch.object(recovery, 'recover', AsyncMock(side_effect=exercise)):
            await MODULE._buyer_package_signing_qa(USER, recover=True)
            self.assertEqual(get.await_count, 1)
            checkpoint.assert_awaited_once_with('hof_qa_runs',
                'id=eq.' + recovery.RUN_ID + '&notes=eq.old%20%26%20%3D%20notes',
                {'notes': 'new'}, expected_id=recovery.RUN_ID)
            create.assert_not_awaited()


@unittest.skipUnless(os.environ.get('HOF_BUYER_QA_SOURCE_DIR'), 'Approved source opt-in required')
class ActualRetainedBuyerRecoveryTests(unittest.IsolatedAsyncioTestCase):
    @classmethod
    def setUpClass(cls):
        sources = recovery.qa.load_sources(Path(os.environ['HOF_BUYER_QA_SOURCE_DIR']), recovery.qa.IABS_SHA256)
        cls.built = recovery.qa.build_packet(sources)
        cls.payload = recovery.recovery_payload(cls.built[0], cls.built[1])

    def setUp(self):
        self.run = retained_run()
        self.build = AsyncMock(return_value=self.built)
        self.client = AsyncMock()
        self.document = {**deepcopy(self.payload), 'id': recovery.DOCUMENT_ID, 'status': 'draft'}
        self.client.get.return_value = response(200, self.document)
        self.client.post.return_value = response(201, {'id': recovery.DOCUMENT_ID, 'status': 'sent', 'test_mode': True})
        self.stored = self.run['notes']
        async def checkpoint(old, new):
            if self.stored != old:
                raise RuntimeError('CAS lost')
            self.stored = new
        self.checkpoint = AsyncMock(side_effect=checkpoint)

    async def call(self, send=True):
        return await recovery.recover(self.run, build=self.build, client=self.client,
            api_key='PRIVATE_KEY', checkpoint=self.checkpoint, send=send)

    async def test_read_only_check_validates_without_claim_or_send(self):
        result = await self.call(False)
        self.assertEqual(result['phase'], 'ready')
        self.checkpoint.assert_not_awaited(); self.client.post.assert_not_awaited()

    async def test_read_only_mismatch_reports_fixed_checks_without_relaxing_draft_guard(self):
        self.client.get.return_value = response(200, {**self.document, 'status': 'created'})
        result = await self.call(False)
        self.assertEqual(result['phase'], 'unconfirmed')
        self.assertEqual(result['verification']['draft_status'], False)
        self.assertTrue(all(v for k, v in result['verification'].items() if k != 'draft_status'))
        self.assertIn('draft status', result['message'])
        self.assertIn('Send remains disabled', result['message'])
        self.checkpoint.assert_not_awaited(); self.client.post.assert_not_awaited()
        with self.assertRaises(ValueError):
            await self.call(True)
        self.checkpoint.assert_not_awaited(); self.client.post.assert_not_awaited()

    async def test_diagnostics_never_echo_provider_values_or_treat_failures_as_ready(self):
        variants = [None, {}, {**self.document, 'name': 'PRIVATE_LINK PRIVATE_KEY'},
            {**self.document, 'metadata': {'private': 'PRIVATE_KEY'}},
            {**self.document, 'status': 'PRIVATE_KEY'},
            {**self.document, 'fields': []}, {**self.document, 'recipients': []}]
        for document in variants:
            with self.subTest(document_type=type(document).__name__):
                self.client.get.return_value = response(200, document)
                result = await self.call(False)
                self.assertEqual(result['phase'], 'unconfirmed')
                self.assertTrue(all(type(v) is bool for v in result['verification'].values()))
                self.assertNotIn('PRIVATE', json.dumps(result))
        self.checkpoint.assert_not_awaited(); self.client.post.assert_not_awaited()

    async def test_same_draft_send_preserves_receipt_and_explicit_nonbillable_parallel_transport(self):
        original = json.loads(self.run['notes'])
        result = await self.call()
        self.assertEqual(result['phase'], 'sent')
        self.assertEqual(self.client.get.await_count, 2)
        self.client.post.assert_awaited_once()
        args = self.client.post.await_args
        self.assertEqual(args.args[0], 'https://www.signwell.com/api/v1/documents/' + recovery.DOCUMENT_ID + '/send')
        self.assertIs(args.kwargs['json']['test_mode'], True)
        self.assertIs(args.kwargs['json']['apply_signing_order'], False)
        self.assertIs(args.kwargs['json']['reminders'], False)
        self.assertEqual(args.kwargs['headers']['X-TestMode-Enabled'], 'true')
        self.assertFalse(args.kwargs['follow_redirects'])
        for key in ['fields', 'recipients', 'files', 'checkbox_groups', 'message']:
            self.assertNotIn(key, args.kwargs['json'])
        final = json.loads(self.stored)
        self.assertEqual({k: v for k, v in final.items() if k != 'send_recovery'}, original)
        self.assertEqual(final['send_recovery']['phase'], 'sent')
        self.run['notes'] = self.stored
        self.assertEqual((await self.call())['phase'], 'reserved')
        self.assertEqual(self.client.post.await_count, 1)

    async def test_changed_draft_never_claims_or_sends(self):
        variants = [{**self.document, key: value} for key, value in [('id', 'wrong'), ('test_mode', False),
            ('status', 'created'), ('status', 'sent'), ('name', 'wrong'), ('metadata', {}),
            ('apply_signing_order', True), ('checkbox_groups', [{'unexpected': True}])]]
        changed = deepcopy(self.document); changed['fields'][0][0]['x'] += 1; variants.append(changed)
        changed = deepcopy(self.document); changed['fields'][0][0]['required'] = False; variants.append(changed)
        changed = deepcopy(self.document); changed['recipients'][0]['email'] = 'other@example.test'; variants.append(changed)
        for value in variants:
            self.client.get.return_value = response(200, value)
            with self.subTest(value=list(value)), self.assertRaises(ValueError): await self.call()
        self.checkpoint.assert_not_awaited(); self.client.post.assert_not_awaited()

    async def test_cas_loser_does_not_send(self):
        self.stored = 'another process won'
        with self.assertRaises(RuntimeError): await self.call()
        self.client.post.assert_not_awaited()

    async def test_state_change_after_claim_never_sends_or_releases_reservation(self):
        self.client.get.side_effect = [response(200, self.document), response(200, {**self.document, 'status': 'sent'})]
        result = await self.call()
        self.assertEqual(result['phase'], 'unconfirmed')
        self.client.post.assert_not_awaited()
        self.assertEqual(json.loads(self.stored)['send_recovery']['phase'], 'draft_changed')

    async def test_timeout_and_bad_response_remain_reserved_without_private_diagnostics(self):
        self.client.post.side_effect = RuntimeError('PRIVATE_KEY PRIVATE_LINK')
        result = await self.call()
        self.assertEqual(result['phase'], 'unconfirmed')
        self.assertNotIn('PRIVATE_KEY', self.stored + str(result))
        self.run['notes'] = self.stored
        await self.call(); self.client.post.assert_awaited_once()

    async def test_final_checkpoint_failure_does_not_claim_success_or_resend(self):
        self.checkpoint.side_effect = [None, RuntimeError('PRIVATE')]
        result = await self.call()
        self.assertEqual(result['phase'], 'unconfirmed')
        self.client.post.assert_awaited_once()


if __name__ == '__main__': unittest.main()


class ProviderStatusCompatibilityTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.payload = {'metadata': {'qa_revision': recovery.REVISION}, 'fields': [], 'recipients': [],
                        'conditional_rules': [], 'name': recovery.NAME, 'test_mode': True,
                        'apply_signing_order': False}
        self.document = {**deepcopy(self.payload), 'id': recovery.DOCUMENT_ID, 'status': 'Draft'}
        # Hold geometry/completion evidence constant to isolate lifecycle spelling;
        # the existing actual-source matrix separately exercises those field maps.
        for name in ['document_matches_signing_request', 'required_flags_match', 'controls_match']:
            p = patch.object(recovery, name, return_value=True)
            p.start(); self.addCleanup(p.stop)

    def test_draft_case_and_surrounding_whitespace_are_equivalent(self):
        for status in ['draft', 'Draft', 'DRAFT', '  Draft\n']:
            with self.subTest(status=status):
                document = {**self.document, 'status': status}
                self.assertTrue(recovery.verified_draft(document, self.payload))
                self.assertEqual(recovery.provider_state(document)['status'], 'draft')

    def test_other_states_and_non_strings_cannot_become_draft(self):
        for status in ['Created', 'Sent', 'Shared', 'Viewed', 'Pending', 'In_progress',
                       'Completed', 'Expired', 'Cancelled', 'Declined', 'Error',
                       'draft-private', 'https://example.test/PRIVATE', None, True, [], {}]:
            with self.subTest(status=status):
                self.assertFalse(recovery.verified_draft({**self.document, 'status': status}, self.payload))
        self.assertEqual(recovery.provider_state({'status': 'PRIVATE_VALUE', 'draft': 1}),
                         {'status': 'unknown', 'draft': None})

    def test_casing_does_not_bypass_any_other_readiness_check(self):
        for change in [{'id':'other'}, {'test_mode':1}, {'name':'other'},
                       {'apply_signing_order':True}, {'metadata':{}}]:
            with self.subTest(change=change):
                self.assertFalse(recovery.verified_draft({**self.document, **change}, self.payload))
        for name in ['document_matches_signing_request', 'required_flags_match', 'controls_match']:
            with self.subTest(name=name), patch.object(recovery, name, return_value=False):
                self.assertFalse(recovery.verified_draft(self.document, self.payload))

    async def call_recovery(self, documents, *, send=False, sent_status='Sent', sent_override=None):
        client = AsyncMock(); client.get.side_effect = [response(200, d) for d in documents]
        client.post.return_value = response(201, {'id': recovery.DOCUMENT_ID, 'test_mode': True, 'status': sent_status, **(sent_override or {})})
        checkpoint = AsyncMock()
        with patch.object(recovery, 'recovery_payload', return_value=self.payload), \
             patch.object(recovery, 'send_options', return_value={'draft':False,'test_mode':True}):
            result = await recovery.recover(retained_run(), build=AsyncMock(return_value=(b'fixture',[],None)),
                client=client, api_key='PRIVATE', checkpoint=checkpoint, send=send)
        return result, client, checkpoint

    async def test_title_case_draft_read_is_ready_without_claim_or_send(self):
        result, client, checkpoint = await self.call_recovery([self.document])
        self.assertEqual(result['phase'], 'ready')
        client.post.assert_not_awaited(); checkpoint.assert_not_awaited()

    async def test_created_remains_unconfirmed_and_read_only(self):
        result, client, checkpoint = await self.call_recovery([{**self.document, 'status':'Created'}])
        self.assertEqual(result['phase'], 'unconfirmed')
        self.assertEqual(result['providerState']['status'], 'created')
        client.post.assert_not_awaited(); checkpoint.assert_not_awaited()

    async def test_state_change_after_claim_prevents_send(self):
        result, client, checkpoint = await self.call_recovery([self.document,{**self.document,'status':'Sent'}],send=True)
        self.assertEqual(result['phase'],'unconfirmed')
        client.post.assert_not_awaited()
        self.assertEqual(checkpoint.await_count,2)
        self.assertEqual(json.loads(checkpoint.call_args.args[1])['send_recovery']['phase'],'draft_changed')

    async def test_title_case_send_is_recognized_without_loosening_response_identity(self):
        for status in ['Sent','Viewed','Pending','In_Progress','Completed']:
            with self.subTest(status=status):
                result, client, checkpoint = await self.call_recovery([self.document,self.document],send=True,sent_status=status)
                self.assertEqual(result['phase'],'sent'); client.post.assert_awaited_once()
                self.assertEqual(checkpoint.await_count,2)
        for status in ['Created','Draft','PRIVATE_VALUE']:
            with self.subTest(status=status):
                result, client, checkpoint = await self.call_recovery([self.document,self.document],send=True,sent_status=status)
                self.assertEqual(result['phase'],'unconfirmed'); client.post.assert_awaited_once()


    async def test_title_case_send_still_rejects_foreign_identity_or_non_test_response(self):
        for override in [{'id':'other-document'}, {'test_mode':False}, {'test_mode':1}]:
            with self.subTest(override=override):
                result, client, checkpoint = await self.call_recovery([self.document,self.document],
                    send=True,sent_override=override)
                self.assertEqual(result['phase'],'unconfirmed')
                client.post.assert_awaited_once()
