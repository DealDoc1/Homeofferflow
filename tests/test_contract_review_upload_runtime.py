"""Include real browser transport/controller checks in the normal CI suite."""
from pathlib import Path
import subprocess
import unittest

ROOT=Path(__file__).resolve().parents[1]


class ContractReviewUploadRuntimeTests(unittest.TestCase):
    def run_runtime(self,name):
        result=subprocess.run(['node','--test',str(Path(__file__).with_name(name))],cwd=ROOT,capture_output=True,text=True,timeout=30)
        self.assertEqual(result.returncode,0,result.stdout+result.stderr)

    def test_large_private_upload_transport(self):
        self.run_runtime('contract_review_upload.runtime.cjs')

    def test_actual_dashboard_score_context_and_large_upload_routing(self):
        self.run_runtime('uploaded_contract_score_context.runtime.cjs')
