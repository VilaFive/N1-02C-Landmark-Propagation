"""Targets are scored only AFTER causal inference; no thresholds are searched."""
import json
import time
from pathlib import Path

import numpy as np
import torch

from ..vf50_stgr.common import digest, write_json
from ..vf50_stgr.metrics import aggregate_scores, detailed_scores
from ..vf50_stgr_v3.correspondence import load_model
from ..vf50_stgr_v3.episode_audit import audit as episode_audit
from ..vf50_stgr_v3.session import ImageSession
from .data import CONFIG, load, reserve
from .session import ResearchSession
from .training import load_fusion

METHODS = ("CNN_V3", "CNN_only", "CNN_hard_negative", "CNN_Geometry", "CNN_Geometry_GNN", "CNN_Geometry_GRU", "Full")


def identity_score(pred, data):
    valid = np.isfinite(pred).all(-1)
    lost = ~np.isfinite(data["m2"]).all(-1)
    other_present = np.isfinite(data["other"]).all(-1)
    driver_error = np.linalg.norm(pred - data["gt"], axis=-1)
    other_error = np.linalg.norm(pred - data["other"], axis=-1)
    ambiguous = other_present & data["eligible"] & (np.linalg.norm(data["gt"] - data["other"], axis=-1) <= 10)
    accepted = valid & lost & other_present
    wrong = accepted & ~ambiguous & (other_error <= 5) & (~data["eligible"] | (driver_error > 5))
    return {"distractor_present_lost_slots": int((other_present & lost).sum()),
        "accepted_during_distractor": int(accepted.sum()), "ambiguous_overlap_accepted": int((accepted & ambiguous).sum()),
        "unambiguous_accepted": int((accepted & ~ambiguous).sum()), "wrong_driver_acceptance": int(wrong.sum()),
        "definition": "prediction within 5px of other same-ID target, outside 5px of driver/driver absent; overlap <=10px reported ambiguous separately"}


def retention(pred, data):
    good = data["eligible"] & (np.linalg.norm(pred - data["gt"], axis=-1) <= 5)
    lost = ~np.isfinite(data["m2"]).all(-1)
    result = {}
    for lag in (10, 50, 100, 300):
        eligible = data["eligible"][lag:] & lost[lag:] & good[:-lag] & lost[:-lag]
        result[str(lag)] = {"eligible_pairs": int(eligible.sum()), "correct_at_lag": int((eligible & good[lag:]).sum()),
            "wrong_at_lag": int((eligible & np.isfinite(pred[lag:]).all(-1) & ~good[lag:]).sum()),
            "missing_at_lag": int((eligible & ~np.isfinite(pred[lag:]).all(-1)).sum())}
    return result


def quality_gate(summary, identities):
    gate = CONFIG["calibration_gate"]
    families = {r["family"] for r in identities if r["distractor_present_lost_slots"] > 0}
    return bool((summary["recovery_precision"] or 0) >= gate["dev_precision_min"]
        and (summary["recovery_recall"] or 0) >= gate["dev_recall_min"]
        and summary["false_accept"] == 0 and sum(r["wrong_driver_acceptance"] for r in identities) == 0
        and len(families) == gate["identity_family_coverage_required"])


def benchmark(root, base, split="dev", selected=None):
    root, base = Path(root), Path(base)
    reserve(root, "development" if split == "dev" else "calibration")
    folder = root / ("benchmark" if split == "dev" else "calibration")
    folder.mkdir(exist_ok=False)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    torch.set_num_threads(2)
    original = json.loads((base / "training/report.json").read_text())
    cnn, _ = load_model(base / "training/model.pt", device, original["model_sha256"])
    warm_report = json.loads((root / "cnn-training/report.json").read_text())
    warm, _ = load_model(root / "cnn-training/model.pt", device, warm_report["model_sha256"])
    methods = METHODS if split == "dev" else (selected,)
    fusion = {m: load_fusion(root, name, device) for m, name in zip(METHODS[4:], ("GNN", "GRU", "GNN_GRU")) if m in methods}
    metrics, identities, details, timing = ({m: [] for m in methods} for _ in range(4))
    common = {m: {"slots": 0, "baseline_error_sum": 0., "candidate_error_sum": 0.} for m in methods}
    stage = {m: {"eligible_lost": 0, "raw_oracle": 0, "top4_oracle": 0, "refined_oracle": 0,
        "geometry_corrected": 0, "shadow_flags": 0, "shadow_correct_flags": 0, "m2_wrong": 0,
        "m2_valid_eligible": 0, "identity_ambiguous_frames": 0} for m in methods}
    started = time.monotonic()
    for info, data, pixels in load(root, split):
        baseline = None
        for method in methods:
            model = warm if method == "CNN_hard_negative" else cnn
            identity = (info["id"], "driver", 1, info["seed_hash"], "synthetic-r1")
            session = ImageSession(model, pixels[0], data["gt"][0], identity) if method == "CNN_V3" else ResearchSession(
                model, pixels[0], data["gt"][0], identity, mode="cnn" if method in ("CNN_only", "CNN_hard_negative") else "geometry", fusion=fusion.get(method))
            prediction = [data["m2"][0].copy()]
            proposals = []
            for t in range(1, info["frames"]):
                if time.monotonic() - started > CONFIG["budgets"]["benchmark_seconds"]:
                    raise TimeoutError("Benchmark hard time budget")
                if device == "cuda":
                    torch.cuda.synchronize()
                clock = time.perf_counter()
                out = session.step(pixels[t], data["m2"][t], identity, t)
                if device == "cuda":
                    torch.cuda.synchronize()
                timing[method].append((time.perf_counter() - clock) * 1000)
                prediction.append(out["prediction"].copy())
                proposals.append({"frame": t, "accepted": out["accepted"], "shadow": out["shadow"]})
                support = data["eligible"][t] & ~np.isfinite(data["m2"][t]).all(-1)
                stage[method]["eligible_lost"] += int(support.sum())
                for i in np.flatnonzero(support):
                    candidates = out["candidates"][i]
                    raw = np.linalg.norm(np.array([c["raw"] for c in candidates]) - data["gt"][t, i], axis=-1) <= 5
                    refined = np.linalg.norm(np.array([c["xy"] for c in candidates]) - data["gt"][t, i], axis=-1) <= 5
                    stage[method]["raw_oracle"] += int(raw.any())
                    stage[method]["top4_oracle"] += int(refined[:4].any())
                    stage[method]["refined_oracle"] += int(refined.any())
                stage[method]["geometry_corrected"] += out.get("geometry_corrected", 0)
                stage[method]["identity_ambiguous_frames"] += int(out.get("ambiguous_driver", False))
                mv = np.isfinite(data["m2"][t]).all(-1) & data["eligible"][t]
                wrong = mv & (np.linalg.norm(data["m2"][t] - data["gt"][t], axis=-1) > 5)
                stage[method]["m2_wrong"] += int(wrong.sum())
                stage[method]["m2_valid_eligible"] += int(mv.sum())
                for flag in out["shadow"]:
                    stage[method]["shadow_flags"] += 1
                    stage[method]["shadow_correct_flags"] += int(wrong[flag["semantic_id"]])
            pred = np.array(prediction)
            mv = np.isfinite(data["m2"]).all(-1)
            np.testing.assert_array_equal(pred[mv], data["m2"][mv])
            if method == "CNN_V3":
                baseline = pred.copy()
            if baseline is not None:
                mask = data["eligible"] & ~mv & np.isfinite(baseline).all(-1) & np.isfinite(pred).all(-1)
                common[method]["slots"] += int(mask.sum())
                common[method]["baseline_error_sum"] += float(np.linalg.norm(baseline - data["gt"], axis=-1)[mask].sum())
                common[method]["candidate_error_sum"] += float(np.linalg.norm(pred - data["gt"], axis=-1)[mask].sum())
            metric = detailed_scores(pred[1:], {k: v[1:] for k, v in data.items() if k != "other"})
            metric.update(sequence=info["id"], family=info["family"])
            metrics[method].append(metric)
            if info["identity_case"]:
                identities[method].append({**identity_score(pred[1:], {k: v[1:] for k, v in data.items()}), "family": info["family"]})
            details[method].append({"sequence": info["id"], "episodes": episode_audit(pred, data),
                "retention": retention(pred, data)})
            np.savez_compressed(folder / (method + "-" + info["id"] + ".npz"), prediction=pred)
            write_json(folder / (method + "-" + info["id"] + "-proposals.json"), proposals)
            print(f"{method} {info['family']} TP={metric['tp']} WL={metric['wrong_location']} FA={metric['false_accept']}", flush=True)
    summaries = {m: aggregate_scores(rows) for m, rows in metrics.items()}
    chosen = selected or "CNN_V3"
    improvements = {}
    if split == "dev":
        b = summaries["CNN_V3"]
        best = b["tp"] - 25 * (b["wrong_location"] + b["false_accept"])
        for m in methods[1:]:
            s, c = summaries[m], common[m]
            better = bool(c["slots"] > 0 and c["candidate_error_sum"] <= c["baseline_error_sum"] and
                (s["recovery_precision"] or 0) >= (b["recovery_precision"] or 0) and
                (s["recovery_recall"] or 0) >= (b["recovery_recall"] or 0))
            utility = s["tp"] - 25 * (s["wrong_location"] + s["false_accept"])
            improvements[m] = {"same_support_and_precision_recall_noninferior": better, "utility": utility}
            if better and utility > best:
                chosen, best = m, utility
    gate = quality_gate(summaries[chosen], identities[chosen])
    result = {"status": "NO_GO", "selected": chosen, "quality_identity_gate": gate,
        "summaries": summaries, "identity": identities, "same_support": common,
        "selection_checks": improvements, "stages_and_qc": stage, "sequences": metrics, "long_term": details,
        "runtime": {m: {"device": device, "frames": len(v), "p50_ms": float(np.median(v)),
            "p95_ms": float(np.quantile(v, .95)), "scope": "CNN + geometry where enabled + fusion + shadow QC + persistent memory; excludes M2/decode"} for m, v in timing.items()},
        "elapsed_seconds": time.monotonic() - started, "baseline_model_sha256": original["model_sha256"],
        "candidate_model_sha256": warm_report["model_sha256"], "m2_preservation": "exact array equality per method/sequence",
        "learned_residual_enabled": False, "independent_annotation_qc": "NOT_AVAILABLE",
        "holdout_generated": False, "production_enabled": False}
    write_json(folder / "report.json", result)
    return result


def calibrate_if_qualified(root, base):
    from .data import generate, registered
    root = Path(root)
    registered(root)
    dev = json.loads((root / "benchmark/report.json").read_text())
    if not dev["quality_identity_gate"]:
        write_json(root / "calibration-blocked.json", {"reason": "Fresh dev quality/identity gate failed", "dev_report_sha256": digest(root / "benchmark/report.json"), "calibration_generated": False, "holdout_generated": False})
        return
    write_json(root / "calibration-freeze.json", {"selected": dev["selected"], "dev_report_sha256": digest(root / "benchmark/report.json"),
        "registration_sha256": digest(root / "registration.json"), "policy": CONFIG["policy"]})
    generate(root, "calibration")
    benchmark(root, base, "calibration", dev["selected"])
