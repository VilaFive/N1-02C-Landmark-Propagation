import unittest
from research.tracking.vf50_stgr_v3.calibrate import qualifies


class RiskGateRegression(unittest.TestCase):
    def test_coordinate_success_cannot_substitute_for_identity_benchmark(self):
        good={"recovery_precision":1.,"recovery_recall":1.,"false_accept":0}
        self.assertFalse(qualifies(good))
        self.assertTrue(qualifies(good,identity_complete=True))
        for bad in ({**good,"recovery_recall":.49},{**good,"recovery_precision":.98},{**good,"false_accept":1}):
            self.assertFalse(qualifies(bad,identity_complete=True))
