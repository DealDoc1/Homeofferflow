"""Authenticated package catalog and saved-form matching API contract."""
import asyncio
import importlib.util
from io import BytesIO
import json
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch
from lib import custom_document_package as catalog
ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("package_preparation_admin", ROOT / "api/admin-dashboard.py")
API = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(API)


class CustomPackagePreparationTests(unittest.TestCase):
    def test_prepared_draft_list_is_bounded_owner_scoped_and_omits_emails(self):
        rows = [{"id": "11111111-1111-4111-8111-111111111111", "form_code": "TXR-1507", "client_names": ["Alex Buyer"],
                 "status": "draft", "updated_at": "2026-10-28T00:00:00Z",
                 "agreement_data": {"client_emails": ["private@example.test"]}}]
        with patch.object(API, "_get", AsyncMock(side_effect=[rows, []])) as get:
            code, result = self.request({
                "action": "list_agent_document_package_prepared_drafts",
            }, {"id": "agent-id"})
        self.assertEqual(code, 200)
        self.assertEqual(result["drafts"][0]["formCode"], "TXR-1507")
        self.assertNotIn("private@example.test", json.dumps(result))
        query = get.await_args_list[0].args[0]
        self.assertIn("agent_user_id=eq.agent-id", query)
        self.assertIn("limit=100", query)
        self.assertIn("signwell_document_id=is.null", query)


    def test_prepared_lookup_accepts_optional_package_context_and_rejects_invalid_context(self):
        package_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        user = {"id": "agent-id"}
        with patch.object(API, "_list_agent_document_package_prepared_drafts", AsyncMock(return_value=[])) as lookup:
            code, result = self.request({"action": "list_agent_document_package_prepared_drafts",
                                         "packageId": package_id}, user)
        self.assertEqual(code, 200)
        self.assertEqual(result["drafts"], [])
        self.assertEqual(lookup.await_args.args, (user, package_id))
        with patch.object(API, "_get", AsyncMock()) as get:
            code, _ = self.request({"action": "list_agent_document_package_prepared_drafts",
                                    "packageId": "not-a-package"}, user)
        self.assertEqual(code, 400)
        get.assert_not_awaited()

    def test_prepared_agreement_preflight_is_owner_filtered_and_returns_safe_summary(self):
        agreement_ids = [
            "11111111-1111-4111-8111-111111111111",
            "22222222-2222-4222-8222-222222222222",
        ]
        package_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        package_row = {"id": package_id, "transaction_type": "buyer",
                       "document_codes": ["TXR-1507", "TXR-1506"],
                       "client_info": {"parties": [{"name": "Alex Buyer", "email": "private@example.test"}]},
                       "status": "draft"}
        rows = [
            {"id": agreement_ids[0], "agent_user_id": "agent-id", "brokerage_id": "broker-1",
             "form_code": "TXR-1507", "form_source_id": "source-1", "source_revision": "r1",
             "client_names": ["Alex Buyer"], "agreement_data": {"client_emails": ["private@example.test"]},
             "status": "draft", "signwell_document_id": None},
            {"id": agreement_ids[1], "agent_user_id": "agent-id", "brokerage_id": "broker-1",
             "form_code": "TXR-1506", "form_source_id": "source-2", "source_revision": "r2",
             "client_names": ["Alex Buyer"], "agreement_data": {},
             "status": "draft", "signwell_document_id": None},
        ]
        with patch.object(API, "_get", AsyncMock(side_effect=[ [package_row], rows ])) as get:
            code, result = self.request({
                "action": "validate_agent_document_package_agreements",
                "packageId": package_id,
                "agreementIds": agreement_ids,
            }, {"id": "agent-id"})
        self.assertEqual(code, 200)
        self.assertEqual([item["id"] for item in result["package"]["agreements"]], agreement_ids)
        self.assertFalse(result["package"]["combinedSigningAvailable"])
        self.assertNotIn("agreement_data", result["package"]["agreements"][0])
        self.assertNotIn("private@example.test", json.dumps(result))
        query = get.await_args_list[1].args[0]
        self.assertIn("agent_user_id=eq.agent-id", query)


    def test_prepared_agreement_preflight_rejects_incompatible_saved_drafts(self):
        agreement_ids = [
            "11111111-1111-4111-8111-111111111111",
            "22222222-2222-4222-8222-222222222222",
        ]
        package_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        package_row = {"id": package_id, "transaction_type": "buyer",
                       "document_codes": ["TXR-1507", "TXR-1506"],
                       "client_info": {"parties": [{"name": "Alex Buyer", "email": "alex@example.test"}]},
                       "status": "draft"}
        rows = [
            {"id": agreement_ids[0], "agent_user_id": "agent-id", "brokerage_id": "broker-1",
             "form_code": "TXR-1507", "client_names": ["Alex Buyer"], "agreement_data": {},
             "status": "draft", "signwell_document_id": None},
            {"id": agreement_ids[1], "agent_user_id": "agent-id", "brokerage_id": "broker-1",
             "form_code": "TXR-1506", "client_names": ["Morgan Seller"], "agreement_data": {},
             "status": "draft", "signwell_document_id": None},
        ]
        with patch.object(API, "_get", AsyncMock(side_effect=[[package_row], rows])):
            code, result = self.request({
                "action": "validate_agent_document_package_agreements",
                "packageId": package_id,
                "agreementIds": agreement_ids,
            }, {"id": "agent-id"})
        self.assertEqual(code, 400)
        self.assertIn("same client roles", result["error"])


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


    def test_catalog_and_selection_api_are_signed_in_and_do_not_require_admin_seat(self):
        self.assertEqual(self.request({"action": "get_agent_document_package_catalog"})[0], 401)
        with patch.object(API, "_agent_iabs_profile_record", AsyncMock(return_value={"id": "iabs-id"})):
            code, result = self.request({"action": "get_agent_document_package_catalog"}, {"id": "agent-id"})
        self.assertEqual(code, 200)
        self.assertEqual(result["catalog"]["packageName"], "Custom Document Package")
        self.assertEqual(result["catalog"]["profileDocuments"]["IABS"]["status"], "available")
        code, result = self.request({
            "action": "validate_agent_document_package_selection",
            "transaction": "tenant", "documents": ["TXR-1501"],
        }, {"id": "agent-id"})
        self.assertEqual(code, 200)
        self.assertEqual(result["selection"]["documents"], ["TXR-1501"])
        self.assertFalse(result["selection"]["combinedSigningAvailable"])


    def test_catalog_keeps_other_documents_available_when_iabs_profile_is_missing(self):
        with patch.object(API, "_agent_iabs_profile_record", AsyncMock(side_effect=API.AgentIabsProfileMissing("missing"))):
            code, result = self.request({"action": "get_agent_document_package_catalog"}, {"id": "agent-id"})
        self.assertEqual(code, 200)
        self.assertEqual(result["catalog"]["profileDocuments"]["IABS"]["status"], "needs_setup")


    def test_catalog_reports_malformed_iabs_as_unavailable_not_empty(self):
        with patch.object(API, "_agent_iabs_profile_record", AsyncMock(
            side_effect=ValueError("Your saved IABS profile record is incomplete."))):
            code, result = self.request({"action": "get_agent_document_package_catalog"}, {"id": "agent-id"})
        self.assertEqual(code, 200)
        self.assertEqual(result["catalog"]["profileDocuments"]["IABS"]["status"], "unavailable")


    def test_invalid_api_selection_returns_a_clear_client_error(self):
        code, result = self.request({
            "action": "validate_agent_document_package_selection",
            "transaction": "seller", "documents": ["TREC-55-1"],
        }, {"id": "agent-id"})
        self.assertEqual(code, 400)
        self.assertIn("separate workflow", result["error"])


    def test_draft_validation_api_requires_sign_in_and_returns_normalized_preflight(self):
        payload = {
            "action": "validate_agent_document_package_draft",
            "transaction": "seller", "documents": ["TXR-1506"],
            "clientInfo": {"parties": [{"name": "Jamie Seller", "email": " JAMIE@example.test "}]},
        }
        self.assertEqual(self.request(payload)[0], 401)
        code, result = self.request(payload, {"id": "agent-id"})
        self.assertEqual(code, 200)
        self.assertEqual(result["draft"]["clientInfo"]["parties"][0]["email"], "jamie@example.test")
        self.assertFalse(result["draft"]["saved"])
        self.assertFalse(result["draft"]["sent"])


    def test_draft_validation_api_rejects_browser_packet_content(self):
        code, result = self.request({
            "action": "validate_agent_document_package_draft",
            "transaction": "buyer", "documents": ["TXR-1507"],
            "clientInfo": {"parties": [{"name": "Alex", "email": "a@example.test"}]},
            "pdfBase64": "forged",
        }, {"id": "agent-id"})
        self.assertEqual(code, 400)
        self.assertIn("contact details only", result["error"])


    def test_api_rejects_client_data_and_browser_supplied_packet_content(self):
        code, result = self.request({
            "action": "get_agent_document_package_catalog", "clientEmail": "client@example.test",
        }, {"id": "agent-id"})
        self.assertEqual(code, 400)
        self.assertIn("does not accept client", result["error"])
        code, result = self.request({
            "action": "validate_agent_document_package_selection",
            "transaction": "buyer", "documents": ["TXR-1507"], "pdfBase64": "forged",
        }, {"id": "agent-id"})
        self.assertEqual(code, 400)
        self.assertIn("only a transaction", result["error"])


    def fixture(self, transaction="buyer", **changes):
        package_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        agreement_id = "11111111-1111-4111-8111-111111111111"
        package = {"id": package_id, "transaction_type": transaction,
                   "document_codes": ["TXR-1506"], "status": "draft",
                   "client_info": {"parties": [{"name": "QA Client", "role": transaction}]}}
        agreement = {"id": agreement_id, "agent_user_id": "agent-id", "brokerage_id": "broker-1",
                     "form_code": "TXR-1506", "form_source_id": "source-1", "source_revision": "r1",
                     "client_names": ["QA Client"], "agreement_data": {},
                     "status": "draft", "signwell_document_id": None, **changes}
        return package, agreement

    def test_preflight_handles_all_four_transactions_without_render_or_send(self):
        for transaction in ("buyer", "seller", "tenant", "landlord"):
            with self.subTest(transaction=transaction):
                package, agreement = self.fixture(transaction)
                with patch.object(API, "_get", AsyncMock(side_effect=[[package], [agreement]])), \
                     patch.object(API, "_render_owned_representation_agreement", AsyncMock()) as render, \
                     patch.object(API.httpx, "AsyncClient") as network, \
                     patch.object(API, "TXR_SIGNING_ENABLED", True), \
                     patch.object(API, "SIGNWELL_ENABLED", True), \
                     patch.object(API, "SIGNWELL_API_KEY", "fictional"):
                    code, result = self.request({"action": "validate_agent_document_package_agreements",
                        "packageId": package["id"], "agreementIds": [agreement["id"]]}, {"id": "agent-id"})
                self.assertEqual(code, 200)
                self.assertTrue(result["package"]["compatible"])
                self.assertTrue(result["package"]["combinedSigningAvailable"])
                render.assert_not_awaited()
                network.assert_not_called()

    def test_no_package_match_does_not_read_another_agents_forms(self):
        with patch.object(API, "_get", AsyncMock(return_value=[])) as read:
            code, result = self.request({"action": "validate_agent_document_package_agreements",
                "packageId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
                "agreementIds": ["11111111-1111-4111-8111-111111111111"]}, {"id": "agent-id"})
        self.assertEqual(code, 409)
        read.assert_awaited_once()
        self.assertIn("agent_user_id=eq.agent-id", read.await_args.args[0])
        self.assertNotIn("client_info", result)

    def test_preflight_refuses_an_omitted_selected_document(self):
        package, agreement = self.fixture()
        package["document_codes"].append("TXR-1507")
        with patch.object(API, "_get", AsyncMock(side_effect=[[package], [agreement]])):
            code, result = self.request({"action": "validate_agent_document_package_agreements",
                "packageId": package["id"], "agreementIds": [agreement["id"]]}, {"id": "agent-id"})
        self.assertEqual(code, 400)
        self.assertIn("every document selected", result["error"])

    def test_preflight_refuses_a_saved_form_for_a_different_client(self):
        package, agreement = self.fixture(client_names=["Different Client"])
        with patch.object(API, "_get", AsyncMock(side_effect=[[package], [agreement]])):
            code, result = self.request({"action": "validate_agent_document_package_agreements",
                "packageId": package["id"], "agreementIds": [agreement["id"]]}, {"id": "agent-id"})
        self.assertEqual(code, 400)
        self.assertIn("clients saved in this package", result["error"])

    def test_preflight_refuses_a_form_with_an_existing_provider_request(self):
        package, agreement = self.fixture(signwell_document_id="private-provider-id")
        with patch.object(API, "_get", AsyncMock(side_effect=[[package], [agreement]])):
            code, result = self.request({"action": "validate_agent_document_package_agreements",
                "packageId": package["id"], "agreementIds": [agreement["id"]]}, {"id": "agent-id"})
        self.assertEqual(code, 400)
        self.assertIn("unsent", result["error"])
        self.assertNotIn("private-provider-id", json.dumps(result))

    def test_new_preparation_actions_require_auth_and_reject_browser_owned_fields(self):
        actions = [
            {"action": "list_agent_document_package_prepared_drafts"},
            {"action": "validate_agent_document_package_agreements",
             "packageId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "agreementIds": []},
        ]
        for payload in actions:
            with self.subTest(action=payload["action"]):
                self.assertEqual(self.request(payload)[0], 401)
                code, _ = self.request({**payload, "agent_user_id": "another-agent"}, {"id": "agent-id"})
                self.assertEqual(code, 400)
