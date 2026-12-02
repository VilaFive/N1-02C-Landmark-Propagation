"""Check relative Markdown links and #anchors in tracked .md files (local audit tool, stdlib only).

    python check_md_links.py <repo root>

Rules: [text](path), [text](path#anchor), [text](#anchor). http(s)/mailto links are listed, not fetched.
Anchors use GitHub slug rules (lowercase, drop punctuation except - and _, spaces -> -; Vietnamese letters kept).
Also reports bare repo paths written in backticks or plain text that look like files but do not exist.
"""
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

root = Path(sys.argv[1]).resolve()
files = [root / p for p in subprocess.check_output(["git", "ls-files", "*.md"], cwd=root, text=True).split()]
LINK = re.compile(r"\[[^\]]*\]\(([^)\s]+)\)")
PATHLIKE = re.compile(r"(?<![\w/.-])((?:docs|scripts|research|extension|packages|backend|benchmark|\.github)/[\w./-]+\.(?:md|py|mjs|ts|json|js|csv|ps1|html|yml))(?!\w)")


def slug(h):
    h = h.strip().lower()
    h = re.sub(r"[`*_]", lambda m: "_" if m.group(0) == "_" else "", h)
    out = []
    for ch in h:
        cat = unicodedata.category(ch)
        if ch in "-_ " or cat[0] in "LN" or cat == "Mn":
            out.append("-" if ch == " " else ch)
    return "".join(out)


def anchors(path):
    text = path.read_text(encoding="utf-8")
    text = re.sub(r"```.*?```", "", text, flags=re.S)
    seen, res = {}, set()
    for h in re.findall(r"^#{1,6}\s+(.*)$", text, flags=re.M):
        s = slug(h)
        n = seen.get(s, 0)
        res.add(s if n == 0 else f"{s}-{n}")
        seen[s] = n + 1
    return res


bad, external, stale = [], set(), []
for f in files:
    text = f.read_text(encoding="utf-8")
    body = re.sub(r"```.*?```", "", text, flags=re.S)
    for target in LINK.findall(body):
        if re.match(r"(https?|mailto):", target):
            external.add(target)
            continue
        path, _, anchor = target.partition("#")
        dest = (f.parent / path).resolve() if path else f
        if not dest.exists():
            bad.append(f"{f.relative_to(root)} -> {target} (missing file)")
        elif anchor and dest.suffix == ".md" and anchor not in anchors(dest):
            bad.append(f"{f.relative_to(root)} -> {target} (missing anchor)")
    for p in set(PATHLIKE.findall(body)):
        if not (root / p).exists():
            stale.append(f"{f.relative_to(root)} mentions {p}")
print(f"checked {len(files)} Markdown files")
print("BROKEN relative links/anchors:", len(bad))
for b in bad:
    print("  ", b)
print("Mentioned repo paths that do not exist:", len(stale))
for s in sorted(stale):
    print("  ", s)
print("external links (not fetched):", len(external))
