import asyncio
from copy import deepcopy
import json
import unittest
from unittest.mock import AsyncMock, patch
from urllib.parse import parse_qs, urlparse

from lib import native_package_history as history
from lib import native_document_packages as packages
from tests import test_native_document_packages as fixtures

OWNER = fixtures.OWNER
STAMP = '2026-12-09T20:00:00.123456Z'


def rows(count=25):
    return [{'id': '00000000-0000-4000-8000-' + str(index).zfill(12), 'agent_user_id': OWNER,
        'client_request_id': None, 'transaction_type': ['buyer', 'seller', 'tenant', 'landlord'][index % 4],
        'document_codes': [['TXR-1507'], ['TXR-1101'], ['TXR-1501'], ['TXR-1102']][index % 4],
        'client_info': {'parties': [{'name': 'QA José 李 ' + str(index), 'email': 'fictional@example.test',
            'role': ['buyer', 'seller', 'tenant', 'landlord'][index % 4]}], 'propertyAddress': '2 Fictional QA Road'},
        'version': 1, 'status': ['draft', 'ready_for_review', 'sent', 'signed', 'void', 'failed'][index % 6],
        'created_at': STAMP, 'updated_at': STAMP, 'sent_at': STAMP if index % 6 in [2, 3] else None,
        'signwell_document_id': 'PRIVATE-provider' if index % 6 in [2, 3, 4] else None,
        'signwell_delivery_journal': {'private': 'PRIVATE-journal'} if index % 6 in [2, 3, 4] else None}
        for index in range(count, 0, -1)]


def request(cursor=None):
    return {'action': 'list_native_document_packages', 'nativePackageHistoryVersion': 1, 'cursor': cursor}


class Store:
    def __init__(self, data=None): self.rows, self.reads = deepcopy(data if data is not None else rows()), []
    async def read(self, query):
        self.reads.append(query); parsed = parse_qs(urlparse('/' + query).query)
        assert parsed['agent_user_id'] == ['eq.' + OWNER]
        assert parsed['order'] == ['updated_at.desc,id.desc']; assert parsed['limit'] == ['11']
        values = sorted(self.rows, key=lambda row: (history.instant(row['updated_at']), row['id']), reverse=True)
        if 'or' in parsed:
            condition = parsed['or'][0]; stamp = condition.split('updated_at.lt.', 1)[1].split(',and(', 1)[0]
            identifier = condition.split('id.lt.', 1)[1].split(')', 1)[0]
            values = [row for row in values if (history.instant(row['updated_at']), row['id']) < (stamp, identifier)]
        return deepcopy(values[:11])


async def bundle():
    store = Store(); pages = []; before = None
    while True:
        page = await history.read({'id': OWNER}, request(before), read_rows=store.read); pages.append(page)
        if not page['hasMore']: break
        before = page['nextCursor']
    return {'pages': pages, 'drafts': {row['id']: packages.project(row, OWNER) for row in store.rows}}


class NativePackageHistoryTests(unittest.IsolatedAsyncioTestCase):
    async def test_tied_timestamp_keyset_visits_all_records_once_and_omits_contacts_and_provider_data(self):
        store = Store(); seen = []; before = None
        while True:
            result = await history.read({'id': OWNER}, request(before), read_rows=store.read)
            self.assertNotIn('PRIVATE', json.dumps(result)); self.assertNotIn('fictional@example', json.dumps(result))
            self.assertEqual(result['nativePackageHistoryVersion'], 1)
            seen.extend(row['id'] for row in result['packages'])
            if not result['hasMore']: break
            self.assertEqual(len(result['packages']), 10); before = result['nextCursor']
        self.assertEqual(seen, [row['id'] for row in rows()]); self.assertEqual(len(store.reads), 3)
        self.assertIsNone(result['nextCursor'])

    async def test_new_activity_before_cursor_does_not_skip_the_next_older_package(self):
        store = Store(); first = await history.read({'id': OWNER}, request(), read_rows=store.read)
        inserted = deepcopy(store.rows[0]); inserted.update(id='ffffffff-ffff-4fff-8fff-ffffffffffff', updated_at='2026-12-10T00:00:00Z'); store.rows.append(inserted)
        second = await history.read({'id': OWNER}, request(first['nextCursor']), read_rows=store.read)
        self.assertEqual(second['packages'][0]['id'], rows()[10]['id'])
        self.assertEqual(len(set(row['id'] for row in first['packages'] + second['packages'])), 20)

    async def test_timestamp_offsets_normalize_and_microseconds_remain_in_cursor(self):
        store = Store(); store.rows[0]['updated_at'] = '2026-12-09T14:00:00.123457-06:00'
        result = await history.read({'id': OWNER}, request(), read_rows=store.read)
        self.assertEqual(result['packages'][0]['updatedAt'], '2026-12-09T20:00:00.123457Z')
        await history.read({'id': OWNER}, request({'updatedAt': '2026-12-09T14:00:00.123456-06:00', 'id': rows()[10]['id']}), read_rows=store.read)
        self.assertIn('updated_at.lt.2026-12-09T20%3A00%3A00.123456Z', store.reads[-1])

    async def test_invalid_protocol_authority_or_cursor_never_reads_database(self):
        read = AsyncMock()
        for data in [{**request(), 'nativePackageHistoryVersion': True}, {**request(), 'userId': OWNER},
                {**request(), 'cursor': {'id': rows()[0]['id'], 'updatedAt': '2026-12-09'}},
                {**request(), 'cursor': {'id': 'injected)', 'updatedAt': STAMP}},
                {**request(), 'cursor': {'id': rows()[0]['id'], 'updatedAt': STAMP, 'offset': 10}},
                {**request(), 'cursor': {'id': rows()[0]['id'], 'updatedAt': '2026-12-09T20:00:00Z),id.gt.0'}}]:
            with self.subTest(data=data), self.assertRaises(ValueError): await history.read({'id': OWNER}, data, read_rows=read)
        with self.assertRaises(PermissionError): await history.read({}, request(), read_rows=read)
        read.assert_not_awaited()

    async def test_foreign_malformed_duplicate_or_unordered_rows_never_look_like_empty_history(self):
        for values in [None, {}, rows(12), rows(2)[::-1], [rows()[0], rows()[0]],
                       [{**rows()[0], 'agent_user_id': fixtures.PACKAGE}], [{**rows()[0], 'version': True}]]:
            read = AsyncMock(return_value=values)
            with self.subTest(values=type(values)), self.assertRaises(RuntimeError): await history.read({'id': OWNER}, request(), read_rows=read)
        with self.assertRaises(RuntimeError): await history.read({'id': OWNER}, request(), read_rows=AsyncMock(side_effect=ValueError('PRIVATE')))

    async def test_database_rows_outside_cursor_are_rejected_and_legacy_history_ignores_current_catalog(self):
        read = AsyncMock(return_value=rows(1))
        with self.assertRaises(RuntimeError): await history.read({'id': OWNER}, request({'id': rows(1)[0]['id'], 'updatedAt': STAMP}), read_rows=read)
        legacy = rows(1)[0]; legacy['document_codes'] = ['TXR-HISTORICAL']
        result = await history.read({'id': OWNER}, request(), read_rows=AsyncMock(return_value=[legacy]))
        self.assertEqual(result['packages'][0]['documents'], ['TXR-HISTORICAL'])

    async def test_empty_page_is_explicit_success_and_max_unicode_page_fits_native_json_limit(self):
        result = await history.read({'id': OWNER}, request(), read_rows=AsyncMock(return_value=[]))
        self.assertEqual(result['packages'], []); self.assertFalse(result['hasMore']); self.assertIsNone(result['nextCursor'])
        data = rows(11)
        for row in data:
            row['client_info']['parties'] *= 2
            row['client_info']['parties'] = [{**party, 'name': '李' * 180} for party in row['client_info']['parties']]
            row['client_info']['propertyAddress'] = '李' * 400
            row['document_codes'] = ['TXR-' + str(i).zfill(24) for i in range(20)]
        result = await history.read({'id': OWNER}, request(), read_rows=Store(data).read)
        self.assertLess(len(json.dumps({'ok': True, **result})), 64000)


class NativePackageHistoryRouteTests(unittest.TestCase):
    def test_route_is_authenticated_and_read_only_and_refuses_authority_overrides(self):
        route = fixtures.NativePackageRouteTests()
        result, read, save = route.request(request()); self.assertEqual(result[0], 200); self.assertEqual(result[1]['packages'], []); save.assert_not_awaited()
        self.assertIn('agent_user_id=eq.' + OWNER, read.call_args.args[0])
        result, read, save = route.request(request(), user=False); self.assertEqual(result[0], 401); read.assert_not_awaited(); save.assert_not_awaited()
        result, read, save = route.request({**request(), 'userId': OWNER}); self.assertEqual(result[0], 400); read.assert_not_awaited(); save.assert_not_awaited()
