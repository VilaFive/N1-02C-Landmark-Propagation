"""Exercise distribution using temporary Git repositories, not GitHub or real data."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from publish_extension import publish, validate_package, REPOSITORY

class DistributionTests(unittest.TestCase):
    def test_first_update_stale_and_invalid(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            remote, repo, package = (root / x for x in ("remote.git", "repo", "package"))
            subprocess.run(["git", "init", "--bare", str(remote)], check=True, capture_output=True)
            subprocess.run(["git", "init", "-b", "main", str(repo)], check=True, capture_output=True)
            def git(*args):
                return subprocess.check_output(["git", *args], cwd=repo, text=True).strip()
            git("config", "user.name", "Test")
            git("config", "user.email", "test@example.invalid")
            git("remote", "add", "origin", str(remote))
            def source(text):
                (repo / "README.md").write_text(text, encoding="utf-8")
                git("add", "README.md")
                git("commit", "-m", text)
                git("push", "origin", "main")
                return git("rev-parse", "HEAD")
            def metadata(sha):
                (package / "build-info.json").write_text(json.dumps({"repository":REPOSITORY,"commit":sha}), encoding="utf-8-sig")
            a = source("first")
            (package / "extension" / "src").mkdir(parents=True)
            (package / "manifest.json").write_text(json.dumps({"manifest_version":3,"name":"VilaFive N1-02C Test","action":{"default_popup":"extension/demo.html"}}), encoding="utf-8")
            (package / "extension" / "demo.html").write_text("synthetic", encoding="utf-8")
            (package / "extension" / "permissions.html").write_text("synthetic", encoding="utf-8")
            (package / "extension" / "bootstrap.js").write_text("// test", encoding="utf-8")
            (package / "extension" / "src" / "demo.js").write_text("// test", encoding="utf-8")
            old = package / "extension" / "src" / "old.js"
            old.write_text("// stale file", encoding="utf-8")
            metadata(a)
            previous = Path.cwd()
            try:
                os.chdir(repo)
                publish(package, a)
                first = git("ls-remote", "origin", "refs/heads/extension-build").split()[0]
                git("fetch", "origin", "refs/heads/extension-build")
                self.assertIn("extension/src/old.js", git("ls-tree", "-r", "--name-only", "FETCH_HEAD"))
                self.assertNotIn("README.md", git("ls-tree", "-r", "--name-only", "FETCH_HEAD"))
                b = source("second")
                publish(package, a)
                self.assertEqual(first, git("ls-remote", "origin", "refs/heads/extension-build").split()[0])
                old.unlink()
                metadata(b)
                publish(package, b)
                git("fetch", "origin", "refs/heads/extension-build")
                second = git("rev-parse", "FETCH_HEAD")
                self.assertNotEqual(first, second)
                self.assertEqual(first, git("rev-parse", second+"^"))
                self.assertNotIn("old.js", git("ls-tree", "-r", "--name-only", second))
                metadata_bytes = subprocess.check_output(["git", "show", second+":build-info.json"], cwd=repo)
                self.assertEqual(b, json.loads(metadata_bytes.decode("utf-8-sig"))["commit"])
                self.assertEqual(b, git("rev-parse", "HEAD"))
                self.assertEqual("", git("status", "--porcelain"))
                (package / "private.json").write_text("not runtime", encoding="utf-8")
                with self.assertRaises(ValueError):
                    validate_package(package, b)
                (package / "private.json").unlink()
                with self.assertRaises(ValueError):
                    validate_package(package, a)
            finally:
                os.chdir(previous)
