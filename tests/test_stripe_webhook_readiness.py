import unittest

from lib.stripe_webhook_readiness import stripe_test_webhook_secret_configured


class StripeWebhookReadinessTests(unittest.TestCase):
    def test_reports_only_presence_of_dedicated_test_secret(self):
        self.assertTrue(stripe_test_webhook_secret_configured({"STRIPE_TEST_WEBHOOK_SECRET": " whsec_test "}))
        self.assertFalse(stripe_test_webhook_secret_configured({"STRIPE_TEST_WEBHOOK_SECRET": "   "}))
        self.assertFalse(stripe_test_webhook_secret_configured({}))
        self.assertFalse(stripe_test_webhook_secret_configured(None))

    def test_dashboard_exposes_boolean_not_secret_and_explains_safe_test_handling(self):
        from pathlib import Path

        root = Path(__file__).resolve().parents[1]
        admin = (root / "api" / "admin-dashboard.py").read_text(encoding="utf-8")
        page = (root / "index.html").read_text(encoding="utf-8")
        self.assertIn('"stripeTestWebhookSecretConfigured": STRIPE_TEST_WEBHOOK_SECRET_CONFIGURED', admin)
        self.assertIn("Stripe Test Webhook Verification", page)
        self.assertIn("legacy test-key fallback remains supported", page)
        self.assertIn("acknowledged and ignored before billing state changes", page)
        self.assertIn("This status never exposes a secret", page)


if __name__ == "__main__":
    unittest.main()
