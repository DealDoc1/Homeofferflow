"""Shared native/web reservation identity, not public store-launch permission.

No endpoint/SDK activation or automatic retry. Discovery v1 stays hard false.
Uncertain started attempts need provider recovery; never clear them by the clock.
"""
from dataclasses import dataclass
from datetime import datetime, timezone
import hashlib
import json
import re

from lib.native_purchase_eligibility import products
from lib.store_purchase_ownership import StoreAccountIdentity, _identity


class NativeReservationError(ValueError):
    def __init__(self):
        super().__init__('Purchase reservation could not be verified. Recover the existing purchase before trying again.')


@dataclass(frozen=True, repr=False)
class NativePurchaseReservation:
    intent_id: str
    user_id: str
    request_hash: str
    app_account_token: str
    store: str
    environment: str
    product_id: str
    billing: str
    created_at: str
    expires_at: str
    started_at: str | None
    google_base_plan_id: str | None = None

    @property
    def store_launch_available(self):
        return False

    def __repr__(self):
        return 'NativePurchaseReservation(store_launch_available=False)'


def _stamp(value):
    if not isinstance(value, str) or len(value) > 40:
        raise NativeReservationError()
    result = datetime.fromisoformat(value.replace('Z', '+00:00'))
    if result.tzinfo is None:
        raise NativeReservationError()
    return result


def reserve(user_id, account, store, environment, billing, rpc, *, env):
    try:
        owner = _identity(user_id)
        if (type(account) is not StoreAccountIdentity or account.user_id != owner
                or _identity(account.app_account_token) != account.app_account_token
                or store not in ('apple','google') or environment not in ('Production','Sandbox')
                or billing not in ('monthly','annual')):
            raise NativeReservationError()
        if environment != env.get('NATIVE_APPLE_ENVIRONMENT' if store=='apple' else 'NATIVE_GOOGLE_ENVIRONMENT'):
            raise NativeReservationError()
        configured = {item['billing']:item['productId'] for item in products(store, env)}
        if billing not in configured:
            raise NativeReservationError()
        product = configured[billing]
        descriptor = {'namespace':'hof.native-purchase.v1','owner':owner,'token':account.app_account_token,
                      'store':store,'environment':environment,'billing':billing,'product':product}
        fingerprint = hashlib.sha256(json.dumps(descriptor, sort_keys=True, separators=(',', ':')).encode()).hexdigest()
        value = rpc('hof_reserve_native_purchase', {'p_owner':owner,'p_app_account_token':account.app_account_token,
                    'p_store':store,'p_environment':environment,'p_product_id':product,'p_billing':billing,'p_request_hash':fingerprint})
        expected = {'nativePurchaseReservationVersion':1,'userId':owner,'requestHash':fingerprint,
                    'appAccountToken':account.app_account_token,'store':store,'environment':environment,'productId':product,'billing':billing}
        if (not isinstance(value,dict) or type(value.get('nativePurchaseReservationVersion')) is not int
                or any(value.get(key)!=item for key,item in expected.items()) or type(value.get('created')) is not bool
                or 'startedAt' not in value):
            raise NativeReservationError()
        intent = _identity(value.get('intentId'))
        created, expires = _stamp(value.get('createdAt')), _stamp(value.get('expiresAt'))
        if (expires-created).total_seconds()!=86400 or created.timestamp()>datetime.now(timezone.utc).timestamp()+5:
            raise NativeReservationError()
        if value['startedAt'] is not None:
            started = _stamp(value['startedAt'])
            if started < created or started.timestamp()>datetime.now(timezone.utc).timestamp()+5:
                raise NativeReservationError()
        return NativePurchaseReservation(intent,owner,fingerprint,account.app_account_token,store,environment,product,billing,
                                         value['createdAt'],value['expiresAt'],value.get('startedAt'))
    except Exception:
        raise NativeReservationError() from None


def _arguments(user_id, reservation):
    owner = _identity(user_id)
    if type(reservation) is not NativePurchaseReservation or reservation.user_id != owner:
        raise NativeReservationError()
    if not isinstance(reservation.request_hash,str) or not re.fullmatch(r'[a-f0-9]{64}',reservation.request_hash):
        raise NativeReservationError()
    return {'p_owner':owner,'p_intent':_identity(reservation.intent_id),'p_request_hash':reservation.request_hash,
            'p_app_account_token':_identity(reservation.app_account_token)}


def begin(user_id, reservation, rpc):
    """Return whether this is the first start, never a public launch capability."""
    try:
        arguments = _arguments(user_id,reservation)
        value = rpc('hof_begin_native_purchase',arguments)
        if (not isinstance(value,dict) or type(value.get('nativePurchaseStartVersion')) is not int
                or value['nativePurchaseStartVersion']!=1 or value.get('userId')!=arguments['p_owner']
                or value.get('intentId')!=arguments['p_intent'] or value.get('requestHash')!=arguments['p_request_hash']
                or type(value.get('newlyStarted')) is not bool or _stamp(value.get('startedAt'))<_stamp(reservation.created_at)
                or _stamp(value['startedAt']).timestamp()>datetime.now(timezone.utc).timestamp()+5):
            raise NativeReservationError()
        return value['newlyStarted']
    except Exception:
        raise NativeReservationError() from None


def abandon_before_start(user_id,reservation,rpc):
    try:
        result = rpc('hof_abandon_unstarted_native_purchase',_arguments(user_id,reservation))
        if type(result) is not bool:
            raise NativeReservationError()
        return result
    except Exception:
        raise NativeReservationError() from None
