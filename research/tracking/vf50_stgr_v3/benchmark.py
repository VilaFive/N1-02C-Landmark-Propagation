"""Post-inference target scoring, same-support methods and per-stage oracle."""
import json
import time
from pathlib import Path

import numpy as np
import torch

from ..vf50_stgr.common import GROUPS, GROUP_NAMES, digest, write_json
from ..vf50_stgr.metrics import detailed_scores, aggregate_scores, bootstrap_sequences
from ..vf50_stgr_v2.experiments import episode_scores
from .correspondence import load_model
from .data import CONFIG, load, reserve
from .oracle import stage_counts
from .session import ImageSession


def candidate_masks(rows,target):
    raw=np.array([c["raw"] for c in rows])
    refined=np.array([c["xy"] for c in rows])
    close=np.linalg.norm(refined-target,axis=-1)<=5
    return {"image_correspondence":bool((np.linalg.norm(raw-target,axis=-1)<=5).any()),
        "search_refinement":bool(close.any()),
        "shortlist":bool(close[:CONFIG["candidate"]["shortlist"]].any()),
        "safe":any(bool(v) and c["safe"] for v,c in zip(close[:CONFIG["candidate"]["shortlist"]],rows))}


def benchmark(root, *, resume=False):
    root=Path(root)
    folder=root/"benchmark"
    if resume:
        if not (root/"ledger/benchmark-0.json").is_file() or not folder.is_dir() or (folder/"report.json").exists():
            raise PermissionError("Only an unfinished benchmark slot can continue")
        write_json(folder/"continuation.json",{"reason":"JSON numpy boolean correction; identical models/thresholds, exact comparison against all saved arrays/proposals",
            "previous_outputs":{p.name:digest(p) for p in folder.iterdir() if p.is_file()},
            "controller_sha256":digest(__file__)})
    else:
        reserve(root,"benchmark",1)
        folder.mkdir(exist_ok=False)
    report_train=json.loads((root/"training/report.json").read_text())
    device="cuda" if torch.cuda.is_available() else "cpu"
    torch.set_num_threads(2)
    started=time.monotonic()
    all_metrics={k:[] for k in ("M0","M1","M2","V21","V21-wide","CNN-untrained","CNN","geometry+CNN")}
    reports={}
    for name,asset,sha in [("CNN-untrained","untrained.pt",report_train["untrained_sha256"]),("CNN","model.pt",report_train["model_sha256"])]:
        model,_=load_model(root/"training"/asset,device,sha)
        stages={k:[] for k in ("raw_geometry","image_correspondence","search_refinement","shortlist","safe","final")}
        support_all=[]
        per_group={group:{k:0 for k in (*stages,"eligible_lost")} for group in (*GROUP_NAMES,"ID7","full_m2_loss")}
        timings=[]
        shadow_total=shadow_true=m2_wrong=m2_eligible=0
        for info,data,pixels in load(root,"dev"):
            identity=(info["id"],"synthetic-driver",1,info["seed_hash"],"synthetic-r1")
            session=ImageSession(model,pixels[0],data["gt"][0],identity)
            # Geometry fusion selects a source, never averages disagreeing coordinates.
            baseline=json.loads((root/"phase-a"/("v21-"+info["id"]+"-output.json")).read_text())
            geometry=np.array([[[np.nan,np.nan] if p is None else p for p in r["prediction"]] for r in baseline["rows"]])
            wide=json.loads((root/"phase-a"/("wide-"+info["id"]+"-output.json")).read_text())
            wide_pred=np.array([[[np.nan,np.nan] if p is None else p for p in r["prediction"]] for r in wide["rows"]])
            pred=[data["m2"][0].copy()]
            fusion=[data["m2"][0].copy()]
            masks={k:np.zeros(data["eligible"].shape,bool) for k in stages}
            support=data["eligible"]&~np.isfinite(data["m2"]).all(-1)
            support[0]=False
            detail=[]
            for t in range(1,info["frames"]):
                if time.monotonic()-started>CONFIG["budgets"]["benchmark_seconds"]:
                    raise TimeoutError("Benchmark hard time budget")
                if device=="cuda":torch.cuda.synchronize()
                start=time.perf_counter()
                output=session.step(pixels[t],data["m2"][t],identity,t)
                if device=="cuda":torch.cuda.synchronize()
                timings.append((time.perf_counter()-start)*1000)
                p=output["prediction"]
                pred.append(p.copy())
                f=geometry[t].copy()
                for i in range(50):
                    if np.isfinite(data["m2"][t,i]).all():continue
                    if np.isfinite(p[i]).all():
                        if not np.isfinite(f[i]).all():f[i]=p[i]
                        elif np.linalg.norm(f[i]-p[i])>5:f[i]=np.nan
                fusion.append(f)
                for i in np.flatnonzero(support[t]):
                    target=data["gt"][t,i]
                    row=candidate_masks(output["candidates"][i],target)
                    row["raw_geometry"]=any(c.get("xy") is not None and np.linalg.norm(c["xy"]-target)<=5 for c in baseline["rows"][t]["generated"][i])
                    row["final"]=bool(np.linalg.norm(p[i]-target)<=5)
                    for k,v in row.items():masks[k][t,i]=v
                valid=np.isfinite(data["m2"][t]).all(-1)&data["eligible"][t]
                wrong=valid&(np.linalg.norm(data["m2"][t]-data["gt"][t],axis=-1)>5)
                m2_wrong+=int(wrong.sum());m2_eligible+=int(valid.sum())
                for flag in output["shadow"]:
                    shadow_total+=1;shadow_true+=int(wrong[flag["semantic_id"]])
                detail.append({"frame":t,"accepted":output["accepted"],"shadow":output["shadow"]})
            prediction=np.array(pred)
            valid_m2=np.isfinite(data["m2"]).all(-1)
            if not np.array_equal(prediction[valid_m2],data["m2"][valid_m2]):
                raise AssertionError("Production M2 overwritten")
            for k in stages:stages[k].append(masks[k].reshape(-1))
            support_all.append(support.reshape(-1))
            selections={group:np.zeros_like(support) for group in per_group}
            for (a,b),group in zip(GROUPS,GROUP_NAMES):selections[group][:,a:b]=True
            selections["ID7"][:,7]=True
            selections["full_m2_loss"][:]=~valid_m2.any(-1)[:,None]
            for group,select in selections.items():
                per_group[group]["eligible_lost"]+=int((support&select).sum())
                for k in stages:per_group[group][k]+=int((masks[k]&support&select).sum())
            predictions={name:prediction}
            if name=="CNN":predictions.update({"geometry+CNN":np.array(fusion),"M0":data["m0"],"M1":data["m1"],"M2":data["m2"],"V21":geometry,"V21-wide":wide_pred})
            for method,value in predictions.items():
                metric=detailed_scores(value[1:],{k:v[1:] for k,v in data.items()})
                metric.update(sequence=info["id"],family=info["family"],episodes=episode_scores(value,data))
                all_metrics[method].append(metric)
            array_path=folder/(name+"-"+info["id"]+".npz")
            arrays={"prediction":prediction,"fusion":np.array(fusion),**masks,"support":support}
            if array_path.exists():
                if not resume:raise FileExistsError(array_path)
                with np.load(array_path,allow_pickle=False) as previous:
                    for key,value in arrays.items():np.testing.assert_array_equal(previous[key],value)
            else:np.savez_compressed(array_path,**arrays)
            proposal_path=folder/(name+"-"+info["id"]+"-proposals.json")
            if proposal_path.exists():
                if not resume or json.loads(proposal_path.read_text())!=detail:raise ValueError("Saved proposals changed")
            else:
                # Preserve a serializer's incomplete .tmp file as failed evidence.
                if proposal_path.with_suffix(proposal_path.suffix+".tmp").exists():
                    proposal_path=proposal_path.with_name(proposal_path.stem+"-completion.json")
                write_json(proposal_path,detail)
            print(f"{name} {info['id']} TP={all_metrics[name][-1]['tp']} WL={all_metrics[name][-1]['wrong_location']} FA={all_metrics[name][-1]['false_accept']}",flush=True)
        reports[name]={"oracle":stage_counts({k:np.concatenate(v) for k,v in stages.items()},np.concatenate(support_all)),
            "groups":per_group,"runtime_ms":{"p50":float(np.median(timings)),"p95":float(np.quantile(timings,.95))},
            "shadow":{"m2_eligible":m2_eligible,"m2_wrong":m2_wrong,"flags":shadow_total,"true_flags":shadow_true},
            "model_sha256":sha}
    summaries={k:aggregate_scores(v) for k,v in all_metrics.items()}
    candidate=reports["CNN"]["oracle"]["stages"]
    qualifies=bool((candidate["image_correspondence"]["recall"] or 0)>=CONFIG["gates"]["raw_oracle_min"] and
        (candidate["safe"]["recall"] or 0)>=CONFIG["gates"]["safe_oracle_min"])
    if qualifies:
        write_json(root/"candidate-qualified.json",{"model_sha256":report_train["model_sha256"],"candidate_gate_only":True})
    result={"status":"NO_GO", "candidate_gate_pass":qualifies,"summaries":summaries,"diagnostics":reports,
        "sequences":all_metrics,"ci":{k:bootstrap_sequences(v) for k,v in all_metrics.items()},
        "elapsed_seconds":time.monotonic()-started,"identity_benchmark_complete":False,"continued_after_serialization_fix":resume,
        "calibration":"NOT_RUN" if qualifies else "BLOCKED_CANDIDATE_GATE",
        "old_holdout_opened":False,"production_enabled":False,
        "note":"Fixed one-reference causal re-detection: own persistent memory updated each frame, no learned ranking or conditional trajectory replay. Fusion baseline is an independent precomputed causal comparator, not a joint adaptive reference-bank rollout."}
    write_json(folder/"report.json",result)
    return result
