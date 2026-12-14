"""Shared private owner/eligibility/reservation/first-start arbitration.

Store-specific callers validate flags, provider credentials and chosen catalog
before entering. This function never launches a store or grants access.
"""
from datetime import datetime, timezone
from lib import agent_subscription, native_purchase_reservation
from lib.store_purchase_ownership import get_account, _identity


def reserve_and_begin(owner, store, environment, billing, rpc, *, env, error_type):
    conflict = False

    def owned_rpc(name, payload):
        nonlocal conflict
        try:
            return rpc(name, payload)
        except Exception as error:
            conflict = conflict or getattr(error, 'sql_code', None) == '55000'
            raise

    try:
        owner = _identity(owner)
        if store not in ('apple', 'google'):
            raise error_type()
        snapshot = owned_rpc('hof_effective_agent_subscription', {'p_owner': owner})
        current = agent_subscription.effective_subscription_result(owner, snapshot)
        if snapshot['verificationRequired'] or current and current['status'] in agent_subscription.RECOVERABLE_SUBSCRIPTION_STATUSES:
            raise error_type(409)
        account = get_account(owner, owned_rpc)
        if store == 'google':
            from lib.google_native_purchase_reservation import reserve
            reservation = reserve(owner, account, environment, billing, owned_rpc, env=env)
        else:
            reservation = native_purchase_reservation.reserve(owner, account, store, environment, billing, owned_rpc, env=env)
        ready = False
        if reservation.started_at is None and (native_purchase_reservation._stamp(reservation.expires_at) - datetime.now(timezone.utc)).total_seconds() > 300:
            ready = native_purchase_reservation.begin(owner, reservation, owned_rpc)
        return account, reservation, ready
    except error_type:
        raise
    except Exception:
        raise error_type(409 if conflict else 503) from None
