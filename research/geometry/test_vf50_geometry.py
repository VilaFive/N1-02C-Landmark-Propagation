"""Unit tests for the VF50 geometry validator (synthetic data only).

    cd research/geometry && python -m unittest -v test_vf50_geometry
"""
import cmath
import math
import random
import tempfile
import unittest
from pathlib import Path

from check_cvat_xml import read_cvat_images
from synthetic_vf50 import Expression, Pose, jitter, project, template, to_landmarks
from vf50_geometry import (GROUPS, Config, Landmark, fit_similarity, structural_check, validate,
                           validate_sequence)


def face(expr=Expression(), pose=Pose(), noise=0.0, seed=0):
    pts = project(template(expr), pose)
    return jitter(pts, random.Random(seed), noise) if noise else pts


class SimilarityTest(unittest.TestCase):
    def test_recovers_known_transform(self):
        src = [complex(x, y) for x, y in ((0, 0), (3, 1), (1, 4), (-2, 2))]
        a_true, b_true = 1.3 * cmath.exp(1j * math.radians(25)), complex(10, -4)
        a, b = fit_similarity(src, [a_true * p + b_true for p in src])
        self.assertAlmostEqual(abs(a - a_true), 0, places=9)
        self.assertAlmostEqual(abs(b - b_true), 0, places=9)

    def test_no_reflection(self):
        src = [complex(0, 0), complex(1, 0), complex(0, 1)]
        dst = [p.conjugate() for p in src]          # mirror image
        a, _ = fit_similarity(src, dst)
        self.assertLess(abs(a), 0.99)               # cannot explain a mirror with rotation+scale

    def test_degenerate_raises(self):
        with self.assertRaises(ValueError):
            fit_similarity([1 + 1j, 1 + 1j], [0j, 1j])


class TemplateTest(unittest.TestCase):
    def test_template_satisfies_bp1_structure(self):
        lms = to_landmarks(face())
        self.assertEqual(structural_check(lms, 1280, 720), [])
        z = {lm.id: complex(lm.x, lm.y) for lm in lms}
        self.assertGreater(z[0].real, z[9].real)    # driver-left brow on image right
        self.assertGreater(z[14].real, z[26].real)  # driver-left eye on image right
        self.assertGreater(z[13].imag, z[10].imag)  # 13 nose tip below 10


class ValidMotionTest(unittest.TestCase):
    def setUp(self):
        self.ref = to_landmarks(face(noise=1.0, seed=1))

    def check_ok(self, expr=Expression(), pose=Pose(tx=700, ty=300, scale=150, roll_deg=12)):
        rep = validate(self.ref, to_landmarks(face(expr, pose, noise=1.0, seed=2)))
        self.assertEqual(rep.status, "ok", rep.as_dict()["findings"])

    def test_similarity_motion(self):
        self.check_ok()

    def test_eyes_closed_coincident_points_allowed(self):
        self.check_ok(Expression(eye_open_l=0.0, eye_open_r=0.0))

    def test_mouth_open(self):
        self.check_ok(Expression(mouth_open=1.0))

    def test_smile_and_brow_raise(self):
        self.check_ok(Expression(smile=1.0, brow_raise=1.0))

    def test_moderate_yaw(self):
        self.check_ok(pose=Pose(yaw_deg=15))


class ErrorDetectionTest(unittest.TestCase):
    def setUp(self):
        self.ref = to_landmarks(face(noise=1.0, seed=1))
        self.pts = face(Expression(), Pose(tx=660, ty=340, roll_deg=-8), noise=1.0, seed=3)

    def flagged(self, pts):
        return validate(self.ref, to_landmarks(pts)).flagged_ids

    def test_swap_within_eye(self):
        p = dict(self.pts); p[15], p[17] = p[17], p[15]
        self.assertTrue({15, 17} <= self.flagged(p))

    def test_mirror_swap_of_eye_corners(self):
        p = dict(self.pts); p[14], p[26] = p[26], p[14]
        self.assertTrue({14, 26} <= self.flagged(p))

    def test_single_outlier_is_attributed(self):
        p = dict(self.pts); p[33] += 30 * cmath.exp(1j * 0.7)
        fl = self.flagged(p)
        self.assertIn(33, fl)
        self.assertLessEqual(len(fl), 3)

    def test_mouth_block_shift(self):
        p = dict(self.pts)
        for i in GROUPS["moingoai"] + GROUPS["moitrong"]:
            p[i] += 25
        self.assertTrue(set(GROUPS["moingoai"]) <= self.flagged(p))

    def test_never_modifies_input(self):
        cand = to_landmarks(self.pts)
        before = [(lm.id, lm.x, lm.y, lm.state) for lm in cand]
        validate(self.ref, cand)
        self.assertEqual(before, [(lm.id, lm.x, lm.y, lm.state) for lm in cand])


class UnknownTest(unittest.TestCase):
    def test_missing_anchors_returns_unknown(self):
        ref = to_landmarks(face())
        cand = to_landmarks(face(), {i: "outside" for i in (10, 14, 18, 22, 26)})
        rep = validate(ref, cand)
        self.assertEqual(rep.status, "unknown")
        self.assertEqual(rep.findings, [])

    def test_outside_points_are_not_checked(self):
        ref = to_landmarks(face())
        cand = to_landmarks(face(), {i: "outside" for i in GROUPS["mattrai"][1:4]})
        rep = validate(ref, cand)
        self.assertTrue(set(GROUPS["mattrai"][1:4]) <= set(rep.not_checked))


class DriftTest(unittest.TestCase):
    def test_creeping_nose_tip_flagged_before_single_frame_rule(self):
        ref = to_landmarks(face(noise=0.5, seed=1))
        frames = []
        for t in range(1, 9):
            p = face(Expression(), Pose(tx=640 + 3 * t), noise=0.5, seed=10 + t)
            p[13] += 2.2 * t                                    # 17.6 px after 8 frames
            frames.append(to_landmarks(p))
        res = validate_sequence(ref, frames)
        self.assertIn(13, {d["id"] for d in res["drift"]})


class FalseAlarmV02Test(unittest.TestCase):
    """Regressions for the Lead audit of v0.1 (noise, yawn, pitch, tracker states)."""

    def pair(self, seed, expr=Expression(), noise=1.0, scale=130.0, yaw=0.0, pitch=0.0):
        rng = random.Random(seed)
        from synthetic_vf50 import random_pose
        rp = random_pose(rng, strength=0.4)
        rp.scale = scale
        ref = jitter(project(template(Expression()), rp), rng, noise)
        p = random_pose(rng, rp)
        p.yaw_deg, p.pitch_deg = yaw, pitch
        return ref, jitter(project(template(expr), p), rng, noise)

    def test_tracker_states_are_checked(self):
        ref, cand = self.pair(5)
        out = [{"id": i, "x": z.real, "y": z.imag, "visibility": "unknown", "state": "proposed"}
               for i, z in cand.items()]
        rep = validate(to_landmarks(ref), out)
        self.assertEqual(rep.not_checked, [])
        self.assertEqual(rep.status, "ok")

    def test_lost_track_state_is_not_checked(self):
        ref, cand = self.pair(6)
        out = [{"id": i, "x": z.real, "y": z.imag, "visibility": "unknown",
                "state": "lost" if i == 33 else "proposed"} for i, z in cand.items()]
        self.assertIn(33, validate(to_landmarks(ref), out).not_checked)

    def test_noisy_small_face_rarely_warns(self):
        warned = sum(validate(*map(to_landmarks, self.pair(500 + k, noise=2.0, scale=100.0))).status == "warning"
                     for k in range(60))
        self.assertLessEqual(warned, 6)                 # v0.1: ~98% of such frames warned

    def test_yawn_is_valid(self):
        for k in range(10):
            rep = validate(*map(to_landmarks, self.pair(600 + k, Expression(mouth_open=2.0))))
            self.assertEqual(rep.status, "ok", rep.as_dict()["findings"])

    def test_pitch_25_is_explained_by_the_nose(self):
        rep = validate(*map(to_landmarks, self.pair(700, pitch=25)))
        self.assertEqual(rep.status, "ok", rep.as_dict()["findings"])
        self.assertTrue(rep.fit["pose"]["explained"])

    def test_displaced_eye_is_attributed_to_that_eye(self):
        ref, cand = self.pair(800)
        for i in GROUPS["mattrai"]:
            cand[i] += 25
        fl = validate(to_landmarks(ref), to_landmarks(cand)).flagged_ids
        self.assertTrue(set(GROUPS["mattrai"]) <= fl)
        self.assertLessEqual(len(fl - set(GROUPS["mattrai"])), 1)

    def test_upper_lower_points_are_not_order_tested(self):
        ref, cand = self.pair(900)
        cand[17] += 4 * cmath.exp(1j * 0.0)              # small move towards u of 19: not an inversion
        codes = {f.code for f in validate(to_landmarks(ref), to_landmarks(cand)).findings}
        self.assertNotIn("order_inversion", codes)


class PoseCompensationLimitTest(unittest.TestCase):
    """Pose compensation explains a residual; it is not evidence that the points are correct.

    Two masking cases found in the PR59 review are locked here: the report must expose the IDs
    whose checks were skipped or widened, so that a consumer never reads them as verified.
    """

    def pair(self, seed, pitch=0.0):
        rng = random.Random(seed)
        from synthetic_vf50 import random_pose
        rp = random_pose(rng, strength=0.4)
        rp.scale = 130.0
        ref = jitter(project(template(Expression()), rp), rng, 1.0)
        p = random_pose(rng, rp, strength=0.4)
        p.pitch_deg = pitch
        return ref, jitter(project(template(Expression()), p), rng, 1.0), p

    def test_nose_drag_mimicking_pose_is_reported_as_skipped(self):
        # Frontal head; the tracker drags 11/12/13 down with an offset growing to the tip (12 px).
        # This is indistinguishable from pitch in 2D: pose is "explained" and the nose is not flagged.
        ref, cand, p = self.pair(3_000_001)
        down = 1j * cmath.exp(1j * math.radians(p.roll_deg))
        for i, share in ((11, 0.35), (12, 0.7), (13, 1.0)):
            cand[i] += 12 * share * down
        rep = validate(to_landmarks(ref), to_landmarks(cand))
        self.assertTrue(rep.fit["pose"]["explained"])
        self.assertFalse(rep.flagged_ids & set(GROUPS["songmui"]))      # the known miss
        self.assertEqual(set(rep.pose_skipped), set(GROUPS["songmui"]))  # ...but it is not claimed verified
        self.assertIn("pose_skipped", rep.as_dict())

    def test_mouth_shift_under_pitch_is_reported_as_compensated(self):
        # Whole mouth shifted 14 px across the face: caught when frontal, hidden under 20 deg pitch
        # because the parallax bound widens the mouth tolerance by about |r13|.
        shift = lambda c, p: {i: z + (14 * cmath.exp(1j * math.radians(p.roll_deg))
                                      if i in GROUPS["moingoai"] + GROUPS["moitrong"] else 0) for i, z in c.items()}
        mouth = set(GROUPS["moingoai"] + GROUPS["moitrong"])
        ref, cand, p = self.pair(3_100_002)
        frontal = validate(to_landmarks(ref), to_landmarks(shift(cand, p)))
        self.assertTrue(mouth & frontal.flagged_ids)
        self.assertEqual(frontal.pose_compensated, {})
        ref, cand, p = self.pair(3_100_002, pitch=20.0)
        pitched = validate(to_landmarks(ref), to_landmarks(shift(cand, p)))
        self.assertTrue(pitched.fit["pose"]["explained"])
        self.assertFalse(mouth & pitched.flagged_ids)                    # the known miss
        self.assertTrue(mouth <= set(pitched.pose_compensated))          # ...reported as compensated
        self.assertGreater(min(pitched.pose_compensated[i] for i in mouth), 14.0)


class StructuralTest(unittest.TestCase):
    def test_bp1_outer_lip_rule(self):
        lms = to_landmarks(face(), {33: "occluded"})
        codes = {i["code"] for i in structural_check(lms)}
        self.assertIn("bp1_outer_lip_33_39", codes)

    def test_mirrored_face_warns(self):
        pts = {i: complex(1280 - z.real, z.imag) for i, z in face().items()}
        codes = {i["code"] for i in structural_check(to_landmarks(pts))}
        self.assertIn("side_mirrored_or_swapped", codes)


class CvatXmlTest(unittest.TestCase):
    def test_reads_cvat_skeleton_xml(self):
        pts = face()
        sk = "".join(
            f'<skeleton label="{g}" source="manual" z_order="0">'
            + "".join(f'<points label="{i}" source="manual" outside="0" occluded="0" '
                      f'points="{pts[i].real:.2f},{pts[i].imag:.2f}" z_order="0"></points>' for i in ids)
            + "</skeleton>" for g, ids in GROUPS.items())
        xml = f'<annotations><version>1.1</version><image id="0" name="a.png" width="1280" height="720">{sk}</image></annotations>'
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "a.xml"
            path.write_text(xml, encoding="utf-8")
            im = read_cvat_images(path)["a.png"]
        self.assertEqual(len(im["landmarks"]), 50)
        self.assertEqual(structural_check(im["landmarks"], 1280, 720), [])


if __name__ == "__main__":
    unittest.main()
