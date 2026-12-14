"""Real private render and recipient resolution; provider calls cannot occur."""
import asyncio
import copy
import json
import subprocess
import unittest
from contextlib import ExitStack
from unittest.mock import AsyncMock, patch
from tests import test_txr_render_send_snapshot as fixture

API = fixture.MODULE


class NativeRepresentationSigningReviewTests(unittest.TestCase):
    def setup_fixture(self, code='TXR-1507', role='associate', count=1, long=False):
        f = fixture.RenderSendFixture(self, code, role, count, long)
        f.row['form_source_id'] = '33333333-3333-4333-8333-333333333333'
        f.source['id'] = f.row['form_source_id']
        return f

    def context(self, f):
        stack = ExitStack()
        stack.enter_context(patch.object(API, '_get', AsyncMock(side_effect=f.lookup)))
        stack.enter_context(patch.object(API, '_get_optional', AsyncMock(return_value=[f.profile])))
        factory = stack.enter_context(patch.object(API.httpx, 'AsyncClient'))
        factory.return_value.__aenter__.return_value = f.client
        return stack

    def review(self, f, **kw):
        return asyncio.run(API._standalone_signing_recipient_preview(fixture.USER, fixture.RECORD_ID,
            review_packet=True, expected_version=f.row['updated_at'], **kw))

    def test_real_renders_and_native_projection_cover_both_forms_roles_counts_and_overflow(self):
        for code in ('TXR-1507', 'TXR-1501'):
            for role in ('associate', 'broker'):
                for count in (1, 2):
                    with self.subTest(code=code, role=role, count=count):
                        f = self.setup_fixture(code, role, count, long=count == 2)
                        with self.context(f):
                            result = self.review(f)
                            pdf, headers = asyncio.run(API._representation_signing_review_pdf(fixture.USER,
                                fixture.RECORD_ID, f.row['updated_at'], result['packetFingerprint']))
                        self.assertTrue(pdf.startswith(b'%PDF'))
                        self.assertEqual(headers['X-HomeOfferFlow-Packet-Fingerprint'], result['packetFingerprint'])
                        self.assertEqual(result['packet']['included'], [code])
                        self.assertFalse(result['applySigningOrder'])
                        self.assertEqual(result['recipients'][-1]['id'], role)
                        self.assertIsNone(f.document)
                        self.assertEqual(f.sends, 0)
                        self.assertEqual(f.client.post.await_count, 0)
                        self.assertEqual(f.client.patch.await_count, 0)
                        script = """import {readFileSync} from 'node:fs';import {projectRepresentationSource,projectRepresentationSigningReview} from './mobile/src/api/representation-drafts.mjs';const x=JSON.parse(readFileSync(0,'utf8'));const a=projectRepresentationSource(x.row,{userId:x.user,agreementId:x.row.id});console.log(JSON.stringify(projectRepresentationSigningReview(x.review,a,x.user)));"""
                        child = subprocess.run(['node', '--input-type=module', '-e', script],
                            input=json.dumps({'row': f.row, 'review': result, 'user': fixture.USER['id']}),
                            text=True, capture_output=True, timeout=15)
                        self.assertEqual(child.returncode, 0, child.stderr)
                        self.assertEqual(json.loads(child.stdout)['packet']['pageCount'], result['packet']['pageCount'])

    def test_version_owner_existing_request_and_render_races_fail_before_provider(self):
        for change in ('owner', 'version', 'provider', 'journal', 'edit', 'deleted', 'form'):
            with self.subTest(change=change):
                f = self.setup_fixture()
                expected = f.row['updated_at']
                if change == 'owner': f.row['agent_user_id'] = 'other'
                if change == 'version': f.row['updated_at'] = '2026-09-19T10:00:00Z'
                if change == 'provider': f.row['signwell_document_id'] = 'retained'
                if change == 'journal': f.row['agreement_data']['_hof_signature_delivery'] = {}
                if change == 'edit': f.edit_during_download = True
                if change == 'form': f.row['form_code'] = 'TXR-1508'
                original = f.get
                async def download(*args, **kwargs):
                    result = await original(*args, **kwargs)
                    if change == 'deleted': f.hide_record = True
                    return result
                f.client.get.side_effect = download
                with self.context(f), self.assertRaises((ValueError, PermissionError)):
                    asyncio.run(API._standalone_signing_recipient_preview(fixture.USER, fixture.RECORD_ID,
                        review_packet=True, expected_version=expected))
                self.assertEqual(f.client.post.await_count, 0)
                self.assertEqual(f.client.patch.await_count, 0)

    def test_pdf_proof_changes_with_contacts_and_source_even_at_same_draft_version(self):
        f = self.setup_fixture()
        with self.context(f):
            first = self.review(f)
            f.profile['agent_name'] = 'Different approved account name'
            changed = self.review(f)
            self.assertNotEqual(first['packetFingerprint'], changed['packetFingerprint'])
            with self.assertRaisesRegex(ValueError, 'packet changed'):
                asyncio.run(API._representation_signing_review_pdf(fixture.USER, fixture.RECORD_ID,
                    f.row['updated_at'], first['packetFingerprint']))

    def test_invalid_version_and_fingerprint_cannot_inject_pdf_headers_or_start_reads(self):
        for version in ('', '2026-12-08', '2026-12-08T12:00:00', '2026-12-08T12:00:00Z\r\nX-Injected: yes'):
            with self.subTest(version=version), patch.object(API, '_get', AsyncMock()) as get:
                with self.assertRaises(ValueError):
                    asyncio.run(API._standalone_signing_recipient_preview(fixture.USER, fixture.RECORD_ID,
                        review_packet=True, expected_version=version))
                get.assert_not_awaited()
        with patch.object(API, '_get', AsyncMock()) as get, self.assertRaises(ValueError):
            asyncio.run(API._representation_signing_review_pdf(fixture.USER, fixture.RECORD_ID,
                '2026-12-08T12:00:00Z', 'bad'))
        get.assert_not_awaited()

    def test_actual_selected_notice_iabs_and_primary_only_keep_the_same_review_pdf_binding(self):
        from tests import test_representation_packet_selection as packages
        for code in ('TXR-1507', 'TXR-1501'):
            for notice, iabs in ((True, True), (True, False), (False, True)):
                with self.subTest(code=code, notice=notice, iabs=iabs):
                    f = packages.PacketFixture(self, code=code, count=1, notice=notice, iabs=iabs)
                    with f.offline():
                        review = self.review(f)
                        pdf, headers = asyncio.run(API._representation_signing_review_pdf(fixture.USER,
                            fixture.RECORD_ID, f.row['updated_at'], review['packetFingerprint']))
                    self.assertTrue(pdf.startswith(b'%PDF'))
                    self.assertEqual(review['packet']['included'], [code] + (['TXR-1506'] if notice else []) + (['IABS'] if iabs else []))
                    self.assertEqual(review['packet']['informationOnly'], ['IABS'] if iabs else [])
                    self.assertEqual(headers['X-HomeOfferFlow-Agreement-Version'], f.row['updated_at'])
                    self.assertEqual(f.client.post.await_count, 0)
                    self.assertEqual(f.client.patch.await_count, 0)

    def test_http_routes_keep_legacy_reads_and_versioned_pdf_separate(self):
        from io import BytesIO
        from types import SimpleNamespace
        from urllib.parse import urlencode
        from unittest.mock import Mock
        for native in (False, True):
            params = {'preview_agreement': fixture.RECORD_ID}
            if native: params.update(review_packet='1', expected_version='2026-12-08T12:00:00Z', packet_fingerprint='a'*64)
            headers = {'X-HomeOfferFlow-Packet-Fingerprint': 'a'*64}
            fake = SimpleNamespace(path='/api/admin-dashboard?' + urlencode(params), headers={'authorization': 'Bearer fictional'})
            legacy = AsyncMock(return_value=b'%PDF-legacy')
            bound = AsyncMock(return_value=(b'%PDF-reviewed', headers))
            output = Mock()
            with patch.object(API, 'SUPABASE_URL', 'https://fictional.example.test'), patch.object(API, 'SUPABASE_SERVICE_ROLE_KEY', 'fictional'), patch.object(API, '_verified_user', AsyncMock(return_value=fixture.USER)), patch.object(API, '_render_representation_draft_preview', legacy), patch.object(API, '_representation_signing_review_pdf', bound), patch.object(API, '_pdf_response', output):
                API.handler.do_GET(fake)
            if native:
                legacy.assert_not_awaited()
                bound.assert_awaited_once_with(fixture.USER, fixture.RECORD_ID, params['expected_version'], 'a'*64)
                self.assertEqual(output.call_args.kwargs, {'review_headers': headers})
            else:
                legacy.assert_awaited_once_with(fixture.USER, fixture.RECORD_ID)
                bound.assert_not_awaited()
                self.assertEqual(output.call_args.kwargs, {})
        fake = SimpleNamespace(send_response=Mock(), send_header=Mock(), end_headers=Mock(), wfile=BytesIO())
        API._pdf_response(fake, b'%PDF-unchanged', 'review.pdf', review_headers=headers)
        self.assertEqual(fake.wfile.getvalue(), b'%PDF-unchanged')
        self.assertIn(('Cache-Control', 'private, no-store'), [c.args for c in fake.send_header.call_args_list])
        self.assertIn(('X-HomeOfferFlow-Packet-Fingerprint', 'a'*64), [c.args for c in fake.send_header.call_args_list])
