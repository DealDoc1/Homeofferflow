"""Default-off first signed Apple receipt, budgeted before any OCSP/provider I/O."""
from datetime import datetime, timezone
import re
from lib import agent_subscription, apple_transaction_verification as receipts, apple_subscription_status as status
from lib import apple_entitlement_completion as completion
from lib.native_purchase_reservation import NativePurchaseReservation, _stamp
from lib.store_purchase_ownership import StoreAccountIdentity, _identity, bind_apple

FLAGS = ('ENABLE_NATIVE_APPLE_PURCHASE_CONFIRMATION', 'ENABLE_NATIVE_APPLE_PURCHASE_RECOVERY')


class ConfirmationError(ValueError):
    def __init__(self, status_code=503):
        self.status_code = status_code if status_code in (400,409,429) else 503
        super().__init__({400:'Choose a valid App Store purchase to confirm.',
            409:'This purchase could not be matched. Recover the existing purchase before trying again.',
            429:'Purchase verification is already running or temporarily limited. Wait before checking again.'
        }.get(self.status_code,'Apple purchase confirmation could not be completed. Recover the existing purchase before trying again.'))


def request_purchase(value):
    try:
        if (not isinstance(value,dict) or set(value)!={'nativeAppleConfirmationVersion','intentId','requestHash','signedTransaction'}
                or type(value['nativeAppleConfirmationVersion']) is not int or value['nativeAppleConfirmationVersion']!=1
                or not isinstance(value['requestHash'],str) or not re.fullmatch(r'[a-f0-9]{64}',value['requestHash'])):
            raise ValueError()
        receipts._bounded_jws(value['signedTransaction'])
        return _identity(value['intentId']),value['requestHash'],value['signedTransaction']
    except Exception: raise ConfirmationError(400) from None


def _context(owner,intent,fingerprint,environment,catalog,value):
    if (not isinstance(value,dict) or type(value.get('appleInitialCheckVersion')) is not int
            or value['appleInitialCheckVersion']!=1 or type(value.get('claimed')) is not bool): raise ConfirmationError()
    if not value['claimed']: raise ConfirmationError(429)
    if (value.get('userId')!=owner or value.get('intentId')!=intent or value.get('requestHash')!=fingerprint
            or value.get('environment')!=environment or value.get('billing') not in ('monthly','annual')
            or catalog.get(value.get('productId'))!=value.get('billing')):
        raise ConfirmationError()
    token=_identity(value.get('appAccountToken'));lease=_identity(value.get('leaseToken'))
    account_at=_stamp(value.get('accountCreatedAt'));created=_stamp(value.get('reservationCreatedAt'))
    expires=_stamp(value.get('reservationExpiresAt'));started=_stamp(value.get('reservationStartedAt'))
    check=_stamp(value.get('checkStartedAt'));until=_stamp(value.get('leaseUntil'));now=datetime.now(timezone.utc)
    if (started<created or (expires-created).total_seconds()!=86400
            or any(date.timestamp()>now.timestamp()+5 for date in (account_at,created,started))
            or not -5<=(now-check).total_seconds()<=120 or (until-check).total_seconds()!=240 or until<=now):
        raise ConfirmationError()
    account=StoreAccountIdentity(owner,token,value['accountCreatedAt'])
    reservation=NativePurchaseReservation(intent,owner,fingerprint,token,'apple',environment,value['productId'],value['billing'],
        value['reservationCreatedAt'],value['reservationExpiresAt'],value['reservationStartedAt'])
    return account,reservation,lease,until


def confirm(user,request,rpc,*,env):
    intent,fingerprint,signed=request_purchase(request);lease=None;conflict=False
    try:
        settings=dict(env)
        if any(settings.get(flag)!='true' for flag in FLAGS): raise ConfirmationError()
        owner=_identity((user or {}).get('id'));environment,apple_id,catalog=receipts._context(settings)
        status._client(settings,environment,'1');receipts._verifier(environment,apple_id)
        value=rpc('hof_claim_apple_initial_verification',{'p_owner':owner,'p_intent':intent,'p_request_hash':fingerprint})
        account,reservation,lease,until=_context(owner,intent,fingerprint,environment,catalog,value)
        evidence=receipts.verify_transaction(signed,expected_app_account_token=account.app_account_token,env=settings)
        if (evidence.product_id!=reservation.product_id or evidence.billing!=reservation.billing
                or evidence.purchase_ms<_stamp(reservation.started_at).timestamp()*1000-5000
                or evidence.revocation_ms is not None or evidence.is_upgraded): raise ConfirmationError(409)

        def initial_rpc(name,args):
            nonlocal conflict
            if datetime.now(timezone.utc)>=until:
                conflict=True;raise ConfirmationError(409)
            if name=='hof_apply_apple_entitlement':
                name='hof_apply_apple_initial_entitlement';args={**args,'p_lease_token':lease}
            try: return rpc(name,args)
            except Exception as error:
                conflict=conflict or getattr(error,'sql_code',None)=='55000'
                raise

        binding=bind_apple(owner,account,evidence,initial_rpc,expected_environment=environment)
        stored=completion.refresh(owner,account,reservation,binding,initial_rpc,env=settings)
        if stored.state not in ('active','grace_period'): raise ConfirmationError(409)
        subscription=agent_subscription.effective_subscription_result(owner,rpc('hof_effective_agent_subscription',{'p_owner':owner}))
        return {'nativeAppleConfirmationVersion':1,'userId':owner,'intentId':intent,'environment':environment,
            'confirmationState':'completed','state':stored.state,'verifiedAt':stored.checked_at,
            'receiptTransactionId':evidence.transaction_id,
            'subscription':subscription,'purchaseStarted':False}
    except ConfirmationError: raise
    except Exception as error:
        raise ConfirmationError(409 if conflict or getattr(error,'sql_code',None)=='55000' else 503) from None
    finally:
        if lease is not None:
            try: rpc('hof_finish_store_verification',{'p_owner':owner,'p_intent':intent,'p_lease_token':lease})
            except Exception: pass
