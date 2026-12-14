"""Refresh a saved owned Apple purchase; no client receipt, store action or retry."""
from datetime import datetime, timezone
import re

from lib import agent_subscription, apple_entitlement_completion as completion
from lib import apple_subscription_status as status, apple_transaction_verification as receipts
from lib.native_purchase_reservation import NativePurchaseReservation
from lib.store_purchase_ownership import StoreAccountIdentity, AppleOwnershipBinding, _identity, _receipt


class RecoveryError(ValueError):
    def __init__(self, status_code=503):
        self.status_code=status_code
        super().__init__({400:'Choose a valid saved purchase to refresh.',
            409:'Your saved purchase could not be matched. Restore the existing purchase in the app.',
            429:'Purchase verification is already running or temporarily limited. Wait before checking again.'
            }.get(status_code,'Apple purchase recovery could not be confirmed. No new purchase was started.'))


def request_intent(value):
    try:
        if (not isinstance(value,dict) or set(value) not in ({'nativeAppleRecoveryVersion'},{'nativeAppleRecoveryVersion','intentId'})
                or type(value['nativeAppleRecoveryVersion']) is not int or value['nativeAppleRecoveryVersion']!=1):
            raise ValueError()
        return _identity(value['intentId']) if 'intentId' in value else None
    except Exception:
        raise RecoveryError(400) from None


def _context(owner,intent,environment,value,settings):
    if (not isinstance(value,dict) or type(value.get('applePurchaseRecoveryVersion')) is not int
            or value['applePurchaseRecoveryVersion']!=1 or type(value.get('claimed')) is not bool):
        raise RecoveryError()
    if value['claimed'] is False:
        raise RecoveryError(429)
    if value.get('userId')!=owner or (intent is not None and value.get('intentId')!=intent) or value.get('environment')!=environment:
        raise RecoveryError()
    actual_intent=_identity(value.get('intentId'))
    token=_identity(value.get('appAccountToken'));lease=_identity(value.get('leaseToken'))
    now=datetime.now(timezone.utc)
    until=completion._stamp(value.get('leaseUntil'))
    created=completion._stamp(value.get('createdAt'));expires=completion._stamp(value.get('expiresAt'))
    started=completion._stamp(value.get('startedAt'))
    account_date=completion._stamp(value.get('accountCreatedAt'))
    ownership_date=completion._stamp(value.get('ownershipCreatedAt'))
    original=value.get('originalTransactionId')
    if (not isinstance(original,str) or not re.fullmatch(r'[1-9][0-9]{0,39}',original)
            or not isinstance(value.get('requestHash'),str) or not re.fullmatch(r'[a-f0-9]{64}',value['requestHash'])
            or not 0<(until-now).total_seconds()<=245 or (expires-created).total_seconds()!=86400
            or started<created or any((stamp-now).total_seconds()>5 for stamp in (created,started,account_date,ownership_date))):
        raise RecoveryError()
    configured={item['billing']:item['productId'] for item in receipts.products('apple',settings)}
    if value.get('billing') not in configured or value.get('productId')!=configured[value['billing']]:
        raise RecoveryError()
    account=StoreAccountIdentity(owner,token,value['accountCreatedAt'])
    reservation=NativePurchaseReservation(actual_intent,owner,value['requestHash'],token,'apple',environment,
        value['productId'],value['billing'],value['createdAt'],value['expiresAt'],value['startedAt'])
    binding=AppleOwnershipBinding(owner,token,environment,original,_receipt(value.get('firstReceiptSha256')),value['ownershipCreatedAt'])
    return account,reservation,binding,lease


def recover(user,request,rpc,*,env):
    """Auth supplies user; private DB RPC supplies context and limits BEFORE Apple.

    This cannot resolve a first attempt with no previously verified owned original.
    No missing proof, client boolean, timeout or lost reply starts a new purchase.
    """
    intent=request_intent(request)
    lease=None
    try:
        owner=_identity((user or {}).get('id'))
        if env.get('ENABLE_NATIVE_APPLE_PURCHASE_RECOVERY')!='true':
            raise RecoveryError()
        environment,_,_=receipts._context(env)
        # Parse existing provider credentials locally before spending a DB slot.
        # This constructor does not make an Apple request or create a key.
        status._client(env,environment,'1')
        value=rpc('hof_claim_apple_purchase_recovery',{'p_owner':owner,'p_intent':intent,'p_environment':environment})
        account,reservation,binding,lease=_context(owner,intent,environment,value,env)
        intent=reservation.intent_id
        stored=completion.refresh(owner,account,reservation,binding,rpc,env=env)
        subscription=agent_subscription.effective_subscription_result(owner,rpc('hof_effective_agent_subscription',{'p_owner':owner}))
        return {'nativeAppleRecoveryVersion':1,'userId':owner,'intentId':intent,'environment':environment,
            'state':stored.state,'verifiedAt':stored.checked_at,'subscription':subscription,'purchaseStarted':False}
    except RecoveryError:
        raise
    except Exception as error:
        if getattr(error,'sql_code',None)=='55000':
            raise RecoveryError(409) from None
        raise RecoveryError() from None
    finally:
        if lease is not None:
            try:
                # Housekeeping only. Lost finish replies retain the four-minute
                # lease until expiry; no retry and no claim of immediate recovery.
                rpc('hof_finish_apple_purchase_recovery',{'p_owner':owner,'p_intent':intent,'p_lease_token':lease})
            except Exception:
                pass
