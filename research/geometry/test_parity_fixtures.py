"""Consumer-side check of the parity fixtures, mirrored by the TypeScript port.

    cd research/geometry && python -m unittest -v test_parity_fixtures
"""
import json
import math
import unittest

from make_parity_fixtures import OUT, build, dumps, report_raw
from vf50_geometry import VERSION, Config, config_fingerprint, structural_check, validate, validate_sequence

FIXTURE = json.loads(OUT.read_text(encoding="utf-8"))
TOL = FIXTURE["tolerance"]


def close(test, got, want, path):
    """Exact for strings/ints/None/structure; abs+rel tolerance for floats."""
    if isinstance(want, float) or (isinstance(got, float) and isinstance(want, (int, float))):
        test.assertTrue(abs(got - want) <= TOL["abs"] + TOL["rel"] * abs(want), f"{path}: {got} != {want}")
    elif isinstance(want, dict):
        test.assertEqual(sorted(got), sorted(want), path)
        for k in want:
            close(test, got[k], want[k], f"{path}.{k}")
    elif isinstance(want, list):
        test.assertEqual(len(got), len(want), path)
        for i, (g, w) in enumerate(zip(got, want)):
            close(test, g, w, f"{path}[{i}]")
    else:
        test.assertEqual(got, want, path)


def roundtrip(v):
    return json.loads(json.dumps(v, allow_nan=False))


class ParityFixtureTest(unittest.TestCase):
    def test_locked_version_and_config(self):
        self.assertEqual(FIXTURE["version"], VERSION)
        self.assertEqual(FIXTURE["config_id"], config_fingerprint(Config()))

    def test_every_case_reproduces_from_stored_inputs(self):
        for case in FIXTURE["cases"]:
            with self.subTest(case["name"]):
                inp, want = case["input"], case["expected"]
                if case["kind"] == "pair":
                    got = report_raw(validate(inp["reference"], inp["candidate"]))
                elif case["kind"] == "sequence":
                    reps = [report_raw(validate(inp["reference"], f)) for f in inp["frames"]]
                    seq = validate_sequence(inp["reference"], inp["frames"])
                    got = {"frames": reps, "drift": seq["drift"],
                           "suspicious_ids_last_frame": seq["suspicious_ids_last_frame"]}
                else:
                    got = structural_check(inp["landmarks"], inp["width"], inp["height"])
                close(self, roundtrip(got), want, case["name"])

    def test_decisions_are_away_from_the_threshold(self):
        for case in FIXTURE["cases"]:
            m = case.get("min_score_margin")
            if m is not None:
                self.assertGreaterEqual(m, FIXTURE["min_score_margin"], case["name"])

    def test_covers_every_check_and_status(self):
        self.assertEqual(set(FIXTURE["codes_covered"]),
                         set(Config().checks) | {"drift"})
        statuses = {c["expected"]["status"] for c in FIXTURE["cases"] if c["kind"] == "pair"}
        self.assertEqual(statuses, {"ok", "warning", "unknown"})

    def test_generator_is_deterministic(self):
        self.assertEqual(dumps(build()), OUT.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
