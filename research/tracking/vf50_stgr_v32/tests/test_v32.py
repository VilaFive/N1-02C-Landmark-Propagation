import copy
import tempfile
import unittest
from pathlib import Path

import numpy as np
import torch

from research.tracking.vf50_stgr.dataset import canonical_face
from research.tracking.vf50_stgr_v3.correspondence import ImageCorrespondence
from research.tracking.vf50_stgr_v32 import data
from research.tracking.vf50_stgr_v32.association import FaceAssociation, apply, coherent_fit
from research.tracking.vf50_stgr_v32.contours import arc_length, contour_evidence
from research.tracking.vf50_stgr_v32.evaluation import continuous_metrics, identity_metrics, runs
from research.tracking.vf50_stgr_v32.matching import FaceMatcher, contextual_safe
from research.tracking.vf50_stgr_v32.session import IdentitySession


def seed():
    return canonical_face().astype(np.float32) * .75


def options(points, offsets=(0, 70)):
    return [[{"xy": (p + [offsets[j % len(offsets)], 0]).tolist(),
              "image_evidence": {"similarity": .99 - .01 * j}} for j in range(16)] for p in points]


def evidence():
    return dict(finite=True, similarity=.95, cycle_px=1., global_margin=-.02,
        conditional_margin=.08, global_entropy=.6, conditional_entropy=.6,
        competitor_excluded=True, contour={"compatible": True})


class IdentityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)

    def test_second_or_third_peak_allowed_with_excluded_competitor(self):
        self.assertTrue(contextual_safe(evidence()))

    def test_competitor_in_context_still_blocks(self):
        e = evidence()
        e["competitor_excluded"] = False
        self.assertFalse(contextual_safe(e))

    def test_no_blanket_margin_relaxation(self):
        e = evidence()
        e["conditional_margin"] = -.01
        self.assertFalse(contextual_safe(e))

    def test_cycle_cannot_be_overruled_by_geometry(self):
        e = evidence()
        e["cycle_px"] = 4.
        self.assertFalse(contextual_safe(e))

    def test_final_coordinate_low_similarity_blocks(self):
        e = evidence()
        e["similarity"] = .79
        self.assertFalse(contextual_safe(e))

    def test_conditional_entropy_is_not_ignored(self):
        e = evidence()
        e["conditional_entropy"] = .99
        self.assertFalse(contextual_safe(e))

    def test_anatomy_cannot_explain_wrong_side(self):
        e = evidence()
        e["contour"]["compatible"] = False
        self.assertFalse(contextual_safe(e))

    def test_motion_prevents_higher_similarity_identity_switch(self):
        association = FaceAssociation(seed())
        for t in range(1, 5):
            rows = options(seed() + [t, 0])
            out = association.step(rows, lambda xy: .99 if xy.mean(0)[0] > seed().mean(0)[0] + 50 else .9)
            self.assertIsNotNone(out["selected"])
            self.assertLess(np.linalg.norm(out["selected"]["center"] - seed().mean(0) - [t, 0]), 3)
            self.assertEqual(out["track_id"], "seed-selected-driver")

    def test_no_face_support_means_unresolved(self):
        association = FaceAssociation(seed())
        rows = options(seed())
        for row in rows:
            for c in row:
                c["image_evidence"]["similarity"] = .1
        out = association.step(rows, lambda xy: .2)
        self.assertIsNone(out["selected"])
        self.assertEqual(out["gap"], 1)

    def test_mixed_face_fit_does_not_average_two_faces(self):
        points = seed()
        rows = options(points)
        rows[25:] = options(points[25:], (70, 0))
        fit = coherent_fit(points, rows, np.array([[1., 0.], [0., 1.], [0., 0.]]))
        self.assertIsNotNone(fit)
        np.testing.assert_allclose(apply(fit["matrix"], points), points, atol=.001)

    def test_face_appearance_failure_never_updates_reference(self):
        association = FaceAssociation(seed())
        before = association.last_matrix.copy()
        out = association.step(options(seed()), lambda xy: .2)
        self.assertIsNone(out["selected"])
        np.testing.assert_array_equal(before, association.last_matrix)

    def test_crossing_renderer_marks_occluded_slots_ineligible(self):
        pixels, arrays, _ = data.synthetic(1803, 32, "crossing")
        self.assertEqual(pixels.shape, (32, 144, 304, 4))
        occluded = arrays["visibility"] == 1
        self.assertTrue(occluded.any())
        self.assertFalse(arrays["eligible"][occluded].any())
        self.assertFalse(np.isfinite(arrays["other"][0]).any())

    def test_duplicate_render_is_opaque_ordered_composition(self):
        canvas = np.full((2, 4, 3), 10., np.float32)
        patch = np.full((2, 2, 3), 200., np.float32)
        data.layer(canvas, patch, np.ones((2, 2)), 1)
        np.testing.assert_array_equal(canvas[:, 1:3], patch)

    def test_no_calibration_or_holdout_generation_api(self):
        for split in ("locked", "calibration", "gold", "R02"):
            with self.assertRaises(PermissionError):
                data.generate("does-not-exist", split)

    def test_closed_eye_coincidence_is_allowed(self):
        points = seed()
        for a, b in ((14, 22), (22, 30)):
            points[a:b, 1] = points[a:b, 1].mean()
        e = contour_evidence(points, points, 24, points[28])
        self.assertTrue(e["compatible"])
        self.assertFalse(e["side_known"])

    def test_open_eye_semantic_swap_rejected(self):
        points = seed()
        e = contour_evidence(points, points, 24, points[28], tolerance=.1)
        self.assertFalse(e["compatible"])

    def test_arc_length_is_monotone(self):
        arc = arc_length(seed()[[22, 23, 24, 25, 26]])
        self.assertTrue((np.diff(arc) >= 0).all())
        self.assertAlmostEqual(arc[-1], 1.)

    def test_wrong_face_other_semantic_id_is_counted(self):
        driver = np.repeat(seed()[None], 3, axis=0)
        other = driver + [100, 0]
        pred = np.full_like(driver, np.nan)
        pred[1, 24] = other[1, 15]
        result = identity_metrics(pred, dict(gt=driver, other=other, m2=np.full_like(driver, np.nan)))
        self.assertEqual(result["wrong_face_any_semantic"], 1)
        self.assertEqual(result["wrong_driver_episodes"], 1)

    def test_ambiguous_overlap_not_scored_as_wrong_or_safe(self):
        driver = seed()[None]
        result = identity_metrics(driver, dict(gt=driver, other=driver.copy(), m2=np.full_like(driver, np.nan)))
        self.assertEqual(result["ambiguous_overlap_accepted"], 50)
        self.assertEqual(result["wrong_face_any_semantic"], 0)

    def test_retention_requires_every_intermediate_frame(self):
        driver = np.repeat(seed()[None], 10, axis=0)
        pred = driver.copy()
        pred[5] = np.nan
        result = continuous_metrics(pred, dict(gt=driver, m2=np.full_like(driver, np.nan), eligible=np.ones((10, 50), bool)))
        self.assertEqual(result["continuous_duration_max"], 5)
        self.assertEqual(result["reloss_after_correct_run"], 50)
        self.assertEqual(result["unresolved_eligible"], 50)

    def test_runs_handles_empty_and_edges(self):
        self.assertEqual(runs([]), [])
        self.assertEqual(runs([True, True, False, True]), [(0, 1), (3, 3)])

    def test_one_target_encoding_and_coordinate_evidence(self):
        image = np.random.default_rng(51).integers(0, 256, (144, 304), dtype=np.uint8)
        matcher = FaceMatcher(ImageCorrespondence(), image, seed())
        matcher.begin(image, 1)
        rows = matcher.global_candidates()
        self.assertEqual(matcher.target_encodes, 1)
        self.assertEqual(rows[24][2]["image_evidence"]["xy"], rows[24][2]["xy"])
        self.assertGreaterEqual(rows[24][2]["image_evidence"]["global_entropy"], 0)
        self.assertLessEqual(rows[24][2]["image_evidence"]["global_entropy"], 1.00001)

    def test_real_competing_heatmaps_recover_second_and_third_peak(self):
        for rank in (1, 2):
            matcher = FaceMatcher.__new__(FaceMatcher)
            matcher.width, matcher.height, matcher.device = 40, 20, "cpu"
            matcher.frame, matcher.reference_frame = 1, 0
            matcher.mask_cache, matcher.contour_cache = {}, {}
            matcher.seed = np.repeat([[8., 8.]], 50, axis=0).astype(np.float32)
            matcher.query = torch.zeros(1, 50, 2)
            matcher.query[..., 0] = 1
            matcher.ref_features = torch.zeros(1, 2, 20, 40)
            matcher.ref_features[:, 0] = -1
            matcher.ref_features[0, 0, 8, 8] = 1
            matcher.dst = torch.zeros_like(matcher.ref_features)
            matcher.dst[:, 0] = -1
            for x, score in [(8, .92), (24, .99)] + ([(34, .96)] if rank == 2 else []):
                matcher.dst[0, :, 8, x] = torch.tensor([score, np.sqrt(1 - score ** 2)])
            yy, xx = np.mgrid[:20, :40]
            matcher.grid = np.column_stack((xx.ravel(), yy.ravel())).astype(float)
            matcher.heat = np.repeat(matcher.dst[0, 0].numpy().reshape(1, -1), 50, axis=0)
            matcher.entropy = np.full(50, .2)
            global_rows = matcher.global_candidates()
            self.assertAlmostEqual(global_rows[0][rank]["xy"][0], 8., places=3)
            self.assertFalse(global_rows[0][rank]["safe_image"])
            masks = np.repeat((np.linalg.norm(matcher.grid - [8, 8], axis=-1) <= 7)[None], 50, axis=0)
            selected = matcher.peaks(masks, 1, 0, matcher.seed)
            self.assertTrue(selected[0][0]["safe_image"])
            self.assertTrue(selected[0][0]["image_evidence"]["competitor_excluded"])

    def test_session_cancels_and_refuses_stale_revision(self):
        image = np.zeros((144, 304), np.uint8)
        identity = ("s", "driver", 1, "hash", "r1")
        session = IdentitySession(ImageCorrespondence(), image, seed(), identity)
        with self.assertRaises(ValueError):
            session.step(image, seed(), (*identity[:-1], "r2"), 1)
        self.assertTrue(session.closed)
        self.assertIsNone(session.matcher)

    def test_m2_valid_and_native_slots_are_preserved(self):
        image = np.zeros((144, 304), np.uint8)
        who = ("s", "driver", 1, "hash", "r1")
        session = IdentitySession(ImageCorrespondence(), image, seed(), who)
        m2 = seed().copy()
        m2[7] = np.nan
        out = session.step(image, m2, who, 1, native_ids=(7,))
        np.testing.assert_array_equal(out["prediction"], m2)
        self.assertFalse(out["production_enabled"])
        np.testing.assert_array_equal(session.seed, seed())

    def test_nan_and_out_of_bounds_seed_refused(self):
        image = np.zeros((144, 304), np.uint8)
        for value in (np.nan, 1000):
            points = seed()
            points[0, 0] = value
            with self.assertRaises(ValueError):
                IdentitySession(ImageCorrespondence(), image, points, ("s", "d", 1, "h", "r1"))


if __name__ == "__main__":
    unittest.main()
