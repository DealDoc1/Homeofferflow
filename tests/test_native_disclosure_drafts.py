"""Native disclosure handler, shared validator and fictional REST transport."""
from contextlib import ExitStack
from copy import deepcopy
from io import BytesIO
import json
import unittest
import subprocess
from pathlib import Path
from unittest.mock import AsyncMock, patch
import httpx
from lib import native_disclosure_drafts as native
from tests.test_seller_review_revision_binding import API
from tests.test_txr1101_api import matches

OWNER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
SOURCE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
WATER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
REQUEST = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
USER = {'id': OWNER}
ID = native.draft_id(OWNER, REQUEST)
REAL = httpx.AsyncClient


def payload(water=False):
    return {'action': 'create_native_disclosure_draft', 'nativeDisclosureDraftVersion': 1,
            'requestId': REQUEST, 'expectedSourceRevision': 'qa-main', 'expectedWaterSourceRevision': 'qa-water' if water else None,
            'intake': {'formCode': 'TREC-55-1', 'disclosureSourceId': SOURCE, 'waterSourceId': WATER if water else None,
                       'listingWorkspaceId': None, 'propertyAddress': '2 Fictional QA Road', 'sellerNames': ['José QA 李'],
                       'buyerNames': [], 'responseData': {'range': 'Y', 'notes': 'Entered QA facts'},
                       'waterRightsData': {'well_ownership': 'other', 'well_description': 'QA well'} if water else {}}}


class Store:
    def __init__(self):
        self.rows = {}; self.posts = 0; self.calls = []; self.mode = None; self.source_enabled = True
        self.sources = [{'id': SOURCE, 'brokerage_id': 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'form_code': 'TREC-55-1',
                         'source_revision': 'qa-main', 'status': 'approved', 'authorization_attested': True},
                        {'id': WATER, 'brokerage_id': 'ffffffff-ffff-4fff-8fff-ffffffffffff', 'form_code': 'TREC-61-0',
                         'source_revision': 'qa-water', 'status': 'approved', 'authorization_attested': True}]
    def handle(self, request):
        table = request.url.path.split('/')[-1]; self.calls.append((request.method, str(request.url)))
        if request.method == 'GET':
            if table == 'hof_brokerage_form_sources': rows = self.sources if self.source_enabled else []
            elif table == 'hof_seller_disclosure_drafts': rows = list(self.rows.values())
            elif table == 'hof_listing_workspaces': rows = []
            else: raise AssertionError(table)
            return httpx.Response(200, json=[row for row in rows if matches(row, dict(request.url.params))])
        if request.method == 'PATCH':
            assert table == 'hof_seller_disclosure_drafts'
            record = json.loads(request.content)
            row = self.rows.get(request.url.params['id'][3:])
            if self.mode == 'stale_patch': row['updated_at'] = '2026-12-09T21:00:00Z'
            if self.mode == 'reserved_patch': row['response_data']['_hof_signature_delivery'] = {'state': 'reserved'}
            params = dict(request.url.params)
            assert params.pop('response_data->_hof_signature_delivery') == 'is.null'
            if '_hof_signature_delivery' in row['response_data'] or not matches(row, params):
                return httpx.Response(200, json=[])
            row.update(record)
            if self.mode == 'lost_patch': raise httpx.ReadTimeout('PRIVATE lost edit reply')
            return httpx.Response(200, json=[row])
        assert request.method == 'POST' and table == 'hof_seller_disclosure_drafts', (request.method, table)
        self.posts += 1; record = json.loads(request.content)
        if record['id'] in self.rows: return httpx.Response(409, json={'code': '23505'})
        if self.mode == 'not_saved': return httpx.Response(503, text='PRIVATE')
        self.rows[record['id']] = {**record, 'updated_at': '2026-12-09T20:00:00Z', 'signwell_document_id': None}
        if self.mode == 'lost': raise httpx.ReadTimeout('PRIVATE')
        if self.mode == 'wrong_owner': self.rows[record['id']]['agent_user_id'] = WATER
        if self.mode == 'bad_row': self.rows[record['id']]['updated_at'] = 'bad'
        if self.mode == 'race': return httpx.Response(409, json={'code': '23505'})
        return httpx.Response(201, content=b'not-json-private')  # never trust the insert body


class NativeDisclosureDraftTests(unittest.TestCase):
    def setUp(self):
        self.store = Store(); self.stack = ExitStack(); self.addCleanup(self.stack.close)
        self.stack.enter_context(patch.object(API, 'SUPABASE_URL', 'https://fixture.supabase.test'))
        self.stack.enter_context(patch.object(API, 'SUPABASE_SERVICE_ROLE_KEY', 'fictional'))
        self.stack.enter_context(patch.object(API, '_verified_user', AsyncMock(return_value=USER)))
        transport = httpx.MockTransport(lambda req: self.store.handle(req))
        self.stack.enter_context(patch.object(API.httpx, 'AsyncClient', side_effect=lambda *a, **kw: REAL(*a, transport=transport, **kw)))
    def call(self, data):
        h = API.handler.__new__(API.handler); h.path = '/api/admin-dashboard'; raw = json.dumps(data).encode()
        h.headers = {'authorization': 'Bearer fictional', 'Content-Length': str(len(raw))}; h.rfile = BytesIO(raw); out = []
        with patch.object(API, '_json', side_effect=lambda _, code, result: out.append((code, result))): h.do_POST()
        self.assertEqual(len(out), 1, out); return out[0]
    def read(self, reference=ID):
        return self.call({'action': 'get_native_disclosure_draft', 'nativeDisclosureDraftVersion': 1, 'draftId': reference})
    def test_shared_sources_validator_owned_save_read_and_replay_without_duplicate(self):
        for water in [False, True]:
            self.store = Store(); status, result = self.call(payload(water)); self.assertEqual(status, 201, result)
            draft = result['draft']; self.assertEqual(draft['id'], ID); self.assertTrue(draft['editable']); self.assertFalse(result['workflowActivated'])
            self.assertEqual(draft['intake'], payload(water)['intake']); self.assertEqual(self.read(), (200, result))
            self.assertEqual(self.call(payload(water)), (201, result)); self.assertEqual(self.store.posts, 1)
            self.assertNotIn('brokerage_id', json.dumps(result)); self.assertTrue(all('signwell.com' not in url for _, url in self.store.calls))
    def test_lost_and_racing_insert_response_recover_same_id_by_owned_read_only(self):
        for mode in ['lost', 'race', None]:
            self.store = Store(); self.store.mode = mode
            status, result = self.call(payload()); self.assertEqual(status, 201, (mode, result)); self.assertEqual(self.store.posts, 1)
            self.assertEqual(result['draft']['id'], ID)
    def test_unconfirmed_or_foreign_reply_never_claims_success_or_reposts(self):
        for mode in ['not_saved', 'wrong_owner', 'bad_row']:
            self.store = Store(); self.store.mode = mode
            status, result = self.call(payload()); self.assertEqual(status, 503, (mode, result)); self.assertEqual(self.store.posts, 1)
            self.assertNotIn('PRIVATE', json.dumps(result))
    def test_changed_create_payload_and_later_website_edits_conflict_without_overwrite(self):
        self.call(payload()); original = deepcopy(self.store.rows[ID]); changed = payload(); changed['intake']['responseData']['notes'] = 'Different facts'
        self.assertEqual(self.call(changed)[0], 409); self.assertEqual(self.store.rows[ID], original)
        self.store.rows[ID]['response_data']['notes'] = 'Later website edit'
        self.assertEqual(self.call(payload())[0], 409); self.assertEqual(self.store.posts, 1)
        self.assertEqual(self.read()[1]['draft']['intake']['responseData']['notes'], 'Later website edit')
    def test_strict_envelope_sources_shared_unknown_keys_and_explanation_limits(self):
        cases = []
        for change in [{'nativeDisclosureDraftVersion': True}, {'requestId': 'bad'}, {'expectedSourceRevision': 'stale'},
                       {'expectedWaterSourceRevision': 'unexpected'}, {'sellerReviewAttested': True}, {'agent_user_id': OWNER}]:
            cases.append({**payload(), **change})
        for change in [{'formCode': 'TXR-1507'}, {'sellerNames': [42]}, {'waterSourceId': 'bad'},
                       {'responseData': {'_hof_signature_delivery': {}}}, {'responseData': {'invented': 'Y'}},
                       {'responseData': {'notes': 'x'*3001}}, {'responseData': {'range': {'private': 'object'}}}]:
            cases.append({**payload(), 'intake': {**payload()['intake'], **change}})
        for data in cases:
            status, result = self.call(data); self.assertEqual(status, 400, (data, result))
        self.assertEqual(self.store.posts, 0)
    def test_invalid_water_revision_and_owned_listing_are_checked_before_insert(self):
        data = payload(True); data['expectedWaterSourceRevision'] = 'old'
        self.assertEqual(self.call(data)[0], 400)
        data = payload(); data['intake']['listingWorkspaceId'] = WATER
        self.assertEqual(self.call(data)[0], 403); self.assertEqual(self.store.posts, 0)
    def test_read_recovery_works_when_source_retires_and_other_owners_never_receive_row(self):
        self.call(payload()); self.store.source_enabled = False
        self.assertEqual(self.read()[0], 200); self.assertEqual(self.call(payload())[0], 400)
        with patch.object(API, '_verified_user', AsyncMock(return_value={'id': WATER})):
            self.assertIsNone(self.read()[1]['draft'])
        self.assertEqual(native.draft_id(WATER, REQUEST) == ID, False)
    def test_reserved_and_sent_drafts_are_read_only_and_private_journals_stripped(self):
        self.call(payload()); row = self.store.rows[ID]
        for change in [{'response_data': {'range': 'Y', '_hof_signature_delivery': {'PRIVATE': 'private link'}}},
                       {'signwell_document_id': 'private-document'}, {'status': 'ready_for_review'}, {'status': 'sent'}, {'status': 'signed'}, {'status': 'void'}]:
            original = deepcopy(row); row.update(change)
            code, result = self.read(); self.assertEqual(code, 200, result); self.assertFalse(result['draft']['editable'])
            self.assertNotIn('private', json.dumps(result)); row.clear(); row.update(original)
    def test_actual_handler_response_projects_through_native_sdk(self):
        for water in [False, True]:
            self.store = Store(); code, result = self.call(payload(water)); self.assertEqual(code, 201)
            run = subprocess.run(['node', 'tests/native_disclosure_contract.runtime.mjs'],
                input=json.dumps({'result': result, 'owner': OWNER, 'requestId': REQUEST, 'intake': payload(water)['intake']}),
                text=True, capture_output=True, cwd=Path(__file__).resolve().parents[1])
            self.assertEqual(run.returncode, 0, run.stderr)

    def test_unauthenticated_call_cannot_read_or_write(self):
        with patch.object(API, '_verified_user', AsyncMock(return_value=None)):
            self.assertEqual(self.call(payload())[0], 401)
        self.assertEqual(self.store.calls, [])


class NativeDisclosureUpdateTests(unittest.TestCase):
    setUp = NativeDisclosureDraftTests.setUp
    call = NativeDisclosureDraftTests.call
    read = NativeDisclosureDraftTests.read
    def edit(self, **changes):
        original = payload()
        return {**{key: value for key, value in original.items() if key != 'requestId'},
            'action': 'update_native_disclosure_draft', 'draftId': ID,
            'expectedVersion': '2026-12-09T20:00:00Z', **changes}

    def test_reviewed_owned_draft_edits_same_id_resets_review_and_preserves_legacy_answers(self):
        self.call(payload()); self.store.rows[ID]['seller_review_attested'] = True
        self.assertTrue(self.read()[1]['draft']['editable'])
        data = self.edit(); data['intake']['responseData'].update(notes='Updated QA 李', item_legacy=['Y', 'U'])
        status, result = self.call(data)
        self.assertEqual(status, 200, result)
        self.assertEqual(result['draft']['id'], ID)
        self.assertEqual(result['draft']['intake'], data['intake'])
        self.assertNotEqual(result['draft']['version'], data['expectedVersion'])
        self.assertFalse(self.store.rows[ID]['seller_review_attested'])
        self.assertEqual(self.store.posts, 1)
        self.assertFalse(result['workflowActivated'])

    def test_stale_versions_and_signing_reservations_win_atomic_edit_races(self):
        for mode in ['stale_patch', 'reserved_patch']:
            self.store = Store(); self.call(payload()); self.store.mode = mode
            data = self.edit(); data['intake']['propertyAddress'] = '3 Changed QA Road'
            code, result = self.call(data)
            self.assertEqual(code, 409, (mode, result))
            self.assertEqual(self.store.rows[ID]['property_address'], '2 Fictional QA Road')

    def test_source_rotation_and_invalid_authority_cannot_modify_a_saved_row(self):
        for change in [{'expectedSourceRevision': 'old'}, {'expectedVersion': 'old'},
                       {'sellerReviewAttested': True}, {'requestId': REQUEST}]:
            self.store = Store(); self.call(payload())
            before = deepcopy(self.store.rows[ID]); code, _ = self.call(self.edit(**change))
            self.assertIn(code, [400, 409]); self.assertEqual(before, self.store.rows[ID])
        self.store = Store(); self.call(payload()); self.store.sources[0]['source_revision'] = 'rotated'
        self.assertEqual(self.call(self.edit())[0], 400)
        self.assertEqual(self.store.rows[ID]['disclosure_source_revision'], 'qa-main')

    def test_lost_update_reply_reads_same_draft_without_repeating_the_update(self):
        self.call(payload()); self.store.mode = 'lost_patch'
        data = self.edit(); data['intake']['responseData']['notes'] = 'Saved despite lost reply'
        code, value = self.call(data); self.assertEqual(code, 503, value)
        code, value = self.read(); self.assertEqual(code, 200)
        self.assertEqual(value['draft']['intake'], data['intake'])
        self.assertEqual(sum(method == 'PATCH' for method, _ in self.store.calls), 1)

    def test_sent_foreign_or_missing_drafts_cannot_edit(self):
        for changes in [{'status': 'sent'}, {'signwell_document_id': 'tracked'},
                        {'agent_user_id': WATER}, {'response_data': {'_hof_signature_delivery': {'state': 'reserved'}}}]:
            self.store = Store(); self.call(payload()); self.store.rows[ID].update(changes)
            code, _ = self.call(self.edit()); self.assertEqual(code, 403)
            self.assertFalse(any(method == 'PATCH' for method, _ in self.store.calls))
