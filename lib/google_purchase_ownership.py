"""Encrypted immutable Google ownership; no route, provider action or access grant."""
import base64
from dataclasses import dataclass
from datetime import datetime,timezone
import hashlib
import hmac
import json
import os
import re

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from lib import google_subscription_status as google
from lib.native_purchase_reservation import NativePurchaseReservation,_stamp
from lib.store_purchase_ownership import StoreAccountIdentity,_identity


class GoogleOwnershipError(ValueError):
    def __init__(self):
        super().__init__('Google Play purchase ownership could not be confirmed. No access was changed.')


@dataclass(frozen=True,repr=False)
class GoogleOwnershipBinding:
    user_id: str
    app_account_token: str
    intent_id: str
    environment: str
    purchase_token_sha256: str
    linked_purchase_token_sha256: str | None
    package_name: str
    encryption_key_id: str
    token_ciphertext: str
    first_product_id: str
    first_base_plan_id: str
    first_billing: str
    first_observed_at: str
    created_at: str

    @property
    def current_entitlement_verified(self):return False

    def __repr__(self):return 'GoogleOwnershipBinding(current_entitlement_verified=False)'


def _hash(value):
    if not isinstance(value,str) or not re.fullmatch(r'[a-f0-9]{64}',value):raise GoogleOwnershipError()
    return value


def _kid(value):
    if not isinstance(value,str) or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]{0,63}',value):raise GoogleOwnershipError()
    return value


def _b64(value):return base64.urlsafe_b64encode(value).decode().rstrip('=')


def _decode(value):
    if not isinstance(value,str) or not re.fullmatch(r'[A-Za-z0-9_-]+',value):raise GoogleOwnershipError()
    result=base64.b64decode(value+'='*(-len(value)%4),altchars=b'-_',validate=True)
    if _b64(result)!=value:raise GoogleOwnershipError()
    return result


def _keys(settings):
    raw=settings.get('NATIVE_STORE_TOKEN_KEYS_JSON')
    if not isinstance(raw,str) or not 1<=len(raw)<=8192:raise GoogleOwnershipError()
    values=json.loads(raw,object_pairs_hook=google._unique)
    if not isinstance(values,dict) or not 1<=len(values)<=8:raise GoogleOwnershipError()
    keys={_kid(k):_decode(v) for k,v in values.items()}
    if any(len(key)!=32 for key in keys.values()):raise GoogleOwnershipError()
    return keys


def _aad(item):
    context={'version':1,'userId':item.user_id,'appAccountToken':item.app_account_token,'intentId':item.intent_id,
        'environment':item.environment,'packageName':item.package_name,'purchaseTokenSha256':item.purchase_token_sha256,
        'linkedPurchaseTokenSha256':item.linked_purchase_token_sha256,'keyId':item.encryption_key_id,
        'productId':item.first_product_id,'basePlanId':item.first_base_plan_id,'billing':item.first_billing}
    return json.dumps(context,sort_keys=True,separators=(',',':'),allow_nan=False).encode()


def _record(value,owner,account_token,environment,token_hash):
    if (not isinstance(value,dict) or type(value.get('googlePurchaseOwnershipVersion')) is not int
            or value['googlePurchaseOwnershipVersion']!=1 or type(value.get('created')) is not bool
            or value.get('userId')!=owner or value.get('appAccountToken')!=account_token
            or value.get('environment')!=environment or value.get('purchaseTokenSha256')!=token_hash
            or value.get('packageName')!=google.PACKAGE_NAME):raise GoogleOwnershipError()
    linked=value.get('linkedPurchaseTokenSha256')
    if linked is not None:_hash(linked)
    if linked==token_hash:raise GoogleOwnershipError()
    ciphertext=value.get('tokenCiphertext')
    if not isinstance(ciphertext,str) or not re.fullmatch(r'v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{43,5500}',ciphertext):raise GoogleOwnershipError()
    product=value.get('firstProductId');base=value.get('firstBasePlanId');billing=value.get('firstBilling')
    if (not isinstance(product,str) or not re.fullmatch(r'[a-z0-9][a-z0-9_.]{0,39}',product)
            or not isinstance(base,str) or not re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?',base)
            or billing not in ('monthly','annual')):raise GoogleOwnershipError()
    created=_stamp(value.get('createdAt'));observed=_stamp(value.get('firstObservedAt'))
    if (created.timestamp()>datetime.now(timezone.utc).timestamp()+5
            or not -5<=(created-observed).total_seconds()<=130):raise GoogleOwnershipError()
    return GoogleOwnershipBinding(owner,account_token,_identity(value.get('intentId')),environment,token_hash,linked,
        google.PACKAGE_NAME,_kid(value.get('encryptionKeyId')),ciphertext,product,base,billing,value['firstObservedAt'],value['createdAt'])


def _open(binding,settings):
    version,nonce,ciphertext=binding.token_ciphertext.split('.')
    if version!='v1':raise GoogleOwnershipError()
    clear=AESGCM(_keys(settings)[binding.encryption_key_id]).decrypt(_decode(nonce),_decode(ciphertext),_aad(binding)).decode()
    google._token(clear)
    if not hmac.compare_digest(hashlib.sha256(clear.encode()).hexdigest(),binding.purchase_token_sha256):raise GoogleOwnershipError()
    return clear


def open_purchase_token(binding,*,env):
    """Private server use only, after an owner-bound get. Never log the result."""
    try:
        if type(binding) is not GoogleOwnershipBinding:raise GoogleOwnershipError()
        return _open(binding,env)
    except Exception:raise GoogleOwnershipError() from None


def bind_google(user_id,account,reservation,evidence,purchase_token,rpc,*,env):
    """Fresh actual provider evidence only. One RPC, no retry or financial close."""
    try:
        owner=_identity(user_id)
        if type(account) is not StoreAccountIdentity or account.user_id!=owner:raise GoogleOwnershipError()
        account_token=_identity(account.app_account_token)
        if (type(reservation) is not NativePurchaseReservation or reservation.user_id!=owner
                or reservation.app_account_token!=account_token or reservation.store!='google'
                or reservation.started_at is None or type(evidence) is not google.GoogleSubscriptionSnapshot):raise GoogleOwnershipError()
        environment,catalog=google._catalog(env);token=google._token(purchase_token)
        token_hash=hashlib.sha256(token.encode()).hexdigest()
        now=datetime.now(timezone.utc)
        if (evidence.user_id!=owner or evidence.app_account_token_sha256!=hashlib.sha256(account_token.encode()).hexdigest()
                or evidence.environment!=environment or reservation.environment!=environment or evidence.package_name!=google.PACKAGE_NAME
                or evidence.purchase_token_sha256!=token_hash or evidence.product_id!=reservation.product_id
                or evidence.billing!=reservation.billing
                or reservation.google_base_plan_id is not None and reservation.google_base_plan_id!=evidence.base_plan_id
                or type(evidence.checked_at_ms) is not int
                or not -5<=(now.timestamp()-evidence.checked_at_ms/1000)<=120
                or evidence.checked_at_ms/1000<_stamp(reservation.started_at).timestamp()-5
                or _stamp(reservation.started_at)<_stamp(reservation.created_at)
                or (_stamp(reservation.expires_at)-_stamp(reservation.created_at)).total_seconds()!=86400
                or _stamp(account.created_at).timestamp()>now.timestamp()+5):raise GoogleOwnershipError()
        _hash(reservation.request_hash);_identity(reservation.intent_id)
        if not any(row['productId']==evidence.product_id and row['basePlanId']==evidence.base_plan_id and row['billing']==evidence.billing for row in catalog):raise GoogleOwnershipError()
        linked=evidence.linked_purchase_token_sha256
        if linked is not None:_hash(linked)
        if linked==token_hash:raise GoogleOwnershipError()
        key_id=_kid(env.get('NATIVE_STORE_TOKEN_ACTIVE_KEY_ID'));key=_keys(env)[key_id]
        observed=datetime.fromtimestamp(evidence.checked_at_ms/1000,timezone.utc).isoformat(timespec='milliseconds')
        context=GoogleOwnershipBinding(owner,account_token,reservation.intent_id,environment,token_hash,linked,google.PACKAGE_NAME,
            key_id,'',evidence.product_id,evidence.base_plan_id,evidence.billing,observed,'')
        nonce=os.urandom(12);box='v1.'+_b64(nonce)+'.'+_b64(AESGCM(key).encrypt(nonce,token.encode(),_aad(context)))
        value=rpc('hof_bind_google_subscription_owner',{'p_owner':owner,'p_intent':reservation.intent_id,
            'p_app_account_token':account_token,'p_environment':environment,'p_token_sha256':token_hash,'p_linked_sha256':linked,
            'p_product':evidence.product_id,'p_base_plan':evidence.base_plan_id,'p_billing':evidence.billing,
            'p_key_id':key_id,'p_ciphertext':box,'p_observed_at':observed})
        result=_record(value,owner,account_token,environment,token_hash)
        if result.intent_id!=reservation.intent_id or result.linked_purchase_token_sha256!=linked or not hmac.compare_digest(_open(result,env),token):raise GoogleOwnershipError()
        return result
    except Exception:raise GoogleOwnershipError() from None


def get_owned_google(user_id,account,token_hash,rpc,*,env):
    try:
        owner=_identity(user_id);_hash(token_hash)
        if type(account) is not StoreAccountIdentity or account.user_id!=owner:raise GoogleOwnershipError()
        account_token=_identity(account.app_account_token);environment=env.get('NATIVE_GOOGLE_ENVIRONMENT')
        if environment not in ('Production','Sandbox'):raise GoogleOwnershipError()
        value=rpc('hof_get_google_subscription_owner',{'p_owner':owner,'p_environment':environment,'p_token_sha256':token_hash})
        if value is None:return None
        result=_record(value,owner,account_token,environment,token_hash)
        _open(result,env)
        return result
    except Exception:raise GoogleOwnershipError() from None
