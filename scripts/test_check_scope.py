import unittest
from check_scope import violations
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
