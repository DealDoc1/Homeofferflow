"""Run the authenticated address gateway and checkout dispatch contract checks."""
import subprocess
import unittest
from pathlib import Path


class AddressLookupRuntimeTests(unittest.TestCase):
    def test_authenticated_gateway_and_existing_function_dispatch(self):
        root = Path(__file__).resolve().parents[1]
        result = subprocess.run(
            ["node", "--test", "tests/address_lookup.runtime.cjs"],
            cwd=root, capture_output=True, text=True, timeout=30,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
