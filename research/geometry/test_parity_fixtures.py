"""Consumer-side check of the parity fixtures, mirrored by the TypeScript port.

    cd research/geometry && python -m unittest -v test_parity_fixtures

Parity rule (make_parity_fixtures.compare): exact for status, reason, IDs, codes, not_checked,
pose_skipped and every other non-float; floats within the tolerance stored in the fixture.
The file is never compared byte for byte.
"""
import json
import unittest

from make_parity_fixtures import OUT, build, compare, report_raw
from vf50_geometry import VERSION, Config, config_fingerprint, structural_check, validate, validate_sequence

FIXTURE = json.loads(OUT.read_text(encoding="utf-8"))
TOL = FIXTURE["tolerance"]


def roundtrip(v):
    return json.loads(json.dumps(v, allow_nan=False))


def run(case):
    inp = case["input"]
    if case["kind"] == "pair":
        return report_raw(validate(inp["reference"], inp["candidate"]))
    if case["kind"] == "sequence":
        seq = validate_sequence(inp["reference"], inp["frames"])
        return {"frames": [report_raw(validate(inp["reference"], f)) for f in inp["frames"]],
                "drift": seq["drift"], "suspicious_ids_last_frame": seq["suspicious_ids_last_frame"]}
    return structural_check(inp["landmarks"], inp["width"], inp["height"])


class ParityFixtureTest(unittest.TestCase):
    def test_locked_version_and_config(self):
        self.assertEqual(FIXTURE["version"], VERSION)
        self.assertEqual(FIXTURE["config_id"], config_fingerprint(Config()))

    def test_every_case_reproduces_from_stored_inputs(self):
        for case in FIXTURE["cases"]:
            with self.subTest(case["name"]):
                self.assertEqual(compare(roundtrip(run(case)), case["expected"], TOL, case["name"]), [])

    def test_decisions_are_away_from_the_threshold(self):
        for case in FIXTURE["cases"]:
            m = case.get("min_score_margin")
            if m is not None:
                self.assertGreaterEqual(m, FIXTURE["min_score_margin"], case["name"])

    def test_covers_every_check_and_status(self):
        self.assertEqual(set(FIXTURE["codes_covered"]), set(Config().checks) | {"drift"})
        statuses = {c["expected"]["status"] for c in FIXTURE["cases"] if c["kind"] == "pair"}
        self.assertEqual(statuses, {"ok", "warning", "unknown"})
        names = {c["name"] for c in FIXTURE["cases"]}
        self.assertTrue({"limit_nose_drag_as_pose", "limit_mouth_shift_under_pitch"} <= names)

    def test_generator_matches_the_file_within_tolerance(self):
        self.assertEqual(compare(roundtrip(build()), FIXTURE), [])


class CompareRuleTest(unittest.TestCase):
    def test_float_within_tolerance_passes(self):
        self.assertEqual(compare(1.0 + 5e-10, 1.0), [])

    def test_float_beyond_tolerance_fails(self):
        self.assertTrue(compare(1.0 + 1e-7, 1.0))

    def test_ids_status_codes_are_exact(self):
        self.assertTrue(compare({"status": "ok"}, {"status": "warning"}))
        self.assertTrue(compare([1, 2], [1, 3]))
        self.assertTrue(compare({"code": "lateral_shift"}, {"code": "corner_shift"}))
        self.assertTrue(compare(None, "insufficient_anchors"))
        self.assertTrue(compare(True, 1))

    def test_missing_or_extra_keys_fail(self):
        self.assertTrue(compare({"a": 1.0}, {"a": 1.0, "b": 2.0}))


if __name__ == "__main__":
    unittest.main()
