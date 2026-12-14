from tests.subscription_checkout_transport import MemoryCheckoutClient
import importlib.util
import hashlib
import hmac
import io
import json
import os
import time
import unittest
from pathlib import Path
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
CHECKOUT_PATH = ROOT / "api" / "create-subscription-checkout" / "index.py"
PORTAL_PATH = ROOT / "api" / "create-billing-portal" / "index.py"
WEBHOOK_PATH = ROOT / "api" / "stripe-webhook" / "index.py"
LEDGER_MIGRATION = ROOT / "supabase" / "homeofferflow_stripe_webhook_event_ledger.sql"
INDEX_HTML = (ROOT / "index.html").read_text(encoding="utf-8")

os.environ.setdefault("STRIPE_SECRET_KEY", "sk_test_example")
os.environ.setdefault("STRIPE_AGENT_MONTHLY_PRICE_ID", "price_agent_monthly")
os.environ.setdefault("STRIPE_AGENT_ANNUAL_PRICE_ID", "price_agent_annual")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "service-test-key")


def load_module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


checkout = load_module("subscription_lifecycle_checkout", CHECKOUT_PATH)
portal = load_module("subscription_lifecycle_portal", PORTAL_PATH)
webhook = load_module("subscription_lifecycle_webhook", WEBHOOK_PATH)


class Response:
    def __init__(self, status_code=200, payload=None, text=""):
        self.status_code = status_code
        self._payload = payload if payload is not None else {}
        self.text = text

    def json(self):
        return self._payload


class CheckoutStripeClient(MemoryCheckoutClient):
    last_post = None

    def post(self, url, **kwargs):
        if url == 'https://api.stripe.com/v1/checkout/sessions':
            self.__class__.last_post = (url, kwargs)
        return super().post(url, **kwargs)


class BillingClient:
    last_portal_post = None

    def __init__(self, *args, **kwargs):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def get(self, url, **kwargs):
        if url.endswith("/auth/v1/user"):
            return Response(200, {"id": "11111111-1111-4111-8111-111111111111", "email": "real@example.com"})
        if url.endswith("/rest/v1/hof_subscriptions"):
            return Response(200, [{"stripe_customer_id": "cus_real_account"}])
        raise AssertionError(f"Unexpected GET {url}")

    def post(self, url, **kwargs):
        self.__class__.last_portal_post = (url, kwargs)
        return Response(200, {"id": "bps_test", "url": "https://billing.stripe.test/session"})


class WebhookLedgerClient:
    insert_rows = [{"stripe_event_id": "evt_new"}]
    existing_state = "processed"
    requests = []

    def __init__(self, *args, **kwargs):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def post(self, url, **kwargs):
        self.__class__.requests.append(("post", url, kwargs))
        return Response(201, self.__class__.insert_rows)

    def get(self, url, **kwargs):
        self.__class__.requests.append(("get", url, kwargs))
        return Response(200, [{"processing_state": self.__class__.existing_state}])

    def patch(self, url, **kwargs):
        self.__class__.requests.append(("patch", url, kwargs))
        return Response(204, [])


class SubscriptionLifecycleSecurityTests(unittest.TestCase):
    def test_webhook_logs_delivery_outcomes_without_payload_or_secret_content(self):
        source = WEBHOOK_PATH.read_text(encoding="utf-8")
        self.assertIn("def _log_webhook(self, level, message, **fields):", source)
        self.assertIn('"route": "/api/stripe-webhook"', source)
        self.assertIn('"delivery_received"', source)
        self.assertIn('"delivery_verified"', source)
        self.assertIn('"delivery_completed"', source)
        self.assertIn('"delivery_failed"', source)
        self.assertIn('"bodyBytes", "signaturePresent", "eventType", "liveMode", "signatureSource", "outcome", "durationMs", "errorType", "httpStatus"', source)
        self.assertNotIn('"rawBody"', source)
        self.assertNotIn('"Stripe-Signature": sig_header', source)

    def test_best_effort_webhook_failures_log_types_and_status_without_raw_details(self):
        request = webhook.handler.__new__(webhook.handler)
        request._stripe_get_subscription = lambda *_args: (_ for _ in ()).throw(
            RuntimeError("private-stripe-response-fixture")
        )
        request._patch_subscription_by_stripe_subscription_id = lambda *_args: None

        class FailedResponse:
            status_code = 502
            text = "private-provider-response-fixture"

        class FailedClient:
            def __init__(self, *args, **kwargs):
                pass

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def post(self, *args, **kwargs):
                return FailedResponse()

        class RaisingClient(FailedClient):
            def __enter__(self):
                raise RuntimeError("private-transport-exception-fixture")

        session = {"id": "cs_test_qa", "customer_email": "qa@example.com"}
        with patch.object(webhook, "RESEND_API_KEY", "test-resend-key"), \
             patch.object(webhook, "SUPABASE_URL", "https://database.example"), \
             patch.object(webhook, "SUPABASE_SERVICE_ROLE_KEY", "test-service-key"), \
             patch.object(webhook.httpx, "Client", FailedClient), \
             patch("builtins.print") as printed:
            request._handle_invoice_status({"subscription": "sub_test"}, "active")
            request._deliver_seller_checkout_receipt(session, "seller_prep")
            request._record_partner_onboarding_event("partner_onboarding", "paid", "setup")
            request._deliver_partner_onboarding_email(session, "opaque-qa-token", "2026-11-01")

        logs = "\n".join(str(call.args[0]) for call in printed.call_args_list if call.args)
        self.assertIn('"stripe_subscription_refresh_failed"', logs)
        self.assertIn('"seller_payment_receipt_failed"', logs)
        self.assertIn('"partner_onboarding_telemetry_failed"', logs)
        self.assertIn('"partner_onboarding_email_failed"', logs)
        self.assertIn('"errorType":"RuntimeError"', logs)
        self.assertIn('"httpStatus":502', logs)
        self.assertNotIn("private-stripe-response-fixture", logs)
        self.assertNotIn("private-provider-response-fixture", logs)
        self.assertNotIn("private-transport-exception-fixture", logs)

        with patch.object(webhook, "RESEND_API_KEY", "test-resend-key"), \
             patch.object(webhook, "SUPABASE_URL", "https://database.example"), \
             patch.object(webhook, "SUPABASE_SERVICE_ROLE_KEY", "test-service-key"), \
             patch.object(webhook.httpx, "Client", RaisingClient), \
             patch("builtins.print") as printed:
            request._deliver_seller_checkout_receipt(session, "seller_prep")
            request._record_partner_onboarding_event("partner_onboarding", "paid", "setup")
            request._deliver_partner_onboarding_email(session, "opaque-qa-token", "2026-11-01")

        logs = "\n".join(str(call.args[0]) for call in printed.call_args_list if call.args)
        self.assertEqual(logs.count('"errorType":"RuntimeError"'), 3)
        self.assertNotIn("private-transport-exception-fixture", logs)

    def test_webhook_failure_ledger_log_omits_provider_and_database_error_text(self):
        event = {
            "id": "evt_log_privacy_test",
            "livemode": True,
            "type": "customer.subscription.updated",
            "data": {"object": {"id": "sub_test"}},
        }
        raw = json.dumps(event).encode()
        request = webhook.handler.__new__(webhook.handler)
        request.headers = {"Content-Length": str(len(raw)), "Stripe-Signature": "test"}
        request.rfile = io.BytesIO(raw)
        request._verify_stripe_signature = lambda *_args: True
        request._claim_webhook_event = lambda *_args: True
        request._handle_subscription_event = lambda *_args: (_ for _ in ()).throw(
            RuntimeError("private-billing-error-fixture")
        )
        request._record_webhook_event = lambda *_args: (_ for _ in ()).throw(
            ValueError("private-database-response-fixture")
        )
        captured = {}
        request._send_json = lambda code, body: captured.update(code=code, body=body)

        with patch("builtins.print") as printed:
            request.do_POST()

        logs = "\n".join(str(call.args[0]) for call in printed.call_args_list if call.args)
        self.assertEqual(captured["code"], 500)
        self.assertEqual(captured["body"], {"error": "Webhook processing failed."})
        self.assertIn('"delivery_failed"', logs)
        self.assertIn('"failure_ledger_update_failed"', logs)
        self.assertIn('"errorType":"RuntimeError"', logs)
        self.assertIn('"errorType":"ValueError"', logs)
        self.assertNotIn("private-billing-error-fixture", logs)
        self.assertNotIn("private-database-response-fixture", logs)

    def setUp(self):
        checkout.STRIPE_SECRET_KEY = "sk_test_example"
        checkout.AGENT_MONTHLY_PRICE_ID = "price_agent_monthly"
        checkout.AGENT_ANNUAL_PRICE_ID = "price_agent_annual"
        checkout.SUPABASE_URL = "https://example.supabase.co"
        checkout.SUPABASE_SERVICE_ROLE_KEY = "service-test-key"
        portal.STRIPE_SECRET_KEY = "sk_test_example"
        portal.SUPABASE_URL = "https://example.supabase.co"
        portal.SUPABASE_SERVICE_ROLE_KEY = "service-test-key"
        webhook.STRIPE_WEBHOOK_SECRET = "whsec_test_example"
        webhook.STRIPE_TEST_WEBHOOK_SECRET = ""
        os.environ.pop("STRIPE_WEBHOOK_ALLOW_TEST_EVENTS", None)
        os.environ.pop("STRIPE_WEBHOOK_TEST_ENVIRONMENT", None)
        os.environ.pop("VERCEL_ENV", None)
        CheckoutStripeClient.last_post = None
        BillingClient.last_portal_post = None
        WebhookLedgerClient.insert_rows = [{"stripe_event_id": "evt_new"}]
        WebhookLedgerClient.existing_state = "processed"
        WebhookLedgerClient.requests = []

    def _checkout_request(self, body, authorization="Bearer verified-token"):
        raw = json.dumps(body).encode()
        request = checkout.handler.__new__(checkout.handler)
        request.headers = {
            "Content-Length": str(len(raw)),
            "origin": "https://www.homeofferflow.com",
            "authorization": authorization,
        }
        request.rfile = io.BytesIO(raw)
        captured = {}
        request._json = lambda code, data: captured.update(code=code, data=data)
        return request, captured

    def test_standard_checkout_rejects_missing_session_before_stripe(self):
        request, captured = self._checkout_request(
            {"plan": "agent", "email": "someone@example.com", "userId": "someone-else"},
            authorization="",
        )
        request._verified_user = lambda _header: None
        with patch.object(checkout.httpx, "Client", CheckoutStripeClient):
            request.do_POST()
        self.assertEqual(captured["code"], 401)
        self.assertIsNone(CheckoutStripeClient.last_post)

    def test_checkout_blocks_payable_existing_subscription_statuses(self):
        source = CHECKOUT_PATH.read_text(encoding="utf-8")
        self.assertEqual(checkout.agent_subscription.RECOVERABLE_SUBSCRIPTION_STATUSES,
                         ('active','trialing','free_admin','past_due','incomplete','unpaid','paused'))
        self.assertNotIn('canceled', checkout.agent_subscription.RECOVERABLE_SUBSCRIPTION_STATUSES)
        self.assertIn("subscription that can be recovered", source)

    def test_standard_checkout_uses_identity_from_verified_session(self):
        request, captured = self._checkout_request(
            {"plan": "agent", "billing": "monthly", "email": "attacker@example.com", "userId": "attacker-id"}
        )
        request._verified_user = lambda _header: {"id": "11111111-1111-4111-8111-111111111111", "email": "real@example.com"}
        request._has_current_subscription = lambda _user_id: False
        request._has_current_legal_acceptance = lambda _user_id: True
        request._record_checkout_redirect = lambda **_kwargs: True
        with patch.object(checkout.httpx, "Client", CheckoutStripeClient):
            request.do_POST()
        self.assertEqual(captured["code"], 200)
        form = CheckoutStripeClient.last_post[1]["data"]
        self.assertEqual(form["customer_email"], "real@example.com")
        self.assertEqual(form["metadata[user_id]"], "11111111-1111-4111-8111-111111111111")
        self.assertEqual(form["metadata[email]"], "real@example.com")

    def test_billing_portal_derives_customer_from_authenticated_account(self):
        raw = json.dumps(
            {
                "customerId": "cus_another_customer",
                "returnUrl": "https://evil.example/redirect",
            }
        ).encode()
        request = portal.handler.__new__(portal.handler)
        request.headers = {"Content-Length": str(len(raw)), "authorization": "Bearer verified-token"}
        request.rfile = io.BytesIO(raw)
        captured = {}
        request._json = lambda code, data: captured.update(code=code, data=data)
        with patch.object(portal.httpx, "Client", BillingClient):
            request.do_POST()
        self.assertEqual(captured["code"], 200)
        form = BillingClient.last_portal_post[1]["data"]
        self.assertEqual(form["customer"], "cus_real_account")
        self.assertEqual(form["return_url"], "https://www.homeofferflow.com/")

    def test_billing_portal_rejects_missing_session(self):
        raw = b"{}"
        request = portal.handler.__new__(portal.handler)
        request.headers = {"Content-Length": str(len(raw)), "authorization": ""}
        request.rfile = io.BytesIO(raw)
        captured = {}
        request._json = lambda code, data: captured.update(code=code, data=data)
        request._verified_user = lambda _header: None
        request.do_POST()
        self.assertEqual(captured["code"], 401)

    def test_browser_sends_session_token_to_checkout_and_billing(self):
        self.assertIn("'Authorization': 'Bearer ' + accessToken", INDEX_HTML)
        self.assertNotIn("customerId,\n          returnUrl", INDEX_HTML)

    def test_paid_trial_invoice_keeps_current_trialing_status(self):
        request = webhook.handler.__new__(webhook.handler)
        captured = {}
        request._iso_now = lambda: "2026-07-29T00:00:00Z"
        request._stripe_get_subscription = lambda _subscription_id: {
            "id": "sub_trial",
            "customer": "cus_trial",
            "status": "trialing",
            "trial_end": 1785379200,
            "items": {"data": [{"price": {"id": "price_agent_monthly"}}]},
        }
        request._patch_subscription_by_stripe_subscription_id = (
            lambda subscription_id, payload: captured.update(subscription_id=subscription_id, payload=payload)
        )
        request._handle_invoice_status({"subscription": "sub_trial"}, "active")
        self.assertEqual(captured["subscription_id"], "sub_trial")
        self.assertEqual(captured["payload"]["status"], "trialing")
        self.assertIn("trial_ends_at", captured["payload"])

    def test_invoice_paid_event_dispatches_the_same_safe_access_refresh(self):
        event = {
            "type": "invoice.paid",
            "data": {"object": {"subscription": "sub_paid"}},
        }
        raw = json.dumps(event).encode()
        request = webhook.handler.__new__(webhook.handler)
        request.headers = {"Content-Length": str(len(raw)), "Stripe-Signature": "test"}
        request.rfile = io.BytesIO(raw)
        request._verify_stripe_signature = lambda *_args: True
        captured = {}
        request._handle_invoice_status = lambda invoice, status: captured.update(
            invoice=invoice, status=status
        )
        request._send_json = lambda *_args: None

        request.do_POST()

        self.assertEqual(captured["invoice"]["subscription"], "sub_paid")
        self.assertEqual(captured["status"], "active")

    def test_stripe_test_mode_event_is_acknowledged_without_production_mutation(self):
        event = {
            "livemode": False,
            "type": "invoice.paid",
            "data": {"object": {"subscription": "sub_sandbox"}},
        }
        raw = json.dumps(event).encode()
        request = webhook.handler.__new__(webhook.handler)
        request.headers = {"Content-Length": str(len(raw)), "Stripe-Signature": "test"}
        request.rfile = io.BytesIO(raw)
        request._verify_stripe_signature = lambda *_args: True
        request._handle_invoice_status = lambda *_args: self.fail(
            "Sandbox events must not update the production subscription."
        )
        request._claim_webhook_event = lambda *_args: self.fail(
            "Ignored sandbox events must not create a webhook ledger row."
        )
        captured = {}
        request._send_json = lambda code, data: captured.update(code=code, data=data)

        request.do_POST()

        self.assertEqual(captured["code"], 200)
        self.assertEqual(captured["data"], {"received": True, "ignored": True})

    def test_distinct_test_secret_can_only_acknowledge_a_sandbox_event(self):
        webhook.STRIPE_WEBHOOK_SECRET = "whsec_live_example"
        webhook.STRIPE_TEST_WEBHOOK_SECRET = "whsec_sandbox_example"
        event = {"livemode": False, "type": "invoice.paid", "data": {"object": {"subscription": "sub_sandbox"}}}
        raw = json.dumps(event).encode()
        timestamp = str(int(time.time()))
        signature = hmac.new(b"whsec_sandbox_example", timestamp.encode() + b"." + raw, hashlib.sha256).hexdigest()
        request = webhook.handler.__new__(webhook.handler)
        request.headers = {"Content-Length": str(len(raw)), "Stripe-Signature": f"t={timestamp},v1={signature}"}
        request.rfile = io.BytesIO(raw)
        request._handle_invoice_status = lambda *_args: self.fail("Test-mode events cannot mutate production subscriptions.")
        request._claim_webhook_event = lambda *_args: self.fail("Ignored sandbox events must not create a ledger row.")
        captured = {}
        request._send_json = lambda code, data: captured.update(code=code, data=data)

        request.do_POST()

        self.assertEqual(captured["code"], 200)
        self.assertEqual(captured["data"], {"received": True, "ignored": True})

    def test_test_secret_cannot_authorize_a_livemode_payload(self):
        webhook.STRIPE_WEBHOOK_SECRET = "whsec_live_example"
        webhook.STRIPE_TEST_WEBHOOK_SECRET = "whsec_sandbox_example"
        event = {"livemode": True, "type": "invoice.paid", "data": {"object": {"subscription": "sub_live"}}}
        raw = json.dumps(event).encode()
        timestamp = str(int(time.time()))
        signature = hmac.new(b"whsec_sandbox_example", timestamp.encode() + b"." + raw, hashlib.sha256).hexdigest()
        request = webhook.handler.__new__(webhook.handler)
        request.headers = {"Content-Length": str(len(raw)), "Stripe-Signature": f"t={timestamp},v1={signature}"}
        request.rfile = io.BytesIO(raw)
        request._handle_invoice_status = lambda *_args: self.fail("Test secret must never mutate live subscriptions.")
        captured = {}
        request._send_json = lambda code, data: captured.update(code=code, data=data)

        request.do_POST()

        self.assertEqual(captured["code"], 400)

    def test_isolated_test_environment_may_explicitly_process_sandbox_events(self):
        event = {
            "livemode": False,
            "type": "invoice.paid",
            "data": {"object": {"subscription": "sub_sandbox"}},
        }
        raw = json.dumps(event).encode()
        request = webhook.handler.__new__(webhook.handler)
        request.headers = {"Content-Length": str(len(raw)), "Stripe-Signature": "test"}
        request.rfile = io.BytesIO(raw)
        request._verify_stripe_signature = lambda *_args: True
        captured = {}
        request._handle_invoice_status = lambda invoice, status: captured.update(
            invoice=invoice, status=status
        )
        request._send_json = lambda *_args: None

        with patch.dict(
            os.environ,
            {
                "STRIPE_WEBHOOK_ALLOW_TEST_EVENTS": "true",
                "VERCEL_ENV": "preview",
                "STRIPE_WEBHOOK_TEST_ENVIRONMENT": "preview",
                "STRIPE_WEBHOOK_TEST_SUPABASE_URL": "https://test.example.supabase.co",
                "SUPABASE_PRODUCTION_URL": "https://production.example.supabase.co",
            },
        ):
            with patch.object(webhook, "SUPABASE_URL", "https://test.example.supabase.co"):
                request.do_POST()

        self.assertEqual(captured["invoice"]["subscription"], "sub_sandbox")
        self.assertEqual(captured["status"], "active")

    def test_preview_with_production_database_cannot_process_sandbox_events(self):
        event = {
            "livemode": False,
            "type": "invoice.paid",
            "data": {"object": {"subscription": "sub_sandbox"}},
        }
        raw = json.dumps(event).encode()
        request = webhook.handler.__new__(webhook.handler)
        request.headers = {"Content-Length": str(len(raw)), "Stripe-Signature": "test"}
        request.rfile = io.BytesIO(raw)
        request._verify_stripe_signature = lambda *_args: True
        request._handle_invoice_status = lambda *_args: self.fail(
            "A preview sharing production Supabase must not process Stripe test events."
        )
        request._claim_webhook_event = lambda *_args: self.fail(
            "Ignored sandbox events must not create a webhook ledger row."
        )
        captured = {}
        request._send_json = lambda code, data: captured.update(code=code, data=data)

        with patch.dict(
            os.environ,
            {
                "STRIPE_WEBHOOK_ALLOW_TEST_EVENTS": "true",
                "VERCEL_ENV": "preview",
                "STRIPE_WEBHOOK_TEST_ENVIRONMENT": "preview",
                "STRIPE_WEBHOOK_TEST_SUPABASE_URL": "https://production.example.supabase.co",
                "SUPABASE_PRODUCTION_URL": "https://production.example.supabase.co",
            },
        ):
            with patch.object(webhook, "SUPABASE_URL", "https://production.example.supabase.co"):
                request.do_POST()

        self.assertEqual(captured["code"], 200)
        self.assertEqual(captured["data"], {"received": True, "ignored": True})

    def test_production_acknowledges_but_never_processes_sandbox_events_even_if_flagged(self):
        event = {
            "livemode": False,
            "type": "invoice.paid",
            "data": {"object": {"subscription": "sub_sandbox"}},
        }
        raw = json.dumps(event).encode()
        request = webhook.handler.__new__(webhook.handler)
        request.headers = {"Content-Length": str(len(raw)), "Stripe-Signature": "test"}
        request.rfile = io.BytesIO(raw)
        request._verify_stripe_signature = lambda *_args: True
        request._handle_invoice_status = lambda *_args: self.fail(
            "Production must never process Stripe sandbox events."
        )
        request._claim_webhook_event = lambda *_args: self.fail(
            "Ignored sandbox events must not create a webhook ledger row."
        )
        captured = {}
        request._send_json = lambda code, data: captured.update(code=code, data=data)

        with patch.dict(
            os.environ,
            {
                "STRIPE_WEBHOOK_ALLOW_TEST_EVENTS": "true",
                "VERCEL_ENV": "production",
                "STRIPE_WEBHOOK_TEST_ENVIRONMENT": "production",
            },
        ):
            request.do_POST()

        self.assertEqual(captured["code"], 200)
        self.assertEqual(captured["data"], {"received": True, "ignored": True})

    def test_webhook_ledger_deduplicates_completed_events_without_storing_event_body(self):
        request = webhook.handler.__new__(webhook.handler)
        request._iso_now = lambda: "2026-07-29T00:00:00Z"
        event = {"id": "evt_completed", "livemode": True}
        data = {"subscription": "sub_completed", "customer": "cus_completed"}

        WebhookLedgerClient.insert_rows = []
        WebhookLedgerClient.existing_state = "processed"
        with patch.object(webhook.httpx, "Client", WebhookLedgerClient):
            self.assertFalse(request._claim_webhook_event("evt_completed", "invoice.paid", event, data))

        self.assertEqual(WebhookLedgerClient.requests[0][0], "post")
        self.assertEqual(WebhookLedgerClient.requests[1][0], "get")
        stored = WebhookLedgerClient.requests[0][2]["json"]
        self.assertEqual(stored["stripe_event_id"], "evt_completed")
        self.assertNotIn("data", stored)
        self.assertNotIn("customer_email", stored)

    def test_webhook_ledger_records_processing_result_and_allows_failed_retry(self):
        request = webhook.handler.__new__(webhook.handler)
        request._iso_now = lambda: "2026-07-29T00:00:00Z"
        event = {"id": "evt_retry", "livemode": True}

        WebhookLedgerClient.insert_rows = []
        WebhookLedgerClient.existing_state = "failed"
        with patch.object(webhook.httpx, "Client", WebhookLedgerClient):
            self.assertTrue(request._claim_webhook_event("evt_retry", "invoice.paid", event, {}))
            request._record_webhook_event("evt_retry", "processed")

        patch_payloads = [entry[2]["json"] for entry in WebhookLedgerClient.requests if entry[0] == "patch"]
        self.assertEqual(patch_payloads[0]["processing_state"], "received")
        self.assertEqual(patch_payloads[1]["processing_state"], "processed")
        self.assertIn("processed_at", patch_payloads[1])

    def test_webhook_ledger_is_server_only(self):
        migration = LEDGER_MIGRATION.read_text(encoding="utf-8")
        self.assertIn("enable row level security", migration)
        self.assertIn("revoke all on table public.hof_stripe_webhook_events from anon, authenticated", migration)
        self.assertIn("grant all on table public.hof_stripe_webhook_events to service_role", migration)

    def test_platform_admin_can_monitor_webhook_delivery_without_customer_or_payment_data(self):
        admin_source = (ROOT / "api" / "admin-dashboard.py").read_text(encoding="utf-8")
        self.assertIn("stripeWebhookEvents", admin_source)
        self.assertIn('"signwellWebhookVerificationConfigured": SIGNWELL_WEBHOOK_VERIFICATION_CONFIGURED', admin_source)
        self.assertIn("SIGNWELL_WEBHOOK_VERIFICATION_CONFIGURED", admin_source)
        self.assertIn('"stripeWebhookEventTypeCounts": stripe_webhook_event_type_counts', admin_source)
        self.assertIn('"stripeWebhookRecoveryCount"', admin_source)
        self.assertIn('"stripeWebhookRetryableCount"', admin_source)
        self.assertIn(
            "select=stripe_event_id,event_type,livemode,processing_state,error_code,received_at,processed_at",
            admin_source,
        )
        self.assertNotIn("hof_stripe_webhook_events?select=*", admin_source)
        for sensitive in ("customer_email", "payment_method", "card_last4", "event_payload"):
            self.assertNotIn(sensitive, admin_source)
        self.assertIn("Billing Webhook Activity", INDEX_HTML)
        self.assertIn("Signing Webhook Verification", INDEX_HTML)
        self.assertIn("signwellWebhookVerificationConfigured", INDEX_HTML)

    def test_webhook_failure_does_not_expose_internal_error_text(self):
        event = {"type": "checkout.session.completed", "data": {"object": {}}}
        raw = json.dumps(event).encode()
        request = webhook.handler.__new__(webhook.handler)
        request.headers = {"Content-Length": str(len(raw)), "Stripe-Signature": "test"}
        request.rfile = io.BytesIO(raw)
        request._verify_stripe_signature = lambda *_args: True
        request._handle_checkout_completed = lambda *_args: (_ for _ in ()).throw(
            RuntimeError("internal upstream diagnostic")
        )
        captured = {}
        request._send_json = lambda code, data: captured.update(code=code, data=data)

        with patch("builtins.print"):
            request.do_POST()

        self.assertEqual(captured["code"], 500)
        self.assertEqual(captured["data"]["error"], "Webhook processing failed.")
        self.assertNotIn("diagnostic", captured["data"]["error"])

    def test_failed_invoice_immediately_marks_subscription_past_due(self):
        request = webhook.handler.__new__(webhook.handler)
        captured = {}
        request._iso_now = lambda: "2026-07-29T00:00:00Z"
        request._stripe_get_subscription = lambda _subscription_id: {
            "id": "sub_payment_failed",
            "customer": "cus_payment_failed",
            "status": "active",
            "items": {"data": [{"price": {"id": "price_agent_monthly"}}]},
        }
        request._patch_subscription_by_stripe_subscription_id = (
            lambda subscription_id, payload: captured.update(subscription_id=subscription_id, payload=payload)
        )
        request._handle_invoice_status({"subscription": "sub_payment_failed"}, "past_due")
        self.assertEqual(captured["payload"]["status"], "past_due")

    def test_deleted_subscription_is_recorded_as_canceled(self):
        request = webhook.handler.__new__(webhook.handler)
        captured = {}
        request._iso_now = lambda: "2026-07-29T00:00:00Z"
        request._upsert_subscription_by_user_id = lambda payload: captured.update(payload=payload)
        request._activate_brokerage_membership = lambda *_args: self.fail(
            "A canceled subscription must not activate brokerage membership."
        )

        request._handle_subscription_event(
            {
                "id": "sub_canceled",
                "customer": "cus_canceled",
                "status": "canceled",
                "metadata": {"user_id": "user-canceled", "plan": "agent", "role": "agent"},
                "items": {"data": [{"price": {"id": "price_agent_monthly"}}]},
            },
            "customer.subscription.deleted",
        )

        self.assertEqual(captured["payload"]["status"], "canceled")
        self.assertEqual(captured["payload"]["stripe_subscription_id"], "sub_canceled")
        self.assertFalse(captured["payload"]["cancel_at_period_end"])

    def test_deleted_agent_subscription_suspends_existing_brokerage_membership(self):
        request = webhook.handler.__new__(webhook.handler)
        captured = {}
        request._upsert_subscription_by_user_id = lambda payload: captured.update(
            payload=payload
        )
        request._suspend_brokerage_membership_for_billing = (
            lambda user_id, email, brokerage_id: captured.update(
                suspended=(user_id, email, brokerage_id)
            )
        )

        request._handle_subscription_event(
            {
                "id": "sub_deleted_agent",
                "customer": "cus_deleted_agent",
                "status": "canceled",
                "metadata": {
                    "user_id": "user-deleted-agent",
                    "email": "agent@ondemand.test",
                    "plan": "agent",
                    "role": "agent",
                    "brokerage_id": "ondemand-brokerage",
                },
                "items": {"data": [{"price": {"id": "price_agent_monthly"}}]},
            },
            "customer.subscription.deleted",
        )

        self.assertEqual(
            captured["suspended"],
            ("user-deleted-agent", "agent@ondemand.test", "ondemand-brokerage"),
        )

    def test_failed_invoice_suspends_agent_brokerage_membership(self):
        request = webhook.handler.__new__(webhook.handler)
        captured = {}
        request._iso_now = lambda: "2026-07-29T00:00:00Z"
        request._stripe_get_subscription = lambda _subscription_id: {
            "id": "sub_failed_agent",
            "customer": "cus_failed_agent",
            "status": "active",
            "metadata": {
                "user_id": "user-failed-agent",
                "role": "agent",
                "brokerage_id": "ondemand-brokerage",
            },
            "items": {"data": [{"price": {"id": "price_agent_monthly"}}]},
        }
        request._patch_subscription_by_stripe_subscription_id = (
            lambda subscription_id, payload: captured.update(
                subscription_id=subscription_id, payload=payload
            )
        )
        request._suspend_brokerage_membership_for_billing = (
            lambda user_id, email, brokerage_id: captured.update(
                suspended=(user_id, email, brokerage_id)
            )
        )

        request._handle_invoice_status(
            {"subscription": "sub_failed_agent"}, "past_due"
        )

        self.assertEqual(captured["payload"]["status"], "past_due")
        self.assertEqual(
            captured["suspended"],
            ("user-failed-agent", "", "ondemand-brokerage"),
        )

    def test_recovered_subscription_reactivates_existing_brokerage_membership(self):
        """A recovered payment restores the existing agent seat."""
        request = webhook.handler.__new__(webhook.handler)
        captured = {}
        request._upsert_subscription_by_user_id = lambda payload: captured.update(
            payload=payload
        )
        request._activate_brokerage_membership = lambda user_id, email, brokerage_id: captured.update(
            activated=(user_id, email, brokerage_id)
        )
        request._suspend_brokerage_membership_for_billing = lambda *_args: self.fail(
            "An active recovered subscription must not remain suspended."
        )

        request._handle_subscription_event(
            {
                "id": "sub_recovered_agent",
                "customer": "cus_recovered_agent",
                "status": "active",
                "metadata": {
                    "user_id": "user-recovered-agent",
                    "email": "agent@ondemand.test",
                    "plan": "agent",
                    "role": "agent",
                    "brokerage_id": "ondemand-brokerage",
                },
                "items": {"data": [{"price": {"id": "price_agent_monthly"}}]},
            },
            "customer.subscription.updated",
        )

        self.assertEqual(captured["payload"]["status"], "active")
        self.assertEqual(
            captured["activated"],
            ("user-recovered-agent", "agent@ondemand.test", "ondemand-brokerage"),
        )

    def test_recovered_subscription_does_not_undo_manual_broker_suspension(self):
        request = webhook.handler.__new__(webhook.handler)
        captured = {}
        request._upsert_subscription_by_user_id = lambda payload: captured.update(payload=payload)
        request._associate_brokerage_profile = lambda *_args: self.fail(
            "A manually suspended membership must not restore the profile association."
        )

        class Client:
            def __enter__(self):
                return self

            def __exit__(self, *_args):
                return False

            def get(self, *_args, **_kwargs):
                return Response(200, [{
                    "id": "member-manual",
                    "role": "agent",
                    "status": "suspended",
                    "suspension_reason": "manual",
                }])

            def patch(self, *_args, **_kwargs):
                self.patched = True
                return Response(200, [])

            def post(self, *_args, **_kwargs):
                self.posted = True
                return Response(201, [])

        client = Client()
        client.patched = False
        client.posted = False
        with patch.object(webhook.httpx, "Client", return_value=client):
            request._activate_brokerage_membership(
                "user-manual", "agent@ondemand.test", "ondemand-brokerage"
            )

        self.assertFalse(client.patched)
        self.assertFalse(client.posted)

    def test_recovered_subscription_does_not_restore_removed_membership(self):
        request = webhook.handler.__new__(webhook.handler)
        request._associate_brokerage_profile = lambda *_args: self.fail(
            "A removed membership must not restore the profile association."
        )

        class Client:
            def __enter__(self):
                return self

            def __exit__(self, *_args):
                return False

            def get(self, *_args, **_kwargs):
                return Response(200, [{
                    "id": "member-removed",
                    "role": "agent",
                    "status": "removed",
                    "suspension_reason": None,
                }])

            def patch(self, *_args, **_kwargs):
                self.patched = True
                return Response(200, [])

            def post(self, *_args, **_kwargs):
                self.posted = True
                return Response(201, [])

        client = Client()
        client.patched = False
        client.posted = False
        with patch.object(webhook.httpx, "Client", return_value=client):
            request._activate_brokerage_membership(
                "user-removed", "agent@ondemand.test", "ondemand-brokerage"
            )

        self.assertFalse(client.patched)
        self.assertFalse(client.posted)

    def test_paid_invoice_restores_billing_suspended_membership(self):
        request = webhook.handler.__new__(webhook.handler)
        captured = {}
        request._iso_now = lambda: "2026-07-29T00:00:00Z"
        request._stripe_get_subscription = lambda _subscription_id: {
            "id": "sub_recovered_invoice",
            "customer": "cus_recovered_invoice",
            "status": "active",
            "metadata": {
                "user_id": "user-recovered-invoice",
                "email": "agent@ondemand.test",
                "role": "agent",
                "brokerage_id": "ondemand-brokerage",
            },
            "items": {"data": [{"price": {"id": "price_agent_monthly"}}]},
        }
        request._patch_subscription_by_stripe_subscription_id = (
            lambda subscription_id, payload: captured.update(
                subscription_id=subscription_id, payload=payload
            )
        )
        request._activate_brokerage_membership = (
            lambda user_id, email, brokerage_id: captured.update(
                activated=(user_id, email, brokerage_id)
            )
        )

        request._handle_invoice_status(
            {"subscription": "sub_recovered_invoice"}, "active"
        )

        self.assertEqual(captured["payload"]["status"], "active")
        self.assertEqual(
            captured["activated"],
            (
                "user-recovered-invoice",
                "agent@ondemand.test",
                "ondemand-brokerage",
            ),
        )

    def test_billing_suspension_does_not_relabel_manual_or_removed_memberships(self):
        request = webhook.handler.__new__(webhook.handler)
        request._require_supabase = lambda: None
        request._iso_now = lambda: "2026-07-29T00:00:00Z"

        class Client:
            rows = []
            patched = False

            def __enter__(self):
                return self

            def __exit__(self, *_args):
                return False

            def get(self, *_args, **_kwargs):
                return Response(200, self.rows)

            def patch(self, *_args, **_kwargs):
                self.patched = True
                return Response(200, [])

        for rows in (
            [{"id": "member-manual", "status": "suspended", "suspension_reason": "manual"}],
            [{"id": "member-removed", "status": "removed", "suspension_reason": None}],
        ):
            client = Client()
            client.rows = rows
            client.patched = False
            with patch.object(webhook.httpx, "Client", return_value=client):
                request._suspend_brokerage_membership_for_billing(
                    "user-agent", "", "ondemand-brokerage"
                )
            self.assertFalse(client.patched)

    def test_scheduled_cancellation_keeps_access_until_the_saved_end_date(self):
        request = webhook.handler.__new__(webhook.handler)
        captured = {}
        request._iso_now = lambda: "2026-07-29T00:00:00Z"
        request._upsert_subscription_by_user_id = lambda payload: captured.update(payload=payload)
        request._activate_brokerage_membership = lambda *_args: captured.update(
            brokerage_membership_activated=True
        )

        request._handle_subscription_event(
            {
                "id": "sub_scheduled_cancel",
                "customer": "cus_scheduled_cancel",
                "status": "active",
                "cancel_at_period_end": True,
                "cancel_at": 1782777600,
                "metadata": {
                    "user_id": "user-scheduled-cancel",
                    "email": "agent@ondemand.test",
                    "plan": "agent",
                    "role": "agent",
                    "brokerage_id": "ondemand-brokerage",
                },
                "items": {"data": [{"price": {"id": "price_agent_monthly"}}]},
            },
            "customer.subscription.updated",
        )

        self.assertEqual(captured["payload"]["status"], "active")
        self.assertTrue(captured["payload"]["cancel_at_period_end"])
        self.assertEqual(captured["payload"]["cancel_at"], "2026-06-30T00:00:00Z")
        self.assertTrue(captured["brokerage_membership_activated"])

    def test_checkout_does_not_activate_brokerage_membership_for_a_non_active_subscription(self):
        request = webhook.handler.__new__(webhook.handler)
        captured = {}
        request._stripe_get_subscription = lambda _subscription_id: {
            "id": "sub_incomplete",
            "customer": "cus_incomplete",
            "status": "incomplete",
            "metadata": {
                "user_id": "user-incomplete",
                "email": "agent@ondemand.test",
                "brokerage_id": "ondemand-brokerage",
                "launch_source": "ondemand",
            },
            "items": {"data": [{"price": {"id": "price_agent_monthly"}}]},
        }
        request._upsert_subscription_by_user_id = lambda payload: captured.update(payload=payload)
        request._activate_brokerage_membership = lambda *_args: self.fail(
            "A non-active subscription must not activate brokerage membership."
        )

        request._handle_checkout_completed({
            "subscription": "sub_incomplete",
            "customer": "cus_incomplete",
            "metadata": {"brokerage_id": "ondemand-brokerage"},
        })

        self.assertEqual(captured["payload"]["status"], "past_due")
        self.assertEqual(captured["payload"]["brokerage_id"], "ondemand-brokerage")

    def test_account_ui_discloses_trial_renewal_and_scheduled_cancellation(self):
        self.assertIn("Free trial active through", INDEX_HTML)
        self.assertIn("renews at the plan and interval shown in secure Stripe checkout", INDEX_HTML)
        self.assertNotIn("Your plan renews at $29/month", INDEX_HTML)
        self.assertIn("Cancellation scheduled.", INDEX_HTML)


if __name__ == "__main__":
    unittest.main()
