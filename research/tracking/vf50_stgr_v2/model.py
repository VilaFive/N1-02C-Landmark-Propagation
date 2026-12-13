"""Small geometry-aware candidate validator and independent bounded residual head.

Candidate validation is not a claim of superior localization. No external weights.
"""
from __future__ import annotations

import json
from pathlib import Path
import time

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from ..vf50_stgr.common import seed_all, write_json, digest, canonical_hash
from .session import FEATURES, PROTOCOL
from .experiments import replay, source_hashes


class CandidateNet(nn.Module):
    def __init__(self,hidden=24):
        super().__init__()
        self.encoder=nn.Sequential(nn.Linear(len(FEATURES),hidden),nn.ReLU(),nn.Linear(hidden,hidden),nn.ReLU())
        self.validation=nn.Linear(hidden,1); self.residual=nn.Linear(hidden,2)
        self.uncertainty=nn.Linear(hidden,1); self.visibility=nn.Linear(hidden,3)
        nn.init.zeros_(self.residual.weight); nn.init.zeros_(self.residual.bias)

    def forward(self,x):
        h=self.encoder(x)
        return self.validation(h).squeeze(-1),3*torch.tanh(self.residual(h)),F.softplus(self.uncertainty(h)).squeeze(-1)+.1,self.visibility(h)


def loss(model,x,y,delta,eligible,visibility):
    logits,residual,sigma,vis=model(x)
    positive=y>0; weights=torch.where(positive,torch.ones_like(y),torch.full_like(y,5.))
    validation=F.binary_cross_entropy_with_logits(logits,y,weight=weights)
    # GT localization supervision only on eligible, finite, local residual targets.
    mask=eligible&(delta.abs().max(-1).values<=3)
    localization=F.smooth_l1_loss(residual[mask],delta[mask]) if mask.any() else residual.sum()*0
    err=(residual-delta).square().sum(-1)
    uncertainty=(torch.log(sigma[mask])+.5*err[mask]/sigma[mask].square()).mean() if mask.any() else sigma.sum()*0
    visibility_loss=F.cross_entropy(vis,visibility)
    # Pairwise candidate ranking supervision within the batch; not pseudo-labels.
    good=logits[positive]; bad=logits[~positive]
    rank=F.softplus(bad[:min(len(good),len(bad))]-good[:min(len(good),len(bad))]).mean() if len(good) and len(bad) else logits.sum()*0
    return validation+.1*localization+.02*uncertainty+.05*visibility_loss+.1*rank


def load_table(path):
    with np.load(path,allow_pickle=False) as data:
        return {k:data[k] for k in data.files}


class Predictor:
    def __init__(self,path):
        state=torch.load(path,map_location="cpu",weights_only=True)
        if state["schema"]!="vf50-stgr-v2-candidate-net" or state["features"]!=list(FEATURES) or state["config_hash"]!=canonical_hash(PROTOCOL):
            raise ValueError("Incompatible model/schema/config")
        self.model=CandidateNet(state["hidden"]); self.model.load_state_dict(state["state"],strict=True); self.model.eval()
        if not all(torch.isfinite(v).all() for v in self.model.state_dict().values()):
            raise ValueError("Nonfinite model weights")
        self.state=state

    @torch.no_grad()
    def __call__(self,x):
        logits,delta,sigma,_=self.model(torch.tensor(x))
        return float(logits.sigmoid()),delta.numpy(),float(sigma)

    @torch.no_grad()
    def scores(self,table):
        logits,delta,sigma,_=self.model(torch.tensor(table["x"],dtype=torch.float32))
        return logits.sigmoid().numpy(),delta.numpy(),sigma.numpy()


def train(root):
    root=Path(root); output=root/"training"; output.mkdir(exist_ok=False)
    train_table=load_table(root/"train-full/candidates.npz"); dev=load_table(root/"dev-full/candidates.npz")
    seed_all(17)
    write_json(output/"budget.json",{"protocol_hash":canonical_hash(PROTOCOL),"train_sha256":digest(root/"train-full/candidates.npz"),
        "dev_sha256":digest(root/"dev-full/candidates.npz"),"max_trials":2,"epochs":30,"seconds_each":90,"source_hashes":source_hashes()})
    x=torch.tensor(train_table["x"],dtype=torch.float32); y=torch.tensor(train_table["positive"],dtype=torch.float32)
    delta=torch.tensor(train_table["delta"],dtype=torch.float32); eligible=torch.tensor(train_table["eligible"])
    visibility=torch.tensor(train_table["visibility"],dtype=torch.long)
    dx=torch.tensor(dev["x"],dtype=torch.float32); dy=torch.tensor(dev["positive"],dtype=torch.float32)
    results=[]
    for trial,hidden in enumerate((16,24)):
        seed_all(17+trial); model=CandidateNet(hidden); optimizer=torch.optim.AdamW(model.parameters(),lr=.003)
        started=time.monotonic(); best=float("inf"); stale=0; history=[]
        for epoch in range(30):
            model.train(); batches=[]
            for indexes in torch.randperm(len(x)).split(512):
                optimizer.zero_grad(); value=loss(model,x[indexes],y[indexes],delta[indexes],eligible[indexes],visibility[indexes])
                if not torch.isfinite(value): raise FloatingPointError("Nonfinite training loss")
                value.backward(); torch.nn.utils.clip_grad_norm_(model.parameters(),1.,error_if_nonfinite=True); optimizer.step(); batches.append(float(value.detach()))
                if time.monotonic()-started>90: break
            model.eval()
            with torch.no_grad():
                val=float(F.binary_cross_entropy_with_logits(model(dx)[0],dy))
            history.append({"epoch":epoch,"train_loss":float(np.mean(batches)),"dev_validation_loss":val})
            if val<best-1e-5:
                stale=0; best=val
                torch.save({"schema":"vf50-stgr-v2-candidate-net","hidden":hidden,"features":list(FEATURES),
                    "config_hash":canonical_hash(PROTOCOL),"state":model.state_dict()},output/f"trial-{trial}.pt")
            else: stale+=1
            if stale>=4 or time.monotonic()-started>90: break
        predictor=Predictor(output/f"trial-{trial}.pt"); scores,residual,sigma=predictor.scores(dev)
        report,_=replay(root,"dev",dev,scores=scores,threshold=.5)
        summary=report["summary"]
        mask=dev["eligible"]&dev["safe"]
        baseline_error=np.linalg.norm(dev["delta"][mask],axis=-1)
        residual_error=np.linalg.norm(dev["delta"][mask]-residual[mask],axis=-1)
        # This is localization on EXACTLY the same candidate support, not a
        # precision/coverage selection effect. Full post-residual revalidation
        # must still run before any residual can be selected for delivery.
        comparison={"support":int(mask.sum()),"geometry_pixel_mean":float(baseline_error.mean()) if mask.any() else None,
                    "residual_pixel_mean":float(residual_error.mean()) if mask.any() else None,
                    "localization_improved":bool(mask.any() and residual_error.mean()<baseline_error.mean())}
        result={"trial":trial,"hidden":hidden,"parameters":sum(p.numel() for p in model.parameters()),"history":history,
            "seconds":time.monotonic()-started,"dev":report,"localization":comparison,
            "checkpoint":f"training/trial-{trial}.pt","sha256":digest(output/f"trial-{trial}.pt"),
            "utility":summary["tp"]-20*(summary["wrong_location"]+summary["false_accept"])}
        results.append(result)
        print(f"trial {trial} {result['parameters']} params utility={result['utility']} localization={comparison}",flush=True)
    selected=max(results,key=lambda r:(r["utility"],-r["parameters"]))
    write_json(output/"selection.json",{"trials":results,"selected":selected,"residual_enabled":False,
        "reason":"Residual stays disabled pending exact-coordinate gate and common-support improvement; validation only is an eligible outcome"})
    return selected


def calibrate_and_freeze(root):
    root=Path(root); selection=json.loads((root/"training/selection.json").read_text())
    checkpoint=root/selection["selected"]["checkpoint"]; predictor=Predictor(checkpoint)
    table=load_table(root/"calibration-full/candidates.npz"); scores,_,_=predictor.scores(table)
    rows=[]
    for threshold in PROTOCOL["calibration"]["thresholds"]:
        report,_=replay(root,"calibration",table,scores=scores,threshold=threshold)
        rows.append({"threshold":threshold,**report["summary"]})
    # No acceptance is not empirical 100% precision; threshold 1 is safe abstention.
    feasible=[r for r in rows if (r["recovery_precision"] or 0)>=.99 and r["false_accept"]==0]
    chosen=max(feasible,key=lambda r:(r["tp"],r["threshold"])) if feasible else rows[-1]
    record={"schema":"vf50-stgr-v2-freeze","protocol_hash":canonical_hash(PROTOCOL),"source_hashes":source_hashes(),
        "checkpoint":selection["selected"]["checkpoint"],"checkpoint_sha256":digest(checkpoint),"threshold":chosen["threshold"],
        "residual_enabled":False,"calibration_grid":rows,"calibration_risk_feasible":bool(feasible),
        "status":"FROZEN_RESEARCH_ONLY","independently_verified":False,"production_approved":False}
    write_json(root/"freeze.json",record); return record


def export(root):
    root=Path(root); selection=json.loads((root/"training/selection.json").read_text())
    checkpoint=root/selection["selected"]["checkpoint"]; predictor=Predictor(checkpoint)
    state=predictor.state
    asset={"schema":"vf50-stgr-v2-candidate-net-json","version":"2.0.0-research","features":list(FEATURES),
        "config_hash":canonical_hash(PROTOCOL),"hidden":state["hidden"],"checkpoint_sha256":digest(checkpoint),
        "state":{k:v.tolist() for k,v in state["state"].items()}}
    write_json(root/"model.json",asset)
    x=np.random.default_rng(18).random((20,len(FEATURES))).astype(np.float32)
    with torch.no_grad():
        logits,delta,sigma,vis=predictor.model(torch.tensor(x))
    write_json(root/"parity.json",{"x":x.tolist(),"expected":{"score":logits.sigmoid().tolist(),"residual":delta.tolist(),"sigma":sigma.tolist(),"visibility":vis.tolist()}})
    return asset
