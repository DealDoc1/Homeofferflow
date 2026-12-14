from copy import deepcopy
from io import BytesIO
import json
from types import SimpleNamespace
from unittest import IsolatedAsyncioTestCase, TestCase
from unittest.mock import AsyncMock, patch
import httpx

from lib import native_package_documents as documents
from tests import test_native_package_delivery as fixtures
from tests import test_signwell_delivery_adapter as adapter
from tests.test_native_package_review import pdf


class CompletedFixture(fixtures.NativeDeliveryFixture):
    async def start(self):
        review = await self.review(); await self.handle(self.confirmation(review))
        self.row.update(status='signed', updated_at='2026-12-09T23:00:00Z')
        self.fx.documents['doc-1']['status'] = 'completed'; self.content = pdf(3); self.pdf_reads = []
        self.download_status = 200; self.download_type = 'application/pdf'; self.on_download = None
        async def get(url, **kwargs):
            if '/completed_pdf?' in url:
                self.pdf_reads.append((url, kwargs))
                if self.on_download: self.on_download()
                return httpx.Response(self.download_status, headers={'Content-Type': self.download_type}, content=self.content)
            return await self.fx.get(url, **kwargs)
        self.fx.client.get.side_effect = get
        return {'action': 'download_native_document_package_pdf', 'nativePackageDocumentVersion': 1,
            'packageId': self.row['id'], 'expectedVersion': self.row['version'], 'expectedUpdatedAt': self.row['updated_at'],
            'expectedDocumentId': 'doc-1', 'confirmedPackageFingerprint': review['packageFingerprint']}

    async def download(self, data):
        return await documents.completed(adapter.USER, data, read_rows=self.read,
            inspect=self.api._inspect_native_package_document, download=self.api._download_native_completed_package_pdf)


class NativePackageDocumentTests(IsolatedAsyncioTestCase):
    def setUp(self):
        self.f = CompletedFixture(self).__enter__(); self.addCleanup(self.f.__exit__, None, None, None)

    async def test_original_completed_bytes_and_audit_endpoint_are_bound_without_writes(self):
        f = self.f; request = await f.start(); creates, sends = f.fx.creates, f.fx.sends
        f.fx.client.post.reset_mock(); f.fx.client.patch.reset_mock()
        content, name, headers = await f.download(request)
        self.assertEqual(content, f.content); self.assertEqual(name, 'HomeOfferFlow_Completed_Package.pdf')
        self.assertEqual(headers['X-HomeOfferFlow-Page-Count'], '3'); self.assertEqual(headers['X-HomeOfferFlow-Document-Kind'], 'completed')
        self.assertEqual(headers['X-HomeOfferFlow-Document-Id'], 'doc-1'); self.assertEqual(headers['X-HomeOfferFlow-Packet-Fingerprint'], request['confirmedPackageFingerprint'])
        self.assertTrue(f.pdf_reads[0][0].endswith('/doc-1/completed_pdf?audit_page=true&file_format=pdf&url_only=false'))
        self.assertEqual(f.pdf_reads[0][1]['headers']['Accept'], 'application/pdf')
        self.assertEqual((f.fx.creates, f.fx.sends), (creates, sends)); f.fx.client.post.assert_not_awaited(); f.fx.client.patch.assert_not_awaited()

    async def test_unsupported_protocol_authority_or_state_fails_before_pdf_download(self):
        f = self.f; request = await f.start()
        for change in [{'nativePackageDocumentVersion': True}, {'extra': 'reject'}, {'expectedVersion': True}, {'expectedUpdatedAt': 'no'}, {'expectedDocumentId': 'bad/id'}]:
            with self.subTest(change=change), self.assertRaises(ValueError): await f.download({**request, **change})
        for change in [{'expectedVersion': 999}, {'expectedUpdatedAt': '2026-12-08T23:00:00Z'}, {'expectedDocumentId': 'other'}, {'confirmedPackageFingerprint': 'b'*64}]:
            with self.subTest(change=change), self.assertRaises((PermissionError, ValueError)): await f.download({**request, **change})
        self.assertEqual(f.pdf_reads, [])
        for status in ['draft', 'sent', 'void']:
            f.row['status'] = status
            with self.assertRaises(PermissionError): await f.download(request)
        self.assertEqual(f.pdf_reads, [])

    async def test_foreign_missing_package_or_unbound_journal_cannot_download(self):
        f = self.f; request = await f.start(); original = deepcopy(f.row)
        for mutate in [lambda: f.row.update(agent_user_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
                       lambda: f.row.update(signwell_delivery_journal=None), lambda: f.row.update(sent_at=None)]:
            f.row.clear(); f.row.update(deepcopy(original)); mutate()
            with self.assertRaises((RuntimeError, PermissionError)): await f.download(request)
        f.row.clear(); f.row.update(original); f.flags['missing'] = True
        with self.assertRaises(PermissionError): await f.download(request)
        self.assertEqual(f.pdf_reads, [])

    async def test_provider_must_confirm_this_exact_completed_document_and_fingerprint(self):
        f = self.f; request = await f.start(); original = deepcopy(f.fx.documents['doc-1'])
        for mutate in [lambda row: row.update(status='sent'), lambda row: row.update(status='signed'), lambda row: row.update(id='other'),
                       lambda row: row.update(metadata={}), lambda row: row.update(status='unknown')]:
            f.fx.documents['doc-1'] = deepcopy(original); mutate(f.fx.documents['doc-1'])
            with self.assertRaises((PermissionError, RuntimeError, ValueError)): await f.download(request)
        self.assertEqual(f.pdf_reads, [])

    async def test_pdf_not_ready_wrong_mime_and_malformed_pdf_never_become_success(self):
        f = self.f; request = await f.start(); original = f.content
        for status, mime, content in [(404, 'application/json', b'{}'), (200, 'text/html', b'<html>'), (200, 'application/pdf', b'%PDF-broken'), (200, 'application/pdf', b'')]:
            f.download_status, f.download_type, f.content = status, mime, content
            with self.assertRaises(RuntimeError): await f.download(request)
        f.content = original

    async def test_owned_replacement_status_or_metadata_change_during_download_discards_artifact(self):
        f = self.f; request = await f.start(); original = deepcopy(f.row)
        for mutate in [lambda: f.row.update(signwell_document_id='other'), lambda: f.row.update(status='void'),
                       lambda: f.row.update(updated_at='2026-12-09T23:01:00Z'), lambda: f.row['client_info']['parties'][0].update(name='Changed')]:
            f.row.clear(); f.row.update(deepcopy(original)); f.on_download = mutate
            with self.assertRaises(PermissionError): await f.download(request)

    async def test_original_valid_pdf_larger_than_five_megabytes_is_not_rewritten_or_rejected(self):
        f = self.f; request = await f.start()
        f.content = f.content.replace(b'\nstartxref', b'\n%' + b'x'*(5*1024*1024) + b'\nstartxref')
        result = await f.download(request); self.assertEqual(result[0], f.content); self.assertGreater(len(result[0]), 5*1024*1024)


class NativePackageDocumentRouteTests(TestCase):
    def request(self, user=True, failure=None):
        data = json.dumps({'action': 'download_native_document_package_pdf'}).encode()
        api = adapter.MODULE; handler = SimpleNamespace(path='/api/admin-dashboard', headers={'authorization': 'Bearer fictional', 'Content-Length': str(len(data))}, rfile=BytesIO(data))
        result = (pdf(), 'HomeOfferFlow_Completed_Package.pdf', {'X-Test': 'bound'})
        with patch.object(api, 'SUPABASE_URL', 'https://fictional.example'), patch.object(api, 'SUPABASE_SERVICE_ROLE_KEY', 'fictional'), \
             patch.object(api, '_verified_user', AsyncMock(return_value=adapter.USER if user else None)), \
             patch.object(documents, 'completed', AsyncMock(return_value=result, side_effect=failure)) as read, \
             patch.object(fixtures.native_package_review, 'stream_pdf') as stream, patch.object(api, '_json') as respond:
            api.handler.do_POST(handler)
            return respond.call_args.args[1:] if respond.called else (200, None), read, stream

    def test_authentication_stream_binding_and_safe_failures(self):
        result, read, stream = self.request(user=False); self.assertEqual(result[0], 401); read.assert_not_awaited(); stream.assert_not_called()
        result, read, stream = self.request(); self.assertEqual(result[0], 200); self.assertEqual(stream.call_args.args[1], pdf())
        for failure, status in [(ValueError('PRIVATE'), 400), (PermissionError('PRIVATE'), 409), (RuntimeError('PRIVATE'), 503)]:
            result, _, stream = self.request(failure=failure); self.assertEqual(result[0], status); self.assertNotIn('PRIVATE', json.dumps(result)); stream.assert_not_called()
