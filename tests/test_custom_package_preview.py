"""Package composition and signer-preview API without provider calls."""
import asyncio
import importlib.util
from io import BytesIO
import json
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch
from pypdf import PdfWriter
ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("package_preview_admin", ROOT / "api/admin-dashboard.py")
API = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(API)


class CustomPackagePreviewTests(unittest.TestCase):
    def request(self, payload, user=None):
        body = json.dumps(payload).encode()
        fake = SimpleNamespace(
            path="/api/admin-dashboard",
            headers={"authorization": "Bearer fictional", "Content-Length": str(len(body))},
            rfile=BytesIO(body),
        )
        with patch.object(API, "SUPABASE_URL", "https://private.example"), \
             patch.object(API, "SUPABASE_SERVICE_ROLE_KEY", "fictional"), \
             patch.object(API, "_verified_user", AsyncMock(return_value=user)), \
             patch.object(API, "_is_platform_admin", AsyncMock(side_effect=AssertionError("unexpected admin gate"))), \
             patch.object(API, "_json") as respond:
            API.handler.do_POST(fake)
            return respond.call_args.args[1:]


    def test_iabs_is_appended_to_one_form_without_moving_signature_fields(self):
        package_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        agreement_id = "11111111-1111-4111-8111-111111111111"
        client = {"name": "Alex Buyer", "email": "alex@example.test"}
        package = {
            "id": package_id, "transaction_type": "buyer", "document_codes": ["TXR-1507", "IABS"],
            "client_info": {"parties": [client], "profileDocuments": {
                "IABS": {"id": "iabs-record", "updatedAt": "2026-10-29T12:00:00Z"}}},
            "status": "draft",
        }
        agreement = {
            "id": agreement_id, "form_code": "TXR-1507", "source_revision": "qa-r1",
            "client_names": ["Alex Buyer"], "agreement_data": {"signer_plan": "clients_only"},
        }
        def blank_pdf(page_count):
            writer = PdfWriter()
            for _ in range(page_count):
                writer.add_blank_page(width=612, height=792)
            stream = BytesIO(); writer.write(stream); return stream.getvalue()
        form_pdf, iabs_pdf = blank_pdf(2), blank_pdf(1)
        signature = {"api_id": "client-signature", "type": "signature", "page": 2,
                     "x": 120, "y": 300, "width": 180, "height": 24, "required": True,
                     "recipient_id": "client"}
        recipients = [{"id": "client", "name": "Alex Buyer", "email": "alex@example.test"}]
        async def load(*args): return package_id, package, [agreement]
        with patch.object(API, "_load_agent_document_package_agreements", AsyncMock(side_effect=load)), \
             patch.object(API, "_standalone_signing_recipients", AsyncMock(return_value=recipients)), \
             patch.object(API, "_render_owned_representation_agreement", AsyncMock(return_value=form_pdf)), \
             patch.object(API, "_txr_signwell_fields", return_value=[[signature]]), \
             patch.object(API, "_agent_iabs_profile_pdf", AsyncMock(return_value=(iabs_pdf, {"id": "iabs-record"}))):
            result = asyncio.run(API._prepare_agent_document_package_signing(
                {"id": "agent-id"}, package_id, [agreement_id]
            ))
        payload = result[3]
        self.assertEqual(payload["metadata"]["form_codes"], ["TXR-1507"])
        self.assertEqual(payload["metadata"]["information_document_codes"], ["IABS"])
        self.assertEqual(payload["fields"][0], [signature])
        prepared_pdf = __import__("base64").b64decode(payload["files"][0]["file_base64"])
        from pypdf import PdfReader
        self.assertEqual(len(PdfReader(BytesIO(prepared_pdf)).pages), 3)


    def test_single_representation_form_builds_a_source_bound_signing_request(self):
        package_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        agreement_id = "11111111-1111-4111-8111-111111111111"
        package = {
            "id": package_id, "transaction_type": "buyer", "document_codes": ["TXR-1507"],
            "client_info": {"parties": [{"name": "Alex Buyer", "email": "alex@example.test"}]},
        }
        agreement = {
            "id": agreement_id, "form_code": "TXR-1507", "source_revision": "approved-r1",
            "client_names": ["Alex Buyer"], "agreement_data": {"signer_plan": "clients_and_associate"},
        }
        recipients = [
            {"id": "client", "name": "Alex Buyer", "email": "alex@example.test"},
            {"id": "associate", "name": "Agent One", "email": "agent@example.test"},
        ]
        signature = {"api_id": "client-signature", "type": "signature", "page": 2,
                     "x": 120, "y": 300, "width": 180, "height": 24, "required": True,
                     "recipient_id": "client"}
        with patch.object(API, "_load_agent_document_package_agreements",
                          AsyncMock(return_value=(package_id, package, [agreement]))), \
             patch.object(API, "_standalone_signing_recipients", AsyncMock(return_value=recipients)), \
             patch.object(API, "_render_owned_representation_agreement",
                          AsyncMock(return_value=b"%PDF-single-representation")), \
             patch.object(API, "_txr_signwell_fields", return_value=[[signature]]):
            result = asyncio.run(API._prepare_agent_document_package_signing(
                {"id": "agent-id"}, package_id, [agreement_id]
            ))
        payload = result[3]
        self.assertEqual(payload["metadata"]["form_codes"], ["TXR-1507"])
        self.assertEqual(payload["metadata"]["source_revisions"], ["approved-r1"])
        self.assertEqual(len(payload["files"]), 1)
        self.assertEqual(payload["fields"], [[signature]])
        self.assertEqual(payload["recipients"], recipients)
        self.assertEqual(payload["metadata"]["information_document_codes"], [])


    def test_signing_preview_renders_owned_sources_and_returns_no_send_state(self):
        agreement_ids = [
            "11111111-1111-4111-8111-111111111111",
            "22222222-2222-4222-8222-222222222222",
        ]
        package_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        client = {"name": "Alex Buyer", "email": "alex@example.test"}
        package_row = {"id": package_id, "transaction_type": "buyer",
                       "document_codes": ["TXR-1507", "TXR-1506"],
                       "client_info": {"parties": [client]}, "status": "draft"}
        rows = [
            {"id": agreement_ids[0], "agent_user_id": "agent-id", "brokerage_id": "broker-1",
             "form_code": "TXR-1507", "form_source_id": "source-1", "source_revision": "short-r1",
             "client_names": ["Alex Buyer"], "agreement_data": {"signer_plan": "clients_and_associate"},
             "status": "draft", "signwell_document_id": None},
            {"id": agreement_ids[1], "agent_user_id": "agent-id", "brokerage_id": "broker-1",
             "form_code": "TXR-1506", "form_source_id": "source-2", "source_revision": "notice-r2",
             "client_names": ["Alex Buyer"], "agreement_data": {"signer_plan": "consumers_and_associate"},
             "status": "draft", "signwell_document_id": None},
        ]
        writer = PdfWriter()
        for _ in range(6):
            writer.add_blank_page(width=612, height=792)
        stream = BytesIO(); writer.write(stream); rendered = stream.getvalue()
        recipients = [
            {"id": "1", "name": "Alex Buyer", "email": "alex@example.test"},
            {"id": "associate", "name": "Agent One", "email": "agent@example.test"},
        ]
        with patch.object(API, "_get", AsyncMock(side_effect=[[package_row], rows])) as get, \
             patch.object(API, "_standalone_signing_recipients", AsyncMock(return_value=recipients)) as signer, \
             patch.object(API, "_render_owned_representation_agreement", AsyncMock(return_value=rendered)) as render:
            code, result = self.request({
                "action": "preview_agent_document_package_signing",
                "packageId": package_id, "agreementIds": agreement_ids,
            }, {"id": "agent-id"})
        self.assertEqual(code, 200)
        preview = result["preview"]
        self.assertEqual([item["formCode"] for item in preview["documents"]], ["TXR-1507", "TXR-1506"])
        self.assertTrue(all(item["fieldCount"] > 0 for item in preview["documents"]))
        self.assertEqual(preview["recipients"], recipients)
        self.assertFalse(preview["sent"])
        self.assertFalse(preview["providerRequestCreated"])
        self.assertFalse(preview["combinedSigningAvailable"])
        self.assertEqual(render.await_count, 2)
        self.assertTrue(all(call.kwargs["for_signing"] is True for call in render.await_args_list))
        self.assertEqual(signer.await_count, 2)
        self.assertIn("agent_user_id=eq.agent-id", get.await_args_list[1].args[0])


    def test_single_representation_form_is_accepted_without_iabs(self):
        package_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        agreement_id = "11111111-1111-4111-8111-111111111111"
        client = {"name": "Alex Buyer", "email": "alex@example.test"}
        package = {
            "id": package_id, "transaction_type": "buyer", "status": "draft",
            "document_codes": ["TXR-1507"], "client_info": {"parties": [client]},
        }
        agreement = {
            "id": agreement_id, "agent_user_id": "agent-id", "brokerage_id": "broker-1",
            "form_code": "TXR-1507", "form_source_id": "approved-source",
            "source_revision": "short-r1", "client_names": ["Alex Buyer"],
            "agreement_data": {"signer_plan": "clients_and_associate"},
            "status": "draft", "signwell_document_id": None,
        }
        with patch.object(API, "_get", AsyncMock(side_effect=[[package], [agreement]])) as get:
            loaded_id, loaded_package, agreements = asyncio.run(
                API._load_agent_document_package_agreements(
                    {"id": "agent-id"}, package_id, [agreement_id]
                )
            )
        self.assertEqual(loaded_id, package_id)
        self.assertEqual(loaded_package["document_codes"], ["TXR-1507"])
        self.assertEqual([row["form_code"] for row in agreements], ["TXR-1507"])
        self.assertIn("agent_user_id=eq.agent-id", get.await_args_list[1].args[0])


    def test_preview_requires_auth_and_accepts_only_saved_record_ids(self):
        payload = {'action': 'preview_agent_document_package_signing',
                   'packageId': 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
                   'agreementIds': ['11111111-1111-4111-8111-111111111111']}
        self.assertEqual(self.request(payload)[0], 401)
        with patch.object(API, '_preview_agent_document_package_signing', AsyncMock(return_value={
                'packageId': payload['packageId'], 'sent': False, 'providerRequestCreated': False})) as preview:
            code, result = self.request(payload, {'id': 'agent-id'})
            self.assertEqual(code, 200)
            self.assertFalse(result['preview']['sent'])
            preview.assert_awaited_once_with({'id': 'agent-id'}, payload['packageId'], payload['agreementIds'])
        for forged in ({'pdfBase64': 'forged'}, {'recipients': [{'email': 'forged@example.test'}]},
                       {'agent_user_id': 'different-agent'}):
            with self.subTest(forged=list(forged)), \
                 patch.object(API, '_preview_agent_document_package_signing', AsyncMock()) as preview:
                self.assertEqual(self.request({**payload, **forged}, {'id': 'agent-id'})[0], 400)
                preview.assert_not_awaited()

    def test_appended_notice_source_must_still_match_approved_revision(self):
        agreement = {'form_code': 'TXR-1507', 'client_names': ['QA Client'],
                     'agreement_data': {'document_package': {'documents': [{
                         'form_code': 'TXR-1506', 'form_source_id': 'qa-source', 'source_revision': 'expected'}]}}}
        for sources in ([], [{'source_revision': 'changed'}]):
            with self.subTest(sources=sources), \
                 patch.object(API, '_get', AsyncMock(return_value=sources)) as read, \
                 patch.object(API.httpx, 'AsyncClient') as network:
                with self.assertRaisesRegex(ValueError, 'source changed'):
                    asyncio.run(API._append_representation_package({'id': 'agent-id'}, agreement, b'%PDF', {}))
                query = read.await_args.args[0]
                self.assertIn('status=eq.approved', query)
                self.assertIn('authorization_attested=is.true', query)
                network.assert_not_called()


    def test_package_send_api_is_authenticated_and_accepts_only_saved_record_ids(self):
        payload = {
            "action": "send_agent_document_package",
            "confirmedPackageFingerprint": "a" * 64,
            "packageId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            "agreementIds": [
                "11111111-1111-4111-8111-111111111111",
                "22222222-2222-4222-8222-222222222222",
            ],
        }
        self.assertEqual(self.request(payload)[0], 401)
        with patch.object(API, "_send_agent_document_package", AsyncMock(return_value={
            "packageId": payload["packageId"], "status": "sent", "message": "Signature request sent.",
            "recipientCount": 2, "testMode": True, "recovered": False,
        })) as send:
            code, result = self.request(payload, {"id": "agent-id"})
        self.assertEqual(code, 200)
        self.assertEqual(result["package"]["status"], "sent")
        self.assertEqual(send.await_args.args[0], {"id": "agent-id"})
        self.assertEqual(send.await_args.args[1], payload["packageId"])
        code, result = self.request({**payload, "recipients": [{"email": "forged@example.test"}]}, {"id": "agent-id"})
        self.assertEqual(code, 400)
        self.assertIn("package draft and saved agreement IDs", result["error"])


    def test_package_sender_rebuilds_current_plan_and_uses_package_journal(self):
        package_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        package = {
            "id": package_id, "transaction_type": "buyer", "status": "draft",
            "client_info": {"parties": [{"name": "Alex Buyer", "email": "alex@example.test"}]},
            "version": 3, "updated_at": "2026-10-28T12:00:00Z",
            "signwell_document_id": None, "signwell_delivery_journal": None,
        }
        agreements = [{"id": "11111111-1111-4111-8111-111111111111", "source_revision": "revision-1",
                       "updated_at": "2026-10-28T12:00:00Z"}]
        payload = {"metadata": {"form_codes": ["TXR-1507"]}, "recipients": [{"email": "alex@example.test"}]}
        delivery = {"document_id": "provider-private-id", "document": {"status": "sent"},
                    "state": "sent", "message": "Signature request sent.", "recovered": False}
        with patch.object(API, "TXR_SIGNING_ENABLED", True), \
             patch.object(API, "SIGNWELL_ENABLED", True), \
             patch.object(API, "SIGNWELL_API_KEY", "fictional"), \
             patch.object(API, "_prepare_agent_document_package_signing", AsyncMock(return_value=(package_id, package, agreements, payload))) as prepare, \
             patch.object(API, "_deliver_tracked_signwell_request", AsyncMock(return_value=delivery)) as deliver:
            result = asyncio.run(API._send_agent_document_package({"id": "agent-id"}, package_id, ["one"],
                API.signwell_delivery.request_fingerprint(payload, API._agent_document_package_signing_context(
                    {"id": "agent-id"}, package_id, package, agreements, payload))))
        self.assertEqual(prepare.await_count, 1)
        self.assertEqual(deliver.await_args.args[:4], ({"id": "agent-id"}, "hof_custom_document_packages", package, "signwell_delivery_journal"))
        self.assertEqual(deliver.await_args.args[5], payload)
        self.assertEqual(deliver.await_args.args[6]["source_revisions"], ["revision-1"])
        self.assertEqual(result["status"], "sent")
        self.assertEqual(result["signwellStatus"], "sent")
        self.assertNotIn("provider-private-id", json.dumps(result))


    def test_package_sender_honors_the_existing_txr_signing_gate(self):
        with patch.object(API, "TXR_SIGNING_ENABLED", False), \
             patch.object(API, "_prepare_agent_document_package_signing", AsyncMock()) as prepare, \
             self.assertRaisesRegex(PermissionError, "not available"):
            asyncio.run(API._send_agent_document_package({"id": "agent-id"}, "package", ["one", "two"]))
        prepare.assert_not_awaited()


    def test_uncertain_package_send_returns_safe_recovery_guidance_once(self):
        payload = {'action': 'send_agent_document_package', 'confirmedPackageFingerprint': 'a' * 64,
                   'packageId': 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
                   'agreementIds': ['11111111-1111-4111-8111-111111111111']}
        for error in (API.httpx.ReadTimeout('private provider details'),
                      API.signwell_delivery.DeliveryPending('private provider details')):
            with self.subTest(error=type(error).__name__), \
                 patch.object(API, '_send_agent_document_package', AsyncMock(side_effect=error)) as send:
                code, result = self.request(payload, {'id': 'agent-id'})
            self.assertEqual(code, 503)
            self.assertIn('signature status before trying again', result['error'])
            self.assertNotIn('private', json.dumps(result))
            send.assert_awaited_once()
