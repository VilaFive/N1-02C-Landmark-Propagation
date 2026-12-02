"""PROTOTYPE evaluator v2 for TV5 (stdlib only). Fixes the aggregation problems of backend/app/benchmark.py (C4).

Definitions (fixed BEFORE scoring; every number reports its denominator):
  E_f   gold-eligible IDs on a scored frame-face: gold visibility visible|occluded with coordinates.
  O_f   gold Outside IDs (excluded from E_f; a prediction with coordinates there is a state error).
  V_f   IDs in E_f for which the method predicts coordinates.
  d_f   normalizer from GOLD only: distance between eye-corner centres ((14+18)/2, (22+26)/2);
        requires 14,18,22,26 in E_f. Otherwise the frame has no primary normalizer: it is counted in
        `frames_without_interocular` and scored only in the separately reported bbox variant
        (d = sqrt(w*h) of the gold E_f bounding box). The two are never mixed in one number.
  coverage            = sum|V_f| / sum|E_f|                       (lost points lower coverage, never error 0)
  nme_valid_micro     = sum_{f,i in V_f} e_i/d_f / sum|V_f|        (accuracy where a prediction exists)
  nme_frame_mean      = mean_f NME_f over frames with |V_f|>0      (frames with |V_f|=0 counted, not dropped)
  success@BP1         = #{i in E_f : e_i <= 5px if visible, 20px if occluded} / sum|E_f|
                        primary combined number: dropping hard points cannot raise it.
  common support      = NME on IDs valid for EVERY compared method (same points, fair ablation).
Scored frames = gold frame-faces minus seed frames. Prediction frames without gold are ignored and counted.
A gold frame-face with no prediction object is scored with V_f = {} (coverage 0), not excluded.
"""
from __future__ import annotations

import argparse
import json
import math
from collections import defaultdict

TOL = {"visible": 5.0, "occluded": 20.0}


def _pt(p):
    return None if p.get("x") is None or p.get("y") is None else (float(p["x"]), float(p["y"]))


def key(o):
    return (o["sequence_id"], int(o["frame_index"]), o["object_id"])


def interocular(gold_pts, eligible):
    if not all(i in eligible for i in (14, 18, 22, 26)):
        return None
    g = {i: _pt(gold_pts[i]) for i in (14, 18, 22, 26)}
    lx, ly = (g[14][0] + g[18][0]) / 2, (g[14][1] + g[18][1]) / 2
    rx, ry = (g[22][0] + g[26][0]) / 2, (g[22][1] + g[26][1]) / 2
    d = math.hypot(lx - rx, ly - ry)
    return d if d > 0 else None


def bbox_norm(gold_pts, eligible):
    xs = [_pt(gold_pts[i])[0] for i in eligible]
    ys = [_pt(gold_pts[i])[1] for i in eligible]
    if len(xs) < 2:
        return None
    d = math.sqrt(max(xs) - min(xs)) * math.sqrt(max(ys) - min(ys))
    return d if d > 0 else None


def score_frame(gold, pred):
    gp = gold["points"]
    if len(gp) != 50:
        raise ValueError(f"gold {key(gold)} must have 50 ordered points")
    E = [i for i, p in enumerate(gp) if p.get("visibility") in ("visible", "occluded") and _pt(p)]
    O = [i for i, p in enumerate(gp) if p.get("visibility") == "outside"]
    pp = pred["points"] if pred else [{"x": None, "y": None}] * 50
    if pred and (len(pp) != 50 or (pred["width"], pred["height"]) != (gold["width"], gold["height"])):
        raise ValueError(f"prediction {key(pred)} has wrong point count or image size")
    errs = {i: math.dist(_pt(pp[i]), _pt(gp[i])) for i in E if _pt(pp[i])}
    within = sum(1 for i in E if i in errs and errs[i] <= TOL[gp[i]["visibility"]])
    return {"E": E, "errs": errs, "within": within, "state_err_pred_on_outside": sum(1 for i in O if _pt(pp[i])),
            "d_io": interocular(gp, E), "d_bbox": bbox_norm(gp, E), "has_object": pred is not None}


def evaluate(gold_objs, preds_by_method, seed_frames):
    gold = {key(g): g for g in gold_objs}
    if len(gold) != len(gold_objs):
        raise ValueError("duplicate gold identity")
    seeds = {(s, int(f)) for s, f in seed_frames}
    excluded_seed = sorted(k for k in gold if (k[0], k[1]) in seeds)
    scored = sorted(k for k in gold if (k[0], k[1]) not in seeds)
    if not scored:
        raise ValueError("no scored gold frames")
    per = {}
    for m, objs in preds_by_method.items():
        idx = {}
        for o in objs:
            if key(o) in idx:
                raise ValueError(f"duplicate prediction identity {key(o)} in {m}")
            idx[key(o)] = o
        per[m] = {k: score_frame(gold[k], idx.get(k)) for k in scored}
        per[m]["_unscored"] = len([k for k in idx if k not in gold or k in excluded_seed])
    methods = list(preds_by_method)
    common = {k: set.intersection(*[set(per[m][k]["errs"]) for m in methods]) for k in scored}
    out = {"scored_frame_faces": len(scored), "excluded_seed_frames": [list(k) for k in excluded_seed], "methods": {}}
    for m in methods:
        rows = [per[m][k] for k in scored]
        E = sum(len(r["E"]) for r in rows)
        V = sum(len(r["errs"]) for r in rows)
        io = [(r, k) for r, k in zip(rows, scored) if r["d_io"]]
        nme_io = [e / r["d_io"] for r, _ in io for e in r["errs"].values()]
        frame_nme = [sum(r["errs"].values()) / len(r["errs"]) / r["d_io"] for r, _ in io if r["errs"]]
        bb = [e / r["d_bbox"] for r in rows if r["d_bbox"] for e in r["errs"].values()]
        cs = [per[m][k]["errs"][i] / per[m][k]["d_io"] for k in scored if per[m][k]["d_io"] for i in common[k]]
        by_offset = defaultdict(lambda: {"E": 0, "V": 0, "within": 0, "nme_terms": []})
        for k, r in zip(scored, rows):
            seed_f = min((f for s, f in seeds if s == k[0] and f <= k[1]), default=None)
            b = by_offset[k[1] - seed_f if seed_f is not None else "no-seed"]
            b["E"] += len(r["E"]); b["V"] += len(r["errs"]); b["within"] += r["within"]
            if r["d_io"]:
                b["nme_terms"] += [e / r["d_io"] for e in r["errs"].values()]
        out["methods"][m] = {
            "E": E, "V": V, "coverage": V / E if E else None,
            "nme_valid_micro": sum(nme_io) / len(nme_io) if nme_io else None,
            "nme_frame_mean": sum(frame_nme) / len(frame_nme) if frame_nme else None,
            "frames_with_no_valid_point": sum(1 for r, _ in io if not r["errs"]),
            "frames_without_interocular": sum(1 for r in rows if not r["d_io"]),
            "nme_bbox_variant": sum(bb) / len(bb) if bb else None,
            "success_at_bp1_tol": sum(r["within"] for r in rows) / E if E else None,
            "common_support_points": sum(len(common[k]) for k in scored),
            "nme_common_support": sum(cs) / len(cs) if cs else None,
            "missing_prediction_objects": sum(1 for r in rows if not r["has_object"]),
            "state_err_pred_on_gold_outside": sum(r["state_err_pred_on_outside"] for r in rows),
            "unscored_prediction_objects": per[m]["_unscored"],
            "by_offset": {str(o): {"E": b["E"], "coverage": b["V"] / b["E"] if b["E"] else None,
                                   "success_at_bp1_tol": b["within"] / b["E"] if b["E"] else None,
                                   "nme_valid": sum(b["nme_terms"]) / len(b["nme_terms"]) if b["nme_terms"] else None}
                          for o, b in sorted(by_offset.items(), key=lambda kv: str(kv[0]).zfill(6))},
        }
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--gold", required=True)
    ap.add_argument("--pred", action="append", required=True, help="METHOD=path.json (strict normalized array)")
    ap.add_argument("--seed-frame", action="append", default=[], help="SEQ:ORIGINAL_FRAME (excluded from scoring)")
    ap.add_argument("--output")
    a = ap.parse_args()
    gold = json.load(open(a.gold, encoding="utf-8-sig"))
    preds = {m: json.load(open(p, encoding="utf-8-sig")) for m, p in (x.split("=", 1) for x in a.pred)}
    res = evaluate(gold, preds, [s.rsplit(":", 1) for s in a.seed_frame])
    text = json.dumps(res, indent=1)
    if a.output:
        with open(a.output, "x", encoding="utf-8") as f:
            f.write(text)
    print(text)


if __name__ == "__main__":
    main()
