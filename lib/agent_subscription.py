"""Owner-scoped subscription projection shared by authenticated API clients."""
from datetime import datetime, timezone
import uuid


DISPLAY_FIELDS = (
    "role", "plan", "status", "packet_limit", "trial_ends_at", "current_period_end",
    "cancel_at_period_end", "cancel_at",
)

ACCESS_SUBSCRIPTION_STATUSES = ('active', 'trialing', 'free_admin')
RECOVERABLE_SUBSCRIPTION_STATUSES = (*ACCESS_SUBSCRIPTION_STATUSES, 'past_due', 'incomplete', 'unpaid', 'paused')
INACTIVE_SUBSCRIPTION_STATUSES = ('beta', 'canceled', 'incomplete_expired')


def _probe_owner(value):
    try:
        if not isinstance(value, str):
            raise ValueError()
        owner = str(uuid.UUID(str(value)))
        if not uuid.UUID(owner).int:
            raise ValueError()
        return owner
    except (ValueError, TypeError, AttributeError):
        raise RuntimeError('Could not verify the current subscription.') from None


def _probe_statuses(for_access):
    if type(for_access) is not bool:
        raise RuntimeError('Could not verify the current subscription.')
    return ACCESS_SUBSCRIPTION_STATUSES if for_access else RECOVERABLE_SUBSCRIPTION_STATUSES


def subscription_probe_parameters(user_id, *, for_access=False):
    owner = _probe_owner(user_id)
    statuses = _probe_statuses(for_access)
    return {'user_id': 'eq.' + owner, 'status': 'in.(' + ','.join(statuses) + ')',
            'select': 'id,user_id,status', 'limit': '2'}


def subscription_probe_result(user_id, rows, *, for_access=False):
    owner = _probe_owner(user_id)
    statuses = _probe_statuses(for_access)
    if (not isinstance(rows, list) or len(rows) > 1 or rows and
            (not isinstance(rows[0], dict) or rows[0].get('user_id') != owner
             or rows[0].get('status') not in statuses)):
        raise RuntimeError('Could not verify the current subscription.')
    if rows:
        _probe_owner(rows[0].get('id'))
    return bool(rows)


def subscription_purchase_decision(user_id, rows):
    """Read-only eligibility snapshot; never a purchase authorization or reservation."""
    owner = _probe_owner(user_id)
    if not isinstance(rows, list) or len(rows) > 1:
        raise RuntimeError('Could not verify the current subscription.')
    if not rows:
        return 'eligible'
    row = rows[0]
    if (not isinstance(row, dict) or row.get('user_id') != owner
            or not isinstance(row.get('status'), str)
            or row['status'] not in (*RECOVERABLE_SUBSCRIPTION_STATUSES, *INACTIVE_SUBSCRIPTION_STATUSES)):
        raise RuntimeError('Could not verify the current subscription.')
    _probe_owner(row.get('id'))
    if row['status'] in ACCESS_SUBSCRIPTION_STATUSES:
        return 'has_access'
    return 'billing_recovery_required' if row['status'] in RECOVERABLE_SUBSCRIPTION_STATUSES else 'eligible'


def effective_subscription_result(user_id, value):
    """Accept only the owned server projection; never expose provider identities."""
    owner = _probe_owner(user_id)
    if (not isinstance(value, dict) or type(value.get('effectiveSubscriptionVersion')) is not int
            or value['effectiveSubscriptionVersion'] != 1 or value.get('userId') != owner
            or value.get('source') not in ('none', 'legacy', 'apple', 'google')
            or 'subscription' not in value
            or type(value.get('verificationRequired')) is not bool):
        raise RuntimeError('Your subscription could not be loaded.')
    row = value.get('subscription')
    if row is None:
        if value['source'] != 'none':
            raise RuntimeError('Your subscription could not be loaded.')
        return None
    if (not isinstance(row, dict) or value['source'] == 'none'
            or any(key not in row for key in DISPLAY_FIELDS)
            or row['status'] not in (*RECOVERABLE_SUBSCRIPTION_STATUSES, *INACTIVE_SUBSCRIPTION_STATUSES)
            or not isinstance(row['role'], str) or not isinstance(row['plan'], str)
            or type(row['packet_limit']) is not int):
        raise RuntimeError('Your subscription could not be loaded.')
    if value['source'] in ('apple','google'):
        try:
            expiry = datetime.fromisoformat(row['current_period_end'].replace('Z', '+00:00'))
            if (row['status'] != 'active' or row['role'] != 'agent'
                    or row['plan'] not in ('agent_starter_monthly', 'agent_starter_annual')
                    or row['packet_limit'] != 10 or row['trial_ends_at'] is not None
                    or type(row['cancel_at_period_end']) is not bool or value['verificationRequired']
                    or expiry.tzinfo is None or expiry <= datetime.now(timezone.utc)):
                raise ValueError()
        except Exception:
            raise RuntimeError('Your subscription could not be loaded.') from None
    return {key: row[key] for key in DISPLAY_FIELDS}


async def load_subscription(user, read_effective):
    """Read the shared effective snapshot, with no legacy fallback or write."""
    try:
        owner = _probe_owner((user or {}).get('id'))
    except Exception:
        raise ValueError("Sign in again before loading your subscription.")
    try:
        value = await read_effective(owner)
        row = effective_subscription_result(owner, value)
        if value['verificationRequired'] and not (row and row['status'] in ACCESS_SUBSCRIPTION_STATUSES):
            raise RuntimeError('Your subscription could not be loaded.')
        return row
    except Exception:
        raise RuntimeError('Your subscription could not be loaded.') from None
