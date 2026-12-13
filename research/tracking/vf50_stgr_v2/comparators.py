"""Frozen V1 on NEW fixtures; never loads the old dataset or locked predictions."""
import json
from pathlib import Path
import numpy as np

from ..vf50_stgr.common import ROOT, digest, write_json
from ..vf50_stgr.features import FeatureExtractor
from ..vf50_stgr.engine import load_model, raw_inference, gated_predictions
from ..vf50_stgr.metrics import detailed_scores, aggregate_scores
from .dataset import load


def compare_v1(root,split,*,allow_locked=False):
    root=Path(root)
    old_freeze=ROOT/".local/vf50-stgr/freeze-r1.json"
    if not old_freeze.exists():
        result={"status":"BLOCKED_MISSING_V1_ARTIFACT"}; write_json(root/(split+"-v1.json"),result); return result
    frozen=json.loads(old_freeze.read_text()); checkpoint=Path(frozen["checkpoint"])
    if digest(checkpoint)!=frozen["checkpoint_sha256"]:
        raise ValueError("V1 frozen checkpoint checksum mismatch")
    model,state=load_model(checkpoint)
    results={"geometry_v2":[],"stgr_v1":[]}; feature_ms=[]
    for info,data,pixels in load(root,split,allow_locked=allow_locked):
        extractor=FeatureExtractor(); features=[]
        for t in range(info["frames"]):
            features.append(extractor.step(gray=pixels[t,:,:,0]/255.,anchor_gray=pixels[0,:,:,0]/255.,
                anchor=data["gt"][0],observed=data["m2"][t],diagnostics=None,
                identity=(info["id"],"synthetic-driver",1,info["seed_hash"],"synthetic-r1"),frame_index=t,
                seed_visibility=data["visibility"][0]))
        arrays={**data,"x":np.stack([r["features"] for r in features]),"base":np.stack([r["base"] for r in features]),
            "evidence":np.stack([r["evidence"] for r in features]),"scale":np.array([r["scale"] or np.nan for r in features])}
        raw=raw_inference(model,arrays,frozen["window"],frozen["ablation"])
        pred,_=gated_predictions(arrays,raw,frozen["threshold"],frozen["sigma_limit"],frozen["ablation"])
        geometry,_=gated_predictions(arrays,{"residual":np.zeros_like(data["m2"]),"confidence":np.ones(data["eligible"].shape),"sigma":np.zeros(data["eligible"].shape)},0)
        for name,prediction in (("geometry_v2",geometry),("stgr_v1",pred)):
            metric=detailed_scores(prediction[1:],{k:v[1:] for k,v in data.items()}); metric["sequence"]=info["id"]; results[name].append(metric)
            np.savez_compressed(root/(split+"-full")/(info["id"]+"-"+name+".npz"),prediction=prediction)
        print(f"new-data V1 comparator {info['id']} complete",flush=True)
    report={name:{"summary":aggregate_scores(rows),"per_sequence":rows} for name,rows in results.items()}
    report.update(checkpoint_sha256=digest(checkpoint),status="FROZEN_V1_NEW_DATA_ONLY",old_locked_opened=False,
        limitation="V1 forward/backward diagnostics not replayed (missing masks); legacy 256x192 bounds and pre-residual evidence behavior deliberately preserved. Not a corrected V1 baseline.")
    write_json(root/(split+"-v1.json"),report); return report
