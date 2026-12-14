import json
from pathlib import Path
import subprocess
import unittest

ROOT=Path(__file__).resolve().parents[1]

class RepresentationDraftRequestRuntimeTests(unittest.TestCase):
    def test_actual_short_and_long_dialogs_reuse_the_request_after_an_uncertain_save(self):
        result=subprocess.run(['node','tests/representation_draft_request.runtime.cjs'],cwd=ROOT,capture_output=True,text=True,timeout=20)
        self.assertEqual(result.returncode,0,(result.stdout+result.stderr)[:1500])
        self.assertEqual(json.loads(result.stdout),{'ok':True,'forms':2})
