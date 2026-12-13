"""Frozen V1 and Geometry 2.0.1, evaluated only on this NEW development set."""
import json
import time
from pathlib import Path

import numpy as np
import torch

from ..vf50_stgr.common import ROOT, digest, write_json
from ..vf50_stgr.engine import load_model, raw_inference, gated_predictions
from ..vf50_stgr.features import FeatureExtractor
from ..vf50_stgr.metrics import detailed_scores, aggregate_scores
from ..vf50_stgr_v2.session import RecoveryV2
from .data import load


def compare(root):
    root=Path(root)
    folder=root/"comparators"
    folder.mkdir(exist_ok=False)
    torch.set_num_threads(2)
    # Read model freeze metadata/weights only, never prior dev/locked arrays.
    record=json.loads((ROOT/".local/vf50-stgr/freeze-r1.json").read_text())
    checkpoint=Path(record["checkpoint"])
    if digest(checkpoint)!=record["checkpoint_sha256"]:
        raise ValueError("Frozen V1 checkpoint hash mismatch")
    model,_=load_model(checkpoint)
    results={k:[] for k in ("STGR_V1","Geometry_2.0.1")}
    started=time.monotonic()
    for info,data,pixels in load(root,"dev"):
        identity=(info["id"],"synthetic-driver",1,info["seed_hash"],"synthetic-r1")
        tracking=json.loads((root/info["id"]/"tracking.json").read_text())
        extractor=FeatureExtractor()
        session=RecoveryV2(pixels[0,:,:,0]/255.,data["gt"][0],identity,seed_visibility=data["visibility"][0])
        rows=[];geometry=[]
        for t in range(info["frames"]):
            rows.append(extractor.step(gray=pixels[t,:,:,0]/255.,anchor_gray=pixels[0,:,:,0]/255.,anchor=data["gt"][0],
                observed=data["m2"][t],diagnostics=tracking["diagnostics"][t],identity=identity,
                frame_index=t,seed_visibility=data["visibility"][0]))
            geometry.append(session.step(pixels[t,:,:,0]/255.,data["m2"][t],identity,t)["prediction"])
        arrays={**data,"x":np.stack([r["features"] for r in rows]),"base":np.stack([r["base"] for r in rows]),
            "evidence":np.stack([r["evidence"] for r in rows]),"scale":np.array([r["scale"] or np.nan for r in rows])}
        raw=raw_inference(model,arrays,record["window"],record["ablation"])
        v1,_=gated_predictions(arrays,raw,record["threshold"],record["sigma_limit"],record["ablation"])
        for name,prediction in {"STGR_V1":v1,"Geometry_2.0.1":np.array(geometry)}.items():
            metric=detailed_scores(prediction[1:],{k:v[1:] for k,v in data.items()})
            metric.update(sequence=info["id"],family=info["family"])
            results[name].append(metric)
        np.savez_compressed(folder/(info["id"]+".npz"),v1=v1,geometry=np.array(geometry))
        print("frozen comparators",info["id"],"complete",flush=True)
    # Reuse the frozen V2.1 MLP as a comparator, not a new ranking trial.
    # Only its loader is bound to NEW dev; the original numerical kernel/config
    # and weights remain intact. No old prediction/target/locked files are read.
    from ..vf50_stgr_v21 import experiment as old_experiment
    asset=ROOT/".local/vf50-stgr-v21-r1/training/MLP.json"
    if digest(asset)!="50414a2d91d7e15fe7c35c9bc182881a164139eace67633442c38ca11569bbc2":
        raise ValueError("Frozen V2.1 MLP asset hash mismatch")
    original_loader=old_experiment.load
    old_experiment.load=load
    try:
        learned=old_experiment.rollout(root,"dev","frozen-v21-mlp",asset=asset,policy={"threshold":.5,"sigma":5})
    finally:
        old_experiment.load=original_loader
    report={"methods":{**{k:{"summary":aggregate_scores(v),"sequences":v} for k,v in results.items()},
            "V21_learned":{"summary":learned["summary"],"sequences":learned["sequences"]}},
        "elapsed_seconds":time.monotonic()-started,"old_holdout_opened":False,
        "v1_checkpoint_sha256":record["checkpoint_sha256"],"v21_asset_sha256":digest(asset),"controller_sha256":digest(__file__),
        "note":"Frozen V1 gate retained including pre-residual evidence limitation; Geometry 2.0.1 current checkpoint source, new dimensions/identities. No retraining/tuning."}
    write_json(folder/"report.json",report)
    return report


if __name__=="__main__":
    import sys
    compare(sys.argv[1])
