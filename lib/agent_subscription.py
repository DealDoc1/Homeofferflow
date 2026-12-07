"""Owner-scoped subscription projection shared by authenticated API clients."""
import urllib.parse
import uuid


DISPLAY_FIELDS = (
    "role", "plan", "status", "packet_limit", "trial_ends_at", "current_period_end",
    "cancel_at_period_end", "cancel_at",
)


async def load_subscription(user, get_rows):
    """Read billing display state for a verified user without returning provider identifiers."""
    try:
        owner = str(uuid.UUID(str((user or {}).get("id") or "")))
    except (ValueError, TypeError, AttributeError):
        raise ValueError("Sign in again before loading your subscription.")
    owner_filter = urllib.parse.quote(owner, safe="")
    columns = ",".join(DISPLAY_FIELDS)
    rows = await get_rows(
        f"hof_subscriptions?user_id=eq.{owner_filter}&select={columns}&limit=2"
    )
    if not isinstance(rows, list) or len(rows) > 1 or (rows and not isinstance(rows[0], dict)):
        raise RuntimeError("Your subscription could not be loaded.")
    if not rows:
        return None
    return {key: rows[0].get(key) for key in DISPLAY_FIELDS}
