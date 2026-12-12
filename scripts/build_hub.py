"""Assemble the static VilaFive Product Hub into dist/hub (ignored by Git).

The tracker is copied byte-for-byte from the published extension-build commit, and the
extension package is the accepted 0.10.2 ZIP, copied unchanged after its SHA-256 is checked.
No dependency, network access or rebuild is involved.
"""
import argparse
import hashlib
import json
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs" / "hub"
EXTENSION_COMMIT = "c69d6cb12a178b50e6ea8b346dec4252204b4c74"
PACKAGE_NAME = "VilaFive-0.10.2-4c1128f.zip"
PACKAGE_SHA256 = "8b38fbe3a074bff64ff08717c661da27de9734129f65130fa805e85f56652fca"


def git(*args):
    return subprocess.check_output(["git", "-C", str(ROOT), *args])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--package", type=Path, help=f"accepted {PACKAGE_NAME}; omit to build without the download")
    parser.add_argument("--out", type=Path, default=ROOT / "dist" / "hub")
    args = parser.parse_args()
    out = args.out.resolve()
    if out.exists():
        shutil.rmtree(out)
    shutil.copytree(SOURCE, out, ignore=shutil.ignore_patterns("README.md"))
    (out / ".nojekyll").write_bytes(b"")

    vendor = {}
    names = git("ls-tree", "-r", "--name-only", EXTENSION_COMMIT, "packages/qc-core/src").decode().split()
    for name in names:
        data = git("show", f"{EXTENSION_COMMIT}:{name}")
        target = out / "vendor" / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        vendor[name] = hashlib.sha256(data).hexdigest()

    package = None
    if args.package:
        data = args.package.read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        if digest != PACKAGE_SHA256:
            raise SystemExit(f"Package SHA-256 mismatch: {digest}")
        downloads = out / "downloads"
        downloads.mkdir()
        (downloads / PACKAGE_NAME).write_bytes(data)
        (downloads / "SHA256SUMS.txt").write_text(f"{digest}  {PACKAGE_NAME}\n", encoding="utf-8")
        package = {"name": PACKAGE_NAME, "bytes": len(data), "sha256": digest}

    hub_commit = git("rev-parse", "HEAD").decode().strip()
    info = {"hub_source_commit": hub_commit, "extension_build_commit": EXTENSION_COMMIT,
            "package": package, "vendor_sha256": vendor}
    (out / "build-info.json").write_text(json.dumps(info, indent=2) + "\n", encoding="utf-8")
    print(f"Built {out} ({len(vendor)} tracker files, package={'yes' if package else 'no'})")


if __name__ == "__main__":
    main()
