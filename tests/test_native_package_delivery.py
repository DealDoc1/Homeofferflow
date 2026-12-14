"""Native DTO -> shared signing journal -> safe receipt, fictional services only."""
import asyncio
import base64
from contextlib import ExitStack
from copy import deepcopy
from io import BytesIO
import json
from types import SimpleNamespace
from unittest import IsolatedAsyncioTestCase, TestCase
from unittest.mock import AsyncMock, patch
from urllib.parse import parse_qs, urlsplit

import httpx
from lib import native_package_delivery as native
from lib import native_package_review
from tests import test_signwell_delivery_adapter as adapter
from tests.test_native_package_review import pdf


class NativeDeliveryFixture:
    def __init__(self, test):
        self.test = test; self.api = adapter.MODULE; self.fx = adapter.DeliveryFixture(test, 'hof_custom_document_packages')
        self.row = self.fx.row; self.flags = {}; self.reads = []
        self.row.update(agent_user_id=adapter.USER['id'], client_request_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            transaction_type='buyer', document_codes=['TXR-1507'],
            client_info={'parties': [{'name': 'Signer', 'email': 'signer@example.com', 'role': 'buyer'}], 'propertyAddress': ''},
            created_at=self.row['updated_at'], sent_at=None, signwell_document_id=None, signwell_delivery_journal=None)
        self.forms = [{'id': self.fx.context['signing_sources'][0]['id'], 'form_code': 'TXR-1507', 'agreement_data': {},
                       'updated_at': self.row['updated_at'], 'source_revision': 'fictional'}]
        self.fx.payload.update(files=[{'name': 'HomeOfferFlow_TXR_1507.pdf', 'file_base64': base64.b64encode(pdf()).decode()}])
        self.fx.payload['metadata'].update(form_codes=['TXR-1507'], document_codes=['TXR-1507'],
            document_content_fingerprints=['a' * 64], information_document_codes=[], information_document_hashes={})
        self.fx.client.patch.side_effect = self.persist

    def __enter__(self):
        self.stack = ExitStack()
        for item in [patch.object(self.api, 'TXR_SIGNING_ENABLED', True), patch.object(self.api, 'SIGNWELL_ENABLED', True),
            patch.object(self.api, 'SIGNWELL_API_KEY', 'fictional'), patch.object(self.api, 'SUPABASE_URL', 'https://fictional.example'),
            patch.object(self.api, '_prepare_agent_document_package_signing', AsyncMock(side_effect=self.prepare)),
            patch.object(self.api, '_agent_document_package_signing_context', return_value=self.fx.context),
            patch.object(self.api, '_get', AsyncMock(side_effect=self.read)), patch.object(self.api.httpx, 'AsyncClient')]:
            self.stack.enter_context(item)
        self.api.httpx.AsyncClient.return_value.__aenter__.return_value = self.fx.client
        return self

    def __exit__(self, *args): self.stack.close()

    async def prepare(self, *args, **kwargs):
        if self.flags.get('race'):
            self.row['version'] += 1; self.flags['race'] = False
        return self.row['id'], deepcopy(self.row), deepcopy(self.forms), deepcopy(self.fx.payload)

    async def read(self, path):
        self.reads.append(path); query = parse_qs(urlsplit('/' + path).query)
        self.test.assertEqual(query['agent_user_id'], ['eq.' + adapter.USER['id']])
        self.test.assertEqual(query['id'], ['eq.' + self.row['id']])
        return [] if self.flags.get('missing') else [deepcopy(self.row)]

    async def persist(self, url, **kwargs):
        query = parse_qs(urlsplit(url).query)
        if query.get('status', [''])[0].startswith('in.'):
            return await self.fx.persist(url, **kwargs)
        self.test.assertEqual(query['agent_user_id'], ['eq.' + adapter.USER['id']])
        self.test.assertEqual(query['id'], ['eq.' + self.row['id']])
        if (self.flags.get('status_zero') or query['status'] != ['eq.' + self.row['status']]
                or query['version'] != ['eq.' + str(self.row['version'])]
                or query['updated_at'] != ['eq.' + self.row['updated_at']]
                or query['signwell_document_id'] != ['eq.' + self.row['signwell_document_id']]):
            return self.fx.response([])
        self.row.update(deepcopy(kwargs['json']))
        if self.flags.get('status_lost'): raise httpx.ReadTimeout('fictional saved status response lost')
        return self.fx.response([self.row])

    async def review(self):
        return await native_package_review.review(adapter.USER, {'action': 'review_native_document_package', 'nativePackageReviewVersion': 1,
            'packageId': self.row['id'], 'expectedVersion': self.row['version'], 'agreementIds': [self.forms[0]['id']], 'disclosureIds': []},
            read_rows=self.read, prepare=self.api._prepare_agent_document_package_signing,
            signing_context=self.api._agent_document_package_signing_context, signing_available=True)

    def confirmation(self, review):
        return {'action': 'send_native_document_package', 'nativePackageDeliveryVersion': 1,
                **{key: review[key] for key in ('packageId', 'expectedVersion', 'agreementIds', 'disclosureIds')},
                'confirmedPackageFingerprint': review['packageFingerprint'], 'confirmedRecipients': review['recipients'],
                'viewedDocuments': [0], 'confirmed': True}

    async def handle(self, data):
        if data['action'] == 'send_native_document_package':
            return await native.send(adapter.USER, data, read_rows=self.read, prepare=self.api._prepare_agent_document_package_signing,
                signing_context=self.api._agent_document_package_signing_context, signing_available=True, send_package=self.api._send_agent_document_package)
        if data['action'] == 'get_native_document_package_delivery': return await native.get(adapter.USER, data, read_rows=self.read)
        return await native.check(adapter.USER, data, read_rows=self.read, inspect=self.api._inspect_native_package_document,
                                  reconcile=self.api._reconcile_native_package_status)

    def lookup(self): return {'action': 'get_native_document_package_delivery', 'nativePackageDeliveryVersion': 1, 'packageId': self.row['id']}
    def check(self, fingerprint): return {'action': 'check_native_document_package_delivery', 'nativePackageDeliveryVersion': 1,
                                        'packageId': self.row['id'], 'confirmedPackageFingerprint': fingerprint}


class NativePackageDeliveryTests(IsolatedAsyncioTestCase):
    def setUp(self):
        self.fixture = NativeDeliveryFixture(self).__enter__(); self.addCleanup(self.fixture.__exit__, None, None, None)

    async def test_explicit_confirmation_runs_actual_shared_journal_and_returns_owned_receipt(self):
        f = self.fixture; review = await f.review(); result = await f.handle(f.confirmation(review))
        self.assertEqual(result['state'], 'sent'); self.assertTrue(result['deliveryConfirmed']); self.assertTrue(result['providerRequestCreated'])
        self.assertEqual(result['documentId'], 'doc-1'); self.assertEqual(result['statusSource'], 'send')
        self.assertGreater(result['package']['version'], review['expectedVersion'])
        self.assertEqual((f.fx.creates, f.fx.sends), (1, 1)); self.assertNotIn('signwell_delivery_journal', json.dumps(result))
        self.assertNotIn('file_base64', json.dumps(result)); f.fx.client.delete.assert_not_awaited()

    async def test_missing_view_confirmation_altered_signers_and_stale_review_never_send(self):
        f = self.fixture; body = f.confirmation(await f.review())
        for changed, error in [({'confirmed': False}, ValueError), ({'viewedDocuments': []}, ValueError),
                ({'viewedDocuments': [True]}, ValueError), ({'viewedDocuments': [0, 0]}, ValueError),
                ({'confirmedRecipients': []}, PermissionError), ({'confirmedPackageFingerprint': 'b' * 64}, PermissionError),
                ({'expectedVersion': 3}, PermissionError), ({'nativePackageDeliveryVersion': True}, ValueError), ({'extra': 'reject'}, ValueError)]:
            with self.subTest(changed=changed), self.assertRaises(error): await f.handle({**body, **changed})
        self.assertEqual((f.fx.creates, f.fx.sends), (0, 0))

    async def test_version_race_between_native_review_and_shared_send_stops_creation(self):
        f = self.fixture; body = f.confirmation(await f.review()); original = f.api._send_agent_document_package
        async def race(*args, **kwargs):
            f.flags['race'] = True; return await original(*args, **kwargs)
        with patch.object(f.api, '_send_agent_document_package', side_effect=race), self.assertRaises(PermissionError): await f.handle(body)
        self.assertEqual((f.fx.creates, f.fx.sends), (0, 0))

    async def test_uuid_lookup_and_check_distinguish_no_saved_attempt_without_provider_io(self):
        f = self.fixture
        for data in (f.lookup(), f.check('a' * 64)):
            result = await f.handle(data); self.assertEqual(result['state'], 'no_saved_attempt'); self.assertFalse(result['deliveryConfirmed'])
        f.fx.client.get.assert_not_awaited(); f.fx.client.patch.assert_not_awaited(); f.fx.client.post.assert_not_awaited()

    async def test_lost_creation_can_be_rediscovered_by_package_id_but_cannot_be_retried(self):
        f = self.fixture; body = f.confirmation(await f.review()); original = f.fx.post
        async def lost(url, **kwargs):
            result = await original(url, **kwargs)
            if url == 'https://www.signwell.com/api/v1/documents': raise httpx.ReadTimeout('fictional response lost')
            return result
        f.fx.client.post.side_effect = lost
        with self.assertRaises(httpx.HTTPError): await f.handle(body)
        saved = await f.handle(f.lookup()); self.assertEqual(saved['state'], 'creation_unconfirmed')
        self.assertEqual(saved['packageFingerprint'], body['confirmedPackageFingerprint'])
        check = await f.handle(f.check(saved['packageFingerprint'])); self.assertEqual(check['state'], 'creation_unconfirmed')
        with self.assertRaises(PermissionError): await f.handle(body)
        self.assertEqual((f.fx.creates, f.fx.sends), (1, 0)); f.fx.client.get.assert_not_awaited()

    async def test_unknown_send_check_confirms_same_provider_id_with_lost_status_save_ack(self):
        f = self.fixture; body = f.confirmation(await f.review()); f.fx.failure = 'timeout_sent'; f.fx.fail_final_write = True
        with self.assertRaises(RuntimeError): await f.handle(body)
        saved = await f.handle(f.lookup()); self.assertEqual(saved['state'], 'draft'); self.assertFalse(saved['deliveryConfirmed'])
        f.flags['status_lost'] = True
        result = await f.handle(f.check(body['confirmedPackageFingerprint']))
        self.assertEqual(result['state'], 'sent'); self.assertEqual(result['statusSource'], 'provider'); self.assertTrue(result['deliveryConfirmed'])
        self.assertEqual(result['documentId'], 'doc-1'); self.assertEqual((f.fx.creates, f.fx.sends), (1, 1))

    async def test_unsent_draft_check_is_read_only_and_does_not_resend(self):
        f = self.fixture; body = f.confirmation(await f.review()); f.fx.failure = 'rejected'
        with self.assertRaises(RuntimeError): await f.handle(body)
        writes = f.fx.client.patch.await_count; posts = f.fx.client.post.await_count
        result = await f.handle(f.check(body['confirmedPackageFingerprint']))
        self.assertEqual(result['state'], 'draft'); self.assertFalse(result['deliveryConfirmed'])
        self.assertEqual(f.fx.client.patch.await_count, writes); self.assertEqual(f.fx.client.post.await_count, posts)
        self.assertEqual((f.fx.creates, f.fx.sends), (1, 1))

    async def test_wrong_provider_fingerprint_and_zero_status_save_never_confirm_delivery(self):
        f = self.fixture; body = f.confirmation(await f.review()); await f.handle(body)
        f.row['status'] = 'draft'; f.row['sent_at'] = None; f.flags['status_zero'] = True
        with self.assertRaises(RuntimeError): await f.handle(f.check(body['confirmedPackageFingerprint']))
        f.fx.documents['doc-1']['metadata']['hof_request_fingerprint'] = 'b' * 64
        with self.assertRaises(ValueError): await f.handle(f.check(body['confirmedPackageFingerprint']))
        self.assertEqual((f.fx.creates, f.fx.sends), (1, 1))

    async def test_terminal_state_is_not_regressed_and_completed_status_is_saved(self):
        f = self.fixture; body = f.confirmation(await f.review()); await f.handle(body)
        f.fx.documents['doc-1']['status'] = 'completed'
        result = await f.handle(f.check(body['confirmedPackageFingerprint'])); self.assertEqual(result['state'], 'signed')
        f.fx.documents['doc-1']['status'] = 'draft'; writes = f.fx.client.patch.await_count
        with self.assertRaises(RuntimeError): await f.handle(f.check(body['confirmedPackageFingerprint']))
        self.assertEqual(f.row['status'], 'signed'); self.assertEqual(f.fx.client.patch.await_count, writes)

    async def test_invalid_owned_attempt_and_provider_identity_never_release_or_send(self):
        f = self.fixture; body = f.confirmation(await f.review()); await f.handle(body)
        f.fx.documents['doc-1']['id'] = 'other-document'
        with self.assertRaises(RuntimeError): await f.handle(f.check(body['confirmedPackageFingerprint']))
        f.fx.documents['doc-1']['id'] = 'doc-1'; f.row['content_fingerprint'] = 'b' * 64
        with self.assertRaises(PermissionError): await f.handle(f.lookup())
        f.flags['missing'] = True
        with self.assertRaises(PermissionError): await f.handle(f.lookup())
        self.assertEqual((f.fx.creates, f.fx.sends), (1, 1)); f.fx.client.delete.assert_not_awaited()


class NativePackageDeliveryRouteTests(TestCase):
    def test_native_actions_are_owner_authenticated_before_admin_and_sanitize_failures(self):
        api = adapter.MODULE
        for action, method in [('send_native_document_package', 'send'), ('get_native_document_package_delivery', 'get'), ('check_native_document_package_delivery', 'check')]:
            for failure, status in [(None, 200), (ValueError('PRIVATE'), 400), (PermissionError('PRIVATE'), 409), (RuntimeError('PRIVATE'), 503)]:
                body = json.dumps({'action': action}).encode(); handler = SimpleNamespace(path='/api/admin-dashboard',
                    headers={'authorization': 'Bearer fictional', 'Content-Length': str(len(body))}, rfile=BytesIO(body))
                with self.subTest(action=action, status=status), patch.object(api, 'SUPABASE_URL', 'https://fictional.example'), \
                     patch.object(api, 'SUPABASE_SERVICE_ROLE_KEY', 'fictional'), patch.object(api, '_verified_user', AsyncMock(return_value=adapter.USER)), \
                     patch.object(api, '_is_platform_admin', AsyncMock(side_effect=AssertionError('admin gate'))), \
                     patch.object(native, method, AsyncMock(side_effect=failure, return_value={'nativePackageDeliveryVersion': 1})), patch.object(api, '_json') as respond:
                    api.handler.do_POST(handler); result = respond.call_args.args[1:]
                    self.assertEqual(result[0], status); self.assertNotIn('PRIVATE', json.dumps(result))
