"""Bounded training, reloadable checkpoints, development selection and frozen evaluation."""
from __future__ import annotations

from dataclasses import asdict
import json
import os
from pathlib import Path
import subprocess
import time

os.environ.setdefault("CUBLAS_WORKSPACE_CONFIG", ":4096:8")
import numpy as np
import torch
from torch.utils.data import Dataset, DataLoader

from .common import HERE, ROOT, VERSION, canonical_hash, digest, seed_all, write_json
from .dataset import load_split
from .features import ablate
from .losses import DEFAULT_WEIGHTS, multitask_loss, rejection_targets
from .models import VF50STGR, ModelConfig, CANDIDATES
from .metrics import aggregate_scores, bootstrap_sequences, detailed_scores, score, trajectory_metrics
from .safety import recovery_gate


class Windows(Dataset):
    def __init__(self, manifest, split, window=8, ablation="full"):
        self.rows=load_split(manifest,split)
        self.window=window; self.ablation=ablation
        self.index=[(i,t) for i,(_,r) in enumerate(self.rows) for t in range(1,len(r["x"]))]

    def __len__(self):
        return len(self.index)

    def __getitem__(self,index):
        i,t=self.index[index]; r=self.rows[i][1]
        start=t-self.window+1; indexes=np.arange(start,t+1); valid=indexes>=0
        selected=np.maximum(indexes,0)
        batch={k:torch.from_numpy(r[k][selected].copy()) for k in ("x","base","gt","m2","scale","eligible","visibility","evidence")}
        if self.ablation in ("no_image","no_motion"):
            batch["x"]=torch.from_numpy(ablate(batch["x"].numpy(),self.ablation))
        batch["time_mask"]=torch.from_numpy(valid)
        batch["score_mask"]=torch.from_numpy(valid & (indexes>0))
        batch["x"][~batch["time_mask"]]=0
        return batch


def model_source_hashes():
    return {p.name:digest(p) for p in sorted(HERE.glob("*.py")) if p.name not in ("reports.py",)}


def move(batch,device):
    return {k:v.to(device) for k,v in batch.items()}


def checkpoint_save(path,model,optimizer,scheduler,epoch,best,loader_rng,metadata):
    state={"model":model.state_dict(),"optimizer":optimizer.state_dict(),"scheduler":scheduler.state_dict(),
           "epoch":epoch,"best":best,"rng":torch.get_rng_state(),"loader_rng":loader_rng.get_state(),
           "cuda_rng":torch.cuda.get_rng_state_all() if torch.cuda.is_available() else [],"metadata":metadata}
    temporary=Path(str(path)+".tmp")
    torch.save(state,temporary)
    os.replace(temporary,path)


def load_model(checkpoint,device="cpu"):
    state=torch.load(checkpoint,map_location=device,weights_only=True)
    model=VF50STGR(ModelConfig(**state["metadata"]["model_config"])).to(device)
    model.load_state_dict(state["model"],strict=True)
    model.eval()
    return model,state


def read_selection(experiments):
    experiments=Path(experiments)
    for name in ("selection-final.json","selection-round2.json","selection.json"):
        if (experiments/name).exists():
            return json.loads((experiments/name).read_text())
    raise FileNotFoundError("No development selection")


def finalize_selection(experiments):
    """Head-removal ablations cannot ship as a model with four supervised heads."""
    experiments=Path(experiments)
    selection=read_selection(experiments)
    eligible=[];excluded=[]
    for row in selection["results"]:
        state=torch.load(experiments/row["checkpoint"],map_location="cpu",weights_only=True)
        if all(state["metadata"]["weights"][name]>0 for name in ("visibility","uncertainty","rejection")):
            eligible.append(row)
        else:excluded.append(row["candidate"])
    if not eligible:raise ValueError("No candidate with all four supervised heads")
    chosen=max(eligible,key=lambda r:(r["utility"],-r["parameters"]))
    result={**selection,"selected":chosen["candidate"],"checkpoint":chosen["checkpoint"],
        "checkpoint_sha256":chosen["checkpoint_sha256"],"excluded_head_removal_ablations":excluded,
        "eligibility_amendment":"Development-stage requirement: all four output heads must receive supervision. Head-removal ablations are measured but not eligible for the delivered multitask model. Recorded before calibration and locked opening.",
        "status":"FINAL_DEV_SELECTION_NOT_PRODUCTION_APPROVED"}
    write_json(experiments/"selection-final.json",result)
    return result


def train_trial(manifest,output, *, candidate="D10",config=None,seed=17,epochs=16,window=8,
                seconds=90,device="cpu",ablation="full",resume=None,learning_rate=.004):
    seed_all(seed)
    output=Path(output)
    if resume is None:
        output.mkdir(parents=True,exist_ok=False)
    elif not output.is_dir():
        raise ValueError("Resume must target an existing owned run")
    config=config or CANDIDATES[candidate]
    model=VF50STGR(config).to(device)
    train=Windows(manifest,"train",window,ablation)
    dev=Windows(manifest,"dev",window,ablation)
    rng=torch.Generator().manual_seed(seed)
    loader=DataLoader(train,batch_size=16,shuffle=True,generator=rng,num_workers=0)
    validation=DataLoader(dev,batch_size=32,shuffle=False,num_workers=0)
    class_count=torch.zeros(5)
    for batch in DataLoader(train,batch_size=64):
        mask=batch["score_mask"][:,:,None]&~torch.isfinite(batch["m2"]).all(-1)
        class_count+=torch.bincount(rejection_targets(batch)[mask],minlength=5)
    class_weights=(class_count.sum()/class_count.clamp_min(1)).sqrt()
    class_weights=(class_weights/class_weights.min()).clamp(.2,5).to(device)
    optimizer=torch.optim.AdamW(model.parameters(),lr=learning_rate,weight_decay=1e-4)
    scheduler=torch.optim.lr_scheduler.ReduceLROnPlateau(optimizer,patience=2,factor=.5)
    weights=dict(DEFAULT_WEIGHTS)
    for label,key in (("no_geometry_loss","geometry"),("no_temporal_loss","temporal"),
                      ("no_uncertainty","uncertainty"),("no_rejection","rejection"),("no_visibility_loss","visibility")):
        if ablation==label: weights[key]=0
    metadata={"version":VERSION,"candidate":candidate,"model_config":asdict(config),"seed":seed,
              "window":window,"ablation":ablation,"weights":weights,"manifest_sha256":digest(manifest),
              "source_hashes":model_source_hashes(),"class_counts":class_count.tolist(),
              "learning_rate":learning_rate,"max_epochs":epochs,"max_seconds":seconds,
              "device":device,"torch":str(torch.__version__),"training_only_splits":["train","dev"]}
    start_epoch,best=0,float("inf")
    history=[]
    if resume:
        state=torch.load(resume,map_location=device,weights_only=True)
        for key in ("model_config","seed","window","ablation","manifest_sha256","source_hashes"):
            if state["metadata"][key]!=metadata[key]:
                raise ValueError(f"Resume metadata mismatch: {key}")
        model.load_state_dict(state["model"]);optimizer.load_state_dict(state["optimizer"])
        scheduler.load_state_dict(state["scheduler"])
        torch.set_rng_state(state["rng"].cpu());rng.set_state(state["loader_rng"].cpu())
        if state["cuda_rng"] and torch.cuda.is_available():
            torch.cuda.set_rng_state_all([v.cpu() for v in state["cuda_rng"]])
        start_epoch,best=state["epoch"]+1,state["best"]
        if (output/"training.json").exists():
            history=json.loads((output/"training.json").read_text())["history"]
    else:
        write_json(output/"budget.json",metadata)
    started=time.monotonic();stale=0; stopped="epochs"
    if device.startswith("cuda"):
        torch.cuda.reset_peak_memory_stats()
    for epoch in range(start_epoch,epochs):
        model.train(); total=0.;components={k:0. for k in weights};batches=0
        for batch in loader:
            if time.monotonic()-started>seconds:
                stopped="wall_clock";break
            batch=move(batch,device);optimizer.zero_grad(set_to_none=True)
            prediction=model(batch["x"],batch["time_mask"])
            loss,parts=multitask_loss(prediction,batch,weights,class_weights)
            loss.backward()
            norm=torch.nn.utils.clip_grad_norm_(model.parameters(),1.,error_if_nonfinite=True)
            optimizer.step();total+=float(loss.detach());batches+=1
            for k,v in parts.items():components[k]+=float(v.detach())
        if not batches:break
        model.eval();values=[]
        with torch.no_grad():
            for batch in validation:
                batch=move(batch,device)
                loss,_=multitask_loss(model(batch["x"],batch["time_mask"]),batch,weights,class_weights)
                values.append(float(loss))
        val=float(np.mean(values));scheduler.step(val)
        row={"epoch":epoch,"train_loss":total/batches,"dev_loss":val,"seconds":time.monotonic()-started,
             "lr":optimizer.param_groups[0]["lr"],"last_gradient_norm":float(norm),
             **{k:v/batches for k,v in components.items()}}
        history.append(row)
        if val<best-1e-5:
            best=val;stale=0
            checkpoint_save(output/"best.pt",model,optimizer,scheduler,epoch,best,rng,metadata)
        else:stale+=1
        checkpoint_save(output/"latest.pt",model,optimizer,scheduler,epoch,best,rng,metadata)
        print(f"{output.name} epoch={epoch} train={row['train_loss']:.4f} dev={val:.4f} t={row['seconds']:.1f}s",flush=True)
        if stale>=4:
            stopped="early_stopping";break
        if stopped=="wall_clock":break
    if not (output/"best.pt").exists():
        raise RuntimeError("Budget exhausted before one trained checkpoint")
    result={"metadata":metadata,"parameters":model.parameter_count,"history":history,
            "trained_epochs":len(history),"seconds":time.monotonic()-started,"stop":stopped,
            "checkpoint_sha256":digest(output/"best.pt"),
            "cuda_peak_bytes":torch.cuda.max_memory_allocated() if device.startswith("cuda") else None,
            "status":"TRAINED"}
    write_json(output/"training.json",result,replace=resume is not None)
    return result


@torch.no_grad()
def raw_inference(model,data,window,ablation="full",device="cpu"):
    features=ablate(data["x"],ablation)
    residual=[];confidence=[];sigma=[];visibility=[];times=[]
    for t in range(len(features)):
        start=max(0,t-window+1)
        x=torch.from_numpy(features[start:t+1][None]).to(device)
        if device.startswith("cuda"):torch.cuda.synchronize()
        stamp=time.perf_counter()
        output=model(x)
        if device.startswith("cuda"):torch.cuda.synchronize()
        times.append((time.perf_counter()-stamp)*1000)
        residual.append(output["residual"][0,-1].cpu().numpy())
        confidence.append(output["rejection"][0,-1].softmax(-1)[:,0].cpu().numpy())
        sigma.append(output["log_variance"][0,-1].exp().mean(-1).sqrt().cpu().numpy()*data["scale"][t])
        visibility.append(output["visibility"][0,-1].cpu().numpy())
    return {"residual":np.array(residual),"confidence":np.array(confidence),"sigma":np.array(sigma),
            "visibility":np.array(visibility),"times_ms":times}


def gated_predictions(data,raw,threshold=.5,sigma_limit=float("inf"),ablation="full"):
    predictions=[];accepted=[]
    for t in range(len(data["x"])):
        base=data["base"][t].copy()
        if ablation=="no_geometry_base":base[:]=np.nan
        residual=raw["residual"][t] if ablation!="no_residual" else np.zeros((50,2))
        confidence=raw["confidence"][t] if ablation!="no_rejection" else np.ones(50)
        sigma=raw["sigma"][t] if ablation!="no_uncertainty" else np.zeros(50)
        pred,mask=recovery_gate(data["m2"][t],base,residual,data["scale"][t],data["evidence"][t],confidence,sigma,
             threshold=threshold,sigma_limit=sigma_limit,enabled=True,anchor_visibility=data["visibility"][0],
             image_gate=ablation!="no_image")
        if t==0:pred=data["m2"][t].copy();mask[:]=False
        predictions.append(pred);accepted.append(mask)
    return np.array(predictions),np.array(accepted)


def evaluate_rows(model,rows,window,threshold=.5,sigma_limit=float("inf"),ablation="full",device="cpu",details=False):
    scores=[];timings=[];raw_rows=[]
    for info,data in rows:
        raw=raw_inference(model,data,window,ablation,device)
        pred,accepted=gated_predictions(data,raw,threshold,sigma_limit,ablation)
        sliced={k:v[1:] for k,v in data.items()}
        metric=detailed_scores(pred[1:],sliced,raw["sigma"][1:])
        metric.update(sequence=info["id"],family=info["family"],trajectory=trajectory_metrics(pred,data["m2"],data["eligible"]))
        scores.append(metric);timings.extend(raw["times_ms"][1:]);raw_rows.append((info,data,raw,pred,accepted))
    return {"summary":aggregate_scores(scores),"per_sequence":scores if details else [
                {k:v for k,v in s.items() if k not in ("per_id","groups","drift_curve")} for s in scores],
            "latency_ms":{"p50":float(np.median(timings)),"p95":float(np.quantile(timings,.95))},
            "bootstrap":bootstrap_sequences(scores)},raw_rows


def train_candidates(manifest,output,candidates=None,epochs=16,seconds=90,device="cpu"):
    output=Path(output);output.mkdir(parents=True,exist_ok=False)
    candidates=candidates or list(CANDIDATES)
    write_json(output/"experiment_budget.json",{"max_trials":len(candidates),"max_epochs_each":epochs,
        "max_training_seconds_each":seconds,"seed":17,"window":8,"selection":"dev: TP-4*(wrong-location+false-accept), then fewer parameters",
        "locked_test_access":False,"device":device,"approval_source":"User reports direct offline agreement with Lead; not GitHub approval"})
    results=[]
    for candidate in candidates:
        training=train_trial(manifest,output/candidate,candidate=candidate,epochs=epochs,seconds=seconds,device=device)
        model,state=load_model(output/candidate/"best.pt",device)
        report,_=evaluate_rows(model,load_split(manifest,"dev"),8,device=device)
        summary=report["summary"]
        utility=summary["tp"]-4*(summary["wrong_location"]+summary["false_accept"])
        row={"candidate":candidate,"parameters":training["parameters"],"epochs":training["trained_epochs"],
             "training_seconds":training["seconds"],"dev":report,"utility":utility,
             "checkpoint":f"{candidate}/best.pt","checkpoint_sha256":digest(output/candidate/"best.pt")}
        results.append(row)
        write_json(output/candidate/"dev.json",report)
        print(f"DEV {candidate}: tp={summary['tp']} wl={summary['wrong_location']} fa={summary['false_accept']} utility={utility}",flush=True)
    chosen=max(results,key=lambda r:(r["utility"],-r["parameters"]))
    selection={"schema":"vf50-stgr-dev-selection-v1","manifest_sha256":digest(manifest),"results":results,
               "selected":chosen["candidate"],"checkpoint":chosen["checkpoint"],"checkpoint_sha256":chosen["checkpoint_sha256"],
               "status":"DEV_SELECTED_NOT_PRODUCTION_APPROVED"}
    write_json(output/"selection.json",selection)
    return selection


def baselines(rows):
    result={}
    for label,key in (("B0","m0"),("B1","m1"),("B2","m2"),("B3","legacy"),("B4","base")):
        scores=[]
        for info,data in rows:
            prediction=data[key].copy()
            if label=="B4":
                raw={"residual":np.zeros_like(data["base"]),"confidence":np.ones(data["eligible"].shape),
                     "sigma":np.zeros(data["eligible"].shape)}
                prediction,_=gated_predictions(data,raw,0)
            metric=detailed_scores(prediction[1:],{k:v[1:] for k,v in data.items()})
            metric.update(sequence=info["id"],family=info["family"])
            scores.append(metric)
        result[label]={"summary":aggregate_scores(scores),"per_sequence":scores}
    return result


def calibrate(manifest,experiments,output):
    experiments,output=Path(experiments),Path(output)
    selection=read_selection(experiments)
    checkpoint=experiments/selection["checkpoint"]
    if digest(checkpoint)!=selection["checkpoint_sha256"] or digest(manifest)!=selection["manifest_sha256"]:
        raise ValueError("Selection provenance differs")
    model,state=load_model(checkpoint)
    rows=load_split(manifest,"calibration")
    # One inference pass; threshold search consumes only this dedicated split.
    ablation=state["metadata"]["ablation"]
    _,raw_rows=evaluate_rows(model,rows,state["metadata"]["window"],ablation=ablation)
    grid=[]
    for threshold in np.linspace(0,1,21):
        for sigma_limit in (1.,2.,4.,8.,16.,32.,1e6):
            scores=[]
            for info,data,raw,_,_ in raw_rows:
                pred,_=gated_predictions(data,raw,float(threshold),sigma_limit,ablation)
                metric=score(pred[1:],data["gt"][1:],data["eligible"][1:],data["m2"][1:],data["normalizer"][1:])
                scores.append(metric)
            a=aggregate_scores(scores)
            grid.append({"threshold":float(threshold),"sigma_limit":sigma_limit,**a})
    feasible=[r for r in grid if (r["recovery_precision"] or 0)>=.95 and r["negative_far"] is not None and r["negative_far"]<=.05]
    chosen=max(feasible,key=lambda r:(r["tp"],r["threshold"])) if feasible else max(grid,key=lambda r:(r["tp"]-4*(r["wrong_location"]+r["false_accept"]),r["threshold"]))
    result={"schema":"vf50-stgr-calibration-v1","manifest_sha256":digest(manifest),"checkpoint_sha256":digest(checkpoint),
            "checkpoint":str(checkpoint.resolve()),"window":state["metadata"]["window"],"ablation":ablation,"selected":chosen,"risk_coverage":grid,
            "research_gates":{"precision":.95,"negative_far":.05,"recall":.5},
            "calibration_risk_feasible":bool(feasible),"production_approved":False,
            "note":"Research targets only, not Lead/evaluator production acceptance. No locked data used."}
    write_json(output,result)
    return result


def freeze(manifest,experiments,calibration,output):
    experiments=Path(experiments)
    selection=read_selection(experiments)
    cal=json.loads(Path(calibration).read_text())
    checkpoint=Path(experiments)/selection["checkpoint"]
    if digest(checkpoint)!=cal["checkpoint_sha256"] or digest(manifest)!=cal["manifest_sha256"]:
        raise ValueError("Cannot freeze mismatched calibration")
    record={"schema":"vf50-stgr-freeze-v1","manifest_sha256":digest(manifest),"checkpoint_sha256":digest(checkpoint),
            "checkpoint":str(checkpoint.resolve()),"calibration_sha256":digest(calibration),
            "threshold":cal["selected"]["threshold"],"sigma_limit":cal["selected"]["sigma_limit"],
            "window":cal["window"],"ablation":cal["ablation"],"candidate":selection["selected"],"source_hashes":model_source_hashes(),
            "gates":cal["research_gates"],"status":"FROZEN_RESEARCH_ONLY","evaluation_independent":False}
    write_json(output,record)
    return record


def locked_evaluate(manifest,frozen,output):
    frozen=Path(frozen);record=json.loads(frozen.read_text())
    if digest(manifest)!=record["manifest_sha256"] or digest(record["checkpoint"])!=record["checkpoint_sha256"]:
        raise ValueError("Frozen inputs changed")
    if model_source_hashes()!=record["source_hashes"]:
        raise ValueError("Runtime source changed after freeze")
    receipt=frozen.with_suffix(".opened.json")
    # A failed attempt also burns this opening, so repeated peeking cannot look independent.
    write_json(receipt,{"freeze_sha256":digest(frozen),"status":"OPENED","independent":False})
    rows=load_split(manifest,"locked",allow_locked=True)
    model,_=load_model(record["checkpoint"])
    report,raw_rows=evaluate_rows(model,rows,record["window"],record["threshold"],record["sigma_limit"],ablation=record["ablation"],details=True)
    s=report["summary"];g=record["gates"]
    passed=(s["recovery_precision"] or 0)>=g["precision"] and (s["recovery_recall"] or 0)>=g["recall"] and s["negative_far"] is not None and s["negative_far"]<=g["negative_far"]
    report.update(status="RESEARCH_GATE_PASS" if passed else "NO_GO", independent=False,production_approved=False,
                  freeze_sha256=digest(frozen),baselines=baselines(rows))
    output=Path(output);output.mkdir(parents=True,exist_ok=False)
    for info,data,raw,pred,accepted in raw_rows:
        np.savez_compressed(output/(info["id"]+".npz"),prediction=pred,accepted=accepted,
                            residual=raw["residual"],confidence=raw["confidence"],sigma=raw["sigma"])
    write_json(output/"report.json",report)
    return report
