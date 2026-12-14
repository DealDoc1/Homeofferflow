"""Owner-scoped durable custom document package draft API."""
import asyncio
import importlib.util
import json
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from lib import custom_document_package

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("package_draft_admin", ROOT / "api" / "admin-dashboard.py")
API = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(API)


class FakeResponse:
    def __init__(self, status, payload):
        self.status_code = status
        self.payload = payload

    def json(self):
        return self.payload


class FakeAsyncClient:
    def __init__(self, response, get_response=None):
        self.response = response
        self.get_response = get_response
        self.calls = []

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        return False

    async def post(self, *args, **kwargs):
        self.calls.append(("post", args, kwargs))
        return self.response

    async def get(self, *args, **kwargs):
        self.calls.append(("get", args, kwargs))
        return self.get_response

    async def patch(self, *args, **kwargs):
        self.calls.append(("patch", args, kwargs))
        return self.response


class CustomDocumentPackageDraftTests(unittest.TestCase):
    def response_row(self, *, version=1, status="draft", sent_at=None):
        return {
            "id": "12345678-1234-5678-1234-567812345678",
            "transaction_type": "buyer", "document_codes": ["TXR-1507"],
            "client_info": {"parties": [{"role": "buyer", "name": "Jordan Buyer", "email": "jordan@example.test"}],
                            "propertyAddress": "123 Main St"},
            "version": version, "status": status, "created_at": "created",
            "updated_at": "updated", "sent_at": sent_at,
            "client_request_id": None,
            "signwell_document_id": "must-not-return" if status in {"sent", "signed", "void", "failed"} else None,
        }

    def draft_data(self):
        return {"transaction": "buyer", "documents": ["TXR-1507"], "clientInfo": {
            "parties": [{"name": " Jordan Buyer ", "email": " JORDAN@example.test "}],
            "propertyAddress": " 123 Main St "}}

    def test_create_persists_normalized_owner_scoped_data_only(self):
        fake = FakeAsyncClient(FakeResponse(201, [self.response_row()]))
        with patch.object(API, "SUPABASE_URL", "https://supabase.example"), \
             patch.object(API, "_headers", return_value={"apikey": "service"}), \
             patch.object(API.httpx, "AsyncClient", return_value=fake):
            result = asyncio.run(API._save_agent_document_package_draft({"id": "agent-7"}, self.draft_data()))
        method, args, kwargs = fake.calls[0]
        self.assertEqual(method, "post")
        self.assertEqual(kwargs["json"]["agent_user_id"], "agent-7")
        self.assertEqual(kwargs["json"]["client_info"]["parties"][0]["name"], "Jordan Buyer")
        self.assertEqual(kwargs["json"]["client_info"]["propertyAddress"], "123 Main St")
        self.assertEqual(kwargs["json"]["status"], "draft")
        self.assertIsNone(kwargs["json"]["client_request_id"])
        self.assertNotIn("signwell_document_id", kwargs["json"])
        self.assertEqual(result["version"], 1)
        self.assertTrue(result["saved"])
        self.assertFalse(result["sent"])

    def test_create_persists_client_request_key_when_supplied(self):
        request_id = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"
        fake = FakeAsyncClient(FakeResponse(201, [self.response_row()]))
        with patch.object(API, "SUPABASE_URL", "https://supabase.example"), \
             patch.object(API, "_headers", return_value={}), \
             patch.object(API.httpx, "AsyncClient", return_value=fake):
            asyncio.run(API._save_agent_document_package_draft({"id": "agent-7"}, {
                **self.draft_data(), "clientRequestId": request_id,
            }))
        self.assertEqual(fake.calls[0][2]["json"]["client_request_id"], request_id)

    def test_lost_create_response_retry_returns_same_draft_for_same_owner_and_payload(self):
        request_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        existing = self.response_row()
        existing["client_request_id"] = request_id
        data = {**self.draft_data(), "clientRequestId": request_id}
        fake = FakeAsyncClient(FakeResponse(409, {"message": "duplicate key"}), FakeResponse(200, [existing]))
        with patch.object(API, "SUPABASE_URL", "https://supabase.example"), \
             patch.object(API, "_headers", return_value={"apikey": "service"}), \
             patch.object(API.httpx, "AsyncClient", return_value=fake):
            result = asyncio.run(API._save_agent_document_package_draft({"id": "agent-7"}, data))
        self.assertEqual([call[0] for call in fake.calls], ["post", "get"])
        self.assertEqual(fake.calls[0][2]["json"]["client_request_id"], request_id)
        self.assertIn("agent_user_id=eq.agent-7", fake.calls[1][1][0])
        self.assertIn(f"client_request_id=eq.{request_id}", fake.calls[1][1][0])
        self.assertEqual(result["id"], existing["id"])
        self.assertEqual(result["clientInfo"], existing["client_info"])
        self.assertFalse(result["deliveryTracked"])
        self.assertFalse(result["sent"])

    def test_idempotency_key_cannot_replay_a_different_package_payload(self):
        request_id = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
        existing = self.response_row()
        existing["client_request_id"] = request_id
        existing["client_info"]["parties"][0]["name"] = "Other Buyer"
        fake = FakeAsyncClient(FakeResponse(409, {}), FakeResponse(200, [existing]))
        with patch.object(API, "SUPABASE_URL", "https://supabase.example"), \
             patch.object(API, "_headers", return_value={}), \
             patch.object(API.httpx, "AsyncClient", return_value=fake), \
             self.assertRaisesRegex(PermissionError, "different package"):
            asyncio.run(API._save_agent_document_package_draft({"id": "agent-7"}, {
                **self.draft_data(), "clientRequestId": request_id,
            }))
        self.assertEqual([call[0] for call in fake.calls], ["post", "get"])

    def test_update_rejects_create_idempotency_key(self):
        data = {**self.draft_data(), "packageId": self.response_row()["id"], "version": 1,
                "clientRequestId": "cccccccc-cccc-4ccc-8ccc-cccccccccccc"}
        with self.assertRaisesRegex(ValueError, "cannot reuse a create request ID"):
            asyncio.run(API._save_agent_document_package_draft({"id": "agent-7"}, data))

    def test_iabs_selection_binds_only_its_owner_record_identity_to_the_private_draft(self):
        data = {**self.draft_data(), "documents": ["TXR-1507", "IABS"]}
        iabs_row = {"id": "owner-iabs-record", "updated_at": "2026-10-29T12:00:00Z"}
        saved = self.response_row()
        saved["document_codes"] = ["TXR-1507", "IABS"]
        saved["client_info"]["profileDocuments"] = {
            "IABS": {"id": iabs_row["id"], "updatedAt": iabs_row["updated_at"]}
        }
        fake = FakeAsyncClient(FakeResponse(201, [saved]))
        with patch.object(API, "_agent_iabs_profile_record", AsyncMock(return_value=iabs_row)) as read_iabs, \
             patch.object(API, "SUPABASE_URL", "https://supabase.example"), \
             patch.object(API, "_headers", return_value={"apikey": "service"}), \
             patch.object(API.httpx, "AsyncClient", return_value=fake):
            result = asyncio.run(API._save_agent_document_package_draft({"id": "agent-7"}, data))
        read_iabs.assert_awaited_once_with({"id": "agent-7"})
        stored = fake.calls[0][2]["json"]["client_info"]
        self.assertEqual(stored["profileDocuments"], {"IABS": {"id": iabs_row["id"], "updatedAt": iabs_row["updated_at"]}})
        self.assertNotIn("storage_path", json.dumps(stored))
        self.assertEqual(result["clientInfo"]["profileDocuments"], stored["profileDocuments"])

    def test_update_is_owner_scoped_uses_expected_version_and_refuses_stale_write(self):
        fake = FakeAsyncClient(FakeResponse(200, [self.response_row(version=5)]))
        data = {**self.draft_data(), "packageId": self.response_row()["id"], "version": 4}
        with patch.object(API, "SUPABASE_URL", "https://supabase.example"), \
             patch.object(API, "_headers", return_value={}), \
             patch.object(API.httpx, "AsyncClient", return_value=fake):
            result = asyncio.run(API._save_agent_document_package_draft({"id": "agent-7"}, data))
        method, args, kwargs = fake.calls[0]
        self.assertEqual(method, "patch")
        self.assertIn("agent_user_id=eq.agent-7", args[0])
        self.assertIn("version=eq.4", args[0])
        self.assertIn("status=eq.draft", args[0])
        self.assertIn("signwell_document_id=is.null", args[0])
        self.assertIn("sent_at=is.null", args[0])
        self.assertIn("signwell_delivery_journal=is.null", args[0])
        self.assertEqual(kwargs["json"]["version"], 5)
        self.assertNotIn("client_request_id", kwargs["json"])
        self.assertEqual(result["version"], 5)

        fake = FakeAsyncClient(FakeResponse(200, []))
        with patch.object(API, "SUPABASE_URL", "https://supabase.example"), \
             patch.object(API, "_headers", return_value={}), \
             patch.object(API.httpx, "AsyncClient", return_value=fake), \
             self.assertRaisesRegex(PermissionError, "changed or is unavailable"):
            asyncio.run(API._save_agent_document_package_draft({"id": "agent-7"}, data))

    def test_read_scopes_by_owner_and_never_returns_provider_identifiers(self):
        row = self.response_row(status="signed", sent_at="sent")
        with patch.object(API, "_get", AsyncMock(return_value=[row])) as get:
            result = asyncio.run(API._get_agent_document_package_draft({"id": "agent-7"}, row["id"]))
        self.assertIn("agent_user_id=eq.agent-7", get.await_args.args[0])
        self.assertIn("sent_at", get.await_args.args[0])
        self.assertIn("signwell_document_id", get.await_args.args[0])
        self.assertTrue(result["sent"])
        self.assertTrue(result["deliveryTracked"])
        self.assertNotIn("signwell_document_id", result)

    def test_read_exposes_only_pending_creation_flag_not_private_attempt_data(self):
        for journal, document_id, expected in [(None, None, False),
                ({'phase': 'creating', 'attempt_id': 'PRIVATE', 'recipients': [{'email': 'PRIVATE'}]}, None, True),
                ({'phase': 'creating'}, 'PRIVATE', False), ({'phase': 'prepared'}, None, False), ('PRIVATE', None, False)]:
            row = {**self.response_row(), 'signwell_delivery_journal': journal, 'signwell_document_id': document_id}
            with self.subTest(expected=expected), patch.object(API, '_get', AsyncMock(return_value=[row])) as get:
                result = asyncio.run(API._get_agent_document_package_draft({'id': 'agent-7'}, row['id']))
            self.assertIs(result['creationPending'], expected)
            self.assertIn('agent_user_id=eq.agent-7', get.await_args.args[0])
            self.assertNotIn('signwell_delivery_journal', result); self.assertNotIn('PRIVATE', str(result))

    def test_recent_draft_list_is_bounded_owner_scoped_and_omits_email(self):
        row = self.response_row()
        row["status"] = "signed"
        row["signwell_status"] = "completed"
        with patch.object(API, "_get", AsyncMock(return_value=[row])) as get:
            result = asyncio.run(API._list_agent_document_package_drafts({"id": "agent-7"}))
        query = get.await_args.args[0]
        self.assertIn("agent_user_id=eq.agent-7", query)
        self.assertIn("limit=25", query)
        self.assertEqual(result[0]["clientNames"], ["Jordan Buyer"])
        self.assertEqual(result[0]["status"], "signed")
        self.assertEqual(result[0]["signwellStatus"], "completed")
        self.assertNotIn("clientInfo", result[0])
        self.assertNotIn("email", json.dumps(result[0]))


    def test_saved_draft_routes_require_auth_and_reject_browser_control_fields(self):
        payload = {"action": "save_agent_document_package_draft", **self.draft_data(), "status": "sent"}
        body = json.dumps(payload).encode()
        request = SimpleNamespace(path="/api/admin-dashboard", headers={
            "authorization": "Bearer fictional", "Content-Length": str(len(body))}, rfile=BytesIO(body))
        with patch.object(API, "SUPABASE_URL", "https://private.example"), \
             patch.object(API, "SUPABASE_SERVICE_ROLE_KEY", "service"), \
             patch.object(API, "_verified_user", AsyncMock(return_value=None)), \
             patch.object(API, "_json") as respond:
            API.handler.do_POST(request)
        self.assertEqual(respond.call_args.args[1], 401)

        request = SimpleNamespace(path="/api/admin-dashboard", headers={
            "authorization": "Bearer fictional", "Content-Length": str(len(body))}, rfile=BytesIO(body))
        with patch.object(API, "SUPABASE_URL", "https://private.example"), \
             patch.object(API, "SUPABASE_SERVICE_ROLE_KEY", "service"), \
             patch.object(API, "_verified_user", AsyncMock(return_value={"id": "agent-7"})), \
             patch.object(API, "_is_platform_admin", AsyncMock(side_effect=AssertionError("unexpected admin gate"))), \
             patch.object(API, "_json") as respond:
            API.handler.do_POST(request)
        self.assertEqual(respond.call_args.args[1], 400)
        self.assertIn("client details only", respond.call_args.args[2]["error"])

    def test_authenticated_save_route_creates_draft_without_admin_gate(self):
        payload = {"action": "save_agent_document_package_draft", **self.draft_data()}
        body = json.dumps(payload).encode()
        request = SimpleNamespace(path="/api/admin-dashboard", headers={
            "authorization": "Bearer fictional", "Content-Length": str(len(body))}, rfile=BytesIO(body))
        fake = FakeAsyncClient(FakeResponse(201, [self.response_row()]))
        with patch.object(API, "SUPABASE_URL", "https://private.example"), \
             patch.object(API, "SUPABASE_SERVICE_ROLE_KEY", "service"), \
             patch.object(API, "_verified_user", AsyncMock(return_value={"id": "agent-7"})), \
             patch.object(API, "_is_platform_admin", AsyncMock(side_effect=AssertionError("unexpected admin gate"))), \
             patch.object(API, "_headers", return_value={"apikey": "service"}), \
             patch.object(API.httpx, "AsyncClient", return_value=fake), \
             patch.object(API, "_json") as respond:
            API.handler.do_POST(request)
        self.assertEqual(respond.call_args.args[1], 201)
        self.assertTrue(respond.call_args.args[2]["draft"]["saved"])
        self.assertFalse(respond.call_args.args[2]["draft"]["sent"])

    def test_authenticated_save_route_accepts_optional_create_request_key(self):
        payload = {"action": "save_agent_document_package_draft", **self.draft_data(),
                   "clientRequestId": "dddddddd-dddd-4ddd-8ddd-dddddddddddd"}
        body = json.dumps(payload).encode()
        request = SimpleNamespace(path="/api/admin-dashboard", headers={
            "authorization": "Bearer fictional", "Content-Length": str(len(body))}, rfile=BytesIO(body))
        fake = FakeAsyncClient(FakeResponse(201, [self.response_row()]))
        with patch.object(API, "SUPABASE_URL", "https://private.example"), \
             patch.object(API, "SUPABASE_SERVICE_ROLE_KEY", "service"), \
             patch.object(API, "_verified_user", AsyncMock(return_value={"id": "agent-7"})), \
             patch.object(API, "_is_platform_admin", AsyncMock(side_effect=AssertionError("unexpected admin gate"))), \
             patch.object(API, "_headers", return_value={"apikey": "service"}), \
             patch.object(API.httpx, "AsyncClient", return_value=fake), \
             patch.object(API, "_json") as respond:
            API.handler.do_POST(request)
        self.assertEqual(respond.call_args.args[1], 201)

    def test_uncertain_save_returns_recovery_guidance_without_retry_or_private_error(self):
        payload = {"action": "save_agent_document_package_draft", **self.draft_data(),
                   "clientRequestId": "dddddddd-dddd-4ddd-8ddd-dddddddddddd"}
        body = json.dumps(payload).encode()
        for error in (API.httpx.ReadTimeout("private backend details"), RuntimeError("private backend details")):
            with self.subTest(error=type(error).__name__):
                request = SimpleNamespace(path="/api/admin-dashboard", headers={
                    "authorization": "Bearer fictional", "Content-Length": str(len(body))}, rfile=BytesIO(body))
                with patch.object(API, "SUPABASE_URL", "https://private.example"), \
                     patch.object(API, "SUPABASE_SERVICE_ROLE_KEY", "service"), \
                     patch.object(API, "_verified_user", AsyncMock(return_value={"id": "agent-7"})), \
                     patch.object(API, "_save_agent_document_package_draft", AsyncMock(side_effect=error)) as save, \
                     patch.object(API, "_json") as respond:
                    API.handler.do_POST(request)
                save.assert_awaited_once()
                self.assertEqual(respond.call_args.args[1], 503)
                message = respond.call_args.args[2]["error"]
                self.assertIn("Reopen your recent packages", message)
                self.assertNotIn("private", message)

    def test_reopen_and_recent_list_routes_are_owned_authenticated_agent_actions(self):
        package_id = self.response_row()["id"]
        for action, payload, helper, result_key, result in (
            ("get_agent_document_package_draft", {"packageId": package_id},
             "_get_agent_document_package_draft", "draft", {"id": package_id}),
            ("list_agent_document_package_drafts", {},
             "_list_agent_document_package_drafts", "drafts", [{"id": package_id}]),
        ):
            for signed_in in (False, True):
                with self.subTest(action=action, signed_in=signed_in):
                    body = json.dumps({"action": action, **payload}).encode()
                    request = SimpleNamespace(path="/api/admin-dashboard", headers={
                        "authorization": "Bearer fictional", "Content-Length": str(len(body))}, rfile=BytesIO(body))
                    user = {"id": "agent-7"} if signed_in else None
                    with patch.object(API, "SUPABASE_URL", "https://private.example"), \
                         patch.object(API, "SUPABASE_SERVICE_ROLE_KEY", "service"), \
                         patch.object(API, "_verified_user", AsyncMock(return_value=user)), \
                         patch.object(API, "_is_platform_admin", AsyncMock(side_effect=AssertionError("unexpected admin gate"))), \
                         patch.object(API, helper, AsyncMock(return_value=result)) as load, \
                         patch.object(API, "_json") as respond:
                        API.handler.do_POST(request)
                    self.assertEqual(respond.call_args.args[1], 200 if signed_in else 401)
                    if signed_in:
                        self.assertEqual(respond.call_args.args[2][result_key], result)
                        self.assertEqual(load.await_args.args[0], user)
                    else:
                        load.assert_not_awaited()

    def test_retry_of_a_completed_create_returns_delivery_state_without_another_insert(self):
        row = self.response_row(status="signed", sent_at="sent")
        fake = FakeAsyncClient(FakeResponse(409, {}), FakeResponse(200, [row]))
        with patch.object(API, "SUPABASE_URL", "https://supabase.example"), \
             patch.object(API, "_headers", return_value={}), \
             patch.object(API.httpx, "AsyncClient", return_value=fake):
            result = asyncio.run(API._save_agent_document_package_draft({"id": "agent-7"}, {
                **self.draft_data(), "clientRequestId": "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"}))
        self.assertEqual([call[0] for call in fake.calls], ["post", "get"])
        self.assertEqual(result["status"], "signed")
        self.assertTrue(result["sent"])
        self.assertTrue(result["deliveryTracked"])
        self.assertNotIn("must-not-return", json.dumps(result))

    def test_migration_protects_private_agent_owned_rows(self):
        sql = (ROOT / "supabase" / "migrations" / "20261023231729_custom_document_packages.sql").read_text()
        self.assertIn("enable row level security", sql.lower())
        self.assertIn("revoke all on table public.hof_custom_document_packages from public", sql)
        self.assertIn("revoke all on table public.hof_custom_document_packages from anon", sql)
        self.assertIn("revoke all on table public.hof_custom_document_packages from authenticated", sql)
        self.assertNotIn("grant select on table public.hof_custom_document_packages to authenticated", sql)
        self.assertIn("grant all on table public.hof_custom_document_packages to service_role", sql)
        self.assertIn("version integer not null default 1", sql)
        self.assertIn("client_request_id uuid", sql)
        self.assertIn("hof_custom_document_packages_agent_request_idx", sql)


if __name__ == "__main__":
    unittest.main()
