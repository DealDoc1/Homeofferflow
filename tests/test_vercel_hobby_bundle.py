import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
API_ROOT = ROOT / "api"


class VercelHobbyBundleTests(unittest.TestCase):
    def test_static_build_stages_public_files_and_omits_server_and_untracked_files(self):
        config = json.loads((ROOT / "vercel.json").read_text())
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "scripts").mkdir()
            shutil.copy(ROOT / "scripts/stage_public_site.cjs", root / "scripts")
            public = {"index.html", "404.html", "service-worker.js", "assets/site.js", "20-19_0.pdf"}
            server_or_private = {"lib/module.py", "api/index.py", "private.pdf", "20-18_0.pdf", "assets/source.py"}
            for name in sorted(public | server_or_private):
                path = root / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(name)
            subprocess.run(["git", "init", "-q"], cwd=root, check=True)
            subprocess.run(["git", "add", "--", *sorted(public | server_or_private)], cwd=root, check=True)
            (root / "local.html").write_text("untracked")
            subprocess.run(config["buildCommand"].split(), cwd=root, check=True, capture_output=True)
            output = root / config["outputDirectory"]
            self.assertEqual({p.relative_to(output).as_posix() for p in output.rglob("*") if p.is_file()}, public)
            for name in public:
                self.assertEqual((output / name).read_text(), name)

    def test_production_api_bundle_stays_within_hobby_function_limit(self):
        config = json.loads((ROOT / "vercel.json").read_text())
        ignored = set()
        for line in (ROOT / ".vercelignore").read_text().splitlines():
            line = line.strip()
            if line and not line.startswith("#"):
                ignored.add(line)

        routes = []
        for path in API_ROOT.rglob("*"):
            if not path.is_file() or path.suffix not in {".py", ".js"}:
                continue
            relative = path.relative_to(ROOT).as_posix()
            if "__pycache__" in path.parts or relative in ignored:
                continue
            routes.append(relative)

        self.assertEqual(len(routes), 12, sorted(routes))
        self.assertNotIn("api/fill_pdf_20_19_staging.py", config["functions"])
        self.assertIn("api/fill-pdf.py", config["functions"])


if __name__ == "__main__":
    unittest.main()
