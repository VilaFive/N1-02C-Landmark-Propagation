import unittest
import numpy as np
from research.tracking.vf50_stgr_v3.episode_audit import audit


class DriftMetricRegression(unittest.TestCase):
    def test_after_recovery_includes_wrong_and_missing_slots(self):
        truth=np.zeros((4,50,2))
        baseline=np.full_like(truth,np.nan);baseline[0]=0
        eligible=np.zeros((4,50),bool);eligible[:,7]=True
        pred=np.full_like(truth,np.nan)
        pred[0:2,7]=0;pred[2,7]=[10,0]
        result=audit(pred,{"m2":baseline,"gt":truth,"eligible":eligible})
        self.assertEqual(result["post_recovery_eligible_slots"],3)
        self.assertEqual(result["post_recovery_missing_slots"],1)
        self.assertEqual(result["post_recovery_wrong_location_slots"],1)
        self.assertEqual(result["post_recovery_error_max_supported_px"],10.)
