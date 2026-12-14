from pathlib import Path
import unittest
import re


ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = ROOT / ".github" / "workflows" / "production-release.yml"


class ProductionReleaseWorkflowTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.text = WORKFLOW.read_text(encoding="utf-8")

    def test_release_requires_manual_dispatch_confirmation(self):
        self.assertIn("workflow_dispatch:", self.text)
        self.assertIn("confirmation:", self.text)
        self.assertIn("inputs.confirmation == 'DEPLOY'", self.text)
        self.assertIn("inputs.confirmation != 'DEPLOY'", self.text)
        self.assertNotIn("\n  push:", self.text)
        self.assertNotIn("[deploy-production]", self.text)
        self.assertNotIn("github.event_name == 'push'", self.text)

    def test_release_runs_preflight_before_deploying(self):
        self.assertIn("needs: verify", self.text)
        self.assertIn("python scripts/release_preflight.py", self.text)
        self.assertNotIn("python scripts/release_base_ref.py", self.text)
        self.assertNotIn("Push-triggered production release", self.text)
        self.assertIn('--base "$RELEASE_BASE"', self.text)
        self.assertIn('--evidence-file "$RELEASE_EVIDENCE"', self.text)
        self.assertNotIn("inputs.base_ref || 'HEAD^'", self.text)
        self.assertIn("python -m unittest discover -s tests -q", self.text)
        self.assertIn("vercel pull --yes --environment=production", self.text)
        self.assertIn("Verify coordinated production database is ready", self.text)
        self.assertIn(
            "python scripts/check_production_schema_readiness.py --env-file .vercel/.env.production.local",
            self.text,
        )
        self.assertIn("SUPABASE_URL: ${{ secrets.SUPABASE_URL }}", self.text)
        self.assertIn("SUPABASE_SECRET_KEY: ${{ secrets.SUPABASE_SECRET_KEY }}", self.text)
        self.assertIn("Check Vercel deployment and spend safety", self.text)
        self.assertIn("python scripts/check_vercel_deployment_capacity.py --limit 12", self.text)
        self.assertIn("vercel build --prod", self.text)
        self.assertIn("vercel deploy --prebuilt --prod --yes", self.text)
        self.assertLess(
            self.text.index("Verify coordinated production database is ready"),
            self.text.index("Build the exact production artifact"),
        )

    def test_release_never_uses_a_remote_build_deploy_command(self):
        deploy_lines = [
            line.strip()
            for line in self.text.splitlines()
            if "vercel deploy" in line and not line.lstrip().startswith("#")
        ]
        self.assertEqual(len(deploy_lines), 1)
        self.assertIn("--prebuilt", deploy_lines[0])

    def test_release_uses_secret_and_checks_canonical_site(self):
        self.assertIn("secrets.VERCEL_TOKEN", self.text)
        self.assertNotIn("--token", self.text)
        self.assertNotIn("VERCEL_TOKEN=", self.text)
        self.assertIn("vercel inspect", self.text)
        self.assertIn("https://www.homeofferflow.com/", self.text)
        self.assertIn("python scripts/check_production_pwa.py --origin https://www.homeofferflow.com", self.text)
        self.assertIn("python scripts/check_production_release.py --origin https://www.homeofferflow.com", self.text)

    def test_prebuilt_release_is_pinned_to_the_existing_project(self):
        self.assertIn("VERCEL_ORG_ID: ${{ secrets.VERCEL_ORG_ID }}", self.text)
        self.assertIn("VERCEL_PROJECT_ID: ${{ secrets.VERCEL_PROJECT_ID }}", self.text)
        self.assertIn("project['projectId'] == os.environ['VERCEL_PROJECT_ID']", self.text)
        self.assertIn("project['orgId'] == os.environ['VERCEL_ORG_ID']", self.text)
        self.assertLess(
            self.text.index("Require existing production target settings"),
            self.text.index("Pull production Vercel environment"),
        )
        self.assertLess(
            self.text.index("Verify the existing production project"),
            self.text.index("Build the exact production artifact"),
        )

    def test_baseline_is_immutable_and_rechecked_before_live_deployment(self):
        self.assertNotIn('default: origin/main', self.text)
        self.assertIn('RELEASE_BASE: ${{ inputs.base_ref }}', self.text)
        self.assertIn('RELEASE_EVIDENCE: ${{ inputs.evidence_file }}', self.text)
        self.assertIn('RELEASE_AUTHOR: ${{ inputs.expected_deploy_author_email }}', self.text)
        self.assertEqual(self.text.count('--base "$RELEASE_BASE" --verify-live'), 2)
        self.assertLess(self.text.index('Validate immutable production baseline'), self.text.index('Run full regression suite'))
        self.assertLess(self.text.index('Verify canonical production baseline'), self.text.index('Build the exact production artifact'))
        self.assertLess(self.text.index('Build the exact production artifact'), self.text.index('Recheck canonical production baseline before deployment'))
        self.assertLess(self.text.index('Recheck canonical production baseline before deployment'), self.text.index('Deploy the prebuilt artifact'))
        for shell in re.findall(r'(?m)^        run:.*(?:\n(?:          .*|[ \t]*$))*', self.text):
            self.assertNotIn('${{ inputs.', shell)

    def test_release_uses_the_current_setup_uv_action_runtime(self):
        self.assertIn("uses: astral-sh/setup-uv@v7", self.text)
        self.assertNotIn("uses: astral-sh/setup-uv@v6", self.text)


if __name__ == "__main__":
    unittest.main()
