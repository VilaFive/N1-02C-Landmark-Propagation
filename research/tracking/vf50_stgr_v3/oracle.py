"""Target-only diagnostics. Not importable from the correspondence/session path."""
import csv
import json
import subprocess
import time
from pathlib import Path

import numpy as np

from ..vf50_stgr.common import ROOT, digest, write_json
from ..vf50_stgr.metrics import detailed_scores, aggregate_scores
from .data import HERE, CONFIG, load, reserve


def hit(candidates, target):
    return any(c.get("xy") is not None and np.linalg.norm(np.asarray(c["xy"])-target) <= 5 for c in candidates)


def stage_counts(stages, support):
    """Refinement can lose AND gain hits; report both instead of subtracting totals."""
    support = np.asarray(support, bool)
    out = {"eligible_lost": int(support.sum()), "stages": {}, "transitions": {}}
    previous = None
    for name, mask in stages.items():
        mask = np.asarray(mask, bool) & support
        count = int(mask.sum())
        out["stages"][name] = {"hits": count, "recall": count/int(support.sum()) if support.any() else None}
        if previous is not None:
            old_name, old = previous
            out["transitions"][old_name+"->"+name] = {
                "lost": int((old & ~mask).sum()), "gained": int((mask & ~old).sum())}
        previous = name, mask
    return out


def phase_a(root):
    root = Path(root)
    reserve(root, "development", CONFIG["budgets"]["development_rounds"])
    out = root / "phase-a"
    out.mkdir(exist_ok=False)
    config = json.loads((HERE.parent / "vf50_stgr_v21/protocol.json").read_text())
    started = time.monotonic()
    reports = {}
    for budget in CONFIG["phase_a"]:
        masks = {k: [] for k in ("raw_geometry", "search_refinement", "shortlist", "safe", "final")}
        supports, scores, times = [], [], []
        for info, data, _ in load(root, "dev"):
            if time.monotonic()-started > CONFIG["budgets"]["phase_a_seconds"]:
                raise TimeoutError("Phase A hard time budget")
            request = {"schema": "vf50-stgr-v3-geometry-input", "budget": budget, "config": config,
                "kernel_sha256": digest(HERE.parent / "vf50_stgr_v21/runtime/kernel.mjs"),
                "pixels": str((root / info["id"] / "frames.rgba").resolve()), "pixels_sha256": info["pixels_sha256"],
                "width": info["width"], "height": info["height"], "frames": info["frames"],
                "seed": data["gt"][0].tolist(), "m2": [[p.tolist() if np.isfinite(p).all() else None for p in r] for r in data["m2"]],
                "identity": [info["id"], "synthetic-driver", 1, info["seed_hash"], "synthetic-r1"]}
            prefix = out / (budget["name"]+"-"+info["id"])
            write_json(str(prefix)+"-request.json", request)
            subprocess.run(["node", str(HERE / "geometry.mjs"), str(prefix)+"-request.json", str(prefix)+"-output.json"],
                check=True, cwd=ROOT, timeout=max(1,CONFIG["budgets"]["phase_a_seconds"]-(time.monotonic()-started)))
            result = json.loads(Path(str(prefix)+"-output.json").read_text())
            pred = np.array([[[np.nan,np.nan] if p is None else p for p in r["prediction"]] for r in result["rows"]])
            metric = detailed_scores(pred[1:], {k:v[1:] for k,v in data.items()})
            metric.update(sequence=info["id"], family=info["family"])
            scores.append(metric)
            per_stage = {k: np.zeros(data["eligible"].shape, bool) for k in masks}
            support = data["eligible"] & ~np.isfinite(data["m2"]).all(-1)
            support[0] = False
            for t, row in enumerate(result["rows"]):
                times.append(row["milliseconds"])
                for i in np.flatnonzero(support[t]):
                    target = data["gt"][t,i]
                    per_stage["raw_geometry"][t,i] = hit(row["generated"][i], target)
                    per_stage["search_refinement"][t,i] = hit(row["refined"][i], target)
                    # V2.1 prunes before search; trace is the searched shortlist.
                    per_stage["shortlist"][t,i] = per_stage["search_refinement"][t,i]
                    per_stage["safe"][t,i] = hit(row["safe"][i], target)
                    per_stage["final"][t,i] = bool(np.linalg.norm(pred[t,i]-target) <= 5)
            for k in masks: masks[k].append(per_stage[k].reshape(-1))
            supports.append(support.reshape(-1))
            np.savez_compressed(str(prefix)+"-oracle.npz", **per_stage, support=support)
            print(f"Phase A {budget['name']} {info['id']} TP={metric['tp']} WL={metric['wrong_location']} FA={metric['false_accept']}", flush=True)
        reports[budget["name"]] = {"oracle": stage_counts({k:np.concatenate(v) for k,v in masks.items()}, np.concatenate(supports)),
            "summary": aggregate_scores(scores), "sequences": scores,
            "runtime_ms": {"p50": float(np.median(times)), "p95": float(np.quantile(times,.95))},
            "budget": budget, "note": "Raw and refined are nonnested. V2.1 pre-search shortlist equals searched trace; no independent post-search shortlist."}
    write_json(out / "report.json", {"budgets": reports, "elapsed_seconds": time.monotonic()-started,
        "old_holdout_opened": False, "oracle_inference": False})
    return reports
