"""Recover only a unique server-owned Google purchase; no client token or new charge."""
from datetime import datetime,timezone
import re
from lib import agent_subscription,google_subscription_status as status,google_entitlement_completion as completion
from lib.native_purchase_reservation import _stamp
from lib.store_purchase_ownership import StoreAccountIdentity,_identity


FLAGS=('ENABLE_NATIVE_GOOGLE_PURCHASE_RECOVERY','ENABLE_NATIVE_GOOGLE_COMPLETION','ENABLE_NATIVE_GOOGLE_ACKNOWLEDGEMENT')


class RecoveryError(ValueError):
    def __init__(self,status_code=503):
        self.status_code=status_code
        super().__init__({400:'Choose a valid saved purchase to refresh.',
            409:'Your saved Google Play purchase could not be matched. Recover the existing purchase in the app.',
            429:'Purchase verification is already running or temporarily limited. Wait before checking again.'
            }.get(status_code,'Google Play purchase recovery could not be confirmed. No new purchase was started.'))


def request_intent(value):
    try:
        if (not isinstance(value,dict) or set(value) not in ({'nativeGoogleRecoveryVersion'},{'nativeGoogleRecoveryVersion','intentId'})
                or type(value['nativeGoogleRecoveryVersion']) is not int or value['nativeGoogleRecoveryVersion']!=1):raise ValueError()
        return _identity(value['intentId']) if 'intentId' in value else None
    except Exception:raise RecoveryError(400) from None


def _context(owner,intent,environment,value):
    if (not isinstance(value,dict) or type(value.get('googleRecoveryContextVersion')) is not int
            or value['googleRecoveryContextVersion']!=1 or value.get('userId')!=owner
            or value.get('environment')!=environment or intent is not None and value.get('intentId')!=intent):raise RecoveryError()
    actual=_identity(value.get('intentId'));token=_identity(value.get('appAccountToken'))
    created=_stamp(value.get('accountCreatedAt'))
    digest=value.get('purchaseTokenSha256')
    if created.timestamp()>datetime.now(timezone.utc).timestamp()+5 or not isinstance(digest,str) or not re.fullmatch(r'[a-f0-9]{64}',digest):
        raise RecoveryError()
    return actual,StoreAccountIdentity(owner,token,value['accountCreatedAt']),digest


def recover(user,request,rpc,*,env):
    intent=request_intent(request)
    try:
        env=dict(env)
        if any(env.get(flag)!='true' for flag in FLAGS):raise RecoveryError()
        owner=_identity((user or {}).get('id'));environment,_,_=status._configuration(env)
        value=rpc('hof_google_purchase_recovery_context',{'p_owner':owner,'p_intent':intent,'p_environment':environment})
        intent,account,digest=_context(owner,intent,environment,value)
        stored=completion.complete_owned_google({'id':owner},account,digest,rpc,env=env)
        if (type(stored) is not completion.StoredGoogleEntitlement or stored.user_id!=owner
                or stored.intent_id!=intent or stored.environment!=environment or stored.purchase_token_sha256!=digest):raise RecoveryError()
        subscription=agent_subscription.effective_subscription_result(owner,rpc('hof_effective_agent_subscription',{'p_owner':owner}))
        return {'nativeGoogleRecoveryVersion':1,'userId':owner,'intentId':intent,'environment':environment,
            'state':stored.state,'verifiedAt':stored.checked_at,'subscription':subscription,'purchaseStarted':False}
    except RecoveryError:raise
    except completion.GoogleCompletionError as error:raise RecoveryError(error.status_code) from None
    except Exception as error:
        if getattr(error,'sql_code',None)=='55000':raise RecoveryError(409) from None
        raise RecoveryError() from None
