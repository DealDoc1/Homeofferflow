"""Server-only immutable store ownership. No endpoint, charge or access grant.

user_id must come from verified Auth, rpc from the existing privileged server
transport, and Apple evidence from verify_transaction. Client flags/metadata are
never authority. A DB association is not fresh provider entitlement verification.
"""
from dataclasses import dataclass
from datetime import datetime, timezone, timedelta
import re
import os

from lib.agent_subscription import _probe_owner
from lib.apple_transaction_verification import VerifiedAppleTransactionEvidence, verify_transaction


class StoreOwnershipError(ValueError):
    def __init__(self):
        super().__init__('Store purchase ownership could not be verified. No access was changed.')


@dataclass(frozen=True, repr=False)
class StoreAccountIdentity:
    user_id: str
    app_account_token: str
    created_at: str

    def __repr__(self):
        return 'StoreAccountIdentity(private=True)'


@dataclass(frozen=True, repr=False)
class AppleOwnershipBinding:
    user_id: str
    app_account_token: str
    environment: str
    original_transaction_id: str
    first_receipt_sha256: str
    created_at: str

    @property
    def current_entitlement_verified(self):
        return False

    def __repr__(self):
        return 'AppleOwnershipBinding(current_entitlement_verified=False)'


def _identity(value):
    parsed = _probe_owner(value)
    if parsed != value:
        raise StoreOwnershipError()
    return parsed


def _receipt(value):
    if not isinstance(value, str) or not re.fullmatch(r'[a-f0-9]{64}', value):
        raise StoreOwnershipError()
    return value


def _common(value, version, owner, token=None):
    if (not isinstance(value, dict) or type(value.get(version)) is not int or value[version] != 1
            or type(value.get('created')) is not bool or value.get('userId') != owner):
        raise StoreOwnershipError()
    actual_token = _identity(value.get('appAccountToken'))
    if token is not None and actual_token != token:
        raise StoreOwnershipError()
    stamp = value.get('createdAt')
    if not isinstance(stamp, str) or len(stamp) > 40:
        raise StoreOwnershipError()
    date = datetime.fromisoformat(stamp.replace('Z', '+00:00'))
    if date.tzinfo is None or date > datetime.now(timezone.utc) + timedelta(minutes=5):
        raise StoreOwnershipError()
    return actual_token, stamp


def get_account(user_id, rpc):
    """One idempotent RPC; lost replies require an explicit same-owner retry."""
    try:
        owner = _identity(user_id)
        value = rpc('hof_get_or_create_store_account', {'p_owner': owner})
        token, stamp = _common(value, 'storeAccountVersion', owner)
        return StoreAccountIdentity(owner, token, stamp)
    except Exception:
        raise StoreOwnershipError() from None


def bind_apple(user_id, account, evidence, rpc, *, expected_environment):
    """Persist verified identity only. No automatic retry or receipt fallback.

    expected_environment is server configuration, never request authority. A
    future entitlement path MUST verify current status and coordinate purchases.
    """
    try:
        owner = _identity(user_id)
        if (type(account) is not StoreAccountIdentity or account.user_id != owner
                or type(evidence) is not VerifiedAppleTransactionEvidence
                or expected_environment not in ('Production', 'Sandbox')
                or evidence.environment != expected_environment
                or evidence.app_account_token != _identity(account.app_account_token)
                or not isinstance(evidence.original_transaction_id, str)
                or not re.fullmatch(r'[1-9][0-9]{0,39}', evidence.original_transaction_id)):
            raise StoreOwnershipError()
        proof = _receipt(evidence.receipt_sha256)
        value = rpc('hof_bind_apple_subscription_owner', {
            'p_owner': owner, 'p_app_account_token': account.app_account_token,
            'p_environment': expected_environment,
            'p_original_transaction_id': evidence.original_transaction_id, 'p_receipt_sha256': proof})
        token, stamp = _common(value, 'appleOwnershipVersion', owner, account.app_account_token)
        first_proof = _receipt(value.get('firstReceiptSha256'))
        if (value.get('environment') != expected_environment
                or value.get('originalTransactionId') != evidence.original_transaction_id
                or (value['created'] and first_proof != proof)):
            raise StoreOwnershipError()
        return AppleOwnershipBinding(owner, token, expected_environment, evidence.original_transaction_id, first_proof, stamp)
    except Exception:
        raise StoreOwnershipError() from None


def verify_and_bind_apple_identity(user_id, signed_transaction, rpc, *, env=None):
    """Use DB-owned token and actual Apple verification before the binding RPC.

    Creating/recovering the account mapping can succeed even if verification or
    binding later fails. Retain it: explicit retry uses the same identity. No
    automatic retry, purchase action, token reassignment or active access grant.
    """
    try:
        settings = os.environ if env is None else env
        environment = settings.get('NATIVE_APPLE_ENVIRONMENT')
        if environment not in ('Production', 'Sandbox'):
            raise StoreOwnershipError()
        account = get_account(user_id, rpc)
        evidence = verify_transaction(signed_transaction, expected_app_account_token=account.app_account_token, env=settings)
        return bind_apple(user_id, account, evidence, rpc, expected_environment=environment)
    except Exception:
        raise StoreOwnershipError() from None
