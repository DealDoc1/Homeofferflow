"""Persist current Apple proof and complete its reservation; no SDK/UI activation.

Dashboard/access and packet quota consume the shared effective subscription.
This receipt alone is not an access instruction. Discovery stays disabled until
the remaining eligibility/recovery/provider/device and release acceptance.
"""
from dataclasses import dataclass
from datetime import datetime, timezone
import os

from lib import apple_transaction_verification as receipts
from lib.apple_subscription_status import read_current_subscription
from lib.native_purchase_reservation import NativePurchaseReservation, _arguments
from lib.store_purchase_ownership import StoreAccountIdentity, _identity, bind_apple


class AppleCompletionError(ValueError):
    def __init__(self):
        super().__init__('Apple purchase completion could not be confirmed. Recover the existing purchase before trying again.')


@dataclass(frozen=True, repr=False)
class StoredAppleEntitlement:
    user_id: str
    intent_id: str
    environment: str
    original_transaction_id: str
    transaction_id: str
    product_id: str
    billing: str
    state: str
    valid_until: str | None
    checked_at: str
    applied: bool
    production_access_eligible: bool

    @property
    def access_granted(self):
        return False

    def __repr__(self):
        return 'StoredAppleEntitlement(access_granted=False)'


def _stamp(value):
    if not isinstance(value,str) or len(value)>40:
        raise AppleCompletionError()
    result=datetime.fromisoformat(value.replace('Z','+00:00'))
    if result.tzinfo is None:
        raise AppleCompletionError()
    return result


def _milliseconds(value):
    if value is None:
        return None
    if type(value) is not int:
        raise AppleCompletionError()
    return datetime.fromtimestamp(value/1000,timezone.utc).isoformat(timespec='milliseconds')


def complete(user_id, account, reservation, signed_transaction, rpc, *, env=None):
    """Verify actual receipt/status, then apply under a DB-issued check nonce.

    user_id is verified Auth; account/reservation originate from owned server RPCs.
    rpc is privileged server transport. No raw request status, score, product,
    expiry, subscription ID, token or entitlement boolean is accepted as authority.
    Lost responses never trigger an automatic RPC or purchase retry.
    """
    try:
        owner=_identity(user_id)
        settings=dict(os.environ if env is None else env)
        _arguments(owner,reservation)
        if (type(account) is not StoreAccountIdentity or account.user_id!=owner
                or type(reservation) is not NativePurchaseReservation or reservation.store!='apple'
                or reservation.environment!=settings.get('NATIVE_APPLE_ENVIRONMENT')
                or account.app_account_token!=reservation.app_account_token):
            raise AppleCompletionError()
        evidence=receipts.verify_transaction(signed_transaction,expected_app_account_token=account.app_account_token,env=settings)
        binding=bind_apple(owner,account,evidence,rpc,expected_environment=reservation.environment)
        return _apply_current(owner, reservation, binding, rpc, settings)
    except Exception:
        raise AppleCompletionError() from None


def _apply_current(owner, reservation, binding, rpc, settings):
    arguments = _arguments(owner, reservation)
    prepared=rpc('hof_prepare_apple_entitlement_check',{**arguments,'p_original':binding.original_transaction_id})
    if (not isinstance(prepared,dict) or type(prepared.get('appleEntitlementCheckVersion')) is not int
            or prepared['appleEntitlementCheckVersion']!=1 or prepared.get('userId')!=owner
            or prepared.get('intentId')!=reservation.intent_id or prepared.get('environment')!=reservation.environment
            or prepared.get('originalTransactionId')!=binding.original_transaction_id):
        raise AppleCompletionError()
    nonce=_identity(prepared.get('nonce'))
    if _stamp(prepared.get('startedAt')).timestamp()>datetime.now(timezone.utc).timestamp()+5:
        raise AppleCompletionError()
    snapshot=read_current_subscription(owner,binding,env=settings)
    result=rpc('hof_apply_apple_entitlement',{'p_owner':owner,'p_intent':reservation.intent_id,'p_nonce':nonce,
        'p_original':binding.original_transaction_id,'p_transaction':snapshot.transaction_id,'p_product':snapshot.product_id,
        'p_billing':snapshot.billing,'p_state':snapshot.state,'p_valid_until':_milliseconds(snapshot.access_until_ms),
        'p_auto_renew':snapshot.auto_renew_enabled,'p_checked_at':_milliseconds(snapshot.checked_at_ms)})
    expected={'storeEntitlementVersion':1,'userId':owner,'intentId':reservation.intent_id,
        'environment':snapshot.environment,'originalTransactionId':binding.original_transaction_id,
        'transactionId':snapshot.transaction_id,'productId':snapshot.product_id,'billing':snapshot.billing,'state':snapshot.state}
    if (not isinstance(result,dict) or type(result.get('storeEntitlementVersion')) is not int
            or any(result.get(key)!=value for key,value in expected.items()) or result.get('accessGranted') is not False
            or type(result.get('applied')) is not bool or type(result.get('productionAccessEligible')) is not bool
            or _stamp(result.get('checkedAt')).timestamp()!=snapshot.checked_at_ms/1000):
        raise AppleCompletionError()
    valid=result.get('validUntil')
    if (valid is None)!=(snapshot.access_until_ms is None):
        raise AppleCompletionError()
    if valid is not None and _stamp(valid).timestamp()!=snapshot.access_until_ms/1000:
        raise AppleCompletionError()
    eligible=snapshot.production_access_eligible and snapshot.access_until_ms>int(datetime.now(timezone.utc).timestamp()*1000)
    if result['productionAccessEligible'] is not eligible:
        raise AppleCompletionError()
    return StoredAppleEntitlement(owner,reservation.intent_id,snapshot.environment,binding.original_transaction_id,
        snapshot.transaction_id,snapshot.product_id,snapshot.billing,snapshot.state,valid,result['checkedAt'],
        result['applied'],result['productionAccessEligible'])


def refresh(user_id, account, reservation, binding, rpc, *, env=None):
    """Refresh only a DB-owned original; never bind new client receipt/ownership."""
    try:
        from lib.store_purchase_ownership import AppleOwnershipBinding, _receipt
        owner=_identity(user_id)
        settings=dict(os.environ if env is None else env)
        _arguments(owner,reservation)
        if (type(account) is not StoreAccountIdentity or account.user_id!=owner
                or type(binding) is not AppleOwnershipBinding or binding.user_id!=owner
                or reservation.store!='apple' or reservation.environment!=settings.get('NATIVE_APPLE_ENVIRONMENT')
                or binding.environment!=reservation.environment
                or binding.app_account_token!=account.app_account_token
                or account.app_account_token!=reservation.app_account_token):
            raise AppleCompletionError()
        _receipt(binding.first_receipt_sha256)
        return _apply_current(owner,reservation,binding,rpc,settings)
    except Exception:
        raise AppleCompletionError() from None
