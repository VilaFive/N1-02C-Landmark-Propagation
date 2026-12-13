"""One frozen-policy fresh causal calibration; identity gate fails closed.

Written after candidate diagnosis, before calibration generation. No threshold
search or ranking training. No holdout generation, even if coordinates pass.
"""
import json
import time
from pathlib import Path

import numpy as np
import torch

from ..vf50_stgr.common import canonical_hash, digest, write_json
from ..vf50_stgr.metrics import detailed_scores, aggregate_scores, bootstrap_sequences
from ..vf50_stgr_v2.experiments import episode_scores
from .correspondence import load_model
from .data import CONFIG, generate, load, reserve, sources
from .session import ImageSession


def qualifies(summary, *, identity_complete=False):
    g=CONFIG["gates"]
    return bool(identity_complete and (summary.get("recovery_precision") or 0)>=g["precision_min"]
        and (summary.get("recovery_recall") or 0)>=g["recall_min"] and summary.get("false_accept")==0)


def calibrate(root):
    root=Path(root)
    candidate=json.loads((root/"candidate-qualified.json").read_text())
    training=json.loads((root/"training/report.json").read_text())
    if candidate["model_sha256"]!=training["model_sha256"]:
        raise ValueError("Candidate model differs from frozen training")
    reserve(root,"calibration",1)
    # Freeze BEFORE new calibration pixels/targets are generated or opened.
    write_json(root/"calibration-freeze.json",{"model_sha256":training["model_sha256"],
        "config_hash":canonical_hash(CONFIG),"policy":CONFIG["candidate"],"source_hashes":sources(),
        "controller_sha256":digest(__file__),"selection":"single candidate-qualified CNN; all thresholds unchanged",
        "identity_benchmark_complete":False,"production_approved":False})
    generate(root,"calibration")
    folder=root/"calibration"
    folder.mkdir(exist_ok=False)
    device="cuda" if torch.cuda.is_available() else "cpu"
    torch.set_num_threads(2)
    model,_=load_model(root/"training/model.pt",device,training["model_sha256"])
    scores=[];timings=[];started=time.monotonic()
    for info,data,pixels in load(root,"calibration"):
        identity=(info["id"],"synthetic-driver",1,info["seed_hash"],"synthetic-r1")
        session=ImageSession(model,pixels[0],data["gt"][0],identity)
        prediction=[data["m2"][0].copy()];proposals=[]
        for t in range(1,info["frames"]):
            if time.monotonic()-started>CONFIG["budgets"]["benchmark_seconds"]:
                raise TimeoutError("Calibration time cap")
            if device=="cuda":torch.cuda.synchronize()
            start=time.perf_counter()
            # Only current pixels, M2 and frozen session identity enter inference.
            output=session.step(pixels[t],data["m2"][t],identity,t)
            if device=="cuda":torch.cuda.synchronize()
            timings.append((time.perf_counter()-start)*1000)
            prediction.append(output["prediction"].copy())
            proposals.append({"frame":t,"accepted":output["accepted"]})
        prediction=np.array(prediction)
        m2_valid=np.isfinite(data["m2"]).all(-1)
        np.testing.assert_array_equal(prediction[m2_valid],data["m2"][m2_valid])
        metric=detailed_scores(prediction[1:],{k:v[1:] for k,v in data.items()})
        metric.update(sequence=info["id"],family=info["family"],episodes=episode_scores(prediction,data))
        scores.append(metric)
        np.savez_compressed(folder/(info["id"]+".npz"),prediction=prediction)
        write_json(folder/(info["id"]+"-proposals.json"),proposals)
        print(f"calibration {info['id']} TP={metric['tp']} WL={metric['wrong_location']} FA={metric['false_accept']}",flush=True)
    summary=aggregate_scores(scores)
    coordinate_risk=bool((summary["recovery_precision"] or 0)>=.99 and (summary["recovery_recall"] or 0)>=.5 and summary["false_accept"]==0)
    result={"summary":summary,"sequences":scores,"ci":bootstrap_sequences(scores),
        "coordinate_risk_gate_pass":coordinate_risk,"identity_benchmark_complete":False,
        "qualified":qualifies(summary,identity_complete=False),"status":"NO_GO",
        "reason":"Missing independent driver-identity/annotation validation; synthetic performance is not DMD acceptance",
        "model_sha256":training["model_sha256"],"policy_hash":canonical_hash(CONFIG["candidate"]),
        "freeze_sha256":digest(root/"calibration-freeze.json"),"elapsed_seconds":time.monotonic()-started,
        "runtime_ms":{"p50":float(np.median(timings)),"p95":float(np.quantile(timings,.95))},
        "calibration_mode":"fresh full ImageSession per sequence, actual neural inference, own persistent memory updated by its own acceptance; immutable human image reference, no conditional trace replay",
        "old_holdout_opened":False,"new_holdout_generated":False,"production_enabled":False}
    write_json(folder/"report.json",result)
    return result


if __name__=="__main__":
    import sys
    calibrate(sys.argv[1])
