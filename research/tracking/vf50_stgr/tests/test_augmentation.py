import unittest
import numpy as np
from research.tracking.vf50_stgr.augmentation import corrupt_observations, MODES
from research.tracking.vf50_stgr.dataset import canonical_face

class AugmentationTests(unittest.TestCase):
    def test_all_modes_are_seeded_and_preserve_seed_and_source(self):
        source=np.repeat(canonical_face()[None],8,axis=0);before=source.copy()
        for mode in MODES:
            a=corrupt_observations(source,17,mode);b=corrupt_observations(source,17,mode)
            np.testing.assert_array_equal(a,b);np.testing.assert_array_equal(a[0],source[0])
            self.assertFalse(np.array_equal(a,source,equal_nan=True))
        np.testing.assert_array_equal(source,before)

    def test_out_of_bounds_corruption_is_missing_not_clamped(self):
        source=np.repeat(canonical_face()[None],8,axis=0);source[:,6:9,0]=255.9
        result=corrupt_observations(source,1,"neighbor_outlier")
        self.assertTrue(np.isnan(result[1:,6:9]).any())
        good=np.isfinite(result).all(-1);self.assertTrue((result[...,0][good]<256).all())
