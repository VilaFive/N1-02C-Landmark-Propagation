"""Synthetic correctness tests. No DMD, old holdouts or frozen result rewriting."""
import copy
import inspect
import json
import tempfile
import unittest
from pathlib import Path

import numpy as np
import torch

from research.tracking.vf50_stgr.common import canonical_hash, seed_all, topology, validate_xy, write_json
from research.tracking.vf50_stgr.dataset import canonical_face, render_sequence, load_split
from research.tracking.vf50_stgr.episodes import analyze_episodes
from research.tracking.vf50_stgr.features import FeatureExtractor, FEATURES, INPUT_CHANNELS, ablate
from research.tracking.vf50_stgr.geometry import conditioned_affine, patch_evidence
from research.tracking.vf50_stgr.losses import masked_mean, multitask_loss
from research.tracking.vf50_stgr.metrics import score
from research.tracking.vf50_stgr.models import VF50STGR, ModelConfig, CANDIDATES
from research.tracking.vf50_stgr.safety import RecoverySession, recovery_gate


class TopologyTests(unittest.TestCase):
    def test_exact_bp1_nodes_edges_and_laterality(self):
        a,e,h=topology()
        self.assertEqual(a.shape,(50,50));self.assertEqual(len(e),47)
        self.assertEqual(len(h),64);self.assertTrue(np.array_equal(a,a.T))
        self.assertEqual(a[4,5],0);self.assertEqual(a[21,14],1);self.assertEqual(a[29,22],1)
        self.assertEqual(a[7,6],1);self.assertEqual(a[7,8],1)
        face=canonical_face()
        self.assertGreater(face[:5,0].mean(),face[5:10,0].mean())

    def test_coordinates_reject_partial_inf_and_outside(self):
        p=canonical_face();validate_xy(p,256,192)
        for value in ([np.nan,1],[np.inf,1],[-1,1],[256,1]):
            bad=p.copy();bad[7]=value
            with self.assertRaises(ValueError):validate_xy(bad,256,192)
        p[7]=np.nan;self.assertFalse(validate_xy(p,256,192)[7])


class GeometryFeatureTests(unittest.TestCase):
    def setUp(self):
        self.images,self.gt,self.vis,self.eligible,_=render_sequence(91,frames=4)
        self.kw={"gray":self.images[1,:,:,0]/255,"anchor_gray":self.images[0,:,:,0]/255,
                 "anchor":self.gt[0],"observed":self.gt[1].copy(),"diagnostics":None,
                 "identity":("s","driver",1,"hash","revision"),"frame_index":1}

    def test_conditioned_affine_translation_and_outlier(self):
        p=canonical_face();q=p+[3,2]
        q[0]+=[40,-20]
        result=conditioned_affine(p,q,256,192)
        self.assertIsNotNone(result)
        self.assertLess(np.linalg.norm(result["base"][7]-(p[7]+[3,2])),1)

    def test_degenerate_reflected_missing_anchor_reject(self):
        p=canonical_face();q=p.copy();q[5:]=np.nan
        self.assertIsNone(conditioned_affine(p,q,256,192))
        line=np.column_stack((np.linspace(70,180,50),np.full(50,90)))
        self.assertIsNone(conditioned_affine(line,line,256,192))
        reflected=p.copy();reflected[:,0]=256-reflected[:,0]
        self.assertIsNone(conditioned_affine(p,reflected,256,192))

    def test_flat_and_repeated_pixel_evidence(self):
        flat=np.ones((80,100))*.5
        self.assertIsNone(patch_evidence(flat,flat,[40,40],[40,40]))
        rng=np.random.default_rng(3);image=rng.random((80,100))
        target=np.roll(image,2,axis=1)
        ev=patch_evidence(image,target,[40,40],[40,40])
        self.assertGreater(ev["ncc"],.99);self.assertTrue(np.array_equal(ev["offset"],[2,0]))
        target[36:45,52:61]=image[36:45,36:45]
        ev=patch_evidence(image,target,[40,40],[49,40],search=7)
        self.assertLess(ev["margin"],.01)

    def test_feature_masks_missing_diagnostics_no_fake_zero_coordinate(self):
        self.kw["observed"][7]=np.nan
        result=FeatureExtractor().step(**self.kw)
        x=result["features"];n=len(FEATURES)
        self.assertEqual(x.shape,(50,INPUT_CHANNELS));self.assertTrue(np.isfinite(x).all())
        self.assertEqual(x[7,FEATURES.index("x")+n],0)
        self.assertEqual(x[7,FEATURES.index("missing")],1)
        self.assertEqual(x[7,FEATURES.index("fb")+n],0)
        self.assertEqual(x[7,FEATURES.index("unknown")],1)
        self.assertTrue(np.isnan(self.kw["observed"][7]).all())

    def test_no_target_argument_or_future_frame_dependency(self):
        self.assertNotIn("gt",inspect.signature(FeatureExtractor.step).parameters)
        a=FeatureExtractor().step(**self.kw)
        self.images[2:]=0
        b=FeatureExtractor().step(**self.kw)
        np.testing.assert_array_equal(a["features"],b["features"])
        with self.assertRaises(TypeError):FeatureExtractor().step(**self.kw,gt=self.gt)

    def test_revision_and_gap_reset_velocity(self):
        f=FeatureExtractor();f.step(**self.kw)
        kw={**self.kw,"frame_index":2,"observed":self.gt[2]}
        result=f.step(**kw);self.assertGreater(result["features"][:,FEATURES.index("vx")+len(FEATURES)].sum(),0)
        kw["identity"]=("s","driver",2,"new-hash","revision2")
        result=f.step(**kw);self.assertEqual(result["features"][:,FEATURES.index("vx")+len(FEATURES)].sum(),0)
        kw["frame_index"]=9
        result=f.step(**kw);self.assertEqual(result["features"][:,FEATURES.index("vx")+len(FEATURES)].sum(),0)

    def test_invalid_scale_and_no_base_stay_unavailable(self):
        self.kw["anchor"]=self.gt[0].copy();self.kw["anchor"][[14,18,22,26]]=np.nan
        r=FeatureExtractor().step(**self.kw)
        self.assertIsNone(r["scale"]);self.assertFalse(r["base_valid"].any())

    def test_ablation_masks_value_and_availability(self):
        x=FeatureExtractor().step(**self.kw)["features"]
        y=ablate(x,"no_image");i=FEATURES.index("ncc")
        self.assertTrue((y[:,i]==0).all());self.assertTrue((y[:,i+len(FEATURES)]==0).all())
        self.assertFalse(np.array_equal(x,y))


class ModelLossTests(unittest.TestCase):
    def setUp(self):
        seed_all(23)
        self.x=torch.rand(2,5,50,INPUT_CHANNELS)

    def test_all_candidate_forward_backward_and_budgets(self):
        for name,config in CANDIDATES.items():
            with self.subTest(candidate=name):
                model=VF50STGR(config);out=model(self.x)
                self.assertLessEqual(model.parameter_count,10000)
                self.assertEqual(out["residual"].shape,(2,5,50,2))
                loss=sum(v.square().mean() for v in out.values());loss.backward()
                self.assertTrue(all(p.grad is None or torch.isfinite(p.grad).all() for p in model.parameters()))
        for h,budget in ((32,50000),(64,250000)):
            self.assertLessEqual(VF50STGR(ModelConfig(hidden=h,budget=budget)).parameter_count,budget)
        with self.assertRaises(ValueError):VF50STGR(ModelConfig(hidden=128,budget=100))

    def test_all_encoders_are_causal_and_padding_consistent(self):
        for temporal in ("none","gru","tcn","transformer"):
            with self.subTest(temporal=temporal):
                model=VF50STGR(ModelConfig(temporal=temporal)).eval()
                x=self.x.clone();out=model(x)
                x[:,3:]=torch.rand_like(x[:,3:])*4
                changed=model(x)
                for key in out:torch.testing.assert_close(out[key][:,:3],changed[key][:,:3])
                prefix=self.x[:,:2]
                padded=torch.cat((torch.zeros_like(self.x[:,:3]),prefix),1)
                mask=torch.tensor([[False,False,False,True,True]]*2)
                a,b=model(prefix),model(padded,mask)
                for key in a:torch.testing.assert_close(a[key],b[key][:,-2:],atol=2e-6,rtol=2e-5)

    def test_all_masked_attention_and_invalid_inputs(self):
        x=torch.zeros_like(self.x)
        model=VF50STGR(ModelConfig("gat","transformer"))
        out=model(x,torch.zeros((2,5),dtype=torch.bool))
        self.assertTrue(all(torch.isfinite(v).all() for v in out.values()))
        bad=x.clone();bad[0,0,0,0]=float("nan")
        with self.assertRaises(ValueError):model(bad)

    def make_batch(self):
        p=torch.tensor(canonical_face())[None,None].expand(2,5,-1,-1).clone()
        m2=p.clone();m2[:,:,7]=float("nan")
        return {"base":p+1,"gt":p,"m2":m2,"scale":torch.ones(2,5)*70,
                "eligible":torch.ones(2,5,50,dtype=torch.bool),"visibility":torch.zeros(2,5,50,dtype=torch.long),
                "evidence":torch.ones(2,5,50,4),"score_mask":torch.ones(2,5,dtype=torch.bool)}

    def test_independent_losses_finite_gradients_and_empty_masks(self):
        model=VF50STGR();out=model(self.x);batch=self.make_batch()
        total,parts=multitask_loss(out,batch)
        self.assertEqual(set(parts),{"position","residual","geometry","temporal","visibility","uncertainty","rejection"})
        total.backward();self.assertTrue(torch.isfinite(total))
        for p in model.parameters():
            if p.grad is not None:self.assertTrue(torch.isfinite(p.grad).all())
        batch["score_mask"][:]=False
        total,parts=multitask_loss(model(self.x),batch)
        self.assertEqual(float(total.detach()),0);total.backward()
        self.assertEqual(float(masked_mean(torch.ones(2),torch.zeros(2,dtype=torch.bool))),0)

    def test_unknown_visibility_is_not_a_negative_label(self):
        batch=self.make_batch();batch["visibility"][:]=3
        _,parts=multitask_loss(VF50STGR()(self.x),batch)
        self.assertEqual(float(parts["visibility"].detach()),0)

    def test_optimizer_update_loss_reduction_and_reload(self):
        model=VF50STGR(ModelConfig("none","none"));opt=torch.optim.Adam(model.parameters(),lr=.01)
        target=torch.zeros(2,5,50,2)+.05;values=[]
        for _ in range(25):
            opt.zero_grad();loss=(model(self.x)["residual"]-target).square().mean()
            values.append(float(loss.detach()));loss.backward();opt.step()
        self.assertLess(values[-1],values[0])
        with tempfile.TemporaryDirectory() as td:
            path=Path(td)/"model.pt";torch.save(model.state_dict(),path)
            restored=VF50STGR(ModelConfig("none","none"));restored.load_state_dict(torch.load(path,weights_only=True))
            for k,v in model(self.x).items():torch.testing.assert_close(v,restored(self.x)[k],rtol=0,atol=0)


class SafetyMetricTests(unittest.TestCase):
    def gate(self,**kwargs):
        m2=canonical_face();m2[7]=np.nan
        base=canonical_face();ev=np.ones((50,4));conf=np.ones(50);sigma=np.ones(50)
        params=dict(enabled=True,threshold=.5,sigma_limit=2)
        params.update(kwargs)
        return recovery_gate(m2,base,np.zeros((50,2)),70,ev,conf,sigma,**params),m2

    def test_valid_baseline_exact_and_feature_off_identity(self):
        (pred,accepted),m2=self.gate()
        np.testing.assert_array_equal(pred[np.isfinite(m2).all(-1)],m2[np.isfinite(m2).all(-1)])
        self.assertTrue(accepted[7]);self.assertEqual(int(accepted.sum()),1)
        (off,a),m2=self.gate(enabled=False)
        np.testing.assert_array_equal(off,m2);self.assertFalse(a.any())

    def test_missing_base_outside_negative_and_uncertainty(self):
        m2=canonical_face();m2[7]=np.nan
        for bad_base in ([np.nan,np.nan],[-20,80],[500,80]):
            base=canonical_face();base[7]=bad_base
            out,a=recovery_gate(m2,base,np.zeros((50,2)),70,np.ones((50,4)),np.ones(50),np.ones(50),enabled=True,threshold=.5)
            self.assertFalse(a[7]);self.assertTrue(np.isnan(out[7]).all())
        visibility=np.zeros(50);visibility[7]=2
        (out,a),_=self.gate(anchor_visibility=visibility);self.assertFalse(a[7])
        (out,a),_=self.gate(sigma_limit=.01);self.assertFalse(a.any())

    def test_session_reset_and_bounded_long_sequence(self):
        s=RecoverySession(8)
        for frame in range(2000):s.append(np.ones((50,INPUT_CHANNELS)),("s","d",1,"h","r"),frame)
        self.assertEqual(len(s.history),8)
        s.append(np.ones((50,INPUT_CHANNELS)),("s","other-driver",1,"h","r"),2000)
        self.assertEqual(len(s.history),1)
        self.assertIsNone(s.append(np.ones((50,INPUT_CHANNELS)),s.context,2001,cancelled=True))
        self.assertEqual(len(s.history),0)

    def test_metric_denominators_wrong_location_and_false_accept(self):
        gt=canonical_face()[None];m2=gt.copy();m2[:,[0,1,2,3]]=np.nan
        p=m2.copy();p[0,0]=gt[0,0];p[0,1]=gt[0,1]+[12,0];p[0,2]=gt[0,2]
        eligible=np.ones((1,50),bool);eligible[:,2]=False
        s=score(p,gt,eligible,m2,np.array([70.]))
        self.assertEqual((s["tp"],s["wrong_location"],s["false_accept"],s["fn"]),(1,1,1,2))
        self.assertAlmostEqual(s["recovery_precision"],1/3)
        self.assertAlmostEqual(s["recovery_recall"],1/3)
        self.assertEqual(s["negative_far"],1)
        self.assertLess(s["pck5"],1)

    def test_invalid_normalizer_keeps_pixel_and_coverage(self):
        gt=canonical_face()[None];s=score(gt,gt,np.ones((1,50),bool),gt,np.array([np.nan]))
        self.assertIsNone(s["nme"]);self.assertEqual(s["coverage"],1);self.assertEqual(s["pck5"],1)

    def test_no_locked_loader_and_no_overwrite_artifacts(self):
        with self.assertRaises(PermissionError):load_split("does-not-exist.json","locked")
        with tempfile.TemporaryDirectory() as td:
            p=Path(td)/"run.json";write_json(p,{"seed":17})
            with self.assertRaises(FileExistsError):write_json(p,{"seed":18})
            self.assertEqual(json.loads(p.read_text())["seed"],17)


class EpisodeTests(unittest.TestCase):
    def records(self,states,generation=1,start=0):
        return [dict(sequence="s",driver="d",generation=generation,semantic_id=7,frame=start+i,lost=v) for i,v in enumerate(states)]

    def test_regression_completed_episode_preserves_carried_loss(self):
        r=analyze_episodes(self.records([False,True,True,False]))
        self.assertEqual(r["carried_loss"],1);self.assertEqual(r["recovered_episodes"],1)

    def test_multiple_episodes_and_end_of_sequence(self):
        r=analyze_episodes(self.records([False,True,True,False,True,True,True]))
        self.assertEqual(r["first_loss"],2);self.assertEqual(r["carried_loss"],3)
        self.assertEqual(r["unrecovered_episodes"],1)

    def test_reseed_generation_and_gap_do_not_merge(self):
        rows=self.records([True,True])+self.records([True,False],2,2)
        r=analyze_episodes(rows);self.assertEqual(r["first_loss"],2)
        rows=self.records([True])+self.records([True],start=3)
        r=analyze_episodes(rows);self.assertEqual(r["first_loss"],2)
        rows=self.records([True,True]);rows[0]["seed_outside"]=True;rows[1]["seed_outside"]=True
        self.assertEqual(analyze_episodes(rows)["first_loss"],0)

    def test_duplicate_slot_rejected(self):
        rows=self.records([True])
        with self.assertRaises(ValueError):analyze_episodes(rows+rows)


if __name__=="__main__":unittest.main()
