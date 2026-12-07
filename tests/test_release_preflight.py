from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
SPEC = spec_from_file_location(
    "release_preflight", ROOT / "scripts" / "release_preflight.py"
)
release_preflight = module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(release_preflight)


class ReleasePreflightTests(unittest.TestCase):
    def test_trec_renderer_change_requires_matching_evidence(self):
        result = release_preflight.main(["--changed-file", "lib/trec_62_0.py"])
        self.assertEqual(result, 2)

    def _completed_evidence(self) -> str:
        return """
        Approved source: TXR form revision approved by brokerage.
        Authorization: broker confirmed authorized use.
        Signing plan: buyer and agent roles documented.
        Rendered signed-PDF QA: completed packet visually reviewed.
        Regression: dedicated golden scenario and buyer offer suite passed.
        Release authority: product reviewer approved the release copy.
        Production scope: production offer contract packet.
        """

    def test_non_packet_change_does_not_require_form_evidence(self):
        result = release_preflight.main(["--changed-file", "index.html"])
        self.assertEqual(result, 0)

    def test_packet_change_fails_closed_without_evidence(self):
        result = release_preflight.main(["--changed-file", "api/fill-pdf.py"])
        self.assertEqual(result, 2)

    def test_txr1101_activation_requires_completed_listing_signature_evidence(self):
        args = [
            "--changed-file",
            "supabase/migrations/20261017131634_add_txr1101_listing_drafts.sql",
        ]
        self.assertEqual(release_preflight.main(args), 2)
        with tempfile.TemporaryDirectory() as directory:
            evidence = Path(directory) / "listing.md"
            args.extend(["--evidence-file", str(evidence)])
            restricted_evidence = (
                "\nAuthenticated QA: listing draft and signer review verified.\n"
                "Completed signature visual QA: provider PDF checked.\n"
                "Source revision: approved private source.\n"
                "Agent attestation: verified.\n"
            )
            evidence.write_text(self._completed_evidence() + restricted_evidence)
            self.assertEqual(release_preflight.main(args), 2)
            evidence.write_text(self._completed_evidence() + "\nScope: TXR-1101.\n")
            self.assertEqual(release_preflight.main(args), 2)
            evidence.write_text(evidence.read_text() + restricted_evidence)
            self.assertEqual(release_preflight.main(args), 0)

    def test_txr1102_activation_requires_completed_listing_signature_evidence(self):
        args = [
            "--changed-file",
            "supabase/migrations/20261129040749_add_txr1102_lease_listing_drafts.sql",
        ]
        self.assertEqual(release_preflight.main(args), 2)
        with tempfile.TemporaryDirectory() as directory:
            evidence = Path(directory) / "listing.md"
            args.extend(["--evidence-file", str(evidence)])
            restricted_evidence = (
                "\nAuthenticated QA: listing draft and signer review verified.\n"
                "Completed signature visual QA: provider PDF checked.\n"
                "Source revision: approved private source.\n"
                "Agent attestation: verified.\n"
            )
            evidence.write_text(self._completed_evidence() + restricted_evidence)
            self.assertEqual(release_preflight.main(args), 2)
            evidence.write_text(self._completed_evidence() + "\nScope: TXR-1102.\n")
            self.assertEqual(release_preflight.main(args), 2)
            evidence.write_text(evidence.read_text() + restricted_evidence)
            self.assertEqual(release_preflight.main(args), 0)

    def test_packet_change_accepts_completed_evidence(self):
        with tempfile.TemporaryDirectory() as directory:
            evidence = Path(directory) / "buyer-rep.md"
            evidence.write_text(self._completed_evidence())
            result = release_preflight.main(
                [
                    "--changed-file",
                    "api/fill-pdf.py",
                    "--evidence-file",
                    str(evidence),
                ]
            )
        self.assertEqual(result, 0)

    def test_packet_change_rejects_unrelated_completed_evidence(self):
        with tempfile.TemporaryDirectory() as directory:
            evidence = Path(directory) / "seller-lease.md"
            evidence.write_text(
                self._completed_evidence()
                + "\nProduction scope: TREC 15-7 Seller's Temporary Residential Lease.\n"
            )
            result = release_preflight.main(
                [
                    "--changed-file",
                    "api/fill_pdf_20_19_staging.py",
                    "--evidence-file",
                    str(evidence),
                ]
            )
        self.assertEqual(result, 2)

    def test_packet_change_accepts_scope_matched_evidence(self):
        with tempfile.TemporaryDirectory() as directory:
            evidence = Path(directory) / "20-19.md"
            evidence.write_text(
                self._completed_evidence()
                + "\nProduction scope: 20-19 purchase offer packet.\n"
            )
            result = release_preflight.main(
                [
                    "--changed-file",
                    "api/fill_pdf_20_19_staging.py",
                    "--evidence-file",
                    str(evidence),
                ]
            )
        self.assertEqual(result, 0)

    def test_staging_release_file_requires_20_19_scope_evidence(self):
        with tempfile.TemporaryDirectory() as directory:
            evidence = Path(directory) / "lease.md"
            evidence.write_text(
                self._completed_evidence()
                + "\nProduction scope: TREC 15-7 Seller's Temporary Residential Lease.\n"
            )
            result = release_preflight.main(
                [
                    "--changed-file",
                    "api/fill_pdf_20_19_staging_release17Y.py",
                    "--evidence-file",
                    str(evidence),
                ]
            )
        self.assertEqual(result, 2)

    def test_txr_renderer_change_requires_form_evidence(self):
        result = release_preflight.main(["--changed-file", "lib/txr_1507.py"])
        self.assertEqual(result, 2)

    def test_txr_renderer_change_rejects_unrelated_packet_evidence(self):
        with tempfile.TemporaryDirectory() as directory:
            evidence = Path(directory) / "purchase.md"
            evidence.write_text(self._completed_evidence())
            result = release_preflight.main(
                [
                    "--changed-file",
                    "lib/txr_1507.py",
                    "--evidence-file",
                    str(evidence),
                ]
            )
        self.assertEqual(result, 2)

    def test_txr_renderer_change_accepts_matching_evidence(self):
        with tempfile.TemporaryDirectory() as directory:
            evidence = Path(directory) / "txr-1507.md"
            evidence.write_text(
                self._completed_evidence()
                + "\nProduction scope: TXR-1507 short buyer/tenant representation.\n"
                + "Authenticated preview QA completed. Source vault and source revision verified.\n"
                + "Agent attestation recorded. Completed-signature visual QA passed.\n"
            )
            result = release_preflight.main(
                [
                    "--changed-file",
                    "lib/txr_1507.py",
                    "--evidence-file",
                    str(evidence),
                ]
            )
        self.assertEqual(result, 0)

    def test_txr_renderer_change_requires_restricted_form_gates(self):
        with tempfile.TemporaryDirectory() as directory:
            evidence = Path(directory) / "txr-1507.md"
            evidence.write_text(
                self._completed_evidence()
                + "\nProduction scope: TXR-1507 short buyer/tenant representation.\n"
            )
            result = release_preflight.main(
                [
                    "--changed-file",
                    "lib/txr_1507.py",
                    "--evidence-file",
                    str(evidence),
                ]
            )
        self.assertEqual(result, 2)

    def test_multiple_txr_renderer_changes_require_each_form_marker(self):
        with tempfile.TemporaryDirectory() as directory:
            evidence = Path(directory) / "txr-1507-only.md"
            evidence.write_text(
                self._completed_evidence()
                + "\nProduction scope: TXR-1507 short buyer/tenant representation.\n"
            )
            result = release_preflight.main(
                [
                    "--changed-file",
                    "lib/txr_1501.py",
                    "--changed-file",
                    "lib/txr_1507.py",
                    "--evidence-file",
                    str(evidence),
                ]
            )
        self.assertEqual(result, 2)

    def test_packet_change_rejects_template_placeholders(self):
        with tempfile.TemporaryDirectory() as directory:
            evidence = Path(directory) / "buyer-rep.md"
            evidence.write_text(
                self._completed_evidence() + "\nApproved public-facing scope: [fill this in]\n"
            )
            result = release_preflight.main(
                [
                    "--changed-file",
                    "20-19_0.pdf",
                    "--evidence-file",
                    str(evidence),
                ]
            )
        self.assertEqual(result, 2)

    def test_expected_deploy_author_accepts_the_matching_commit_author(self):
        with patch.object(
            release_preflight, "_git_commit_author_email", return_value="andrewchri@gmail.com"
        ):
            result = release_preflight.main(
                [
                    "--changed-file",
                    "index.html",
                    "--expected-deploy-author-email",
                    "andrewchri@gmail.com",
                ]
            )
        self.assertEqual(result, 0)

    def test_expected_deploy_author_rejects_a_non_member_author(self):
        with patch.object(
            release_preflight, "_git_commit_author_email", return_value="agent@brokerage.com"
        ):
            result = release_preflight.main(
                [
                    "--changed-file",
                    "index.html",
                    "--expected-deploy-author-email",
                    "andrewchri@gmail.com",
                ]
            )
        self.assertEqual(result, 2)


if __name__ == "__main__":
    unittest.main()
