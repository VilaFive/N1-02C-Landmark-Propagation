"""Check PR branch, changed paths and tracked layout using trusted base policy."""
import argparse
import json
import re
import subprocess
import sys

BRANCH = re.compile(r"(lead|geometry|hardcases|tracking|benchmark)/VF-[0-9]{3}-[a-z0-9][a-z0-9-]*")
def allowed(path, patterns):
    return any(p == "*" or (path.startswith(p) if p.endswith("/") else path == p) for p in patterns)

LEAD_LANES = {
    "VF-043": ("extension/src/adapter/", "extension/tests/adapter.test.mjs", "extension/tests/adapter/", "research/lead-adapter/"),
    "VF-060": ("extension/src/ui/", "extension/tests/ui/", "research/lead-ui/"),
    "VF-048": ("extension/src/", "extension/tests/", "extension/manifest.json",
               "extension/demo.html", "scripts/build_extension.mjs",
               "packages/qc-core/src/contracts/", "packages/qc-core/tests/contracts.test.mjs",
               "research/lead-integration/", "docs/INTEGRATION.md", "docs/CONTRACTS.md",
               "docs/INSTALL_EXTENSION.md"),
}

def violations(branch, paths, policy):
    match = BRANCH.fullmatch(branch)
    if not match or match[1] not in policy:
        return ["Invalid branch; use role/VF-NNN-short-title"]
    patterns = policy[match[1]]
    task = branch.split("/", 1)[1][:6]
    if match[1] == "lead" and task in LEAD_LANES:
        patterns = LEAD_LANES[task]
    return [f"Out of scope ({match[1]}/{task}): {p}" for p in paths if not allowed(p, patterns)]

def git(*args):
    return subprocess.check_output(["git", *args])

# Deliberately small repository-specific allowlist, inspired by repository linting.
ROOT_FILES = frozenset({
    ".gitignore", ".graphifyignore", "AGENTS.md", "CLAUDE.md", "GEMINI.md",
    "README.md", "package.json", "package-lock.json", "tsconfig.json",
    "LICENSE", ".env.example",
})
ROOT_DIRS = frozenset({
    ".github", "backend", "benchmark", "docs", "extension",
    "packages", "research", "scripts",
})
LOCAL_DIRS = frozenset({
    ".git", ".local", ".cache", ".venv", "venv", "node_modules", "__pycache__",
    ".pytest_cache", ".ruff_cache", ".mypy_cache", "dist", "build", "coverage",
    "graphify-out", ".graphify_cache", "data", "datasets", "checkpoints", "private",
    "worktrees", "results", ".claude", ".codex", ".gemini", ".cursor", ".agents",
    ".agent", ".vscode", ".idea",
})
AGENT_FILES = frozenset({
    "agents.md", "agents.override.md", "agents.local.md", "claude.md",
    "claude.local.md", "gemini.md", "copilot-instructions.md", ".cursorrules",
    ".mcp.json", "mcp.json",
})
AGENT_ENTRYPOINTS = frozenset({
    "AGENTS.md", "CLAUDE.md", "GEMINI.md", ".github/copilot-instructions.md",
})
ARTIFACT_SUFFIXES = (
    ".zip", ".7z", ".rar", ".tar", ".gz", ".pt", ".pth", ".onnx", ".safetensors",
    ".mp4", ".avi", ".mov", ".mkv", ".webm", ".mpeg", ".mpg", ".m4v",
    ".jpg", ".jpeg", ".png", ".bmp", ".tif", ".tiff", ".webp", ".gif", ".pdf", ".docx",
    ".db", ".sqlite", ".sqlite3", ".log", ".bak", ".orig", ".rej", ".tmp", ".pyc", "~",
)

def layout_violations(entries):
    """Entries are (git mode, path); no reading/executing PR content."""
    errors = []
    for mode, path in entries:
        parts = path.split("/")
        name = parts[-1].lower()
        reason = None
        if mode == "160000":
            reason = "nested repository/submodule requires separate approval"
        elif (len(parts) == 1 and path not in ROOT_FILES) or (
            len(parts) > 1 and parts[0] not in ROOT_DIRS
        ):
            reason = "unapproved top-level path"
        elif any(part.lower() in LOCAL_DIRS for part in parts[:-1]):
            reason = "local/generated/private or agent-config directory"
        elif name in AGENT_FILES and path not in AGENT_ENTRYPOINTS:
            reason = "duplicate or unapproved agent instructions/config"
        elif (name == ".env" or name.startswith(".env.")) and name != ".env.example":
            reason = "environment/secret file"
        elif name in {"graph.json", ".graphify_learning.json", ".ds_store", "thumbs.db"} or name.endswith(ARTIFACT_SUFFIXES):
            reason = "generated artifact, media, document, archive, model, log or backup"
        if reason:
            errors.append(f"Layout: {path!r}: {reason}")
    return errors

def parse_entries(raw):
    entries = []
    for record in raw.split(b"\0"):
        if record:
            metadata, path = record.split(b"\t", 1)
            mode = metadata.split(b" ", 1)[0].decode("ascii")
            entries.append((mode, path.decode("utf-8", errors="surrogateescape")))
    return entries

def tree_entries(ref):
    return parse_entries(git("ls-tree", "-r", "-z", ref))

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--base")
    p.add_argument("--head", default="HEAD")
    p.add_argument("--branch")
    p.add_argument("--layout", action="store_true", help="check Git index paths only; stage intended changes first")
    args = p.parse_args()
    if args.layout:
        try:
            errors = layout_violations(parse_entries(git("ls-files", "--stage", "-z")))
        except (subprocess.CalledProcessError, ValueError) as e:
            print(f"Layout check unavailable: {e}", file=sys.stderr)
            return 2
        for error in errors:
            print(error, file=sys.stderr)
        if not errors:
            print("Layout OK: Git index")
        return int(bool(errors))
    if not args.base or not args.branch:
        p.error("--base and --branch are required unless --layout is used")
    # Resolve refs to commit IDs before diff; no option injection.
    try:
        base = git("rev-parse", "--verify", "--end-of-options", args.base + "^{commit}").decode().strip()
        head = git("rev-parse", "--verify", "--end-of-options", args.head + "^{commit}").decode().strip()
        policy = json.loads(git("show", base + ":.github/scope.json"))
        raw = git("diff", "--name-only", "--no-renames", "-z", base+"..."+head, "--")
        paths = [x.decode("utf-8", errors="surrogateescape") for x in raw.split(b"\0") if x]
        errors = violations(args.branch, paths, policy) + layout_violations(tree_entries(head))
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
