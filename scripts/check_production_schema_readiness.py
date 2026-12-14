#!/usr/bin/env python3
"""Fail closed unless production Supabase satisfies the release schema contract."""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from urllib.parse import urlencode, quote


REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))
from scripts.check_custom_package_schema_snapshot import compare as compare_custom_package_schema
from scripts.check_signing_source_schema_snapshot import compare as compare_signing_source_schema
from scripts.check_disclosure_signing_schema_snapshot import compare as compare_disclosure_signing_schema
from scripts.check_native_cancellation_schema_snapshot import compare as compare_cancellation_schema
from scripts.check_contract_upload_schema_snapshot import compare as compare_upload_schema
from scripts.check_subscription_checkout_schema_snapshot import compare as compare_checkout_schema
from scripts.check_store_purchase_schema_snapshot import compare as compare_store_purchase_schema

CUSTOM_PACKAGE_CONTRACT = REPO_ROOT / "scripts/qa/contracts/custom_document_package.schema.json"
SIGNING_SOURCE_CONTRACT = REPO_ROOT / "scripts/qa/contracts/signing_source_reservations.schema.json"
DISCLOSURE_SIGNING_CONTRACT = REPO_ROOT / "scripts/qa/contracts/disclosure_signing_reservations.schema.json"
CANCELLATION_CONTRACT = REPO_ROOT / "scripts/contracts/native_cancellation.schema.json"
UPLOAD_CONTRACT = REPO_ROOT / "scripts/contracts/contract_upload.schema.json"
CHECKOUT_CONTRACT = REPO_ROOT / "scripts/contracts/subscription_checkout.schema.json"
STORE_PURCHASE_CONTRACT = REPO_ROOT / "scripts/contracts/store_purchase.schema.json"


EXPECTED_CONTRACT = "homeofferflow-release-schema-v2"
URL_KEYS = ("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL", "VITE_SUPABASE_URL")
SERVICE_KEY_KEYS = (
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_SERVICE_KEY",
    "SUPABASE_SECRET_KEY",
)


def parse_env_file(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip()
        if value[:1] == value[-1:] and value[:1] in {"'", '"'}:
            value = value[1:-1]
        if key:
            values[key] = value
    return values


def first_value(names: tuple[str, ...], values: dict[str, str]) -> str:
    for name in names:
        value = str(os.environ.get(name) or "").strip()
        if value:
            return value
    for name in names:
        value = str(values.get(name) or "").strip()
        if value:
            return value
    return ""


def request_headers(service_key: str) -> dict[str, str]:
    headers = {
        "apikey": service_key,
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": "HomeOfferFlow-production-schema-check/1",
    }
    # Supabase's modern sb_secret_* keys are API keys, not JWTs. Sending one as
    # a bearer token makes the Data API reject an otherwise valid request with
    # HTTP 401. Legacy service_role JWTs still require the bearer header.
    if not service_key.startswith(("sb_secret_", "sb_publishable_")):
        headers["Authorization"] = f"Bearer {service_key}"
    return headers


def fetch_readiness(url: str, service_key: str) -> dict:
    endpoint = f"{url.rstrip('/')}/rest/v1/rpc/hof_seller_disclosure_schema_readiness"
    request = Request(
        endpoint,
        data=b"{}",
        method="POST",
        headers=request_headers(service_key),
    )
    with urlopen(request, timeout=30) as response:  # noqa: S310 - configured Supabase URL
        payload = json.load(response)
    if not isinstance(payload, dict):
        raise ValueError("readiness RPC returned a non-object response")
    if payload.get("ready") is True:
        # Probe columns without reading any application row or exposing contacts.
        columns = "onboarding_public_contact_name,onboarding_public_contact_phone,onboarding_public_description,onboarding_public_headshot_url"
        probe = Request(f"{url.rstrip('/')}/rest/v1/hof_partner_leads?select={columns}&limit=0",
                        headers=request_headers(service_key), method="GET")
        with urlopen(probe, timeout=30) as response:
            if json.load(response) != []:
                raise ValueError("public partner schema probe did not return an empty list")
        # Verify the exact disclosure release columns without reading any row.
        probe = Request(f"{url.rstrip('/')}/rest/v1/hof_seller_disclosure_review_links?select=questionnaire_enabled,review_content_revision,review_render_revision&limit=0",
                        headers=request_headers(service_key), method="GET")
        with urlopen(probe, timeout=30) as response:
            if json.load(response) != []:
                raise ValueError("disclosure schema probe did not return an empty list")
        purchase = Request(f"{url.rstrip('/')}/rest/v1/rpc/hof_purchase_disclosure_schema_readiness",
                           data=b'{}', headers=request_headers(service_key), method='POST')
        with urlopen(purchase, timeout=30) as response:
            purchase_contract = json.load(response)
        if not isinstance(purchase_contract, dict) or purchase_contract.get('contract') != 'homeofferflow-purchase-disclosure-v1':
            raise ValueError('purchase disclosure readiness contract is unavailable')
        if purchase_contract.get('ready') is not True:
            payload['ready'] = False
            payload['missing'] = [*(payload.get('missing') or []),
                *purchase_contract.get('missing', []), 'purchase-disclosure:not-ready']
        probe = Request(f"{url.rstrip('/')}/rest/v1/hof_seller_disclosure_drafts?select=signature_offer_id&limit=0",
                        headers=request_headers(service_key), method='GET')
        with urlopen(probe, timeout=30) as response:
            if json.load(response) != []:
                raise ValueError('purchase disclosure schema probe did not return an empty list')
        rental = Request(f"{url.rstrip('/')}/rest/v1/rpc/hof_rental_source_schema_readiness",
                         data=b'{}', headers=request_headers(service_key), method='POST')
        with urlopen(rental, timeout=30) as response:
            rental_contract = json.load(response)
        if not isinstance(rental_contract, dict) or rental_contract.get('contract') != 'homeofferflow-rental-source-schema-v1':
            raise ValueError('rental source readiness contract is unavailable')
        if rental_contract.get('ready') is not True or rental_contract.get('missing') != []:
            payload['ready'] = False
            payload['missing'] = [*(payload.get('missing') or []),
                *(rental_contract.get('missing') or []), 'rental-source:not-ready']
        listing_creation = Request(
            f"{url.rstrip('/')}/rest/v1/rpc/hof_listing_workspace_creation_schema_ready",
            data=b'{}', headers=request_headers(service_key), method='POST',
        )
        with urlopen(listing_creation, timeout=30) as response:
            if json.load(response) is not True:
                payload['ready'] = False
                payload['missing'] = [*(payload.get('missing') or []), 'listing-workspace-creation:not-ready']
        # The existing disclosure wrapper can be ready before TXR-1101 is
        # admitted. Require the capability in the core v1 response as well.
        sale_listing = Request(
            f"{url.rstrip('/')}/rest/v1/rpc/hof_release_schema_readiness",
            data=b'{}', headers=request_headers(service_key), method='POST',
        )
        with urlopen(sale_listing, timeout=30) as response:
            core = json.load(response)
        if (not isinstance(core, dict) or core.get('contract') != 'homeofferflow-release-schema-v1'
                or core.get('ready') is not True or core.get('missing') != []
                or core.get('sale_listing_ready') is not True):
            payload['ready'] = False
            payload['missing'] = [*(payload.get('missing') or []), 'sale-listing-txr1101:not-ready']
        if not isinstance(core, dict) or core.get('lease_listing_ready') is not True:
            payload['ready'] = False
            payload['missing'] = [*(payload.get('missing') or []), 'lease-listing-txr1102:not-ready']
        if payload.get('ready') is True:
            package_probe = Request(
                f"{url.rstrip('/')}/rest/v1/rpc/hof_custom_document_package_schema_snapshot",
                data=b'{}', headers=request_headers(service_key), method='POST',
            )
            with urlopen(package_probe, timeout=30) as response:
                snapshot = json.load(response)
            differences = compare_custom_package_schema(snapshot, json.loads(CUSTOM_PACKAGE_CONTRACT.read_text()))
            if differences:
                payload['ready'] = False
                payload['missing'] = [*(payload.get('missing') or []),
                    *('custom-package:' + item for item in differences)]
        if payload.get('ready') is True:
            source_probe = Request(
                f"{url.rstrip('/')}/rest/v1/rpc/hof_signing_source_reservation_schema_snapshot",
                data=b'{}', headers=request_headers(service_key), method='POST',
            )
            with urlopen(source_probe, timeout=30) as response:
                source_snapshot = json.load(response)
            differences = compare_signing_source_schema(source_snapshot, json.loads(SIGNING_SOURCE_CONTRACT.read_text()))
            if differences:
                payload['ready'] = False
                payload['missing'] = [*(payload.get('missing') or []),
                    *('signing-sources:' + item for item in differences)]
        if payload.get('ready') is True:
            disclosure_probe = Request(
                f"{url.rstrip('/')}/rest/v1/rpc/hof_disclosure_signing_reservation_schema_snapshot",
                data=b'{}', headers=request_headers(service_key), method='POST',
            )
            with urlopen(disclosure_probe, timeout=30) as response:
                disclosure_snapshot = json.load(response)
            differences = compare_disclosure_signing_schema(
                disclosure_snapshot, json.loads(DISCLOSURE_SIGNING_CONTRACT.read_text()))
            if differences:
                payload['ready'] = False
                payload['missing'] = [*(payload.get('missing') or []),
                    *('disclosure-signing:' + item for item in differences)]
    if payload.get('ready') is True:
        # Checkout coordination is mandatory, not an optional activation flag.
        # Probe only catalog metadata; never create/close an intent in preflight.
        checkout_probe = Request(url.rstrip('/') + '/rest/v1/rpc/hof_subscription_checkout_schema_snapshot',
                                 data=b'{}', method='POST', headers=request_headers(service_key))
        with urlopen(checkout_probe, timeout=30) as response:
            checkout_snapshot = json.load(response)
        differences = compare_checkout_schema(checkout_snapshot, json.loads(CHECKOUT_CONTRACT.read_text()))
        if differences:
            payload['ready'] = False
            payload['missing'] = [*(payload.get('missing') or []),
                *('subscription-checkout:' + item for item in differences)]
    if payload.get('ready') is True:
        store_probe = Request(url.rstrip('/') + '/rest/v1/rpc/hof_store_purchase_schema_snapshot',
                              data=b'{}', method='POST', headers=request_headers(service_key))
        with urlopen(store_probe, timeout=30) as response:
            store_snapshot = json.load(response)
        differences = compare_store_purchase_schema(store_snapshot, json.loads(STORE_PURCHASE_CONTRACT.read_text()))
        if differences:
            payload['ready'] = False
            payload['missing'] = [*(payload.get('missing') or []), *('store-purchase:' + item for item in differences)]
    return payload


def cancellation_enabled(values: dict[str, str]) -> bool:
    # An explicitly empty process value disables the feature even when a pulled
    # file says true, matching the application's environment interpretation.
    value = os.environ.get('ENABLE_NATIVE_BILLING_CANCELLATION', values.get('ENABLE_NATIVE_BILLING_CANCELLATION', ''))
    return str(value).strip().lower() in {'1', 'true', 'yes', 'on'}


def fetch_cancellation_readiness(url: str, service_key: str) -> list[str]:
    request = Request(url.rstrip('/') + '/rest/v1/rpc/hof_native_cancellation_schema_snapshot',
                      data=b'{}', method='POST', headers=request_headers(service_key))
    with urlopen(request, timeout=30) as response:
        snapshot = json.load(response)
    return compare_cancellation_schema(snapshot, json.loads(CANCELLATION_CONTRACT.read_text()))


def configured_value(name: str, values: dict[str, str]) -> str:
    return str(os.environ.get(name, values.get(name, '')))


def large_uploads_requested(values: dict[str, str]) -> bool:
    return configured_value('ENABLE_GEMINI_CONTRACT_LARGE_UPLOADS', values) == 'true'


def review_key_configured(values: dict[str, str]) -> bool:
    """Verify redacted production secrets by metadata, never request their value."""
    key = configured_value('GEMINI_API_KEY', values).strip()
    if key and key != '[SENSITIVE]':
        return True
    # Explicit process overrides remain authoritative, including empty values.
    if 'GEMINI_API_KEY' in os.environ:
        return False
    token = os.environ.get('VERCEL_TOKEN', '').strip()
    project = os.environ.get('VERCEL_PROJECT_ID', '')
    team = os.environ.get('VERCEL_ORG_ID', '')
    if not token or not project.startswith('prj_') or not team.startswith('team_'):
        return False
    query = urlencode({'teamId': team, 'decrypt': 'false'})
    request = Request(
        f'https://api.vercel.com/v10/projects/{quote(project, safe="")}/env?{query}',
        headers={'Authorization': f'Bearer {token}', 'Accept': 'application/json'},
        method='GET',
    )
    with urlopen(request, timeout=30) as response:
        payload = json.load(response)
    if not isinstance(payload, dict) or not isinstance(payload.get('envs'), list):
        return False
    matches = [row for row in payload['envs'] if isinstance(row, dict)
               and row.get('key') == 'GEMINI_API_KEY'
               and isinstance(row.get('target'), list) and 'production' in row['target']
               and not row.get('gitBranch') and not row.get('customEnvironmentIds')]
    return len(matches) == 1 and matches[0].get('type') == 'sensitive'



def upload_configuration_ready(values: dict[str, str]) -> bool:
    cleanup_secret = configured_value('CRON_SECRET', values)
    if (configured_value('ENABLE_GEMINI_CONTRACT_REVIEW', values) != 'true'
            or not review_key_configured(values)
            or len(cleanup_secret) < 32 or any(not 33 <= ord(char) <= 126 for char in cleanup_secret)):
        return False
    config = json.loads((REPO_ROOT / 'vercel.json').read_text())
    if not isinstance(config, dict) or not isinstance(config.get('crons'), list):
        return False
    jobs = [row for row in config.get('crons', []) if isinstance(row, dict)
            and row.get('path') == '/api/ai-offer-review?mode=contract-review-cleanup']
    return len(jobs) == 1 and jobs[0].get('schedule') == '0 6 * * *'


def fetch_upload_readiness(url: str, service_key: str) -> list[str]:
    request = Request(url.rstrip('/') + '/rest/v1/rpc/hof_contract_upload_schema_snapshot',
                      data=b'{}', method='POST', headers=request_headers(service_key))
    with urlopen(request, timeout=30) as response:
        snapshot = json.load(response)
    differences = compare_upload_schema(snapshot, json.loads(UPLOAD_CONTRACT.read_text()))
    if differences:
        return differences
    # Storage's own API is authoritative for versioning. Missing catalog columns
    # or an omitted response field cannot establish that no versions are retained.
    bucket = Request(url.rstrip('/') + '/storage/v1/bucket/contract-review-uploads',
                     method='GET', headers=request_headers(service_key))
    with urlopen(bucket, timeout=30) as response:
        metadata = json.load(response)
    if (not isinstance(metadata, dict) or metadata.get('id') != 'contract-review-uploads'
            or metadata.get('public') is not False or type(metadata.get('file_size_limit')) is not int
            or metadata['file_size_limit'] != 20971520 or metadata.get('allowed_mime_types') != ['application/pdf']):
        return ['storage_bucket_configuration']
    if metadata.get('versioning_status') != 'DISABLED':
        return ['storage_versioning_unverified']
    return []


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--env-file", type=Path)
    args = parser.parse_args(argv)

    file_values: dict[str, str] = {}
    if args.env_file:
        if not args.env_file.is_file():
            print("Production schema check blocked: environment file is missing", file=sys.stderr)
            return 2
        file_values = parse_env_file(args.env_file)

    url = first_value(URL_KEYS, file_values)
    service_key = first_value(SERVICE_KEY_KEYS, file_values)
    if not url or not service_key:
        print(
            "Production schema check blocked: Supabase URL or service credential is unavailable",
            file=sys.stderr,
        )
        return 2

    try:
        payload = fetch_readiness(url, service_key)
    except (HTTPError, URLError, OSError, ValueError, json.JSONDecodeError):
        print("Production schema check blocked: database readiness could not be verified", file=sys.stderr)
        return 2

    contract = payload.get("contract")
    missing = payload.get("missing")
    if contract != EXPECTED_CONTRACT or payload.get("ready") is not True or missing != []:
        safe_missing = missing if isinstance(missing, list) else ["invalid readiness response"]
        print(
            "Production schema check blocked: required database capabilities are missing: "
            + ", ".join(str(item) for item in safe_missing),
            file=sys.stderr,
        )
        return 1

    if cancellation_enabled(file_values):
        secret = first_value(('STRIPE_SECRET_KEY',), file_values)
        if not 32 <= len(secret) <= 512:
            print('Production schema check blocked: cancellation requires the existing STRIPE_SECRET_KEY configuration', file=sys.stderr)
            return 2
        try:
            differences = fetch_cancellation_readiness(url, service_key)
        except (HTTPError, URLError, OSError, ValueError, json.JSONDecodeError):
            print('Production schema check blocked: native cancellation schema could not be verified', file=sys.stderr)
            return 2
        if differences:
            # Comparator labels are fixed schema keys, never server content.
            print('Production schema check blocked: native cancellation differs: ' + ', '.join(differences), file=sys.stderr)
            return 1
    if large_uploads_requested(file_values):
        try:
            if not upload_configuration_ready(file_values):
                print('Production schema check blocked: large uploads require review configuration, CRON_SECRET and the existing cleanup schedule', file=sys.stderr)
                return 2
            differences = fetch_upload_readiness(url, service_key)
        except (HTTPError, URLError, OSError, ValueError, TypeError, json.JSONDecodeError):
            print('Production schema check blocked: large-upload storage/schema could not be verified', file=sys.stderr)
            return 2
        if differences:
            print('Production schema check blocked: large uploads differ: ' + ', '.join(differences), file=sys.stderr)
            return 1
    print(f"Production Supabase schema is ready ({EXPECTED_CONTRACT}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
