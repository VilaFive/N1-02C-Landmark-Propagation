"""Read-only calibration diagnosis, never a threshold/training input.

Per-case evidence stays in the ignored run; public reports contain aggregates.
Proximity to another semantic ID is evidence of proximity, not proof of a swap.
"""
import json
from collections import Counter
from pathlib import Path

import numpy as np
import torch

from ..vf50_stgr.common import digest, write_json
from ..vf50_stgr_v3.data import load
from ..vf50_stgr_v3.correspondence import load_model, Matcher


def audit(old_root, output):
    old_root, output = Path(old_root), Path(output)
    cases = []
    inputs = {}
    torch.set_num_threads(2)
    training = json.loads((old_root / "training/report.json").read_text())
    model, _ = load_model(old_root / "training/model.pt", "cuda" if torch.cuda.is_available() else "cpu", training["model_sha256"])
    for info, data, pixels in load(old_root, "calibration"):
        matcher = Matcher(model, pixels[0], data["gt"][0])
        replay = {}
        path = old_root / "calibration" / (info["id"] + "-proposals.json")
        inputs[str(path.relative_to(old_root))] = digest(path)
        inputs[info["id"] + "/targets.npz"] = info["targets_sha256"]
        rows = json.loads(path.read_text())
        for row in rows:
            t = row["frame"]
            for candidate in row["accepted"]:
                i = candidate["semantic_id"]
                if not data["eligible"][t, i]:
                    continue
                truth = data["gt"][t, i]
                final_error = float(np.linalg.norm(np.array(candidate["xy"]) - truth))
                if final_error <= 5:
                    continue
                raw_error = float(np.linalg.norm(np.array(candidate["raw"]) - truth))
                distances = np.linalg.norm(data["gt"][t] - candidate["xy"], axis=-1)
                nearest = int(np.nanargmin(distances))
                if t not in replay:
                    replay[t] = matcher.candidates(pixels[t], t)
                options = replay[t][i]
                errors = [float(np.linalg.norm(np.array(c["xy"]) - truth)) for c in options]
                rank = int(np.argmin(errors))
                evidence = candidate["image_evidence"]
                lineage = candidate["lineage"]
                cases.append({"sequence": info["id"], "frame": t, "semantic_id": i,
                    "final_error_px": final_error, "raw_error_px": raw_error,
                    "refinement_delta_error_px": final_error - raw_error,
                    "raw_correct_final_wrong": raw_error <= 5,
                    "nearest_target_id": nearest, "nearest_target_error_px": float(distances[nearest]),
                    "closer_other_semantic": nearest != i,
                    "replayed_top16_best_error_px": errors[rank], "replayed_best_rank": rank,
                    "correct_alternative_available": errors[rank] <= 5,
                    "correct_alternative_image_safe": bool(errors[rank] <= 5 and options[rank]["safe_image"]),
                    "selected_replay_error_delta_px": abs(errors[candidate["rank"]] - final_error),
                    "region": "eye" if 14 <= i < 30 else "lip" if i >= 30 else "brow" if i < 10 else "nose",
                    "image_evidence": evidence, "lineage": lineage,
                    "visibility": int(data["visibility"][t, i]),
                    "geometry_support": candidate["geometry_support"],
                    "source": candidate["source"],
                    "independent_root_reference": lineage["reference_frame"] == 0 and lineage["depth"] == 1,
                    "cause_status": "Raw peak already outside tolerance" if raw_error > 5 else "Subpixel refinement crosses tolerance",
                    "unresolved": ["contour/semantic causality", "pose vs texture causality", "visibility ambiguity"],
                    "not_testable_in_old_calibration": ["wrong driver (no second face)", "counterfactual candidate selection"]})
    counts = Counter(c["region"] for c in cases)
    public = {"wrong_location": len(cases), "regions": dict(counts),
        "semantic_ids": dict(Counter(str(c["semantic_id"]) for c in cases)),
        "raw_correct_final_wrong": sum(c["raw_correct_final_wrong"] for c in cases),
        "raw_already_wrong": sum(not c["raw_correct_final_wrong"] for c in cases),
        "closer_to_other_semantic": sum(c["closer_other_semantic"] for c in cases),
        "correct_top16_alternative": sum(c["correct_alternative_available"] for c in cases),
        "correct_alternative_image_safe": sum(c["correct_alternative_image_safe"] for c in cases),
        "max_replay_error_delta_px": max((c["selected_replay_error_delta_px"] for c in cases), default=0),
        "root_reference_only": all(c["independent_root_reference"] for c in cases),
        "error_range_px": [min(c["final_error_px"] for c in cases), max(c["final_error_px"] for c in cases)] if cases else None,
        "input_hashes": inputs,
        "limits": "No causal label inferred from aggregate metrics; raw/final intervention measured per case. Nearest ID is not a proven semantic swap. No calibration tuning, no old holdout access."}
    write_json(output / "cases.json", cases)
    write_json(output / "summary.json", public)
    return public


if __name__ == "__main__":
    import sys
    print(json.dumps(audit(sys.argv[1], sys.argv[2]), indent=2))
