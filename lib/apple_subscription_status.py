"""Fresh, bounded, read-only Apple subscription evidence. Never grants access.

No route, webhook, purchase, subscription update, retry or cache fallback. A future
coordinator must combine this with immutable ownership and purchase reservation.
"""
from dataclasses import dataclass
from email.utils import parsedate_to_datetime
import json as jsonlib
import os
import re
import time

import httpx
import jwt
from cryptography.hazmat.primitives.asymmetric import ec
from appstoreserverlibrary.api_client import AppStoreServerAPIClient
from appstoreserverlibrary.models.Environment import Environment
from lib import apple_transaction_verification as receipts
from lib.store_purchase_ownership import AppleOwnershipBinding, _identity

MAX_STATUS_BYTES = 512 * 1024
HOSTS = {'Production': 'https://api.storekit.apple.com', 'Sandbox': 'https://api.storekit-sandbox.apple.com'}


class AppleStatusError(ValueError):
    def __init__(self):
        super().__init__('Current Apple subscription could not be verified. No access was changed.')


@dataclass(frozen=True, repr=False)
class AppleSubscriptionSnapshot:
    user_id: str
    environment: str
    original_transaction_id: str
    transaction_id: str
    product_id: str
    billing: str
    state: str
    provider_allows_access: bool
    access_until_ms: int | None
    auto_renew_enabled: bool
    checked_at_ms: int

    @property
    def production_access_eligible(self):
        return self.environment == 'Production' and self.provider_allows_access

    @property
    def access_granted(self):
        return False

    def __repr__(self):
        return 'AppleSubscriptionSnapshot(access_granted=False)'


class _StatusClient(AppStoreServerAPIClient):
    """Pinned SDK routing/key handling with strict transport and original JSON types."""
    def _generate_token(self):
        # Apple's current API contract includes iat; SDK3.1.2 omits it. Retain its
        # loaded signing key/routing, explicitly include all required JWT claims.
        now = int(time.time())
        return jwt.encode({'bid': receipts.BUNDLE_ID, 'iss': self._issuer_id, 'aud': 'appstoreconnect-v1',
                           'iat': now, 'exp': now + 300}, self._signing_key, algorithm='ES256', headers={'kid': self._key_id})

    def _execute_request(self, method, url, params, headers, json, data):
        expected = self._get_full_url('/inApps/v1/subscriptions/' + self._original_id)
        if method != 'GET' or url != expected or params or json is not None or data is not None:
            raise AppleStatusError()
        request_headers = {**headers, 'Cache-Control': 'no-store, no-cache', 'Pragma': 'no-cache', 'Accept-Encoding': 'identity'}
        started = time.monotonic()
        with httpx.stream('GET', expected, headers=request_headers, timeout=15.0, follow_redirects=False) as response:
            if response.status_code != 200 or response.headers.get('content-type', '').split(';')[0].strip().lower() != 'application/json':
                raise AppleStatusError()
            if response.headers.get('content-encoding', '') not in ('', 'identity'):
                raise AppleStatusError()
            date = parsedate_to_datetime(response.headers.get('date', ''))
            if date.tzinfo is None or abs(date.timestamp() - time.time()) > 300:
                raise AppleStatusError()
            length = response.headers.get('content-length')
            if length is not None and (not re.fullmatch(r'[0-9]{1,9}', length) or int(length) > MAX_STATUS_BYTES):
                raise AppleStatusError()
            body = bytearray()
            for chunk in response.iter_bytes(chunk_size=65536):
                if len(body) + len(chunk) > MAX_STATUS_BYTES or time.monotonic() - started > 20:
                    raise AppleStatusError()
                body.extend(chunk)
            if length is not None and int(length) != len(body):
                raise AppleStatusError()
            value = jsonlib.loads(body, object_pairs_hook=receipts._unique_object,
                                  parse_constant=lambda _: (_ for _ in ()).throw(AppleStatusError()))
            return httpx.Response(200, json=value)

    def _parse_response(self, status_code, headers, json_supplier, destination_class):
        # Avoid the SDK's cattrs converter coercing original status/body types.
        # json_supplier closes over the bounded response created above.
        return json_supplier()


def _client(settings, environment, original_id):
    key = settings.get('NATIVE_APPLE_API_PRIVATE_KEY')
    key_id = settings.get('NATIVE_APPLE_API_KEY_ID')
    issuer = _identity(settings.get('NATIVE_APPLE_API_ISSUER_ID'))
    if (not isinstance(key, str) or not 1 <= len(key) <= 10000
            or not isinstance(key_id, str) or not re.fullmatch(r'[A-Z0-9]{10}', key_id)):
        raise AppleStatusError()
    client = _StatusClient(key.encode(), key_id, issuer, receipts.BUNDLE_ID, Environment(environment))
    if (client._base_url != HOSTS[environment] or not isinstance(client._signing_key, ec.EllipticCurvePrivateKey)
            or not isinstance(client._signing_key.curve, ec.SECP256R1)):
        raise AppleStatusError()
    client._original_id = original_id
    return client


def _selected(response, environment, apple_id, original_id):
    if (not isinstance(response, dict) or response.get('bundleId') != receipts.BUNDLE_ID
            or response.get('environment') != environment
            or (apple_id is not None and (type(response.get('appAppleId')) is not int or response['appAppleId'] != apple_id))):
        raise AppleStatusError()
    groups = response.get('data')
    if not isinstance(groups, list) or not 1 <= len(groups) <= 20:
        raise AppleStatusError()
    matches, seen_groups, seen_ids, total = [], set(), set(), 0
    for group in groups:
        if not isinstance(group, dict):
            raise AppleStatusError()
        group_id = group.get('subscriptionGroupIdentifier')
        if not isinstance(group_id, str) or not re.fullmatch(r'[1-9][0-9]{0,39}', group_id) or group_id in seen_groups:
            raise AppleStatusError()
        seen_groups.add(group_id)
        entries = group.get('lastTransactions')
        if not isinstance(entries, list):
            raise AppleStatusError()
        total += len(entries)
        if total > 100:
            raise AppleStatusError()
        for entry in entries:
            if not isinstance(entry, dict):
                raise AppleStatusError()
            identity = entry.get('originalTransactionId')
            if not isinstance(identity, str) or not re.fullmatch(r'[1-9][0-9]{0,39}', identity) or identity in seen_ids:
                raise AppleStatusError()
            seen_ids.add(identity)
            if identity == original_id:
                matches.append(entry)
    if len(matches) != 1:
        raise AppleStatusError()
    item = matches[0]
    if type(item.get('status')) is not int or item['status'] not in (1, 2, 3, 4, 5):
        raise AppleStatusError()
    return item


def read_current_subscription(user_id, binding, *, env=None):
    """Read current provider evidence for one durable server-owned association."""
    try:
        settings = dict(os.environ if env is None else env)
        environment, apple_id, _ = receipts._context(settings)
        owner = _identity(user_id)
        if (type(binding) is not AppleOwnershipBinding or binding.user_id != owner
                or binding.environment != environment or _identity(binding.app_account_token) != binding.app_account_token
                or not re.fullmatch(r'[1-9][0-9]{0,39}', binding.original_transaction_id)):
            raise AppleStatusError()
        started = time.monotonic()
        response = _client(settings, environment, binding.original_transaction_id).get_all_subscription_statuses(binding.original_transaction_id)
        item = _selected(response, environment, apple_id, binding.original_transaction_id)
        transaction = receipts.verify_transaction(item.get('signedTransactionInfo'), expected_app_account_token=binding.app_account_token, env=settings)
        if transaction.original_transaction_id != binding.original_transaction_id:
            raise AppleStatusError()
        renewal = receipts.verify_renewal_info(item.get('signedRenewalInfo'), expected_app_account_token=binding.app_account_token,
            expected_original_transaction_id=binding.original_transaction_id, expected_product_id=transaction.product_id, env=settings)
        now = int(time.time() * 1000)
        if time.monotonic() - started > 90:
            raise AppleStatusError()
        state, until = {1:'active', 2:'expired', 3:'billing_retry', 4:'grace_period', 5:'revoked'}[item['status']], None
        if transaction.revocation_ms is not None:
            state = 'revoked'
        elif transaction.is_upgraded:
            state = 'superseded'
        if state == 'active':
            if transaction.expires_ms <= now:
                raise AppleStatusError()
            until = transaction.expires_ms
        elif state == 'grace_period':
            if (renewal.in_billing_retry is not True or renewal.grace_expires_ms is None
                    or not transaction.expires_ms <= now < renewal.grace_expires_ms):
                raise AppleStatusError()
            until = renewal.grace_expires_ms
        return AppleSubscriptionSnapshot(owner, environment, binding.original_transaction_id, transaction.transaction_id,
            transaction.product_id, transaction.billing, state, state in ('active','grace_period'), until,
            renewal.auto_renew_enabled, now)
    except Exception:
        raise AppleStatusError() from None
