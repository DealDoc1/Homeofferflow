import json, os, base64, hashlib, hmac, httpx, re, time, urllib.parse, uuid, copy
from datetime import datetime, timezone
from io import BytesIO
from http.server import BaseHTTPRequestHandler

from pypdf import PdfReader, PdfWriter
from reportlab.pdfgen import canvas
from lib import signwell_delivery
from lib.offer_signwell_delivery import deliver_offer_document, stable_delivery_answers
from lib.email_delivery import deliver_email_once, delivery_key, payload_fingerprint, EmailDeliveryPending, EmailDeliveryNeedsReview
from lib.email_delivery_store import EmailDeliveryStore
from lib.checkout_payload import load_checkout_payload
from lib.packet_generation import (PacketGenerationStore, PacketGenerationPending,
    PacketAllowanceUnavailable, PacketGenerationBusy, packet_answers_hash, render_packet_with_usage)

from lib.production_adapter import (
    UnsupportedOfferPathError,
    build_signwell_fields_20_19,
    fill_and_merge_20_19,
    paragraph4_execution_parties,
    paragraph4_lease_kinds,
    hydrostatic_execution_parties,
    mineral_execution_parties,
    mineral_requested,
    environmental_execution_parties,
    environmental_requested,
    assumption_execution_parties,
    assumption_requested,
    seller_financing_execution_parties,
    seller_financing_requested,
    seller_temporary_lease_execution_parties,
    validate_supported_offer,
)
from lib.contract_money import CurrencyInputError

RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "")
STRIPE_WHSEC   = os.environ.get("STRIPE_WEBHOOK_SECRET", "")
# The subscription webhook forwards eligible one-time buyer orders after it
# verifies Stripe's signature and claims the event in the delivery ledger.
# This secret authenticates that server-to-server handoff without exposing a
# second public generation route. The dedicated value permits future rotation;
# the subscription webhook secret is the safe compatibility default.
INTERNAL_CHECKOUT_FORWARD_SECRET = (
    os.environ.get("STRIPE_INTERNAL_CHECKOUT_FORWARD_SECRET", "")
    or os.environ.get("STRIPE_SUBSCRIPTION_WEBHOOK_SECRET", "")
)
FROM_EMAIL     = "offers@homeofferflow.com"
SUPPORT_EMAIL  = "support@homeofferflow.com"
SHOWING_NOTIFY_EMAIL = os.environ.get("SHOWING_NOTIFY_EMAIL", "andrew@ondemanddfw.com,support@homeofferflow.com")
ADMIN_ORDER_EMAIL = os.environ.get("ADMIN_ORDER_EMAIL") or SHOWING_NOTIFY_EMAIL
SIGNWELL_API_KEY = os.environ.get("SIGNWELL_API_KEY", "")
# Safe default: SignWell is OFF unless explicitly enabled in Vercel.
SIGNWELL_ENABLED = os.environ.get("SIGNWELL_ENABLED", "false").strip().lower() in ["1", "true", "yes", "on"]
# Production default: live signatures. Vercel may explicitly set true for emergency testing.
SIGNWELL_TEST_MODE = os.environ.get("SIGNWELL_TEST_MODE", "false").strip().lower() not in ["0", "false", "no", "off"]
# SignWell request/response payloads can contain customer names and email
# addresses. Keep verbose diagnostics opt-in rather than emitting them for
# every production offer.
SIGNWELL_DEBUG_LOGS = os.environ.get("SIGNWELL_DEBUG_LOGS", "false").strip().lower() in ["1", "true", "yes", "on"]

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SUPABASE_SERVICE_ROLE_KEY = (
    os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    or os.environ.get("SUPABASE_SERVICE_ROLE")
    or os.environ.get("SUPABASE_SERVICE_KEY")
    or ""
)

BASE_DIR      = "/var/task"
MAIN_PDF      = os.path.join(BASE_DIR, "20-19_0.pdf")
FINANCING_PDF = os.path.join(BASE_DIR, "third_party_financing_addendum.pdf")
HOA_PDF       = os.path.join(BASE_DIR, "hoa_addendum.pdf")
SALE_PDF      = os.path.join(BASE_DIR, "sale_of_other_property_addendum.pdf")
BACKUP_PDF    = os.path.join(BASE_DIR, "backup_contract_addendum_11-9.pdf")
APPRAISAL_PDF = os.path.join(BASE_DIR, "appraisal_addendum.pdf")
APPRAISAL_PDF_ALT = os.path.join(os.path.dirname(__file__), "appraisal_addendum.pdf")
NON_REALTY_PDF = os.path.join(BASE_DIR, "non_realty_items_addendum.pdf")
NON_REALTY_PDF_ALT = os.path.join(os.path.dirname(__file__), "non_realty_items_addendum.pdf")

FONT      = "Helvetica"
FONT_SIZE = 9
CHECK     = "X"

# Keep False for production/customer PDFs.
# Set True only temporarily if you want coordinate grid marks on every generated page.
DEBUG_GRID = False


def hydrate_paragraph4_sources(offer):
    """Load selected private purchase-addendum sources for this server request.

    Storage locators and PDF bytes never enter checkout metadata or browser
    responses. The selected public form revision is recorded for the offer's
    audit trail, while only the server-side working copy receives source bytes.
    """
    selected = paragraph4_lease_kinds(offer)
    if mineral_requested(offer):
        selected.append('TXR-1905')
    if environmental_requested(offer):
        selected.append('TXR-1917')
    if assumption_requested(offer):
        selected.append('TXR-1919')
    if seller_financing_requested(offer):
        selected.append('TXR-1914')
    if not selected:
        return offer
    existing = offer.get("_paragraph4_source_pdf_bytes")
    if isinstance(existing, dict) and all(existing.get(code) for code in selected):
        return offer
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        raise UnsupportedOfferPathError(["available purchase-addendum form source"])

    headers = {
        "apikey": SUPABASE_SERVICE_ROLE_KEY,
        "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
    }
    source_bytes = {}
    revisions = dict(offer.get("paragraph4SourceRevisions") or {})
    for form_code in selected:
        response = httpx.get(
            f"{SUPABASE_URL}/rest/v1/hof_brokerage_form_sources",
            headers=headers,
            params={
                "form_code": f"eq.{form_code}",
                "status": "eq.approved",
                "authorization_attested": "is.true",
                "select": "id,source_revision,storage_bucket,storage_path,updated_at",
                "order": "updated_at.desc",
                "limit": "1",
            },
            timeout=20,
        )
        if response.status_code != 200:
            raise UnsupportedOfferPathError([f"released {form_code} source"])
        rows = response.json()
        if not isinstance(rows, list) or not rows:
            raise UnsupportedOfferPathError([f"released {form_code} source"])
        source = rows[0]
        storage_response = httpx.get(
            f"{SUPABASE_URL}/storage/v1/object/"
            f"{urllib.parse.quote(str(source['storage_bucket']), safe='')}/"
            f"{urllib.parse.quote(str(source['storage_path']), safe='/')}",
            headers=headers,
            timeout=20,
        )
        if storage_response.status_code != 200 or not storage_response.content.startswith(b"%PDF"):
            raise UnsupportedOfferPathError([f"available {form_code} source"])
        source_bytes[form_code] = storage_response.content
        revisions[form_code] = str(source.get("source_revision") or "")
    offer["_paragraph4_source_pdf_bytes"] = source_bytes
    offer["paragraph4SourceRevisions"] = revisions
    return offer


def signwell_debug(label, payload, limit=3000):
    """Emit verbose SignWell diagnostics only when explicitly enabled."""
    if SIGNWELL_DEBUG_LOGS:
        print(label, json.dumps(payload)[:limit])


def _is_valid_signwell_email(value):
    """Keep malformed recipient addresses from reaching the signing provider."""
    return bool(re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", str(value or "").strip()))


def fmt_money(v):
    if v in [None, ""]:
        return ""
    try:
        return f"{int(float(str(v).replace(',', ''))):,}"
    except Exception:
        return str(v)


def has_positive_money(v):
    if v in [None, ""]:
        return False
    try:
        return float(str(v).replace(",", "").strip()) > 0
    except Exception:
        return bool(str(v).strip())


def split_date(v):
    if not v:
        return "", ""
    try:
        from datetime import datetime
        d = datetime.strptime(str(v), "%Y-%m-%d")
        return d.strftime("%B %d").replace(" 0", " "), str(d.year)[-2:]
    except Exception:
        return str(v), ""


def parse_lot_block_from_text(v):
    lot = ""
    block = ""

    if not v:
        return lot, block

    text = str(v)

    m = re.search(r"lot\s*([A-Za-z0-9\-]+)", text, re.I)
    if m:
        lot = m.group(1)

    m = re.search(r"block\s*([A-Za-z0-9\-]+)", text, re.I)
    if m:
        block = m.group(1)

    return lot, block


def split_phone(phone):
    digits = re.sub(r"\D", "", str(phone or ""))
    if len(digits) == 10:
        return digits[:3], digits[3:]
    return "", digits


def ck(condition):
    return CHECK if condition else ""


def first_present(*vals):
    for v in vals:
        if v not in [None, ""]:
            return v
    return ""


def truthy(v):
    return str(v).strip().lower() in ["yes", "true", "1", "y", "on"]


def wrapped_entries(x, y, text, max_chars=88, line_gap=11, fs=7, max_lines=10):
    """Return reportlab draw entries for simple wrapped form text."""
    raw = str(text or "").replace("\r", "\n")
    lines = []
    for para in raw.split("\n"):
        words = para.split()
        if not words:
            lines.append("")
            continue
        cur = ""
        for w in words:
            trial = (cur + " " + w).strip()
            if len(trial) <= max_chars:
                cur = trial
            else:
                if cur:
                    lines.append(cur)
                cur = w
        if cur:
            lines.append(cur)
    out = []
    for i, line in enumerate(lines[:max_lines]):
        out.append((x, y - (i * line_gap), line, fs))
    return out

def val_lower(v):
    return str(v or "").strip().lower()


def debug_grid_entries(step=25):
    entries = []

    # Page border/reference labels
    for x in range(0, 613, step):
        entries.append((x, 780, str(x), 5))
        entries.append((x, 20, str(x), 5))

    for y in range(0, 793, step):
        entries.append((5, y, str(y), 5))
        entries.append((570, y, str(y), 5))

    # Light full-page tick marks every 25 points
    for x in range(0, 613, step):
        for y in range(50, 775, step):
            entries.append((x, y, "|", 4))

    for y in range(0, 793, step):
        for x in range(50, 575, step):
            entries.append((x, y, "-", 4))

    # Denser 10-point labels in common form-fill zones
    for y in range(250, 725, 10):
        entries.append((35, y, str(y), 4))
        entries.append((555, y, str(y), 4))

    for x in range(40, 560, 10):
        entries.append((x, 745, str(x), 4))

    return entries


def add_debug_grid_to_pages(pages_dict):
    if not DEBUG_GRID:
        return pages_dict

    out = {}
    for page_num, entries in pages_dict.items():
        out[page_num] = debug_grid_entries() + entries
    return out


def make_overlay(page_entries, page_width=612, page_height=792):
    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=(page_width, page_height))

    for entry in page_entries:
        x, y, text = entry[0], entry[1], entry[2]

        if text in [None, ""]:
            continue

        style = None
        fs = FONT_SIZE

        if len(entry) > 3:
            if isinstance(entry[3], str):
                style = entry[3]
            else:
                fs = entry[3]

        if len(entry) > 4:
            style = entry[4]

        if str(text) == CHECK:
            c.setFont("Helvetica-Bold", 9.5)

            if style == "check_small":
                c.drawString(x, y, str(text))
            else:
                c.drawString(x + 1, y + 1, str(text))
        else:
            c.setFont(FONT, fs)
            c.drawString(x, y, str(text))

    c.save()
    buf.seek(0)
    return buf.read()


def stamp_pdf(base_pdf_path, pages_data: dict) -> bytes:
    reader = PdfReader(base_pdf_path)
    writer = PdfWriter()

    for i, page in enumerate(reader.pages):
        w = float(page.mediabox.width)
        h = float(page.mediabox.height)

        writer.add_page(page)

        for annot_ref in page.get("/Annots", []):
            try:
                obj = annot_ref.get_object()

                if obj.get("/Subtype") == "/Widget":
                    from pypdf.generic import NameObject, TextStringObject

                    ft = obj.get("/FT", "")

                    if ft == "/Btn":
                        obj[NameObject("/V")] = NameObject("/Off")
                        obj[NameObject("/AS")] = NameObject("/Off")
                        if NameObject("/AP") in obj:
                            del obj[NameObject("/AP")]

                    elif ft == "/Tx":
                        obj[NameObject("/V")] = TextStringObject("")
                        if NameObject("/AP") in obj:
                            del obj[NameObject("/AP")]

            except Exception:
                pass

        entries = pages_data.get(i, [])
        if not entries:
            continue

        overlay_bytes = make_overlay(entries, w, h)
        overlay_reader = PdfReader(BytesIO(overlay_bytes))

        if len(overlay_reader.pages) > 0:
            writer.pages[i].merge_page(overlay_reader.pages[0])

    final_out = BytesIO()

    try:
        from pypdf.generic import NameObject, BooleanObject
        root = writer._root_object
        if "/AcroForm" in root:
            af = root["/AcroForm"].get_object()
            af[NameObject("/NeedAppearances")] = BooleanObject(True)
    except Exception:
        pass

    writer.write(final_out)
    return final_out.getvalue()


def verify_stripe_signature(body, sig_header, secret):
    if not secret:
        return True

    try:
        parts = {}

        for item in sig_header.split(","):
            k, v = item.split("=", 1)
            parts.setdefault(k, []).append(v)

        timestamp = parts.get("t", [""])[0]
        signatures = parts.get("v1", [])

        expected = hmac.new(
            secret.encode(),
            timestamp.encode() + b"." + body,
            hashlib.sha256
        ).hexdigest()

        return any(hmac.compare_digest(expected, s) for s in signatures)

    except Exception:
        return False


def verify_internal_checkout_forward_signature(body, sig_header, secret):
    """Verify a short-lived server-to-server checkout fulfillment handoff."""
    if not secret or not sig_header:
        return False

    try:
        parts = {}
        for item in sig_header.split(","):
            if "=" not in item:
                continue
            key, value = item.split("=", 1)
            parts.setdefault(key.strip(), []).append(value.strip())

        timestamp = parts.get("t", [""])[0]
        signatures = parts.get("v1", [])
        timestamp_int = int(timestamp)
        if abs(time.time() - timestamp_int) > 300:
            return False

        expected = hmac.new(
            secret.encode("utf-8"),
            f"{timestamp}.".encode("utf-8") + body,
            hashlib.sha256,
        ).hexdigest()
        return any(hmac.compare_digest(expected, value) for value in signatures)
    except Exception:
        return False


def verify_checkout_preflight_signature(body, sig_header, secret):
    # Prefixing the signed body separates a non-delivering preflight from
    # the paid event handoff even though both use the existing server secret.
    return verify_internal_checkout_forward_signature(b'checkout-preflight.' + body, sig_header, secret)


def preflight_checkout_packet(offer):
    """Render and map in memory only: no usage reservation, record or delivery."""
    if not isinstance(offer, dict) or not (assumption_requested(offer) or seller_financing_requested(offer)):
        raise UnsupportedOfferPathError(['seller-financing or loan-assumption purchase answers'])
    working = {key: value for key, value in offer.items()
               if not key.startswith('_') and key != 'paragraph4SourceRevisions'}
    # Reject incomplete terms and signers before touching private storage.
    validate_supported_offer(working)
    hydrate_paragraph4_sources(working)
    pdf_bytes = fill_and_merge(working)
    build_signwell_fields(working, pdf_bytes)
    return {'ok': True, 'pages': len(PdfReader(BytesIO(pdf_bytes)).pages),
            'totals': {key: working[key] for key in ('price', 'loanAmount', 'downPayment')}}


def build_pages_data(
    s,
    addr_full,
    buyer,
    closing_md,
    closing_yy,
    phone_area,
    phone_num,
    has_loan,
    has_hoa,
    has_sale,
    has_bkup,
    has_appraisal,
    has_non_realty,
    price,
    loan,
    cash,
    title_payer,
    title_amend,
    survey,
    seller_disc,
    as_is,
    possession,
    lot,
    block
):
    pages = {}

    # Normalize incoming frontend/test payload variants so max-fill curls and UI values map to the form.
    leases_raw = val_lower(s.get("leases"))
    lease_residential = truthy(s.get("leaseResidential")) or leases_raw in ["residential", "residentiallease", "residential lease"]
    lease_fixture = truthy(s.get("leaseFixture")) or truthy(s.get("fixtureLease")) or leases_raw in ["fixture", "fixturelease", "fixture lease"]
    lease_natural = truthy(s.get("leaseNaturalResource")) or truthy(s.get("naturalResourceLease")) or leases_raw in ["naturalresource", "natural resource", "natural_resource"]
    lease_nr_delivered = first_present(s.get("leaseNRDelivered"), s.get("naturalResourceLeaseDelivered"))
    lease_nr_days = first_present(s.get("naturalResourceLeaseDays"), s.get("leaseNRDays"), "3")
    lease_nr_term_days = first_present(s.get("naturalResourceTerminationDays"), s.get("leaseNRTerminationDays"), "")

    concession_amount = first_present(
        s.get("concessionAmount"),
        s.get("sellerConcessions"),
        s.get("sellerCredit"),
        s.get("buyerExpenseCredit")
    )

    has_buyer_agent = s.get("hasBuyerAgent") == "yes" or s.get("userType") == "agent"
    broker_fee_type = val_lower(s.get("brokerFeeType"))
    broker_fee_amount = first_present(s.get("brokerFeeAmount"), s.get("brokerCompAmount"), s.get("buyerBrokerFeeAmount"))
    broker_fee_percent = first_present(s.get("brokerFeePercent"), s.get("brokerCompPercent"), s.get("buyerBrokerFeePercent"))

    pages[0] = [
        (280, 690, s.get("seller", "")),
        (124, 679, buyer),

        (127, 616, lot),
        (228, 616, block),
        (310, 616, s.get("subdivision", "")),
        (157, 606, s.get("city", "")),
        (387, 606, s.get("county", "")),
        (161, 595, addr_full),

        (457, 318, fmt_money(cash) if has_loan else fmt_money(price)),
        (457, 269, fmt_money(loan) if has_loan else ""),
        (457, 257, fmt_money(price)),

        (315, 284, ck(has_loan), "check_small"),

        # Lease addenda are not currently generated/attached by HomeOfferFlow.
        # Do not check Section 4 lease boxes unless the matching addendum PDFs are included in the final packet.
        #(50, 196, ck(lease_residential), "check_small"),
        #(50, 171, ck(lease_fixture), "check_small"),
        #(50, 135, ck(lease_natural), "check_small"),
        #(63,  99, ck(lease_natural and val_lower(lease_nr_delivered) == "yes"), "check_small"),
        #(63,  85, ck(lease_natural and val_lower(lease_nr_delivered) == "no"), "check_small"),
        #(466, 70, str(lease_nr_days) if lease_natural and val_lower(lease_nr_delivered) == "no" else ""),
        #(350, 45, str(lease_nr_term_days) if lease_natural and val_lower(lease_nr_delivered) == "no" else ""),
    ]

    escrow_agent = s.get("escrowAgent") or ""
    escrow_addr  = s.get("escrowAddress") or ""
    additional_earnest = first_present(s.get("additionalEarnest"), s.get("additionalEarnestMoney"))

    pages[1] = [
        (128, 751, addr_full),

        (153, 702, escrow_agent, 7),
        (75,  692, escrow_addr, 7),
        (293, 691, fmt_money(s.get("earnest", ""))),
        (488, 691, fmt_money(s.get("optionFee", ""))),

        # Only fill additional earnest money fields if additional earnest is greater than zero.
        (324, 655, fmt_money(additional_earnest) if has_positive_money(additional_earnest) else ""),
        (152, 641, str(first_present(s.get("additionalEarnestDays"), s.get("additionalEarnestDeadlineDays"))) if has_positive_money(additional_earnest) else ""),

        (103, 503, str(s.get("optionDays", "7"))),

        (314, 353, ck(title_payer == "seller"), "check_small"),
        (369, 351, ck(title_payer == "buyer"), "check_small"),
        (285, 342, s.get("titleCompany") or ""),

        (78,  180, ck(title_amend == "i"), "check_small"),
        (75,  166, ck(title_amend in ["ii_buyer", "ii_seller"]), "check_small"),
        (435, 166, ck(title_amend == "ii_buyer"), "check_small"),
        (499, 166, ck(title_amend == "ii_seller"), "check_small"),
    ]

    survey_reject_payer = s.get("surveyIfRejectedPaidBy", "seller")

    pages[2] = [
        (130, 751, addr_full),

        (61,  707, ck(survey == "sellerExisting"), "check_small"),
        (129, 707, str(s.get("surveyDays", "7")) if survey == "sellerExisting" else ""),

        (142, 641, ck(survey == "sellerExisting" and survey_reject_payer == "seller"), "check_small"),
        (197, 638, ck(survey == "sellerExisting" and survey_reject_payer == "buyer"), "check_small"),

        (60,  628, ck(survey == "buyerNew"), "check_small"),
        (125, 629, str(s.get("surveyDays", "7")) if survey == "buyerNew" else ""),

        (60,  578, ck(survey == "sellerNew"), "check_small"),
        (125, 578, str(s.get("surveyDays", "7")) if survey == "sellerNew" else ""),

        (113, 527, s.get("intendedUse", ""), 7),
        (388, 512, str(first_present(s.get("objectionDays"), s.get("titleObjectionDays"))) if first_present(s.get("objectionDays"), s.get("titleObjectionDays")) else ""),

        (458, 317, ck(has_hoa), "check_small"),
        (479, 314, ck(not has_hoa), "check_small"),
    ]

    pages[3] = [
        (128, 751, addr_full),

        (71, 282, s.get("requiredNotices", ""), 7),

        (62,  148, ck(seller_disc == "received"), "check_small"),
        (65,  141, ck(seller_disc == "notReceived"), "check_small"),
        (62,   78, ck(seller_disc == "exempt"), "check_small"),
        (324, 139, str(s.get("disclosureDays", "3")) if seller_disc == "notReceived" else ""),
    ]

    pages[4] = [
        (128, 751, addr_full),

        (62,  682, ck(as_is == "yes"), "check_small"),
        (59,  668, ck(as_is == "repairs"), "check_small"),
        (89,  654, s.get("repairsText", "") if as_is == "repairs" else "", 8),

        # §7H Residential Service Contract / Home Warranty reimbursement amount.
        (420, 358, fmt_money(first_present(
            s.get("residentialServiceAmount"),
            s.get("residentialServiceContractAmount"),
            s.get("homeWarrantyAmount")
        )) if first_present(
            s.get("residentialServiceContract"),
            s.get("requestResidentialServiceContract"),
            s.get("homeWarranty")
        ) in ["yes", "true", True, "1"] else ""),

        (73,  241, s.get("brokerDisclosure", "")),

        (291, 197, closing_md),
        (442, 197, closing_yy),
    ]

    pages[5] = [
        (129, 751, addr_full),

        (356, 660, ck(possession == "funding"), "check_small"),
        (501, 657, ck(possession == "lease"), "check_small"),

        (253, 295, fmt_money(concession_amount) if concession_amount else ""),
    ]

    pages[6] = [
        (129, 751, addr_full),
    ]

    pages[7] = [
        (129, 751, addr_full),

        (133, 699, s.get("buyerMailAddr", "")),
        (139, 650, phone_area),
        (166, 650, phone_num),
        (135, 624, s.get("buyerEmail", "")),

        (68,  519, ck(has_loan), "check_small"),
        (68,  489, ck(has_hoa), "check_small"),
        (68,  426, ck(has_sale), "check_small"),
        (68,  378, ck(has_bkup), "check_small"),
        (68,  321, ck(has_appraisal), "check_small"),
        # Legacy rollback mapping: Non-Realty Items was not listed by name on the prior form.
        (319, 244, ck(has_non_realty), "check_small"),
        (370, 244, "Non-Realty Items Addendum" if has_non_realty else "", 7),

        # Do not check lease addenda on Section 22 unless those exact addendum PDFs are generated and attached.
        #(319, 352, ck(lease_residential), "check_small"),
        #(319, 337, ck(lease_fixture), "check_small"),
        # Do not check the PID/MUD addendum box unless an actual notice addendum is generated and attached.
        # The wizard should warn users to confirm this with seller/title instead.
        #(319, 305, ck(val_lower(s.get("mud")) in ["yes", "unknown"] or truthy(s.get("pid"))), "check_small"),
    ]

    pages[8] = [
        (129, 751, addr_full),
    ]

    pages[9] = [
        (126, 751, addr_full),

        # Broker fee disclosure is at the bottom of Page 10, not near the top.
        # Only fill if there is a previous, separate agreement for Listing Broker to pay Other Broker.
        (47, 148, ck(has_buyer_agent and broker_fee_type == "amount"), "check_small"),
        (70,  148, fmt_money(broker_fee_amount) if has_buyer_agent and broker_fee_type == "amount" else "", 8),
        (180, 148, ck(has_buyer_agent and broker_fee_type == "percent"), "check_small"),
        (205, 148, str(broker_fee_percent) if has_buyer_agent and broker_fee_type == "percent" else "", 8),

        # Other Broker / buyer agent side.
        (50,  631, s.get("agentBrokerage", "") if has_buyer_agent else ""),
        (195, 631, s.get("agentBrokerLicense", "") if has_buyer_agent else ""),
        (109, 600, ck(has_buyer_agent), "check_small"),

        (50,  562, s.get("agentName", "") if has_buyer_agent else ""),
        (195, 562, s.get("agentLicense", "") if has_buyer_agent else ""),
        (50,  502, s.get("agentEmail", "") if has_buyer_agent else ""),
        (216, 502, s.get("agentPhone", "") if has_buyer_agent else ""),
    ]

    pages[10] = [
        (127, 751, addr_full),
    ]

    return pages



def append_uploaded_disclosure_docs(merger, offer):
    """
    Uploaded-doc workflow:
    - Accepts offer["uploadedDisclosureDocs"] as a list of PDF base64 payloads.
    - Appends valid PDFs after the generated TREC packet/addenda.
    - Manual SignWell field placement is handled in build_signwell_fields().
    """
    docs = offer.get("uploadedDisclosureDocs") or offer.get("uploadedDocs") or []
    if not isinstance(docs, list):
        return 0

    appended = 0
    max_docs = 5
    max_bytes = 15 * 1024 * 1024

    for idx, doc in enumerate(docs[:max_docs]):
        if not isinstance(doc, dict):
            continue
        name = str(doc.get("name") or f"uploaded_doc_{idx + 1}.pdf")
        b64 = doc.get("base64") or doc.get("file_base64") or doc.get("data") or ""
        if not b64:
            continue
        try:
            if isinstance(b64, str) and "," in b64 and b64.strip().lower().startswith("data:"):
                b64 = b64.split(",", 1)[1]
            raw = base64.b64decode(str(b64), validate=False)
            if not raw.startswith(b"%PDF"):
                print("UPLOAD DOC SKIP not pdf:", name)
                continue
            if len(raw) > max_bytes:
                print("UPLOAD DOC SKIP too large:", name, len(raw))
                continue
            reader = PdfReader(BytesIO(raw))
            if len(reader.pages) < 1:
                print("UPLOAD DOC SKIP no pages:", name)
                continue
            merger.append(reader)
            appended += 1
        except Exception as e:
            print("UPLOAD DOC SKIP error:", name, str(e))
            continue
    return appended

def fill_and_merge(offer):
    s = offer or {}

    lot = first_present(s.get("lotNumber"), s.get("lot"))
    block = first_present(s.get("blockNumber"), s.get("block"))

    if not lot or not block:
        parsed_lot, parsed_block = parse_lot_block_from_text(
            first_present(
                s.get("legalDescription"),
                s.get("lotBlock"),
                s.get("lot")
            )
        )
        lot = lot or parsed_lot
        block = block or parsed_block

    addr_full = f"{s.get('address','')}, {s.get('city','')}, TX {s.get('zip','')}".strip(", ")
    closing_md, closing_yy = split_date(s.get("closingDate"))
    phone_area, phone_num = split_phone(s.get("buyerPhone", ""))

    buyer = s.get("buyer1", "")
    if s.get("buyer2"):
        buyer += f" and {s['buyer2']}"

    try:
        price = float(s.get("price", 0) or 0)
        loan = float(s.get("loanAmount", 0) or 0)
        cash = price - loan if loan else price
    except Exception:
        price = loan = cash = 0

    financing_raw_main = str(s.get("financing", "")).strip().lower()
    financing_aliases_main = {
        "cash": "cash",
        "all cash": "cash",
        "no financing": "cash",
        "conventional loan": "conventional",
        "conv": "conventional",
        "fha loan": "fha",
        "fha insured": "fha",
        "va loan": "va",
        "va guaranteed": "va",
        "veterans": "va",
        "usda loan": "usda",
        "usda guaranteed": "usda",
    }
    normalized_financing_main = financing_aliases_main.get(financing_raw_main, financing_raw_main)
    s["financing"] = normalized_financing_main

    has_loan = normalized_financing_main in ["conventional", "fha", "va", "usda"]
    has_hoa  = s.get("hoa") in ["yes", "unknown"]
    has_sale = s.get("saleContingency") == "yes"
    has_bkup = s.get("backupOffer") == "yes"
    has_appraisal = has_loan and normalized_financing_main not in ["fha", "va"] and str(s.get("appraisalAddendum") or "none").strip().lower() in ["waiver", "partial", "additional"]
    has_non_realty = str(s.get("nonRealtyItems") or "no").strip().lower() in ["yes", "true", "1", "on"] and bool(str(s.get("nonRealtyDescription") or "").strip())

    title_payer = s.get("titlePayer", "seller")
    title_amend = s.get("titleAmendment", "i")
    survey      = s.get("survey", "sellerExisting")
    seller_disc = s.get("sellerDisclosure", "notReceived")
    as_is       = s.get("asIs", "yes")
    possession  = s.get("possession", "funding")

    pages_data = build_pages_data(
        s,
        addr_full,
        buyer,
        closing_md,
        closing_yy,
        phone_area,
        phone_num,
        has_loan,
        has_hoa,
        has_sale,
        has_bkup,
        has_appraisal,
        has_non_realty,
        price,
        loan,
        cash,
        title_payer,
        title_amend,
        survey,
        seller_disc,
        as_is,
        possession,
        lot,
        block
    )

    pages_data = add_debug_grid_to_pages(pages_data)
    main_bytes = stamp_pdf(MAIN_PDF, pages_data)

    merger = PdfWriter()
    merger.append(PdfReader(BytesIO(main_bytes)))

    if has_loan and os.path.exists(FINANCING_PDF):
        financing_raw = str(s.get("financing", "")).strip().lower()
        financing_aliases = {
            "conventional loan": "conventional",
            "conv": "conventional",
            "fha loan": "fha",
            "fha insured": "fha",
            "va loan": "va",
            "va guaranteed": "va",
            "veterans": "va",
            "usda loan": "usda",
            "usda guaranteed": "usda",
        }
        financing = financing_aliases.get(financing_raw, financing_raw)

        loan_years = first_present(s.get("loanYears"), s.get("loanTermYears"), "30")
        interest_cap = first_present(s.get("interestRateCap"), s.get("loanInterestCap"), "7")
        interest_first_years = first_present(
            s.get("interestFirstYears"),
            s.get("loanYears"),
            s.get("loanTermYears"),
            "30"
        )
        origination_cap = first_present(s.get("originationCap"), s.get("loanOriginationCap"), "1")

        buyer_approval_days = first_present(
            s.get("buyerApprovalDays"),
            s.get("financingApprovalDays"),
            "21"
        )

        fha_va_value = fmt_money(first_present(s.get("appraisedValue"), s.get("price"))) if financing in ["fha", "va"] else ""

        fin_pages = {
            0: [
                (205, 642, addr_full, 8),

                # A. Conventional financing - confirmed good in tests.
                (58,  558, ck(financing == "conventional"), "check_small"),
                (87, 545, ck(financing == "conventional"), "check_small"),
                (377, 544, fmt_money(s.get("loanAmount", "")) if financing == "conventional" else ""),
                (305, 534, loan_years if financing == "conventional" else ""),
                (525, 531, interest_cap if financing == "conventional" else ""),
                (240, 522, interest_first_years if financing == "conventional" else ""),
                (384, 511, origination_cap if financing == "conventional" else ""),

                # C. FHA insured financing. Frozen after QA.
                (58,  414, ck(financing == "fha"), "check_small"),
                (282, 417, first_present(s.get("fhaSection"), s.get("fhaProgram"), "203(b)") if financing == "fha" else "", 8),
                (101, 407, fmt_money(s.get("loanAmount", "")) if financing == "fha" else ""),
                (142, 394, loan_years if financing == "fha" else ""),
                (356, 394, interest_cap if financing == "fha" else ""),
                (111, 381, interest_first_years if financing == "fha" else ""),
                (229, 371, origination_cap if financing == "fha" else ""),

                # D. VA guaranteed financing. Frozen after QA.
                (58,  358, ck(financing == "va"), "check_small"),
                (466, 363, fmt_money(s.get("loanAmount", "")) if financing == "va" else ""),
                (490, 346, loan_years if financing == "va" else ""),
                (240, 335, interest_cap if financing == "va" else ""),
                (410, 335, interest_first_years if financing == "va" else ""),
                (118, 315, origination_cap if financing == "va" else ""),

                # E. USDA guaranteed financing.
                (58,  307, ck(financing == "usda"), "check_small"),
                (482, 307, fmt_money(s.get("loanAmount", "")) if financing == "usda" else ""),
                (492, 294, loan_years if financing == "usda" else ""),
                (272, 282, interest_cap if financing == "usda" else ""),
                (428, 282, interest_first_years if financing == "usda" else ""),
                (139, 264, origination_cap if financing == "usda" else ""),
            ],
            1: [
                (205, 729, addr_full, 8),

                # Page 13 §2A checkbox.
                (83, 695, ck(s.get("buyerApproval", "yes") != "no"), "check_small"),

                (382, 684, buyer_approval_days if s.get("buyerApproval", "yes") != "no" else ""),

                (90, 584, ck(s.get("buyerApproval") == "no"), "check_small"),

                (125, 410, fha_va_value),
            ],
        }

        fin_pages = add_debug_grid_to_pages(fin_pages)
        merger.append(PdfReader(BytesIO(stamp_pdf(FINANCING_PDF, fin_pages))))

    appraisal_pdf_path = APPRAISAL_PDF if os.path.exists(APPRAISAL_PDF) else APPRAISAL_PDF_ALT
    if has_appraisal and os.path.exists(appraisal_pdf_path):
        appraisal_choice = str(s.get("appraisalAddendum") or "none").strip().lower()
        appraisal_pages = {
            0: [
                # TREC 49-1 appraisal addendum: tightened from live QA.
                # Keep text slightly above the printed underline and centered in the blanks.
                (238, 656, addr_full, 7),
                (50, 548, ck(appraisal_choice == "waiver"), "check_small"),
                (50, 468, ck(appraisal_choice == "partial"), "check_small"),
                (250, 405, fmt_money(s.get("appraisalPartialValue", "")) if appraisal_choice == "partial" else "", 8),
                (50, 346, ck(appraisal_choice == "additional"), "check_small"),
                (82, 323, str(first_present(s.get("appraisalTerminateDays"), "7")) if appraisal_choice == "additional" else "", 8),
                (151, 288, fmt_money(s.get("appraisalTerminateValue", "")) if appraisal_choice == "additional" else "", 8),
            ],
        }
        appraisal_pages = add_debug_grid_to_pages(appraisal_pages)
        merger.append(PdfReader(BytesIO(stamp_pdf(appraisal_pdf_path, appraisal_pages))))

    non_realty_pdf_path = NON_REALTY_PDF if os.path.exists(NON_REALTY_PDF) else NON_REALTY_PDF_ALT
    if has_non_realty and os.path.exists(non_realty_pdf_path):
        non_realty_description = first_present(s.get("nonRealtyDescription"), s.get("nonRealtyItemsDescription"), s.get("personalPropertyDescription"))
        non_realty_pages = {
            0: [
                (230, 648, addr_full, 8),
                (214, 613, fmt_money(first_present(s.get("nonRealtyAmount"), s.get("nonRealtyAdditionalSum"), "10")), 8),
                *wrapped_entries(62, 548, non_realty_description, max_chars=88, line_gap=11, fs=7, max_lines=12),
            ],
        }
        non_realty_pages = add_debug_grid_to_pages(non_realty_pages)
        merger.append(PdfReader(BytesIO(stamp_pdf(non_realty_pdf_path, non_realty_pages))))

    if has_hoa and os.path.exists(HOA_PDF):
        hoa_info = s.get("hoaSubdivisionInfo") or "seller"
        hoa_title_cost = s.get("hoaTitleCost") or "seller"
        hoa_days = first_present(s.get("hoaDays"), "7")
        hoa_name = first_present(s.get("hoaName"), s.get("associationName"), s.get("poaName"))

        hoa_pages = {
            0: [
                (180, 662, addr_full, 8),
                (180, 632, hoa_name, 8),

                (47, 555, ck(hoa_info == "seller"), "check_small"),
                (110, 555, str(hoa_days) if hoa_info == "seller" else ""),

                (49, 499, ck(hoa_info == "buyer"), "check_small"),
                (110, 499, str(hoa_days) if hoa_info == "buyer" else ""),

                (49, 460, ck(hoa_info == "received"), "check_small"),
                (49, 424, ck(hoa_info == "notRequired"), "check_small"),

                (410, 310, fmt_money(first_present(s.get("hoaReserves"), "0"))),

                (238, 235, ck(hoa_title_cost == "buyer"), "check_small"),
                (275, 235, ck(hoa_title_cost == "seller"), "check_small"),
            ],
        }

        hoa_pages = add_debug_grid_to_pages(hoa_pages)
        merger.append(PdfReader(BytesIO(stamp_pdf(HOA_PDF, hoa_pages))))

    if has_sale and os.path.exists(SALE_PDF):
        sale_md, sale_yy = split_date(s.get("saleContingencyDate", ""))

        sale_pages = {
            0: [
                (245, 626, addr_full, 8),

                (83, 561, s.get("salePropertyAddr", ""), 8),

                (225, 550, sale_md),

                # Page 15 §A year: moved down and right.
                (400, 547, sale_yy),

                (204, 453, str(s.get("saleWaiverDays", "3"))),

                (535, 418, fmt_money(s.get("saleAdditionalEarnest", "")) if s.get("saleAdditionalEarnest") else ""),
            ],
        }

        sale_pages = add_debug_grid_to_pages(sale_pages)
        merger.append(PdfReader(BytesIO(stamp_pdf(SALE_PDF, sale_pages))))

    if has_bkup and os.path.exists(BACKUP_PDF):
        # Support both old bkup* keys and more readable backup* keys from frontend variants.
        bkup_first_date = first_present(
            s.get("bkupFirstContractDate"),
            s.get("backupFirstContractDate"),
            s.get("firstContractDate"),
            s.get("firstContractEffectiveDate"),
            ""
        )
        bkup_term_date = first_present(
            s.get("bkupTerminateDate"),
            s.get("backupTerminateDate"),
            s.get("backupTerminationDate"),
            s.get("backupContractTerminationDate"),
            ""
        )
        bkup_addl_earnest = first_present(s.get("bkupAdditionalEarnest"), s.get("backupAdditionalEarnest"), s.get("backupAddlEarnest"), "")
        bkup_addl_option = first_present(s.get("bkupAdditionalOption"), s.get("backupAdditionalOption"), s.get("backupAddlOption"), "")
        bkup_addl_days = first_present(s.get("bkupAdditionalDays"), s.get("backupAdditionalDays"), s.get("backupAddlDays"), "")

        bkup_first_md, bkup_first_yy = split_date(bkup_first_date)
        bkup_term_md,  bkup_term_yy  = split_date(bkup_term_date)

        bkup_pages = {
            0: [
                (245, 660, addr_full, 8),

                (345, 531, fmt_money(bkup_addl_earnest) if bkup_addl_earnest else ""),
                (101, 521, fmt_money(bkup_addl_option) if bkup_addl_option else ""),
                (298, 522, str(bkup_addl_days) if bkup_addl_days else ""),

                (215, 254, bkup_first_md),
                (345, 254, bkup_first_yy),

                (379, 216, bkup_term_md),
                (524, 216, bkup_term_yy),
            ],
            1: [
                (181, 745, addr_full, 8),
            ],
        }

        bkup_pages = add_debug_grid_to_pages(bkup_pages)
        merger.append(PdfReader(BytesIO(stamp_pdf(BACKUP_PDF, bkup_pages))))

    # Phase 1 uploaded docs: append agent-provided PDF disclosures after generated TREC forms/addenda.
    append_uploaded_disclosure_docs(merger, s)

    out = BytesIO()
    merger.write(out)
    return out.getvalue()



def get_uploaded_disclosure_docs_with_page_counts(offer):
    """
    Return uploaded PDF docs with safe page counts for appended-document SignWell placement.
    Does not persist or mutate required data beyond local counting.
    """
    docs = offer.get("uploadedDisclosureDocs") or offer.get("uploadedDocs") or []
    if not isinstance(docs, list):
        return []

    out = []
    max_docs = 5
    max_bytes = 15 * 1024 * 1024

    for idx, doc in enumerate(docs[:max_docs]):
        if not isinstance(doc, dict):
            continue
        name = str(doc.get("name") or f"uploaded_doc_{idx + 1}.pdf")
        b64 = doc.get("base64") or doc.get("file_base64") or doc.get("data") or ""
        if not b64:
            continue
        try:
            if isinstance(b64, str) and "," in b64 and b64.strip().lower().startswith("data:"):
                b64 = b64.split(",", 1)[1]
            raw = base64.b64decode(str(b64), validate=False)
            if not raw.startswith(b"%PDF") or len(raw) > max_bytes:
                continue
            reader = PdfReader(BytesIO(raw))
            page_count = max(1, len(reader.pages))
            copied = dict(doc)
            copied["name"] = name
            copied["page_count"] = page_count
            copied["pageCount"] = page_count
            out.append(copied)
        except Exception as e:
            print("UPLOAD DOC COUNT SKIP:", name, str(e))
            continue
    return out

def build_signwell_fields(offer, pdf_bytes):
    """
    Buyer-only SignWell field map.

    Scope:
    - Buyer 1 + optional Buyer 2 only.
    - No seller signature or seller initials fields.
    - No effective-date field.
    - No generic SignWell signature page.
    - Main contract initials on pages 1-8 only. Buyer 2 main initials shifted right; Buyer 2 signature/addenda coordinates adjusted from two-buyer QA. Buyer 1 addenda micro-nudges applied from v14 baseline.
    - Main contract signature/date on page 9.
    - Add buyer-side fields for included addenda.
    """
    try:
        page_count = len(PdfReader(BytesIO(pdf_bytes)).pages)
    except Exception:
        page_count = 10

    has_buyer2 = bool(first_present(offer.get("buyer2Email"), ""))
    financing = str(offer.get("financing") or "").strip().lower()
    has_financing_addendum = financing in {"conventional", "fha", "va", "usda"}
    has_hoa = str(offer.get("hoa") or "").strip().lower() in {"yes", "unknown"}
    has_sale = str(offer.get("saleContingency") or "").strip().lower() == "yes"
    has_backup = str(offer.get("backupOffer") or "").strip().lower() == "yes"
    has_appraisal = has_financing_addendum and financing not in {"fha", "va"} and str(offer.get("appraisalAddendum") or "none").strip().lower() in {"waiver", "partial", "additional"}
    has_non_realty = str(offer.get("nonRealtyItems") or "no").strip().lower() in {"yes", "true", "1", "on"} and bool(str(offer.get("nonRealtyDescription") or "").strip())

    main_contract_pages = list(range(1, min(page_count, 8) + 1))
    main_signature_page = 9 if page_count >= 9 else max(page_count, 1)

    # Track appended addendum page numbers in the same order fill_and_merge appends them.
    next_page = 12
    financing_page_1 = financing_signature_page = None
    appraisal_page = None
    non_realty_page = None
    hoa_page = None
    sale_page = None
    backup_page_1 = backup_signature_page = None

    if has_financing_addendum:
        financing_page_1 = next_page
        financing_signature_page = next_page + 1
        next_page += 2
    if has_appraisal:
        appraisal_page = next_page
        next_page += 1
    if has_non_realty:
        non_realty_page = next_page
        next_page += 1
    if has_hoa:
        hoa_page = next_page
        next_page += 1
    if has_sale:
        sale_page = next_page
        next_page += 1
    if has_backup:
        backup_page_1 = next_page
        backup_signature_page = next_page + 1
        next_page += 2

    fields_for_file = []

    def add_field(api_id, field_type, page, x, y, recipient_id="1", width=80, height=22, required=True, **extra):
        if not page or page < 1 or page > page_count:
            return
        field = {
            "api_id": api_id,
            "type": field_type,
            "page": page,
            "x": x,
            "y": y,
            "recipient_id": str(recipient_id),
            "required": required,
            "width": width,
            "height": height,
        }
        field.update(extra)
        fields_for_file.append(field)

    def add_sig_date_pair(prefix, page, sig_x, sig_y, date_x, date_y, recipient_id="1"):
        add_field(
            f"{prefix}_signature",
            "signature",
            page,
            sig_x,
            sig_y,
            recipient_id=recipient_id,
            width=145,
            height=20,
        )
        add_field(
            f"{prefix}_date",
            "date",
            page,
            date_x,
            date_y,
            recipient_id=recipient_id,
            width=66,
            height=16,
            date_format="MM/DD/YYYY",
            lock_sign_date=True,
        )

    # Main contract page 9 - already accepted in QA.
    add_sig_date_pair("buyer1_main_contract", main_signature_page, 115, 532, 286, 532, "1")
    if has_buyer2:
        add_sig_date_pair("buyer2_main_contract", main_signature_page, 115, 662, 286, 662, "2")

    # Main contract initials: pages 1-8 only. No page 9, 10, or 11 initials.
    for page in main_contract_pages:
        add_field(f"buyer1_initials_main_p{page}", "initials", page, 286, 1018, recipient_id="1", width=24, height=10)
        if has_buyer2:
            add_field(f"buyer2_initials_main_p{page}", "initials", page, 352, 1018, recipient_id="2", width=24, height=10)

    # Third Party Financing Addendum.
    if financing_page_1 and financing_signature_page:
        add_field("buyer1_initials_financing_p1", "initials", financing_page_1, 280, 1004, recipient_id="1", width=24, height=10)
        if has_buyer2:
            add_field("buyer2_initials_financing_p1", "initials", financing_page_1, 314, 1014, recipient_id="2", width=24, height=10)
        # User requested financing fields left/up vs prior bundle.
        add_sig_date_pair("buyer1_financing_addendum", financing_signature_page, 112, 808, 266, 808, "1")
        if has_buyer2:
            add_sig_date_pair("buyer2_financing_addendum", financing_signature_page, 112, 884, 266, 884, "2")

    # Appraisal Addendum - buyer signatures only. No seller fields.
    # Live QA: signature blocks needed to sit higher on the buyer lines and include buyer dates.
    if appraisal_page:
        add_sig_date_pair("buyer1_appraisal_addendum", appraisal_page, 85, 780, 260, 780, "1")
        if has_buyer2:
            add_sig_date_pair("buyer2_appraisal_addendum", appraisal_page, 85, 868, 260, 868, "2")

    # Non-Realty Items Addendum - buyer signatures only. No seller fields.
    # Live QA: both buyer SignWell fields were still too low on TREC 57-0; move them materially up onto the Buyer lines.
    if non_realty_page:
        add_sig_date_pair("buyer1_non_realty_items_addendum", non_realty_page, 76, 700, 246, 700, "1")
        if has_buyer2:
            add_sig_date_pair("buyer2_non_realty_items_addendum", non_realty_page, 76, 774, 246, 774, "2")

    # HOA/POA Addendum - buyer signatures only. No seller fields.
    if hoa_page:
        add_sig_date_pair("buyer1_hoa_addendum", hoa_page, 112, 827, 266, 827, "1")
        if has_buyer2:
            add_sig_date_pair("buyer2_hoa_addendum", hoa_page, 112, 914, 266, 914, "2")

    # Sale of Other Property Addendum - buyer signatures only. No seller fields.
    if sale_page:
        add_sig_date_pair("buyer1_sale_other_property_addendum", sale_page, 112, 682, 266, 682, "1")
        if has_buyer2:
            add_sig_date_pair("buyer2_sale_other_property_addendum", sale_page, 112, 780, 266, 780, "2")

    # Backup Contract Addendum - page 1 initial line, page 2 buyer signatures only.
    if backup_page_1:
        add_field("buyer1_initials_backup_p1", "initials", backup_page_1, 280, 1004, recipient_id="1", width=24, height=10)
        if has_buyer2:
            add_field("buyer2_initials_backup_p1", "initials", backup_page_1, 314, 1004, recipient_id="2", width=24, height=10)
    if backup_signature_page:
        # Backup signature lines sit higher than the other addenda. First pass based on screenshot.
        add_sig_date_pair("buyer1_backup_addendum", backup_signature_page, 112, 330, 266, 330, "1")
        if has_buyer2:
            add_sig_date_pair("buyer2_backup_addendum", backup_signature_page, 112, 420, 266, 420, "2")

    # Uploaded disclosure docs: manual buyer-side SignWell placement.
    # Frontend stores click coordinates as SignWell's 816x1056-style coordinate space.
    uploaded_docs = get_uploaded_disclosure_docs_with_page_counts(offer)
    uploaded_start_page = next_page
    uploaded_page_cursor = uploaded_start_page

    placement_type_map = {
        "buyer1_signature": {"recipient_id": "1", "field_type": "signature", "width": 145, "height": 20},
        "buyer1_date": {"recipient_id": "1", "field_type": "date", "width": 66, "height": 16, "date_format": "MM/DD/YYYY", "lock_sign_date": True},
        "buyer1_initials": {"recipient_id": "1", "field_type": "initials", "width": 24, "height": 10},
        "buyer2_signature": {"recipient_id": "2", "field_type": "signature", "width": 145, "height": 20},
        "buyer2_date": {"recipient_id": "2", "field_type": "date", "width": 66, "height": 16, "date_format": "MM/DD/YYYY", "lock_sign_date": True},
        "buyer2_initials": {"recipient_id": "2", "field_type": "initials", "width": 24, "height": 10},
    }

    for doc_idx, doc in enumerate(uploaded_docs):
        doc_page_count = int(doc.get("page_count") or doc.get("pageCount") or 1)
        placements = doc.get("signaturePlacements") or doc.get("placements") or []
        if isinstance(placements, list):
            for place_idx, placement in enumerate(placements):
                if not isinstance(placement, dict):
                    continue
                placement_type = str(placement.get("type") or placement.get("fieldType") or "").strip()
                spec = placement_type_map.get(placement_type)
                if not spec:
                    continue
                recipient_id = spec.get("recipient_id", "1")
                if recipient_id == "2" and not has_buyer2:
                    continue

                try:
                    page_in_doc = max(1, int(float(placement.get("page") or 1)))
                except Exception:
                    page_in_doc = 1
                if page_in_doc > doc_page_count:
                    page_in_doc = doc_page_count
                absolute_page = uploaded_page_cursor + page_in_doc - 1

                try:
                    x = float(placement.get("signwellX"))
                except Exception:
                    try:
                        x = float(placement.get("xRatio") or 0) * 816
                    except Exception:
                        x = 80
                try:
                    y = float(placement.get("signwellY"))
                except Exception:
                    try:
                        y = float(placement.get("yRatio") or 0) * 1056
                    except Exception:
                        y = 80

                extra = {}
                if spec.get("date_format"):
                    extra["date_format"] = spec["date_format"]
                if spec.get("lock_sign_date"):
                    extra["lock_sign_date"] = True

                safe_doc_name = str(doc.get("name") or f"uploaded_doc_{doc_idx + 1}")[:32]
                safe_doc_name = "".join(ch if ch.isalnum() else "_" for ch in safe_doc_name).strip("_") or f"uploaded_doc_{doc_idx + 1}"
                add_field(
                    f"uploaded_{doc_idx + 1}_{safe_doc_name}_p{page_in_doc}_{placement_type}_{place_idx + 1}",
                    spec.get("field_type"),
                    absolute_page,
                    x,
                    y,
                    recipient_id=recipient_id,
                    width=spec.get("width", 80),
                    height=spec.get("height", 22),
                    **extra
                )
        uploaded_page_cursor += doc_page_count

    fields = [fields_for_file]

    signwell_debug("SIGNWELL DEBUG field payload:", {
        "page_count": page_count,
        "main_signature_page": main_signature_page,
        "has_buyer2": has_buyer2,
        "has_financing_addendum": has_financing_addendum,
        "has_hoa": has_hoa,
        "has_appraisal": has_appraisal,
        "uploaded_doc_count": len(get_uploaded_disclosure_docs_with_page_counts(offer)),
        "has_non_realty": has_non_realty,
        "has_sale": has_sale,
        "has_backup": has_backup,
        "pages": {
            "financing_page_1": financing_page_1,
            "financing_signature_page": financing_signature_page,
            "appraisal_page": appraisal_page,
            "non_realty_page": non_realty_page,
            "hoa_page": hoa_page,
            "sale_page": sale_page,
            "backup_page_1": backup_page_1,
            "backup_signature_page": backup_signature_page,
        },
        "field_count": len(fields_for_file),
        "fields": fields
    }, limit=5000)

    return fields


# Production cutover: use the Release 18B TREC 20-19 packet and SignWell maps.
# The legacy functions above remain in this file only as an immediate rollback reference.
fill_and_merge = fill_and_merge_20_19
build_signwell_fields = build_signwell_fields_20_19



def create_signwell_signature_request(offer, pdf_bytes, *, record=None, user_id=None, disclosure_packet=None, describe_only=False):
    """
    SignWell request for HomeOfferFlow.

    Uses the reviewed packet map, concurrent invitations, and a saved offer
    checkpoint. Delivery uncertainty preserves the same provider document.
    """
    signwell_debug("SIGNWELL DEBUG env:", {
        "enabled": SIGNWELL_ENABLED,
        "test_mode": SIGNWELL_TEST_MODE,
        "api_key_present": bool(SIGNWELL_API_KEY)
    })

    if not describe_only and not SIGNWELL_ENABLED:
        return {"enabled": False, "skipped": "SIGNWELL_ENABLED is false"}

    if not describe_only and not SIGNWELL_API_KEY:
        return {"enabled": True, "ok": False, "error": "Missing SIGNWELL_API_KEY"}

    buyer_email = first_present(offer.get("buyerEmail"), offer.get("email"), "")
    buyer_name = first_present(offer.get("buyer1"), offer.get("buyerName"), "Buyer")
    addr = first_present(offer.get("address"), "HomeOfferFlow Offer")

    if not buyer_email:
        return {"enabled": True, "ok": False, "error": "Missing buyer email for SignWell"}
    if not _is_valid_signwell_email(buyer_email):
        return {"enabled": True, "ok": False, "error": "Invalid buyer email for SignWell"}

    recipients = [{"id": "1", "name": buyer_name, "email": buyer_email}]

    buyer2_email = first_present(offer.get("buyer2Email"), "")
    buyer2_name = first_present(offer.get("buyer2"), "Buyer 2")
    if buyer2_email:
        if not _is_valid_signwell_email(buyer2_email):
            return {"enabled": True, "ok": False, "error": "Invalid second buyer email for SignWell"}
        recipients.append({"id": "2", "name": buyer2_name, "email": buyer2_email})

    # A TREC 15-7 Seller's Temporary Residential Lease is fully executed only
    # when the current Seller signs as Tenant.  The recipient/field positions
    # were verified in the completed four-party staging packet before this
    # production path was enabled.
    seller_lease_parties = seller_temporary_lease_execution_parties(offer)
    paragraph4_parties = paragraph4_execution_parties(offer)
    hydrostatic_parties = hydrostatic_execution_parties(offer)
    mineral_parties = mineral_execution_parties(offer)
    environmental_parties = environmental_execution_parties(offer)
    assumption_parties = assumption_execution_parties(offer)
    seller_financing_parties = seller_financing_execution_parties(offer)
    if seller_lease_parties and paragraph4_parties:
        temporary_identity = [(party["name"].casefold(), party["email"].casefold()) for party in seller_lease_parties]
        paragraph4_identity = [(party["name"].casefold(), party["email"].casefold()) for party in paragraph4_parties]
        if temporary_identity != paragraph4_identity:
            return {
                "enabled": True,
                "ok": False,
                "error": "Use the same Seller names and emails for every Seller-signed lease in this packet.",
            }
    seller_parties = paragraph4_parties or seller_lease_parties or hydrostatic_parties or mineral_parties or environmental_parties or assumption_parties or seller_financing_parties
    if seller_parties:
        if any(not _is_valid_signwell_email(party["email"]) for party in seller_parties):
            return {"enabled": True, "ok": False, "error": "Invalid seller email for SignWell"}
        recipients.extend([
            {"id": party["id"], "name": party["name"], "email": party["email"]}
            for party in seller_parties
        ])
    if disclosure_packet is not None:
        from lib.purchase_disclosure_packet import merge_recipients
        try:
            recipients = merge_recipients(recipients, disclosure_packet)
        except ValueError as error:
            return {'enabled': True, 'ok': False, 'error': str(error)}

    if describe_only:
        return {'ok': True, 'recipients': recipients, 'applySigningOrder': False}

    filename_safe_addr = re.sub(r"[^A-Za-z0-9_\-]+", "_", str(addr)).strip("_") or "Offer"
    filename = f"HomeOfferFlow_Offer_{filename_safe_addr}.pdf"
    file_payload = [{"name": filename, "file_base64": base64.b64encode(pdf_bytes).decode()}]

    fields = disclosure_packet.fields if disclosure_packet is not None else build_signwell_fields(offer, pdf_bytes)

    # SignWell recipient-facing branding:
    # - Keep the signing request branded as HomeOfferFlow.
    # - Make it clear which agent prepared/sent the packet and how the buyer can contact them.
    #
    # Note: SignWell may still append "via SignWell" depending on the plan/account branding.
    # The custom requester name prevents the request from appearing as the individual API account
    # user where SignWell supports this field.
    agent_name = first_present(
        offer.get("agentName"),
        offer.get("agent_name"),
        offer.get("preparedByName"),
        "Your agent"
    )
    agent_email = first_present(
        offer.get("agentEmail"),
        offer.get("agent_email"),
        offer.get("preparedByEmail"),
        ""
    )
    agent_phone = first_present(
        offer.get("agentPhone"),
        offer.get("agent_phone"),
        offer.get("preparedByPhone"),
        ""
    )

    agent_contact_parts = []
    if agent_email:
        agent_contact_parts.append(str(agent_email))
    if agent_phone:
        agent_contact_parts.append(str(agent_phone))

    if agent_contact_parts:
        contact_sentence = f"Questions? Contact {agent_name} at " + " or ".join(agent_contact_parts) + "."
    else:
        contact_sentence = f"Questions? Contact {agent_name}."

    paragraph4_forms = paragraph4_lease_kinds(offer)
    if seller_financing_parties:
        signing_scope_message = (
            "Please review and sign your assigned fields. This packet includes the Seller Financing Addendum "
            "with the selected note, payment, insurance, and escrow terms. Buyers and Sellers sign that addendum; "
            "other signatures follow the documents included in the packet. The addendum does not create the "
            "promissory note or deed of trust. All named signers receive invitations together and can sign independently.\n\n"
        )
    elif assumption_parties:
        signing_scope_message = (
            "Please review and sign your assigned fields. This packet includes the Loan Assumption Addendum "
            "with the selected loan balances and agreed terms. Buyers and Sellers sign that addendum; "
            "other signatures follow the documents included in the packet. "
            "This request does not obtain lender consent or release the Seller from loan liability. "
            "All named signers receive invitations together and can sign independently.\n\n"
        )
    elif environmental_parties:
        signing_scope_message = (
            "Please review and sign your assigned fields. This packet includes the environmental-assessment addendum "
            "with the selected review rights. The Buyer and Seller sign that addendum; "
            "other signatures follow the documents included in the packet. "
            "All named signers receive invitations together and can sign independently.\n\n"
        )
    elif mineral_parties:
        signing_scope_message = (
            "Please review and sign your assigned fields. This packet includes a mineral-reservation addendum. "
            "The Buyer and Seller sign that addendum; other signatures follow the documents included in the packet. "
            "All named signers receive invitations together and can sign independently.\n\n"
        )
    elif hydrostatic_parties:
        signing_scope_message = (
            "Please review and sign your assigned fields. This packet includes hydrostatic-testing authorization. "
            "The Buyer and Seller sign that addendum; other signatures follow the documents included in the packet. "
            "All named signers receive invitations together and can sign independently.\n\n"
        )
    elif paragraph4_forms and seller_lease_parties:
        signing_scope_message = (
            "Please carefully review and sign your assigned fields. This packet includes existing-property lease addenda "
            "and a Seller's Temporary Residential Lease. All named signers receive invitations together and can sign independently.\n\n"
        )
    elif paragraph4_forms:
        signing_scope_message = (
            "Please carefully review and sign your assigned fields. This packet includes existing-property lease addenda. "
            "All named signers receive invitations together and can sign independently.\n\n"
        )
    else:
        signing_scope_message = (
        "Please carefully review and sign your assigned fields. This packet includes a Seller's Temporary Residential Lease: "
        "the Buyer signs as Landlord and the Seller signs as Tenant. Both receive invitations together and can sign independently.\n\n"
        if seller_lease_parties else
        "Please carefully review and sign the buyer-side offer documents. "
        "Seller signatures, seller initials, counteroffers, amendments, and seller-side changes are handled separately by the seller or listing side.\n\n"
        )

    if disclosure_packet is not None and disclosure_packet.plan is not None:
        signing_scope_message = (
            "Please review and sign your assigned fields. This package includes the seller's reviewed disclosure. "
            "The Seller signs the disclosure; the Buyer acknowledges receipt. Other signatures follow the included documents. "
            "All named signers receive invitations together and can sign independently.\n\n"
        )
    elif disclosure_packet is not None and disclosure_packet.pending:
        signing_scope_message += "Seller's disclosure is not included and will be completed separately.\n\n"

    brokerage_name = first_present(
        offer.get("brokerageName"),
        offer.get("brokerage_name"),
        offer.get("agentBrokerage"),
        ""
    )
    prepared_by_line = (
        f"Your Texas offer packet has been prepared by {agent_name} with {brokerage_name} through HomeOfferFlow.\n\n"
        if brokerage_name else
        "Your Texas offer packet has been prepared through HomeOfferFlow.\n\n"
    )

    if str(offer.get("userType") or offer.get("role") or "homebuyer").lower() in ["agent", "investor"] and (agent_email or agent_phone):
        signwell_message = (
            prepared_by_line +
            signing_scope_message +
            f"Questions about the offer terms? Contact {agent_name} at " + " or ".join(agent_contact_parts) + ".\n\n" +
            "HomeOfferFlow does not automatically submit offers to a seller, listing broker, or MLS.\n\n"
            "Terms of Service: https://www.homeofferflow.com/terms.html\n"
            "Privacy Policy: https://www.homeofferflow.com/privacy.html\n"
            "Disclaimer: https://www.homeofferflow.com/disclaimer.html\n\n"
            "Important: HomeOfferFlow is a form-completion software tool. It is not a law firm, does not provide legal advice, "
            "and does not represent any party in the transaction. If you need legal, brokerage, financing, inspection, or negotiation advice, "
            "consult an appropriately licensed professional before signing."
        )
    else:
        signwell_message = (
            prepared_by_line +
            signing_scope_message +
            "HomeOfferFlow does not automatically submit offers to a seller, listing broker, or MLS.\n\n"
            "Questions or technical issues? Email: support@homeofferflow.com\n\n"
            "Terms of Service: https://www.homeofferflow.com/terms.html\n"
            "Privacy Policy: https://www.homeofferflow.com/privacy.html\n"
            "Disclaimer: https://www.homeofferflow.com/disclaimer.html\n\n"
            "Important: HomeOfferFlow is a form-completion software tool. It is not a law firm, does not provide legal advice, "
            "and does not represent any party in the transaction. If you need legal, brokerage, financing, inspection, or negotiation advice, "
            "consult an appropriately licensed professional before signing."
        )

    payload = {
        "test_mode": SIGNWELL_TEST_MODE,
        "draft": True,
        "reminders": True,
        "apply_signing_order": False,
        "embedded_signing": False,
        "with_signature_page": False,
        "custom_requester_name": (
            f"{str(brokerage_name)[:180]} via HomeOfferFlow"
            if brokerage_name else "HomeOfferFlow"
        ),
        "name": f"HomeOfferFlow Offer — {addr}",
        "subject": f"HomeOfferFlow Offer — {addr}",
        "message": signwell_message,
        "recipients": recipients,
        "files": file_payload,
        "fields": fields,
        "metadata": {
            "source": "HomeOfferFlow",
            "brokerage_name": str(brokerage_name)[:250],
            "prepared_by_agent_name": str(agent_name)[:250],
            "prepared_by_agent_email": str(agent_email)[:250],
            "prepared_by_agent_phone": str(agent_phone)[:80],
            "property_address": str(addr)[:450],
            "buyer_count": str(1 + (1 if buyer2_email else 0)),
            "seller_temporary_lease_tenant_count": str(len(seller_lease_parties)),
            "paragraph4_seller_count": str(len(paragraph4_parties)),
            "paragraph4_forms": ",".join(paragraph4_forms),
            **({"hydrostatic_form": "TREC-48-1"} if hydrostatic_parties else {}),
            **({"mineral_reservation_form": "TXR-1905"} if mineral_parties else {}),
            **({"environmental_form": "TXR-1917"} if environmental_parties else {}),
            **({"assumption_form": "TXR-1919"} if assumption_parties else {}),
            **({"seller_financing_form": "TXR-1914"} if seller_financing_parties else {}),
            "test_mode": str(SIGNWELL_TEST_MODE).lower(),
            "debug_payload": (
                "bundle_v19_seller_financing_multisigner" if seller_financing_parties else
                "bundle_v18_assumption_multisigner" if assumption_parties else
                "bundle_v17_environmental_multisigner" if environmental_parties else
                "bundle_v16_mineral_multisigner" if mineral_parties else
                "bundle_v15_hydrostatic_multisigner"
                if hydrostatic_parties else
                "bundle_v14_paragraph4_multisigner"
                if paragraph4_forms else
                "bundle_v13_seller_temporary_lease_multisigner"
                if seller_lease_parties else "bundle_v12_buyer_only_all_addenda"
            )
        }
    }

    if disclosure_packet is not None and disclosure_packet.plan is not None:
        payload['metadata'].update(seller_disclosure_form='TREC-55-1',
            seller_disclosure_review_revision=disclosure_packet.plan.binding['revision'],
            debug_payload='bundle_v20_purchase_disclosure')

    try:
        disclosure_options = {'disclosure_binding': disclosure_packet.plan.binding} if disclosure_packet is not None and disclosure_packet.plan is not None else {}
        delivered = deliver_offer_document(
            record, payload, offer, user_id=user_id, supabase_url=SUPABASE_URL,
            supabase_key=SUPABASE_SERVICE_ROLE_KEY, signwell_key=SIGNWELL_API_KEY, **disclosure_options,
        )
        data = delivered["document"]
        return {
            "enabled": True, "ok": True,
            "mode": ("bundle_v20_purchase_disclosure" if disclosure_packet is not None and disclosure_packet.plan is not None else
                     "bundle_v19_seller_financing_multisigner" if seller_financing_parties else
                     "bundle_v18_assumption_multisigner" if assumption_parties else
                     "bundle_v17_environmental_multisigner" if environmental_parties else
                     "bundle_v16_mineral_multisigner" if mineral_parties else
                     "bundle_v15_hydrostatic_multisigner" if hydrostatic_parties else
                     "bundle_v14_paragraph4_multisigner" if paragraph4_forms else
                     "bundle_v13_seller_temporary_lease_multisigner" if seller_lease_parties
                     else "bundle_v12_buyer_only_all_addenda"),
            "test_mode": SIGNWELL_TEST_MODE, "field_count": len(fields[0]) if fields else 0,
            "document_id": delivered["document_id"], "response": data,
            "message": delivered["message"], "recovered": delivered["recovered"],
            "delivery_state": delivered["state"],
        }
    except signwell_delivery.DeliveryPending as error:
        return {"enabled": True, "ok": False, "deliveryUnconfirmed": True, "error": str(error)}
    except (signwell_delivery.DeliveryUnsent, signwell_delivery.DeliveryMismatch) as error:
        return {"enabled": True, "ok": False, "error": str(error)}
    except Exception:
        # A transport failure does not prove no invitation exists.
        return {"enabled": True, "ok": False, "deliveryUnconfirmed": True,
                "error": "Delivery could not be confirmed. Check the saved offer's signature status before retrying."}


def money_number(v):
    if v in [None, ""]:
        return None
    try:
        return float(str(v).replace(",", "").replace("$", "").strip())
    except Exception:
        return None


def extract_signwell_document_id(signwell_info):
    if not isinstance(signwell_info, dict):
        return ""
    return (
        signwell_info.get("document_id")
        or signwell_info.get("response", {}).get("id")
        or signwell_info.get("response", {}).get("document_id")
        or ""
    )


def save_generated_offer_to_supabase(offer, customer_email="", signwell_info=None, subscription_user_id=None,
                                    *, insert_id=None, expected_record=None, packet_ready=True):
    """
    Persist every paid/generated packet to hof_offers, including self-serve homebuyer checkouts.

    Agent/investor dashboard drafts may already be saved by the frontend. A verified subscribed
    generation updates that exact draft (or creates an owned record if the draft save failed), while
    checkout-generated homebuyer packets remain visible in Supabase/admin.
    Callers must confirm persistence before allowing SignWell sending.
    """
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        print("SUPABASE SAVE SKIPPED: missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY")
        return None

    try:
        trusted_user_id = str(subscription_user_id or "").strip()
        existing_offer_id = str(offer.get("_hofOfferId") or "").strip()
        persisted_offer_data = dict(offer or {})
        # This value comes from the authenticated request path only. Do not store the
        # internal trust marker in customer-visible offer data.
        persisted_offer_data.pop("_subscription_user_id", None)
        persisted_offer_data.pop("_paragraph4_source_pdf_bytes", None)

        role = first_present(offer.get("userType"), offer.get("role"), "homebuyer")
        if role not in ["homebuyer", "agent", "investor"]:
            role = "homebuyer"

        buyer_first = first_present(offer.get("buyer1First"), offer.get("firstName"), "")
        buyer_last = first_present(offer.get("buyer1Last"), offer.get("lastName"), "")
        buyer_name = first_present(
            offer.get("buyer1"),
            offer.get("buyerName"),
            f"{buyer_first} {buyer_last}".strip(),
            "Buyer"
        )
        buyer_email = first_present(offer.get("buyerEmail"), offer.get("email"), customer_email, "")
        property_address = first_present(offer.get("address"), offer.get("propAddress"), "Untitled offer")
        offer_price = money_number(first_present(offer.get("price"), offer.get("offerPrice")))

        signwell_document_id = extract_signwell_document_id(signwell_info)
        signwell_status = ""
        if isinstance(signwell_info, dict):
            signwell_status = first_present(
                signwell_info.get("response", {}).get("status"),
                signwell_info.get("status"),
                "sent" if signwell_info.get("ok") else "failed" if signwell_info.get("enabled") else ""
            )

        status = ("Awaiting Signature" if signwell_info and signwell_info.get("ok") else "Generated") if packet_ready else "Draft"

        payload = {
            "role": role,
            "property_address": property_address,
            "property_city": first_present(offer.get("city"), offer.get("propCity"), "") or None,
            "property_state": first_present(offer.get("state"), offer.get("propState"), "TX") or None,
            "property_zip": first_present(offer.get("zip"), offer.get("propZip"), "") or None,
            "property_county": first_present(offer.get("county"), offer.get("propCounty"), "") or None,
            "buyer_name": buyer_name,
            "buyer_email": buyer_email or None,
            "buyer_phone": first_present(offer.get("buyerPhone"), offer.get("phone"), "") or None,
            "buyer2_name": first_present(offer.get("buyer2"), offer.get("buyer2Name"), "") or None,
            "buyer2_email": first_present(offer.get("buyer2Email"), "") or None,
            "seller_name": first_present(offer.get("seller"), offer.get("seller1"), offer.get("sellerName"), "") or None,
            "agent_name": first_present(offer.get("agentName"), offer.get("agent_name"), "") or None,
            "agent_email": first_present(offer.get("agentEmail"), offer.get("agent_email"), "") or None,
            "agent_phone": first_present(offer.get("agentPhone"), offer.get("agent_phone"), "") or None,
            "agent_license": first_present(offer.get("agentLicense"), "") or None,
            "agent_brokerage": first_present(offer.get("agentBrokerage"), "") or None,
            "agent_broker_license": first_present(offer.get("agentBrokerLicense"), "") or None,
            "offer_price": offer_price,
            "financing_type": first_present(offer.get("financing"), offer.get("financingType"), "") or None,
            "loan_amount": money_number(offer.get("loanAmount")),
            "down_payment": money_number(offer.get("downPayment")),
            "earnest_money": money_number(first_present(offer.get("earnest"), offer.get("earnestMoney"))),
            "option_fee": money_number(offer.get("optionFee")),
            "option_days": int(float(str(offer.get("optionDays")))) if str(offer.get("optionDays", "")).strip().replace(".", "", 1).isdigit() else None,
            "closing_date": first_present(offer.get("closingDate"), "") or None,
            "title_company": first_present(offer.get("titleCompany"), "") or None,
            "escrow_agent": first_present(offer.get("escrowAgent"), "") or None,
            "signwell_document_id": signwell_document_id or None,
            "signwell_status": signwell_status or None,
            "generated_at": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat().replace("+00:00", "Z"),
            "status": status,
            "offer_data": {
                **persisted_offer_data,
                "checkout_customer_email": customer_email,
                "signwell": signwell_info or {},
                "backend_saved": True,
            },
            "last_updated": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat().replace("+00:00", "Z"),
        }

        if not packet_ready:
            payload.pop("generated_at", None)
        # Remove None values only for columns that are optional; keep important status/role fields.
        payload = {k: v for k, v in payload.items() if v is not None}
        if trusted_user_id:
            payload["user_id"] = trusted_user_id
        if insert_id:
            payload["id"] = insert_id

        headers = {
            "apikey": SUPABASE_SERVICE_ROLE_KEY,
            "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        }

        if trusted_user_id and existing_offer_id and not insert_id:
            filters = {"id": f"eq.{existing_offer_id}", "user_id": f"eq.{trusted_user_id}"}
            if expected_record is not None:
                filters.update(signwell_document_id="is.null",
                               status="eq." + str(expected_record["status"]),
                               last_updated="eq." + str(expected_record["last_updated"]) if expected_record.get("last_updated") else "is.null")
            r = httpx.patch(
                f"{SUPABASE_URL}/rest/v1/hof_offers",
                params=filters,
                headers=headers,
                json=payload,
                timeout=20,
            )
            print("SUPABASE hof_offers UPDATE STATUS:", r.status_code)
        else:
            r = httpx.post(
                f"{SUPABASE_URL}/rest/v1/hof_offers",
                headers=headers,
                json=payload,
                timeout=20,
            )
            print("SUPABASE hof_offers INSERT STATUS:", r.status_code)
        if r.status_code not in [200, 201]:
            return None
        try:
            data = r.json()
            if isinstance(data, list) and data:
                offer_id = data[0].get("id")
                if offer_id:
                    offer["_hofOfferId"] = offer_id
                return offer_id
        except Exception:
            return None
    except Exception as e:
        print("SUPABASE SAVE EXCEPTION:", str(e))
        return None

def send_resend_payload(payload, *, delivery_identity=None, purpose=None):
    def send(body, key=None):
        headers = {"Authorization": f"Bearer {RESEND_API_KEY}", "Content-Type": "application/json"}
        if key:
            headers["Idempotency-Key"] = key
        response = httpx.post("https://api.resend.com/emails", headers=headers, json=body, timeout=30)
        if response.status_code not in {200, 201, 202}:
            # Do not expose recipient data or provider response bodies.
            raise EmailDeliveryPending(f"Email service did not confirm acceptance ({response.status_code}).")
        return response.json() if key else None

    if delivery_identity is None:
        # Existing non-checkout showing notifications remain a separate flow.
        return send(payload)
    store = EmailDeliveryStore(supabase_url=SUPABASE_URL, service_key=SUPABASE_SERVICE_ROLE_KEY)
    return deliver_email_once(key=delivery_key(purpose, delivery_identity), payload=payload,
                              reserve=store.reserve, begin_attempt=store.begin_attempt,
                              accept=store.accept, send=send)


def send_email(to_email, buyer_name, addr, pdf_bytes, signwell_info=None, *, delivery_identity):
    if not delivery_identity:
        raise EmailDeliveryPending("A verified email delivery identity is required.")
    filename = f"HomeOfferFlow_Offer_{addr.replace(' ','_').replace(',','')}.pdf"

    payload = {
        "from": FROM_EMAIL,
        "to": [to_email],
        "bcc": [SUPPORT_EMAIL],
        "subject": f"Your HomeOfferFlow Offer — {addr}",
        "html": f"""
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
          <h2 style="color:#1a2f4a;">Your Offer is Ready, {buyer_name}!</h2>
          <p>Your filled TREC offer for <strong>{addr}</strong> is attached.</p>
          {"<p><strong>Signature request:</strong> Your SignWell signing invitation is available by email.</p>" if signwell_info and signwell_info.get("ok") and signwell_info.get("delivery_state", "sent") == "sent" else ""}
          <h3>Next Steps:</h3>
          <ol>
            <li>Review the attached PDF carefully</li>
            <li>Sign and send to the listing agent</li>
            <li>Deliver earnest money within 3 days of acceptance</li>
            <li>Schedule your inspection immediately — don't wait</li>
          </ol>
          <p style="background:#fff3cd;padding:1rem;border-radius:8px;font-size:0.85rem;">
            ⚠️ <strong>Not legal advice.</strong> Consider having a licensed Texas agent or attorney review before submitting.
          </p>
        </div>
        """,
        "attachments": [{
            "filename": filename,
            "content": base64.b64encode(pdf_bytes).decode(),
            "content_type": "application/pdf"
        }]
    }

    return send_resend_payload(payload, delivery_identity=delivery_identity, purpose="buyer-packet")

def send_basic_email(to_email, subject, html_body, *, delivery_identity=None, purpose=None):
    if not to_email:
        raise Exception("Missing recipient email")

    if isinstance(to_email, str):
        recipients = [e.strip() for e in to_email.split(",") if e.strip()]
    else:
        recipients = list(to_email)

    if not recipients:
        raise Exception("Missing recipient email")

    payload = {
        "from": FROM_EMAIL,
        "to": recipients,
        "subject": subject,
        "html": html_body
    }

    return send_resend_payload(payload, delivery_identity=delivery_identity, purpose=purpose)


def send_admin_order_email(offer, customer_email="", signwell_info=None, *, delivery_identity):
    """
    Sends an internal admin alert after a paid offer packet is generated.
    This is separate from the buyer PDF email.
    """
    if not delivery_identity:
        raise EmailDeliveryPending("A verified email delivery identity is required.")
    if not ADMIN_ORDER_EMAIL:
        print("ADMIN ORDER EMAIL SKIPPED: ADMIN_ORDER_EMAIL is blank")
        return

    buyer_name = first_present(offer.get("buyer1"), offer.get("buyerName"), "Buyer")
    buyer2_name = first_present(offer.get("buyer2"), offer.get("buyer2Name"), "")
    buyer_email = first_present(offer.get("buyerEmail"), customer_email, "")
    buyer2_email = first_present(offer.get("buyer2Email"), "")
    addr = first_present(offer.get("address"), offer.get("propAddress"), "Property")
    city = first_present(offer.get("city"), offer.get("propertyCity"), "")
    county = first_present(offer.get("county"), offer.get("propertyCounty"), "")
    price = fmt_money(first_present(offer.get("price"), offer.get("offerPrice"), ""))
    plan = first_present(offer.get("_plan"), offer.get("selectedPlan"), offer.get("plan"), "")
    financing = first_present(offer.get("financing"), offer.get("financingType"), "")
    closing_date = first_present(offer.get("closingDate"), "")
    earnest = fmt_money(first_present(offer.get("earnest"), offer.get("earnestMoney"), ""))
    option_fee = fmt_money(first_present(offer.get("optionFee"), ""))
    option_days = first_present(offer.get("optionDays"), "")

    signwell_status = "Not enabled / not sent"
    signwell_doc_id = ""
    if signwell_info:
        signwell_status = (signwell_info.get("delivery_state") or "Sent") if signwell_info.get("ok") else (
            "Delivery unconfirmed" if signwell_info.get("deliveryUnconfirmed") else "Not sent")
        signwell_doc_id = (
            signwell_info.get("document_id")
            or signwell_info.get("response", {}).get("id", "")
            or ""
        )

    html = f"""
      <div style="font-family:Arial,sans-serif;max-width:760px;margin:0 auto;">
        <h2 style="color:#1a2f4a;">New HomeOfferFlow Order</h2>
        <p>A paid offer packet was generated.</p>

        <h3>Buyer</h3>
        <table style="border-collapse:collapse;width:100%;margin-top:0.5rem;">
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>Buyer 1</strong></td><td style="padding:8px;border:1px solid #ddd;">{buyer_name}</td></tr>
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>Buyer 1 Email</strong></td><td style="padding:8px;border:1px solid #ddd;">{buyer_email}</td></tr>
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>Buyer 2</strong></td><td style="padding:8px;border:1px solid #ddd;">{buyer2_name or "—"}</td></tr>
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>Buyer 2 Email</strong></td><td style="padding:8px;border:1px solid #ddd;">{buyer2_email or "—"}</td></tr>
        </table>

        <h3>Offer</h3>
        <table style="border-collapse:collapse;width:100%;margin-top:0.5rem;">
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>Property</strong></td><td style="padding:8px;border:1px solid #ddd;">{addr}</td></tr>
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>City / County</strong></td><td style="padding:8px;border:1px solid #ddd;">{city or "—"} / {county or "—"}</td></tr>
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>Offer Price</strong></td><td style="padding:8px;border:1px solid #ddd;">${price or "—"}</td></tr>
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>Plan</strong></td><td style="padding:8px;border:1px solid #ddd;">{plan or "self"}</td></tr>
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>Financing</strong></td><td style="padding:8px;border:1px solid #ddd;">{financing or "—"}</td></tr>
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>Closing Date</strong></td><td style="padding:8px;border:1px solid #ddd;">{closing_date or "—"}</td></tr>
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>Earnest / Option</strong></td><td style="padding:8px;border:1px solid #ddd;">${earnest or "—"} / ${option_fee or "—"} for {option_days or "—"} days</td></tr>
        </table>

        <h3>SignWell</h3>
        <table style="border-collapse:collapse;width:100%;margin-top:0.5rem;">
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>Status</strong></td><td style="padding:8px;border:1px solid #ddd;">{signwell_status}</td></tr>
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>Document ID</strong></td><td style="padding:8px;border:1px solid #ddd;">{signwell_doc_id or "—"}</td></tr>
        </table>

        <p style="margin-top:1rem;background:#fff3cd;padding:1rem;border-radius:8px;font-size:0.9rem;">
          Internal alert only. Buyer-facing PDF email was sent separately.
        </p>
      </div>
    """

    return send_basic_email(ADMIN_ORDER_EMAIL, f"New HomeOfferFlow Order — {addr}", html,
                            delivery_identity=delivery_identity, purpose="order-admin")


def send_showing_request_emails(showing, customer_email):
    buyer_email = showing.get("buyerEmail") or customer_email
    buyer_name = first_present(
        showing.get("buyerName"),
        showing.get("buyer1"),
        showing.get("name"),
        "Showing Buyer"
    )
    addr = showing.get("showingAddress", "Property address not provided")
    date = showing.get("showingDate", "Date not provided")
    time = showing.get("showingTime", "Time not provided")
    phone = showing.get("showingPhone", "Phone not provided")

    # Optional fields if we add them later to the showing form.
    buyer_note = showing.get("showingNotes", "")
    buyer_status = showing.get("buyerStatus", "Unrepresented buyer / neutral showing request")

    fb_post = f"""🚨 Showing Request — OnDemand Realty Agents

A HomeOfferFlow buyer paid for a neutral showing request.

🏡 Property:
{addr}

📅 Preferred showing time:
{date} at {time}

👤 Buyer:
{buyer_name}
📧 {buyer_email}
📱 {phone}

Notes:
{buyer_note or "No notes provided."}

Important:
This is a neutral showing request. Buyer remains unrepresented unless a separate buyer representation agreement is signed.

Please comment or message me if you are available to help coordinate/show this property."""

    fb_post_html = fb_post.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\n", "<br>")

    admin_html = f"""
      <div style="font-family:Arial,sans-serif;max-width:700px;margin:0 auto;">
        <h2 style="color:#1a2f4a;">New $50 Showing Request</h2>
        <p>A showing booking payment was completed through HomeOfferFlow.</p>

        <h3>Buyer Info</h3>
        <table style="border-collapse:collapse;width:100%;margin-top:0.5rem;">
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>Name</strong></td><td style="padding:8px;border:1px solid #ddd;">{buyer_name}</td></tr>
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>Email</strong></td><td style="padding:8px;border:1px solid #ddd;">{buyer_email}</td></tr>
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>Phone</strong></td><td style="padding:8px;border:1px solid #ddd;">{phone}</td></tr>
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>Status</strong></td><td style="padding:8px;border:1px solid #ddd;">{buyer_status}</td></tr>
        </table>

        <h3>Property / Showing Info</h3>
        <table style="border-collapse:collapse;width:100%;margin-top:0.5rem;">
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>Property</strong></td><td style="padding:8px;border:1px solid #ddd;">{addr}</td></tr>
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>Preferred Date</strong></td><td style="padding:8px;border:1px solid #ddd;">{date}</td></tr>
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>Preferred Time</strong></td><td style="padding:8px;border:1px solid #ddd;">{time}</td></tr>
          <tr><td style="padding:8px;border:1px solid #ddd;"><strong>Buyer Notes</strong></td><td style="padding:8px;border:1px solid #ddd;">{buyer_note or "No notes provided."}</td></tr>
        </table>

        <h3>Copy/Paste Facebook Group Post</h3>
        <div style="background:#f6f8fa;border:1px solid #d0d7de;border-radius:8px;padding:1rem;line-height:1.5;font-size:14px;">
          {fb_post_html}
        </div>

        <p style="margin-top:1rem;"><strong>Next step:</strong> post the Facebook copy into the OnDemand Realty agent group or contact an available agent directly.</p>
      </div>
    """

    customer_html = f"""
      <div style="font-family:Arial,sans-serif;max-width:650px;margin:0 auto;">
        <h2 style="color:#1a2f4a;">Showing Request Received</h2>
        <p>Thanks — your $50 showing request has been received.</p>
        <p><strong>Property:</strong> {addr}<br>
        <strong>Preferred Date:</strong> {date}<br>
        <strong>Preferred Time:</strong> {time}<br>
        <strong>Phone:</strong> {phone}</p>
        <p>An OnDemand Realty agent will follow up to coordinate the showing.</p>
        <p style="background:#fff3cd;padding:1rem;border-radius:8px;font-size:0.85rem;">
          You remain unrepresented unless you separately sign a representation agreement.
        </p>
      </div>
    """

    send_basic_email(SHOWING_NOTIFY_EMAIL, f"New Showing Request — {addr}", admin_html)

    if buyer_email:
        send_basic_email(buyer_email, "HomeOfferFlow Showing Request Received", customer_html)


_EXPECTED_VERSION_UNSET = object()


def prepare_offer_signing_record(offer, customer_email, *, user_id=None, checkout_session_id=None, packet_ready=True, persist_draft=False, expected_version=_EXPECTED_VERSION_UNSET):
    """Resolve a stable server-authorized row before any signature invitation."""
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        raise RuntimeError("Your offer could not be saved for signing. Please try again shortly.")
    if user_id:
        requested_id = str(offer.get("_hofOfferId") or "")
        identity = requested_id or str(uuid.uuid5(uuid.NAMESPACE_URL,
            "homeofferflow:owned:" + user_id + ":" + packet_answers_hash(offer)))
    else:
        # Only the already-verified Stripe event may supply this namespace.
        if not str(checkout_session_id or '').startswith('cs_'):
            raise ValueError("The paid checkout could not be identified for signature delivery.")
        identity = str(uuid.uuid5(uuid.NAMESPACE_URL, "homeofferflow:checkout:" + checkout_session_id))
    identity = str(uuid.UUID(identity))
    headers = {"apikey": SUPABASE_SERVICE_ROLE_KEY, "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}"}
    params = {"id": "eq." + identity, "user_id": "eq." + user_id if user_id else "is.null",
              "select": "id,user_id,status,signwell_document_id,signwell_status,offer_data,last_updated", "limit": "1"}

    def read():
        response = httpx.get(f"{SUPABASE_URL}/rest/v1/hof_offers", params=params, headers=headers, timeout=20)
        if response.status_code != 200:
            raise RuntimeError("Your saved offer could not be loaded. Please try again shortly.")
        rows = response.json()
        return rows[0] if isinstance(rows, list) and rows else None

    record = read()
    if expected_version is not _EXPECTED_VERSION_UNSET and (
            not record or record.get('last_updated') != expected_version):
        from lib.owned_packet_input import OwnedPacketConflict
        raise OwnedPacketConflict('This draft changed. Reopen its latest version before preparing the packet.')
    offer["_hofOfferId"] = identity
    if record and record.get("signwell_document_id"):
        return record
    if record and str(record.get("status") or '').lower() not in {'draft', 'generating', 'generated', 'generation failed'}:
        raise ValueError("This offer needs a signature status check before it can be sent again.")
    if record and not packet_ready and (not persist_draft or str(record.get('status') or '').lower() != 'draft'):
        return record  # Reserving a retry must never downgrade saved status.
    # Guest checkout replay uses its existing saved answers; never overwrite
    # a server-owned checkout record based on browser-supplied record IDs.
    if not record or user_id:
        saved_id = save_generated_offer_to_supabase(
            offer, customer_email, subscription_user_id=user_id,
            insert_id=None if record else identity, expected_record=record,
            packet_ready=packet_ready,
        )
        if not saved_id:
            if record:
                raise signwell_delivery.DeliveryPending("Your offer changed while it was being saved. Refresh its status before retrying.")
            record = read()  # An insert conflict may be the same checkout replay.
            if not record:
                raise RuntimeError("Your offer could not be saved. No signature invitation was requested.")
        else:
            record = read()
    if not record:
        raise RuntimeError("Your saved offer could not be confirmed. No signature invitation was requested.")
    return record


def render_subscribed_packet(offer, user_id, customer_email="", *, expected_version=_EXPECTED_VERSION_UNSET):
    """Use the same server-owned allowance for browser generation and downloads."""
    record = prepare_offer_signing_record(offer, customer_email, user_id=user_id, packet_ready=False,
        **({} if expected_version is _EXPECTED_VERSION_UNSET else {'expected_version': expected_version}))
    if not record.get('id') or record.get('user_id') != user_id:
        raise PacketGenerationPending('Your saved offer could not be verified for this account.')
    if record.get('signwell_document_id') and packet_answers_hash(record.get('offer_data') or {}) != packet_answers_hash(offer):
        raise PacketGenerationPending('This packet is already prepared for signing. Open My Offers to check it before making a revised packet.')
    result = render_packet_with_usage(
        user_id=user_id, offer_id=record['id'], answers_hash=packet_answers_hash(offer),
        render=lambda: fill_and_merge(offer),
        store=PacketGenerationStore(supabase_url=SUPABASE_URL, service_key=SUPABASE_SERVICE_ROLE_KEY),
    )
    # Only the completed reservation may mark a draft as generated. A failed
    # status save leaves its usage receipt intact for a no-charge retry.
    try:
        record = prepare_offer_signing_record(offer, customer_email, user_id=user_id,
            **({} if expected_version is _EXPECTED_VERSION_UNSET else {'expected_version': record.get('last_updated')}))
    except Exception as error:
        from lib.owned_packet_input import OwnedPacketConflict
        if isinstance(error, OwnedPacketConflict):
            raise
        raise PacketGenerationPending('Your packet was prepared, but its saved status needs a check. Open My Offers before trying again.') from error
    return result['pdf_bytes'], record, result['usage']


def render_subscribed_purchase_disclosure(offer, user_id, customer_email='', *, expected_version=_EXPECTED_VERSION_UNSET):
    """Use existing owned persistence/allowance, with a server-only disclosure plan."""
    from lib.purchase_disclosure_store import PurchaseDisclosureStore
    from lib.purchase_disclosure_execution import DisclosureNotReady
    from lib.purchase_disclosure_packet import RECIPE_KEY, compose_purchase_disclosure
    # A browser may select an ID/version, but never supply a trusted inclusion recipe.
    offer.pop(RECIPE_KEY, None)
    offer.pop(signwell_delivery.JOURNAL_KEY, None)
    record = prepare_offer_signing_record(offer, customer_email, user_id=user_id, packet_ready=False, persist_draft=True,
        **({} if expected_version is _EXPECTED_VERSION_UNSET else {'expected_version': expected_version}))
    if record.get('id') is None or record.get('user_id') != user_id:
        raise PacketGenerationPending('Your saved offer could not be confirmed.')
    if record.get('signwell_document_id'):
        raise PacketGenerationPending('This offer already has a signing request. Open My Offers to check or retry that same request.')
    original = record.get('offer_data') or {}
    without_recipe = lambda data: {key: value for key,value in data.items() if key != RECIPE_KEY}
    if str(record.get('status') or '').lower() != 'draft' and packet_answers_hash(without_recipe(original)) != packet_answers_hash(offer):
        raise PacketGenerationPending('This packet is already prepared. Save changes as a new draft before generating another.')
    plan = None
    try:
        if any(doc.get('type') == 'seller_disclosure' for doc in offer.get('uploadedDisclosureDocs') or [] if isinstance(doc, dict)):
            raise DisclosureNotReady('A disclosure is already attached separately.')
        candidate = PurchaseDisclosureStore(supabase_url=SUPABASE_URL, service_key=SUPABASE_SERVICE_ROLE_KEY).prepare(
            user_id=user_id, offer_id=record['id'], draft_id=offer.get('purchaseSellerDisclosureId'))
        if (offer.get('purchaseSellerDisclosureRevision') != candidate.binding['revision']
                or offer.get('purchaseSellerDisclosureFingerprint') != candidate.content_fingerprint):
            raise DisclosureNotReady('The disclosure preview changed. Complete it separately when ready.')
        plan = candidate
    except (DisclosureNotReady, PermissionError, ValueError, RuntimeError, httpx.HTTPError):
        # Never silently present a missing/stale optional disclosure as included.
        # The response and signing invitation explicitly identify it as pending.
        pass
    recipe = {'version': 1, 'included': plan is not None}
    if plan is not None:
        recipe['binding'] = plan.binding
    if original.get(RECIPE_KEY) and original[RECIPE_KEY] != recipe:
        raise PacketGenerationPending('The prepared package has changed. Save it as a new draft to keep the original request unchanged.')
    offer[RECIPE_KEY] = recipe
    prepared = None
    def render():
        nonlocal prepared
        prefix = fill_and_merge(offer)
        prepared = compose_purchase_disclosure(prefix, build_signwell_fields(offer, prefix), plan, pending=plan is None)
        return prepared.pdf
    result = render_packet_with_usage(user_id=user_id, offer_id=record['id'], answers_hash=packet_answers_hash(offer),
        render=render, store=PacketGenerationStore(supabase_url=SUPABASE_URL, service_key=SUPABASE_SERVICE_ROLE_KEY))
    try:
        record = prepare_offer_signing_record(offer, customer_email, user_id=user_id,
            **({} if expected_version is _EXPECTED_VERSION_UNSET else {'expected_version': record.get('last_updated')}))
    except Exception as error:
        from lib.owned_packet_input import OwnedPacketConflict
        if isinstance(error, OwnedPacketConflict):
            raise
        raise PacketGenerationPending('Your packet was prepared, but its saved status needs a check. Open My Offers before trying again.') from error
    return result['pdf_bytes'], record, result['usage'], prepared


def reconstruct_purchase_disclosure_packet(record, offer, user_id):
    """Retry only the inclusion decision already recorded by the server."""
    from lib.purchase_disclosure_store import PurchaseDisclosureStore
    from lib.purchase_disclosure_packet import RECIPE_KEY, compose_purchase_disclosure
    recipe = (record.get('offer_data') or {}).get(RECIPE_KEY)
    if not isinstance(recipe, dict) or recipe.get('version') != 1:
        raise ValueError('Check the saved package before retrying its signing request.')
    plan = None
    if recipe.get('included') is True:
        plan = PurchaseDisclosureStore(supabase_url=SUPABASE_URL, service_key=SUPABASE_SERVICE_ROLE_KEY).prepare(
            user_id=user_id, offer_id=record['id'], draft_id=offer.get('purchaseSellerDisclosureId'),
            for_retry=bool(record.get('signwell_document_id')))
        if recipe.get('binding') != plan.binding:
            raise ValueError('The reviewed disclosure no longer matches the saved package.')
    prefix = fill_and_merge(offer)
    return compose_purchase_disclosure(prefix, build_signwell_fields(offer, prefix), plan, pending=plan is None)


class PacketEmailPending(EmailDeliveryPending):
    """The packet/signing step finished, but document email is not confirmed."""

    def __init__(self, *, record, signwell, needs_review=False, usage=None, pending_documents=()):
        super().__init__('Your packet is ready, but email delivery is not confirmed.')
        self.result = {
            'status': 'delivery_pending', 'code': 'document_email_unconfirmed',
            'packetGenerated': True, 'offerId': record.get('id'),
            'message': str(self), 'signwell': signwell,
            'documentEmail': {'status': 'unconfirmed', 'needsReview': needs_review},
            'usage': usage,
            'pendingDocuments': list(pending_documents),
        }


def handle_checkout(event, subscription_user_id=None):
    session = event.get("data", {}).get("object", {})

    customer_email = (
        session.get("customer_email")
        or session.get("customer_details", {}).get("email", "")
    )

    metadata = session.get("metadata", {}) or {}
    plan = metadata.get("plan", "")

    if "offer_payload_id" in metadata or "offer_payload_sha256" in metadata:
        if subscription_user_id:
            raise ValueError('Saved checkout packets require a verified payment event.')
        offer = load_checkout_payload(session, supabase_url=SUPABASE_URL, service_key=SUPABASE_SERVICE_ROLE_KEY)
    elif "offer_data" in metadata:
        offer = json.loads(metadata["offer_data"])
    else:
        parts = int(metadata.get("offer_parts", 0) or 0)
        combined = "".join(metadata.get(f"offer_{i}", "") for i in range(parts))

        if not combined:
            raise Exception(f"No offer data found. Metadata keys: {list(metadata.keys())}")

        offer = json.loads(combined)

    # Showing booking checkout: send notifications only, do not generate a TREC PDF.
    if plan == "showing-booking" or offer.get("type") == "showing_booking":
        if subscription_user_id:
            raise ValueError('Showing requests require a verified showing checkout.')
        if not offer.get("buyerEmail") and customer_email:
            offer["buyerEmail"] = customer_email

        send_showing_request_emails(offer, customer_email)

        return {
            "status": "ok",
            "message": "Showing request emailed"
        }

    if not offer.get("buyerEmail") and customer_email:
        offer["buyerEmail"] = customer_email

    offer.pop('purchaseDisclosurePacket', None)

    hydrate_paragraph4_sources(offer)
    validate_supported_offer(offer)
    usage = None
    disclosure_packet = None
    if subscription_user_id:
        if offer.get('purchaseSellerDisclosureId'):
            pdf_bytes, record, usage, disclosure_packet = render_subscribed_purchase_disclosure(offer, subscription_user_id, customer_email)
        else:
            pdf_bytes, record, usage = render_subscribed_packet(offer, subscription_user_id, customer_email)
    else:
        pdf_bytes = fill_and_merge(offer)
        record = prepare_offer_signing_record(offer, customer_email, checkout_session_id=session.get("id"))
    if subscription_user_id:
        if not record.get("id") or record.get("user_id") != subscription_user_id:
            raise EmailDeliveryPending("Your saved offer could not be verified for email delivery.")
        # Intentional revisions to an owned offer may receive a new document
        # email, but replaying the same reviewed answers must not send again.
        reviewed_answers = {key: value for key, value in stable_delivery_answers(offer, record).items()
                            if not key.startswith('_') or key in {'_signing_source_hashes', '_signing_render_revisions'}}
        email_identity = "owned:" + subscription_user_id + ":" + str(record["id"]) + ":" + payload_fingerprint(reviewed_answers)
    else:
        checkout_id = str(session.get("id") or "")
        if not checkout_id.startswith("cs_") or len(checkout_id) <= 3:
            raise EmailDeliveryPending("The paid checkout could not be identified for email delivery.")
        email_identity = "checkout:" + checkout_id
    disclosure_options = {'disclosure_packet': disclosure_packet} if disclosure_packet is not None else {}
    signwell_info = create_signwell_signature_request(offer, pdf_bytes, record=record, user_id=subscription_user_id, **disclosure_options)

    try:
        document_email = send_email(
            offer.get("buyerEmail") or customer_email,
            offer.get("buyer1", "Buyer"),
            offer.get("address", "Property"),
            pdf_bytes,
            signwell_info if signwell_info.get("enabled") else None,
            delivery_identity=email_identity,
        )
    except EmailDeliveryPending as error:
        raise PacketEmailPending(record=record, signwell=signwell_info,
                                 needs_review=isinstance(error, EmailDeliveryNeedsReview), usage=usage,
                                 pending_documents=disclosure_packet.pending if disclosure_packet is not None else ()) from error

    # Internal admin alert. Do not let admin-email failure block buyer delivery.
    try:
        admin_email = send_admin_order_email(
            offer,
            customer_email,
            signwell_info if signwell_info.get("enabled") else None,
            delivery_identity=email_identity,
        )
    except Exception as admin_email_error:
        admin_email = {"status": "unconfirmed"}
        print("ADMIN ORDER EMAIL FAILED:", str(admin_email_error))

    return {
        "status": "ok",
        "packetGenerated": True,
        "offerId": record.get('id'),
        "usage": usage,
        "message": "PDF created. Document email accepted for delivery.",
        "documentEmail": document_email,
        "adminEmail": admin_email,
        "signwell": signwell_info,
        "pendingDocuments": list(disclosure_packet.pending) if disclosure_packet is not None else []
    }


def retry_unsent_offer_signature(offer_id, user_id, *, expected_version=_EXPECTED_VERSION_UNSET, expected_fingerprint=None):
    """Create a buyer-side SignWell request for an already generated owned offer.

    This never repeats checkout fulfillment, emails another PDF, or consumes
    another packet entitlement. Tracked requests reuse their existing document.
    """
    try:
        offer_uuid = str(__import__("uuid").UUID(str(offer_id or "")))
    except (TypeError, ValueError, AttributeError):
        raise ValueError("Choose a valid offer to retry signing.")
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        raise RuntimeError("Signing is temporarily unavailable.")
    headers = {"apikey": SUPABASE_SERVICE_ROLE_KEY, "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}"}
    response = httpx.get(
        f"{SUPABASE_URL}/rest/v1/hof_offers",
        params={"id": f"eq.{offer_uuid}", "user_id": f"eq.{user_id}", "select": "id,user_id,status,signwell_document_id,offer_data,last_updated,deleted_at,generated_at", "deleted_at": "is.null", "limit": "1"},
        headers=headers, timeout=20,
    )
    rows = response.json() if response.status_code == 200 else []
    if not rows:
        raise PermissionError("That offer is unavailable.")
    record = rows[0]
    if record.get('id') != offer_uuid or record.get('user_id') != user_id or record.get('deleted_at'):
        raise PermissionError('That offer is unavailable.')
    if expected_version is not _EXPECTED_VERSION_UNSET:
        from lib.owned_packet_input import OwnedPacketConflict
        from lib.packet_review_identity import packet_review_identity
        if (record.get('last_updated') != expected_version or not isinstance(expected_fingerprint, str)
                or not re.fullmatch('[0-9a-f]{64}', expected_fingerprint)
                or packet_review_identity(record.get('offer_data') or {}) != expected_fingerprint):
            raise OwnedPacketConflict('The packet changed. Reopen its PDF and recipient details before sending.')
    journal = (record.get("offer_data") or {}).get(signwell_delivery.JOURNAL_KEY)
    if record.get("signwell_document_id") and not isinstance(journal, dict):
        raise ValueError("This offer already has a signature request. Refresh its status instead.")
    if not record.get("signwell_document_id") and str(record.get("status") or "").lower() not in {"generated", "generation failed"}:
        raise ValueError("Only a generated offer without a signature request can be retried.")
    offer = copy.deepcopy(record.get("offer_data") or {})
    offer.pop("signwell", None)
    offer.pop("backend_saved", None)
    hydrate_paragraph4_sources(offer)
    validate_supported_offer(offer)
    if isinstance(offer.get('purchaseDisclosurePacket'), dict):
        prepared = reconstruct_purchase_disclosure_packet(record, offer, user_id)
        pdf = prepared.pdf
        if expected_version is not _EXPECTED_VERSION_UNSET and packet_review_identity(offer) != expected_fingerprint:
            raise OwnedPacketConflict('The document version changed. Review the packet before sending.')
        signing = create_signwell_signature_request(offer, pdf, record=record, user_id=user_id, disclosure_packet=prepared)
    else:
        pdf = fill_and_merge(offer)
        if expected_version is not _EXPECTED_VERSION_UNSET and packet_review_identity(offer) != expected_fingerprint:
            raise OwnedPacketConflict('The document version changed. Review the packet before sending.')
        signing = create_signwell_signature_request(offer, pdf, record=record, user_id=user_id)
    return {"offerId": record["id"], "ok": bool(signing.get("ok")), "signwell": signing,
            "documentId": extract_signwell_document_id(signing),
            "message": signing.get("message"), "error": signing.get("error"),
            "deliveryUnconfirmed": bool(signing.get("deliveryUnconfirmed"))}


def describe_owned_offer_packet(payload, user_id):
    from lib.owned_packet_input import OwnedPacketConflict
    from lib.owned_packet_store import OwnedPacketStore
    from lib.packet_review_identity import packet_review_identity
    if (set(payload) - {'action', 'offerId', 'expectedLastUpdated'} or 'expectedLastUpdated' not in payload):
        raise ValueError('Choose a prepared packet and its version.')
    try:
        identity = str(uuid.UUID(str(payload.get('offerId'))))
    except (ValueError, TypeError, AttributeError):
        raise ValueError('Choose a prepared packet.') from None
    record = OwnedPacketStore(url=SUPABASE_URL, key=SUPABASE_SERVICE_ROLE_KEY).offer(identity, user_id)
    if not record or record.get('id') != identity or record.get('user_id') != user_id or record.get('deleted_at'):
        raise PermissionError('That offer is unavailable.')
    version = payload['expectedLastUpdated']
    if version is not None and (not isinstance(version, str) or not version or len(version) > 128):
        raise ValueError('The saved packet version is required.')
    if record.get('last_updated') != version:
        raise OwnedPacketConflict('This packet changed. Reopen its latest saved version.')
    answers = record.get('offer_data')
    if (not isinstance(answers, dict) or not answers or
            str(record.get('status') or '').lower() in {'draft', 'generating'} or
            str(record.get('status') or '').lower() == 'generation failed' and not record.get('generated_at')):
        raise ValueError('Prepare the packet before reviewing its signing recipients.')
    offer = copy.deepcopy(answers); offer.pop('signwell', None); offer.pop('backend_saved', None)
    prepared = None
    if isinstance(offer.get('purchaseDisclosurePacket'), dict):
        hydrate_paragraph4_sources(offer)
        prepared = reconstruct_purchase_disclosure_packet(record, offer, user_id)
    plan = create_signwell_signature_request(offer, b'', record=record, user_id=user_id,
        disclosure_packet=prepared, describe_only=True)
    if plan.get('ok') is not True:
        raise ValueError('Check the saved signing recipients before sending.')
    pending = list(prepared.pending) if prepared is not None else []
    return {'offerId': identity, 'last_updated': version,
        'packetFingerprint': packet_review_identity(answers), 'recipients': plan['recipients'],
        'applySigningOrder': False, 'pendingDocuments': ['seller_disclosure'] if pending else [],
        'readyForDelivery': not record.get('signwell_document_id') and signwell_delivery.JOURNAL_KEY not in answers
            and str(record.get('status') or '').lower() == 'generated'}


def print_owned_offer(offer_id, user_id, *, expected_version=_EXPECTED_VERSION_UNSET, expected_fingerprint=None):
    from lib.offer_printing import unsigned_offer_copy

    def load(identity, owner):
        if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
            raise RuntimeError('Offer documents are temporarily unavailable.')
        response = httpx.get(f'{SUPABASE_URL}/rest/v1/hof_offers',
            params={'id': 'eq.' + identity, 'user_id': 'eq.' + owner,
                    'select': 'id,user_id,status,signwell_document_id,last_updated,offer_data', 'limit': '1'},
            headers={'apikey': SUPABASE_SERVICE_ROLE_KEY,
                     'Authorization': 'Bearer ' + SUPABASE_SERVICE_ROLE_KEY}, timeout=20)
        if response.status_code != 200:
            raise RuntimeError('The saved offer could not be loaded.')
        rows = response.json()
        record = rows[0] if isinstance(rows, list) and len(rows) == 1 else None
        if expected_version is not _EXPECTED_VERSION_UNSET and record:
            from lib.owned_packet_input import OwnedPacketConflict
            from lib.packet_review_identity import packet_review_identity
            if (record.get('last_updated') != expected_version or not isinstance(expected_fingerprint, str)
                    or not re.fullmatch('[0-9a-f]{64}', expected_fingerprint)
                    or packet_review_identity(record.get('offer_data') or {}) != expected_fingerprint):
                raise OwnedPacketConflict('This packet changed. Reopen its latest PDF before continuing.')
        return record

    def render(answers, record):
        hydrate_paragraph4_sources(answers)
        validate_supported_offer(answers)
        if isinstance(answers.get('purchaseDisclosurePacket'), dict):
            return reconstruct_purchase_disclosure_packet(record, answers, user_id).pdf
        return fill_and_merge(answers)

    return unsigned_offer_copy(offer_id, user_id, load=load, render=render)


def prepare_owned_offer_packet(payload, user_id, *, signed_disclosure_loader=None):
    from lib.owned_packet_input import owned_packet_input
    from lib.owned_packet_store import OwnedPacketStore
    store = OwnedPacketStore(url=SUPABASE_URL, key=SUPABASE_SERVICE_ROLE_KEY)
    offer, version = owned_packet_input(payload, user_id, load=store.offer, load_iabs=store.iabs, load_signed=signed_disclosure_loader)
    validate_supported_offer(offer)
    hydrate_paragraph4_sources(offer)
    if offer.get('purchaseSellerDisclosureId'):
        pdf, record, usage, disclosure = render_subscribed_purchase_disclosure(offer, user_id, expected_version=version)
        pending = list(disclosure.pending)
    else:
        pdf, record, usage = render_subscribed_packet(offer, user_id, expected_version=version)
        pending = []
    if (record.get('id') != offer['_hofOfferId'] or record.get('user_id') != user_id
            or not isinstance(record.get('last_updated'), str) or not record['last_updated']
            or usage.get('status') != 'recorded' or not isinstance(pdf, bytes) or not pdf.startswith(b'%PDF-')):
        raise PacketGenerationPending('The saved packet could not be confirmed. Refresh your offers before retrying.')
    return pdf, record, usage, pending


class handler(BaseHTTPRequestHandler):

    def _verified_user(self):
        auth_header = self.headers.get("Authorization", "")
        if not auth_header.lower().startswith("bearer "):
            return None
        token = auth_header.split(" ", 1)[1].strip()
        if not token or not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
            return None
        response = httpx.get(
            f"{SUPABASE_URL}/auth/v1/user",
            headers={"apikey": SUPABASE_SERVICE_ROLE_KEY, "Authorization": f"Bearer {token}"},
            timeout=12,
        )
        if response.status_code != 200:
            return None
        user = response.json()
        return str(user.get("id") or "") or None

    def do_GET(self):
        # This unauthenticated endpoint is a deployment health check, not an
        # operations inventory. Keep its response limited to aggregate release
        # readiness so it cannot disclose filesystem layout, bundled asset
        # names, or whether credentials are present.
        self._json(200, {
            "status": "ok",
            "trec_main_form": "20-19 production",
            "release": "18B-controlled-launch",
            "packet_runtime_ready": all((
                os.path.exists(MAIN_PDF),
                os.path.exists(FINANCING_PDF),
                os.path.exists(HOA_PDF),
                os.path.exists(SALE_PDF),
                os.path.exists(BACKUP_PDF),
                os.path.exists(APPRAISAL_PDF),
                os.path.exists(NON_REALTY_PDF),
            )),
            "unsupported_paths_rejected": True,
            "signwell_enabled": SIGNWELL_ENABLED,
            "signwell_test_mode": SIGNWELL_TEST_MODE,
        })

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", 0))
            body = self.rfile.read(length)

            payload = json.loads(body.decode("utf-8") or "{}")

            if isinstance(payload, dict) and payload.get('action') == 'checkout_packet_preflight':
                if not verify_checkout_preflight_signature(body,
                        self.headers.get('x-homeofferflow-preflight-signature', ''),
                        INTERNAL_CHECKOUT_FORWARD_SECRET):
                    self._json(401, {'error': 'Invalid packet verification signature'})
                    return
                if len(body) > 4 * 1024 * 1024:
                    self._json(413, {'error': 'Packet is too large'})
                    return
                try:
                    result = preflight_checkout_packet(payload.get('offerData'))
                except (UnsupportedOfferPathError, CurrencyInputError) as error:
                    self._json(422, {'error': str(error), 'code': 'checkout_answers_invalid'})
                    return
                except Exception:
                    # Never expose provider errors, storage paths or answers.
                    self._json(503, {'error': 'Document verification is temporarily unavailable'})
                    return
                self._json(200, result)
                return

            if isinstance(payload, dict) and payload.get('action') == 'prepare_offer_packet':
                from lib.owned_packet_input import OwnedPacketConflict
                from lib.packet_review_identity import packet_review_identity
                if len(body) > 4 * 1024 * 1024:
                    self._json(413, {'error': 'The packet request is too large.', 'code': 'packet_too_large'})
                    return
                user_id = self._verified_user()
                if not user_id:
                    self._json(401, {'error': 'Sign in again before preparing the packet.'})
                    return
                try:
                    signed_options = {}
                    if payload.get('expectedSignedDisclosure') is not None:
                        from lib.native_signed_disclosure import load_signed_disclosure
                        authorization = self.headers.get('Authorization', '')
                        signed_options['signed_disclosure_loader'] = lambda selection, offer: load_signed_disclosure(selection, offer, authorization)
                    pdf, record, usage, pending = prepare_owned_offer_packet(payload, user_id, **signed_options)
                except PermissionError:
                    self._json(404, {'error': 'That offer is unavailable.', 'code': 'offer_unavailable'})
                    return
                except OwnedPacketConflict as error:
                    self._json(409, {'error': str(error), 'code': 'offer_draft_conflict'})
                    return
                except (ValueError, UnsupportedOfferPathError, CurrencyInputError):
                    self._json(422, {'error': 'Review the saved answers and attached PDFs before preparing.', 'code': 'packet_answers_invalid'})
                    return
                self.send_response(200)
                for key, value in {
                    'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="HomeOfferFlow-packet-review.pdf"',
                    'Content-Length': str(len(pdf)), 'Cache-Control': 'private, no-store',
                    'X-HomeOfferFlow-Offer-Id': record['id'],
                    'X-HomeOfferFlow-Offer-Version': str(record.get('last_updated') or ''),
                    'X-HomeOfferFlow-Packet-Usage': usage['status'],
                    'X-HomeOfferFlow-Packet-Fingerprint': packet_review_identity(record.get('offer_data') or {}),
                    'X-HomeOfferFlow-Pending-Documents': 'seller_disclosure' if pending else '',
                }.items():
                    self.send_header(key, value)
                self.end_headers()
                self.wfile.write(pdf)
                return

            if isinstance(payload, dict) and payload.get('action') == 'describe_prepared_offer':
                from lib.owned_packet_input import OwnedPacketConflict
                user_id = self._verified_user()
                if not user_id:
                    self._json(401, {'error': 'Sign in again before reviewing this packet.'})
                    return
                try:
                    result = describe_owned_offer_packet(payload, user_id)
                except PermissionError:
                    self._json(404, {'error': 'That offer is unavailable.', 'code': 'offer_unavailable'})
                    return
                except OwnedPacketConflict as error:
                    self._json(409, {'error': str(error), 'code': 'offer_draft_conflict'})
                    return
                except Exception:
                    self._json(409, {'error': 'The packet details could not be verified. Refresh its documents.', 'code': 'packet_review_unavailable'})
                    return
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Cache-Control', 'private, no-store')
                self.end_headers()
                self.wfile.write(json.dumps(result).encode())
                return

            if isinstance(payload, dict) and payload.get('action') == 'print_offer_pdf':
                from lib.owned_packet_input import OwnedPacketConflict
                user_id = self._verified_user()
                if not user_id:
                    self._json(401, {'error': 'Sign in again before opening your offer PDF.'})
                    return
                try:
                    guard = ({'expected_version': payload['expectedLastUpdated'], 'expected_fingerprint': payload.get('packetFingerprint')} if 'expectedLastUpdated' in payload else {})
                    pdf = print_owned_offer(payload.get('offerId'), user_id, **guard)
                except PermissionError:
                    self._json(404, {'error': 'That offer is unavailable.'})
                    return
                except OwnedPacketConflict as error:
                    self._json(409, {'error': str(error), 'code': 'offer_draft_conflict'})
                    return
                except ValueError as error:
                    self._json(409, {'error': str(error)})
                    return
                except Exception:
                    self._json(503, {'error': 'The offer PDF is temporarily unavailable. Please try again.'})
                    return
                self.send_response(200)
                self.send_header('Content-Type', 'application/pdf')
                self.send_header('Content-Disposition', 'attachment; filename="HomeOfferFlow-unsigned-offer.pdf"')
                self.send_header('Cache-Control', 'private, no-store')
                self.send_header('Content-Length', str(len(pdf)))
                if 'expectedLastUpdated' in payload:
                    self.send_header('X-HomeOfferFlow-Offer-Id', str(payload.get('offerId')))
                    self.send_header('X-HomeOfferFlow-Offer-Version', str(payload['expectedLastUpdated']) if payload['expectedLastUpdated'] is not None else 'null')
                    self.send_header('X-HomeOfferFlow-Packet-Fingerprint', str(payload.get('packetFingerprint')))
                self.end_headers()
                self.wfile.write(pdf)
                return

            # Stripe webhook path: paid checkout sends a checkout.session.completed event.
            if isinstance(payload, dict) and payload.get("type") == "checkout.session.completed":
                stripe_sig = self.headers.get("stripe-signature", "")
                internal_sig = self.headers.get("x-homeofferflow-checkout-signature", "")
                metadata = ((payload.get("data") or {}).get("object") or {}).get("metadata") or {}
                is_subscription_generation = str(metadata.get("subscription_generation") or "").lower() == "true"
                subscription_user_id = None
                if stripe_sig:
                    if not verify_stripe_signature(body, stripe_sig, STRIPE_WHSEC):
                        self._json(401, {"error": "Invalid Stripe signature"})
                        return
                elif internal_sig:
                    if not verify_internal_checkout_forward_signature(
                        body, internal_sig, INTERNAL_CHECKOUT_FORWARD_SECRET
                    ):
                        self._json(401, {"error": "Invalid checkout delivery signature"})
                        return
                elif is_subscription_generation:
                    user_id = self._verified_user()
                    if not user_id:
                        self._json(401, {"error": "Sign in again before generating a packet."})
                        return
                    # The packet-specific database reservation is authoritative.
                    # An aggregate precheck would wrongly reject a free retry
                    # of an already completed packet at the monthly limit.
                    subscription_user_id = user_id
                else:
                    self._json(401, {"error": "A verified Stripe webhook or active subscription is required."})
                    return
                try:
                    result = handle_checkout(payload, subscription_user_id=subscription_user_id)
                except PacketEmailPending as pending:
                    # Keep provider callbacks retryable, while an authenticated
                    # subscriber sees the saved packet and actual signing state.
                    self._json(202 if subscription_user_id else 503, pending.result)
                    return
                self._json(200, result)
                return

            if isinstance(payload, dict) and payload.get("action") == "retry_offer_signature":
                from lib.owned_packet_input import OwnedPacketConflict
                user_id = self._verified_user()
                if not user_id:
                    self._json(401, {"error": "Sign in again before retrying buyer signing."})
                    return
                try:
                    guard = ({'expected_version': payload['expectedLastUpdated'], 'expected_fingerprint': payload.get('packetFingerprint')}
                             if 'expectedLastUpdated' in payload else {})
                    result = retry_unsent_offer_signature(payload.get("offerId"), user_id, **guard)
                except OwnedPacketConflict as error:
                    self._json(409, {'error': str(error), 'code': 'offer_draft_conflict'})
                    return
                if not result.get("ok"):
                    self._json(409 if result.get("deliveryUnconfirmed") else 503, {
                        "error": result.get("error") or "Delivery could not be confirmed. Check your offer's signature status.",
                        "deliveryUnconfirmed": bool(result.get("deliveryUnconfirmed")),
                    })
                    return
                self._json(200, result)
                return

            # Direct PDF test/generation path:
            # Accept either raw offer JSON or {"offerData": {...}} so curl testing works.
            offer = None
            if isinstance(payload, dict) and isinstance(payload.get("offerData"), dict):
                offer = payload.get("offerData")
            elif isinstance(payload, dict):
                offer = payload

            if offer:
                offer.pop('purchaseDisclosurePacket', None)
                user_id = self._verified_user()
                if not user_id:
                    self._json(401, {"error": "Sign in again before generating a packet."})
                    return
                hydrate_paragraph4_sources(offer)
                validate_supported_offer(offer)
                if offer.get('purchaseSellerDisclosureId'):
                    pdf_bytes, record, usage, disclosure_packet = render_subscribed_purchase_disclosure(offer, user_id)
                else:
                    pdf_bytes, record, usage = render_subscribed_packet(offer, user_id)
                    disclosure_packet = None
                filename_addr = re.sub(r"[^A-Za-z0-9]+", "_", str(offer.get("address", "offer")).strip()).strip("_") or "offer"
                filename = f"HomeOfferFlow_Offer_{filename_addr}.pdf"

                self.send_response(200)
                self.send_header("Content-Type", "application/pdf")
                self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
                self.send_header("Content-Length", str(len(pdf_bytes)))
                self.send_header('Cache-Control', 'private, no-store')
                if disclosure_packet is not None and disclosure_packet.pending:
                    self.send_header('X-HomeOfferFlow-Pending-Documents', 'seller_disclosure')
                self.end_headers()
                self.wfile.write(pdf_bytes)
                return

            self._json(400, {"error": "No offer data provided"})

        except PacketAllowanceUnavailable as error:
            self._json(403, {'error': str(error), 'code': 'packet_allowance_unavailable'})
        except PacketGenerationBusy as error:
            self._json(409, {'error': str(error), 'code': 'packet_generation_busy'})
        except PacketGenerationPending as error:
            self._json(503, {'error': str(error), 'code': 'packet_generation_unconfirmed'})
        except CurrencyInputError as e:
            self._json(400, {'error': str(e), 'code': 'invalid_monetary_amount'})
        except UnsupportedOfferPathError as e:
            print("UNSUPPORTED OFFER PATH:", str(e))
            self._json(422, {
                "error": str(e),
                "code": "unsupported_offer_path",
                "unsupported_paths": e.paths,
            })
        except Exception as e:
            print("ERROR:", str(e))
            self._json(500, {"error": str(e)})

    def _json(self, code, data):
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())
