"""Private Google reservation v2. Exact base plan, no route, launch or retry."""
from datetime import datetime,timezone
import hashlib
import json
from lib.native_purchase_eligibility import google_products
from lib.native_purchase_reservation import NativePurchaseReservation,NativeReservationError,_stamp
from lib.store_purchase_ownership import StoreAccountIdentity,_identity


def _descriptor(user_id,account,environment,billing,settings):
    owner=_identity(user_id)
    if (type(account) is not StoreAccountIdentity or account.user_id!=owner
            or _identity(account.app_account_token)!=account.app_account_token
            or environment not in ('Production','Sandbox') or settings.get('NATIVE_GOOGLE_ENVIRONMENT')!=environment
            or billing not in ('monthly','annual')
            or _stamp(account.created_at).timestamp()>datetime.now(timezone.utc).timestamp()+5):raise NativeReservationError()
    selected=[row for row in google_products(settings) if row['billing']==billing]
    if len(selected)!=1:raise NativeReservationError()
    plan=selected[0]
    descriptor={'namespace':'hof.native-google-purchase.v2','owner':owner,'token':account.app_account_token,
        'store':'google','environment':environment,'billing':billing,'product':plan['productId'],'basePlan':plan['basePlanId']}
    fingerprint=hashlib.sha256(json.dumps(descriptor,sort_keys=True,separators=(',',':')).encode()).hexdigest()
    return owner,plan,fingerprint


def reserve(user_id,account,environment,billing,rpc,*,env):
    """Only server catalog selects product/base plan. Private RPC arbitrates owner.

    Existing common begin/abandon operations still arbitrate exact intent/hash and
    at-most-one first start. This helper never authorizes an OS purchase/charge.
    """
    try:
        owner,plan,fingerprint=_descriptor(user_id,account,environment,billing,dict(env))
        value=rpc('hof_reserve_google_purchase_v2',{'p_owner':owner,'p_app_account_token':account.app_account_token,
            'p_environment':environment,'p_product_id':plan['productId'],'p_base_plan_id':plan['basePlanId'],
            'p_billing':billing,'p_request_hash':fingerprint})
        expected={'nativePurchaseReservationVersion':2,'userId':owner,'requestHash':fingerprint,
            'appAccountToken':account.app_account_token,'store':'google','environment':environment,
            'productId':plan['productId'],'basePlanId':plan['basePlanId'],'billing':billing}
        if (not isinstance(value,dict) or type(value.get('nativePurchaseReservationVersion')) is not int
                or any(value.get(key)!=item for key,item in expected.items()) or type(value.get('created')) is not bool
                or 'startedAt' not in value):raise NativeReservationError()
        intent=_identity(value.get('intentId'));created=_stamp(value.get('createdAt'));expires=_stamp(value.get('expiresAt'))
        now=datetime.now(timezone.utc)
        if (expires-created).total_seconds()!=86400 or created.timestamp()>now.timestamp()+5:raise NativeReservationError()
        if value['startedAt'] is not None:
            started=_stamp(value['startedAt'])
            if started<created or started.timestamp()>now.timestamp()+5:raise NativeReservationError()
        return NativePurchaseReservation(intent,owner,fingerprint,account.app_account_token,'google',environment,
            plan['productId'],billing,value['createdAt'],value['expiresAt'],value['startedAt'],plan['basePlanId'])
    except Exception:raise NativeReservationError() from None
