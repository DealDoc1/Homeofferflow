import os
import asyncio
import json
import uuid
import re
import hashlib
import secrets
import math
import html
import base64
import urllib.parse
from decimal import Decimal
from datetime import datetime, timedelta, timezone
from io import BytesIO
from http.server import BaseHTTPRequestHandler
import httpx
from lib import custom_document_package
from lib import agent_document_package
from pypdf import PdfReader, PdfWriter
from lib import agent_contract_timeline
from lib import agent_subscription
from lib.stripe_webhook_readiness import stripe_test_webhook_secret_configured
from lib import listing_workspace_creation, listing_workspace_offer_comparison, seller_lead_creation
from lib import platform_form_source_upload as platform_source
from lib import partner_marketplace_agreement
from lib import standalone_draft_request, representation_packet_selection

# Candidate remains off until combined-packet provider/release verification.
REPRESENTATION_PACKAGES_ENABLED = os.environ.get("HOF_REPRESENTATION_PACKAGES_ENABLED", "").strip().lower() == "true"
from lib import seller_disclosure_draft
from lib.partner_directory_metrics import build_readiness_traffic_by_placement as aggregate_build_readiness_traffic
from lib.seller_campaign_metrics import build_seller_campaign_channel_counts
from lib import seller_review_access
from lib import seller_checkout
from lib import seller_financing
from lib import signwell_delivery
from lib import beta_partner_publication
from lib.partner_operations import annotate_partner_operations, is_paid_partner
from lib.offer_reporting import offer_status_bucket as _offer_status_bucket
from lib.offer_reporting import reporting_bucket as _offer_reporting_bucket
from lib.offer_reporting import signing_summary as _offer_signing_summary

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SUPABASE_SERVICE_ROLE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or os.environ.get("SUPABASE_SERVICE_ROLE") or os.environ.get("SUPABASE_SERVICE_KEY") or ""
RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "")
STRIPE_SECRET_KEY = os.environ.get("STRIPE_SECRET_KEY", "")
PARTNER_ONBOARDING_FROM_EMAIL = os.environ.get("PARTNER_ONBOARDING_FROM_EMAIL", "offers@homeofferflow.com")
PARTNER_ONBOARDING_REPLY_TO = os.environ.get("PARTNER_ONBOARDING_REPLY_TO") or os.environ.get("SUPPORT_EMAIL") or "support@homeofferflow.com"
PARTNER_AGREEMENT_COPY_EMAIL = os.environ.get("PARTNER_AGREEMENT_COPY_EMAIL", "support@homeofferflow.com").strip().lower()
PARTNER_AGREEMENT_SIGNING_ENABLED = str(os.environ.get("HOF_PARTNER_AGREEMENT_SIGNING_ENABLED", "false")).lower() in {"1", "true", "yes", "on"}
PARTNER_AGREEMENT_SIGNWELL_TEST_MODE = str(os.environ.get("HOF_PARTNER_AGREEMENT_SIGNWELL_TEST_MODE", "false")).lower() in {"1", "true", "yes", "on"}
SIGNWELL_API_KEY = os.environ.get("SIGNWELL_API_KEY", "")
SIGNWELL_ENABLED = str(os.environ.get("SIGNWELL_ENABLED", "false")).lower() in {"1", "true", "yes", "on"}
SIGNWELL_TEST_MODE = str(os.environ.get("SIGNWELL_TEST_MODE", "true")).lower() in {"1", "true", "yes", "on"}
# A provider may be temporarily unable to deliver, even when HomeOfferFlow can
# still prepare a correct packet.  Keep that separate from a malformed form or
# recipient problem: the draft must remain available for a safe retry, and the
# user must never be told an email was sent when it was not.
SIGNWELL_RETRYABLE_HTTP_STATUSES = {401, 402, 403, 408, 409, 429, 500, 502, 503, 504}


class SignatureDeliveryUnavailable(RuntimeError):
    """A temporary provider failure where no signature invitation was sent."""

# This is deliberately a boolean-only health signal. The dashboard must never
# receive the webhook identifier or verification key itself.
SIGNWELL_WEBHOOK_VERIFICATION_CONFIGURED = bool(os.environ.get("SIGNWELL_WEBHOOK_ID"))
STRIPE_TEST_WEBHOOK_SECRET_CONFIGURED = stripe_test_webhook_secret_configured(os.environ)
# Restricted TXR signing is deliberately opt-in.  A source/authorization gate
# alone is not enough; the completed signed-PDF release gate must remain in
# force before this is enabled in production.
TXR_SIGNING_ENABLED = str(os.environ.get("HOF_TXR_SIGNING_ENABLED", "false")).lower() in {"1", "true", "yes", "on"}
BROKERAGE_INVITE_FROM_EMAIL = (
    os.environ.get("BROKERAGE_INVITE_FROM_EMAIL")
    or os.environ.get("FEEDBACK_FROM_EMAIL")
    or os.environ.get("FROM_EMAIL")
    or "offers@homeofferflow.com"
)
BROKERAGE_INVITE_REPLY_TO = os.environ.get("BROKERAGE_INVITE_REPLY_TO", "").strip()
ADMIN_EMAILS = {e.strip().lower() for e in (os.environ.get("ADMIN_EMAILS") or os.environ.get("HOF_ADMIN_EMAILS") or "").split(",") if e.strip()}
DEFAULT_ADMIN_EMAILS = {"andrew@ondemanddfw.com", "andrewchri@gmail.com", "support@homeofferflow.com"}
ALLOWED_PARTNER_LEAD_STATUSES = {"new", "contacted", "qualified", "waitlist", "converted", "declined"}
ALLOWED_PARTNER_ONBOARDING_STATUSES = {"not_started", "ready", "in_progress", "complete"}
PARTNER_ONBOARDING_EMAIL_TIERS = {"founding_pilot", "monthly_placement", "market_exclusive", "discuss"}
SANDBOX_PARTNER_LEAD_SOURCES = {"sandbox_checkout_test", "sandbox_webhook_end_to_end"}
QA_PARTNER_LEAD_NAME_PREFIXES = ("test ", "qa ", "production checkout smoke")
ALLOWED_SELLER_LEAD_STATUSES = {"new", "contacted", "qualified", "converted", "archived"}
SELLER_CHECKOUT_PACKAGES = {
    "seller_prep": {"name": "HomeOfferFlow Seller Prep Plan", "amount": 29900},
    "launch_kit": {"name": "HomeOfferFlow FSBO Launch Kit", "amount": 49900},
}
ALLOWED_BROKERAGE_MEMBER_STATUSES = {"active", "suspended"}
MAX_BROKERAGE_TEAM_NAME_LENGTH = 80
ALLOWED_PARTNER_PLACEMENT_TIERS = {"founding", "premier", "exclusive_market"}
ALLOWED_PARTNER_TYPES = {
    "title", "lender", "inspection", "surveyor", "home_warranty", "insurance",
    "roofing", "hvac", "plumbing", "electrical", "foundation_structural",
    "general_contractor", "pest_termite", "septic_well", "restoration",
    "photography_video", "staging", "repairs_handyman", "cleaning",
    "moving_storage", "lawn_pool", "security_smart_home", "other",
}
AI_CALIBRATION_REVIEWER_ROLES = {"agent", "broker", "brokerage_admin"}
AI_CALIBRATION_SCENARIOS = {
    "AI-CAL-01",
    "AI-CAL-02",
    "AI-CAL-03",
    "AI-CAL-04",
    "AI-CAL-05",
}
MAX_BODY_BYTES = 12_000
MAX_AGENT_OFFER_DRAFT_BODY_BYTES = 512 * 1024
MAX_LISTING_BODY_BYTES = 128_000
MAX_SOURCE_UPLOAD_BODY_BYTES = 15 * 1024 * 1024
PUBLIC_APP_ORIGIN = (os.environ.get("PUBLIC_APP_URL") or "https://www.homeofferflow.com").rstrip("/")
BROKERAGE_INVITE_EMAIL_RE = re.compile(r"(?=.{3,254}$)[^@\s]+@[^@\s]+\.[^@\s]+$")
BROKERAGE_BRAND_COLOR_RE = re.compile(r"#[0-9a-fA-F]{6}$")
BROKERAGE_BRANDING_BUCKET = "brokerage-branding"
TXR_1101_FORM_CODE = "TXR-1101"
TXR_1102_FORM_CODE = "TXR-1102"
TXR_LISTING_FORM_CODES = frozenset({TXR_1101_FORM_CODE, TXR_1102_FORM_CODE})
TXR_1501_FORM_CODE = "TXR-1501"
TXR_1506_FORM_CODE = "TXR-1506"
TXR_1507_FORM_CODE = "TXR-1507"
TXR_1508_FORM_CODE = "TXR-1508"
TXR_1905_FORM_CODE = "TXR-1905"
TXR_1914_FORM_CODE = "TXR-1914"
TXR_1917_FORM_CODE = "TXR-1917"
TXR_1919_FORM_CODE = "TXR-1919"
TXR_1948_FORM_CODE = "TXR-1948"
TXR_1953_FORM_CODE = "TXR-1953"
TXR_1954_FORM_CODE = "TXR-1954"
TREC_55_1_FORM_CODE = "TREC-55-1"
TREC_61_0_FORM_CODE = "TREC-61-0"
TREC_62_0_FORM_CODE = "TREC-62-0"
TREC_38_8_FORM_CODE = "TREC-38-8"
TREC_39_11_FORM_CODE = "TREC-39-11"
BROKERAGE_TXR_FORM_CODES = (
    "TXR-1507",
    "TXR-1501",
    "TXR-1508",
    "TXR-1506",
    "TXR-1905",
    "TXR-1914",
    "TXR-1917",
    "TXR-1919",
    "TXR-1948",
    "TXR-1953",
    "TXR-1954",
    "TXR-1101",
    "TXR-1102",
    "TXR-1406",
    "TXR-1418",
    "TREC-62-0",
    "TREC-38-8",
    "TREC-39-11",
)
TXR_SIGNING_FORM_CODES = {
    TXR_1101_FORM_CODE,
    TXR_1102_FORM_CODE,
    TXR_1501_FORM_CODE,
    TXR_1506_FORM_CODE,
    TXR_1507_FORM_CODE,
    TXR_1508_FORM_CODE,
    TXR_1905_FORM_CODE,
    TXR_1914_FORM_CODE,
    TXR_1917_FORM_CODE,
    TXR_1919_FORM_CODE,
    TXR_1948_FORM_CODE,
    TXR_1953_FORM_CODE,
    TXR_1954_FORM_CODE,
    TREC_62_0_FORM_CODE,
    TREC_38_8_FORM_CODE,
    TREC_39_11_FORM_CODE,
}
# Persisted with the provider document, not shown to recipients.  This makes
# a completed PDF traceable to the exact reviewed signer geometry when a
# source form needs a placement correction.  Older provider documents simply
# have no map revision and are therefore never mistaken for current-map QA.
TXR_RENDER_REVISIONS = {
    TXR_1101_FORM_CODE: "txr-1101-2026-06-15-overlay-v2",
    TXR_1102_FORM_CODE: "txr-1102-2026-01-05-overlay-v1",
    "TXR-1501": "txr-1501-2026-09-18-continuation-pagination-v2",
    "TXR-1506": "txr-1506-2026-09-18-answer-continuation-v2",
    "TXR-1507": "txr-1507-2026-09-18-continuation-pagination-v3",
    "TXR-1508": "txr-1508-2026-09-18-answer-continuation-v2",
    "TXR-1905": "txr-1905-2026-09-18-neutral-source-v3",
    "TXR-1914": "txr-1914-2026-09-18-source-blanks-v2",
    "TXR-1917": "txr-1917-2026-09-18-source-blanks-v2",
    "TXR-1919": "txr-1919-2026-09-18-neutral-source-v3",
    "TXR-1948": "txr-1948-2026-09-18-answer-continuation-v2",
    "TXR-1953": "txr-1953-2026-09-18-neutral-source-v4",
    "TXR-1954": "txr-1954-2026-09-18-neutral-source-v4",
    "TREC-62-0": "trec-62-0-2026-09-22-source-v1",
    "TREC-38-8": "trec-38-8-2026-09-22-source-v1",
    "TREC-39-11": "trec-39-11-2026-10-11-static-source-v2",
}

TXR_SIGNING_MAP_REVISIONS = {
    TXR_1101_FORM_CODE: "txr-1101-2026-06-15-execution-v1",
    TXR_1102_FORM_CODE: "txr-1102-2026-01-05-overlay-v1",
    TXR_1948_FORM_CODE: "txr-1948-2026-09-18-continuation-candidate-v2",
    TXR_1917_FORM_CODE: "txr-1917-2026-09-18-execution-candidate-v2",
    TXR_1905_FORM_CODE: "txr-1905-2026-09-18-execution-candidate-v2",
    TXR_1914_FORM_CODE: "txr-1914-2026-09-18-execution-candidate-v2",
    TXR_1919_FORM_CODE: "txr-1919-2026-09-18-initials-candidate-v2",
    TXR_1501_FORM_CODE: "txr-1501-2026-09-18-continuation-candidate-v4",
    TXR_1506_FORM_CODE: "txr-1506-2026-09-18-answer-continuation-candidate-v2",
    # Completed-packet review moved every execution widget above the printed
    # signature/date captions.  Drafts prepared with v1 must be rebuilt so a
    # sender cannot inadvertently reuse the older field geometry.
    TXR_1507_FORM_CODE: "txr-1507-2026-09-18-answer-continuation-candidate-v3",
    TXR_1508_FORM_CODE: "txr-1508-2026-11-30-provider-reviewed-clearance-v3",
    TXR_1953_FORM_CODE: "txr-1953-2026-09-18-continuation-candidate-v3",
    TXR_1954_FORM_CODE: "txr-1954-2026-09-18-continuation-candidate-v3",
    TREC_62_0_FORM_CODE: "trec-62-0-2026-09-22-seller-execution-v1",
    TREC_38_8_FORM_CODE: "trec-38-8-2026-09-22-buyer-execution-v1",
    TREC_39_11_FORM_CODE: "trec-39-11-2026-10-05-party-execution-v1",
}
# Each core TXR workflow was source-calibrated after prior packets exposed
# placement risk. Require a newly prepared copy until saved drafts created
# under an older map have naturally aged out. This protects a recipient from
# receiving an otherwise valid document with stale signature geometry.
TXR_SIGNING_MAP_REVISION_ENFORCED_FORM_CODES = {
    TXR_1101_FORM_CODE,
    TXR_1102_FORM_CODE,
    TXR_1501_FORM_CODE,
    TXR_1506_FORM_CODE,
    TXR_1507_FORM_CODE,
    TXR_1508_FORM_CODE,
    TREC_62_0_FORM_CODE,
    TREC_38_8_FORM_CODE,
    TREC_39_11_FORM_CODE,
}


class SellerDisclosureSaveConflict(RuntimeError):
    """A disclosure changed before its guarded save could be applied."""


class SellerDisclosureSaveUnconfirmed(RuntimeError):
    """The save reply cannot establish the exact owned updated snapshot."""


def _seller_disclosure_save_stamp(value):
    if not isinstance(value, str) or not 1 <= len(value) <= 128:
        raise ValueError('Reopen the saved disclosure before saving changes.')
    try:
        stamp = datetime.fromisoformat(value.replace('Z', '+00:00'))
        if stamp.tzinfo is None:
            raise ValueError()
        return stamp
    except ValueError:
        raise ValueError('Reopen the saved disclosure before saving changes.') from None


class ListingSaveUnconfirmed(RuntimeError):
    """A listing draft write did not return a verifiable owner-scoped row."""


def _current_txr_signing_map_revision(form_code, agreement_data):
    """Return the active map revision and reject only stale corrected drafts."""
    current_map_revision = TXR_SIGNING_MAP_REVISIONS.get(form_code, "source-specific-v1")
    prepared_map_revision = str((agreement_data or {}).get("signing_map_revision") or "").strip()
    if (
        form_code in TXR_SIGNING_MAP_REVISION_ENFORCED_FORM_CODES
        and prepared_map_revision != current_map_revision
    ):
        raise ValueError(
            "This saved copy needs to be prepared again before sending so its "
            "signature fields appear in the right places."
        )
    return current_map_revision


# These forms have only Buyer and Seller execution rows. Their source-specific
# maps use the same explicit recipient ordering as the released signing forms.
TXR_BUYER_SELLER_SIGNING_FORM_CODES = {
    TXR_1905_FORM_CODE,
    TXR_1914_FORM_CODE,
    TXR_1917_FORM_CODE,
    TXR_1919_FORM_CODE,
    TXR_1948_FORM_CODE,
    TXR_1953_FORM_CODE,
    TXR_1954_FORM_CODE,
    TREC_39_11_FORM_CODE,
}

# TREC 62-0 is signed only by Seller. Buyer is named in the notice and then
# receives the completed notice under the contract's delivery paragraph.
SELLER_ONLY_SIGNING_FORM_CODES = {TREC_62_0_FORM_CODE}
BUYER_ONLY_SIGNING_FORM_CODES = {TREC_38_8_FORM_CODE}


def _is_sandbox_partner_lead(lead):
    """Keep provider sandbox and explicitly marked QA artifacts out of revenue reporting."""
    source = str((lead or {}).get("source") or "").strip().lower()
    if source in SANDBOX_PARTNER_LEAD_SOURCES:
        return True
    # Older sandbox rows may lack the source marker, but Stripe test-mode
    # Checkout identifiers remain a provider-authored, unambiguous signal.
    session_id = str((lead or {}).get("stripe_checkout_session_id") or "").strip().lower()
    if session_id.startswith("cs_test_"):
        return True
    # A few early manual QA applications were created before source tags were
    # added. They must not appear as live partner prospects or distort revenue
    # metrics, while real leads with ordinary names remain reportable.
    names = (
        lead.get("partner_name"), lead.get("company_name"),
        lead.get("business_name"), lead.get("contact_name"),
    )
    return any(
        str(name or "").strip().lower().startswith(QA_PARTNER_LEAD_NAME_PREFIXES)
        for name in names
    )


def _partner_activation_readiness(lead, now=None):
    """Return a non-secret paid activation or published-beta operations state."""
    lead = lead or {}
    now = now or datetime.now(timezone.utc)
    onboarding = str(lead.get("onboarding_status") or "not_started").lower()
    agreement = str(lead.get("partner_agreement_status") or "not_started").lower()
    setup_complete = onboarding in {"complete", "completed"}

    if str(lead.get('partner_program') or '').lower() == 'beta' and lead.get('has_active_placement'):
        return {"code": "beta_live", "label": "Complimentary beta is live", "tone": "good", "next_action": "Review the published profile; no automatic paid conversion.", "partner_message": "review your published complimentary beta profile"}

    if not setup_complete:
        expires_at = _parse_timestamp(lead.get("onboarding_token_expires_at"))
        has_setup_token = bool(lead.get("onboarding_token_hash"))
        setup_link_valid = has_setup_token and bool(expires_at and expires_at > now)
        if onboarding == "in_progress":
            return {"code": "awaiting_setup", "label": "Awaiting partner setup", "tone": "warn", "next_action": "Partner needs to finish setup details.", "partner_message": "finish the remaining onboarding details so we can prepare the written agreement"}
        if setup_link_valid:
            return {"code": "setup_link_sent", "label": "Setup link sent", "tone": "warn", "next_action": "Await partner setup completion.", "partner_message": "complete the secure setup details so we can prepare the written agreement"}
        if not has_setup_token:
            return {"code": "setup_access_missing", "label": "Setup access missing", "tone": "warn", "next_action": "Restore secure setup access and email the partner.", "partner_message": "complete the secure setup details so we can prepare the written agreement"}
        if not expires_at or expires_at <= now:
            return {"code": "setup_link_expired", "label": "Setup link expired", "tone": "warn", "next_action": "Email a fresh secure setup link.", "partner_message": "complete the secure setup details so we can prepare the written agreement"}
        return {"code": "setup_link_needed", "label": "Fresh setup link needed", "tone": "warn", "next_action": "Issue a new secure setup link.", "partner_message": "complete the secure setup details so we can prepare the written agreement"}

    if agreement == "signed" and lead.get("partner_agreement_signed_at"):
        return {"code": "ready_to_activate", "label": "Ready to activate", "tone": "good", "next_action": "Create the approved public placement.", "partner_message": "confirm the planned public placement activation"}
    if agreement == "sent":
        return {"code": "awaiting_agreement", "label": "Awaiting agreement signature", "tone": "warn", "next_action": "Await completed SignWell agreement.", "partner_message": "review and sign the HomeOfferFlow Partner Marketplace Agreement sent through SignWell"}
    if agreement in {"declined", "expired", "void"}:
        return {"code": "agreement_needs_resolution", "label": "Agreement needs resolution", "tone": "warn", "next_action": "Resolve the agreement before activation.", "partner_message": "contact us about the HomeOfferFlow Partner Marketplace Agreement before placement activation"}
    if not PARTNER_AGREEMENT_SIGNING_ENABLED:
        return {"code": "agreement_review_pending", "label": "Agreement review pending", "tone": "warn", "next_action": "Complete agreement approval before sending through SignWell.", "partner_message": "we will send the HomeOfferFlow Partner Marketplace Agreement after its final review"}
    return {"code": "agreement_ready_to_send", "label": "Send agreement", "tone": "warn", "next_action": "Send the agreement through SignWell.", "partner_message": "expect the HomeOfferFlow Partner Marketplace Agreement for signature"}


def _pdf_response(handler, pdf_bytes, filename, *, review_headers=None):
    body = bytes(pdf_bytes or b"")
    handler.send_response(200)
    handler.send_header("Content-Type", "application/pdf")
    handler.send_header("Content-Disposition", f'inline; filename="{filename}"')
    handler.send_header("Content-Length", str(len(body)))
    handler.send_header("Cache-Control", "private, no-store")
    for key, value in (review_headers or {}).items():
        handler.send_header(key, value)
    handler.end_headers()
    handler.wfile.write(body)


def _json(handler, code, payload):
    body = json.dumps(payload, default=str).encode("utf-8")
    handler.send_response(code)
    handler.send_header("Content-Type", "application/json")
    handler.send_header("Access-Control-Allow-Origin", "*")
    handler.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    handler.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
    handler.send_header("Cache-Control", "no-store")
    handler.end_headers()
    handler.wfile.write(body)


def _headers():
    return {"apikey": SUPABASE_SERVICE_ROLE_KEY, "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}", "Content-Type": "application/json"}


def _is_ai_calibration_evidence(item):
    """Count only anonymized AI notes from an agent or brokerage professional.

    The feedback endpoint enforces anonymization before persistence. The
    dashboard must still avoid treating a homebuyer/investor comment as the
    documented broker/agent calibration evidence threshold.
    """
    return (
        str((item or {}).get("issue_type") or "").lower() == "ai_review"
        and str((item or {}).get("role") or "").lower() in AI_CALIBRATION_REVIEWER_ROLES
        and str((item or {}).get("calibration_scenario") or "").upper() in AI_CALIBRATION_SCENARIOS
    )


def _is_live_feedback(item):
    """Keep deliberately closed QA notes out of the operator's live queue.

    Test entries are retained for auditability in Supabase, but a
    ``closed_test`` status must not inflate support, form-demand, or AI-review
    signals or appear as a customer issue in the admin dashboard.
    """
    return str((item or {}).get("status") or "").strip().lower() != "closed_test"


def _ai_calibration_scenario_ids(items):
    return sorted({
        str((item or {}).get("calibration_scenario") or "").upper()
        for item in (items or [])
        if _is_ai_calibration_evidence(item)
    })


def _missing_form_request_code_counts(items):
    """Return only normalized form-code demand counts, never feedback text."""
    counts = {}
    code_patterns = (
        (re.compile(r"\bTXR\s*-?\s*(\d{4})\b", re.IGNORECASE), lambda match: f"TXR-{match.group(1)}"),
        (re.compile(r"\bTREC\s*-?\s*(\d{2})\s*-?\s*(\d)\b", re.IGNORECASE), lambda match: f"TREC-{match.group(1)}-{match.group(2)}"),
    )
    for item in (items or []):
        if str((item or {}).get("issue_type") or "").lower() != "missing_addendum":
            continue
        message = str((item or {}).get("message") or "")
        for pattern, normalize in code_patterns:
            for match in pattern.finditer(message):
                code = normalize(match)
                counts[code] = counts.get(code, 0) + 1
    return dict(sorted(counts.items(), key=lambda entry: (-entry[1], entry[0])))


def _missing_form_request_recent_code_counts(items, days=30):
    """Return recent normalized demand counts without exposing feedback text."""
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    counts = {}
    code_patterns = (
        (re.compile(r"\bTXR\s*-?\s*(\d{4})\b", re.IGNORECASE), lambda match: f"TXR-{match.group(1)}"),
        (re.compile(r"\bTREC\s*-?\s*(\d{2})\s*-?\s*(\d)\b", re.IGNORECASE), lambda match: f"TREC-{match.group(1)}-{match.group(2)}"),
    )
    for item in (items or []):
        if str((item or {}).get("issue_type") or "").lower() != "missing_addendum":
            continue
        created_at = _parse_timestamp((item or {}).get("created_at"))
        if not created_at or created_at < cutoff:
            continue
        message = str((item or {}).get("message") or "")
        for pattern, normalize in code_patterns:
            for match in pattern.finditer(message):
                code = normalize(match)
                counts[code] = counts.get(code, 0) + 1
    return dict(sorted(counts.items(), key=lambda entry: (-entry[1], entry[0])))


def _missing_form_request_priority(items, recent_days=30):
    """Rank normalized missing-form demand for source-intake decisions.

    Recent requests receive a 2x recency boost on top of lifetime demand so a
    short launch surge can outrank an older, larger backlog. The result only
    contains normalized codes and counts; request text is never exposed.
    """
    total_counts = _missing_form_request_code_counts(items)
    recent_counts = _missing_form_request_recent_code_counts(items, days=recent_days)
    rows = []
    for code, total in total_counts.items():
        recent = int(recent_counts.get(code) or 0)
        rows.append({
            "code": code,
            "total": int(total),
            "recent": recent,
            "score": int(total) + (recent * 2),
        })
    rows.sort(key=lambda row: (-row["score"], -row["recent"], row["code"]))
    for index, row in enumerate(rows, start=1):
        row["rank"] = index
    return rows


async def _get(path):
    async with httpx.AsyncClient(timeout=12) as client:
        r = await client.get(f"{SUPABASE_URL}/rest/v1/{path}", headers=_headers())
        if r.status_code >= 400:
            raise RuntimeError(f"Supabase {path} failed: {r.status_code} {r.text[:300]}")
        return r.json()


async def _save_agent_document_package_draft(user, data):
    """Create or update an owner-scoped package draft with optimistic locking."""
    package = custom_document_package.validate_draft(
        data.get("transaction"), data.get("documents"), data.get("clientInfo")
    )
    if "IABS" in package["selection"]["documents"]:
        iabs = await _agent_iabs_profile_record(user)
        package["clientInfo"]["profileDocuments"] = {
            "IABS": {"id": iabs["id"], "updatedAt": iabs["updated_at"]}
        }
    package_id = str(data.get("packageId") or "").strip()
    expected_version = data.get("version")
    client_request_id = data.get("clientRequestId")
    if package_id and client_request_id is not None:
        raise ValueError("A package update cannot reuse a create request ID.")
    if client_request_id is not None:
        try:
            client_request_id = str(uuid.UUID(str(client_request_id)))
        except (TypeError, ValueError, AttributeError):
            raise ValueError("Choose a valid package save attempt.")
    record = {
        "agent_user_id": user["id"],
        "transaction_type": package["selection"]["transaction"],
        "document_codes": package["selection"]["documents"],
        "client_info": package["clientInfo"],
        "catalog_version": custom_document_package.CATALOG_VERSION,
        "status": "draft",
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    async with httpx.AsyncClient(timeout=12) as client:
        if not package_id:
            if expected_version is not None:
                raise ValueError("Start a new package draft before saving changes.")
            record["client_request_id"] = client_request_id
            response = await client.post(
                f"{SUPABASE_URL}/rest/v1/hof_custom_document_packages",
                headers={**_headers(), "Prefer": "return=representation"},
                json=record,
            )
            if response.status_code == 409 and client_request_id:
                request_path = (
                    "hof_custom_document_packages?"
                    f"agent_user_id=eq.{urllib.parse.quote(str(user['id']))}"
                    f"&client_request_id=eq.{urllib.parse.quote(client_request_id)}"
                    "&select=id,transaction_type,document_codes,client_info,version,status,created_at,updated_at,sent_at,signwell_document_id,signwell_status"
                    "&limit=1"
                )
                existing_response = await client.get(
                    f"{SUPABASE_URL}/rest/v1/{request_path}", headers=_headers()
                )
                if existing_response.status_code != 200:
                    raise RuntimeError("Could not confirm the saved package attempt.")
                existing_rows = existing_response.json()
                existing = existing_rows[0] if isinstance(existing_rows, list) and existing_rows else None
                if not existing:
                    raise RuntimeError("Could not confirm the saved package attempt.")
                same_payload = (
                    existing.get("transaction_type") == record["transaction_type"]
                    and existing.get("document_codes") == record["document_codes"]
                    and existing.get("client_info") == record["client_info"]
                )
                if not same_payload:
                    raise PermissionError("This save attempt belongs to a different package. Reload it before continuing.")
                delivery_tracked = bool(existing.get("signwell_document_id"))
                return {
                    "id": existing["id"], "transaction": existing["transaction_type"],
                    "documents": existing["document_codes"], "clientInfo": existing["client_info"],
                    "version": existing["version"], "status": existing["status"],
                    "signwellStatus": existing.get("signwell_status"),
                    "deliveryTracked": delivery_tracked,
                    "createdAt": existing["created_at"], "updatedAt": existing["updated_at"],
                    "saved": True, "sent": bool(existing.get("sent_at")),
                }
        else:
            try:
                normalized_id = str(uuid.UUID(package_id))
            except (TypeError, ValueError, AttributeError):
                raise ValueError("Choose a valid package draft.")
            if type(expected_version) is not int or expected_version < 1:
                raise ValueError("Reload this package draft before saving changes.")
            record["version"] = expected_version + 1
            response = await client.patch(
                f"{SUPABASE_URL}/rest/v1/hof_custom_document_packages?"
                f"id=eq.{urllib.parse.quote(normalized_id)}"
                f"&agent_user_id=eq.{urllib.parse.quote(str(user['id']))}"
                f"&status=eq.draft&signwell_document_id=is.null&sent_at=is.null"
                f"&signwell_delivery_journal=is.null&version=eq.{expected_version}",
                headers={**_headers(), "Prefer": "return=representation"},
                json=record,
            )
    if response.status_code not in {200, 201}:
        raise RuntimeError("Could not save the custom document package draft.")
    rows = response.json()
    if not isinstance(rows, list) or not rows:
        raise PermissionError("That package draft changed or is unavailable. Reload it before saving.")
    row = rows[0]
    delivery_tracked = bool(row.get("signwell_document_id"))
    return {
        "id": row["id"], "transaction": row["transaction_type"],
        "documents": row["document_codes"], "clientInfo": row["client_info"],
        "version": row["version"], "status": row["status"],
        "signwellStatus": row.get("signwell_status"), "deliveryTracked": delivery_tracked,
        "createdAt": row["created_at"], "updatedAt": row["updated_at"],
        "saved": True, "sent": bool(row.get("sent_at")),
    }


async def _get_agent_document_package_draft(user, package_id):
    try:
        normalized_id = str(uuid.UUID(str(package_id or "")))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose a valid package draft.")
    rows = await _get(
        "hof_custom_document_packages?"
        f"id=eq.{urllib.parse.quote(normalized_id)}"
        f"&agent_user_id=eq.{urllib.parse.quote(str(user['id']))}"
        "&select=id,transaction_type,document_codes,client_info,version,status,signwell_status,created_at,updated_at,sent_at,signwell_document_id,signwell_delivery_journal"
        "&limit=1"
    )
    if not rows:
        raise PermissionError("That package draft is unavailable.")
    row = rows[0]
    return {
        "id": row["id"], "transaction": row["transaction_type"],
        "documents": row["document_codes"], "clientInfo": row["client_info"],
        "version": row["version"], "status": row["status"],
        "signwellStatus": row.get("signwell_status"),
        "createdAt": row["created_at"], "updatedAt": row["updated_at"],
        "saved": True, "sent": bool(row.get("sent_at")),
        "deliveryTracked": bool(row.get("signwell_document_id")),
        "creationPending": (isinstance(row.get("signwell_delivery_journal"), dict)
                            and row["signwell_delivery_journal"].get("phase") == "creating"
                            and not row.get("signwell_document_id")),
    }


async def _list_agent_document_package_drafts(user):
    rows = await _get(
        "hof_custom_document_packages?"
        f"agent_user_id=eq.{urllib.parse.quote(str(user['id']))}"
        "&select=id,transaction_type,document_codes,client_info,version,status,signwell_status,updated_at"
        "&order=updated_at.desc&limit=25"
    )
    drafts = []
    for row in rows:
        client_info = row.get("client_info") if isinstance(row.get("client_info"), dict) else {}
        parties = client_info.get("parties") if isinstance(client_info.get("parties"), list) else []
        names = [party.get("name", "") for party in parties
                 if isinstance(party, dict) and isinstance(party.get("name"), str)]
        drafts.append({
            "id": row["id"], "transaction": row["transaction_type"],
            "documents": row["document_codes"], "clientNames": names,
            "version": row["version"], "status": row["status"],
            "signwellStatus": row.get("signwell_status"),
            "updatedAt": row["updated_at"],
        })
    return drafts



async def _list_agent_document_package_prepared_drafts(user, package_id=None, include_disclosures=False):
    """List owned drafts with safe availability hints, not reservation identities.

    The optional package context enables its own recovery. Availability is only
    a picker hint: the send path must still reserve atomically after review.
    """
    if package_id is not None:
        try:
            package_id = str(uuid.UUID(str(package_id)))
        except (TypeError, ValueError, AttributeError):
            raise ValueError("Choose a valid custom package draft.") from None
    codes = ",".join(sorted(TXR_SIGNING_FORM_CODES))
    rows = await _get(
        "hof_standalone_agreements?"
        f"agent_user_id=eq.{urllib.parse.quote(str(user.get('id') or ''), safe='')}"
        "&status=in.(draft,failed)&signwell_document_id=is.null"
        f"&form_code=in.({urllib.parse.quote(codes, safe='-,')})"
        "&select=id,form_code,client_names,status,updated_at,agreement_data"
        "&order=updated_at.desc&limit=100"
    )
    if not isinstance(rows, list) or len(rows) > 100:
        raise RuntimeError("Your saved forms could not be confirmed. Please try again.")
    usable = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        try:
            identity = str(uuid.UUID(str(row.get("id") or "")))
            document_codes = agent_document_package.prepared_document_codes(row)
        except (ValueError, TypeError, AttributeError):
            continue
        usable.append(({**row, "id": identity}, document_codes))
    ids = [row["id"] for row, _ in usable]
    if len(set(ids)) != len(ids):
        raise RuntimeError("Your saved forms could not be confirmed. Please try again.")
    reservations = {}
    if ids:
        try:
            claimed = await _get(
                "hof_signing_source_reservations?"
                f"agent_user_id=eq.{urllib.parse.quote(str(user.get('id') or ''), safe='')}"
                f"&agreement_id=in.({','.join(ids)})&select=agreement_id,package_id&limit=100"
            )
            if not isinstance(claimed, list) or len(claimed) > len(ids):
                raise ValueError()
            for claim in claimed:
                if not isinstance(claim, dict) or claim.get("agreement_id") not in ids:
                    raise ValueError()
                identity = claim["agreement_id"]
                if identity in reservations:
                    raise ValueError()
                target = claim.get("package_id")
                if target is not None:
                    target = str(uuid.UUID(str(target)))
                reservations[identity] = ("this_package" if target is not None and target == package_id
                                          else "other_request")
        except Exception:
            raise RuntimeError("Your saved forms' signing availability could not be confirmed. Please try again.") from None
    result = [{
        "id": row["id"], "formCode": row["form_code"], "documentCodes": document_codes,
        "clientNames": list(row.get("client_names") or []),
        "status": row["status"], "updatedAt": row.get("updated_at"),
        "signingAvailability": reservations.get(row["id"], "available"),
    } for row, document_codes in usable]
    for item, (row, _) in zip(result, usable):
        if row.get('form_code') in {'TXR-1905','TXR-1948','TXR-1917','TXR-1954','TXR-1953','TXR-1919','TXR-1914'}:
            data = row.get('agreement_data') or {}
            emails = data.get('client_emails')
            if isinstance(emails,list) and len(emails)==len(row.get('client_names') or []):
                item['partyNames'] = {'buyer':data.get('buyer_names'),'seller':data.get('seller_names')}
    if include_disclosures:
        result.extend(await _list_agent_document_package_disclosures(user, package_id))
    return result



async def _list_agent_document_package_disclosures(user, package_id):
    """Bounded reviewed-source discovery; never return answers, proof or other request IDs."""
    owner = urllib.parse.quote(str(user.get("id") or ""), safe="")
    rows = await _get(
        "hof_seller_disclosure_drafts?"
        f"agent_user_id=eq.{owner}&status=eq.draft&seller_review_attested=is.true"
        "&signwell_document_id=is.null&signature_offer_id=is.null"
        "&select=id,agent_user_id,brokerage_id,status,updated_at,property_address,seller_names,buyer_names,"
        "response_data,water_source_id,review_content_revision,seller_review_render_revision"
        "&order=updated_at.desc&limit=100")
    if not isinstance(rows, list) or len(rows) > 100:
        raise RuntimeError("Your reviewed disclosures could not be confirmed. Please try again.")
    from lib.seller_disclosure_explanations import RENDER_REVISION
    usable = []
    for row in rows:
        if (not isinstance(row, dict) or row.get("agent_user_id") != user["id"]
                or row.get("buyer_names") or row.get("status") != "draft"
                or row.get("seller_review_render_revision") != RENDER_REVISION
                or not isinstance(row.get("response_data"), dict)
                or signwell_delivery.JOURNAL_KEY in row["response_data"]):
            continue
        try:
            identity = str(uuid.UUID(str(row.get("id") or "")))
        except (ValueError, TypeError, AttributeError):
            continue
        usable.append({**row, "id": identity})
    ids = [row["id"] for row in usable]
    if len(set(ids)) != len(ids):
        raise RuntimeError("Your reviewed disclosures could not be confirmed. Please try again.")
    if not ids:
        return []
    links = await _get(
        "hof_seller_disclosure_review_links?"
        f"agent_user_id=eq.{owner}&draft_id=in.({','.join(ids)})&revoked_at=is.null"
        "&select=draft_id,agent_user_id,brokerage_id,seller_name,seller_index,seller_attested_at,"
        "seller_attested_name,review_content_revision,review_render_revision,revoked_at&limit=1000")
    if not isinstance(links, list) or len(links) >= 1000 or any(not isinstance(row, dict) for row in links):
        raise RuntimeError("Your sellers' current reviews could not be confirmed. Please try again.")
    claims = await _get(
        "hof_disclosure_signing_reservations?"
        f"agent_user_id=eq.{owner}&disclosure_id=in.({','.join(ids)})"
        "&select=disclosure_id,package_id&limit=100")
    reservations = {}
    if not isinstance(claims, list) or len(claims) > len(ids):
        raise RuntimeError("Your disclosures' signing availability could not be confirmed. Please try again.")
    for claim in claims:
        if (not isinstance(claim, dict) or claim.get("disclosure_id") not in ids
                or claim["disclosure_id"] in reservations):
            raise RuntimeError("Your disclosures' signing availability could not be confirmed. Please try again.")
        target = claim.get("package_id")
        try:
            target = str(uuid.UUID(str(target))) if target is not None else None
        except (TypeError, ValueError, AttributeError):
            raise RuntimeError("Your disclosures' signing availability could not be confirmed. Please try again.") from None
        reservations[claim["disclosure_id"]] = (
            "this_package" if target is not None and target == package_id else "other_request")
    result = []
    from lib.seller_disclosure_package import document_codes
    for row in usable:
        matching_links = [link for link in links if link.get("draft_id") == row["id"]
                          and link.get("agent_user_id") == row["agent_user_id"]
                          and link.get("brokerage_id") == row["brokerage_id"]]
        if not await _seller_reviews_complete_for_draft(row, review_links=matching_links):
            continue
        result.append({
            "id": row["id"], "sourceKind": "seller_disclosure", "formCode": TREC_55_1_FORM_CODE,
            "documentCodes": document_codes(row), "clientNames": row["seller_names"],
            "propertyAddress": row.get("property_address"), "status": row["status"],
            "updatedAt": row.get("updated_at"),
            "signingAvailability": reservations.get(row["id"], "available"),
        })
    return result


async def _load_agent_document_package_agreements(user, package_id, agreement_ids, disclosure_ids=None):
    """Load owner-scoped package inputs and enforce package compatibility."""
    try:
        normalized_package_id = str(uuid.UUID(str(package_id or "")))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose a valid custom package draft.")
    owner = urllib.parse.quote(str(user.get("id") or ""), safe="")
    packages = await _get(
        "hof_custom_document_packages?"
        f"id=eq.{urllib.parse.quote(normalized_package_id, safe='-')}"
        f"&agent_user_id=eq.{owner}&status=in.(draft,ready_for_review,failed)"
        "&select=id,transaction_type,document_codes,client_info,status,version,updated_at,signwell_document_id,signwell_status,signwell_delivery_journal,sent_at,signed_at&limit=1"
    )
    if not packages:
        raise PermissionError("That custom package draft is unavailable.")
    package = packages[0]
    if disclosure_ids is not None and not isinstance(disclosure_ids, list):
        raise ValueError("Choose the saved seller disclosures for this package.")
    disclosure_ids = ([] if disclosure_ids is None else
                      agent_document_package.normalize_agreement_ids(disclosure_ids) if disclosure_ids else [])
    if not isinstance(agreement_ids, list) or not isinstance(disclosure_ids, list):
        raise ValueError("Choose the saved documents for this package.")
    ids = agent_document_package.normalize_agreement_ids(agreement_ids) if agreement_ids else []
    if not 1 <= len(ids) + len(disclosure_ids) <= 8 or len(disclosure_ids) > 1:
        raise ValueError("Choose up to eight saved forms and one seller disclosure.")
    id_filter = ",".join(urllib.parse.quote(item, safe="-") for item in ids)
    rows = await _get(
        "hof_standalone_agreements?"
        f"id=in.({id_filter})&agent_user_id=eq.{owner}"
        "&select=id,agent_user_id,brokerage_id,form_code,form_source_id,source_revision,client_names,agreement_data,status,signwell_document_id,updated_at"
        "&limit=8"
    ) if ids else []
    ordered = agent_document_package.validate_draft_set(
        rows, ids, sendable_form_codes=TXR_SIGNING_FORM_CODES,
    ) if ids else []
    if disclosure_ids:
        client_info = package.get("client_info") or {}
        names = [party.get("name") for party in client_info.get("parties", [])]
        if package.get("transaction_type") != "seller":
            raise ValueError("Choose a seller package for seller disclosures.")
        from lib.seller_disclosure_package import validate_package_draft
        disclosures = await _get(
            "hof_seller_disclosure_drafts?"
            f"id=eq.{disclosure_ids[0]}&agent_user_id=eq.{owner}"
            "&status=eq.draft&seller_review_attested=is.true"
            "&select=id,agent_user_id,brokerage_id,status,updated_at,property_address,seller_names,buyer_names,"
            "response_data,water_rights_data,water_source_id,signwell_document_id,signature_offer_id,"
            "review_content_revision,seller_review_render_revision&limit=1")
        if not isinstance(disclosures, list) or len(disclosures) != 1:
            raise PermissionError("That reviewed seller disclosure is unavailable.")
        disclosure = disclosures[0]
        if disclosure.get("id") != disclosure_ids[0] or disclosure.get("agent_user_id") != user["id"]:
            raise PermissionError("That reviewed seller disclosure is unavailable.")
        validate_package_draft(disclosure, names, client_info.get("propertyAddress"))
        for row in ordered:
            if row.get("form_code") in TXR_LISTING_FORM_CODES:
                listing_address = (row.get("agreement_data") or {}).get("property_address")
                if not listing_address:
                    raise ValueError("Review the listing property before adding its disclosure.")
                validate_package_draft(disclosure, names, listing_address)
        from lib.seller_disclosure_explanations import RENDER_REVISION
        if (disclosure.get("seller_review_render_revision") != RENDER_REVISION
                or not await _seller_reviews_complete_for_draft(disclosure)):
            raise PermissionError("Every seller must review the current disclosure before signing.")
        if ordered and any(row.get("brokerage_id") != disclosure.get("brokerage_id") for row in ordered):
            raise ValueError("Choose documents prepared for the same brokerage.")
        ordered.append({**disclosure, "form_code": TREC_55_1_FORM_CODE,
                        "client_names": disclosure["seller_names"], "_hof_source_kind": "seller_disclosure"})

    agent_document_package.validate_package_completeness(
        package.get("document_codes"),
        [code for row in ordered for code in agent_document_package.prepared_document_codes(row)],
    )
    client_info = package.get("client_info") if isinstance(package.get("client_info"), dict) else {}
    parties = client_info.get("parties") if isinstance(client_info.get("parties"), list) else []
    package_names = [" ".join(str(party.get("name") or "").split()) for party in parties if isinstance(party, dict)]
    for row in ordered:
        if row.get('form_code') in {'TXR-1905','TXR-1948','TXR-1917','TXR-1954','TXR-1953','TXR-1919','TXR-1914'}:
            agent_document_package.package_purchase_addendum_signers(row, package)
    if not package_names or any((row.get("client_names") or []) != package_names for row in ordered if row.get('form_code') not in {'TXR-1905','TXR-1948','TXR-1917','TXR-1954','TXR-1953','TXR-1919','TXR-1914'}):
        raise ValueError("The prepared documents must use the clients saved in this package draft.")
    return normalized_package_id, package, ordered


async def _validate_agent_document_package_agreements(user, package_id, agreement_ids, disclosure_ids=None):
    """Check saved selections and client identity before package composition."""
    normalized_package_id, _, ordered = await _load_agent_document_package_agreements(
        user, package_id, agreement_ids, **({"disclosure_ids": disclosure_ids} if disclosure_ids is not None else {})
    )
    return {
        "packageId": normalized_package_id,
        "agreements": [
            {
                "id": row["id"], "formCode": row["form_code"],
                "clientNames": list(row.get("client_names") or []), "status": row["status"],
                **({"sourceKind": "seller_disclosure"} if row.get("_hof_source_kind") else {}),
            }
            for row in ordered
        ],
        "compatible": True,
        "combinedSigningAvailable": bool(TXR_SIGNING_ENABLED and SIGNWELL_ENABLED and SIGNWELL_API_KEY),
        "sent": False,
    }



async def _append_representation_package(user, agreement, primary_pdf, brokerage, *, fingerprint_context=None, for_signing=False):
    """Append only the selected, approved notice and/or the agent's saved IABS."""
    data = agreement.get("agreement_data") or {}
    package = data.get("document_package")
    if isinstance(package, dict) and "version" in package:
        return await _append_selected_representation_packet(user, agreement, primary_pdf, brokerage,
            fingerprint_context=fingerprint_context, for_signing=for_signing)
    documents = package.get("documents") if isinstance(package, dict) else None
    include_iabs = isinstance(package, dict) and package.get("include_agent_iabs") is True
    if not documents and not include_iabs:
        return primary_pdf
    form_code = agreement.get("form_code")
    if (form_code not in {TXR_1501_FORM_CODE, TXR_1506_FORM_CODE, TXR_1507_FORM_CODE, TXR_1508_FORM_CODE}
            or not isinstance(documents, list) or len(documents) > 1):
        raise ValueError("This representation document package is not available.")
    if form_code == TXR_1506_FORM_CODE and documents:
        raise ValueError("This standalone package can include only your saved IABS.")
    if documents and (not isinstance(documents[0], dict) or documents[0].get("form_code") != TXR_1506_FORM_CODE):
        raise ValueError("This related representation document is not available.")
    related_pdf = related_fields = None
    item = documents[0] if documents else None
    if item:
        sources = await _get(
            "hof_brokerage_form_sources?"
            f"id=eq.{urllib.parse.quote(str(item.get('form_source_id') or ''))}"
            f"&form_code=eq.{TXR_1506_FORM_CODE}&status=eq.approved&authorization_attested=is.true"
            "&select=id,source_revision,storage_bucket,storage_path,original_filename&limit=1"
        )
        if not sources or sources[0].get("source_revision") != item.get("source_revision"):
            raise ValueError("The selected TXR-1506 source changed. Reopen the draft and review it again.")
        source = sources[0]
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.get(
                f"{SUPABASE_URL}/storage/v1/object/"
                f"{urllib.parse.quote(str(source['storage_bucket']), safe='')}/"
                f"{urllib.parse.quote(str(source['storage_path']), safe='/')}",
                headers=_headers(),
            )
        if response.status_code != 200 or not response.content.startswith(b"%PDF"):
            raise RuntimeError("The approved TXR-1506 source could not be loaded.")
        from lib.txr_1506 import render_txr_1506, build_signwell_fields_txr1506
        clients = agreement.get("client_names") or []
        notice_data = {key: item[key] for key in (
            "consumer_role", "additional_notice", "notice_acknowledgment", "signer_plan")}
        notice_data["client_names"] = clients
        notice_data["_for_signing"] = bool(for_signing)
        related_pdf = render_txr_1506(response.content, notice_data, brokerage)
        from io import BytesIO
        from pypdf import PdfReader
        related_fields = build_signwell_fields_txr1506(notice_data, client_count=len(clients),
            page_count=len(PdfReader(BytesIO(related_pdf)).pages))
        related_source_sha256 = hashlib.sha256(response.content).hexdigest()
    else:
        related_source_sha256 = None
    information_documents = []
    if include_iabs:
        iabs = await _agent_iabs_profile_record(
            user, expected_id=package.get("iabs_profile_document_id"),
            expected_updated_at=package.get("iabs_profile_updated_at"))
        async with httpx.AsyncClient(timeout=20) as client:
            iabs_response = await client.get(
                f"{SUPABASE_URL}/storage/v1/object/agent-documents/{urllib.parse.quote(str(user['id']), safe='')}/iabs.pdf",
                headers=_headers(),
            )
        if (iabs_response.status_code != 200 or not iabs_response.content.startswith(b"%PDF")
                or len(iabs_response.content) != iabs["byte_size"]):
            raise RuntimeError("Your saved IABS could not be loaded. Open My IABS and try again.")
        await _agent_iabs_profile_record(
            user, expected_id=package.get("iabs_profile_document_id"),
            expected_updated_at=package.get("iabs_profile_updated_at"))
        information_documents.append(("IABS", iabs_response.content))
        iabs_sha256 = hashlib.sha256(iabs_response.content).hexdigest()
    else:
        iabs_sha256 = None
    from lib.representation_package import compose_representation_package
    clients = agreement.get("client_names") or []
    count = len(clients)
    signer_ids = [str(index) for index in range(1, count + 1)]
    signer_ids.append("associate" if data.get("signer_plan") in {
        "clients_and_associate", "consumers_and_associate", "associate_and_clients"
    } else "broker")
    primary_fields = _txr_signwell_fields(form_code,
        {"client_names": clients, **data}, count,
        rendered_pdf=primary_pdf)
    combined = compose_representation_package(primary_pdf, primary_fields, related_pdf,
        related_fields, recipients=signer_ids, information_documents=information_documents)
    if fingerprint_context is not None:
        fingerprint_context["representation_package"] = {
            **combined.manifest,
            **({"related_source_sha256": related_source_sha256} if related_source_sha256 else {}),
            **({"iabs_sha256": iabs_sha256} if iabs_sha256 else {}),
        }
    # The send path rebuilds its signer fields from the returned combined PDF.
    agreement.setdefault("_hof_combined_signwell_fields", combined.fields)
    return combined.pdf


async def _prepare_agent_document_package_signing(user, package_id, agreement_ids, disclosure_ids=None):
    """Revalidate and build a multi-file package payload without provider calls."""
    normalized_package_id, package, agreements = await _load_agent_document_package_agreements(
        user, package_id, agreement_ids, **({"disclosure_ids": disclosure_ids} if disclosure_ids is not None else {})
    )
    client_info = package.get("client_info") or {}
    parties = client_info.get("parties") or []
    client_emails = [str(party.get("email") or "").strip() for party in parties]
    client_names = [str(party.get("name") or "").strip() for party in parties]
    if (len(client_emails) != len(client_names) or not client_emails
            or any(not _valid_email(email) for email in client_emails)):
        raise ValueError("Review the saved client name and email details before preparing this package.")

    documents = []
    recipient_groups = []
    content_fingerprints = []
    for agreement in agreements:
        if agreement.get("_hof_source_kind") == "seller_disclosure":
            plan = await _prepare_owned_seller_disclosure_package_document(
                user, agreement["id"], client_names, client_emails, client_info.get("propertyAddress"))
            agreement["_hof_disclosure_source_reference"] = {
                key: value for key, value in plan["source_reference"].items() if key != "kind"}
            documents.append({"form_code": TREC_55_1_FORM_CODE,
                              "source_revision": agreement.get("review_content_revision"),
                              "pdf_bytes": plan["pdf_bytes"], "fields": plan["fields"]})
            recipient_groups.append(plan["recipients"])
            content_fingerprints.append(plan["content_fingerprint"])
            continue
        form_code = str(agreement.get("form_code") or "")
        if form_code in TXR_LISTING_FORM_CODES:
            validator = _txr1101_stored_answers if form_code == TXR_1101_FORM_CODE else _txr1102_stored_answers
            answers = validator(agreement.get("agreement_data") or {}, agreement.get("client_names") or [])
            if form_code == TXR_1101_FORM_CODE and answers.get("foreign_person") == "unanswered":
                raise ValueError("Complete the seller’s foreign-person answer in the listing before reviewing this package.")
        professional_context = {}
        recipients = await _standalone_signing_recipients(
            user, agreement, (agent_document_package.package_purchase_addendum_signers(agreement,package)[1] if form_code in {'TXR-1905','TXR-1948','TXR-1917','TXR-1954','TXR-1953','TXR-1919','TXR-1914'} else client_emails), professional_context=professional_context)
        render_context = {}
        rendered = await _render_owned_representation_agreement(
            user, agreement, for_signing=True, fingerprint_context=render_context,
            professional_context=professional_context or None, include_package=True
        )
        fields = (render_context.get("listing_packet_fields") if form_code in TXR_LISTING_FORM_CODES
                  else render_context.get("representation_package_fields"))
        if form_code not in TXR_LISTING_FORM_CODES and fields is None:
            fields = agreement.pop("_hof_combined_signwell_fields", None)
        if form_code in TXR_LISTING_FORM_CODES and fields is None:
            raise ValueError("The listing packet could not be confirmed. Reopen its review before sending.")
        if form_code in TXR_LISTING_FORM_CODES:
            manifest = render_context["listing_packet"]
            agreement["_hof_package_listing_review"] = {
                "included": [row["label"] for row in manifest["included"]],
                "pending": [row["label"] for row in manifest["pending"]],
                "otherDocuments": manifest.get("other_documents") or "",
                "remainingActions": list(dict.fromkeys(action for row in manifest["included"]
                                                      for action in row.get("remaining_actions", []))),
            }
            if any(row.get("code") == "C" for row in manifest["included"]):
                agreement["_hof_package_listing_review"]["remainingActions"].append(
                    "Lead pamphlet and report delivery remain separate from this signing packet.")
            agreement["_hof_package_listing_manifest"] = manifest
            if any(row.get("_hof_source_kind") == "seller_disclosure" for row in agreements):
                resolved = [row["label"] for row in manifest["pending"] if row.get("code") == "B"]
                if resolved:
                    review = agreement["_hof_package_listing_review"]
                    review["pending"] = [row["label"] for row in manifest["pending"] if row.get("code") != "B"]
                    review["included"].extend(label + " (separate file in this package)" for label in resolved)
        if fields is None:
            fields = _txr_signwell_fields(
                form_code,
                {"client_names": agreement.get("client_names") or [], **(agreement.get("agreement_data") or {})},
                len(agreement.get("client_names") or []),
                rendered_pdf=rendered,
            )
        documents.append({
            "form_code": form_code,
            "source_revision": agreement.get("source_revision"),
            "pdf_bytes": rendered,
            "fields": fields[0] if isinstance(fields, list) and len(fields) == 1 else None,
            **({"checkbox_groups": render_context.get("listing_packet_checkbox_groups", []),
                "conditional_rules": render_context.get("listing_packet_conditional_rules", [])}
               if form_code in TXR_LISTING_FORM_CODES else {}),
        })
        recipient_groups.append(recipients)
        content_fingerprints.append(agent_document_package.document_content_fingerprint(agreement, render_context))

    selected_codes = set(package.get("document_codes") or [])
    information_document_codes = []
    information_document_hashes = {}
    if "IABS" in selected_codes:
        client_info = package.get("client_info") if isinstance(package.get("client_info"), dict) else {}
        profile_documents = client_info.get("profileDocuments") if isinstance(client_info.get("profileDocuments"), dict) else {}
        iabs_snapshot = profile_documents.get("IABS") if isinstance(profile_documents.get("IABS"), dict) else {}
        if not iabs_snapshot.get("id") or not iabs_snapshot.get("updatedAt"):
            raise ValueError("The saved IABS selection is incomplete. Edit the package and save it again.")
        bundled_iabs = [row for row in agreements if "IABS" in agent_document_package.prepared_document_codes(row)]
        if bundled_iabs and bundled_iabs[0].get("form_code") in TXR_LISTING_FORM_CODES:
            iabs_pdf, _ = await _agent_iabs_profile_pdf(
                user, expected_id=iabs_snapshot["id"], expected_updated_at=iabs_snapshot["updatedAt"])
            iabs_hash = hashlib.sha256(iabs_pdf).hexdigest()
            included = (bundled_iabs[0].get("_hof_package_listing_manifest") or {}).get("included", [])
            if not any(row.get("code") == "A" and row.get("content_fingerprint") == iabs_hash for row in included):
                raise ValueError("The listing’s IABS differs from this package. Review the saved IABS and listing again.")
            information_document_hashes["IABS"] = iabs_hash
        elif bundled_iabs:
            saved = bundled_iabs[0]["agreement_data"]["document_package"]
            if (saved.get("iabs_profile_document_id") != iabs_snapshot["id"]
                    or saved.get("iabs_profile_updated_at") != iabs_snapshot["updatedAt"]):
                raise ValueError("The saved form and package use different IABS versions. Review the IABS selection again.")
            # Its renderer already loaded/rechecked the owner-scoped PDF. Do not append twice.
        else:
            iabs_pdf, _ = await _agent_iabs_profile_pdf(
                user, expected_id=iabs_snapshot.get("id"), expected_updated_at=iabs_snapshot.get("updatedAt"),
            )
            information_document_hashes["IABS"] = hashlib.sha256(iabs_pdf).hexdigest()
            from lib.representation_package import compose_representation_package
            first_document = documents[0]
            recipients = [str(item.get("id") or "") for item in recipient_groups[0]]
            composed = compose_representation_package(
                first_document["pdf_bytes"], [first_document["fields"]],
                recipients=recipients, information_documents=[("IABS", iabs_pdf)],
            )
            first_document["pdf_bytes"] = composed.pdf
            first_document["fields"] = composed.fields[0]
        information_document_codes.append("IABS")

    payload = agent_document_package.build_multifile_envelope(
        documents, recipient_groups, package_id=normalized_package_id,
        test_mode=SIGNWELL_TEST_MODE,
    )
    payload["metadata"]["document_content_fingerprints"] = content_fingerprints
    payload["metadata"]["information_document_hashes"] = information_document_hashes
    payload["metadata"]["information_document_codes"] = information_document_codes
    payload["metadata"]["document_codes"] = list(dict.fromkeys(
        [code for row in agreements for code in agent_document_package.prepared_document_codes(row)]
        + information_document_codes
    ))
    return normalized_package_id, package, agreements, payload


def _agent_document_package_signing_context(user, package_id, package, agreements, payload):
    """Use the same stable identity for preview confirmation and delivery retries."""
    document_codes = list(payload.get("metadata", {}).get("document_codes")
                          or payload.get("metadata", {}).get("form_codes") or [])
    information_document_codes = list(payload.get("metadata", {}).get("information_document_codes") or [])
    document_codes.extend(code for code in information_document_codes if code not in document_codes)
    source_revisions = [str(row.get("source_revision") or "") for row in agreements]
    return {
        "owner_id": str(user["id"]), "package_id": package_id,
        "transaction_type": package.get("transaction_type"),
        "document_codes": document_codes, "source_revisions": source_revisions,
        "information_document_codes": information_document_codes,
        "client_info": package.get("client_info") or {},
        "signing_sources": [{"id": row["id"], "updated_at": row.get("updated_at")} for row in agreements
                            if row.get("_hof_source_kind") != "seller_disclosure"],
        **({"disclosure_signing_sources": [row["_hof_disclosure_source_reference"] for row in agreements
                                          if row.get("_hof_source_kind") == "seller_disclosure"]}
           if any(row.get("_hof_source_kind") == "seller_disclosure" for row in agreements) else {}),
    }


async def _preview_agent_document_package_signing(user, package_id, agreement_ids, disclosure_ids=None):
    """Render and review current approved-source forms without provider calls."""
    normalized_package_id, package, agreements, payload = await _prepare_agent_document_package_signing(
        user, package_id, agreement_ids, **({"disclosure_ids": disclosure_ids} if disclosure_ids is not None else {})
    )
    return {
        "packageId": normalized_package_id,
        "packageFingerprint": signwell_delivery.request_fingerprint(payload,
            _agent_document_package_signing_context(user, normalized_package_id, package, agreements, payload)),
        "documents": [
            {"formCode": code, "fileName": item["name"], "fieldCount": len(fields),
             "documentCodes": agent_document_package.prepared_document_codes(agreement),
             **({"listingPacket": agreement["_hof_package_listing_review"]}
                if agreement.get("_hof_package_listing_review") else {})}
            for code, item, fields, agreement in zip(payload["metadata"]["form_codes"], payload["files"], payload["fields"], agreements)
        ],
        "informationDocuments": payload["metadata"].get("information_document_codes", []),
        "recipients": payload["recipients"],
        "combinedSigningAvailable": bool(TXR_SIGNING_ENABLED and SIGNWELL_ENABLED and SIGNWELL_API_KEY),
        "sent": False,
        "providerRequestCreated": False,
    }



async def _send_agent_document_package(user, package_id, agreement_ids, confirmed_fingerprint=None, disclosure_ids=None, *, _expected_version=None, _expected_document_id=None):
    """Send one verified multi-file request through the durable SignWell journal."""
    if not TXR_SIGNING_ENABLED:
        raise PermissionError("Signature sending is not available right now. Your package remains saved for review.")
    if not SIGNWELL_ENABLED or not SIGNWELL_API_KEY:
        raise RuntimeError("The signing service is temporarily unavailable. Your package remains saved for review.")
    if not isinstance(confirmed_fingerprint, str) or not re.fullmatch(r"[0-9a-f]{64}", confirmed_fingerprint):
        raise ValueError("Review the current package and signer details before sending.")
    package_id, package, agreements, payload = await _prepare_agent_document_package_signing(
        user, package_id, agreement_ids, **({"disclosure_ids": disclosure_ids} if disclosure_ids is not None else {})
    )
    if _expected_version is not None and (type(_expected_version) is not int or package.get('version') != _expected_version):
        raise PermissionError('This package changed after review. Check its saved attempt before sending.')
    if _expected_document_id is not None and (not isinstance(_expected_document_id, str)
            or package.get('signwell_document_id') != _expected_document_id):
        raise PermissionError('The saved signing request changed. No replacement was requested.')
    if package.get("status") not in {"draft", "ready_for_review", "failed"}:
        raise PermissionError("This package has already been sent. Refresh its signature status to continue.")
    context = _agent_document_package_signing_context(user, package_id, package, agreements, payload)
    current_fingerprint = signwell_delivery.request_fingerprint(payload, context)
    if not secrets.compare_digest(current_fingerprint, confirmed_fingerprint):
        raise PermissionError("This package changed after review. Review the current documents and signers again before sending.")
    delivery = await _deliver_tracked_signwell_request(
        user, "hof_custom_document_packages", package, "signwell_delivery_journal", {}, payload, context,
        reserve_creation=True,
    )
    document = delivery.get("document") if isinstance(delivery, dict) else {}
    return {
        "packageId": package_id, "status": delivery["state"],
        "signwellStatus": str(document.get("status") or "")[:80],
        "message": delivery["message"], "recovered": delivery["recovered"],
        "recipientCount": len(payload.get("recipients") or []),
        "testMode": SIGNWELL_TEST_MODE,
    }


async def _inspect_native_package_document(document_id):
    if not SIGNWELL_ENABLED or not SIGNWELL_API_KEY:
        raise RuntimeError('The signing service is unavailable.')
    async with httpx.AsyncClient(timeout=45) as client:
        response = await client.get('https://www.signwell.com/api/v1/documents/' + urllib.parse.quote(document_id, safe=''),
                                    headers={'X-Api-Key': SIGNWELL_API_KEY})
    if response.status_code != 200:
        raise RuntimeError('The saved signing status is unavailable.')
    return response.json()


async def _download_native_completed_package_pdf(document_id):
    if not SIGNWELL_API_KEY:
        raise RuntimeError('The signing service is unavailable.')
    async with httpx.AsyncClient(timeout=90) as client:
        response = await client.get('https://www.signwell.com/api/v1/documents/' + urllib.parse.quote(document_id, safe='')
            + '/completed_pdf?audit_page=true&file_format=pdf&url_only=false',
            headers={'X-Api-Key': SIGNWELL_API_KEY, 'Accept': 'application/pdf'})
    if response.status_code != 200 or response.headers.get('content-type', '').split(';')[0].strip().lower() != 'application/pdf':
        raise RuntimeError('The signed package PDF is not ready. Check status and try again.')
    return response.content


async def _reconcile_native_package_status(user, record, document_id, state, provider_status):
    if state not in {'sent', 'signed', 'void'} or record.get('status') in {'signed', 'void'}:
        return
    now = datetime.now(timezone.utc).isoformat()
    body = {'status': state, 'signwell_status': provider_status[:80], 'updated_at': now}
    if state in {'sent', 'signed'} and not record.get('sent_at'): body['sent_at'] = now
    if state == 'signed': body['signed_at'] = now
    query = (f"id=eq.{urllib.parse.quote(record['id'], safe='')}&agent_user_id=eq.{urllib.parse.quote(user['id'], safe='')}"
             f"&signwell_document_id=eq.{urllib.parse.quote(document_id, safe='')}&status=eq.{urllib.parse.quote(record['status'], safe='')}"
             f"&version=eq.{record['version']}&updated_at=eq.{urllib.parse.quote(record['updated_at'], safe='')}")
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.patch(f'{SUPABASE_URL}/rest/v1/hof_custom_document_packages?{query}',
                                      headers={**_headers(), 'Prefer': 'return=representation'}, json=body)
    if response.status_code >= 300:
        raise RuntimeError('The saved signing status could not be confirmed.')
    # The caller always checks the owned persisted row, including zero-row or
    # lost responses; this status update never creates or sends an invitation.



async def _save_agent_contract_timeline(user, data):
    """Save confirmed dates on an owned, active packet using optimistic locking."""
    if not isinstance(data, dict) or set(data) != {
        "action", "offerId", "effectiveDate", "closingDate", "milestones", "expectedUpdatedAt"
    }:
        raise ValueError("Provide only the offer and confirmed contract dates.")
    try:
        offer_id = str(uuid.UUID(str(data.get("offerId") or "")))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose a valid offer.")
    expected = data.get("expectedUpdatedAt")
    if expected is not None and (not isinstance(expected, str) or len(expected) > 64):
        raise ValueError("Reload the contract timeline before saving changes.")
    owner = urllib.parse.quote(str(user["id"]))
    normalized_id = urllib.parse.quote(offer_id)
    path = ("hof_offers?"
            f"id=eq.{normalized_id}&user_id=eq.{owner}&deleted_at=is.null"
            "&select=id,status,offer_data,option_days,signwell_document_id&limit=1")
    rows = await _get(path)
    if not rows:
        raise PermissionError("That offer is unavailable.")
    row = rows[0]
    offer_data = row.get("offer_data") if isinstance(row.get("offer_data"), dict) else {}
    if not agent_contract_timeline.can_track_offer(row):
        raise PermissionError("This offer is not available for contract timeline updates.")
    previous = offer_data.get("transactionTracking") if isinstance(offer_data.get("transactionTracking"), dict) else {}
    actual = previous.get("updatedAt")
    if actual != expected:
        raise PermissionError("Please refresh My Offers before saving. The contract timeline changed in another session.")
    raw_days = offer_data.get("optionDays", offer_data.get("option_days", row.get("option_days")))
    tracking = agent_contract_timeline.build_tracking(data, agent_contract_timeline.normalize_option_days(raw_days))
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.post(
            f"{SUPABASE_URL}/rest/v1/rpc/hof_save_agent_contract_timeline",
            headers=_headers(),
            json={
                "p_offer_id": offer_id,
                "p_owner_id": str(user["id"]),
                "p_expected_status": row.get("status"),
                "p_expected_updated_at": actual,
                "p_expected_option_days": raw_days,
                "p_tracking": tracking,
            },
        )
    if response.status_code >= 400:
        raise RuntimeError("Could not save the contract timeline.")
    try:
        saved = response.json()
    except ValueError as exc:
        raise RuntimeError("The saved contract timeline could not be confirmed.") from exc
    if saved is None:
        raise PermissionError("Please refresh My Offers and review the dates before saving. The offer changed while you were saving.")
    if saved != tracking:
        raise RuntimeError("The saved contract timeline could not be confirmed.")
    return {"offerId": offer_id, "tracking": saved}


async def _agent_seller_disclosure_offer_context(user, offer_id):
    owner = listing_workspace_offer_comparison.normalized_uuid(
        user.get("id"), "Sign in again to open this offer."
    )
    offer_id = listing_workspace_offer_comparison.normalized_uuid(
        offer_id, "Choose a valid offer."
    )
    rows = await _get(
        "hof_offers?"
        f"id=eq.{urllib.parse.quote(offer_id, safe='')}"
        f"&user_id=eq.{urllib.parse.quote(owner, safe='')}"
        "&deleted_at=is.null&select=id,property_address,offer_data&limit=1"
    )
    if rows == []:
        return None
    if (not isinstance(rows, list) or len(rows) != 1
            or not isinstance(rows[0], dict) or rows[0].get("id") != offer_id):
        raise RuntimeError("Offer disclosure context is temporarily unavailable.")
    row = rows[0]
    details = row.get("offer_data") if isinstance(row.get("offer_data"), dict) else {}

    def text(value, limit):
        return value.strip()[:limit] if isinstance(value, str) else ""

    return {
        "offerId": offer_id,
        "propertyAddress": text(row.get("property_address"), 500)
        or text(details.get("propertyAddress") or details.get("propAddress"), 500),
        "seller1Name": text(details.get("seller1Name") or details.get("seller1"), 180),
        "seller2Name": text(details.get("seller2Name") or details.get("seller2"), 180),
        "seller1Email": text(details.get("seller1Email"), 254),
        "seller2Email": text(details.get("seller2Email"), 254),
    }


async def _agent_offer_activity_timeline(user, offer_id, offer_verified=False, *, offset=None, page_size=None):
    owner = listing_workspace_offer_comparison.normalized_uuid(
        user.get("id"), "Sign in again to open this offer."
    )
    offer_id = listing_workspace_offer_comparison.normalized_uuid(
        offer_id, "Choose a valid offer."
    )
    paginated = offset is not None or page_size is not None
    if paginated:
        try:
            offset = int(offset if offset is not None else "0")
            page_size = int(page_size if page_size is not None else "20")
        except (TypeError, ValueError):
            raise ValueError("Choose a valid offer activity page.")
        if not 0 <= offset <= 10000 or not 1 <= page_size <= 20:
            raise ValueError("Choose a valid offer activity page.")
    if not offer_verified:
        offer_rows = await _get(
            "hof_offers?"
            f"id=eq.{urllib.parse.quote(offer_id, safe='')}"
            f"&user_id=eq.{urllib.parse.quote(owner, safe='')}"
            "&deleted_at=is.null&select=id&limit=1"
        )
        if not isinstance(offer_rows, list):
            raise RuntimeError("Offer activity ownership check failed.")
        if not offer_rows:
            return None
    selection = "id,event_type,status,created_at" if paginated else "id,event_type,status,metadata,created_at"
    page_query = f"offset={offset}&limit={page_size + 1}" if paginated else "limit=20"
    event_rows = await _get(
        "hof_offer_events?"
        f"user_id=eq.{urllib.parse.quote(owner, safe='')}"
        f"&offer_id=eq.{urllib.parse.quote(offer_id, safe='')}"
        f"&select={selection}"
        f"&order=created_at.desc,id.desc&{page_query}"
    )
    if not isinstance(event_rows, list):
        raise RuntimeError("Offer activity response is unavailable.")

    def safe_text(value, limit):
        return value.strip()[:limit] if isinstance(value, str) else ""

    events = []
    for row in event_rows[:page_size] if paginated else event_rows:
        metadata = row.get("metadata") if isinstance(row.get("metadata"), dict) else {}
        safe_metadata = {
            key: safe_text(metadata.get(key), limit)
            for key, limit in {
                "status": 80, "signwell_status": 80, "message": 240,
                "document_id": 160, "signwell_document_id": 160,
            }.items()
            if isinstance(metadata.get(key), str) and metadata.get(key).strip()
        }
        events.append({
            "id": row.get("id"),
            "event_type": safe_text(row.get("event_type"), 120),
            "status": safe_text(row.get("status"), 80),
            **({"metadata": safe_metadata} if not paginated else {}),
            "created_at": safe_text(row.get("created_at"), 64),
        })
    result = {"offerId": offer_id, "events": events}
    if paginated:
        next_offset = offset + len(events)
        result.update(nextOffset=next_offset, hasMore=len(event_rows) > page_size and next_offset <= 10000)
    return result


_AGENT_OFFER_WORKSPACE_FIELDS = (
    "id", "role", "property_address", "property_city", "property_state", "property_zip",
    "buyer_name", "buyer2_name", "buyer_email", "offer_price", "status", "last_updated", "created_at",
    "generated_at", "signwell_document_id", "signwell_status",
)
_AGENT_OFFER_WORKSPACE_SELECT = ",".join((*_AGENT_OFFER_WORKSPACE_FIELDS, "offer_data", "option_days"))


def _project_agent_offer_workspace_row(row):
    text_limits = {
        "propertyAddress": 500, "propAddress": 500, "city": 120,
        "propCity": 120, "propertyCity": 120, "state": 80, "propState": 80,
        "zip": 24, "propZip": 24, "buyerName": 200, "buyerEmail": 254,
        "email": 254, "buyer1First": 100, "buyer1Last": 100,
        "financing": 80, "hoa": 20, "appraisalAddendum": 80,
        "saleContingency": 20, "backupOffer": 20, "nonRealtyItems": 20,
        "leadBuiltBefore1978": 20, "status": 100, "signwellStatus": 100,
        "signwell_status": 100, "signwellDocumentId": 180, "signwell_document_id": 180,
        "userType": 80, "generatedAt": 64, "closingDate": 10, "closing_date": 10,
    }
    raw_data = row.get("offer_data") if isinstance(row.get("offer_data"), dict) else {}
    offer_data = {}
    for key, max_length in text_limits.items():
        value = raw_data.get(key)
        if isinstance(value, str) and value.strip():
            offer_data[key] = value.strip()[:max_length]
    if isinstance(raw_data.get("offerPrice"), (int, float)) and not isinstance(raw_data.get("offerPrice"), bool):
        offer_data["offerPrice"] = raw_data["offerPrice"]
    elif isinstance(raw_data.get("offerPrice"), str):
        # Historical interviews persisted price as text. Preserve this narrow
        # money field for the same strict client parser used by offer cards.
        legacy_price = raw_data["offerPrice"].strip()
        if len(legacy_price) <= 100 and re.fullmatch(r"\$?\s*(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\.[0-9]{1,2})?", legacy_price):
            offer_data["offerPrice"] = legacy_price
    raw_option_days = raw_data.get("optionDays", raw_data.get("option_days", row.get("option_days")))
    option_days = agent_contract_timeline.normalize_option_days(raw_option_days)
    if option_days:
        offer_data["optionDays"] = option_days
    signwell = raw_data.get("signwell")
    if isinstance(signwell, dict):
        safe_signwell = {
            key: signwell[key][:100] for key in ("status", "document_status")
            if isinstance(signwell.get(key), str) and signwell[key].strip()
        }
        if isinstance(signwell.get("document_id"), str):
            safe_signwell["document_id"] = signwell["document_id"][:180]
        response = signwell.get("response")
        if isinstance(response, dict):
            safe_response = {
                key: response[key][:limit] for key, limit in {
                    "status": 100, "document_status": 100, "id": 180, "document_id": 180,
                }.items()
                if isinstance(response.get(key), str) and response[key].strip()
            }
            if safe_response:
                safe_signwell["response"] = safe_response
        if safe_signwell:
            offer_data["signwell"] = safe_signwell
    delivery = raw_data.get("_hof_signature_delivery")
    if isinstance(delivery, dict) and isinstance(delivery.get("version"), int):
        offer_data["_hof_signature_delivery"] = {"version": delivery["version"]}
        document_id = row.get("signwell_document_id")
        provider_status = re.sub(r"[_\s-]+", " ", str(row.get("signwell_status") or "").strip().lower())
        if (
            delivery["version"] == 1
            and delivery.get("phase") == "sending"
            and document_id
            and delivery.get("document_id") == document_id
            and str(row.get("status") or "").strip().lower() in {"generated", "generation failed"}
            and provider_status in {
                "", "created", "draft", "generated", "saved", "not sent",
                "draft not sent", "delivery unconfirmed",
            }
        ):
            offer_data["_hof_signature_delivery"]["confirmationPending"] = True
    tracking = raw_data.get("transactionTracking")
    if isinstance(tracking, dict):
        safe_tracking = agent_contract_timeline.project_tracking(tracking)
        if safe_tracking:
            offer_data["transactionTracking"] = safe_tracking
    projected = {key: row.get(key) for key in _AGENT_OFFER_WORKSPACE_FIELDS}
    # Canonical summary field also supports clients reading historical drafts.
    # Keep secondary contact details out of this read-only projection.
    projected["buyer2_name"] = next((
        value.strip()[:200] for value in (
            row.get("buyer2_name"), raw_data.get("buyer2"), raw_data.get("buyer2Name")
        ) if isinstance(value, str) and value.strip()
    ), "")
    projected["offer_data"] = offer_data
    return projected


_AGENT_OFFER_CARD_FIELDS = (
    "id", "property_address", "buyer_name", "buyer2_name", "buyer2_legacy_name",
    "offer_price", "legacy_offer_price", "status", "signwell_status", "last_updated", "created_at",
)
_AGENT_OFFER_CARD_SELECT = ",".join(
    {
        "buyer2_name": "buyer2_name:offer_data->>buyer2",
        "buyer2_legacy_name": "buyer2_legacy_name:offer_data->>buyer2Name",
        "legacy_offer_price": "legacy_offer_price:offer_data->>offerPrice",
    }.get(field, field) for field in _AGENT_OFFER_CARD_FIELDS
)


async def _agent_subscription(user):
    """Read only the verified owner's subscription display fields."""
    async def read_effective(owner):
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.post(
                f"{SUPABASE_URL}/rest/v1/rpc/hof_effective_agent_subscription",
                headers=_headers(), json={'p_owner': owner})
        if response.status_code != 200:
            raise RuntimeError('Your subscription could not be loaded.')
        return response.json()
    return await agent_subscription.load_subscription(user, read_effective)


async def _agent_offer_history(user, offset=0, limit=25, *, view="workspace"):
    owner = listing_workspace_offer_comparison.normalized_uuid(
        user.get("id"), "Sign in again to view your offers."
    )
    try:
        offset = int(offset)
        limit = int(limit)
    except (TypeError, ValueError):
        raise ValueError("Choose a valid offer history page.")
    if offset < 0 or offset > 100000 or limit != 25 or view not in {"workspace", "summary"}:
        raise ValueError("Choose a valid offer history page.")
    summary = view == "summary"
    selection = _AGENT_OFFER_CARD_SELECT if summary else _AGENT_OFFER_WORKSPACE_SELECT
    order = "last_updated.desc.nullslast,created_at.desc.nullslast,id.desc" if summary else "last_updated.desc,id.desc"
    rows = await _get(
        "hof_offers?"
        f"user_id=eq.{urllib.parse.quote(owner, safe='')}"
        "&deleted_at=is.null"
        f"&select={selection}"
        f"&order={order}&offset={offset}&limit={limit + int(summary)}"
    )
    if not isinstance(rows, list):
        raise RuntimeError("Offer history response is unavailable.")
    safe_rows = (
        [{key: row.get(key) for key in _AGENT_OFFER_CARD_FIELDS} for row in rows[:limit]]
        if summary else [_project_agent_offer_workspace_row(row) for row in rows]
    )
    return {
        "offers": safe_rows,
        "offset": offset,
        "nextOffset": offset + len(safe_rows),
        "hasMore": len(rows) > limit and offset + limit <= 100000 if summary else len(safe_rows) == limit,
    }


async def _native_contract_timeline(user, offer_id):
    owner = listing_workspace_offer_comparison.normalized_uuid(user.get("id"), "Sign in again.")
    offer_id = listing_workspace_offer_comparison.normalized_uuid(offer_id, "Choose a saved offer.")
    rows = await _get("hof_offers?id=eq." + urllib.parse.quote(offer_id, safe='')
                      + "&user_id=eq." + urllib.parse.quote(owner, safe='')
                      + "&deleted_at=is.null&select=id,status,property_address,offer_data,signwell_document_id&limit=1")
    if not isinstance(rows, list) or len(rows) != 1 or rows[0].get('id') != offer_id:
        raise PermissionError("This offer's contract timeline is unavailable.")
    row = rows[0]
    data = row.get('offer_data') if isinstance(row.get('offer_data'), dict) else {}
    raw = data.get('transactionTracking')
    tracking = agent_contract_timeline.project_tracking(raw) if isinstance(raw, dict) else {}
    supported = not raw or (tracking.get('version') in (1, 2)
        and tracking.get('acceptedContractConfirmed') is True and bool(tracking.get('effectiveDate'))
        and bool(tracking.get('updatedAt')) and all(key in tracking for key in ('closingDate', 'optionDeadline', 'milestones')))
    available = agent_contract_timeline.can_track_offer(row)
    return {'nativeContractTimelineVersion': 1, 'offerId': offer_id,
            'address': str(row.get('property_address') or '')[:500],
            'canEdit': available and supported,
            'reason': None if available and supported else 'unsupported_tracking' if not supported else 'inactive_offer',
            'tracking': tracking if raw and supported else None}


async def _agent_offer_detail(user, offer_id):
    owner = listing_workspace_offer_comparison.normalized_uuid(
        user.get("id"), "Sign in again to open this offer."
    )
    normalized_offer_id = listing_workspace_offer_comparison.normalized_uuid(
        offer_id, "Choose a valid offer."
    )
    rows = await _get(
        "hof_offers?"
        f"id=eq.{urllib.parse.quote(normalized_offer_id, safe='')}"
        f"&user_id=eq.{urllib.parse.quote(owner, safe='')}"
        f"&deleted_at=is.null&select={_AGENT_OFFER_WORKSPACE_SELECT}&limit=1"
    )
    if not isinstance(rows, list):
        raise RuntimeError("Offer detail response is unavailable.")
    if not rows:
        return None

    # Activity is optional. The offer stays usable when the event store is down.
    try:
        timeline = await _agent_offer_activity_timeline(user, normalized_offer_id, offer_verified=True)
        events = timeline["events"]
        activity_unavailable = False
    except (httpx.HTTPError, RuntimeError, ValueError):
        events = []
        activity_unavailable = True
    return {
        "offerId": normalized_offer_id,
        "offer": _project_agent_offer_workspace_row(rows[0]),
        "events": events,
        "activityUnavailable": activity_unavailable,
    }


async def _agent_offer_source(user, offer_id):
    owner = listing_workspace_offer_comparison.normalized_uuid(
        user.get("id"), "Sign in again to open this offer."
    )
    normalized_offer_id = listing_workspace_offer_comparison.normalized_uuid(
        offer_id, "Choose a valid offer."
    )
    rows = await _get(
        "hof_offers?"
        f"id=eq.{urllib.parse.quote(normalized_offer_id, safe='')}"
        f"&user_id=eq.{urllib.parse.quote(owner, safe='')}"
        "&deleted_at=is.null&select=id,role,property_address,buyer_name,buyer_email,"
        "offer_price,status,last_updated,created_at,generated_at,signwell_document_id,"
        "signwell_status,offer_data&limit=1"
    )
    if not isinstance(rows, list):
        raise RuntimeError("Offer source response is unavailable.")
    if not rows:
        return None
    return {"offerId": normalized_offer_id, "offer": rows[0]}


async def _duplicate_agent_offer(user, data):
    if not isinstance(data, dict) or set(data) != {"action", "offerId", "requestId"}:
        raise ValueError("Provide only the offer to copy and its request ID.")
    offer_id = listing_workspace_offer_comparison.normalized_uuid(
        data.get("offerId"), "Choose a valid offer."
    )
    owner = listing_workspace_offer_comparison.normalized_uuid(
        user.get("id"), "Sign in again before copying this offer."
    )
    request_id = listing_workspace_offer_comparison.normalized_uuid(
        data.get("requestId"), "Start a new copy request and try again."
    )
    # One attempt maps to the same primary key across retries and concurrent calls.
    copy_id = str(uuid.uuid5(uuid.NAMESPACE_URL, f"homeofferflow:duplicate-offer:{owner}:{offer_id}:{request_id}"))
    result = {"id": copy_id, "copiedFromOfferId": offer_id}
    copy_lookup = f"hof_offers?id=eq.{copy_id}&user_id=eq.{owner}&deleted_at=is.null&select=id&limit=1"
    if await _get(copy_lookup) == [{"id": copy_id}]:
        return result
    source_result = await _agent_offer_source(user, offer_id)
    if not source_result:
        return None
    source = source_result["offer"]
    raw_data = source.get("offer_data") if isinstance(source.get("offer_data"), dict) else {}
    copy_data = dict(raw_data)
    # Keep this server-side copy rule aligned with cleanOfferDraftData and the
    # duplicate action: a copied draft must not inherit provider state,
    # authenticated-source markers, or listing-side attachment contents.
    strip_keys = {
        "_hofOfferId", "_hof_signature_delivery", "_subscription_user_id",
        "_paragraph4_source_pdf_bytes", "backend_saved", "signwell",
        "signwellDocumentId", "signwellStatus", "signwell_document_id",
        "signwell_status", "generatedAt", "generated_at", "packetGeneratedAt",
        "packetGenerationError", "packetGenerationFailedAt",
        "packetGenerationFailureCategory", "signwellLastStatusRefresh",
        "signwellRecipientStatuses", "signingUrl", "signing_url",
        "embeddedSigningUrl", "embedded_signing_url", "recipients",
        "uploadedDisclosureDocs", "uploadedDocNames", "transactionTracking",
    }
    for key in strip_keys:
        copy_data.pop(key, None)
    copy_data["_hofOfferId"] = None
    now = datetime.now(timezone.utc).isoformat()
    record = {
        "id": copy_id,
        "user_id": owner,
        "role": source.get("role") or "agent",
        "property_address": (source.get("property_address") or "Untitled offer") + " (Copy)",
        "buyer_name": source.get("buyer_name"),
        "buyer_email": source.get("buyer_email") or raw_data.get("buyerEmail") or None,
        "offer_price": source.get("offer_price"),
        "status": "Draft",
        "offer_data": copy_data,
        "last_updated": now,
    }
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.post(
            f"{SUPABASE_URL}/rest/v1/hof_offers?on_conflict=id&select=id",
            headers={**_headers(), "Prefer": "resolution=ignore-duplicates,return=representation"},
            json=record,
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not save the copied offer.")
    rows = response.json()
    if rows == [{"id": copy_id}]:
        return result
    if rows != []:
        raise RuntimeError("The copied offer could not be confirmed.")
    if await _get(copy_lookup) == [{"id": copy_id}]:
        return result
    raise PermissionError("That copy is no longer available. Start a new copy from My Offers.")


def _agent_offer_is_prepared(row):
    offer_data = row.get("offer_data") if isinstance(row.get("offer_data"), dict) else {}
    signwell = offer_data.get("signwell") if isinstance(offer_data.get("signwell"), dict) else {}
    signwell_response = signwell.get("response") if isinstance(signwell.get("response"), dict) else {}
    status = str(row.get("status") or "Draft").strip().lower()
    return bool(
        row.get("generated_at") or row.get("signwell_document_id")
        or offer_data.get("generatedAt") or offer_data.get("generated_at")
        or offer_data.get("signwellDocumentId") or offer_data.get("signwell_document_id")
        or signwell.get("document_id") or signwell_response.get("id")
        or "_hof_signature_delivery" in offer_data
        or status not in {"draft", "generation failed"}
    )


async def _save_agent_offer_draft(user, data):
    """Create or update an agent-owned draft without changing prepared packets."""
    if not isinstance(data, dict) or set(data) - {"expectedUpdatedAt"} != {"action", "offerId", "offer"}:
        raise ValueError("Provide only the offer draft to save.")
    expected = data.get("expectedUpdatedAt")
    if expected is not None and (not isinstance(expected, str) or len(expected) > 64):
        raise ValueError("Reopen the draft to get its current version.")
    offer = data.get("offer")
    allowed_fields = {
        "role", "property_address", "property_city", "property_state", "property_zip",
        "property_county", "buyer_name", "buyer_email", "buyer_phone", "buyer2_name",
        "buyer2_email", "seller_name", "agent_name", "agent_email", "agent_phone",
        "agent_license", "agent_brokerage", "agent_broker_license", "offer_price",
        "financing_type", "loan_amount", "down_payment", "earnest_money", "option_fee",
        "option_days", "closing_date", "title_company", "escrow_agent", "offer_data",
    }
    if not isinstance(offer, dict) or set(offer) != allowed_fields:
        raise ValueError("The offer draft fields are incomplete or unsupported.")
    role = offer.get("role")
    if role not in {"agent", "investor"}:
        raise ValueError("Only agent and investor drafts can be saved here.")

    text_limits = {
        "property_address": 500, "property_city": 160, "property_state": 16,
        "property_zip": 32, "property_county": 160, "buyer_name": 300,
        "buyer_email": 320, "buyer_phone": 80, "buyer2_name": 300,
        "buyer2_email": 320, "seller_name": 300, "agent_name": 300,
        "agent_email": 320, "agent_phone": 80, "agent_license": 80,
        "agent_brokerage": 300, "agent_broker_license": 80,
        "financing_type": 80, "closing_date": 64, "title_company": 300,
        "escrow_agent": 300,
    }
    if not isinstance(offer.get("property_address"), str) or not offer["property_address"].strip():
        raise ValueError("Add a property address before saving this offer.")
    for field, maximum in text_limits.items():
        value = offer.get(field)
        if value is not None and (not isinstance(value, str) or len(value) > maximum):
            raise ValueError(f"The {field.replace('_', ' ')} value is too long or invalid.")
    for field in ("offer_price", "loan_amount", "down_payment", "earnest_money", "option_fee"):
        value = offer.get(field)
        if value is not None:
            try:
                amount = Decimal(str(value))
                invalid_amount = (
                    isinstance(value, bool) or not isinstance(value, (int, float))
                    or not amount.is_finite() or amount < 0 or len(str(value)) > 40
                )
            except Exception:
                invalid_amount = True
            if invalid_amount:
                raise ValueError(f"The {field.replace('_', ' ')} amount is invalid.")
    option_days = offer.get("option_days")
    if option_days is not None and (isinstance(option_days, bool) or not isinstance(option_days, int)
                                    or not 0 <= option_days <= 365):
        raise ValueError("The option period is invalid.")
    raw_data = offer.get("offer_data")
    if not isinstance(raw_data, dict):
        raise ValueError("The saved interview answers are invalid.")

    owner = listing_workspace_offer_comparison.normalized_uuid(
        user.get("id"), "Sign in again before saving this offer."
    )
    offer_data = dict(raw_data)
    # Enforce the same clean-draft boundary server-side. In particular, the
    # autosave endpoint must never accept copied packet identity or signing data.
    strip_keys = {
        "_hofOfferId", "_hofOfferUpdatedAt", "_hof_signature_delivery", "_subscription_user_id",
        "_paragraph4_source_pdf_bytes", "backend_saved", "signwell",
        "signwellDocumentId", "signwellStatus", "signwell_document_id",
        "signwell_status", "generatedAt", "generated_at", "packetGeneratedAt",
        "packetGenerationError", "packetGenerationFailedAt",
        "packetGenerationFailureCategory", "signwellLastStatusRefresh",
        "signwellRecipientStatuses", "signingUrl", "signing_url",
        "embeddedSigningUrl", "embedded_signing_url", "recipients",
        "uploadedDisclosureDocs", "uploadedDocs", "transactionTracking",
    }
    for key in strip_keys:
        offer_data.pop(key, None)
    offer_data["_hofOfferId"] = None
    offer_data["_savedFromDashboard"] = True

    record = {field: offer[field] for field in allowed_fields if field != "offer_data"}
    record.update({"user_id": owner, "offer_data": offer_data, "last_updated": datetime.now(timezone.utc).isoformat()})
    offer_id = data.get("offerId")
    if offer_id is None:
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.post(
                f"{SUPABASE_URL}/rest/v1/hof_offers?select=id,last_updated",
                headers={**_headers(), "Prefer": "return=representation"},
                json={**record, "status": "Draft"},
            )
        if response.status_code >= 300:
            raise RuntimeError("Could not save the offer draft.")
        rows = response.json()
        if not isinstance(rows, list) or len(rows) != 1 or not rows[0].get("id") or not rows[0].get("last_updated"):
            raise RuntimeError("The saved offer draft could not be confirmed.")
        return {"id": rows[0]["id"], "saved": True, "created": True, "updatedAt": rows[0]["last_updated"]}

    normalized_id = listing_workspace_offer_comparison.normalized_uuid(
        offer_id, "Choose a valid offer draft."
    )
    record["offer_data"]["_hofOfferId"] = normalized_id
    rows = await _get(
        "hof_offers?"
        f"id=eq.{urllib.parse.quote(normalized_id, safe='')}"
        f"&user_id=eq.{urllib.parse.quote(owner, safe='')}"
        "&deleted_at=is.null&select=id,status,last_updated,generated_at,signwell_document_id,offer_data&limit=1"
    )
    if not isinstance(rows, list) or not rows:
        raise PermissionError("That offer draft is unavailable. Reload your workspace and try again.")
    current = rows[0]
    if _agent_offer_is_prepared(current):
        return {"id": normalized_id, "saved": False, "created": False, "copyRequired": True}
    version = current.get("last_updated")
    conflict = {"id": normalized_id, "saved": False, "created": False, "copyRequired": True, "conflict": True}
    if "expectedUpdatedAt" not in data or version != expected:
        return conflict
    version_filter = "last_updated=is.null" if version is None else (
        "last_updated=eq." + urllib.parse.quote(str(version), safe="")
    )
    current_status = current.get("status")
    status_filter = "status=is.null" if current_status is None else "status=eq." + urllib.parse.quote(current_status, safe="")
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.patch(
            f"{SUPABASE_URL}/rest/v1/hof_offers?"
            f"id=eq.{urllib.parse.quote(normalized_id, safe='')}"
            f"&user_id=eq.{urllib.parse.quote(owner, safe='')}&deleted_at=is.null&{version_filter}&{status_filter}"
            "&generated_at=is.null&signwell_document_id=is.null&select=id,last_updated",
            headers={**_headers(), "Prefer": "return=representation"},
            json=record,
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not save the offer draft.")
    changed = response.json()
    if changed == []:
        return conflict
    if not isinstance(changed, list) or len(changed) != 1 or changed[0].get("id") != normalized_id or not changed[0].get("last_updated"):
        raise RuntimeError("The saved offer draft could not be confirmed.")
    return {"id": normalized_id, "saved": True, "created": False, "updatedAt": changed[0]["last_updated"]}


async def _delete_agent_offer(user, data):
    if not isinstance(data, dict) or set(data) != {"action", "offerId"}:
        raise ValueError("Provide only the offer to remove from your dashboard.")
    offer_id = listing_workspace_offer_comparison.normalized_uuid(
        data.get("offerId"), "Choose a valid offer."
    )
    owner = listing_workspace_offer_comparison.normalized_uuid(
        user.get("id"), "Sign in again before deleting this offer."
    )
    scope = f"hof_offers?id=eq.{offer_id}&user_id=eq.{owner}"
    fields = "select=id,status,deleted_at,last_updated"
    now = datetime.now(timezone.utc).isoformat()
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.patch(
            f"{SUPABASE_URL}/rest/v1/{scope}&deleted_at=is.null&{fields}",
            headers={**_headers(), "Prefer": "return=representation"},
            json={"status": "Deleted", "deleted_at": now, "last_updated": now},
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not remove the offer.")
    rows = response.json()
    already_removed = rows == []
    if already_removed:
        rows = await _get(f"{scope}&deleted_at=not.is.null&status=eq.Deleted&{fields}&limit=1")
        if rows == []:
            raise PermissionError("That offer is unavailable.")
    if (not isinstance(rows, list) or len(rows) != 1 or rows[0].get("id") != offer_id
            or rows[0].get("status") != "Deleted" or not rows[0].get("deleted_at")):
        raise RuntimeError("The offer removal could not be confirmed.")
    return {**rows[0], "alreadyRemoved": already_removed}


async def _get_optional(path):
    try:
        return await _get(path)
    except Exception as exc:
        print(f"Optional admin dataset unavailable ({path}): {str(exc)[:300]}")
        return []


async def _get_dashboard_datasets(*requests):
    """Fetch independent admin datasets concurrently with one HTTP client.

    The platform operations dashboard intentionally reports several bounded,
    aggregate datasets. Fetching each one serially could exceed the browser's
    response window on a cold function even when every individual query was
    healthy. Keeping one client and gathering only independent reads reduces
    latency without broadening data access or changing the response contract.
    """
    async with httpx.AsyncClient(timeout=12) as client:
        async def fetch(path, optional):
            try:
                response = await client.get(
                    f"{SUPABASE_URL}/rest/v1/{path}", headers=_headers()
                )
                if response.status_code >= 400:
                    raise RuntimeError(
                        f"Supabase {path} failed: {response.status_code} "
                        f"{response.text[:300]}"
                    )
                return response.json()
            except Exception as exc:
                if optional:
                    print(f"Optional admin dataset unavailable ({path}): {str(exc)[:300]}")
                    return []
                raise

        return await asyncio.gather(
            *(fetch(path, optional) for path, optional in requests)
        )


async def _record_offer_event(user_id, event_type, message, metadata=None):
    """Best-effort aggregate telemetry for authenticated or verified workflows."""
    if not user_id or not event_type:
        return
    payload = {
        "offer_id": None,
        "user_id": str(user_id),
        "event_type": str(event_type),
        "status": "completed",
        "message": str(message or "")[:240],
        "metadata": metadata or {},
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.post(
                f"{SUPABASE_URL}/rest/v1/hof_offer_events",
                headers={**_headers(), "Prefer": "return=minimal"},
                json=payload,
            )
            if response.status_code >= 300:
                return
    except Exception:
        return


async def _record_user_offer_event(user, data):
    """Write bounded browser telemetry using the verified session identity."""
    if not isinstance(data, dict) or set(data) != {
        "action", "offerId", "eventType", "status", "message", "metadata"
    }:
        raise ValueError("Provide only the event details to record.")
    owner = listing_workspace_offer_comparison.normalized_uuid(
        user.get("id"), "Sign in again before recording this activity."
    )
    event_type = data.get("eventType")
    if not isinstance(event_type, str) or not re.fullmatch(r"[a-z][a-z0-9_]{0,79}", event_type):
        raise ValueError("The activity type is invalid.")
    status = data.get("status")
    if status is not None and (not isinstance(status, str) or len(status) > 80):
        raise ValueError("The activity status is invalid.")
    message = data.get("message")
    if message is not None and (not isinstance(message, str) or len(message) > 240):
        raise ValueError("The activity message is too long or invalid.")
    metadata = data.get("metadata")
    if metadata is None:
        metadata = {}
    if not isinstance(metadata, dict) or len(metadata) > 24:
        raise ValueError("The activity details are invalid.")
    try:
        metadata_bytes = json.dumps(metadata, ensure_ascii=False, allow_nan=False).encode("utf-8")
    except (TypeError, ValueError, RecursionError):
        raise ValueError("The activity details are invalid.")
    if len(metadata_bytes) > 4096:
        raise ValueError("The activity details are too large.")

    raw_offer_id = data.get("offerId")
    offer_id = None
    if raw_offer_id is not None:
        offer_id = listing_workspace_offer_comparison.normalized_uuid(
            raw_offer_id, "Choose a valid offer for this activity."
        )
        rows = await _get(
            "hof_offers?"
            f"id=eq.{urllib.parse.quote(offer_id, safe='')}"
            f"&user_id=eq.{urllib.parse.quote(owner, safe='')}"
            "&select=id&limit=1"
        )
        if not isinstance(rows, list) or not rows:
            raise PermissionError("That offer is unavailable.")

    payload = {
        "offer_id": offer_id,
        "user_id": owner,
        "event_type": event_type,
        "status": status.strip() or None if isinstance(status, str) else None,
        "message": message.strip() or None if isinstance(message, str) else None,
        "metadata": metadata,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.post(
            f"{SUPABASE_URL}/rest/v1/hof_offer_events",
            headers={**_headers(), "Prefer": "return=minimal"},
            json=payload,
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not record this activity.")
    return {"recorded": True}


async def _patch(table, query, payload, *, expected_id=None):
    """Patch a service-owned row and fail closed on non-success responses."""
    prefer = "return=minimal"
    if expected_id is not None:
        query += "&select=id"
        prefer = "return=representation"
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.patch(
            f"{SUPABASE_URL}/rest/v1/{table}?{query}",
            headers={**_headers(), "Prefer": prefer},
            json=payload,
        )
    if response.status_code >= 300:
        if expected_id is not None:
            raise RuntimeError("The signing test checkpoint could not be confirmed.")
        raise RuntimeError(f"Supabase update failed: {table} {response.status_code} {response.text[:300]}")
    if expected_id is not None and response.json() != [{"id": expected_id}]:
        raise RuntimeError("The signing test checkpoint did not match its reserved row.")


async def _verified_user(auth_header):
    if not auth_header or not auth_header.lower().startswith("bearer "):
        return None
    token = auth_header.split(" ", 1)[1].strip()
    if not token:
        return None
    headers = {"apikey": SUPABASE_SERVICE_ROLE_KEY, "Authorization": f"Bearer {token}"}
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.get(f"{SUPABASE_URL}/auth/v1/user", headers=headers)
        if response.status_code != 200:
            return None
        payload = response.json()
        if not payload.get("id") or not payload.get("email"):
            return None
        return {"id": str(payload["id"]), "email": str(payload["email"]).strip().lower()}


async def _is_platform_admin(user):
    if not user:
        return False
    # The environment list can add controlled operations accounts, but it must
    # never silently remove the core HomeOfferFlow platform-admin accounts.
    # This keeps support access recoverable if a production env update omits an
    # address by mistake.
    allowed = DEFAULT_ADMIN_EMAILS | ADMIN_EMAILS
    if user["email"] in allowed:
        return True
    rows = await _get(f"hof_platform_admins?user_id=eq.{user['id']}&select=user_id&limit=1")
    return bool(rows)


async def _check_signwell_connection():
    """Return a redacted, read-only provider connection result for admins."""
    if not SIGNWELL_ENABLED or not SIGNWELL_API_KEY:
        return {
            "connected": False,
            "message": "Signature delivery is not configured in production.",
        }

    try:
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.get(
                "https://www.signwell.com/api/v1/documents/?limit=1",
                headers={"X-Api-Key": SIGNWELL_API_KEY},
            )
    except httpx.HTTPError:
        return {
            "connected": False,
            "message": "SignWell could not be reached. No document or email was created.",
        }

    if response.status_code == 200:
        return {
            "connected": True,
            "message": "Signature delivery connection is ready. No document or email was created.",
        }

    if response.status_code in {401, 403}:
        message = "SignWell rejected the production connection. Update the production key before sending documents."
    else:
        message = "SignWell is temporarily unavailable. No document or email was created."
    return {"connected": False, "message": message}


async def _check_resend_connection():
    """Return a redacted, read-only email-provider result for admins."""
    if not RESEND_API_KEY:
        return {
            "connected": False,
            "message": "Email delivery is not configured in production.",
        }

    try:
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.get(
                "https://api.resend.com/domains?limit=1",
                headers={"Authorization": f"Bearer {RESEND_API_KEY}"},
            )
    except httpx.HTTPError:
        return {
            "connected": False,
            "message": "Resend could not be reached. No email was sent.",
        }

    try:
        error_name = str((response.json() or {}).get("name") or "").strip().lower()
    except (TypeError, ValueError):
        error_name = ""

    if response.status_code == 200:
        return {
            "connected": True,
            "message": "Email delivery connection is ready. No email was sent.",
        }

    # A least-privilege Resend key may be limited to sending and therefore
    # denied access to the read-only domains endpoint. Resend's explicit
    # restricted-key response still proves that the credential is recognized.
    if error_name == "restricted_api_key":
        return {
            "connected": True,
            "message": "Email delivery credential is ready with sending-only access. No email was sent.",
        }

    if response.status_code in {400, 401, 403}:
        message = "Resend rejected the production connection. Update the production key before sending email."
    else:
        message = "Resend is temporarily unavailable. No email was sent."
    return {"connected": False, "message": message}


def _render_contract_review_qa_packet():
    from lib.production_adapter import fill_and_merge_20_19
    return fill_and_merge_20_19({
        "buyer1": "QA ONLY Fictional Buyer", "buyerEmail": "buyer@example.test",
        "seller": "QA ONLY Fictional Seller", "address": "123 Example QA Lane",
        "city": "Example City", "county": "Example County", "zip": "75001",
        "lotNumber": "1", "blockNumber": "A", "price": "500000", "financing": "cash",
        "loanAmount": "0", "earnest": "5000", "optionFee": "250", "optionDays": "7",
        "escrowAgent": "Fictional QA Escrow", "escrowAddress": "456 Example QA Lane",
        "titleCompany": "Fictional QA Title", "titlePayer": "buyer", "titleAmendment": "buyer",
        "survey": "buyerNew", "surveyDays": "7", "objectionDays": "5", "hoa": "no",
        "sellerDisclosure": "received", "sellerWaterDisclosure": "received", "asIs": "yes",
        "closingDate": "2031-06-30", "possession": "funding", "leases": "no",
        "saleContingency": "no", "backupOffer": "no", "appraisalAddendum": "none",
        "nonRealtyItems": "no", "leadBasedPaint": "no", "yearBuilt": "2005", "hasBuyerAgent": "no",
        "specialProvisions": "FICTIONAL NONBINDING SOFTWARE TEST ONLY. No actual property or transaction. Do not sign or use for a real transaction.",
    })


async def _contract_review_release_qa(user, data, *, run=False, grounding=False):
    from lib import contract_review_release_qa as qa
    from lib import contract_ai_review as review
    if (not user or user.get("email") != qa.OWNER_EMAIL
            or not await _is_platform_admin(user)):
        raise PermissionError("This test is available only to the approved owner account.")
    run_id, revision = qa.identity(grounding)
    key = os.environ.get("GEMINI_API_KEY", "")
    async def read_run():
        rows = await _get("hof_qa_runs?id=eq." + run_id
                          + "&select=id,release_name,executed_by,notes&limit=1")
        return rows[0] if len(rows or []) == 1 else None
    if not run:
        return {"configuration": qa.key_configuration(key, grounding=grounding),
                "receipt": qa.inspect_receipt(await read_run(), user["id"], grounding=grounding)}
    async def count_tokens(body):
        try:
            async with httpx.AsyncClient(timeout=12) as client:
                response = await client.post(
                    "https://generativelanguage.googleapis.com/v1beta/models/" + review.REVIEW_MODEL + ":countTokens",
                    headers={"x-goog-api-key": key}, json=body, follow_redirects=False)
            if response.status_code != 200:
                raise ValueError()
            return response.json().get("totalTokens")
        except Exception:
            raise ValueError("The fixed test input budget could not be verified. No generation was started.") from None
    claimed_notes = None
    async def claim(receipt):
        nonlocal claimed_notes
        claimed_notes = json.dumps(receipt)
        scenarios = await _get("hof_qa_scenarios?scenario_key=eq.HOF-GEMINI-REVIEW-01&select=id&limit=1")
        if not scenarios:
            async with httpx.AsyncClient(timeout=12) as client:
                response = await client.post(SUPABASE_URL + "/rest/v1/hof_qa_scenarios?on_conflict=scenario_key",
                    headers={**_headers(), "Prefer": "resolution=ignore-duplicates,return=minimal"},
                    json={"scenario_key": "HOF-GEMINI-REVIEW-01", "title": "Fictional paid contract review",
                          "category": "ai_review", "description": "One approved fixed-input paid-model transport/schema test; manual citation review required.",
                          "current_status": "partial", "priority": 900})
            if response.status_code not in {200, 201, 204}:
                return False
            scenarios = await _get("hof_qa_scenarios?scenario_key=eq.HOF-GEMINI-REVIEW-01&select=id&limit=1")
        if len(scenarios or []) != 1:
            return False
        try:
            async with httpx.AsyncClient(timeout=12) as client:
                response = await client.post(SUPABASE_URL + "/rest/v1/hof_qa_runs",
                    headers={**_headers(), "Prefer": "return=representation"},
                    json={"id": run_id, "scenario_id": scenarios[0]["id"], "release_name": revision,
                          "environment": "production", "status": "running", "git_commit": os.environ.get("VERCEL_GIT_COMMIT_SHA", ""),
                          "packet_name": "QA ONLY - fictional resale model review", "executed_by": user["id"],
                          "started_at": receipt["startedAt"], "notes": claimed_notes})
            rows = response.json() if response.status_code == 201 else []
            return (len(rows) == 1 and rows[0].get("id") == run_id
                    and rows[0].get("executed_by") == user["id"] and rows[0].get("release_name") == revision
                    and rows[0].get("notes") == claimed_notes and rows[0].get("environment") == "production")
        except Exception:
            return False
    async def generate(packet, pages):
        return await asyncio.to_thread(review.review_pdf, packet, pages, api_key=key)
    async def finish(receipt):
        # A failed or uncertain attempt is retained, never released for retry.
        await _patch("hof_qa_runs", "id=eq." + run_id
                     + "&executed_by=eq." + str(user["id"]) + "&notes=eq." + urllib.parse.quote(claimed_notes, safe=""),
                     {"notes": json.dumps(receipt), "status": "passed" if receipt["phase"] == "review_ready" else "blocked",
                      "completed_at": datetime.now(timezone.utc).isoformat()}, expected_id=run_id)
    return await qa.run_once(user, key, data, read_run=read_run, render=_render_contract_review_qa_packet,
                             count_tokens=count_tokens, claim=claim, generate=generate, finish=finish, grounding=grounding)


async def _check_delivery_connections():
    """Check independent delivery providers concurrently without sending."""
    signwell, resend = await asyncio.gather(
        _check_signwell_connection(),
        _check_resend_connection(),
    )
    return {"signwell": signwell, "resend": resend}


def _purchase_qa_provider_status(value):
    """Normalize provider enums without returning arbitrary provider text."""
    status = str(value or "").strip().lower().replace(" ", "_")
    if status == "canceled":
        status = "cancelled"
    known = {"created", "draft", "sent", "viewed", "pending", "in_progress",
             "partially_signed", "partially_completed", "completed",
             "cancelled", "declined", "expired"}
    return status if status in known else "unknown"


def _purchase_qa_receipt(run, qa_revision=None, reviewed_source_commit=None):
    """Only safe receipt fields reach the operator's browser."""
    from lib.purchase_signing_qa import QA_REVISION, REVIEWED_SOURCE_COMMIT
    qa_revision = qa_revision or QA_REVISION
    reviewed_source_commit = reviewed_source_commit or REVIEWED_SOURCE_COMMIT
    try:
        receipt = json.loads(run.get("notes") or "{}")
    except (TypeError, ValueError):
        receipt = {}
    if not isinstance(receipt, dict) or receipt.get("qa_revision") != qa_revision:
        receipt = {}
    message = "A test attempt is recorded. Check its status; it will not be sent again."
    if receipt.get("phase") == "draft_created":
        message = "The private test draft was created. No invitations were requested. Use Check draft to verify the saved packet."
    if receipt.get("phase") == "unconfirmed":
        message = "The test outcome is unconfirmed. Check SignWell before taking any further action; it will not be sent again."
        http_status = receipt.get("http_status")
        if not receipt.get("document_id") and type(http_status) is int and http_status in {400, 401, 402, 403, 413, 422, 429}:
            message = f"SignWell rejected the test request (HTTP {http_status}). No document ID was returned. The attempt remains reserved."
    return {"run_id": str(run.get("id") or ""),
            "phase": receipt.get("phase") or "unconfirmed",
            "document_id": receipt.get("document_id") or "",
            "provider_status": _purchase_qa_provider_status(receipt.get("provider_status")),
            "test_mode": receipt.get("phase") in {"created", "draft_created"} and receipt.get("test_mode") is True,
            "visual_review_passed": receipt.get("phase") == "created" and receipt.get("test_mode") is True
                and receipt.get("visual_review") == "passed"
                and receipt.get("reviewed_source_commit") == reviewed_source_commit
                and bool(re.fullmatch(r"[0-9a-f]{64}", str(receipt.get("completed_pdf_sha256") or ""))),
            "message": message}


async def _verify_and_send_fixed_qa_draft(client, run_id, receipt, payload):
    """A reserved fictional test only; persist its identity before any send."""
    from lib.signwell_controls import controls_match
    from lib.signwell_request import send_options
    from lib.signwell_qa_readback import required_flags_match
    from lib.signwell_qa_transport import send_verified_qa_draft
    document_id=receipt['document_id']
    receipt['phase']='draft_unverified'
    await _patch('hof_qa_runs', f'id=eq.{run_id}', {'notes': json.dumps(receipt)}, expected_id=run_id)
    response=await client.get('https://www.signwell.com/api/v1/documents/'+document_id,
        headers={'X-Api-Key':SIGNWELL_API_KEY})
    if response.status_code!=200:return
    document=response.json()
    if (document.get('id')!=document_id or document.get('test_mode') is not True
            or document.get('name')!=payload['name'] or document.get('apply_signing_order') is not False
            or _purchase_qa_provider_status(document.get('status')) not in {'draft','created'}
            or any((document.get('metadata') or {}).get(k)!=v for k,v in payload['metadata'].items())
            or not _signwell_document_matches_signing_request(document,payload['fields'],payload['recipients'])
            or not required_flags_match(document, payload['fields'])
            or not controls_match(document,payload['fields'],payload.get('checkbox_groups', []),payload.get('conditional_rules', []))):
        return
    receipt.update(controls_verified=True,phase='send_started')
    await _patch('hof_qa_runs', f'id=eq.{run_id}', {'notes': json.dumps(receipt)}, expected_id=run_id)
    # The durable reservation prevents a retry after an ambiguous response.
    receipt['phase']='unconfirmed'
    response=await send_verified_qa_draft(client, document_id,
        api_key=SIGNWELL_API_KEY, payload=send_options(payload))
    if response.status_code in {200,201}:
        sent=response.json();status=_purchase_qa_provider_status(sent.get('status'))
        if sent.get('id')==document_id and sent.get('test_mode') is True and status in {'sent','viewed','pending','in_progress','completed'}:
            receipt.update(phase='created',provider_status=status)
    else:
        from lib.signwell_rejections import rejection_diagnostic
        receipt['http_status'] = response.status_code
        receipt['send_rejection'] = rejection_diagnostic(response, include_send_state_reasons=True)


async def _purchase_signing_qa(user, *, send=False, _spec=None):
    """One fixed nonbinding test, reserved before any provider side effect.

    The deployed credential never leaves this function. Request bodies cannot
    choose recipients, fields, test mode, revision, or customer records.
    A fixed unique QA run survives refreshes, releases, timeouts and retries.
    """
    from lib import purchase_signing_qa
    from lib.signwell_qa_transport import create_qa_document, validate_test_payload
    spec = _spec or purchase_signing_qa
    QA_OPERATOR_EMAILS, QA_REVISION = spec.QA_OPERATOR_EMAILS, spec.QA_REVISION
    QA_SCENARIO, QA_RECIPIENTS = spec.QA_SCENARIO, spec.QA_RECIPIENTS
    REVIEWED_SOURCE_COMMIT = spec.REVIEWED_SOURCE_COMMIT
    build_packet, build_payload = spec.build_packet, spec.build_payload
    document_prefix = getattr(spec, "DOCUMENT_PREFIX", "QA ONLY - purchase placement - ")
    title = getattr(spec, "QA_TITLE", "Purchase provider placement")
    description = getattr(spec, "QA_DESCRIPTION", "Synthetic one/two-buyer execution and Unicode contact continuation; completed PDF visual review required.")
    test_label = getattr(spec, "TEST_LABEL", "purchase signing")
    draft_only = getattr(spec, "DRAFT_ONLY", False)
    not_started = {"phase": "not_started", "message": (
        "No default-message buyer test draft has been created." if draft_only
        else f"No {test_label} test has been sent.")}
    receipt_for = lambda run: _purchase_qa_receipt(run, QA_REVISION, REVIEWED_SOURCE_COMMIT)
    if not user or user.get("email") not in QA_OPERATOR_EMAILS or not await _is_platform_admin(user):
        raise PermissionError("This signing test is available only to the approved owner account.")
    if not SIGNWELL_ENABLED or not SIGNWELL_API_KEY:
        raise ValueError("The signing connection is unavailable. Nothing was sent.")
    scenarios = await _get(f"hof_qa_scenarios?scenario_key=eq.{QA_SCENARIO}&select=id&limit=1")
    if not scenarios and send:
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.post(
                f"{SUPABASE_URL}/rest/v1/hof_qa_scenarios?on_conflict=scenario_key",
                headers={**_headers(), "Prefer": "resolution=ignore-duplicates,return=minimal"},
                json={"scenario_key": QA_SCENARIO, "title": title,
                      "category": "signing", "description": description,
                      "current_status": "partial", "priority": 900},
            )
        if response.status_code not in {200, 201, 204}:
            raise ValueError("The test tracker could not be prepared. Nothing was sent.")
        scenarios = await _get(f"hof_qa_scenarios?scenario_key=eq.{QA_SCENARIO}&select=id&limit=1")
    if not scenarios:
        return not_started
    query = f"scenario_id=eq.{scenarios[0]['id']}&release_name=eq.{QA_REVISION}&environment=eq.production"
    runs = await _get(f"hof_qa_runs?{query}&select=id,notes&limit=1")
    if runs:
        result = receipt_for(runs[0])
        if send or not result["document_id"]:
            return result
        stored_visual_review = result["visual_review_passed"]
        result.update(provider_status="unknown", visual_review_passed=False)
        # Read only the exact recorded QA document. Never create/resend here.
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                response = await client.get(
                    "https://www.signwell.com/api/v1/documents/" + urllib.parse.quote(result["document_id"], safe=""),
                    headers={"X-Api-Key": SIGNWELL_API_KEY},
                )
            document = response.json() if response.status_code == 200 else None
        except (httpx.RequestError, ValueError):
            document = None
        if not isinstance(document, dict):
            result["message"] = "The recorded test could not be checked. Nothing new was sent."
            return result
        metadata = document.get("metadata")
        recipients = document.get("recipients")
        if (document.get("id") != result["document_id"] or document.get("test_mode") is not True
                or not str(document.get("name") or "").startswith(document_prefix)
                or not isinstance(metadata, dict) or metadata.get("qa_revision") != QA_REVISION
                or (getattr(spec,"VERIFY_DRAFT",False) and (
                    metadata.get('layout_sha256')!=spec.LAYOUT_SHA256
                    or metadata.get('release_sha')!=REVIEWED_SOURCE_COMMIT))
                or not isinstance(recipients, list) or len(recipients) != 2
                or not all(isinstance(recipient, dict) for recipient in recipients)
                or {str(r.get("email") or "").lower() for r in recipients} != {r["email"] for r in QA_RECIPIENTS}):
            result["message"] = "The provider response did not match the recorded signing test. Nothing new was sent."
            return result
        status = _purchase_qa_provider_status(document.get("status"))
        result["provider_status"] = status
        if draft_only and status not in {"draft", "created"}:
            result["message"] = (
                "SignWell did not confirm that the recorded test is still a draft. "
                "Inspect the recorded document before taking any further action."
            )
            return result
        if getattr(spec, "VERIFY_DRAFT", False) and status in {"draft", "created"}:
            from lib.signwell_qa_readback import readback_report
            import inspect
            built = build_packet()
            packet, fields, _ = await built if inspect.isawaitable(built) else built
            payload = build_payload(packet, fields, REVIEWED_SOURCE_COMMIT)
            result["verification"] = readback_report(document, {**payload, "id": result["document_id"]})
            result["message"] = ("The same private test draft remains unsent. Read-only verification: "
                + json.dumps(result["verification"], separators=(",", ":")))
            return result
        if getattr(spec, "VERIFY_DRAFT", False) and document.get("apply_signing_order") is not False:
            result["provider_status"] = "unknown"
            result["message"] = "The provider response did not match the recorded signing test. Nothing new was sent."
            return result
        if status == "completed":
            result["visual_review_passed"] = stored_visual_review
            result["message"] = ("Signing and placement review passed for this test."
                                 if result["visual_review_passed"] else
                                 "The test is complete; its signed PDF still needs visual review.")
        elif status in {"cancelled", "declined", "expired"}:
            result["message"] = f"The test is {status}. Its recorded attempt will not be sent again."
        elif status == "draft" and getattr(spec,"VERIFY_DRAFT",False):
            result["message"] = "The test draft is retained without verified invitations. No replacement test will be created; inspect the recorded draft."
        elif status in {"draft", "unknown"}:
            result["message"] = "The test identity is verified, but its signing status is unavailable. Nothing new was sent."
        else:
            result["message"] = "The test is awaiting completion in the two approved inboxes."
        return result
    if not send:
        return not_started
    # Prebuilt CLI deployments do not guarantee Git system environment values.
    # Pin the reviewed renderer tree separately from any available runtime SHA.
    release_sha = os.environ.get("VERCEL_GIT_COMMIT_SHA", "")
    if not re.fullmatch(r"[0-9a-f]{40}", release_sha):
        release_sha = None
    built = build_packet()
    import inspect
    packet, fields, cases = await built if inspect.isawaitable(built) else built
    payload = build_payload(packet, fields, REVIEWED_SOURCE_COMMIT)
    validate_test_payload(payload)
    if (draft_only or getattr(spec,"VERIFY_DRAFT",False)) and payload.get('draft') is not True:
        raise ValueError('This completion-control test must start as a private test draft. Nothing was sent.')
    now = datetime.now(timezone.utc).isoformat()
    receipt = {"qa_revision": QA_REVISION, "phase": "started", "test_mode": True,
               "reviewed_source_commit": REVIEWED_SOURCE_COMMIT,
               "render_revision": getattr(spec, "RENDER_REVISION", "trec-20-19-2026-10-11-contacts-execution-v1"),
               "packet_sha256": hashlib.sha256(packet).hexdigest(),
               "fields_sha256": hashlib.sha256(json.dumps(fields, sort_keys=True).encode()).hexdigest(),
               "cases": [{k: c[k] for k in ("case", "source_pages", "output_pages", "field_count")} for c in cases]}
    if getattr(spec,"VERIFY_DRAFT",False):
        receipt['layout_sha256']=spec.LAYOUT_SHA256
        receipt['completion_controls_sha256']=hashlib.sha256(json.dumps({
            name:payload.get(name, []) for name in ('checkbox_groups','conditional_rules')},
            sort_keys=True,separators=(',',':')).encode()).hexdigest()
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.post(
            f"{SUPABASE_URL}/rest/v1/hof_qa_runs",
            headers={**_headers(), "Prefer": "return=representation"},
            json={"scenario_id": scenarios[0]["id"], "release_name": QA_REVISION,
                  "environment": "production", "status": "running", "git_commit": release_sha,
                  "packet_name": payload["name"], "executed_by": user["id"], "started_at": now,
                  "notes": json.dumps(receipt)},
        )
    if response.status_code == 409:
        runs = await _get(f"hof_qa_runs?{query}&select=id,notes&limit=1")
        if runs:
            return receipt_for(runs[0])
    if response.status_code != 201:
        raise ValueError("The test attempt could not be reserved. Nothing was sent.")
    claimed = response.json()
    if not isinstance(claimed, list) or len(claimed) != 1 or not claimed[0].get("id"):
        raise ValueError("The test reservation was not confirmed. Nothing was sent.")
    run = claimed[0]
    try:
        async with httpx.AsyncClient(timeout=45) as client:
            response = await create_qa_document(client, api_key=SIGNWELL_API_KEY, payload=payload)
            receipt["phase"] = "unconfirmed"
            if response.status_code == 201:
                document = response.json()
                try:
                    document_id = str(uuid.UUID(str(document.get("id"))))
                except (TypeError, ValueError, AttributeError):
                    document_id = ""
                if document_id:
                    receipt["document_id"] = document_id
                    receipt["provider_status"] = _purchase_qa_provider_status(document.get("status"))
                if document_id and document.get("test_mode") is True:
                    if draft_only:
                        if receipt["provider_status"] in {"draft", "created"}:
                            receipt["phase"] = "draft_created"
                    elif getattr(spec,"VERIFY_DRAFT",False):
                        await _verify_and_send_fixed_qa_draft(client,run['id'],receipt,payload)
                    else:receipt["phase"] = "created"
            else:
                receipt["http_status"] = response.status_code
                # Keep only the existing bounded, value-free classifier. Raw
                # provider bodies can echo PDF data, recipient details or keys.
                from lib.signwell_rejections import rejection_diagnostic
                receipt["create_rejection"] = rejection_diagnostic(
                    response, include_invitation_message_reasons=True)
    except Exception as error:
        # Never persist/log provider bodies, exception text, keys or signing URLs.
        receipt.update(phase="unconfirmed", error_type=type(error).__name__)
    try:
        await _patch("hof_qa_runs", f"id=eq.{run['id']}", {"notes": json.dumps(receipt)}, expected_id=run["id"])
    except Exception:
        result = receipt_for({"id": run["id"], "notes": json.dumps(receipt)})
        result["message"] = "The test attempt is reserved, but the final receipt could not be saved. Inspect SignWell before taking any further action; do not resend."
        return result
    result = receipt_for({"id": run["id"], "notes": json.dumps(receipt)})
    if receipt["phase"] == "created":
        result["message"] = "One nonbinding test was created for the two approved inboxes. Both recipients may sign independently."
    elif receipt["phase"] == "draft_unverified":
        result["message"] = "The test draft was retained without invitations because its completion controls were not verified. Inspect the recorded draft; do not create another."
    return result


async def _listing_lead_signing_qa(user, *, send=False):
    from lib import listing_lead_signing_qa as qa
    return await _purchase_signing_qa(user,send=send,_spec=qa)


class AgentIabsProfileMissing(ValueError):
    """The authenticated agent has no IABS metadata row yet."""


async def _agent_iabs_profile_record(user, *, expected_id=None, expected_updated_at=None):
    """Read only the authenticated agent's exact, supported IABS profile row."""
    user_id = str(user.get("id") or "")
    if not re.fullmatch(r"[0-9a-fA-F-]{36}", user_id):
        raise PermissionError("A signed-in agent account is required to include an IABS.")
    rows = await _get(
        "hof_agent_documents?"
        f"user_id=eq.{urllib.parse.quote(user_id)}&document_type=eq.iabs"
        "&select=id,user_id,document_type,storage_bucket,storage_path,original_filename,mime_type,byte_size,updated_at&limit=1"
    )
    if not rows:
        raise AgentIabsProfileMissing("Upload your brokerage-approved IABS under My IABS before adding it to this package.")
    row = rows[0]
    if (row.get("user_id") != user_id or row.get("document_type") != "iabs"
            or row.get("storage_bucket") != "agent-documents"
            or row.get("storage_path") != f"{user_id}/iabs.pdf"
            or row.get("mime_type") != "application/pdf"
            or type(row.get("byte_size")) is not int or not 1 <= row["byte_size"] <= 10485760
            or not row.get("id") or not row.get("updated_at")):
        raise ValueError("Your saved IABS profile record is incomplete. Open My IABS and upload it again.")
    if expected_id is not None and row["id"] != expected_id:
        raise ValueError("Your saved IABS changed after this draft was prepared. Reopen the draft to include the current copy.")
    if expected_updated_at is not None and row["updated_at"] != expected_updated_at:
        raise ValueError("Your saved IABS changed after this draft was prepared. Reopen the draft to include the current copy.")
    return row


async def _require_agent_iabs_profile_owner(user):
    """Require an agent-capable account before exposing IABS profile metadata."""
    try:
        owner = str(uuid.UUID(str(user.get("id") or "")))
    except ValueError as exc:
        raise ValueError("Sign in again before managing your IABS.") from exc
    rows = await _get(
        f"hof_profiles?id=eq.{urllib.parse.quote(owner, safe='')}&select=id,role&limit=1"
    )
    role = str((rows[0] if isinstance(rows, list) and rows else {}).get("role") or "agent").strip().lower()
    if role not in {"agent", "broker", "brokerage_admin", "team_lead"}:
        raise PermissionError("An agent account is required to manage an IABS.")
    return owner


async def _prepare_agent_iabs_upload(user, data):
    """Issue a short-lived token for this agent's one private IABS object."""
    owner = await _require_agent_iabs_profile_owner(user)
    if set(data) != {"action", "content_type", "size_bytes"}:
        raise ValueError("The IABS upload request accepts only its PDF type and size.")
    content_type = str(data.get("content_type") or "").strip().lower()
    size_bytes = data.get("size_bytes")
    if content_type != "application/pdf":
        raise ValueError("Choose a PDF file for your IABS.")
    if type(size_bytes) is not int or not 1 <= size_bytes <= 10485760:
        raise ValueError("Choose a PDF file up to 10 MB and try again.")
    path = f"{owner}/iabs.pdf"
    encoded_path = urllib.parse.quote(path, safe="/")
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.post(
            f"{SUPABASE_URL}/storage/v1/object/upload/sign/agent-documents/{encoded_path}",
            headers={**_headers(), "x-upsert": "true"},
            json={},
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not prepare the private IABS upload.")
    result = response.json() if response.text else {}
    token = str(result.get("token") or "").strip()
    if not token:
        raise RuntimeError("Could not prepare the private IABS upload.")
    return {"bucket": "agent-documents", "path": path, "token": token}


async def _agent_iabs_profile_metadata(user):
    """Return the signed-in agent's IABS metadata, or None when not yet uploaded."""
    await _require_agent_iabs_profile_owner(user)
    try:
        return await _agent_iabs_profile_record(user)
    except AgentIabsProfileMissing:
        return None


async def _save_agent_iabs_profile_metadata(user, data):
    """Persist only server-derived IABS metadata after the owner uploads its PDF."""
    owner = await _require_agent_iabs_profile_owner(user)
    if set(data) != {"action", "original_filename", "byte_size"}:
        raise ValueError("The IABS profile save accepts only the PDF filename and size.")
    filename = data.get("original_filename")
    byte_size = data.get("byte_size")
    if (not isinstance(filename, str) or not filename.strip() or len(filename) > 180
            or any(ord(char) < 32 or ord(char) == 127 for char in filename)
            or type(byte_size) is not int or not 1 <= byte_size <= 10485760):
        raise ValueError("Choose a PDF file up to 10 MB and try again.")
    payload = {
        "user_id": owner,
        "document_type": "iabs",
        "storage_bucket": "agent-documents",
        "storage_path": f"{owner}/iabs.pdf",
        "original_filename": filename.strip(),
        "mime_type": "application/pdf",
        "byte_size": byte_size,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.post(
            f"{SUPABASE_URL}/rest/v1/hof_agent_documents?on_conflict=user_id,document_type",
            headers={**_headers(), "Prefer": "resolution=merge-duplicates,return=minimal"},
            json=payload,
        )
    if response.status_code >= 300:
        raise RuntimeError("The IABS profile record could not be saved.")
    return await _agent_iabs_profile_record(user)


async def _agent_iabs_profile_pdf(user, *, expected_id, expected_updated_at):
    """Load only the authenticated agent's currently saved IABS PDF."""
    row = await _agent_iabs_profile_record(
        user, expected_id=expected_id, expected_updated_at=expected_updated_at
    )
    user_id = str(user["id"])
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.get(
            f"{SUPABASE_URL}/storage/v1/object/agent-documents/"
            f"{urllib.parse.quote(user_id, safe='')}/iabs.pdf",
            headers=_headers(),
        )
    if (response.status_code != 200 or not response.content.startswith(b"%PDF")
            or len(response.content) != row["byte_size"]):
        raise RuntimeError("Your saved IABS could not be loaded. Open My IABS and try again.")
    await _agent_iabs_profile_record(
        user, expected_id=expected_id, expected_updated_at=expected_updated_at
    )
    return response.content, row


async def _buyer_package_qa_sources(user):
    from lib import buyer_representation_signing_qa as qa
    payloads = {}
    for code, digest in qa.SOURCE_HASHES.items():
        form_code = 'TXR-' + code[3:]
        rows = await _get('hof_brokerage_form_sources?'
            f'form_code=eq.{form_code}&source_revision=eq.06-15-26'
            '&status=eq.approved&authorization_attested=is.true'
            '&select=id,brokerage_id,form_code,source_revision,status,authorization_attested,source_sha256,storage_bucket,storage_path'
            '&order=updated_at.desc,id.desc&limit=1')
        if len(rows or []) != 1:
            raise ValueError('The reviewed buyer QA source is unavailable. Nothing was sent.')
        source = rows[0]
        path = source.get('storage_path')
        try:
            uuid.UUID(str(source.get('id')))
            office = str(uuid.UUID(str(source.get('brokerage_id'))))
        except (ValueError, TypeError, AttributeError):
            raise ValueError('The buyer QA source identity could not be confirmed.') from None
        if (source.get('form_code') != form_code or source.get('source_revision') != '06-15-26'
                or source.get('status') != 'approved' or source.get('authorization_attested') is not True
                or source.get('source_sha256') != digest
                or source.get('storage_bucket') != 'brokerage-form-sources'
                or not isinstance(path, str) or len(path) > 500
                or not path.startswith(office + '/') or not path.endswith('.pdf')
                or any(part in {'', '.', '..'} for part in path.split('/'))):
            raise ValueError('The buyer QA source differs from the reviewed private revision.')
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                response = await client.get(f'{SUPABASE_URL}/storage/v1/object/brokerage-form-sources/'
                    f'{urllib.parse.quote(path, safe="/")}', headers=_headers())
        except Exception:
            raise ValueError('The private buyer QA source could not be loaded. Nothing was sent.') from None
        if (response.status_code != 200 or len(response.content) > 10_485_760
                or hashlib.sha256(response.content).hexdigest() != digest):
            raise ValueError('The downloaded buyer QA source differs from the reviewed PDF.')
        payloads[code] = response.content
    # Preserve authenticated ownership and version checks. Never accept an
    # IABS URL, account ID, source ID or PDF supplied in the action body.
    profile = await _agent_iabs_profile_record(user)
    payloads['IABS'], _ = await _agent_iabs_profile_pdf(
        user, expected_id=profile['id'], expected_updated_at=profile['updated_at'])
    return payloads



async def _buyer_package_signing_qa(user, *, send=False, draft_only=False, empty_groups=False, recover=False):
    """One fixed buyer/notice/IABS specimen through the protected QA journal."""
    from types import SimpleNamespace
    from lib import buyer_representation_signing_qa as qa

    async def build():
        return qa.build_packet(await _buyer_package_qa_sources(user))

    spec = SimpleNamespace(**{key: getattr(qa, key) for key in (
        'QA_OPERATOR_EMAILS', 'QA_REVISION', 'QA_SCENARIO', 'QA_RECIPIENTS',
        'REVIEWED_SOURCE_COMMIT', 'DOCUMENT_PREFIX', 'QA_TITLE', 'QA_DESCRIPTION',
        'RENDER_REVISION', 'TEST_LABEL', 'VERIFY_DRAFT', 'LAYOUT_SHA256')},
        build_packet=build, build_payload=qa.build_payload)
    if empty_groups:
        spec.QA_REVISION = qa.EMPTY_GROUPS_QA_REVISION
        spec.DOCUMENT_PREFIX = qa.EMPTY_GROUPS_DOCUMENT_PREFIX
        spec.TEST_LABEL = 'buyer package without empty checkbox groups'
        spec.build_payload = qa.build_empty_groups_payload
    elif draft_only:
        spec.QA_REVISION = qa.DEFAULT_MESSAGE_QA_REVISION
        spec.DOCUMENT_PREFIX = qa.DEFAULT_MESSAGE_DOCUMENT_PREFIX
        spec.DRAFT_ONLY = True
        spec.build_payload = qa.build_default_message_draft_payload
    if recover:
        from lib import buyer_qa_send_recovery as recovery
        if not user or user.get('email') not in qa.QA_OPERATOR_EMAILS or not await _is_platform_admin(user):
            raise PermissionError('This signing test is available only to the approved owner account.')
        if not SIGNWELL_ENABLED or not SIGNWELL_API_KEY:
            raise ValueError('The signing connection is unavailable. Nothing was sent.')
        rows = await _get('hof_qa_runs?id=eq.' + recovery.RUN_ID + '&select=id,release_name,notes&limit=1')
        if len(rows or []) != 1:
            raise ValueError('The retained buyer QA run is unavailable. Nothing was sent.')
        async def checkpoint(old_notes, new_notes):
            await _patch('hof_qa_runs', 'id=eq.' + recovery.RUN_ID
                + '&notes=eq.' + urllib.parse.quote(old_notes, safe=''),
                {'notes': new_notes}, expected_id=recovery.RUN_ID)
        async with httpx.AsyncClient(timeout=20) as client:
            return await recovery.recover(rows[0], build=build, client=client,
                api_key=SIGNWELL_API_KEY, checkpoint=checkpoint, send=send)
    return await _purchase_signing_qa(user, send=send, _spec=spec)


async def _verify_multifile_metadata_rejection(user):
    """Allow the corrected specimen only after the exact no-document rejection."""
    from lib import multifile_package_signing_qa as qa
    if (not user or user.get('email') not in qa.QA_OPERATOR_EMAILS
            or not await _is_platform_admin(user)):
        raise PermissionError('This signing test is available only to the approved owner account.')
    rows = await _get('hof_qa_runs?id=eq.' + qa.PREVIOUS_RUN_ID
        + '&select=id,release_name,executed_by,notes&limit=1')
    row = rows[0] if isinstance(rows,list) and len(rows)==1 and isinstance(rows[0],dict) else {}
    try:
        notes = json.loads(row.get('notes') or '{}')
    except (ValueError,TypeError):
        notes = {}
    if (row.get('id') != qa.PREVIOUS_RUN_ID
            or row.get('release_name') != qa.PREVIOUS_REVISION
            or row.get('executed_by') != user.get('id')
            or not isinstance(notes,dict)
            or notes.get('qa_revision') != qa.PREVIOUS_REVISION
            or notes.get('phase') != 'unconfirmed'
            or notes.get('test_mode') is not True
            or notes.get('http_status') != 422
            or notes.get('document_id')
            or notes.get('error_type')
            or notes.get('reviewed_source_commit') != qa.REVIEWED_SOURCE_COMMIT
            or notes.get('layout_sha256') != qa.LAYOUT_SHA256
            or notes.get('create_rejection') != {
                'http_status':422,'category':'request_validation','fields':['metadata']}):
        raise ValueError('The earlier metadata rejection could not be confirmed. Nothing was sent.')


async def _multifile_package_signing_qa(user, *, send=False):
    """One fixed two-file specimen using the existing protected QA reservation."""
    from copy import deepcopy
    from types import SimpleNamespace
    from lib import multifile_package_signing_qa as qa
    if send:
        await _verify_multifile_metadata_rejection(user)
    prepared = None
    async def build():
        nonlocal prepared
        packet, payload, cases = qa.build(await _buyer_package_qa_sources(user))
        prepared = (hashlib.sha256(packet).hexdigest(), deepcopy(payload))
        return packet, deepcopy(payload['fields']), cases
    def payload(packet, fields, release_sha):
        if (prepared is None or release_sha != qa.REVIEWED_SOURCE_COMMIT
                or hashlib.sha256(packet).hexdigest() != prepared[0]
                or fields != prepared[1]['fields']):
            raise ValueError('The separate-file QA specimen could not be confirmed. Nothing was sent.')
        return deepcopy(prepared[1])
    spec = SimpleNamespace(**{key:getattr(qa,key) for key in (
        'QA_OPERATOR_EMAILS','QA_REVISION','QA_SCENARIO','QA_RECIPIENTS','REVIEWED_SOURCE_COMMIT',
        'DOCUMENT_PREFIX','QA_TITLE','QA_DESCRIPTION','RENDER_REVISION','TEST_LABEL','VERIFY_DRAFT','LAYOUT_SHA256')},
        build_packet=build,build_payload=payload)
    return await _purchase_signing_qa(user,send=send,_spec=spec)


async def _lease_listing_signing_qa(user, *, send=False):
    """Fixed ordinary lease QA, using private reviewed sources and one journal."""
    from types import SimpleNamespace
    from lib import lease_listing_signing_qa as qa
    from lib.lease_disclosures import SOURCES

    async def build():
        specs = {'TXR-1102': {'revision': '01-05-26', 'sha256': qa.SOURCE_SHA256}, **SOURCES}
        payloads = {}
        for code, expected in specs.items():
            query = ('hof_brokerage_form_sources?'
                f'form_code=eq.{code}&source_revision=eq.{expected["revision"]}'
                '&status=eq.approved&authorization_attested=is.true'
                '&select=id,brokerage_id,form_code,source_revision,status,authorization_attested,source_sha256,storage_bucket,storage_path'
                '&order=updated_at.desc,id.desc&limit=1')
            if code == 'TXR-1102': query += '&id=eq.' + qa.SOURCE_ID
            rows = await _get(query)
            if len(rows or []) != 1:
                raise ValueError('The reviewed lease QA sources are not yet installed. Nothing was sent.')
            source = rows[0]; path = source.get('storage_path')
            try: source_id = str(uuid.UUID(str(source.get('id'))))
            except (ValueError, TypeError, AttributeError):
                raise ValueError('The lease QA source could not be confirmed.') from None
            if (code == 'TXR-1102' and source_id != qa.SOURCE_ID
                    or source.get('form_code') != code or source.get('source_revision') != expected['revision']
                    or source.get('status') != 'approved' or source.get('authorization_attested') is not True
                    or source.get('source_sha256') != expected['sha256']
                    or source.get('storage_bucket') != 'brokerage-form-sources'
                    or not isinstance(path, str) or len(path) > 500 or not source.get('brokerage_id')
                    or not path.startswith(str(source['brokerage_id']) + '/') or not path.endswith('.pdf')
                    or any(part in {'', '.', '..'} for part in path.split('/'))):
                raise ValueError('The lease QA source differs from the reviewed private revision.')
            try:
                async with httpx.AsyncClient(timeout=20) as client:
                    response = await client.get(f'{SUPABASE_URL}/storage/v1/object/brokerage-form-sources/'
                        f'{urllib.parse.quote(path, safe="/")}', headers=_headers())
            except Exception:
                raise ValueError('The private lease QA source could not be loaded. Nothing was sent.') from None
            if (response.status_code != 200 or len(response.content) > 10_485_760
                    or hashlib.sha256(response.content).hexdigest() != expected['sha256']):
                raise ValueError('The downloaded lease QA source differs from the reviewed PDF. Nothing was sent.')
            payloads[code] = response.content
        return qa.build_packet(payloads)

    spec = SimpleNamespace(**{key: getattr(qa, key) for key in (
        'QA_OPERATOR_EMAILS', 'QA_REVISION', 'QA_SCENARIO', 'QA_RECIPIENTS',
        'REVIEWED_SOURCE_COMMIT', 'DOCUMENT_PREFIX', 'QA_TITLE', 'QA_DESCRIPTION',
        'RENDER_REVISION', 'TEST_LABEL', 'VERIFY_DRAFT', 'LAYOUT_SHA256')},
        build_packet=build, build_payload=qa.build_payload)
    return await _purchase_signing_qa(user, send=send, _spec=spec)


async def _listing_package_signing_qa(user, *, send=False):
    """One ordinary fixed test; source and service credential stay on server."""
    from types import SimpleNamespace
    from lib import listing_package_signing_qa as qa

    async def build():
        sources = await _get(
            f"hof_brokerage_form_sources?id=eq.{qa.SOURCE_ID}&form_code=eq.TXR-1101"
            "&status=eq.approved&authorization_attested=is.true"
            "&select=id,source_revision,source_sha256,storage_bucket,storage_path&limit=1"
        )
        if (len(sources or []) != 1 or sources[0].get('id') != qa.SOURCE_ID
                or sources[0].get('source_revision') != '06-15-26'
                or sources[0].get('source_sha256') != qa.SOURCE_SHA256):
            raise ValueError('The reviewed listing source is unavailable. Nothing was sent.')
        source = sources[0]
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                response = await client.get(
                    f"{SUPABASE_URL}/storage/v1/object/"
                    f"{urllib.parse.quote(str(source['storage_bucket']), safe='')}/"
                    f"{urllib.parse.quote(str(source['storage_path']), safe='/')}", headers=_headers())
        except Exception:
            raise ValueError('The listing source could not be loaded. Nothing was sent.') from None
        if response.status_code != 200 or not response.content.startswith(b'%PDF'):
            raise ValueError('The listing source could not be loaded. Nothing was sent.')
        return qa.build_packet(response.content)

    spec = SimpleNamespace(**{key: getattr(qa, key) for key in (
        'QA_OPERATOR_EMAILS', 'QA_REVISION', 'QA_SCENARIO', 'QA_RECIPIENTS',
        'REVIEWED_SOURCE_COMMIT', 'DOCUMENT_PREFIX', 'QA_TITLE', 'QA_DESCRIPTION',
        'RENDER_REVISION', 'TEST_LABEL', 'VERIFY_DRAFT', 'LAYOUT_SHA256')},
        build_packet=build, build_payload=qa.build_payload)
    return await _purchase_signing_qa(user, send=send, _spec=spec)


async def _verify_expired_showing_predecessor():
    """Read-only gate before preparing one new revision of the expired test."""
    from lib import showing_signing_qa as qa
    message = "The prior showing-form QA packet could not be verified as expired. Nothing was sent."
    try:
        runs = await _get(
            f"hof_qa_runs?id=eq.{qa.PREVIOUS_RUN_ID}"
            "&select=id,scenario_id,release_name,environment,notes&limit=1"
        )
        if not isinstance(runs, list) or len(runs) != 1:
            raise ValueError(message)
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.get(
                "https://www.signwell.com/api/v1/documents/" + qa.PREVIOUS_DOCUMENT_ID,
                headers={"X-Api-Key": SIGNWELL_API_KEY},
                follow_redirects=False,
            )
        document = response.json() if response.status_code == 200 else None
        if not qa.expired_predecessor_matches(runs[0], document):
            raise ValueError(message)
    except Exception:
        raise ValueError(message) from None


async def _showing_signing_qa(user, *, send=False):
    """Reuse the fixed-test reservation/receipt path; never accept test inputs."""
    from types import SimpleNamespace
    from lib import showing_signing_qa as qa

    async def build():
        await _verify_expired_showing_predecessor()
        sources = await _get(
            "hof_brokerage_form_sources?form_code=eq.TXR-1508"
            "&status=eq.approved&authorization_attested=is.true"
            "&select=id,source_revision,source_sha256,storage_bucket,storage_path"
            "&order=updated_at.desc&limit=1"
        )
        if (not sources or sources[0].get("source_revision") != "02-25-26"
                or sources[0].get("source_sha256") != qa.SOURCE_SHA256):
            raise ValueError("The reviewed showing-form source is unavailable. Nothing was sent.")
        source = sources[0]
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                response = await client.get(
                    f"{SUPABASE_URL}/storage/v1/object/"
                    f"{urllib.parse.quote(str(source['storage_bucket']), safe='')}/"
                    f"{urllib.parse.quote(str(source['storage_path']), safe='/')}",
                    headers=_headers(),
                )
        except Exception:
            raise ValueError("The showing-form source could not be loaded. Nothing was sent.") from None
        if response.status_code != 200 or not response.content.startswith(b"%PDF"):
            raise ValueError("The showing-form source could not be loaded. Nothing was sent.")
        return qa.build_packet(response.content)

    spec = SimpleNamespace(**{key: getattr(qa, key) for key in (
        "QA_OPERATOR_EMAILS", "QA_REVISION", "QA_SCENARIO", "QA_RECIPIENTS",
        "REVIEWED_SOURCE_COMMIT", "DOCUMENT_PREFIX", "QA_TITLE", "QA_DESCRIPTION", "RENDER_REVISION", "TEST_LABEL")},
        build_packet=build, build_payload=qa.build_payload)
    return await _purchase_signing_qa(user, send=send, _spec=spec)


async def _verify_expired_amendment_predecessor():
    """Check the fixed historical matrix without changing its reservation."""
    from lib import amendment_signing_qa as qa
    message = "The prior amendment QA packet could not be verified as expired. Nothing was sent."
    try:
        runs = await _get(
            f"hof_qa_runs?id=eq.{qa.PREVIOUS_RUN_ID}"
            "&select=id,scenario_id,release_name,environment,status,notes&limit=1"
        )
        if not isinstance(runs, list) or len(runs) != 1:
            raise ValueError(message)
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.get(
                "https://www.signwell.com/api/v1/documents/" + qa.PREVIOUS_DOCUMENT_ID,
                headers={"X-Api-Key": SIGNWELL_API_KEY},
                follow_redirects=False,
            )
        document = response.json() if response.status_code == 200 else None
        if not qa.expired_predecessor_matches(runs[0], document):
            raise ValueError(message)
    except Exception:
        raise ValueError(message) from None


async def _amendment_signing_qa(user, *, send=False):
    """Fixed amendment matrix through the existing reserved QA sender."""
    from types import SimpleNamespace
    from lib import amendment_signing_qa as qa

    async def build():
        await _verify_expired_amendment_predecessor()
        sources = await _get(
            "hof_brokerage_form_sources?form_code=eq.TREC-39-11"
            "&status=eq.approved&authorization_attested=is.true"
            "&select=id,source_revision,source_sha256,storage_bucket,storage_path"
            "&order=updated_at.desc&limit=1"
        )
        if (not sources or sources[0].get("source_revision") != "05-04-2026"
                or sources[0].get("source_sha256") != qa.SOURCE_SHA256):
            raise ValueError("The reviewed amendment source is unavailable. Nothing was sent.")
        source = sources[0]
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                response = await client.get(
                    f"{SUPABASE_URL}/storage/v1/object/"
                    f"{urllib.parse.quote(str(source['storage_bucket']), safe='')}/"
                    f"{urllib.parse.quote(str(source['storage_path']), safe='/')}", headers=_headers())
        except Exception:
            raise ValueError("The amendment source could not be loaded. Nothing was sent.") from None
        if response.status_code != 200 or not response.content.startswith(b"%PDF"):
            raise ValueError("The amendment source could not be loaded. Nothing was sent.")
        return qa.build_packet(response.content)

    spec = SimpleNamespace(**{key: getattr(qa, key) for key in (
        "QA_OPERATOR_EMAILS", "QA_REVISION", "QA_SCENARIO", "QA_RECIPIENTS",
        "REVIEWED_SOURCE_COMMIT", "DOCUMENT_PREFIX", "QA_TITLE", "QA_DESCRIPTION", "RENDER_REVISION", "TEST_LABEL")},
        build_packet=build, build_payload=qa.build_payload)
    return await _purchase_signing_qa(user, send=send, _spec=spec)


async def _consumer_notice_signing_qa(user, *, send=False):
    """Only uncovered fixed notice cases through the reserved QA sender."""
    from types import SimpleNamespace
    from lib import consumer_notice_signing_qa as qa

    async def build():
        sources = await _get(
            "hof_brokerage_form_sources?form_code=eq.TXR-1506"
            "&status=eq.approved&authorization_attested=is.true"
            "&select=id,source_revision,source_sha256,storage_bucket,storage_path"
            "&order=updated_at.desc&limit=1"
        )
        if (not isinstance(sources, list) or len(sources) != 1
                or not isinstance(sources[0], dict)
                or sources[0].get("source_revision") not in {"06-15-26", "2026-06-15"}
                or sources[0].get("source_sha256") != qa.SOURCE_SHA256):
            raise ValueError("The reviewed consumer-notice source is unavailable. Nothing was sent.")
        source = sources[0]
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                response = await client.get(
                    f"{SUPABASE_URL}/storage/v1/object/"
                    f"{urllib.parse.quote(str(source['storage_bucket']), safe='')}/"
                    f"{urllib.parse.quote(str(source['storage_path']), safe='/')}",
                    headers=_headers(), follow_redirects=False)
        except Exception:
            raise ValueError("The consumer-notice source could not be loaded. Nothing was sent.") from None
        if response.status_code != 200 or not response.content.startswith(b"%PDF"):
            raise ValueError("The consumer-notice source could not be loaded. Nothing was sent.")
        return qa.build_packet(response.content)

    spec = SimpleNamespace(**{key: getattr(qa, key) for key in (
        "QA_OPERATOR_EMAILS", "QA_REVISION", "QA_SCENARIO", "QA_RECIPIENTS",
        "REVIEWED_SOURCE_COMMIT", "DOCUMENT_PREFIX", "QA_TITLE", "QA_DESCRIPTION",
        "RENDER_REVISION", "TEST_LABEL")}, build_packet=build, build_payload=qa.build_payload)
    return await _purchase_signing_qa(user, send=send, _spec=spec)


async def _brokerage_admin_context(user):
    if not user:
        return None
    profiles = await _get(
        "hof_profiles?"
        f"id=eq.{urllib.parse.quote(user['id'])}"
        "&select=id,brokerage_id,is_brokerage_admin,role&limit=1"
    )
    if not profiles:
        return None
    profile = profiles[0]
    brokerage_id = profile.get("brokerage_id")
    if not brokerage_id:
        return None

    # A profile flag alone must never outlive a suspended or removed brokerage
    # membership. Brokerage-visible dashboards expose roster and aggregate offer
    # activity, so every broker context requires an active broker/owner
    # membership in addition to the profile's brokerage association.
    memberships = await _get(
        "hof_brokerage_members?"
        f"brokerage_id=eq.{urllib.parse.quote(str(brokerage_id))}"
        f"&user_id=eq.{urllib.parse.quote(user['id'])}"
        "&status=eq.active&role=in.(broker_admin,owner)&select=id&limit=1"
    )
    if not memberships:
        return None

    brokerages = await _get(
        "hof_brokerages?"
        f"id=eq.{urllib.parse.quote(str(brokerage_id))}"
        "&is_active=eq.true&select=id,name,dba_name,slug,logo_url,brand_color,"
        "website_url,license_number,plan_name,billing_status,user_cap,"
        "default_title_company,default_title_contact,txr_all_agents_authorized,"
        "txr_authorization_attested_by,txr_authorization_attested_at&limit=1"
    )
    if not brokerages:
        return None
    return {"profile": profile, "brokerage": brokerages[0]}


async def _brokerage_dashboard_payload(context):
    brokerage = context["brokerage"]
    brokerage_id = str(brokerage["id"])
    members = await _get(
        "hof_brokerage_members?"
        f"brokerage_id=eq.{urllib.parse.quote(brokerage_id)}"
        "&select=user_id,email,role,status,txr_agent_authorized,txr_agent_attested_at,created_at,updated_at"
        "&order=created_at.asc&limit=500"
    )
    pending_invites = await _get_optional(
        "hof_brokerage_invites?"
        f"brokerage_id=eq.{urllib.parse.quote(brokerage_id)}"
        "&status=eq.pending&select=id,email,role,status,created_at,expires_at"
        "&order=created_at.desc&limit=100"
    )
    invite_history = await _get_optional(
        "hof_brokerage_invites?"
        f"brokerage_id=eq.{urllib.parse.quote(brokerage_id)}"
        "&select=status,email,created_at,accepted_at"
        "&order=created_at.desc&limit=500"
    )
    accepted_invite_count = len([
        invite for invite in invite_history if str(invite.get("status") or "").lower() == "accepted"
    ])
    invite_acceptance_rate = round((accepted_invite_count / len(invite_history)) * 100) if invite_history else 0
    accepted_invite_emails = {
        str(invite.get("email") or "").strip().lower()
        for invite in invite_history
        if str(invite.get("status") or "").lower() == "accepted" and str(invite.get("email") or "").strip()
    }
    active_member_emails = {
        str(member.get("email") or "").strip().lower()
        for member in members
        if str(member.get("status") or "").lower() == "active" and str(member.get("email") or "").strip()
    }
    accepted_invite_active_count = len(accepted_invite_emails & active_member_emails)
    accepted_invite_needing_activation_count = max(0, accepted_invite_count - accepted_invite_active_count)
    accepted_invite_needing_activation_aged_count = len([
        invite for invite in invite_history
        if str(invite.get("status") or "").lower() == "accepted"
        and str(invite.get("email") or "").strip().lower() not in active_member_emails
        and (accepted_at := _parse_timestamp(invite.get("accepted_at") or invite.get("created_at")))
        and accepted_at <= datetime.now(timezone.utc) - timedelta(days=3)
    ])
    accepted_invite_activation_rate = round(
        (accepted_invite_active_count / accepted_invite_count) * 100, 1
    ) if accepted_invite_count else 0
    now = datetime.now(timezone.utc)
    pending_invites_expiring_soon = [
        invite for invite in pending_invites
        if (expires_at := _parse_timestamp(invite.get("expires_at")))
        and now <= expires_at <= now + timedelta(days=3)
    ]
    pending_invites_expired = [
        invite for invite in pending_invites
        if (expires_at := _parse_timestamp(invite.get("expires_at"))) and expires_at < now
    ]
    pending_invites_aged = [
        invite for invite in pending_invites
        if (created_at := _parse_timestamp(invite.get("created_at")))
        and created_at <= now - timedelta(days=7)
    ]
    # Oldest pending invitations are the most likely to go stale and should
    # appear first in the broker's follow-up workspace.
    pending_invites.sort(
        key=lambda invite: _parse_timestamp(invite.get("created_at"))
        or datetime.max.replace(tzinfo=timezone.utc)
    )
    # Expose only source-readiness metadata to the broker dashboard. Never
    # return storage paths, filenames, fingerprints, or source URLs here.
    # Agents do not receive this payload, and source PDFs remain private.
    form_sources = await _get_optional(
        "hof_brokerage_form_sources?"
        f"brokerage_id=eq.{urllib.parse.quote(brokerage_id)}"
        "&status=neq.retired"
        "&select=form_code,source_revision,status,authorization_attested,updated_at"
        "&order=updated_at.desc&limit=500"
    )
    # Brokerage administrators receive only aggregate listing-workspace counts.
    # Seller names, property addresses, notes, and requested workflows remain in
    # the agent-owned workspace and are never returned by this dashboard route.
    listing_workspaces = await _get_optional(
        "hof_listing_workspaces?"
        f"brokerage_id=eq.{urllib.parse.quote(brokerage_id)}"
        "&select=listing_kind,status&limit=5000"
    )
    user_ids = [str(row.get("user_id")) for row in members if row.get("user_id")]
    agent_profiles = []
    brokerage_profiles = []
    subscriptions = []
    offers = []
    usage_events = []
    billing_month = datetime.now(timezone.utc).strftime("%Y-%m")
    if user_ids:
        encoded_ids = ",".join(urllib.parse.quote(user_id) for user_id in user_ids)
        agent_profiles = await _get_optional(
            "hof_agent_profiles?"
            f"user_id=in.({encoded_ids})"
            "&select=user_id,agent_name,agent_email,license_number"
        )
        # Team labels live on the account profile. They are an organizational
        # convenience only; membership roles remain support-managed.
        brokerage_profiles = await _get_optional(
            "hof_profiles?"
            f"brokerage_id=eq.{urllib.parse.quote(brokerage_id)}"
            f"&id=in.({encoded_ids})"
            "&select=id,team_name"
        )
        subscriptions = await _get_optional(
            "hof_subscriptions?"
            f"user_id=in.({encoded_ids})"
            "&select=user_id,status,plan,packet_limit,trial_ends_at,current_period_end"
        )
        # Usage telemetry is loaded after the core roster queries so older
        # deployments without this optional table remain compatible.
        offers = await _get_optional(
            "hof_offers?"
            f"user_id=in.({encoded_ids})"
            "&deleted_at=is.null&select=user_id,status,signwell_status,created_at,updated_at"
            "&order=created_at.desc&limit=2000"
        )
        try:
            usage_events = await _get_optional(
                "hof_usage_events?"
                f"user_id=in.({encoded_ids})&billing_month=eq.{billing_month}"
                "&event_type=eq.signed_packet&select=user_id,quantity&limit=100000"
            )
        except Exception:
            # A missing or temporarily unavailable telemetry table must not
            # hide the core brokerage roster and activity payload.
            usage_events = []

    profile_by_user = {str(row.get("user_id")): row for row in agent_profiles}
    team_by_user = {
        str(row.get("id")): row.get("team_name")
        for row in brokerage_profiles
        if str(row.get("id") or "")
    }
    subscription_by_user = {str(row.get("user_id")): row for row in subscriptions}
    usage_by_user = {}
    for event in usage_events:
        user_id = str(event.get("user_id") or "")
        if not user_id:
            continue
        try:
            quantity = max(0, int(event.get("quantity") or 0))
        except (TypeError, ValueError):
            quantity = 0
        usage_by_user[user_id] = usage_by_user.get(user_id, 0) + quantity
    accepted_invite_user_ids = {
        str(member.get("user_id"))
        for member in members
        if str(member.get("user_id") or "")
        and str(
            member.get("email")
            or profile_by_user.get(str(member.get("user_id")), {}).get("agent_email")
            or ""
        ).strip().lower() in accepted_invite_emails
    }
    accepted_invite_subscribed_count = len({
        user_id for user_id in accepted_invite_user_ids
        if str(subscription_by_user.get(user_id, {}).get("status") or "").lower()
        in {"active", "trialing", "free_admin"}
    })
    accepted_invite_subscription_rate = round(
        (accepted_invite_subscribed_count / accepted_invite_count) * 100, 1
    ) if accepted_invite_count else 0
    activity_by_user = {}
    for row in offers:
        user_id = str(row.get("user_id") or "")
        if not user_id:
            continue
        activity = activity_by_user.setdefault(
            user_id,
            {
                "offerCount": 0,
                "signedCount": 0,
                "awaitingCount": 0,
                "draftCount": 0,
                "lastOfferAt": None,
            },
        )
        activity["offerCount"] += 1
        bucket = _offer_reporting_bucket(row)
        if bucket == "signed":
            activity["signedCount"] += 1
        elif bucket in {"awaiting", "viewed", "partial"}:
            activity["awaitingCount"] += 1
        elif bucket == "draft":
            activity["draftCount"] += 1
        activity["lastOfferAt"] = activity["lastOfferAt"] or row.get("updated_at") or row.get("created_at")

    listing_workspace_summary_by_key = {}
    for workspace in listing_workspaces:
        listing_kind = str(workspace.get("listing_kind") or "other")
        workspace_status = str(workspace.get("status") or "other")
        key = (listing_kind, workspace_status)
        listing_workspace_summary_by_key[key] = listing_workspace_summary_by_key.get(key, 0) + 1
    listing_workspace_summary = [
        {
            "listingKind": listing_kind,
            "status": workspace_status,
            "workspaceCount": count,
        }
        for (listing_kind, workspace_status), count in sorted(listing_workspace_summary_by_key.items())
    ]

    latest_source_by_code = {}
    for source in form_sources:
        code = str(source.get("form_code") or "")
        if code and code not in latest_source_by_code:
            latest_source_by_code[code] = source
    brokerage_gate_ready = (
        brokerage.get("txr_all_agents_authorized") is True
        and brokerage.get("txr_authorization_attested_at") is not None
    )
    source_readiness = []
    for form_code in BROKERAGE_TXR_FORM_CODES:
        source = latest_source_by_code.get(form_code) or {}
        status = str(source.get("status") or "not_uploaded")
        source_attested = source.get("authorization_attested") is True
        source_readiness.append({
            "formCode": form_code,
            "sourceRevision": source.get("source_revision"),
            "status": status,
            "sourceAttested": source_attested,
            "brokerageAuthorized": brokerage_gate_ready,
            "readyForRestrictedDraft": brokerage_gate_ready and status == "approved" and source_attested,
            "updatedAt": source.get("updated_at"),
        })

    safe_agents = []
    now = datetime.now(timezone.utc)
    activation_count = 0
    active_access_membership_pending_count = 0
    trials_ending_soon = 0
    for member in members:
        user_id = str(member.get("user_id") or "")
        profile = profile_by_user.get(user_id, {})
        subscription = subscription_by_user.get(user_id, {})
        member_email = str(member.get("email") or profile.get("agent_email") or "").strip().lower()
        invite_accepted = member_email in accepted_invite_emails
        activity = activity_by_user.get(
            user_id,
            {"offerCount": 0, "signedCount": 0, "awaitingCount": 0, "draftCount": 0, "lastOfferAt": None},
        )
        subscription_status = str(subscription.get("status") or "").lower()
        monthly_used = usage_by_user.get(user_id, 0)
        try:
            monthly_limit = max(0, int(subscription.get("packet_limit") or 0))
        except (TypeError, ValueError):
            monthly_limit = 0
        has_active_access = subscription_status in {"active", "trialing", "free_admin"}
        billing_attention = subscription_status in {"past_due", "canceled", "incomplete", "incomplete_expired"}
        membership_status = str(member.get("status") or "pending").lower()
        # A user can have valid platform access while their brokerage seat was
        # never activated (for example, an admin-granted account or a legacy
        # seat). Surface this separately so an administrator can resolve the
        # mismatch deliberately without changing billing.
        if membership_status != "active" and has_active_access:
            engagement = "needs_activation"
            next_action = "Activate brokerage membership"
            activation_count += 1
            active_access_membership_pending_count += 1
        elif invite_accepted and membership_status != "active":
            engagement = "needs_activation"
            next_action = "Finish account activation"
            activation_count += 1
        elif activity["offerCount"] > 0 and billing_attention:
            engagement = "needs_billing"
            next_action = "Fix billing before the next offer"
            activation_count += 1
        elif activity["offerCount"] > 0 and not has_active_access:
            engagement = "needs_subscription"
            next_action = "Review access before the next offer"
            activation_count += 1
        elif activity["offerCount"] == 0 and membership_status == "active":
            engagement = "needs_activation"
            next_action = "Create the first offer"
            activation_count += 1
        else:
            last_offer = _parse_timestamp(activity.get("lastOfferAt"))
            if last_offer and (now - last_offer).days <= 30:
                engagement = "active"
                next_action = "Keep building client offers"
            else:
                engagement = "needs_follow_up"
                next_action = "Follow up on the workspace"
        trial_end = _parse_timestamp(subscription.get("trial_ends_at"))
        if trial_end and now <= trial_end <= now + timedelta(days=14):
            trials_ending_soon += 1
            if engagement != "needs_activation":
                next_action = "Review trial before renewal"
        safe_agents.append(
            {
                "userId": user_id,
                "name": profile.get("agent_name"),
                "email": profile.get("agent_email") or member.get("email"),
                "licenseNumber": profile.get("license_number"),
                "role": member.get("role") or "agent",
                "teamName": team_by_user.get(user_id),
                "membershipStatus": membership_status,
                "inviteAccepted": invite_accepted,
                "txrAgentAuthorized": member.get("txr_agent_authorized") is True,
                "txrAgentAttestedAt": member.get("txr_agent_attested_at"),
                "subscriptionStatus": subscription.get("status"),
                "plan": subscription.get("plan"),
                "trialEndsAt": subscription.get("trial_ends_at"),
                "currentPeriodEnd": subscription.get("current_period_end"),
                "usage": {
                    "billingMonth": billing_month,
                    "used": monthly_used,
                    "limit": monthly_limit,
                    "remaining": max(0, monthly_limit - monthly_used) if monthly_limit else None,
                },
                "activity": activity,
                "engagement": engagement,
                "nextAction": next_action,
            }
        )

    # Team labels are organization-only. The cohort view intentionally keeps
    # buyer, property, offer-term, and document details out of broker reports.
    team_cohorts_by_name = {}
    for agent in safe_agents:
        if (agent.get("role") or "agent") != "agent":
            continue
        team_name = str(agent.get("teamName") or "").strip() or "Unassigned"
        cohort = team_cohorts_by_name.setdefault(
            team_name,
            {
                "teamName": team_name,
                "unassigned": team_name == "Unassigned",
                "agentCount": 0,
                "activeAgentCount": 0,
                "activeAccessCount": 0,
                "needsActivationCount": 0,
                "needsBillingCount": 0,
                "offerCount": 0,
                "signedCount": 0,
            },
        )
        cohort["agentCount"] += 1
        is_active_member = agent.get("membershipStatus") == "active"
        if is_active_member:
            cohort["activeAgentCount"] += 1
        if is_active_member and str(agent.get("subscriptionStatus") or "").lower() in {"active", "trialing", "free_admin"}:
            cohort["activeAccessCount"] += 1
        if agent.get("engagement") in {"needs_activation", "needs_subscription"}:
            cohort["needsActivationCount"] += 1
        if agent.get("engagement") == "needs_billing":
            cohort["needsBillingCount"] += 1
        cohort["offerCount"] += int(agent.get("activity", {}).get("offerCount") or 0)
        cohort["signedCount"] += int(agent.get("activity", {}).get("signedCount") or 0)
    team_cohorts = sorted(
        team_cohorts_by_name.values(),
        key=lambda cohort: (cohort["unassigned"], cohort["teamName"].lower()),
    )

    return {
        "brokerage": brokerage,
        "sourceReadiness": source_readiness,
        "metrics": {
            "memberCount": len(members),
            "activeMemberCount": len([row for row in members if row.get("status") == "active"]),
            "agentSeatCount": len([
                row for row in members
                if row.get("status") == "active" and (row.get("role") or "agent") == "agent"
            ]),
            "agentSeatCap": brokerage.get("user_cap"),
            "teamCount": len({
                str(agent.get("teamName")).strip()
                for agent in safe_agents
                if agent.get("membershipStatus") == "active" and str(agent.get("teamName") or "").strip()
            }),
            "unassignedAgentCount": len([
                agent for agent in safe_agents
                if agent.get("membershipStatus") == "active"
                and (agent.get("role") or "agent") == "agent"
                and not str(agent.get("teamName") or "").strip()
            ]),
            "trialingCount": len([row for row in subscriptions if row.get("status") == "trialing"]),
            "activeSubscriptionCount": len(
                [row for row in subscriptions if row.get("status") in {"active", "trialing"}]
            ),
            "offerCount": len(offers),
            "agentsNeedingSubscription": len([
                agent for agent in safe_agents if agent.get("engagement") == "needs_subscription"
            ]),
            "agentsNeedingBilling": len([
                agent for agent in safe_agents if agent.get("engagement") == "needs_billing"
            ]),
            **_offer_signing_summary(offers),
            "agentsNeedingActivation": activation_count,
            "membersAwaitingActivationWithActiveAccess": active_access_membership_pending_count,
            "agentsNeedingFollowUp": len([
                agent for agent in safe_agents if agent.get("engagement") == "needs_follow_up"
            ]),
            "trialsEndingSoon": trials_ending_soon,
            "pendingInviteCount": len(pending_invites),
            "pendingInvitesExpiringSoon": len(pending_invites_expiring_soon),
            "pendingInvitesExpired": len(pending_invites_expired),
            "pendingInvitesAged": len(pending_invites_aged),
            "inviteTotalCount": len(invite_history),
            "acceptedInviteCount": accepted_invite_count,
            "inviteAcceptanceRate": invite_acceptance_rate,
            "acceptedInviteActiveCount": accepted_invite_active_count,
            "acceptedInviteNeedingActivationCount": accepted_invite_needing_activation_count,
            "acceptedInviteNeedingActivationAgedCount": accepted_invite_needing_activation_aged_count,
            "acceptedInviteActivationRate": accepted_invite_activation_rate,
            "acceptedInviteSubscribedCount": accepted_invite_subscribed_count,
            "acceptedInviteSubscriptionRate": accepted_invite_subscription_rate,
            "usageBillingMonth": billing_month,
            "teamPacketUsage": sum(usage_by_user.values()),
            "teamPacketLimit": sum(
                max(0, int(row.get("packet_limit") or 0))
                for row in subscriptions
                if str(row.get("status") or "").lower() in {"active", "trialing", "free_admin"}
            ),
        },
        "agents": safe_agents,
        "teamCohorts": team_cohorts,
        "listingWorkspaceSummary": listing_workspace_summary,
        "pendingInvites": [
            {
                "id": str(invite.get("id") or ""),
                "email": invite.get("email"),
                "role": invite.get("role") or "agent",
                "status": invite.get("status") or "pending",
                "createdAt": invite.get("created_at"),
                "expiresAt": invite.get("expires_at"),
            }
            for invite in pending_invites
        ],
        "privacy": {
            "buyerDetailsIncluded": False,
            "propertyDetailsIncluded": False,
            "offerTermsIncluded": False,
            "documentContentsIncluded": False,
        },
    }


def _normalized_invite_email(value):
    email = str(value or "").strip().lower()
    if not BROKERAGE_INVITE_EMAIL_RE.fullmatch(email):
        raise ValueError("Enter a valid agent email address.")
    return email


def _normalized_brokerage_team_name(value):
    """Return a compact private roster label, or None when cleared."""
    team_name = " ".join(str(value or "").strip().split())
    if len(team_name) > MAX_BROKERAGE_TEAM_NAME_LENGTH:
        raise ValueError("Keep the team name to 80 characters or fewer.")
    return team_name or None


def _brokerage_agent_seat_cap(brokerage):
    """Return the configured agent-seat cap, or None when the brokerage is uncapped."""
    raw_cap = (brokerage or {}).get("user_cap")
    if raw_cap in (None, ""):
        return None
    try:
        cap = int(raw_cap)
    except (TypeError, ValueError):
        raise RuntimeError("This brokerage has an invalid agent-seat limit.")
    if cap < 0:
        raise RuntimeError("This brokerage has an invalid agent-seat limit.")
    return cap


async def _brokerage_agent_seat_counts(brokerage_id):
    """Count active agent seats and pending agent invitations server-side."""
    active_agents = await _get(
        "hof_brokerage_members?"
        f"brokerage_id=eq.{urllib.parse.quote(str(brokerage_id))}"
        "&role=eq.agent&status=eq.active&select=id&limit=10001"
    )
    pending_agent_invites = await _get(
        "hof_brokerage_invites?"
        f"brokerage_id=eq.{urllib.parse.quote(str(brokerage_id))}"
        "&role=eq.agent&status=eq.pending&select=id&limit=10001"
    )
    return len(active_agents), len(pending_agent_invites)


async def _require_available_agent_seat(brokerage, include_pending):
    """Fail before a new invite or membership would exceed an agent-seat cap."""
    cap = _brokerage_agent_seat_cap(brokerage)
    if cap is None:
        return
    brokerage_id = str((brokerage or {}).get("id") or "")
    if not brokerage_id:
        raise RuntimeError("This brokerage is not configured correctly.")
    active_count, pending_count = await _brokerage_agent_seat_counts(brokerage_id)
    occupied = active_count + (pending_count if include_pending else 0)
    if occupied >= cap:
        raise ValueError(
            f"This brokerage has reached its {cap}-agent seat limit. "
            "Suspend an agent or revoke an unused invitation before adding another."
        )


def _parse_timestamp(value):
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed
    except (TypeError, ValueError):
        return None


def _brokerage_invite_url(token):
    token = str(token or "").strip()
    if not re.fullmatch(r"[a-f0-9]{32,128}", token):
        raise RuntimeError("The invite link could not be created.")
    return f"{PUBLIC_APP_ORIGIN}/ondemand?invite={urllib.parse.quote(token, safe='')}"


def _invite_html_escape(value):
    return (
        str(value or "")
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
        .replace("'", "&#x27;")
    )


async def _deliver_brokerage_invite_email(email, brokerage, invite_url):
    """Email a broker-created invite without making delivery an access gate."""
    if not RESEND_API_KEY:
        return {"status": "not_configured"}

    brokerage_name = str(
        (brokerage or {}).get("dba_name")
        or (brokerage or {}).get("name")
        or "your brokerage"
    ).strip()
    safe_name = _invite_html_escape(brokerage_name)
    safe_url = _invite_html_escape(invite_url)
    payload = {
        "from": f"HomeOfferFlow <{BROKERAGE_INVITE_FROM_EMAIL}>",
        "to": [email],
        "subject": f"You’re invited to join {brokerage_name} on HomeOfferFlow",
        # Keep provider reporting useful without sending the brokerage, invite
        # URL, or recipient as a tag.
        "tags": [{"name": "email_type", "value": "brokerage_invite"}],
        "text": (
            f"Your broker invited you to join {brokerage_name} on HomeOfferFlow.\n\n"
            f"Accept your invitation: {invite_url}\n\n"
            "Sign in or create your account using this email address. "
            "The invitation is personal and should not be forwarded."
        ),
        "html": (
            '<div style="font-family:Arial,sans-serif;line-height:1.5;color:#172033;">'
            f"<h2>You’re invited to join {safe_name}</h2>"
            "<p>Your broker invited you to connect your HomeOfferFlow account to the brokerage.</p>"
            f'<p><a href="{safe_url}" style="display:inline-block;padding:12px 18px;'
            'border-radius:8px;background:#123047;color:#ffffff;text-decoration:none;font-weight:700;">'
            "Accept invitation</a></p>"
            "<p style=\"font-size:13px;color:#5f6b7a;\">Sign in or create your account using this email address. "
            "This invitation is personal and should not be forwarded.</p>"
            "</div>"
        ),
    }
    if BROKERAGE_INVITE_REPLY_TO:
        payload["reply_to"] = BROKERAGE_INVITE_REPLY_TO

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(
                "https://api.resend.com/emails",
                headers={
                    "Authorization": f"Bearer {RESEND_API_KEY}",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
        if response.status_code >= 300:
            print(f"Brokerage invite email failed: {response.status_code}")
            return {"status": "failed"}
        data = response.json() if response.text else {}
        return {"status": "sent", "emailId": data.get("id")}
    except Exception as exc:
        print(f"Brokerage invite email failed: {str(exc)[:300]}")
        return {"status": "failed"}


async def _create_brokerage_invite(actor, data):
    """Create or return one pending agent-only invite for the broker's own brokerage.

    The token is returned only to the authorized broker who created the invite.
    It never gives the browser direct database access, does not alter billing,
    and acceptance later requires an authenticated account with the same email.
    """
    context = await _brokerage_admin_context(actor)
    if not context:
        raise PermissionError("Brokerage admin access is not enabled for this account.")
    email = _normalized_invite_email(data.get("email"))
    brokerage_id = str(context["brokerage"]["id"])

    active_members = await _get(
        "hof_brokerage_members?"
        f"brokerage_id=eq.{urllib.parse.quote(brokerage_id)}"
        f"&email=eq.{urllib.parse.quote(email)}&status=eq.active"
        "&select=id&limit=1"
    )
    if active_members:
        raise ValueError("That agent already has active access to this brokerage.")

    pending = await _get(
        "hof_brokerage_invites?"
        f"brokerage_id=eq.{urllib.parse.quote(brokerage_id)}"
        f"&email=eq.{urllib.parse.quote(email)}&status=eq.pending"
        "&select=id,email,role,status,invite_token,expires_at&limit=1"
    )
    now = datetime.now(timezone.utc)
    if pending:
        invite = pending[0]
        expiry = _parse_timestamp(invite.get("expires_at"))
        if expiry and expiry > now and invite.get("invite_token"):
            invite_url = _brokerage_invite_url(invite["invite_token"])
            return {
                "email": email,
                "expiresAt": invite.get("expires_at"),
                "inviteUrl": invite_url,
                "reused": True,
                "emailDelivery": await _deliver_brokerage_invite_email(
                    email, context["brokerage"], invite_url
                ),
            }
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.patch(
                f"{SUPABASE_URL}/rest/v1/hof_brokerage_invites?"
                f"id=eq.{urllib.parse.quote(str(invite['id']))}&status=eq.pending",
                headers={**_headers(), "Prefer": "return=representation"},
                json={"status": "expired"},
            )
        if response.status_code >= 300:
            raise RuntimeError("Could not refresh the expired invite.")

    # Pending invitations reserve seats so a broker cannot create a larger
    # launch cohort than the brokerage plan allows. Reusing an existing invite
    # above does not consume another seat.
    await _require_available_agent_seat(context["brokerage"], include_pending=True)

    record = {
        "brokerage_id": brokerage_id,
        "email": email,
        "role": "agent",
        "status": "pending",
        "invited_by": actor["id"],
    }
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.post(
            f"{SUPABASE_URL}/rest/v1/hof_brokerage_invites",
            headers={**_headers(), "Prefer": "return=representation"},
            json=record,
        )
    if response.status_code not in {200, 201}:
        raise RuntimeError("Could not create the brokerage invite.")
    rows = response.json()
    if not isinstance(rows, list) or not rows or not rows[0].get("invite_token"):
        raise RuntimeError("The invite link could not be created.")
    invite = rows[0]
    invite_url = _brokerage_invite_url(invite["invite_token"])
    return {
        "email": email,
        "expiresAt": invite.get("expires_at"),
        "inviteUrl": invite_url,
        "reused": False,
        "emailDelivery": await _deliver_brokerage_invite_email(
            email, context["brokerage"], invite_url
        ),
    }


async def _revoke_brokerage_invite(actor, data):
    """Revoke one pending agent invite belonging to the caller's brokerage."""
    context = await _brokerage_admin_context(actor)
    if not context:
        raise PermissionError("Brokerage admin access is not enabled for this account.")
    try:
        invite_id = str(uuid.UUID(str(data.get("invite_id") or "")))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose a valid pending brokerage invite.")
    brokerage_id = str(context["brokerage"]["id"])
    invites = await _get(
        "hof_brokerage_invites?"
        f"id=eq.{urllib.parse.quote(invite_id)}"
        f"&brokerage_id=eq.{urllib.parse.quote(brokerage_id)}"
        "&role=eq.agent&status=eq.pending&select=id,email,status&limit=1"
    )
    if not invites:
        raise ValueError("That pending brokerage invite is no longer available.")
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.patch(
            f"{SUPABASE_URL}/rest/v1/hof_brokerage_invites?"
            f"id=eq.{urllib.parse.quote(invite_id)}&brokerage_id=eq.{urllib.parse.quote(brokerage_id)}&status=eq.pending",
            headers={**_headers(), "Prefer": "return=representation"},
            json={"status": "revoked"},
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not revoke the brokerage invite.")
    rows = response.json()
    if not isinstance(rows, list) or not rows:
        raise RuntimeError("The brokerage invite was not found after revocation.")
    return {"inviteId": invite_id, "email": rows[0].get("email"), "status": rows[0].get("status") or "revoked"}


def _parse_brokerage_branding_update(data, brokerage_id):
    """Validate only public, brokerage-owned brand presentation fields.

    The browser uploads a logo to the fixed public Storage folder after Storage
    RLS verifies the caller is an active broker admin.  This API then accepts
    only that brokerage's resulting URL, never an arbitrary remote URL.
    """
    updates = {}
    if "brand_color" in data:
        color = str(data.get("brand_color") or "").strip()
        if color and not BROKERAGE_BRAND_COLOR_RE.fullmatch(color):
            raise ValueError("Brand color must use the format #RRGGBB.")
        updates["brand_color"] = color or None
    if "logo_url" in data:
        logo_url = str(data.get("logo_url") or "").strip()
        if logo_url:
            allowed_prefix = (
                f"{SUPABASE_URL}/storage/v1/object/public/"
                f"{BROKERAGE_BRANDING_BUCKET}/{brokerage_id}/"
            )
            if not SUPABASE_URL or not logo_url.startswith(allowed_prefix):
                raise ValueError("Logo must be uploaded through the brokerage branding tool.")
        updates["logo_url"] = logo_url or None
    if not updates:
        raise ValueError("Choose a brand color or upload a logo first.")
    return updates


async def _update_brokerage_branding(actor, data):
    """Let an active broker admin update only their own public branding."""
    context = await _brokerage_admin_context(actor)
    if not context:
        raise PermissionError("Brokerage admin access is not enabled for this account.")
    brokerage_id = str(context["brokerage"]["id"])
    updates = _parse_brokerage_branding_update(data, brokerage_id)
    updates["updated_at"] = datetime.now(timezone.utc).isoformat()
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.patch(
            f"{SUPABASE_URL}/rest/v1/hof_brokerages?"
            f"id=eq.{urllib.parse.quote(brokerage_id)}",
            headers={**_headers(), "Prefer": "return=representation"},
            json=updates,
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not save brokerage branding.")
    rows = response.json()
    if not isinstance(rows, list) or not rows:
        raise RuntimeError("Brokerage branding was not found after saving.")
    brokerage = rows[0]
    return {
        "id": str(brokerage.get("id") or brokerage_id),
        "name": brokerage.get("name"),
        "dbaName": brokerage.get("dba_name"),
        "logoUrl": brokerage.get("logo_url"),
        "brandColor": brokerage.get("brand_color"),
    }


def _parse_brokerage_txr_authorization(data):
    """Validate the broker-admin organization-level TXR/NAR gate."""
    status = str(data.get("status") or "").strip()
    if status not in {"unknown", "all_agents_authorized", "not_all"}:
        raise ValueError("Choose a valid Texas REALTORS® / NAR authorization status.")
    if status == "unknown":
        return False, None
    if data.get("attestation") is not True:
        raise ValueError("The brokerage administrator must attest to this Texas REALTORS® / NAR status.")
    return status == "all_agents_authorized", True


async def _update_brokerage_txr_authorization(actor, data):
    """Record the organization gate for a brokerage admin or platform owner.

    Brokerage admins may attest only for their own brokerage. A HomeOfferFlow
    platform admin may attest for a specific active brokerage by supplying its
    brokerage_id; this keeps brokerage authority scoped while allowing the
    product owner to configure a launch before the broker creates an account.
    """
    context = await _brokerage_admin_context(actor)
    if context:
        brokerage_id = str(context["brokerage"]["id"])
    else:
        if not await _is_platform_admin(actor):
            raise PermissionError("Brokerage admin access is not enabled for this account.")
        brokerage_id = str(data.get("brokerage_id") or "").strip()
        try:
            brokerage_id = str(uuid.UUID(brokerage_id))
        except (TypeError, ValueError, AttributeError):
            raise ValueError("A valid brokerage_id is required for platform-admin authorization.")
        rows = await _get(
            "hof_brokerages?"
            f"id=eq.{urllib.parse.quote(brokerage_id)}"
            "&is_active=eq.true&select=id&limit=1"
        )
        if not rows:
            raise ValueError("That brokerage is not active.")
    authorized, attested = _parse_brokerage_txr_authorization(data)
    now = datetime.now(timezone.utc).isoformat()
    payload = {
        "txr_all_agents_authorized": authorized,
        "txr_authorization_attested_by": actor["id"] if attested else None,
        "txr_authorization_attested_at": now if attested else None,
        "updated_at": now,
    }
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.patch(
            f"{SUPABASE_URL}/rest/v1/hof_brokerages?"
            f"id=eq.{urllib.parse.quote(brokerage_id)}",
            headers={**_headers(), "Prefer": "return=representation"},
            json=payload,
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not save the brokerage Texas REALTORS® / NAR authorization status.")
    rows = response.json()
    if not isinstance(rows, list) or not rows:
        raise RuntimeError("The brokerage authorization status was not found after saving.")
    row = rows[0]
    return {
        "allAgentsAuthorized": row.get("txr_all_agents_authorized") is True,
        "attestedAt": row.get("txr_authorization_attested_at"),
        "attestedBy": row.get("txr_authorization_attested_by"),
    }


def _shared_default_text(value, field, maximum=250):
    value = " ".join(str(value or "").strip().split())
    if len(value) > maximum:
        raise ValueError(f"{field} is too long.")
    return value or None


async def _update_brokerage_shared_defaults(actor, data):
    """Save non-transactional brokerage suggestions for agent opt-in only."""
    context = await _brokerage_admin_context(actor)
    if not context:
        raise PermissionError("Brokerage admin access is not enabled for this account.")
    title_company = _shared_default_text(data.get("default_title_company"), "Title company")
    title_contact = _shared_default_text(data.get("default_title_contact"), "Title contact")
    if not title_company and not title_contact:
        raise ValueError("Enter a title company or escrow contact first.")
    brokerage_id = str(context["brokerage"]["id"])
    payload = {
        "default_title_company": title_company,
        "default_title_contact": title_contact,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.patch(
            f"{SUPABASE_URL}/rest/v1/hof_brokerages?"
            f"id=eq.{urllib.parse.quote(brokerage_id)}",
            headers={**_headers(), "Prefer": "return=representation"},
            json=payload,
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not save brokerage defaults.")
    rows = response.json()
    if not isinstance(rows, list) or not rows:
        raise RuntimeError("Brokerage defaults were not found after saving.")
    row = rows[0]
    return {
        "defaultTitleCompany": row.get("default_title_company"),
        "defaultTitleContact": row.get("default_title_contact"),
    }


async def _apply_brokerage_shared_defaults(actor):
    """Copy a connected brokerage's title suggestions into the agent's profile.

    This is deliberately opt-in. It does not overwrite a contract, select a
    transaction term, or grant access to a brokerage the agent does not have.
    """
    profiles = await _get(
        "hof_profiles?"
        f"id=eq.{urllib.parse.quote(actor['id'])}"
        "&select=id,brokerage_id&limit=1"
    )
    if not profiles or not profiles[0].get("brokerage_id"):
        raise ValueError("Connect to a brokerage before using brokerage defaults.")
    brokerage_id = str(profiles[0]["brokerage_id"])
    memberships = await _get(
        "hof_brokerage_members?"
        f"brokerage_id=eq.{urllib.parse.quote(brokerage_id)}"
        f"&user_id=eq.{urllib.parse.quote(actor['id'])}"
        "&status=eq.active&select=id&limit=1"
    )
    if not memberships:
        raise PermissionError("Your active brokerage membership is required to use these defaults.")
    brokerages = await _get(
        "hof_brokerages?"
        f"id=eq.{urllib.parse.quote(brokerage_id)}"
        "&is_active=eq.true&select=default_title_company,default_title_contact&limit=1"
    )
    if not brokerages:
        raise ValueError("Your brokerage defaults are not available.")
    defaults = brokerages[0]
    title_company = defaults.get("default_title_company")
    title_contact = defaults.get("default_title_contact")
    if not title_company and not title_contact:
        raise ValueError("Your brokerage has not set title defaults yet.")
    payload = {
        "preferred_title_company": title_company,
        "preferred_escrow_agent": title_contact or title_company,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    existing = await _get(
        "hof_agent_profiles?"
        f"user_id=eq.{urllib.parse.quote(actor['id'])}&select=user_id&limit=1"
    )
    async with httpx.AsyncClient(timeout=12) as client:
        if existing:
            response = await client.patch(
                f"{SUPABASE_URL}/rest/v1/hof_agent_profiles?"
                f"user_id=eq.{urllib.parse.quote(actor['id'])}",
                headers={**_headers(), "Prefer": "return=representation"},
                json=payload,
            )
        else:
            response = await client.post(
                f"{SUPABASE_URL}/rest/v1/hof_agent_profiles",
                headers={**_headers(), "Prefer": "return=representation"},
                json={**payload, "user_id": actor["id"], "agent_email": actor["email"]},
            )
    if response.status_code >= 300:
        raise RuntimeError("Could not apply brokerage defaults to your profile.")
    rows = response.json()
    if not isinstance(rows, list) or not rows:
        raise RuntimeError("Your agent profile was not returned after updating.")
    return {
        "preferredTitleCompany": rows[0].get("preferred_title_company"),
        "preferredEscrowAgent": rows[0].get("preferred_escrow_agent"),
    }


async def _accept_brokerage_invite(actor, data):
    """Attach the signed-in, email-matched agent to one valid broker invite."""
    token = str(data.get("invite_token") or "").strip().lower()
    if not re.fullmatch(r"[a-f0-9]{32,128}", token):
        raise ValueError("This brokerage invite link is invalid.")
    invites = await _get(
        "hof_brokerage_invites?"
        f"invite_token=eq.{urllib.parse.quote(token)}&status=in.(pending,accepted)"
        "&select=id,brokerage_id,email,role,status,expires_at,accepted_by&limit=1"
    )
    if not invites:
        raise ValueError("This brokerage invite is no longer available.")
    invite = invites[0]
    if _normalized_invite_email(actor.get("email")) != _normalized_invite_email(invite.get("email")):
        raise PermissionError("Sign in with the email address that received this brokerage invite.")
    already_accepted = invite.get("status") == "accepted"
    if already_accepted and str(invite.get("accepted_by") or "") != str(actor["id"]):
        raise PermissionError("This brokerage invite was accepted by another account.")
    expiry = _parse_timestamp(invite.get("expires_at"))
    if not already_accepted and (not expiry or expiry <= datetime.now(timezone.utc)):
        async with httpx.AsyncClient(timeout=12) as client:
            await client.patch(
                f"{SUPABASE_URL}/rest/v1/hof_brokerage_invites?"
                f"id=eq.{urllib.parse.quote(str(invite['id']))}&status=eq.pending",
                headers=_headers(), json={"status": "expired"},
            )
        raise ValueError("This brokerage invite has expired. Ask your broker for a new link.")
    if str(invite.get("role") or "agent") != "agent":
        raise PermissionError("This invite does not grant agent access.")

    brokerage_id = str(invite.get("brokerage_id") or "")
    profiles = await _get(
        "hof_profiles?"
        f"id=eq.{urllib.parse.quote(actor['id'])}"
        "&select=id,email,role,brokerage_id,is_brokerage_admin&limit=1"
    )
    profile = profiles[0] if profiles else None
    if profile and profile.get("brokerage_id") and str(profile["brokerage_id"]) != brokerage_id:
        raise PermissionError("This account is already connected to another brokerage. Contact HomeOfferFlow support.")
    if profile and (str(profile.get("role") or "agent") != "agent" or profile.get("is_brokerage_admin")):
        raise PermissionError("Brokerage administrator accounts cannot accept an agent invite.")

    existing_members = await _get(
        "hof_brokerage_members?"
        f"brokerage_id=eq.{urllib.parse.quote(brokerage_id)}"
        f"&user_id=eq.{urllib.parse.quote(actor['id'])}"
        "&select=id,role,status&limit=1"
    )
    if existing_members and str(existing_members[0].get("role") or "agent") != "agent":
        raise PermissionError("Broker and owner memberships must be managed by HomeOfferFlow support.")
    if existing_members and str(existing_members[0].get("status") or "") == "suspended":
        raise PermissionError("This brokerage membership is suspended. Contact your broker.")

    brokerages = await _get(
        "hof_brokerages?"
        f"id=eq.{urllib.parse.quote(brokerage_id)}"
        "&is_active=eq.true&select=id,user_cap&limit=1"
    )
    if not brokerages:
        raise ValueError("This brokerage is no longer active.")
    # A lost final response may be retried, but a consumed invitation must
    # never reconnect a profile or reactivate removed/suspended membership.
    if already_accepted:
        if (not profile or str(profile.get("brokerage_id") or "") != brokerage_id
                or not existing_members or existing_members[0].get("status") != "active"):
            raise PermissionError("This invite is already accepted. Your current brokerage connection needs review.")
        return {"brokerageId": brokerage_id, "accepted": True}

    # An existing active agent does not consume a new seat. A first-time invite
    # acceptance does, so give the broker a clear error before attempting the
    # change. The database trigger supplies the final concurrency-safe guard.
    if not existing_members:
        await _require_available_agent_seat(brokerages[0], include_pending=False)

    now_iso = datetime.now(timezone.utc).isoformat()
    async with httpx.AsyncClient(timeout=12) as client:
        if profile:
            profile_response = await client.patch(
                f"{SUPABASE_URL}/rest/v1/hof_profiles?id=eq.{urllib.parse.quote(actor['id'])}",
                headers={**_headers(), "Prefer": "return=representation"},
                json={"brokerage_id": brokerage_id, "updated_at": now_iso},
            )
        else:
            profile_response = await client.post(
                f"{SUPABASE_URL}/rest/v1/hof_profiles",
                headers={**_headers(), "Prefer": "return=representation"},
                json={"id": actor["id"], "email": actor["email"], "role": "agent", "brokerage_id": brokerage_id, "updated_at": now_iso},
            )
        if profile_response.status_code not in {200, 201}:
            raise RuntimeError("Could not connect this account to the brokerage.")
        profile_rows = profile_response.json()
        if (not isinstance(profile_rows, list) or len(profile_rows) != 1
                or str(profile_rows[0].get("id")) != str(actor["id"])
                or str(profile_rows[0].get("brokerage_id")) != brokerage_id
                or str(profile_rows[0].get("role") or "agent") != "agent"
                or profile_rows[0].get("is_brokerage_admin")):
            raise RuntimeError("Could not confirm this account's brokerage connection.")

        if existing_members:
            membership_response = await client.patch(
                f"{SUPABASE_URL}/rest/v1/hof_brokerage_members?"
                f"id=eq.{urllib.parse.quote(str(existing_members[0]['id']))}",
                headers={**_headers(), "Prefer": "return=representation"},
                json={"email": actor["email"], "status": "active", "updated_at": now_iso},
            )
        else:
            membership_response = await client.post(
                f"{SUPABASE_URL}/rest/v1/hof_brokerage_members",
                headers={**_headers(), "Prefer": "return=representation"},
                json={"brokerage_id": brokerage_id, "user_id": actor["id"], "email": actor["email"], "role": "agent", "status": "active", "updated_at": now_iso},
            )
        if membership_response.status_code not in {200, 201}:
            raise RuntimeError("Could not activate the brokerage membership.")
        member_rows = membership_response.json()
        if (not isinstance(member_rows, list) or len(member_rows) != 1
                or str(member_rows[0].get("user_id")) != str(actor["id"])
                or str(member_rows[0].get("brokerage_id")) != brokerage_id
                or member_rows[0].get("role") != "agent" or member_rows[0].get("status") != "active"):
            raise RuntimeError("Could not confirm the active brokerage membership.")

        invite_response = await client.patch(
            f"{SUPABASE_URL}/rest/v1/hof_brokerage_invites?"
            f"id=eq.{urllib.parse.quote(str(invite['id']))}&status=eq.pending",
            headers={**_headers(), "Prefer": "return=representation"},
            json={"status": "accepted", "accepted_by": actor["id"], "accepted_at": now_iso},
        )
    if invite_response.status_code >= 300:
        raise RuntimeError("Could not finalize the brokerage invite.")
    invite_rows = invite_response.json()
    if (not isinstance(invite_rows, list) or len(invite_rows) != 1
            or str(invite_rows[0].get("id")) != str(invite["id"])
            or invite_rows[0].get("status") != "accepted"
            or str(invite_rows[0].get("accepted_by")) != str(actor["id"])):
        raise RuntimeError("Could not confirm the brokerage invite. Try the same link again.")
    return {"brokerageId": brokerage_id, "accepted": True}


async def _set_brokerage_member_status(actor, data):
    """Let a brokerage administrator manage agent membership, never billing.

    This deliberately changes only the brokerage-membership record. A broker
    cannot alter a member's Stripe subscription, account credentials, offers,
    or another broker's role from this endpoint.
    """
    context = await _brokerage_admin_context(actor)
    if not context:
        raise PermissionError("Brokerage admin access is not enabled for this account.")

    target_user_id = str(data.get("user_id") or "").strip()
    try:
        target_user_id = str(uuid.UUID(target_user_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose a valid brokerage member.")
    if target_user_id == str(actor["id"]):
        raise PermissionError("You cannot change your own brokerage-admin membership here.")

    desired_status = str(data.get("membership_status") or "").strip().lower()
    if desired_status not in ALLOWED_BROKERAGE_MEMBER_STATUSES:
        raise ValueError("Choose active or suspended brokerage access.")

    brokerage_id = str(context["brokerage"]["id"])
    members = await _get(
        "hof_brokerage_members?"
        f"brokerage_id=eq.{urllib.parse.quote(brokerage_id)}"
        f"&user_id=eq.{urllib.parse.quote(target_user_id)}"
        "&select=id,user_id,email,role,status,suspension_reason&limit=1"
    )
    if not members:
        raise ValueError("That agent is not a member of this brokerage.")
    member = members[0]
    if str(member.get("role") or "agent") != "agent":
        raise PermissionError("Broker and owner memberships must be managed by HomeOfferFlow support.")
    if str(member.get("status") or "") == desired_status:
        return {"userId": target_user_id, "membershipStatus": desired_status, "changed": False}

    membership_update = {
        "status": desired_status,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    # Suspension invalidates the prior point-of-use attestation. If the agent
    # is later restored, they must attest again before using a restricted form.
    if desired_status == "suspended":
        membership_update.update({
            "suspension_reason": "manual",
            "txr_agent_authorized": False,
            "txr_agent_attested_by": None,
            "txr_agent_attested_at": None,
        })
    elif desired_status == "active":
        membership_update["suspension_reason"] = None

    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.patch(
            f"{SUPABASE_URL}/rest/v1/hof_brokerage_members?"
            f"id=eq.{urllib.parse.quote(str(member['id']))}"
            f"&brokerage_id=eq.{urllib.parse.quote(brokerage_id)}",
            headers={**_headers(), "Prefer": "return=representation"},
            json=membership_update,
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not update this brokerage membership.")
    rows = response.json()
    if not isinstance(rows, list) or not rows:
        raise RuntimeError("Brokerage membership was not found after updating.")
    return {"userId": target_user_id, "membershipStatus": rows[0].get("status") or desired_status, "changed": True}


async def _set_brokerage_member_team(actor, data):
    """Set a private roster label without changing access or account state."""
    context = await _brokerage_admin_context(actor)
    if not context:
        raise PermissionError("Brokerage admin access is not enabled for this account.")

    target_user_id = str(data.get("user_id") or "").strip()
    try:
        target_user_id = str(uuid.UUID(target_user_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose a valid brokerage member.")
    team_name = _normalized_brokerage_team_name(data.get("team_name"))
    brokerage_id = str(context["brokerage"]["id"])
    members = await _get(
        "hof_brokerage_members?"
        f"brokerage_id=eq.{urllib.parse.quote(brokerage_id)}"
        f"&user_id=eq.{urllib.parse.quote(target_user_id)}"
        "&select=id,user_id,role,status&limit=1"
    )
    if not members:
        raise ValueError("That agent is not a member of this brokerage.")
    if str(members[0].get("role") or "agent") != "agent":
        raise PermissionError("Broker and owner team assignments must be managed by HomeOfferFlow support.")

    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.patch(
            f"{SUPABASE_URL}/rest/v1/hof_profiles?"
            f"id=eq.{urllib.parse.quote(target_user_id)}"
            f"&brokerage_id=eq.{urllib.parse.quote(brokerage_id)}",
            headers={**_headers(), "Prefer": "return=representation"},
            json={"team_name": team_name, "updated_at": datetime.now(timezone.utc).isoformat()},
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not update this private team label.")
    rows = response.json()
    if not isinstance(rows, list) or not rows:
        raise ValueError("That agent profile is not connected to this brokerage.")
    return {"userId": target_user_id, "teamName": rows[0].get("team_name"), "changed": True}


def _parse_partner_lead_update(data):
    lead_id = str(data.get("lead_id") or "").strip()
    status = str(data.get("status") or "").strip().lower()
    try:
        lead_id = str(uuid.UUID(lead_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("A valid partner lead ID is required.")
    if status not in ALLOWED_PARTNER_LEAD_STATUSES:
        raise ValueError("Choose a valid partner lead status.")
    onboarding_status = str(data.get("onboarding_status") or "").strip().lower()
    if onboarding_status and onboarding_status not in ALLOWED_PARTNER_ONBOARDING_STATUSES:
        raise ValueError("Choose a valid partner onboarding status.")
    return lead_id, status, onboarding_status or None


def _parse_seller_lead_update(data):
    lead_id = str(data.get("seller_lead_id") or "").strip()
    status = str(data.get("status") or "").strip().lower()
    try:
        lead_id = str(uuid.UUID(lead_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("A valid seller lead ID is required.")
    if status not in ALLOWED_SELLER_LEAD_STATUSES:
        raise ValueError("Choose a valid seller lead status.")
    return lead_id, status


async def _update_seller_lead(lead_id, status):
    payload = {"status": status, "updated_at": datetime.now(timezone.utc).isoformat()}
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.patch(
            f"{SUPABASE_URL}/rest/v1/hof_seller_leads?id=eq.{lead_id}",
            headers={**_headers(), "Prefer": "return=representation"},
            json=payload,
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not update the seller lead.")
    rows = response.json()
    if not isinstance(rows, list) or not rows:
        raise ValueError("Seller lead was not found.")
    return rows[0]


async def _create_seller_checkout_request(data):
    return await seller_checkout.create_request(data)


async def _recover_seller_checkout_request(data):
    return await seller_checkout.recover_request(data)


async def _update_partner_lead(lead_id, status, onboarding_status=None):
    payload = {"status": status, "updated_at": datetime.now(timezone.utc).isoformat()}
    if onboarding_status:
        payload["onboarding_status"] = onboarding_status
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.patch(
            f"{SUPABASE_URL}/rest/v1/hof_partner_leads?id=eq.{lead_id}",
            headers={**_headers(), "Prefer": "return=representation"},
            json=payload,
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not update the partner lead.")
    rows = response.json()
    if not isinstance(rows, list) or not rows:
        raise ValueError("Partner lead was not found.")
    return rows[0]


async def _create_partner_beta_invitation(data):
    """Create (or resume) a no-charge beta partner without touching Stripe."""
    company = _clean_text(data.get("company_name"), 250)
    contact = _clean_text(data.get("contact_name"), 250)
    email = str(data.get("contact_email") or "").strip().lower()
    website = _clean_text(data.get("website_url"), 500)
    phone = _clean_text(data.get("contact_phone"), 80)
    market = _clean_text(data.get("market_area") or "Frisco / North Texas", 300)
    if not company or not contact or not BROKERAGE_INVITE_EMAIL_RE.fullmatch(email):
        raise ValueError("Company, contact name, and a valid contact email are required.")
    if website and not website.lower().startswith("https://"):
        raise ValueError("The partner website must use https.")
    existing = await _get(
        "hof_partner_leads?contact_email=ilike." + urllib.parse.quote(email)
        + "&select=id,partner_program,company_name&limit=2"
    )
    if len(existing) > 1 or (existing and str(existing[0].get("partner_program") or "commercial") != "beta"):
        raise PermissionError("A partner application already exists for this email; its existing commercial terms were left unchanged.")
    if existing:
        lead_id = str(existing[0]["id"])
    else:
        record = {
            "partner_type": "roofing",
            "company_name": company,
            "contact_name": contact,
            "contact_email": email,
            "contact_phone": phone,
            "website_url": website,
            "market_area": market,
            "customer_focus": "Residential and commercial roofing, storm repair, gutters, windows, and doors",
            "monthly_budget_range": "discuss",
            "preferred_model": "discuss",
            "message": "No-charge beta placement. No payment method or automatic paid conversion.",
            "source": "operator_beta_invite",
            "status": "qualified",
            "payment_status": "not_started",
            "partner_program": "beta",
        }
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.post(
                f"{SUPABASE_URL}/rest/v1/hof_partner_leads",
                headers={**_headers(), "Prefer": "return=representation"},
                json=record,
            )
        if response.status_code >= 300:
            raise RuntimeError("Could not create the no-charge beta partner record.")
        rows = response.json()
        if not isinstance(rows, list) or not rows or not rows[0].get("id"):
            raise RuntimeError("The beta partner record was not returned after saving.")
        lead_id = str(rows[0]["id"])
    invitation = await _email_partner_onboarding_link({"lead_id": lead_id})
    return {"leadId": lead_id, "companyName": company, "contactEmail": email, "program": "beta", "paymentStatus": "not_started", "onboarding": invitation}


async def _create_partner_onboarding_link(data):
    lead_id = str(data.get("lead_id") or "").strip()
    try:
        lead_id = str(uuid.UUID(lead_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("A valid partner lead ID is required.")
    rows = await _get(
        "hof_partner_leads?"
        f"id=eq.{urllib.parse.quote(lead_id)}&select=id,payment_status,partner_program,status&limit=1"
    )
    if not rows or (str(rows[0].get("partner_program") or "commercial").lower() != "beta" and str(rows[0].get("payment_status") or "") != "paid") or str(rows[0].get("status") or "") in {"declined", "waitlist"}:
        raise PermissionError("Only an eligible paid partner or approved beta partner can receive onboarding access.")
    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    payload = {
        "onboarding_token_hash": hashlib.sha256(token.encode("utf-8")).hexdigest(),
        "onboarding_token_expires_at": (now + timedelta(days=14)).isoformat(),
        "onboarding_status": "in_progress",
        "updated_at": now.isoformat(),
    }
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.patch(
            f"{SUPABASE_URL}/rest/v1/hof_partner_leads?id=eq.{urllib.parse.quote(lead_id)}",
            headers={**_headers(), "Prefer": "return=representation"},
            json=payload,
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not create partner onboarding access.")
    saved = response.json()
    if not isinstance(saved, list) or not saved:
        raise ValueError("Partner lead was not found.")
    return {"onboardingUrl": f"{PUBLIC_APP_ORIGIN}/?partner_onboarding={urllib.parse.quote(token, safe='')}", "expiresAt": payload["onboarding_token_expires_at"]}


async def _email_partner_onboarding_link(data):
    """Create a fresh setup link only when a platform admin explicitly sends it."""
    lead_id = str(data.get("lead_id") or "").strip()
    try:
        lead_id = str(uuid.UUID(lead_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("A valid partner lead ID is required.")
    if not RESEND_API_KEY:
        raise RuntimeError("Partner setup email is not configured.")

    rows = await _get(
        "hof_partner_leads?"
        f"id=eq.{urllib.parse.quote(lead_id)}&select=id,company_name,contact_email,preferred_model,payment_status,partner_program,status&limit=1"
    )
    if not rows or (str(rows[0].get("partner_program") or "commercial").lower() != "beta" and str(rows[0].get("payment_status") or "") != "paid") or str(rows[0].get("status") or "") in {"declined", "waitlist"}:
        raise PermissionError("Only an eligible paid partner or approved beta partner can receive onboarding access.")
    lead = rows[0]
    email = str(lead.get("contact_email") or "").strip()
    if not BROKERAGE_INVITE_EMAIL_RE.fullmatch(email):
        raise ValueError("This partner application has no valid contact email.")

    onboarding = await _create_partner_onboarding_link({"lead_id": lead_id})
    company_name = str(lead.get("company_name") or "your company").strip()
    tier = str(lead.get("preferred_model") or "").strip()
    safe_company = _invite_html_escape(company_name)
    safe_url = _invite_html_escape(onboarding["onboardingUrl"])
    # Keep reporting aggregate-only; this email never tags a company, contact,
    # market, secure URL, or any other application detail.
    tags = [{"name": "email_type", "value": "partner_onboarding"}]
    if tier in PARTNER_ONBOARDING_EMAIL_TIERS:
        tags.append({"name": "partner_tier", "value": tier})
    is_beta = str(lead.get("partner_program") or "commercial").lower() == "beta"
    payload = {
        "from": PARTNER_ONBOARDING_FROM_EMAIL,
        "to": [email],
        "reply_to": PARTNER_ONBOARDING_REPLY_TO,
        "subject": "Complete your HomeOfferFlow partner setup",
        "tags": tags,
        "text": (
            f"Thanks for partnering with HomeOfferFlow. {'Your placement is free during the beta period; no payment method is collected or charged, and there is no automatic conversion to a paid plan. ' if is_beta else ''}Complete your secure setup within 14 days: {onboarding['onboardingUrl']}\n\n"
            "This prepares your creative for review only. It does not activate advertising or replace the required written placement agreement."
        ),
        "html": (
            '<div style="font-family:Arial,sans-serif;line-height:1.5;color:#172033;">'
            f"<h2>Complete {safe_company}'s HomeOfferFlow setup</h2>"
            f"<p>{'Your placement is free during the beta period. No payment method is collected or charged, and there is no automatic conversion to a paid plan. ' if is_beta else ''}Use this secure setup link to provide your market, website, logo, and call to action.</p>"
            f'<p><a href="{safe_url}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:#123047;color:#ffffff;text-decoration:none;font-weight:700;">Complete partner setup</a></p>'
            "<p style=\"font-size:13px;color:#5f6b7a;\">This link expires in 14 days. Setup prepares creative for review only; it does not activate advertising or replace the required written placement agreement.</p>"
            "</div>"
        ),
    }
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(
                "https://api.resend.com/emails",
                headers={"Authorization": f"Bearer {RESEND_API_KEY}", "Content-Type": "application/json"},
                json=payload,
            )
        if response.status_code >= 300:
            raise RuntimeError("Partner setup email could not be delivered.")
    except RuntimeError:
        raise
    except Exception as exc:
        print(f"Partner setup email failed: {str(exc)[:300]}")
        raise RuntimeError("Partner setup email could not be delivered.")
    return {"expiresAt": onboarding["expiresAt"], "delivery": "sent"}


def _clean_text(value, maximum):
    value = " ".join(str(value or "").strip().split())
    return value[:maximum] if value else None


def _normalized_partner_market(value):
    """Match the database's Premier-market uniqueness normalization."""
    return " ".join(str(value or "").strip().split()).casefold()


def _parse_partner_placement(data):
    source_lead_id = str(data.get("partner_lead_id") or "").strip()
    try:
        source_lead_id = str(uuid.UUID(source_lead_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose a valid paid partner application.")
    placement_tier = _clean_text(data.get("placement_tier"), 80)
    if placement_tier not in ALLOWED_PARTNER_PLACEMENT_TIERS:
        raise ValueError("Choose a valid placement tier.")
    try:
        monthly_fee = float(data.get("monthly_fee")) if data.get("monthly_fee") not in (None, "") else None
    except (TypeError, ValueError):
        raise ValueError("Monthly fee must be a number.")
    if monthly_fee is not None and (monthly_fee < 0 or monthly_fee > 100000):
        raise ValueError("Monthly fee is outside the allowed range.")
    return {
        "source_lead_id": source_lead_id,
        "placement_tier": placement_tier,
        "monthly_fee": monthly_fee,
    }


async def _paid_partner_lead_for_placement(lead_id):
    rows = await _get(
        "hof_partner_leads?"
        f"id=eq.{urllib.parse.quote(lead_id)}&"
        "select=id,company_name,contact_name,contact_email,contact_phone,website_url,partner_type,market_area,status,payment_status,partner_program,onboarding_status,onboarding_website_url,onboarding_logo_url,onboarding_market_area,partner_agreement_status,partner_agreement_signed_at&limit=1"
    )
    if not rows:
        raise ValueError("The selected partner application was not found.")
    lead = rows[0]
    is_beta = str(lead.get("partner_program") or "commercial").lower() == "beta"
    if not is_beta and str(lead.get("payment_status") or "") != "paid":
        raise PermissionError("Only a paid partner or no-charge beta partner can activate a public placement.")
    if str(lead.get("status") or "") in {"declined", "waitlist"}:
        raise PermissionError("This partner application is not eligible for a public placement.")
    if str(lead.get("onboarding_status") or "").lower() not in {"complete", "completed"}:
        raise PermissionError("Complete the secure partner onboarding before activating a public placement.")
    if str(lead.get("partner_agreement_status") or "").lower() != "signed" or not lead.get("partner_agreement_signed_at"):
        raise PermissionError("A completed HomeOfferFlow Partner Marketplace Agreement is required before activating a public placement.")
    partner_type = str(lead.get("partner_type") or "").strip()
    if partner_type not in ALLOWED_PARTNER_TYPES:
        raise ValueError("The selected partner application has an unsupported category.")
    if not _clean_text(lead.get("company_name"), 250) or not _clean_text(lead.get("market_area"), 300):
        raise ValueError("The selected partner application is missing its company name or market area.")
    return lead


async def _create_platform_partner_placement(payload):
    lead = await _paid_partner_lead_for_placement(payload["source_lead_id"])
    if str(lead.get("partner_program") or "commercial").lower() == "beta" and payload.get("monthly_fee") not in (0, 0.0):
        raise ValueError("A beta placement must remain no-charge. Set its monthly fee to $0.")
    existing = await _get(
        "hof_partner_placements?"
        f"source_lead_id=eq.{urllib.parse.quote(payload['source_lead_id'])}&"
        "is_active=is.true&select=id&limit=1"
    )
    if existing:
        raise ValueError("This paid partner application already has an active placement.")
    if payload["placement_tier"] == "exclusive_market":
        # The partial unique index is the authoritative race-safe guard. This
        # preflight provides an immediate, plain-language admin response before
        # attempting the insert when another Premier placement has already
        # reserved the same category and normalized market.
        active_premier = await _get(
            "hof_partner_placements?"
            f"partner_type=eq.{urllib.parse.quote(str(lead['partner_type']))}&"
            "placement_tier=eq.exclusive_market&is_active=is.true&"
            "select=id,market_area&limit=100"
        )
        requested_market = _normalized_partner_market(
            lead.get("onboarding_market_area") or lead.get("market_area")
        )
        if any(_normalized_partner_market(row.get("market_area")) == requested_market for row in active_premier):
            raise ValueError(
                "An active Premier Partner placement already reserves this category and market. "
                "Choose a different market or tier."
            )
    now = datetime.now(timezone.utc).isoformat()
    record = {
        "brokerage_id": None,
        "source_lead_id": payload["source_lead_id"],
        "partner_name": _clean_text(lead.get("company_name"), 250),
        "partner_type": str(lead.get("partner_type") or "").strip(),
        "contact_name": _clean_text(lead.get("contact_name"), 250),
        "contact_email": _clean_text(lead.get("contact_email"), 254),
        "contact_phone": _clean_text(lead.get("contact_phone"), 80),
        "website_url": _clean_text(lead.get("onboarding_website_url") or lead.get("website_url"), 500),
        "logo_url": _clean_text(lead.get("onboarding_logo_url"), 500),
        "market_area": _clean_text(lead.get("onboarding_market_area") or lead.get("market_area"), 300),
        "placement_tier": payload["placement_tier"],
        "monthly_fee": payload["monthly_fee"],
        "agreement_confirmed_at": now,
        "activated_at": now,
        "is_active": True,
    }
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.post(
            f"{SUPABASE_URL}/rest/v1/hof_partner_placements",
            headers={**_headers(), "Prefer": "return=representation"},
            json=record,
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not create the partner placement.")
    rows = response.json()
    if not isinstance(rows, list) or not rows:
        raise RuntimeError("Partner placement was not returned after saving.")
    return rows[0]


def _partner_agreement_pdf(lead):
    """Render the correct HomeOfferFlow-authored partner agreement PDF."""
    return partner_marketplace_agreement.render(lead)


async def _send_partner_agreement_for_signature(data):
    if not PARTNER_AGREEMENT_SIGNING_ENABLED:
        raise PermissionError("Partner agreement signing is not released. Complete Texas counsel review and the final HomeOfferFlow entity and venue details before enabling it.")
    if not SIGNWELL_ENABLED or not SIGNWELL_API_KEY:
        raise RuntimeError("SignWell signing is not configured for this environment.")
    lead_id = str(data.get("partner_lead_id") or "").strip()
    try:
        lead_id = str(uuid.UUID(lead_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose a valid paid partner application.")
    rows = await _get(
        "hof_partner_leads?"
        f"id=eq.{urllib.parse.quote(lead_id)}&"
        "select=id,company_name,contact_name,contact_email,partner_type,market_area,preferred_model,status,payment_status,partner_program,onboarding_status,onboarding_market_area,partner_agreement_status,partner_agreement_signwell_document_id&limit=1"
    )
    if not rows:
        raise ValueError("The selected partner application was not found.")
    lead = rows[0]
    is_beta = str(lead.get("partner_program") or "commercial").lower() == "beta"
    if not is_beta and str(lead.get("payment_status") or "").lower() != "paid":
        raise PermissionError("Only a paid partner or approved beta partner can receive an agreement.")
    if str(lead.get("status") or "").lower() in {"declined", "waitlist"}:
        raise PermissionError("This partner application is not eligible for an agreement.")
    if str(lead.get("onboarding_status") or "").lower() not in {"complete", "completed"}:
        raise PermissionError("Complete secure partner onboarding before sending the commercial agreement.")
    if not _valid_email(str(lead.get("contact_email") or "")):
        raise ValueError("This partner application has no valid signing email.")
    if str(lead.get("partner_agreement_status") or "") == "signed":
        raise ValueError("This partner already has a completed commercial agreement.")
    if lead.get("partner_agreement_signwell_document_id") and str(lead.get("partner_agreement_status") or "") == "sent":
        raise ValueError("A commercial agreement is already awaiting this partner's signature.")
    # Both manual retries and automatic post-onboarding delivery must send the
    # same counsel-approved agreement body.
    agreement_pdf = partner_marketplace_agreement.render(lead)
    payload = {
        "test_mode": PARTNER_AGREEMENT_SIGNWELL_TEST_MODE,
        "draft": False,
        "reminders": True,
        "embedded_signing": False,
        "with_signature_page": True,
        "custom_requester_name": "HomeOfferFlow",
        "name": f"HomeOfferFlow Partner Marketplace Agreement — {str(lead['id'])[:8]}",
        "subject": "HomeOfferFlow Partner Marketplace Agreement for signature",
        "message": f"Please review and sign the HomeOfferFlow Partner Marketplace Agreement. {'This is a no-charge beta placement: no payment method is collected or charged and it will not automatically convert to a paid plan. ' if is_beta else ''}A completed PDF will be sent to you and HomeOfferFlow support. This agreement does not activate a public placement until HomeOfferFlow reviews the completed record.",
        "recipients": [{"id": "1", "name": str(lead.get("contact_name") or "Partner"), "email": str(lead["contact_email"])}],
        "copied_contacts": [{"name": "HomeOfferFlow Support", "email": PARTNER_AGREEMENT_COPY_EMAIL}],
        "files": [{"name": "HomeOfferFlow_Partner_Marketplace_Agreement.pdf", "file_base64": base64.b64encode(agreement_pdf).decode("ascii")}],
        "metadata": {"source": "HomeOfferFlow", "partner_lead_id": lead_id, "agreement_type": "partner_marketplace"},
    }
    async with httpx.AsyncClient(timeout=45) as client:
        response = await client.post("https://www.signwell.com/api/v1/documents", headers={"X-Api-Key": SIGNWELL_API_KEY, "Content-Type": "application/json"}, json=payload)
    if response.status_code not in {200, 201, 202}:
        raise RuntimeError(f"SignWell rejected the commercial agreement: HTTP {response.status_code}.")
    result = response.json()
    document_id = str(result.get("id") or result.get("document_id") or "").strip()
    if not document_id:
        raise RuntimeError("SignWell did not return a document id.")
    now = datetime.now(timezone.utc).isoformat()
    await _patch("hof_partner_leads", f"id=eq.{urllib.parse.quote(lead_id)}", {"partner_agreement_status": "sent", "partner_agreement_signwell_document_id": document_id, "partner_agreement_sent_at": now, "updated_at": now})
    return {"documentId": document_id, "status": result.get("status") or "sent", "testMode": PARTNER_AGREEMENT_SIGNWELL_TEST_MODE, "copiedTo": PARTNER_AGREEMENT_COPY_EMAIL}


def _agreement_text(value, field, maximum=400):
    value = " ".join(str(value or "").strip().split())
    if not value:
        raise ValueError(f"{field} is required.")
    if len(value) > maximum:
        raise ValueError(f"{field} is too long.")
    return value


def _agreement_money(value, field):
    """Keep agreement draft fee values bounded and machine-readable.

    The agent, not HomeOfferFlow, decides which broker-approved compensation
    terms apply. This helper only rejects malformed values before they become a
    private draft; it does not calculate, choose, or alter a fee.
    """
    value = str(value or "").strip().replace(",", "")
    if not value:
        return ""
    if not re.fullmatch(r"\d{1,9}(?:\.\d{1,2})?", value):
        raise ValueError(f"{field} must be a dollar amount with no more than two decimals.")
    return value


def _agreement_percentage(value, field):
    """Validate an explicitly supplied percentage without inferring a term."""
    value = str(value or "").strip().replace("%", "")
    if not value:
        return ""
    if not re.fullmatch(r"\d{1,3}(?:\.\d{1,3})?", value):
        raise ValueError(f"{field} must be a percentage.")
    if float(value) > 100:
        raise ValueError(f"{field} cannot be greater than 100%.")
    return value


def _agreement_date_range(data):
    term_start = _agreement_text(data.get("termStart"), "Term start date", 30)
    term_end = _agreement_text(data.get("termEnd"), "Term end date", 30)
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", term_start) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", term_end):
        raise ValueError("Use YYYY-MM-DD for both term dates.")
    try:
        start_date = datetime.strptime(term_start, "%Y-%m-%d").date()
        end_date = datetime.strptime(term_end, "%Y-%m-%d").date()
    except ValueError:
        raise ValueError("Use valid calendar dates for both term dates.")
    if end_date < start_date:
        raise ValueError("Term end date cannot be before the term start date.")
    return term_start, term_end


def _agreement_clients(data):
    client_values = data.get("clientNames")
    if not isinstance(client_values, list) or not (1 <= len(client_values) <= 2):
        raise ValueError("Add one or two client names.")
    client_names = [_agreement_text(value, "Each client name", 180) for value in client_values]
    if len({name.casefold() for name in client_names}) != len(client_names):
        raise ValueError("Each client must be listed only once.")
    return client_names


def _agreement_compensation(compensation):
    if not isinstance(compensation, dict):
        raise ValueError("Compensation data is invalid.")
    values = {
        "purchase_percentage": _agreement_percentage(compensation.get("purchasePercentage"), "Purchase compensation"),
        "purchase_flat_fee": _agreement_money(compensation.get("purchaseFlatFee"), "Purchase flat fee"),
        "lease_one_month_percentage": _agreement_percentage(compensation.get("leaseOneMonthPercentage"), "Lease one-month-rent compensation"),
        "lease_total_rents_percentage": _agreement_percentage(compensation.get("leaseTotalRentsPercentage"), "Lease total-rents compensation"),
        "lease_flat_fee": _agreement_money(compensation.get("leaseFlatFee"), "Lease flat fee"),
    }
    if not any(values.values()):
        raise ValueError("Choose at least one broker-approved purchase or lease compensation term.")
    return values


def _parse_txr_1507_draft(data):
    if data.get("formCode") != TXR_1507_FORM_CODE:
        raise ValueError("Only TXR-1507 is available through this action.")
    client_names = _agreement_clients(data)
    market_area = _agreement_text(data.get("marketArea"), "Market area", 800)
    term_start, term_end = _agreement_date_range(data)
    service_level = str(data.get("serviceLevel") or "").strip()
    if service_level not in {"full_services", "showing_services"}:
        raise ValueError("Choose Full Services or Showing Services.")
    showing_fee = (_agreement_money(data.get("showingFee"), "Showing Services execution fee")
                   if service_level == "showing_services" else "")
    if service_level == "showing_services" and not showing_fee:
        raise ValueError("Showing Services requires the execution fee.")
    intermediary = str(data.get("intermediary") or "").strip() if service_level == "full_services" else ""
    if service_level == "full_services" and intermediary not in {"authorized", "not_authorized"}:
        raise ValueError("Choose whether intermediary is authorized.")
    signer_plan = str(data.get("signerPlan") or "").strip()
    if signer_plan not in {"clients_and_associate", "clients_and_broker"}:
        raise ValueError("Choose whether the broker or associate will sign the TXR-1507 agreement.")
    form_source_id = _agreement_text(data.get("formSourceId"), "Approved TXR-1507 source", 80)
    try:
        form_source_id = str(uuid.UUID(form_source_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose an available TXR-1507 source from the HomeOfferFlow library.")
    # The source's Showing Services choice expressly excludes paragraphs 6-8.
    # Ignore stale hidden terms rather than requiring or carrying them forward.
    compensation = (_agreement_compensation(data.get("compensation") or {})
                    if service_level == "full_services" else {})
    return {
        "form_source_id": form_source_id,
        "client_names": client_names,
        "agreement_data": {
            "market_area": market_area,
            "term_start": term_start,
            "term_end": term_end,
            "service_level": service_level,
            "showing_fee": showing_fee,
            **compensation,
            "intermediary": intermediary,
            "signer_plan": signer_plan,
        },
    }


def _parse_txr_1101_draft(data):
    """Validate source-backed seller-listing answers at the API boundary."""
    from lib.txr_1101 import validate_answers
    if data.get("formCode") != TXR_1101_FORM_CODE:
        raise ValueError("Only TXR-1101 is available through this action.")
    try:
        source_id = str(uuid.UUID(str(data.get("formSourceId") or "")))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose an available sale-listing agreement from the HomeOfferFlow library.")
    answers = data.get("agreementData")
    if not isinstance(answers, dict) or "client_names" in answers or "_for_signing" in answers:
        raise ValueError("Enter the listing agreement details using the named seller fields.")
    parsed = validate_answers({**answers, "client_names": data.get("clientNames")})
    return {"form_source_id": source_id, "client_names": parsed.pop("client_names"), "agreement_data": parsed}


def _parse_txr_1102_draft(data):
    """Keep lease-listing answer validation shared with the reviewed renderer."""
    from lib.txr_1102 import validate_answers
    if data.get("formCode") != TXR_1102_FORM_CODE:
        raise ValueError("Only TXR-1102 is available through this action.")
    try:
        source_id = str(uuid.UUID(str(data.get("formSourceId") or "")))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose an available lease-listing agreement from the HomeOfferFlow library.")
    answers = data.get("agreementData")
    if not isinstance(answers, dict) or "client_names" in answers or "_for_signing" in answers:
        raise ValueError("Enter the lease-listing details using the named landlord fields.")
    parsed = validate_answers({**answers, "client_names": data.get("clientNames")})
    return {"form_source_id": source_id, "client_names": parsed.pop("client_names"), "agreement_data": parsed}


def _txr1101_stored_answers(agreement_data, client_names=None):
    """Validate saved answers while excluding only server-owned delivery metadata."""
    from lib.txr_1101 import validate_answers
    metadata = {signwell_delivery.JOURNAL_KEY, standalone_draft_request.FINGERPRINT, "client_emails", "broker_signer", "signing_map_revision",
                "signwellStatus", "signwellDocumentId", "signwellLastStatusRefresh"}
    if not isinstance(agreement_data, dict):
        raise ValueError("The saved listing agreement details are unavailable.")
    answers = {key: value for key, value in agreement_data.items() if key not in metadata}
    if client_names is not None:
        if "client_names" in answers and answers["client_names"] != client_names:
            raise ValueError("The saved listing agreement parties do not match.")
        answers["client_names"] = client_names
    return validate_answers(answers)


def _txr1102_stored_answers(agreement_data, client_names=None):
    """Validate saved answers while excluding only server-owned delivery metadata."""
    from lib.txr_1102 import validate_answers
    metadata = {signwell_delivery.JOURNAL_KEY, standalone_draft_request.FINGERPRINT, "client_emails", "broker_signer", "signing_map_revision",
                "signwellStatus", "signwellDocumentId", "signwellLastStatusRefresh"}
    if not isinstance(agreement_data, dict):
        raise ValueError("The saved listing agreement details are unavailable.")
    answers = {key: value for key, value in agreement_data.items() if key not in metadata}
    if client_names is not None:
        if "client_names" in answers and answers["client_names"] != client_names:
            raise ValueError("The saved listing agreement parties do not match.")
        answers["client_names"] = client_names
    return validate_answers(answers)


def _parse_txr_1501_draft(data):
    if data.get("formCode") != TXR_1501_FORM_CODE:
        raise ValueError("Only TXR-1501 is available through this action.")
    client_names = _agreement_clients(data)
    form_source_id = _agreement_text(data.get("formSourceId"), "Approved TXR-1501 source", 80)
    try:
        form_source_id = str(uuid.UUID(form_source_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose an available TXR-1501 source from the HomeOfferFlow library.")
    market_area = _agreement_text(data.get("marketArea"), "Market area", 800)
    term_start, term_end = _agreement_date_range(data)
    client_address = _agreement_text(data.get("clientAddress"), "Client address", 300)
    client_city_state_zip = _agreement_text(data.get("clientCityStateZip"), "Client city, state, and ZIP", 180)
    client_phone = _agreement_text(data.get("clientPhone"), "Client phone", 80)
    client_email = _agreement_text(data.get("clientEmail"), "Client email", 180)
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", client_email):
        raise ValueError("Client email must be valid.")
    compensation = _agreement_compensation(data.get("compensation") or {})
    retainer_amount = _agreement_money(data.get("retainerAmount"), "Retainer")
    retainer_treatment = str(data.get("retainerTreatment") or "").strip()
    if retainer_amount and retainer_treatment not in {"apply", "not_apply"}:
        raise ValueError("Choose how the broker-approved retainer is treated.")
    if not retainer_amount:
        retainer_treatment = ""
    protection_days = str(data.get("protectionDays") or "").strip()
    if protection_days:
        if not re.fullmatch(r"\d{1,4}", protection_days) or not (1 <= int(protection_days) <= 9999):
            raise ValueError("Protection period days must be a whole number from 1 to 9999.")
    payment_county = _agreement_text(data.get("paymentCounty"), "Payment county", 100)
    intermediary = str(data.get("intermediary") or "").strip()
    if intermediary not in {"authorized", "not_authorized"}:
        raise ValueError("Choose whether intermediary is authorized.")
    signer_plan = str(data.get("signerPlan") or "").strip()
    if signer_plan not in {"clients_and_associate", "clients_and_broker"}:
        raise ValueError("Choose whether the broker or associate will sign the TXR-1501 agreement.")
    return {
        "form_source_id": form_source_id,
        "client_names": client_names,
        "agreement_data": {
            "market_area": market_area,
            "term_start": term_start,
            "term_end": term_end,
            "client_address": client_address,
            "client_city_state_zip": client_city_state_zip,
            "client_phone": client_phone,
            "client_email": client_email,
            **compensation,
            "retainer_amount": retainer_amount,
            "retainer_treatment": retainer_treatment,
            "protection_days": protection_days,
            "payment_county": payment_county,
            "intermediary": intermediary,
            "signer_plan": signer_plan,
        },
    }


def _parse_txr_1508_draft(data):
    """Validate a private TXR-1508 showing draft without inferring agency.

    TXR-1508 is intentionally limited to an unrepresented customer showing.
    This record is only a broker-approved-source draft; it is not a completed
    form, a showing authorization, or a representation agreement.
    """
    if data.get("formCode") != TXR_1508_FORM_CODE:
        raise ValueError("Only TXR-1508 is available through this action.")
    client_names = _agreement_clients(data)
    form_source_id = _agreement_text(data.get("formSourceId"), "Approved TXR-1508 source", 80)
    try:
        form_source_id = str(uuid.UUID(form_source_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose an available TXR-1508 source from the HomeOfferFlow library.")
    property_address = _agreement_text(data.get("propertyAddress"), "Property address and city", 400)
    other_broker_values = data.get("otherBrokerAgreement")
    if not isinstance(other_broker_values, list) or len(other_broker_values) != len(client_names):
        raise ValueError("Confirm each customer's current representation-agreement status.")
    other_broker_agreement = []
    for value in other_broker_values:
        if value not in {"yes", "no"}:
            raise ValueError("Confirm each customer's current representation-agreement status.")
        other_broker_agreement.append(value)
    if data.get("unrepresentedAcknowledgment") is not True:
        raise ValueError("Confirm the no-representation, no-compensation, and no-advice limits.")
    signer_plan = str(data.get("signerPlan") or "").strip()
    if signer_plan not in {"associate_and_clients", "broker_and_clients"}:
        raise ValueError("Choose whether the broker or associate will acknowledge TXR-1508.")
    return {
        "form_source_id": form_source_id,
        "client_names": client_names,
        "agreement_data": {
            "property_address": property_address,
            "other_broker_agreement": other_broker_agreement,
            "unrepresented_acknowledgment": True,
            "signer_plan": signer_plan,
        },
    }


def _parse_txr_1506_draft(data):
    """Validate a private general-information notice acknowledgement draft.

    The notice may be used with buyers, tenants, landlords, or sellers. It
    does not establish representation and remains draft-only until the
    brokerage approves a source-specific acknowledgment/signing workflow.
    """
    if data.get("formCode") != TXR_1506_FORM_CODE:
        raise ValueError("Only TXR-1506 is available through this action.")
    client_names = _agreement_clients(data)
    form_source_id = _agreement_text(data.get("formSourceId"), "Approved TXR-1506 source", 80)
    try:
        form_source_id = str(uuid.UUID(form_source_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose an available TXR-1506 source from the HomeOfferFlow library.")
    consumer_role = str(data.get("consumerRole") or "").strip()
    if consumer_role not in {"buyer", "tenant", "seller", "landlord", "other"}:
        raise ValueError("Choose the consumer's transaction role.")
    additional_notice = " ".join(str(data.get("additionalNotice") or "").strip().split())
    if len(additional_notice) > 1000:
        raise ValueError("Additional notice is too long.")
    if data.get("noticeAcknowledgment") is not True:
        raise ValueError("Confirm that the consumer will review and acknowledge the notice.")
    signer_plan = str(data.get("signerPlan") or "").strip()
    if signer_plan not in {"consumers_and_associate", "consumers_and_broker"}:
        raise ValueError("Choose whether the broker or associate will sign the TXR-1506 notice.")
    return {
        "form_source_id": form_source_id,
        "client_names": client_names,
        "agreement_data": {
            "consumer_role": consumer_role,
            "additional_notice": additional_notice,
            "notice_acknowledgment": True,
            "signer_plan": signer_plan,
        },
    }


def _parse_txr_1905_draft(data):
    """Validate a private TXR-1905 mineral-reservation addendum draft.

    The interview intentionally captures only choices printed on the one-page
    addendum. It does not infer mineral ownership, legal consequences, or a
    signature plan; the resulting PDF is a private review draft only.
    """
    if data.get("formCode") != TXR_1905_FORM_CODE:
        raise ValueError("Only TXR-1905 is available through this action.")
    form_source_id = _agreement_text(data.get("formSourceId"), "Approved TXR-1905 source", 80)
    try:
        form_source_id = str(uuid.UUID(form_source_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose an available TXR-1905 source from the HomeOfferFlow library.")

    property_address = _agreement_text(data.get("propertyAddress"), "Property street address and city", 400)
    buyer_names = data.get("buyerNames")
    seller_names = data.get("sellerNames")
    if not isinstance(buyer_names, list) or not (1 <= len(buyer_names) <= 2):
        raise ValueError("Add one or two buyer names.")
    if not isinstance(seller_names, list) or not (1 <= len(seller_names) <= 2):
        raise ValueError("Add one or two seller names.")
    buyer_names = [_agreement_text(value, "Each buyer name", 180) for value in buyer_names]
    seller_names = [_agreement_text(value, "Each seller name", 180) for value in seller_names]
    all_names = buyer_names + seller_names
    if len({name.casefold() for name in all_names}) != len(all_names):
        raise ValueError("List each buyer or seller only once.")

    reservation_choice = str(data.get("reservationChoice") or "").strip()
    if reservation_choice not in {"all", "undivided_interest"}:
        raise ValueError("Choose whether the seller reserves all or an undivided mineral interest.")
    undivided_interest = _agreement_percentage(data.get("undividedInterest"), "Undivided mineral interest")
    if reservation_choice == "undivided_interest" and not undivided_interest:
        raise ValueError("Enter the undivided mineral-interest percentage.")
    if reservation_choice == "all":
        undivided_interest = ""
    surface_rights = str(data.get("surfaceRights") or "").strip()
    if surface_rights not in {"waived", "not_waived"}:
        raise ValueError("Choose whether the seller waives surface rights.")
    if data.get("mineralReviewAcknowledgment") is not True:
        raise ValueError("Confirm that the parties will review the mineral-reservation choices before signing.")
    return {
        "form_source_id": form_source_id,
        "client_names": all_names,
        "agreement_data": {
            "property_address": property_address,
            "buyer_names": buyer_names,
            "seller_names": seller_names,
            "reservation_choice": reservation_choice,
            "undivided_interest": undivided_interest,
            "surface_rights": surface_rights,
            "mineral_review_acknowledgment": True,
        },
    }


def _parse_trec_62_0_draft(data):
    """Validate the guided Seller notice that removes a backup contingency."""
    if data.get("formCode") != TREC_62_0_FORM_CODE:
        raise ValueError("Only TREC 62-0 is available through this action.")
    try:
        source_id = str(uuid.UUID(_agreement_text(
            data.get("formSourceId"), "Approved TREC 62-0 source", 80
        )))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose the available TREC 62-0 source from the HomeOfferFlow library.")

    property_address = _agreement_text(data.get("propertyAddress"), "Property address", 400)

    def names(key, label):
        values = data.get(key)
        if not isinstance(values, list) or not (1 <= len(values) <= 2):
            raise ValueError(f"Add one or two {label} names.")
        return [_agreement_text(value, f"Each {label} name", 180) for value in values]

    buyer_names = names("buyerNames", "buyer")
    seller_names = names("sellerNames", "seller")
    if len({name.casefold() for name in buyer_names + seller_names}) != len(buyer_names + seller_names):
        raise ValueError("List each Buyer or Seller only once.")
    raw_date = str(data.get("deliveryDate") or "").strip()
    try:
        delivery_date = datetime.strptime(raw_date, "%Y-%m-%d").strftime("%m/%d/%Y")
    except ValueError:
        raise ValueError("Enter the date this notice will be delivered to Buyer.")
    if data.get("sellerNoticeAcknowledgment") is not True:
        raise ValueError(
            "Confirm that the first contract has terminated, the backup contingency is removed, "
            "and this notice will be delivered to Buyer under the contract."
        )
    return {
        "form_source_id": source_id,
        # Only Sellers receive a signature request. Buyer names remain in the
        # rendered notice and are never treated as signing recipients.
        "client_names": seller_names,
        "agreement_data": {
            "property_address": property_address,
            "buyer_names": buyer_names,
            "seller_names": seller_names,
            "delivery_date": delivery_date,
            "seller_notice_acknowledgment": True,
        },
    }


def _parse_trec_38_8_draft(data):
    """Validate the guided Buyer's notice of termination."""
    if data.get("formCode") != TREC_38_8_FORM_CODE:
        raise ValueError("Only TREC 38-8 is available through this action.")
    try:
        source_id = str(uuid.UUID(_agreement_text(data.get("formSourceId"), "Approved TREC 38-8 source", 80)))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose the available TREC 38-8 source from the HomeOfferFlow library.")

    def names(key, label):
        values = data.get(key)
        if not isinstance(values, list) or not (1 <= len(values) <= 2):
            raise ValueError(f"Add one or two {label} names.")
        return [_agreement_text(value, f"Each {label} name", 180) for value in values]

    buyer_names = names("buyerNames", "Buyer")
    seller_names = names("sellerNames", "Seller")
    if len({name.casefold() for name in buyer_names + seller_names}) != len(buyer_names + seller_names):
        raise ValueError("List each Buyer or Seller only once.")
    allowed_reasons = {
        "option_period", "buyer_approval", "property_approval", "hoa_documents",
        "seller_disclosure", "appraisal", "title_objections", "other",
    }
    termination_reasons = data.get("terminationReasons")
    if not isinstance(termination_reasons, list) or not termination_reasons:
        raise ValueError("Choose at least one contract provision for the termination notice.")
    termination_reasons = [str(reason or "").strip() for reason in termination_reasons]
    if len(set(termination_reasons)) != len(termination_reasons) or any(reason not in allowed_reasons for reason in termination_reasons):
        raise ValueError("Choose each available termination provision only once.")
    other_basis = str(data.get("otherTerminationBasis") or "").strip()
    if len(other_basis) > 1200:
        raise ValueError("Other termination provision must be 1200 characters or fewer.")
    if "other" in termination_reasons and not other_basis:
        raise ValueError("Identify the contract paragraph or addendum provision supporting the other termination reason.")
    if data.get("terminationAcknowledgment") is not True:
        raise ValueError("Confirm the Buyer selected the stated contract right and any required supporting material will accompany the notice.")
    return {
        "form_source_id": source_id,
        "client_names": buyer_names,
        "agreement_data": {
            "property_address": _agreement_text(data.get("propertyAddress"), "Property address", 400),
            "buyer_names": buyer_names,
            "seller_names": seller_names,
            "termination_reasons": termination_reasons,
            "other_termination_basis": other_basis if "other" in termination_reasons else "",
            "termination_acknowledgment": True,
        },
    }


def _parse_trec_39_11_draft(data):
    """Validate the guided Amendment to Contract without choosing terms for the agent."""
    if data.get("formCode") != TREC_39_11_FORM_CODE:
        raise ValueError("Only TREC 39-11 is available through this action.")
    try:
        source_id = str(uuid.UUID(_agreement_text(data.get("formSourceId"), "Approved TREC 39-11 source", 80)))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose the available TREC 39-11 source from the HomeOfferFlow library.")

    def names(key, label):
        values = data.get(key)
        if not isinstance(values, list) or not (1 <= len(values) <= 2):
            raise ValueError(f"Add one or two {label} names.")
        return [_agreement_text(value, f"Each {label} name", 180) for value in values]

    def amendment_date(key, label):
        raw = str(data.get(key) or "").strip()
        try:
            return datetime.strptime(raw, "%Y-%m-%d").strftime("%m/%d/%Y")
        except ValueError:
            raise ValueError(f"Enter a valid {label}.")

    buyers = names("buyerNames", "Buyer")
    sellers = names("sellerNames", "Seller")
    if len({name.casefold() for name in buyers + sellers}) != len(buyers + sellers):
        raise ValueError("List each Buyer or Seller only once.")

    allowed_changes = {
        "sales_price", "repairs", "closing_date", "seller_expense",
        "settlement_expenses", "lender_repairs", "option_extension",
        "option_waiver", "buyer_approval_date", "other",
    }
    changes = data.get("changes")
    if not isinstance(changes, list) or not changes:
        raise ValueError("Choose at least one contract term to amend.")
    changes = [str(value or "").strip() for value in changes]
    if len(set(changes)) != len(changes) or any(value not in allowed_changes for value in changes):
        raise ValueError("Choose each available amendment only once.")
    if "option_extension" in changes and "option_waiver" in changes:
        raise ValueError("Choose either an option-period extension or a waiver, not both.")

    agreement = {
        "property_address": _agreement_text(data.get("propertyAddress"), "Property street address and city", 400),
        "buyer_names": buyers,
        "seller_names": sellers,
        "changes": changes,
        "amendment_review_acknowledgment": True,
    }
    if "sales_price" in changes:
        cash = _agreement_money(data.get("priceCash"), "Cash portion")
        financing = _agreement_money(data.get("priceFinancing"), "Financing portion")
        if not cash or not financing:
            raise ValueError("Enter the cash and financing portions of the amended sales price.")
        total = f"{Decimal(cash) + Decimal(financing):.2f}"
        agreement["sales_price"] = {"cash": cash, "financing": financing, "total": total}
    if "repairs" in changes:
        agreement["repairs_text"] = _agreement_text(data.get("repairsText"), "Repairs and treatments", 3000)
    if "closing_date" in changes:
        agreement["closing_date"] = amendment_date("closingDate", "closing date")
    if "seller_expense" in changes:
        value = _agreement_money(data.get("sellerExpense"), "Seller expense")
        if not value:
            raise ValueError("Enter the amended Seller expense amount.")
        agreement["seller_expense"] = value
    if "settlement_expenses" in changes:
        raw = data.get("settlementExpenses")
        if not isinstance(raw, dict):
            raise ValueError("Choose the Seller or Buyer settlement expense change.")
        normalized = {}
        for party in ("seller", "buyer"):
            item = raw.get(party) or {}
            kind = str(item.get("type") or "").strip()
            if not kind:
                normalized[party] = {"type": "", "value": ""}
                continue
            if kind not in {"amount", "percent"}:
                raise ValueError(f"Choose a dollar amount or percentage for the {party.title()}.")
            value = (_agreement_money(item.get("value"), f"{party.title()} settlement expense")
                     if kind == "amount" else
                     _agreement_percentage(item.get("value"), f"{party.title()} settlement expense"))
            if not value:
                raise ValueError(f"Enter the {party.title()} settlement expense value.")
            normalized[party] = {"type": kind, "value": value}
        if not any(item["type"] for item in normalized.values()):
            raise ValueError("Choose at least one Seller or Buyer settlement expense change.")
        agreement["settlement_expenses"] = normalized
    if "lender_repairs" in changes:
        seller_amount = _agreement_money(data.get("lenderRepairSeller"), "Seller lender-required repairs")
        buyer_amount = _agreement_money(data.get("lenderRepairBuyer"), "Buyer lender-required repairs")
        if not seller_amount or not buyer_amount:
            raise ValueError("Enter both the Seller and Buyer shares of lender-required repairs, including zero when applicable.")
        agreement["lender_repairs"] = {"seller": seller_amount, "buyer": buyer_amount}
    if "option_extension" in changes:
        fee = _agreement_money(data.get("optionFee"), "Additional option fee")
        if not fee:
            raise ValueError("Enter the additional option fee.")
        credited = data.get("optionFeeCredited")
        if not isinstance(credited, bool):
            raise ValueError("Choose whether the additional option fee is credited to the sales price.")
        agreement["option_extension"] = {
            "fee": fee,
            "date": amendment_date("optionExtensionDate", "option-period extension date"),
            "credited": credited,
        }
    if "buyer_approval_date" in changes:
        agreement["buyer_approval_date"] = amendment_date("buyerApprovalDate", "Buyer Approval notice date")
    if "other" in changes:
        agreement["other_modifications"] = _agreement_text(data.get("otherModifications"), "Other modifications", 3000)
    if data.get("amendmentReviewAcknowledgment") is not True:
        raise ValueError("Confirm the parties selected these amendments and will review the completed form before signing.")
    return {"form_source_id": source_id, "client_names": buyers + sellers, "agreement_data": agreement}


def _parse_txr_1948_draft(data):
    """Validate a private TXR-1948 appraisal-review draft.

    The interview records only the printed choice and agent-entered values. It
    does not assess value, recommend a waiver, or create a signature request.
    """
    if data.get("formCode") != TXR_1948_FORM_CODE:
        raise ValueError("Only TXR-1948 is available through this action.")
    form_source_id = _agreement_text(data.get("formSourceId"), "Approved TXR-1948 source", 80)
    try:
        form_source_id = str(uuid.UUID(form_source_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose an available TXR-1948 source from the HomeOfferFlow library.")

    def names(key, label):
        values = data.get(key)
        if not isinstance(values, list) or not (1 <= len(values) <= 2):
            raise ValueError(f"Add one or two {label} names.")
        return [_agreement_text(value, f"Each {label} name", 180) for value in values]

    property_address = _agreement_text(data.get("propertyAddress"), "Property address", 400)
    buyer_names = names("buyerNames", "buyer")
    seller_names = names("sellerNames", "seller")
    all_names = buyer_names + seller_names
    if len({name.casefold() for name in all_names}) != len(all_names):
        raise ValueError("List each buyer or seller only once.")
    choice = str(data.get("appraisalChoice") or "").strip()
    if choice not in {"waiver", "partial_waiver", "additional_right"}:
        raise ValueError("Choose one appraisal-review option printed on TXR-1948.")

    def whole_number(value, label):
        value = str(value or "").strip()
        if not re.fullmatch(r"\d{1,3}", value) or int(value) < 1:
            raise ValueError(f"{label} must be a positive whole number.")
        return value

    partial_value = _agreement_money(data.get("partialValue"), "Partial-waiver appraisal value")
    additional_days = whole_number(data.get("additionalDays"), "Additional termination time") if choice == "additional_right" else ""
    additional_value = _agreement_money(data.get("additionalValue"), "Additional-right appraisal value") if choice == "additional_right" else ""
    if choice == "partial_waiver" and not partial_value:
        raise ValueError("Enter the partial-waiver appraisal value.")
    if choice == "additional_right" and (not additional_days or not additional_value):
        raise ValueError("Enter the additional termination time and appraisal value.")
    if data.get("appraisalReviewAcknowledgment") is not True:
        raise ValueError("Confirm that the parties will review the appraisal choice before signing.")
    return {
        "form_source_id": form_source_id,
        "client_names": all_names,
        "agreement_data": {
            "property_address": property_address,
            "buyer_names": buyer_names,
            "seller_names": seller_names,
            "appraisal_choice": choice,
            "partial_value": partial_value,
            "additional_days": additional_days,
            "additional_value": additional_value,
            "appraisal_review_acknowledgment": True,
        },
    }


def _parse_txr_1953_draft(data):
    """Validate a private TXR-1953 residential-lease review draft."""
    if data.get("formCode") != TXR_1953_FORM_CODE:
        raise ValueError("Only TXR-1953 is available through this action.")
    form_source_id = _agreement_text(data.get("formSourceId"), "Approved TXR-1953 source", 80)
    try:
        form_source_id = str(uuid.UUID(form_source_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose an available TXR-1953 source from the HomeOfferFlow library.")

    def names(key, label):
        values = data.get(key)
        if not isinstance(values, list) or not (1 <= len(values) <= 2):
            raise ValueError(f"Add one or two {label} names.")
        return [_agreement_text(value, f"Each {label} name", 180) for value in values]

    property_address = _agreement_text(data.get("propertyAddress"), "Property address", 400)
    buyer_names = names("buyerNames", "buyer")
    seller_names = names("sellerNames", "seller")
    all_names = buyer_names + seller_names
    if len({name.casefold() for name in all_names}) != len(all_names):
        raise ValueError("List each buyer or seller only once.")
    lease_status = str(data.get("leaseStatus") or "").strip()
    if lease_status not in {"termination", "assignment"}:
        raise ValueError("Choose whether residential leases terminate or are assigned at closing.")
    delivery_choice = ""
    delivery_days = ""
    oral_lease_notice = ""
    if lease_status == "assignment":
        delivery_choice = str(data.get("deliveryChoice") or "").strip()
        if delivery_choice not in {"received", "not_received", "oral_notice"}:
            raise ValueError("Choose the residential-lease delivery option.")
        if delivery_choice == "not_received":
            delivery_days = str(data.get("deliveryDays") or "").strip()
            if not re.fullmatch(r"\d{1,3}", delivery_days) or int(delivery_days) < 1:
                raise ValueError("Residential-lease delivery time must be a positive whole number of days.")
        if delivery_choice == "oral_notice":
            oral_lease_notice = _agreement_text(data.get("oralLeaseNotice"), "Oral residential-lease notice", 500)
    explanation = " ".join(str(data.get("explanation") or "").strip().split())
    if len(explanation) > 1200:
        raise ValueError("Lease-status explanation is too long.")
    if data.get("residentialLeaseReviewAcknowledgment") is not True:
        raise ValueError("Confirm that the parties will review residential-lease terms before signing.")
    return {
        "form_source_id": form_source_id,
        "client_names": all_names,
        "agreement_data": {
            "property_address": property_address,
            "buyer_names": buyer_names,
            "seller_names": seller_names,
            "lease_status": lease_status,
            "delivery_choice": delivery_choice,
            "delivery_days": delivery_days,
            "oral_lease_notice": oral_lease_notice,
            "explanation": explanation,
            "residential_lease_review_acknowledgment": True,
        },
    }


def _parse_txr_1954_draft(data):
    """Validate a private TXR-1954 fixture-lease review draft."""
    if data.get("formCode") != TXR_1954_FORM_CODE:
        raise ValueError("Only TXR-1954 is available through this action.")
    form_source_id = _agreement_text(data.get("formSourceId"), "Approved TXR-1954 source", 80)
    try:
        form_source_id = str(uuid.UUID(form_source_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose an available TXR-1954 source from the HomeOfferFlow library.")

    def names(key, label):
        values = data.get(key)
        if not isinstance(values, list) or not (1 <= len(values) <= 2):
            raise ValueError(f"Add one or two {label} names.")
        return [_agreement_text(value, f"Each {label} name", 180) for value in values]

    def choices(key, label, allowed):
        values = data.get(key)
        if not isinstance(values, list) or not values or len(values) > len(allowed):
            raise ValueError(f"Choose at least one {label}.")
        clean = [_agreement_text(value, label, 40) for value in values]
        if len(set(clean)) != len(clean) or any(value not in allowed for value in clean):
            raise ValueError(f"Choose only the printed {label} options.")
        return clean

    property_address = _agreement_text(data.get("propertyAddress"), "Property address", 400)
    buyer_names = names("buyerNames", "buyer")
    seller_names = names("sellerNames", "seller")
    all_names = buyer_names + seller_names
    if len({name.casefold() for name in all_names}) != len(all_names):
        raise ValueError("List each buyer or seller only once.")
    leased_fixture_types = choices("leasedFixtureTypes", "leased fixture", {"solar_panels", "propane_tanks", "water_softener", "security_system", "other"})
    assumed_fixture_leases = choices("assumedFixtureLeases", "assumed fixture lease", {"solar_panels", "propane_tanks", "water_softener", "security_system", "other"})
    leased_other = _agreement_text(data.get("leasedFixturesOther"), "Other leased fixture", 180) if "other" in leased_fixture_types else ""
    assumed_other = _agreement_text(data.get("assumedFixtureLeasesOther"), "Other assumed fixture lease", 180) if "other" in assumed_fixture_leases else ""
    buyer_first_cost = _agreement_money(data.get("buyerFirstCost"), "Buyer first fixture-lease cost")
    removal_choice = str(data.get("removalChoice") or "").strip()
    if removal_choice not in {"will", "will_not"}:
        raise ValueError("Choose whether Seller will remove unassumed leased fixtures.")
    delivery_choice = str(data.get("deliveryChoice") or "").strip()
    if delivery_choice not in {"received", "not_received", "oral_notice"}:
        raise ValueError("Choose the fixture-lease delivery option.")
    oral_notice = _agreement_text(data.get("oralFixtureLeaseNotice"), "Oral fixture-lease notice", 500) if delivery_choice == "oral_notice" else ""
    if data.get("fixtureLeaseReviewAcknowledgment") is not True:
        raise ValueError("Confirm that the parties will review fixture leases with the appropriate professionals before signing.")
    return {
        "form_source_id": form_source_id,
        "client_names": all_names,
        "agreement_data": {
            "property_address": property_address,
            "buyer_names": buyer_names,
            "seller_names": seller_names,
            "leased_fixture_types": leased_fixture_types,
            "leased_fixtures_other": leased_other,
            "assumed_fixture_leases": assumed_fixture_leases,
            "assumed_fixture_leases_other": assumed_other,
            "buyer_first_cost": buyer_first_cost,
            "removal_choice": removal_choice,
            "delivery_choice": delivery_choice,
            "oral_fixture_lease_notice": oral_notice,
            "fixture_lease_review_acknowledgment": True,
        },
    }


def _parse_txr_1914_draft(data):
    """Validate a private TXR-1914 seller-financing review draft.

    The source warns that seller financing can be complex. This records only
    agent-entered source-form choices for a private review PDF; it neither
    recommends terms nor creates a promissory note, deed of trust, or signing
    request.
    """
    if data.get("formCode") != TXR_1914_FORM_CODE:
        raise ValueError("Only TXR-1914 is available through this action.")
    form_source_id = _agreement_text(data.get("formSourceId"), "Approved TXR-1914 source", 80)
    try:
        form_source_id = str(uuid.UUID(form_source_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose an available TXR-1914 source from the HomeOfferFlow library.")

    def names(key, label):
        values = data.get(key)
        if not isinstance(values, list) or not (1 <= len(values) <= 2):
            raise ValueError(f"Add one or two {label} names.")
        return [_agreement_text(value, f"Each {label} name", 180) for value in values]

    property_address = _agreement_text(data.get("propertyAddress"), "Property address", 400)
    buyer_names = names("buyerNames", "buyer")
    seller_names = names("sellerNames", "seller")
    all_names = buyer_names + seller_names
    if len({name.casefold() for name in all_names}) != len(all_names):
        raise ValueError("List each buyer or seller only once.")
    payment_plan = str(data.get("paymentPlan") or "").strip()
    payment = {"plan": payment_plan}
    if payment_plan == "one_payment":
        payment.update(
            due_after_months=data.get("onePaymentDueAfterMonths"),
            interest_timing=data.get("onePaymentInterestTiming"),
        )
    else:
        payment.update(
            installment_amount=data.get("installmentAmount"),
            interest_style=data.get("installmentInterestStyle"),
            begins_after_months=data.get("installmentBeginsAfterMonths"),
            payoff_after_months=data.get("payoffAfterMonths"),
            interest_only_months=data.get("interestOnlyMonths"),
        )
    terms = seller_financing.validate_terms({
        "credit_days": data.get("creditDays"),
        "credit_documents": data.get("creditDocuments"),
        "credit_other": data.get("creditOther"),
        "note_amount": data.get("noteAmount"),
        "interest_rate": data.get("interestRate"),
        "payment": payment,
        "property_transfer": data.get("propertyTransfer"),
        "casualty_insurance": data.get("casualtyInsurance"),
        "escrow": {
            "choice": data.get("escrow"),
            "third_party_servicer": data.get("thirdPartyServicer"),
            "cost_paid_by": data.get("escrowCostPaidBy"),
        },
    })
    if data.get("sellerFinancingReviewAcknowledgment") is not True:
        raise ValueError("Confirm that the parties will review seller-financing terms with appropriate professionals before signing.")
    return {
        "form_source_id": form_source_id,
        "client_names": all_names,
        "agreement_data": {
            "property_address": property_address,
            "buyer_names": buyer_names,
            "seller_names": seller_names,
            **terms,
            "seller_financing_review_acknowledgment": True,
        },
    }


def _parse_txr_1919_draft(data):
    """Validate a private TXR-1919 loan-assumption review draft.

    This collects only choices printed on the approved addendum. It does not
    determine creditworthiness, advise on the assumption, contact a lender,
    create loan documents, or send anything for signature.
    """
    if data.get("formCode") != TXR_1919_FORM_CODE:
        raise ValueError("Only TXR-1919 is available through this action.")
    form_source_id = _agreement_text(data.get("formSourceId"), "Approved TXR-1919 source", 80)
    try:
        form_source_id = str(uuid.UUID(form_source_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose an available TXR-1919 source from the HomeOfferFlow library.")

    def names(key, label):
        values = data.get(key)
        if not isinstance(values, list) or not (1 <= len(values) <= 2):
            raise ValueError(f"Add one or two {label} names.")
        return [_agreement_text(value, f"Each {label} name", 180) for value in values]

    def whole_number(value, label):
        value = str(value or "").strip()
        if not re.fullmatch(r"\d{1,3}", value) or int(value) < 1:
            raise ValueError(f"{label} must be a whole number.")
        return value

    property_address = _agreement_text(data.get("propertyAddress"), "Property address", 400)
    buyer_names = names("buyerNames", "buyer")
    seller_names = names("sellerNames", "seller")
    all_names = buyer_names + seller_names
    if len({name.casefold() for name in all_names}) != len(all_names):
        raise ValueError("List each buyer or seller only once.")
    credit_days = whole_number(data.get("creditDays"), "Credit-documentation delivery time")
    credit_documents = data.get("creditDocuments")
    allowed_documents = {"credit_report", "employment", "funds", "financial_statement", "other"}
    if not isinstance(credit_documents, list) or not credit_documents or not set(credit_documents).issubset(allowed_documents):
        raise ValueError("Choose at least one credit-documentation item.")
    credit_documents = list(dict.fromkeys(credit_documents))
    credit_other = " ".join(str(data.get("creditOther") or "").strip().split())
    if "other" in credit_documents and not credit_other:
        raise ValueError("Describe the additional credit-documentation item.")
    if len(credit_other) > 180:
        raise ValueError("Additional credit documentation is too long.")

    loans = {}
    for key, label in (("first", "first-lien"), ("second", "second-lien")):
        enabled = data.get(f"{key}LoanEnabled") is True
        if not enabled:
            loans[key] = {"enabled": False}
            continue
        lender = _agreement_text(data.get(f"{key}LoanLender"), f"{label.capitalize()} lender", 180)
        balance = _agreement_money(data.get(f"{key}LoanBalance"), f"{label.capitalize()} unpaid balance")
        payment = _agreement_money(data.get(f"{key}LoanPayment"), f"{label.capitalize()} monthly payment")
        if not balance or not payment:
            raise ValueError(f"Enter the {label} unpaid balance and current monthly payment.")
        loans[key] = {"enabled": True, "lender": lender, "balance": balance, "monthly_payment": payment}
    if not loans["first"]["enabled"] and not loans["second"]["enabled"]:
        raise ValueError("Choose at least one existing loan to be assumed.")
    adjustment = str(data.get("varianceAdjustment") or "").strip()
    if adjustment not in {"cash", "sales_price"}:
        raise ValueError("Choose how a loan-balance variance adjusts the transaction.")
    threshold = _agreement_money(data.get("varianceTerminationThreshold"), "Loan-balance variance termination threshold")
    if not threshold:
        raise ValueError("Enter the variance amount that permits termination.")
    terms = {}
    for key, label in (("first", "first-lien"), ("second", "second-lien")):
        if not loans[key]["enabled"]:
            terms[f"{key}_fee_cap"] = ""
            terms[f"{key}_rate_cap"] = ""
            continue
        fee = _agreement_money(data.get(f"{key}AssumptionFeeCap"), f"{label.capitalize()} assumption-fee cap")
        rate = _agreement_percentage(data.get(f"{key}InterestRateCap"), f"{label.capitalize()} interest-rate cap")
        if not fee or not rate:
            raise ValueError(f"Enter the {label} assumption-fee and interest-rate limits.")
        terms[f"{key}_fee_cap"] = fee
        terms[f"{key}_rate_cap"] = rate
    if data.get("loanAssumptionReviewAcknowledgment") is not True:
        raise ValueError("Confirm that the parties will review loan-assumption terms with appropriate professionals before signing.")
    return {
        "form_source_id": form_source_id,
        "client_names": all_names,
        "agreement_data": {
            "property_address": property_address,
            "buyer_names": buyer_names,
            "seller_names": seller_names,
            "credit_days": credit_days,
            "credit_documents": credit_documents,
            "credit_other": credit_other,
            "loans": loans,
            "variance": {"adjustment": adjustment, "termination_threshold": threshold},
            "loan_terms": terms,
            "loan_assumption_review_acknowledgment": True,
        },
    }


def _parse_txr_1917_draft(data):
    """Validate the narrow, unsigned environmental-review draft."""
    if data.get("formCode") != TXR_1917_FORM_CODE:
        raise ValueError("Only TXR-1917 is available through this action.")
    try:
        source_id = str(uuid.UUID(_agreement_text(data.get("formSourceId"), "Approved TXR-1917 source", 80)))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose an available TXR-1917 source from the HomeOfferFlow library.")

    def names(key, label):
        values = data.get(key)
        if not isinstance(values, list) or not (1 <= len(values) <= 2):
            raise ValueError(f"Add one or two {label} names.")
        return [_agreement_text(value, f"Each {label} name", 180) for value in values]

    reviews = data.get("reviewTypes")
    allowed = {"environmental", "species", "wetlands"}
    if not isinstance(reviews, list) or not reviews or not set(reviews).issubset(allowed):
        raise ValueError("Choose at least one source-form review type.")
    days = str(data.get("terminationDays") or "").strip()
    if not re.fullmatch(r"\d{1,3}", days) or int(days) < 1:
        raise ValueError("Termination time must be a whole number of days.")
    buyers, sellers = names("buyerNames", "buyer"), names("sellerNames", "seller")
    if len({name.casefold() for name in buyers + sellers}) != len(buyers + sellers):
        raise ValueError("List each buyer or seller only once.")
    if data.get("environmentalReviewAcknowledgment") is not True:
        raise ValueError("Confirm the parties will review environmental terms with the appropriate professionals before signing.")
    return {"form_source_id": source_id, "client_names": buyers + sellers, "agreement_data": {
        "property_address": _agreement_text(data.get("propertyAddress"), "Property address", 400),
        "buyer_names": buyers, "seller_names": sellers, "review_types": list(dict.fromkeys(reviews)),
        "termination_days": days, "environmental_review_acknowledgment": True,
    }}


async def _active_brokerage_member(user):
    profiles = await _get(
        "hof_profiles?"
        f"id=eq.{urllib.parse.quote(user['id'])}"
        "&select=id,brokerage_id&limit=1"
    )
    if not profiles or not profiles[0].get("brokerage_id"):
        raise PermissionError("An active brokerage membership is required for this agreement.")
    brokerage_id = str(profiles[0]["brokerage_id"])
    memberships = await _get(
        "hof_brokerage_members?"
        f"user_id=eq.{urllib.parse.quote(user['id'])}"
        f"&brokerage_id=eq.{urllib.parse.quote(brokerage_id)}"
        "&status=eq.active&select=id&limit=1"
    )
    if not memberships:
        raise PermissionError("Your brokerage membership is not active.")
    return brokerage_id


async def _optional_brokerage_id(user):
    """Return the user's active brokerage when present, without gating library use."""
    profiles = await _get_optional(
        "hof_profiles?"
        f"id=eq.{urllib.parse.quote(user['id'])}"
        "&select=brokerage_id&limit=1"
    )
    brokerage_id = (profiles[0].get("brokerage_id") if profiles else None)
    if not brokerage_id:
        return None
    memberships = await _get_optional(
        "hof_brokerage_members?"
        f"user_id=eq.{urllib.parse.quote(user['id'])}"
        f"&brokerage_id=eq.{urllib.parse.quote(str(brokerage_id))}"
        "&status=eq.active&select=id&limit=1"
    )
    return str(brokerage_id) if memberships else None


async def _brokerage_form_sources_payload(user, approved_only=False):
    """Return sanitized source metadata through the server, never raw table access.

    The source table contains private storage locators and upload fingerprints.
    Agents only need to know whether an approved, attested revision exists;
    brokerage administrators may see the private audit metadata in their own
    dashboard. Neither response ever exposes a PDF URL or storage path.
    """
    if approved_only:
        # HomeOfferFlow's released TXR library is platform-wide: every
        # authenticated agent can select an active source.  The source PDF
        # remains private and its upload audit stays server-only.
        rows = await _get_optional(
            "hof_brokerage_form_sources?"
            "status=eq.approved&authorization_attested=is.true"
            "&select=id,brokerage_id,form_code,source_revision,status,authorization_attested,updated_at"
            "&order=updated_at.desc&limit=500"
        )
        # The query is newest-first.  A historical upload can preserve the
        # same PDF under a differently formatted revision (for example,
        # 06-15-26 and 2026-06-15).  The form workflow already selects the
        # first matching approved source; return that same one clear entry to
        # the shared agent catalog rather than showing duplicate choices.
        latest_by_form = {}
        for row in rows:
            form_code = str(row.get("form_code") or "").strip()
            key = form_code or str(row.get("id") or "")
            if key and key not in latest_by_form:
                latest_by_form[key] = row
        return {"sources": list(latest_by_form.values()), "representationDraftRequestVersion": 1, "nativeStandaloneDraftVersion": 1, "nativeAmendmentDraftVersion": 1, "nativeDisclosureDraftVersion": 1, "nativeListingDraftVersion": 1, "nativeListingSigningReviewVersion": 1, "nativeListingDeliveryVersion": 1, "nativeListingRecoveryVersion": 1, "nativeListingEditVersion": 1,
                **({"representationPackageVersion": 1} if REPRESENTATION_PACKAGES_ENABLED else {}),
                **({"nativeAmendmentDeliveryVersion": 1, "nativeAmendmentRecoveryVersion": 1} if _native_amendment_delivery_enabled() else {})}

    context = await _brokerage_admin_context(user)
    if not context:
        raise PermissionError("Brokerage admin access is not enabled for this account.")
    brokerage_id = str(context["brokerage"]["id"])
    rows = await _get_optional(
        "hof_brokerage_form_sources?"
        f"brokerage_id=eq.{urllib.parse.quote(brokerage_id)}"
        "&status=neq.retired"
        "&select=id,form_code,source_revision,status,original_filename,source_sha256,updated_at"
        "&order=updated_at.desc&limit=500"
    )
    return {"sources": rows}


async def _require_brokerage_txr_authorization(brokerage_id):
    """Require the brokerage administrator's organization-level TXR gate.

    A brokerage attestation is not inferred from a license number and does not
    replace the agent's point-of-use checkbox. It is the server-side switch
    that keeps restricted Texas REALTORS® source workflows disabled until the
    brokerage has affirmatively confirmed that its participating agents are
    authorized members/users.
    """
    rows = await _get(
        "hof_brokerages?"
        f"id=eq.{urllib.parse.quote(str(brokerage_id))}"
        "&is_active=eq.true&txr_all_agents_authorized=is.true"
        "&txr_authorization_attested_by=not.is.null"
        "&txr_authorization_attested_at=not.is.null"
        "&select=id&limit=1"
    )
    if not rows:
        raise PermissionError(
            "Your brokerage must first confirm that its participating agents are authorized Texas REALTORS® / NAR users."
        )


async def _prepare_seller_disclosure_draft_record(user, data):
    """Validate an agent-owned seller disclosure draft, never a sendable packet."""
    draft = seller_disclosure_draft.parse_seller_disclosure_draft(data)
    # Released seller-disclosure sources are part of the universal agent
    # library.  A brokerage is retained on the draft for source provenance,
    # but membership is not an access requirement for creating a private draft.
    if draft.get("listing_workspace_id"):
        workspace_rows = await _get(
            "hof_listing_workspaces?"
            f"id=eq.{urllib.parse.quote(str(draft['listing_workspace_id']))}"
            f"&agent_user_id=eq.{urllib.parse.quote(user['id'])}"
            "&select=id&limit=1"
        )
        if not workspace_rows:
            raise PermissionError("That private listing workspace is unavailable to this agent.")
    source_rows = await _get(
        "hof_brokerage_form_sources?"
        f"id=eq.{urllib.parse.quote(draft['disclosure_source_id'])}"
        f"&form_code=eq.{TREC_55_1_FORM_CODE}"
        "&status=eq.approved&authorization_attested=is.true"
        "&select=id,brokerage_id,source_revision&limit=1"
    )
    if not source_rows:
        raise ValueError("Choose an approved TREC-55-1 source from the HomeOfferFlow library.")
    brokerage_id = source_rows[0]["brokerage_id"]
    water_rows = []
    if draft.get("water_source_id"):
        water_rows = await _get(
            "hof_brokerage_form_sources?"
            f"id=eq.{urllib.parse.quote(draft['water_source_id'])}"
            f"&form_code=eq.{TREC_61_0_FORM_CODE}"
            "&status=eq.approved&authorization_attested=is.true"
            "&select=id,brokerage_id,source_revision&limit=1"
        )
        if not water_rows:
            raise ValueError("Choose an approved TREC-61-0 source from the HomeOfferFlow library.")
    record = {
        "brokerage_id": brokerage_id,
        "agent_user_id": user["id"],
        "listing_workspace_id": draft.get("listing_workspace_id"),
        "disclosure_source_id": source_rows[0]["id"],
        "water_source_id": water_rows[0]["id"] if water_rows else None,
        "disclosure_source_revision": source_rows[0]["source_revision"],
        "water_source_revision": water_rows[0]["source_revision"] if water_rows else None,
        "status": "draft",
        "property_address": draft["property_address"],
        "seller_names": draft["seller_names"],
        "buyer_names": draft["buyer_names"],
        "response_data": draft["response_data"],
        "water_rights_data": draft["water_rights_data"],
        "seller_review_attested": False,
        "seller_review_attested_at": None,
        "seller_review_attested_by": None,
        "seller_review_render_revision": None,
    }
    return brokerage_id, record


async def _create_seller_disclosure_draft(user, data):
    brokerage_id, record = await _prepare_seller_disclosure_draft_record(user, data)
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.post(
            f"{SUPABASE_URL}/rest/v1/hof_seller_disclosure_drafts",
            headers={**_headers(), "Prefer": "return=representation"},
            json=record,
        )
    if response.status_code not in {200, 201}:
        raise RuntimeError("Could not save the seller disclosure draft.")
    rows = response.json()
    if not isinstance(rows, list) or not rows:
        raise RuntimeError("Seller disclosure draft was not returned after saving.")
    return rows[0]


async def _update_seller_disclosure_draft(user, data):
    """Update an existing agent-owned draft without enabling seller sending."""
    draft_id = str(data.get("draftId") or "").strip()
    try:
        draft_uuid = str(uuid.UUID(draft_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose a valid seller disclosure draft.")
    expected_stamp = _seller_disclosure_save_stamp(data['expectedUpdatedAt']) if 'expectedUpdatedAt' in data else None
    brokerage_id, record = await _prepare_seller_disclosure_draft_record(user, data)
    if ('expectedSourceRevision' in data and data['expectedSourceRevision'] != record['disclosure_source_revision']
            or 'expectedWaterSourceRevision' in data and data['expectedWaterSourceRevision'] != record['water_source_revision']):
        raise ValueError('The disclosure source changed. Refresh it before saving.')
    existing = await _get(
        "hof_seller_disclosure_drafts?"
        f"id=eq.{urllib.parse.quote(draft_uuid)}"
        f"&agent_user_id=eq.{urllib.parse.quote(user['id'])}"
        f"&brokerage_id=eq.{urllib.parse.quote(str(brokerage_id))}"
        "&status=eq.draft&select=id,agent_user_id,brokerage_id,signwell_document_id,response_data,updated_at&limit=1"
    )
    if not isinstance(existing, list) or len(existing) != 1:
        raise PermissionError("That private seller disclosure draft is unavailable.")
    if existing[0].get("signwell_document_id") or signwell_delivery.JOURNAL_KEY in (existing[0].get("response_data") or {}):
        raise PermissionError("This disclosure already has a signing request. Create a new draft to change its answers.")
    saved = existing[0]
    if (saved.get('id') != draft_uuid or saved.get('agent_user_id') != user['id'] or saved.get('brokerage_id') != brokerage_id):
        raise PermissionError('That private seller disclosure draft is unavailable.')
    try:
        saved_stamp = _seller_disclosure_save_stamp(saved.get('updated_at'))
    except ValueError:
        raise SellerDisclosureSaveUnconfirmed('The current saved version could not be confirmed.') from None
    if expected_stamp is not None and expected_stamp != saved_stamp:
        raise SellerDisclosureSaveConflict('This disclosure changed before saving.')
    record["updated_at"] = datetime.now(timezone.utc).isoformat()
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.patch(
            f"{SUPABASE_URL}/rest/v1/hof_seller_disclosure_drafts?id=eq.{urllib.parse.quote(draft_uuid)}"
            f"&agent_user_id=eq.{urllib.parse.quote(user['id'])}"
            f"&brokerage_id=eq.{urllib.parse.quote(str(brokerage_id))}&status=eq.draft&signwell_document_id=is.null"
            f"&updated_at=eq.{urllib.parse.quote(saved['updated_at'], safe='')}"
            f"&response_data->{signwell_delivery.JOURNAL_KEY}=is.null",
            headers={**_headers(), "Prefer": "return=representation"},
            json=record,
        )
    if response.status_code >= 300:
        raise SellerDisclosureSaveUnconfirmed("Could not update the seller disclosure draft.")
    try:
        rows = response.json()
    except (ValueError, TypeError):
        raise SellerDisclosureSaveUnconfirmed('The saved disclosure reply could not be confirmed.') from None
    if rows == []:
        raise SellerDisclosureSaveConflict('This disclosure changed before saving.')
    if (not isinstance(rows, list) or len(rows) != 1 or not isinstance(rows[0], dict)
            or rows[0].get('id') != draft_uuid or rows[0].get('signwell_document_id')
            or any(rows[0].get(key) != value for key, value in record.items() if key != 'updated_at')):
        raise SellerDisclosureSaveUnconfirmed('The saved disclosure reply could not be confirmed.')
    try:
        if _seller_disclosure_save_stamp(rows[0].get('updated_at')) == saved_stamp:
            raise ValueError()
    except ValueError:
        raise SellerDisclosureSaveUnconfirmed('The saved disclosure version could not be confirmed.') from None
    return rows[0]


async def _record_agent_txr_attestation(user, brokerage_id):
    """Record the authenticated agent's point-of-use TXR/NAR attestation.

    The browser checkbox is required by each restricted-form parser. This
    server-authored membership record makes the attestation auditable without
    trusting a client-supplied user id or inferring membership from a license.
    """
    now = datetime.now(timezone.utc).isoformat()
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.patch(
            f"{SUPABASE_URL}/rest/v1/hof_brokerage_members?"
            f"brokerage_id=eq.{urllib.parse.quote(str(brokerage_id))}"
            f"&user_id=eq.{urllib.parse.quote(user['id'])}&status=eq.active",
            headers={**_headers(), "Prefer": "return=representation"},
            json={
                "txr_agent_authorized": True,
                "txr_agent_attested_by": user["id"],
                "txr_agent_attested_at": now,
                "updated_at": now,
            },
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not record the agent's Texas REALTORS® / NAR authorization attestation.")
    rows = response.json()
    if not isinstance(rows, list) or not rows:
        raise PermissionError("Your active brokerage membership could not be updated for this restricted form.")
    return now


async def _selected_representation_packet(user, data, draft):
    selected = representation_packet_selection.selection(data["documentPackage"])
    package = {"version": 1, "documents": [], "include_agent_iabs": selected["includeAgentIabs"]}
    notice = selected["informationNotice"]
    if notice is not None:
        notice_draft = _parse_txr_1506_draft({"formCode": TXR_1506_FORM_CODE,
            **notice, "clientNames": draft["client_names"],
            "signerPlan": "consumers_and_associate" if draft["agreement_data"]["signer_plan"] == "clients_and_associate" else "consumers_and_broker"})
        sources = await _get("hof_brokerage_form_sources?"
            f"id=eq.{urllib.parse.quote(notice_draft['form_source_id'])}&form_code=eq.{TXR_1506_FORM_CODE}"
            "&status=eq.approved&authorization_attested=is.true&select=id,source_revision&limit=1")
        if not sources or sources[0].get("id") != notice_draft["form_source_id"]:
            raise ValueError("Choose an available General Information notice from the library.")
        if notice.get("expectedSourceRevision") is not None and sources[0].get("source_revision") != notice["expectedSourceRevision"]:
            raise ValueError("The General Information source changed. Refresh its availability and select it again.")
        package["documents"].append({"form_code": TXR_1506_FORM_CODE,
            "form_source_id": notice_draft["form_source_id"], "source_revision": sources[0]["source_revision"],
            **notice_draft["agreement_data"], "signing_map_revision": TXR_SIGNING_MAP_REVISIONS[TXR_1506_FORM_CODE]})
    if selected["includeAgentIabs"]:
        expected = selected.get("expectedIabs") or {}
        iabs = await _agent_iabs_profile_record(user, expected_id=expected.get("documentId"), expected_updated_at=expected.get("updatedAt"))
        package.update(iabs_profile_document_id=iabs["id"], iabs_profile_updated_at=iabs["updated_at"])
    representation_packet_selection.stored(package)
    return package


async def _create_representation_draft(user, data, form_code, parser, *, _request_identity=None, _expected_source_revision=None, _strict_create_readback=False):
    draft = parser(data)
    request_identity = standalone_draft_request.request_id(_request_identity) if _request_identity is not None else (standalone_draft_request.request_id(data["requestId"])
                        if form_code in {TXR_1507_FORM_CODE, TXR_1501_FORM_CODE}
                        and "requestId" in data else None)
    if "documentPackage" in data:
        if not REPRESENTATION_PACKAGES_ENABLED:
            raise PermissionError("Representation packet selection is not available yet. Your saved documents are unchanged.")
        if form_code not in {TXR_1507_FORM_CODE, TXR_1501_FORM_CODE} or request_identity is None:
            raise ValueError("Reopen this representation packet before saving its document choices.")
        draft["agreement_data"]["document_package"] = await _selected_representation_packet(user, data, draft)
    source_fields = "id,brokerage_id,source_revision" + (",form_code,status,authorization_attested" if _strict_create_readback else "")
    sources = await _get(
        "hof_brokerage_form_sources?"
        f"id=eq.{urllib.parse.quote(draft['form_source_id'])}"
        f"&form_code=eq.{urllib.parse.quote(form_code)}&status=eq.approved"
        f"&authorization_attested=is.true&select={source_fields}&limit=1"
    )
    if not sources:
        raise ValueError(f"Choose an available {form_code} source from the HomeOfferFlow library.")
    if _strict_create_readback and (not isinstance(sources, list) or len(sources) != 1 or not isinstance(sources[0], dict)):
        raise ListingSaveUnconfirmed("The approved listing source could not be confirmed.")
    source = sources[0]
    if _strict_create_readback and (source.get("id") != draft["form_source_id"]
            or source.get("form_code") != form_code or source.get("status") != "approved"
            or source.get("authorization_attested") is not True):
        raise ValueError("Choose an available approved listing source from the library.")
    if _expected_source_revision is not None and source.get("source_revision") != _expected_source_revision:
        raise ValueError("The listing source changed. Refresh its availability before saving.")
    agreement_data = dict(draft["agreement_data"] or {})
    # A signature request is created later than the private draft. Keep the
    # precise field-map revision with the draft so a saved document cannot be
    # sent using a layout that has subsequently been recalibrated. This is
    # especially important for form pages where the printed-name and
    # signature lines are close together.
    agreement_data["signing_map_revision"] = TXR_SIGNING_MAP_REVISIONS.get(
        form_code, "source-specific-v1"
    )
    record = {
        # The existing non-null column retains the library source's host
        # organization for source audit only, not the agent's brokerage
        # identity or an agent-access requirement.
        "brokerage_id": source["brokerage_id"],
        "agent_user_id": user["id"],
        "form_source_id": source["id"],
        "form_code": form_code,
        "source_revision": source["source_revision"],
        "status": "draft",
        "client_names": draft["client_names"],
        "agreement_data": agreement_data,
    }
    record = standalone_draft_request.bind(record, request_identity)

    async def existing_request():
        rows = await _get(
            "hof_standalone_agreements?"
            f"id=eq.{urllib.parse.quote(record['id'])}"
            f"&agent_user_id=eq.{urllib.parse.quote(str(user['id']))}&select=*&limit=1"
        )
        if _strict_create_readback and (not isinstance(rows, list) or len(rows) > 1):
            raise ListingSaveUnconfirmed("The existing listing request could not be checked.")
        return standalone_draft_request.recover(rows[0], record) if rows else None

    if request_identity:
        existing = await existing_request()
        if existing is not None:
            return existing
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.post(
            f"{SUPABASE_URL}/rest/v1/hof_standalone_agreements",
            headers={**_headers(), "Prefer": "return=representation"},
            json=record,
        )
    if response.status_code == 409 and request_identity:
        # Concurrent identical creation can lose the INSERT race. Never upsert
        # or overwrite its draft/signing state; recover only the same owner/body.
        existing = await existing_request()
        if existing is not None:
            return existing
    if response.status_code not in {200, 201}:
        raise RuntimeError("Could not save the agreement draft.")
    rows = response.json()
    if not isinstance(rows, list) or not rows:
        raise RuntimeError("Agreement draft was not returned after saving.")
    if _strict_create_readback and (len(rows) != 1 or not isinstance(rows[0], dict)
            or any(rows[0].get(key) != value for key, value in record.items())):
        raise ListingSaveUnconfirmed("The saved listing could not be confirmed. Check the existing request before trying again.")
    return standalone_draft_request.recover(rows[0], record) if request_identity else rows[0]






async def _create_listing_agreement_draft(user, data, form_code, parser):
    try:
        record = await _create_representation_draft(user, data, form_code, parser)
    except (RuntimeError, httpx.RequestError, json.JSONDecodeError) as exc:
        raise ListingSaveUnconfirmed("The save could not be confirmed. Check your saved documents before trying again.") from exc
    parsed = parser(data)
    expected_answers = {**parsed["agreement_data"],
                        "signing_map_revision": TXR_SIGNING_MAP_REVISIONS[form_code]}
    if (not isinstance(record, dict) or record.get("agent_user_id") != user["id"]
            or record.get("form_code") != form_code
            or record.get("form_source_id") != parsed["form_source_id"]
            or record.get("client_names") != parsed["client_names"]
            or record.get("agreement_data") != expected_answers
            or not record.get("id") or record.get("status") != "draft"):
        raise ListingSaveUnconfirmed("The saved listing agreement could not be confirmed. Refresh your saved documents before trying again.")
    return record


async def _update_listing_agreement_draft(user, data, form_code, parser, source_label):
    parsed = parser(data)
    try:
        agreement_id = str(uuid.UUID(str(data.get("agreementId") or "")))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose a valid listing agreement draft.")
    expected = _agreement_text(data.get("updatedAt"), "Saved document version", 80)
    query = (f"id=eq.{urllib.parse.quote(agreement_id)}"
             f"&agent_user_id=eq.{urllib.parse.quote(user['id'])}"
             f"&form_code=eq.{form_code}&status=in.(draft,failed)&signwell_document_id=is.null")
    existing = await _get("hof_standalone_agreements?" + query + "&select=id,updated_at,agreement_data&limit=1")
    if not existing:
        raise PermissionError("That unsent listing agreement is unavailable. Sent or tracked documents cannot be changed.")
    saved_answers = existing[0].get("agreement_data")
    if not isinstance(saved_answers, dict):
        raise ListingSaveUnconfirmed("The saved document could not be confirmed. Refresh it before changing its details.")
    if saved_answers.get(signwell_delivery.JOURNAL_KEY):
        raise PermissionError("This document has a recorded signing attempt. Refresh your saved documents before changing it.")
    if str(existing[0].get("updated_at") or "") != expected:
        raise ValueError("This document changed in another window. Refresh it before saving your changes.")
    sources = await _get(
        "hof_brokerage_form_sources?"
        f"id=eq.{urllib.parse.quote(parsed['form_source_id'])}&form_code=eq.{form_code}"
        "&status=eq.approved&authorization_attested=is.true&select=id,brokerage_id,source_revision&limit=1"
    )
    if not sources:
        raise ValueError(f"Choose an available {source_label} agreement from the HomeOfferFlow library.")
    source = sources[0]
    record = {"brokerage_id": source["brokerage_id"], "form_source_id": source["id"],
              "source_revision": source["source_revision"], "status": "draft",
              "client_names": parsed["client_names"],
              "agreement_data": {**parsed["agreement_data"],
                                 "signing_map_revision": TXR_SIGNING_MAP_REVISIONS[form_code]},
              "updated_at": datetime.now(timezone.utc).isoformat()}
    if standalone_draft_request.FINGERPRINT in saved_answers:
        fingerprint = saved_answers[standalone_draft_request.FINGERPRINT]
        if not isinstance(fingerprint, str) or not re.fullmatch(r"[0-9a-f]{64}", fingerprint):
            raise ListingSaveUnconfirmed("The saved request identity could not be confirmed. Refresh before changing this document.")
        record["agreement_data"][standalone_draft_request.FINGERPRINT] = fingerprint
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.patch(
                f"{SUPABASE_URL}/rest/v1/hof_standalone_agreements?{query}"
                f"&updated_at=eq.{urllib.parse.quote(expected, safe='')}",
                headers={**_headers(), "Prefer": "return=representation"}, json=record)
    except httpx.RequestError as exc:
        raise ListingSaveUnconfirmed("The changes could not be confirmed. Refresh this document before trying again.") from exc
    if response.status_code >= 300:
        raise ListingSaveUnconfirmed("The changes could not be confirmed. Refresh this document before trying again.")
    try:
        rows = response.json()
    except json.JSONDecodeError as exc:
        raise ListingSaveUnconfirmed("The changes could not be confirmed. Refresh this document before trying again.") from exc
    try:
        version_confirmed = (isinstance(rows, list) and len(rows) == 1
            and datetime.fromisoformat(str(rows[0].get("updated_at") or "").replace("Z", "+00:00"))
            == datetime.fromisoformat(record["updated_at"]))
    except (TypeError, ValueError, AttributeError):
        version_confirmed = False
    if (not isinstance(rows, list) or len(rows) != 1 or not isinstance(rows[0], dict)
            or rows[0].get("id") != agreement_id or rows[0].get("agent_user_id") != user["id"]
            or rows[0].get("form_code") != form_code or not version_confirmed
            or any(rows[0].get(key) != value for key, value in record.items() if key != "updated_at")):
        raise ListingSaveUnconfirmed("The saved changes could not be confirmed. Refresh this document before trying again.")
    return rows[0]


def _native_listing_projection(user, row, agreement_id):
    """Owned legal answers only; never disclose provider journals or source assets."""
    if (not isinstance(row, dict) or row.get("id") != agreement_id
            or row.get("agent_user_id") != user["id"]
            or row.get("form_code") not in {TXR_1101_FORM_CODE, TXR_1102_FORM_CODE}):
        raise RuntimeError("The saved listing could not be confirmed.")
    try:
        source_id = standalone_draft_request.request_id(row.get("form_source_id"))
        version = row["updated_at"]
        if not isinstance(version, str) or len(version) > 128 or datetime.fromisoformat(version.replace("Z", "+00:00")).tzinfo is None:
            raise ValueError()
        if not isinstance(row.get("source_revision"), str) or not 1 <= len(row["source_revision"]) <= 100 or not row["source_revision"].strip():
            raise ValueError()
        if row.get("status") not in {"draft", "failed", "sent", "signed", "void"}:
            raise ValueError()
        if row.get("signwell_document_id") and (not isinstance(row["signwell_document_id"], str)
                or not re.fullmatch(r"[A-Za-z0-9_-]{1,180}", row["signwell_document_id"])):
            raise ValueError()
        if row["status"] in {"sent", "signed"} and not row.get("signwell_document_id"):
            raise ValueError()
        if row.get("signwell_status") is not None and (not isinstance(row["signwell_status"], str) or len(row["signwell_status"]) > 100):
            raise ValueError()
        parser = _txr1101_stored_answers if row["form_code"] == TXR_1101_FORM_CODE else _txr1102_stored_answers
        answers = parser(row.get("agreement_data"), row.get("client_names"))
        clients = answers.pop("client_names")
        answers.pop("_for_signing", None)
    except (KeyError, ValueError, TypeError, AttributeError) as exc:
        raise RuntimeError("The saved listing could not be confirmed.") from exc
    fingerprint = row.get("agreement_data", {}).get(standalone_draft_request.FINGERPRINT)
    if fingerprint is not None and (not isinstance(fingerprint, str) or not re.fullmatch(r"[0-9a-f]{64}", fingerprint)):
        raise RuntimeError("The saved listing could not be confirmed.")
    return {"id": agreement_id, "userId": user["id"], "formCode": row["form_code"],
            "sourceId": source_id, "sourceRevision": row["source_revision"],
            "clientNames": clients, "answers": answers, "version": version,
            "status": row["status"], "signingStatus": row.get("signwell_status"),
            "documentId": row.get("signwell_document_id") or None,
            "creationFingerprint": fingerprint,
            "canEdit": row["status"] in {"draft", "failed"} and not row.get("signwell_document_id")
                and not bool((row.get("agreement_data") or {}).get(signwell_delivery.JOURNAL_KEY))}


async def _owned_native_listing_draft(user, agreement_id):
    try:
        agreement_id = standalone_draft_request.request_id(agreement_id)
        owner_id = standalone_draft_request.request_id(user["id"])
    except (KeyError, ValueError, TypeError) as exc:
        raise ValueError("Choose a valid saved listing agreement.") from exc
    rows = await _get("hof_standalone_agreements?"
        f"id=eq.{urllib.parse.quote(agreement_id)}&agent_user_id=eq.{urllib.parse.quote(owner_id)}"
        "&form_code=in.(TXR-1101,TXR-1102)"
        "&select=id,agent_user_id,form_code,form_source_id,source_revision,client_names,agreement_data,status,"
        "signwell_status,signwell_document_id,updated_at&limit=1")
    if not isinstance(rows, list) or len(rows) > 1:
        raise RuntimeError("The saved listing could not be confirmed.")
    return _native_listing_projection(user, rows[0], agreement_id) if rows else None


async def _create_native_listing_draft(user, data):
    keys = {"action", "nativeListingDraftVersion", "formCode", "formSourceId", "expectedSourceRevision", "requestId", "clientNames", "agreementData"}
    if (not isinstance(data, dict) or set(data) != keys
            or type(data["nativeListingDraftVersion"]) is not int or data["nativeListingDraftVersion"] != 1
            or data["action"] != "create_native_listing_draft"
            or data["formCode"] not in {TXR_1101_FORM_CODE, TXR_1102_FORM_CODE}
            or not isinstance(data["expectedSourceRevision"], str)
            or not 1 <= len(data["expectedSourceRevision"]) <= 100 or not data["expectedSourceRevision"].strip()):
        raise ValueError("Refresh the listing interview before preparing this draft.")
    request_identity = standalone_draft_request.request_id(data["requestId"])
    standalone_draft_request.request_id(data["formSourceId"])
    parser = _parse_txr_1101_draft if data["formCode"] == TXR_1101_FORM_CODE else _parse_txr_1102_draft
    row = await _create_representation_draft(user, data, data["formCode"], parser,
        _request_identity=request_identity, _expected_source_revision=data["expectedSourceRevision"],
        _strict_create_readback=True)
    agreement_id = standalone_draft_request.agreement_id(user["id"], request_identity)
    return _native_listing_projection(user, row, agreement_id)


async def _create_txr_1101_draft(user, data):
    return await _create_listing_agreement_draft(user, data, TXR_1101_FORM_CODE, _parse_txr_1101_draft)


async def _update_txr_1101_draft(user, data):
    return await _update_listing_agreement_draft(user, data, TXR_1101_FORM_CODE, _parse_txr_1101_draft, "sale-listing")


async def _create_txr_1102_draft(user, data):
    return await _create_listing_agreement_draft(user, data, TXR_1102_FORM_CODE, _parse_txr_1102_draft)


async def _update_txr_1102_draft(user, data):
    return await _update_listing_agreement_draft(user, data, TXR_1102_FORM_CODE, _parse_txr_1102_draft, "lease-listing")


async def _create_txr_1507_draft(user, data):
    return await _create_representation_draft(user, data, TXR_1507_FORM_CODE, _parse_txr_1507_draft)


async def _create_txr_1501_draft(user, data):
    return await _create_representation_draft(user, data, TXR_1501_FORM_CODE, _parse_txr_1501_draft)


async def _create_txr_1508_draft(user, data):
    return await _create_representation_draft(user, data, TXR_1508_FORM_CODE, _parse_txr_1508_draft)


async def _create_txr_1506_draft(user, data):
    return await _create_representation_draft(user, data, TXR_1506_FORM_CODE, _parse_txr_1506_draft)


async def _create_txr_1905_draft(user, data):
    return await _create_representation_draft(user, data, TXR_1905_FORM_CODE, _parse_txr_1905_draft)


async def _create_trec_62_0_draft(user, data):
    return await _create_representation_draft(user, data, TREC_62_0_FORM_CODE, _parse_trec_62_0_draft)


async def _create_trec_38_8_draft(user, data):
    return await _create_representation_draft(user, data, TREC_38_8_FORM_CODE, _parse_trec_38_8_draft)


async def _create_trec_39_11_draft(user, data):
    return await _create_representation_draft(user, data, TREC_39_11_FORM_CODE, _parse_trec_39_11_draft)


async def _create_txr_1914_draft(user, data):
    return await _create_representation_draft(user, data, TXR_1914_FORM_CODE, _parse_txr_1914_draft)


async def _create_txr_1948_draft(user, data):
    return await _create_representation_draft(user, data, TXR_1948_FORM_CODE, _parse_txr_1948_draft)


async def _create_txr_1953_draft(user, data):
    return await _create_representation_draft(user, data, TXR_1953_FORM_CODE, _parse_txr_1953_draft)


async def _create_txr_1954_draft(user, data):
    return await _create_representation_draft(user, data, TXR_1954_FORM_CODE, _parse_txr_1954_draft)


async def _create_txr_1917_draft(user, data):
    return await _create_representation_draft(user, data, TXR_1917_FORM_CODE, _parse_txr_1917_draft)


async def _create_txr_1919_draft(user, data):
    return await _create_representation_draft(user, data, TXR_1919_FORM_CODE, _parse_txr_1919_draft)


async def _deliver_seller_review_email(email, review_url, verification_code, expires_at, property_address, *, questionnaire=False):
    if not RESEND_API_KEY:
        raise RuntimeError("Seller review email is not configured yet.")
    payload = {
        "from": BROKERAGE_INVITE_FROM_EMAIL,
        "to": [email],
        "subject": "Your HomeOfferFlow seller disclosure",
        # Keep delivery reporting aggregate-only. Recipient, property, review
        # URL, and verification code are never used as Resend tag values.
        "tags": [{"name": "email_type", "value": "seller_disclosure_review"}],
        "html": (
            ("<p>Your seller disclosure is ready. Answer the property questions from your own knowledge, then review the completed form.</p>" if questionnaire else "<p>Your real estate professional prepared a seller disclosure for your review.</p>")
            +
            f"<p><strong>Property:</strong> {html.escape(property_address)}</p>"
            f"<p>Open the private review page: <a href=\"{html.escape(review_url)}\">{html.escape(review_url)}</a></p>"
            f"<p>When prompted, enter this one-time verification code: <strong>{html.escape(verification_code)}</strong></p>"
            f"<p>This link expires {html.escape(expires_at)}. Do not forward the link or code.</p>"
            +
            ("<p>You can save your progress and return to this link. After review, signatures are completed separately through SignWell.</p>" if questionnaire else "<p>This private page lets you review the completed disclosure. It is not an electronic signature request.</p>")
        ),
    }
    if BROKERAGE_INVITE_REPLY_TO:
        payload["reply_to"] = BROKERAGE_INVITE_REPLY_TO
    async with httpx.AsyncClient(timeout=15) as client:
        response = await client.post(
            "https://api.resend.com/emails",
            headers={
                "Authorization": f"Bearer {RESEND_API_KEY}",
                "Content-Type": "application/json",
                # A transport retry must not send the same private link twice.
                "Idempotency-Key": "seller-disclosure-review-" + hashlib.sha256(
                    review_url.encode("utf-8")
                ).hexdigest(),
            },
            json=payload,
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not send the seller review email.")


async def _create_seller_disclosure_review_link(user, data):
    try:
        draft_id = str(uuid.UUID(str(data.get("draftId") or "")))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose a valid seller disclosure draft.")
    expected_version = data.get('expectedUpdatedAt')
    if 'expectedUpdatedAt' in data:
        _seller_disclosure_save_stamp(expected_version)
    version_filter = ('&updated_at=eq.' + urllib.parse.quote(expected_version, safe='')) if expected_version is not None else ''
    drafts = await _get(
        "hof_seller_disclosure_drafts?"
        f"id=eq.{urllib.parse.quote(draft_id)}"
        f"&agent_user_id=eq.{urllib.parse.quote(user['id'])}"
        "&status=eq.draft" + version_filter +
        "&select=id,brokerage_id,property_address,seller_names,review_content_revision&limit=1"
    )
    if not drafts:
        raise PermissionError("That private seller disclosure draft is unavailable.")
    brokerage_id = drafts[0].get("brokerage_id")
    from lib.seller_disclosure_explanations import RENDER_REVISION
    if not drafts[0].get("review_content_revision"):
        raise RuntimeError("Seller review is temporarily unavailable. Please try again shortly.")
    seller_names = [" ".join(str(name).strip().split()) for name in (drafts[0].get("seller_names") or data.get("sellerNames") or []) if str(name).strip()]
    if not seller_names:
        # Preserve the original one-seller API contract for existing clients.
        seller_names = [None]
    if len(seller_names) > 2:
        raise ValueError("A seller disclosure can have no more than two seller review recipients.")
    requested_reviews = data.get("sellerReviews")
    if requested_reviews is None:
        requested_reviews = [{"sellerEmail": data.get("sellerEmail"), "sellerName": seller_names[0], "sellerIndex": 1}]
    if not isinstance(requested_reviews, list) or not requested_reviews or len(requested_reviews) > 2:
        raise ValueError("Provide one review recipient per seller.")
    if seller_names != [None] and len(requested_reviews) != len(seller_names):
        raise ValueError("Provide one review recipient per listed seller.")
    normalized_reviews = []
    seen_indexes = set()
    seen_emails = set()
    for position, review in enumerate(requested_reviews, start=1):
        if not isinstance(review, dict):
            raise ValueError("Each seller review recipient must be an object.")
        email = seller_review_access.normalize_email(review.get("sellerEmail"))
        seller_index = review.get("sellerIndex") or position
        try:
            seller_index = int(seller_index)
        except (TypeError, ValueError):
            raise ValueError("Seller review recipient index must be 1 or 2.")
        if seller_index < 1 or seller_index > len(seller_names) or seller_index in seen_indexes:
            raise ValueError("Provide one unique review recipient per seller.")
        seller_name = " ".join(str(review.get("sellerName") or (seller_names[seller_index - 1] if seller_names != [None] else "")).strip().split()) or None
        if seller_names != [None] and not seller_review_access.seller_name_matches(seller_name, [seller_names[seller_index - 1]]):
            raise ValueError("Seller review recipient names must match the saved seller names.")
        if email in seen_emails:
            raise ValueError("Each seller review recipient must use a different email address.")
        seen_indexes.add(seller_index)
        seen_emails.add(email)
        normalized_reviews.append({"email": email, "seller_name": seller_name, "seller_index": seller_index})
    # A follow-up must create a fresh credential, but must never leave an
    # earlier incomplete credential usable.  The partial unique index applied
    # with this behavior also prevents two active links for the same seller if
    # a request is retried.  Completed attestations are intentionally left as
    # the durable review record.
    outstanding = await _get(
        "hof_seller_disclosure_review_links?"
        f"draft_id=eq.{urllib.parse.quote(draft_id)}"
        "&revoked_at=is.null&seller_attested_at=is.null"
        "&select=id,seller_index&limit=10"
    )
    requested_indexes = {review["seller_index"] for review in normalized_reviews}
    created = []
    async with httpx.AsyncClient(timeout=12) as client:
        for existing in outstanding:
            existing_index = existing.get("seller_index")
            is_legacy_single_seller_link = len(seller_names) == 1 and existing_index is None
            if existing_index not in requested_indexes and not is_legacy_single_seller_link:
                continue
            response = await client.patch(
                f"{SUPABASE_URL}/rest/v1/hof_seller_disclosure_review_links?"
                f"id=eq.{urllib.parse.quote(str(existing['id']))}"
                "&revoked_at=is.null&seller_attested_at=is.null",
                headers={**_headers(), "Prefer": "return=minimal"},
                json={"revoked_at": datetime.now(timezone.utc).isoformat()},
            )
            if response.status_code >= 300:
                raise RuntimeError("Could not retire the prior seller review request.")
        for review in normalized_reviews:
            issued = seller_review_access.issue_credentials()
            review_url = f"{PUBLIC_APP_ORIGIN}/seller-review.html?token={urllib.parse.quote(issued['token'], safe='')}"
            record = {
                "draft_id": draft_id,
                "brokerage_id": brokerage_id,
                "agent_user_id": user["id"],
                "seller_email": review["email"],
                "seller_name": review["seller_name"],
                "seller_index": review["seller_index"],
                "questionnaire_enabled": data.get("questionnaireEnabled") is True,
                "review_content_revision": drafts[0]["review_content_revision"],
                "review_render_revision": RENDER_REVISION,
                "token_hash": issued["token_hash"],
                "verification_code_hash": issued["verification_code_hash"],
                "expires_at": issued["expires_at"],
            }
            response = await client.post(
                f"{SUPABASE_URL}/rest/v1/hof_seller_disclosure_review_links",
                headers={**_headers(), "Prefer": "return=representation"},
                json=record,
            )
            if response.status_code not in {200, 201}:
                raise RuntimeError("Could not create the seller review request. Apply the seller review migration first.")
            rows = response.json()
            try:
                await _deliver_seller_review_email(
                    review["email"], review_url, issued["code"], issued["expires_at"], drafts[0]["property_address"],
                    questionnaire=data.get("questionnaireEnabled") is True
                )
            except Exception:
                if rows:
                    await client.patch(
                        f"{SUPABASE_URL}/rest/v1/hof_seller_disclosure_review_links?"
                        f"id=eq.{urllib.parse.quote(str(rows[0].get('id')))}",
                        headers=_headers(),
                        json={"revoked_at": datetime.now(timezone.utc).isoformat()},
                    )
                raise
            created.append({"id": rows[0].get("id") if rows else None, "sellerIndex": review["seller_index"], "expiresAt": issued["expires_at"]})
    return {"links": created, "id": created[0]["id"] if created else None, "expiresAt": created[0]["expiresAt"] if created else None, "workflowActivated": False}


async def _seller_review_pending(token):
    token_hash = seller_review_access.hash_secret(token)
    rows = await _get(
        "hof_seller_disclosure_review_links?"
        f"token_hash=eq.{urllib.parse.quote(token_hash)}"
        "&select=id,expires_at,revoked_at,verified_at&limit=1"
    )
    if not rows or rows[0].get("revoked_at") or not seller_review_access.is_active(rows[0].get("expires_at")):
        raise PermissionError("This seller review link is invalid or expired.")
    return rows[0]


async def _verify_seller_review(token, data):
    token_hash = seller_review_access.hash_secret(token)
    rows = await _get(
        "hof_seller_disclosure_review_links?"
        f"token_hash=eq.{urllib.parse.quote(token_hash)}"
        "&select=id,agent_user_id,seller_index,expires_at,revoked_at,verification_code_hash&limit=1"
    )
    if not rows or rows[0].get("revoked_at") or not seller_review_access.is_active(rows[0].get("expires_at")):
        raise PermissionError("This seller review link is invalid or expired.")
    row = rows[0]
    if not seller_review_access.code_matches(data.get("verificationCode"), token_hash, row.get("verification_code_hash")):
        raise PermissionError("The verification code is incorrect or expired.")
    session = seller_review_access.issue_session()
    now = datetime.now(timezone.utc).isoformat()
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.patch(
            f"{SUPABASE_URL}/rest/v1/hof_seller_disclosure_review_links?"
            f"id=eq.{urllib.parse.quote(str(row['id']))}",
            headers={**_headers(), "Prefer": "return=representation"},
            json={
                "verified_at": now,
                "session_token_hash": session["token_hash"],
                "session_expires_at": session["expires_at"],
                "updated_at": now,
            },
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not verify the seller review request.")
    await _record_offer_event(
        row.get("agent_user_id"),
        "seller_review_verified",
        "Seller disclosure review recipient verified.",
        {"sellerIndex": row.get("seller_index")},
    )
    return {"sessionToken": session["token"], "sessionExpiresAt": session["expires_at"], "workflowActivated": False}


async def _seller_review_context(session_token, *, allow_questionnaire=False):
    session_hash = seller_review_access.hash_secret(session_token)
    rows = await _get(
        "hof_seller_disclosure_review_links?"
        f"session_token_hash=eq.{urllib.parse.quote(session_hash)}"
        "&select=id,draft_id,brokerage_id,agent_user_id,seller_name,seller_index,seller_email,expires_at,session_expires_at,revoked_at,viewed_at,seller_attested_at,seller_attested_name,review_content_revision,review_render_revision,questionnaire_enabled&limit=1"
    )
    if not rows or rows[0].get("revoked_at") or not seller_review_access.is_active(rows[0].get("session_expires_at")):
        raise PermissionError("Your seller review session is invalid or expired.")
    link = rows[0]
    drafts = await _get(
        "hof_seller_disclosure_drafts?"
        f"id=eq.{urllib.parse.quote(str(link['draft_id']))}"
        f"&brokerage_id=eq.{urllib.parse.quote(str(link['brokerage_id']))}"
        "&status=eq.draft"
        "&select=id,agent_user_id,brokerage_id,property_address,seller_names,buyer_names,response_data,water_rights_data,signwell_document_id,"
        "disclosure_source_id,water_source_id,disclosure_source_revision,water_source_revision,review_content_revision"
        "&limit=1"
    )
    if not drafts:
        raise PermissionError("The seller disclosure draft is no longer available.")
    from lib.seller_disclosure_explanations import RENDER_REVISION
    questionnaire = allow_questionnaire and link.get("questionnaire_enabled") is True
    draft = drafts[0]
    if questionnaire:
        index = link.get("seller_index")
        names = draft.get("seller_names") or []
        if (link.get("agent_user_id") != draft.get("agent_user_id") or not isinstance(index, int)
                or not 1 <= index <= len(names) or draft.get("signwell_document_id")
                or signwell_delivery.JOURNAL_KEY in (draft.get("response_data") or {})
                or not seller_review_access.is_active(link.get("expires_at"))
                or not seller_review_access.seller_name_matches(link.get("seller_name"), [names[index - 1]])):
            raise PermissionError("This seller questionnaire is unavailable.")
    if not questionnaire and not seller_review_access.current_review(link, draft, RENDER_REVISION):
        raise PermissionError("This disclosure changed. Ask the agent for an updated review request.")
    if not link.get("viewed_at"):
        now = datetime.now(timezone.utc).isoformat()
        async with httpx.AsyncClient(timeout=12) as client:
            await client.patch(
                f"{SUPABASE_URL}/rest/v1/hof_seller_disclosure_review_links?"
                f"id=eq.{urllib.parse.quote(str(link['id']))}",
                headers=_headers(), json={"viewed_at": now, "updated_at": now}
            )
        await _record_offer_event(
            link.get("agent_user_id"),
            "seller_review_viewed",
            "Seller disclosure review opened.",
            {"sellerIndex": link.get("seller_index")},
        )
    return link, drafts[0]


async def _seller_review_payload(session_token):
    link, draft = await _seller_review_context(session_token, allow_questionnaire=True)
    return {
        "id": link["id"],
        "propertyAddress": draft.get("property_address"),
        "sellerNames": draft.get("seller_names") or [],
        "sellerName": link.get("seller_name"),
        "sellerIndex": link.get("seller_index"),
        "buyerNames": draft.get("buyer_names") or [],
        "expiresAt": link.get("session_expires_at"),
        "sellerAttested": bool(link.get("seller_attested_at")),
        "questionnaireEnabled": link.get("questionnaire_enabled") is True,
        "reviewContentRevision": draft.get("review_content_revision"),
        "responseData": {k: v for k, v in (draft.get("response_data") or {}).items() if not k.startswith('_')} if link.get("questionnaire_enabled") else {},
        "waterRightsData": draft.get("water_rights_data") or {} if link.get("questionnaire_enabled") else {},
        "hasWaterRights": bool(draft.get("water_source_id")),
        "canSignSeparately": not bool(draft.get("buyer_names")),
        "workflowActivated": False,
    }


async def _seller_reviews_complete_for_draft(draft, *, review_links=None):
    """Revalidate durable per-seller evidence, never trust a cached boolean."""
    from lib.seller_disclosure_explanations import RENDER_REVISION
    seller_names = draft.get("seller_names") or []
    if not seller_names or not draft.get("review_content_revision"):
        return False
    links = review_links
    if links is None:
        links = await _get(
            "hof_seller_disclosure_review_links?"
            f"draft_id=eq.{urllib.parse.quote(str(draft['id']))}"
            f"&brokerage_id=eq.{urllib.parse.quote(str(draft['brokerage_id']))}"
            f"&agent_user_id=eq.{urllib.parse.quote(str(draft['agent_user_id']))}"
            f"&review_content_revision=eq.{urllib.parse.quote(str(draft['review_content_revision']))}"
            "&revoked_at=is.null&select=seller_name,seller_index,seller_attested_at,seller_attested_name,review_content_revision,review_render_revision,revoked_at"
        )
    for index, expected_name in enumerate(seller_names, start=1):
        if not any(
            link for link in links
            if seller_review_access.seller_review_attested(link, draft, RENDER_REVISION, index, expected_name)
        ):
            return False
    return True


async def _refresh_seller_review_attestation(draft_id, brokerage_id):
    """Cache review only for the version read; the database rechecks evidence."""
    from lib.seller_disclosure_explanations import RENDER_REVISION
    drafts = await _get(
        "hof_seller_disclosure_drafts?"
        f"id=eq.{urllib.parse.quote(str(draft_id))}"
        f"&brokerage_id=eq.{urllib.parse.quote(str(brokerage_id))}"
        "&status=eq.draft&select=id,brokerage_id,agent_user_id,seller_names,seller_review_attested,seller_review_render_revision,review_content_revision&limit=1"
    )
    if not drafts:
        return False
    draft = drafts[0]
    complete = await _seller_reviews_complete_for_draft(draft)
    if complete and (not draft.get("seller_review_attested") or draft.get("seller_review_render_revision") != RENDER_REVISION):
        now = datetime.now(timezone.utc).isoformat()
        attested_by = draft.get("agent_user_id")
        if not attested_by:
            return False
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.patch(
                f"{SUPABASE_URL}/rest/v1/hof_seller_disclosure_drafts?"
                f"id=eq.{urllib.parse.quote(str(draft_id))}&brokerage_id=eq.{urllib.parse.quote(str(brokerage_id))}"
                f"&status=eq.draft&review_content_revision=eq.{urllib.parse.quote(str(draft['review_content_revision']))}",
                headers={**_headers(), "Prefer": "return=representation"},
                json={"seller_review_attested": True, "seller_review_attested_at": now, "seller_review_attested_by": attested_by,
                      "seller_review_render_revision": RENDER_REVISION, "updated_at": now},
            )
        if response.status_code >= 300:
            raise RuntimeError("Could not update the seller disclosure review status.")
        rows = response.json()
        return bool(isinstance(rows, list) and len(rows) == 1 and rows[0].get("id") == draft_id)
    return complete


async def _save_seller_questionnaire(session_token, data, *, attest=False):
    """One verified seller can change answers only, never parties or sources."""
    from lib.seller_questionnaire import parse_answers
    from lib.seller_disclosure_explanations import RENDER_REVISION
    link, draft = await _seller_review_context(session_token, allow_questionnaire=True)
    if link.get("questionnaire_enabled") is not True:
        raise PermissionError("This link is for review only. Ask for a seller questionnaire.")
    values = data
    if attest:
        # Validate the saved content being approved, not substitute answers
        # supplied in the confirmation request.
        values = {**data, "responseData": {k:v for k,v in (draft.get("response_data") or {}).items() if not k.startswith('_')},
                  "waterRightsData": draft.get("water_rights_data") or {}}
    revision, answers, water = parse_answers(values, has_water=bool(draft.get("water_source_id")), require_complete=attest)
    if attest and (data.get("confirmed") is not True or not seller_review_access.seller_name_matches(
            data.get("sellerName"), [link.get("seller_name")])):
        raise ValueError("Enter your name and confirm that you reviewed every page.")
    async with httpx.AsyncClient(timeout=15) as client:
        response = await client.post(
            f"{SUPABASE_URL}/rest/v1/rpc/hof_save_seller_questionnaire", headers=_headers(),
            json={"p_session_hash": seller_review_access.hash_secret(session_token),
                  "p_expected_revision": revision, "p_action": "review" if attest else "save",
                  "p_answers": answers, "p_water_answers": water, "p_render_revision": RENDER_REVISION})
    if response.status_code >= 300:
        if response.status_code in {400, 403, 409}:
            raise ValueError("The disclosure changed or this session expired. Reload the latest answers before continuing.")
        raise RuntimeError("We could not save your disclosure. Please try again.")
    result = response.json()
    if not isinstance(result, dict) or not result.get("reviewContentRevision"):
        raise RuntimeError("Your save could not be confirmed. Reload before continuing.")
    if attest:
        result["allSellersAttested"] = await _refresh_seller_review_attestation(draft["id"], link["brokerage_id"])
    return {**result, "ok": True, "workflowActivated": False}


async def _send_seller_questionnaire_for_signature(session_token):
    """A questionnaire recipient cannot choose owners, files or other signers."""
    link, draft = await _seller_review_context(session_token, allow_questionnaire=True)
    if not link.get("questionnaire_enabled") or draft.get("buyer_names"):
        raise PermissionError("Your agent will send this disclosure with the signing packet.")
    if not await _seller_reviews_complete_for_draft(draft):
        raise PermissionError("Each seller must confirm the latest completed disclosure before signing.")
    links = await _get(
        "hof_seller_disclosure_review_links?"
        f"draft_id=eq.{urllib.parse.quote(str(draft['id']))}"
        f"&agent_user_id=eq.{urllib.parse.quote(str(draft['agent_user_id']))}"
        "&questionnaire_enabled=is.true&revoked_at=is.null"
        "&select=seller_index,seller_name,seller_email&order=seller_index.asc&limit=3")
    names = draft.get("seller_names") or []
    if len(links) != len(names) or any(
        row.get("seller_index") != i or not seller_review_access.seller_name_matches(row.get("seller_name"), [name])
        for i, (row, name) in enumerate(zip(links, names), 1)):
        raise PermissionError("The seller recipients changed. Ask your agent to check the questionnaire invitations.")
    result = await _send_seller_disclosure_for_signature({"id": draft['agent_user_id']}, {
        "draftId": draft['id'], "signerEmails": [seller_review_access.normalize_email(r.get('seller_email')) for r in links]})
    # Never disclose other recipients' bearer signing links to this visitor.
    return {"ok": True, "message": result['message'], "sent": True}


async def _attest_seller_review(session_token, data):
    link, draft = await _seller_review_context(session_token, allow_questionnaire=True)
    if link.get("questionnaire_enabled"):
        return await _save_seller_questionnaire(session_token, data, attest=True)
    if link.get("seller_attested_at"):
        return {"ok": True, "alreadyAttested": True, "workflowActivated": False}
    seller_name = " ".join(str(data.get("sellerName") or "").strip().split())
    expected_seller_names = [link.get("seller_name")] if link.get("seller_name") else (draft.get("seller_names") or [])
    if link.get("seller_name") is None and len(expected_seller_names) != 1:
        raise PermissionError("This review link is not assigned to a specific seller. Ask the agent to resend the seller review request.")
    if not seller_review_access.seller_name_matches(seller_name, expected_seller_names):
        raise PermissionError("Enter the name of one of the listed sellers exactly as it appears on the disclosure.")
    now = datetime.now(timezone.utc).isoformat()
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.patch(
            f"{SUPABASE_URL}/rest/v1/hof_seller_disclosure_review_links?"
            f"id=eq.{urllib.parse.quote(str(link['id']))}&seller_attested_at=is.null&revoked_at=is.null"
            f"&review_content_revision=eq.{urllib.parse.quote(str(link['review_content_revision']))}",
            headers={**_headers(), "Prefer": "return=representation"},
            json={"seller_attested_at": now, "seller_attested_name": seller_name, "updated_at": now},
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not record the seller review attestation.")
    rows = response.json()
    if not isinstance(rows, list) or len(rows) != 1 or rows[0].get("id") != link["id"]:
        raise PermissionError("This review request changed. Refresh the page before continuing.")
    all_sellers_attested = await _refresh_seller_review_attestation(link["draft_id"], link["brokerage_id"])
    await _record_offer_event(
        link.get("agent_user_id"),
        "seller_review_attested",
        "Seller disclosure review attested.",
        {"sellerIndex": link.get("seller_index"), "allSellersAttested": all_sellers_attested},
    )
    return {"ok": True, "attestedAt": now, "attestedName": seller_name, "allSellersAttested": all_sellers_attested, "workflowActivated": False}


async def _render_seller_disclosure_draft_preview(user, draft_id, review_context=None, *, fingerprint_context=None, layout_context=None, expected_review_revision=None):
    """Render an agent-owned or email-verified seller draft as an unsigned preview."""
    try:
        draft_uuid = str(uuid.UUID(str(draft_id)))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose a valid private seller disclosure draft.")
    if review_context:
        brokerage_id = str(review_context["brokerage_id"])
        draft_query = (
            "hof_seller_disclosure_drafts?"
            f"id=eq.{urllib.parse.quote(draft_uuid)}"
            f"&brokerage_id=eq.{urllib.parse.quote(brokerage_id)}"
            "&status=eq.draft"
        )
    else:
        draft_query = (
            "hof_seller_disclosure_drafts?"
            f"id=eq.{urllib.parse.quote(draft_uuid)}"
            f"&agent_user_id=eq.{urllib.parse.quote(user['id'])}"
            "&status=eq.draft"
        )
    drafts = await _get(
        draft_query +
        "&select=id,brokerage_id,property_address,response_data,water_rights_data,"
        "disclosure_source_id,water_source_id,disclosure_source_revision,water_source_revision,seller_names,buyer_names,review_content_revision"
        "&limit=1"
    )
    if not drafts:
        raise PermissionError("That private seller disclosure draft is unavailable.")
    draft = drafts[0]
    brokerage_id = draft.get("brokerage_id")
    from lib.seller_disclosure_explanations import RENDER_REVISION
    if (review_context and not review_context.get("questionnaire_enabled") and not seller_review_access.current_review(review_context, draft, RENDER_REVISION)) or (
        expected_review_revision is not None and draft.get("review_content_revision") != expected_review_revision
    ):
        raise PermissionError("This disclosure changed. Review the updated answers before continuing.")

    async def _approved_source(source_id, form_code, expected_revision):
        if not source_id:
            return None
        rows = await _get(
            "hof_brokerage_form_sources?"
            f"id=eq.{urllib.parse.quote(str(source_id))}"
            f"&form_code=eq.{urllib.parse.quote(form_code)}"
            "&status=eq.approved&authorization_attested=is.true"
            "&select=id,source_revision,storage_bucket,storage_path&limit=1"
        )
        if not rows:
            raise ValueError(f"The approved {form_code} source is no longer available.")
        source = rows[0]
        if source.get("source_revision") != expected_revision:
            raise ValueError(f"The {form_code} draft source revision no longer matches the approved source.")
        return source

    async def _source_bytes(source):
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.get(
                f"{SUPABASE_URL}/storage/v1/object/"
                f"{urllib.parse.quote(str(source['storage_bucket']), safe='')}/"
                f"{urllib.parse.quote(str(source['storage_path']), safe='/')}",
                headers=_headers(),
            )
        if response.status_code != 200 or not response.content.startswith(b"%PDF"):
            raise RuntimeError("The approved seller-disclosure source could not be loaded.")
        if fingerprint_context is not None:
            fingerprint_context[str(source["id"])] = hashlib.sha256(response.content).hexdigest()
        return response.content

    disclosure_source = await _approved_source(
        draft.get("disclosure_source_id"), TREC_55_1_FORM_CODE,
        draft.get("disclosure_source_revision"),
    )
    if not disclosure_source:
        raise ValueError("The seller disclosure source is missing.")
    water_source = await _approved_source(
        draft.get("water_source_id"), TREC_61_0_FORM_CODE,
        draft.get("water_source_revision"),
    )

    from lib.trec_seller_disclosure import render_unsigned_preview
    from lib.seller_disclosure_explanations import append_explanations, RENDER_REVISION

    explanations = []
    if fingerprint_context is not None:
        fingerprint_context["render_revision"] = RENDER_REVISION
    response_values = dict(draft.get("response_data") or {})
    response_values.pop(signwell_delivery.JOURNAL_KEY, None)
    response_values["propertyAddress"] = draft.get("property_address") or ""
    preview = render_unsigned_preview(
        await _source_bytes(disclosure_source),
        TREC_55_1_FORM_CODE,
        response_values,
        qa_mode=True,
        continuation_sink=explanations,
    )
    if water_source:
        water_values = dict(draft.get("water_rights_data") or {})
        water_values["propertyAddress"] = draft.get("property_address") or ""
        water_preview = render_unsigned_preview(
            await _source_bytes(water_source),
            TREC_61_0_FORM_CODE,
            water_values,
            qa_mode=True,
            continuation_sink=explanations,
        )
        writer = PdfWriter()
        for payload in (preview, water_preview):
            reader = PdfReader(BytesIO(payload))
            for page in reader.pages:
                writer.add_page(page)
        merged = BytesIO()
        writer.write(merged)
        preview = merged.getvalue()
    preview, continuation_pages = append_explanations(
        preview, explanations, property_address=str(draft.get("property_address") or ""),
        parties={"seller_names": draft.get("seller_names") or [], "buyer_names": draft.get("buyer_names") or []},
    )
    if layout_context is not None:
        layout_context["continuation_pages"] = continuation_pages
    return preview


def _preview_purchase_disclosure_execution(user, data):
    """Owner-only preview, reconstructed server-side; never sends or saves."""
    if set(data) != {'action','offerId','draftId'}:
        raise ValueError('Choose the saved offer and seller disclosure only.')
    from lib.purchase_disclosure_store import PurchaseDisclosureStore
    plan = PurchaseDisclosureStore(supabase_url=SUPABASE_URL, service_key=SUPABASE_SERVICE_ROLE_KEY).prepare(
        user_id=user['id'], offer_id=data.get('offerId'), draft_id=data.get('draftId'))
    return {'ok': True, 'previewOnly': True, 'signatureRequestCreated': False,
        'pdfBase64': base64.b64encode(plan.pdf).decode('ascii'),
        'disclosureId': plan.binding['id'], 'reviewRevision': plan.binding['revision'],
        'contentFingerprint': plan.content_fingerprint,
        'recipients': [{'name': row['name'], 'email': row['email'],
            'role': 'Buyer' if int(row['id']) < 3 else 'Seller'} for row in plan.recipients]}


def _seller_disclosure_signing_recipients(draft, signer_emails):
    """Build SignWell recipients in the exact order used by the PDF widgets."""
    seller_names = draft.get("seller_names") or []
    buyer_names = draft.get("buyer_names") or []
    parties = [("Seller", name) for name in seller_names] + [("Buyer", name) for name in buyer_names]
    if not isinstance(signer_emails, list):
        signer_emails = []
    emails = [str(value or "").strip() for value in signer_emails]
    if len(emails) != len(parties) or any(not _valid_email(email) for email in emails):
        raise ValueError("Provide one valid signing email for each named Seller and Buyer.")
    if len({email.casefold() for email in emails}) != len(emails):
        raise ValueError("Each signer must use a different signing email.")
    return [
        {"id": str(index), "name": str(name).strip(), "email": email}
        for index, ((_role, name), email) in enumerate(zip(parties, emails), start=1)
    ]


async def _prepare_owned_seller_disclosure_signing(user, draft_id, signer_emails, *,
                                                     package_sellers=None, package_property_address=None):
    """Reconstruct the same reviewed disclosure plan for signing or composition."""
    draft_id = str(draft_id or "").strip()
    try:
        draft_uuid = str(uuid.UUID(draft_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose a valid seller disclosure draft.")
    drafts = await _get(
        "hof_seller_disclosure_drafts?"
        f"id=eq.{urllib.parse.quote(draft_uuid)}"
        f"&agent_user_id=eq.{urllib.parse.quote(user['id'])}"
        "&status=eq.draft"
        "&seller_review_attested=is.true"
        "&select=id,status,brokerage_id,agent_user_id,property_address,seller_names,buyer_names,water_source_id,disclosure_source_revision,water_source_revision,disclosure_source_id,response_data,water_rights_data,signwell_document_id,signwell_status,updated_at,sent_at,review_content_revision,seller_review_render_revision"
        "&limit=1"
    )
    if not isinstance(drafts, list) or len(drafts) != 1 or not isinstance(drafts[0], dict):
        raise PermissionError("That seller disclosure is unavailable, has already been sent, or still needs seller review.")
    draft = drafts[0]
    if (draft.get("id") != draft_uuid
            or draft.get("agent_user_id") != user["id"]):
        raise PermissionError("That seller disclosure is unavailable.")
    if package_sellers is not None:
        from lib.seller_disclosure_package import validate_package_draft
        validate_package_draft(draft, package_sellers, package_property_address)
    if draft.get("signwell_document_id") and not _tracked_signature_journal(draft, "response_data"):
        raise PermissionError("This signature request already exists. Refresh its status before sending again.")
    from lib.seller_disclosure_explanations import RENDER_REVISION
    if draft.get("seller_review_render_revision") != RENDER_REVISION or not await _seller_reviews_complete_for_draft(draft):
        raise PermissionError("Every seller must review the current disclosure before signing.")
    recipients = _seller_disclosure_signing_recipients(draft, signer_emails)
    render_context, layout_context = {}, {}
    rendered = await _render_seller_disclosure_draft_preview(
        user, draft_uuid, fingerprint_context=render_context, layout_context=layout_context,
        expected_review_revision=draft["review_content_revision"])
    from lib.trec_seller_disclosure import build_signwell_fields
    from lib.seller_disclosure_explanations import continuation_fields

    signing_data = {"seller_names": draft.get("seller_names") or [], "buyer_names": draft.get("buyer_names") or []}
    # One merged PDF requires one field array, including the water form and
    # any overflow pages. A second field array would refer to a nonexistent
    # second file rather than the water pages of this file.
    fields = build_signwell_fields(TREC_55_1_FORM_CODE, signing_data)[0]
    if draft.get("water_source_id"):
        fields.extend(build_signwell_fields(TREC_61_0_FORM_CODE, signing_data, page_offset=4)[0])
    fields.extend(continuation_fields(signing_data, layout_context.get("continuation_pages", [])))
    return {"draft": draft, "recipients": recipients, "pdf_bytes": rendered,
            "fields": fields, "signing_data": signing_data,
            "render_context": render_context, "layout_context": layout_context}


async def _prepare_owned_seller_disclosure_package_document(user, draft_id, client_names,
                                                            client_emails, property_address=None):
    """Prepare a seller-only component; never create, send or reserve a request."""
    if not isinstance(client_names, list) or not 1 <= len(client_names) <= 2:
        raise ValueError("Please provide one or two seller names.")
    plan = await _prepare_owned_seller_disclosure_signing(
        user, draft_id, client_emails, package_sellers=client_names,
        package_property_address=property_address)
    from lib.seller_disclosure_package import content_fingerprint, document_codes
    draft = plan["draft"]
    return {
        **plan, "form_code": TREC_55_1_FORM_CODE,
        "document_codes": document_codes(draft),
        "content_fingerprint": content_fingerprint(draft, plan["render_context"], plan["fields"]),
        "source_reference": {"kind": "seller_disclosure", "id": draft["id"],
                             "updated_at": draft["updated_at"],
                             "review_content_revision": draft["review_content_revision"],
                             "review_render_revision": draft["seller_review_render_revision"]},
    }


def _seller_disclosure_signing_request(user, plan):
    """One unchanged payload/context for initial delivery and same-ID recovery."""
    draft = plan["draft"]
    draft_uuid = draft["id"]
    recipients, rendered, fields = plan["recipients"], plan["pdf_bytes"], plan["fields"]
    signing_data, render_context = plan["signing_data"], plan["render_context"]
    payload = {
        "test_mode": SIGNWELL_TEST_MODE,
        # Keep this private until SignWell confirms it retained the exact
        # disclosure fields and signer assignments requested below.
        "draft": True,
        "reminders": True,
        "apply_signing_order": False,
        "embedded_signing": False,
        "with_signature_page": False,
        "custom_requester_name": "HomeOfferFlow",
        "name": f"HomeOfferFlow Seller Disclosure — {draft_uuid[:8]}",
        "subject": "HomeOfferFlow seller disclosure for signature",
        "message": (
            "Please review and sign this completed HomeOfferFlow seller disclosure package. "
            "HomeOfferFlow provides document completion and signing workflows, not legal advice. "
            "Please confirm any questions with your authorized real-estate professional before signing."
        ),
        "recipients": recipients,
        "files": [{"name": "HomeOfferFlow_Seller_Disclosure.pdf", "file_base64": base64.b64encode(rendered).decode("ascii")}],
        "fields": [fields],
        "metadata": {
            "source": "HomeOfferFlow",
            "seller_disclosure_draft_id": draft_uuid,
            "form_code": TREC_55_1_FORM_CODE,
            "water_disclosure_included": str(bool(draft.get("water_source_id"))).lower(),
            "disclosure_source_revision": str(draft.get("disclosure_source_revision") or "")[:80],
            "water_source_revision": str(draft.get("water_source_revision") or "")[:80],
            "test_mode": str(SIGNWELL_TEST_MODE).lower(),
        },
    }
    response_data = {key: value for key, value in (draft.get("response_data") or {}).items()
                     if key != signwell_delivery.JOURNAL_KEY}
    context = {"owner_id": user["id"], "draft_id": draft_uuid,
         "property_address": draft.get("property_address"), "signing_data": signing_data,
         "disclosure_source_id": draft.get("disclosure_source_id"),
         "disclosure_source_revision": draft.get("disclosure_source_revision"),
         "water_source_id": draft.get("water_source_id"), "water_source_revision": draft.get("water_source_revision"),
         "response_data": response_data, "water_rights_data": draft.get("water_rights_data"),
         "render_context": render_context}
    return payload, context


async def _verify_owned_disclosure_recovery(user, plan):
    """Read only: verify original provider draft, structured contents and cooldown."""
    if not TXR_SIGNING_ENABLED or not SIGNWELL_ENABLED or not SIGNWELL_API_KEY:
        raise PermissionError("Disclosure signing is unavailable.")
    draft = plan["draft"]
    journal = _tracked_signature_journal(draft, "response_data")
    document_id = draft["signwell_document_id"]
    payload, context = _seller_disclosure_signing_request(user, plan)
    fingerprint = signwell_delivery.request_fingerprint(payload, context)
    signwell_delivery.verify_tracked_request(document_id, journal, fingerprint)
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.get(
            "https://www.signwell.com/api/v1/documents/" + urllib.parse.quote(document_id, safe=""),
            headers={"X-Api-Key": SIGNWELL_API_KEY}, follow_redirects=False)
    if response.status_code != 200:
        raise signwell_delivery.DeliveryPending("The existing signing request could not be checked.")
    document = signwell_delivery.verify_document_identity(response.json(), document_id, fingerprint)
    if signwell_delivery.document_state(document) != "draft":
        raise PermissionError("The signing request changed. Refresh its existing status.")
    if not _tracked_signwell_fields_match(document, payload, strict_required=True):
        raise signwell_delivery.DeliveryMismatch("The existing signing fields or contacts changed.")
    signwell_delivery.verify_retry_cooldown(journal)
    # The provider read cannot authorize delivery from a changed local snapshot.
    columns = ",".join(sorted(draft))
    rows = await _get("hof_seller_disclosure_drafts?id=eq." + urllib.parse.quote(draft["id"], safe="")
        + "&agent_user_id=eq." + urllib.parse.quote(user["id"], safe="")
        + "&select=" + columns + "&limit=2")
    if rows != [draft]:
        raise PermissionError("The saved signing request changed during review.")


async def _send_seller_disclosure_for_signature(user, data, *, _prepared_plan=None, _recovery=False):
    """Send one reviewed, agent-owned seller disclosure package through SignWell."""
    if not TXR_SIGNING_ENABLED:
        raise PermissionError("Texas form signing is not configured for this environment.")
    if not SIGNWELL_ENABLED or not SIGNWELL_API_KEY:
        raise RuntimeError("SignWell signing is not configured for this environment.")
    plan = _prepared_plan if _prepared_plan is not None else await _prepare_owned_seller_disclosure_signing(
        user, data.get("draftId"), data.get("signerEmails"))
    payload, context = _seller_disclosure_signing_request(user, plan)
    draft = plan["draft"]
    response_data = context["response_data"]
    recipients = plan["recipients"]
    delivery = await _deliver_tracked_signwell_request(
        user, "hof_seller_disclosure_drafts", draft, "response_data", response_data, payload, context, strict_required=_recovery,
    )
    document_id = delivery["document_id"]
    result = delivery["document"]
    return {
        "ok": True,
        "message": delivery["message"],
        "recovered": delivery["recovered"],
        "documentId": document_id,
        "status": result.get("status") or "sent",
        "testMode": SIGNWELL_TEST_MODE,
        "recipientCount": len(recipients),
        "signingUrls": _signwell_signing_urls(result),
    }


async def _render_representation_draft_preview(user, agreement_id, *, for_signing=False, fingerprint_context=None):
    """Render an agent's own approved-source representation draft privately.

    This endpoint intentionally stops at a PDF preview. It does not mutate the
    agreement, create a SignWell document, or expose the private source URL.
    Every request revalidates the signed-in agent's draft ownership and the
    active library source revision.
    """
    try:
        agreement_uuid = str(uuid.UUID(str(agreement_id)))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose a valid private agreement draft.")
    agreements = await _get(
        "hof_standalone_agreements?"
        f"id=eq.{urllib.parse.quote(agreement_uuid)}"
        f"&agent_user_id=eq.{urllib.parse.quote(user['id'])}"
        "&status=in.(draft,failed)"
        "&select=id,brokerage_id,form_code,form_source_id,source_revision,client_names,agreement_data,status,signwell_document_id&limit=1"
    )
    if not agreements:
        raise PermissionError("That private agreement draft is unavailable.")
    agreement = agreements[0]
    return await _render_owned_representation_agreement(
        user, agreement, for_signing=for_signing, fingerprint_context=fingerprint_context,
    )


async def _owned_representation_source(user, agreement_id):
    """Owned answers for native recovery; never expose sources or provider journals."""
    try:
        owner = str(uuid.UUID(str(user.get("id") or "")))
        agreement_id = str(uuid.UUID(str(agreement_id)))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose a valid saved representation agreement.") from None
    rows = await _get(
        "hof_standalone_agreements?"
        f"id=eq.{urllib.parse.quote(agreement_id)}&agent_user_id=eq.{urllib.parse.quote(owner)}"
        "&form_code=in.(TXR-1507,TXR-1501)"
        "&select=id,agent_user_id,form_code,form_source_id,source_revision,client_names,agreement_data,status,signwell_status,signwell_document_id,created_at,updated_at&limit=1"
    )
    if not isinstance(rows, list):
        raise RuntimeError("Saved representation agreement is unavailable.")
    if not rows:
        return None
    row = rows[0]
    if (not isinstance(row, dict) or row.get("id") != agreement_id
            or row.get("agent_user_id") != owner or row.get("form_code") not in {TXR_1507_FORM_CODE, TXR_1501_FORM_CODE}):
        raise RuntimeError("Saved representation agreement is unavailable.")
    # Answers are explicitly allowlisted; signed artifacts, URLs, storage paths,
    # private source metadata and delivery journals remain server-only.
    keys = {"market_area", "term_start", "term_end", "service_level", "showing_fee",
            "intermediary", "signer_plan", "purchase_percentage", "purchase_flat_fee",
            "lease_one_month_percentage", "lease_total_rents_percentage", "lease_flat_fee",
            "client_address", "client_city_state_zip", "client_phone", "client_email",
            "retainer_amount", "retainer_treatment", "protection_days", "payment_county",
            "signing_map_revision", standalone_draft_request.FINGERPRINT}
    answers = row.get("agreement_data")
    if not isinstance(answers, dict):
        raise RuntimeError("Saved representation agreement is unavailable.")
    safe = {key: row.get(key) for key in ("id", "agent_user_id", "form_code", "form_source_id",
            "source_revision", "client_names", "status", "signwell_status", "signwell_document_id",
            "created_at", "updated_at")}
    if (any(value is not None and not isinstance(value, str)
            for key, value in safe.items() if key != "client_names")
            or not isinstance(safe["client_names"], list)
            or not 1 <= len(safe["client_names"]) <= 2
            or any(not isinstance(name, str) for name in safe["client_names"])):
        raise RuntimeError("Saved representation agreement is unavailable.")
    if safe["signwell_document_id"] and not re.fullmatch(r"[A-Za-z0-9_-]{1,180}", safe["signwell_document_id"]):
        raise RuntimeError("Saved representation agreement is unavailable.")
    safe["agreement_data"] = {key: value for key, value in answers.items()
                              if key in keys and isinstance(value, (str, int, float, bool, type(None)))}
    if "document_package" in answers:
        try:
            package = representation_packet_selection.stored(answers["document_package"])
            expected_plan = "consumers_and_associate" if answers.get("signer_plan") == "clients_and_associate" else "consumers_and_broker"
            if any(item["signer_plan"] != expected_plan for item in package["documents"]):
                raise ValueError("Packet signer mismatch.")
            safe["agreement_data"]["document_package"] = json.loads(json.dumps(package, allow_nan=False))
        except (ValueError, TypeError, KeyError):
            raise RuntimeError("Saved representation agreement is unavailable.") from None
    return safe


async def _standalone_agreement_page(user, offset=0, search=None):
    try:
        owner = str(uuid.UUID(str(user.get("id") or "")))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Sign in again to view your saved documents.") from None
    if (isinstance(offset, bool) or not isinstance(offset, (str, int))
            or not re.fullmatch(r"[0-9]{1,7}", str(offset))
            or not 0 <= int(offset) <= 1000000):
        raise ValueError("Choose a valid document history page.")
    offset = int(offset)
    search_params = ""
    if search is not None:
        from lib.prepared_document_search import search_filter
        search, expression = search_filter(search)
        search_params = "&and=" + urllib.parse.quote(expression, safe="")
    rows = await _get(
        "hof_standalone_agreements?"
        f"agent_user_id=eq.{urllib.parse.quote(owner, safe='')}"
        "&select=id,form_code,source_revision,client_names,agreement_data,status,signwell_status,signwell_document_id,created_at,updated_at,sent_at,signed_at"
        f"&order=updated_at.desc,id.desc&offset={offset}&limit=101" + search_params
    )
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise RuntimeError("Document history is temporarily unavailable.")
    page = [dict(row) for row in rows[:100]]
    for row in page:
        row["signer_labels"] = _standalone_signer_labels(row)
        row["canRetrySavedRequest"] = bool(row.get("signwell_document_id")
            and row.get("status") in {"draft", "failed"} and _tracked_signature_journal(row))
        row.pop("agreement_data", None)
    has_more = len(rows) > 100 and offset + len(page) <= 1000000
    return {**({"documentSearchVersion": 1, "search": search} if search is not None else {}),
            "agreements": page, "signingEnabled": TXR_SIGNING_ENABLED,
            "signingFormCodes": sorted(TXR_SIGNING_FORM_CODES),
            "pagination": {"hasMore": has_more,
                           "nextOffset": offset + len(page) if has_more else None}}


async def _representation_professional_context(user, *, include_listing_contacts=False):
    """Resolve the agent's own identity, never the shared PDF source's host.

    A brokerage seat is optional. Without an active linked organization, use
    the agent's saved brokerage name/license, but never infer a broker contact
    from the agent's email or from a form-source record.
    """
    # Library-source drafts are intentionally available to every signed-in
    # agent; an optional organization only supplies that agent's own details.
    user_id = urllib.parse.quote(str(user["id"]), safe="")
    profile_user_id = user_id
    if include_listing_contacts:
        aliases = await _get(
            f"hof_agent_profile_aliases?login_user_id=eq.{user_id}"
            "&select=login_user_id,canonical_user_id&limit=1"
        )
        if aliases:
            alias = aliases[0]
            if str(alias.get("login_user_id") or "") != str(user["id"]):
                raise PermissionError("Your saved professional profile could not be confirmed.")
            try:
                profile_user_id = str(uuid.UUID(str(alias.get("canonical_user_id") or "")))
            except (TypeError, ValueError, AttributeError) as exc:
                raise PermissionError("Your saved professional profile could not be confirmed.") from exc
    profiles = await _get(
        f"hof_agent_profiles?user_id=eq.{profile_user_id}"
        "&select=agent_name,license_number,agent_email,brokerage_name,brokerage_license&limit=1"
    )
    profile = profiles[0] if profiles else {}
    brokerage = {
        "name": profile.get("brokerage_name") or "",
        "license_number": profile.get("brokerage_license") or "",
    }
    accounts = await _get(
        f"hof_profiles?id=eq.{user_id}&select=brokerage_id&limit=1"
    )
    brokerage_id = accounts[0].get("brokerage_id") if accounts else None
    if brokerage_id:
        quoted_id = urllib.parse.quote(str(brokerage_id), safe="")
        memberships = await _get(
            f"hof_brokerage_members?user_id=eq.{user_id}&brokerage_id=eq.{quoted_id}"
            "&status=eq.active&select=id&limit=1"
        )
        if memberships:
            contact_columns = ",contact_phone,office_address,office_city,office_state,office_zip" if include_listing_contacts else ""
            organizations = await _get(
                f"hof_brokerages?id=eq.{quoted_id}&is_active=eq.true"
                f"&select=id,name,dba_name,license_number,contact_name,contact_email{contact_columns}&limit=1"
            )
            if organizations:
                brokerage = organizations[0]
                if include_listing_contacts:
                    city = str(brokerage.get("office_city") or "").strip()
                    region = " ".join(filter(None, [str(brokerage.get("office_state") or "").strip(),
                                                   str(brokerage.get("office_zip") or "").strip()]))
                    brokerage = {**brokerage, "address": brokerage.get("office_address") or "",
                                 "city_state_zip": ", ".join(filter(None, [city, region])),
                                 "phone": brokerage.get("contact_phone") or "",
                                 "email": brokerage.get("contact_email") or ""}
    return {"brokerage": brokerage, "profile": profile}


async def _txr1101_notice_context(user):
    from lib.brokerage_defaults import broker_license
    from lib.txr_1101 import NOTICE_CONTACT_LIMITS
    context = await _representation_professional_context(user, include_listing_contacts=True)
    brokerage = context.get("brokerage") or {}
    name = brokerage.get("legal_name") or brokerage.get("name") or brokerage.get("dba_name") or ""
    return {"brokerage": {"name": name,
            "license_number": broker_license(name, brokerage.get("license_number"))},
            "noticeContacts": {key: str(brokerage.get(key) or "") for key in NOTICE_CONTACT_LIMITS}}


async def _assemble_owned_listing_packet(user, render_data, listing_pdf):
    from lib.listing_packet import PreparedDocument, assemble_listing_packet
    from lib.txr_1101 import build_signwell_fields_txr1101
    documents = []
    if "A" in render_data["addenda"]:
        rows = await _get(
            "hof_agent_documents?"
            f"user_id=eq.{urllib.parse.quote(str(user['id']), safe='')}&document_type=eq.iabs"
            "&select=user_id,document_type,storage_bucket,storage_path,mime_type&limit=1"
        )
        if rows:
            document = rows[0]
            expected_path = str(user["id"]) + "/iabs.pdf"
            if (document.get("user_id") != user["id"] or document.get("document_type") != "iabs"
                    or document.get("storage_bucket") != "agent-documents"
                    or document.get("storage_path") != expected_path
                    or document.get("mime_type") != "application/pdf"):
                raise PermissionError("Your saved IABS document could not be confirmed.")
            async with httpx.AsyncClient(timeout=20) as client:
                response = await client.get(
                    f"{SUPABASE_URL}/storage/v1/object/agent-documents/"
                    f"{urllib.parse.quote(expected_path, safe='/')}", headers=_headers())
            if response.status_code == 404:
                response = None
            elif (response.status_code != 200 or not response.content.startswith(b"%PDF")
                    or len(response.content) > 10_485_760):
                raise RuntimeError("Your saved IABS PDF could not be loaded. The listing draft remains saved.")
            if response is not None:
                documents.append(PreparedDocument("A", response.content, [], {}, hashlib.sha256(response.content).hexdigest()))
    base_count = len(PdfReader(BytesIO(listing_pdf)).pages)
    if "C" in render_data["addenda"]:
        from pathlib import Path
        from lib.listing_lead_disclosure import prepare_listing_lead
        source = (Path(__file__).resolve().parents[1] / "lead_based_paint_56-0.pdf").read_bytes()
        lead = prepare_listing_lead(source, render_data)
        role = "associate" if render_data["signer_plan"] == "clients_and_associate" else "broker"
        mapping = {str(number): str(number) for number in range(1, len(render_data["client_names"]) + 1)}
        mapping[role] = role
        documents.append(PreparedDocument("C", lead.pdf, lead.fields, mapping, lead.content_fingerprint,
                                          lead.checkbox_groups, lead.conditional_rules))
    fields = build_signwell_fields_txr1101(render_data,
        client_count=len(render_data["client_names"]), page_count=base_count)
    return assemble_listing_packet(render_data, listing_pdf, fields, documents=documents)


async def _assemble_owned_lease_listing_packet(user, render_data, listing_pdf):
    """Resolve private rental documents; never infer landlord or tenant facts."""
    from lib.listing_packet import PreparedDocument, assemble_lease_listing_packet
    from lib.lease_disclosures import SOURCES, prepare_lease_disclosure
    from lib.txr_1102 import build_signwell_fields_txr1102
    documents, pending = [], {}
    if "A" in render_data["addenda"]:
        try:
            record = await _agent_iabs_profile_record(user)
        except AgentIabsProfileMissing:
            pending["A"] = "Upload your brokerage-approved IABS under My IABS."
        else:
            pdf, _ = await _agent_iabs_profile_pdf(user, expected_id=record["id"],
                                                  expected_updated_at=record["updated_at"])
            documents.append(PreparedDocument("A", pdf, [], {}, hashlib.sha256(pdf).hexdigest()))
    role = "associate" if render_data["signer_plan"] == "clients_and_associate" else "broker"
    mapping = {str(number): str(number) for number in range(1, len(render_data["client_names"]) + 1)}
    mapping[role] = role
    for code, form_code in (("B", "TXR-2015"), ("C", "TXR-2008")):
        if code not in render_data["addenda"]:
            continue
        spec = SOURCES[form_code]
        rows = await _get("hof_brokerage_form_sources?"
            f"form_code=eq.{form_code}&source_revision=eq.{spec['revision']}"
            "&status=eq.approved&authorization_attested=is.true"
            "&select=id,brokerage_id,form_code,source_revision,status,authorization_attested,source_sha256,storage_bucket,storage_path"
            "&order=updated_at.desc,id.desc&limit=1")
        if not rows:
            pending[code] = "The approved rental disclosure is not available in the library."
            continue
        source = rows[0]
        path = source.get("storage_path")
        try:
            uuid.UUID(str(source.get("id")))
            office = str(uuid.UUID(str(source.get("brokerage_id"))))
        except (ValueError, TypeError, AttributeError):
            raise ValueError("The rental disclosure source could not be confirmed.") from None
        if (source.get("form_code") != form_code or source.get("source_revision") != spec["revision"]
                or source.get("status") != "approved" or source.get("authorization_attested") is not True
                or source.get("source_sha256") != spec["sha256"]
                or source.get("storage_bucket") != "brokerage-form-sources"
                or not isinstance(path, str) or len(path) > 500
                or not path.startswith(office + "/") or not path.endswith(".pdf")
                or any(part in {"", ".", ".."} for part in path.split("/"))):
            raise ValueError("The rental disclosure differs from the reviewed private source.")
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.get(f"{SUPABASE_URL}/storage/v1/object/brokerage-form-sources/"
                f"{urllib.parse.quote(path, safe='/')}", headers=_headers())
        if (response.status_code != 200 or len(response.content) > 10_485_760
                or hashlib.sha256(response.content).hexdigest() != spec["sha256"]):
            raise RuntimeError("The reviewed rental disclosure could not be loaded.")
        prepared = prepare_lease_disclosure(form_code, response.content, render_data)
        documents.append(PreparedDocument(code, prepared.pdf, prepared.fields, mapping,
            prepared.content_fingerprint, prepared.checkbox_groups, prepared.conditional_rules,
            remaining_actions=prepared.remaining_actions))
    fields = build_signwell_fields_txr1102(render_data, client_count=len(render_data["client_names"]),
        page_count=len(PdfReader(BytesIO(listing_pdf)).pages))
    return assemble_lease_listing_packet(render_data, listing_pdf, fields,
                                         documents=documents, pending_reasons=pending)


def _listing_packet_confirmation(user, agreement, context):
    value = {"owner": user["id"], "agreement": agreement["id"],
        "packet": context["listing_packet_fingerprint"], "source": context["source_sha256"],
        "render": context.get("render_revision"), "profile": context["profile"],
        "brokerage": {key: item for key, item in context["brokerage"].items()
                      if key not in {"contact_name", "contact_email"}}}
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()).hexdigest()


def _representation_packet_confirmation(user, agreement, context):
    value = {"owner": user["id"], "agreement": agreement["id"],
        "form_code": agreement["form_code"], "source_revision": agreement["source_revision"],
        "source": context["source_sha256"], "package": context.get("representation_package"),
        "render": context.get("render_revision"), "profile": context["profile"],
        "answers": {key: value for key, value in context["render_data"].items() if key != "_for_signing"},
        "brokerage": {key: value for key, value in context["brokerage"].items()
                      if key not in {"contact_name", "contact_email"}}}
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()).hexdigest()


async def _append_selected_representation_packet(user, agreement, primary_pdf, brokerage, *, fingerprint_context=None, for_signing=False):
    """Append only the selected, approved notice and/or the agent's saved IABS."""
    data = agreement.get("agreement_data") or {}
    package = data.get("document_package")
    if package is None:
        return primary_pdf
    if not REPRESENTATION_PACKAGES_ENABLED:
        raise PermissionError("This representation packet is not available yet. Nothing was sent.")
    representation_packet_selection.stored(package)
    documents = package["documents"]
    include_iabs = isinstance(package, dict) and package.get("include_agent_iabs") is True
    if not documents and not include_iabs:
        return primary_pdf
    form_code = agreement.get("form_code")
    if (form_code not in {TXR_1501_FORM_CODE, TXR_1507_FORM_CODE}
            or not isinstance(documents, list) or len(documents) > 1):
        raise ValueError("This representation document package is not available.")
    if documents and (not isinstance(documents[0], dict) or documents[0].get("form_code") != TXR_1506_FORM_CODE):
        raise ValueError("This related representation document is not available.")
    related_pdf = related_fields = None
    item = documents[0] if documents else None
    if item:
        _current_txr_signing_map_revision(TXR_1506_FORM_CODE, item)
        parsed_notice = _parse_txr_1506_draft({"formCode": TXR_1506_FORM_CODE, "formSourceId": item["form_source_id"],
            "clientNames": agreement["client_names"], "consumerRole": item["consumer_role"],
            "additionalNotice": item["additional_notice"], "noticeAcknowledgment": item["notice_acknowledgment"],
            "signerPlan": item["signer_plan"]})
        expected_plan = "consumers_and_associate" if data["signer_plan"] == "clients_and_associate" else "consumers_and_broker"
        if parsed_notice["agreement_data"]["signer_plan"] != expected_plan:
            raise ValueError("The packet signer choices changed. Prepare it again.")
        sources = await _get(
            "hof_brokerage_form_sources?"
            f"id=eq.{urllib.parse.quote(str(item.get('form_source_id') or ''))}"
            f"&form_code=eq.{TXR_1506_FORM_CODE}&status=eq.approved&authorization_attested=is.true"
            "&select=id,source_revision,storage_bucket,storage_path,original_filename&limit=1"
        )
        if not sources or sources[0].get("source_revision") != item.get("source_revision"):
            raise ValueError("The selected TXR-1506 source changed. Reopen the draft and review it again.")
        source = sources[0]
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.get(
                f"{SUPABASE_URL}/storage/v1/object/"
                f"{urllib.parse.quote(str(source['storage_bucket']), safe='')}/"
                f"{urllib.parse.quote(str(source['storage_path']), safe='/')}",
                headers=_headers(),
            )
        if response.status_code != 200 or not response.content.startswith(b"%PDF"):
            raise RuntimeError("The approved TXR-1506 source could not be loaded.")
        from lib.txr_1506 import render_txr_1506, build_signwell_fields_txr1506
        clients = agreement.get("client_names") or []
        notice_data = {key: item[key] for key in (
            "consumer_role", "additional_notice", "notice_acknowledgment", "signer_plan")}
        notice_data["client_names"] = clients
        notice_data["_for_signing"] = bool(for_signing)
        related_pdf = render_txr_1506(response.content, notice_data, brokerage)
        from io import BytesIO
        from pypdf import PdfReader
        related_fields = build_signwell_fields_txr1506(notice_data, client_count=len(clients),
            page_count=len(PdfReader(BytesIO(related_pdf)).pages))
        related_source_sha256 = hashlib.sha256(response.content).hexdigest()
    else:
        related_source_sha256 = None
    information_documents = []
    if include_iabs:
        iabs = await _agent_iabs_profile_record(
            user, expected_id=package.get("iabs_profile_document_id"),
            expected_updated_at=package.get("iabs_profile_updated_at"))
        async with httpx.AsyncClient(timeout=20) as client:
            iabs_response = await client.get(
                f"{SUPABASE_URL}/storage/v1/object/agent-documents/{urllib.parse.quote(str(user['id']), safe='')}/iabs.pdf",
                headers=_headers(),
            )
        if (iabs_response.status_code != 200 or not iabs_response.content.startswith(b"%PDF")
                or len(iabs_response.content) != iabs["byte_size"]):
            raise RuntimeError("Your saved IABS could not be loaded. Open My IABS and try again.")
        await _agent_iabs_profile_record(
            user, expected_id=package.get("iabs_profile_document_id"),
            expected_updated_at=package.get("iabs_profile_updated_at"))
        information_documents.append(("IABS", iabs_response.content))
        iabs_sha256 = hashlib.sha256(iabs_response.content).hexdigest()
    else:
        iabs_sha256 = None
    from lib.representation_package import compose_representation_package
    clients = agreement.get("client_names") or []
    count = len(clients)
    signer_ids = [str(index) for index in range(1, count + 1)]
    signer_ids.append("associate" if data.get("signer_plan") in {
        "clients_and_associate", "consumers_and_associate", "associate_and_clients"
    } else "broker")
    primary_fields = _txr_signwell_fields(form_code,
        {"client_names": clients, **data}, count,
        rendered_pdf=primary_pdf)
    combined = compose_representation_package(primary_pdf, primary_fields, related_pdf,
        related_fields, recipients=signer_ids, information_documents=information_documents)
    if fingerprint_context is not None:
        fingerprint_context["representation_package"] = {
            **combined.manifest,
            "related_render_revision": TXR_RENDER_REVISIONS.get(TXR_1506_FORM_CODE),
            "related_signing_map_revision": item["signing_map_revision"] if item else None,
            **({"related_source_sha256": related_source_sha256} if related_source_sha256 else {}),
            **({"iabs_sha256": iabs_sha256} if iabs_sha256 else {}),
        }
    if fingerprint_context is not None:
        fingerprint_context["representation_package_fields"] = combined.fields
    return combined.pdf


async def _render_owned_representation_agreement(user, agreement, *, for_signing=False, fingerprint_context=None, professional_context=None, include_package=False):
    """Render one server-loaded, owner-scoped draft snapshot.

    Only the preview and send handlers call this helper, after their ownership
    query. Never pass browser-supplied agreement data here. Source approval and
    revision are checked here once for both paths. The send adapter's existing
    updated_at checkpoint still rejects a draft edited during preparation.
    """
    if agreement.get("signwell_document_id") and not _tracked_signature_journal(agreement):
        raise PermissionError("This signature request already has a provider record. Refresh its status before sending again.")
    sources = await _get(
        "hof_brokerage_form_sources?"
        f"id=eq.{urllib.parse.quote(str(agreement['form_source_id']))}"
        f"&form_code=eq.{urllib.parse.quote(str(agreement.get('form_code') or ''))}&status=eq.approved&authorization_attested=is.true"
        "&select=id,source_revision,storage_bucket,storage_path,original_filename&limit=1"
    )
    if not sources:
        raise ValueError("The approved source for this private agreement is no longer available.")
    source = sources[0]
    if source.get("source_revision") != agreement.get("source_revision"):
        raise ValueError("The draft source revision no longer matches the approved source.")
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.get(
            f"{SUPABASE_URL}/storage/v1/object/"
            f"{urllib.parse.quote(str(source['storage_bucket']), safe='')}/"
            f"{urllib.parse.quote(str(source['storage_path']), safe='/')}",
            headers=_headers(),
        )
    if response.status_code != 200 or not response.content.startswith(b"%PDF"):
        raise RuntimeError(
            f"The approved {agreement.get('form_code') or 'TXR'} source could not be loaded."
        )
    if professional_context is None:
        if agreement.get("form_code") in (TXR_BUYER_SELLER_SIGNING_FORM_CODES | SELLER_ONLY_SIGNING_FORM_CODES | BUYER_ONLY_SIGNING_FORM_CODES):
            professional_context = {"brokerage": {}, "profile": {}}
        elif agreement.get("form_code") in TXR_LISTING_FORM_CODES:
            professional_context = await _representation_professional_context(user, include_listing_contacts=True)
        else:
            professional_context = await _representation_professional_context(user)
    brokerage = professional_context["brokerage"]
    profile = professional_context["profile"]
    agreement_data = agreement.get("agreement_data") or {}
    compensation_keys = (
        "purchase_percentage", "purchase_flat_fee", "lease_one_month_percentage",
        "lease_total_rents_percentage", "lease_flat_fee"
    )
    render_data = {
        "client_names": agreement.get("client_names") or [],
        **agreement_data,
        "_for_signing": bool(for_signing),
        "compensation": {key: agreement_data.get(key, "") for key in compensation_keys},
    }
    if agreement.get("form_code") in TXR_LISTING_FORM_CODES:
        validator = (_txr1101_stored_answers if agreement["form_code"] == TXR_1101_FORM_CODE
                     else _txr1102_stored_answers)
        render_data = validator(agreement_data, agreement.get("client_names") or [])
        render_data["_for_signing"] = bool(for_signing)
        if "broker_notice_contacts" in render_data:
            brokerage = {**brokerage, **render_data["broker_notice_contacts"]}
    if fingerprint_context is not None:
        # Broker contact is already bound through the resolved brokerage and
        # recipients. Exclude its persisted duplicate from overlay answers so
        # first send and saved-request retry have the same render fingerprint.
        fingerprint_context.update(
            source_sha256=hashlib.sha256(response.content).hexdigest(),
            brokerage=brokerage, profile=profile,
            render_data={key: value for key, value in render_data.items()
                         if key not in {signwell_delivery.JOURNAL_KEY, "client_emails", "broker_signer",
                                        "signwellStatus", "signwellDocumentId", "signwellLastStatusRefresh"}},
        )
        # Bind overlay changes as well as signer geometry. Existing tracked
        # documents must never be mistaken for a newly corrected signing copy.
        render_revision = TXR_RENDER_REVISIONS.get(agreement.get("form_code"))
        if render_revision:
            fingerprint_context["render_revision"] = render_revision
    if agreement.get("form_code") in TXR_LISTING_FORM_CODES:
        if agreement["form_code"] == TXR_1101_FORM_CODE:
            from lib.txr_1101 import render_txr_1101
            listing_pdf = render_txr_1101(response.content, render_data, brokerage, profile)
            packet = await _assemble_owned_listing_packet(user, render_data, listing_pdf)
        else:
            from lib.txr_1102 import render_txr_1102
            listing_pdf = render_txr_1102(response.content, render_data, brokerage, profile)
            packet = await _assemble_owned_lease_listing_packet(user, render_data, listing_pdf)
        if fingerprint_context is not None:
            fingerprint_context["listing_packet"] = packet.manifest
            fingerprint_context["listing_packet_fingerprint"] = packet.content_fingerprint
            fingerprint_context["listing_packet_fields"] = packet.fields
            fingerprint_context["listing_packet_checkbox_groups"] = packet.checkbox_groups
            fingerprint_context["listing_packet_conditional_rules"] = packet.conditional_rules
        return packet.pdf
    if agreement.get("form_code") == TXR_1507_FORM_CODE:
        from lib.txr_1507 import render_txr_1507
        rendered = render_txr_1507(response.content, render_data, brokerage, profile)
        if include_package or (isinstance(agreement_data.get("document_package"), dict)
                               and "version" in agreement_data["document_package"]):
            return await _append_representation_package(
                user, agreement, rendered, brokerage, fingerprint_context=fingerprint_context,
                for_signing=for_signing)
        return rendered
    if agreement.get("form_code") == TXR_1501_FORM_CODE:
        from lib.txr_1501 import render_txr_1501
        rendered = render_txr_1501(response.content, render_data, brokerage, profile)
        if include_package or (isinstance(agreement_data.get("document_package"), dict)
                               and "version" in agreement_data["document_package"]):
            return await _append_representation_package(
                user, agreement, rendered, brokerage, fingerprint_context=fingerprint_context,
                for_signing=for_signing)
        return rendered
    if agreement.get("form_code") == TXR_1508_FORM_CODE:
        from lib.txr_1508 import render_txr_1508
        rendered = render_txr_1508(response.content, render_data, brokerage, profile)
        if include_package:
            return await _append_representation_package(
                user, agreement, rendered, brokerage, fingerprint_context=fingerprint_context,
                for_signing=for_signing)
        return rendered
    if agreement.get("form_code") == TXR_1506_FORM_CODE:
        from lib.txr_1506 import render_txr_1506
        rendered = render_txr_1506(response.content, render_data, brokerage)
        if include_package:
            return await _append_representation_package(
                user, agreement, rendered, brokerage, fingerprint_context=fingerprint_context,
                for_signing=for_signing)
        return rendered
    if agreement.get("form_code") == TXR_1905_FORM_CODE:
        from lib.txr_1905 import render_txr_1905
        return render_txr_1905(response.content, render_data)
    if agreement.get("form_code") == TXR_1914_FORM_CODE:
        from lib.txr_1914 import render_txr_1914
        return render_txr_1914(response.content, render_data)
    if agreement.get("form_code") == TXR_1917_FORM_CODE:
        from lib.txr_1917 import render_txr_1917
        return render_txr_1917(response.content, render_data)
    if agreement.get("form_code") == TXR_1919_FORM_CODE:
        from lib.txr_1919 import render_txr_1919
        return render_txr_1919(response.content, render_data)
    if agreement.get("form_code") == TXR_1948_FORM_CODE:
        from lib.txr_1948 import render_txr_1948
        return render_txr_1948(response.content, render_data)
    if agreement.get("form_code") == TXR_1953_FORM_CODE:
        from lib.txr_1953 import render_txr_1953
        return render_txr_1953(response.content, render_data)
    if agreement.get("form_code") == TXR_1954_FORM_CODE:
        from lib.txr_1954 import render_txr_1954
        return render_txr_1954(response.content, render_data)
    if agreement.get("form_code") == TREC_62_0_FORM_CODE:
        from lib.trec_62_0 import render_trec_62_0
        return render_trec_62_0(response.content, render_data)
    if agreement.get("form_code") == TREC_38_8_FORM_CODE:
        from lib.trec_38_8 import render_trec_38_8
        return render_trec_38_8(response.content, render_data)
    if agreement.get("form_code") == TREC_39_11_FORM_CODE:
        from lib.trec_39_11 import render_trec_39_11
        return render_trec_39_11(response.content, render_data)
    raise ValueError("Private preview is not available for this form yet.")


async def _render_txr_1507_draft_preview(user, agreement_id):
    """Backward-compatible wrapper for the TXR-1507 private preview."""
    return await _render_representation_draft_preview(user, agreement_id)


def _valid_email(value):
    return bool(re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", str(value or "").strip()))


def _txr_signwell_fields(form_code, agreement_data, client_count, *, rendered_pdf=None):
    """Dispatch to the source-specific SignWell field map.

    Keeping this dispatch in the authenticated server route prevents a browser
    from selecting an arbitrary field map or mixing coordinates between forms.
    """
    if form_code == TXR_1501_FORM_CODE:
        from lib.txr_1501 import build_signwell_fields_txr1501
        from io import BytesIO
        from pypdf import PdfReader
        page_count = len(PdfReader(BytesIO(rendered_pdf)).pages) if rendered_pdf is not None else 6
        return build_signwell_fields_txr1501(agreement_data, client_count=client_count, page_count=page_count)
    if form_code == TXR_1506_FORM_CODE:
        from lib.txr_1506 import build_signwell_fields_txr1506
        from io import BytesIO
        from pypdf import PdfReader
        page_count = len(PdfReader(BytesIO(rendered_pdf)).pages) if rendered_pdf is not None else 6
        return build_signwell_fields_txr1506(agreement_data, client_count=client_count, page_count=page_count)
    if form_code == TXR_1507_FORM_CODE:
        from lib.txr_1507 import build_signwell_fields_txr1507
        from io import BytesIO
        from pypdf import PdfReader
        page_count = len(PdfReader(BytesIO(rendered_pdf)).pages) if rendered_pdf is not None else 2
        return build_signwell_fields_txr1507(agreement_data, client_count=client_count, page_count=page_count)
    if form_code == TXR_1508_FORM_CODE:
        from lib.txr_1508 import build_signwell_fields_txr1508
        from io import BytesIO
        from pypdf import PdfReader
        page_count = len(PdfReader(BytesIO(rendered_pdf)).pages) if rendered_pdf is not None else 1
        return build_signwell_fields_txr1508(agreement_data, client_count=client_count, page_count=page_count)
    if form_code == TXR_1905_FORM_CODE:
        from lib.txr_1905 import build_signwell_fields_txr1905
        return build_signwell_fields_txr1905(agreement_data, client_count=client_count)
    if form_code == TXR_1914_FORM_CODE:
        from lib.txr_1914 import build_signwell_fields_txr1914
        return build_signwell_fields_txr1914(agreement_data, client_count=client_count)
    if form_code == TXR_1917_FORM_CODE:
        from lib.txr_1917 import build_signwell_fields_txr1917
        return build_signwell_fields_txr1917(agreement_data, client_count=client_count)
    if form_code == TXR_1919_FORM_CODE:
        from lib.txr_1919 import build_signwell_fields_txr1919
        return build_signwell_fields_txr1919(agreement_data, client_count=client_count)
    if form_code == TXR_1948_FORM_CODE:
        from lib.txr_1948 import build_signwell_fields_txr1948
        return build_signwell_fields_txr1948(agreement_data, client_count=client_count)
    if form_code == TXR_1953_FORM_CODE:
        from lib.txr_1953 import build_signwell_fields_txr1953
        return build_signwell_fields_txr1953(agreement_data, client_count=client_count)
    if form_code == TXR_1954_FORM_CODE:
        from lib.txr_1954 import build_signwell_fields_txr1954
        return build_signwell_fields_txr1954(agreement_data, client_count=client_count)
    if form_code == TREC_62_0_FORM_CODE:
        from lib.trec_62_0 import build_signwell_fields_trec620
        return build_signwell_fields_trec620(agreement_data, client_count=client_count)
    if form_code == TREC_38_8_FORM_CODE:
        from lib.trec_38_8 import build_signwell_fields_trec388
        return build_signwell_fields_trec388(agreement_data, client_count=client_count)
    if form_code == TREC_39_11_FORM_CODE:
        from lib.trec_39_11 import build_signwell_fields_trec3911
        return build_signwell_fields_trec3911(agreement_data, client_count=client_count)
    raise ValueError("This standalone form is not available for signing.")


def _signwell_document_matches_signing_request(document, expected_fields, expected_recipients):
    from lib.signwell_request import document_matches_signing_request
    return document_matches_signing_request(document, expected_fields, expected_recipients)


def _standalone_signer_labels(agreement):
    """Return non-sensitive signer labels in stored recipient order."""
    names = agreement.get("client_names") or []
    form_code = str(agreement.get("form_code") or "")
    if form_code == TXR_1102_FORM_CODE:
        return [f"Landlord {index}" for index in range(1, len(names) + 1)]
    if form_code == TXR_1101_FORM_CODE or form_code in SELLER_ONLY_SIGNING_FORM_CODES:
        return [f"Seller {index}" for index in range(1, len(names) + 1)]
    if form_code in BUYER_ONLY_SIGNING_FORM_CODES:
        return [f"Buyer {index}" for index in range(1, len(names) + 1)]
    if form_code not in TXR_BUYER_SELLER_SIGNING_FORM_CODES:
        return [f"Client {index}" for index in range(1, len(names) + 1)]
    agreement_data = agreement.get("agreement_data") or {}
    buyers = agreement_data.get("buyer_names") or []
    sellers = agreement_data.get("seller_names") or []
    labels = [f"Buyer {index}" for index in range(1, len(buyers) + 1)]
    labels.extend(f"Seller {index}" for index in range(1, len(sellers) + 1))
    return labels if len(labels) == len(names) else [f"Signer {index}" for index in range(1, len(names) + 1)]


def _standalone_professional_role(agreement):
    agreement_data = agreement.get("agreement_data") or {}
    form_code = str(agreement.get("form_code") or "")
    signer_plan = str(agreement_data.get("signer_plan") or "")
    if form_code in (TXR_BUYER_SELLER_SIGNING_FORM_CODES | SELLER_ONLY_SIGNING_FORM_CODES | BUYER_ONLY_SIGNING_FORM_CODES):
        return None
    if form_code == TXR_1508_FORM_CODE:
        return "associate" if signer_plan == "associate_and_clients" else "broker"
    if form_code == TXR_1506_FORM_CODE:
        return "associate" if signer_plan == "consumers_and_associate" else "broker"
    return "associate" if signer_plan == "clients_and_associate" else "broker"


def _parse_broker_signer(value):
    if not isinstance(value, dict):
        raise ValueError("Enter your broker's name and email address.")
    name = value.get("name")
    email = value.get("email")
    if (not isinstance(name, str) or not name.strip() or len(name.strip()) > 120
            or any(ord(char) < 32 for char in name)):
        raise ValueError("Enter your broker's name (up to 120 characters).")
    if not isinstance(email, str) or len(email.strip()) > 254 or not _valid_email(email):
        raise ValueError("Enter a valid broker contact email address.")
    return {"name": name.strip(), "email": email.strip()}


def _txr_signwell_recipients(agreement, client_emails, brokerage, agent_user, *, allow_incomplete_broker=False):
    client_names = agreement.get("client_names") or []
    role = _standalone_professional_role(agreement)
    recipients = [
        {"id": str(index), "name": client_names[index - 1], "email": client_emails[index - 1]}
        for index in range(1, len(client_names) + 1)
    ]
    if role is None:
        return recipients
    if role == "associate":
        associate_email = str(agent_user.get("email") or "").strip()
        associate_name = str(agent_user.get("name") or "Broker associate").strip()
        if not _valid_email(associate_email):
            raise ValueError("The authorized broker associate account needs a valid email before signing.")
        recipients.append({"id": role, "name": associate_name, "email": associate_email})
    else:
        broker_email = str(brokerage.get("contact_email") or "").strip()
        broker_name = str(brokerage.get("contact_name") or brokerage.get("name") or "Broker").strip()
        if not _valid_email(broker_email):
            if not allow_incomplete_broker:
                raise ValueError("Enter your broker's name and a valid broker contact email before sending.")
            broker_name, broker_email = "", ""
        recipients.append({"id": role, "name": broker_name, "email": broker_email})
    return recipients


async def _standalone_signing_recipients(user, agreement, client_emails, *, professional_context=None, broker_signer=None, allow_incomplete_broker=False):
    """Resolve the same account-linked signers for preview and delivery."""
    role = _standalone_professional_role(agreement)
    if broker_signer is not None and role != "broker":
        raise ValueError("This document does not request a separate broker signer.")
    if role is None:
        return _txr_signwell_recipients(agreement, client_emails, {}, {})
    context = (await _representation_professional_context(user, include_listing_contacts=True)
               if agreement.get("form_code") in TXR_LISTING_FORM_CODES
               else await _representation_professional_context(user))
    saved_broker = (agreement.get("agreement_data") or {}).get("broker_signer")
    if role == "broker":
        selected = _parse_broker_signer(saved_broker) if saved_broker is not None else None
        if broker_signer is not None:
            entered = _parse_broker_signer(broker_signer)
            if selected is not None:
                if (entered["name"] != selected["name"]
                        or entered["email"].casefold() != selected["email"].casefold()):
                    raise ValueError("The broker contact is already saved. Reopen Send for signature to review it.")
            elif _valid_email(context["brokerage"].get("contact_email")):
                raise ValueError("The broker contact is already saved. Reopen Send for signature to review it.")
            else:
                selected = entered
        if selected:
            context["brokerage"] = {**context["brokerage"],
                                    "contact_name": selected["name"], "contact_email": selected["email"]}
            context["broker_signer"] = selected
    if professional_context is not None:
        professional_context.update(context)
    profile = context["profile"]
    return _txr_signwell_recipients(
        agreement, client_emails, context["brokerage"],
        {"email": user.get("email") or profile.get("agent_email"),
         "name": profile.get("agent_name") or user.get("email")},
        allow_incomplete_broker=allow_incomplete_broker,
    )


async def _standalone_signing_recipient_preview(user, agreement_id, *, review_packet=False, expected_version=None, _include_pdf=False, _client_emails=None, _broker_signer=None, _native_listing=False):
    """Return signing contacts and, for listings, the current packet for review."""
    try:
        agreement_uuid = str(uuid.UUID(str(agreement_id or "")))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose a valid document draft.")
    if (_include_pdf or _client_emails is not None or _broker_signer is not None or _native_listing) and not review_packet:
        raise ValueError("Choose a current packet review.")
    if review_packet:
        if not isinstance(expected_version, str) or len(expected_version) > 128 or "\r" in expected_version or "\n" in expected_version:
            raise ValueError("Refresh this document before reviewing its signers.")
        try:
            if datetime.fromisoformat(expected_version.replace("Z", "+00:00")).tzinfo is None:
                raise ValueError
        except (TypeError, ValueError):
            raise ValueError("Refresh this document before reviewing its signers.") from None
    query = (
        "hof_standalone_agreements?"
        f"id=eq.{urllib.parse.quote(agreement_uuid)}"
        f"&agent_user_id=eq.{urllib.parse.quote(user['id'])}"
        "&status=in.(draft,failed)"
        "&select=id,agent_user_id,brokerage_id,form_code,form_source_id,source_revision,client_names,agreement_data,status,signwell_document_id,updated_at&limit=1"
    )
    rows = await _get(query)
    if not rows:
        raise PermissionError("That document is unavailable or has already been sent.")
    agreement = rows[0]
    if review_packet:
        if (agreement.get("id") != agreement_uuid or agreement.get("agent_user_id") != user["id"]
                or agreement.get("form_code") not in (TXR_LISTING_FORM_CODES if _native_listing else {TXR_1507_FORM_CODE, TXR_1501_FORM_CODE})
                or agreement.get("status") not in {"draft", "failed"}
                or agreement.get("updated_at") != expected_version):
            raise ValueError("This document changed. Refresh before reviewing its signers.")
        if agreement.get("signwell_document_id") or "_hof_signature_delivery" in (agreement.get("agreement_data") or {}):
            raise PermissionError("A signing request is already recorded. Check its status before continuing.")
        initial_snapshot = json.dumps(agreement, sort_keys=True, allow_nan=False)
    if agreement.get("signwell_document_id") and not _tracked_signature_journal(agreement):
        raise PermissionError("This signature request already has a provider record. Refresh its status before sending again.")
    # Lease review is read-only; dispatch retains its separate release allowlist.
    if str(agreement.get("form_code") or "") not in (TXR_SIGNING_FORM_CODES | {TXR_1102_FORM_CODE}):
        raise ValueError("This document is not available for signing.")
    names = agreement.get("client_names") or []
    if not names:
        raise ValueError("This document has no signing recipients.")
    saved_emails = (agreement.get("agreement_data") or {}).get("client_emails")
    emails = saved_emails if (_tracked_signature_journal(agreement) and isinstance(saved_emails, list)
                             and len(saved_emails) == len(names)) else [""] * len(names)
    if agreement.get("form_code") in TXR_LISTING_FORM_CODES and not _tracked_signature_journal(agreement):
        validator = (_txr1101_stored_answers if agreement["form_code"] == TXR_1101_FORM_CODE
                     else _txr1102_stored_answers)
        answers = validator(agreement.get("agreement_data") or {}, names)
        if agreement["form_code"] == TXR_1101_FORM_CODE and answers["foreign_person"] == "unanswered":
            if _native_listing:
                raise ValueError("Confirm the seller's foreign-person status before reviewing delivery. The draft remains saved.")
            return {"agreementId": agreement_uuid, "recipients": [],
                    "requiredAnswer": "foreign_person"}
        emails = [answers["client_email"], answers["client_email_2"]][:len(names)]
    if _client_emails is not None:
        if (not isinstance(_client_emails, list) or len(_client_emails) != len(names)
                or any(not isinstance(email, str) or not _valid_email(email.strip()) for email in _client_emails)):
            raise ValueError("Provide one valid signing email for each signer.")
        emails = [email.strip() for email in _client_emails]
    professional_context = {}
    recipients = await _standalone_signing_recipients(user, agreement, emails,
        professional_context=professional_context, allow_incomplete_broker=_client_emails is None,
        broker_signer=_broker_signer)
    if _client_emails is not None:
        _validate_confirmed_signing_recipients(recipients, recipients)
    labels = _standalone_signer_labels(agreement)
    for index, recipient in enumerate(recipients):
        editable = index < len(names)
        recipient["emailEditable"] = editable
        recipient["label"] = labels[index] if editable else (
            "Associate signer (your account)" if recipient["id"] == "associate" else "Broker signer"
        )
        if recipient["id"] == "broker" and not recipient["email"]:
            recipient["emailEditable"] = True
            recipient["nameEditable"] = True
    result = {"agreementId": agreement_uuid, "recipients": recipients}
    if agreement.get("form_code") in TXR_LISTING_FORM_CODES:
        packet_context = {}
        review_pdf = await _render_owned_representation_agreement(user, agreement,
            for_signing=_native_listing, fingerprint_context=packet_context, professional_context=professional_context or None)
        manifest = packet_context["listing_packet"]
        result["packet"] = {"pageCount": manifest["page_count"],
            "included": [row["label"] for row in manifest["included"]],
            "pending": [row["label"] for row in manifest["pending"]],
            "otherDocuments": manifest["other_documents"]}
        if agreement["form_code"] == TXR_1102_FORM_CODE:
            actions = [action for row in manifest["included"] for action in row.get("remaining_actions", [])]
            if any(row["code"] == "C" for row in manifest["included"]):
                actions.append("Lead pamphlet and report delivery remain separate from this signing packet.")
            result["packet"]["remainingActions"] = list(dict.fromkeys(actions))
        result["packetFingerprint"] = _listing_packet_confirmation(user, agreement, packet_context)
        if _native_listing:
            result["packet"] = _native_listing_packet_summary(agreement, packet_context, review_pdf)
            current = await _get(query)
            if len(current or []) != 1 or json.dumps(current[0], sort_keys=True, allow_nan=False) != initial_snapshot:
                raise ValueError("This document changed. Refresh before reviewing its signers.")
            # The canonical listing proof already binds sources, renderer,
            # answers, assembled pages/fields and completion controls. Raw PDF
            # timestamps are not a different legal packet on a later preview.
            result.update(nativeListingSigningReviewVersion=1, agreementVersion=expected_version,
                formCode=agreement["form_code"], applySigningOrder=False, readyForDelivery=_client_emails is not None,
                reviewFingerprint=_listing_signing_review_fingerprint(user, agreement, packet_context, recipients))
            return (result, review_pdf) if _include_pdf else result
    elif (agreement.get("form_code") in {TXR_1507_FORM_CODE, TXR_1501_FORM_CODE}
            and (review_packet or (agreement.get("agreement_data") or {}).get("document_package") is not None)):
        packet_context = {}
        review_pdf = await _render_owned_representation_agreement(user, agreement,
            for_signing=True, fingerprint_context=packet_context, professional_context=professional_context or None)
        manifest = packet_context.get("representation_package")
        if manifest:
            result["packet"] = {"pageCount": manifest["page_count"],
                "included": [agreement["form_code"], *manifest["included_codes"]],
                "informationOnly": ["IABS"] if "IABS" in manifest["included_codes"] else [],
                "pending": [], "otherDocuments": []}
            result["packetFingerprint"] = _representation_packet_confirmation(user, agreement, packet_context)
        if review_packet:
            # Native review always uses the exact signing render, including primary-only drafts.
            result["packet"] = _native_representation_packet_summary(agreement, packet_context, review_pdf)
            current = await _get(query)
            if len(current or []) != 1 or json.dumps(current[0], sort_keys=True, allow_nan=False) != initial_snapshot:
                raise ValueError("This document changed. Refresh before reviewing its signers.")
            result.update(reviewProtocolVersion=1, agreementVersion=expected_version,
                formCode=agreement["form_code"], applySigningOrder=False,
                packetFingerprint=_representation_signing_review_fingerprint(user, agreement, packet_context, review_pdf, recipients))
            if _client_emails is not None:
                result["readyForDelivery"] = True
            if _include_pdf:
                return result, review_pdf
    return result


def _native_representation_packet_summary(agreement, context, pdf):
    page_count = len(PdfReader(BytesIO(pdf)).pages)
    manifest = context.get("representation_package")
    if not 1 <= page_count <= 1000 or manifest and manifest["page_count"] != page_count:
        raise ValueError("The signing packet could not be confirmed.")
    included = [agreement["form_code"], *(manifest["included_codes"] if manifest else [])]
    return {"pageCount": page_count, "included": included,
        "informationOnly": ["IABS"] if "IABS" in included else [], "pending": [], "otherDocuments": []}


def _native_representation_recovery_journal(agreement, data, *, require_fingerprint=True):
    document_id = agreement.get("signwell_document_id")
    journal = _tracked_signature_journal(agreement)
    if (type(data.get("recoveryProtocolVersion")) is not int or data["recoveryProtocolVersion"] != 1
            or not isinstance(document_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,180}", document_id)
            or data.get("expectedDocumentId") != document_id
            or not isinstance(data.get("expectedAgreementVersion"), str)
            or data["expectedAgreementVersion"] != agreement.get("updated_at")
            or not journal or type(journal.get("version")) is not int or journal["version"] != 1
            or journal.get("document_id") != document_id or journal.get("phase") not in {"prepared", "sending"}
            or not isinstance(journal.get("fingerprint"), str) or not re.fullmatch(r"[0-9a-f]{64}", journal["fingerprint"])
            or type(journal.get("started_at")) not in {int, float} or not math.isfinite(journal["started_at"])
            or journal["started_at"] < 0 or not isinstance(journal.get("recipients"), list)):
        raise ValueError("This saved signing request needs a current status check before recovery.")
    try:
        if not uuid.UUID(str(journal.get("attempt_id") or "")).int:
            raise ValueError
    except (ValueError, TypeError, AttributeError):
        raise ValueError("This saved signing attempt could not be confirmed.") from None
    if require_fingerprint and data.get("expectedRequestFingerprint") != journal["fingerprint"]:
        raise ValueError("The saved signing request changed. Review it again before recovery.")
    return journal


def _representation_recovery_fingerprint(user, agreement, context, pdf, recipients, journal):
    value = {"review": _representation_signing_review_fingerprint(user, agreement, context, pdf, recipients),
        "document": agreement["signwell_document_id"], "request": journal["fingerprint"],
        "attempt": journal["attempt_id"], "phase": journal["phase"], "started_at": journal["started_at"]}
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()).hexdigest()


async def _native_representation_signing_recovery(user, data, *, include_pdf=False, send=False, _native_listing=False, _native_amendment=False):
    protocol = "nativeAmendmentSigningReviewVersion" if _native_amendment else "nativeListingSigningReviewVersion" if _native_listing else "reviewProtocolVersion"
    if type(data.get(protocol)) is not int or data[protocol] != 1:
        raise ValueError("Review this saved request before recovery.")
    if any(key in data for key in ("clientEmails", "brokerSigner", "formSourceId", "documentPackage")):
        raise ValueError("An existing signing request cannot change its documents or contacts.")
    try:
        agreement_id = str(uuid.UUID(str(data.get("agreementId") or "")))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose an existing saved agreement.") from None
    rows = await _get("hof_standalone_agreements?"
        f"id=eq.{urllib.parse.quote(agreement_id)}&agent_user_id=eq.{urllib.parse.quote(user['id'])}"
        "&status=in.(draft,failed)&select=id,agent_user_id,form_code,agreement_data,signwell_document_id,updated_at&limit=1")
    if (not rows or rows[0].get("id") != agreement_id or rows[0].get("agent_user_id") != user["id"]
            or rows[0].get("form_code") not in ({"TREC-39-11"} if _native_amendment else TXR_LISTING_FORM_CODES if _native_listing else {TXR_1507_FORM_CODE, TXR_1501_FORM_CODE})):
        raise PermissionError("This existing representation request is unavailable. Check its status.")
    agreement = rows[0]
    journal = _native_representation_recovery_journal(agreement, data, require_fingerprint=include_pdf or send)
    emails = (agreement.get("agreement_data") or {}).get("client_emails")
    if not isinstance(emails, list) or not emails or any(not isinstance(value, str) for value in emails):
        raise ValueError("The saved signing contacts could not be confirmed.")
    trusted = {"agreementId": agreement_id, protocol: 1, "recoveryProtocolVersion": 1,
        "expectedAgreementVersion": data["expectedAgreementVersion"], "expectedDocumentId": data["expectedDocumentId"],
        "expectedRequestFingerprint": journal["fingerprint"], "clientEmails": emails,
        "confirmedRecipients": data.get("confirmedRecipients") if send else journal["recipients"],
        "confirmedPacketFingerprint": data.get("confirmedPacketFingerprint"),
        **({"nativeAmendmentDeliveryVersion": 1} if _native_amendment else {"nativeListingDeliveryVersion": 1, "confirmedReviewFingerprint": data.get("confirmedReviewFingerprint")} if _native_listing else {})}
    if send:
        return await _send_txr_agreement_for_signature(user, trusted, _native_recovery=True, **({"_native_amendment":True} if _native_amendment else {"_native_listing":True} if _native_listing else {}))
    plan = await _send_txr_agreement_for_signature(user, trusted, _prepare_only=True, _native_recovery=True, **({"_native_amendment":True} if _native_amendment else {"_native_listing":True} if _native_listing else {}))
    document_id = plan["agreement"]["signwell_document_id"]
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.get("https://www.signwell.com/api/v1/documents/" + urllib.parse.quote(document_id, safe=""),
            headers={"X-Api-Key": SIGNWELL_API_KEY}, follow_redirects=False)
    if response.status_code != 200:
        raise signwell_delivery.DeliveryPending("The existing request could not be checked. Nothing was sent.")
    document = signwell_delivery.verify_document_identity(response.json(), document_id, journal["fingerprint"])
    if signwell_delivery.document_state(document) != "draft":
        raise ValueError("This request's signing status changed. Check status before continuing.")
    if not _tracked_signwell_fields_match(document, plan["payload"], strict_required=True):
        raise signwell_delivery.DeliveryMismatch("The existing fields or contacts changed. Nothing was sent.")
    signwell_delivery.verify_retry_cooldown(journal)
    current = await _get(plan["query"])
    if len(current or []) != 1 or json.dumps(current[0], sort_keys=True, allow_nan=False) != json.dumps(plan["agreement"], sort_keys=True, allow_nan=False):
        raise ValueError("This saved request changed during review. Check status again.")
    if include_pdf:
        expected = data.get("confirmedPacketFingerprint")
        if not isinstance(expected, str) or not re.fullmatch(r"[0-9a-f]{64}", expected) or not secrets.compare_digest(plan["fingerprint"], expected):
            raise ValueError("The existing packet changed. Review it again before recovery.")
        if _native_listing and (not isinstance(data.get("confirmedReviewFingerprint"), str)
                or not secrets.compare_digest(plan["review_fingerprint"], data["confirmedReviewFingerprint"])):
            raise ValueError("The existing listing review changed. Review it again before recovery.")
        return plan["pdf"], {"X-HomeOfferFlow-Agreement-Id": agreement_id,
            "X-HomeOfferFlow-Agreement-Version": data["expectedAgreementVersion"],
            "X-HomeOfferFlow-Packet-Fingerprint": plan["fingerprint"],
            "X-HomeOfferFlow-Document-Id": document_id, "X-HomeOfferFlow-Request-Fingerprint": journal["fingerprint"],
            **({"X-HomeOfferFlow-Review-Fingerprint": plan["review_fingerprint"]} if _native_listing else {})}
    recipients = []
    labels = _standalone_signer_labels(plan["agreement"])
    for index, row in enumerate(plan["payload"]["recipients"]):
        recipients.append({**row, "emailEditable": False, "nameEditable": False,
            "label": labels[index] if index < len(labels) else ("Associate signer (your account)" if row["id"] == "associate" else "Broker signer")})
    return {**({"nativeListingSigningReviewVersion": 1, "nativeListingDeliveryVersion": 1,
               "reviewFingerprint": plan["review_fingerprint"]} if _native_listing else {"nativeAmendmentSigningReviewVersion": 1, "nativeAmendmentDeliveryVersion": 1} if _native_amendment else {"reviewProtocolVersion": 1}),
        "recoveryProtocolVersion": 1, "readyForDelivery": True,
        "agreementId": agreement_id, "agreementVersion": data["expectedAgreementVersion"],
        "documentId": document_id, "requestFingerprint": journal["fingerprint"],
        "formCode": agreement["form_code"], "applySigningOrder": False, "packetFingerprint": plan["fingerprint"],
        "recipients": recipients, "packet": (_native_listing_packet_summary(plan["agreement"], plan["render_context"], plan["pdf"])
            if _native_listing else _native_representation_packet_summary(plan["agreement"], plan["render_context"], plan["pdf"]))}


def _representation_signing_review_fingerprint(user, agreement, context, pdf, recipients):
    proof = {"version": agreement["updated_at"],
        "packet": _representation_packet_confirmation(user, agreement, context),
        "pdf": hashlib.sha256(pdf).hexdigest(),
        "recipients": [{"id": row["id"], "name": row["name"], "email": row["email"].strip().casefold()}
                       for row in recipients]}
    return hashlib.sha256(json.dumps(proof, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()).hexdigest()


def _native_listing_packet_summary(agreement, context, pdf):
    manifest = context["listing_packet"]
    pages = len(PdfReader(BytesIO(pdf)).pages)
    if pages != manifest["page_count"] or not 1 <= pages <= 1000:
        raise ValueError("The listing packet could not be confirmed.")
    actions = []
    if agreement["form_code"] == TXR_1102_FORM_CODE:
        actions = [action for row in manifest["included"] for action in row.get("remaining_actions", [])]
        if any(row["code"] == "C" for row in manifest["included"]):
            actions.append("Lead pamphlet and report delivery remain separate from this signing packet.")
    return {"pageCount": pages,
        "included": [{"code": row["code"], "label": row["label"], "startPage": row["start_page"],
            "endPage": row["end_page"], "informationOnly": row["code"] == "A"} for row in manifest["included"]],
        "pending": [{key: row[key] for key in ("code", "label", "reason") if key in row} for row in manifest["pending"]],
        "otherDocuments": manifest["other_documents"], "remainingActions": list(dict.fromkeys(actions))}


def _listing_signing_review_fingerprint(user, agreement, context, recipients):
    proof = {"packet": _listing_packet_confirmation(user, agreement, context), "version": agreement["updated_at"],
        "recipients": [{"id": row["id"], "name": row["name"], "email": row["email"].strip().casefold()} for row in recipients]}
    return hashlib.sha256(json.dumps(proof, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()).hexdigest()


def _listing_recovery_fingerprint(user, agreement, context, recipients, journal):
    value = {"review": _listing_signing_review_fingerprint(user, agreement, context, recipients),
        "document": agreement["signwell_document_id"], "request": journal["fingerprint"],
        "attempt": journal["attempt_id"], "phase": journal["phase"], "started_at": journal["started_at"]}
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()).hexdigest()


def _native_amendment_delivery_enabled():
    return (os.environ.get('ENABLE_NATIVE_AMENDMENT_DELIVERY') == 'true'
            and TXR_SIGNING_ENABLED and SIGNWELL_ENABLED and bool(SIGNWELL_API_KEY))


async def _native_amendment_signing_delivery(user, data):
    from lib.native_amendment_delivery import validate
    validate(data, 'send')
    if not _native_amendment_delivery_enabled():
        raise PermissionError('Amendment signature delivery is unavailable. Your saved document is unchanged.')
    return await _send_txr_agreement_for_signature(user, data, _native_amendment=True)


async def _native_amendment_signing_recovery(user, data, *, include_pdf=False, send=False):
    from lib.native_amendment_delivery import validate
    validate(data, 'recover' if send else 'preview' if include_pdf else 'review')
    if not _native_amendment_delivery_enabled():
        raise PermissionError('Amendment signing recovery is unavailable. Keep the existing saved request.')
    return await _native_representation_signing_recovery(user, data, include_pdf=include_pdf, send=send, _native_amendment=True)


async def _native_listing_signing_recovery(user, data, *, include_pdf=False, send=False):
    required = {"action", "nativeListingDeliveryVersion", "nativeListingSigningReviewVersion", "recoveryProtocolVersion", "agreementId", "expectedAgreementVersion", "expectedDocumentId"}
    if include_pdf or send:
        required |= {"expectedRequestFingerprint", "confirmedPacketFingerprint", "confirmedReviewFingerprint"}
    if send:
        required |= {"confirmed", "confirmedRecipients"}
    if set(data) != required or any(type(data.get(key)) is not int or data[key] != 1 for key in ("nativeListingDeliveryVersion", "nativeListingSigningReviewVersion", "recoveryProtocolVersion")) or send and data.get("confirmed") is not True:
        raise ValueError("Review this existing listing request before recovery. Its documents and contacts cannot change.")
    if (include_pdf or send) and any(not isinstance(data.get(key), str) or not re.fullmatch(r"[0-9a-f]{64}", data[key]) for key in ("expectedRequestFingerprint", "confirmedPacketFingerprint", "confirmedReviewFingerprint")):
        raise ValueError("Review the current existing listing packet before recovery.")
    return await _native_representation_signing_recovery(user, data, include_pdf=include_pdf, send=send, _native_listing=True)


async def _native_listing_signing_review(user, data, *, include_pdf=False):
    """Read-only exact listing packet/contact review; never creates or sends."""
    allowed = {"action", "nativeListingSigningReviewVersion", "agreementId", "expectedAgreementVersion", "clientEmails", "brokerSigner"}
    if include_pdf:
        allowed |= {"confirmedPacketFingerprint", "confirmedReviewFingerprint"}
    if (set(data) - allowed or type(data.get("nativeListingSigningReviewVersion")) is not int
            or data["nativeListingSigningReviewVersion"] != 1):
        raise ValueError("Refresh this listing before reviewing delivery.")
    if not TXR_SIGNING_ENABLED or not SIGNWELL_ENABLED or not SIGNWELL_API_KEY:
        raise PermissionError("Signature sending is not available right now. Your document is saved for review.")
    if "clientEmails" in data and (not isinstance(data["clientEmails"], list) or not data["clientEmails"]):
        raise ValueError("Provide one valid signing email for each signer.")
    if "brokerSigner" in data and "clientEmails" not in data:
        raise ValueError("Review all signing contacts together.")
    if include_pdf and "clientEmails" not in data:
        raise ValueError("Confirm the signing contacts before opening the delivery packet.")
    review, pdf = await _standalone_signing_recipient_preview(user, data.get("agreementId"),
        review_packet=True, expected_version=data.get("expectedAgreementVersion"), _include_pdf=True,
        _client_emails=data.get("clientEmails"), _broker_signer=data.get("brokerSigner"), _native_listing=True)
    if not include_pdf:
        return review
    for key, actual in (("confirmedPacketFingerprint", review["packetFingerprint"]), ("confirmedReviewFingerprint", review["reviewFingerprint"])):
        expected = data.get(key)
        if not isinstance(expected, str) or not re.fullmatch(r"[0-9a-f]{64}", expected) or not secrets.compare_digest(actual, expected):
            raise ValueError("The listing packet or contacts changed. Review them again before continuing.")
    return pdf, {"X-HomeOfferFlow-Agreement-Id": review["agreementId"],
        "X-HomeOfferFlow-Agreement-Version": review["agreementVersion"],
        "X-HomeOfferFlow-Packet-Fingerprint": review["packetFingerprint"],
        "X-HomeOfferFlow-Review-Fingerprint": review["reviewFingerprint"]}


async def _native_representation_signing_review(user, data, *, include_pdf=False):
    if type(data.get("reviewProtocolVersion")) is not int or data["reviewProtocolVersion"] != 1:
        raise ValueError("Refresh this document before reviewing its signers.")
    if not isinstance(data.get("clientEmails"), list) or not data["clientEmails"]:
        raise ValueError("Provide one valid signing email for each signer.")
    if not TXR_SIGNING_ENABLED or not SIGNWELL_ENABLED or not SIGNWELL_API_KEY:
        raise PermissionError("Signature sending is not available right now. Your document is saved for review.")
    review, pdf = await _standalone_signing_recipient_preview(user, data.get("agreementId"),
        review_packet=True, expected_version=data.get("expectedAgreementVersion"), _include_pdf=True,
        _client_emails=data["clientEmails"], _broker_signer=data.get("brokerSigner"))
    if include_pdf:
        expected = data.get("confirmedPacketFingerprint")
        if not isinstance(expected, str) or not re.fullmatch(r"[0-9a-f]{64}", expected) or not secrets.compare_digest(review["packetFingerprint"], expected):
            raise ValueError("The packet or contacts changed. Review them again before continuing.")
        return pdf, {"X-HomeOfferFlow-Agreement-Id": review["agreementId"],
            "X-HomeOfferFlow-Agreement-Version": review["agreementVersion"],
            "X-HomeOfferFlow-Packet-Fingerprint": review["packetFingerprint"]}
    return review


async def _representation_signing_review_pdf(user, agreement_id, expected_version, expected_fingerprint):
    if not re.fullmatch(r"[0-9a-f]{64}", str(expected_fingerprint or "")):
        raise ValueError("Review the current signing packet first.")
    review, pdf = await _standalone_signing_recipient_preview(user, agreement_id,
        review_packet=True, expected_version=expected_version, _include_pdf=True)
    if review["packetFingerprint"] != expected_fingerprint:
        raise ValueError("The packet changed. Review it again before continuing.")
    return pdf, {"X-HomeOfferFlow-Agreement-Id": review["agreementId"],
        "X-HomeOfferFlow-Agreement-Version": review["agreementVersion"],
        "X-HomeOfferFlow-Packet-Fingerprint": review["packetFingerprint"]}


def _validate_confirmed_signing_recipients(recipients, confirmed):
    """Do not deliver to a contact that differs from the displayed send list."""
    def normalized(rows):
        if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
            return None
        return [
            (str(row.get("id") or "").strip(), str(row.get("name") or "").strip(),
             str(row.get("email") or "").strip().casefold())
            for row in rows
        ]

    if normalized(confirmed) != normalized(recipients):
        raise ValueError("The signing contacts have changed. Reopen Send for signature to review the current recipients.")
    emails = [str(recipient.get("email") or "").strip().casefold() for recipient in recipients]
    if len(set(emails)) != len(emails):
        raise ValueError("Each signer, including the agent or broker, must use a different signing email.")


def _signwell_send_options(payload):
    from lib.signwell_request import send_options
    return send_options(payload)


def _tracked_signature_journal(record, data_field="agreement_data"):
    value = record.get(data_field) if data_field == "signwell_delivery_journal" else (record.get(data_field) or {}).get(signwell_delivery.JOURNAL_KEY)
    return value if isinstance(value, dict) and value.get("version") == 1 else None


async def _reserve_owned_signing_sources(user, table, record, context):
    """Reserve saved forms atomically before any provider creation or recovery."""
    disclosures = []
    if table == "hof_standalone_agreements":
        sources = [{"id": record.get("id"), "updated_at": record.get("updated_at")}]
        package_id = None
    elif table == "hof_seller_disclosure_drafts":
        sources = []
        disclosures = [{"id": record.get("id"), "updated_at": record.get("updated_at"),
                        "review_content_revision": record.get("review_content_revision"),
                        "review_render_revision": record.get("seller_review_render_revision")}]
        package_id = None
    elif table == "hof_custom_document_packages":
        sources = context.get("signing_sources")
        disclosures = context.get("disclosure_signing_sources", [])
        package_id = record.get("id")
    else:
        return
    if (not isinstance(sources, list) or not isinstance(disclosures, list)
            or not 1 <= len(sources) + len(disclosures) <= 8
            or any(not isinstance(item, dict) or set(item) != {"id", "updated_at"}
                   or not isinstance(item.get("updated_at"), str) or not item["updated_at"]
                   for item in sources)
            or any(not isinstance(item, dict)
                   or set(item) != {"id", "updated_at", "review_content_revision", "review_render_revision"}
                   or not isinstance(item.get("updated_at"), str) or not item["updated_at"]
                   or not isinstance(item.get("review_render_revision"), str)
                   or not 1 <= len(item["review_render_revision"]) <= 200
                   for item in disclosures)):
        raise signwell_delivery.DeliveryPending("The saved form versions could not be confirmed. Reopen the document review before sending.")
    try:
        owner = str(uuid.UUID(str(user.get("id") or "")))
        normalized_package = str(uuid.UUID(str(package_id))) if package_id is not None else None
        normalized_sources = [{"id": str(uuid.UUID(str(item["id"]))), "updated_at": item["updated_at"]}
                              for item in sources]
        normalized_disclosures = [
            {"id": str(uuid.UUID(str(item["id"]))), "updated_at": item["updated_at"],
             "review_content_revision": str(uuid.UUID(str(item["review_content_revision"]))),
             "review_render_revision": item["review_render_revision"]} for item in disclosures]
        if (len({item["id"] for item in normalized_sources}) != len(normalized_sources)
                or len({item["id"] for item in normalized_disclosures}) != len(normalized_disclosures)):
            raise ValueError()
    except (TypeError, ValueError, AttributeError):
        raise signwell_delivery.DeliveryPending("The saved signing forms could not be confirmed. Reopen their review before sending.") from None
    if normalized_disclosures:
        rpc = "hof_reserve_document_signing_sources"
        request = {"p_agent_user_id": owner, "p_package_id": normalized_package,
                   "p_agreements": normalized_sources, "p_disclosures": normalized_disclosures}
    else:
        rpc = "hof_reserve_signing_sources"
        request = {"p_agent_user_id": owner, "p_package_id": normalized_package,
                   "p_sources": normalized_sources}
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.post(f"{SUPABASE_URL}/rest/v1/rpc/{rpc}",
                headers=_headers(), json=request)
        if response.status_code >= 300:
            try:
                code = response.json().get("code")
            except (ValueError, TypeError, AttributeError):
                code = None
            if code in {"40001", "55000"}:
                raise signwell_delivery.DeliveryMismatch("Please review the current forms before sending. A saved form changed after your last review.")
            if response.status_code == 409 or code in {"23505", "42501"}:
                raise signwell_delivery.DeliveryMismatch("Please open the form’s existing signing request or prepare a new copy. This form is already reserved or unavailable.")
            raise signwell_delivery.DeliveryPending("We couldn’t confirm the saved signing request. Check its status before trying again.")
        if response.json() is not True:
            raise signwell_delivery.DeliveryPending("We couldn’t confirm the saved signing request. Check its status before trying again.")
    except (signwell_delivery.DeliveryPending, signwell_delivery.DeliveryMismatch):
        raise
    except Exception:
        raise signwell_delivery.DeliveryPending("We couldn’t confirm the saved signing request. Check its status before trying again.") from None


def _tracked_signwell_fields_match(document, payload, *, strict_required=False):
    if not _signwell_document_matches_signing_request(document, payload.get("fields") or [], payload.get("recipients") or []):
        return False
    if strict_required:
        actual = {str(field.get("api_id") or "").strip(): field for group in document["fields"] for field in group}
        for group in payload.get("fields") or []:
            for field in group:
                returned = actual.get(str(field.get("api_id") or "").strip(), {})
                if "required" in field and (type(field["required"]) is not bool
                        or type(returned.get("required")) is not bool
                        or returned["required"] is not field["required"]):
                    return False
    if strict_required or payload.get("checkbox_groups") or payload.get("conditional_rules"):
        from lib.signwell_controls import controls_match
        return controls_match(document, payload.get("fields") or [], payload.get("checkbox_groups") or [],
                              payload.get("conditional_rules") or [])
    return True


async def _deliver_tracked_signwell_request(user, table, record, data_field, prepared_data, payload, context, *, strict_required=False, reserve_creation=False):
    """Adapt the coordinator to owner/version-scoped PostgREST writes."""
    if table not in {"hof_standalone_agreements", "hof_seller_disclosure_drafts", "hof_custom_document_packages"}:
        raise ValueError("Unsupported signing record.")
    current = dict(record)
    document_id = str(record.get("signwell_document_id") or "")
    journal = _tracked_signature_journal(record, data_field)
    signing_headers = {"X-Api-Key": SIGNWELL_API_KEY, "Content-Type": "application/json"}
    base_query = (f"id=eq.{urllib.parse.quote(str(record['id']), safe='')}"
                  f"&agent_user_id=eq.{urllib.parse.quote(user['id'], safe='')}")
    prepared_data = {key: value for key, value in prepared_data.items()
                     if key != signwell_delivery.JOURNAL_KEY}

    async def checkpoint(doc_id, attempt):
        if not current.get("updated_at"):
            return False
        previous_id = str(current.get("signwell_document_id") or "")
        allowed_statuses = "draft,ready_for_review,failed" if table == "hof_custom_document_packages" else "draft,failed"
        query = base_query + f"&status=in.({allowed_statuses})"
        query += (f"&signwell_document_id=eq.{urllib.parse.quote(previous_id, safe='')}"
                  if previous_id else "&signwell_document_id=is.null")
        query += f"&updated_at=eq.{urllib.parse.quote(str(current['updated_at']), safe='')}"
        if table == "hof_custom_document_packages":
            query += (f"&version=eq.{urllib.parse.quote(str(current.get('version') or ''), safe='')}"
                      f"&select=id,updated_at,status,signwell_document_id,{data_field},version,content_fingerprint")
        else:
            query += f"&select=id,updated_at,status,signwell_document_id,{data_field}"
        body = {"status": "draft", "signwell_document_id": doc_id,
                "updated_at": datetime.now(timezone.utc).isoformat(),
                data_field: (attempt if data_field == "signwell_delivery_journal"
                             else {**prepared_data, signwell_delivery.JOURNAL_KEY: attempt})}
        if table == "hof_custom_document_packages":
            body["version"] = int(current.get("version") or 0) + 1
            body["content_fingerprint"] = attempt.get("fingerprint")
            # Keep exact source order privately for UUID-only native recovery.
            # Existing journals without it can still use explicit selected IDs
            # verified against their original semantic fingerprint.
            body[data_field] = {**attempt, 'package_sources': {'version': 1,
                'agreement_ids': [item['id'] for item in context.get('signing_sources', [])],
                'disclosure_ids': [item['id'] for item in context.get('disclosure_signing_sources', [])]}}
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.patch(f"{SUPABASE_URL}/rest/v1/{table}?{query}",
                                          headers={**_headers(), "Prefer": "return=representation"}, json=body)
        if response.status_code >= 300:
            raise RuntimeError("The signature checkpoint could not be saved.")
        rows = response.json()
        if (not isinstance(rows, list) or len(rows) != 1 or rows[0].get("id") != record["id"]
                or rows[0].get("signwell_document_id") != doc_id or not rows[0].get("updated_at")):
            return False
        current.update(rows[0])
        return True

    async def create(body):
        from lib.signwell_metadata import provider_payload
        wire_body = provider_payload(body)
        if reserve_creation:
            fingerprint = (body.get("metadata") or {}).get(signwell_delivery.FINGERPRINT_KEY)
            if not isinstance(fingerprint, str) or not re.fullmatch(r"[0-9a-f]{64}", fingerprint):
                raise signwell_delivery.DeliveryPending("The signing request could not be reserved. Nothing was sent.")
            attempt = {"version": 1, "document_id": "", "fingerprint": fingerprint,
                "phase": "creating", "attempt_id": str(uuid.uuid4()),
                "started_at": datetime.now(timezone.utc).timestamp(), "recipients": body["recipients"]}
            try:
                reserved = await checkpoint(None, attempt)
            except Exception:
                raise signwell_delivery.DeliveryPending("The signing request creation attempt could not be confirmed. Check this saved request before trying again.") from None
            if reserved is not True:
                raise signwell_delivery.DeliveryPending("Another update is handling this signing request. Check its status before trying again.")
        async with httpx.AsyncClient(timeout=45) as client:
            response = await client.post("https://www.signwell.com/api/v1/documents", headers=signing_headers, json=wire_body)
        if response.status_code not in {200, 201, 202}:
            if response.status_code in SIGNWELL_RETRYABLE_HTTP_STATUSES:
                raise SignatureDeliveryUnavailable(f"Private document creation failed (HTTP {response.status_code}).")
            raise signwell_delivery.DeliveryUnsent("The signing service could not prepare this request. No invitation was requested.")
        return response.json()

    async def inspect(doc_id):
        async with httpx.AsyncClient(timeout=45) as client:
            response = await client.get(f"https://www.signwell.com/api/v1/documents/{urllib.parse.quote(doc_id, safe='')}", headers=signing_headers)
        if response.status_code != 200:
            raise RuntimeError("Signature status is temporarily unavailable.")
        return response.json()

    async def send(doc_id, body):
        from lib.signwell_metadata import provider_payload
        wire_body = provider_payload(_signwell_send_options(body))
        async with httpx.AsyncClient(timeout=45) as client:
            response = await client.post(f"https://www.signwell.com/api/v1/documents/{urllib.parse.quote(doc_id, safe='')}/send",
                                         headers=signing_headers, json=wire_body)
        if response.status_code not in {200, 201, 202}:
            raise signwell_delivery.SendRejected(response.status_code)
        return response.json()

    async def finish(doc_id, document):
        state = signwell_delivery.document_state(document)
        now = datetime.now(timezone.utc).isoformat()
        body = {"status": state, "signwell_status": str(document.get("status") or state), "updated_at": now}
        if state == "signed":
            body["signed_at"] = now
        if state in {"sent", "signed"} and not current.get("sent_at"):
            body["sent_at"] = now
        allowed_statuses = "draft,ready_for_review,failed" if table == "hof_custom_document_packages" else "draft,failed"
        query = base_query + f"&signwell_document_id=eq.{urllib.parse.quote(doc_id, safe='')}&status=in.({allowed_statuses})&select=id,status,signwell_document_id"
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.patch(f"{SUPABASE_URL}/rest/v1/{table}?{query}",
                                          headers={**_headers(), "Prefer": "return=representation"}, json=body)
        if response.status_code >= 300:
            raise RuntimeError("Signature status could not be saved.")
        rows = response.json()
        if isinstance(rows, list) and len(rows) == 1 and rows[0].get("id") == record["id"]:
            return True
        # A webhook can finish first. Never overwrite its signed/void state.
        rows = await _get(f"{table}?{base_query}&signwell_document_id=eq.{urllib.parse.quote(doc_id, safe='')}&select=id,status&limit=1")
        return bool(rows and rows[0].get("status") in {"sent", "signed", "void"})

    def matches(document, fields, recipients):
        return _tracked_signwell_fields_match(document, {**payload, "fields": fields, "recipients": recipients}, strict_required=strict_required)

    await _reserve_owned_signing_sources(user, table, record, context)
    return await signwell_delivery.deliver_verified_document(
        payload=payload, context=context, document_id=document_id, journal=journal,
        create=create, inspect=inspect, send=send, checkpoint=checkpoint, finish=finish,
        matches=matches,
    )


def _signwell_signing_urls(result):
    """Extract returned recipient signing URLs without persisting them."""
    recipients = result.get("recipients") if isinstance(result, dict) else None
    if not isinstance(recipients, list):
        return []
    urls = []
    for recipient in recipients:
        if not isinstance(recipient, dict):
            continue
        url = str(
            recipient.get("signing_url")
            or recipient.get("embedded_signing_url")
            or recipient.get("signingUrl")
            or ""
        ).strip()
        if url.startswith("https://") and url not in urls:
            urls.append(url)
    return urls


async def _send_txr_agreement_for_signature(user, data, *, _prepare_only=False, _native_recovery=False, _native_listing=False, _native_amendment=False):
    """Create one SignWell request for an owned standalone TXR draft.

    This is intentionally separate from purchase-offer signing. It rechecks
    the released source revision, draft ownership, signer plan, and recipient
    emails on every send attempt. A signed-in agent can use the shared form
    library without being assigned to a brokerage seat.
    """
    native_review = "reviewProtocolVersion" in data or _native_listing or _native_amendment
    if (_prepare_only or _native_recovery) and not (native_review and _native_recovery):
        raise ValueError("Choose an existing signing request for recovery.")
    protocol_key = "nativeAmendmentSigningReviewVersion" if _native_amendment else "nativeListingSigningReviewVersion" if _native_listing else "reviewProtocolVersion"
    if native_review and (type(data.get(protocol_key)) is not int or data[protocol_key] != 1):
        raise ValueError("Review this document and its signers before sending.")
    if not TXR_SIGNING_ENABLED:
        # This can reach an authenticated agent through a stale page or a
        # direct request. Keep the implementation detail in server logs, but
        # give the person a clear, accurate next step: their completed
        # document remains available for review.
        raise PermissionError("Signature sending is not available right now. Your document is saved for review.")
    if not SIGNWELL_ENABLED or not SIGNWELL_API_KEY:
        raise RuntimeError("SignWell signing is not configured for this environment.")
    agreement_id = str(data.get("agreementId") or "").strip()
    try:
        agreement_uuid = str(uuid.UUID(agreement_id))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose a valid private agreement draft.")
    owned_query = (
        "hof_standalone_agreements?"
        f"id=eq.{urllib.parse.quote(agreement_uuid)}"
        f"&agent_user_id=eq.{urllib.parse.quote(user['id'])}"
        "&status=in.(draft,failed)"
        "&select=id,brokerage_id,form_code,form_source_id,source_revision,client_names,agreement_data,status,signwell_document_id,updated_at,sent_at,agent_user_id"
        "&limit=1"
    )
    rows = await _get(owned_query)
    if not rows:
        raise PermissionError("That private agreement draft is unavailable or has already been sent.")
    agreement = rows[0]
    if native_review:
        if (agreement.get("id") != agreement_uuid or agreement.get("agent_user_id") != user["id"]
                or agreement.get("form_code") not in ({"TREC-39-11"} if _native_amendment else TXR_LISTING_FORM_CODES if _native_listing else {TXR_1507_FORM_CODE, TXR_1501_FORM_CODE})
                or agreement.get("status") not in {"draft", "failed"}
                or not isinstance(data.get("expectedAgreementVersion"), str)
                or data["expectedAgreementVersion"] != agreement.get("updated_at")):
            raise ValueError("This document changed. Review its current packet before sending. Nothing was sent.")
        if _native_recovery:
            journal = _native_representation_recovery_journal(agreement, data)
        elif agreement.get("signwell_document_id") or "_hof_signature_delivery" in (agreement.get("agreement_data") or {}):
            raise PermissionError("A signing request is already recorded. Check its status before continuing.")
        if (not isinstance(data.get("clientEmails"), list) or not data["clientEmails"]
                or any(not isinstance(email, str) for email in data["clientEmails"])):
            raise ValueError("Provide one valid signing email for each signer.")
        native_snapshot = json.dumps(agreement, sort_keys=True, allow_nan=False)
    if agreement.get("signwell_document_id") and not _tracked_signature_journal(agreement):
        # A provider document exists for this record, so a blind retry could
        # create duplicate invitations.  Its status must be refreshed instead.
        raise PermissionError("This signature request already has a provider record. Refresh its status before sending again.")
    form_code = str(agreement.get("form_code") or "")
    if form_code not in TXR_SIGNING_FORM_CODES:
        raise ValueError("This standalone form is not available for signing.")
    listing_answers = None
    if form_code in TXR_LISTING_FORM_CODES:
        validator = _txr1101_stored_answers if form_code == TXR_1101_FORM_CODE else _txr1102_stored_answers
        listing_answers = validator(agreement.get("agreement_data") or {},
                                                   agreement.get("client_names") or [])
        if form_code == TXR_1101_FORM_CODE and listing_answers.get("foreign_person") == "unanswered":
            raise ValueError("Confirm the seller's foreign-person status before sending. The draft remains saved for review.")
    client_names = agreement.get("client_names") or []
    client_emails = data.get("clientEmails")
    if not isinstance(client_emails, list):
        client_emails = []
    client_emails = [str(value or "").strip() for value in client_emails]
    stored_emails = (agreement.get("agreement_data") or {}).get("client_emails") or []
    if not client_emails and isinstance(stored_emails, list):
        client_emails = [str(value or "").strip() for value in stored_emails]
    if form_code == TXR_1501_FORM_CODE and not client_emails:
        legacy_email = str((agreement.get("agreement_data") or {}).get("client_email") or "").strip()
        if legacy_email:
            client_emails = [legacy_email]
    if form_code in TXR_LISTING_FORM_CODES and not client_emails:
        client_emails = [listing_answers["client_email"], listing_answers["client_email_2"]][:len(client_names)]
    if len(client_emails) != len(client_names) or any(not _valid_email(email) for email in client_emails):
        raise ValueError("Provide one valid signing email for each signer.")
    if len({email.casefold() for email in client_emails}) != len(client_emails):
        raise ValueError("Each signer must use a different signing email.")
    professional_context = {}
    recipients = await _standalone_signing_recipients(
        user, agreement, client_emails, professional_context=professional_context,
        broker_signer=data.get("brokerSigner"))
    _validate_confirmed_signing_recipients(recipients, data.get("confirmedRecipients"))
    agreement_data = dict(agreement.get("agreement_data") or {})
    if professional_context.get("broker_signer"):
        agreement_data["broker_signer"] = professional_context["broker_signer"]
    current_map_revision = _current_txr_signing_map_revision(form_code, agreement_data)
    agreement_data["client_emails"] = client_emails
    client_count = len(client_names)
    render_context = {}
    rendered = await _render_owned_representation_agreement(
        user, agreement, for_signing=True, fingerprint_context=render_context,
        professional_context=professional_context or None)
    if form_code in TXR_LISTING_FORM_CODES:
        expected_packet = _listing_packet_confirmation(user, agreement, render_context)
        confirmed_packet = data.get("confirmedPacketFingerprint")
        if not (_native_listing and _prepare_only) and (not isinstance(confirmed_packet, str) or not re.fullmatch(r"[0-9a-f]{64}", confirmed_packet)
                or not secrets.compare_digest(expected_packet, confirmed_packet)):
            raise ValueError("The document package changed. Reopen Send for signature to review its current contents. Nothing was sent.")
    if render_context.get("representation_package") and not native_review:
        expected_packet = _representation_packet_confirmation(user, agreement, render_context)
        confirmed_packet = data.get("confirmedPacketFingerprint")
        if (not isinstance(confirmed_packet, str) or not re.fullmatch(r"[0-9a-f]{64}", confirmed_packet)
                or not secrets.compare_digest(expected_packet, confirmed_packet)):
            raise ValueError("The representation packet changed. Review its current documents before sending. Nothing was sent.")
    if _native_listing:
        expected_review = (_listing_recovery_fingerprint(user, agreement, render_context, recipients, journal) if _native_recovery
                           else _listing_signing_review_fingerprint(user, agreement, render_context, recipients))
        confirmed_review = data.get("confirmedReviewFingerprint")
        if not _prepare_only and (not isinstance(confirmed_review, str) or not re.fullmatch(r"[0-9a-f]{64}", confirmed_review) or not secrets.compare_digest(expected_review, confirmed_review)):
            raise ValueError("The listing packet or contacts changed. Review them again before sending. Nothing was sent.")
    if native_review and not _native_listing:
        expected_packet = (_representation_recovery_fingerprint(user, agreement, render_context, rendered, recipients, journal)
                           if _native_recovery else _representation_signing_review_fingerprint(user, agreement, render_context, rendered, recipients))
        confirmed_packet = data.get("confirmedPacketFingerprint")
        if not _prepare_only and (not isinstance(confirmed_packet, str) or not re.fullmatch(r"[0-9a-f]{64}", confirmed_packet) or not secrets.compare_digest(expected_packet, confirmed_packet)):
            raise ValueError("The packet or contacts changed. Review them again before sending. Nothing was sent.")
    if native_review:
        current = await _get(owned_query)
        if len(current or []) != 1 or json.dumps(current[0], sort_keys=True, allow_nan=False) != native_snapshot:
            raise ValueError("This document changed. Review its current packet before sending. Nothing was sent.")
    fields = (render_context["listing_packet_fields"] if form_code in TXR_LISTING_FORM_CODES
              else render_context["representation_package_fields"] if render_context.get("representation_package")
              else _txr_signwell_fields(form_code, {"client_names": client_names, **agreement_data}, client_count,
                                        rendered_pdf=rendered))
    address_label = form_code.replace("-", " ")
    payload = {
        "test_mode": SIGNWELL_TEST_MODE,
        # Create privately first so SignWell's persisted field list can be
        # checked before an irreversible recipient email is sent.
        "draft": True,
        "reminders": True,
        "apply_signing_order": False,
        "embedded_signing": False,
        "with_signature_page": False,
        "custom_requester_name": "HomeOfferFlow",
        "name": f"HomeOfferFlow {address_label} — {agreement_uuid[:8]}",
        "subject": f"HomeOfferFlow {address_label} for signature",
        "message": (
            "Please review and sign this HomeOfferFlow Texas REALTORS® form package. "
            "HomeOfferFlow is a form-completion and signing workflow, not a law firm or brokerage. "
            "Confirm the terms with your authorized real-estate professional before signing."
        ),
        "recipients": recipients,
        "files": [{"name": f"HomeOfferFlow_{address_label.replace(' ', '_')}.pdf", "file_base64": base64.b64encode(rendered).decode("ascii")}],
        "fields": fields,
        "metadata": {
            "source": "HomeOfferFlow",
            "standalone_agreement_id": agreement_uuid,
            "form_code": form_code,
            "source_revision": str(agreement.get("source_revision") or "")[:80],
            "signing_map_revision": current_map_revision,
            **({"render_revision": render_context["render_revision"]}
               if render_context.get("render_revision") else {}),
            "test_mode": str(SIGNWELL_TEST_MODE).lower(),
        },
    }
    if form_code in TXR_LISTING_FORM_CODES:
        for name in ("checkbox_groups", "conditional_rules"):
            if render_context.get("listing_packet_" + name):
                payload[name] = render_context["listing_packet_" + name]
    fingerprint_data = {key: value for key, value in agreement_data.items()
                        if key not in {signwell_delivery.JOURNAL_KEY, "signwellStatus",
                                       "signwellDocumentId", "signwellLastStatusRefresh"}}
    delivery_context = {"owner_id": user["id"], "agreement_id": agreement_uuid,
        "form_source_id": agreement["form_source_id"], "source_revision": agreement["source_revision"],
        "client_names": client_names, "agreement_data": fingerprint_data, "render_context": render_context}
    if _native_recovery:
        signwell_delivery.verify_tracked_request(agreement["signwell_document_id"], journal,
            signwell_delivery.request_fingerprint(payload, delivery_context))
    if _prepare_only:
        return {"agreement": agreement, "pdf": rendered, "payload": payload, "context": delivery_context,
            "render_context": render_context, "fingerprint": expected_packet, "query": owned_query,
            **({"review_fingerprint": expected_review} if _native_listing else {})}
    delivery = await _deliver_tracked_signwell_request(
        user, "hof_standalone_agreements", agreement, "agreement_data", agreement_data, payload, delivery_context,
        **({"strict_required": True} if _native_recovery or _native_listing or _native_amendment else {}),
        **({"reserve_creation": True} if (_native_listing or _native_amendment) and not _native_recovery else {}))

    document_id = delivery["document_id"]
    result = delivery["document"]
    return {
        "ok": True,
        "message": delivery["message"],
        "recovered": delivery["recovered"],
        "formCode": form_code,
        "documentId": document_id,
        "status": result.get("status") or "sent",
        "testMode": SIGNWELL_TEST_MODE,
        "signingMapRevision": TXR_SIGNING_MAP_REVISIONS.get(form_code, "source-specific-v1"),
        "recipientCount": len(recipients),
        **({"recoveryProtocolVersion": 1, "requestFingerprint": journal["fingerprint"]} if _native_recovery else {}),
        **({**({"nativeListingDeliveryVersion": 1, "nativeListingSigningReviewVersion": 1,
                "reviewFingerprint": expected_review} if _native_listing else {"nativeAmendmentSigningReviewVersion": 1, "nativeAmendmentDeliveryVersion": 1} if _native_amendment else {"reviewProtocolVersion": 1}),
            "agreementId": agreement_uuid,
            "reviewedAgreementVersion": data["expectedAgreementVersion"],
            "packetFingerprint": expected_packet,
            "deliveryState": signwell_delivery.document_state(result),
            "deliveryConfirmed": signwell_delivery.document_state(result) in {"sent", "signed"}}
           if native_review else {}),
        # SignWell may omit these for email-only requests. If present, they
        # are returned only to the authenticated requester and never stored.
        "signingUrls": _signwell_signing_urls(result),
    }


async def _agent_listing_workspaces(user, workspace_id=None, limit=20):
    try:
        owner = str(uuid.UUID(str(user.get("id") or "")))
    except ValueError as exc:
        raise ValueError("Sign in again to view your listing workspaces.") from exc
    try:
        limit = max(1, min(int(limit), 50))
    except (TypeError, ValueError):
        raise ValueError("Choose a valid listing workspace limit.")
    filters = [f"agent_user_id=eq.{urllib.parse.quote(owner, safe='')}"]
    if workspace_id:
        try:
            workspace_id = str(uuid.UUID(str(workspace_id)))
        except ValueError as exc:
            raise ValueError("Choose a valid listing workspace.") from exc
        filters.append(f"id=eq.{urllib.parse.quote(workspace_id, safe='')}")
    try:
        rows = await _get(
            "hof_listing_workspaces?" + "&".join(filters)
            + "&select=id,listing_kind,property_address,seller_names,status,requested_workflows,updated_at"
            + f"&order=updated_at.desc&limit={limit}"
        )
    except json.JSONDecodeError as exc:
        raise RuntimeError("Listing workspaces are unavailable.") from exc
    if not isinstance(rows, list):
        raise RuntimeError("Listing workspaces are unavailable.")
    return rows


async def _create_listing_workspace(user, data):
    record = listing_workspace_creation.validate_listing_workspace_creation(data)
    owner = listing_workspace_creation.normalized_uuid(
        user.get("id"), "Sign in again before creating a listing workspace."
    )
    if record["seller_lead_id"]:
        lead_id = urllib.parse.quote(record["seller_lead_id"], safe="")
        owner_filter = urllib.parse.quote(owner, safe="")
        leads = await _get(
            "hof_seller_leads?"
            f"id=eq.{lead_id}&user_id=eq.{owner_filter}&select=id&limit=1"
        )
        if not leads:
            raise PermissionError("Refresh your seller leads before connecting this workspace.")

    profiles = await _get(
        "hof_profiles?"
        f"id=eq.{urllib.parse.quote(owner, safe='')}&select=brokerage_id&limit=1"
    )
    brokerage_id = None
    profile_brokerage = profiles[0].get("brokerage_id") if profiles else None
    if profile_brokerage:
        try:
            candidate = listing_workspace_creation.normalized_uuid(
                profile_brokerage, "The brokerage profile is unavailable."
            )
        except ValueError as exc:
            raise RuntimeError(str(exc))
        memberships = await _get(
            "hof_brokerage_members?"
            f"user_id=eq.{urllib.parse.quote(owner, safe='')}"
            f"&brokerage_id=eq.{urllib.parse.quote(candidate, safe='')}"
            "&status=eq.active&select=user_id&limit=1"
        )
        if memberships:
            brokerage_id = candidate

    request_id = record.pop("client_request_id", None)
    record.update(agent_user_id=owner, brokerage_id=brokerage_id, status="intake")
    if request_id:
        record["client_request_id"] = request_id
    # Older clients omit the optional column until the coordinated migration is
    # present; keyed clients start using it as soon as the migration is applied.
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.post(
            f"{SUPABASE_URL}/rest/v1/hof_listing_workspaces?"
            "select=id,brokerage_id,agent_user_id,seller_lead_id,listing_kind,property_address,seller_names,status,requested_workflows,confidential_notes,created_at,updated_at",
            headers={**_headers(), "Prefer": "return=representation"},
            json=record,
        )
    if response.status_code == 409 and record.get("client_request_id"):
        request_filter = urllib.parse.quote(record["client_request_id"], safe="")
        owner_filter = urllib.parse.quote(owner, safe="")
        existing_rows = await _get(
            "hof_listing_workspaces?"
            f"agent_user_id=eq.{owner_filter}"
            f"&client_request_id=eq.{request_filter}"
            "&select=id,brokerage_id,agent_user_id,seller_lead_id,listing_kind,property_address,seller_names,status,requested_workflows,confidential_notes,created_at,updated_at"
            "&limit=1"
        )
        existing = existing_rows[0] if isinstance(existing_rows, list) and existing_rows else None
        if not isinstance(existing, dict):
            raise RuntimeError("Could not confirm the listing workspace save attempt.")
        same_payload = (
            existing.get("seller_lead_id") == record["seller_lead_id"]
            and existing.get("listing_kind") == record["listing_kind"]
            and existing.get("property_address") == record["property_address"]
            and existing.get("seller_names") == record["seller_names"]
            and existing.get("requested_workflows") == record["requested_workflows"]
            and existing.get("confidential_notes") == record["confidential_notes"]
        )
        if not same_payload:
            raise PermissionError("This save attempt belongs to different listing details. Refresh and try again.")
        return existing
    if response.status_code >= 300:
        raise RuntimeError("Could not create the listing workspace.")
    try:
        rows = response.json()
    except ValueError as exc:
        raise RuntimeError("The listing workspace could not be confirmed.") from exc
    if not isinstance(rows, list) or len(rows) != 1 or not isinstance(rows[0], dict) or not rows[0].get("id"):
        raise RuntimeError("The listing workspace could not be confirmed.")
    return rows[0]


async def _update_listing_workspace_status(user, data):
    if set(data) != {"action", "workspaceId", "status", "expectedUpdatedAt"}:
        raise ValueError("Provide only the listing workspace and its updated status.")
    try:
        workspace_id = str(uuid.UUID(str(data.get("workspaceId") or "")))
        owner = str(uuid.UUID(str(user.get("id") or "")))
    except ValueError as exc:
        raise ValueError("Choose a valid listing workspace.") from exc
    status = data.get("status")
    if status not in ("intake", "source_pending", "draft", "ready_for_review", "archived"):
        raise ValueError("Choose a valid listing workspace status.")
    expected = data.get("expectedUpdatedAt")
    if not isinstance(expected, str) or len(expected) > 64:
        raise ValueError("Refresh the listing workspace before updating its status.")
    try:
        last_seen = datetime.fromisoformat(expected.strip().replace("Z", "+00:00"))
        if last_seen.tzinfo is None:
            raise ValueError
    except ValueError as exc:
        raise ValueError("Refresh the listing workspace before updating its status.") from exc

    filters = (
        f"id=eq.{workspace_id}&agent_user_id=eq.{owner}"
        f"&updated_at=eq.{urllib.parse.quote(last_seen.isoformat(), safe='')}"
    )
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.patch(
            f"{SUPABASE_URL}/rest/v1/hof_listing_workspaces?{filters}&select=id,status,updated_at",
            headers={**_headers(), "Prefer": "return=representation"},
            json={"status": status},
        )
    if response.status_code >= 300:
        raise RuntimeError("The listing status update could not be confirmed.")
    try:
        rows = response.json()
    except ValueError as exc:
        raise RuntimeError("The listing status update could not be confirmed.") from exc
    if rows == []:
        raise PermissionError("This listing may have changed or become unavailable. Refresh Workspaces before trying again.")
    if (not isinstance(rows, list) or len(rows) != 1 or not isinstance(rows[0], dict)
            or rows[0].get("id") != workspace_id or rows[0].get("status") != status
            or not rows[0].get("updated_at")):
        raise RuntimeError("The listing status update could not be confirmed.")
    return rows[0]


async def _owned_listing_workspace(user, workspace_id):
    normalized_id = listing_workspace_offer_comparison.normalized_uuid(
        workspace_id, "Choose a valid listing workspace."
    )
    rows = await _get(
        "hof_listing_workspaces?"
        f"id=eq.{urllib.parse.quote(normalized_id, safe='')}"
        f"&agent_user_id=eq.{urllib.parse.quote(str(user['id']), safe='')}"
        "&select=id&limit=1"
    )
    if not rows:
        raise PermissionError("That listing workspace is unavailable.")
    return normalized_id


async def _save_listing_workspace_offer_comparison(user, data):
    allowed = {"action", "workspaceId", *listing_workspace_offer_comparison.OFFER_FIELDS}
    if not isinstance(data, dict) or set(data) != allowed:
        raise ValueError("Provide only the listing workspace and offer comparison details.")
    workspace_id = await _owned_listing_workspace(user, data.get("workspaceId"))
    record = listing_workspace_offer_comparison.validate_offer_fields(
        {key: data.get(key) for key in listing_workspace_offer_comparison.OFFER_FIELDS}
    )
    record["workspace_id"] = workspace_id
    record["agent_user_id"] = str(user["id"])
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.post(
            f"{SUPABASE_URL}/rest/v1/hof_listing_workspace_offers?select=id,workspace_id,offer_label,offer_price,financing_type,seller_concessions,closing_date,option_days,contingency_notes,status,private_notes,created_at,updated_at",
            headers={**_headers(), "Prefer": "return=representation"},
            json=record,
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not save the offer comparison.")
    rows = response.json()
    if not isinstance(rows, list) or len(rows) != 1 or not rows[0].get("id"):
        raise RuntimeError("The saved offer comparison could not be confirmed.")
    return rows[0]


async def _update_listing_workspace_offer_status(user, data):
    if not isinstance(data, dict) or set(data) != {
        "action", "offerId", "workspaceId", "status", "expectedUpdatedAt"
    }:
        raise ValueError("Provide only the offer comparison and its updated status.")
    offer_id = listing_workspace_offer_comparison.normalized_uuid(
        data.get("offerId"), "Choose a valid offer comparison."
    )
    workspace_id = await _owned_listing_workspace(user, data.get("workspaceId"))
    status = data.get("status")
    if not isinstance(status, str) or status not in listing_workspace_offer_comparison.STATUSES:
        raise ValueError("Choose a valid offer comparison status.")
    expected = listing_workspace_offer_comparison.normalize_expected_updated_at(data.get("expectedUpdatedAt"))
    owner = urllib.parse.quote(str(user["id"]), safe="")
    encoded_offer = urllib.parse.quote(offer_id, safe="")
    encoded_workspace = urllib.parse.quote(workspace_id, safe="")
    rows = await _get(
        "hof_listing_workspace_offers?"
        f"id=eq.{encoded_offer}&agent_user_id=eq.{owner}&workspace_id=eq.{encoded_workspace}"
        "&select=id,updated_at&limit=1"
    )
    if not rows:
        raise PermissionError("That offer comparison is unavailable.")
    if rows[0].get("updated_at") != expected:
        raise PermissionError("This offer comparison changed in another session. Reload it before updating.")
    query = (
        f"id=eq.{encoded_offer}&agent_user_id=eq.{owner}&workspace_id=eq.{encoded_workspace}"
        f"&updated_at=eq.{urllib.parse.quote(expected, safe='')}"
    )
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.patch(
            f"{SUPABASE_URL}/rest/v1/hof_listing_workspace_offers?{query}&select=id,status,updated_at",
            headers={**_headers(), "Prefer": "return=representation"},
            json={"status": status, "updated_at": datetime.now(timezone.utc).isoformat()},
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not update the offer comparison status.")
    updated = response.json()
    if not isinstance(updated, list) or len(updated) != 1:
        raise PermissionError("This offer comparison changed in another session. Reload it before updating.")
    return updated[0]


async def _delete_listing_workspace_offer_comparison(user, data):
    if not isinstance(data, dict) or set(data) != {"action", "offerId", "workspaceId", "expectedUpdatedAt"}:
        raise ValueError("Provide only the offer comparison and its listing workspace.")
    offer_id = listing_workspace_offer_comparison.normalized_uuid(
        data.get("offerId"), "Choose a valid offer comparison."
    )
    workspace_id = await _owned_listing_workspace(user, data.get("workspaceId"))
    expected = listing_workspace_offer_comparison.normalize_expected_updated_at(data.get("expectedUpdatedAt"))
    revision = urllib.parse.quote(expected, safe="")
    owner = urllib.parse.quote(str(user["id"]), safe="")
    encoded_offer = urllib.parse.quote(offer_id, safe="")
    encoded_workspace = urllib.parse.quote(workspace_id, safe="")
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.delete(
            f"{SUPABASE_URL}/rest/v1/hof_listing_workspace_offers?"
            f"id=eq.{encoded_offer}&agent_user_id=eq.{owner}&workspace_id=eq.{encoded_workspace}&updated_at=eq.{revision}&select=id",
            headers={**_headers(), "Prefer": "return=representation"},
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not remove the offer comparison.")
    removed = response.json()
    if not isinstance(removed, list) or len(removed) != 1:
        raise PermissionError("This offer comparison changed or is unavailable. Refresh the workspace before removing it.")
    return {"id": offer_id, "removed": True}


async def _agent_listing_workspace_offer_comparisons(user, workspace_id):
    workspace_id = await _owned_listing_workspace(user, workspace_id)
    owner = urllib.parse.quote(str(user.get("id") or ""), safe="")
    rows = await _get(
        "hof_listing_workspace_offers?"
        f"workspace_id=eq.{urllib.parse.quote(workspace_id, safe='')}"
        f"&agent_user_id=eq.{owner}"
        "&select=id,workspace_id,offer_label,offer_price,financing_type,seller_concessions,closing_date,option_days,contingency_notes,status,private_notes,created_at,updated_at"
        "&order=updated_at.desc&limit=20"
    )
    return rows if isinstance(rows, list) else []


async def _agent_seller_leads(user):
    owner = listing_workspace_offer_comparison.normalized_uuid(
        user.get("id"), "Sign in again to view your seller leads."
    )
    rows = await _get(
        "hof_seller_leads?"
        f"user_id=eq.{urllib.parse.quote(owner, safe='')}"
        "&select=id,seller_type,property_address,seller_name,seller_email,asking_price,status"
        "&order=created_at.desc&limit=12"
    )
    if not isinstance(rows, list):
        raise RuntimeError("Seller leads are unavailable.")
    return rows


async def _create_seller_lead(user, data):
    record = seller_lead_creation.validate_seller_lead_creation(data)
    owner = listing_workspace_offer_comparison.normalized_uuid(
        user.get("id"), "Sign in again before saving a seller lead."
    )
    brokerage_id = await _optional_brokerage_id({"id": owner})
    record.update(user_id=owner, brokerage_id=brokerage_id, status="new")
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.post(
            f"{SUPABASE_URL}/rest/v1/hof_seller_leads?select=id",
            headers={**_headers(), "Prefer": "return=representation"},
            json=record,
        )
    if response.status_code >= 300:
        raise RuntimeError("Could not save the seller lead.")
    try:
        rows = response.json()
    except ValueError as exc:
        raise RuntimeError("The seller lead could not be confirmed.") from exc
    if not isinstance(rows, list) or len(rows) != 1 or not isinstance(rows[0], dict) or not rows[0].get("id"):
        raise RuntimeError("The seller lead could not be confirmed.")
    return rows[0]


async def _native_standalone_update_rows(query, record):
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.patch(f"{SUPABASE_URL}/rest/v1/{query}",
            headers={**_headers(), "Prefer": "return=representation"}, json=record)
    if response.status_code >= 300:
        raise RuntimeError("The saved changes could not be confirmed.")
    return response.json()


class handler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        _json(self, 200, {"status": "ok"})

    def do_GET(self):
        if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
            _json(self, 500, {"error": "Supabase env vars missing"})
            return
        try:
            import asyncio
            query = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            review_token = str((query.get("review_seller_disclosure") or [""])[0]).strip()
            review_session = str((query.get("seller_review_session") or [""])[0]).strip()
            review_pdf_session = str((query.get("seller_review_pdf") or [""])[0]).strip()
            if review_token:
                _json(self, 200, asyncio.run(_seller_review_pending(review_token)))
                return
            if review_session:
                _json(self, 200, asyncio.run(_seller_review_payload(review_session)))
                return
            if review_pdf_session:
                link, _draft = asyncio.run(_seller_review_context(review_pdf_session, allow_questionnaire=True))
                requested_revision = str((query.get("revision") or [""])[0])
                if link.get("questionnaire_enabled") and requested_revision != _draft.get("review_content_revision"):
                    raise PermissionError("The disclosure changed. Save and review the latest answers.")
                pdf = asyncio.run(_render_seller_disclosure_draft_preview(
                    None, link["draft_id"], review_context=link,
                    expected_review_revision=requested_revision if link.get("questionnaire_enabled") else None
                ))
                _pdf_response(self, pdf, "seller-disclosure-review-preview.pdf")
                return
            user = asyncio.run(_verified_user(self.headers.get("authorization", "")))
            if not user:
                _json(self, 401, {"error": "A valid signed-in session is required."})
                return
            preview_seller_disclosure = str((query.get("preview_seller_disclosure") or [""])[0]).strip()
            if preview_seller_disclosure:
                pdf = asyncio.run(_render_seller_disclosure_draft_preview(user, preview_seller_disclosure))
                _pdf_response(self, pdf, "seller-disclosure-private-draft-preview.pdf")
                return
            preview_agreement = str((query.get("preview_agreement") or [""])[0]).strip()
            if preview_agreement:
                try:
                    review_headers = None
                    if (query.get("review_packet") or [""])[0] == "1":
                        pdf, review_headers = asyncio.run(_representation_signing_review_pdf(user, preview_agreement,
                            (query.get("expected_version") or [""])[0], (query.get("packet_fingerprint") or [""])[0]))
                    else:
                        pdf = asyncio.run(_render_representation_draft_preview(user, preview_agreement))
                except PermissionError as exc:
                    _json(self, 403, {"error": str(exc)})
                    return
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                if review_headers is None:
                    _pdf_response(self, pdf, "standalone-agreement-private-draft-preview.pdf")
                else:
                    _pdf_response(self, pdf, "standalone-agreement-private-draft-preview.pdf", review_headers=review_headers)
                return
            scope = str((query.get("scope") or [""])[0]).strip().lower()
            if scope == "agent_iabs_profile":
                try:
                    document = asyncio.run(_agent_iabs_profile_metadata(user))
                except PermissionError as exc:
                    _json(self, 403, {"error": str(exc)})
                    return
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except Exception:
                    _json(self, 500, {"error": "Your saved IABS profile could not be loaded. Refresh and try again."})
                    return
                _json(self, 200, {"document": document})
                return
            if scope == "standalone_signing_recipients":
                agreement_id = str((query.get("agreement_id") or [""])[0]).strip()
                try:
                    if (query.get("review_packet") or [""])[0] == "1":
                        payload = asyncio.run(_standalone_signing_recipient_preview(user, agreement_id,
                            review_packet=True, expected_version=(query.get("expected_version") or [""])[0]))
                    else:
                        payload = asyncio.run(_standalone_signing_recipient_preview(user, agreement_id))
                except PermissionError as exc:
                    _json(self, 403, {"error": str(exc)})
                    return
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                _json(self, 200, payload)
                return
            if scope == "brokerage_form_sources":
                try:
                    payload = asyncio.run(_brokerage_form_sources_payload(user, approved_only=False))
                except PermissionError as exc:
                    _json(self, 403, {"error": str(exc)})
                    return
                _json(self, 200, payload)
                return
            if scope == "approved_brokerage_sources":
                try:
                    payload = asyncio.run(_brokerage_form_sources_payload(user, approved_only=True))
                except PermissionError as exc:
                    _json(self, 403, {"error": str(exc)})
                    return
                _json(self, 200, payload)
                return
            if scope == "agent_seller_disclosure_offer_context":
                try:
                    context = asyncio.run(_agent_seller_disclosure_offer_context(
                        user, (query.get("offer_id") or [""])[0]
                    ))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except (httpx.HTTPError, RuntimeError):
                    _json(self, 503, {"error": "Offer details are temporarily unavailable."})
                    return
                if not context:
                    _json(self, 404, {"error": "That offer is unavailable."})
                    return
                _json(self, 200, {"context": context})
                return
            if scope == "agent_offer_activity_timeline":
                pagination = {
                    key: query[key][0] for key in ("offset", "page_size") if key in query
                }
                try:
                    timeline = asyncio.run(_agent_offer_activity_timeline(
                        user, (query.get("offer_id") or [""])[0], **pagination
                    ))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except (httpx.HTTPError, RuntimeError):
                    _json(self, 503, {"error": "Offer activity is temporarily unavailable."})
                    return
                if not timeline:
                    _json(self, 404, {"error": "That offer is unavailable."})
                    return
                _json(self, 200, timeline)
                return
            if scope == "agent_listing_workspaces":
                try:
                    workspaces = asyncio.run(_agent_listing_workspaces(
                        user,
                        (query.get("workspace_id") or [""])[0],
                        (query.get("limit") or [20])[0],
                    ))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except (httpx.HTTPError, RuntimeError):
                    _json(self, 503, {"error": "We couldn’t load your listing workspaces. Refresh and try again."})
                    return
                _json(self, 200, {"workspaces": workspaces})
                return
            if scope == "agent_listing_workspace_offers":
                try:
                    offers = asyncio.run(_agent_listing_workspace_offer_comparisons(
                        user, (query.get("workspace_id") or [""])[0]
                    ))
                except PermissionError:
                    _json(self, 404, {"error": "That listing workspace is unavailable."})
                    return
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except (httpx.HTTPError, RuntimeError):
                    _json(self, 503, {"error": "We couldn’t load the offer comparisons. Refresh the workspace and try again."})
                    return
                _json(self, 200, {"offers": offers})
                return
            if scope == "agent_offer_source":
                try:
                    source = asyncio.run(_agent_offer_source(
                        user, (query.get("offer_id") or [""])[0]
                    ))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except (httpx.HTTPError, RuntimeError):
                    _json(self, 503, {"error": "The saved offer is temporarily unavailable."})
                    return
                if not source:
                    _json(self, 404, {"error": "That offer is unavailable."})
                    return
                _json(self, 200, source)
                return
            if scope == "native_contract_timeline":
                try:
                    result = asyncio.run(_native_contract_timeline(user, (query.get('offer_id') or [''])[0]))
                except (ValueError, PermissionError):
                    _json(self, 404, {'error': 'This contract timeline is unavailable.'})
                    return
                except Exception:
                    _json(self, 503, {'error': 'The contract timeline could not be loaded. Try again.'})
                    return
                _json(self, 200, result)
                return
            if scope == "agent_offer_detail":
                try:
                    detail = asyncio.run(_agent_offer_detail(
                        user, (query.get("offer_id") or [""])[0]
                    ))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except (httpx.HTTPError, RuntimeError):
                    _json(self, 503, {"error": "Offer details are temporarily unavailable."})
                    return
                if not detail:
                    _json(self, 404, {"error": "That offer is unavailable."})
                    return
                _json(self, 200, detail)
                return
            if scope == "agent_offer_history":
                view = {"view": query["view"][0]} if "view" in query else {}
                try:
                    history = asyncio.run(_agent_offer_history(
                        user,
                        (query.get("offset") or ["0"])[0],
                        (query.get("limit") or ["25"])[0],
                        **view,
                    ))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except (httpx.HTTPError, RuntimeError):
                    _json(self, 503, {"error": "Offer history is temporarily unavailable."})
                    return
                _json(self, 200, history)
                return
            if scope == "agent_seller_leads":
                try:
                    leads = asyncio.run(_agent_seller_leads(user))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except (httpx.HTTPError, RuntimeError):
                    _json(self, 503, {"error": "We couldn’t load your seller list. Refresh the workspace and try again."})
                    return
                _json(self, 200, {"sellerLeads": leads})
                return
            if scope == "seller_disclosure_drafts":
                rows = asyncio.run(_get(
                    "hof_seller_disclosure_drafts?"
                    f"agent_user_id=eq.{urllib.parse.quote(user['id'])}"
                    "&select=id,listing_workspace_id,disclosure_source_id,water_source_id,property_address,seller_names,buyer_names,response_data,water_rights_data,status,signwell_status,signwell_document_id,signature_offer_id,sent_at,signed_at,disclosure_source_revision,water_source_revision,seller_review_attested,created_at,updated_at"
                    "&order=updated_at.desc&limit=100"
                ))
                review_links = asyncio.run(_get_optional(
                    "hof_seller_disclosure_review_links?"
                    f"agent_user_id=eq.{urllib.parse.quote(user['id'])}"
                    "&select=draft_id,seller_email,seller_name,seller_index,expires_at,revoked_at,viewed_at,verified_at,seller_attested_at,created_at"
                    "&order=created_at.desc&limit=300"
                ))
                links_by_draft = {}
                for link in review_links:
                    links_by_draft.setdefault(str(link.get("draft_id") or ""), []).append({
                        "sellerEmail": link.get("seller_email"),
                        "sellerName": link.get("seller_name"),
                        "sellerIndex": link.get("seller_index"),
                        "expiresAt": link.get("expires_at"),
                        "revokedAt": link.get("revoked_at"),
                        "viewedAt": link.get("viewed_at"),
                        "verifiedAt": link.get("verified_at"),
                        "sellerAttestedAt": link.get("seller_attested_at"),
                        "createdAt": link.get("created_at"),
                    })
                for row in rows:
                    links = links_by_draft.get(str(row.get("id") or ""), [])
                    attempt = _tracked_signature_journal(row, "response_data")
                    row["canRetrySavedRequest"] = bool(row.get("signwell_document_id") and row.get("status") == "draft" and attempt)
                    row["savedSigningRecipients"] = (attempt or {}).get("recipients", [])
                    row["response_data"] = {key: value for key, value in (row.get("response_data") or {}).items()
                                            if key != signwell_delivery.JOURNAL_KEY}
                    row["sellerReviewLinks"] = links
                    row["sellerReviewProgress"] = {
                        "requested": len(links),
                        "verified": len([link for link in links if link.get("verifiedAt")]),
                        "attested": len([link for link in links if link.get("sellerAttestedAt")]),
                    }
                _json(self, 200, {"drafts": rows})
                return
            if scope == "txr1101_context":
                _json(self, 200, asyncio.run(_txr1101_notice_context(user)))
                return
            if scope == "native_listing_draft":
                try:
                    agreement = asyncio.run(_owned_native_listing_draft(user, (query.get("agreement_id") or [""])[0]))
                except (RuntimeError, httpx.HTTPError, json.JSONDecodeError):
                    _json(self, 503, {"error": "Saved listing is temporarily unavailable.", "nativeListingDraftVersion": 1})
                    return
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc), "nativeListingDraftVersion": 1})
                    return
                _json(self, 200 if agreement else 404, {"agreement": agreement, "nativeListingDraftVersion": 1})
                return
            if scope == "txr1101_draft":
                try:
                    agreement_id = str(uuid.UUID(str((query.get("agreement_id") or [""])[0])))
                except (TypeError, ValueError, AttributeError):
                    _json(self, 400, {"error": "Choose a saved listing agreement."})
                    return
                rows = asyncio.run(_get(
                    "hof_standalone_agreements?"
                    f"id=eq.{agreement_id}&agent_user_id=eq.{urllib.parse.quote(user['id'])}"
                    "&form_code=eq.TXR-1101&status=in.(draft,failed)&signwell_document_id=is.null"
                    "&select=id,form_code,form_source_id,client_names,agreement_data,status,updated_at&limit=1"
                ))
                if not rows:
                    _json(self, 404, {"error": "That unsent listing agreement is unavailable. Refresh your saved documents."})
                    return
                row = rows[0]
                answers = _txr1101_stored_answers(row.get("agreement_data"), row.get("client_names"))
                answers.pop("client_names", None)
                _json(self, 200, {"agreement": {**row, "agreement_data": answers}})
                return
            if scope == "txr1102_draft":
                try:
                    agreement_id = str(uuid.UUID(str((query.get("agreement_id") or [""])[0])))
                except (TypeError, ValueError, AttributeError):
                    _json(self, 400, {"error": "Choose a saved listing agreement."})
                    return
                rows = asyncio.run(_get(
                    "hof_standalone_agreements?"
                    f"id=eq.{agreement_id}&agent_user_id=eq.{urllib.parse.quote(user['id'])}"
                    "&form_code=eq.TXR-1102&status=in.(draft,failed)&signwell_document_id=is.null"
                    "&select=id,form_code,form_source_id,client_names,agreement_data,status,updated_at&limit=1"
                ))
                if not rows:
                    _json(self, 404, {"error": "That unsent listing agreement is unavailable. Refresh your saved documents."})
                    return
                row = rows[0]
                answers = _txr1102_stored_answers(row.get("agreement_data"), row.get("client_names"))
                answers.pop("client_names", None)
                _json(self, 200, {"agreement": {**row, "agreement_data": answers}})
                return
            if scope == "representation_agreement_source":
                try:
                    agreement = asyncio.run(_owned_representation_source(
                        user, (query.get("agreement_id") or [""])[0]))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except (RuntimeError, httpx.HTTPError):
                    _json(self, 503, {"error": "Saved representation agreement is temporarily unavailable."})
                    return
                if agreement is None:
                    _json(self, 404, {"error": "That saved representation agreement is unavailable."})
                    return
                _json(self, 200, {"agreement": agreement})
                return
            if scope == "standalone_agreements":
                try:
                    payload = asyncio.run(_standalone_agreement_page(
                        user, (query.get("offset") or ["0"])[0],
                        **({"search": query["search"][0]} if "search" in query else {})))
                except PermissionError as exc:
                    _json(self, 403, {"error": str(exc)})
                    return
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except Exception:
                    _json(self, 503, {"error": "Document history is temporarily unavailable. Please try again."})
                    return
                _json(self, 200, payload)
                return
            if scope == "platform_source_brokerages":
                try:
                    payload = asyncio.run(platform_source._active_brokerages(user))
                except PermissionError as exc:
                    _json(self, 403, {"error": str(exc)})
                    return
                _json(self, 200, payload)
                return
            if scope == "seller_leads":
                if not asyncio.run(_is_platform_admin(user)):
                    _json(self, 403, {"error": "Admin access is not enabled for this account."})
                    return
                rows = asyncio.run(_get_optional(
                    "hof_seller_leads?select=id,property_address,property_city,property_county,property_state,property_zip,"
                    "seller_name,seller_email,seller_phone,asking_price,service_level,package_name,package_price,"
                    "timeline,partner_categories,source,utm_source,utm_medium,utm_campaign,utm_content,notes,status,seller_checkout_status,seller_checkout_requested_at,seller_checkout_paid_at,created_at,updated_at&order=created_at.desc&limit=200"
                ))
                _json(self, 200, {"sellerLeads": rows})
                return
            if scope == "brokerage":
                context = asyncio.run(_brokerage_admin_context(user))
                if not context:
                    _json(self, 403, {"error": "Brokerage admin access is not enabled for this account."})
                    return
                payload = asyncio.run(_brokerage_dashboard_payload(context))
                _json(self, 200, payload)
                return
            if not asyncio.run(_is_platform_admin(user)):
                _json(self, 403, {"error": "Admin access is not enabled for this account."})
                return
            # Keep activation reporting aggregate-only. The platform dashboard already
            # has a separate, permission-checked recent-offers view; these rows are
            # intentionally limited to lifecycle fields so the funnel never needs
            # buyer, property, pricing, or document data. These reads are
            # independent, so request them concurrently rather than serially
            # consuming the browser timeout during a cold function start.
            (
                offers, agent_profiles, agent_lifecycle_offers, events, subs,
                brokerages, brokerage_invites, all_partner_leads, seller_leads,
                partner_placements,
            ) = asyncio.run(_get_dashboard_datasets(
                ("hof_offers?select=*&order=created_at.desc&limit=100", False),
                ("hof_agent_profiles?select=user_id,agent_name,license_number,agent_email,agent_phone,brokerage_name&limit=2000", True),
                ("hof_offers?role=eq.agent&deleted_at=is.null&select=user_id,status,signwell_status,created_at,updated_at&limit=2000", True),
                ("hof_offer_events?select=*&order=created_at.desc&limit=2000", False),
                ("hof_subscriptions?select=*&order=created_at.desc&limit=50", False),
                ("hof_brokerages?select=*&order=created_at.desc&limit=50", False),
                ("hof_brokerage_invites?select=status,created_at,accepted_at,expires_at&order=created_at.desc&limit=2000", True),
                ("hof_partner_leads?select=*&order=created_at.desc&limit=100", True),
                ("hof_seller_leads?select=id,property_address,property_city,property_county,property_state,property_zip,seller_name,seller_email,seller_phone,asking_price,service_level,package_name,package_price,timeline,partner_categories,source,utm_source,utm_medium,utm_campaign,utm_content,notes,status,seller_checkout_status,seller_checkout_requested_at,seller_checkout_paid_at,created_at,updated_at&order=created_at.desc&limit=200", True),
                ("hof_partner_placements?select=id,source_lead_id,partner_type,partner_name,website_url,logo_url,market_area,placement_tier,monthly_fee,is_active,created_at,activated_at,agreement_confirmed_at&brokerage_id=is.null&order=created_at.desc&limit=100", True),
            ))
            # Test-mode Stripe records are useful QA evidence but must never
            # appear as paid partners, onboarding gaps, or follow-up work in
            # the live operations dashboard.
            sandbox_partner_lead_count = len([
                lead for lead in all_partner_leads if _is_sandbox_partner_lead(lead)
            ])
            partner_leads = [
                lead for lead in all_partner_leads if not _is_sandbox_partner_lead(lead)
            ]
            partner_leads, partner_placements = annotate_partner_operations(partner_leads, partner_placements)
            active_partner_source_lead_ids = {
                str(placement.get("source_lead_id") or "")
                for placement in partner_placements
                if placement.get("is_active") and placement.get("source_lead_id")
            }
            # Agreement confirmation is recorded with the public placement at
            # activation time.  Include that canonical record when reporting
            # paid-partner agreement coverage, while retaining the legacy
            # lead-level fields for any earlier records.
            agreement_confirmed_source_lead_ids = {
                str(placement.get("source_lead_id") or "")
                for placement in partner_placements
                if placement.get("source_lead_id") and placement.get("agreement_confirmed_at")
            }
            partner_leads_by_id = {
                str(lead.get("id") or ""): lead
                for lead in partner_leads
                if lead.get("id")
            }
            active_paid_partner_source_lead_ids = {
                lead_id for lead_id in active_partner_source_lead_ids
                if is_paid_partner(partner_leads_by_id.get(lead_id))
            }
            partner_activation_durations = []
            for placement in partner_placements:
                if not placement.get("is_active"):
                    continue
                lead = partner_leads_by_id.get(str(placement.get("source_lead_id") or ""))
                if not is_paid_partner(lead):
                    continue
                created_at = _parse_timestamp((lead or {}).get("created_at"))
                activated_at = _parse_timestamp(placement.get("activated_at"))
                if created_at and activated_at and activated_at >= created_at:
                    partner_activation_durations.append((activated_at - created_at).total_seconds() / 86400)
            partner_activation_avg_days = round(
                sum(partner_activation_durations) / len(partner_activation_durations), 1
            ) if partner_activation_durations else 0
            paid_partner_activation_queue = [
                lead for lead in partner_leads
                if is_paid_partner(lead)
                and str(lead.get("status") or "").lower() not in {"declined", "waitlist"}
                and str(lead.get("id") or "") not in active_partner_source_lead_ids
            ]
            # Put the oldest paid applications first so admin follow-up starts
            # with the revenue most at risk of going stale.
            paid_partner_activation_queue.sort(
                key=lambda lead: _parse_timestamp(lead.get("created_at"))
                or datetime.max.replace(tzinfo=timezone.utc)
            )
            now = datetime.now(timezone.utc)
            for lead in partner_leads:
                if str(lead.get('partner_program') or '').lower() == 'beta' and lead.get('has_active_placement'):
                    lead['activation_readiness'] = _partner_activation_readiness(lead, now)
            for lead in paid_partner_activation_queue:
                lead["activation_readiness"] = _partner_activation_readiness(lead, now)
            paid_partner_lead_count = len([
                lead for lead in partner_leads
                if is_paid_partner(lead)
            ])
            partner_onboarding_ready_count = len([
                lead for lead in partner_leads
                if is_paid_partner(lead)
                and str(lead.get("onboarding_status") or "").lower() in {"ready", "complete", "completed"}
            ])
            partner_onboarding_in_progress_count = len([
                lead for lead in partner_leads
                if is_paid_partner(lead)
                and str(lead.get("onboarding_status") or "").lower() == "in_progress"
            ])
            partner_onboarding_completed_count = len([
                lead for lead in partner_leads
                if is_paid_partner(lead)
                and (lead.get("onboarding_completed_at") or str(lead.get("onboarding_status") or "").lower() in {"complete", "completed"})
            ])
            # A paid partner cannot complete setup without a current hashed
            # setup token. Count only this operational gap; never return the
            # token, its hash, expiry timestamp, or partner contact details.
            partner_onboarding_access_missing_count = len([
                lead for lead in partner_leads
                if is_paid_partner(lead)
                and str(lead.get("onboarding_status") or "").lower() in {"ready", "in_progress"}
                and (
                    not lead.get("onboarding_token_hash")
                    or not (expires_at := _parse_timestamp(lead.get("onboarding_token_expires_at")))
                    or expires_at <= now
                )
            ])
            paid_partner_agreement_confirmed_count = len([
                lead for lead in partner_leads
                if is_paid_partner(lead)
                and (
                    str(lead.get("partner_agreement_status") or "").lower() == "signed"
                    or
                    str(lead.get("id") or "") in agreement_confirmed_source_lead_ids
                    or
                    lead.get("agreement_confirmed_at")
                    or str(lead.get("agreement_status") or "").lower() in {"confirmed", "signed", "complete", "completed"}
                )
            ])
            paid_partner_activation_queue_aged_count = len([
                lead for lead in paid_partner_activation_queue
                if (created_at := _parse_timestamp(lead.get("created_at")))
                and created_at <= datetime.now(timezone.utc) - timedelta(days=7)
            ])
            paid_partner_activation_readiness_counts = {}
            for lead in paid_partner_activation_queue:
                code = str((lead.get("activation_readiness") or {}).get("code") or "unknown")
                paid_partner_activation_readiness_counts[code] = paid_partner_activation_readiness_counts.get(code, 0) + 1
            (
                roadmap, qa_scenarios, qa_runs, releases,
                stripe_webhook_events, resend_delivery_events, feedback,
            ) = asyncio.run(_get_dashboard_datasets(
                ("hof_roadmap_items?select=*&order=priority.asc&limit=100", False),
                ("hof_qa_scenarios?select=*&active=eq.true&order=priority.asc&limit=100", False),
                ("hof_qa_runs?select=*&order=created_at.desc&limit=50", False),
                ("hof_releases?select=*&order=created_at.desc&limit=20", False),
                ("hof_stripe_webhook_events?select=stripe_event_id,event_type,livemode,processing_state,error_code,received_at,processed_at&order=received_at.desc&limit=50", True),
                # Delivery telemetry is deliberately aggregate-only. The
                # event ledger never returns recipient, subject, message, or
                # provider email identifier to the browser.
                ("hof_resend_webhook_events?select=event_type,delivery_status,processing_state,tags,received_at&order=received_at.desc&limit=100", True),
                # Keep direct account email, user-agent, and page URL out of
                # the dashboard response; the existing feedback record stays
                # available for support workflows.
                ("hof_feedback?select=id,issue_type,calibration_scenario,message,status,role,created_at&order=created_at.desc&limit=100", True),
            ))
            # Test notes remain in the database for audit history, but the
            # live operations dashboard must not turn them into customer
            # support work or demand signals.
            feedback = [item for item in feedback if _is_live_feedback(item)]
            stripe_webhook_event_type_counts = {}
            for item in stripe_webhook_events:
                event_type = str(item.get("event_type") or "unknown").strip().lower()[:80] or "unknown"
                stripe_webhook_event_type_counts[event_type] = stripe_webhook_event_type_counts.get(event_type, 0) + 1
            resend_delivery_status_counts = {
                "sent": 0, "delivered": 0, "bounced": 0, "complained": 0,
                "suppressed": 0, "opened": 0, "clicked": 0, "other": 0,
            }
            resend_delivery_family_counts = {"seller": 0, "partner": 0, "brokerage": 0, "other": 0}
            seller_delivery_email_types = {
                "seller_plan_receipt", "seller_payment_receipt", "seller_disclosure_review",
            }
            partner_delivery_email_types = {
                "partner_application_receipt", "partner_onboarding",
            }
            brokerage_delivery_email_types = {"brokerage_invite"}
            resend_delivery_attention_count = 0
            resend_delivery_retryable_count = 0
            resend_suppression_event_counts = {"added": 0, "removed": 0}
            for item in resend_delivery_events:
                status = str(item.get("delivery_status") or "other").strip().lower()
                if status not in resend_delivery_status_counts:
                    status = "other"
                resend_delivery_status_counts[status] += 1
                event_type = str(item.get("event_type") or "").strip().lower()
                if event_type == "suppression.added":
                    resend_suppression_event_counts["added"] += 1
                    # A new team-wide suppression needs operational review,
                    # but it is not an attempted email and must not distort
                    # the terminal-email delivery-rate denominator below.
                    resend_delivery_attention_count += 1
                elif event_type == "suppression.removed":
                    resend_suppression_event_counts["removed"] += 1
                processing_state = str(item.get("processing_state") or "").strip().lower()
                if status in {"bounced", "complained", "suppressed"} or processing_state == "failed":
                    resend_delivery_attention_count += 1
                if processing_state in {"received", "failed"}:
                    resend_delivery_retryable_count += 1
                tags = item.get("tags") if isinstance(item.get("tags"), dict) else {}
                email_type = str(tags.get("email_type") or "").strip().lower()
                if email_type in seller_delivery_email_types:
                    resend_delivery_family_counts["seller"] += 1
                elif email_type in partner_delivery_email_types:
                    resend_delivery_family_counts["partner"] += 1
                elif email_type in brokerage_delivery_email_types:
                    resend_delivery_family_counts["brokerage"] += 1
                else:
                    resend_delivery_family_counts["other"] += 1
            missing_form_request_count = len([
                item for item in feedback if str(item.get("issue_type") or "").lower() == "missing_addendum"
            ])
            missing_form_request_code_counts = _missing_form_request_code_counts(feedback)
            missing_form_recent_code_counts = _missing_form_request_recent_code_counts(feedback)
            missing_form_intake_brief_copy_count = len([
                item for item in events if item.get("event_type") == "missing_form_intake_brief_copied"
            ])
            partner_follow_up_email_start_count = len([
                item for item in events if item.get("event_type") == "partner_follow_up_email_started"
            ])
            # Public partner checkout telemetry deliberately contains only
            # funnel state and the selected tier. Surface aggregate counts so
            # commercial conversion can be improved without exposing applicant
            # contact, company, market, or payment data in the dashboard.
            partner_checkout_event_counts = {
                "intake_opened": 0,
                "tier_selected": 0,
                "checkout_started": 0,
                "application_saved": 0,
                "stripe_opened": 0,
                "cancelled": 0,
                "completed": 0,
                "failed": 0,
            }
            partner_checkout_event_keys = {
                "founding_partner_intake_opened": "intake_opened",
                "founding_partner_tier_selected": "tier_selected",
                "founding_partner_checkout_started": "checkout_started",
                "founding_partner_application_saved": "application_saved",
                "founding_partner_stripe_checkout_opened": "stripe_opened",
                "founding_partner_checkout_cancelled": "cancelled",
                "founding_partner_checkout_completed": "completed",
                "founding_partner_checkout_failed": "failed",
            }
            # Campaign parameters are UI-only, allowlisted choices. Count only
            # those known values from intake-open events, and never return an
            # applicant, company, market, URL, or payment value to the admin
            # dashboard just to assess acquisition performance.
            partner_campaign_categories = {
                "title", "lender", "inspection", "surveyor", "home_warranty",
                "insurance", "roofing", "hvac", "plumbing", "electrical",
                "foundation_structural", "general_contractor", "pest_termite",
                "septic_well", "restoration", "repairs_handyman",
                "photography_video", "staging", "cleaning", "moving_storage",
                "lawn_pool", "security_smart_home", "other",
            }
            partner_campaign_tiers = {"founding_pilot", "monthly_placement", "market_exclusive"}
            partner_campaign_channels = {"direct_outreach", "email", "social", "referral", "local_event", "print"}
            partner_campaign_category_counts = {}
            partner_campaign_tier_counts = {}
            partner_campaign_channel_counts = {}
            partner_checkout_recovery_stripe_open_count = 0
            for item in events:
                event_type = str(item.get("event_type") or "").strip().lower()
                event_key = partner_checkout_event_keys.get(event_type)
                if event_key:
                    partner_checkout_event_counts[event_key] += 1
                metadata = item.get("metadata") or {}
                if (
                    event_type == "founding_partner_stripe_checkout_opened"
                    and str(metadata.get("source") or "").strip().lower() == "partner_cancel_recovery"
                ):
                    partner_checkout_recovery_stripe_open_count += 1
                if event_type != "founding_partner_intake_opened":
                    continue
                category = str(metadata.get("campaignCategory") or "").strip().lower()
                tier = str(metadata.get("campaignTier") or "").strip().lower()
                channel = str(metadata.get("campaignChannel") or "").strip().lower()
                if category in partner_campaign_categories:
                    partner_campaign_category_counts[category] = partner_campaign_category_counts.get(category, 0) + 1
                if tier in partner_campaign_tiers:
                    partner_campaign_tier_counts[tier] = partner_campaign_tier_counts.get(tier, 0) + 1
                if channel in partner_campaign_channels:
                    partner_campaign_channel_counts[channel] = partner_campaign_channel_counts.get(channel, 0) + 1
            partner_campaign_category_counts = dict(sorted(
                partner_campaign_category_counts.items(), key=lambda item: (-item[1], item[0])
            ))
            partner_campaign_tier_counts = dict(sorted(
                partner_campaign_tier_counts.items(), key=lambda item: (-item[1], item[0])
            ))
            partner_campaign_channel_counts = dict(sorted(
                partner_campaign_channel_counts.items(), key=lambda item: (-item[1], item[0])
            ))
            # The public partner page records only an allowlisted stage, tier,
            # and category. This reveals whether the commercial landing page
            # earns application starts without returning company, contact,
            # market, campaign, or visitor details in the Admin response.
            partner_landing_event_types = {
                "partner_landing_viewed",
                "partner_landing_cta_selected",
                "partner_application_opened",
                "partner_application_tier_selected",
                "partner_application_essentials_opened",
                "partner_application_essentials_focused",
                "partner_application_essentials_ready",
                "partner_application_beta_terms_acknowledged",
                "partner_application_abandoned",
                "partner_application_save_failed",
                "partner_checkout_start_failed",
                "partner_guide_expanded",
                "partner_directory_application_selected",
                "partner_directory_pricing_selected",
                "partner_directory_empty_search",
            }
            partner_landing_events = [
                item for item in events if item.get("event_type") in partner_landing_event_types
            ]
            partner_landing_view_count = len([
                item for item in partner_landing_events if item.get("event_type") == "partner_landing_viewed"
            ])
            partner_landing_cta_count = len([
                item for item in partner_landing_events if item.get("event_type") == "partner_landing_cta_selected"
            ])
            partner_application_open_count = len([
                item for item in partner_landing_events if item.get("event_type") == "partner_application_opened"
            ])
            partner_application_tier_selected_count = len([
                item for item in partner_landing_events if item.get("event_type") == "partner_application_tier_selected"
            ])
            partner_application_essentials_open_count = len([
                item for item in partner_landing_events if item.get("event_type") == "partner_application_essentials_opened"
            ])
            partner_application_essentials_focus_count = len([
                item for item in partner_landing_events if item.get("event_type") == "partner_application_essentials_focused"
            ])
            partner_application_essentials_ready_count = len([
                item for item in partner_landing_events if item.get("event_type") == "partner_application_essentials_ready"
            ])
            partner_application_beta_terms_acknowledged_count = len([
                item for item in partner_landing_events if item.get("event_type") == "partner_application_beta_terms_acknowledged"
            ])
            partner_application_abandoned_count = len([
                item for item in partner_landing_events if item.get("event_type") == "partner_application_abandoned"
            ])
            partner_application_save_failure_count = len([
                item for item in partner_landing_events if item.get("event_type") == "partner_application_save_failed"
            ])
            partner_checkout_start_failure_count = len([
                item for item in partner_landing_events if item.get("event_type") == "partner_checkout_start_failed"
            ])
            partner_guide_expanded_count = len([
                item for item in partner_landing_events if item.get("event_type") == "partner_guide_expanded"
            ])
            partner_onboarding_opened_event_count = len([
                item for item in events if item.get("event_type") == "partner_onboarding_opened"
            ])
            partner_onboarding_completed_event_count = len([
                item for item in events if item.get("event_type") == "partner_onboarding_completed"
            ])
            partner_directory_application_start_count = len([
                item for item in partner_landing_events
                if item.get("event_type") == "partner_directory_application_selected"
            ])
            partner_directory_pricing_selection_count = len([
                item for item in partner_landing_events
                if item.get("event_type") == "partner_directory_pricing_selected"
            ])
            partner_directory_empty_search_count = len([
                item for item in partner_landing_events
                if item.get("event_type") == "partner_directory_empty_search"
            ])
            partner_directory_empty_search_category_counts = {}
            for item in partner_landing_events:
                if item.get("event_type") != "partner_directory_empty_search":
                    continue
                category = str((item.get("metadata") or {}).get("category") or "").strip().lower()
                if category in ALLOWED_PARTNER_TYPES:
                    partner_directory_empty_search_category_counts[category] = (
                        partner_directory_empty_search_category_counts.get(category, 0) + 1
                    )
            partner_directory_empty_search_category_counts = dict(sorted(
                partner_directory_empty_search_category_counts.items(), key=lambda item: (-item[1], item[0])
            ))
            partner_directory_empty_search_channel_counts = {}
            for item in partner_landing_events:
                if item.get("event_type") != "partner_directory_empty_search":
                    continue
                channel = str((item.get("metadata") or {}).get("channel") or "direct").strip().lower()
                if channel in {
                    "direct", "homepage", "organic", "pwa_shortcut", "email", "partner_receipt",
                    "social", "referral", "other", "direct_outreach", "local_event", "print", "owned_directory",
                }:
                    partner_directory_empty_search_channel_counts[channel] = (
                        partner_directory_empty_search_channel_counts.get(channel, 0) + 1
                    )
            partner_directory_empty_search_channel_counts = dict(sorted(
                partner_directory_empty_search_channel_counts.items(), key=lambda item: (-item[1], item[0])
            ))
            partner_landing_tier_cta_counts = {}
            for item in partner_landing_events:
                if item.get("event_type") != "partner_landing_cta_selected":
                    continue
                tier = str((item.get("metadata") or {}).get("tier") or "").strip().lower()
                if tier in {"founding_pilot", "monthly_placement", "market_exclusive", "unspecified"}:
                    partner_landing_tier_cta_counts[tier] = partner_landing_tier_cta_counts.get(tier, 0) + 1
            partner_landing_tier_cta_counts = dict(sorted(
                partner_landing_tier_cta_counts.items(), key=lambda item: (-item[1], item[0])
            ))
            partner_landing_category_cta_counts = {}
            for item in partner_landing_events:
                if item.get("event_type") != "partner_landing_cta_selected":
                    continue
                category = str((item.get("metadata") or {}).get("category") or "").strip().lower()
                if category in ALLOWED_PARTNER_TYPES:
                    partner_landing_category_cta_counts[category] = (
                        partner_landing_category_cta_counts.get(category, 0) + 1
                    )
            partner_landing_category_cta_counts = dict(sorted(
                partner_landing_category_cta_counts.items(), key=lambda item: (-item[1], item[0])
            ))
            partner_landing_channel_counts = {}
            partner_landing_channels = (
                "direct", "homepage", "organic", "pwa_shortcut", "email", "partner_receipt",
                "social", "referral", "other", "direct_outreach", "local_event", "print", "owned_directory",
            )
            partner_landing_view_counts_by_channel = {
                channel: len([
                    item for item in partner_landing_events
                    if item.get("event_type") == "partner_landing_viewed"
                    and str((item.get("metadata") or {}).get("channel") or "direct").strip().lower() == channel
                ])
                for channel in partner_landing_channels
            }
            partner_landing_cta_counts_by_channel = {
                channel: len([
                    item for item in partner_landing_events
                    if item.get("event_type") == "partner_landing_cta_selected"
                    and str((item.get("metadata") or {}).get("channel") or "direct").strip().lower() == channel
                ])
                for channel in partner_landing_channels
            }
            partner_landing_cta_rates_by_channel = {
                channel: round((partner_landing_cta_counts_by_channel[channel] / partner_landing_view_counts_by_channel[channel]) * 100, 1)
                if partner_landing_view_counts_by_channel[channel] else 0
                for channel in partner_landing_channels
            }
            partner_landing_surfaces = ("partner_landing", "partner_guide", "partner_directory")
            partner_landing_view_counts_by_surface = {
                surface: len([
                    item for item in partner_landing_events
                    if item.get("event_type") == "partner_landing_viewed"
                    and str((item.get("metadata") or {}).get("surface") or "partner_landing").strip().lower() == surface
                ])
                for surface in partner_landing_surfaces
            }
            partner_landing_cta_counts_by_surface = {
                surface: len([
                    item for item in partner_landing_events
                    if item.get("event_type") == "partner_landing_cta_selected"
                    and str((item.get("metadata") or {}).get("surface") or "partner_landing").strip().lower() == surface
                ])
                for surface in partner_landing_surfaces
            }
            partner_landing_cta_rates_by_surface = {
                surface: round((partner_landing_cta_counts_by_surface[surface] / partner_landing_view_counts_by_surface[surface]) * 100, 1)
                if partner_landing_view_counts_by_surface[surface] else 0
                for surface in partner_landing_surfaces
            }
            for item in partner_landing_events:
                if item.get("event_type") not in {"partner_landing_viewed", "partner_landing_cta_selected"}:
                    continue
                channel = str((item.get("metadata") or {}).get("channel") or "direct").strip().lower()
                if channel in {"direct", "organic", "pwa_shortcut", "email", "social", "referral", "other"}:
                    partner_landing_channel_counts[channel] = partner_landing_channel_counts.get(channel, 0) + 1
            partner_landing_channel_counts = dict(sorted(
                partner_landing_channel_counts.items(), key=lambda item: (-item[1], item[0])
            ))
            # Directory traffic is recorded server-side only as placement ID,
            # category, and tier. This lets operators evaluate paid-placement
            # value without retaining a visitor, search text, or destination URL.
            partner_directory_impression_count = 0
            partner_directory_outbound_click_count = 0
            partner_directory_fsbo_seller_plan_impression_count = 0
            partner_directory_fsbo_seller_plan_outbound_click_count = 0
            partner_directory_pwa_impression_count = 0
            partner_directory_pwa_outbound_click_count = 0
            partner_directory_offer_completion_impression_count = 0
            partner_directory_offer_completion_outbound_click_count = 0
            placement_ids = {str(placement.get("id") or "") for placement in partner_placements}
            build_readiness_totals, build_readiness_by_placement = aggregate_build_readiness_traffic(events, placement_ids)
            partner_directory_build_readiness_impression_count = build_readiness_totals["impressions"]
            partner_directory_build_readiness_outbound_click_count = build_readiness_totals["outboundClicks"]
            partner_directory_traffic_by_placement = {
                placement_id: {"impressions": 0, "outboundClicks": 0}
                for placement_id in placement_ids if placement_id
            }
            for item in events:
                event_type = str(item.get("event_type") or "").strip().lower()
                if event_type not in {"partner_directory_impression", "partner_directory_outbound_click"}:
                    continue
                if event_type == "partner_directory_impression":
                    partner_directory_impression_count += 1
                else:
                    partner_directory_outbound_click_count += 1
                metadata = item.get("metadata") or {}
                if str(metadata.get("directorySurface") or "").strip() == "fsbo_seller_plan":
                    if event_type == "partner_directory_impression":
                        partner_directory_fsbo_seller_plan_impression_count += 1
                    else:
                        partner_directory_fsbo_seller_plan_outbound_click_count += 1
                if str(metadata.get("directorySurface") or "").strip() == "pwa_provider_directory":
                    if event_type == "partner_directory_impression":
                        partner_directory_pwa_impression_count += 1
                    else:
                        partner_directory_pwa_outbound_click_count += 1
                if str(metadata.get("directorySurface") or "").strip() == "offer_completion":
                    if event_type == "partner_directory_impression":
                        partner_directory_offer_completion_impression_count += 1
                    else:
                        partner_directory_offer_completion_outbound_click_count += 1
                partner_id = str(metadata.get("partnerId") or "").strip()
                traffic = partner_directory_traffic_by_placement.get(partner_id)
                if not traffic:
                    continue
                if event_type == "partner_directory_impression":
                    traffic["impressions"] += 1
                else:
                    traffic["outboundClicks"] += 1
            for placement in partner_placements:
                traffic = partner_directory_traffic_by_placement.get(
                    str(placement.get("id") or ""), {"impressions": 0, "outboundClicks": 0}
                )
                impressions = int(traffic["impressions"])
                outbound_clicks = int(traffic["outboundClicks"])
                build_readiness_traffic = build_readiness_by_placement.get(
                    str(placement.get("id") or ""), {"impressions": 0, "outboundClicks": 0}
                )
                build_readiness_impressions = int(build_readiness_traffic["impressions"])
                build_readiness_outbound_clicks = int(build_readiness_traffic["outboundClicks"])
                placement["directoryTraffic"] = {
                    "impressions": impressions,
                    "outboundClicks": outbound_clicks,
                    "outboundClickRate": round((outbound_clicks / impressions) * 100, 1) if impressions else 0,
                    "buildReadiness": {
                        "impressions": build_readiness_impressions,
                        "outboundClicks": build_readiness_outbound_clicks,
                        "outboundClickRate": round((build_readiness_outbound_clicks / build_readiness_impressions) * 100, 1) if build_readiness_impressions else 0,
                    },
                }
            # A setup-link email is a deliberate platform-admin action. Keep this
            # aggregate separate from mailto follow-ups so the paid-partner
            # onboarding funnel shows whether secure access is actually being
            # delivered, without returning recipient or token details.
            partner_onboarding_email_sent_count = len([
                item for item in events if item.get("event_type") == "partner_onboarding_email_sent"
            ])
            # Automatic setup access is issued by the verified Stripe webhook.
            # Keep it separate from deliberate admin re-sends; counting only
            # the latter made a healthy checkout handoff look like zero.
            partner_onboarding_setup_issued_count = len([
                item for item in events if item.get("event_type") == "partner_onboarding_setup_issued"
            ])
            # Legacy paid rows predate this telemetry event. A setup token or
            # completion record is durable evidence that secure access issued.
            partner_onboarding_setup_issued_count = max(
                partner_onboarding_setup_issued_count,
                len([
                    lead for lead in partner_leads
                    if is_paid_partner(lead)
                    and (
                        lead.get("onboarding_token_hash")
                        or lead.get("onboarding_completed_at")
                        or str(lead.get("onboarding_status") or "").lower() in {"complete", "completed"}
                    )
                ]),
            )
            # A Checkout-return recovery is a separate, self-service path:
            # it replaces an expiring setup credential only after the signed
            # webhook has recorded the exact paid session. Keep it visible so
            # operators can compare automatic recovery with manual outreach.
            partner_checkout_setup_recovery_count = len([
                item for item in events if item.get("event_type") == "partner_checkout_setup_recovered"
            ])
            partner_onboarding_link_created_count = len([
                item for item in events if item.get("event_type") == "partner_onboarding_link_created"
            ])
            seller_follow_up_email_start_count = len([
                item for item in events if item.get("event_type") == "seller_follow_up_email_started"
            ])
            # Seller acquisition links deliberately carry only a fixed channel
            # and optional campaign label. Roll up channels here instead of
            # exposing free-form UTM values as dashboard dimensions.
            seller_campaign_medium_counts = {
                "direct_outreach": 0,
                "email": 0,
                "social": 0,
                "referral": 0,
                "local_event": 0,
                "print": 0,
                "other_tracked": 0,
            }
            tracked_seller_campaign_leads = [
                lead for lead in seller_leads
                if str(lead.get("source") or "").lower() == "tracked_seller_landing"
            ]
            seller_campaign_channel_counts = build_seller_campaign_channel_counts(tracked_seller_campaign_leads)
            for lead in tracked_seller_campaign_leads:
                medium = str(lead.get("utm_medium") or "").strip().lower()
                if medium in seller_campaign_medium_counts and medium != "other_tracked":
                    seller_campaign_medium_counts[medium] += 1
                else:
                    seller_campaign_medium_counts["other_tracked"] += 1
            # Landing path choices are aggregate product-routing signals only.
            # Accept a fixed audience vocabulary so event metadata can never
            # introduce free-form visitor data into the platform dashboard.
            landing_audience_selection_counts = {
                "homebuyer": 0,
                "agent": 0,
                "investor": 0,
                "fsbo": 0,
            }
            for item in events:
                if item.get("event_type") != "landing_audience_selected":
                    continue
                metadata = item.get("metadata") or {}
                audience = str(metadata.get("audience") or "").strip().lower()
                if audience in landing_audience_selection_counts:
                    landing_audience_selection_counts[audience] += 1
            ai_review_outputs = asyncio.run(_get_optional(
                "hof_ai_offer_reviews?select=id,created_at,review_mode&order=created_at.desc&limit=100"
            ))
            ai_review_output_mode_counts = {"live_ai": 0, "rules_fallback": 0}
            for output in ai_review_outputs:
                review_mode = str(output.get("review_mode") or "rules_fallback").strip().lower()
                if review_mode not in ai_review_output_mode_counts:
                    review_mode = "rules_fallback"
                ai_review_output_mode_counts[review_mode] += 1
            total_volume = sum(float(o.get("offer_price") or 0) for o in offers)
            def _agent_profile_complete(profile):
                return all(
                    str(profile.get(field) or "").strip()
                    for field in (
                        "agent_name",
                        "license_number",
                        "agent_email",
                        "agent_phone",
                        "brokerage_name",
                    )
                )

            agent_offer_counts = {}
            agent_updated_draft_count = 0
            for offer in agent_lifecycle_offers:
                user_id = str(offer.get("user_id") or "")
                if user_id:
                    agent_offer_counts[user_id] = agent_offer_counts.get(user_id, 0) + 1
                offer_status = str(offer.get("signwell_status") or offer.get("status") or "").lower()
                if "draft" in offer_status and offer.get("updated_at") and offer.get("created_at") and offer.get("updated_at") != offer.get("created_at"):
                    agent_updated_draft_count += 1
            complete_agent_profile_ids = {
                str(profile.get("user_id") or "")
                for profile in agent_profiles
                if _agent_profile_complete(profile)
            }
            agent_profile_ids = {
                str(profile.get("user_id") or "")
                for profile in agent_profiles
                if profile.get("user_id")
            }
            active_agent_subscription_ids = {
                str(subscription.get("user_id") or "")
                for subscription in subs
                if str(subscription.get("status") or "").lower() in {"active", "trialing", "free_admin"}
            }
            now = datetime.now(timezone.utc)
            agent_last_activity_at = {}
            for offer in agent_lifecycle_offers:
                user_id = str(offer.get("user_id") or "")
                if not user_id:
                    continue
                activity_at = _parse_timestamp(offer.get("updated_at") or offer.get("created_at"))
                if activity_at and (
                    user_id not in agent_last_activity_at or activity_at > agent_last_activity_at[user_id]
                ):
                    agent_last_activity_at[user_id] = activity_at
            agent_offer_user_ids = set(agent_offer_counts)
            profile_by_user_id = {
                str(profile.get("user_id") or ""): profile
                for profile in agent_profiles
                if profile.get("user_id")
            }
            trial_ending_soon_queue = []
            for subscription in subs:
                if str(subscription.get("status") or "").lower() != "trialing":
                    continue
                trial_end = _parse_timestamp(subscription.get("trial_ends_at"))
                user_id = str(subscription.get("user_id") or "")
                profile = profile_by_user_id.get(user_id, {})
                email = str(profile.get("agent_email") or "").strip()
                if not trial_end or not email or not (now <= trial_end <= now + timedelta(days=14)):
                    continue
                trial_ending_soon_queue.append({
                    "agent_name": profile.get("agent_name") or "Agent",
                    "agent_email": email,
                    "trial_ends_at": subscription.get("trial_ends_at"),
                    "reason": "Review your trial before renewal",
                    "category": "trial",
                    "priority": 1,
                })
            trial_ending_soon_queue.sort(
                key=lambda item: _parse_timestamp(item.get("trial_ends_at")) or datetime.max.replace(tzinfo=timezone.utc)
            )
            activation_follow_up_queue = []
            for user_id, profile in profile_by_user_id.items():
                email = str(profile.get("agent_email") or "").strip()
                if not email:
                    continue
                if user_id in agent_offer_user_ids and user_id not in active_agent_subscription_ids:
                    # Preserve the activation signal: Offer created without active access.
                    subscription_status = str(next((item.get("status") for item in subs if str(item.get("user_id") or "") == user_id), "") or "").lower()
                    billing_attention = subscription_status in {"past_due", "canceled", "incomplete", "incomplete_expired"}
                    activation_follow_up_queue.append({
                        "agent_name": profile.get("agent_name") or "Agent",
                        "agent_email": email,
                        "reason": "Fix billing before the next offer" if billing_attention else "Review access before the next offer",
                        "category": "billing" if billing_attention else "access",
                        "priority": 1,
                    })
                elif user_id not in complete_agent_profile_ids:
                    activation_follow_up_queue.append({
                        "agent_name": profile.get("agent_name") or "Agent",
                        "agent_email": email,
                        "reason": "Complete profile to unlock faster repeat offers",
                        "priority": 2,
                    })
                elif (
                    user_id in active_agent_subscription_ids
                    and user_id in agent_offer_user_ids
                    and user_id in agent_last_activity_at
                    and (now - agent_last_activity_at[user_id]).days >= 30
                ):
                    inactive_days = max(0, (now - agent_last_activity_at[user_id]).days)
                    activation_follow_up_queue.append({
                        "agent_name": profile.get("agent_name") or "Agent",
                        "agent_email": email,
                        "reason": "Check in before the next client offer",
                        "category": "retention",
                        "priority": 3,
                        "inactive_days": inactive_days,
                    })
                elif user_id not in agent_offer_user_ids:
                    activation_follow_up_queue.append({
                        "agent_name": profile.get("agent_name") or "Agent",
                        "agent_email": email,
                        "reason": "Create a first saved offer",
                        "priority": 3,
                    })
            activation_follow_up_queue.sort(key=lambda item: (item["priority"], item["agent_name"].lower()))
            retention_follow_up_aged_count = len([
                item for item in activation_follow_up_queue
                if item.get("category") == "retention" and int(item.get("inactive_days") or 0) >= 60
            ])
            billing_portal_open_by_source = {}
            usage_near_limit_view_count = 0
            usage_exhausted_view_count = 0
            for item in events:
                if item.get("event_type") == "subscription_usage_near_limit_viewed":
                    usage_near_limit_view_count += 1
                elif item.get("event_type") == "subscription_usage_exhausted_viewed":
                    usage_exhausted_view_count += 1
                if item.get("event_type") != "billing_portal_opened":
                    continue
                metadata = item.get("metadata") or {}
                source = str(metadata.get("source") or "unknown").strip().lower()[:80] or "unknown"
                billing_portal_open_by_source[source] = billing_portal_open_by_source.get(source, 0) + 1
            activation_dashboard_view_count = len([
                item for item in events if item.get("event_type") == "agent_activation_dashboard_viewed"
            ])
            activation_action_count = len([
                item for item in events if item.get("event_type") == "agent_activation_action"
            ])
            # A dashboard view is recorded once per browser session and stage,
            # so raw views measure activity, not conversion. Use each valid
            # account id once for the action-rate denominator and numerator;
            # retain the raw totals separately for operational volume.
            activation_dashboard_viewer_ids = {
                str(item.get("user_id") or "").strip()
                for item in events
                if item.get("event_type") == "agent_activation_dashboard_viewed"
                and str(item.get("user_id") or "").strip()
            }
            activation_action_user_ids = {
                str(item.get("user_id") or "").strip()
                for item in events
                if item.get("event_type") == "agent_activation_action"
                and str(item.get("user_id") or "").strip()
            }
            activation_dashboard_viewer_count = len(activation_dashboard_viewer_ids)
            activation_action_user_count = len(activation_action_user_ids)
            activation_primary_action_count = 0
            activation_secondary_action_count = 0
            activation_actions_by_stage = {}
            activation_subscription_actions_by_billing = {}
            repeat_activation_reuse_selection_count = 0
            for item in events:
                if item.get("event_type") != "agent_activation_action":
                    continue
                metadata = item.get("metadata") or {}
                control = str(metadata.get("control") or "unknown").strip().lower()
                if control == "primary":
                    activation_primary_action_count += 1
                elif control == "secondary":
                    activation_secondary_action_count += 1
                stage = str(metadata.get("activationKey") or "unattributed").strip().lower()[:40] or "unattributed"
                activation_actions_by_stage[stage] = activation_actions_by_stage.get(stage, 0) + 1
                if (
                    stage == "repeat"
                    and str(metadata.get("action") or "").strip().lower() == "reuse_terms"
                ):
                    repeat_activation_reuse_selection_count += 1
                if str(metadata.get("action") or "").strip().lower() == "subscribe":
                    billing = str(metadata.get("billing") or "monthly").strip().lower()
                    billing = billing if billing in {"monthly", "annual"} else "monthly"
                    activation_subscription_actions_by_billing[billing] = (
                        activation_subscription_actions_by_billing.get(billing, 0) + 1
                    )
            # This is the durable conversion point for a repeat-offer flow:
            # the workspace has opened a new, terms-only start after clearing
            # client and property data. It stays aggregate-only in the admin
            # payload so operators can assess repeat usage without seeing an
            # individual agent's activity.
            repeat_offer_terms_reuse_start_count = len([
                item for item in events if item.get("event_type") == "terms_reuse_clicked"
            ])
            repeat_offer_terms_reuse_user_count = len({
                str(item.get("user_id") or "").strip()
                for item in events
                if item.get("event_type") == "terms_reuse_clicked"
                and str(item.get("user_id") or "").strip()
            })
            # Current packet-generation failures include a small client-side
            # category. Earlier releases did not, so distinguish missing legacy
            # telemetry from malformed future metadata. This remains aggregate
            # only: error text is never returned to the dashboard.
            packet_generation_failure_categories = {
                "session", "network", "timeout", "signature_provider", "validation", "service", "allowance", "pending"
            }
            packet_generation_failure_counts = {key: 0 for key in sorted(packet_generation_failure_categories)}
            packet_generation_failure_counts["legacy"] = 0
            packet_generation_failure_counts["unclassified"] = 0
            for item in events:
                if item.get("event_type") != "subscription_packet_generation_failed":
                    continue
                metadata = item.get("metadata") or {}
                raw_category = str(metadata.get("errorCategory") or "").strip().lower()
                category = (
                    raw_category if raw_category in packet_generation_failure_categories
                    else "legacy" if not raw_category
                    else "unclassified"
                )
                packet_generation_failure_counts[category] += 1
            packet_generation_failure_count = sum(packet_generation_failure_counts.values())
            # A retry is an explicit agent decision after a failed packet
            # generation. Measure whether that same offer later generates,
            # without returning an offer id, user id, error body, or any other
            # identifying activity to the dashboard.
            packet_generation_retry_count = len([
                item for item in events
                if item.get("event_type") == "subscription_packet_generation_retry_clicked"
            ])
            packet_generation_retried_offer_ids = set()
            packet_generation_recovered_offer_ids = set()
            for item in sorted(events, key=lambda row: _parse_timestamp(row.get("created_at")) or datetime.min.replace(tzinfo=timezone.utc)):
                offer_id = str(item.get("offer_id") or "").strip()
                if not offer_id:
                    continue
                if item.get("event_type") == "subscription_packet_generation_retry_clicked":
                    packet_generation_retried_offer_ids.add(offer_id)
                elif (
                    item.get("event_type") == "subscription_packet_generated"
                    and offer_id in packet_generation_retried_offer_ids
                ):
                    packet_generation_recovered_offer_ids.add(offer_id)
            packet_generation_recovered_count = len(packet_generation_recovered_offer_ids)
            # The installed PWA is the low-cost mobile-app bridge. Keep this
            # aggregate-only so product decisions can use the real install
            # funnel without returning device details or user-level activity.
            pwa_install_event_counts = {
                "shown": 0,
                "native_available": 0,
                "cta_clicked": 0,
                "prompt_opened": 0,
                "accepted": 0,
                "dismissed": 0,
                "installed": 0,
                "instructions_opened": 0,
                "returned": 0,
            }
            # Keep the attribution vocabulary intentionally small. This is
            # enough to improve the install surface without retaining raw
            # device or visitor data in the admin response.
            pwa_install_surfaces = {
                "seller_success",
                "buyer_review",
                "buyer_success",
                "account_dashboard",
                "agent_saved_offer",
                "/", "/agents", "/buyers", "/sellers", "/investors", "/partners", "/directory", "/ondemand",
                "/texas-fsbo-guide", "/texas-home-service-partner-guide", "/texas-agent-offer-workflow", "/texas-listing-workflow", "/texas-lease-offer-workflow",
                "/texas-agent-form-library", "/texas-seller-offer-review", "/texas-homebuyer-offer-guide", "/texas-investor-offer-guide",
            }
            pwa_install_platforms = ("ios", "android", "web")
            pwa_install_platform_counts = {
                platform: len([
                    item for item in events
                    if item.get("event_type", "").startswith("pwa_install_")
                    and str((item.get("metadata") or {}).get("platform") or "") == platform
                ])
                for platform in pwa_install_platforms
            }
            pwa_install_shown_surface_counts = {
                surface: 0 for surface in sorted(pwa_install_surfaces)
            }
            pwa_install_accepted_surface_counts = {
                surface: 0 for surface in sorted(pwa_install_surfaces)
            }
            for item in events:
                event_type = str(item.get("event_type") or "").strip().lower()
                if not event_type.startswith("pwa_install_"):
                    continue
                event_key = event_type.removeprefix("pwa_install_")
                if event_key in pwa_install_event_counts:
                    pwa_install_event_counts[event_key] += 1
                if event_key == "shown":
                    surface = str((item.get("metadata") or {}).get("surface") or "").strip().lower()
                    if surface in pwa_install_surfaces:
                        pwa_install_shown_surface_counts[surface] += 1
                if event_key == "accepted":
                    surface = str((item.get("metadata") or {}).get("surface") or "").strip().lower()
                    if surface in pwa_install_surfaces:
                        pwa_install_accepted_surface_counts[surface] += 1
            # A public seller may use the installed app without an account.
            # Count only the aggregate shortcut event, never a device, email,
            # property, or browser identifier.
            pwa_seller_plan_shortcut_count = len([
                item for item in events
                if item.get("event_type") == "pwa_seller_plan_opened"
            ])
            pwa_buyer_offer_shortcut_count = len([
                item for item in events
                if item.get("event_type") == "pwa_buyer_offer_opened"
            ])
            pwa_offline_recovery_count = len([
                item for item in events
                if item.get("event_type") == "pwa_offline_refresh_recovered"
            ])
            # Authenticated installed-app shortcuts retain the action only so
            # product can improve the mobile workspace. The dashboard returns
            # aggregate counts, never agent identities or transaction data.
            pwa_authenticated_shortcut_actions = (
                "workspace", "brokerage_setup", "transaction_start", "listing_tools", "relationship_drafts", "offer_review", "new_offer", "signing_queue", "attention_queue",
            )
            pwa_authenticated_shortcut_counts = {
                action: 0 for action in pwa_authenticated_shortcut_actions
            }
            pwa_authenticated_shortcut_platforms = ("ios", "android", "web", "unknown")
            pwa_authenticated_shortcut_platform_counts = {
                platform: 0 for platform in pwa_authenticated_shortcut_platforms
            }
            pwa_authenticated_shortcut_user_open_counts = {}
            for item in events:
                if item.get("event_type") != "pwa_authenticated_shortcut_opened":
                    continue
                action = str((item.get("metadata") or {}).get("action") or "").strip().lower()
                if action in pwa_authenticated_shortcut_counts:
                    pwa_authenticated_shortcut_counts[action] += 1
                platform = str((item.get("metadata") or {}).get("platform") or "unknown").strip().lower()
                if platform not in pwa_authenticated_shortcut_platform_counts:
                    platform = "unknown"
                pwa_authenticated_shortcut_platform_counts[platform] += 1
                user_id = str(item.get("user_id") or "").strip()
                if user_id:
                    pwa_authenticated_shortcut_user_open_counts[user_id] = pwa_authenticated_shortcut_user_open_counts.get(user_id, 0) + 1
            pwa_authenticated_shortcut_repeat_user_count = len([
                user_id for user_id, count in pwa_authenticated_shortcut_user_open_counts.items()
                if count >= 2
            ])
            # Shared-context actions are intentionally reported as aggregate
            # funnel signals. The shared text, property address, client data,
            # and source URL never leave the event payload or enter this view.
            pwa_shared_context_event_counts = {
                "buyer_offer_opened": 0,
                "agent_chooser_opened": 0,
                "agent_transaction_selected": 0,
                "seller_plan_opened": 0,
            }
            shared_form_catalog_open_count = len([
                item for item in events
                if item.get("event_type") == "shared_form_catalog_opened"
            ])
            for item in events:
                event_type = str(item.get("event_type") or "").strip().lower()
                if event_type == "pwa_shared_context_buyer_offer_opened":
                    pwa_shared_context_event_counts["buyer_offer_opened"] += 1
                elif event_type == "pwa_shared_context_agent_chooser_opened":
                    pwa_shared_context_event_counts["agent_chooser_opened"] += 1
                elif event_type == "pwa_shared_context_agent_transaction_selected":
                    pwa_shared_context_event_counts["agent_transaction_selected"] += 1
                elif event_type == "pwa_shared_context_seller_plan_opened":
                    pwa_shared_context_event_counts["seller_plan_opened"] += 1
            # The seller's post-intake directory step is deliberately measured
            # as an aggregate bridge: operations can see whether seller demand
            # reaches provider discovery without receiving seller, property,
            # market-query, or contact details in reporting.
            fsbo_provider_directory_open_count = len([
                item for item in events
                if item.get("event_type") == "fsbo_provider_directory_opened"
            ])
            activation_follow_up_email_start_count = len([
                item for item in events if item.get("event_type") == "activation_follow_up_email_started"
            ])
            brokerage_activation_follow_up_email_start_count = len([
                item for item in events
                if item.get("event_type") == "activation_follow_up_email_started"
                and (item.get("metadata") or {}).get("surface") == "brokerage"
            ])
            # The client records a reached milestone once per browser session so
            # a returning agent can still be attributed. Conversion reporting,
            # however, must not turn those repeat sessions into additional
            # agents. Count the privacy-safe user IDs once per milestone.
            activation_milestone_users = {"profile": set(), "first_offer": set(), "subscription": set()}
            for item in events:
                if item.get("event_type") != "agent_activation_milestone_reached":
                    continue
                milestone = str((item.get("metadata") or {}).get("milestone") or "").strip().lower()
                user_id = str(item.get("user_id") or "").strip()
                if milestone in activation_milestone_users and user_id:
                    activation_milestone_users[milestone].add(user_id)
            activation_milestone_counts = {
                milestone: len(user_ids)
                for milestone, user_ids in activation_milestone_users.items()
            }
            # Historical accounts can have an offer or subscription milestone
            # recorded before the newer profile milestone existed. Keep those
            # activity totals visible, but calculate funnel conversion only
            # from users observed at both adjacent stages. A funnel rate must
            # never exceed 100% because its cohorts were collected at different
            # times.
            activation_milestone_conversion_counts = {
                "profile_to_first_offer": len(
                    activation_milestone_users["profile"]
                    & activation_milestone_users["first_offer"]
                ),
                "first_offer_to_subscription": len(
                    activation_milestone_users["first_offer"]
                    & activation_milestone_users["subscription"]
                ),
            }
            subscription_checkout_start_count = len([
                item for item in events if item.get("event_type") == "subscription_checkout_started"
            ])
            subscription_checkout_return_count = len([
                item for item in events if item.get("event_type") == "subscription_checkout_returned"
            ])
            subscription_checkout_redirect_count = len([
                item for item in events if item.get("event_type") == "subscription_checkout_redirected"
            ])
            subscription_checkout_failure_count = len([
                item for item in events if item.get("event_type") == "subscription_checkout_failed"
            ])
            subscription_checkout_recovery_shown_count = len([
                item for item in events if item.get("event_type") == "subscription_checkout_recovery_shown"
            ])
            subscription_checkout_recovery_start_count = len([
                item for item in events
                if item.get("event_type") == "subscription_checkout_started"
                and str((item.get("metadata") or {}).get("source") or "").strip().lower() == "subscription_cancel_recovery"
            ])
            ondemand_first_offer_start_count = len([
                item for item in events
                if item.get("event_type") == "ondemand_first_offer_started"
                and (item.get("metadata") or {}).get("source") == "ondemand"
            ])
            ondemand_transaction_picker_opened_count = len([
                item for item in events
                if item.get("event_type") == "ondemand_transaction_picker_opened"
                and (item.get("metadata") or {}).get("source") == "ondemand"
            ])
            ondemand_transaction_workflow_selected_counts = {
                workflow: len([
                    item for item in events
                    if item.get("event_type") == "ondemand_transaction_workflow_selected"
                    and (item.get("metadata") or {}).get("source") == "ondemand"
                    and (item.get("metadata") or {}).get("workflow") == workflow
                ])
                for workflow in ("purchase", "sale_listing", "lease_listing", "lease_representation")
            }
            ondemand_landing_view_count = len([
                item for item in events if item.get("event_type") == "ondemand_landing_viewed"
            ])
            ondemand_landing_channels = (
                "direct", "email", "social", "referral", "local_event", "print",
                "organic", "pwa_shortcut", "organic_offer_workflow", "organic_listing_workflow", "organic_lease_workflow", "agent_workspace", "agent_form_library", "unspecified",
            )
            ondemand_landing_campaigns = ("agent_acquisition", "ondemand_trial", "unspecified")
            ondemand_landing_view_counts_by_channel = {
                channel: len([
                    item for item in events
                    if item.get("event_type") == "ondemand_landing_viewed"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in ondemand_landing_channels
            }
            ondemand_checkout_start_counts_by_channel = {
                channel: len([
                    item for item in events
                    if item.get("event_type") == "subscription_checkout_started"
                    and (item.get("metadata") or {}).get("source") == "ondemand"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in ondemand_landing_channels
            }
            ondemand_checkout_return_counts_by_channel = {
                channel: len([
                    item for item in events
                    if item.get("event_type") == "subscription_checkout_returned"
                    and (item.get("metadata") or {}).get("source") == "ondemand"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in ondemand_landing_channels
            }
            ondemand_checkout_start_rates_by_channel = {
                channel: round((ondemand_checkout_start_counts_by_channel[channel] / ondemand_landing_view_counts_by_channel[channel]) * 100, 1)
                if ondemand_landing_view_counts_by_channel[channel] else 0
                for channel in ondemand_landing_channels
            }
            ondemand_checkout_return_rates_by_channel = {
                channel: round((ondemand_checkout_return_counts_by_channel[channel] / ondemand_checkout_start_counts_by_channel[channel]) * 100, 1)
                if ondemand_checkout_start_counts_by_channel[channel] else 0
                for channel in ondemand_landing_channels
            }
            ondemand_magic_link_counts_by_channel = {
                channel: len([
                    item for item in events
                    if item.get("event_type") == "ondemand_magic_link_requested"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in ondemand_landing_channels
            }
            ondemand_email_started_counts_by_channel = {
                channel: len([
                    item for item in events
                    if item.get("event_type") == "ondemand_email_started"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in ondemand_landing_channels
            }
            ondemand_terms_accepted_counts_by_channel = {
                channel: len([
                    item for item in events
                    if item.get("event_type") == "ondemand_trial_terms_accepted"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in ondemand_landing_channels
            }
            ondemand_landing_view_counts_by_campaign = {
                campaign: len([
                    item for item in events
                    if item.get("event_type") == "ondemand_landing_viewed"
                    and str((item.get("metadata") or {}).get("utmCampaign") or "unspecified") == campaign
                ])
                for campaign in ondemand_landing_campaigns
            }
            ondemand_checkout_start_counts_by_campaign = {
                campaign: len([
                    item for item in events
                    if item.get("event_type") == "subscription_checkout_started"
                    and (item.get("metadata") or {}).get("source") == "ondemand"
                    and str((item.get("metadata") or {}).get("utmCampaign") or "unspecified") == campaign
                ])
                for campaign in ondemand_landing_campaigns
            }
            ondemand_checkout_return_counts_by_campaign = {
                campaign: len([
                    item for item in events
                    if item.get("event_type") == "subscription_checkout_returned"
                    and (item.get("metadata") or {}).get("source") == "ondemand"
                    and str((item.get("metadata") or {}).get("utmCampaign") or "unspecified") == campaign
                ])
                for campaign in ondemand_landing_campaigns
            }
            ondemand_checkout_start_rates_by_campaign = {
                campaign: round((ondemand_checkout_start_counts_by_campaign[campaign] / ondemand_landing_view_counts_by_campaign[campaign]) * 100, 1)
                if ondemand_landing_view_counts_by_campaign[campaign] else 0
                for campaign in ondemand_landing_campaigns
            }
            ondemand_checkout_return_rates_by_campaign = {
                campaign: round((ondemand_checkout_return_counts_by_campaign[campaign] / ondemand_checkout_start_counts_by_campaign[campaign]) * 100, 1)
                if ondemand_checkout_start_counts_by_campaign[campaign] else 0
                for campaign in ondemand_landing_campaigns
            }
            ondemand_magic_link_counts_by_campaign = {
                campaign: len([
                    item for item in events
                    if item.get("event_type") == "ondemand_magic_link_requested"
                    and str((item.get("metadata") or {}).get("utmCampaign") or "unspecified") == campaign
                ])
                for campaign in ondemand_landing_campaigns
            }
            ondemand_email_started_counts_by_campaign = {
                campaign: len([
                    item for item in events
                    if item.get("event_type") == "ondemand_email_started"
                    and str((item.get("metadata") or {}).get("utmCampaign") or "unspecified") == campaign
                ])
                for campaign in ondemand_landing_campaigns
            }
            ondemand_terms_accepted_counts_by_campaign = {
                campaign: len([
                    item for item in events
                    if item.get("event_type") == "ondemand_trial_terms_accepted"
                    and str((item.get("metadata") or {}).get("utmCampaign") or "unspecified") == campaign
                ])
                for campaign in ondemand_landing_campaigns
            }
            ondemand_trial_entry_count = len([
                item for item in events if item.get("event_type") == "ondemand_trial_entry_selected"
            ])
            ondemand_email_started_count = len([
                item for item in events if item.get("event_type") == "ondemand_email_started"
            ])
            ondemand_magic_link_requested_count = len([
                item for item in events if item.get("event_type") == "ondemand_magic_link_requested"
            ])
            ondemand_terms_accepted_count = len([
                item for item in events if item.get("event_type") == "ondemand_trial_terms_accepted"
            ])
            homebuyer_landing_view_count = len([
                item for item in events if item.get("event_type") == "homebuyer_landing_viewed"
            ])
            homebuyer_landing_ready_list_open_count = len([
                item for item in events if item.get("event_type") == "homebuyer_landing_ready_list_opened"
            ])
            homebuyer_landing_cta_count = len([
                item for item in events if item.get("event_type") == "homebuyer_landing_cta_selected"
            ])
            homebuyer_landing_offer_started_count = len([
                item for item in events if item.get("event_type") == "homebuyer_landing_offer_started"
            ])
            homebuyer_landing_channels = (
                "direct", "homepage", "pwa_shortcut", "direct_outreach", "email", "social", "referral", "local_event", "print", "organic", "unspecified",
            )
            homebuyer_landing_view_counts_by_channel = {
                channel: len([
                    item for item in events
                    if item.get("event_type") == "homebuyer_landing_viewed"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in homebuyer_landing_channels
            }
            homebuyer_landing_offer_started_counts_by_channel = {
                channel: len([
                    item for item in events
                    if item.get("event_type") == "homebuyer_landing_offer_started"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in homebuyer_landing_channels
            }
            homebuyer_landing_offer_start_rates_by_channel = {
                channel: round((homebuyer_landing_offer_started_counts_by_channel[channel] / homebuyer_landing_view_counts_by_channel[channel]) * 100, 1)
                if homebuyer_landing_view_counts_by_channel[channel] else 0
                for channel in homebuyer_landing_channels
            }
            homebuyer_checkout_cancelled_count = len([
                item for item in events if item.get("event_type") == "homebuyer_checkout_cancelled"
            ])
            homebuyer_checkout_recovery_start_count = len([
                item for item in events if item.get("event_type") == "homebuyer_checkout_recovery_started"
            ])
            homebuyer_checkout_cancelled_counts_by_channel = {
                channel: len([
                    item for item in events
                    if item.get("event_type") == "homebuyer_checkout_cancelled"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in homebuyer_landing_channels
            }
            homebuyer_checkout_recovery_start_counts_by_channel = {
                channel: len([
                    item for item in events
                    if item.get("event_type") == "homebuyer_checkout_recovery_started"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in homebuyer_landing_channels
            }
            fsbo_guide_view_count = len([
                item for item in events if item.get("event_type") == "fsbo_guide_viewed"
            ])
            fsbo_guide_cta_count = len([
                item for item in events if item.get("event_type") == "fsbo_guide_cta_selected"
            ])
            fsbo_closing_checklist_view_count = len([
                item for item in events if item.get("event_type") == "fsbo_closing_checklist_viewed"
            ])
            fsbo_closing_checklist_cta_count = len([
                item for item in events if item.get("event_type") == "fsbo_closing_checklist_cta_selected"
            ])
            fsbo_closing_checklist_package_cta_counts = {
                package: len([
                    item for item in events
                    if item.get("event_type") == "fsbo_closing_checklist_cta_selected"
                    and str((item.get("metadata") or {}).get("serviceLevel") or "free_intake") == package
                ])
                for package in ("free_intake", "seller_prep", "launch_kit", "flat_fee_mls", "offer_review", "contract_help", "premium_bundle")
            }
            fsbo_guide_channels = (
                "direct", "organic", "pwa_shortcut", "email", "social", "referral", "local_event", "print", "unspecified",
            )
            fsbo_guide_view_counts_by_channel = {
                channel: len([
                    item for item in events
                    if item.get("event_type") == "fsbo_guide_viewed"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in fsbo_guide_channels
            }
            fsbo_guide_cta_counts_by_channel = {
                channel: len([
                    item for item in events
                    if item.get("event_type") == "fsbo_guide_cta_selected"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in fsbo_guide_channels
            }
            fsbo_guide_cta_rates_by_channel = {
                channel: round((fsbo_guide_cta_counts_by_channel[channel] / fsbo_guide_view_counts_by_channel[channel]) * 100, 1)
                if fsbo_guide_view_counts_by_channel[channel] else 0
                for channel in fsbo_guide_channels
            }
            fsbo_guide_package_cta_counts = {
                package: len([
                    item for item in events
                    if item.get("event_type") == "fsbo_guide_cta_selected"
                    and str((item.get("metadata") or {}).get("serviceLevel") or "free_intake") == package
                ])
                for package in ("free_intake", "seller_prep", "launch_kit", "flat_fee_mls", "offer_review", "contract_help", "premium_bundle")
            }
            agent_landing_view_count = len([
                item for item in events if item.get("event_type") == "agent_landing_viewed"
            ])
            agent_landing_question_one_open_count = len([
                item for item in events if item.get("event_type") == "agent_landing_question_one_opened"
            ])
            agent_landing_question_one_view_count = len([
                item for item in events if item.get("event_type") == "agent_landing_question_one_viewed"
            ])
            agent_landing_cta_count = len([
                item for item in events if item.get("event_type") == "agent_landing_cta_selected"
            ])
            agent_landing_auth_open_count = len([
                item for item in events if item.get("event_type") == "agent_landing_auth_opened"
            ])
            agent_landing_email_start_count = len([
                item for item in events if item.get("event_type") == "agent_landing_email_started"
            ])
            agent_landing_magic_link_request_count = len([
                item for item in events if item.get("event_type") == "agent_landing_magic_link_requested"
            ])
            agent_landing_magic_link_failure_count = len([
                item for item in events if item.get("event_type") == "agent_landing_magic_link_failed"
            ])
            agent_resource_links_expanded_count = len([
                item for item in events if item.get("event_type") == "agent_resource_links_expanded"
            ])
            agent_workflow_guide_view_count = len([
                item for item in events if item.get("event_type") == "agent_workflow_guide_viewed"
            ])
            agent_workflow_guide_cta_count = len([
                item for item in events if item.get("event_type") == "agent_workflow_guide_cta_selected"
            ])
            agent_landing_channels = (
                "direct", "homepage", "organic", "pwa_shortcut", "site_recovery", "direct_outreach", "email", "social", "referral", "local_event", "print", "unspecified",
            )
            agent_landing_view_counts_by_channel = {
                channel: len([
                    item for item in events
                    if item.get("event_type") == "agent_landing_viewed"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in agent_landing_channels
            }
            agent_landing_cta_counts_by_channel = {
                channel: len([
                    item for item in events
                    if item.get("event_type") == "agent_landing_cta_selected"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in agent_landing_channels
            }
            agent_landing_cta_rates_by_channel = {
                channel: round((agent_landing_cta_counts_by_channel[channel] / agent_landing_view_counts_by_channel[channel]) * 100, 1)
                if agent_landing_view_counts_by_channel[channel] else 0
                for channel in agent_landing_channels
            }
            agent_landing_campaigns = ("transaction_selector",)
            agent_landing_view_counts_by_campaign = {
                campaign: len([
                    item for item in events
                    if item.get("event_type") == "agent_landing_viewed"
                    and str((item.get("metadata") or {}).get("utmCampaign") or "") == campaign
                ])
                for campaign in agent_landing_campaigns
            }
            agent_landing_cta_counts_by_campaign = {
                campaign: len([
                    item for item in events
                    if item.get("event_type") == "agent_landing_cta_selected"
                    and str((item.get("metadata") or {}).get("utmCampaign") or "") == campaign
                ])
                for campaign in agent_landing_campaigns
            }
            agent_landing_cta_rates_by_campaign = {
                campaign: round((agent_landing_cta_counts_by_campaign[campaign] / agent_landing_view_counts_by_campaign[campaign]) * 100, 1)
                # A chooser continuation can arrive straight from an app
                # shortcut or saved route. It is not a campaign conversion
                # unless a corresponding campaign landing view was recorded.
                if agent_landing_view_counts_by_campaign[campaign]
                and agent_landing_cta_counts_by_campaign[campaign] <= agent_landing_view_counts_by_campaign[campaign]
                else None
                for campaign in agent_landing_campaigns
            }
            # CTA paths are a fixed product-choice allowlist from public agent
            # pages. Keep these aggregate-only so operations can optimize the
            # message and destination without exposing an agent, client, or
            # property record in the Admin response.
            agent_landing_cta_paths = ("client_draft", "seller_listing", "lease_listing", "relationship_drafts", "lease_representation", "listing_guide", "lease_guide", "form_library_guide")
            agent_landing_cta_path_counts = {
                path: len([
                    item for item in events
                    if item.get("event_type") == "agent_landing_cta_selected"
                    and str((item.get("metadata") or {}).get("ctaPath") or "") == path
                ])
                for path in agent_landing_cta_paths
            }
            agent_workflow_guide_cta_path_counts = {
                path: len([
                    item for item in events
                    if item.get("event_type") == "agent_workflow_guide_cta_selected"
                    and str((item.get("metadata") or {}).get("ctaPath") or "") == path
                ])
                for path in agent_landing_cta_paths
            }
            # The handoff is recorded only after an authenticated visitor
            # reaches the promised private draft flow. Return an aggregate
            # distinct-user count so Admin can measure the real acquisition
            # step without exposing agent identities or draft details.
            agent_landing_draft_handoff_user_count = len({
                str(item.get("user_id") or "")
                for item in events
                if item.get("event_type") == "agent_landing_draft_handoff" and item.get("user_id")
            })
            agent_landing_seller_workspace_handoff_user_count = len({
                str(item.get("user_id") or "")
                for item in events
                if item.get("event_type") == "agent_landing_seller_workspace_handoff" and item.get("user_id")
            })
            agent_landing_relationship_workspace_handoff_user_count = len({
                str(item.get("user_id") or "")
                for item in events
                if item.get("event_type") == "agent_landing_relationship_workspace_handoff" and item.get("user_id")
            })
            # Transaction choices are aggregate product signals only. They let
            # operations compare the actual workflow agents select after sign-
            # in, without returning user, client, property, document, or form
            # data in the Admin payload.
            agent_transaction_workflows = ("purchase", "sale_listing", "lease_listing", "lease_representation")
            agent_transaction_choice_counts = {workflow: 0 for workflow in agent_transaction_workflows}
            # Question 2 view telemetry was added after package-selection
            # telemetry. Count a selection only when its same user/workflow
            # view was recorded first; otherwise historical selections can
            # make the new conversion rate exceed 100 percent.
            agent_form_package_interview_events = [
                item for item in events
                if item.get("event_type") == "agent_form_package_interview_viewed"
            ]
            agent_form_package_interview_view_count = len(agent_form_package_interview_events)
            agent_form_package_interview_started_at = {}
            for item in agent_form_package_interview_events:
                user_id = str(item.get("user_id") or "")
                workflow = str((item.get("metadata") or {}).get("workflow") or "")
                created_at = str(item.get("created_at") or "")
                if not user_id or workflow not in agent_transaction_workflows or not created_at:
                    continue
                cohort_key = (user_id, workflow)
                prior_started_at = agent_form_package_interview_started_at.get(cohort_key)
                if not prior_started_at or created_at < prior_started_at:
                    agent_form_package_interview_started_at[cohort_key] = created_at
            agent_form_package_selection_events = []
            for item in events:
                if item.get("event_type") != "agent_form_package_selected":
                    continue
                user_id = str(item.get("user_id") or "")
                workflow = str((item.get("metadata") or {}).get("workflow") or "")
                created_at = str(item.get("created_at") or "")
                first_view_at = agent_form_package_interview_started_at.get((user_id, workflow))
                if (
                    user_id
                    and created_at
                    and workflow in agent_transaction_workflows
                    and first_view_at
                    and created_at >= first_view_at
                ):
                    agent_form_package_selection_events.append(item)
            agent_form_package_selection_count = len(agent_form_package_selection_events)
            agent_form_package_selection_started_at = {}
            for item in agent_form_package_selection_events:
                user_id = str(item.get("user_id") or "")
                workflow = str((item.get("metadata") or {}).get("workflow") or "")
                created_at = str(item.get("created_at") or "")
                if not user_id or workflow not in agent_transaction_workflows or not created_at:
                    continue
                cohort_key = (user_id, workflow)
                prior_started_at = agent_form_package_selection_started_at.get(cohort_key)
                if not prior_started_at or created_at < prior_started_at:
                    agent_form_package_selection_started_at[cohort_key] = created_at
            # A close is useful only when it follows the same authenticated
            # Question 2 view. Keep this aggregate-only so operations can
            # distinguish decision friction from a failed workspace handoff.
            agent_form_package_interview_abandoned_events = []
            for item in events:
                if item.get("event_type") != "agent_form_package_interview_abandoned":
                    continue
                user_id = str(item.get("user_id") or "")
                workflow = str((item.get("metadata") or {}).get("workflow") or "")
                created_at = str(item.get("created_at") or "")
                first_view_at = agent_form_package_interview_started_at.get((user_id, workflow))
                if user_id and created_at and workflow in agent_transaction_workflows and first_view_at and created_at >= first_view_at:
                    agent_form_package_interview_abandoned_events.append(item)
            agent_form_package_interview_abandoned_count = len(agent_form_package_interview_abandoned_events)
            agent_form_package_follow_up_abandoned_events = []
            for item in events:
                if item.get("event_type") != "agent_form_package_follow_up_abandoned":
                    continue
                user_id = str(item.get("user_id") or "")
                workflow = str((item.get("metadata") or {}).get("workflow") or "")
                created_at = str(item.get("created_at") or "")
                first_selection_at = agent_form_package_selection_started_at.get((user_id, workflow))
                if user_id and created_at and workflow in agent_transaction_workflows and first_selection_at and created_at >= first_selection_at:
                    agent_form_package_follow_up_abandoned_events.append(item)
            agent_form_package_follow_up_abandoned_count = len(agent_form_package_follow_up_abandoned_events)
            agent_form_package_started_events = []
            for item in events:
                if item.get("event_type") != "agent_form_package_started":
                    continue
                user_id = str(item.get("user_id") or "")
                workflow = str((item.get("metadata") or {}).get("workflow") or "")
                created_at = str(item.get("created_at") or "")
                first_selection_at = agent_form_package_selection_started_at.get((user_id, workflow))
                if (
                    user_id
                    and created_at
                    and workflow in agent_transaction_workflows
                    and first_selection_at
                    and created_at >= first_selection_at
                ):
                    agent_form_package_started_events.append(item)
            agent_form_package_started_count = len(agent_form_package_started_events)
            # A recovery prompt appears only if a selected package has not
            # reached its actual workspace after the handoff window. Keep it
            # aggregate-only and tied to the same Question 2 selection, so
            # operations can separate a real rendering failure from a person
            # simply choosing a different document.
            agent_form_package_handoff_recovery_events = []
            for item in events:
                if item.get("event_type") != "agent_form_package_start_timeout":
                    continue
                user_id = str(item.get("user_id") or "")
                workflow = str((item.get("metadata") or {}).get("workflow") or "")
                created_at = str(item.get("created_at") or "")
                first_selection_at = agent_form_package_selection_started_at.get((user_id, workflow))
                if (
                    user_id
                    and created_at
                    and workflow in agent_transaction_workflows
                    and first_selection_at
                    and created_at >= first_selection_at
                ):
                    agent_form_package_handoff_recovery_events.append(item)
            agent_form_package_handoff_recovery_count = len(agent_form_package_handoff_recovery_events)
            # A package may ask one final, document-specific question before
            # its workspace opens. Keep that deliberate interview choice
            # separate from a confirmed workspace start so conversion reports
            # distinguish useful guided branching from an abandoned handoff.
            agent_form_package_nested_choice_events = []
            for item in events:
                if item.get("event_type") != "agent_form_package_workflow_selected":
                    continue
                user_id = str(item.get("user_id") or "")
                workflow = str((item.get("metadata") or {}).get("workflow") or "")
                created_at = str(item.get("created_at") or "")
                first_selection_at = agent_form_package_selection_started_at.get((user_id, workflow))
                if (
                    user_id
                    and created_at
                    and workflow in agent_transaction_workflows
                    and first_selection_at
                    and created_at >= first_selection_at
                ):
                    agent_form_package_nested_choice_events.append(item)
            agent_form_package_nested_choice_count = len(agent_form_package_nested_choice_events)
            # Listing and lease-listing paths now continue directly from the
            # transaction choice to the property workspace. Keep that reduced
            # friction visible without pretending the skipped Question 2 was
            # viewed or selected.
            agent_form_package_direct_question_opened_events = [
                item for item in events
                if item.get("event_type") == "agent_form_package_direct_question_opened"
                and str((item.get("metadata") or {}).get("workflow") or "") == "lease_representation"
            ]
            agent_form_package_direct_question_opened_count = len(agent_form_package_direct_question_opened_events)
            agent_form_package_direct_started_events = [
                item for item in events
                if item.get("event_type") == "agent_form_package_direct_started"
                and str((item.get("metadata") or {}).get("workflow") or "")
                in {"sale_listing", "lease_listing", "lease_representation"}
            ]
            agent_form_package_direct_started_count = len(agent_form_package_direct_started_events)
            agent_form_package_interview_counts_by_workflow = {
                workflow: len([
                    item for item in events
                    if item.get("event_type") == "agent_form_package_interview_viewed"
                    and str((item.get("metadata") or {}).get("workflow") or "") == workflow
                ])
                for workflow in agent_transaction_workflows
            }
            agent_form_package_selection_counts_by_workflow = {
                workflow: len([
                    item for item in agent_form_package_selection_events
                    if str((item.get("metadata") or {}).get("workflow") or "") == workflow
                ])
                for workflow in agent_transaction_workflows
            }
            agent_form_package_started_counts_by_workflow = {
                workflow: len([
                    item for item in agent_form_package_started_events
                    if str((item.get("metadata") or {}).get("workflow") or "") == workflow
                ])
                for workflow in agent_transaction_workflows
            }
            agent_form_package_nested_choice_counts_by_workflow = {
                workflow: len([
                    item for item in agent_form_package_nested_choice_events
                    if str((item.get("metadata") or {}).get("workflow") or "") == workflow
                ])
                for workflow in agent_transaction_workflows
            }
            agent_form_package_direct_started_counts_by_workflow = {
                workflow: len([
                    item for item in agent_form_package_direct_started_events
                    if str((item.get("metadata") or {}).get("workflow") or "") == workflow
                ])
                for workflow in ("sale_listing", "lease_listing", "lease_representation")
            }
            agent_transaction_event_workflows = {
                "agent_workflow_purchase_selected": "purchase",
                "agent_workflow_sale_listing_selected": "sale_listing",
                "agent_workflow_lease_listing_selected": "lease_listing",
                "agent_workflow_lease_representation_selected": "lease_representation",
            }
            agent_workflow_resume_count = len([
                item for item in events
                if item.get("event_type") == "agent_workflow_resume_clicked"
            ])
            # Private review saves are aggregate product signals. Keep the
            # form vocabulary fixed so Admin can compare agent demand without
            # returning client, property, or document details.
            agent_private_review_form_codes = (
                "TXR-1501", "TXR-1506", "TXR-1507", "TXR-1508",
                "TXR-1905", "TXR-1914", "TXR-1917", "TXR-1919", "TXR-1948", "TXR-1953", "TXR-1954",
                "TREC-62-0",
                "TREC-38-8",
                "TREC-39-11",
            )
            agent_private_review_draft_saved_count = len([
                item for item in events
                if item.get("event_type") == "agent_private_review_draft_saved"
            ])
            agent_private_review_draft_saved_by_form = {
                form_code: len([
                    item for item in events
                    if item.get("event_type") == "agent_private_review_draft_saved"
                    and str((item.get("metadata") or {}).get("form_code") or "") == form_code
                ])
                for form_code in agent_private_review_form_codes
            }
            agent_private_review_next_step_clicked_count = len([
                item for item in events
                if item.get("event_type") == "agent_private_review_draft_next_step_clicked"
            ])
            agent_private_review_trial_cta_selected_count = len([
                item for item in events
                if item.get("event_type") == "agent_private_review_trial_cta_selected"
            ])
            for item in events:
                event_type = str(item.get("event_type") or "")
                workflow = agent_transaction_event_workflows.get(event_type)
                if not workflow and event_type in {
                    "agent_landing_draft_handoff",
                    "agent_landing_seller_workspace_handoff",
                    "agent_landing_relationship_workspace_handoff",
                }:
                    candidate = str((item.get("metadata") or {}).get("workflow") or "")
                    workflow = candidate if candidate in agent_transaction_choice_counts else None
                if workflow in agent_transaction_choice_counts:
                    agent_transaction_choice_counts[workflow] += 1
            investor_landing_view_count = len([
                item for item in events if item.get("event_type") == "investor_landing_viewed"
            ])
            investor_landing_cta_count = len([
                item for item in events if item.get("event_type") == "investor_landing_cta_selected"
            ])
            investor_landing_channels = (
                "direct", "homepage", "direct_outreach", "email", "social", "referral", "local_event", "print", "organic", "pwa_shortcut", "unspecified",
            )
            investor_landing_view_counts_by_channel = {
                channel: len([
                    item for item in events
                    if item.get("event_type") == "investor_landing_viewed"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in investor_landing_channels
            }
            investor_landing_cta_counts_by_channel = {
                channel: len([
                    item for item in events
                    if item.get("event_type") == "investor_landing_cta_selected"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in investor_landing_channels
            }
            investor_landing_cta_rates_by_channel = {
                channel: round((investor_landing_cta_counts_by_channel[channel] / investor_landing_view_counts_by_channel[channel]) * 100, 1)
                if investor_landing_view_counts_by_channel[channel] else 0
                for channel in investor_landing_channels
            }
            investor_offer_guide_view_count = len([
                item for item in events if item.get("event_type") == "investor_offer_guide_viewed"
            ])
            investor_offer_guide_cta_count = len([
                item for item in events if item.get("event_type") == "investor_offer_guide_cta_selected"
            ])
            investor_offer_guide_view_counts_by_channel = {
                channel: len([
                    item for item in events
                    if item.get("event_type") == "investor_offer_guide_viewed"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in investor_landing_channels
            }
            investor_offer_guide_cta_counts_by_channel = {
                channel: len([
                    item for item in events
                    if item.get("event_type") == "investor_offer_guide_cta_selected"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in investor_landing_channels
            }
            investor_landing_workspace_handoff_user_count = len({
                str(item.get("user_id") or "")
                for item in events
                if item.get("event_type") == "investor_landing_workspace_handoff" and item.get("user_id")
            })
            subscription_checkout_start_by_source = {}
            subscription_checkout_return_by_source = {}
            for item in events:
                event_type = item.get("event_type")
                if event_type not in {"subscription_checkout_started", "subscription_checkout_returned"}:
                    continue
                metadata = item.get("metadata") or {}
                source = str(metadata.get("source") or "homeofferflow").strip().lower()[:80] or "homeofferflow"
                target = (
                    subscription_checkout_start_by_source
                    if event_type == "subscription_checkout_started"
                    else subscription_checkout_return_by_source
                )
                target[source] = target.get(source, 0) + 1
            seller_review_request_count = len([
                item for item in events if item.get("event_type") == "seller_review_request_sent"
            ])
            seller_review_follow_up_count = len([
                item for item in events if item.get("event_type") == "seller_review_follow_up_started"
            ])
            seller_review_viewed_count = len([
                item for item in events if item.get("event_type") == "seller_review_viewed"
            ])
            seller_review_verified_count = len([
                item for item in events if item.get("event_type") == "seller_review_verified"
            ])
            seller_review_attestation_count = len([
                item for item in events if item.get("event_type") == "seller_review_attested"
            ])
            # Public seller-page events contain only an allowlisted event name
            # and package choice.  They let operations distinguish landing-page
            # traffic from intake friction without retaining visitor, property,
            # referrer, or campaign-detail data in the Admin response.
            seller_landing_event_types = {"fsbo_landing_viewed", "fsbo_landing_cta_selected", "fsbo_support_paths_expanded"}
            seller_landing_events = [
                item for item in events if item.get("event_type") in seller_landing_event_types
            ]
            seller_landing_view_count = len([
                item for item in seller_landing_events if item.get("event_type") == "fsbo_landing_viewed"
            ])
            seller_landing_cta_count = len([
                item for item in seller_landing_events if item.get("event_type") == "fsbo_landing_cta_selected"
            ])
            seller_landing_support_paths_expanded_count = len([
                item for item in seller_landing_events if item.get("event_type") == "fsbo_support_paths_expanded"
            ])
            seller_landing_channels = (
                "direct", "homepage", "organic", "pwa_shortcut", "build_readiness", "direct_outreach", "email", "seller_receipt", "social",
                "referral", "local_event", "print", "unspecified",
            )
            seller_landing_view_counts_by_channel = {
                channel: len([
                    item for item in seller_landing_events
                    if item.get("event_type") == "fsbo_landing_viewed"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in seller_landing_channels
            }
            seller_landing_cta_counts_by_channel = {
                channel: len([
                    item for item in seller_landing_events
                    if item.get("event_type") == "fsbo_landing_cta_selected"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in seller_landing_channels
            }
            seller_landing_support_paths_counts_by_channel = {
                channel: len([
                    item for item in seller_landing_events
                    if item.get("event_type") == "fsbo_support_paths_expanded"
                    and str((item.get("metadata") or {}).get("channel") or "unspecified") == channel
                ])
                for channel in seller_landing_channels
            }
            seller_landing_cta_rates_by_channel = {
                channel: round((seller_landing_cta_counts_by_channel[channel] / seller_landing_view_counts_by_channel[channel]) * 100, 1)
                if seller_landing_view_counts_by_channel[channel] else 0
                for channel in seller_landing_channels
            }
            seller_landing_surfaces = ("seller_landing", "seller_receipt", "fsbo_guide", "pwa_seller_plan", "fsbo_provider_directory")
            seller_landing_view_counts_by_surface = {
                surface: len([
                    item for item in seller_landing_events
                    if item.get("event_type") == "fsbo_landing_viewed"
                    and str((item.get("metadata") or {}).get("surface") or "seller_landing").strip().lower() == surface
                ])
                for surface in seller_landing_surfaces
            }
            seller_landing_cta_counts_by_surface = {
                surface: len([
                    item for item in seller_landing_events
                    if item.get("event_type") == "fsbo_landing_cta_selected"
                    and str((item.get("metadata") or {}).get("surface") or "seller_landing").strip().lower() == surface
                ])
                for surface in seller_landing_surfaces
            }
            seller_landing_cta_rates_by_surface = {
                surface: round((seller_landing_cta_counts_by_surface[surface] / seller_landing_view_counts_by_surface[surface]) * 100, 1)
                if seller_landing_view_counts_by_surface[surface] else 0
                for surface in seller_landing_surfaces
            }
            seller_landing_package_cta_counts = {}
            for item in seller_landing_events:
                if item.get("event_type") != "fsbo_landing_cta_selected":
                    continue
                service_level = str((item.get("metadata") or {}).get("serviceLevel") or "").strip().lower()
                if service_level in {"free_intake", "seller_prep", "launch_kit", "flat_fee_mls", "offer_review", "contract_help", "premium_bundle"}:
                    seller_landing_package_cta_counts[service_level] = seller_landing_package_cta_counts.get(service_level, 0) + 1
            seller_landing_package_cta_counts = dict(sorted(
                seller_landing_package_cta_counts.items(), key=lambda item: (-item[1], item[0])
            ))
            seller_intake_event_types = {
                "fsbo_intake_opened", "fsbo_address_started", "fsbo_email_started",
                "fsbo_required_fields_ready",
                "fsbo_package_selected", "fsbo_goal_selected", "fsbo_required_fields_missing",
                "fsbo_request_submission_started", "fsbo_request_saved", "fsbo_request_save_failed",
                "fsbo_request_receipt_viewed", "fsbo_request_receipt_cleared",
                "fsbo_seller_plan_downloaded", "fsbo_seller_plan_copied", "fsbo_seller_plan_printed", "fsbo_seller_plan_shared", "fsbo_seller_support_contact_opened",
            }
            seller_intake_event_counts = {event_type: len([item for item in events if item.get("event_type") == event_type]) for event_type in seller_intake_event_types}
            # A package selection is earlier intent than a saved seller lead.
            # Keep only package-level counts so operations can prioritize the
            # most requested paid paths without retaining visitor details.
            seller_package_selection_counts = {}
            for item in events:
                if item.get("event_type") != "fsbo_package_selected":
                    continue
                service_level = str((item.get("metadata") or {}).get("serviceLevel") or "").strip().lower()
                if service_level in {"free_intake", "seller_prep", "launch_kit", "flat_fee_mls", "offer_review", "contract_help", "premium_bundle"}:
                    seller_package_selection_counts[service_level] = seller_package_selection_counts.get(service_level, 0) + 1
            seller_package_selection_counts = dict(sorted(
                seller_package_selection_counts.items(), key=lambda item: (-item[1], item[0])
            ))
            seller_receipt_delivery_statuses = {"sent", "failed", "not_configured", "missing_email"}
            seller_plan_receipt_counts = {status: len([
                item for item in events
                if item.get("event_type") == f"fsbo_seller_plan_receipt_{status}"
            ]) for status in seller_receipt_delivery_statuses}
            partner_application_receipt_counts = {status: len([
                item for item in events
                if item.get("event_type") == f"partner_application_receipt_{status}"
            ]) for status in seller_receipt_delivery_statuses}
            seller_address_started_count = seller_intake_event_counts["fsbo_address_started"]
            seller_email_started_count = seller_intake_event_counts["fsbo_email_started"]
            seller_required_ready_count = seller_intake_event_counts["fsbo_required_fields_ready"]
            seller_request_saved_count = seller_intake_event_counts["fsbo_request_saved"]
            seller_required_ready_rate = round((seller_required_ready_count / seller_address_started_count) * 100, 1) if seller_address_started_count else 0
            seller_ready_to_save_rate = round((seller_request_saved_count / seller_required_ready_count) * 100, 1) if seller_required_ready_count else 0
            # Seller package choices are an allowlisted product catalog. Surface
            # only aggregate submitted-request demand; do not expose seller,
            # property, campaign, or contact data just to measure revenue fit.
            seller_package_catalog = {
                "free_intake", "seller_prep", "launch_kit", "flat_fee_mls",
                "offer_review", "contract_help", "premium_bundle",
            }
            seller_package_request_counts = {}
            for lead in seller_leads:
                package_key = str(lead.get("service_level") or "").strip().lower()
                if package_key in seller_package_catalog:
                    seller_package_request_counts[package_key] = seller_package_request_counts.get(package_key, 0) + 1
            seller_package_request_counts = dict(sorted(
                seller_package_request_counts.items(), key=lambda item: (-item[1], item[0])
            ))
            buyer_signing_reminder_copied_count = len([
                item for item in events if item.get("event_type") == "buyer_signing_reminder_copied"
            ])
            priority_signing_sync_selected_count = len([
                item for item in events if item.get("event_type") == "priority_signing_sync_selected"
            ])
            brokerage_invite_total_count = len(brokerage_invites)
            brokerage_invite_accepted_count = len([
                invite for invite in brokerage_invites if str(invite.get("status") or "").lower() == "accepted"
            ])
            brokerage_invite_pending_count = len([
                invite for invite in brokerage_invites if str(invite.get("status") or "").lower() == "pending"
            ])
            brokerage_invite_aged_count = len([
                invite for invite in brokerage_invites
                if str(invite.get("status") or "").lower() == "pending"
                and (created_at := _parse_timestamp(invite.get("created_at")))
                and created_at <= now - timedelta(days=7)
            ])
            legal_acceptance_events = [
                item for item in events if item.get("event_type") == "legal_terms_accepted"
            ]
            legal_acceptance_count = len(legal_acceptance_events)
            # Keep this conversion cohort consistent with activation milestones:
            # the wizard may emit a fresh acceptance signal for a returning
            # session, but one agent must never become multiple denominator
            # entries. Anonymous acceptance events remain useful activity
            # signals above, but cannot be attributed to a first offer.
            legal_acceptance_user_ids = {
                str(item.get("user_id") or "").strip()
                for item in legal_acceptance_events
                if str(item.get("user_id") or "").strip()
            }
            legal_acceptance_to_first_offer_count = len(
                legal_acceptance_user_ids & activation_milestone_users["first_offer"]
            )
            metrics = {
                "offerCount": len(offers),
                "homebuyerOfferCount": len([o for o in offers if o.get("role") == "homebuyer"]),
                "agentOfferCount": len([o for o in offers if o.get("role") == "agent"]),
                "agentProfileCount": len(agent_profiles),
                "agentProfileCompleteCount": len([
                    profile for profile in agent_profiles if _agent_profile_complete(profile)
                ]),
                "agentProfileIncompleteCount": len(agent_profile_ids - complete_agent_profile_ids),
                "agentFirstOfferCount": len(agent_offer_counts),
                "agentWithoutOfferCount": len(agent_profile_ids - agent_offer_user_ids),
                "agentOfferWithoutActiveSubscriptionCount": len(agent_offer_user_ids - active_agent_subscription_ids),
                "activationFollowUpCount": len(activation_follow_up_queue),
                "retentionFollowUpCount": len([
                    item for item in activation_follow_up_queue if item.get("category") == "retention"
                ]),
                "retentionFollowUpAgedCount": retention_follow_up_aged_count,
                "trialEndingSoonCount": len(trial_ending_soon_queue),
                "trialEndingWithin3DaysCount": len([
                    item for item in trial_ending_soon_queue
                    if (trial_end := _parse_timestamp(item.get("trial_ends_at")))
                    and now <= trial_end <= now + timedelta(days=3)
                ]),
                "agentRepeatOfferCount": len([
                    user_id for user_id, count in agent_offer_counts.items() if count > 1
                ]),
                "agentRepeatOfferRate": round((
                    len([user_id for user_id, count in agent_offer_counts.items() if count > 1])
                    / len(agent_offer_counts)
                ) * 100) if agent_offer_counts else 0,
                "agentUpdatedDraftCount": agent_updated_draft_count,
                "investorOfferCount": len([o for o in offers if o.get("role") == "investor"]),
                **_offer_signing_summary(offers),
                "buyerSigningReminderCopiedCount": buyer_signing_reminder_copied_count,
                "prioritySigningSyncSelectedCount": priority_signing_sync_selected_count,
                "signwellWebhookVerificationConfigured": SIGNWELL_WEBHOOK_VERIFICATION_CONFIGURED,
                "offerVolume": total_volume,
                "subscriptionCount": len(subs),
                "brokerageCount": len(brokerages),
                "partnerLeadCount": len(partner_leads),
                "sandboxPartnerLeadCount": sandbox_partner_lead_count,
                "qualifiedPartnerLeadCount": len([lead for lead in partner_leads if lead.get("status") in {"qualified", "converted"}]),
                "sellerLeadCount": len(seller_leads),
                "sellerLandingViewCount": seller_landing_view_count,
                "sellerLandingCtaCount": seller_landing_cta_count,
                "sellerLandingCtaRate": round((seller_landing_cta_count / seller_landing_view_count) * 100, 1)
                if seller_landing_view_count else 0,
                "sellerLandingSupportPathsExpandedCount": seller_landing_support_paths_expanded_count,
                "sellerLandingViewCountsByChannel": seller_landing_view_counts_by_channel,
                "sellerLandingCtaCountsByChannel": seller_landing_cta_counts_by_channel,
                "sellerLandingCtaRatesByChannel": seller_landing_cta_rates_by_channel,
                "sellerLandingViewCountsBySurface": seller_landing_view_counts_by_surface,
                "sellerLandingCtaCountsBySurface": seller_landing_cta_counts_by_surface,
                "sellerLandingCtaRatesBySurface": seller_landing_cta_rates_by_surface,
                "sellerLandingSupportPathsExpandedCountsByChannel": seller_landing_support_paths_counts_by_channel,
                "sellerLandingPackageCtaCounts": seller_landing_package_cta_counts,
                "sellerIntakeEventCounts": seller_intake_event_counts,
                "sellerPackageSelectionCounts": seller_package_selection_counts,
                "sellerAddressStartedCount": seller_address_started_count,
                "sellerEmailStartedCount": seller_email_started_count,
                "sellerRequiredReadyCount": seller_required_ready_count,
                "sellerRequiredReadyRate": seller_required_ready_rate,
                "sellerReadyToSaveRate": seller_ready_to_save_rate,
                "sellerRequestSaveFailureCount": seller_intake_event_counts["fsbo_request_save_failed"],
                "sellerRequestReceiptViewedCount": seller_intake_event_counts["fsbo_request_receipt_viewed"],
                "sellerRequestReceiptClearedCount": seller_intake_event_counts["fsbo_request_receipt_cleared"],
                "sellerPlanDownloadCount": seller_intake_event_counts["fsbo_seller_plan_downloaded"],
                "sellerPlanCopiedCount": seller_intake_event_counts["fsbo_seller_plan_copied"],
                "sellerPlanPrintedCount": seller_intake_event_counts["fsbo_seller_plan_printed"],
                "sellerPlanSharedCount": seller_intake_event_counts["fsbo_seller_plan_shared"],
                "sellerSupportContactOpenedCount": seller_intake_event_counts["fsbo_seller_support_contact_opened"],
                "sellerPlanReceiptCounts": seller_plan_receipt_counts,
                "sellerPlanReceiptSentCount": seller_plan_receipt_counts["sent"],
                "sellerPlanReceiptFailureCount": (
                    seller_plan_receipt_counts["failed"]
                    + seller_plan_receipt_counts["not_configured"]
                    + seller_plan_receipt_counts["missing_email"]
                ),
                "sellerPackageRequestCounts": seller_package_request_counts,
                "sellerCampaignLeadCount": len(tracked_seller_campaign_leads),
                "sellerCampaignMediumCounts": seller_campaign_medium_counts,
                "sellerCampaignChannelCounts": seller_campaign_channel_counts,
                "landingAudienceSelectionCount": sum(landing_audience_selection_counts.values()),
                "landingAudienceSelectionCounts": landing_audience_selection_counts,
                "qualifiedSellerLeadCount": len([lead for lead in seller_leads if lead.get("status") in {"qualified", "converted"}]),
                "sellerFollowUpEmailStartCount": seller_follow_up_email_start_count,
                "sellerFollowUpEmailStartRate": round((seller_follow_up_email_start_count / len(seller_leads)) * 100, 1)
                if seller_leads else 0,
                "sellerReviewRequestCount": seller_review_request_count,
                "sellerReviewFollowUpCount": seller_review_follow_up_count,
                "sellerReviewFollowUpRate": round((seller_review_follow_up_count / seller_review_request_count) * 100, 1)
                if seller_review_request_count else 0,
                "sellerReviewViewedCount": seller_review_viewed_count,
                "sellerReviewVerifiedCount": seller_review_verified_count,
                "sellerReviewAttestationCount": seller_review_attestation_count,
                "sellerReviewAttestationGapCount": max(0, seller_review_verified_count - seller_review_attestation_count),
                "sellerReviewAttestationGapRate": round(
                    (max(0, seller_review_verified_count - seller_review_attestation_count) / seller_review_verified_count) * 100, 1
                ) if seller_review_verified_count else 0,
                "sellerReviewViewRate": round((seller_review_viewed_count / seller_review_request_count) * 100, 1)
                if seller_review_request_count else 0,
                "sellerReviewVerificationRate": round((seller_review_verified_count / seller_review_viewed_count) * 100, 1)
                if seller_review_viewed_count else 0,
                "sellerReviewAttestationRate": round((seller_review_attestation_count / seller_review_verified_count) * 100, 1)
                if seller_review_verified_count else 0,
                "activePartnerPlacementCount": len([placement for placement in partner_placements if placement.get("is_active")]),
                "paidPartnerActivationQueueCount": len(paid_partner_activation_queue),
                "paidPartnerLeadCount": paid_partner_lead_count,
                "partnerOnboardingReadyCount": partner_onboarding_ready_count,
                "partnerOnboardingInProgressCount": partner_onboarding_in_progress_count,
                "partnerOnboardingCompletedCount": partner_onboarding_completed_count,
                "partnerOnboardingOpenedEventCount": partner_onboarding_opened_event_count,
                "partnerOnboardingCompletedEventCount": partner_onboarding_completed_event_count,
                "partnerOnboardingAccessMissingCount": partner_onboarding_access_missing_count,
                "partnerOnboardingCompletionRate": round(
                    (partner_onboarding_completed_count / paid_partner_lead_count) * 100, 1
                ) if paid_partner_lead_count else 0,
                "paidPartnerAgreementConfirmedCount": paid_partner_agreement_confirmed_count,
                "paidPartnerAgreementConfirmationRate": round(
                    (paid_partner_agreement_confirmed_count / paid_partner_lead_count) * 100, 1
                ) if paid_partner_lead_count else 0,
                "paidPartnerActivationQueueAgedCount": paid_partner_activation_queue_aged_count,
                "paidPartnerActivationReadinessCounts": paid_partner_activation_readiness_counts,
                "partnerActivationRate": round((len(active_paid_partner_source_lead_ids) / paid_partner_lead_count) * 100)
                if paid_partner_lead_count else 0,
                "partnerActivationAvgDays": partner_activation_avg_days,
                "partnerFollowUpEmailStartCount": partner_follow_up_email_start_count,
                "partnerLandingViewCount": partner_landing_view_count,
                "partnerLandingCtaCount": partner_landing_cta_count,
                "partnerLandingCtaRate": round((partner_landing_cta_count / partner_landing_view_count) * 100, 1)
                if partner_landing_view_count else 0,
                "partnerApplicationOpenCount": partner_application_open_count,
                # Applications can open from saved or direct links without a
                # preceding landing CTA. Landing views are the comparable
                # exposure metric for this aggregate signal.
                "partnerApplicationOpenRate": round((partner_application_open_count / partner_landing_view_count) * 100, 1)
                if partner_landing_view_count else 0,
                "partnerApplicationTierSelectedCount": partner_application_tier_selected_count,
                "partnerApplicationEssentialsOpenCount": partner_application_essentials_open_count,
                "partnerApplicationEssentialsFocusCount": partner_application_essentials_focus_count,
                "partnerApplicationEssentialsReadyCount": partner_application_essentials_ready_count,
                "partnerApplicationBetaTermsAcknowledgedCount": partner_application_beta_terms_acknowledged_count,
                "partnerApplicationAbandonedCount": partner_application_abandoned_count,
                "partnerApplicationAbandonedRate": round(
                    (partner_application_abandoned_count / partner_application_open_count) * 100, 1
                ) if partner_application_open_count else 0,
                "partnerApplicationSaveFailureCount": partner_application_save_failure_count,
                "partnerCheckoutStartFailureCount": partner_checkout_start_failure_count,
                "partnerGuideExpandedCount": partner_guide_expanded_count,
                "partnerApplicationEssentialsFocusRate": round(
                    (partner_application_essentials_focus_count / partner_application_open_count) * 100, 1
                ) if partner_application_open_count else 0,
                "partnerLandingTierCtaCounts": partner_landing_tier_cta_counts,
                "partnerLandingCategoryCtaCounts": partner_landing_category_cta_counts,
                "partnerLandingChannelCounts": partner_landing_channel_counts,
                "partnerLandingViewCountsByChannel": partner_landing_view_counts_by_channel,
                "partnerLandingCtaCountsByChannel": partner_landing_cta_counts_by_channel,
                "partnerLandingCtaRatesByChannel": partner_landing_cta_rates_by_channel,
                "partnerLandingViewCountsBySurface": partner_landing_view_counts_by_surface,
                "partnerLandingCtaCountsBySurface": partner_landing_cta_counts_by_surface,
                "partnerLandingCtaRatesBySurface": partner_landing_cta_rates_by_surface,
                "partnerDirectoryApplicationStartCount": partner_directory_application_start_count,
                "partnerDirectoryPricingSelectionCount": partner_directory_pricing_selection_count,
                "partnerDirectoryEmptySearchCount": partner_directory_empty_search_count,
                "partnerDirectoryEmptySearchCategoryCounts": partner_directory_empty_search_category_counts,
                "partnerDirectoryEmptySearchChannelCounts": partner_directory_empty_search_channel_counts,
                "partnerCheckoutEventCounts": partner_checkout_event_counts,
                "partnerApplicationReceiptCounts": partner_application_receipt_counts,
                "partnerApplicationReceiptSentCount": partner_application_receipt_counts["sent"],
                "partnerApplicationReceiptFailureCount": (
                    partner_application_receipt_counts["failed"]
                    + partner_application_receipt_counts["not_configured"]
                    + partner_application_receipt_counts["missing_email"]
                ),
                "partnerCampaignCategoryCounts": partner_campaign_category_counts,
                "partnerCampaignTierCounts": partner_campaign_tier_counts,
                "partnerCampaignChannelCounts": partner_campaign_channel_counts,
                "partnerDirectoryImpressionCount": partner_directory_impression_count,
                "partnerDirectoryOutboundClickCount": partner_directory_outbound_click_count,
                "partnerDirectoryOutboundClickRate": round(
                    (partner_directory_outbound_click_count / partner_directory_impression_count) * 100, 1
                ) if partner_directory_impression_count else 0,
                "partnerDirectoryFsboSellerPlanImpressionCount": partner_directory_fsbo_seller_plan_impression_count,
                "partnerDirectoryFsboSellerPlanOutboundClickCount": partner_directory_fsbo_seller_plan_outbound_click_count,
                "partnerDirectoryPwaImpressionCount": partner_directory_pwa_impression_count,
                "partnerDirectoryPwaOutboundClickCount": partner_directory_pwa_outbound_click_count,
                "partnerDirectoryOfferCompletionImpressionCount": partner_directory_offer_completion_impression_count,
                "partnerDirectoryOfferCompletionOutboundClickCount": partner_directory_offer_completion_outbound_click_count,
                "partnerDirectoryOfferCompletionOutboundClickRate": round(
                    (partner_directory_offer_completion_outbound_click_count / partner_directory_offer_completion_impression_count) * 100, 1
                ) if partner_directory_offer_completion_impression_count else 0,
                "partnerDirectoryBuildReadinessImpressionCount": partner_directory_build_readiness_impression_count,
                "partnerDirectoryBuildReadinessOutboundClickCount": partner_directory_build_readiness_outbound_click_count,
                "partnerDirectoryBuildReadinessOutboundClickRate": round(
                    (partner_directory_build_readiness_outbound_click_count / partner_directory_build_readiness_impression_count) * 100, 1
                ) if partner_directory_build_readiness_impression_count else 0,
                "partnerCheckoutStartCount": partner_checkout_event_counts["checkout_started"],
                "partnerCheckoutStripeOpenCount": partner_checkout_event_counts["stripe_opened"],
                "partnerCheckoutCancellationCount": partner_checkout_event_counts["cancelled"],
                "partnerCheckoutRecoveryAvailableCount": partner_checkout_event_counts["cancelled"],
                "partnerCheckoutRecoveryStripeOpenCount": partner_checkout_recovery_stripe_open_count,
                "partnerCheckoutRecoveryStripeOpenRate": round(
                    (partner_checkout_recovery_stripe_open_count / partner_checkout_event_counts["cancelled"]) * 100, 1
                ) if partner_checkout_event_counts["cancelled"] else 0,
                "partnerCheckoutCompletionCount": partner_checkout_event_counts["completed"],
                "partnerCheckoutFailureCount": partner_checkout_event_counts["failed"],
                "partnerCheckoutStripeOpenRate": round(
                    (partner_checkout_event_counts["stripe_opened"] / partner_checkout_event_counts["checkout_started"]) * 100, 1
                ) if partner_checkout_event_counts["checkout_started"] else 0,
                "partnerCheckoutCompletionRate": round(
                    (partner_checkout_event_counts["completed"] / partner_checkout_event_counts["stripe_opened"]) * 100, 1
                ) if partner_checkout_event_counts["stripe_opened"] else 0,
                "partnerOnboardingLinkCreatedCount": partner_onboarding_link_created_count,
                "partnerOnboardingEmailSentCount": partner_onboarding_email_sent_count,
                "partnerOnboardingSetupIssuedCount": partner_onboarding_setup_issued_count,
                "partnerCheckoutSetupRecoveryCount": partner_checkout_setup_recovery_count,
                "eventCount": len(events),
                "roadmapCount": len(roadmap),
                "roadmapBlockedCount": len([item for item in roadmap if item.get("status") == "blocked"]),
                "qaScenarioCount": len(qa_scenarios),
                "qaVerifiedCount": len([item for item in qa_scenarios if item.get("current_status") in {"passed", "staging_passed", "production"}]),
                "releaseCount": len(releases),
                "stripeWebhookEventCount": len(stripe_webhook_events),
                "stripeTestWebhookSecretConfigured": STRIPE_TEST_WEBHOOK_SECRET_CONFIGURED,
                "stripeWebhookEventTypeCounts": stripe_webhook_event_type_counts,
                "stripeWebhookProcessedCount": len([
                    item for item in stripe_webhook_events if item.get("processing_state") == "processed"
                ]),
                "stripeWebhookAttentionCount": len([
                    item for item in stripe_webhook_events
                    if item.get("processing_state") == "failed"
                ]),
                "stripeWebhookRetryableCount": len([
                    item for item in stripe_webhook_events
                    if item.get("processing_state") in {"received", "failed"}
                ]),
                "stripeWebhookInvoiceFailureCount": stripe_webhook_event_type_counts.get("invoice.payment_failed", 0),
                "stripeWebhookRecoveryCount": stripe_webhook_event_type_counts.get("invoice.paid", 0) + stripe_webhook_event_type_counts.get("invoice.payment_succeeded", 0),
                "resendDeliveryEventCount": len(resend_delivery_events),
                "resendDeliveryStatusCounts": resend_delivery_status_counts,
                "resendDeliveryFamilyCounts": resend_delivery_family_counts,
                "resendSuppressionEventCounts": resend_suppression_event_counts,
                "resendDeliveryAttentionCount": resend_delivery_attention_count,
                "resendDeliveryRetryableCount": resend_delivery_retryable_count,
                "resendDeliveryProcessedCount": len([
                    item for item in resend_delivery_events
                    if item.get("processing_state") == "processed"
                ]),
                "resendDeliveryTerminalCount": sum(
                    resend_delivery_status_counts[status]
                    for status in ("delivered", "bounced", "complained", "suppressed")
                ),
                "resendDeliverySuccessRate": round(
                    (resend_delivery_status_counts["delivered"] / sum(
                        resend_delivery_status_counts[status]
                        for status in ("delivered", "bounced", "complained", "suppressed")
                    )) * 100,
                    1,
                ) if sum(
                    resend_delivery_status_counts[status]
                    for status in ("delivered", "bounced", "complained", "suppressed")
                ) else 0,
                "billingPortalOpenCount": len([
                    item for item in events if item.get("event_type") == "billing_portal_opened"
                ]),
                "subscriptionUsageNearLimitViewCount": usage_near_limit_view_count,
                "subscriptionUsageExhaustedViewCount": usage_exhausted_view_count,
                "subscriptionCheckoutStartCount": subscription_checkout_start_count,
                "subscriptionCheckoutRedirectCount": subscription_checkout_redirect_count,
                "subscriptionCheckoutReturnCount": subscription_checkout_return_count,
                "subscriptionCheckoutFailureCount": subscription_checkout_failure_count,
                "subscriptionCheckoutRecoveryShownCount": subscription_checkout_recovery_shown_count,
                "subscriptionCheckoutRecoveryStartCount": subscription_checkout_recovery_start_count,
                "subscriptionCheckoutReturnRate": round(
                    (subscription_checkout_return_count / subscription_checkout_start_count) * 100,
                    1,
                ) if subscription_checkout_start_count else 0,
                "subscriptionCheckoutStartBySource": subscription_checkout_start_by_source,
                "subscriptionCheckoutReturnBySource": subscription_checkout_return_by_source,
                "onDemandCheckoutStartCount": subscription_checkout_start_by_source.get("ondemand", 0),
                "onDemandLandingViewCount": ondemand_landing_view_count,
                "onDemandLandingViewCountsByChannel": ondemand_landing_view_counts_by_channel,
                "onDemandLandingViewCountsByCampaign": ondemand_landing_view_counts_by_campaign,
                "onDemandCheckoutStartCountsByChannel": ondemand_checkout_start_counts_by_channel,
                "onDemandCheckoutStartCountsByCampaign": ondemand_checkout_start_counts_by_campaign,
                "onDemandCheckoutReturnCountsByChannel": ondemand_checkout_return_counts_by_channel,
                "onDemandCheckoutReturnCountsByCampaign": ondemand_checkout_return_counts_by_campaign,
                "onDemandCheckoutStartRatesByChannel": ondemand_checkout_start_rates_by_channel,
                "onDemandCheckoutStartRatesByCampaign": ondemand_checkout_start_rates_by_campaign,
                "onDemandCheckoutReturnRatesByChannel": ondemand_checkout_return_rates_by_channel,
                "onDemandCheckoutReturnRatesByCampaign": ondemand_checkout_return_rates_by_campaign,
                "onDemandMagicLinkCountsByChannel": ondemand_magic_link_counts_by_channel,
                "onDemandMagicLinkCountsByCampaign": ondemand_magic_link_counts_by_campaign,
                "onDemandEmailStartedCountsByChannel": ondemand_email_started_counts_by_channel,
                "onDemandEmailStartedCountsByCampaign": ondemand_email_started_counts_by_campaign,
                "onDemandTermsAcceptedCountsByChannel": ondemand_terms_accepted_counts_by_channel,
                "onDemandTermsAcceptedCountsByCampaign": ondemand_terms_accepted_counts_by_campaign,
                "onDemandTrialEntryCount": ondemand_trial_entry_count,
                "onDemandEmailStartedCount": ondemand_email_started_count,
                "onDemandEmailStartRate": round((ondemand_email_started_count / ondemand_landing_view_count) * 100, 1)
                if ondemand_landing_view_count else 0,
                "onDemandMagicLinkRequestedCount": ondemand_magic_link_requested_count,
                "onDemandMagicLinkRequestRate": round((ondemand_magic_link_requested_count / ondemand_landing_view_count) * 100, 1)
                if ondemand_landing_view_count else 0,
                "onDemandTermsAcceptedCount": ondemand_terms_accepted_count,
                "onDemandTermsAcceptedRate": round((ondemand_terms_accepted_count / ondemand_landing_view_count) * 100, 1)
                if ondemand_landing_view_count else 0,
                "onDemandCheckoutReturnCount": subscription_checkout_return_by_source.get("ondemand", 0),
                "onDemandCheckoutReturnRate": round(
                    (subscription_checkout_return_by_source.get("ondemand", 0)
                    / subscription_checkout_start_by_source.get("ondemand", 0)) * 100,
                    1,
                ) if subscription_checkout_start_by_source.get("ondemand", 0) else 0,
                "onDemandFirstOfferStartCount": ondemand_first_offer_start_count,
                "onDemandFirstOfferStartRate": round(
                    (ondemand_first_offer_start_count
                    / subscription_checkout_return_by_source.get("ondemand", 0)) * 100,
                    1,
                ) if subscription_checkout_return_by_source.get("ondemand", 0) else 0,
                "onDemandTransactionPickerOpenedCount": ondemand_transaction_picker_opened_count,
                "onDemandTransactionWorkflowSelectedCounts": ondemand_transaction_workflow_selected_counts,
                "onDemandTransactionPickerOpenedRate": round(
                    (ondemand_transaction_picker_opened_count
                    / subscription_checkout_return_by_source.get("ondemand", 0)) * 100,
                    1,
                ) if subscription_checkout_return_by_source.get("ondemand", 0) else 0,
                "homebuyerLandingViewCount": homebuyer_landing_view_count,
                "homebuyerLandingReadyListOpenCount": homebuyer_landing_ready_list_open_count,
                "homebuyerLandingReadyListOpenRate": round(
                    (homebuyer_landing_ready_list_open_count / homebuyer_landing_view_count) * 100, 1
                ) if homebuyer_landing_view_count else 0,
                "homebuyerLandingCtaCount": homebuyer_landing_cta_count,
                "homebuyerLandingCtaRate": round((homebuyer_landing_cta_count / homebuyer_landing_view_count) * 100, 1)
                if homebuyer_landing_view_count else 0,
                "homebuyerLandingOfferStartedCount": homebuyer_landing_offer_started_count,
                # A guided workspace can be opened from a direct, shareable
                # buyer route as well as from the landing-page CTA.  Those are
                # intentionally separate aggregate events, so using CTA clicks
                # as this denominator can produce impossible-looking rates over
                # 100%.  Landing views are the consistent acquisition surface.
                "homebuyerLandingOfferStartRate": round((homebuyer_landing_offer_started_count / homebuyer_landing_view_count) * 100, 1)
                if homebuyer_landing_view_count else 0,
                "homebuyerLandingViewCountsByChannel": homebuyer_landing_view_counts_by_channel,
                "homebuyerLandingOfferStartedCountsByChannel": homebuyer_landing_offer_started_counts_by_channel,
                "homebuyerLandingOfferStartRatesByChannel": homebuyer_landing_offer_start_rates_by_channel,
                "homebuyerCheckoutCancelledCount": homebuyer_checkout_cancelled_count,
                "homebuyerCheckoutRecoveryStartCount": homebuyer_checkout_recovery_start_count,
                "homebuyerCheckoutCancelledCountsByChannel": homebuyer_checkout_cancelled_counts_by_channel,
                "homebuyerCheckoutRecoveryStartCountsByChannel": homebuyer_checkout_recovery_start_counts_by_channel,
                "homebuyerCheckoutRecoveryStartRate": round(
                    (homebuyer_checkout_recovery_start_count / homebuyer_checkout_cancelled_count) * 100, 1
                ) if homebuyer_checkout_cancelled_count else 0,
                "fsboGuideViewCount": fsbo_guide_view_count,
                "fsboGuideCtaCount": fsbo_guide_cta_count,
                "fsboGuidePackageCtaCounts": fsbo_guide_package_cta_counts,
                "fsboGuideViewCountsByChannel": fsbo_guide_view_counts_by_channel,
                "fsboGuideCtaCountsByChannel": fsbo_guide_cta_counts_by_channel,
                "fsboGuideCtaRatesByChannel": fsbo_guide_cta_rates_by_channel,
                "fsboGuideCtaRate": round((fsbo_guide_cta_count / fsbo_guide_view_count) * 100, 1)
                if fsbo_guide_view_count else 0,
                "fsboClosingChecklistViewCount": fsbo_closing_checklist_view_count,
                "fsboClosingChecklistCtaCount": fsbo_closing_checklist_cta_count,
                "fsboClosingChecklistPackageCtaCounts": fsbo_closing_checklist_package_cta_counts,
                "fsboClosingChecklistCtaRate": round((fsbo_closing_checklist_cta_count / fsbo_closing_checklist_view_count) * 100, 1)
                if fsbo_closing_checklist_view_count else 0,
                "agentLandingViewCount": agent_landing_view_count,
                "agentLandingQuestionOneViewCount": agent_landing_question_one_view_count,
                "agentLandingQuestionOneViewRate": round(
                    (agent_landing_question_one_view_count / agent_landing_view_count) * 100, 1
                ) if agent_landing_view_count else 0,
                "agentLandingQuestionOneOpenCount": agent_landing_question_one_open_count,
                "agentLandingQuestionOneOpenRate": round(
                    (agent_landing_question_one_open_count / agent_landing_view_count) * 100, 1
                ) if agent_landing_view_count else 0,
                "agentLandingCtaCount": agent_landing_cta_count,
                "agentLandingAuthOpenCount": agent_landing_auth_open_count,
                "agentLandingEmailStartCount": agent_landing_email_start_count,
                "agentLandingEmailStartRate": round(
                    (agent_landing_email_start_count / agent_landing_auth_open_count) * 100, 1
                ) if agent_landing_auth_open_count else 0,
                "agentLandingMagicLinkRequestCount": agent_landing_magic_link_request_count,
                "agentLandingMagicLinkFailureCount": agent_landing_magic_link_failure_count,
                "agentLandingMagicLinkRequestRate": round(
                    (agent_landing_magic_link_request_count / agent_landing_email_start_count) * 100, 1
                ) if agent_landing_email_start_count else 0,
                "agentResourceLinksExpandedCount": agent_resource_links_expanded_count,
                "agentLandingCtaRate": round((agent_landing_cta_count / agent_landing_view_count) * 100, 1)
                if agent_landing_view_count else 0,
                "agentWorkflowGuideViewCount": agent_workflow_guide_view_count,
                "agentWorkflowGuideCtaCount": agent_workflow_guide_cta_count,
                "agentWorkflowGuideCtaRate": round((agent_workflow_guide_cta_count / agent_workflow_guide_view_count) * 100, 1)
                if agent_workflow_guide_view_count else 0,
                "agentLandingViewCountsByChannel": agent_landing_view_counts_by_channel,
                "agentLandingCtaCountsByChannel": agent_landing_cta_counts_by_channel,
                "agentLandingCtaRatesByChannel": agent_landing_cta_rates_by_channel,
                "agentLandingViewCountsByCampaign": agent_landing_view_counts_by_campaign,
                "agentLandingCtaCountsByCampaign": agent_landing_cta_counts_by_campaign,
                "agentLandingCtaRatesByCampaign": agent_landing_cta_rates_by_campaign,
                "agentLandingCtaPathCounts": agent_landing_cta_path_counts,
                "agentWorkflowGuideCtaPathCounts": agent_workflow_guide_cta_path_counts,
                "agentLandingDraftHandoffUserCount": agent_landing_draft_handoff_user_count,
                "agentLandingDraftHandoffRate": round((agent_landing_draft_handoff_user_count / agent_landing_view_count) * 100, 1)
                if agent_landing_view_count else 0,
                "agentLandingSellerWorkspaceHandoffUserCount": agent_landing_seller_workspace_handoff_user_count,
                "agentLandingRelationshipWorkspaceHandoffUserCount": agent_landing_relationship_workspace_handoff_user_count,
                "agentTransactionChoiceCounts": agent_transaction_choice_counts,
                "agentWorkflowResumeCount": agent_workflow_resume_count,
                "agentFormPackageInterviewViewCount": agent_form_package_interview_view_count,
                "agentFormPackageSelectionCount": agent_form_package_selection_count,
                "agentFormPackageSelectionRate": round(
                    (agent_form_package_selection_count / agent_form_package_interview_view_count) * 100, 1
                ) if agent_form_package_interview_view_count else 0,
                "agentFormPackageStartedCount": agent_form_package_started_count,
                "agentFormPackageStartRate": round(
                    (agent_form_package_started_count / agent_form_package_selection_count) * 100, 1
                ) if agent_form_package_selection_count else 0,
                "agentFormPackageNestedChoiceCount": agent_form_package_nested_choice_count,
                "agentFormPackageNestedChoiceRate": round(
                    (agent_form_package_nested_choice_count / agent_form_package_selection_count) * 100, 1
                ) if agent_form_package_selection_count else 0,
                "agentFormPackageInterviewAbandonedCount": agent_form_package_interview_abandoned_count,
                "agentFormPackageFollowUpAbandonedCount": agent_form_package_follow_up_abandoned_count,
                "agentFormPackageHandoffRecoveryCount": agent_form_package_handoff_recovery_count,
                "agentFormPackageInterviewCountsByWorkflow": agent_form_package_interview_counts_by_workflow,
                "agentFormPackageSelectionCountsByWorkflow": agent_form_package_selection_counts_by_workflow,
                "agentFormPackageStartedCountsByWorkflow": agent_form_package_started_counts_by_workflow,
                "agentFormPackageNestedChoiceCountsByWorkflow": agent_form_package_nested_choice_counts_by_workflow,
                "agentFormPackageDirectStartedCount": agent_form_package_direct_started_count,
                "agentFormPackageDirectStartedCountsByWorkflow": agent_form_package_direct_started_counts_by_workflow,
                "agentFormPackageDirectQuestionOpenedCount": agent_form_package_direct_question_opened_count,
                "agentPrivateReviewDraftSavedCount": agent_private_review_draft_saved_count,
                "agentPrivateReviewDraftSavedByForm": agent_private_review_draft_saved_by_form,
                "agentPrivateReviewNextStepClickedCount": agent_private_review_next_step_clicked_count,
                "agentPrivateReviewTrialCtaSelectedCount": agent_private_review_trial_cta_selected_count,
                "investorLandingViewCount": investor_landing_view_count,
                "investorLandingCtaCount": investor_landing_cta_count,
                "investorLandingCtaRate": round((investor_landing_cta_count / investor_landing_view_count) * 100, 1)
                if investor_landing_view_count else 0,
                "investorLandingViewCountsByChannel": investor_landing_view_counts_by_channel,
                "investorLandingCtaCountsByChannel": investor_landing_cta_counts_by_channel,
                "investorLandingCtaRatesByChannel": investor_landing_cta_rates_by_channel,
                "investorOfferGuideViewCount": investor_offer_guide_view_count,
                "investorOfferGuideCtaCount": investor_offer_guide_cta_count,
                "investorOfferGuideViewCountsByChannel": investor_offer_guide_view_counts_by_channel,
                "investorOfferGuideCtaCountsByChannel": investor_offer_guide_cta_counts_by_channel,
                "investorOfferGuideCtaRate": round((investor_offer_guide_cta_count / investor_offer_guide_view_count) * 100, 1)
                if investor_offer_guide_view_count else 0,
                "investorLandingWorkspaceHandoffUserCount": investor_landing_workspace_handoff_user_count,
                "investorLandingWorkspaceHandoffRate": round((investor_landing_workspace_handoff_user_count / investor_landing_view_count) * 100, 1)
                if investor_landing_view_count else 0,
                "brokerageInviteSentCount": len([
                    item for item in events if item.get("event_type") == "brokerage_invite_sent"
                ]),
                "brokerageInviteResendCount": len([
                    item for item in events
                    if item.get("event_type") == "brokerage_invite_sent"
                    and (item.get("metadata") or {}).get("isResend") is True
                ]),
                "brokerageInviteTotalCount": brokerage_invite_total_count,
                "brokerageInviteAcceptedCount": brokerage_invite_accepted_count,
                "brokerageInvitePendingCount": brokerage_invite_pending_count,
                "brokerageInviteAgedCount": brokerage_invite_aged_count,
                "brokerageInviteAcceptanceRate": round(
                    (brokerage_invite_accepted_count / brokerage_invite_total_count) * 100, 1
                ) if brokerage_invite_total_count else 0,
                "legalAcceptanceCount": legal_acceptance_count,
                "billingPortalOpenBySource": billing_portal_open_by_source,
                "usageNearLimitBillingPortalOpenCount": billing_portal_open_by_source.get("usage_near_limit", 0),
                "usageExhaustedBillingPortalOpenCount": billing_portal_open_by_source.get("usage_exhausted", 0),
                "usageNearLimitBillingPortalOpenRate": round(
                    (billing_portal_open_by_source.get("usage_near_limit", 0) / usage_near_limit_view_count) * 100, 1
                ) if usage_near_limit_view_count else 0,
                "usageExhaustedBillingPortalOpenRate": round(
                    (billing_portal_open_by_source.get("usage_exhausted", 0) / usage_exhausted_view_count) * 100, 1
                ) if usage_exhausted_view_count else 0,
                "activationDashboardViewCount": activation_dashboard_view_count,
                "activationDashboardViewerCount": activation_dashboard_viewer_count,
                "activationActionCount": activation_action_count,
                "activationActionUserCount": activation_action_user_count,
                "activationActionRate": round((activation_action_user_count / activation_dashboard_viewer_count) * 100)
                if activation_dashboard_viewer_count else 0,
                "activationPrimaryActionCount": activation_primary_action_count,
                "activationSecondaryActionCount": activation_secondary_action_count,
                "activationActionsByStage": activation_actions_by_stage,
                "activationSubscriptionActionsByBilling": activation_subscription_actions_by_billing,
                "repeatActivationReuseSelectionCount": repeat_activation_reuse_selection_count,
                "repeatOfferTermsReuseStartCount": repeat_offer_terms_reuse_start_count,
                "repeatOfferTermsReuseUserCount": repeat_offer_terms_reuse_user_count,
                "packetGenerationFailureCount": packet_generation_failure_count,
                "packetGenerationFailureCounts": packet_generation_failure_counts,
                "packetGenerationRetryCount": packet_generation_retry_count,
                "packetGenerationRecoveredCount": packet_generation_recovered_count,
                "packetGenerationRetryRecoveryRate": round(
                    (packet_generation_recovered_count / packet_generation_retry_count) * 100, 1
                ) if packet_generation_retry_count else 0,
                "pwaInstallEventCounts": pwa_install_event_counts,
                "pwaInstallShownSurfaceCounts": pwa_install_shown_surface_counts,
                "pwaInstallAcceptedSurfaceCounts": pwa_install_accepted_surface_counts,
                "pwaInstallPlatformCounts": pwa_install_platform_counts,
                "pwaSellerPlanShortcutCount": pwa_seller_plan_shortcut_count,
                "pwaBuyerOfferShortcutCount": pwa_buyer_offer_shortcut_count,
                "pwaOfflineRecoveryCount": pwa_offline_recovery_count,
                "pwaAuthenticatedShortcutCounts": pwa_authenticated_shortcut_counts,
                "pwaAuthenticatedShortcutPlatformCounts": pwa_authenticated_shortcut_platform_counts,
                "pwaAuthenticatedShortcutRepeatUserCount": pwa_authenticated_shortcut_repeat_user_count,
                "pwaSharedContextEventCounts": pwa_shared_context_event_counts,
                "sharedFormCatalogOpenCount": shared_form_catalog_open_count,
                "fsboProviderDirectoryOpenCount": fsbo_provider_directory_open_count,
                "pwaInstallShownCount": pwa_install_event_counts["shown"],
                "pwaInstallNativeAvailableCount": pwa_install_event_counts["native_available"],
                "pwaInstallCtaClickCount": pwa_install_event_counts["cta_clicked"],
                "pwaInstallPromptOpenCount": pwa_install_event_counts["prompt_opened"],
                "pwaInstallInstructionsOpenCount": pwa_install_event_counts["instructions_opened"],
                "pwaInstallAcceptedCount": pwa_install_event_counts["accepted"],
                "pwaInstallDismissedCount": pwa_install_event_counts["dismissed"],
                "pwaInstalledCount": pwa_install_event_counts["installed"],
                "pwaInstallReturnedCount": pwa_install_event_counts["returned"],
                "pwaInstallCtaClickRate": round(
                    (pwa_install_event_counts["cta_clicked"] / pwa_install_event_counts["shown"]) * 100, 1
                ) if pwa_install_event_counts["shown"] else 0,
                "pwaInstallNativeAvailableRate": round(
                    (pwa_install_event_counts["native_available"] / pwa_install_event_counts["shown"]) * 100, 1
                ) if pwa_install_event_counts["shown"] else 0,
                "pwaInstallPromptOpenRate": round(
                    (pwa_install_event_counts["prompt_opened"] / pwa_install_event_counts["cta_clicked"]) * 100, 1
                ) if pwa_install_event_counts["cta_clicked"] else 0,
                "pwaInstallAcceptedRate": round(
                    (pwa_install_event_counts["accepted"] / pwa_install_event_counts["prompt_opened"]) * 100, 1
                ) if pwa_install_event_counts["prompt_opened"] else 0,
                "pwaInstallGuidanceOpenRate": round(
                    (pwa_install_event_counts["instructions_opened"] / pwa_install_event_counts["shown"]) * 100, 1
                ) if pwa_install_event_counts["shown"] else 0,
                "pwaInstallCompletionRate": round(
                    (pwa_install_event_counts["installed"] / pwa_install_event_counts["prompt_opened"]) * 100, 1
                ) if pwa_install_event_counts["prompt_opened"] else 0,
                "pwaInstallReturnRate": round(
                    (pwa_install_event_counts["returned"] / (
                        pwa_install_event_counts["accepted"] + pwa_install_event_counts["instructions_opened"]
                    )) * 100, 1
                ) if (pwa_install_event_counts["accepted"] + pwa_install_event_counts["instructions_opened"]) else 0,
                "activationFollowUpEmailStartCount": activation_follow_up_email_start_count,
                "brokerageActivationFollowUpEmailStartCount": brokerage_activation_follow_up_email_start_count,
                "activationMilestoneCounts": activation_milestone_counts,
                "activationMilestoneConversionCounts": activation_milestone_conversion_counts,
                "activationFirstOfferRate": round((
                    activation_milestone_conversion_counts["profile_to_first_offer"] / activation_milestone_counts["profile"]
                ) * 100, 1) if activation_milestone_counts["profile"] else 0,
                "activationSubscriptionRate": round((
                    activation_milestone_conversion_counts["first_offer_to_subscription"] / activation_milestone_counts["first_offer"]
                ) * 100, 1) if activation_milestone_counts["first_offer"] else 0,
                "feedbackCount": len(feedback),
                "missingFormRequestCount": missing_form_request_count,
                "missingFormRequestCodeCounts": missing_form_request_code_counts,
                "missingFormRecentCodeCounts": missing_form_recent_code_counts,
                "missingFormTopCodes": list(missing_form_request_code_counts)[:5],
                "missingFormPriority": _missing_form_request_priority(feedback),
                "missingFormIntakeBriefCopyCount": missing_form_intake_brief_copy_count,
                # Generated AI outputs are useful context, but do not count as
                # human calibration evidence for the five-scenario release gate.
                "aiReviewOutputCount": len(ai_review_outputs),
                "aiReviewOutputModeCounts": ai_review_output_mode_counts,
                "aiCalibrationFeedbackCount": len(_ai_calibration_scenario_ids(feedback)),
                "aiCalibrationScenarioIds": _ai_calibration_scenario_ids(feedback),
                "aiCalibrationReviewStartCount": len([
                    item for item in events if item.get("event_type") == "ai_calibration_review_started"
                ]),
                "aiCalibrationPacketDownloadCount": len([
                    item for item in events if item.get("event_type") == "ai_calibration_reviewer_packet_downloaded"
                ]),
                "aiCalibrationReviewerInviteCopyCount": len([
                    item for item in events if item.get("event_type") == "ai_calibration_reviewer_invite_copied"
                ]),
                "aiCalibrationReviewerEmailStartCount": len([
                    item for item in events if item.get("event_type") == "ai_calibration_reviewer_email_started"
                ]),
                "aiCalibrationReviewCompletionCount": len([
                    item for item in events if item.get("event_type") == "ai_calibration_review_completed"
                ]),
            }
            metrics["legalAcceptanceUserCount"] = len(legal_acceptance_user_ids)
            metrics["legalAcceptanceToFirstOfferCount"] = legal_acceptance_to_first_offer_count
            metrics["legalAcceptanceToFirstOfferRate"] = round((
                legal_acceptance_to_first_offer_count / len(legal_acceptance_user_ids)
            ) * 100, 1) if legal_acceptance_user_ids else 0
            metrics["aiCalibrationReviewCompletionRate"] = round((
                metrics["aiCalibrationReviewCompletionCount"] / metrics["aiCalibrationReviewStartCount"]
            ) * 100, 1) if metrics["aiCalibrationReviewStartCount"] else 0
            ai_calibration_scenario_funnel = {
                scenario: {"starts": 0, "packet_downloads": 0, "completions": 0}
                for scenario in AI_CALIBRATION_SCENARIOS
            }
            for item in events:
                event_type = item.get("event_type")
                metadata = item.get("metadata") or {}
                if event_type == "ai_calibration_reviewer_packet_downloaded":
                    requested = metadata.get("missingScenarios") or metadata.get("missing_scenarios") or []
                    if isinstance(requested, list):
                        for scenario in requested:
                            scenario = str(scenario or "").upper()
                            if scenario in ai_calibration_scenario_funnel:
                                ai_calibration_scenario_funnel[scenario]["packet_downloads"] += 1
                    continue
                scenario = str(metadata.get("calibrationScenario") or metadata.get("calibration_scenario") or "").upper()
                if scenario not in ai_calibration_scenario_funnel:
                    continue
                if event_type == "ai_calibration_review_started":
                    ai_calibration_scenario_funnel[scenario]["starts"] += 1
                elif event_type == "ai_calibration_review_completed":
                    ai_calibration_scenario_funnel[scenario]["completions"] += 1
            metrics["aiCalibrationScenarioFunnel"] = ai_calibration_scenario_funnel
            ai_calibration_dispositions = {"keep": 0, "revise": 0, "remove": 0}
            ai_calibration_scenario_dispositions = {
                scenario: {"keep": 0, "revise": 0, "remove": 0}
                for scenario in AI_CALIBRATION_SCENARIOS
            }
            for item in feedback:
                if not _is_ai_calibration_evidence(item):
                    continue
                scenario = str(item.get("calibration_scenario") or "").upper()
                message = str(item.get("message") or "").lower()
                for disposition in ai_calibration_dispositions:
                    if f"reviewer disposition: {disposition}" in message:
                        ai_calibration_dispositions[disposition] += 1
                        if scenario in ai_calibration_scenario_dispositions:
                            ai_calibration_scenario_dispositions[scenario][disposition] += 1
                        break
            metrics["aiCalibrationDispositionCounts"] = ai_calibration_dispositions
            metrics["aiCalibrationScenarioDispositionCounts"] = ai_calibration_scenario_dispositions
            # Five anonymized, human-reviewed scenarios are the minimum evidence
            # threshold documented for any AI scoring/calibration expansion. Keep
            # this as an explicit dashboard signal so an operator cannot confuse
            # having a feedback feed with having enough calibration evidence.
            metrics["aiCalibrationTarget"] = 5
            metrics["aiCalibrationMissingScenarioIds"] = sorted(
                AI_CALIBRATION_SCENARIOS - set(metrics["aiCalibrationScenarioIds"])
            )
            metrics["aiCalibrationReady"] = (
                set(metrics["aiCalibrationScenarioIds"]) == AI_CALIBRATION_SCENARIOS
            )
            _json(self, 200, {
                "metrics": metrics,
                "offers": offers,
                "events": events,
                "subscriptions": subs,
                "brokerages": brokerages,
                "partnerLeads": partner_leads,
                "sellerLeads": seller_leads,
                "partnerPlacements": partner_placements,
                "paidPartnerActivationQueue": paid_partner_activation_queue[:50],
                "roadmap": roadmap,
                "qaScenarios": qa_scenarios,
                "qaRuns": qa_runs,
                "releases": releases,
                "stripeWebhookEvents": stripe_webhook_events,
                "showings": [],
                "feedback": feedback,
                "activationFollowUpQueue": activation_follow_up_queue[:50],
                "trialEndingSoonQueue": trial_ending_soon_queue[:50],
            })
        except Exception as e:
            # Keep the browser response concise, while preserving enough
            # server-only context to diagnose an authenticated scope failure.
            # This is especially important for private agreement drafts: an
            # empty list is valid, but a hidden 500 otherwise has no trace.
            failed_scope = locals().get("scope") or "default"
            print(f"Admin dashboard GET failed (scope={failed_scope}): {type(e).__name__}: {str(e)[:300]}")
            _json(self, 500, {"error": str(e)})

    def do_POST(self):
        if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
            _json(self, 500, {"error": "Supabase env vars missing"})
            return
        try:
            import asyncio
            query = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            verify_token = str((query.get("verify_seller_review") or [""])[0]).strip()
            attest_session = str((query.get("attest_seller_review") or [""])[0]).strip()
            save_session = str((query.get("save_seller_questionnaire") or [""])[0]).strip()
            sign_session = str((query.get("sign_seller_questionnaire") or [""])[0]).strip()
            if verify_token or attest_session or save_session or sign_session:
                length = int(self.headers.get("Content-Length", "0") or "0")
                if length <= 0 or length > MAX_BODY_BYTES:
                    _json(self, 400, {"error": "Invalid request size."})
                    return
                data = json.loads(self.rfile.read(length).decode("utf-8"))
                if verify_token:
                    result = asyncio.run(_verify_seller_review(verify_token, data))
                elif save_session:
                    result = asyncio.run(_save_seller_questionnaire(save_session, data))
                elif sign_session:
                    result = asyncio.run(_send_seller_questionnaire_for_signature(sign_session))
                else:
                    result = asyncio.run(_attest_seller_review(attest_session, data))
                _json(self, 200, result)
                return
            user = asyncio.run(_verified_user(self.headers.get("authorization", "")))
            if not user:
                _json(self, 401, {"error": "A valid signed-in session is required."})
                return
            length = int(self.headers.get("Content-Length", "0") or "0")
            if length <= 0 or length > MAX_SOURCE_UPLOAD_BODY_BYTES:
                _json(self, 400, {"error": "Invalid request size."})
                return
            raw_body = self.rfile.read(length)
            data = json.loads(raw_body.decode("utf-8"))
            if data.get("action") == "load_agent_subscription":
                if set(data) != {"action"}:
                    _json(self, 400, {"error": "The subscription request does not accept client account or billing data."})
                    return
                try:
                    subscription = asyncio.run(_agent_subscription(user))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except RuntimeError:
                    _json(self, 503, {"error": "Your subscription could not be loaded. Please try again."})
                    return
                _json(self, 200, {"ok": True, "subscription": subscription})
                return
            if data.get("action") == "upload_platform_form_source":
                source = asyncio.run(platform_source._upload_source(user, raw_body))
                _json(self, 201, {"ok": True, "source": source})
                return
            if data.get("action") == "save_agent_offer_draft":
                if length > MAX_AGENT_OFFER_DRAFT_BODY_BYTES:
                    _json(self, 413, {"error": "The offer draft is too large to save."})
                    return
                try:
                    offer = asyncio.run(_save_agent_offer_draft(user, data))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except PermissionError as exc:
                    _json(self, 409, {"error": str(exc)})
                    return
                except (httpx.HTTPError, RuntimeError):
                    _json(self, 503, {"error": "The draft save could not be confirmed."})
                    return
                _json(self, 201 if offer.get("created") else 200, {"ok": True, "offer": offer})
                return
            if length > MAX_BODY_BYTES:
                listing_action = data.get("action") in {"create_native_listing_draft", "create_txr_1101_draft", "update_txr_1101_draft", "create_txr_1102_draft", "update_txr_1102_draft"}
                if not listing_action or length > MAX_LISTING_BODY_BYTES:
                    _json(self, 400, {"error": "Invalid request size."})
                    return
            if data.get("action") in {
                "save_listing_workspace_offer_comparison",
                "update_listing_workspace_offer_status",
                "delete_listing_workspace_offer_comparison",
            }:
                action = data["action"]
                operation = {
                    "save_listing_workspace_offer_comparison": _save_listing_workspace_offer_comparison,
                    "update_listing_workspace_offer_status": _update_listing_workspace_offer_status,
                    "delete_listing_workspace_offer_comparison": _delete_listing_workspace_offer_comparison,
                }[action]
                try:
                    offer = asyncio.run(operation(user, data))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except PermissionError as exc:
                    _json(self, 409, {"error": str(exc)})
                    return
                except (httpx.HTTPError, RuntimeError):
                    _json(self, 503, {"error": "We couldn’t confirm the comparison change. Refresh the workspace and check it before trying again."})
                    return
                _json(self, 201 if action == "save_listing_workspace_offer_comparison" else 200, {"ok": True, "offer": offer})
                return
            if data.get("action") == "record_offer_event":
                try:
                    event = asyncio.run(_record_user_offer_event(user, data))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except PermissionError as exc:
                    _json(self, 403, {"error": str(exc)})
                    return
                except (httpx.HTTPError, RuntimeError):
                    _json(self, 503, {"error": "Could not record this activity."})
                    return
                _json(self, 200, {"ok": True, "event": event})
                return
            if data.get("action") == "delete_agent_offer":
                try:
                    offer = asyncio.run(_delete_agent_offer(user, data))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except PermissionError as exc:
                    _json(self, 409, {"error": str(exc)})
                    return
                except (httpx.HTTPError, RuntimeError):
                    _json(self, 503, {"error": "The offer removal could not be confirmed."})
                    return
                _json(self, 200, {"ok": True, "offer": offer})
                return
            if data.get("action") == "duplicate_agent_offer":
                try:
                    offer = asyncio.run(_duplicate_agent_offer(user, data))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except PermissionError as exc:
                    _json(self, 409, {"error": str(exc)})
                    return
                except (httpx.HTTPError, RuntimeError):
                    _json(self, 503, {"error": "The copied offer could not be confirmed. Retry to recover the same draft."})
                    return
                if offer is None:
                    _json(self, 404, {"error": "That offer is unavailable."})
                    return
                _json(self, 201, {"ok": True, "offer": offer})
                return
            if data.get("action") == "save_agent_contract_timeline":
                try:
                    result = asyncio.run(_save_agent_contract_timeline(user, data))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except PermissionError as exc:
                    _json(self, 409, {"error": str(exc)})
                    return
                except (httpx.HTTPError, RuntimeError):
                    _json(self, 503, {"error": "Please refresh My Offers to confirm the saved dates before trying again."})
                    return
                _json(self, 200, {"ok": True, **result})
                return
            if data.get("action") == "create_seller_lead":
                try:
                    lead = asyncio.run(_create_seller_lead(user, data))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except (httpx.HTTPError, RuntimeError):
                    _json(self, 503, {"error": "We couldn’t confirm the save. Refresh Leads to check whether it was saved before you try again."})
                    return
                _json(self, 201, {"ok": True, "sellerLead": lead})
                return
            if data.get("action") == "create_listing_workspace":
                try:
                    workspace = asyncio.run(_create_listing_workspace(user, data))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except PermissionError as exc:
                    _json(self, 409, {"error": str(exc)})
                    return
                except (httpx.HTTPError, RuntimeError):
                    _json(self, 503, {"error": "We couldn’t confirm the listing save. Your details are still here. Retry to check whether it was saved."})
                    return
                _json(self, 201, {"ok": True, "workspace": workspace})
                return
            if data.get("action") == "update_listing_workspace_status":
                try:
                    workspace = asyncio.run(_update_listing_workspace_status(user, data))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except PermissionError as exc:
                    _json(self, 409, {"error": str(exc)})
                    return
                except (httpx.HTTPError, RuntimeError):
                    _json(self, 503, {"error": "We couldn’t confirm the listing status. Refresh Workspaces and check it before trying again."})
                    return
                _json(self, 200, {"ok": True, "workspace": workspace})
                return
            if data.get("action") == "save_agent_iabs_metadata":
                try:
                    document = asyncio.run(_save_agent_iabs_profile_metadata(user, data))
                except PermissionError as exc:
                    _json(self, 403, {"error": str(exc)})
                    return
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except Exception:
                    _json(self, 500, {"error": "Your PDF uploaded, but we couldn’t confirm the profile save. Try the upload again."})
                    return
                _json(self, 200, {"ok": True, "document": document})
                return
            if data.get("action") == "prepare_agent_iabs_upload":
                try:
                    upload = asyncio.run(_prepare_agent_iabs_upload(user, data))
                except PermissionError as exc:
                    _json(self, 403, {"error": str(exc)})
                    return
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except Exception:
                    _json(self, 500, {"error": "We couldn’t prepare the private IABS upload. Please try again."})
                    return
                _json(self, 200, {"ok": True, "upload": upload})
                return
            if data.get("action") == "create_brokerage_invite":
                invite = asyncio.run(_create_brokerage_invite(user, data))
                _json(self, 201, {"ok": True, "invite": invite})
                return
            if data.get("action") == "revoke_brokerage_invite":
                invite = asyncio.run(_revoke_brokerage_invite(user, data))
                _json(self, 200, {"ok": True, "invite": invite})
                return
            if data.get("action") == "update_brokerage_branding":
                branding = asyncio.run(_update_brokerage_branding(user, data))
                _json(self, 200, {"ok": True, "branding": branding})
                return
            if data.get("action") == "update_brokerage_txr_authorization":
                authorization = asyncio.run(_update_brokerage_txr_authorization(user, data))
                _json(self, 200, {"ok": True, "authorization": authorization})
                return
            if data.get("action") == "update_brokerage_shared_defaults":
                defaults = asyncio.run(_update_brokerage_shared_defaults(user, data))
                _json(self, 200, {"ok": True, "defaults": defaults})
                return
            if data.get("action") == "apply_brokerage_shared_defaults":
                profile = asyncio.run(_apply_brokerage_shared_defaults(user))
                _json(self, 200, {"ok": True, "profile": profile})
                return
            if data.get("action") == "accept_brokerage_invite":
                membership = asyncio.run(_accept_brokerage_invite(user, data))
                _json(self, 200, {"ok": True, "membership": membership})
                return
            if data.get("action") == "set_brokerage_member_status":
                result = asyncio.run(_set_brokerage_member_status(user, data))
                _json(self, 200, {"ok": True, "membership": result})
                return
            if data.get("action") == "set_brokerage_member_team":
                result = asyncio.run(_set_brokerage_member_team(user, data))
                _json(self, 200, {"ok": True, "membership": result})
                return
            if data.get('action') in {'review_native_disclosure_recovery','preview_native_disclosure_recovery','resume_native_disclosure_signing'}:
                from lib import native_disclosure_recovery
                try:
                    result = asyncio.run(native_disclosure_recovery.handle(user, data, read_rows=_get,
                        prepare=_prepare_owned_seller_disclosure_signing, verify=_verify_owned_disclosure_recovery,
                        deliver=_send_seller_disclosure_for_signature))
                except PermissionError:
                    return _json(self,409,{'nativeDisclosureRecoveryVersion':1,'error':'Reopen the disclosure and check its existing signing status.'})
                except (ValueError,KeyError,TypeError):
                    return _json(self,400,{'nativeDisclosureRecoveryVersion':1,'error':'Review the saved request, original PDF and recipients before continuing.'})
                except Exception:
                    return _json(self,503,{'nativeDisclosureRecoveryVersion':1,'error':'The existing request could not be confirmed. Check its saved status before another action.'})
                if data['action']=='preview_native_disclosure_recovery':
                    return _pdf_response(self,result[0],'HomeOfferFlow_Existing_Disclosure.pdf',review_headers=result[1])
                return _json(self,200,result)

            if data.get('action') in {'review_native_disclosure_signing','preview_native_disclosure_signing','send_native_disclosure_signing'}:
                from lib import native_disclosure_signing
                try:
                    result = asyncio.run(native_disclosure_signing.handle(user,data,
                        prepare=_prepare_owned_seller_disclosure_signing,deliver=_send_seller_disclosure_for_signature))
                except PermissionError:
                    return _json(self,409,{'nativeDisclosureSigningVersion':1,'error':'Reopen the current disclosure, seller review and signing status.'})
                except (ValueError,KeyError,TypeError):
                    return _json(self,400,{'nativeDisclosureSigningVersion':1,'error':'Review the saved disclosure PDF and all signing recipients.'})
                except Exception:
                    return _json(self,503,{'nativeDisclosureSigningVersion':1,'error':'The signing request outcome could not be confirmed. Reopen its saved status before any further action.'})
                if data['action']=='preview_native_disclosure_signing':
                    return _pdf_response(self,result[0],'HomeOfferFlow_Disclosure_Signing.pdf',review_headers=result[1])
                return _json(self,200,result)

            if data.get('action') == 'send_native_disclosure_review_requests':
                from lib import native_disclosure_review_send as native_review_send
                try:
                    result = asyncio.run(native_review_send.send(user, data, read_rows=_get,
                        send_links=_create_seller_disclosure_review_link))
                except PermissionError:
                    return _json(self, 409, {'nativeDisclosureInvitationVersion':1,'error':'Reopen this disclosure and check seller review progress before any follow-up.'})
                except (ValueError,KeyError,TypeError):
                    return _json(self, 400, {'nativeDisclosureInvitationVersion':1,'error':'Review the saved disclosure and seller email addresses.'})
                except Exception:
                    return _json(self, 503, {'nativeDisclosureInvitationVersion':1,'error':'The request outcome could not be confirmed. Check progress before any follow-up.'})
                return _json(self, 200, result)

            if data.get('action') == 'get_native_disclosure_review_progress':
                from lib import native_disclosure_review
                try:
                    result = asyncio.run(native_disclosure_review.read(user, data, read_rows=_get))
                except PermissionError:
                    _json(self, 409, {'nativeDisclosureReviewVersion': 1, 'error': 'The disclosure changed. Reopen it before checking review.'})
                    return
                except (ValueError, KeyError, TypeError):
                    _json(self, 400, {'nativeDisclosureReviewVersion': 1, 'error': 'Use the current saved disclosure.'})
                    return
                except (RuntimeError, httpx.HTTPError):
                    _json(self, 503, {'nativeDisclosureReviewVersion': 1, 'error': 'Seller review progress could not be confirmed. Try again.'})
                    return
                _json(self, 200, result)
                return
            if data.get('action') == 'list_native_disclosure_drafts':
                from lib import native_disclosure_history
                try:
                    result = asyncio.run(native_disclosure_history.listing(user, data, read_rows=_get))
                except (ValueError, KeyError, TypeError):
                    _json(self, 400, {'nativeDisclosureHistoryVersion': 1, 'error': 'Refresh the saved disclosure list.'})
                    return
                except (RuntimeError, httpx.HTTPError):
                    _json(self, 503, {'nativeDisclosureHistoryVersion': 1, 'error': 'The saved disclosure list could not be confirmed. Try again.'})
                    return
                _json(self, 200, result)
                return
            if data.get('action') in {'create_native_disclosure_draft', 'get_native_disclosure_draft', 'update_native_disclosure_draft'}:
                from lib import native_disclosure_drafts as native_disclosures
                async def insert_native_disclosure(record):
                    async with httpx.AsyncClient(timeout=12) as client:
                        response = await client.post(
                            f"{SUPABASE_URL}/rest/v1/hof_seller_disclosure_drafts",
                            headers={**_headers(), 'Prefer': 'return=minimal'}, json=record)
                        response.raise_for_status()
                try:
                    if data['action'] == 'create_native_disclosure_draft':
                        draft = asyncio.run(native_disclosures.create(user, data, read_rows=_get,
                            prepare=_prepare_seller_disclosure_draft_record, insert=insert_native_disclosure))
                    elif data['action'] == 'update_native_disclosure_draft':
                        draft = asyncio.run(native_disclosures.update(user, data, read_rows=_get, update_record=_update_seller_disclosure_draft))
                    else:
                        draft = asyncio.run(native_disclosures.read(user, data, read_rows=_get))
                except (standalone_draft_request.DraftRequestConflict, SellerDisclosureSaveConflict):
                    _json(self, 409, {'nativeDisclosureDraftVersion': 1, 'error': 'The saved disclosure changed. Reopen it before saving again.'})
                    return
                except (ValueError, KeyError, TypeError):
                    _json(self, 400, {'nativeDisclosureDraftVersion': 1, 'error': 'Review the disclosure answers and approved sources.'})
                    return
                except (RuntimeError, httpx.HTTPError):
                    _json(self, 503, {'nativeDisclosureDraftVersion': 1, 'error': 'The save could not be confirmed. Check the same disclosure reference before trying again.'})
                    return
                _json(self, 201 if data['action'].startswith('create_') else 200,
                      {'nativeDisclosureDraftVersion': 1, 'draft': draft, 'workflowActivated': False})
                return
            if data.get("action") == "create_seller_disclosure_draft":
                draft = asyncio.run(_create_seller_disclosure_draft(user, data))
                _json(self, 201, {"status": "ok", "draft": draft, "workflowActivated": False})
                return
            if data.get("action") == "preview_purchase_disclosure_execution":
                result = _preview_purchase_disclosure_execution(user, data)
                _json(self, 200, result)
                return
            if data.get("action") == "update_seller_disclosure_draft":
                try:
                    draft = asyncio.run(_update_seller_disclosure_draft(user, data))
                except SellerDisclosureSaveConflict:
                    _json(self, 409, {'error': 'This disclosure changed while you were editing. Your entries are still here. Reopen the saved disclosure before saving again.', 'refreshRequired': True})
                    return
                except (SellerDisclosureSaveUnconfirmed, httpx.HTTPError):
                    _json(self, 503, {'error': 'The save could not be confirmed. Check the saved disclosure before trying again.', 'saveUnconfirmed': True})
                    return
                _json(self, 200, {"status": "ok", "draft": draft, "workflowActivated": False})
                return
            if data.get("action") == "create_seller_disclosure_review_link":
                link = asyncio.run(_create_seller_disclosure_review_link(user, data))
                _json(self, 201, {"status": "ok", "reviewLink": link, "workflowActivated": False})
                return
            if data.get("action") == "send_seller_disclosure_for_signature":
                result = asyncio.run(_send_seller_disclosure_for_signature(user, data))
                _json(self, 200, {"status": "ok", "signwell": result})
                return
            if data.get("action") == "create_txr_1507_draft":
                draft = asyncio.run(_create_txr_1507_draft(user, data))
                _json(self, 201, {"status": "ok", "agreement": draft})
                return
            if data.get("action") == "create_native_listing_draft":
                try:
                    agreement = asyncio.run(_create_native_listing_draft(user, data))
                except standalone_draft_request.DraftRequestConflict:
                    _json(self, 409, {"error": "This request already saved a different agreement. Check the existing saved document.", "refreshRequired": True, "nativeListingDraftVersion": 1})
                    return
                except (ListingSaveUnconfirmed, RuntimeError, httpx.HTTPError, json.JSONDecodeError):
                    _json(self, 503, {"error": "The listing save could not be confirmed. Check the existing request before trying again.", "refreshRequired": True, "nativeListingDraftVersion": 1})
                    return
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc), "nativeListingDraftVersion": 1})
                    return
                _json(self, 201, {"agreement": agreement, "nativeListingDraftVersion": 1})
                return
            if data.get('action') in {'create_native_standalone_draft', 'get_native_standalone_draft', 'update_native_standalone_draft'}:
                from lib import native_standalone_forms as native_forms
                parsers = {TXR_1506_FORM_CODE: _parse_txr_1506_draft, TXR_1508_FORM_CODE: _parse_txr_1508_draft, TREC_62_0_FORM_CODE: _parse_trec_62_0_draft, TREC_38_8_FORM_CODE: _parse_trec_38_8_draft, TXR_1905_FORM_CODE: native_forms.purchase_addendum_parser(_parse_txr_1905_draft), TXR_1948_FORM_CODE: native_forms.purchase_addendum_parser(_parse_txr_1948_draft), TXR_1917_FORM_CODE: native_forms.purchase_addendum_parser(_parse_txr_1917_draft), TXR_1954_FORM_CODE: native_forms.purchase_addendum_parser(_parse_txr_1954_draft), TXR_1953_FORM_CODE: native_forms.purchase_addendum_parser(_parse_txr_1953_draft), TXR_1919_FORM_CODE: native_forms.purchase_addendum_parser(_parse_txr_1919_draft), TXR_1914_FORM_CODE: native_forms.purchase_addendum_parser(_parse_txr_1914_draft), TREC_39_11_FORM_CODE: _parse_trec_39_11_draft}
                try:
                    if data['action'] == 'create_native_standalone_draft':
                        agreement = asyncio.run(native_forms.create(user, data, read_rows=_get, create_shared=_create_representation_draft, parsers=parsers))
                    elif data['action'] == 'update_native_standalone_draft':
                        agreement = asyncio.run(native_forms.update(user, data, read_rows=_get,
                            write_update=_native_standalone_update_rows, parsers=parsers,
                            signing_revisions=TXR_SIGNING_MAP_REVISIONS))
                    else:
                        native_forms.envelope(data, data['action'], {'agreementId'})
                        agreement = asyncio.run(native_forms.read(user, data['agreementId'], read_rows=_get, parsers=parsers))
                except PermissionError:
                    _json(self, 403, {'nativeStandaloneDraftVersion': 1, 'error': 'Signing or ownership prevents editing this document.'})
                    return
                except standalone_draft_request.DraftRequestConflict:
                    _json(self, 409, {'nativeStandaloneDraftVersion': 1, 'error': 'This request already saved a different document. Check the existing reference.'})
                    return
                except (ListingSaveUnconfirmed, RuntimeError, httpx.HTTPError, json.JSONDecodeError):
                    _json(self, 503, {'nativeStandaloneDraftVersion': 1, 'error': 'The document could not be confirmed. Check the same save reference before trying again.'})
                    return
                except (ValueError, KeyError, TypeError):
                    _json(self, 400, {'nativeStandaloneDraftVersion': 1, 'error': 'Review the document answers, acknowledgements and approved source.'})
                    return
                _json(self, 201 if data['action'].startswith('create_') else 200, {'nativeStandaloneDraftVersion': 1, 'agreement': agreement})
                return
            if data.get("action") == "create_txr_1101_draft":
                draft = asyncio.run(_create_txr_1101_draft(user, data))
                _json(self, 201, {"status": "ok", "agreement": draft})
                return
            if data.get("action") == "update_txr_1101_draft":
                draft = asyncio.run(_update_txr_1101_draft(user, data))
                _json(self, 200, {"status": "ok", "agreement": draft})
                return
            if data.get("action") == "create_txr_1102_draft":
                draft = asyncio.run(_create_txr_1102_draft(user, data))
                _json(self, 201, {"status": "ok", "agreement": draft})
                return
            if data.get("action") == "update_txr_1102_draft":
                draft = asyncio.run(_update_txr_1102_draft(user, data))
                _json(self, 200, {"status": "ok", "agreement": draft})
                return
            if data.get("action") == "create_txr_1501_draft":
                draft = asyncio.run(_create_txr_1501_draft(user, data))
                _json(self, 201, {"status": "ok", "agreement": draft})
                return
            if data.get("action") == "create_txr_1508_draft":
                draft = asyncio.run(_create_txr_1508_draft(user, data))
                _json(self, 201, {"status": "ok", "agreement": draft})
                return
            if data.get("action") == "create_txr_1506_draft":
                draft = asyncio.run(_create_txr_1506_draft(user, data))
                _json(self, 201, {"status": "ok", "agreement": draft})
                return
            if data.get("action") == "create_txr_1905_draft":
                draft = asyncio.run(_create_txr_1905_draft(user, data))
                _json(self, 201, {"status": "ok", "agreement": draft})
                return
            if data.get("action") == "create_trec_62_0_draft":
                draft = asyncio.run(_create_trec_62_0_draft(user, data))
                _json(self, 201, {"status": "ok", "agreement": draft})
                return
            if data.get("action") == "create_trec_38_8_draft":
                draft = asyncio.run(_create_trec_38_8_draft(user, data))
                _json(self, 201, {"status": "ok", "agreement": draft})
                return
            if data.get("action") == "create_trec_39_11_draft":
                draft = asyncio.run(_create_trec_39_11_draft(user, data))
                _json(self, 201, {"status": "ok", "agreement": draft})
                return
            if data.get("action") == "create_txr_1914_draft":
                draft = asyncio.run(_create_txr_1914_draft(user, data))
                _json(self, 201, {"status": "ok", "agreement": draft})
                return
            if data.get("action") == "create_txr_1917_draft":
                draft = asyncio.run(_create_txr_1917_draft(user, data))
                _json(self, 201, {"status": "ok", "agreement": draft})
                return
            if data.get("action") == "create_txr_1919_draft":
                draft = asyncio.run(_create_txr_1919_draft(user, data))
                _json(self, 201, {"status": "ok", "agreement": draft})
                return
            if data.get("action") == "create_txr_1948_draft":
                draft = asyncio.run(_create_txr_1948_draft(user, data))
                _json(self, 201, {"status": "ok", "agreement": draft})
                return
            if data.get("action") == "create_txr_1953_draft":
                draft = asyncio.run(_create_txr_1953_draft(user, data))
                _json(self, 201, {"status": "ok", "agreement": draft})
                return
            if data.get("action") == "create_txr_1954_draft":
                draft = asyncio.run(_create_txr_1954_draft(user, data))
                _json(self, 201, {"status": "ok", "agreement": draft})
                return
            if data.get("action") in {"review_native_listing_recovery", "preview_native_listing_recovery", "recover_native_listing_for_signature"}:
                if data["action"] == "preview_native_listing_recovery":
                    pdf, headers = asyncio.run(_native_listing_signing_recovery(user, data, include_pdf=True))
                    _pdf_response(self, pdf, "existing-listing-signing-review.pdf", review_headers=headers)
                elif data["action"] == "recover_native_listing_for_signature":
                    result = asyncio.run(_native_listing_signing_recovery(user, data, send=True))
                    _json(self, 200, {"status": "ok", "signwell": result})
                else:
                    _json(self, 200, asyncio.run(_native_listing_signing_recovery(user, data)))
                return
            if data.get("action") in {"review_native_representation_recovery", "preview_native_representation_recovery", "recover_native_representation_for_signature"}:
                if data["action"] == "preview_native_representation_recovery":
                    pdf, headers = asyncio.run(_native_representation_signing_recovery(user, data, include_pdf=True))
                    _pdf_response(self, pdf, "existing-representation-signing-review.pdf", review_headers=headers)
                elif data["action"] == "recover_native_representation_for_signature":
                    result = asyncio.run(_native_representation_signing_recovery(user, data, send=True))
                    _json(self, 200, {"status": "ok", "signwell": result})
                else:
                    result = asyncio.run(_native_representation_signing_recovery(user, data))
                    _json(self, 200, result)
                return
            if data.get('action') in {'review_native_amendment_signing', 'preview_native_amendment_signing'}:
                from lib import native_amendment_signing_review
                result = asyncio.run(native_amendment_signing_review.review(user, data,
                    read_rows=_get, parse=_parse_trec_39_11_draft,
                    render=_render_owned_representation_agreement,
                    resolve_recipients=_standalone_signing_recipients, labels=_standalone_signer_labels,
                    fingerprint=_representation_signing_review_fingerprint))
                if data['action'] == 'preview_native_amendment_signing':
                    pdf, headers = result
                    _pdf_response(self, pdf, 'amendment-signing-review.pdf', review_headers=headers)
                else:
                    _json(self, 200, result)
                return
            if data.get("action") in {"review_native_listing_signing", "preview_native_listing_signing"}:
                if data["action"] == "preview_native_listing_signing":
                    pdf, headers = asyncio.run(_native_listing_signing_review(user, data, include_pdf=True))
                    _pdf_response(self, pdf, "listing-signing-review.pdf", review_headers=headers)
                else:
                    result = asyncio.run(_native_listing_signing_review(user, data))
                    _json(self, 200, result)
                return
            if data.get("action") in {"review_native_representation_signing", "preview_native_representation_signing"}:
                if data["action"] == "preview_native_representation_signing":
                    pdf, headers = asyncio.run(_native_representation_signing_review(user, data, include_pdf=True))
                    _pdf_response(self, pdf, "representation-signing-review.pdf", review_headers=headers)
                else:
                    result = asyncio.run(_native_representation_signing_review(user, data))
                    _json(self, 200, result)
                return
            if data.get('action') == 'send_native_amendment_for_signature':
                result = asyncio.run(_native_amendment_signing_delivery(user, data))
                _json(self, 200, {'status': 'ok', 'signwell': result})
                return
            if data.get('action') in {'review_native_amendment_recovery', 'preview_native_amendment_recovery', 'recover_native_amendment_for_signature'}:
                if data['action'] == 'preview_native_amendment_recovery':
                    pdf, headers = asyncio.run(_native_amendment_signing_recovery(user, data, include_pdf=True))
                    _pdf_response(self, pdf, 'amendment-recovery-review.pdf', review_headers=headers)
                elif data['action'] == 'recover_native_amendment_for_signature':
                    result = asyncio.run(_native_amendment_signing_recovery(user, data, send=True))
                    _json(self, 200, {'status': 'ok', 'signwell': result})
                else:
                    _json(self, 200, asyncio.run(_native_amendment_signing_recovery(user, data)))
                return
            if data.get("action") == "send_native_listing_for_signature":
                required = {"action", "nativeListingDeliveryVersion", "nativeListingSigningReviewVersion", "agreementId", "expectedAgreementVersion", "clientEmails", "confirmedRecipients", "confirmedPacketFingerprint", "confirmedReviewFingerprint", "confirmed"}
                if (not required <= set(data) or set(data) - (required | {"brokerSigner"})
                        or data.get("confirmed") is not True
                        or type(data.get("nativeListingDeliveryVersion")) is not int or data["nativeListingDeliveryVersion"] != 1
                        or type(data.get("nativeListingSigningReviewVersion")) is not int or data["nativeListingSigningReviewVersion"] != 1):
                    raise ValueError("Review and confirm this listing and its signers before sending.")
                result = asyncio.run(_send_txr_agreement_for_signature(user, data, _native_listing=True))
                _json(self, 200, {"status": "ok", "signwell": result})
                return
            if data.get("action") == "send_native_representation_for_signature":
                if type(data.get("reviewProtocolVersion")) is not int or data["reviewProtocolVersion"] != 1:
                    raise ValueError("Review this document and its signers before sending.")
                result = asyncio.run(_send_txr_agreement_for_signature(user, data))
                _json(self, 200, {"status": "ok", "signwell": result})
                return
            if data.get("action") == "send_txr_agreement_for_signature":
                result = asyncio.run(_send_txr_agreement_for_signature(user, data))
                _json(self, 200, {"status": "ok", "signwell": result})
                return
            if data.get('action') in {'review_native_document_package_recovery', 'preview_native_document_package_recovery', 'recover_native_document_package'}:
                from lib import native_package_recovery, native_package_review
                try:
                    operation = {'review_native_document_package_recovery': native_package_recovery.describe,
                                 'preview_native_document_package_recovery': native_package_recovery.preview,
                                 'recover_native_document_package': native_package_recovery.send}[data['action']]
                    result = asyncio.run(operation(user, data, read_rows=_get, prepare=_prepare_agent_document_package_signing,
                        signing_context=_agent_document_package_signing_context,
                        signing_available=TXR_SIGNING_ENABLED and SIGNWELL_ENABLED and bool(SIGNWELL_API_KEY),
                        inspect=_inspect_native_package_document, matches=_tracked_signwell_fields_match,
                        **({'send_package': _send_agent_document_package} if data['action'] == 'recover_native_document_package' else {})))
                except ValueError:
                    _json(self, 400, {'error': 'Review the existing saved request and confirm every PDF and signer.', 'nativePackageRecoveryVersion': 1})
                    return
                except PermissionError:
                    _json(self, 409, {'error': 'The saved request changed. Check its status before recovery.', 'nativePackageRecoveryVersion': 1})
                    return
                except (RuntimeError, httpx.HTTPError):
                    _json(self, 503, {'error': 'The existing request could not be confirmed. Check this same saved attempt.',
                                     'nativePackageRecoveryVersion': 1, 'deliveryUnconfirmed': True})
                    return
                if data['action'] == 'preview_native_document_package_recovery':
                    native_package_review.stream_pdf(self, *result)
                else:
                    _json(self, 200, {'ok': True, **result})
                return
            if data.get('action') == 'download_native_document_package_pdf':
                from lib import native_package_documents, native_package_review
                try:
                    result = asyncio.run(native_package_documents.completed(user, data, read_rows=_get,
                        inspect=_inspect_native_package_document, download=_download_native_completed_package_pdf))
                except ValueError:
                    _json(self, 400, {'error': 'Open the current signed package before downloading.', 'nativePackageDocumentVersion': 1})
                    return
                except PermissionError:
                    _json(self, 409, {'error': 'Check this package’s current signing status before downloading.', 'nativePackageDocumentVersion': 1})
                    return
                except (RuntimeError, httpx.HTTPError):
                    _json(self, 503, {'error': 'The signed package PDF is not ready. Check status and try again.', 'nativePackageDocumentVersion': 1})
                    return
                native_package_review.stream_pdf(self, *result)
                return
            if data.get('action') in {'send_native_document_package', 'get_native_document_package_delivery', 'check_native_document_package_delivery'}:
                from lib import native_package_delivery
                try:
                    if data['action'] == 'send_native_document_package':
                        result = asyncio.run(native_package_delivery.send(user, data, read_rows=_get,
                            prepare=_prepare_agent_document_package_signing, signing_context=_agent_document_package_signing_context,
                            signing_available=TXR_SIGNING_ENABLED and SIGNWELL_ENABLED and bool(SIGNWELL_API_KEY),
                            send_package=_send_agent_document_package))
                    elif data['action'] == 'get_native_document_package_delivery':
                        result = asyncio.run(native_package_delivery.get(user, data, read_rows=_get))
                    else:
                        result = asyncio.run(native_package_delivery.check(user, data, read_rows=_get,
                            inspect=_inspect_native_package_document, reconcile=_reconcile_native_package_status))
                except ValueError:
                    _json(self, 400, {'error': 'Review every document and confirm the current package and signers.', 'nativePackageDeliveryVersion': 1})
                    return
                except PermissionError:
                    _json(self, 409, {'error': 'This package or saved attempt changed. Check its current status before sending.', 'nativePackageDeliveryVersion': 1})
                    return
                except (RuntimeError, httpx.HTTPError):
                    _json(self, 503, {'error': 'Delivery could not be confirmed. Check this same saved attempt before sending again.',
                                     'nativePackageDeliveryVersion': 1, 'deliveryUnconfirmed': True})
                    return
                _json(self, 200, {'ok': True, **result})
                return
            if data.get('action') in {'review_native_document_package', 'preview_native_document_package'}:
                from lib import native_package_review
                try:
                    preview = data['action'] == 'preview_native_document_package'
                    result = asyncio.run((native_package_review.preview if preview else native_package_review.review)(user, data, read_rows=_get,
                        prepare=_prepare_agent_document_package_signing, signing_context=_agent_document_package_signing_context,
                        signing_available=TXR_SIGNING_ENABLED and SIGNWELL_ENABLED and bool(SIGNWELL_API_KEY)))
                except ValueError:
                    _json(self, 400, {'error': 'Review the package version and saved-form selection.', 'nativePackageReviewVersion': 1})
                    return
                except PermissionError:
                    _json(self, 409, {'error': 'The package changed or has a signing record. Refresh before reviewing.', 'nativePackageReviewVersion': 1})
                    return
                except (RuntimeError, httpx.HTTPError):
                    _json(self, 503, {'error': 'The package review could not be confirmed. Nothing was sent.', 'nativePackageReviewVersion': 1})
                    return
                if preview:
                    native_package_review.stream_pdf(self, *result)
                else:
                    _json(self, 200, {'ok': True, **result})
                return
            if data.get('action') == 'list_native_document_packages':
                from lib import native_package_history
                try:
                    result = asyncio.run(native_package_history.read(user, data, read_rows=_get))
                except ValueError:
                    _json(self, 400, {'error': 'Refresh your saved packages.', 'nativePackageHistoryVersion': 1})
                    return
                except PermissionError:
                    _json(self, 403, {'error': 'Sign in again to open your packages.', 'nativePackageHistoryVersion': 1})
                    return
                except (RuntimeError, httpx.HTTPError):
                    _json(self, 503, {'error': 'Saved packages could not be confirmed. Try again.', 'nativePackageHistoryVersion': 1})
                    return
                _json(self, 200, {'ok': True, **result})
                return
            if data.get("action") in {"native_document_package_capabilities", "create_native_document_package_draft", "update_native_document_package_draft",
                                      "get_native_document_package_preparation", "validate_native_document_package_preparation",
                                      "get_native_document_package_attempt", "get_native_document_package_draft"}:
                from lib import native_document_packages as native_packages
                action = data['action']
                try:
                    native_packages.owner(user)
                    if action == 'native_document_package_capabilities':
                        native_packages.request(data, action, set())
                        result = native_packages.capabilities()
                    elif action == 'create_native_document_package_draft':
                        result = asyncio.run(native_packages.create(user, data, read_rows=_get, save=_save_agent_document_package_draft))
                    elif action == 'update_native_document_package_draft':
                        result = asyncio.run(native_packages.update(user, data, read_rows=_get, save=_save_agent_document_package_draft))
                    elif action in {'get_native_document_package_preparation', 'validate_native_document_package_preparation'}:
                        from lib import native_package_preparation as preparation
                        if action == 'get_native_document_package_preparation':
                            result = asyncio.run(preparation.describe(user, data, read_rows=_get, list_prepared=_list_agent_document_package_prepared_drafts))
                        else:
                            result = asyncio.run(preparation.validate(user, data, read_rows=_get, validate_prepared=_validate_agent_document_package_agreements))
                    else:
                        field = 'requestId' if action == 'get_native_document_package_attempt' else 'packageId'
                        native_packages.request(data, action, {field})
                        package = asyncio.run(native_packages.read(user, read_rows=_get,
                            **({'request_id': data[field]} if field == 'requestId' else {'package_id': data[field]})))
                        result = {**native_packages.capabilities(), field: native_packages.identifier(data[field]), 'package': package}
                except ValueError:
                    _json(self, 400, {"error": "Choose saved forms for every selected document and the same clients, without duplicates."
                        if action in {'get_native_document_package_preparation', 'validate_native_document_package_preparation'}
                        else "Review the package selection, client details and save reference."})
                    return
                except PermissionError:
                    _json(self, 409, {"error": "This package reference changed or belongs to a different saved package. Open it before continuing."})
                    return
                except (httpx.HTTPError, RuntimeError):
                    _json(self, 503, {"error": "The package could not be confirmed. Check the same save reference before trying again."})
                    return
                _json(self, 200, {"ok": True, **result})
                return
            if data.get("action") == "validate_agent_document_package_selection":
                if set(data) != {"action", "documents", "transaction"}:
                    _json(self, 400, {"error": "Provide only a transaction type and selected document codes."})
                    return
                try:
                    selection = custom_document_package.validate_selection(
                        data.get("documents"), data.get("transaction")
                    )
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                _json(self, 200, {"ok": True, "selection": selection})
                return
            if data.get("action") == "validate_agent_document_package_draft":
                if set(data) != {"action", "documents", "transaction", "clientInfo"}:
                    _json(self, 400, {"error": "Provide a transaction, selected documents, and client contact details only."})
                    return
                try:
                    draft = custom_document_package.validate_draft(
                        data.get("transaction"), data.get("documents"), data.get("clientInfo")
                    )
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                _json(self, 200, {"ok": True, "draft": draft})
                return
            if data.get("action") == "save_agent_document_package_draft":
                allowed = {"action", "transaction", "documents", "clientInfo"}
                allowed_payloads = {
                    frozenset(allowed),
                    frozenset(allowed | {"packageId", "version"}),
                    frozenset(allowed | {"clientRequestId"}),
                }
                if frozenset(data) not in allowed_payloads:
                    _json(self, 400, {"error": "Provide the package selection and shared client details only."})
                    return
                try:
                    draft = asyncio.run(_save_agent_document_package_draft(user, data))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except PermissionError as exc:
                    _json(self, 409, {"error": str(exc)})
                    return
                except (httpx.HTTPError, RuntimeError):
                    _json(self, 503, {"error": "The save could not be confirmed. Reopen your recent packages before trying again."})
                    return
                _json(self, 200 if data.get("packageId") else 201, {"ok": True, "draft": draft})
                return
            if data.get("action") == "get_agent_document_package_draft":
                if set(data) != {"action", "packageId"}:
                    _json(self, 400, {"error": "Provide only the package draft ID."})
                    return
                try:
                    draft = asyncio.run(_get_agent_document_package_draft(user, data.get("packageId")))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except PermissionError as exc:
                    _json(self, 404, {"error": str(exc)})
                    return
                _json(self, 200, {"ok": True, "draft": draft})
                return
            if data.get("action") == "list_agent_document_package_drafts":
                if set(data) != {"action"}:
                    _json(self, 400, {"error": "This request does not accept draft or client data."})
                    return
                drafts = asyncio.run(_list_agent_document_package_drafts(user))
                _json(self, 200, {"ok": True, "drafts": drafts})
                return
            if data.get("action") == "get_agent_document_package_catalog":
                if set(data) != {"action"}:
                    _json(self, 400, {"error": "The catalog request does not accept client or document data."})
                    return
                catalog = custom_document_package.public_catalog()
                try:
                    asyncio.run(_agent_iabs_profile_record(user))
                    iabs_status = "available"
                except AgentIabsProfileMissing:
                    iabs_status = "needs_setup"
                except Exception:
                    iabs_status = "unavailable"
                catalog["profileDocuments"] = {"IABS": {"status": iabs_status}}
                _json(self, 200, {"ok": True, "catalog": catalog})
                return
            if data.get("action") == "validate_agent_document_package_agreements":
                if not {"action", "packageId", "agreementIds"}.issubset(data) or set(data) - ({"action", "packageId", "agreementIds"} | {"disclosureIds"}):
                    _json(self, 400, {"error": "Provide only the package draft and saved agreement IDs."})
                    return
                try:
                    package = asyncio.run(_validate_agent_document_package_agreements(
                        user, data.get("packageId"), data.get("agreementIds"),
                        **({"disclosure_ids": data["disclosureIds"]} if "disclosureIds" in data else {})
                    ))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except PermissionError as exc:
                    _json(self, 409, {"error": str(exc)})
                    return
                _json(self, 200, {"ok": True, "package": package})
                return
            if data.get("action") == "list_agent_document_package_prepared_drafts":
                if set(data) - {"action", "packageId", "includeDisclosures"}:
                    _json(self, 400, {"error": "This request does not accept agreement or client data."})
                    return
                try:
                    if "includeDisclosures" in data and type(data["includeDisclosures"]) is not bool:
                        raise ValueError("Choose whether to include reviewed disclosures.")
                    drafts = asyncio.run(_list_agent_document_package_prepared_drafts(
                        user, data.get("packageId"),
                        **({"include_disclosures": data["includeDisclosures"]} if "includeDisclosures" in data else {})))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                _json(self, 200, {"ok": True, "drafts": drafts})
                return
            if data.get("action") == "preview_agent_document_package_signing":
                if not {"action", "packageId", "agreementIds"}.issubset(data) or set(data) - ({"action", "packageId", "agreementIds"} | {"disclosureIds"}):
                    _json(self, 400, {"error": "Provide only the package draft and saved agreement IDs."})
                    return
                try:
                    preview = asyncio.run(_preview_agent_document_package_signing(
                        user, data.get("packageId"), data.get("agreementIds"),
                        **({"disclosure_ids": data["disclosureIds"]} if "disclosureIds" in data else {})
                    ))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except PermissionError as exc:
                    _json(self, 409, {"error": str(exc)})
                    return
                _json(self, 200, {"ok": True, "preview": preview})
                return
            if data.get("action") == "send_agent_document_package":
                if not {"action", "packageId", "agreementIds", "confirmedPackageFingerprint"}.issubset(data) or set(data) - ({"action", "packageId", "agreementIds", "confirmedPackageFingerprint"} | {"disclosureIds"}):
                    _json(self, 400, {"error": "Provide only the package draft and saved agreement IDs."})
                    return
                try:
                    result = asyncio.run(_send_agent_document_package(
                        user, data.get("packageId"), data.get("agreementIds"), data.get("confirmedPackageFingerprint"),
                        **({"disclosure_ids": data["disclosureIds"]} if "disclosureIds" in data else {})
                    ))
                except ValueError as exc:
                    _json(self, 400, {"error": str(exc)})
                    return
                except PermissionError as exc:
                    _json(self, 409, {"error": str(exc)})
                    return
                except (httpx.HTTPError, RuntimeError):
                    _json(self, 503, {"error": "Delivery could not be confirmed. Refresh this package's signature status before trying again."})
                    return
                _json(self, 200, {"ok": True, "package": result})
                return
            if not asyncio.run(_is_platform_admin(user)):
                _json(self, 403, {"error": "Admin access is not enabled for this account."})
                return
            if data.get("action") in {"check_contract_review_release_test", "run_contract_review_release_test",
                                      "check_contract_review_grounding_test", "run_contract_review_grounding_test"}:
                run_test = data["action"] in {"run_contract_review_release_test", "run_contract_review_grounding_test"}
                grounding = data["action"] in {"check_contract_review_grounding_test", "run_contract_review_grounding_test"}
                allowed = {"action", "expectedKeyFingerprint", "confirmFictionalPaidTest"} if run_test else {"action"}
                if set(data) != allowed:
                    raise ValueError("The fixed test does not accept documents, prompts, models or billing changes.")
                result = asyncio.run(_contract_review_release_qa(user, {k: v for k, v in data.items() if k != "action"}, run=run_test, grounding=grounding))
                _json(self, 200, {"ok": True, "contractReviewTest": result})
                return
            if data.get("action") == "check_signwell_connection":
                result = asyncio.run(_check_signwell_connection())
                _json(self, 200, {"ok": result["connected"], "signwell": result})
                return
            if data.get("action") == "check_delivery_connections":
                results = asyncio.run(_check_delivery_connections())
                _json(self, 200, {
                    "ok": all(item["connected"] for item in results.values()),
                    "deliveryConnections": results,
                })
                return
            if data.get("action") in {"send_purchase_signing_test", "check_purchase_signing_test"}:
                if set(data) != {"action"}:
                    raise ValueError("The signing test does not accept custom recipients or document settings.")
                result = asyncio.run(_purchase_signing_qa(user, send=data["action"] == "send_purchase_signing_test"))
                _json(self, 200, {"ok": True, "signingTest": result})
                return
            if data.get("action") in {"send_showing_signing_test", "check_showing_signing_test"}:
                if set(data) != {"action"}:
                    raise ValueError("The signing test does not accept custom recipients or document settings.")
                result = asyncio.run(_showing_signing_qa(user, send=data["action"] == "send_showing_signing_test"))
                _json(self, 200, {"ok": True, "signingTest": result})
                return
            if data.get("action") in {"send_amendment_signing_test", "check_amendment_signing_test"}:
                if set(data) != {"action"}:
                    raise ValueError("The signing test does not accept custom recipients or document settings.")
                result = asyncio.run(_amendment_signing_qa(user, send=data["action"] == "send_amendment_signing_test"))
                _json(self, 200, {"ok": True, "signingTest": result})
                return
            if data.get("action") in {"send_consumer_notice_signing_test", "check_consumer_notice_signing_test"}:
                if set(data) != {"action"}:
                    raise ValueError("The signing test does not accept custom recipients or document settings.")
                result = asyncio.run(_consumer_notice_signing_qa(user, send=data["action"] == "send_consumer_notice_signing_test"))
                _json(self, 200, {"ok": True, "signingTest": result})
                return
            if data.get("action") in {"send_listing_lead_signing_test", "check_listing_lead_signing_test"}:
                if set(data) != {"action"}:
                    raise ValueError("The signing test does not accept custom recipients or document settings.")
                result = asyncio.run(_listing_lead_signing_qa(user, send=data["action"] == "send_listing_lead_signing_test"))
                _json(self, 200, {"ok": True, "signingTest": result})
                return
            if data.get("action") in {"send_listing_package_signing_test", "check_listing_package_signing_test"}:
                if set(data) != {"action"}:
                    raise ValueError("The signing test does not accept custom recipients or document settings.")
                result = asyncio.run(_listing_package_signing_qa(user, send=data["action"] == "send_listing_package_signing_test"))
                _json(self, 200, {"ok": True, "signingTest": result})
                return
            if data.get("action") in {"send_lease_listing_signing_test", "check_lease_listing_signing_test"}:
                if set(data) != {"action"}:
                    raise ValueError("The signing test does not accept custom recipients or document settings.")
                result = asyncio.run(_lease_listing_signing_qa(user, send=data["action"] == "send_lease_listing_signing_test"))
                _json(self, 200, {"ok": True, "signingTest": result})
                return
            if data.get("action") in {"recover_retained_buyer_signing_test", "check_retained_buyer_signing_test"}:
                if set(data) != {"action"}:
                    raise ValueError("The retained test does not accept custom documents or settings.")
                result = asyncio.run(_buyer_package_signing_qa(user, recover=True,
                    send=data["action"] == "recover_retained_buyer_signing_test"))
                _json(self, 200, {"ok": True, "signingTest": result})
                return
            if data.get("action") in {"check_multifile_package_signing_test", "send_multifile_package_signing_test"}:
                if set(data) != {'action'}:
                    raise ValueError('Use the fixed separate-file signing test.')
                result = asyncio.run(_multifile_package_signing_qa(user, send=data['action'] == 'send_multifile_package_signing_test'))
                _json(self, 200, {"ok": True, "signingTest": result})
                return
            if data.get("action") in {"send_buyer_package_signing_test", "check_buyer_package_signing_test"}:
                if set(data) != {"action"}:
                    raise ValueError("The signing test does not accept custom recipients or document settings.")
                result = asyncio.run(_buyer_package_signing_qa(user, send=data["action"] == "send_buyer_package_signing_test"))
                _json(self, 200, {"ok": True, "signingTest": result})
                return
            if data.get("action") in {"create_buyer_package_default_message_draft", "check_buyer_package_default_message_draft"}:
                if set(data) != {"action"}:
                    raise ValueError("The signing test does not accept custom recipients or document settings.")
                result = asyncio.run(_buyer_package_signing_qa(
                    user, send=data["action"] == "create_buyer_package_default_message_draft", draft_only=True))
                _json(self, 200, {"ok": True, "signingTest": result})
                return
            if data.get("action") in {"send_buyer_package_empty_groups_signing_test", "check_buyer_package_empty_groups_signing_test"}:
                if set(data) != {"action"}:
                    raise ValueError("The signing test does not accept custom recipients or document settings.")
                result = asyncio.run(_buyer_package_signing_qa(
                    user, send=data["action"] == "send_buyer_package_empty_groups_signing_test", empty_groups=True))
                _json(self, 200, {"ok": True, "signingTest": result})
                return
            if data.get("action") == "create_platform_partner_placement":
                payload = _parse_partner_placement(data)
                row = asyncio.run(_create_platform_partner_placement(payload))
                _json(self, 200, {"ok": True, "partnerPlacement": row})
                return
            if data.get("action") == "publish_free_beta_partner":
                result = asyncio.run(beta_partner_publication.publish(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, data.get("partner_lead_id"), 'Platform admin ' + str(user.get('id') or '')))
                _json(self, 200, {"ok": True, "betaPublication": result})
                return
            if data.get("action") == "create_partner_beta_invitation":
                result = asyncio.run(_create_partner_beta_invitation(data))
                _json(self, 201, {"ok": True, "partnerBetaInvitation": result})
                return
            if data.get("action") == "send_partner_agreement_for_signature":
                result = asyncio.run(_send_partner_agreement_for_signature(data))
                _json(self, 201, {"ok": True, "partnerAgreement": result})
                return
            if data.get("action") == "create_partner_onboarding_link":
                link = asyncio.run(_create_partner_onboarding_link(data))
                _json(self, 201, {"ok": True, "onboarding": link})
                return
            if data.get("action") == "email_partner_onboarding_link":
                result = asyncio.run(_email_partner_onboarding_link(data))
                _json(self, 200, {"ok": True, "onboarding": result})
                return
            if data.get("action") == "update_seller_lead":
                lead_id, status = _parse_seller_lead_update(data)
                row = asyncio.run(_update_seller_lead(lead_id, status))
                _json(self, 200, {"ok": True, "sellerLead": row})
                return
            if data.get("action") == "create_seller_checkout_request":
                result = asyncio.run(_create_seller_checkout_request(data))
                _json(self, 201, {"ok": True, "sellerCheckout": result})
                return
            if data.get("action") == "recover_seller_checkout_request":
                result = asyncio.run(_recover_seller_checkout_request(data))
                _json(self, 200, {"ok": True, "sellerCheckout": result})
                return
            lead_id, status, onboarding_status = _parse_partner_lead_update(data)
            row = asyncio.run(_update_partner_lead(lead_id, status, onboarding_status))
            _json(self, 200, {"ok": True, "lead": row})
        except ListingSaveUnconfirmed as exc:
            _json(self, 409, {"error": str(exc)[:300], "refreshRequired": True})
        except ValueError as exc:
            _json(self, 400, {"error": str(exc)[:300]})
        except PermissionError as exc:
            _json(self, 403, {"error": str(exc)[:300]})
        except signwell_delivery.DeliveryPending as exc:
            _json(self, 409, {"error": str(exc)[:300], "deliveryUnconfirmed": True})
        except signwell_delivery.DeliveryUnsent as exc:
            _json(self, 503, {"error": str(exc)[:300], "deliveryUnsent": True})
        except SignatureDeliveryUnavailable as exc:
            action = str(data.get("action") or "")
            print("Signature delivery temporarily unavailable:", action, str(exc))
            _json(self, 503, {
                "error": (
                    "Signature delivery is temporarily unavailable. Your document is saved, "
                    "and no one was emailed. Please try again after signing service is restored."
                )
            })
        except json.JSONDecodeError:
            _json(self, 400, {"error": "Invalid JSON."})
        except Exception as exc:
            action = str(data.get("action") or "")
            print("Admin dashboard update error:", action, str(exc))
            if action in {'send_native_amendment_for_signature', 'recover_native_amendment_for_signature'}:
                _json(self, 503, {'error': 'Amendment delivery could not be confirmed. Check this saved request before trying again.', 'deliveryUnconfirmed': True})
                return
            if action in {"send_native_listing_for_signature", "recover_native_listing_for_signature"}:
                _json(self, 503, {"error": "Listing delivery could not be confirmed. Check this saved request's status before trying again.", "deliveryUnconfirmed": True})
                return
            if action in {"send_txr_agreement_for_signature", "send_native_listing_for_signature", "send_native_representation_for_signature", "recover_native_representation_for_signature", "send_seller_disclosure_for_signature"}:
                _json(self, 500, {"error": "We could not send the signature request. Please try again shortly."})
                return
            _json(self, 500, {"error": "We could not complete that update. Please try again shortly."})
