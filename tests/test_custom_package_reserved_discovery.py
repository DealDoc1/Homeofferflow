"""Prepared-form discovery is owner scoped and reveals availability, not other request IDs."""
import asyncio
from copy import deepcopy
import unittest
from unittest.mock import AsyncMock, patch
from tests.test_custom_document_package_drafts import API

OWNER = {'id': 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'}
PACKAGE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
OTHER_PACKAGE = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
IDS = [f'11111111-1111-4111-8111-{n:012d}' for n in range(1, 5)]


def rows():
    return [{'id': identity, 'form_code': 'TXR-1507', 'client_names': ['QA Client'],
             'agreement_data': {'client_emails': ['private@example.test']},
             'status': 'draft', 'updated_at': '2026-12-05T00:00:00Z'} for identity in IDS]


class ReservedFormDiscoveryTests(unittest.TestCase):
    def test_owned_sources_distinguish_available_current_package_other_package_and_standalone(self):
        claims = [{'agreement_id': IDS[1], 'package_id': PACKAGE},
                  {'agreement_id': IDS[2], 'package_id': OTHER_PACKAGE},
                  {'agreement_id': IDS[3], 'package_id': None}]
        with patch.object(API, '_get', AsyncMock(side_effect=[rows(), claims])) as get:
            result = asyncio.run(API._list_agent_document_package_prepared_drafts(OWNER, PACKAGE))
        self.assertEqual([item['signingAvailability'] for item in result],
                         ['available', 'this_package', 'other_request', 'other_request'])
        for query in (call.args[0] for call in get.await_args_list):
            self.assertIn('agent_user_id=eq.' + OWNER['id'], query)
            self.assertIn('limit=100', query)
        claim_query = get.await_args_list[1].args[0]
        self.assertIn('select=agreement_id,package_id', claim_query)
        self.assertIn('agreement_id=in.(' + ','.join(IDS) + ')', claim_query)
        for private in (PACKAGE, OTHER_PACKAGE, 'private@example.test', 'agreement_data', 'package_id'):
            self.assertNotIn(private, str(result))

    def test_legacy_context_free_request_never_marks_a_reserved_source_reusable(self):
        with patch.object(API, '_get', AsyncMock(side_effect=[rows(), [
            {'agreement_id': IDS[0], 'package_id': PACKAGE}]])):
            result = asyncio.run(API._list_agent_document_package_prepared_drafts(OWNER))
        self.assertEqual(result[0]['signingAvailability'], 'other_request')

    def test_empty_list_does_not_query_reservations_and_invalid_context_does_not_read_any_rows(self):
        with patch.object(API, '_get', AsyncMock(return_value=[])) as get:
            self.assertEqual(asyncio.run(API._list_agent_document_package_prepared_drafts(OWNER)), [])
            self.assertEqual(get.await_count, 1)
        for value in ('malformed', {}, True):
            with patch.object(API, '_get', AsyncMock()) as get, self.assertRaises(ValueError):
                asyncio.run(API._list_agent_document_package_prepared_drafts(OWNER, value))
            get.assert_not_awaited()

    def test_unavailable_or_malformed_reservation_lookup_never_returns_apparently_available_forms(self):
        valid = {'agreement_id': IDS[0], 'package_id': PACKAGE}
        for claims in ({}, None, [None], [{'agreement_id': 'another-owner-id'}],
                       [{'agreement_id': IDS[0], 'package_id': 'invalid'}], [valid, valid],
                       [valid] * 101):
            with self.subTest(claims=claims), patch.object(API, '_get', AsyncMock(side_effect=[rows(), claims])), \
                 self.assertRaisesRegex(RuntimeError, 'availability could not be confirmed'):
                asyncio.run(API._list_agent_document_package_prepared_drafts(OWNER, PACKAGE))
        with patch.object(API, '_get', AsyncMock(side_effect=[rows(), RuntimeError('PRIVATE database response')])), \
             self.assertRaises(RuntimeError) as caught:
            asyncio.run(API._list_agent_document_package_prepared_drafts(OWNER, PACKAGE))
        self.assertNotIn('PRIVATE', str(caught.exception))

    def test_duplicate_or_unbounded_prepared_rows_fail_without_reservation_lookup(self):
        for values in ([rows()[0]] * 2, rows() * 26, {}):
            with patch.object(API, '_get', AsyncMock(return_value=values)) as get, self.assertRaises(RuntimeError):
                asyncio.run(API._list_agent_document_package_prepared_drafts(OWNER, PACKAGE))
            self.assertEqual(get.await_count, 1)


if __name__ == '__main__':
    unittest.main()
