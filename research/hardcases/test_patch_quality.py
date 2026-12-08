import unittest
from dataclasses import replace
from math import cos, sin, tau

from patch_quality import Quality, patch, probe, recommend, signals
from run_quality_experiment import CENTER, RADIUS, pixels, sequence


class PatchQualityTest(unittest.TestCase):
    def test_signal_thresholds_and_inclusivity(self):
        healthy = Quality(128, 30, 0, 0, 200, 100, .5, 0, 10)
        thresholds = (
            ("laplacian_variance", 99.99, 100, 100.01, "blur", (True, False, False)),
            ("dark", .249, .25, .251, "exposure", (False, True, True)),
            ("bright", .249, .25, .251, "exposure", (False, True, True)),
            ("contrast", 11.99, 12, 12.01, "low_contrast", (True, False, False)),
            ("min_eigenvalue", 44.99, 45, 45.01, "texture", (True, False, False)),
            ("conditioning", .079, .08, .081, "texture", (True, False, False)),
            ("residual", 37.99, 38, 38.01, "residual", (False, False, True)),
            ("margin", 4.99, 5, 5.01, "ambiguity", (True, False, False)),
        )
        for field, below, at, above, reason, active in thresholds:
            for value, triggered in zip((below, at, above), active):
                with self.subTest(metric=field, value=value):
                    expected = (reason,) if triggered else ()
                    self.assertEqual(signals(replace(healthy, **{field: value})), expected)

    def test_policy_for_each_reason_and_streak(self):
        cases = (
            ((), "continue", "continue"),
            *(((reason,), "warn", "warn")
              for reason in ("blur", "exposure", "low_contrast", "texture")),
            *(((reason,), "stop", "reseed")
              for reason in ("residual", "ambiguity", "incomplete_patch")),
            (("blur", "texture"), "stop", "reseed"),
        )
        for reasons, first, consecutive in cases:
            with self.subTest(reasons=reasons):
                self.assertEqual(recommend(reasons, 0), first)
                self.assertEqual(recommend(reasons, 1), consecutive)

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
