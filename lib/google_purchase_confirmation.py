"""Default-off first Google receipt, verified before binding or acknowledgement.

The client supplies a token, never entitlement/status/owner authority. Budget is
claimed before the first provider request; uncertain results preserve the parent.
"""
from datetime import datetime,timezone
import re
from lib import agent_subscription,google_subscription_status as google
from lib import google_purchase_ownership as ownership,google_purchase_acknowledgement as ack
from lib import google_entitlement_completion as completion,google_purchase_recovery as recovery
from lib.native_purchase_reservation import NativePurchaseReservation,_stamp
from lib.store_purchase_ownership import StoreAccountIdentity,_identity

FLAGS=('ENABLE_NATIVE_GOOGLE_PURCHASE_CONFIRMATION',)+recovery.FLAGS


class ConfirmationError(ValueError):
    def __init__(self,status_code=503):
        self.status_code=status_code if status_code in (400,409,429) else 503
        super().__init__({400:'Choose a valid Google Play purchase to confirm.',
            409:'This purchase could not be matched. Recover the existing purchase before trying again.',
            429:'Purchase verification is already running or temporarily limited. Wait before checking again.'
            }.get(self.status_code,'Google Play purchase confirmation could not be completed. Recover the existing purchase before trying again.'))


def request_purchase(value):
    try:
        if (not isinstance(value,dict) or set(value)!={'nativeGoogleConfirmationVersion','intentId','requestHash','purchaseToken'}
                or type(value['nativeGoogleConfirmationVersion']) is not int or value['nativeGoogleConfirmationVersion']!=1
                or not isinstance(value['requestHash'],str) or not re.fullmatch(r'[a-f0-9]{64}',value['requestHash'])):raise ValueError()
        return _identity(value['intentId']),value['requestHash'],google._token(value['purchaseToken'])
    except Exception:raise ConfirmationError(400) from None


def _context(owner,intent,fingerprint,environment,catalog,value):
    if (not isinstance(value,dict) or type(value.get('googleInitialCheckVersion')) is not int
            or value['googleInitialCheckVersion']!=1 or type(value.get('claimed')) is not bool):raise ConfirmationError()
    if not value['claimed']:raise ConfirmationError(429)
    if (value.get('userId')!=owner or value.get('intentId')!=intent or value.get('requestHash')!=fingerprint
            or value.get('environment')!=environment):raise ConfirmationError()
    token=_identity(value.get('appAccountToken'));lease=_identity(value.get('leaseToken'))
    now=datetime.now(timezone.utc)
    account_at=_stamp(value.get('accountCreatedAt'));created=_stamp(value.get('reservationCreatedAt'))
    expires=_stamp(value.get('reservationExpiresAt'));started=_stamp(value.get('reservationStartedAt'))
    check=_stamp(value.get('checkStartedAt'));until=_stamp(value.get('leaseUntil'))
    if (account_at.timestamp()>now.timestamp()+5 or created.timestamp()>now.timestamp()+5
            or started<created or started.timestamp()>now.timestamp()+5 or (expires-created).total_seconds()!=86400
            or not -5<=(now-check).total_seconds()<=120 or (until-check).total_seconds()!=240 or until<=now
            or not any((r['productId'],r['basePlanId'],r['billing'])==
                (value.get('productId'),value.get('basePlanId'),value.get('billing')) for r in catalog)):raise ConfirmationError()
    account=StoreAccountIdentity(owner,token,value['accountCreatedAt'])
    reservation=NativePurchaseReservation(intent,owner,fingerprint,token,'google',environment,value['productId'],value['billing'],
        value['reservationCreatedAt'],value['reservationExpiresAt'],value['reservationStartedAt'],value['basePlanId'])
    return account,reservation,lease


def _consume_initial(result,binding,check,account,rpc,env):
    current=ack._evidence(binding,account,check,result.evidence)
    # An old ended receipt cannot prove a newly started attempt had no charge.
    # Only ACTIVE + acknowledged may fulfill the initial reserved plan.
    if current.state=='active' and result.state=='acknowledged' and current.acknowledged:
        stored=completion._persist(result,binding,check,account,rpc,env)
        return {'confirmationState':'completed','state':stored.state,'verifiedAt':stored.checked_at}
    return {'confirmationState':'pending' if current.state in ('active','pending') else 'recovery_required',
        'state':current.state,'verifiedAt':completion._milliseconds(current.checked_at_ms)}


def confirm(user,request,rpc,*,env):
    intent,fingerprint,purchase_token=request_purchase(request)
    lease=None
    try:
        env=dict(env)
        if any(env.get(flag)!='true' for flag in FLAGS):raise ConfirmationError()
        owner=_identity((user or {}).get('id'));environment,catalog,_=google._configuration(env)
        # Validate actual encryption configuration locally before budget/Google work.
        ownership._keys(env)[ownership._kid(env.get('NATIVE_STORE_TOKEN_ACTIVE_KEY_ID'))]
        context=rpc('hof_claim_google_initial_verification',{'p_owner':owner,'p_intent':intent,'p_request_hash':fingerprint})
        account,reservation,lease=_context(owner,intent,fingerprint,environment,catalog,context)
        current=google.read_current_subscription(owner,account,purchase_token,env=env)
        binding=ownership.bind_google(owner,account,reservation,current,purchase_token,rpc,env=env)
        adopted=rpc('hof_adopt_google_initial_check',{'p_owner':owner,'p_intent':intent,'p_request_hash':fingerprint,
            'p_lease_token':lease,'p_token_sha256':binding.purchase_token_sha256})
        check=ack._context(binding,adopted)
        if (check.lease_token!=lease or check.nonce!=lease or _stamp(check.started_at)!=_stamp(context['checkStartedAt'])
                or _stamp(check.lease_until)!=_stamp(context['leaseUntil'])):raise ConfirmationError()
        value=ack._process_check(owner,account,binding,purchase_token,check,rpc,env=env,
            _consume=_consume_initial,initial_evidence=current)
        subscription=agent_subscription.effective_subscription_result(owner,rpc('hof_effective_agent_subscription',{'p_owner':owner}))
        return {'nativeGoogleConfirmationVersion':1,'userId':owner,'intentId':intent,'environment':environment,
            **value,'subscription':subscription,'purchaseStarted':False}
    except ConfirmationError:raise
    except (ack.GoogleAcknowledgementError,completion.GoogleCompletionError) as error:
        raise ConfirmationError(error.status_code) from None
    except Exception as error:
        raise ConfirmationError(409 if getattr(error,'sql_code',None)=='55000' else 503) from None
    finally:
        if lease is not None:
            try:rpc('hof_finish_store_verification',{'p_owner':owner,'p_intent':intent,'p_lease_token':lease})
            except Exception:pass
