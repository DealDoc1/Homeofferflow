"""Value-free Stripe test webhook configuration checks."""


def stripe_test_webhook_secret_configured(environ):
    """Return only whether the dedicated test endpoint secret is present."""
    if environ is None or not hasattr(environ, "get"):
        return False
    return bool(str(environ.get("STRIPE_TEST_WEBHOOK_SECRET") or "").strip())
