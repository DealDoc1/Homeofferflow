"""Run the real browser confirmation UI and its PDF provenance in CI."""
from pathlib import Path
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]


class ContractOfferTermsRuntimeTests(unittest.TestCase):
    def test_pdf_confirmation_and_source_bound_strength(self):
        result = subprocess.run(['node', '--test', 'tests/contract_offer_terms.runtime.cjs'], cwd=ROOT, capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
