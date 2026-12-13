import json
import subprocess
import tempfile
import unittest
from pathlib import Path

import torch

from research.tracking.vf50_stgr.common import HERE, seed_all
from research.tracking.vf50_stgr.export import asset_from_model
from research.tracking.vf50_stgr.features import INPUT_CHANNELS
from research.tracking.vf50_stgr.models import VF50STGR, CANDIDATES


class ExportTests(unittest.TestCase):
    def test_all_architectures_fp32_javascript_parity_including_padding(self):
        seed_all(71);cases=[]
        for name,config in CANDIDATES.items():
            model=VF50STGR(config).eval()
            x=torch.rand(1,4,50,INPUT_CHANNELS)
            mask=torch.tensor([[False,True,True,True]])
            x[:,0]=0
            with torch.no_grad():expected={k:v[0].tolist() for k,v in model(x,mask).items()}
            cases.append({"name":name,"asset":asset_from_model(model),"features":x[0].tolist(),
                          "time_mask":mask[0].tolist(),"expected":expected})
        with tempfile.TemporaryDirectory() as td:
            path=Path(td)/"input.json";out=Path(td)/"output.json"
            path.write_text(json.dumps(cases),encoding="utf-8")
            subprocess.run(["node",str(HERE/"runtime/parity.mjs"),str(path),str(out)],check=True,timeout=60)
            values=json.loads(out.read_text())
            self.assertEqual(len(values),10)
            self.assertLess(max(v["max_abs"] for v in values),2e-5)


if __name__=="__main__":unittest.main()
