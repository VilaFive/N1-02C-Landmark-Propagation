"""Exact old source on NEW dev. Oracle/targets are evaluator-only, never session input."""
import csv
import importlib.util
import json
from pathlib import Path
import sys
import shutil
import time
from collections import Counter
import numpy as np

from ..vf50_stgr.common import ROOT, digest, write_json, canonical_hash
from ..vf50_stgr.metrics import detailed_scores, aggregate_scores, bootstrap_sequences
from ..vf50_stgr_v2.experiments import episode_scores
from .data import load


def frozen_v200(root):
    original_folder=ROOT/".local/vf50-stgr-v2-r1/frozen-source"
    record=json.loads((ROOT/".local/vf50-stgr-v2-r1/freeze.json").read_text())
    if not all(digest(original_folder/name)==value for name,value in record["source_hashes"].items()):
        raise ValueError("Frozen 2.0.0 source changed")
    protocol=ROOT/"research/tracking/vf50_stgr_v2/protocol.json"
    if canonical_hash(json.loads(protocol.read_text()))!=record['protocol_hash']:raise ValueError('Frozen config mismatch')
    folder=Path(root)/'phase1-source200';folder.mkdir(exist_ok=False)
    for name in record['source_hashes']:shutil.copy2(original_folder/name,folder/name)
    shutil.copy2(protocol,folder/'protocol.json')
    name="research.tracking.vf50_stgr_v200_snapshot"
    spec=importlib.util.spec_from_file_location(name,folder/"__init__.py",submodule_search_locations=[str(folder)])
    module=importlib.util.module_from_spec(spec);sys.modules[name]=module;spec.loader.exec_module(module)
    return __import__(name+".session",fromlist=["RecoveryV2"])


def run(root):
    from ..vf50_stgr_v2 import session as current
    root=Path(root);out=root/"phase1";out.mkdir(exist_ok=False)
    reports={}
    for version,module in (("2.0.0",frozen_v200(root)),("2.0.1",current)):
        folder=out/version;folder.mkdir();scores=[];counts=Counter();all_times=[];oracle_total=0;denominator=0
        with open(folder/"slot-atlas.csv","x",encoding="utf-8",newline="") as file:
            writer=csv.DictWriter(file,fieldnames=["sequence","frame","semantic_id","eligible","m2_lost","oracle_raw","oracle_refined","accepted","correct","reason"]);writer.writeheader()
            for info,data,pixels in load(root,"dev"):
                key=(info["id"],"synthetic-driver",1,info["seed_hash"],"synthetic-r1")
                session=module.RecoveryV2(pixels[0,:,:,0]/255.,data["gt"][0],key,seed_visibility=data["visibility"][0])
                original=module.candidates;raw={};pred=[];times=[]
                def capture(anchor,observed,semantic_id,*args,**kwargs):
                    result=original(anchor,observed,semantic_id,*args,**kwargs)
                    raw.setdefault(semantic_id,[]).extend(c.xy.copy() for c in result)
                    return result
                module.candidates=capture
                try:
                    for t in range(info["frames"]):
                        raw.clear();temporal=session.temporal.predict()
                        for i in range(50):
                            if np.isfinite(temporal[i]).all(): raw[i]=[temporal[i].copy()]
                        result=session.step(pixels[t,:,:,0]/255.,data["m2"][t],key,t,collect=True)
                        pred.append(result["prediction"]);times.append(result["milliseconds"])
                        by_id={}
                        for row in result["rows"]:by_id.setdefault(row["semantic_id"],[]).append(row)
                        # Independent scorer sees targets only after inference returned.
                        for i in range(50):
                            if t==0 or np.isfinite(data["m2"][t,i]).all():continue
                            target=data["gt"][t,i];eligible=bool(data["eligible"][t,i])
                            rows=by_id.get(i,[])
                            raw_good=eligible and any(np.linalg.norm(p-target)<=5 for p in raw.get(i,[]))
                            refined_good=eligible and any(np.linalg.norm(r["xy"]-target)<=5 for r in rows)
                            accepted=i in result["proposals"];correct=eligible and accepted and np.linalg.norm(result["prediction"][i]-target)<=5
                            if not eligible:reason="negative_accept" if accepted else "negative_reject"
                            elif correct:reason="correct_recovery"
                            elif accepted:reason="ranking_wrong" if refined_good else "wrong_proposal"
                            elif refined_good:
                                correct_rows=[r for r in rows if np.linalg.norm(r["xy"]-target)<=5]
                                if any(r["safe"] for r in correct_rows):reason="correct_candidate_conflict_or_selection_rejection"
                                elif all(r["features"][3]*10>8 for r in correct_rows):reason="correct_candidate_uncertainty_rejection"
                                else:reason="correct_candidate_image_or_geometry_rejection"
                            elif raw_good:reason="correct_raw_candidate_lost_in_image_search"
                            else:reason="candidate_generation_miss" if raw.get(i) or rows else "no_candidate"
                            counts[reason]+=1
                            if eligible:oracle_total+=int(raw_good or refined_good);denominator+=1
                            writer.writerow(dict(sequence=info["id"],frame=t,semantic_id=i,eligible=eligible,m2_lost=True,
                                oracle_raw=bool(raw_good),oracle_refined=bool(refined_good),accepted=accepted,correct=bool(correct),reason=reason))
                finally:module.candidates=original
                prediction=np.array(pred);metric=detailed_scores(prediction[1:],{k:v[1:] for k,v in data.items()})
                metric.update(sequence=info["id"],family=info["family"],episodes=episode_scores(prediction,data))
                scores.append(metric);all_times.extend(times[1:]);np.savez_compressed(folder/(info["id"]+".npz"),prediction=prediction)
                print(f"phase1 {version} {info['id']} TP={metric['tp']}/{metric['lost_eligible']} WL={metric['wrong_location']} FA={metric['false_accept']} p50={np.median(times):.1f}ms",flush=True)
        report={"summary":aggregate_scores(scores),"sequences":scores,"sequence_ci":bootstrap_sequences(scores),
            "slot_atlas":dict(counts),"oracle_candidate_recall":oracle_total/denominator if denominator else None,
            "oracle_support":denominator,"oracle_note":"Raw geometry/temporal and image-refined proposals; global raw is represented only after refinement. Descriptive evaluator only.",
            "runtime_ms":{"p50":float(np.median(all_times)),"p95":float(np.quantile(all_times,.95))},"old_holdout_opened":False}
        write_json(folder/"report.json",report);reports[version]=report
    write_json(out/"comparison.json",reports)
    return reports
