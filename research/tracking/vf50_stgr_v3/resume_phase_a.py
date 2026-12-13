"""Continue an interrupted development slot without consuming a second round.

Completed immutable outputs are validated and reused. Requests must byte-for-byte
match the same registered budget; partial/corrupt outputs fail closed, not replaced.
"""
import json
import subprocess
import time
from pathlib import Path

import numpy as np

from ..vf50_stgr.common import ROOT, digest, canonical_hash, write_json
from ..vf50_stgr.metrics import detailed_scores, aggregate_scores
from .data import HERE, CONFIG, load, registered
from .oracle import hit, stage_counts


def resume(root):
    root=Path(root)
    registered(root)
    ledger=root/"ledger/development-0.json"
    if not ledger.is_file() or json.loads(ledger.read_text())["config_hash"]!=canonical_hash(CONFIG):
        raise PermissionError("No interrupted registered round to continue")
    out=root/"phase-a"
    if not out.is_dir() or (out/"report.json").exists():
        raise PermissionError("Only unfinished Phase A can be continued")
    # Resume is itself immutable and exclusive. It cannot silently restart a run.
    write_json(out/"continuation.json",{"development_slot_sha256":digest(ledger),
        "controller_sha256":digest(__file__),"reason":"Execution session interrupted before Phase A completion; same inputs and budget, no new development round"})
    config=json.loads((HERE.parent/"vf50_stgr_v21/protocol.json").read_text())
    started=time.monotonic();reports={};reused=[]
    for budget in CONFIG["phase_a"]:
        masks={k:[] for k in ("raw_geometry","search_refinement","shortlist","safe","final")}
        supports=[];scores=[];times=[]
        for info,data,_ in load(root,"dev"):
            request={"schema":"vf50-stgr-v3-geometry-input","budget":budget,"config":config,
                "kernel_sha256":digest(HERE.parent/"vf50_stgr_v21/runtime/kernel.mjs"),
                "pixels":str((root/info["id"]/"frames.rgba").resolve()),"pixels_sha256":info["pixels_sha256"],
                "width":info["width"],"height":info["height"],"frames":info["frames"],
                "seed":data["gt"][0].tolist(),"m2":[[p.tolist() if np.isfinite(p).all() else None for p in r] for r in data["m2"]],
                "identity":[info["id"],"synthetic-driver",1,info["seed_hash"],"synthetic-r1"]}
            prefix=out/(budget["name"]+"-"+info["id"])
            request_path=Path(str(prefix)+"-request.json");output=Path(str(prefix)+"-output.json")
            if request_path.exists():
                if json.loads(request_path.read_text())!=request:raise ValueError("Resume request changed")
            else:write_json(request_path,request)
            if output.exists():reused.append({"path":output.name,"sha256":digest(output)})
            else:
                # Sum already completed per-frame measured times against the SAME
                # round budget. Interrupted, unpublished compute is recorded as unknown.
                elapsed=sum(r["runtime_total_ms"] for r in reports.values())/1000+sum(times)/1000
                remaining=CONFIG["budgets"]["phase_a_seconds"]-elapsed
                if remaining<=0:raise TimeoutError("Original Phase A budget exhausted")
                subprocess.run(["node",str(HERE/"geometry.mjs"),str(request_path),str(output)],cwd=ROOT,check=True,timeout=remaining)
            result=json.loads(output.read_text())
            if result["budget"]!=budget or result["kernel_sha256"]!=request["kernel_sha256"] or len(result["rows"])!=info["frames"]:
                raise ValueError("Resume output provenance mismatch")
            pred=np.array([[[np.nan,np.nan] if p is None else p for p in r["prediction"]] for r in result["rows"]])
            metric=detailed_scores(pred[1:],{k:v[1:] for k,v in data.items()})
            metric.update(sequence=info["id"],family=info["family"]);scores.append(metric)
            per_stage={k:np.zeros(data["eligible"].shape,bool) for k in masks}
            support=data["eligible"]&~np.isfinite(data["m2"]).all(-1);support[0]=False
            for t,row in enumerate(result["rows"]):
                times.append(row["milliseconds"])
                for i in np.flatnonzero(support[t]):
                    target=data["gt"][t,i]
                    per_stage["raw_geometry"][t,i]=hit(row["generated"][i],target)
                    per_stage["search_refinement"][t,i]=hit(row["refined"][i],target)
                    per_stage["shortlist"][t,i]=per_stage["search_refinement"][t,i]
                    per_stage["safe"][t,i]=hit(row["safe"][i],target)
                    per_stage["final"][t,i]=bool(np.linalg.norm(pred[t,i]-target)<=5)
            for k in masks:masks[k].append(per_stage[k].reshape(-1))
            supports.append(support.reshape(-1))
            npz=Path(str(prefix)+"-oracle.npz")
            if npz.exists():
                with np.load(npz,allow_pickle=False) as a:
                    for key,v in {**per_stage,"support":support}.items():np.testing.assert_array_equal(a[key],v)
            else:np.savez_compressed(npz,**per_stage,support=support)
            print(f"Phase A continue {budget['name']} {info['id']} TP={metric['tp']} WL={metric['wrong_location']} FA={metric['false_accept']}",flush=True)
        reports[budget["name"]]={"oracle":stage_counts({k:np.concatenate(v) for k,v in masks.items()},np.concatenate(supports)),
            "summary":aggregate_scores(scores),"sequences":scores,"runtime_total_ms":sum(times),
            "runtime_ms":{"p50":float(np.median(times)),"p95":float(np.quantile(times,.95))},"budget":budget,
            "note":"Nonnested raw/refined. V2.1 shortlist is before search; shortlist/search trace identical. All stages are post-inference scorer diagnostics."}
    report={"budgets":reports,"continuation_seconds":time.monotonic()-started,"reused_outputs":reused,
        "interrupted_unpublished_compute_seconds":None,"old_holdout_opened":False,"oracle_inference":False}
    write_json(out/"report.json",report)
    return report


if __name__=="__main__":
    import sys
    resume(sys.argv[1])
