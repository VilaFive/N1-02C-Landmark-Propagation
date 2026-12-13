import copy
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
import torch

from research.tracking.vf50_stgr.common import canonical_hash, write_json
from research.tracking.vf50_stgr_v3.correspondence import ImageCorrespondence
from research.tracking.vf50_stgr_v31 import data
from research.tracking.vf50_stgr_v31.benchmark import identity_score, quality_gate, retention
from research.tracking.vf50_stgr_v31.session import ResearchSession, ExactMatcher, ambiguous_driver
from research.tracking.vf50_stgr_v31.training import CandidateFusion


def fixture():
    seed = np.array([[20 + i % 10 * 5, 18 + i // 10 * 7] for i in range(50)], np.float32)
    image = np.random.default_rng(44).integers(0, 256, (72, 96), dtype=np.uint8)
    return image, seed


class FakeMatcher:
    def __init__(self, seed, reject=False):
        self.seed, self.reject, self.frame = seed, reject, 0

    def candidates(self, image, frame):
        self.frame = frame
        return [[{"semantic_id": i, "source": "learned-image", "rank": 0, "reference": 0,
            "raw": xy.tolist(), "xy": xy.tolist(), "safe_image": True,
            "uncertainty": {"normalized_entropy": .2, "calibrated": False},
            "image_evidence": {"xy": xy.tolist(), "frame": frame, "reference": 0,
                "similarity": .99, "cycle_px": 0., "margin": .2}}] for i, xy in enumerate(self.seed)]

    def evidence(self, xy):
        return [{"xy": p.tolist(), "frame": self.frame, "reference": 0, "similarity": .5 if self.reject else .99,
            "cycle_px": 0., "margin": .2, "finite": True} for p in xy]


class ResearchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)

    def session(self, reject=False):
        image, seed = fixture()
        who = ("sequence", "driver", 1, "seedhash", "r1")
        session = ResearchSession(ImageCorrespondence(), image, seed, who)
        session.matcher = FakeMatcher(seed, reject)
        return session, image, seed, who

    def test_final_coordinate_image_failure_rejects_old_high_score(self):
        session, image, seed, who = self.session(True)
        with patch("research.tracking.vf50_stgr_v31.session.geometry", return_value=(seed + 1, np.ones(50, bool))):
            out = session.step(image, np.full((50, 2), np.nan), who, 1)
        self.assertEqual(out["accepted"], [])
        self.assertTrue(np.isnan(out["prediction"]).all())

    def test_refined_coordinate_has_new_evidence_and_machine_lineage(self):
        session, image, seed, who = self.session()
        with patch("research.tracking.vf50_stgr_v31.session.geometry", return_value=(seed + 1, np.ones(50, bool))):
            out = session.step(image, np.full((50, 2), np.nan), who, 1)
        self.assertEqual(len(out["accepted"]), 50)
        for c in out["accepted"]:
            self.assertEqual(c["xy"], c["image_evidence"]["xy"])
            self.assertFalse(c["lineage"]["human_confirmed"])
            self.assertFalse(c["autoApply"])
            self.assertEqual(c["visibility"], "unknown")

    def test_persistence_revalidates_after_100_frames_and_reloss(self):
        session, image, seed, who = self.session()
        lost = np.full((50, 2), np.nan)
        for t in range(1, 111):
            out = session.step(image, lost, who, t)
        self.assertEqual(len(out["accepted"]), 50)
        self.assertEqual(session.memory.points[7]["last_independent"], 110)
        self.assertEqual(session.memory.points[7]["last_m2"], 0)
        session.matcher.reject = True
        self.assertEqual(session.step(image, lost, who, 111)["accepted"], [])
        session.matcher.reject = False
        self.assertEqual(len(session.step(image, lost, who, 112)["accepted"]), 50)

    def test_native_and_outside_precedence(self):
        session, image, seed, who = self.session()
        lost = np.full((50, 2), np.nan)
        out = session.step(image, lost, who, 1, native_ids={7}, seed_outside={8})
        self.assertTrue(np.isnan(out["prediction"][[7, 8]]).all())
        self.assertFalse({7, 8} & {c["semantic_id"] for c in out["accepted"]})

    def test_m2_preservation_with_shadow_disagreement(self):
        session, image, seed, who = self.session()
        m2 = seed + 6
        out = session.step(image, m2, who, 1)
        np.testing.assert_array_equal(out["prediction"], m2)
        self.assertEqual(len(out["shadow"]), 50)

    def test_all_identity_revision_fields_invalidate(self):
        for field in range(5):
            session, image, seed, who = self.session()
            changed = list(who); changed[field] = "changed"
            with self.assertRaises(ValueError):
                session.step(image, seed, changed, 1)
            self.assertTrue(session.closed)

    def test_cancel_and_noncausal_frame_invalidate(self):
        for frame, cancel in ((1, True), (2, False), (0, False)):
            session, image, seed, who = self.session()
            with self.assertRaises(ValueError):
                session.step(image, seed, who, frame, cancelled=cancel)
            self.assertTrue(session.closed)

    def test_malformed_m2_closes_session(self):
        session, image, seed, who = self.session()
        seed[0, 0] = np.nan
        with self.assertRaises(ValueError):
            session.step(image, seed, who, 1)
        self.assertTrue(session.closed)

    def test_missing_weights_rejected(self):
        image, seed = fixture()
        with self.assertRaises(ValueError):
            ResearchSession(None, image, seed, ("s", "d", 1, "h", "r"))

    def test_duplicate_matching_is_image_based_not_identity_metadata(self):
        _, seed = fixture()
        rows = FakeMatcher(seed).candidates(None, 1)
        for options in rows:
            other = copy.deepcopy(options[0]); other["xy"][0] += 30
            options.append(other)
        ambiguous, support = ambiguous_driver(rows)
        self.assertTrue(ambiguous)
        self.assertEqual(support, 50)

    def test_exact_score_is_bound_to_current_pixels_and_coordinate(self):
        image, seed = fixture()
        torch.manual_seed(21)
        matcher = ExactMatcher(ImageCorrespondence(), image, seed)
        matcher.candidates(image, 1)
        first = matcher.evidence(seed)
        shifted = matcher.evidence(seed + 3)
        self.assertTrue(any(abs(a["similarity"] - b["similarity"]) > .01 for a, b in zip(first, shifted)))
        for e, xy in zip(shifted, seed + 3):
            self.assertEqual(e["xy"], xy.tolist())
            self.assertEqual(e["frame"], 1)

    def test_gnn_gru_outputs_are_causal(self):
        torch.manual_seed(10)
        model = CandidateFusion("GNN_GRU").eval()
        a = torch.rand(1, 8, 50, 40)
        b = a.clone(); b[:, 5:] += 3
        with torch.inference_mode():
            torch.testing.assert_close(model(a)[:, :5], model(b)[:, :5])

    def test_wrong_driver_denominators_and_ambiguous_overlap(self):
        gt = np.zeros((2, 50, 2)) + 10
        other = gt + [30, 0]
        pred = other.copy(); other[1] = gt[1]; pred[1] = gt[1]
        d = {"m2": np.full_like(gt, np.nan), "gt": gt, "other": other, "eligible": np.ones((2, 50), bool)}
        score = identity_score(pred, d)
        self.assertEqual(score["wrong_driver_acceptance"], 50)
        self.assertEqual(score["ambiguous_overlap_accepted"], 50)
        self.assertEqual(score["distractor_present_lost_slots"], 100)

    def test_quality_gate_requires_all_identity_families_and_recall(self):
        s = {"recovery_precision": 1., "recovery_recall": .8, "false_accept": 0}
        rows = [{"family": f, "distractor_present_lost_slots": 50, "wrong_driver_acceptance": 0} for f in data.CONFIG["families"][4:]]
        self.assertTrue(quality_gate(s, rows))
        self.assertFalse(quality_gate(s, rows[:-1]))
        self.assertFalse(quality_gate({**s, "recovery_recall": 0.}, rows))
        rows[0]["wrong_driver_acceptance"] = 1
        self.assertFalse(quality_gate(s, rows))

    def test_retention_counts_wrong_and_missing_separately(self):
        gt = np.ones((111, 50, 2)) * 20
        p = gt.copy(); p[10, 0] = np.nan; p[10, 1] += 7
        r = retention(p, {"gt": gt, "eligible": np.ones((111, 50), bool), "m2": np.full_like(gt, np.nan)})
        self.assertEqual(r["10"]["wrong_at_lag"], 1)
        self.assertEqual(r["10"]["missing_at_lag"], 1)

    def test_budget_failure_still_consumes_trial_and_holdout_inaccessible(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            write_json(root / "registration.json", {"config_hash": canonical_hash(data.CONFIG), "source_hashes": data.sources()})
            data.reserve(root, "development")
            with self.assertRaises(PermissionError):
                data.reserve(root, "development")
            with self.assertRaises(PermissionError):
                list(data.load(root, "locked"))
            with self.assertRaises(PermissionError):
                data.generate(root, "calibration")

    def test_source_change_fails_registration(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            write_json(root / "registration.json", {"config_hash": canonical_hash(data.CONFIG), "source_hashes": {}})
            with self.assertRaises(ValueError):
                data.registered(root)

    def test_full_disappearance_keeps_unknown_coordinates(self):
        im, gt, vis, eligible, other, reference, events = data.synthetic(12123, 30, "disappear_return")
        self.assertFalse(eligible[10:20].any())
        self.assertTrue(np.isnan(gt[10:20]).all())
        self.assertTrue(np.isfinite(other[10:20]).all())
        self.assertEqual(im.shape[2], 288)


if __name__ == "__main__":
    unittest.main()
