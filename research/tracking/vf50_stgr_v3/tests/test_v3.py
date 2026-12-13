import json
import tempfile
import unittest
from pathlib import Path

import numpy as np
import torch

from research.tracking.vf50_stgr.common import digest
from research.tracking.vf50_stgr_v3 import data
from research.tracking.vf50_stgr_v3.correspondence import ImageCorrespondence, Matcher, sample, save_model, load_model
from research.tracking.vf50_stgr_v3.oracle import stage_counts
from research.tracking.vf50_stgr_v3.pretrained import queries, inference
from research.tracking.vf50_stgr_v3.session import ImageSession


class ImageResearchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)

    def fixture(self,w=96,h=72):
        rng=np.random.default_rng(881)
        image=rng.integers(0,256,(h,w),dtype=np.uint8)
        seed=np.array([[20+i%10*5,18+i//10*7] for i in range(50)],np.float32)
        return image,seed

    def test_query_sampling_uses_original_dynamic_pixel_dimensions(self):
        y,x=torch.meshgrid(torch.arange(11),torch.arange(15),indexing="ij")
        features=torch.stack((x,y)).float()[None]
        q=torch.tensor([[[0.,0.],[148.,100.],[74.,50.]]])
        actual=sample(features,q,(149,101))
        torch.testing.assert_close(actual,torch.tensor([[[0.,0.],[14.,10.],[7.,5.]]]))

    def test_long_range_image_search_full_m2_loss_reappearance_and_semantics(self):
        image,seed=self.fixture()
        torch.manual_seed(19)
        model=ImageCorrespondence()
        matcher=Matcher(model,image,seed)
        translated=np.roll(image,14,axis=1)
        candidates=matcher.candidates(translated,120)
        self.assertEqual(len(candidates),50)
        for i,rows in enumerate(candidates):
            self.assertEqual(len(rows),16)
            self.assertTrue(all(c["semantic_id"]==i and c["reference"]==0 for c in rows))
            self.assertTrue(all(c["xy"]==c["image_evidence"]["xy"] and c["image_evidence"]["frame"]==120 for c in rows))
        # Dense candidate geometry moves with pixels without an M2 anchor input.
        recalled=sum(any(np.linalg.norm(np.array(c["xy"])-(p+[14,0]))<5 for c in rows) for p,rows in zip(seed,candidates))
        self.assertGreater(recalled,35)
        identity=("s","driver",1,"seedhash","r1")
        session=ImageSession(model,image,seed,identity)
        lost=np.full((50,2),np.nan)
        session.step(np.zeros_like(image),lost,identity,1)
        returned=session.step(image,lost,identity,2)
        # Every lost ID was reconsidered after blank pixels; root remains human.
        self.assertEqual(len(returned["candidates"]),50)
        self.assertEqual(session.frame,2)
        self.assertTrue(all(c["reference"]==0 for rows in returned["candidates"] for c in rows))

    def test_m2_native_precedence_stale_cancel_and_identity(self):
        image,seed=self.fixture()
        model=ImageCorrespondence()
        identity=("s","driver",1,"hash","r1")
        session=ImageSession(model,image,seed,identity)
        result=session.step(image,seed,identity,1,native_ids={7})
        np.testing.assert_array_equal(result["prediction"],seed)
        self.assertEqual(result["accepted"],[])
        for kwargs in ({"frame":3},{"frame":2,"cancelled":True},{"frame":2,"identity":("s","other-driver",1,"hash","r1")}):
            fresh=ImageSession(model,image,seed,identity)
            frame=kwargs.pop("frame")
            who=kwargs.pop("identity",identity)
            with self.assertRaises(ValueError):fresh.step(image,seed,who,frame,**kwargs)
            self.assertTrue(fresh.closed)
        fresh=ImageSession(model,image,seed,identity)
        result=fresh.step(image,np.full((50,2),np.nan),identity,1,native_ids={7},seed_outside={8})
        self.assertTrue(np.isnan(result["prediction"][[7,8]]).all())

    def test_missing_hash_malformed_model_fail_closed(self):
        image,seed=self.fixture()
        with self.assertRaises(ValueError):ImageSession(None,image,seed,("s","d",1,"h","r"))
        with tempfile.TemporaryDirectory() as temp:
            path=Path(temp)/"model.pt"
            with self.assertRaises(FileNotFoundError):load_model(path)
            save_model(path,ImageCorrespondence(),{"test":True})
            with self.assertRaises(ValueError):load_model(path)
            model,_=load_model(path,expected_sha256=digest(path))
            self.assertIsInstance(model,ImageCorrespondence)
            with self.assertRaises(FileExistsError):save_model(path,model,{})

    def test_caps_persist_and_old_holdout_is_inaccessible(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)/"run"
            data.register(root)
            data.reserve(root,"training",1)
            with self.assertRaises(PermissionError):data.reserve(root,"training",1)
            with self.assertRaises(PermissionError):list(data.load(root,"locked"))
            with self.assertRaises(PermissionError):data.generate(root,"calibration")

    def test_oracle_reports_refinement_loss_and_gain_separately(self):
        result=stage_counts({"raw":[1,0,1,0],"refined":[0,1,1,0]},[1,1,1,0])
        self.assertEqual(result["transitions"]["raw->refined"],{"lost":1,"gained":1})
        self.assertEqual(result["eligible_lost"],3)

    def test_external_queries_preserve_all_fifty_slots_and_visibility_is_unmapped(self):
        image,seed=self.fixture()
        a=queries(seed,96,72,"cotracker3-online")
        b=queries(seed,96,72,"tapir-causal")
        np.testing.assert_array_equal(a[0,:,1:],seed)
        np.testing.assert_array_equal(b[0,:,1:],seed[:,::-1])
        with self.assertRaises(PermissionError):queries(seed,96,72,"offline")
        with self.assertRaises(PermissionError):inference()


if __name__=="__main__":unittest.main()
