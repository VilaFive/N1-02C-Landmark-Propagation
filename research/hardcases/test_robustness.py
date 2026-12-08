import unittest

from patch_quality import patch, probe, recommend, signals
from run_robustness import CLEAN, MATRIX, OCCLUSION, Temporal, candidate, confusion, fixture
from run_quality_experiment import CENTER, degrade, pixels, scene


class RobustnessTest(unittest.TestCase):
    def test_matched_weak_blurred_patch_reproduces_false_stop(self):
        blurred = degrade(scene(0), "blur")
        image = pixels(lambda x, y: 128 + (blurred[y][x] - 128) * .5)
        reference = patch(image, CENTER, 6)
        metrics = probe(reference, image, CENTER)
        self.assertEqual(metrics.residual, 0)
        reasons = signals(metrics)
        self.assertEqual(reasons, ("blur", "texture"))
        self.assertEqual(recommend(reasons, 0), "stop")
        self.assertEqual(candidate(reasons), "warn")

    def test_confusion_counts_all_four_outcomes(self):
        rows = [(CLEAN, "continue"), (CLEAN, "stop"),
                (OCCLUSION, "stop"), (OCCLUSION, "continue")]
        self.assertEqual(confusion(rows, {"stop"}),
                         dict(tp=1, tn=1, fp=1, fn=1, precision=.5, recall=.5))

    def test_temporal_persistence_and_two_clean_frames_to_recover(self):
        state = Temporal()
        self.assertEqual(state.observe(("residual",)), "warn")
        self.assertEqual(state.observe(()), "continue")
        state = Temporal()
        reasons = [("residual",)] * 3 + [()] * 2
        self.assertEqual([state.observe(frame) for frame in reasons],
                         ["warn", "stop", "reseed", "reseed", "continue"])

    def test_incomplete_ring_stops_immediately(self):
        self.assertEqual(Temporal().observe(("incomplete_patch",)), "stop")

    def test_correct_translation_has_zero_residual(self):
        case = next(case for case in MATRIX if case.name == "translation-correct")
        self.assertEqual(probe(*fixture(8100, case)).residual, 0)
