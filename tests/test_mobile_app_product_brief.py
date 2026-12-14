from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]
BRIEF = (ROOT / "docs" / "MOBILE_APP_PRODUCT_BRIEF.md").read_text(encoding="utf-8")


class MobileAppProductBriefTests(unittest.TestCase):
    def test_brief_requires_full_native_workflows_without_website_handoffs(self):
        normalized = " ".join(BRIEF.split())
        self.assertIn("there is no public native-store launch", normalized)
        self.assertIn("native app to work like the website without browser handoffs", normalized)
        self.assertIn("create, save, resume, duplicate and fully edit buyer-offer interviews", normalized)
        self.assertIn("complete representation, listing and custom document packages in the app", normalized)

    def test_native_scope_is_agent_first_and_reuses_authorization(self):
        for phrase in (
            "complete existing agent workflow inside iOS and Android",
            "Reuse Supabase Auth",
            "must never contain a service-role key",
            "existing RLS-protected tables",
            "no new buyer, seller, or broker data access",
            "no separate form-access system",
            "without a brokerage seat or per-agent attestation",
            "existing subscription entitlements, private-record ownership",
        ):
            self.assertIn(phrase, BRIEF)

    def test_mobile_release_requires_privacy_and_pdf_regression_gates(self):
        for phrase in (
            "notification payloads are redacted",
            "rendered-PDF golden suite",
            "completed-signature",
            "iOS and Android devices",
        ):
            self.assertIn(phrase, BRIEF)


if __name__ == "__main__":
    unittest.main()
