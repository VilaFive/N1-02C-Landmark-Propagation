import json
from pathlib import Path
import tempfile
import unittest

import numpy as np
import torch

from research.tracking.vf50_stgr.common import digest, write_json
from research.tracking.vf50_stgr.dataset import generate, load_split, render_sequence
from research.tracking.vf50_stgr.engine import train_trial, load_model, Windows, calibrate, freeze, locked_evaluate


class PipelineTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp=tempfile.TemporaryDirectory()
        cls.root=Path(cls.temp.name)
        cls.manifest=generate(cls.root/"data",counts=(1,1,1,1),frames=4,seed=90137)

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def test_split_manifest_hashes_and_deterministic_pixel_renderer(self):
        spec=json.loads(self.manifest.read_text())
        ids=[s["identity_seed"] for s in spec["sequences"]]
        self.assertEqual(len(ids),len(set(ids)))
        for split in ("train","dev","calibration"):
            rows=load_split(self.manifest,split);self.assertEqual(len(rows),1)
            self.assertTrue(np.isfinite(rows[0][1]["x"]).all())
        a=render_sequence(771,4)[0];b=render_sequence(771,4)[0]
        np.testing.assert_array_equal(a,b)
        self.assertEqual(a.shape,(4,192,256,4))

    def test_windows_never_cross_sequence_and_do_not_read_locked(self):
        windows=Windows(self.manifest,"train",8)
        b=windows[0]
        self.assertEqual(tuple(b["x"].shape),(8,50,74))
        self.assertEqual(int(b["time_mask"].sum()),2)
        self.assertEqual(int(b["score_mask"].sum()),1)
        with self.assertRaises(PermissionError):Windows(self.manifest,"locked",8)

    def test_resume_matches_uninterrupted_optimizer_and_checkpoint_reload(self):
        resumed=self.root/"resume";straight=self.root/"straight"
        train_trial(self.manifest,resumed,candidate="D1",epochs=1,seconds=20)
        train_trial(self.manifest,resumed,candidate="D1",epochs=2,seconds=20,resume=resumed/"latest.pt")
        train_trial(self.manifest,straight,candidate="D1",epochs=2,seconds=20)
        a=torch.load(resumed/"latest.pt",weights_only=True)
        b=torch.load(straight/"latest.pt",weights_only=True)
        self.assertEqual(a["epoch"],1)
        for key in a["model"]:torch.testing.assert_close(a["model"][key],b["model"][key],rtol=0,atol=0)
        model,state=load_model(resumed/"best.pt")
        self.assertTrue(all(torch.isfinite(v).all() for v in model.state_dict().values()))
        with self.assertRaises(ValueError):train_trial(self.manifest,resumed,candidate="D2",epochs=3,seconds=20,resume=resumed/"latest.pt")

    def test_calibration_freeze_and_one_time_internal_evaluation(self):
        experiment=self.root/"eval-model";experiment.mkdir()
        trial=experiment/"D1"
        train_trial(self.manifest,trial,candidate="D1",epochs=1,seconds=20)
        write_json(experiment/"selection.json",{"selected":"D1","checkpoint":"D1/best.pt",
            "checkpoint_sha256":digest(trial/"best.pt"),"manifest_sha256":digest(self.manifest)})
        calibration=self.root/"calibration.json";frozen=self.root/"freeze.json"
        calibrate(self.manifest,experiment,calibration);freeze(self.manifest,experiment,calibration,frozen)
        report=locked_evaluate(self.manifest,frozen,self.root/"evaluated")
        self.assertFalse(report["independent"]);self.assertFalse(report["production_approved"])
        with self.assertRaises(FileExistsError):locked_evaluate(self.manifest,frozen,self.root/"second-open")


if __name__=="__main__":unittest.main()
