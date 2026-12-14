"""Actual browser helper and both checkout actions run in Node without a provider."""
from pathlib import Path
import subprocess
import unittest


class CheckoutRequestRuntimeTests(unittest.TestCase):
    def test_real_helper_and_web_ondemand_replacement_actions(self):
        root=Path(__file__).resolve().parents[1]
        result=subprocess.run(['node','--test',str(root/'tests/subscription_checkout_request.runtime.cjs')],cwd=root,capture_output=True,text=True,timeout=20)
        self.assertEqual(result.returncode,0,result.stdout+result.stderr)
