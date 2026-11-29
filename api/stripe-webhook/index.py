import json
import os
import time
import hmac
import hashlib
import urllib.parse
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler

import httpx
from lib.checkout_payload import cleanup_expired_checkout_payload


STRIPE_SECRET_KEY = os.environ.get("STRIPE_SECRET_KEY", "")
STRIPE_WEBHOOK_SECRET = os.environ.get("STRIPE_SUBSCRIPTION_WEBHOOK_SECRET", "")
# Test-mode verification has its own explicit setting. Retain the former
# setting as a migration fallback; it can acknowledge only correctly signed
# sandbox deliveries and can never authorize a live billing mutation.
STRIPE_TEST_WEBHOOK_SECRET = os.environ.get("STRIPE_TEST_WEBHOOK_SECRET") or os.environ.get("STRIPE_WEBHOOK_SECRET", "")
SUPABASE_URL = os.environ.get("SUPABASE_URL", "")
SUPABASE_SERVICE_ROLE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "")
PARTNER_ONBOARDING_FROM_EMAIL = os.environ.get("PARTNER_ONBOARDING_FROM_EMAIL", "offers@homeofferflow.com")
PARTNER_ONBOARDING_REPLY_TO = os.environ.get("PARTNER_ONBOARDING_REPLY_TO") or os.environ.get("SUPPORT_EMAIL") or "support@homeofferflow.com"
SELLER_PAYMENT_FROM_EMAIL = os.environ.get("SELLER_PAYMENT_FROM_EMAIL") or os.environ.get("SELLER_PLAN_FROM_EMAIL") or os.environ.get("RESEND_TRANSACTION_FROM_EMAIL") or os.environ.get("FEEDBACK_FROM_EMAIL") or "offers@homeofferflow.com"
SELLER_PAYMENT_REPLY_TO = os.environ.get("SELLER_PAYMENT_REPLY_TO") or os.environ.get("SUPPORT_EMAIL") or "support@homeofferflow.com"
PUBLIC_APP_ORIGIN = (os.environ.get("PUBLIC_APP_ORIGIN") or "https://www.homeofferflow.com").rstrip("/")
INTERNAL_CHECKOUT_FORWARD_SECRET = (
    os.environ.get("STRIPE_INTERNAL_CHECKOUT_FORWARD_SECRET", "")
    or STRIPE_WEBHOOK_SECRET
)
PARTNER_EMAIL_TIERS = frozenset({"founding_pilot", "monthly_placement", "market_exclusive", "discuss"})


def _test_events_allowed():
    """Allow Stripe sandbox events only in an intentionally isolated environment.

    Production uses the live Stripe webhook secret and production Supabase. A
    Stripe test-mode endpoint must not be able to alter those live subscription
    records if a test signing secret is ever configured there by mistake.

    A Vercel preview is *not* isolation on its own: projects commonly share
    production Supabase credentials with preview deployments. Require an
    explicit, distinct test Supabase URL as well as the preview/test runtime
    acknowledgement. If either URL is absent, or the runtime database is the
    production database, the caller must acknowledge and ignore the test event.
    """
    explicitly_enabled = os.environ.get("STRIPE_WEBHOOK_ALLOW_TEST_EVENTS", "").strip().lower() in {
        "1",
        "true",
        "yes",
    }
    vercel_environment = os.environ.get("VERCEL_ENV", "").strip().lower()
    acknowledged_environment = os.environ.get(
        "STRIPE_WEBHOOK_TEST_ENVIRONMENT", ""
    ).strip().lower()
    runtime_database_url = SUPABASE_URL.strip().rstrip("/")
    test_database_url = os.environ.get(
        "STRIPE_WEBHOOK_TEST_SUPABASE_URL", ""
    ).strip().rstrip("/")
    production_database_url = os.environ.get(
        "SUPABASE_PRODUCTION_URL", ""
    ).strip().rstrip("/")
    return (
        explicitly_enabled
        and vercel_environment in {"preview", "development", "test"}
        and acknowledged_environment == vercel_environment
        and bool(runtime_database_url)
        and bool(test_database_url)
        and bool(production_database_url)
        and runtime_database_url == test_database_url
        and runtime_database_url != production_database_url
    )


def _stripe_status_to_hof(status):
    status = (status or "").lower()

    if status in ("active", "trialing", "past_due", "canceled"):
        return status

    if status in ("unpaid", "incomplete", "paused"):
        return "past_due"

    if status in ("incomplete_expired",):
        return "canceled"

    return "past_due"


def _plan_from_price(price_id):
    agent_monthly = os.environ.get("STRIPE_AGENT_MONTHLY_PRICE_ID", "")
    agent_annual = os.environ.get("STRIPE_AGENT_ANNUAL_PRICE_ID", "")
    investor_monthly = os.environ.get("STRIPE_INVESTOR_MONTHLY_PRICE_ID", "")
    investor_annual = os.environ.get("STRIPE_INVESTOR_ANNUAL_PRICE_ID", "")

    if price_id == agent_monthly:
        return "agent_starter_monthly", "agent", 10

    if price_id == agent_annual:
        return "agent_starter_annual", "agent", 10

    if price_id == investor_monthly:
        return "investor_starter_monthly", "investor", 15

    if price_id == investor_annual:
        return "investor_starter_annual", "investor", 15

    return "agent_starter", "agent", 10


class handler(BaseHTTPRequestHandler):
    def _log_webhook(self, level, message, **fields):
        """Emit a compact, non-sensitive runtime log for delivery diagnosis.

        Stripe payloads, signatures, customer identifiers, and error strings
        are deliberately excluded. The event ledger remains the authoritative
        processing record; these logs only make a failed delivery actionable.
        """
        payload = {"level": level, "route": "/api/stripe-webhook", "message": message}
        payload.update({
            key: value for key, value in fields.items()
            if key in {"bodyBytes", "signaturePresent", "eventType", "liveMode", "signatureSource", "outcome", "durationMs", "errorType", "httpStatus"}
        })
        print(json.dumps(payload, separators=(",", ":"), sort_keys=True))

    def _send_json(self, status_code, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self._send_json(200, {"ok": True, "route": "stripe-webhook"})

    def do_POST(self):
        started_at = time.monotonic()
        try:
            raw_body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
            sig_header = self.headers.get("Stripe-Signature", "")
            self._log_webhook("info", "delivery_received", bodyBytes=len(raw_body), signaturePresent=bool(sig_header))

            if not STRIPE_WEBHOOK_SECRET and not STRIPE_TEST_WEBHOOK_SECRET:
                self._log_webhook("error", "delivery_rejected", outcome="missing_webhook_secret")
                self._send_json(500, {"error": "Missing STRIPE_WEBHOOK_SECRET"})
                return

            if not self._verify_stripe_signature(raw_body, sig_header):
                self._log_webhook("warn", "delivery_rejected", outcome="invalid_signature")
                self._send_json(400, {"error": "Invalid Stripe signature"})
                return

            event = json.loads(raw_body.decode("utf-8"))
            event_type = event.get("type", "")
            data_object = event.get("data", {}).get("object", {}) or {}
            self._log_webhook(
                "info", "delivery_verified", eventType=event_type[:120], liveMode=bool(event.get("livemode")),
                signatureSource=getattr(self, "_stripe_signature_source", "unknown") or "unknown",
            )

            # The legacy test secret can only acknowledge a Stripe sandbox
            # delivery. Never let a payload signed with it claim to be live.
            # This resolves harmless Stripe test retries without allowing a
            # test credential to change production subscription state.
            if getattr(self, "_stripe_signature_source", "live") == "test" and event.get("livemode") is not False:
                self._log_webhook("warn", "delivery_rejected", eventType=event_type[:120], outcome="test_secret_live_event")
                self._send_json(400, {"error": "Invalid Stripe signature"})
                return

            # Stripe marks sandbox deliveries with livemode=false. Acknowledge
            # and ignore those by default: returning an error makes Stripe
            # retry safely ignored deliveries and sends avoidable alerts.
            # Crucially, this return happens before the event ledger or any
            # billing mutation. A separate isolated nonproduction deployment
            # may opt in explicitly for lifecycle QA.
            if event.get("livemode") is False and not _test_events_allowed():
                self._log_webhook("info", "delivery_acknowledged", eventType=event_type[:120], liveMode=False, outcome="test_ignored")
                self._send_json(200, {"received": True, "ignored": True})
                return

            event_id = str(event.get("id") or "").strip()
            if not self._claim_webhook_event(event_id, event_type, event, data_object):
                self._log_webhook("info", "delivery_acknowledged", eventType=event_type[:120], liveMode=bool(event.get("livemode")), outcome="duplicate")
                self._send_json(200, {
                    "received": True,
                    "event_type": event_type,
                    "duplicate": True,
                })
                return

            processing_state = "processed"

            if event_type == "checkout.session.completed":
                self._handle_checkout_completed(data_object)

            elif event_type == "checkout.session.expired":
                cleaned = cleanup_expired_checkout_payload(
                    event, supabase_url=SUPABASE_URL, service_key=SUPABASE_SERVICE_ROLE_KEY)
                if not cleaned:
                    processing_state = "ignored"

            elif event_type in (
                "customer.subscription.created",
                "customer.subscription.updated",
                "customer.subscription.deleted",
            ):
                if (data_object.get("metadata") or {}).get("partner_lead_id"):
                    self._sync_partner_subscription(data_object, event_type)
                else:
                    self._handle_subscription_event(data_object, event_type)

            elif event_type == "invoice.payment_failed":
                self._handle_invoice_status(data_object, "past_due")

            # Stripe can deliver either event name for a successful invoice,
            # depending on the endpoint's configured event selection. Both are
            # safe to process: the subscription update is idempotent.
            elif event_type in ("invoice.payment_succeeded", "invoice.paid"):
                self._handle_invoice_status(data_object, "active")

            else:
                processing_state = "ignored"

            self._record_webhook_event(event_id, processing_state)

            self._log_webhook(
                "info", "delivery_completed", eventType=event_type[:120], liveMode=bool(event.get("livemode")),
                outcome=processing_state, durationMs=round((time.monotonic() - started_at) * 1000),
            )

            self._send_json(200, {"received": True, "event_type": event_type})

        except Exception as e:
            self._log_webhook("error", "delivery_failed", errorType=type(e).__name__, durationMs=round((time.monotonic() - started_at) * 1000))
            try:
                self._record_webhook_event(
                    locals().get("event_id", ""),
                    "failed",
                    "processing_failed",
                )
            except Exception as ledger_error:
                self._log_webhook(
                    "error", "failure_ledger_update_failed",
                    errorType=type(ledger_error).__name__,
                )
            # Stripe receives a retryable failure, but the response must not
            # expose Supabase/Stripe implementation details to a caller.
            self._send_json(500, {"error": "Webhook processing failed."})

    def _verify_stripe_signature(self, raw_body, sig_header):
        try:
            self._stripe_signature_source = None
            parts = {}
            for item in sig_header.split(","):
                if "=" in item:
                    k, v = item.split("=", 1)
                    parts.setdefault(k, []).append(v)

            timestamps = parts.get("t", [])
            signatures = parts.get("v1", [])

            if not timestamps or not signatures:
                return False

            timestamp = timestamps[0]

            try:
                ts_int = int(timestamp)
                if abs(time.time() - ts_int) > 300:
                    return False
            except Exception:
                return False

            signed_payload = timestamp.encode("utf-8") + b"." + raw_body

            candidate_secrets = (("live", STRIPE_WEBHOOK_SECRET), ("test", STRIPE_TEST_WEBHOOK_SECRET))
            for source, secret in candidate_secrets:
                # Avoid accepting the same configured value twice and keep an
                # empty optional test secret from acting as a valid HMAC key.
                if not secret or (source == "test" and secret == STRIPE_WEBHOOK_SECRET):
                    continue
                expected_sig = hmac.new(
                    secret.encode("utf-8"),
                    signed_payload,
                    hashlib.sha256,
                ).hexdigest()
                if any(hmac.compare_digest(expected_sig, sig) for sig in signatures):
                    self._stripe_signature_source = source
                    return True
            return False

        except Exception:
            return False

    def _claim_webhook_event(self, event_id, event_type, event, data_object):
        """Return whether a signature-verified Stripe event needs processing.

        Stripe retries deliveries until it receives a 2xx response.  The ledger
        stores only delivery metadata, never the full event body, and lets a
        completed delivery return 200 without reapplying billing mutations.
        Events without an ID are processed normally so malformed internal test
        fixtures cannot weaken a genuine Stripe delivery.
        """
        if not event_id:
            return True

        self._require_supabase()
        payload = {
            "stripe_event_id": event_id,
            "event_type": str(event_type or "unknown"),
            "livemode": bool(event.get("livemode")),
            "stripe_subscription_id": str(data_object.get("subscription") or data_object.get("id") or "") or None,
            "stripe_customer_id": str(data_object.get("customer") or "") or None,
            "processing_state": "received",
            "received_at": self._iso_now(),
        }
        url = f"{SUPABASE_URL}/rest/v1/hof_stripe_webhook_events?on_conflict=stripe_event_id"
        headers = self._supabase_headers()
        headers["Prefer"] = "resolution=ignore-duplicates,return=representation"

        with httpx.Client(timeout=15) as client:
            response = client.post(url, headers=headers, json=payload)
            if response.status_code >= 300:
                raise Exception(
                    f"Stripe webhook ledger insert failed: {response.status_code} {response.text}"
                )
            inserted = response.json()
            if isinstance(inserted, list) and inserted:
                return True

            existing = client.get(
                f"{SUPABASE_URL}/rest/v1/hof_stripe_webhook_events",
                params={
                    "stripe_event_id": f"eq.{event_id}",
                    "select": "processing_state",
                    "limit": "1",
                },
                headers=self._supabase_headers(),
            )
            if existing.status_code >= 300:
                raise Exception(
                    f"Stripe webhook ledger lookup failed: {existing.status_code} {existing.text}"
                )
            rows = existing.json()
            if not rows:
                raise Exception("Stripe webhook ledger did not retain the event.")

            state = str(rows[0].get("processing_state") or "").lower()
            if state in {"processed", "ignored"}:
                return False

            retry = client.patch(
                f"{SUPABASE_URL}/rest/v1/hof_stripe_webhook_events"
                f"?stripe_event_id=eq.{event_id}&processing_state=in.(received,failed)",
                headers={**self._supabase_headers(), "Prefer": "return=minimal"},
                json={
                    "processing_state": "received",
                    "error_code": None,
                    "received_at": self._iso_now(),
                    "updated_at": self._iso_now(),
                },
            )
            if retry.status_code >= 300:
                raise Exception(
                    f"Stripe webhook ledger retry claim failed: {retry.status_code} {retry.text}"
                )
            return True

    def _record_webhook_event(self, event_id, processing_state, error_code=None):
        if not event_id:
            return

        self._require_supabase()
        payload = {
            "processing_state": processing_state,
            "error_code": error_code,
            "updated_at": self._iso_now(),
        }
        if processing_state in {"processed", "ignored"}:
            payload["processed_at"] = self._iso_now()

        with httpx.Client(timeout=15) as client:
            response = client.patch(
                f"{SUPABASE_URL}/rest/v1/hof_stripe_webhook_events?stripe_event_id=eq.{event_id}",
                headers={**self._supabase_headers(), "Prefer": "return=minimal"},
                json=payload,
            )
            if response.status_code >= 300:
                raise Exception(
                    f"Stripe webhook ledger update failed: {response.status_code} {response.text}"
                )

    def _stripe_get_subscription(self, subscription_id):
        if not subscription_id:
            return None

        url = f"https://api.stripe.com/v1/subscriptions/{subscription_id}"

        with httpx.Client(timeout=15) as client:
            response = client.get(
                url,
                auth=(STRIPE_SECRET_KEY, ""),
            )
            response.raise_for_status()
            return response.json()

    def _extract_subscription_payload(self, sub, fallback_metadata=None):
        fallback_metadata = fallback_metadata or {}

        sub_id = sub.get("id", "")
        customer_id = sub.get("customer", "")
        status = _stripe_status_to_hof(sub.get("status"))

        items = sub.get("items", {}).get("data", []) or []
        first_item = items[0] if items else {}
        price = first_item.get("price", {}) or {}
        price_id = price.get("id", "")

        plan, role, packet_limit = _plan_from_price(price_id)

        metadata = {}
        metadata.update(fallback_metadata or {})
        metadata.update(sub.get("metadata", {}) or {})

        user_id = metadata.get("user_id") or metadata.get("userId") or ""
        email = metadata.get("email") or ""
        # The Stripe price is the authority for role and packet allowance.
        # Checkout metadata is useful for attribution, but must not be able to
        # turn an agent subscription into another workspace role.
        plan = metadata.get("plan_full") or metadata.get("plan") or plan
        brokerage_id = metadata.get("brokerage_id") or ""
        launch_source = metadata.get("launch_source") or ""

        # Stripe API versions can expose the current billing period either
        # on the subscription or on the first subscription item.
        current_period_start = sub.get("current_period_start")
        current_period_end = sub.get("current_period_end")

        if not current_period_start and first_item:
            current_period_start = first_item.get("current_period_start")

        if not current_period_end and first_item:
            current_period_end = first_item.get("current_period_end")

        cancel_at = sub.get("cancel_at")
        cancel_at_period_end = bool(sub.get("cancel_at_period_end", False))

        if cancel_at and status in ("active", "trialing"):
            cancel_at_period_end = True

        payload = {
            "role": role,
            "plan": plan,
            "status": status,
            "stripe_customer_id": customer_id,
            "stripe_subscription_id": sub_id,
            "stripe_price_id": price_id,
            "packet_limit": packet_limit,
            "cancel_at_period_end": cancel_at_period_end,
            "updated_at": self._iso_now(),
        }

        if user_id:
            payload["user_id"] = user_id

        if current_period_start:
            payload["current_period_start"] = self._timestamp_to_iso(current_period_start)

        if current_period_end:
            payload["current_period_end"] = self._timestamp_to_iso(current_period_end)

        if cancel_at:
            payload["cancel_at"] = self._timestamp_to_iso(cancel_at)
        else:
            payload["cancel_at"] = None

        trial_start = sub.get("trial_start")
        trial_end = sub.get("trial_end")
        if trial_start:
            payload["trial_started_at"] = self._timestamp_to_iso(trial_start)
        if trial_end:
            payload["trial_ends_at"] = self._timestamp_to_iso(trial_end)
        if brokerage_id:
            payload["brokerage_id"] = brokerage_id
        if launch_source:
            payload["launch_source"] = launch_source

        return payload, user_id, email, brokerage_id

    def _handle_checkout_completed(self, session):
        metadata = session.get("metadata", {}) or {}
        partner_lead_id = metadata.get("partner_lead_id") or session.get("client_reference_id") or ""
        if partner_lead_id:
            self._mark_partner_lead_paid(partner_lead_id, session)
            return
        seller_lead_id = metadata.get("seller_lead_id") or ""
        if seller_lead_id:
            self._mark_seller_lead_paid(seller_lead_id, session)
            return

        # One-time buyer offer and showing orders are fulfilled by the mature
        # packet service. The subscription webhook is still the sole Stripe
        # verification and idempotency boundary; it makes a signed internal
        # handoff only after the event has been claimed in its ledger.
        if self._is_packet_fulfillment_checkout(metadata):
            self._forward_checkout_fulfillment(session)
            return

        subscription_id = session.get("subscription", "")
        customer_id = session.get("customer", "")

        sub = self._stripe_get_subscription(subscription_id)

        if not sub:
            return

        # Carry checkout metadata onto subscription extraction.
        sub.setdefault("metadata", {})
        merged_metadata = {}
        merged_metadata.update(metadata)
        merged_metadata.update(sub.get("metadata", {}) or {})
        sub["metadata"] = merged_metadata

        payload, user_id, email, brokerage_id = self._extract_subscription_payload(sub, metadata)

        if customer_id:
            payload["stripe_customer_id"] = customer_id

        if user_id:
            self._upsert_subscription_by_user_id(payload)
            # Checkout completion is not itself an access grant. Stripe can
            # deliver events out of order, so only associate the agent after
            # the authoritative subscription object is actually active or in
            # its paid-card trial period.
            if brokerage_id and payload.get("status") in ("active", "trialing"):
                self._activate_brokerage_membership(user_id, email, brokerage_id)
        elif subscription_id:
            self._patch_subscription_by_stripe_subscription_id(subscription_id, payload)

    @staticmethod
    def _is_packet_fulfillment_checkout(metadata):
        plan = str(metadata.get("plan") or "").strip().lower()
        has_offer = bool(metadata.get("offer_data") or metadata.get("offer_parts")
                         or metadata.get("offer_payload_id"))
        return plan in {"self", "showing-booking"} and has_offer

    @staticmethod
    def _checkout_fulfillment_origin():
        # A preview must never relay a test payment into production merely
        # because PUBLIC_APP_ORIGIN was copied from production. Vercel exposes
        # its exact preview host through VERCEL_URL.
        environment = os.environ.get("VERCEL_ENV", "").strip().lower()
        preview_host = os.environ.get("VERCEL_URL", "").strip().strip("/")
        if environment and environment != "production" and preview_host:
            return f"https://{preview_host}"
        return PUBLIC_APP_ORIGIN

    def _forward_checkout_fulfillment(self, session):
        if not INTERNAL_CHECKOUT_FORWARD_SECRET:
            raise RuntimeError("Checkout fulfillment forwarding is not configured")

        event = {"type": "checkout.session.completed", "data": {"object": session}}
        body = json.dumps(event, separators=(",", ":")).encode("utf-8")
        timestamp = str(int(time.time()))
        signature = hmac.new(
            INTERNAL_CHECKOUT_FORWARD_SECRET.encode("utf-8"),
            timestamp.encode("utf-8") + b"." + body,
            hashlib.sha256,
        ).hexdigest()
        origin = self._checkout_fulfillment_origin().rstrip("/")
        if not origin.startswith("https://"):
            raise RuntimeError("Checkout fulfillment origin must use HTTPS")

        with httpx.Client(timeout=45) as client:
            response = client.post(
                f"{origin}/api/fill-pdf.py",
                content=body,
                headers={
                    "Content-Type": "application/json",
                    "X-HomeOfferFlow-Checkout-Signature": f"t={timestamp},v1={signature}",
                },
            )
        if response.status_code < 200 or response.status_code >= 300:
            raise RuntimeError("Checkout fulfillment handoff failed")

    def _handle_subscription_event(self, sub, event_type):
        payload, user_id, email, brokerage_id = self._extract_subscription_payload(sub)

        if event_type == "customer.subscription.deleted":
            payload["status"] = "canceled"

        if user_id:
            self._upsert_subscription_by_user_id(payload)
            if brokerage_id and payload.get("status") in ("active", "trialing"):
                self._activate_brokerage_membership(user_id, email, brokerage_id)
            elif brokerage_id and payload.get("status") in ("past_due", "canceled"):
                self._suspend_brokerage_membership_for_billing(
                    user_id, email, brokerage_id
                )
        elif payload.get("stripe_subscription_id"):
            self._patch_subscription_by_stripe_subscription_id(
                payload["stripe_subscription_id"],
                payload,
            )

    def _activate_brokerage_membership(self, user_id, email, brokerage_id):
        self._require_supabase()
        members_url = (
            f"{SUPABASE_URL}/rest/v1/hof_brokerage_members"
            f"?select=id,role,status,suspension_reason"
            f"&brokerage_id=eq.{brokerage_id}"
            f"&user_id=eq.{user_id}"
            "&limit=1"
        )
        headers = self._supabase_headers()
        with httpx.Client(timeout=15) as client:
            current = client.get(members_url, headers=headers)
            if current.status_code >= 300:
                raise Exception(
                    f"Brokerage membership lookup failed: "
                    f"{current.status_code} {current.text}"
                )

            existing = current.json()
            if existing:
                member = existing[0]
                # A removed membership is an explicit brokerage decision, not
                # a billing suspension. Never recreate it or silently restore
                # the profile association when a later Stripe event arrives.
                if (
                    str(member.get("status") or "") == "removed"
                    or (
                        str(member.get("status") or "") == "suspended"
                        and str(member.get("suspension_reason") or "") != "billing"
                    )
                ):
                    return

            # Associate the profile only after proving that an existing seat
            # was not removed or manually suspended by the brokerage.
            self._associate_brokerage_profile(user_id, email, brokerage_id)

            if existing:
                response = client.patch(
                    (
                        f"{SUPABASE_URL}/rest/v1/hof_brokerage_members"
                        f"?id=eq.{existing[0]['id']}"
                    ),
                    headers={**headers, "Prefer": "return=minimal"},
                    json={
                        "email": email or None,
                        "status": "active",
                        "suspension_reason": None,
                        "updated_at": self._iso_now(),
                    },
                )
            else:
                response = client.post(
                    f"{SUPABASE_URL}/rest/v1/hof_brokerage_members",
                    headers={**headers, "Prefer": "return=minimal"},
                    json={
                        "brokerage_id": brokerage_id,
                        "user_id": user_id,
                        "email": email or None,
                        "role": "agent",
                        "status": "active",
                        "suspension_reason": None,
                        "updated_at": self._iso_now(),
                    },
                )
            if response.status_code >= 300:
                raise Exception(
                    f"Brokerage membership activation failed: "
                    f"{response.status_code} {response.text}"
                )

    def _associate_brokerage_profile(self, user_id, email, brokerage_id):
        """Associate a paid/trialing launch enrollee without changing elevated roles.

        This runs only from the signature-verified Stripe webhook. Checkout may
        be canceled, so it must never create a brokerage relationship by itself.
        Existing broker-admin/owner profile roles are intentionally preserved.
        """
        profiles_url = f"{SUPABASE_URL}/rest/v1/hof_profiles"
        headers = self._supabase_headers()
        now = self._iso_now()

        with httpx.Client(timeout=15) as client:
            current = client.get(
                profiles_url,
                params={"id": f"eq.{user_id}", "select": "id,role,is_brokerage_admin", "limit": "1"},
                headers=headers,
            )
            if current.status_code >= 300:
                raise Exception(
                    f"Brokerage profile lookup failed: {current.status_code} {current.text}"
                )

            existing = current.json()
            if existing:
                response = client.patch(
                    f"{profiles_url}?id=eq.{user_id}",
                    headers={**headers, "Prefer": "return=minimal"},
                    json={
                        "email": email or None,
                        "brokerage_id": brokerage_id,
                        "updated_at": now,
                    },
                )
            else:
                response = client.post(
                    f"{profiles_url}?on_conflict=id",
                    headers={**headers, "Prefer": "resolution=merge-duplicates,return=minimal"},
                    json={
                        "id": user_id,
                        "email": email or None,
                        "role": "agent",
                        "brokerage_id": brokerage_id,
                        "is_brokerage_admin": False,
                        "updated_at": now,
                    },
                )

            if response.status_code >= 300:
                raise Exception(
                    f"Brokerage profile association failed: {response.status_code} {response.text}"
                )

    def _handle_invoice_status(self, invoice, status):
        subscription_id = invoice.get("subscription", "")
        if not subscription_id:
            return

        # An initial $0 trial invoice can be paid while the subscription itself
        # is still `trialing`. Do not let an invoice event accidentally turn a
        # trial into an active subscription just because Stripe delivered events
        # out of order. Stripe's current subscription object is authoritative.
        try:
            subscription = self._stripe_get_subscription(subscription_id)
        except Exception as error:
            self._log_webhook(
                "error", "stripe_subscription_refresh_failed",
                errorType=type(error).__name__,
            )
            subscription = None

        user_id = ""
        email = ""
        brokerage_id = ""
        if subscription:
            payload, user_id, email, brokerage_id = self._extract_subscription_payload(
                subscription
            )
            # A failed collection attempt must immediately remove packet access,
            # even if the subscription object has not yet reflected `past_due`.
            if status == "past_due":
                payload["status"] = "past_due"
            payload["updated_at"] = self._iso_now()
        else:
            # Preserve the existing behavior as a safe fallback so Stripe can
            # retry the webhook without losing the billing state update.
            payload = {
                "status": status,
                "updated_at": self._iso_now(),
            }

        self._patch_subscription_by_stripe_subscription_id(subscription_id, payload)

        # A failed collection must also remove brokerage-managed agent access.
        # Do not create a membership here and do not alter broker-admin/owner
        # roles; those roles are organization governance, not subscription
        # seats. A later active/trialing subscription event can restore an
        # agent membership through the normal activation path.
        refreshed_status = str(payload.get("status") or "").lower()
        if refreshed_status in ("past_due", "canceled"):
            if user_id and brokerage_id:
                self._suspend_brokerage_membership_for_billing(
                    user_id, "", brokerage_id
                )
        elif refreshed_status in ("active", "trialing"):
            # Invoice recovery should restore a billing-suspended seat without
            # waiting for a separately delivered subscription.updated event.
            # The activation path preserves manual suspensions and removals.
            if user_id and brokerage_id:
                self._activate_brokerage_membership(
                    user_id, email, brokerage_id
                )

    def _suspend_brokerage_membership_for_billing(
        self, user_id, email, brokerage_id
    ):
        """Suspend only an agent seat when its subscription is non-current.

        This deliberately updates an existing agent membership only. It never
        creates a row, changes a role, or touches brokerage admins/owners.
        """
        self._require_supabase()
        members_url = (
            f"{SUPABASE_URL}/rest/v1/hof_brokerage_members"
            f"?brokerage_id=eq.{urllib.parse.quote(str(brokerage_id), safe='')}"
            f"&user_id=eq.{urllib.parse.quote(str(user_id), safe='')}"
            "&role=eq.agent&status=in.(active,suspended)"
            "&select=id,status,suspension_reason&limit=1"
        )
        headers = self._supabase_headers()
        with httpx.Client(timeout=15) as client:
            current = client.get(members_url, headers=headers)
            if current.status_code >= 300:
                raise Exception(
                    f"Brokerage membership lookup failed: "
                    f"{current.status_code} {current.text}"
                )
            rows = current.json()
            if not rows:
                return
            member = rows[0]
            if (
                str(member.get("status") or "") == "removed"
                or (
                    str(member.get("status") or "") == "suspended"
                    and str(member.get("suspension_reason") or "") == "manual"
                )
            ):
                return
            response = client.patch(
                f"{SUPABASE_URL}/rest/v1/hof_brokerage_members"
                f"?id=eq.{urllib.parse.quote(str(rows[0]['id']), safe='')}",
                headers={**headers, "Prefer": "return=minimal"},
                json={
                    "email": email or None,
                    "status": "suspended",
                    "suspension_reason": "billing",
                    "updated_at": self._iso_now(),
                },
            )
            if response.status_code >= 300:
                raise Exception(
                    f"Brokerage membership suspension failed: "
                    f"{response.status_code} {response.text}"
                )

    def _upsert_subscription_by_user_id(self, payload):
        self._require_supabase()

        url = f"{SUPABASE_URL}/rest/v1/hof_subscriptions?on_conflict=user_id"

        headers = self._supabase_headers()
        headers["Prefer"] = "resolution=merge-duplicates,return=minimal"

        with httpx.Client(timeout=15) as client:
            response = client.post(url, headers=headers, json=payload)
            if response.status_code >= 300:
                raise Exception(f"Supabase upsert failed: {response.status_code} {response.text}")

    def _patch_subscription_by_stripe_subscription_id(self, subscription_id, payload):
        self._require_supabase()

        url = f"{SUPABASE_URL}/rest/v1/hof_subscriptions?stripe_subscription_id=eq.{subscription_id}"

        headers = self._supabase_headers()
        headers["Prefer"] = "return=minimal"

        with httpx.Client(timeout=15) as client:
            response = client.patch(url, headers=headers, json=payload)
            if response.status_code >= 300:
                raise Exception(f"Supabase patch failed: {response.status_code} {response.text}")

    def _mark_partner_lead_paid(self, lead_id, session):
        """Move a paid founding-partner application into admin onboarding.

        Stripe is the source of truth for payment. The existing lead status remains
        intact so the admin review and placement-approval workflow is preserved.
        """
        self._require_supabase()
        onboarding_token = secrets.token_urlsafe(32)
        onboarding_expires_at = (datetime.now(timezone.utc) + timedelta(days=14)).isoformat()
        payload = {
            "payment_status": "paid",
            "onboarding_status": "ready",
            "stripe_checkout_session_id": session.get("id") or None,
            "stripe_payment_intent_id": session.get("payment_intent") or None,
            "stripe_customer_id": session.get("customer") or None,
            "stripe_subscription_id": session.get("subscription") or None,
            "subscription_status": "trialing" if session.get("subscription") else None,
            "paid_at": self._iso_now(),
            "onboarding_token_hash": hashlib.sha256(onboarding_token.encode("utf-8")).hexdigest(),
            "onboarding_token_expires_at": onboarding_expires_at,
            "updated_at": self._iso_now(),
        }
        url = f"{SUPABASE_URL}/rest/v1/hof_partner_leads?id=eq.{lead_id}"
        headers = self._supabase_headers()
        headers["Prefer"] = "return=minimal"
        with httpx.Client(timeout=15) as client:
            response = client.patch(url, headers=headers, json=payload)
            if response.status_code >= 300:
                raise Exception(f"Partner lead payment update failed: {response.status_code} {response.text}")
        delivery = self._deliver_partner_onboarding_email(session, onboarding_token, onboarding_expires_at)
        # Keep analytics aggregate-only: no recipient, token, or payment data.
        self._record_partner_onboarding_event(
            "founding_partner_checkout_completed",
            "completed",
            "Partner secure checkout completed.",
            {"surface": "stripe_webhook"},
        )
        self._record_partner_onboarding_event(
            "partner_onboarding_setup_issued",
            "sent" if delivery == "sent" else "ready",
            "Partner secure setup access issued after paid checkout.",
            {"surface": "stripe_webhook", "delivery": delivery},
        )

    def _mark_seller_lead_paid(self, lead_id, session):
        """Record a completed fixed-price seller package without changing fulfillment status."""
        try:
            lead_id = str(uuid.UUID(str(lead_id)))
        except (TypeError, ValueError, AttributeError):
            raise ValueError("Seller checkout is missing a valid lead reference.")
        metadata = session.get("metadata") or {}
        package = str(metadata.get("seller_package") or "").strip().lower()
        if package not in {"seller_prep", "launch_kit"}:
            raise ValueError("Seller checkout is missing a supported package.")
        if str(session.get("payment_status") or "").lower() != "paid":
            raise ValueError("Seller checkout has not completed payment.")
        self._require_supabase()
        payload = {
            "seller_checkout_status": "paid",
            "seller_checkout_session_id": session.get("id") or None,
            "seller_checkout_payment_intent_id": session.get("payment_intent") or None,
            "seller_checkout_paid_at": self._iso_now(),
            "updated_at": self._iso_now(),
        }
        with httpx.Client(timeout=15) as client:
            response = client.patch(
                f"{SUPABASE_URL}/rest/v1/hof_seller_leads?id=eq.{urllib.parse.quote(lead_id)}",
                headers={**self._supabase_headers(), "Prefer": "return=minimal"},
                json=payload,
            )
        if response.status_code >= 300:
            raise Exception(f"Seller lead payment update failed: {response.status_code} {response.text}")
        self._deliver_seller_checkout_receipt(session, package)

    def _deliver_seller_checkout_receipt(self, session, package):
        """Send one plain-language receipt after Stripe confirms payment."""
        email = str((session.get("customer_details") or {}).get("email") or session.get("customer_email") or "").strip()
        session_id = str(session.get("id") or "").strip()
        labels = {
            "seller_prep": "HomeOfferFlow Seller Prep Plan",
            "launch_kit": "HomeOfferFlow FSBO Launch Kit",
        }
        label = labels.get(str(package or "").strip().lower())
        if not RESEND_API_KEY or not email or not session_id.startswith("cs_") or not label:
            return "not_configured" if not RESEND_API_KEY else "missing_receipt_details"
        payload = {
            "from": SELLER_PAYMENT_FROM_EMAIL,
            "to": [email],
            "reply_to": SELLER_PAYMENT_REPLY_TO,
            "subject": f"Payment confirmed — {label}",
            "tags": [
                {"name": "email_type", "value": "seller_payment_receipt"},
                {"name": "seller_package", "value": str(package).strip().lower()},
            ],
            "text": (
                f"Your payment for {label} is confirmed. HomeOfferFlow will send your next steps shortly. "
                "Payment confirms the selected package only; it does not create legal or brokerage representation."
            ),
        }
        try:
            with httpx.Client(timeout=12) as client:
                response = client.post(
                    "https://api.resend.com/emails",
                    headers={
                        "Authorization": f"Bearer {RESEND_API_KEY}",
                        "Content-Type": "application/json",
                        "Idempotency-Key": "seller-payment-receipt-" + session_id,
                    },
                    json=payload,
                )
            if response.status_code >= 300:
                self._log_webhook(
                    "error", "seller_payment_receipt_failed",
                    httpStatus=response.status_code,
                )
                return "failed"
            return "sent"
        except Exception as exc:
            self._log_webhook(
                "error", "seller_payment_receipt_failed",
                errorType=type(exc).__name__,
            )
            return "failed"

    def _record_partner_onboarding_event(self, event_type, status, message, metadata=None):
        """Best-effort aggregate telemetry for automatic partner setup access."""
        if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY or not event_type:
            return
        payload = {
            "offer_id": None,
            "user_id": None,
            "event_type": str(event_type)[:120],
            "status": str(status or "")[:80] or None,
            "message": str(message or "")[:240],
            "metadata": metadata if isinstance(metadata, dict) else {},
            "created_at": self._iso_now(),
        }
        try:
            with httpx.Client(timeout=12) as client:
                response = client.post(
                    f"{SUPABASE_URL}/rest/v1/hof_offer_events",
                    headers={**self._supabase_headers(), "Prefer": "return=minimal"},
                    json=payload,
                )
            if response.status_code >= 300:
                self._log_webhook(
                    "error", "partner_onboarding_telemetry_failed",
                    httpStatus=response.status_code,
                )
        except Exception as exc:
            self._log_webhook(
                "error", "partner_onboarding_telemetry_failed",
                errorType=type(exc).__name__,
            )

    def _deliver_partner_onboarding_email(self, session, onboarding_token, expires_at):
        """Best-effort setup invitation; payment state never depends on email delivery."""
        email = str((session.get("customer_details") or {}).get("email") or session.get("customer_email") or "").strip()
        if not RESEND_API_KEY or not email:
            return "not_configured" if not RESEND_API_KEY else "missing_email"
        url = f"{PUBLIC_APP_ORIGIN}/?partner_onboarding={urllib.parse.quote(onboarding_token, safe='')}"
        metadata = session.get("metadata") if isinstance(session.get("metadata"), dict) else {}
        tier = str(metadata.get("partner_tier") or "").strip()
        # Resend receives only controlled lifecycle labels—never a contact,
        # setup token, property, market, or payment detail.
        tags = [{"name": "email_type", "value": "partner_onboarding"}]
        if tier in PARTNER_EMAIL_TIERS:
            tags.append({"name": "partner_tier", "value": tier})
        payload = {
            "from": PARTNER_ONBOARDING_FROM_EMAIL,
            "to": [email],
            "reply_to": PARTNER_ONBOARDING_REPLY_TO,
            "subject": "Complete your HomeOfferFlow partner setup",
            "tags": tags,
            "text": f"Thanks for partnering with HomeOfferFlow. Complete your secure setup within 14 days: {url}\n\nThis prepares your creative for review only. It does not activate advertising or replace the required written placement agreement.",
        }
        try:
            with httpx.Client(timeout=12) as client:
                response = client.post(
                    "https://api.resend.com/emails",
                    headers={
                        "Authorization": f"Bearer {RESEND_API_KEY}",
                        "Content-Type": "application/json",
                        # A Stripe webhook retry must not issue duplicate setup mail.
                        "Idempotency-Key": "partner-onboarding-" + hashlib.sha256(onboarding_token.encode("utf-8")).hexdigest(),
                    },
                    json=payload,
                )
            if response.status_code >= 300:
                self._log_webhook(
                    "error", "partner_onboarding_email_failed",
                    httpStatus=response.status_code,
                )
                return "failed"
            return "sent"
        except Exception as exc:
            self._log_webhook(
                "error", "partner_onboarding_email_failed",
                errorType=type(exc).__name__,
            )
            return "failed"

    def _sync_partner_subscription(self, subscription, event_type):
        metadata = subscription.get("metadata", {}) or {}
        lead_id = metadata.get("partner_lead_id")
        if not lead_id:
            return
        status = _stripe_status_to_hof(subscription.get("status"))
        if event_type == "customer.subscription.deleted":
            status = "canceled"
        payload = {
            "stripe_subscription_id": subscription.get("id") or None,
            "stripe_customer_id": subscription.get("customer") or None,
            "subscription_status": status,
            "updated_at": self._iso_now(),
        }
        current_period_end = subscription.get("current_period_end")
        if current_period_end:
            payload["current_period_end"] = self._timestamp_to_iso(current_period_end)
        self._require_supabase()
        url = f"{SUPABASE_URL}/rest/v1/hof_partner_leads?id=eq.{lead_id}"
        headers = self._supabase_headers()
        headers["Prefer"] = "return=minimal"
        with httpx.Client(timeout=15) as client:
            response = client.patch(url, headers=headers, json=payload)
            if response.status_code >= 300:
                raise Exception(f"Partner subscription update failed: {response.status_code} {response.text}")

    def _supabase_headers(self):
        return {
            "apikey": SUPABASE_SERVICE_ROLE_KEY,
            "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
            "Content-Type": "application/json",
        }

    def _require_supabase(self):
        if not SUPABASE_URL:
            raise Exception("Missing SUPABASE_URL")

        if not SUPABASE_SERVICE_ROLE_KEY:
            raise Exception("Missing SUPABASE_SERVICE_ROLE_KEY")

    def _timestamp_to_iso(self, ts):
        try:
            return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(int(ts)))
        except Exception:
            return None

    def _iso_now(self):
        return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
