"""Acceptance tests for evaluator v2 — each mirrors a C4 failure of backend/app/benchmark.py (synthetic)."""
import unittest

from eval_v2 import evaluate


def face(frame, err=0.0, lost=(), vis="visible", outside=()):
    pts = []
    for j in range(50):
        if j in outside:
            pts.append({"x": None, "y": None, "visibility": "outside"})
        elif j in lost:
            pts.append({"x": None, "y": None, "visibility": "unknown"})
        else:
            # eye corners 14,18 at x=100/140, 22,26 at x=0/40 -> interocular distance 100
            x = {14: 140.0, 18: 100.0, 22: 40.0, 26: 0.0}.get(j, float(j * 3))
            pts.append({"x": x + err, "y": 50.0, "visibility": vis})
    return {"schema": "vf50", "sequence_id": "S", "frame_index": frame, "image_id": str(frame), "object_id": "d",
            "width": 1000, "height": 200, "points": pts}


class EvalV2(unittest.TestCase):
    def test_dense_predictions_with_sparse_gold_are_accepted(self):
        r = evaluate([face(30)], {"M": [face(f) for f in range(1, 120)]}, [("S", 0)])
        self.assertEqual(r["methods"]["M"]["unscored_prediction_objects"], 118)
        self.assertEqual(r["methods"]["M"]["coverage"], 1.0)

    def test_hard_frame_with_one_lost_point_is_scored_not_dropped(self):
        r = evaluate([face(30), face(60)], {"M": [face(30, err=1), face(60, err=50, lost=(0,))]}, [("S", 0)])["methods"]["M"]
        self.assertAlmostEqual(r["coverage"], 99 / 100)
        self.assertGreater(r["nme_valid_micro"], 0.2)   # the bad frame is in the average
        self.assertAlmostEqual(r["success_at_bp1_tol"], 50 / 100)

    def test_one_lost_point_per_frame_still_gives_a_number(self):
        r = evaluate([face(30), face(60)], {"M": [face(30, err=1, lost=(0,)), face(60, err=1, lost=(0,))]}, [("S", 0)])["methods"]["M"]
        self.assertAlmostEqual(r["nme_valid_micro"], 0.01)

    def test_seed_frame_in_gold_is_excluded_and_reported(self):
        r = evaluate([face(0), face(30)], {"M": [face(0), face(30, err=2)]}, [("S", 0)])
        self.assertEqual(r["scored_frame_faces"], 1)
        self.assertEqual(r["excluded_seed_frames"], [["S", 0, "d"]])
        self.assertAlmostEqual(r["methods"]["M"]["nme_valid_micro"], 0.02)

    def test_dropping_hard_points_cannot_win_the_primary_number(self):
        keep = face(30, err=4.0)                       # all within 5px tolerance
        drop = face(30, err=0.0, lost=tuple(range(0, 50, 2)))  # perfect on half, drops the rest
        r = evaluate([face(30)], {"keep": [keep], "drop": [drop]}, [("S", 0)])["methods"]
        self.assertLess(r["drop"]["nme_valid_micro"], r["keep"]["nme_valid_micro"])       # NME alone is fooled
        self.assertGreater(r["keep"]["success_at_bp1_tol"], r["drop"]["success_at_bp1_tol"])  # primary is not
        self.assertEqual(r["keep"]["common_support_points"], r["drop"]["common_support_points"])

    def test_missing_prediction_object_counts_as_zero_coverage(self):
        r = evaluate([face(30), face(60)], {"M": [face(30)]}, [("S", 0)])["methods"]["M"]
        self.assertEqual(r["missing_prediction_objects"], 1)
        self.assertAlmostEqual(r["coverage"], 0.5)

    def test_no_interocular_normalizer_is_counted_not_mixed(self):
        g = face(30, outside=(14, 15, 16, 17, 18, 19, 20, 21))  # sunglasses: driver-left eye Outside
        r = evaluate([g, face(60)], {"M": [face(30, err=1), face(60, err=1)]}, [("S", 0)])["methods"]["M"]
        self.assertEqual(r["frames_without_interocular"], 1)
        self.assertEqual(r["state_err_pred_on_gold_outside"], 8)
        self.assertAlmostEqual(r["nme_valid_micro"], 0.01)  # primary uses only the frame with a valid d

    def test_offset_breakdown(self):
        r = evaluate([face(30), face(119)], {"M": [face(30, err=1), face(119, err=8)]}, [("S", 0)])["methods"]["M"]
        self.assertEqual(set(r["by_offset"]), {"30", "119"})
        self.assertEqual(r["by_offset"]["119"]["success_at_bp1_tol"], 0.0)


if __name__ == "__main__":
    unittest.main()
