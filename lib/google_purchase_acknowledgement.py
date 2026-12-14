"""Private default-off acknowledgement recovery. No route, access grant or close.

The service RPC is a durable fence, never evidence authority. Only fresh official
Google observations reach confirmation. This must ship with fulfillment/rejection
handling, not as an independently enabled billing feature.
"""
from dataclasses import dataclass
from datetime import datetime,timezone
from email.utils import parsedate_to_datetime
import hashlib
import re
import time
from urllib.parse import quote

from lib import google_purchase_ownership as ownership,google_subscription_status as google
from lib.native_purchase_reservation import _stamp
from lib.store_purchase_ownership import StoreAccountIdentity,_identity


class GoogleAcknowledgementError(ValueError):
    def __init__(self,status_code=503):
        self.status_code=status_code
        super().__init__({409:'This saved Google Play purchase could not be matched.',
            429:'Purchase verification is already running or temporarily limited. Wait before checking again.'
            }.get(status_code,'Google Play acknowledgement could not be confirmed. No access was changed.'))


@dataclass(frozen=True,repr=False)
class _Check:
    user_id: str
    intent_id: str
    environment: str
    purchase_token_sha256: str
    nonce: str
    lease_token: str
    started_at: str
    lease_until: str
    acknowledged_at: str | None

    def __repr__(self):return 'GoogleAcknowledgementCheck(private=True)'


@dataclass(frozen=True,repr=False)
class GoogleAcknowledgementResult:
    state: str
    user_id: str
    intent_id: str
    environment: str
    check_nonce: str
    evidence: google.GoogleSubscriptionSnapshot
    acknowledged_at: str | None

    @property
    def access_granted(self):return False

    @property
    def financial_reservation_released(self):return False

    def __repr__(self):return 'GoogleAcknowledgementResult(access_granted=False)'


def _context(binding,value):
    if (not isinstance(value,dict) or type(value.get('googlePurchaseCheckVersion')) is not int
            or value['googlePurchaseCheckVersion']!=1 or type(value.get('claimed')) is not bool):
        raise GoogleAcknowledgementError()
    if not value['claimed']:raise GoogleAcknowledgementError(429)
    if (value.get('userId')!=binding.user_id or value.get('intentId')!=binding.intent_id
            or value.get('environment')!=binding.environment or value.get('appAccountToken')!=binding.app_account_token
            or value.get('purchaseTokenSha256')!=binding.purchase_token_sha256):raise GoogleAcknowledgementError()
    nonce=_identity(value.get('checkNonce'));lease=_identity(value.get('leaseToken'))
    started=_stamp(value.get('checkStartedAt'));until=_stamp(value.get('leaseUntil'))
    now=datetime.now(timezone.utc)
    if not -5<=(now-started).total_seconds()<=120 or (until-started).total_seconds()!=240 or until<=now:
        raise GoogleAcknowledgementError()
    acknowledged=value.get('acknowledgedAt')
    if acknowledged is not None and _stamp(acknowledged).timestamp()>now.timestamp()+5:
        raise GoogleAcknowledgementError()
    return _Check(binding.user_id,binding.intent_id,binding.environment,binding.purchase_token_sha256,
        nonce,lease,value['checkStartedAt'],value['leaseUntil'],acknowledged)


def _evidence(binding,account,check,value):
    now=int(time.time()*1000)
    if (type(value) is not google.GoogleSubscriptionSnapshot or value.user_id!=binding.user_id
            or value.environment!=binding.environment or value.package_name!=google.PACKAGE_NAME
            or value.purchase_token_sha256!=binding.purchase_token_sha256
            or value.app_account_token_sha256!=hashlib.sha256(account.app_account_token.encode()).hexdigest()
            or value.linked_purchase_token_sha256!=binding.linked_purchase_token_sha256
            or (value.product_id,value.base_plan_id,value.billing)!=(binding.first_product_id,binding.first_base_plan_id,binding.first_billing)
            or type(value.checked_at_ms) is not int or not -5000<=now-value.checked_at_ms<=120000
            or value.checked_at_ms<_stamp(check.started_at).timestamp()*1000-5000
            or type(value.acknowledged) is not bool or type(value.provider_allows_access) is not bool
            or value.state not in google.STATES.values()):raise GoogleAcknowledgementError()
    if (value.provider_allows_access!=(value.state in ('active','grace_period','canceled'))
            or type(value.auto_renew_enabled) is not bool
            or value.state=='active' and not value.auto_renew_enabled
            or value.state=='canceled' and value.auto_renew_enabled
            or value.provider_allows_access and (type(value.access_until_ms) is not int or value.access_until_ms<=now)
            or not value.provider_allows_access and value.access_until_ms is not None):raise GoogleAcknowledgementError()
    if _stamp(check.lease_until).timestamp()*1000<=now:raise GoogleAcknowledgementError()
    return value


def _args(check,evidence):
    return {'p_owner':check.user_id,'p_intent':check.intent_id,'p_environment':check.environment,
        'p_token_sha256':check.purchase_token_sha256,'p_check_nonce':check.nonce,'p_lease_token':check.lease_token,
        'p_checked_at':datetime.fromtimestamp(evidence.checked_at_ms/1000,timezone.utc).isoformat(timespec='milliseconds')}


def _receipt(check,value,field):
    if (not isinstance(value,dict) or type(value.get('googleAcknowledgementVersion')) is not int
            or value['googleAcknowledgementVersion']!=1 or type(value.get(field)) is not bool
            or value.get('userId')!=check.user_id or value.get('intentId')!=check.intent_id
            or value.get('environment')!=check.environment or value.get('purchaseTokenSha256')!=check.purchase_token_sha256
            or value.get('checkNonce')!=check.nonce):raise GoogleAcknowledgementError()
    return value[field]


def _confirm(check,evidence,rpc):
    if not evidence.acknowledged:raise GoogleAcknowledgementError()
    args=_args(check,evidence)
    value=rpc('hof_confirm_google_purchase_acknowledgement',args)
    if (not _receipt(check,value,'confirmed') or value.get('checkedAt') is None
            or _stamp(value['checkedAt'])!=_stamp(args['p_checked_at'])
            or _stamp(value.get('acknowledgedAt')).timestamp()*1000>evidence.checked_at_ms+5000):
        raise GoogleAcknowledgementError()
    return GoogleAcknowledgementResult('acknowledged',check.user_id,check.intent_id,check.environment,
        check.nonce,evidence,value['acknowledgedAt'])


def _empty_response(response,started):
    if response.status_code not in (200,204) or response.headers.get('content-encoding','') not in ('','identity'):
        raise GoogleAcknowledgementError()
    date=parsedate_to_datetime(response.headers.get('date',''))
    if date.tzinfo is None or abs(date.timestamp()-time.time())>300:raise GoogleAcknowledgementError()
    length=response.headers.get('content-length')
    if length is not None and not re.fullmatch(r'0',length):raise GoogleAcknowledgementError()
    for chunk in response.iter_bytes(chunk_size=16384):
        if chunk or time.monotonic()-started>20:raise GoogleAcknowledgementError()
    if time.monotonic()-started>20:raise GoogleAcknowledgementError()


def _post_acknowledgement(binding,account,token,check,evidence,settings):
    # Private only: the coordinator must already have a durable issued=true receipt.
    environment,catalog,credentials=google._configuration(settings)
    if environment!=binding.environment or not any((r['productId'],r['basePlanId'],r['billing'])==
        (binding.first_product_id,binding.first_base_plan_id,binding.first_billing) for r in catalog):
        raise GoogleAcknowledgementError()
    started=time.monotonic();credentials.refresh(google._OAuthRequest())
    # Preserve time for the bounded POST and a new read; never POST after lease expiry.
    if time.monotonic()-started>25 or _stamp(check.lease_until).timestamp()-time.time()<150:
        raise GoogleAcknowledgementError()
    _evidence(binding,account,check,evidence)
    if evidence.acknowledged or evidence.state!='active':raise GoogleAcknowledgementError()
    url=(google.API_ROOT+google.PACKAGE_NAME+'/purchases/subscriptions/'+quote(binding.first_product_id,safe='')
        +'/tokens/'+quote(token,safe='')+':acknowledge')
    google._request('POST',url,headers={'Authorization':'Bearer '+credentials.token,'Content-Type':'application/json'},
        body=b'{}',reader=_empty_response)


def _process_check(owner,account,binding,token,check,rpc,*,env,_consume=None,initial_evidence=None):
    """One prepared owned check; caller owns lease cleanup. No second budget claim."""
    def deliver(result):
        return _consume(result,binding,check,account,rpc,env) if _consume is not None else result
    current=_evidence(binding,account,check,initial_evidence if initial_evidence is not None
        else google.read_current_subscription(owner,account,token,env=env))
    if current.acknowledged:return deliver(_confirm(check,current,rpc))
    result=lambda state,evidence:GoogleAcknowledgementResult(state,owner,binding.intent_id,binding.environment,
        check.nonce,evidence,None)
    if current.state!='active' or not current.provider_allows_access:return deliver(result('pending',current))
    if check.acknowledged_at is not None:return deliver(result('unconfirmed',current))
    if not _receipt(check,rpc('hof_claim_google_acknowledgement',_args(check,current)),'issued'):
        return deliver(result('unconfirmed',current))
    try:
        _post_acknowledgement(binding,account,token,check,current,env)
    except Exception:
        # Ambiguous transport/OAuth/provider outcome is never retried. A fresh
        # read can still prove an acknowledgement that reached Google.
        pass
    current=_evidence(binding,account,check,google.read_current_subscription(owner,account,token,env=env))
    return deliver(_confirm(check,current,rpc) if current.acknowledged else result('unconfirmed',current))


def _run_owned_check(user,account,token_hash,rpc,*,env,_consume=None):
    """Trusted Auth owner + encrypted owned lookup; no client receipt or ACK boolean.

    No automatic retry after a lost prepare/claim/confirm reply. After at most one
    provider write attempt, do one fresh read even if the response was lost. Only
    ACKNOWLEDGED evidence reaches DB confirmation. The optional trusted completion
    consumer runs before lease finish; the acknowledgement-only wrapper grants no access.
    """
    check=None
    try:
        if env.get('ENABLE_NATIVE_GOOGLE_ACKNOWLEDGEMENT')!='true':raise GoogleAcknowledgementError()
        env=dict(env)
        owner=_identity((user or {}).get('id'))
        if type(account) is not StoreAccountIdentity or account.user_id!=owner:raise GoogleAcknowledgementError(409)
        google._configuration(env)  # Parse actual configured credentials; no HTTP or budget yet.
        binding=ownership.get_owned_google(owner,account,token_hash,rpc,env=env)
        if binding is None:raise GoogleAcknowledgementError(409)
        token=ownership.open_purchase_token(binding,env=env)
        value=rpc('hof_prepare_google_purchase_check',{'p_owner':owner,'p_intent':binding.intent_id,
            'p_environment':binding.environment,'p_token_sha256':binding.purchase_token_sha256})
        check=_context(binding,value)
        return _process_check(owner,account,binding,token,check,rpc,env=env,_consume=_consume)
    except GoogleAcknowledgementError:raise
    except Exception as error:
        if getattr(error,'sql_code',None)=='55000':raise GoogleAcknowledgementError(409) from None
        raise GoogleAcknowledgementError() from None
    finally:
        if check is not None:
            try:
                rpc('hof_finish_store_verification',{'p_owner':check.user_id,'p_intent':check.intent_id,'p_lease_token':check.lease_token})
            except Exception:pass


def check_owned_acknowledgement(user,account,token_hash,rpc,*,env):
    """Acknowledgement-only internal reader; stable caller contract, no access/close."""
    return _run_owned_check(user,account,token_hash,rpc,env=env)
