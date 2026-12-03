import unittest
from math import cos, sin, tau

from patch_quality import patch, probe, recommend, signals
from run_quality_experiment import CENTER, RADIUS, pixels, sequence


class PatchQualityTest(unittest.TestCase):
    def reasons(self, case, frame):
        _, reference, image, proposal, _ = list(sequence(case, 0))[frame]
        return signals(probe(reference, image, proposal, RADIUS))

    def test_known_translation_matches(self):
        self.assertEqual(self.reasons("clean", 2), ())

    def test_lag_raises_ambiguity(self):
        self.assertIn("ambiguity", self.reasons("lag", 2))

    def test_brightness_shift_can_trigger_a_false_warning(self):
        self.assertIn("residual", self.reasons("exposure_shift", 2))

    def test_periodic_match_is_ambiguous_even_with_zero_residual(self):
        image = pixels(lambda x, y: 125 + 40 * sin(tau * x / 4) + 40 * cos(tau * y / 4))
        quality = probe(patch(image, CENTER, RADIUS), image, CENTER, RADIUS)
        self.assertEqual(quality.residual, 0)
        self.assertEqual(quality.margin, 0)
        self.assertIn("ambiguity", signals(quality))

    def test_flat_clipped_patch_is_unusable(self):
        image = pixels(lambda x, y: 255)
        quality = probe(patch(image, CENTER, RADIUS), image, CENTER, RADIUS)
        self.assertEqual(quality.bright, 1)
        self.assertEqual(quality.min_eigenvalue, 0)
        self.assertIn("texture", signals(quality))

    def test_edge_and_policy_do_not_clamp(self):
        image = pixels(lambda x, y: 128)
        reasons = signals(probe(patch(image, CENTER, RADIUS), image, (0, 0), RADIUS))
        self.assertEqual(reasons, ("incomplete_patch",))
        self.assertEqual(recommend(reasons, 0), "stop")
        self.assertEqual(recommend(reasons, 1), "reseed")
