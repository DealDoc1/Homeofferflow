import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
INDEX_HTML = (ROOT / "index.html").read_text(encoding="utf-8")


class AiOfferReviewDashboardCopyTests(unittest.TestCase):
    def test_dashboard_describes_the_available_review_without_overclaiming(self):
        self.assertIn("Based on the offer terms entered in HomeOfferFlow.", INDEX_HTML)
        self.assertIn("Reviewing an uploaded PDF does not change this score or your offer terms.", INDEX_HTML)
        self.assertIn("Open Offer Review for a fuller market-and-terms review.", INDEX_HTML)
        self.assertIn("Neither result is legal advice, broker advice, a valuation opinion, or a guarantee of acceptance.", INDEX_HTML)

    def test_dashboard_no_longer_calls_live_review_a_future_placeholder(self):
        self.assertNotIn("placeholder shell for the future Gemini-powered offer score", INDEX_HTML)
        self.assertNotIn("Placeholder score only. This does not call AI yet", INDEX_HTML)
        self.assertNotIn("Future AI Checklist", INDEX_HTML)
        self.assertIn(">Save Review Snapshot<", INDEX_HTML)

    def test_review_result_keeps_anonymized_calibration_tools_admin_only(self):
        self.assertIn('value="ai_review"', INDEX_HTML)
        self.assertIn("openAiCalibrationFeedback()", INDEX_HTML)
        self.assertIn("do not include names, exact addresses, MLS numbers", INDEX_HTML)
        self.assertIn('id="aiFeedbackAnonymized"', INDEX_HTML)
        self.assertIn("AI calibration notes must be anonymized before submission.", INDEX_HTML)
        self.assertIn("const calibrationTools = isCurrentAdmin()", INDEX_HTML)
        self.assertIn("Admin calibration tools", INDEX_HTML)
        self.assertIn("${calibrationTools}", INDEX_HTML)

    def test_review_result_can_copy_a_privacy_reminded_summary(self):
        self.assertIn("copyAiReviewSummary", INDEX_HTML)
        self.assertIn("Copy Review Summary", INDEX_HTML)
        self.assertIn("Remove any private details before sharing.", INDEX_HTML)
        self.assertIn("review.disclaimer", INDEX_HTML)

    def test_review_history_surfaces_repeat_usage_score_momentum(self):
        self.assertIn("saved review${reviews.length === 1 ? '' : 's'}", INDEX_HTML)
        self.assertIn("Latest ${latestScore}/100", INDEX_HTML)
        self.assertIn("Best ${bestScore}/100", INDEX_HTML)
        self.assertIn("Start another transaction", INDEX_HTML)
        self.assertIn('onclick="startAccountTransaction()">Start another transaction', INDEX_HTML)

    def test_review_exposes_input_completeness_confidence_without_changing_score(self):
        self.assertIn("getReviewConfidence", INDEX_HTML)
        self.assertIn("Higher confidence", INDEX_HTML)
        self.assertIn("Confidence describes input completeness, not accuracy", INDEX_HTML)
        self.assertIn("Confidence:", INDEX_HTML)

    def test_admin_dashboard_surfaces_calibration_notes(self):
        self.assertIn("AI Calibration Notes", INDEX_HTML)
        self.assertIn("Feedback and AI Calibration", INDEX_HTML)
        self.assertIn("metrics.aiCalibrationFeedbackCount || 0} / ${metrics.aiCalibrationTarget || 5}", INDEX_HTML)
        self.assertIn("metrics.aiCalibrationReady", INDEX_HTML)


if __name__ == "__main__":
    unittest.main()
