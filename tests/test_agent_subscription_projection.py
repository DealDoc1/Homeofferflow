"""Dependency-free contract checks for the agent subscription API projection."""
import asyncio
import importlib.util
import json
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from lib import agent_subscription

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("agent_subscription_admin", ROOT / "api" / "admin-dashboard.py")
API = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(API)


class AgentSubscriptionProjectionTests(unittest.TestCase):
    user = {"id": "11111111-1111-4111-8111-111111111111", "email": "agent@example.com"}

    def test_existing_subscription_returns_only_billing_display_fields(self):
        row = {
            "role": "investor", "plan": "investor_pro", "status": "trialing", "packet_limit": 15,
            "trial_ends_at": "2026-12-01T00:00:00Z", "current_period_end": "2026-12-01T00:00:00Z",
            "cancel_at_period_end": False, "cancel_at": None,
            "user_id": self.user["id"], "stripe_customer_id": "secret-customer", "stripe_subscription_id": "secret-subscription",
        }
        paths = []

        async def get_rows(path):
            paths.append(path)
            return [row]

        result = asyncio.run(agent_subscription.load_subscription(self.user, get_rows))
        self.assertEqual(result, {key: row[key] for key in agent_subscription.DISPLAY_FIELDS})
        self.assertNotIn("stripe_customer_id", result)
        self.assertNotIn("user_id", result)
        self.assertIn("user_id=eq." + self.user["id"], paths[0])
        self.assertIn("&limit=2", paths[0])

    def test_missing_subscription_stays_missing_and_performs_read_only_lookup(self):
        paths = []

        async def get_rows(path):
            paths.append(path)
            return []

        result = asyncio.run(agent_subscription.load_subscription(self.user, get_rows))
        self.assertIsNone(result)
        self.assertEqual(len(paths), 1)

    def test_duplicate_rows_fail_closed(self):
        async def get_rows(_path):
            return [{}, {}]

        with self.assertRaisesRegex(RuntimeError, "could not be loaded"):
            asyncio.run(agent_subscription.load_subscription(self.user, get_rows))

    def test_invalid_verified_identity_never_queries_database(self):
        queried = []

        async def get_rows(path):
            queried.append(path)
            return []

        with self.assertRaisesRegex(ValueError, "Sign in again"):
            asyncio.run(agent_subscription.load_subscription({"id": "not-a-uuid"}, get_rows))
        self.assertEqual(queried, [])

    def test_signed_in_route_rejects_client_supplied_identity_or_billing_values(self):
        response, load = self._post(
            {"action": "load_agent_subscription", "user_id": "another-user"}, self.user
        )
        self.assertEqual(response[0], 400)
        load.assert_not_called()

    def _post(self, payload, user, failure=None):
        raw = json.dumps(payload).encode()
        handler = SimpleNamespace(path="/api/admin-dashboard", headers={
            "authorization": "Bearer session-token", "Content-Length": str(len(raw))}, rfile=BytesIO(raw))
        with patch.object(API, "SUPABASE_URL", "https://private.example"), \
             patch.object(API, "SUPABASE_SERVICE_ROLE_KEY", "service-role"), \
             patch.object(API, "_verified_user", AsyncMock(return_value=user)), \
             patch.object(API, "_agent_subscription", AsyncMock(return_value={"status": "active"}, side_effect=failure)) as load, \
             patch.object(API, "_json") as respond:
            API.handler.do_POST(handler)
            return respond.call_args.args[1:], load

    def test_store_failure_is_sanitized_and_recoverable(self):
        response, load = self._post({"action": "load_agent_subscription"}, self.user,
                                    RuntimeError("PRIVATE_BILLING_DETAILS"))
        self.assertEqual(response[0], 503)
        self.assertNotIn("PRIVATE", str(response))
        load.assert_awaited_once_with(self.user)

    def test_route_authenticates_and_passes_only_the_verified_user(self):
        response, load = self._post({"action": "load_agent_subscription"}, None)
        self.assertEqual(response[0], 401)
        load.assert_not_called()
        response, load = self._post({"action": "load_agent_subscription"}, self.user)
        self.assertEqual(response, (200, {"ok": True, "subscription": {"status": "active"}}))
        load.assert_awaited_once_with(self.user)


if __name__ == "__main__":
    unittest.main()
