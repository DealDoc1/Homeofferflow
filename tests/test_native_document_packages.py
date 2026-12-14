import asyncio
from copy import deepcopy
import json
from io import BytesIO
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch
from urllib.parse import parse_qs, urlparse

import httpx
from lib import native_document_packages as native
from tests.test_custom_document_package_drafts import API, FakeResponse

OWNER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
REFERENCE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
PACKAGE = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
STAMP = '2026-12-09T20:00:00+00:00'


def payload():
    return {'action': 'create_native_document_package_draft', 'nativePackageDraftVersion': 1,
            'requestId': REFERENCE, 'transaction': 'buyer', 'documents': ['TXR-1507'],
            'nativeClientInfo': {'parties': [{'name': '  José 李  Buyer ', 'email': ' QA@EXAMPLE.TEST '}],
                                 'propertyAddress': ' 123 Example QA Lane '}}


class Store:
    def __init__(self):
        self.rows, self.posts, self.reads = [], [], []
        self.lost, self.no_insert, self.read_failure = False, False, False

    async def read(self, path):
        self.reads.append(path)
        if self.read_failure:
            raise RuntimeError('PRIVATE')
        query = parse_qs(urlparse('/' + path).query)
        assert query['agent_user_id'] == ['eq.' + OWNER]
        return deepcopy([row for row in self.rows if all(
            str(row.get(field)) == query[field][0][3:] for field in ('agent_user_id', 'client_request_id', 'id') if field in query)])

    def client(self, **_):
        store = self
        class Client:
            async def __aenter__(self): return self
            async def __aexit__(self, *args): pass
            async def post(self, url, **kwargs):
                assert url.endswith('/rest/v1/hof_custom_document_packages')
                record = deepcopy(kwargs['json']); store.posts.append(record)
                existing = [row for row in store.rows if row['agent_user_id'] == record['agent_user_id'] and row['client_request_id'] == record['client_request_id']]
                if existing: return FakeResponse(409, {})
                row = {**record, 'id': PACKAGE, 'version': 1, 'created_at': STAMP, 'updated_at': STAMP,
                       'signwell_document_id': None, 'sent_at': None}
                if not store.no_insert: store.rows.append(row)
                if store.lost: raise httpx.ReadTimeout('PRIVATE')
                return FakeResponse(201, [row])
            async def get(self, url, **kwargs): return FakeResponse(200, await store.read(urlparse(url).path.split('/rest/v1/')[1] + '?' + urlparse(url).query))
        return Client()


def update_payload():
    return {'action': 'update_native_document_package_draft', 'nativePackageDraftVersion': 1,
            'packageId': PACKAGE, 'expectedVersion': 1, 'nativeClientInfo': payload()['nativeClientInfo']}


class UpdateStore(Store):
    def __init__(self):
        super().__init__()
        self.patches, self.before_patch = [], None

    def client(self, **kwargs):
        base, store = super().client(**kwargs), self

        async def patch_row(url, **kwargs):
            store.patches.append((url, deepcopy(kwargs['json'])))
            if store.before_patch:
                store.before_patch()
            query = parse_qs(urlparse(url).query)
            assert query['agent_user_id'] == ['eq.' + OWNER]
            assert query['id'] == ['eq.' + PACKAGE]
            assert query['status'] == ['eq.draft']
            for field in ['signwell_document_id', 'sent_at', 'signwell_delivery_journal']:
                assert query[field] == ['is.null']
            rows = [row for row in store.rows if row['id'] == PACKAGE and row['agent_user_id'] == OWNER
                    and row['version'] == int(query['version'][0][3:]) and row['status'] == 'draft'
                    and all(row.get(field) is None for field in ['signwell_document_id', 'sent_at', 'signwell_delivery_journal'])]
            for row in rows:
                row.update(deepcopy(kwargs['json']))
            if store.lost:
                raise httpx.ReadTimeout('PRIVATE')
            return FakeResponse(200, deepcopy(rows))
        base.patch = patch_row
        return base


class NativePackageUpdateTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.store = UpdateStore()
        self.patches = [patch.object(API, 'SUPABASE_URL', 'https://supabase.example'),
                        patch.object(API, '_headers', return_value={}),
                        patch.object(API.httpx, 'AsyncClient', side_effect=self.store.client)]
        for p in self.patches:
            p.start(); self.addCleanup(p.stop)
        await native.create({'id': OWNER}, payload(), read_rows=self.store.read, save=API._save_agent_document_package_draft)
        self.store.posts.clear()

    async def update(self, data=None):
        return await native.update({'id': OWNER}, data or update_payload(), read_rows=self.store.read,
                                   save=API._save_agent_document_package_draft)

    async def test_actual_shared_update_keeps_identity_and_selection_and_normalizes_client_details(self):
        data = update_payload(); data['nativeClientInfo']['parties'][0]['name'] = ' New QA Buyer '
        result = await self.update(data)
        self.assertEqual(result['packageId'], PACKAGE); self.assertEqual(result['package']['requestId'], REFERENCE)
        self.assertEqual(result['package']['version'], 2); self.assertEqual(result['package']['clientInfo']['parties'][0]['name'], 'New QA Buyer')
        self.assertEqual(result['package']['documents'], ['TXR-1507']); self.assertEqual(len(self.store.patches), 1)
        self.assertFalse(self.store.posts); self.assertNotIn('client_request_id', self.store.patches[0][1])

    async def test_accepted_update_with_lost_reply_is_confirmed_and_retry_does_not_mutate_again(self):
        self.store.lost = True
        result = await self.update(); self.assertEqual(result['package']['version'], 2)
        result = await self.update(); self.assertEqual(result['package']['version'], 2)
        self.assertEqual(len(self.store.patches), 1); self.assertFalse(self.store.posts)

    async def test_sent_reserved_tracked_and_non_draft_packages_cannot_be_edited(self):
        original = deepcopy(self.store.rows[0])
        for change in [{'sent_at': STAMP}, {'signwell_document_id': 'fictional-provider'}, {'signwell_delivery_journal': {}},
                       *({'status': status} for status in ['ready_for_review', 'sent', 'signed', 'void', 'failed'])]:
            self.store.rows[0] = {**deepcopy(original), **change}
            with self.assertRaises(PermissionError): await self.update()
        self.assertFalse(self.store.patches)

    async def test_atomic_update_refuses_delivery_reservation_or_sent_race_after_read(self):
        for change in [{'signwell_delivery_journal': {}}, {'sent_at': STAMP}, {'signwell_document_id': 'fictional-provider'}]:
            self.store.rows[0].update({'signwell_delivery_journal': None, 'sent_at': None, 'signwell_document_id': None})
            self.store.before_patch = lambda: self.store.rows[0].update(change)
            with self.assertRaises(RuntimeError): await self.update()
            self.assertEqual(self.store.rows[0]['version'], 1)
        self.assertEqual(len(self.store.patches), 3)

    async def test_concurrent_version_change_is_not_overwritten_or_reported_as_success(self):
        def concurrent():
            self.store.rows[0]['version'] = 2
            self.store.rows[0]['client_info']['parties'][0]['name'] = 'Different QA Buyer'
        self.store.before_patch = concurrent
        with self.assertRaises(PermissionError): await self.update()
        self.assertEqual(self.store.rows[0]['client_info']['parties'][0]['name'], 'Different QA Buyer')
        self.assertEqual(len(self.store.patches), 1)

    async def test_post_acceptance_read_failure_is_unconfirmed_and_same_version_retry_recovers(self):
        save = API._save_agent_document_package_draft
        async def accept_then_fail_read(user, data):
            await save(user, data); self.store.read_failure = True
        with self.assertRaises(RuntimeError):
            await native.update({'id': OWNER}, update_payload(), read_rows=self.store.read, save=accept_then_fail_read)
        self.store.read_failure = False
        self.assertEqual((await self.update())['package']['version'], 2)
        self.assertEqual(len(self.store.patches), 1)

    async def test_tampered_stale_missing_cross_owner_and_invalid_inputs_never_write(self):
        for change in [{'requestId': REFERENCE}, {'transaction': 'seller'}, {'documents': ['IABS']}, {'userId': OWNER},
                       {'nativePackageDraftVersion': True}, {'expectedVersion': True}, {'expectedVersion': 0},
                       {'expectedVersion': 2147483647}, {'packageId': 'bad'},
                       {'nativeClientInfo': {'parties': [{'name': 'QA', 'email': 'invalid'}]}},
                       {'nativeClientInfo': {**payload()['nativeClientInfo'], 'profileDocuments': {}}}]:
            with self.assertRaises(ValueError): await self.update({**update_payload(), **change})
        self.store.rows[0]['agent_user_id'] = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
        with self.assertRaises(PermissionError): await self.update()
        self.store.rows.clear()
        with self.assertRaises(PermissionError): await self.update()
        self.assertFalse(self.store.patches); self.assertFalse(self.store.posts)

    async def test_legacy_owned_package_without_create_reference_can_be_updated(self):
        self.store.rows[0]['client_request_id'] = None
        result = await self.update(); self.assertIsNone(result['package']['requestId'])
        self.assertEqual(result['package']['version'], 2)

    async def test_iabs_proof_is_revalidated_by_shared_save_and_never_caller_supplied(self):
        info = self.store.rows[0]['client_info']
        self.store.rows[0]['document_codes'].append('IABS')
        info['profileDocuments'] = {'IABS': {'id': REFERENCE, 'updatedAt': STAMP}}
        fresh_id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
        with patch.object(API, '_agent_iabs_profile_record', AsyncMock(return_value={'id': fresh_id, 'updated_at': STAMP})) as profile:
            result = await self.update()
        profile.assert_awaited_once()
        self.assertEqual(result['package']['clientInfo']['profileDocuments']['IABS']['id'], fresh_id)
        self.assertNotIn('profileDocuments', update_payload()['nativeClientInfo'])


class NativePackageTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.store = Store()
        self.patches = [patch.object(API, 'SUPABASE_URL', 'https://supabase.example'),
                        patch.object(API, '_headers', return_value={}),
                        patch.object(API.httpx, 'AsyncClient', self.store.client)]
        for item in self.patches: item.start(); self.addCleanup(item.stop)

    async def create(self, data=None):
        return await native.create({'id': OWNER}, payload() if data is None else data,
                                   read_rows=self.store.read, save=API._save_agent_document_package_draft)

    async def test_actual_existing_save_helper_is_reused_then_confirmed_by_owned_readback(self):
        result = await self.create()
        self.assertEqual(result['nativePackageDraftVersion'], 1)
        self.assertEqual(result['requestId'], REFERENCE)
        self.assertEqual(result['package']['id'], PACKAGE)
        self.assertEqual(result['package']['ownerUserId'], OWNER)
        self.assertEqual(result['package']['clientInfo']['parties'], [{'name': 'José 李 Buyer', 'email': 'qa@example.test', 'role': 'buyer'}])
        self.assertEqual(len(self.store.posts), 1); self.assertEqual(len(self.store.reads), 2)
        self.assertFalse(result['package']['sent']); self.assertFalse(result['package']['deliveryTracked'])
        self.assertNotIn('signwell_document_id', json.dumps(result))
        self.assertEqual((await self.create())['package']['id'], PACKAGE); self.assertEqual(len(self.store.posts), 1)

    async def test_lost_write_reply_is_recovered_inline_without_another_insert(self):
        self.store.lost = True
        result = await self.create(); self.assertEqual(result['package']['id'], PACKAGE)
        self.assertEqual((await self.create())['package']['id'], PACKAGE); self.assertEqual(len(self.store.posts), 1)

    async def test_concurrent_same_reference_requests_converge_on_the_existing_unique_key(self):
        barrier = asyncio.Event(); initial = 0
        async def racing_read(path):
            nonlocal initial
            rows = await self.store.read(path)
            if not rows and initial < 2:
                initial += 1
                if initial == 2: barrier.set()
                await barrier.wait()
            return rows
        results = await asyncio.gather(*(native.create({'id': OWNER}, payload(), read_rows=racing_read,
                        save=API._save_agent_document_package_draft) for _ in range(2)))
        self.assertEqual([result['package']['id'] for result in results], [PACKAGE, PACKAGE])
        self.assertEqual(len(self.store.rows), 1)

    async def test_post_acceptance_parser_and_read_failures_are_not_reported_as_input_rejections(self):
        async def bad_reply(user, data):
            await API._save_agent_document_package_draft(user, data)
            raise ValueError('PRIVATE JSON')
        result = await native.create({'id': OWNER}, payload(), read_rows=self.store.read, save=bad_reply)
        self.assertEqual(result['package']['id'], PACKAGE); self.assertEqual(len(self.store.posts), 1)
        self.store.rows.clear(); self.store.posts.clear()
        read = AsyncMock(side_effect=[[], ValueError('PRIVATE JSON')])
        with self.assertRaisesRegex(RuntimeError, '^The saved package could not be confirmed.$'):
            await native.create({'id': OWNER}, payload(), read_rows=read, save=API._save_agent_document_package_draft)
        self.assertEqual(len(self.store.rows), 1)

    async def test_read_failure_or_bare_write_ack_cannot_create_false_confirmation(self):
        self.store.read_failure = True
        with self.assertRaises(RuntimeError): await self.create()
        self.assertFalse(self.store.posts)
        self.store.read_failure = False; self.store.no_insert = True
        with self.assertRaisesRegex(RuntimeError, 'unconfirmed'): await self.create()
        self.assertEqual(len(self.store.posts), 1)

    async def test_changed_payload_cannot_overwrite_or_repurpose_an_existing_reference(self):
        await self.create()
        changed = payload(); changed['nativeClientInfo']['parties'][0]['name'] = 'Different Fictional Buyer'
        with self.assertRaises(PermissionError): await self.create(changed)
        self.assertEqual(len(self.store.posts), 1)

    async def test_iabs_proof_is_server_owned_and_original_snapshot_survives_profile_changes(self):
        data = payload(); data['documents'].append('IABS')
        iabs = {'id': 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'updated_at': STAMP}
        with patch.object(API, '_agent_iabs_profile_record', AsyncMock(return_value=iabs)) as profile:
            first = await self.create(data); iabs['updated_at'] = '2030-01-01T00:00:00Z'
            second = await self.create(data)
        self.assertEqual(first, second); self.assertEqual(profile.await_count, 1)
        self.assertEqual(second['package']['clientInfo']['profileDocuments']['IABS']['updatedAt'], STAMP)

    async def test_shape_authority_version_and_references_fail_before_database_access(self):
        for change in [{'nativePackageDraftVersion': True}, {'nativePackageDraftVersion': 2}, {'requestId': 'bad'},
                       {'agent_user_id': OWNER}, {'clientInfo': {}}, {'packageId': PACKAGE}, {'version': 1}]:
            with self.subTest(change=change), self.assertRaises(ValueError): await self.create({**payload(), **change})
        with self.assertRaises(PermissionError):
            await native.create(None, payload(), read_rows=self.store.read, save=API._save_agent_document_package_draft)
        self.assertFalse(self.store.reads); self.assertFalse(self.store.posts)

    async def test_projection_rejects_mismatched_identity_and_malformed_or_private_data(self):
        await self.create(); row = self.store.rows[0]
        for key, value in [('agent_user_id', REFERENCE), ('client_request_id', OWNER), ('version', True),
                           ('status', 'PRIVATE'), ('created_at', 'PRIVATE'), ('sent_at', ''), ('id', 'invalid')]:
            changed = {**deepcopy(row), key: value}
            with self.subTest(key=key), self.assertRaisesRegex(RuntimeError, '^The saved package could not be confirmed.$'):
                native.project(changed, OWNER, request_id=REFERENCE)
        row['private'] = 'PRIVATE'; row['client_info']['storageUrl'] = 'PRIVATE'; row['signwell_document_id'] = 'PRIVATE'
        projected = native.project(row, OWNER, request_id=REFERENCE)
        self.assertNotIn('PRIVATE', json.dumps(projected)); self.assertTrue(projected['deliveryTracked'])
        with self.assertRaises(RuntimeError): await native.read({'id': OWNER}, read_rows=AsyncMock(return_value=[row, row]), request_id=REFERENCE)

    async def test_owned_id_read_can_reopen_legacy_web_package_without_a_create_reference(self):
        await self.create(); self.store.rows[0]['client_request_id'] = None
        result = await native.read({'id': OWNER}, read_rows=self.store.read, package_id=PACKAGE)
        self.assertEqual(result['id'], PACKAGE); self.assertIsNone(result['requestId'])
        self.assertEqual(len(self.store.posts), 1)

    async def test_pending_delivery_reservation_is_exposed_without_leaking_the_journal_or_claiming_a_provider_id(self):
        await self.create(); self.store.rows[0]['signwell_delivery_journal'] = {'phase': 'prepared', 'private': 'PRIVATE'}
        result = await native.read({'id': OWNER}, read_rows=self.store.read, request_id=REFERENCE)
        self.assertTrue(result['deliveryReserved']); self.assertFalse(result['deliveryTracked'])
        self.assertNotIn('PRIVATE', json.dumps(result)); self.assertNotIn('signwell_delivery_journal', result)


class NativePackageRouteTests(unittest.TestCase):
    def request(self, data, user=True):
        body = json.dumps(data).encode(); handler = SimpleNamespace(path='/api/admin-dashboard',
            headers={'Content-Length': str(len(body)), 'authorization': 'Bearer fictional'}, rfile=BytesIO(body))
        with patch.object(API, 'SUPABASE_URL', 'https://supabase.example'), patch.object(API, 'SUPABASE_SERVICE_ROLE_KEY', 'fixture'), \
             patch.object(API, '_verified_user', AsyncMock(return_value={'id': OWNER} if user else None)), \
             patch.object(API, '_get', AsyncMock(return_value=[])) as read, \
             patch.object(API, '_save_agent_document_package_draft', AsyncMock()) as save, \
             patch.object(API, '_json') as send:
            API.handler.do_POST(handler)
        return send.call_args.args[1:], read, save

    def test_capabilities_and_absent_attempt_are_read_only_and_anonymous_is_rejected(self):
        result, read, save = self.request({'action': 'native_document_package_capabilities', 'nativePackageDraftVersion': 1})
        self.assertEqual(result[0], 200); self.assertTrue(result[1]['createRequestRecovery']); read.assert_not_awaited(); save.assert_not_awaited()
        result, read, save = self.request({'action': 'get_native_document_package_attempt', 'nativePackageDraftVersion': 1, 'requestId': REFERENCE})
        self.assertEqual(result[0], 200); self.assertIsNone(result[1]['package']); self.assertIn('agent_user_id=eq.' + OWNER, read.call_args.args[0]); save.assert_not_awaited()
        result, read, save = self.request(payload(), user=False)
        self.assertEqual(result[0], 401); read.assert_not_awaited(); save.assert_not_awaited()

    def test_native_payload_cannot_be_accepted_by_legacy_save_or_override_authority(self):
        for data in [{**payload(), 'action': 'save_agent_document_package_draft'}, {**payload(), 'userId': OWNER}, {**payload(), 'nativePackageDraftVersion': 0}]:
            result, read, save = self.request(data)
            self.assertEqual(result[0], 400); read.assert_not_awaited(); save.assert_not_awaited()

    def test_update_route_rejects_invalid_inputs_anonymous_and_missing_owned_records_without_save(self):
        result, read, save = self.request(update_payload(), user=False)
        self.assertEqual(result[0], 401); read.assert_not_awaited(); save.assert_not_awaited()
        result, read, save = self.request({**update_payload(), 'requestId': REFERENCE})
        self.assertEqual(result[0], 400); read.assert_not_awaited(); save.assert_not_awaited()
        result, read, save = self.request(update_payload())
        self.assertEqual(result[0], 409); self.assertIn('id=eq.' + PACKAGE, read.call_args.args[0]); save.assert_not_awaited()

    def test_preparation_actions_are_read_only_authenticated_and_strictly_versioned(self):
        for action in ['get_native_document_package_preparation', 'validate_native_document_package_preparation']:
            data = {'action': action, 'nativePackageDraftVersion': 1, 'packageId': PACKAGE, 'expectedVersion': 1}
            if action.startswith('validate_'):
                data.update({'agreementIds': [REFERENCE], 'disclosureIds': []})
            result, read, save = self.request(data, user=False)
            self.assertEqual(result[0], 401); read.assert_not_awaited(); save.assert_not_awaited()
            result, read, save = self.request({**data, 'userId': OWNER})
            self.assertEqual(result[0], 400); read.assert_not_awaited(); save.assert_not_awaited()
            result, read, save = self.request(data)
            self.assertEqual(result[0], 409); self.assertIn('id=eq.' + PACKAGE, read.call_args.args[0]); save.assert_not_awaited()


if __name__ == '__main__': unittest.main()
