"""Versioned local JSON export and inference-backed demo artifacts. No ONNX dependency."""
from __future__ import annotations

import json
from pathlib import Path
import shutil
import subprocess

import numpy as np
import torch

from .common import HERE, ROOT, VERSION, digest, write_json
from .dataset import load_split
from .engine import load_model, raw_inference, gated_predictions
from .features import FEATURES, INPUT_CHANNELS


def asset_from_model(model, provenance=None):
    from dataclasses import asdict
    return {"schema":"vf50-stgr-json-fp32-v1","version":VERSION,"config":asdict(model.config),
            "input_ablation":(provenance or {}).get("training",{}).get("ablation","full"),
            "features":list(FEATURES),"input_channels":INPUT_CHANNELS,"parameters":model.parameter_count,
            "state":{k:v.detach().cpu().tolist() for k,v in model.state_dict().items()},
            "provenance":provenance or {},"production_approved":False,"network_inference":False}


def export_model(checkpoint,output):
    output=Path(output);output.mkdir(parents=True,exist_ok=False)
    model,state=load_model(checkpoint)
    asset=asset_from_model(model,{"checkpoint_sha256":digest(checkpoint),"training":state["metadata"]})
    write_json(output/"model.json",asset)
    rng=np.random.default_rng(918)
    x=rng.uniform(0,1,(1,8,50,INPUT_CHANNELS)).astype(np.float32)
    from .features import ablate
    with torch.no_grad():
        expected={k:v[0].numpy().tolist() for k,v in model(torch.from_numpy(ablate(x,state["metadata"]["ablation"]))).items()}
    write_json(output/"parity-input.json",{"features":x[0].tolist(),"expected":expected})
    subprocess.run(["node",str(HERE/"runtime/benchmark.mjs"),str(output/"model.json"),
                    str(output/"parity-input.json"),str(output/"node-runtime.json")],cwd=ROOT,check=True)
    result=json.loads((output/"node-runtime.json").read_text())
    result.update(model_bytes=(output/"model.json").stat().st_size,model_sha256=digest(output/"model.json"),
                  format="custom JSON FP32",onnx="BLOCKED: onnx/onnxruntime not installed or separately approved")
    write_json(output/"export.json",result)
    return result


def make_demo(manifest,checkpoint,output,calibration=None):
    output=Path(output);output.mkdir(parents=True,exist_ok=False)
    model,state=load_model(checkpoint)
    setting={"threshold":1.,"sigma_limit":0.}
    if calibration:
        record=json.loads(Path(calibration).read_text())
        if record["checkpoint_sha256"]!=digest(checkpoint) or record["manifest_sha256"]!=digest(manifest):
            raise ValueError("Demo calibration mismatch")
        setting={k:record["selected"][k] for k in setting}
    write_json(output/"model.json",asset_from_model(model,{"checkpoint_sha256":digest(checkpoint),"training":state["metadata"]}))
    sequences=[]
    for info,data in load_split(manifest,"dev"):
        raw=raw_inference(model,data,state["metadata"]["window"],state["metadata"]["ablation"])
        pred,accepted=gated_predictions(data,raw,setting["threshold"],setting["sigma_limit"],state["metadata"]["ablation"])
        def clean(a):
            if isinstance(a,np.ndarray):return clean(a.tolist())
            if isinstance(a,list):return [clean(v) for v in a]
            if isinstance(a,float) and not np.isfinite(a):return None
            return a
        sequences.append({"id":info["id"],"family":info["family"],"features":data["x"].tolist(),
            "gt":clean(data["gt"]),"m0":clean(data["m0"]),"m1":clean(data["m1"]),"m2":clean(data["m2"]),
            "geometry":clean(data["base"]),"legacy":clean(data["legacy"]),"scale":clean(data["scale"]),
            "evidence":clean(data["evidence"]),"eligible":data["eligible"].tolist(),
            "offline_recovery":clean(pred),"offline_accepted":accepted.tolist()})
        # A contact strip is not used as the inference input; raw pixel fixture stays local.
        source=Path(manifest).parent/info["id"]/"frames.rgba"
        shutil.copyfile(source,output/(info["id"]+".rgba"))
    write_json(output/"demo-data.json",{"synthetic_only":True,"window":state["metadata"]["window"],
        "feature_measurement":"precomputed by the shared causal Python extractor from rendered pixels and real M2; not live browser feature extraction",
        **setting,"sequences":sequences})
    shutil.copyfile(HERE/"runtime/model.mjs",output/"model.mjs")
    shutil.copyfile(HERE/"demo/index.html",output/"index.html")
    return str(output/"index.html")
