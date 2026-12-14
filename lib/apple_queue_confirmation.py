"""Prove an exact unfinished receipt from an already-owned Apple original.

This never reserves, starts or binds a purchase. Current status is separately
verified and recorded before queue finalization is permitted, including inactivity.
"""
from datetime import datetime, timezone
from lib import agent_subscription
from lib import apple_purchase_recovery as recovery
from lib import apple_entitlement_completion as completion
from lib import apple_transaction_verification as receipts, apple_subscription_status as status
from lib.store_purchase_ownership import _identity

FLAGS = ('ENABLE_NATIVE_APPLE_PURCHASE_RECOVERY', 'ENABLE_NATIVE_APPLE_PURCHASE_CONFIRMATION')


class QueueError(ValueError):
    def __init__(self, status_code=503):
        self.status_code = status_code if status_code in (400, 409, 429) else 503
        super().__init__({400:'Choose a valid App Store receipt to check.',
            409:'This receipt could not be matched to your saved subscription.',
            429:'Purchase verification is already running or temporarily limited. Wait before checking again.'
            }.get(self.status_code,'The queued App Store receipt could not be confirmed. Leave it unfinished and check again later.'))


def request_receipt(value):
    try:
        required = {'nativeAppleQueueConfirmationVersion','signedTransaction'}
        if (not isinstance(value,dict) or set(value) not in (required,required|{'intentId'})
                or type(value['nativeAppleQueueConfirmationVersion']) is not int or value['nativeAppleQueueConfirmationVersion']!=1):
            raise ValueError()
        receipts._bounded_jws(value['signedTransaction'])
        # _bounded_jws validates in place; retain only the original bounded string.
        return (_identity(value['intentId']) if 'intentId' in value else None),value['signedTransaction']
    except Exception:
        raise QueueError(400) from None


def confirm(user, request, rpc, *, env):
    intent,signed = request_receipt(request); lease=None;conflict=False
    try:
        if any(env.get(flag)!='true' for flag in FLAGS): raise QueueError()
        owner=_identity((user or {}).get('id'))
        environment,apple_id,_=receipts._context(env)
        status._client(env,environment,'1');receipts._verifier(environment,apple_id)
        value=rpc('hof_claim_apple_purchase_recovery',{'p_owner':owner,'p_intent':intent,'p_environment':environment})
        try: account,reservation,binding,lease=recovery._context(owner,intent,environment,value,env)
        except recovery.RecoveryError as error: raise QueueError(error.status_code) from None
        intent=reservation.intent_id;until=completion._stamp(value['leaseUntil'])
        evidence=receipts.verify_transaction(signed,expected_app_account_token=account.app_account_token,env=env)
        if evidence.original_transaction_id!=binding.original_transaction_id: raise QueueError(409)

        def guarded(name,args):
            nonlocal conflict
            if datetime.now(timezone.utc)>=until: raise QueueError(409)
            try: return rpc(name,args)
            except Exception as error:
                conflict=conflict or getattr(error,'sql_code',None)=='55000'
                raise

        # Receipt identity alone does not establish current access. The existing
        # current-status verifier and nonce-checked write decide the shared state.
        stored=completion.refresh(owner,account,reservation,binding,guarded,env=env)
        if stored.state not in ('active','grace_period','expired','billing_retry','revoked','superseded'): raise QueueError()
        checked=completion._stamp(stored.checked_at);now=datetime.now(timezone.utc)
        if not -5<=(now-checked).total_seconds()<=120: raise QueueError()
        effective=guarded('hof_effective_agent_subscription',{'p_owner':owner})
        subscription=agent_subscription.effective_subscription_result(owner,effective)
        if effective.get('verificationRequired') is not False: raise QueueError(409)
        return {'nativeAppleQueueConfirmationVersion':1,'userId':owner,'intentId':intent,'environment':environment,
            'receiptTransactionId':evidence.transaction_id,'state':stored.state,'verifiedAt':stored.checked_at,
            'finishAllowed':True,'subscription':subscription,'purchaseStarted':False}
    except QueueError:
        raise
    except Exception as error:
        raise QueueError(409 if conflict or getattr(error,'sql_code',None)=='55000' else 503) from None
    finally:
        if lease is not None:
            try: rpc('hof_finish_apple_purchase_recovery',{'p_owner':owner,'p_intent':intent,'p_lease_token':lease})
            except Exception: pass
