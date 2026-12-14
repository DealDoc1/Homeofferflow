from pathlib import Path
import subprocess
import unittest


class PackageCreationPendingRuntimeTests(unittest.TestCase):
    def test_saved_attempt_actions_and_catalog_independent_startup(self):
        root = Path(__file__).parent
        result = subprocess.run(['node', '--test', str(root / 'custom_package_creation_pending.runtime.cjs'),
                                 str(root / 'custom_package_startup.runtime.cjs')], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
