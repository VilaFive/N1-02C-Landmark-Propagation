import unittest
import tempfile
from pathlib import Path
from unittest.mock import patch

import numpy as np

from research.tracking.vf50_stgr.dataset import canonical_face
from research.tracking.vf50_stgr_v33.association import LongGapAssociation as FaceAssociation
from research.tracking.vf50_stgr_v33.association import TargetAssociation
from research.tracking.vf50_stgr_v33.evidence import RegionEvidence, IDENTITY
from research.tracking.vf50_stgr_v33.matching import contextual_safe
from research.tracking.vf50_stgr_v32.matching import contextual_safe as frozen_safe
from research.tracking.vf50_stgr_v32.association import FaceAssociation as FrozenAssociation
from research.tracking.vf50_stgr_v3.correspondence import ImageCorrespondence
from research.tracking.vf50_stgr_v33.session import IdentitySession
from research.tracking.vf50_stgr_v33.experiment import gate, reserve, fixture, support_audit


def seed():
    return canonical_face().astype(np.float32) * .75


def options(points):
    return [[{"xy": p.tolist(), "image_evidence": {"similarity": .99}} for _ in range(16)] for p in points]


class TargetLockTests(unittest.TestCase):
    def test_long_gap_cannot_disable_distance_without_independent_verification(self):
        tracker = FaceAssociation(seed())
        tracker.gap = 25
        out = tracker.step(options(seed() + [180, 0]), lambda xy: .99)
        self.assertGreater(out["hypotheses"][0]["motion_distance"], 36)
        self.assertIsNone(out["selected"], "Appearance-only long-gap distractor must abstain")

    def setUp(self):
        self.image = np.random.default_rng(633).integers(30, 180, (144, 304), dtype=np.uint8)
        self.region = RegionEvidence(self.image, seed())

    def step(self, tracker, image, points, frame):
        self.region.begin(image, frame)
        return tracker.step(options(points), lambda xy: .99, self.region)

    def test_causal_intervention_changes_only_long_gap_decision(self):
        rows = options(seed()+[180, 0])
        old, new = FrozenAssociation(seed()), FaceAssociation(seed())
        old.gap = new.gap = 25
        control = old.step(rows, lambda xy: .99)
        intervention = new.step(rows, lambda xy: .99)
        self.assertIsNotNone(control["selected"])
        self.assertIsNone(intervention["selected"])
        self.assertGreater(control["selected"]["motion_distance"], 36)
        np.testing.assert_array_equal(new.last_matrix, IDENTITY)

    def test_short_gap_rule_preserved_exactly(self):
        old, new = FrozenAssociation(seed()), FaceAssociation(seed())
        for t in range(1, 5):
            rows = options(seed()+[t, 0])
            a, b = old.step(rows, lambda xy: .99), new.step(rows, lambda xy: .99)
            np.testing.assert_array_equal(a["selected"]["matrix"], b["selected"]["matrix"])
            np.testing.assert_array_equal(old.filter, new.filter)

    def test_driver_disappearance_never_references_distractor(self):
        tracker = TargetAssociation(seed(), self.region)
        before = tracker.driver.patch.copy()
        wrong = np.random.default_rng(99).integers(30, 180, (144, 304), dtype=np.uint8)
        for t in range(1, 30):
            out = self.step(tracker, wrong, seed()+[120, 0], t)
            self.assertIsNone(out["selected"])
        np.testing.assert_array_equal(before, tracker.driver.patch)
        np.testing.assert_array_equal(self.region.root, before)
        self.assertEqual(tracker.driver.last_confirmed, 0)
        self.assertEqual(tracker.driver.missed, 29)
        self.assertGreaterEqual(len(tracker.tracks), 2)

    def test_long_gap_reentry_requires_three_fresh_frames(self):
        tracker = TargetAssociation(seed(), self.region)
        tracker.driver.missed = 25
        returned = np.roll(self.image, 120, axis=1)
        for t in (1, 2):
            out = self.step(tracker, returned, seed()+[120, 0], t)
            self.assertIsNone(out["selected"])
            self.assertEqual(out["state"], "reacquisition_candidate")
            self.assertEqual(tracker.driver.last_confirmed, 0)
        out = self.step(tracker, returned, seed()+[120, 0], 3)
        self.assertIsNotNone(out["selected"])
        self.assertEqual(out["state"], "driver_reacquired")
        self.assertEqual(tracker.driver.lineage, "human-seed:0")

    def test_trajectory_posteriors_do_not_alias(self):
        tracker = TargetAssociation(seed(), self.region)
        wrong = np.zeros_like(self.image)
        self.step(tracker, wrong, seed()+[120, 0], 1)
        self.assertEqual(len(tracker.tracks), 2)
        old_filter, old_cov = tracker.driver.filter.copy(), tracker.driver.covariance.copy()
        tracker.tracks[1].filter[:] = 900
        tracker.tracks[1].covariance[:] = 400
        np.testing.assert_array_equal(tracker.driver.filter, old_filter)
        np.testing.assert_array_equal(tracker.driver.covariance, old_cov)

    def test_crossing_keeps_uncommitted_alternatives(self):
        tracker = TargetAssociation(seed(), self.region)
        rows = [[row[0], other[0]]*8 for row, other in zip(options(seed()), options(seed()+[30, 0]))]
        self.region.begin(self.image, 1)
        proof = {"verified": True, "multi_reference": True, "root": {"ncc": .95}}
        before = tracker.driver.matrix.copy()
        with patch.object(self.region, "evaluate", return_value=proof):
            out = tracker.step(rows, lambda xy: .99, self.region)
        self.assertTrue(out["ambiguous"])
        self.assertEqual(out["state"], "identity_ambiguous")
        self.assertIsNone(out["selected"])
        self.assertGreaterEqual(len(tracker.pending), 2)
        self.assertFalse(np.shares_memory(tracker.pending[0]["trajectory"].filter, tracker.pending[1]["trajectory"].filter))
        self.assertFalse(np.shares_memory(tracker.pending[0]["trajectory"].covariance, tracker.driver.covariance))
        self.assertEqual(len(out["alternatives"]), len(tracker.pending))
        np.testing.assert_array_equal(before, tracker.driver.matrix)

    def test_flat_occluder_cannot_confirm_face(self):
        self.region.begin(np.full_like(self.image, 70), 1)
        proof = self.region.evaluate({"matrix": IDENTITY})
        self.assertFalse(proof["verified"])

    def test_reference_lineage_cannot_be_promoted_from_distractor(self):
        tracker = TargetAssociation(seed(), self.region)
        tracker.driver.lineage = "unconfirmed-instance:1"
        out = self.step(tracker, self.image, seed(), 1)
        self.assertIsNone(out["selected"])

    def test_unverified_context_cannot_explain_global_ambiguity(self):
        e = dict(finite=True, similarity=.95, cycle_px=1., global_margin=-.02,
            conditional_margin=.08, global_entropy=.6, conditional_entropy=.6,
            competitor_excluded=True, contour={"compatible": True}, frame=2, reference=0)
        self.assertTrue(frozen_safe(e))
        self.assertFalse(contextual_safe(e))
        e.update(association_verified=True, presence_verified=True, context_frame=2)
        self.assertTrue(contextual_safe(e))
        e["context_frame"] = 1
        self.assertFalse(contextual_safe(e))

    def test_reciprocal_and_entropy_gates_stay_required(self):
        e = dict(finite=True, similarity=.95, cycle_px=4., global_margin=-.02,
            conditional_margin=.08, global_entropy=.6, conditional_entropy=.6,
            competitor_excluded=True, contour={"compatible": True}, frame=2, reference=0,
            association_verified=True, presence_verified=True, context_frame=2)
        self.assertFalse(contextual_safe(e))
        e.update(cycle_px=1., conditional_entropy=.99)
        self.assertFalse(contextual_safe(e))

    def test_persistent_verification_uses_every_actual_frame(self):
        tracker = TargetAssociation(seed(), self.region)
        for t in range(1, 9):
            out = self.step(tracker, self.image, seed(), t)
            self.assertIsNotNone(out["selected"])
            self.assertEqual(tracker.driver.last_confirmed, t)
        out = self.step(tracker, np.zeros_like(self.image), seed(), 9)
        self.assertIsNone(out["selected"])
        self.assertEqual(tracker.driver.last_confirmed, 8)

    def test_session_preserves_m2_and_native_and_revision(self):
        who = ("synthetic", "driver", 1, "seed-hash", "r1")
        session = IdentitySession(ImageCorrespondence(), self.image, seed(), who)
        m2 = seed().copy()
        m2[7] = np.nan
        out = session.step(self.image, m2, who, 1, native_ids=(7,))
        np.testing.assert_array_equal(out["prediction"], m2)
        self.assertFalse(out["production_enabled"])
        with self.assertRaises(ValueError):
            session.step(self.image, m2, (*who[:-1], "r2"), 2)
        self.assertTrue(session.closed)

    def test_zero_acceptance_and_missing_support_never_pass_gate(self):
        checks = gate({"recovery_precision": None, "recovery_recall": 0, "false_accept": 0},
            [{"wrong_face_any_semantic": 0}], {"sufficient": False},
            {"slots": 0, "baseline_error_sum": 0, "candidate_error_sum": 0})
        self.assertFalse(all(checks.values()))
        self.assertFalse(checks["precision"])
        self.assertFalse(checks["recall"])
        self.assertFalse(checks["support"])

    def test_ledger_does_not_allow_restart_or_training(self):
        with tempfile.TemporaryDirectory() as tmp, patch("research.tracking.vf50_stgr_v33.experiment.registered", return_value={}):
            reserve(tmp, "benchmark")
            with self.assertRaises(FileExistsError):
                reserve(tmp, "benchmark")
            for kind in ("train", "calibration", "gold", "holdout"):
                with self.assertRaises(PermissionError):
                    reserve(tmp, kind)
            self.assertEqual(len(list((Path(tmp)/"ledger").iterdir())), 1)

    def test_physical_occluder_changes_pixels_not_m2_mask(self):
        pixels, data, events = fixture(261213633, 40, "eyes")
        self.assertNotIn("m2", data)
        self.assertIn("physical_full_occluder", events)
        self.assertFalse(data["eligible"][20].any())
        self.assertTrue((pixels[20, ..., :3] == 61).all(-1).any())

    def test_zero_loss_support_is_insufficient(self):
        gt = np.repeat(seed()[None], 4, axis=0)
        audit = support_audit({"gt": gt, "m2": gt.copy(), "other": np.full_like(gt, np.nan), "eligible": np.ones((4, 50), bool)})
        self.assertEqual(audit["lost_eligible"], 0)
        self.assertEqual(audit["eligible_recovery_episodes"], 0)

    def test_accepted_recovery_is_machine_and_final_evidence_is_frame_bound(self):
        who = ("synthetic", "driver", 1, "seed-hash", "r1")
        session = IdentitySession(ImageCorrespondence(), self.image, seed(), who)
        points = seed()
        h = {"matrix": IDENTITY.copy(), "center": points.mean(0), "independently_verified": True}
        face = {"selected": h, "hypotheses": [h], "presence": "verified", "ambiguous": False, "track_id": "seed-selected-driver"}
        rows = [[{"xy": p.tolist(), "image_evidence": {"similarity": .99}}] for p in points]
        class Matcher:
            heat = np.ones((50, 1))
            verified_context = False
            def begin(self, image, frame):
                pass
            def global_candidates(self):
                return rows
            def appearance(self, xy):
                return .99
            def face_candidates(self, hypothesis, index):
                return [[] for _ in range(50)]
            def mask(self, expected, i):
                return np.ones(1, bool)
            def evidence(self, chosen, masks, expected):
                return [[dict(xy=p.tolist(), finite=True, frame=1, reference=0, similarity=.99, cycle_px=1.,
                    global_margin=.08, global_entropy=.1, conditional_margin=.08, conditional_entropy=.1,
                    competitor_excluded=False, contour={"compatible": True})] for p in chosen]
        session.matcher = Matcher()
        with patch.object(session.association, "step", return_value=face):
            out = session.step(self.image, np.full_like(points, np.nan), who, 1)
            self.assertEqual(len(out["accepted"]), 50)
            self.assertTrue(all(p["last_independent"] == 0 for p in session.memory.points))
            self.assertTrue(all(not c["lineage"]["human_confirmed"] for c in out["accepted"]))
            stale = session.step(self.image, np.full_like(points, np.nan), who, 2)
            self.assertEqual(stale["accepted"], [])
            self.assertFalse(np.isfinite(stale["prediction"]).any())


    def test_second_loss_episode_requires_new_confirmations(self):
        tracker = FaceAssociation(seed())
        tracker.gap = 25
        for t in (1, 2, 3):
            out = self.step(tracker, self.image, seed(), t)
        self.assertIsNotNone(out["selected"])
        self.step(tracker, self.image, seed(), 4)
        tracker.gap = 25
        for t in (5, 6):
            out = self.step(tracker, self.image, seed(), t)
            self.assertIsNone(out["selected"])
        out = self.step(tracker, self.image, seed(), 7)
        self.assertIsNotNone(out["selected"])


if __name__ == "__main__":
    unittest.main()
