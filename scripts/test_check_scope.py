import unittest
from check_scope import violations, layout_violations, parse_entries, git
class ScopeTests(unittest.TestCase):
    policy = {"lead":["*"], "face":["packages/qc-core/src/face/"], "pose":["packages/qc-core/src/pose/"], "benchmark":["docs/BENCHMARK.md"]}
    def test_own(self):
        self.assertEqual(violations("face/VF-002-face-rules", ["packages/qc-core/src/face/rules.ts"], self.policy), [])
    def test_cross_role_and_prefix(self):
        self.assertEqual(len(violations("face/VF-002-face-rules", ["packages/qc-core/src/pose/rules.ts","packages/qc-core/src/face-evil/x","AGENTS.md"], self.policy)), 3)
    def test_exact_file(self):
        self.assertEqual(len(violations("benchmark/VF-005-data", ["docs/BENCHMARK.md","docs/BENCHMARK.md.bak"], self.policy)),1)
    def test_invalid_branch(self):
        self.assertTrue(violations("feature/anything", [], self.policy))
    def test_lead(self):
        self.assertFalse(violations("lead/VF-001-contract", ["AGENTS.md"], self.policy))

class LayoutTests(unittest.TestCase):
    def test_canonical_paths(self):
        paths = ["AGENTS.md", "CLAUDE.md", "GEMINI.md", ".graphifyignore",
                 ".github/copilot-instructions.md", "docs/AGENT_POLICY.md",
                 "packages/qc-core/src/face/rules.ts", "benchmark/fixtures/tiny.json",
                 "package-lock.json"]
        self.assertEqual(layout_violations([("100644", p) for p in paths]), [])

    def test_junk_and_config(self):
        paths = ["notes.md", "misc/helper.py", "research/face/graphify-out/graph.json",
                 "research/pose/model.onnx", "extension/src/ui/index.ts.bak",
                 "backend/.env", "frontend/node_modules/foo.js",
                 "packages/qc-core/src/face/AGENTS.md", "research/pose/.codex/hooks.json",
                 "research/face/raw.zip", "docs/Thumbs.db"]
        self.assertEqual(len(layout_violations([("100644", p) for p in paths])), len(paths))

    def test_gitlink_and_null_paths(self):
        entries = parse_entries(b"160000 commit deadbeef\tresearch/face/vendor\0"
                                b"100644 blob deadbeef\tdocs/with space.md\0")
        self.assertEqual(len(layout_violations(entries)), 1)
        self.assertEqual(entries[1][1], "docs/with space.md")

    def test_existing_index(self):
        self.assertEqual(layout_violations(parse_entries(git("ls-files", "--stage", "-z"))), [])
