from copy import deepcopy
import json
import unittest
from unittest.mock import AsyncMock, patch

from lib import buyer_qa_send_recovery as recovery
from tests.test_buyer_qa_send_recovery import retained_run
from tests.test_operator_purchase_signing_qa import response


class DeliveryReadbackTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.run = retained_run()
        receipt = json.loads(self.run['notes'])
        receipt['send_recovery'] = {'revision': recovery.RECOVERY_REVISION,
            'support_message_id': recovery.SUPPORT_MESSAGE_ID, 'phase': 'unconfirmed',
            'http_status': 201, 'started_at': '2026-12-09T19:03:28.321088+00:00'}
        self.run['notes'] = json.dumps(receipt)
        self.original = self.run['notes']
        self.payload = {'name': recovery.NAME, 'test_mode': True,
            'apply_signing_order': False, 'metadata': {'qa_revision': recovery.REVISION},
            'fields': [[{'api_id': 'signature-a', 'recipient_id': 'a', 'type': 'signature',
                         'page': 1, 'x': 100, 'y': 200, 'width': 100, 'height': 25, 'required': True},
                        {'api_id': 'answer-b', 'recipient_id': 'b', 'type': 'text',
                         'page': 1, 'x': 100, 'y': 250, 'width': 100, 'height': 25,
                         'required': True, 'fixed_width': True}]],
            'recipients': [{'id': 'a', 'name': 'QA A', 'email': 'qa-a@example.test'},
                           {'id': 'b', 'name': 'QA B', 'email': 'qa-b@example.test'}]}
        self.document = {**deepcopy(self.payload), 'id': recovery.DOCUMENT_ID, 'status': 'Sent'}
        self.build = AsyncMock(return_value=(b'fictional', [], None))
        self.client = AsyncMock(); self.client.get.return_value = response(200, self.document)
        self.checkpoint = AsyncMock()

    async def call(self, send=False):
        # The private, pinned source builder is covered separately. Keep real
        # field/recipient/required/control validators active in this matrix.
        with patch.object(recovery, 'recovery_payload', return_value=self.payload):
            result = await recovery.recover(self.run, build=self.build, client=self.client,
                api_key='PRIVATE_KEY', checkpoint=self.checkpoint, send=send)
        self.client.post.assert_not_awaited(); self.checkpoint.assert_not_awaited()
        self.assertEqual(self.run['notes'], self.original)
        self.assertNotIn('PRIVATE', json.dumps(result))
        return result

    async def test_successful_readback_confirms_delivery_without_rewriting_receipt_or_sending(self):
        for status in ['Sent', 'Viewed', 'Pending', 'In_Progress', 'Completed']:
            with self.subTest(status=status):
                self.client.get.return_value = response(200, {**self.document, 'status': status})
                result = await self.call()
                self.assertEqual(result['phase'], 'sent')
                self.assertTrue(all(result['verification'].values()))
                self.assertIn('nothing was sent again', result['message'].lower())
        self.assertEqual(self.client.get.await_count, 5)

    async def test_reserved_send_requests_never_access_sources_or_provider(self):
        result = await self.call(send=True)
        self.assertEqual(result['phase'], 'reserved')
        self.build.assert_not_awaited(); self.client.get.assert_not_awaited()

    async def test_http_201_and_stored_claim_alone_cannot_confirm_delivery(self):
        for status in ['Draft', 'Created', 'Cancelled', 'Declined', 'Expired', None, 'PRIVATE_KEY']:
            with self.subTest(status=status):
                self.client.get.return_value = response(200, {**self.document, 'status': status})
                result = await self.call()
                self.assertEqual(result['phase'], 'reserved')
                self.assertFalse(result['verification']['delivery_status'])

    async def test_every_identity_and_signing_pin_remains_required(self):
        variants = [{**self.document, k: v} for k, v in (
            ('id', 'foreign'), ('test_mode', False), ('test_mode', 1), ('name', 'PRIVATE_KEY'),
            ('metadata', {}), ('apply_signing_order', True), ('fields', []), ('recipients', []),
            ('checkbox_groups', [{'unexpected': True}]))]
        for key, value in [('x', 170), ('required', False), ('fixed_width', False)]:
            changed = deepcopy(self.document)
            changed['fields'][0][1][key] = value
            variants.append(changed)
        changed = deepcopy(self.document); changed['recipients'][1]['email'] = 'other@example.test'
        variants.append(changed)
        for document in variants:
            with self.subTest(document=document):
                self.client.get.return_value = response(200, document)
                result = await self.call()
                self.assertEqual(result['phase'], 'reserved')
                self.assertFalse(all(result['verification'].values()))

    async def test_failed_or_malformed_readback_keeps_reservation_and_never_retries(self):
        for reply in [response(404, {}), response(200, None), response(200, [])]:
            self.client.get.return_value = reply
            self.assertEqual((await self.call())['phase'], 'reserved')
        before = self.client.get.await_count
        self.client.get.side_effect = RuntimeError('PRIVATE_KEY')
        self.assertEqual((await self.call())['phase'], 'reserved')
        self.assertEqual(self.client.get.await_count, before + 1)

    async def test_unrecognized_attempt_never_accesses_source_or_provider(self):
        receipt = json.loads(self.run['notes'])
        receipt['send_recovery']['revision'] = 'other'
        self.run['notes'] = json.dumps(receipt); self.original = self.run['notes']
        self.assertEqual((await self.call())['phase'], 'reserved')
        self.build.assert_not_awaited(); self.client.get.assert_not_awaited()


if __name__ == '__main__':
    unittest.main()
