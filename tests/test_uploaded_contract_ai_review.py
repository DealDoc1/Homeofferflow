from io import BytesIO
import json
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

from lib import contract_ai_review as contract
from tests.test_ai_review_server_endpoint import MODULE as api

AGENT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"


class UploadedContractReviewTests(unittest.TestCase):
    def test_response_schema_uses_google_rest_schema_type_enums(self):
        # Google's public v1beta discovery Schema.type enum, inspected Nov 28.
        # responseSchema is the typed Google Schema, not arbitrary JSON Schema.
        # https://generativelanguage.googleapis.com/$discovery/rest?version=v1beta
        allowed = {'STRING', 'NUMBER', 'INTEGER', 'BOOLEAN', 'ARRAY', 'OBJECT', 'NULL'}

        def check(node):
            self.assertIn(node['type'], allowed)
            for child in node.get('properties', {}).values():
                check(child)
            if 'items' in node:
                check(node['items'])

        check(contract.RESPONSE_SCHEMA)
        self.assertEqual(contract.RESPONSE_SCHEMA['properties']['form']['enum'],
                         ['texas_resale', 'unsupported', 'unreadable'])
        row = contract.RESPONSE_SCHEMA['properties']['checks']['items']
        self.assertEqual(row['properties']['status']['enum'], list(contract.STATUSES))

    def test_uploads_remain_disabled_until_explicitly_enabled_with_a_gemini_key(self):
        for environment, expected in (
            ({"GEMINI_API_KEY": "fixture"}, False),
            ({"ENABLE_GEMINI_CONTRACT_REVIEW": "true", "GOOGLE_API_KEY": "fixture"}, False),
            ({"ENABLE_GEMINI_CONTRACT_REVIEW": "true", "GEMINI_API_KEY": " "}, False),
            ({"ENABLE_GEMINI_CONTRACT_REVIEW": "true", "GEMINI_API_KEY": "fixture"}, True),
        ):
            with self.subTest(expected=expected), patch.dict(api.os.environ, environment, clear=True):
                self.assertIs(api._contract_review_enabled(), expected)

    def request(self, pdf=b"%PDF-fictional", **headers):
        return SimpleNamespace(
            path="/api/ai-offer-review?mode=contract-review",
            headers={
                "Authorization": "Bearer fictional-agent",
                "Content-Type": "application/pdf",
                "Content-Length": str(len(pdf)),
                "X-HOF-Contract-Consent": "true",
                **headers,
            },
            rfile=BytesIO(pdf),
        )

    def test_disabled_feature_never_reads_or_forwards_a_file(self):
        request = self.request()
        with patch.object(api, "_contract_review_enabled", return_value=False), \
                patch.object(api, "_verified_user") as identity, patch.object(api, "_json_response") as send:
            api.handler.do_POST(request)
        self.assertEqual(send.call_args.args[1], 503)
        self.assertEqual(request.rfile.tell(), 0)
        identity.assert_not_called()

    def test_agent_and_consent_gates_run_before_pdf_read(self):
        cases = (
            (None, False, {}, 401),
            ({"id": AGENT}, False, {}, 403),
            ({"id": AGENT}, True, {"X-HOF-Contract-Consent": "false"}, 400),
            ({"id": AGENT}, True, {"Content-Length": str(contract.MAX_PDF_BYTES + 1)}, 413),
            ({"id": AGENT}, True, {"Content-Type": "text/plain"}, 415),
        )
        for user, role, headers, expected in cases:
            with self.subTest(status=expected):
                request = self.request(**headers)
                with patch.object(api, "_contract_review_enabled", return_value=True), \
                        patch.object(api, "_verified_user", return_value=user), \
                        patch.object(api, "_contract_review_role", return_value=role), \
                        patch.object(api, "_contract_review_allowance") as allowance, \
                        patch.object(api, "_json_response") as send:
                    api.handler.do_POST(request)
                self.assertEqual(request.rfile.tell(), 0)
                self.assertEqual(send.call_args.args[1], expected)
                allowance.assert_not_called()

    def test_status_endpoint_never_consumes_review_quota(self):
        with patch.object(api, "_contract_review_enabled", return_value=True), \
                patch.object(api, "_verified_user", return_value={"id": AGENT}), \
                patch.object(api, "_contract_review_role", return_value=True), \
                patch.object(api, "_contract_review_allowance") as allowance, \
                patch.object(api, "_json_response") as send:
            api.handler.do_GET(self.request())
        self.assertEqual(send.call_args.args[1:], (200, {"available": True}))
        allowance.assert_not_called()

    def test_valid_file_reaches_gemini_once_and_only_after_quota(self):
        pdf = (Path(__file__).with_name("fixtures") / "trec_39_11_source.pdf").read_bytes()
        pages = contract.pdf_page_count(pdf)
        for allowed, expected in ((True, 200), (False, 429)):
            with self.subTest(allowed=allowed), patch.dict(api.os.environ, {"GEMINI_API_KEY": "fictional-key"}), \
                    patch.object(api, "_contract_review_enabled", return_value=True), \
                    patch.object(api, "_verified_user", return_value={"id": AGENT}), \
                    patch.object(api, "_contract_review_role", return_value=True), \
                    patch.object(api, "_contract_review_allowance", return_value=allowed) as allowance, \
                    patch.object(contract, "review_pdf", return_value={"form": "unsupported"}) as review, \
                    patch.object(api, "_json_response") as send:
                api.handler.do_POST(self.request(pdf))
                self.assertEqual(send.call_args.args[1], expected)
                allowance.assert_called_once_with(AGENT)
                if allowed:
                    review.assert_called_once_with(pdf, pages, api_key="fictional-key")
                else:
                    review.assert_not_called()

    def test_allowance_is_per_agent_and_project_and_fails_closed_on_bad_results(self):
        response = Mock()
        response.json.return_value = True
        with patch.object(api.httpx, "post", return_value=response) as post:
            self.assertTrue(api._contract_review_allowance(AGENT))
            calls = [call.kwargs["json"] for call in post.call_args_list]
            self.assertEqual([call["p_limit"] for call in calls], [4, 30])
            self.assertNotEqual(calls[0]["p_key"], calls[1]["p_key"])
            self.assertTrue(all(len(call["p_key"]) == 64 for call in calls))
            response.json.return_value = "true"
            with self.assertRaises(ValueError):
                api._contract_review_allowance(AGENT)

    def test_gemini_transport_has_no_remote_files_or_tools_and_checks_page_references(self):
        rows = [
            {"key": key, "status": "needs_review", "page": 1, "note": "Verify original."}
            for key in contract.CHECK_LABELS
        ]
        data = {"form": "texas_resale", "checks": rows}
        response = Mock()
        response.json.return_value = {"candidates": [{"finishReason": "STOP", "content": {
            "parts": [{"text": json.dumps(data)}]
        }}]}
        with patch.object(contract.httpx, "post", return_value=response) as post:
            result = contract.review_pdf(b"fixture", 1, api_key="fixture-secret")
        post.assert_called_once()
        self.assertNotIn("fixture-secret", post.call_args.args[0])
        self.assertTrue(post.call_args.args[0].endswith("/gemini-3.1-flash-lite:generateContent"))
        body = post.call_args.kwargs["json"]
        self.assertNotIn("tools", body)
        self.assertEqual(body["generationConfig"]["maxOutputTokens"], 1600)
        self.assertEqual(body["generationConfig"]["responseSchema"], contract.RESPONSE_SCHEMA)
        self.assertEqual(body["generationConfig"]["responseSchema"]["type"], 'OBJECT')
        self.assertEqual(body["generationConfig"]["thinkingConfig"], {"thinkingLevel": "MINIMAL"})
        self.assertIn("inlineData", body["contents"][0]["parts"][0])
        self.assertEqual(result["checks"][0]["page"], 1)
        rows[0]["page"] = 2
        with self.assertRaises(ValueError):
            contract._normalize_review(data, 1)
        rows[0]["page"] = 0
        with self.assertRaises(ValueError):
            contract._normalize_review(data, 1)

    def test_mislabeled_and_malformed_pdfs_are_rejected(self):
        for data in (b"<html>not a pdf</html>", b"%PDF-incomplete"):
            with self.subTest(data=data), self.assertRaises(ValueError):
                contract.pdf_page_count(data)


class StandardResaleReviewCapacityTests(unittest.TestCase):
    def test_standard_product_packet_reaches_review_without_size_rejection(self):
        from tests.test_controlled_launch import configure_local_forms, minimal_offer, adapter
        configure_local_forms()
        pdf = adapter.fill_and_merge_20_19(minimal_offer(
            buyer1='QA ONLY Fictional Buyer', seller='QA ONLY Fictional Seller',
            address='123 Example QA Lane', city='Example City'))
        pages = contract.pdf_page_count(pdf)
        self.assertEqual(pages, 12)
        request = UploadedContractReviewTests().request(pdf)
        with patch.dict(api.os.environ, {'GEMINI_API_KEY': 'offline-key'}), \
                patch.object(api, '_contract_review_enabled', return_value=True), \
                patch.object(api, '_verified_user', return_value={'id': AGENT}), \
                patch.object(api, '_contract_review_role', return_value=True), \
                patch.object(api, '_contract_review_allowance', return_value=True) as quota, \
                patch.object(contract, 'review_pdf', return_value={'form': 'texas_resale'}) as review, \
                patch.object(api, '_json_response') as send:
            api.handler.do_POST(request)
        quota.assert_called_once_with(AGENT)
        review.assert_called_once_with(pdf, pages, api_key='offline-key')
        self.assertEqual(send.call_args.args[1], 200)

    def test_pdf_boundary_remains_bounded_and_ui_matches_server(self):
        pdf = (Path(__file__).with_name('fixtures') / 'trec_39_11_source.pdf').read_bytes()
        at_limit = pdf + b' ' * (contract.MAX_PDF_BYTES - len(pdf))
        self.assertEqual(contract.pdf_page_count(at_limit), 1)
        with self.assertRaisesRegex(ValueError, '3 MB'):
            contract.pdf_page_count(at_limit + b' ')
        html = (Path(__file__).resolve().parents[1] / 'index.html').read_text()
        ui = html.split('  function renderUploadedContractReview(', 1)[1].split('  async function saveAiReviewPlaceholder(', 1)[0]
        self.assertIn('up to 3 MB and 100 pages', ui)
        self.assertIn('pdf.size > 3 * 1024 * 1024', ui)
        self.assertEqual(contract.MAX_PDF_BYTES, 3 * 1024 * 1024)
        self.assertEqual(contract.MAX_PDF_PAGES, 100)


class UploadedContractPageAllowanceTests(unittest.TestCase):
    def test_full_attachment_packet_accepts_100_pages_and_refuses_101_without_model_call(self):
        from pypdf import PdfWriter
        writer=PdfWriter()
        for _ in range(100):writer.add_blank_page(width=612,height=792)
        data=BytesIO();writer.write(data)
        with patch.object(contract.httpx,'post') as model:
            self.assertEqual(contract.pdf_page_count(data.getvalue()),100)
            writer.add_blank_page(width=612,height=792);data=BytesIO();writer.write(data)
            with self.assertRaisesRegex(ValueError,'1 to 100 pages'):contract.pdf_page_count(data.getvalue())
        model.assert_not_called()
