from pathlib import Path
import shutil
import subprocess
import unittest

class SubscriptionReadRuntimeTests(unittest.TestCase):
    @unittest.skipUnless(shutil.which('node'), 'Node.js is required')
    def test_actual_subscription_reader_and_loader(self):
        result = subprocess.run(['node', '--test', 'tests/subscription_read_api.runtime.cjs'],
                                cwd=Path(__file__).resolve().parents[1], capture_output=True,
                                text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
