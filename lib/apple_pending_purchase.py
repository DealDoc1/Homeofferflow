"""Read-only recovery hints for an already-started owned Apple purchase.

This snapshot is not a store-launch permission, receipt proof or entitlement.
Confirmation still atomically rechecks the attempt and its verification budget.
"""
from datetime import datetime, timezone
import hashlib
import json
import re
from lib.native_purchase_eligibility import products
from lib.native_purchase_reservation import _stamp
from lib.store_purchase_ownership import _identity

FLAGS = ('ENABLE_NATIVE_APPLE_PURCHASE_CONFIRMATION', 'ENABLE_NATIVE_APPLE_PURCHASE_RECOVERY')
PARENT_FIELDS = 'id,owner_id,request_hash,created_at,expires_at,closed_at,stripe_session_id'
RESERVATION_FIELDS = 'intent_id,owner_id,request_hash,app_account_token,store,environment,product_id,billing,started_at,abandoned_at,google_base_plan_id'


class PendingError(ValueError):
    def __init__(self):
        super().__init__('The existing purchase could not be checked. No new purchase was started.')


def _parent_identity(owner,parent):
    if not isinstance(parent,dict) or set(parent)!=set(PARENT_FIELDS.split(',')) or parent['owner_id']!=owner: raise PendingError()
    intent=_identity(parent['id'])
    fingerprint = parent['request_hash']
    if not isinstance(fingerprint, str) or not re.fullmatch('[a-f0-9]{64}', fingerprint): raise PendingError()
    created, expires = _stamp(parent['created_at']), _stamp(parent['expires_at'])
    now = datetime.now(timezone.utc)
    if (expires-created).total_seconds() != 86400 or (created-now).total_seconds() > 5:
        raise PendingError()
    return intent,fingerprint,created,expires

def _reservation_context(owner,parent,row,environment,catalog):
    intent,fingerprint,created,expires=_parent_identity(owner,parent)
    now=datetime.now(timezone.utc)
    if not isinstance(row, dict) or set(row) != set(RESERVATION_FIELDS.split(',')): raise PendingError()
    if row['owner_id'] != owner or row['intent_id'] != intent or row['request_hash'] != fingerprint: raise PendingError()
    if row['store']!='apple': raise PendingError()
    if (row['environment'] != environment or row['google_base_plan_id'] is not None or row['abandoned_at'] is not None
        or row['billing'] not in ('monthly', 'annual') or catalog.get(row['product_id']) != row['billing']): raise PendingError()
    token = _identity(row['app_account_token'])
    if row['started_at'] is None: raise PendingError()
    started = _stamp(row['started_at'])
    if started < created or (started-now).total_seconds() > 5: raise PendingError()
    descriptor = {'namespace': 'hof.native-purchase.v1', 'owner': owner, 'token': token, 'store': 'apple',
        'environment': environment, 'billing': row['billing'], 'product': row['product_id']}
    expected = hashlib.sha256(json.dumps(descriptor, sort_keys=True, separators=(',', ':')).encode()).hexdigest()
    if fingerprint != expected: raise PendingError()
    return {'intentId':intent,'requestHash':fingerprint,'appAccountToken':token,'environment':environment,
        'productId':row['product_id'],'billing':row['billing'],'createdAt':parent['created_at'],
        'expiresAt':parent['expires_at'],'startedAt':row['started_at']}


def load(user, read, *, env):
    try:
        if any(env.get(flag) != 'true' for flag in FLAGS): raise PendingError()
        owner = _identity((user or {}).get('id'))
        environment = env.get('NATIVE_APPLE_ENVIRONMENT')
        catalog = {row['productId']: row['billing'] for row in products('apple', env)}
        if environment not in ('Production', 'Sandbox') or len(catalog) != 2: raise PendingError()
        result = {'nativeApplePendingVersion': 1, 'userId': owner, 'state': 'none', 'purchaseStarted': False}
        query = {'owner_id': 'eq.'+owner, 'closed_at': 'is.null', 'select': PARENT_FIELDS, 'limit': '2'}
        parents = read('hof_subscription_checkout_intents', query)
        if not isinstance(parents, list) or len(parents) > 1: raise PendingError()
        if not parents: return result
        parent = parents[0]
        if not isinstance(parent, dict) or set(parent) != set(PARENT_FIELDS.split(',')): raise PendingError()
        intent = _identity(parent['id'])
        if parent['owner_id'] != owner or parent['closed_at'] is not None: raise PendingError()
        if parent['stripe_session_id'] is not None: return {**result, 'state': 'unavailable'}
        _parent_identity(owner,parent)
        rows = read('hof_native_purchase_reservations', {'owner_id': 'eq.'+owner, 'intent_id': 'eq.'+intent,
            'select': RESERVATION_FIELDS, 'limit': '2'})
        if not isinstance(rows, list) or len(rows) > 1: raise PendingError()
        if not rows: return {**result, 'state': 'unavailable'}
        row = rows[0]
        if not isinstance(row,dict) or set(row)!=set(RESERVATION_FIELDS.split(',')) or row['owner_id']!=owner or row['intent_id']!=intent: raise PendingError()
        if isinstance(row,dict) and row.get('store')!='apple': return {**result,'state':'unavailable'}
        if isinstance(row,dict) and row.get('started_at') is None: return {**result,'state':'unavailable'}
        context=_reservation_context(owner,parent,row,environment,catalog)
        # Repeat the parent read after immutable reservation validation. A close or
        # changed identity means these recovery hints are already stale. A later
        # race is harmless: receipt confirmation must independently revalidate.
        latest = read('hof_subscription_checkout_intents', {**query, 'id': 'eq.'+intent})
        if latest != parents: raise PendingError()
        return {**result,'state':'pending',**context}
    except PendingError:
        raise
    except Exception:
        raise PendingError() from None

ENTITLEMENT_FIELDS='owner_id,environment,intent_id,app_account_token,original_transaction_id,checking_original_transaction_id,state'
BINDING_FIELDS='owner_id,environment,original_transaction_id,app_account_token'


def load_queue(user,read,*,env):
    """Version2 context hints only. No receipt proof, provider call or mutation."""
    try:
        current=load(user,read,env=env)
        result={**current,'nativeApplePendingVersion':2}
        if current['state']!='none': return result
        owner=current['userId'];environment=env['NATIVE_APPLE_ENVIRONMENT']
        query={'owner_id':'eq.'+owner,'environment':'eq.'+environment,'select':ENTITLEMENT_FIELDS,'limit':'2'}
        entries=read('hof_store_entitlements',query)
        if not isinstance(entries,list) or len(entries)>1: raise PendingError()
        if not entries:return result
        item=entries[0]
        if (not isinstance(item,dict) or set(item)!=set(ENTITLEMENT_FIELDS.split(',')) or item['owner_id']!=owner
                or item['environment']!=environment):raise PendingError()
        intent=_identity(item['intent_id']);token=_identity(item['app_account_token']);original=item['original_transaction_id']
        if item['state']=='checking':return {**result,'state':'unavailable'}
        if (item['state'] not in ('active','grace_period','expired','billing_retry','revoked','superseded')
                or not isinstance(original,str) or not re.fullmatch('[1-9][0-9]{0,39}',original)
                or item['checking_original_transaction_id']!=original):raise PendingError()
        parent_query={'owner_id':'eq.'+owner,'id':'eq.'+intent,'select':PARENT_FIELDS+',close_reason','limit':'2'}
        parents=read('hof_subscription_checkout_intents',parent_query)
        if not isinstance(parents,list) or len(parents)!=1:raise PendingError()
        parent=parents[0]
        if not isinstance(parent,dict) or set(parent)!=set((PARENT_FIELDS+',close_reason').split(',')):raise PendingError()
        base={key:parent[key] for key in PARENT_FIELDS.split(',')}
        _,_,created,_=_parent_identity(owner,base)
        if parent['id']!=intent or parent['stripe_session_id'] is not None or parent['close_reason']!='store_verified_complete':raise PendingError()
        closed=_stamp(parent['closed_at'])
        if closed<created or (closed-datetime.now(timezone.utc)).total_seconds()>5:raise PendingError()
        rows=read('hof_native_purchase_reservations',{'owner_id':'eq.'+owner,'intent_id':'eq.'+intent,
            'select':RESERVATION_FIELDS,'limit':'2'})
        if not isinstance(rows,list) or len(rows)!=1:raise PendingError()
        configured=products('apple',env);catalog={entry['productId']:entry['billing'] for entry in configured}
        context=_reservation_context(owner,base,rows[0],environment,catalog)
        if context['appAccountToken']!=token:raise PendingError()
        binding_query={'owner_id':'eq.'+owner,'environment':'eq.'+environment,'original_transaction_id':'eq.'+original,
            'app_account_token':'eq.'+token,'select':BINDING_FIELDS,'limit':'2'}
        bindings=read('hof_apple_subscription_owners',binding_query)
        expected={'owner_id':owner,'environment':environment,'original_transaction_id':original,'app_account_token':token}
        if bindings!=[expected]:raise PendingError()
        if read('hof_store_entitlements',query)!=entries or read('hof_subscription_checkout_intents',parent_query)!=parents:raise PendingError()
        open_query={'owner_id':'eq.'+owner,'closed_at':'is.null','select':PARENT_FIELDS,'limit':'2'}
        if read('hof_subscription_checkout_intents',open_query)!=[]:raise PendingError()
        return {**result,**context,'state':'owned','originalTransactionId':original,'products':configured}
    except PendingError:raise
    except Exception:raise PendingError() from None
