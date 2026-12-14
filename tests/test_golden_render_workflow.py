import os
import pathlib
import re
import subprocess
import sys
import unittest


ROOT = pathlib.Path(__file__).resolve().parents[1]
WORKFLOW = (ROOT / ".github" / "workflows" / "test.yml").read_text(encoding="utf-8")


class GoldenRenderWorkflowTests(unittest.TestCase):
    def test_native_helpers_can_import_shared_python_fixtures_from_mobile(self):
        block = WORKFLOW.split('- name: Run native application tests', 1)[1].split('\n      - name:', 1)[0]
        configured = re.search(r'(?m)^\s+PYTHONPATH:\s*(.+)$', block)
        self.assertIsNotNone(configured, 'Native fixture helpers need the repository import path.')
        path = configured.group(1).strip().strip("\"'")
        path = path.replace('${{ github.workspace }}', str(ROOT))
        probe = "import importlib.util; print(importlib.util.find_spec('tests.test_native_purchase_eligibility').origin)"
        ran = subprocess.run([sys.executable, '-c', probe], cwd=ROOT / 'mobile',
                             env={**os.environ, 'PYTHONPATH': path}, capture_output=True, text=True)
        self.assertEqual(ran.returncode, 0, ran.stderr)
        self.assertEqual(pathlib.Path(ran.stdout.strip()).resolve(),
                         (ROOT / 'tests/test_native_purchase_eligibility.py').resolve())

    def test_native_regressions_cannot_be_dropped_from_the_release_branch(self):
        self.assertRegex(WORKFLOW, r'uses: actions/setup-node@[0-9a-f]{40}')
        self.assertIn("node-version: '26.5.0'", WORKFLOW)
        self.assertIn('cache-dependency-path: mobile/package-lock.json', WORKFLOW)
        self.assertIn('run: npm ci --prefix mobile --ignore-scripts --no-audit --no-fund', WORKFLOW)
        self.assertIn('run: npm --prefix mobile test', WORKFLOW)
        self.assertLess(WORKFLOW.index('Install locked native test dependencies'), WORKFLOW.index('Run native application tests'))
        self.assertLess(WORKFLOW.index('Run native application tests'), WORKFLOW.index('Check approved golden packet rendering'))
        self.assertIn("EXPO_NO_TELEMETRY: '1'", WORKFLOW)
        self.assertIn("EXPO_OFFLINE: '1'", WORKFLOW)
        self.assertIn('contents: read', WORKFLOW)
        self.assertIn('runs-on: ubuntu-latest', WORKFLOW)
        self.assertNotIn('pull_request_target:', WORKFLOW)
        self.assertNotIn('continue-on-error:', WORKFLOW)
        self.assertNotIn('secrets.', WORKFLOW)

    def test_ci_runs_approved_render_regression_after_unit_tests(self):
        self.assertIn("Check approved golden packet rendering", WORKFLOW)
        self.assertIn("run: python scripts/check_golden_packet_rendering.py --cross-platform", WORKFLOW)
        self.assertNotIn("python scripts/check_golden_packet_rendering.py --structural-only", WORKFLOW)
        self.assertIn("apt-get install --no-install-recommends -y poppler-utils", WORKFLOW)
        self.assertLess(
            WORKFLOW.index("Run unit tests"),
            WORKFLOW.index("Check approved golden packet rendering"),
        )

    def test_render_guard_bases_its_check_on_exact_signer_geometry(self):
        checker = (ROOT / "scripts" / "check_golden_packet_rendering.py").read_text(encoding="utf-8")
        self.assertIn("SIGNING_GEOMETRY_KEYS", checker)
        self.assertIn("def _field_geometry(fields):", checker)
        self.assertIn('"field_geometry": _field_geometry(fields)', checker)
        self.assertIn('signing field placement changed', checker)
        self.assertIn('"field_geometry": scenario["field_geometry"]', checker)


if __name__ == "__main__":
    unittest.main()
