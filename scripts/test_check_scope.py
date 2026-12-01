import unittest
from check_scope import violations, layout_violations, parse_entries, git
class ScopeTests(unittest.TestCase):
    policy = {"lead":["*"], "geometry":["packages/qc-core/src/geometry/"], "tracking":["backend/app/tracking/"], "benchmark":["docs/BENCHMARK.md"]}
    def test_own(self):
        self.assertEqual(violations("geometry/VF-044-guideline-gold", ["packages/qc-core/src/geometry/rules.ts"], self.policy), [])
    def test_cross_role_and_prefix(self):
        self.assertEqual(len(violations("geometry/VF-044-guideline-gold", ["backend/app/tracking/rules.ts","packages/qc-core/src/geometry-evil/x","AGENTS.md"], self.policy)), 3)
    def test_exact_file(self):
        self.assertEqual(len(violations("benchmark/VF-047-eval-protocol", ["docs/BENCHMARK.md","docs/BENCHMARK.md.bak"], self.policy)),1)
    def test_invalid_branch(self):
        self.assertTrue(violations("feature/anything", [], self.policy))
    def test_lead(self):
        self.assertFalse(violations("lead/VF-001-contract", ["AGENTS.md"], self.policy))

class LayoutTests(unittest.TestCase):
    def test_canonical_paths(self):
        paths = ["AGENTS.md", "CLAUDE.md", "GEMINI.md", ".graphifyignore",
                 ".github/copilot-instructions.md", "docs/AGENT_POLICY.md",
                 "packages/qc-core/src/geometry/rules.ts", "benchmark/fixtures/tiny.json",
                 "package-lock.json"]
        self.assertEqual(layout_violations([("100644", p) for p in paths]), [])

    def test_junk_and_config(self):
        paths = ["notes.md", "misc/helper.py", "research/geometry/graphify-out/graph.json",
                 "research/tracking/model.onnx", "extension/src/ui/index.ts.bak",
                 "backend/.env", "frontend/node_modules/foo.js",
                 "packages/qc-core/src/geometry/AGENTS.md", "research/tracking/.codex/hooks.json",
                 "research/geometry/raw.zip", "docs/Thumbs.db"]
        self.assertEqual(len(layout_violations([("100644", p) for p in paths])), len(paths))

    def test_data_and_media_rejected_anywhere(self):
        paths = ["data/a.json", "research/geometry/data/annotation.json", "docs/sample.JPG",
                 "extension/src/ui/driver.mp4", "benchmark/hardcases/frame.png",
                 "docs/original.pdf", "research/tracking/frames.MOV"]
        self.assertEqual(len(layout_violations([("100644", p) for p in paths])), len(paths))

    def test_gitlink_and_null_paths(self):
        entries = parse_entries(b"160000 commit deadbeef\tresearch/geometry/vendor\0"
                                b"100644 blob deadbeef\tdocs/with space.md\0")
        self.assertEqual(len(layout_violations(entries)), 1)
        self.assertEqual(entries[1][1], "docs/with space.md")

    def test_existing_index(self):
        self.assertEqual(layout_violations(parse_entries(git("ls-files", "--stage", "-z"))), [])

class TeamScopeTests(unittest.TestCase):
    def test_actual_policy(self):
        import json
        from pathlib import Path
        policy=json.loads((Path(__file__).resolve().parents[1]/".github/scope.json").read_text())
        self.assertEqual(set(policy),{"lead","geometry","hardcases","tracking","benchmark"})
        self.assertFalse(violations("hardcases/VF-045-case-taxonomy",["benchmark/hardcases/schema.md"],policy))
        self.assertTrue(violations("benchmark/VF-047-eval-protocol",["benchmark/hardcases/schema.md"],policy))
        self.assertTrue(violations("tracking/VF-046-optical-flow",["extension/src/ui/index.ts"],policy))
        self.assertTrue(violations("geometry/VF-044-guideline-gold",["backend/app/tracking/flow.py"],policy))

class LeadLaneTests(unittest.TestCase):
    def test_lanes(self):
        policy={"lead":["*"]}
        self.assertFalse(violations("lead/VF-043-cvat-adapter",["extension/src/adapter/cvat.ts"],policy))
        self.assertTrue(violations("lead/VF-043-cvat-adapter",["extension/src/ui/index.ts"],policy))
        self.assertFalse(violations("lead/VF-060-overlay-ui",["extension/src/ui/index.ts"],policy))
        self.assertTrue(violations("lead/VF-060-overlay-ui",["extension/src/adapter/cvat.ts","extension/manifest.json","packages/qc-core/src/contracts/types.ts"],policy))
        self.assertFalse(violations("lead/VF-048-integration",["extension/manifest.json","extension/src/entry.ts","packages/qc-core/src/contracts/types.ts","scripts/build_extension.mjs"],policy))
        self.assertEqual(len(violations("lead/VF-048-integration",["packages/qc-core/src/tracking/lk.ts","backend/app/tracking/flow.py",".github/workflows/ci.yml","scripts/publish_extension.py","package.json","research/hardcases/sample.md"],policy)),6)
