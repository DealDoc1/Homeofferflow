"""Dependency-free contract checks for the agent subscription API projection."""
import asyncio
import importlib.util
import json
from io import BytesIO
from datetime import datetime, timezone, timedelta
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
            return {"effectiveSubscriptionVersion":1,"userId":self.user["id"],"source":"legacy","subscription":row,"verificationRequired":False}

        result = asyncio.run(agent_subscription.load_subscription(self.user, get_rows))
        self.assertEqual(result, {key: row[key] for key in agent_subscription.DISPLAY_FIELDS})
        self.assertNotIn("stripe_customer_id", result)
        self.assertNotIn("user_id", result)
        self.assertEqual(paths, [self.user["id"]])

    def test_missing_subscription_stays_missing_and_performs_read_only_lookup(self):
        paths = []

        async def get_rows(path):
            paths.append(path)
            return {"effectiveSubscriptionVersion":1,"userId":self.user["id"],"source":"none","subscription":None,"verificationRequired":False}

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

    def apple_projection(self, **changes):
        row = {'role':'agent','plan':'agent_starter_monthly','status':'active','packet_limit':10,
               'trial_ends_at':None,'current_period_end':(datetime.now(timezone.utc)+timedelta(hours=1)).isoformat(),
               'cancel_at_period_end':False,'cancel_at':None}
        return {'effectiveSubscriptionVersion':1,'userId':self.user['id'],'source':'apple',
                'verificationRequired':False,'subscription':row,**changes}

    def test_actual_admin_loader_uses_one_owned_read_only_rpc_without_direct_table_fallback(self):
        calls = []
        class Client:
            def __init__(self, **_): pass
            async def __aenter__(self): return self
            async def __aexit__(self, *_): pass
            async def post(_self, url, **options):
                calls.append((url, options))
                return SimpleNamespace(status_code=200, json=lambda:self.apple_projection())
        with patch.object(API.httpx,'AsyncClient',Client),patch.object(API,'SUPABASE_URL','https://fictional.invalid'):
            result=asyncio.run(API._agent_subscription(self.user))
        self.assertEqual(result['status'],'active');self.assertEqual(result['packet_limit'],10)
        self.assertEqual(len(calls),1)
        self.assertEqual(calls[0][0],'https://fictional.invalid/rest/v1/rpc/hof_effective_agent_subscription')
        self.assertEqual(calls[0][1]['json'],{'p_owner':self.user['id']})

    def test_foreign_malformed_expired_or_unconfirmed_effective_reply_is_never_access(self):
        for change in ({'effectiveSubscriptionVersion':True},{'userId':'22222222-2222-4222-8222-222222222222'},
                       {'source':'none'},{'verificationRequired':True},{'subscription':None}):
            with self.subTest(change=change),self.assertRaises(RuntimeError):
                agent_subscription.effective_subscription_result(self.user['id'],self.apple_projection(**change))
        for change in ({'status':'canceled'},{'role':'investor'},{'plan':'other'},{'packet_limit':True},
                       {'packet_limit':11},{'current_period_end':'2000-01-01T00:00:00Z'},
                       {'current_period_end':'2099-01-01T00:00:00'},{'trial_ends_at':'2099-01-01T00:00:00Z'}):
            value=self.apple_projection();value['subscription'].update(change)
            with self.subTest(change=change),self.assertRaises(RuntimeError):
                agent_subscription.effective_subscription_result(self.user['id'],value)

    def test_failed_effective_rpc_does_not_use_legacy_rows_or_leak_transport_details(self):
        call=AsyncMock(side_effect=RuntimeError('PRIVATE_PROVIDER_URL'))
        with self.assertRaises(RuntimeError) as error:
            asyncio.run(agent_subscription.load_subscription(self.user,call))
        call.assert_awaited_once_with(self.user['id'])
        self.assertNotIn('PRIVATE',str(error.exception));self.assertIsNone(error.exception.__cause__)

    def test_unknown_store_state_is_not_missing_subscription_or_a_beta_fallback(self):
        for row in (None,{**self.apple_projection()['subscription'],'status':'canceled'},
                    {**self.apple_projection()['subscription'],'status':'beta'}):
            value=self.apple_projection(source='none' if row is None else 'legacy',
                                        subscription=row,verificationRequired=True)
            call=AsyncMock(return_value=value)
            with self.assertRaises(RuntimeError):asyncio.run(agent_subscription.load_subscription(self.user,call))
            call.assert_awaited_once_with(self.user['id'])
        value=self.apple_projection(source='legacy',verificationRequired=True)
        self.assertEqual(asyncio.run(agent_subscription.load_subscription(self.user,AsyncMock(return_value=value)))['status'],'active')

    def test_google_uses_identical_shared_display_contract_and_rejects_bad_store_access(self):
        value=self.apple_projection(source='google')
        self.assertEqual(agent_subscription.effective_subscription_result(self.user['id'],value),value['subscription'])
        for change in ({'packet_limit':11},{'current_period_end':'2000-01-01T00:00:00Z'},{'plan':'other'},{'status':'canceled'}):
            changed=self.apple_projection(source='google');changed['subscription'].update(change)
            with self.subTest(change=change),self.assertRaises(RuntimeError):
                agent_subscription.effective_subscription_result(self.user['id'],changed)

    def test_route_authenticates_and_passes_only_the_verified_user(self):
        response, load = self._post({"action": "load_agent_subscription"}, None)
        self.assertEqual(response[0], 401)
        load.assert_not_called()
        response, load = self._post({"action": "load_agent_subscription"}, self.user)
        self.assertEqual(response, (200, {"ok": True, "subscription": {"status": "active"}}))
        load.assert_awaited_once_with(self.user)


if __name__ == "__main__":
    unittest.main()
