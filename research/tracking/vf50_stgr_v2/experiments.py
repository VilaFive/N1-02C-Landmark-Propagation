"""Bounded training/evaluation. Frozen V1 artifacts are read-only comparators."""
from __future__ import annotations

from collections import Counter
import json
from pathlib import Path
import time

import numpy as np

from ..vf50_stgr.common import canonical_hash, digest, write_json, GROUP_NAMES, GROUPS
from ..vf50_stgr.metrics import score, detailed_scores, aggregate_scores, bootstrap_sequences
from .dataset import load, HERE
from .session import RecoveryV2, PROTOCOL, FEATURES


def source_hashes():
    return {p.name:digest(p) for p in sorted(HERE.glob("*.py"))}


def episode_scores(pred,data):
    """Correct recoveries, not just availability; misses remain in duration totals."""
    baseline=np.isfinite(data["m2"]).all(-1)
    correct=np.isfinite(pred).all(-1)&data["eligible"]&(np.linalg.norm(pred-data["gt"],axis=-1)<=5)
    episodes=[]; reloss=0; recovered_episodes=0; recovery_drifts=[]
    for i in range(50):
        starts=np.flatnonzero(~baseline[1:,i]&baseline[:-1,i])+1
        for start in starts:
            ends=np.flatnonzero(baseline[start:,i]); end=start+int(ends[0]) if len(ends) else len(pred)
            eligible_frames=np.flatnonzero(data["eligible"][start:end,i])+start
            hits=eligible_frames[correct[eligible_frames,i]]
            delay=int(hits[0]-start) if len(hits) else None
            if len(hits):
                recovered_episodes+=1
                reloss+=int((~correct[hits[0]+1:end,i]&data["eligible"][hits[0]+1:end,i]).any())
                recovery_drifts.extend(np.linalg.norm(pred[hits,i]-data["gt"][hits,i],axis=-1).tolist())
            episodes.append({"semantic_id":i,"start":int(start),"length":int(end-start),"delay":delay})
    delays=[e["delay"] for e in episodes if e["delay"] is not None]
    reappears=data["eligible"][1:]&~data["eligible"][:-1]&~baseline[1:]
    longest=0
    for i in range(50):
        run=0
        for miss in (data["eligible"][:,i]&~correct[:,i]&~baseline[:,i]):
            run=run+1 if miss else 0; longest=max(longest,run)
    return {"first_loss":len(episodes),"carried_loss":int((~baseline[1:]).sum())-len(episodes),
        "recovered_episodes":recovered_episodes,"re_loss_episodes":reloss,
        "time_to_recovery_mean":float(np.mean(delays)) if delays else None,
        "time_to_recovery_p95":float(np.quantile(delays,.95)) if delays else None,
        "longest_unresolved_eligible_frames":longest,"reappearance_eligible":int(reappears.sum()),
        "reappearance_correct":int((reappears&correct[1:]).sum()),
        "post_recovery_drift_mean":float(np.mean(recovery_drifts)) if recovery_drifts else None,
        "actual_reseed_count":0,"human_reseed_need":"NOT_MEASURED","episodes":episodes}


def collect(root,split,*,model=None,threshold=0.,residual=False,suffix="full",allow_locked=False):
    root=Path(root); out=root/(split+"-"+suffix); out.mkdir(exist_ok=False)
    metrics=[]; latency=[]; atlas=Counter(); table=[]; seen=0; start=time.monotonic(); methods=Counter()
    memory_peak=0
    for info,data,pixels in load(root,split,allow_locked=allow_locked):
        identity=(info["id"],"synthetic-driver",1,info["seed_hash"],"synthetic-r1")
        session=RecoveryV2(pixels[0,:,:,0]/255.,data["gt"][0],identity,seed_visibility=data["visibility"][0],
                           model=model,threshold=threshold,residual=residual)
        prediction=[]; sequence_table=[]; times=[]; shadow=0
        for t in range(info["frames"]):
            if time.monotonic()-start>PROTOCOL["budgets"]["pipeline_seconds"]:
                raise TimeoutError("Pipeline budget exhausted; no partial metric claimed")
            result=session.step(pixels[t,:,:,0]/255.,data["m2"][t],identity,t,collect=True)
            pred=result["prediction"]; prediction.append(pred); times.append(result["milliseconds"])
            atlas.update(result["rejections"]); methods.update(c.method for c in result["proposals"].values())
            shadow+=len(result.get("shadow_m2",[]))
            for row in result["rows"]:
                i=row["semantic_id"]; target=data["gt"][t,i]
                error=float(np.linalg.norm(row["xy"]-target)) if np.isfinite(target).all() else 1e6
                sequence_table.append({**row,"frame":t,"sequence":seen,"positive":bool(data["eligible"][t,i] and error<=5),
                    "eligible":bool(data["eligible"][t,i]),"error":error,"delta":np.nan_to_num(target-row["xy"]),
                    "visibility":int(data["visibility"][t,i])})
            memory_peak=max(memory_peak,sum(r.gray.nbytes+r.xy.nbytes for r in session.memory.references))
        prediction=np.array(prediction)
        if not np.array_equal(prediction[np.isfinite(data["m2"]).all(-1)],data["m2"][np.isfinite(data["m2"]).all(-1)]):
            raise AssertionError("M2 changed")
        metric=detailed_scores(prediction[1:],{k:v[1:] for k,v in data.items()})
        metric.update(sequence=info["id"],family=info["family"],episodes=episode_scores(prediction,data),shadow_m2_alerts=shadow)
        metrics.append(metric); latency.extend(times[1:]); table.extend(sequence_table)
        np.savez_compressed(out/(info["id"]+".npz"),prediction=prediction,ms=times)
        write_json(out/(info["id"]+"-summary.json"),metric)
        print(f"{split}/{info['id']} TP={metric['tp']}/{metric['lost_eligible']} wrong={metric['wrong_location']} FA={metric['false_accept']} p50={np.median(times):.1f}ms elapsed={time.monotonic()-start:.1f}s",flush=True)
        seen+=1
    np.savez_compressed(out/"candidates.npz",x=np.array([r["features"] for r in table]),
        positive=np.array([r["positive"] for r in table]),delta=np.array([r["delta"] for r in table]),
        eligible=np.array([r["eligible"] for r in table]),visibility=np.array([r["visibility"] for r in table]),
        xy=np.array([r["xy"] for r in table]),safe=np.array([r["safe"] for r in table]),quality=np.array([r["quality"] for r in table]),
        frame=np.array([r["frame"] for r in table]),semantic_id=np.array([r["semantic_id"] for r in table]),
        sequence=np.array([r["sequence"] for r in table]),method=np.array([r["method"] for r in table]))
    n=sum(atlas.values())
    report={"summary":aggregate_scores(metrics),"per_sequence":metrics,"sequence_bootstrap":bootstrap_sequences(metrics),
        "latency_recovery_ms":{"p50":float(np.median(latency)),"p95":float(np.quantile(latency,.95))},
        "pipeline_note":"recovery geometry/search/features/QC/state; M2 measured separately; no image decode",
        "elapsed_seconds":time.monotonic()-start,"peak_reference_bytes":memory_peak,
        "failure_atlas":{"unit":"gate events, nonexclusive; includes all rejected candidates, not just eligible slots",
            "counts":dict(atlas),"rates":{k:v/n for k,v in atlas.items()}},"accepted_methods":dict(methods),
        "source_hashes":source_hashes(),"features":list(FEATURES),"config_hash":canonical_hash(PROTOCOL),
        "status":"MEASURED_INTERNAL_SYNTHETIC_RESEARCH_ONLY","independently_verified":False,"production_approved":False}
    write_json(out/"report.json",report)
    return report


def replay(root,split,table,*,scores=None,threshold=0.,methods=None):
    """Conditional candidate ablation: shared causal bank/temporal path; labeled as such."""
    rows=[]; details=[]
    for index,(info,data,_) in enumerate(load(root,split)):
        pred=data["m2"].copy()
        selected=np.flatnonzero((table["sequence"]==index)&table["safe"])
        if scores is not None:
            selected=selected[scores[selected]>=threshold] if threshold<1 else selected[:0]
        if methods is not None:
            selected=selected[np.isin(table["method"][selected],methods)]
        groups={}
        for j in selected:
            groups.setdefault((int(table["frame"][j]),int(table["semantic_id"][j])),[]).append(j)
        for (t,i),js in groups.items():
            js.sort(key=lambda j:table["quality"][j],reverse=True)
            best=js[0]
            if any(np.linalg.norm(table["xy"][j]-table["xy"][best])>4 and abs(table["quality"][j]-table["quality"][best])<.08 for j in js[1:]):
                continue
            pred[t,i]=table["xy"][best]
        metric=detailed_scores(pred[1:],{k:v[1:] for k,v in data.items()})
        metric["sequence"]=info["id"]; rows.append(metric); details.append((info,data,pred))
    return {"summary":aggregate_scores(rows),"per_sequence":rows,"bootstrap":bootstrap_sequences(rows),
            "protocol":"conditional trace replay; shared full-cascade causal references and temporal hypotheses"},details


def baselines(root,split):
    results={}
    for method in ("m0","m1","m2"):
        rows=[]
        for info,data,_ in load(root,split):
            metric=detailed_scores(data[method][1:],{k:v[1:] for k,v in data.items()}); metric["sequence"]=info["id"]; rows.append(metric)
        results[method]={"summary":aggregate_scores(rows),"per_sequence":rows}
    return results
