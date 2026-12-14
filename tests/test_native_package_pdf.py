"""Exact PDF transport using fictional documents, never a live packet."""
import base64
from copy import deepcopy
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
import json
from threading import Thread
from types import SimpleNamespace
from unittest import IsolatedAsyncioTestCase, TestCase
from unittest.mock import AsyncMock, patch
from urllib.request import urlopen

from lib import native_package_review as service
from tests import test_native_package_review as fixtures
from tests.test_native_document_packages import API, OWNER, PACKAGE


class NativePackagePdfTests(IsolatedAsyncioTestCase):
    def setUp(self):
        self.fixture = fixtures.NativePackageReviewTests(); self.fixture.setUp()

    async def data(self):
        metadata = await self.fixture.run_review()
        return {**fixtures.request(), 'action': 'preview_native_document_package', 'documentIndex': 0,
                'confirmedPackageFingerprint': metadata['packageFingerprint'],
                'expectedSourceVersion': metadata['documents'][0]['sourceVersion']}

    async def preview(self, data):
        return await service.preview({'id': OWNER}, data, read_rows=self.fixture.store.read, prepare=self.fixture.prepare,
            signing_context=API._agent_document_package_signing_context, signing_available=False)

    async def test_original_bytes_headers_and_one_render_are_bound_to_review(self):
        data = await self.data(); self.fixture.prepare.reset_mock()
        content, name, headers = await self.preview(data)
        self.assertEqual(content, self.fixture.bytes); self.assertEqual(name, 'HomeOfferFlow_TXR_1507.pdf')
        self.assertEqual(headers['X-HomeOfferFlow-Packet-Fingerprint'], data['confirmedPackageFingerprint'])
        self.assertEqual(headers['X-HomeOfferFlow-Package-Id'], PACKAGE)
        self.assertEqual(headers['X-HomeOfferFlow-Document-Index'], '0')
        self.assertEqual(headers['X-HomeOfferFlow-Page-Count'], '2')
        self.fixture.prepare.assert_awaited_once(); self.assertEqual(self.fixture.store.posts, [])

    async def test_stale_content_or_source_version_cannot_download(self):
        data = await self.data()
        for change in ({'confirmedPackageFingerprint': 'b' * 64}, {'expectedSourceVersion': '2026-12-08T20:00:00Z'}):
            with self.subTest(change=change), self.assertRaises(PermissionError): await self.preview({**data, **change})
        self.fixture.payload['metadata']['document_content_fingerprints'] = ['b' * 64]
        with self.assertRaises(PermissionError): await self.preview(data)

    async def test_invalid_preview_context_never_renders(self):
        data = await self.data(); self.fixture.prepare.reset_mock()
        for change in ({'documentIndex': True}, {'documentIndex': -1}, {'documentIndex': 8}, {'confirmedPackageFingerprint': 'bad'},
                       {'extra': 'reject'}, {'nativePackageReviewVersion': 2}):
            with self.subTest(change=change), self.assertRaises(ValueError): await self.preview({**data, **change})
        self.fixture.prepare.assert_not_awaited()
        with self.assertRaises(ValueError): await self.preview({**data, 'documentIndex': 1})

    async def test_regenerated_pdf_metadata_can_vary_without_changing_legal_identity(self):
        data = await self.data()
        # A valid comment changes the original byte length without changing its
        # source/content fingerprint, signature fields or number of pages.
        changed = self.fixture.bytes + b'\n% regenerated metadata\n'
        self.fixture.payload['files'][0]['file_base64'] = base64.b64encode(changed).decode()
        content, _, _ = await self.preview(data)
        self.assertEqual(content, changed)

    async def test_second_file_uses_its_own_source_and_original_pdf(self):
        fx = self.fixture; second_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
        fx.forms[0]['agreement_data'] = {}
        fx.forms.append({**deepcopy(fx.forms[0]), 'id': second_id, 'form_code': 'TXR-1506'})
        second_bytes = fixtures.pdf(3)
        fx.payload['files'].append({'name': 'HomeOfferFlow_TXR_1506.pdf', 'file_base64': base64.b64encode(second_bytes).decode()})
        fx.payload['metadata']['form_codes'].append('TXR-1506')
        fx.payload['metadata']['document_content_fingerprints'].append('b' * 64)
        fx.payload['fields'].append([{'api_id': 'second_signature', 'page': 3}])
        data = {**fixtures.request(), 'agreementIds': [fx.forms[0]['id'], second_id]}
        metadata = await fx.run_review(data)
        result = await self.preview({**data, 'action': 'preview_native_document_package', 'documentIndex': 1,
            'confirmedPackageFingerprint': metadata['packageFingerprint'], 'expectedSourceVersion': metadata['documents'][1]['sourceVersion']})
        self.assertEqual(result[0], second_bytes)
        self.assertEqual(result[2]['X-HomeOfferFlow-Source-Id'], second_id)
        self.assertEqual(result[2]['X-HomeOfferFlow-Page-Count'], '3')


class PackagePdfStreamTests(TestCase):
    def test_large_pdf_crosses_local_http_transport_unchanged_without_buffered_json(self):
        content = b'%PDF-1.7\n' + b'% fictional transport padding\n' * 240000 + b'%%EOF\n'
        writes = []; flushes = []
        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                original = self.wfile
                class Output:
                    def write(_, data): writes.append(len(data)); return original.write(data)
                    def flush(_): flushes.append(True); return original.flush()
                self.wfile = Output()
                try: service.stream_pdf(self, content, 'HomeOfferFlow_TXR_1507.pdf', {'X-Test-Binding': 'fictional'})
                finally: self.wfile = original
            def log_message(self, *args): pass
        server = ThreadingHTTPServer(('127.0.0.1', 0), Handler); thread = Thread(target=server.serve_forever, daemon=True); thread.start()
        try:
            with urlopen('http://127.0.0.1:' + str(server.server_port), timeout=5) as response:
                self.assertEqual(response.read(), content)
                self.assertEqual(response.headers['Content-Type'], 'application/pdf')
                self.assertEqual(response.headers['Cache-Control'], 'private, no-store')
                self.assertEqual(response.headers['X-Test-Binding'], 'fictional')
            self.assertGreater(len(content), 5 * 1024 * 1024)
            self.assertLessEqual(max(writes), 64 * 1024); self.assertEqual(len(writes) - 1, len(flushes))  # first write is HTTP headers
        finally: server.shutdown(); server.server_close(); thread.join(timeout=5)

    def test_disconnected_download_stops_without_appending_json_or_retrying(self):
        handler = SimpleNamespace(send_response=lambda _: None, send_header=lambda *args: None, end_headers=lambda: None,
            wfile=SimpleNamespace(write=lambda _: (_ for _ in ()).throw(BrokenPipeError()), flush=lambda: None))
        service.stream_pdf(handler, fixtures.pdf(), 'HomeOfferFlow_TXR_1507.pdf', {})
        self.assertTrue(handler.close_connection)

    def test_preview_route_streams_after_auth_and_maps_stale_review_safely(self):
        body = json.dumps({'action': 'preview_native_document_package'}).encode()
        handler = SimpleNamespace(path='/api/admin-dashboard', headers={'authorization': 'Bearer fictional', 'Content-Length': str(len(body))}, rfile=BytesIO(body))
        result = (fixtures.pdf(), 'HomeOfferFlow_TXR_1507.pdf', {'X-Test': 'fictional'})
        with patch.object(API, 'SUPABASE_URL', 'https://fictional.example'), patch.object(API, 'SUPABASE_SERVICE_ROLE_KEY', 'fictional'), \
             patch.object(API, '_verified_user', AsyncMock(return_value={'id': OWNER})), \
             patch.object(API, '_is_platform_admin', AsyncMock(side_effect=AssertionError('admin gate'))), \
             patch.object(service, 'preview', AsyncMock(return_value=result)), patch.object(service, 'stream_pdf') as stream, patch.object(API, '_json') as respond:
            API.handler.do_POST(handler); stream.assert_called_once_with(handler, *result); respond.assert_not_called()
