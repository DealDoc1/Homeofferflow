"""A reservation must be confirmed before provider creation OR tracked recovery."""
import asyncio
from copy import deepcopy
from unittest.mock import patch
import unittest

from tests.test_signwell_delivery_adapter import MODULE, DeliveryFixture, USER


class SigningSourceReservationTests(unittest.TestCase):
    def fixture(self, table='hof_custom_document_packages'):
        f = DeliveryFixture(self, table)
        return f

    def run_fixture(self, fixture, operation):
        with patch.object(MODULE.httpx, 'AsyncClient') as factory:
            factory.return_value.__aenter__.return_value = fixture.client
            return asyncio.run(operation())

    def test_unconfirmed_conflicting_missing_and_stale_reservations_make_no_provider_request(self):
        for table in ('hof_custom_document_packages', 'hof_standalone_agreements'):
            for status, body, error in (
                (409, {'code': '23505', 'message': 'PRIVATE provider details'}, MODULE.signwell_delivery.DeliveryMismatch),
                (403, {'code': '42501'}, MODULE.signwell_delivery.DeliveryMismatch),
                (500, {'code': '40001'}, MODULE.signwell_delivery.DeliveryMismatch),
                (404, {'code': 'PGRST202'}, MODULE.signwell_delivery.DeliveryPending),
                (500, {}, MODULE.signwell_delivery.DeliveryPending),
                (200, False, MODULE.signwell_delivery.DeliveryPending),
                (200, {'claimed': True}, MODULE.signwell_delivery.DeliveryPending),
            ):
                with self.subTest(table=table, status=status, body=body):
                    f = self.fixture(table)
                    async def reject(url, **kwargs):
                        self.assertTrue(url.endswith('/rpc/hof_reserve_signing_sources'))
                        return f.response(body, status)
                    f.client.post.side_effect = reject
                    with self.assertRaises(error) as caught:
                        self.run_fixture(f, f.deliver)
                    self.assertNotIn('PRIVATE', str(caught.exception))
                    self.assertEqual((f.creates, f.sends), (0, 0))
                    f.client.get.assert_not_awaited()
                    f.client.patch.assert_not_awaited()

    def test_successful_reservation_uses_server_owned_ids_and_versions(self):
        for table in ('hof_custom_document_packages', 'hof_standalone_agreements'):
            f = self.fixture(table)
            result = self.run_fixture(f, f.deliver)
            self.assertEqual(result['state'], 'sent')
            self.assertEqual(f.source_reservations, 1)
            self.assertEqual((f.creates, f.sends), (1, 1))
            first = f.client.post.await_args_list[0]
            self.assertTrue(first.args[0].endswith('/rpc/hof_reserve_signing_sources'))
            request = first.kwargs['json']
            self.assertEqual(request['p_agent_user_id'], USER['id'])
            self.assertEqual(request['p_sources'], f.context['signing_sources'] if table == 'hof_custom_document_packages'
                             else [{'id': f.row['id'], 'updated_at': '2026-09-15T10:00:00+00:00'}])
            self.assertNotIn('recipients', request)

    def test_existing_provider_record_cannot_skip_reservation_on_recovery(self):
        f = self.fixture()
        f.failure = 'rejected'
        with self.assertRaises(MODULE.signwell_delivery.DeliveryUnsent):
            self.run_fixture(f, f.deliver)
        existing_id = f.row['signwell_document_id']
        reads = f.client.get.await_count
        writes = f.client.patch.await_count
        async def reject(url, **kwargs):
            self.assertTrue(url.endswith('/rpc/hof_reserve_signing_sources'))
            return f.response({'code': '23505'}, 409)
        f.client.post.side_effect = reject
        with self.assertRaises(MODULE.signwell_delivery.DeliveryMismatch):
            self.run_fixture(f, f.deliver)
        self.assertEqual(f.row['signwell_document_id'], existing_id)
        self.assertEqual(f.client.get.await_count, reads)
        self.assertEqual(f.client.patch.await_count, writes)
        self.assertEqual((f.creates, f.sends), (1, 1))

    def test_timeout_preserves_existing_state_and_never_creates_or_sends(self):
        f = self.fixture()
        f.client.post.side_effect = TimeoutError('PRIVATE request detail')
        before = deepcopy(f.row)
        with self.assertRaises(MODULE.signwell_delivery.DeliveryPending) as caught:
            self.run_fixture(f, f.deliver)
        self.assertNotIn('PRIVATE', str(caught.exception))
        self.assertEqual(f.row, before)
        self.assertEqual((f.creates, f.sends), (0, 0))

    def test_missing_duplicate_invalid_or_extra_source_versions_refuse_before_network(self):
        for value in (None, [], [{}], [{'id': 'bad', 'updated_at': 'time'}],
                      [{'id': '33333333-3333-4333-8333-333333333333', 'updated_at': None}],
                      [{'id': '33333333-3333-4333-8333-333333333333', 'updated_at': 'time', 'extra': 'unsafe'}]):
            f = self.fixture(); f.context['signing_sources'] = value
            with self.subTest(value=value), self.assertRaises(MODULE.signwell_delivery.DeliveryPending):
                self.run_fixture(f, f.deliver)
            f.client.post.assert_not_awaited()
        f = self.fixture(); f.context['signing_sources'] *= 2
        with self.assertRaises(MODULE.signwell_delivery.DeliveryPending):
            self.run_fixture(f, f.deliver)
        f.client.post.assert_not_awaited()

    def test_disclosure_reservation_precedes_creation_and_recovery(self):
        f = self.fixture('hof_seller_disclosure_drafts')
        f.failure = 'rejected'
        with self.assertRaises(MODULE.signwell_delivery.DeliveryUnsent):
            self.run_fixture(f, f.deliver)
        request = f.client.post.await_args_list[0]
        self.assertTrue(request.args[0].endswith('/rpc/hof_reserve_document_signing_sources'))
        self.assertEqual(request.kwargs['json']['p_agreements'], [])
        source = request.kwargs['json']['p_disclosures'][0]
        self.assertEqual(source['id'], f.row['id'])
        self.assertEqual(source['review_content_revision'], f.row['review_content_revision'])
        self.assertEqual(source['review_render_revision'], f.row['seller_review_render_revision'])
        reads, writes = f.client.get.await_count, f.client.patch.await_count
        async def reject(url, **kwargs):
            self.assertTrue(url.endswith('/rpc/hof_reserve_document_signing_sources'))
            return f.response({'code': '55000', 'message': 'PRIVATE review'}, 409)
        f.client.post.side_effect = reject
        with self.assertRaises(MODULE.signwell_delivery.DeliveryMismatch) as caught:
            self.run_fixture(f, f.deliver)
        self.assertNotIn('PRIVATE', str(caught.exception))
        self.assertEqual((f.creates, f.sends), (1, 1))
        self.assertEqual((f.client.get.await_count, f.client.patch.await_count), (reads, writes))

    def test_mixed_sources_share_one_atomic_request_and_allow_cross_table_uuid(self):
        f = self.fixture()
        f.context['disclosure_signing_sources'] = [{
            **f.context['signing_sources'][0],
            'review_content_revision': '44444444-4444-4444-8444-444444444444',
            'review_render_revision': 'fictional-render-v1',
        }]
        self.assertEqual(self.run_fixture(f, f.deliver)['state'], 'sent')
        request = f.client.post.await_args_list[0].kwargs['json']
        self.assertEqual(request['p_agreements'], f.context['signing_sources'])
        self.assertEqual(request['p_disclosures'], f.context['disclosure_signing_sources'])
        self.assertEqual(f.source_reservations, 1)

    def test_disclosure_failure_and_malformed_versions_never_reach_provider(self):
        for status, body, error in (
            (409, {'code': '23505'}, MODULE.signwell_delivery.DeliveryMismatch),
            (400, {'code': '55000'}, MODULE.signwell_delivery.DeliveryMismatch),
            (404, {}, MODULE.signwell_delivery.DeliveryPending),
            (200, False, MODULE.signwell_delivery.DeliveryPending),
        ):
            f = self.fixture('hof_seller_disclosure_drafts')
            f.client.post.side_effect = lambda *args, **kwargs: f.response(body, status)
            with self.subTest(status=status), self.assertRaises(error):
                self.run_fixture(f, f.deliver)
            self.assertEqual((f.creates, f.sends), (0, 0))
            f.client.get.assert_not_awaited()
            f.client.patch.assert_not_awaited()
        for revision, render in [(None, 'v1'), ('bad', 'v1'),
                                 ('44444444-4444-4444-8444-444444444444', ''),
                                 ('44444444-4444-4444-8444-444444444444', 'x' * 201)]:
            f = self.fixture('hof_seller_disclosure_drafts')
            f.row.update(review_content_revision=revision, seller_review_render_revision=render)
            with self.subTest(revision=revision, render=render), self.assertRaises(MODULE.signwell_delivery.DeliveryPending):
                self.run_fixture(f, f.deliver)
            f.client.post.assert_not_awaited()


if __name__ == '__main__':
    unittest.main()
