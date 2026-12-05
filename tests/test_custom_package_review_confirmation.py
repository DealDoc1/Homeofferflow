"""Sending must match the server-owned document/signer review just returned."""
import asyncio
from copy import deepcopy
import unittest
from unittest.mock import AsyncMock, patch

from tests.test_custom_document_package_drafts import API


class CustomPackageReviewConfirmationTests(unittest.TestCase):
    def fixture(self):
        package_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
        row = {'id': '11111111-1111-4111-8111-111111111111', 'form_code': 'TXR-1507',
               'source_revision': 'approved-v1', 'client_names': ['QA Client']}
        package = {'id': package_id, 'transaction_type': 'buyer', 'status': 'draft', 'version': 1,
                   'client_info': {'parties': [{'name': 'QA Client', 'email': 'qa@example.test'}]}}
        payload = {'files': [{'name': 'QA.pdf'}], 'fields': [[{'api_id': 'signature', 'recipient_id': '1'}]],
                   'recipients': [{'id': '1', 'name': 'QA Client', 'email': 'qa@example.test'}],
                   'metadata': {'form_codes': ['TXR-1507'], 'document_content_fingerprints': ['terms-v1']},
                   'test_mode': True, 'apply_signing_order': False}
        return package_id, package, [row], payload

    def preview(self, fixture, user=None):
        user = user or {'id': 'agent-qa'}
        with patch.object(API, '_prepare_agent_document_package_signing', AsyncMock(return_value=fixture)):
            return asyncio.run(API._preview_agent_document_package_signing(user, fixture[0], [fixture[2][0]['id']]))

    def test_missing_or_malformed_confirmation_cannot_prepare_or_send(self):
        for token in (None, '', 'x' * 64, 'a' * 63, {}, True):
            with self.subTest(token=type(token).__name__), \
                 patch.object(API, 'TXR_SIGNING_ENABLED', True), \
                 patch.object(API, 'SIGNWELL_ENABLED', True), \
                 patch.object(API, 'SIGNWELL_API_KEY', 'fictional'), \
                 patch.object(API, '_prepare_agent_document_package_signing', AsyncMock()) as prepare, \
                 patch.object(API, '_deliver_tracked_signwell_request', AsyncMock()) as deliver:
                with self.assertRaisesRegex(ValueError, 'Review the current package'):
                    asyncio.run(API._send_agent_document_package({'id': 'agent-qa'}, 'package', ['form'], token))
                prepare.assert_not_awaited()
                deliver.assert_not_awaited()

    def test_changed_terms_signers_or_source_require_review_before_any_delivery(self):
        fixture = self.fixture()
        token = self.preview(fixture)['packageFingerprint']
        self.assertRegex(token, '^[0-9a-f]{64}$')
        for change in ('terms', 'source', 'recipient', 'saved_contact', 'selection', 'iabs'):
            current = deepcopy(fixture)
            if change == 'terms': current[3]['metadata']['document_content_fingerprints'] = ['terms-v2']
            if change == 'source': current[2][0]['source_revision'] = 'approved-v2'
            if change == 'recipient': current[3]['recipients'][0]['email'] = 'new@example.test'
            if change == 'saved_contact': current[1]['client_info']['parties'][0]['name'] = 'Changed Client'
            if change == 'selection': current[3]['metadata']['document_codes'] = ['TXR-1507', 'IABS']
            if change == 'iabs': current[3]['metadata']['information_document_hashes'] = {'IABS': 'changed-bytes'}
            with self.subTest(change=change), \
                 patch.object(API, 'TXR_SIGNING_ENABLED', True), \
                 patch.object(API, 'SIGNWELL_ENABLED', True), \
                 patch.object(API, 'SIGNWELL_API_KEY', 'fictional'), \
                 patch.object(API, '_prepare_agent_document_package_signing', AsyncMock(return_value=current)), \
                 patch.object(API, '_deliver_tracked_signwell_request', AsyncMock()) as deliver:
                with self.assertRaisesRegex(PermissionError, 'changed after review'):
                    asyncio.run(API._send_agent_document_package({'id': 'agent-qa'}, current[0], [current[2][0]['id']], token))
                deliver.assert_not_awaited()

    def test_unchanged_review_can_send_using_the_same_identity_as_delivery(self):
        fixture = self.fixture()
        token = self.preview(fixture)['packageFingerprint']
        delivery = {'state': 'sent', 'document': {'status': 'sent'}, 'message': 'QA only', 'recovered': False}
        with patch.object(API, 'TXR_SIGNING_ENABLED', True), \
             patch.object(API, 'SIGNWELL_ENABLED', True), \
             patch.object(API, 'SIGNWELL_API_KEY', 'fictional'), \
             patch.object(API, '_prepare_agent_document_package_signing', AsyncMock(return_value=fixture)), \
             patch.object(API, '_deliver_tracked_signwell_request', AsyncMock(return_value=delivery)) as deliver:
            result = asyncio.run(API._send_agent_document_package({'id': 'agent-qa'}, fixture[0], [fixture[2][0]['id']], token))
        self.assertEqual(result['status'], 'sent')
        deliver.assert_awaited_once()
        self.assertEqual(API.signwell_delivery.request_fingerprint(deliver.await_args.args[5], deliver.await_args.args[6]), token)

    def test_review_identity_is_owner_bound_and_ignores_delivery_version_bookkeeping(self):
        fixture = self.fixture()
        token = self.preview(fixture)['packageFingerprint']
        self.assertNotEqual(token, self.preview(fixture, {'id': 'another-agent'})['packageFingerprint'])
        fixture[1].update(version=8, updated_at='later', signwell_delivery_journal={'phase': 'sending'})
        self.assertEqual(token, self.preview(fixture)['packageFingerprint'])
