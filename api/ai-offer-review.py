import hashlib
import hmac
import os
import uuid
import json
import re
from http.server import BaseHTTPRequestHandler
from datetime import datetime, timezone

import httpx

from lib import contract_ai_review, contract_review_uploads, contract_offer_terms

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or ""
DEFAULT_GEMINI_MODEL = "gemini-3.1-flash-lite"


def _offer_review_model(configured, fallback=DEFAULT_GEMINI_MODEL):
    model = (configured or "").strip() or fallback
    return DEFAULT_GEMINI_MODEL if model == "gemini-2.5-flash" else model


GEMINI_MODEL = _offer_review_model(os.environ.get("GEMINI_MODEL"))
GEMINI_GROUNDING_MODEL = _offer_review_model(os.environ.get("GEMINI_GROUNDING_MODEL"), GEMINI_MODEL)
# Public-web grounding is useful when an authorized product tier calls for it,
# but it is a second model request and it is not MLS data.  Keep it off unless
# deliberately enabled in the deployment environment so every ordinary offer
# review stays on the low-cost single-request path.
ENABLE_PROPERTY_CONTEXT = (os.environ.get("ENABLE_PROPERTY_CONTEXT") or "false").lower() not in {"0", "false", "no"}
MAX_BODY_BYTES = 120_000
SNAPSHOT_MAX_BODY_BYTES = 24_000
SNAPSHOT_UUID_RE = re.compile(r"^[0-9a-fA-F-]{20,80}$")
SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SUPABASE_SERVICE_ROLE_KEY = (
    os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    or os.environ.get("SUPABASE_SERVICE_ROLE")
    or os.environ.get("SUPABASE_SERVICE_KEY")
    or ""
)


def _service_headers():
    return {"apikey": SUPABASE_SERVICE_ROLE_KEY, "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}", "Content-Type": "application/json"}


def _verified_user(auth_header):
    if not auth_header or not auth_header.lower().startswith("bearer ") or not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        return None
    token = auth_header.split(" ", 1)[1].strip()
    if not token:
        return None
    response = httpx.get(
        f"{SUPABASE_URL}/auth/v1/user",
        headers={"apikey": SUPABASE_SERVICE_ROLE_KEY, "Authorization": f"Bearer {token}"},
        timeout=12,
    )
    if response.status_code != 200:
        return None
    payload = response.json()
    return {"id": str(payload["id"])} if payload.get("id") else None


def _parse_snapshot(raw):
    if len(raw) > SNAPSHOT_MAX_BODY_BYTES:
        raise ValueError("AI review snapshot is too large.")
    try:
        payload = json.loads(raw.decode("utf-8") or "{}")
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise ValueError("AI review snapshot must be valid JSON.")
    if not isinstance(payload, dict):
        raise ValueError("AI review snapshot must be an object.")
    score = payload.get("score")
    try:
        score = int(score) if score is not None else None
    except (TypeError, ValueError):
        raise ValueError("AI review score must be a number.")
    if score is not None and not 1 <= score <= 100:
        raise ValueError("AI review score must be between 1 and 100.")
    offer_id = str(payload.get("offerId") or payload.get("offer_id") or "").strip()[:80]
    if offer_id and not SNAPSHOT_UUID_RE.match(offer_id):
        raise ValueError("AI review offer id is invalid.")
    review_mode = str(payload.get("reviewMode") or payload.get("review_mode") or "rules_fallback").strip().lower()
    if review_mode not in {"live_ai", "rules_fallback"}:
        review_mode = "rules_fallback"
    def obj(value):
        if not isinstance(value, dict):
            return {}
        if len(json.dumps(value, ensure_ascii=False)) > 8_000:
            raise ValueError("AI review snapshot is too large.")
        return value
    return {
        "offer_id": offer_id or None,
        "score": score,
        "summary": str(payload.get("summary") or "").strip()[:4_000],
        "risks": obj(payload.get("risks")),
        "suggestions": obj(payload.get("suggestions")),
        "review_mode": review_mode,
    }


def _save_snapshot(user, snapshot):
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        raise RuntimeError("AI review storage is not configured.")
    response = httpx.post(
        f"{SUPABASE_URL}/rest/v1/hof_ai_offer_reviews",
        headers={**_service_headers(), "Prefer": "return=representation"},
        json={"user_id": user["id"], **snapshot},
        timeout=12,
    )
    if response.status_code >= 300:
        raise RuntimeError("AI review snapshot could not be saved.")
    rows = response.json() if response.text else []
    if not isinstance(rows, list) or not rows:
        raise RuntimeError("AI review snapshot was not returned after saving.")
    row = rows[0]
    return {"id": row.get("id"), "created_at": row.get("created_at"), "score": row.get("score")}


def _list_snapshots(user, limit=12):
    """Return the signed-in user's recent reviews for repeat-use continuity."""
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        raise RuntimeError("AI review storage is not configured.")
    try:
        limit = int(limit)
    except (TypeError, ValueError):
        limit = 12
    limit = max(1, min(limit, 25))
    response = httpx.get(
        f"{SUPABASE_URL}/rest/v1/hof_ai_offer_reviews"
        f"?user_id=eq.{user['id']}&select=id,offer_id,created_at,score,summary,risks,suggestions,review_mode"
        f"&order=created_at.desc&limit={limit}",
        headers=_service_headers(),
        timeout=12,
    )
    if response.status_code >= 300:
        raise RuntimeError("AI review history could not be loaded.")
    rows = response.json() if response.text else []
    if not isinstance(rows, list):
        return []
    return [
        {
            "id": row.get("id"),
            "offer_id": row.get("offer_id"),
            "created_at": row.get("created_at"),
            "score": row.get("score"),
            "summary": _safe_text(row.get("summary"), 240),
            "risks": row.get("risks") if isinstance(row.get("risks"), dict) else {},
            "suggestions": row.get("suggestions") if isinstance(row.get("suggestions"), dict) else {},
            "review_mode": row.get("review_mode") or "rules_fallback",
        }
        for row in rows
        if isinstance(row, dict)
    ]


def _json_response(handler, status, payload):
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Access-Control-Allow-Origin", "*")
    handler.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    handler.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-HOF-Contract-Consent, X-HOF-Contract-Term-Review")
    handler.send_header("Cache-Control", "no-store")
    handler.end_headers()
    handler.wfile.write(body)


def _safe_number(value, default=0):
    try:
        if value is None or value == "":
            return default
        return float(str(value).replace("$", "").replace(",", ""))
    except Exception:
        return default


def _safe_text(value, max_len=220):
    text = "" if value is None else str(value)
    text = " ".join(text.split())
    return text[:max_len]


def _clamp_score(n):
    try:
        return max(1, min(100, int(round(float(n)))))
    except Exception:
        return 60


EDUCATIONAL_REVIEW_DISCLAIMER = (
    "This is a software-generated educational competitiveness review, not legal advice, broker advice, "
    "a valuation opinion, or a guarantee of acceptance."
)


def _safe_review_items(value, limit=6, item_limit=180):
    """Keep model output compact and presentation-safe before it reaches the browser."""
    if not isinstance(value, list):
        return []
    return [text for text in (_safe_text(item, item_limit) for item in value) if text][:limit]


def _normalize_live_review(review, fallback, property_context):
    """Apply HomeOfferFlow's non-negotiable display/safety contract to model output.

    Gemini can improve the educational explanation, but it must not control the
    disclaimer, response size, score bounds, or component schema shown to users.
    """
    review = review if isinstance(review, dict) else {}
    fallback = fallback or {}
    property_context = property_context or {}

    normalized = {
        "score": _clamp_score(review.get("score") or fallback.get("score")),
        "summary": _safe_text(review.get("summary") or fallback.get("summary"), 420),
        "risks": _safe_review_items(review.get("risks")) or list(fallback.get("risks") or [])[:6],
        "strengths": _safe_review_items(review.get("strengths")) or list(fallback.get("strengths") or [])[:6],
        "marketContext": _safe_review_items(review.get("marketContext"), limit=8, item_limit=220)
            or list(fallback.get("marketContext") or [])[:8],
        "suggestions": _safe_review_items(review.get("suggestions")) or list(fallback.get("suggestions") or [])[:6],
        "marketMode": _safe_text(
            review.get("marketMode") or property_context.get("marketMode") or fallback.get("marketMode")
            or "unknown/general Texas resale norms",
            80,
        ),
        # This is deliberately immutable. A model response must never weaken,
        # replace, or omit the approved educational disclaimer.
        "disclaimer": EDUCATIONAL_REVIEW_DISCLAIMER,
    }

    comps = review.get("components") or {}
    normalized["components"] = {
        key: _clamp_score(comps.get(key, normalized["score"]))
        for key in ["contractQuality", "competitiveness", "closingCertainty", "buyerProtection", "marketFit"]
    }
    return normalized


def _extract_grounding_sources(data):
    candidate = (data.get("candidates") or [{}])[0]
    meta = candidate.get("groundingMetadata") or candidate.get("grounding_metadata") or {}
    chunks = meta.get("groundingChunks") or meta.get("grounding_chunks") or []
    sources = []
    for chunk in chunks[:8]:
        web = chunk.get("web") or {}
        uri = web.get("uri") or ""
        title = web.get("title") or uri
        if uri:
            sources.append({"title": _safe_text(title, 120), "url": uri})
    queries = meta.get("webSearchQueries") or meta.get("web_search_queries") or []
    return sources, queries[:5]


def _try_json_from_text(text):
    if not text:
        return None
    clean = text.strip()
    if clean.startswith("```"):
        clean = clean.strip("`")
        if clean.lower().startswith("json"):
            clean = clean[4:].strip()
    start = clean.find("{")
    end = clean.rfind("}")
    if start >= 0 and end > start:
        clean = clean[start:end + 1]
    try:
        return json.loads(clean)
    except Exception:
        return None



def _safe_int(value, default=0):
    try:
        if value is None or value == "":
            return default
        return int(round(float(str(value).replace(",", "").strip())))
    except Exception:
        return default


def _infer_market_leverage(offer, property_context=None):
    """Infer seller/buyer leverage from explicit listing intel first, then public context."""
    property_context = property_context or {}
    dom = _safe_int(
        offer.get("daysOnMarket") or offer.get("dom") or offer.get("listingDom") or property_context.get("daysOnMarket")
    )
    reductions = _safe_int(
        offer.get("priceReductionCount") or offer.get("reductions") or offer.get("priceReductions")
    )

    pc_changes = str(property_context.get("priceChanges") or "").lower()
    if not reductions and pc_changes:
        reductions = len(re.findall(r"down|reduc|drop|\$[0-9]", pc_changes))

    listing_status = str(offer.get("listingStatus") or property_context.get("status") or "").lower()
    notes = " ".join([
        str(offer.get("listingNotes") or ""),
        str(property_context.get("propertySummary") or ""),
        " ".join(property_context.get("marketContext") or []),
    ]).lower()

    list_price = _safe_number(offer.get("listPrice") or property_context.get("listPrice"))
    original_price = _safe_number(offer.get("originalListPrice") or offer.get("originalPrice"))
    price_drop_pct = 0
    if list_price and original_price and original_price > list_price:
        price_drop_pct = ((original_price - list_price) / original_price) * 100
        if not reductions:
            reductions = 1

    buyer_terms = ["seller motivated", "bring offer", "reduced", "price reduction", "vacant", "builder", "relocation", "must sell"]
    seller_terms = ["multiple offers", "highest and best", "new listing", "coming soon", "deadline", "hot home"]
    buyer_signal = sum(1 for term in buyer_terms if term in notes)
    seller_signal = sum(1 for term in seller_terms if term in notes)

    score = 0
    evidence = []

    if dom:
        evidence.append(f"Days on market: {dom}")
        if dom <= 7:
            score -= 35
        elif dom <= 21:
            score -= 18
        elif dom <= 45:
            score -= 6
        elif dom <= 75:
            score += 10
        elif dom <= 120:
            score += 22
        else:
            score += 30

    if reductions:
        score += min(24, 8 * reductions)
        evidence.append(f"Price reductions identified: {reductions}")

    if price_drop_pct:
        score += min(18, price_drop_pct * 1.5)
        evidence.append(f"Approximate list-price reduction from original: {price_drop_pct:.1f}%")

    if buyer_signal:
        score += min(20, 8 * buyer_signal)
        evidence.append("Listing language/context suggests seller motivation.")
    if seller_signal:
        score -= min(20, 10 * seller_signal)
        evidence.append("Listing language/context suggests stronger seller leverage.")

    if "pending" in listing_status or "under contract" in listing_status:
        score -= 35
        evidence.append("Listing status may not be fully active.")
    elif "active" in listing_status:
        evidence.append("Listing status appears active.")

    if score >= 35:
        label = "strong buyer advantage"
    elif score >= 18:
        label = "buyer advantage"
    elif score >= 6:
        label = "slight buyer advantage"
    elif score <= -30:
        label = "strong seller advantage"
    elif score <= -14:
        label = "seller advantage"
    elif score <= -5:
        label = "slight seller advantage"
    else:
        label = "balanced/unknown"

    return {
        "score": round(score),
        "label": label,
        "dom": dom,
        "reductions": reductions,
        "priceDropPct": round(price_drop_pct, 1) if price_drop_pct else 0,
        "evidence": evidence[:6],
    }


def _days_until(date_text, *, as_of=None):
    if as_of is not None:
        return (datetime.fromisoformat(str(date_text)).date()-datetime.strptime(as_of,"%Y-%m-%d").date()).days
    if not date_text:
        return 0
    try:
        dt = datetime.fromisoformat(str(date_text).replace("Z", "+00:00"))
        now = datetime.now(dt.tzinfo or timezone.utc)
        return int(round((dt - now).total_seconds() / 86400))
    except Exception:
        try:
            dt = datetime.fromisoformat(str(date_text) + "T12:00:00+00:00")
            return int(round((dt - datetime.now(timezone.utc)).total_seconds() / 86400))
        except Exception:
            return 0


def _rules_fallback(offer, property_context=None, *, as_of=None):
    property_context = property_context or {}
    price = _safe_number(offer.get("offerPrice"))
    list_price = _safe_number(offer.get("listPrice") or property_context.get("listPrice"))
    earnest = _safe_number(offer.get("earnestMoney"))
    option_fee = _safe_number(offer.get("optionFee"))
    option_days = _safe_number(offer.get("optionDays"))
    financing = str(offer.get("financing") or "").lower()
    sale_contingency = str(offer.get("saleContingency") or "").lower()
    wants_concessions = str(offer.get("wantsConcessions") or "").lower()
    concessions = _safe_number(offer.get("concessionAmount"))
    appraisal = str(offer.get("appraisalAddendum") or "").lower()
    title_payer = str(offer.get("titlePayer") or "").lower()
    title_amendment = str(offer.get("titleAmendment") or "").lower()
    survey = str(offer.get("survey") or "").lower()
    as_is = str(offer.get("asIs") or "").lower()
    possession = str(offer.get("possession") or "").lower()
    seller_disclosure = str(offer.get("sellerDisclosure") or "").lower()
    hoa = str(offer.get("hoa") or "").lower()
    lead = str(offer.get("leadBuiltBefore1978") or "").lower()
    city = _safe_text(offer.get("city"), 80)
    county = _safe_text(offer.get("county"), 80)
    closing_days = _days_until(offer.get("closingDate")) if as_of is None else _days_until(offer.get("closingDate"), as_of=as_of)

    leverage = _infer_market_leverage(offer, property_context)
    market_label = leverage["label"]

    risks = []
    strengths = []
    market = []
    suggestions = []

    # v2 calibration: market is the first driver when real market data exists, but missing market data should not
    # drag down a clean seller-favored offer. The initial score is term-neutral, then market and terms adjust it.
    has_market_evidence = bool(leverage.get("evidence") or list_price or property_context.get("found"))
    score = 52
    if has_market_evidence:
        score += leverage["score"]
        market.extend(leverage.get("evidence") or [])
    else:
        market.append("No reliable DOM, price-reduction, list-price, or seller-motivation data was available, so the review relies on offer terms and general Texas resale norms.")

    if price and list_price:
        pct_of_list = (price / list_price) * 100 if list_price else 0
        market.append(f"Offer is approximately {pct_of_list:.1f}% of list price.")
        if pct_of_list >= 102:
            strengths.append("Offer price is above list price, improving seller economics.")
            score += 12
        elif pct_of_list >= 100:
            strengths.append("Offer price is at or above list price.")
            score += 9
        elif pct_of_list >= 98:
            strengths.append("Offer price is close to list price.")
            score += 3
        elif pct_of_list < 95:
            risks.append("Offer price is materially below list price.")
            score -= 13 if "seller advantage" in market_label else 7

    earnest_pct = (earnest / price * 100) if price and earnest else 0
    if earnest:
        if earnest_pct >= 3:
            strengths.append("Earnest money is very strong relative to price.")
            score += 14
        elif earnest_pct >= 2:
            strengths.append("Earnest money is strong relative to price.")
            score += 12
        elif earnest_pct >= 1:
            strengths.append("Earnest money is around or above a common 1% Texas starting point.")
            score += 8
        elif earnest_pct >= 0.5:
            strengths.append("Earnest money is present, though below a strong seller-favorable level.")
            score += 3
        else:
            risks.append("Earnest money appears light versus seller-favorable norms.")
            score -= 2
    else:
        risks.append("Earnest money is missing.")
        score -= 10

    explicit_zero_option = str(offer.get("optionDays", "")).strip() == "0"
    if explicit_zero_option:
        strengths.append("A stated zero-day option period improves seller certainty; verify the agreed termination rights.")
        score += 12
    elif option_days:
        if option_days <= 3:
            strengths.append("Very short option period is strongly seller-friendly if inspections can be completed quickly.")
            score += 12
        elif option_days <= 5:
            strengths.append("Short option period can improve seller confidence.")
            score += 9
        elif option_days <= 7:
            strengths.append("Option period is within a common Texas starter range.")
            score += 5
        elif option_days <= 10:
            risks.append("Option period is a little longer than a seller-favored posture.")
            score -= 3
        else:
            risks.append("Long option period weakens seller confidence.")
            score -= 9
    else:
        risks.append("Option period days are missing.")
        score -= 8

    if option_fee >= 1000:
        strengths.append("Large option fee improves seller economics and seriousness signal.")
        score += 6
    elif option_fee >= 500:
        strengths.append("Option fee is stronger than a basic starter amount.")
        score += 4
    elif option_fee >= 250:
        strengths.append("Option fee is present and appears within a typical starter range.")
        score += 2
    elif option_fee > 0:
        strengths.append("Option fee is present.")
    elif not explicit_zero_option:
        risks.append("Option fee is missing.")
        score -= 4

    if financing == "cash":
        strengths.append("Cash financing is highly seller-friendly because it improves certainty and removes lender risk.")
        score += 18
    elif financing == "conventional":
        strengths.append("Conventional financing is generally cleaner than FHA/VA/USDA if pre-approval is strong.")
        score += 10
        market.append("Financed offer strength depends on pre-approval quality, appraisal posture, and closing timeline.")
    elif financing in {"fha", "va", "usda"}:
        risks.append("Government-backed financing may add appraisal or property-condition sensitivity.")
        score += 2
    elif financing in {"assumption", "seller_financing"}:
        risks.append("This financing arrangement needs a closer review of approval and closing certainty.")
        score -= 7
    else:
        risks.append("Financing type is missing or unclear.")
        score -= 7

    if sale_contingency == "no":
        strengths.append("No sale-of-other-property contingency keeps the offer cleaner for the seller.")
        score += 6
    elif sale_contingency == "yes":
        risks.append("Sale-of-other-property contingency can materially reduce seller confidence.")
        score -= 24
        suggestions.append("Remove or tighten the sale contingency if possible.")

    if wants_concessions == "no" or concessions <= 0:
        strengths.append("No seller concessions preserves seller net proceeds.")
        score += 6
    else:
        con_pct = (concessions / price * 100) if price else 0
        risks.append("Seller concessions reduce seller net proceeds.")
        score -= min(18, 7 + con_pct * 2)
        suggestions.append("Reduce or remove seller concessions if competitiveness matters more than cash-to-close relief.")

    if title_payer == "buyer":
        strengths.append("Buyer paying the owner title policy is seller-favorable.")
        score += 7
    elif title_payer == "seller":
        score -= 2
    if "buyer" in title_amendment:
        strengths.append("Buyer-paid title amendment cost reduces seller expense.")
        score += 3
    if survey in {"buyernew", "nosurvey"}:
        strengths.append("Survey election appears cleaner for seller expense/timing.")
        score += 4
    elif survey == "sellerexisting":
        score += 1
    if as_is == "yes":
        strengths.append("As-is posture keeps the initial offer cleaner for the seller.")
        score += 5

    if appraisal == "waiver":
        strengths.append("Appraisal waiver posture can materially improve a financed offer.")
        score += 8
    elif appraisal == "none":
        score += 2
    elif appraisal == "partial":
        risks.append("Partial appraisal protection can be less seller-friendly than a waiver.")
        score -= 3
    elif appraisal == "additional":
        risks.append("Additional appraisal termination rights may weaken a financed offer.")
        score -= 9

    if closing_days and closing_days <= 21:
        strengths.append("Fast closing timeline can improve seller confidence if lender/title can perform.")
        score += 6
    elif closing_days > 45:
        risks.append("Longer closing timeline may reduce seller appeal.")
        score -= 5
    elif not closing_days:
        risks.append("Closing date is missing.")
        score -= 4

    if possession in {"funding", "closing"}:
        score += 2
    if seller_disclosure == "received":
        strengths.append("Seller disclosure status appears clear.")
    if hoa == "unknown":
        risks.append("HOA status is unknown and should be verified before submitting.")
    if lead in {"yes", "unknown"}:
        risks.append("Lead-based paint disclosure status should be confirmed before signing or sending.")

    if score >= 78:
        suggestions.append("This reads seller-favorable from the entered terms. Verify live market context before relying on the score.")
    if "seller advantage" in market_label:
        suggestions.append("In a seller-advantaged situation, keep terms clean and verify proof of funds/pre-approval strength.")
    elif "buyer advantage" in market_label:
        suggestions.append("Buyer leverage may support more negotiation if DOM/reductions/motivation evidence is reliable.")
    else:
        suggestions.append("Verify DOM, price changes, listing status, and seller motivation to make the score more market-specific.")

    if city or county:
        market.append(f"Location used: {city + ', ' if city else ''}{county} County.")

    score = _clamp_score(score)
    components = {
        "contractQuality": _clamp_score(82 + min(8, len(strengths)) - min(16, len(risks) * 2)),
        "competitiveness": score,
        "closingCertainty": _clamp_score(70 + (18 if financing == "cash" else 8 if financing == "conventional" else 0) + (8 if sale_contingency == "no" else 0) - (22 if sale_contingency == "yes" else 0) - (4 if concessions else 0) + (5 if closing_days and closing_days <= 30 else 0)),
        "buyerProtection": _clamp_score(82 + (6 if option_days and option_days >= 7 else 0) - (10 if appraisal == "waiver" else 0) - (5 if as_is == "yes" else 0) - (8 if explicit_zero_option or option_days and option_days <= 3 else 0)),
        "marketFit": _clamp_score((60 + leverage["score"] + (8 if score >= 80 else 0)) if has_market_evidence else max(68, min(82, score - 6)))
    }
    return {
        "score": score,
        "summary": "Entered terms read seller-favorable. Market data is still needed to judge how aggressive this is for the specific property." if score >= 78 else f"Built-in competitiveness review completed. Market leverage appears {market_label}.",
        "risks": risks[:6],
        "strengths": strengths[:6],
        "marketContext": market[:8],
        "suggestions": suggestions[:6],
        "marketMode": market_label if has_market_evidence else "unknown/general Texas resale norms",
        "components": components,
        "disclaimer": EDUCATIONAL_REVIEW_DISCLAIMER,
        "source": "rules_fallback_v2_seller_favorability_calibrated",
        "propertyContext": property_context or None
    }


def _post_gemini(model, request_body, *, timeout):
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    with httpx.Client(timeout=timeout) as client:
        return client.post(url, headers={"x-goog-api-key": GEMINI_API_KEY}, json=request_body)


def _gemini_candidate_text(data):
    candidates = data.get("candidates") if isinstance(data, dict) else None
    if not isinstance(candidates, list) or not candidates or not isinstance(candidates[0], dict):
        return ""
    candidate = candidates[0]
    if candidate.get("finishReason") not in (None, "STOP"):
        return ""
    content = candidate.get("content")
    parts = content.get("parts") if isinstance(content, dict) else None
    if not isinstance(parts, list):
        return ""
    return "".join(part["text"] for part in parts
                   if isinstance(part, dict) and not part.get("thought") and isinstance(part.get("text"), str))


def _grounded_property_context(offer, include_public_context=False):
    if not (include_public_context and ENABLE_PROPERTY_CONTEXT and GEMINI_API_KEY):
        return {"found": False, "reason": "property_context_disabled_or_no_api_key"}

    address = _safe_text(offer.get("propertyAddress"), 160)
    city = _safe_text(offer.get("city"), 80)
    state = _safe_text(offer.get("state") or "TX", 10)
    zip_code = _safe_text(offer.get("zip"), 20)
    county = _safe_text(offer.get("county"), 80)
    price = _safe_text(offer.get("offerPrice"), 40)

    if not address and not (city and zip_code):
        return {"found": False, "reason": "missing_address"}

    query_context = ", ".join([x for x in [address, city, state, zip_code] if x])
    prompt = f"""
You are collecting PUBLIC real estate listing context for HomeOfferFlow's educational offer competitiveness review.
Search the public web for current or recent listing/market context for this property or nearby public listing pages.

Property: {query_context}
County: {county}
Offer price entered: {price}

Return ONLY compact JSON with these keys:
{{
  "found": boolean,
  "confidence": "high" | "medium" | "low" | "none",
  "propertySummary": string,
  "listPrice": string,
  "status": string,
  "daysOnMarket": string,
  "priceChanges": string,
  "marketMode": "strong seller advantage" | "seller advantage" | "balanced/unknown" | "buyer advantage" | "strong buyer advantage",
  "sellerLeverage": "high" | "medium" | "low" | "unknown",
  "marketEvidence": [string],
  "marketContext": [string],
  "limitations": [string]
}}

Rules:
- Do not claim MLS-verified unless the source is an authorized MLS/RESO source.
- Prefer public listing facts over general neighborhood fluff.
- If facts conflict or are stale, say confidence is low and include that limitation.
- Prioritize DOM, listing status, price reductions, stale-listing signals, multiple-offer/new-listing signals, vacancy, builder/investor ownership, and seller motivation language.
- Keep marketContext practical for offer competitiveness, not valuation advice.
- Do not recommend a price.
""".strip()

    request_body = {
        "contents": [{"parts": [{"text": prompt}]}],
        "tools": [{"google_search": {}}],
        "generationConfig": {
            "maxOutputTokens": 1200
        }
    }

    try:
        resp = _post_gemini(GEMINI_GROUNDING_MODEL, request_body, timeout=16.0)
        if resp.status_code >= 400:
            return {"found": False, "reason": "grounding_error"}
        data = resp.json()
        parsed = _try_json_from_text(_gemini_candidate_text(data)) or {"found": False}
        sources, queries = _extract_grounding_sources(data)
        parsed["sources"] = sources
        parsed["searchQueries"] = queries
        parsed["sourceType"] = "public_web_google_grounding"
        parsed["notMlsVerified"] = True
        return parsed
    except (httpx.HTTPError, ValueError, TypeError, AttributeError):
        return {"found": False, "reason": "grounding_exception"}


def _select_property_context(offer, *, include_public_context=False):
    """Use only HomeOfferFlow-controlled, opt-in public context.

    An agent or brokerage must never have to connect an MLS account in order
    to prepare or review a packet. Any future licensed listing-data product
    will be operated centrally by HomeOfferFlow rather than by a customer.
    """
    return _grounded_property_context(offer, include_public_context)


def _review_source_for_property_context(property_context):
    """Keep review provenance accurate for reporting and later calibration."""
    if not isinstance(property_context, dict) or not property_context.get("found"):
        return "gemini"
    return "gemini_with_public_property_context"


RESPONSE_SCHEMA = {
    "type": "object",
    "properties": {
        "score": {"type": "integer"},
        "summary": {"type": "string"},
        "risks": {"type": "array", "items": {"type": "string"}},
        "strengths": {"type": "array", "items": {"type": "string"}},
        "marketContext": {"type": "array", "items": {"type": "string"}},
        "suggestions": {"type": "array", "items": {"type": "string"}},
        "marketMode": {"type": "string"},
        "components": {
            "type": "object",
            "properties": {
                "contractQuality": {"type": "integer"},
                "competitiveness": {"type": "integer"},
                "closingCertainty": {"type": "integer"},
                "buyerProtection": {"type": "integer"},
                "marketFit": {"type": "integer"}
            },
            "required": ["contractQuality", "competitiveness", "closingCertainty", "buyerProtection", "marketFit"]
        },
        "disclaimer": {"type": "string"}
    },
    "required": ["score", "summary", "risks", "strengths", "marketContext", "suggestions", "marketMode", "components", "disclaimer"]
}


CONTRACT_REVIEW_QUERY = "mode=contract-review"
CONTRACT_REVIEW_ROLES = {"agent", "broker", "brokerage_admin", "team_lead"}


def _contract_review_enabled():
    # Enable only after the existing Gemini project is verified to use the
    # approved paid-service data terms and the release's spend is authorized.
    return (os.environ.get("ENABLE_GEMINI_CONTRACT_REVIEW") == "true"
            and bool(os.environ.get("GEMINI_API_KEY", "").strip()))


def _contract_review_role(user_id):
    response = httpx.get(
        f"{SUPABASE_URL}/rest/v1/hof_profiles",
        params={"id": f"eq.{user_id}", "select": "id,role", "limit": 1},
        headers=_service_headers(), timeout=8.0,
    )
    response.raise_for_status()
    rows = response.json()
    return bool(isinstance(rows, list) and len(rows) == 1 and rows[0].get("id") == user_id
                and rows[0].get("role") in CONTRACT_REVIEW_ROLES)


def _contract_review_allowance(user_id, *, upload=False):
    for scope, limit in ((user_id, 4), ("workspace-wide", 30)):
        prefix = "contract-upload-v1" if upload else "contract-review-v1"
        key = hashlib.sha256(f"{prefix}:{scope}".encode()).hexdigest()
        response = httpx.post(
            f"{SUPABASE_URL}/rest/v1/rpc/hof_consume_ai_offer_review_rate_limit",
            headers=_service_headers(), json={"p_key": key, "p_limit": limit}, timeout=8.0,
        )
        response.raise_for_status()
        allowed = response.json()
        if type(allowed) is not bool:
            raise ValueError("Invalid rate-limit response")
        if not allowed:
            return False
    return True


def _large_contract_uploads_enabled():
    return (os.environ.get('ENABLE_GEMINI_CONTRACT_LARGE_UPLOADS') == 'true'
            and len(os.environ.get('CRON_SECRET', '').strip()) >= 32)


def _contract_terms_enabled():
    return (os.environ.get('ENABLE_GEMINI_CONTRACT_TERM_REVIEW') == 'true'
            and len(SUPABASE_SERVICE_ROLE_KEY) >= 20)


def _review_contract_pdf(user_id, body, pages, *, include_offer_terms=False, **kwargs):
    if not include_offer_terms:
        return contract_ai_review.review_pdf(body, pages, **kwargs)
    if not _contract_terms_enabled():
        raise ValueError('PDF term review is unavailable right now.')
    value = contract_ai_review.review_pdf(body, pages, include_offer_terms=True, **kwargs)
    candidates = value.pop('offerTerms')
    if value['form'] == 'texas_resale':
        value['contractTermReviewVersion'] = 1
        value['termReview'] = contract_offer_terms.issue_review(user_id, body, candidates, SUPABASE_SERVICE_ROLE_KEY)
    return value


def _contract_upload_store():
    return contract_review_uploads.ContractReviewUploads(SUPABASE_URL, _service_headers())


def _contract_upload_json(request, user_id, *, include_offer_terms=False):
    if not _large_contract_uploads_enabled() and not _contract_terms_enabled():
        return _json_response(request, 503, {'error': 'Larger contract uploads are unavailable right now.'})
    try:
        length = int(request.headers.get('Content-Length', '0'))
        if not 1 <= length <= contract_review_uploads.MAX_JSON_BYTES:
            raise ValueError()
        raw = request.rfile.read(length)
        if len(raw) != length:
            raise ValueError()
        data = json.loads(raw)
        if not isinstance(data, dict):
            raise ValueError()
        if data.get('action') == 'score_uploaded_terms':
            if not _contract_terms_enabled():
                return _json_response(request, 503, {'error': 'PDF term scoring is unavailable right now.'})
            try:
                result = contract_offer_terms.score_confirmed(user_id, data, SUPABASE_SERVICE_ROLE_KEY, _rules_fallback)
            except ValueError as exc:
                return _json_response(request, 400, {'error': str(exc)[:300]})
            return _json_response(request, 200, result)
        if (data.get('action') not in contract_review_uploads.ACTIONS
                or type(data.get('contractUploadVersion')) is not int or data['contractUploadVersion'] != 1):
            raise ValueError()
        if not _large_contract_uploads_enabled():
            return _json_response(request, 503, {'error': 'Larger contract uploads are unavailable right now.'})
    except (ValueError, TypeError, UnicodeDecodeError):
        return _json_response(request, 400, {'error': 'Choose a valid contract upload request.'})
    store = _contract_upload_store()
    try:
        if data['action'] == 'prepare_upload':
            contract_review_uploads.validate_prepare(data)
            if not _contract_review_allowance(user_id, upload=True):
                return _json_response(request, 429, {'error': 'The contract upload limit was reached. Try again later.'})
            result = store.prepare(user_id, data)
        elif data['action'] == 'discard_upload':
            result = store.discard(user_id, data)
        else:
            result = store.review(user_id, data, page_count=contract_ai_review.pdf_page_count,
                allowance=_contract_review_allowance, review_pdf=lambda body,pages,**kwargs: _review_contract_pdf(user_id,body,pages,include_offer_terms=include_offer_terms,**kwargs),
                api_key=os.environ['GEMINI_API_KEY'].strip())
    except contract_ai_review.ReviewBudgetExceeded as exc:
        return _json_response(request, 413, {'error': str(exc)})
    except contract_review_uploads.UploadError as exc:
        return _json_response(request, exc.status, {'error': str(exc)})
    except Exception:
        return _json_response(request, 503, {'error': 'The contract upload or review could not be confirmed. No automatic retry was sent.'})
    return _json_response(request, 200, result)


def _contract_upload_cleanup(request):
    secret = os.environ.get('CRON_SECRET', '').strip()
    if len(secret) < 32 or not hmac.compare_digest(request.headers.get('Authorization', '').encode('utf-8'), ('Bearer ' + secret).encode('utf-8')):
        return _json_response(request, 401, {'error': 'Cleanup authorization is required.'})
    try:
        removed = _contract_upload_store().cleanup()
    except Exception:
        return _json_response(request, 503, {'error': 'Contract upload cleanup could not be confirmed.'})
    return _json_response(request, 200, {'removed': removed})


def _uploaded_contract_review(request, *, status_only=False):
    send = lambda status, payload: _json_response(request, status, payload)
    if not _contract_review_enabled():
        return send(503, {"error": "Uploaded contract review is unavailable right now."})
    try:
        user = _verified_user(request.headers.get("Authorization", ""))
        if not user:
            return send(401, {"error": "Sign in with your agent account to review a contract."})
        user_id = str(uuid.UUID(user["id"]))
        if not _contract_review_role(user_id):
            return send(403, {"error": "An agent account is required to review a contract."})
        if status_only:
            return send(200, {"available": True, **({"contractTermReviewVersion": 1} if _contract_terms_enabled() else {}), **({"contractUploadVersion": 1, "maxPdfBytes": contract_review_uploads.MAX_BYTES, "directMaxPdfBytes": contract_ai_review.MAX_PDF_BYTES, "maxPdfPages": contract_ai_review.MAX_PDF_PAGES} if _large_contract_uploads_enabled() else {})})
        if request.headers.get("X-HOF-Contract-Consent") != "true":
            return send(400, {"error": "Confirm permission to share this PDF with Gemini."})
        term_version = request.headers.get('X-HOF-Contract-Term-Review')
        if term_version not in {None, '1'}:
            return send(400, {'error': 'Choose a supported PDF term review version.'})
        include_offer_terms = term_version == '1'
        if include_offer_terms and not _contract_terms_enabled():
            return send(409, {'error': 'PDF term review is unavailable. Reopen the review workspace before continuing.'})
        content_type = request.headers.get("Content-Type", "").split(";", 1)[0].strip().lower()
        if content_type == 'application/json':
            return _contract_upload_json(request, user_id, include_offer_terms=include_offer_terms)
        if content_type != "application/pdf":
            return send(415, {"error": "Choose a PDF to review."})
        try:
            length = int(request.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if not 1 <= length <= contract_ai_review.MAX_PDF_BYTES:
            return send(413, {"error": "Choose a PDF up to 3 MB."})
        body = request.rfile.read(length)
        if len(body) != length:
            return send(400, {"error": "The PDF did not upload completely. Try again."})
        try:
            pages = contract_ai_review.pdf_page_count(body)
        except ValueError as exc:
            return send(400, {"error": str(exc)})
        if not _contract_review_allowance(user_id):
            return send(429, {"error": "The contract review limit was reached. Try again later."})
        result = _review_contract_pdf(
            user_id, body, pages, include_offer_terms=include_offer_terms, api_key=os.environ["GEMINI_API_KEY"].strip()
        )
    except contract_ai_review.ReviewBudgetExceeded as exc:
        return send(413, {"error": str(exc)})
    except Exception:
        return send(503, {"error": "The contract review could not finish. Try again later."})
    return send(200, result)


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path.partition("?")[2] == 'mode=contract-review-cleanup':
            return _contract_upload_cleanup(self)
        if self.path.partition("?")[2] == CONTRACT_REVIEW_QUERY:
            return _uploaded_contract_review(self, status_only=True)
        return self.send_error(501, "Unsupported method")

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-HOF-Contract-Consent, X-HOF-Contract-Term-Review")
        self.end_headers()

    def do_POST(self):
        if self.path.partition("?")[2] == CONTRACT_REVIEW_QUERY:
            return _uploaded_contract_review(self)
        try:
            length = int(self.headers.get("Content-Length", "0") or "0")
            if length <= 0 or length > MAX_BODY_BYTES:
                return _json_response(self, 400, {"error": "Invalid request size."})
            raw = self.rfile.read(length)
            payload = json.loads(raw.decode("utf-8"))
            if payload.get("action") == "save_snapshot":
                user = _verified_user(self.headers.get("Authorization", ""))
                if not user:
                    return _json_response(self, 401, {"error": "Sign in before saving an AI review snapshot."})
                snapshot = _parse_snapshot(json.dumps(payload.get("snapshot") or {}).encode("utf-8"))
                return _json_response(self, 201, {"ok": True, "review": _save_snapshot(user, snapshot)})
            if payload.get("action") == "list_snapshots":
                user = _verified_user(self.headers.get("Authorization", ""))
                if not user:
                    return _json_response(self, 401, {"error": "Sign in before loading AI review history."})
                return _json_response(self, 200, {"ok": True, "reviews": _list_snapshots(user, payload.get("limit", 12))})
            offer = payload.get("offer") or payload
            if not isinstance(offer, dict):
                return _json_response(self, 400, {"error": "Missing offer object."})

            # The rules-based review is useful to every visitor and has no
            # per-request model cost.  The expanded model review is a
            # signed-in workspace benefit: it keeps a public endpoint from
            # being used to spend the product's model budget while giving an
            # interested buyer or agent a clear reason to create an account.
            # Verify the bearer token server-side; merely receiving an
            # Authorization header is not enough to unlock the paid call.
            user = _verified_user(self.headers.get("Authorization", ""))
            if not user:
                fallback = _rules_fallback(offer)
                return _json_response(self, 200, {
                    **fallback,
                    "source": "rules_fallback_sign_in_required",
                    "aiAccess": "sign_in_required",
                })

            # A public-web lookup is intentionally a separate, deployment-
            # controlled capability. It is not MLS data and must never be
            # silently treated as such.  It is reached only after a session
            # is verified, so an anonymous caller cannot trigger grounded
            # model traffic by setting this flag.
            include_public_context = payload.get("includePublicPropertyContext") is True
            property_context = _select_property_context(
                offer,
                include_public_context=include_public_context,
            )
            fallback = _rules_fallback(offer, property_context)

            if not GEMINI_API_KEY:
                return _json_response(self, 200, {**fallback, "source": "rules_fallback_no_api_key"})

            prompt = {
                "role": "HomeOfferFlow AI Offer Competitiveness Review",
                "instructions": [
                    "Review a Texas residential resale purchase offer for educational OFFER COMPETITIVENESS feedback.",
                    "The score is NOT a contract-quality score. It is how attractive or competitive this offer appears for THIS property in THIS market.",
                    "Market leverage is the primary driver. DOM, price reductions, active status, listing remarks, seller motivation, and buyer/seller leverage should materially affect the score.",
                    "The same offer should score much lower on a fresh/hot listing than on a stale listing with reductions or seller-motivation signals.",
                    "Do not anchor on generic Texas contract norms. Market data drives the score; contract terms adjust it.",
                    "First determine seller leverage: strong seller advantage, seller advantage, balanced/unknown, buyer advantage, or strong buyer advantage.",
                    "Then score the offer relative to that leverage.",
                    "For strong seller advantage: penalize long option periods, contingencies, concessions, low earnest money, weak financing, and below-list offers more heavily.",
                    "For buyer advantage: tolerate reasonable concessions, inspection time, and negotiation terms more if DOM/reductions/motivation support it.",
                    "If market data is missing or low-confidence, clearly say the score is limited, but do NOT automatically cap or depress the score when entered terms are strongly seller-favorable.",
                    "Strong seller-favorable terms can score in the 80s even without DOM/listing history; market data changes confidence and property-specific fit.",
                    "Do not provide legal advice, brokerage advice, fiduciary advice, steering, valuation advice, or a guarantee of acceptance.",
                    "Use cautious language: may, commonly, often, consider, confirm, verify.",
                    "For homebuyer userType: make the market reasoning, score, and improvement suggestions clear and practical.",
                    "For agent userType: de-emphasize the score; focus on market leverage, risk review, missing items, and client strategy checks.",
                    "For investor userType: focus on deal-term clarity, contingencies, speed, seller net, and closing certainty.",
                    "Return components: contractQuality, competitiveness, closingCertainty, buyerProtection, and marketFit as 1-100 integers that explain the score.",
                    "In marketContext, lead with market evidence such as DOM, price reductions, listing status, and seller motivation if available.",
                    "Keep each risk/strength/suggestion under 140 characters when possible."
                ],
                "offer": offer,
                "propertyContext": property_context,
                "reviewDateUtc": datetime.now(timezone.utc).isoformat()
            }

            request_body = {
                "contents": [{"parts": [{"text": json.dumps(prompt, ensure_ascii=False)}]}],
                "generationConfig": {
                    # The fixed response schema is intentionally concise. A
                    # 1,200-token ceiling leaves room for all review sections
                    # while avoiding needless output cost on every request.
                    "maxOutputTokens": 1200,
                    "responseMimeType": "application/json",
                    "responseSchema": RESPONSE_SCHEMA
                }
            }

            try:
                resp = _post_gemini(GEMINI_MODEL, request_body, timeout=18.0)
            except httpx.HTTPError:
                return _json_response(self, 200, {**fallback, "source": "rules_fallback_gemini_error",
                    "gemini_error": "Offer Review could not reach the AI provider."})
            if resp.status_code >= 400:
                return _json_response(self, 200, {**fallback, "source": "rules_fallback_gemini_error",
                    "gemini_error": "The AI provider could not complete the offer review."})

            try:
                review = json.loads(_gemini_candidate_text(resp.json()))
            except ValueError:
                return _json_response(self, 200, {**fallback, "source": "rules_fallback_parse_error"})

            review = _normalize_live_review(review, fallback, property_context)
            market_text = " ".join(review.get("marketContext") or []).lower()
            concrete_market = any(term in market_text for term in ["days on market", "dom", "price reduction", "list price", "multiple offer", "active", "pending", "seller motivation", "reduced"])
            if fallback.get("score", 0) >= 78 and review["score"] < fallback["score"] - 8 and not concrete_market:
                review["score"] = fallback["score"]
                review["summary"] = "Entered terms read seller-favorable. Live market context was limited, so the terms-calibrated score is shown."
                review["strengths"] = list(dict.fromkeys((fallback.get("strengths") or []) + (review.get("strengths") or [])[:2]))[:6]
                review["suggestions"] = list(dict.fromkeys((fallback.get("suggestions") or []) + (review.get("suggestions") or [])[:2]))[:6]
                review["marketMode"] = fallback.get("marketMode") or review.get("marketMode")
            # _normalize_live_review above already bounds components and applies
            # HomeOfferFlow's approved disclaimer and text limits.
            review["source"] = _review_source_for_property_context(property_context)
            review["model"] = GEMINI_MODEL
            review["propertyContext"] = property_context

            if property_context.get("sources"):
                source_lines = [f"Public source: {s.get('title') or s.get('url')}" for s in property_context.get("sources", [])[:3]]
                existing = review.get("marketContext") or []
                review["marketContext"] = (existing + source_lines)[:8]

            return _json_response(self, 200, review)
        except Exception as exc:
            return _json_response(self, 500, {"error": str(exc)[:500]})
