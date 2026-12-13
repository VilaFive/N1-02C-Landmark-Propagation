import unittest
import tempfile
from pathlib import Path
import numpy as np

from research.tracking.vf50_stgr.dataset import canonical_face
from research.tracking.vf50_stgr_v2.dataset import render
from research.tracking.vf50_stgr_v2.geometry import candidates
from research.tracking.vf50_stgr_v2.matching import exact_evidence, evidence_passes, reacquire
from research.tracking.vf50_stgr_v2.memory import Reference, ShapeMemory
from research.tracking.vf50_stgr_v2.session import PROTOCOL, RecoveryV2


class GeometryTests(unittest.TestCase):
    def setUp(self):
        self.a=canonical_face().astype(float)

    def test_sparse_similarity_three_spread_anchors(self):
        b=np.full((50,2),np.nan); ids=[0,9,36]; b[ids]=self.a[ids]+[4,3]
        c=candidates(self.a,b,7,256,192)
        self.assertIn("G1",[q.method for q in c])
        self.assertNotIn("G2",[q.method for q in c])
        np.testing.assert_allclose(c[0].xy,self.a[7]+[4,3],atol=1e-6)

    def test_no_fit_for_two_or_collinear(self):
        for ids in ([0,13],[10,11,12,13]):
            b=np.full((50,2),np.nan); b[ids]=self.a[ids]+1
            self.assertEqual(candidates(self.a,b,7,256,192),[])

    def test_reflection_rejected(self):
        b=self.a.copy(); b[:,0]=256-b[:,0]
        self.assertEqual(candidates(self.a,b,7,256,192,methods=["G1","G2","G4"]),[])

    def test_outlier_robust_and_bounded(self):
        b=self.a+[3,2]; b[4]+=[38,27]; b[7]=np.nan
        c=candidates(self.a,b,7,256,192)
        global_candidates=[q for q in c if q.method in ("G1","G2")]
        self.assertEqual(len(global_candidates),2)
        for q in global_candidates:
            self.assertLess(np.linalg.norm(q.xy-self.a[7]-[3,2]),.5)

    def test_local_curve_not_midpoint(self):
        b=self.a+[2,1]; b[5:10,1]+=[0,1,4,9,16]; target=b[7].copy(); b[7]=np.nan
        local=[q for q in candidates(self.a,b,7,256,192) if q.method=="G3"]
        self.assertTrue(local)
        self.assertLess(np.linalg.norm(local[0].xy-target),.1)

    def test_coincident_closed_points_not_globally_rejected(self):
        b=self.a+[2,1]
        for a,c in ((15,21),(16,20),(17,19),(43,49),(44,48),(45,47)):
            b[c]=b[a]
        b[7]=np.nan
        self.assertTrue(candidates(self.a,b,7,256,192))


class SessionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.im,cls.gt,cls.vis,cls.eligible,_=render(44,12)
        cls.identity=("synthetic","driver",1,"human-root","r1")

    def create(self):
        return RecoveryV2(self.im[0,:,:,0]/255,self.gt[0],self.identity,seed_visibility=self.vis[0])

    def test_final_coordinate_binding(self):
        rng=np.random.default_rng(2); gray=rng.random((90,120)); p=np.array([50.,40.])
        e=exact_evidence(gray,gray,p,p,identity=self.identity,frame=1,reference_frame=0)
        self.assertTrue(evidence_passes(e,p,self.identity,1,0,PROTOCOL["matching"]))
        self.assertFalse(evidence_passes(e,p+[3,0],self.identity,1,0,PROTOCOL["matching"]))
        self.assertFalse(evidence_passes(e,p,self.identity,2,0,PROTOCOL["matching"]))
        e2=exact_evidence(gray,gray,p,p+[3,0],identity=self.identity,frame=1,reference_frame=0)
        self.assertFalse(evidence_passes(e2,p+[3,0],self.identity,1,0,PROTOCOL["matching"]))

    def test_m2_preserved_and_reappearance_retried(self):
        session=self.create(); first=None
        for t in range(12):
            m=self.gt[t].copy()
            if t:
                m[7]=np.nan
            gray=self.im[t,:,:,0]/255
            if t in (2,3,4):
                gray=np.full_like(gray,.3)
            out=session.step(gray,m,self.identity,t)
            np.testing.assert_array_equal(out["prediction"][np.isfinite(m).all(-1)],m[np.isfinite(m).all(-1)])
            if t in (2,3,4):
                self.assertTrue(np.isnan(out["prediction"][7]).all())
            if t>4 and 7 in out["proposals"]:
                first=t; break
        self.assertIsNotNone(first)

    def test_native_precedence_and_seed_outside(self):
        s=self.create(); s.visibility[7]=2
        s.step(self.im[0,:,:,0]/255,self.gt[0],self.identity,0)
        m=self.gt[1].copy(); m[[6,7]]=np.nan
        out=s.step(self.im[1,:,:,0]/255,m,self.identity,1,native_ids={6})
        self.assertTrue(np.isnan(out["prediction"][[6,7]]).all())

    def test_stale_cancel_gap_invalidate(self):
        for mutation in ("stale","cancel","gap"):
            s=self.create(); s.step(self.im[0,:,:,0]/255,self.gt[0],self.identity,0)
            with self.assertRaises(ValueError):
                s.step(self.im[1,:,:,0]/255,self.gt[1],self.identity if mutation!="stale" else (*self.identity[:4],"r2"),
                       2 if mutation=="gap" else 1,cancelled=mutation=="cancel")
            self.assertTrue(s.closed)

    def test_dynamic_dimensions(self):
        for w,h in ((320,240),(512,384),(256,256)):
            im,gt,vis,_,_=render(3,2,w,h)
            s=RecoveryV2(im[0,:,:,0]/255,gt[0],self.identity,seed_visibility=vis[0])
            s.step(im[0,:,:,0]/255,gt[0],self.identity,0)
            m=gt[1].copy(); m[7]=np.nan
            out=s.step(im[1,:,:,0]/255,m,self.identity,1)
            self.assertEqual(out["prediction"].shape,(50,2))
            self.assertTrue(np.all(out["prediction"][np.isfinite(m).all(-1)]==m[np.isfinite(m).all(-1)]))

    def test_memory_eviction_and_no_promotion(self):
        s=self.create(); memory=s.memory; root=memory.root.xy.copy()
        for frame in range(1,12):
            memory.add(Reference(frame,self.im[0,:,:,0]/255,self.gt[0],"m2-observation",self.identity,.9))
        self.assertLessEqual(len(memory.references),4)
        np.testing.assert_array_equal(memory.root.xy,root)
        with self.assertRaises(ValueError):
            memory.add(Reference(13,self.im[0,:,:,0]/255,self.gt[0],"human-confirmed",self.identity,1.))
        self.assertFalse(memory.add(Reference(13,self.im[0,:,:,0]/255,self.gt[0],"machine-hypothesis",self.identity,1.,1.,3)))
        self.assertEqual(len(memory.select(600)),1)
        memory.invalidate()
        with self.assertRaises(ValueError):
            memory.select(601)

    def test_global_registration_without_m2_and_no_texture_rejection(self):
        gray=self.im[0,:,:,0]/255
        shifted=np.roll(gray,8,axis=1)
        match=reacquire(gray,shifted,self.gt[0])
        self.assertIsNotNone(match)
        np.testing.assert_array_equal(match["offset"],[8,0])
        self.assertIsNone(reacquire(gray,np.full_like(gray,.3),self.gt[0]))

    def test_online_causality(self):
        a,b=self.create(),self.create()
        for t in range(4):
            m=self.gt[t].copy()
            if t: m[7]=np.nan
            aa=a.step(self.im[t,:,:,0]/255,m,self.identity,t)
            bb=b.step(self.im[t,:,:,0]/255,m,self.identity,t)
            np.testing.assert_array_equal(aa["prediction"],bb["prediction"])
        # No future-frame payload or offline API exists in online session.
        self.assertEqual(a.frame,3)

    def test_all_landmark_loss_attempted_again(self):
        s=self.create(); s.step(self.im[0,:,:,0]/255,self.gt[0],self.identity,0)
        missing=np.full((50,2),np.nan)
        blank=np.full(self.im.shape[1:3],.3)
        lost=s.step(blank,missing,self.identity,1)
        self.assertFalse(lost["proposals"])
        reappeared=s.step(self.im[0,:,:,0]/255,missing,self.identity,2)
        self.assertGreater(len(reappeared["proposals"]),0)

    def test_duplicate_face_global_ambiguity(self):
        rng=np.random.default_rng(12); reference=rng.random((100,240))
        anchor=np.array([[30+j%10*3,30+j//10*6] for j in range(50)],float)
        gray=reference.copy(); gray[20:70,140:190]=reference[20:70,20:70]
        self.assertIsNone(reacquire(reference,gray,anchor))

    def test_machine_hypothesis_expires(self):
        s=self.create(); temporal=s.temporal
        missing=np.full((50,2),np.nan)
        temporal.update(self.gt[0],self.gt[0],0)
        for frame in range(1,20): temporal.update(missing,self.gt[0],frame)
        self.assertTrue(np.isnan(temporal.predict()).all())

    def test_missing_recent_slots_never_shadow_human_reference(self):
        session=self.create(); gray=self.im[0,:,:,0]/255
        for frame in range(33):
            m2=self.gt[0].copy()
            if frame: m2[7]=np.nan
            result=session.step(gray,m2,self.identity,frame)
            if frame>0:
                self.assertIn(7,result["proposals"],f"human reference shadowed at frame {frame}")
                self.assertEqual(result["proposals"][7].reference_frame,0)


class LearningAndPilotTests(unittest.TestCase):
    def test_model_empty_localization_mask_finite_gradients(self):
        import torch
        from research.tracking.vf50_stgr_v2.model import CandidateNet,loss
        model=CandidateNet(16)
        value=loss(model,torch.zeros(4,18),torch.zeros(4),torch.zeros(4,2),torch.zeros(4,dtype=torch.bool),torch.zeros(4,dtype=torch.long))
        value.backward()
        self.assertTrue(torch.isfinite(value))
        self.assertTrue(all(p.grad is None or torch.isfinite(p.grad).all() for p in model.parameters()))

    def test_missing_or_incompatible_model(self):
        import torch
        from research.tracking.vf50_stgr_v2.model import Predictor
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)/"missing.pt"
            with self.assertRaises(FileNotFoundError): Predictor(path)
            torch.save({"schema":"wrong"},path)
            with self.assertRaises(ValueError): Predictor(path)

    def test_pilot_not_measured_and_qc_gated(self):
        from research.tracking.vf50_stgr_v2.pilot import PilotLog,Event
        log=PilotLog(); self.assertEqual(log.summary()["status"],"NOT_MEASURED")
        log.append(Event("same-scope","manual","place",100))
        log.append(Event("same-scope","assisted","place",20))
        self.assertEqual(log.summary()["status"],"BLOCKED_QC_OR_UNMATCHED_SCOPE")
        self.assertEqual(log.summary(independent_qc=True,matched_scope=True)["manual_operation_reduction"],.8)
        with self.assertRaises(ValueError): log.append(Event("s","manual","save",.5))

    def test_locked_requires_freeze(self):
        from research.tracking.vf50_stgr_v2.dataset import register,generate,load
        with tempfile.TemporaryDirectory() as folder:
            target=Path(folder)/"dataset"; register(target)
            with self.assertRaises(PermissionError): generate(target,"locked")
            with self.assertRaises(PermissionError): list(load(target,"locked"))


if __name__=="__main__":
    unittest.main()
