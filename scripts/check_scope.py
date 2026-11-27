"""Check PR branch naming and changed paths against trusted base scope policy."""
import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

BRANCH = re.compile(r"(lead|face|pose|extension|benchmark)/VF-[0-9]{3}-[a-z0-9][a-z0-9-]*")
def allowed(path, patterns):
    return any(p == "*" or (path.startswith(p) if p.endswith("/") else path == p) for p in patterns)

def violations(branch, paths, policy):
    match = BRANCH.fullmatch(branch)
    if not match or match[1] not in policy:
        return ["Invalid branch; use role/VF-NNN-short-title"]
    return [f"Out of scope ({match[1]}): {p}" for p in paths if not allowed(p, policy[match[1]])]

def git(*args):
    return subprocess.check_output(["git", *args])

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--base", required=True)
    p.add_argument("--head", default="HEAD")
    p.add_argument("--branch", required=True)
    args = p.parse_args()
    # Resolve refs to commit IDs before diff; no option injection.
    try:
        base = git("rev-parse", "--verify", "--end-of-options", args.base + "^{commit}").decode().strip()
        head = git("rev-parse", "--verify", "--end-of-options", args.head + "^{commit}").decode().strip()
        policy = json.loads(git("show", base + ":.github/scope.json"))
        raw = git("diff", "--name-only", "--no-renames", "-z", base+"..."+head, "--")
        paths = [x.decode("utf-8", errors="surrogateescape") for x in raw.split(b"\0") if x]
        errors = violations(args.branch, paths, policy)
    except (subprocess.CalledProcessError, ValueError) as e:
        print(f"Scope check unavailable: {e}", file=sys.stderr)
        return 2
    for e in errors:
        print(e, file=sys.stderr)
    if errors:
        return 1
    print(f"Scope OK: {args.branch}, {len(paths)} changed files")
    return 0

if __name__ == "__main__":
    sys.exit(main())
