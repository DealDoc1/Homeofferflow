"""Owned end-of-period renewal review and explicit idempotent coordination."""
import base64
from datetime import datetime, timezone
import hashlib
import hmac
import json
import re
import secrets
import time
import uuid

VERSION = 1
RECEIPT_VERSION = 2
RECEIPT_SECONDS = 600
STATUSES = {'active','trialing','past_due','unpaid','canceled','incomplete','incomplete_expired','paused'}
DOMAIN = b'homeofferflow.cancel-renewal.review.v2.'


class CancellationError(Exception):
    def __init__(self,status=503):
        super().__init__('Renewal details could not be confirmed. Check the latest subscription before making changes.')
        self.status=status


def _owner(user):
    try:
        owner=str(uuid.UUID(str((user or {}).get('id') or '')))
        if not uuid.UUID(owner).int:
            raise ValueError()
        return owner
    except (ValueError,TypeError,AttributeError):
        raise CancellationError(401) from None


def _stamp(value,nullable=True):
    if value is None and nullable:
        return None
    if type(value) is not int or not 1<=value<=253402300799:
        raise CancellationError()
    return datetime.fromtimestamp(value,timezone.utc).isoformat().replace('+00:00','Z')


def _encode(value):
    return base64.urlsafe_b64encode(value).decode().rstrip('=')


def _secret(secret):
    if not isinstance(secret,str) or not 32<=len(secret)<=512:
        raise CancellationError()
    return secret.encode()


def issue_receipt(owner,context,secret,*,now,expires_at):
    expires_at=min(now+RECEIPT_SECONDS,expires_at)
    if not now<expires_at<=now+RECEIPT_SECONDS:
        raise CancellationError()
    payload={'version':RECEIPT_VERSION,'ownerHash':hashlib.sha256(owner.encode()).hexdigest(),
        'detailsHash':context['detailsHash'],'identityHash':context['identityHash'],'termsHash':context['termsHash'],
        'periodEnd':context['period'],'issuedAt':now,'expiresAt':expires_at,'nonce':secrets.token_hex(16)}
    body=_encode(json.dumps(payload,sort_keys=True,separators=(',',':')).encode())
    signature=hmac.new(_secret(secret),DOMAIN+body.encode(),hashlib.sha256).digest()
    return body+'.'+_encode(signature)


def verify_receipt(user,token,secret,*,now=None):
    owner=_owner(user);now=int(time.time()) if now is None else now
    try:
        if not isinstance(token,str) or len(token)>2048 or not re.fullmatch(r'[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+',token):
            raise ValueError()
        body,signature=token.split('.')
        expected=_encode(hmac.new(_secret(secret),DOMAIN+body.encode(),hashlib.sha256).digest())
        if not hmac.compare_digest(signature,expected):
            raise ValueError()
        value=json.loads(base64.urlsafe_b64decode(body+'='*(-len(body)%4)))
        if (not isinstance(value,dict) or set(value)!={'version','ownerHash','detailsHash','identityHash','termsHash','periodEnd','issuedAt','expiresAt','nonce'}
                or type(value['version']) is not int or value['version']!=RECEIPT_VERSION
                or value['ownerHash']!=hashlib.sha256(owner.encode()).hexdigest()
                or type(value['issuedAt']) is not int or type(value['expiresAt']) is not int
                or not value['issuedAt']<=now<value['expiresAt'] or not 0<value['expiresAt']-value['issuedAt']<=RECEIPT_SECONDS
                or any(not isinstance(value[key],str) or not re.fullmatch(r'[a-f0-9]{64}',value[key]) for key in ('detailsHash','identityHash','termsHash'))
                or type(value['periodEnd']) is not int or value['expiresAt']>value['periodEnd']
                or not isinstance(value['nonce'],str) or not re.fullmatch(r'[a-f0-9]{32}',value['nonce'])):
            raise ValueError()
        return {key:value[key] for key in ('detailsHash','identityHash','termsHash','periodEnd','nonce','expiresAt')}
    except (ValueError,TypeError,KeyError,UnicodeError):
        raise CancellationError(409) from None


def _base(owner,available=False):
    return {'nativeBillingCancellationVersion':VERSION,'userId':owner,'available':available,
        'state':'unavailable','subscriptionStatus':None,'periodEnd':None,'trialEnd':None,'cancellationDate':None,
        'eligibleForCancellation':False,'mutationSupported':False,'nativeBillingCancellationWriteVersion':None,
        'reviewReceipt':None,'reviewExpiresAt':None,'reason':'disabled','contextHash':None}


def _hash(value):
    return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode()).hexdigest()


def _context(owner,customer,subscription,provider):
    identity={'owner':owner,'customer':customer,'subscription':subscription}
    # Only cancellation-transition fields may differ during reconciliation.
    terms={key:value for key,value in provider.items() if key not in
        {'cancel_at','cancel_at_period_end','canceled_at','cancellation_details'}}
    return {**identity,'provider':provider,'identityHash':_hash(identity),
        'detailsHash':_hash({**identity,'provider':provider}),'termsHash':_hash({**identity,'provider':terms})}


def _load_snapshot(user,get_rows,stripe_get,now):
    owner=_owner(user);result=_base(owner,True)
    rows=get_rows({'user_id':'eq.'+owner,'select':'user_id,stripe_customer_id,stripe_subscription_id','limit':'2'})
    if not isinstance(rows,list) or len(rows)>1 or rows and (not isinstance(rows[0],dict) or rows[0].get('user_id')!=owner):
        raise CancellationError()
    if not rows or rows[0].get('stripe_subscription_id') in (None,''):
        return {**result,'state':'no_subscription','reason':'no_subscription'},None
    row=rows[0];customer=row.get('stripe_customer_id');subscription=row.get('stripe_subscription_id')
    if (not isinstance(customer,str) or not re.fullmatch(r'cus_[A-Za-z0-9]{1,160}',customer)
            or not isinstance(subscription,str) or not re.fullmatch(r'sub_[A-Za-z0-9]{1,160}',subscription)):
        raise CancellationError()
    value=stripe_get('/v1/subscriptions/'+subscription,{})
    if (not isinstance(value,dict) or value.get('object')!='subscription' or value.get('id')!=subscription
            or value.get('customer')!=customer or value.get('status') not in STATUSES
            or type(value.get('cancel_at_period_end')) is not bool or not isinstance(value.get('metadata'),dict)
            or value['metadata'].get('user_id') not in (None,'',owner)):
        raise CancellationError()
    context=_context(owner,customer,subscription,value)
    result={**result,'contextHash':context['identityHash']}
    status=value['status'];cancel_at=value.get('cancel_at');trial_end=value.get('trial_end')
    cancellation_date=_stamp(cancel_at);trial_date=_stamp(trial_end)
    items=value.get('items');data=items.get('data') if isinstance(items,dict) else None
    simple=isinstance(data,list) and len(data)==1 and isinstance(data[0],dict) and items.get('has_more') is False
    period=value.get('current_period_end')
    if period is None and simple:
        period=data[0].get('current_period_end')
    period_date=_stamp(period)
    context['period']=period
    result={**result,'subscriptionStatus':status,'periodEnd':period_date,'trialEnd':trial_date,'reason':None}
    if status in {'canceled','incomplete_expired'}:
        return {**result,'state':'ended','cancellationDate':cancellation_date,'reason':'ended'},context
    if value['cancel_at_period_end'] or cancel_at is not None:
        return {**result,'state':'scheduled','cancellationDate':cancellation_date or period_date,'reason':'already_scheduled'},context
    reason=None
    if status not in {'active','trialing','past_due'}:
        reason='inactive_subscription'
    elif (not simple or value.get('schedule') is not None or value.get('billing_schedules') not in (None,[])
            or value.get('pending_update') is not None or value.get('pause_collection') is not None):
        reason='managed_subscription'
    else:
        item=data[0];price=item.get('price')
        if (not isinstance(price,dict) or price.get('type')!='recurring' or not isinstance(price.get('recurring'),dict)
                or price['recurring'].get('usage_type')!='licensed' or type(item.get('quantity')) is not int or item['quantity']!=1):
            reason='managed_subscription'
        elif period is None or period<=now or item.get('current_period_end') not in (None,period):
            reason='period_needs_review'
        elif status=='trialing' and (trial_end is None or trial_end!=period):
            reason='period_needs_review'
    if reason:
        return {**result,'state':'not_eligible','reason':reason},context
    return {**result,'state':'eligible','eligibleForCancellation':True,'cancellationDate':period_date},context


def preview(user,request,get_rows,stripe_get,secret,*,enabled=False,now=None,mutation_supported=False):
    owner=_owner(user);now=int(time.time()) if now is None else now
    if (not isinstance(request,dict) or set(request)!={'nativeBillingCancellationVersion'}
            or type(request['nativeBillingCancellationVersion']) is not int or request['nativeBillingCancellationVersion']!=VERSION):
        raise CancellationError(400)
    if enabled is not True:
        return _base(owner)
    result,context=_load_snapshot(user,get_rows,stripe_get,now)
    result={**result,'mutationSupported':mutation_supported is True,
        'nativeBillingCancellationWriteVersion':1 if mutation_supported is True else None}
    if result['state']!='eligible':
        return result
    receipt=issue_receipt(owner,context,secret,now=now,expires_at=context['period'])
    return {**result,'reviewReceipt':receipt,'reviewExpiresAt':_stamp(min(now+RECEIPT_SECONDS,context['period']),nullable=False)}


def _write_result(owner,proof,outcome,current=None):
    fields=('state','subscriptionStatus','periodEnd','trialEnd','cancellationDate','reason','contextHash')
    return {'nativeBillingCancellationWriteVersion':1,'userId':owner,'requestId':proof['nonce'],
        'outcome':outcome,'current':{key:current[key] for key in fields} if current is not None else None}


def _same_terms(context,proof):
    return context is not None and context['identityHash']==proof['identityHash'] and context['termsHash']==proof['termsHash'] and context['period']==proof['periodEnd']


def confirm(user,request,get_rows,stripe_get,stripe_update,secret,*,claim_review,enabled=False,now=None):
    owner=_owner(user);clock=(lambda:int(time.time())) if now is None else (lambda:now)
    if (not isinstance(request,dict) or set(request)!={'nativeBillingCancellationWriteVersion','action','confirmed','reviewReceipt'}
            or type(request['nativeBillingCancellationWriteVersion']) is not int or request['nativeBillingCancellationWriteVersion']!=1
            or request['action']!='cancel_at_period_end' or request['confirmed'] is not True):
        raise CancellationError(400)
    if enabled is not True:
        raise CancellationError(403)
    proof=verify_receipt(user,request['reviewReceipt'],secret,now=clock())
    current,context=_load_snapshot(user,get_rows,stripe_get,clock())
    if context is None or context['identityHash']!=proof['identityHash']:
        raise CancellationError(409)
    if current['state']=='ended':
        return 200,_write_result(owner,proof,'already_ended',current)
    if current['state']=='scheduled':
        if not _same_terms(context,proof) or current['cancellationDate']!=_stamp(proof['periodEnd']):
            raise CancellationError(409)
        return 200,_write_result(owner,proof,'already_scheduled',current)
    if current['state']!='eligible' or context['detailsHash']!=proof['detailsHash']:
        raise CancellationError(409)
    # Recheck expiry after potentially slow identity/provider reads.
    verify_receipt(user,request['reviewReceipt'],secret,now=clock())
    key='hof.cancel-renewal.v1.'+hashlib.sha256((proof['identityHash']+'|'+proof['nonce']).encode()).hexdigest()
    try:
        # Consume durably BEFORE attempting the financial-provider operation.
        # A lost claim reply or crash cannot permit this review to execute again.
        claimed=claim_review(owner,hashlib.sha256(request['reviewReceipt'].encode()).hexdigest(),
            proof['identityHash'],proof['nonce'],_stamp(proof['expiresAt'],nullable=False))
        if claimed is True:
            verify_receipt(user,request['reviewReceipt'],secret,now=clock())
            stripe_update(context['subscription'],{'cancel_at_period_end':'true'},key)
    except Exception:
        pass  # Inspect actual state once; never infer that no change occurred.
    try:
        latest,after=_load_snapshot(user,get_rows,stripe_get,clock())
        if after is None or after['identityHash']!=proof['identityHash']:
            return 202,_write_result(owner,proof,'unconfirmed')
        if latest['state']=='ended':
            return 200,_write_result(owner,proof,'already_ended',latest)
        if (_same_terms(after,proof) and latest['state']=='scheduled'
                and latest['cancellationDate']==_stamp(proof['periodEnd'])):
            return 200,_write_result(owner,proof,'scheduled',latest)
        return 202,_write_result(owner,proof,'unconfirmed',latest)
    except Exception:
        return 202,_write_result(owner,proof,'unconfirmed')
