"""CI-only, fast-forward publication of an already tested extension package."""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import uuid

BRANCH = "extension-build"
REPOSITORY = "VilaFive/N1-02C-Landmark-Propagation"
SHA = re.compile(r"[0-9a-f]{40}")
ROOT_FILES = {"manifest.json", "build-info.json", "extension/demo.html", "extension/permissions.html", "extension/bootstrap.js"}

def git(*args, cwd=None):
    return subprocess.check_output(["git", *args], cwd=cwd, text=True).strip()

def run_git(*args, cwd=None):
    subprocess.run(["git", *args], cwd=cwd, check=True)

def validate_package(package, source):
    if not SHA.fullmatch(source):
        raise ValueError("Expected full source commit SHA")
    if not package.is_dir() or package.is_symlink():
        raise ValueError("Package must be a normal directory")
    files = set()
    for p in package.rglob("*"):
        if p.is_symlink():
            raise ValueError("Symlink in extension package")
        if p.is_dir():
            continue
        if not p.is_file():
            raise ValueError("Unsupported package entry")
        rel = p.relative_to(package).as_posix()
        if rel not in ROOT_FILES and not (
            rel.startswith(("extension/src/", "packages/qc-core/src/"))
            and p.suffix == ".js" and not any(part.startswith(".") for part in p.relative_to(package).parts)
        ):
            raise ValueError(f"Unexpected runtime asset: {rel}; review packaging allowlist before adding assets")
        files.add(rel)
    if not ROOT_FILES <= files or "extension/src/demo.js" not in files:
        raise ValueError("Incomplete extension package")
    manifest = json.loads((package / "manifest.json").read_text(encoding="utf-8-sig"))
    info = json.loads((package / "build-info.json").read_text(encoding="utf-8-sig"))
    if manifest.get("manifest_version") != 3 or not manifest.get("name", "").startswith("VilaFive N1-02C"):
        raise ValueError("Invalid extension manifest")
    if info.get("repository") != REPOSITORY or info.get("commit") != source:
        raise ValueError("Build identity does not match main source")
    references = []
    options = manifest.get("options_ui", {}).get("page")
    if options:
        references.append(options)
    popup = manifest.get("action", {}).get("default_popup")
    if popup:
        references.append(popup)
    worker = manifest.get("background", {}).get("service_worker")
    if worker:
        references.append(worker)
    for entry in manifest.get("content_scripts", []):
        references.extend(entry.get("js", []))
        references.extend(entry.get("css", []))
    if any(path not in files for path in references):
        raise ValueError("Manifest references missing runtime file")

def remote_main():
    return git("ls-remote", "--exit-code", "origin", "refs/heads/main").split()[0]

def publish(package, source):
    package = package.resolve(strict=True)
    validate_package(package, source)
    if remote_main() != source:
        print("Skip stale build: main advanced")
        return
    existing = git("ls-remote", "--heads", "origin", f"refs/heads/{BRANCH}")
    if existing:
        run_git("fetch", "--no-tags", "origin", f"refs/heads/{BRANCH}")
        parent = git("rev-parse", "FETCH_HEAD")
    else:
        parent = source
    orphan = f"vf-publish-{uuid.uuid4().hex}"
    with tempfile.TemporaryDirectory(prefix="vf-publish-") as temp:
        work = Path(temp) / "tree"
        run_git("worktree", "add", "--detach", str(work), parent)
        try:
            if not existing:
                run_git("switch", "--orphan", orphan, cwd=work)
            else:
                run_git("rm", "-rf", "--ignore-unmatch", ".", cwd=work)
            shutil.copytree(package, work, dirs_exist_ok=True)
            run_git("add", "--all", "--force", cwd=work)
            diff = subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=work)
            if diff.returncode == 0:
                print("Package already published")
                return
            if diff.returncode != 1:
                raise RuntimeError("Cannot inspect staged build")
            run_git("-c", "user.name=VilaFive CI", "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com",
                    "commit", "-m", f"build: {source}", cwd=work)
            if remote_main() != source:
                print("Skip stale build: main advanced before push")
                return
            # No force: concurrent external changes fail instead of overwriting history.
            run_git("push", "origin", f"HEAD:refs/heads/{BRANCH}", cwd=work)
        finally:
            run_git("worktree", "remove", "--force", str(work))
            if not existing:
                subprocess.run(["git", "branch", "-D", orphan], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--package", required=True, type=Path)
    p.add_argument("--source", required=True)
    a = p.parse_args()
    if os.environ.get("GITHUB_REPOSITORY") != REPOSITORY or os.environ.get("GITHUB_REF") != "refs/heads/main":
        raise SystemExit("Publisher is restricted to main CI in VilaFive; tests call publish() with a temporary local remote.")
    publish(a.package, a.source)

if __name__ == "__main__":
    main()
