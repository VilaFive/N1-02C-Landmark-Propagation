import unittest
import numpy as np
from research.tracking.vf50_stgr_v2.memory import TemporalState
from research.tracking.vf50_stgr_v2.session import PROTOCOL


class VerifiedOldDefects(unittest.TestCase):
    def test_old_age_expires_despite_image_recovery(self):
        old=TemporalState(PROTOCOL['memory']);xy=np.ones((50,2))*30;missing=np.full_like(xy,np.nan)
        old.update(xy,xy,0)
        for frame in range(1,17):old.update(missing,xy,frame)
        self.assertTrue(np.isnan(old.predict()).all())
        self.assertEqual(old.age[7],16)

    def test_old_depth_charged_at_candidate_and_commit(self):
        old=TemporalState(PROTOCOL['memory']);xy=np.ones((50,2))*30;old.update(xy,xy,0)
        candidate_depth=old.depth+1
        old.update(np.full_like(xy,np.nan),xy,1,depth=candidate_depth+1)
        self.assertEqual(old.depth[7],2)

    def test_old_prediction_ignores_gap_duration(self):
        old=TemporalState({**PROTOCOL['memory'],'max_uncertainty_px':99});xy=np.ones((50,2))*30;old.update(xy,xy,0);old.velocity[7]=[2,0]
        missing=np.full_like(xy,np.nan)
        for frame in range(1,6):old.update(missing,missing,frame)
        self.assertEqual(old.predict()[7,0],32)


class NewTemporalContract(unittest.TestCase):
    def make(self):
        from research.tracking.vf50_stgr_v21.temporal import LandmarkMemory
        return LandmarkMemory(max_depth=3,max_independent_age=24,max_sigma=5)

    def test_independent_recovery_persists_over_100_frames(self):
        memory=self.make();memory.observe(7,[30,40],0,source='m2',independent=True)
        for t in range(1,151):
            self.assertTrue(memory.observe(7,[30,40],t,source='human-reference',independent=True))
            self.assertIsNotNone(memory.forecast(7,t+1))
        self.assertEqual(memory.age(7,150,'m2'),150)
        self.assertEqual(memory.age(7,150,'independent'),0)
        self.assertEqual(memory.points[7]['depth'],0)

    def test_depth_increases_once_only(self):
        memory=self.make();memory.observe(7,[30,40],0,source='m2',independent=True)
        self.assertTrue(memory.observe(7,[31,40],1,source='machine',parent_depth=0,independent=False))
        self.assertEqual(memory.points[7]['depth'],1)
        self.assertTrue(memory.observe(7,[32,40],2,source='machine',parent_depth=1,independent=False))
        self.assertEqual(memory.points[7]['depth'],2)
        self.assertFalse(memory.observe(7,[33,40],3,source='machine',parent_depth=3,independent=False))

    def test_prediction_integrates_elapsed_time(self):
        memory=self.make();memory.observe(7,[10,40],0,source='m2',independent=True)
        memory.observe(7,[12,40],1,source='m2')
        for t in range(2,6):memory.fail(7,t)
        self.assertEqual(memory.forecast(7,5)['xy'],[20.,40.])
        self.assertEqual(memory.age(7,5,'m2'),4)

    def test_no_fake_independent_reset_or_double_update(self):
        memory=self.make();memory.observe(7,[30,40],0,source='m2',independent=True)
        with self.assertRaises(ValueError):memory.observe(7,[30,40],1,source='machine',independent=True)
        memory.observe(7,[30,40],1,source='machine')
        with self.assertRaises(ValueError):memory.observe(7,[30,40],1,source='machine')

    def test_uncertainty_and_episode_expire_predictions_not_search(self):
        memory=self.make();memory.observe(7,[30,40],0,source='m2',independent=True)
        for t in range(1,102):memory.fail(7,t)
        self.assertIsNone(memory.forecast(7,102))
        self.assertEqual(memory.points[7]['episode'],1)
        self.assertTrue(memory.observe(7,[31,40],103,source='human-reference',independent=True))
        self.assertIsNotNone(memory.forecast(7,104))

    def test_recent_m2_supports_motion_without_resetting_independent_clock(self):
        memory=self.make()
        for t in range(101):memory.observe(7,[30+t,40],t,source='m2',independent=t==0)
        self.assertEqual(memory.age(7,101,'independent'),101)
        self.assertIsNotNone(memory.forecast(7,101))


if __name__=='__main__':unittest.main()
