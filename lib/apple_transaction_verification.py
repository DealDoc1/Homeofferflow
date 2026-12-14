"""Apple-signed transaction identity evidence; NEVER a current entitlement.

Only server-owned configuration and an immutable server-owned appAccountToken
mapping may call this module. Current App Store status, durable ownership and
cross-provider purchase coordination are still required before granting access.
No route, purchase action, database write or client-selectable trust settings.
"""
import base64
from dataclasses import dataclass
from functools import lru_cache
import hashlib
import json
import os
from pathlib import Path
import re
import time
import uuid

from appstoreserverlibrary.models.Environment import Environment
from appstoreserverlibrary.signed_data_verifier import SignedDataVerifier
from lib.native_purchase_eligibility import products

BUNDLE_ID = 'com.homeofferflow.agent'
MAX_JWS_BYTES = 32768
ROOT_HASHES = {
    'AppleRootCA-G2.cer': 'c2b9b042dd57830e7d117dac55ac8ae19407d38e41d88f3215bc3a890444a050',
    'AppleRootCA-G3.cer': '63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179',
}


class AppleReceiptError(ValueError):
    def __init__(self):
        super().__init__('Apple purchase could not be verified. No access was changed.')


@dataclass(frozen=True, repr=False)
class VerifiedAppleTransactionEvidence:
    environment: str
    product_id: str
    billing: str
    transaction_id: str
    original_transaction_id: str
    app_account_token: str
    purchase_ms: int
    expires_ms: int
    signed_ms: int
    revocation_ms: int | None
    is_upgraded: bool
    receipt_sha256: str

    @property
    def current_entitlement_verified(self):
        return False

    def __repr__(self):
        return 'VerifiedAppleTransactionEvidence(current_entitlement_verified=False)'


@dataclass(frozen=True, repr=False)
class VerifiedAppleRenewalEvidence:
    auto_renew_enabled: bool
    in_billing_retry: bool | None
    grace_expires_ms: int | None
    signed_ms: int

    def __repr__(self):
        return 'VerifiedAppleRenewalEvidence(private=True)'


def _roots():
    folder = Path(__file__).with_name('apple_trust')
    result = []
    for name, expected in ROOT_HASHES.items():
        value = (folder / name).read_bytes()
        if hashlib.sha256(value).hexdigest() != expected:
            raise AppleReceiptError()
        result.append(value)
    return result


def _uuid(value):
    if not isinstance(value, str):
        raise AppleReceiptError()
    parsed = uuid.UUID(value)
    if not parsed.int or str(parsed) != value.lower():
        raise AppleReceiptError()
    return str(parsed)


@lru_cache(maxsize=2)
def _verifier(environment, apple_id):
    # Reuse Apple's bounded 15-minute verified-chain cache across receipts.
    return SignedDataVerifier(_roots(), True, Environment(environment), BUNDLE_ID, apple_id)


def _unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise AppleReceiptError()
        result[key] = value
    return result


def _verified_payload(signed_transaction):
    # Called ONLY after the official SDK has verified this exact JWS. Preserve
    # original JSON types: the SDK's model converter can coerce string numbers.
    part = signed_transaction.split('.')[1]
    raw = base64.b64decode(part + '=' * (-len(part) % 4), altchars=b'-_', validate=True)
    result = json.loads(raw, object_pairs_hook=_unique_object,
                        parse_constant=lambda _: (_ for _ in ()).throw(AppleReceiptError()))
    if not isinstance(result, dict):
        raise AppleReceiptError()
    return result


def _context(env):
    settings = os.environ if env is None else env
    environment = settings.get('NATIVE_APPLE_ENVIRONMENT')
    if environment not in ('Production', 'Sandbox'):
        raise AppleReceiptError()
    apple_id = settings.get('NATIVE_APPLE_APP_ID', '')
    if apple_id != '' and (not isinstance(apple_id, str) or not re.fullmatch(r'[1-9][0-9]{0,18}', apple_id)):
        raise AppleReceiptError()
    if environment == 'Production' and not apple_id:
        raise AppleReceiptError()
    product_map = {item['productId']: item['billing'] for item in products('apple', settings)}
    if not product_map:
        raise AppleReceiptError()
    return environment, int(apple_id) if apple_id else None, product_map


def _bounded_jws(value):
    if (not isinstance(value, str) or not 1 <= len(value) <= MAX_JWS_BYTES
            or not re.fullmatch(r'[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+', value)):
        raise AppleReceiptError()


def verify_transaction(signed_transaction, *, expected_app_account_token, env=None):
    """Verify signed identity using trusted server config; never grant access.

    NATIVE_APPLE_ENVIRONMENT must explicitly be Production or Sandbox. There is
    no test fallback or Xcode/local verification bypass. Production also requires
    the server's numeric NATIVE_APPLE_APP_ID. No server API key is needed here.
    The expected token MUST come from a server-owned immutable account mapping,
    never directly from the request or editable user metadata.
    """
    try:
        configured_environment, apple_id, product_map = _context(env)
        expected_token = _uuid(expected_app_account_token)
        _bounded_jws(signed_transaction)
        verifier = _verifier(configured_environment, apple_id)
        verifier.verify_and_decode_signed_transaction(signed_transaction)
        value = _verified_payload(signed_transaction)
        product_id = value.get('productId')
        if (value.get('bundleId') != BUNDLE_ID or value.get('environment') != configured_environment
                or not isinstance(product_id, str) or product_id not in product_map
                or value.get('type') != 'Auto-Renewable Subscription'
                or value.get('inAppOwnershipType') != 'PURCHASED'
                or type(value.get('quantity')) is not int or value['quantity'] != 1
                or _uuid(value.get('appAccountToken')) != expected_token):
            raise AppleReceiptError()
        for name in ('transactionId', 'originalTransactionId'):
            if not isinstance(value.get(name), str) or not re.fullmatch(r'[1-9][0-9]{0,39}', value[name]):
                raise AppleReceiptError()
        now_ms = int(time.time() * 1000)
        for name in ('purchaseDate', 'expiresDate', 'signedDate'):
            if type(value.get(name)) is not int or not 0 < value[name] <= 253402300799999:
                raise AppleReceiptError()
        if (value['purchaseDate'] > now_ms + 300000 or value['signedDate'] > now_ms + 300000
                or value['purchaseDate'] > value['signedDate'] + 300000
                or value['expiresDate'] <= value['purchaseDate']):
            raise AppleReceiptError()
        revoked = value.get('revocationDate')
        if revoked is not None and (type(revoked) is not int
                                   or not value['purchaseDate'] <= revoked <= now_ms + 300000):
            raise AppleReceiptError()
        upgraded = value.get('isUpgraded', False)
        if type(upgraded) is not bool:
            raise AppleReceiptError()
        return VerifiedAppleTransactionEvidence(
            configured_environment, product_id, product_map[product_id], value['transactionId'],
            value['originalTransactionId'], expected_token, value['purchaseDate'], value['expiresDate'],
            value['signedDate'], revoked, upgraded, hashlib.sha256(signed_transaction.encode()).hexdigest())
    except Exception:
        # No receipt, transaction/account ID, provider body or SDK cause in errors.
        raise AppleReceiptError() from None


def verify_renewal_info(signed_renewal, *, expected_app_account_token, expected_original_transaction_id,
                        expected_product_id, env=None):
    """Verify renewal JWS bound to an already verified owned transaction."""
    try:
        environment, apple_id, product_map = _context(env)
        token = _uuid(expected_app_account_token)
        if (not isinstance(expected_original_transaction_id, str)
                or not re.fullmatch(r'[1-9][0-9]{0,39}', expected_original_transaction_id)
                or expected_product_id not in product_map):
            raise AppleReceiptError()
        _bounded_jws(signed_renewal)
        _verifier(environment, apple_id).verify_and_decode_renewal_info(signed_renewal)
        value = _verified_payload(signed_renewal)
        if (value.get('environment') != environment or value.get('originalTransactionId') != expected_original_transaction_id
                or value.get('productId') != expected_product_id
                or type(value.get('autoRenewStatus')) is not int or value['autoRenewStatus'] not in (0, 1)
                or ('appAccountToken' in value and _uuid(value['appAccountToken']) != token)):
            raise AppleReceiptError()
        signed_ms, grace_ms, retry = value.get('signedDate'), value.get('gracePeriodExpiresDate'), value.get('isInBillingRetryPeriod')
        if (type(signed_ms) is not int or not 0 < signed_ms <= int(time.time() * 1000) + 300000
                or (grace_ms is not None and (type(grace_ms) is not int or not 0 < grace_ms <= 253402300799999))
                or (retry is not None and type(retry) is not bool)):
            raise AppleReceiptError()
        return VerifiedAppleRenewalEvidence(bool(value['autoRenewStatus']), retry, grace_ms, signed_ms)
    except Exception:
        raise AppleReceiptError() from None
