"""Fresh sessions on identical fixtures, scoring only after each inference call."""
import json
import time
from pathlib import Path

import numpy as np
import torch

from ..vf50_stgr.common import digest, write_json
from ..vf50_stgr.metrics import aggregate_scores, detailed_scores
from ..vf50_stgr_v3.correspondence import load_model
from ..vf50_stgr_v31.session import ResearchSession
from ..vf50_stgr_v31.training import load_fusion
from .data import CONFIG, load, registered, reserve
from .evaluation import candidate_counts, continuous_metrics, identity_metrics
from .session import IdentitySession

METHODS = ("M2", "CNN_V3", "CNN_V31", "V31_Geometry_GRU", "V32_Association", "V32_Conditioned", "V32_IdentityCNN", "V32_Semantic", "Full_V32")


def quality_gate(summary, identities, coverage):
    gate = CONFIG["gate"]
    return bool((summary["recovery_precision"] or 0) >= gate["precision"] and
        (summary["recovery_recall"] or 0) >= gate["recall"] and summary["false_accept"] == 0 and
        sum(r["wrong_face_any_semantic"] for r in identities) == 0 and
        all(coverage.get(f, 0) >= gate["minimum_seeds_per_family"] for f in CONFIG["families"] if f != "reference_mismatch"))


def benchmark(root, v3, v31):
    root = Path(root)
    reserve(root, "benchmark_trials")
    registration = registered(root)
    folder = root / "benchmark"
    folder.mkdir(exist_ok=False)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    torch.set_num_threads(2)
    original, _ = load_model(v3, device, registration["models"]["v3"])
    prior, _ = load_model(v31, device, registration["models"]["v31"])
    trained = json.loads((root / "training/report.json").read_text())
    candidate, _ = load_model(root / "training/model.pt", device, trained["model_sha256"])
    fusion = load_fusion(Path(v31).parent.parent, "GRU", device)
    metrics, identities, stages, durations, common, stress = ({m: [] for m in METHODS} for _ in range(6))
    timing = {m: [] for m in METHODS}
    coverage, started = {}, time.monotonic()
    for info, data, pixels in load(root, "dev"):
        if not info["stress"]:
            coverage[info["family"]] = coverage.get(info["family"], 0) + 1
        baseline = None
        seed = data["gt"][0].copy()
        identity = (info["id"], "driver", 1, info["seed_hash"], "synthetic-v32-r1")
        for method in METHODS:
            if method == "M2":
                pred = data["m2"].copy()
                centers = None
                stage = {}
            else:
                if method in ("CNN_V3", "CNN_V31", "V31_Geometry_GRU"):
                    session = ResearchSession(prior if method == "CNN_V31" else original, pixels[0], seed, identity,
                        mode="geometry" if method == "V31_Geometry_GRU" else "cnn", fusion=fusion if method == "V31_Geometry_GRU" else None)
                else:
                    mode = "association" if method == "V32_Association" else "conditioned" if method in ("V32_Conditioned", "V32_IdentityCNN") else "semantic"
                    session = IdentitySession(candidate if method in ("V32_IdentityCNN", "Full_V32") else prior,
                        pixels[0], seed, identity, mode=mode)
                predictions, centers, stage, proposals = [data["m2"][0].copy()], [], {}, []
                for t in range(1, info["frames"]):
                    if time.monotonic() - started > CONFIG["budgets"]["benchmark_seconds"]:
                        raise TimeoutError("Benchmark time cap")
                    if device == "cuda":
                        torch.cuda.synchronize()
                    tick = time.perf_counter()
                    out = session.step(pixels[t], data["m2"][t], identity, t)
                    if device == "cuda":
                        torch.cuda.synchronize()
                    timing[method].append((time.perf_counter() - tick) * 1000)
                    predictions.append(out["prediction"].copy())
                    face = out.get("face", {}).get("selected")
                    centers.append(face["center"].tolist() if face is not None else None)
                    out["seed"] = seed
                    count = candidate_counts(out, data["gt"][t], data["eligible"][t], ~np.isfinite(data["m2"][t]).all(-1))
                    for key, value in count.items():
                        stage[key] = stage.get(key, 0) + value
                    proposals.append({"frame": t, "accepted": out["accepted"], "face_center": centers[-1],
                        "association_ambiguous": out.get("face", {}).get("ambiguous", False)})
                pred = np.array(predictions)
                write_json(folder / (method + "-" + info["id"] + "-proposals.json"), proposals)
            valid_m2 = np.isfinite(data["m2"]).all(-1)
            np.testing.assert_array_equal(pred[valid_m2], data["m2"][valid_m2])
            sliced = {k: v[1:] for k, v in data.items()}
            metric = detailed_scores(pred[1:], sliced)
            metric.update(family=info["family"], sequence=info["id"])
            identity_result = identity_metrics(pred[1:], sliced, centers)
            identity_result.update(family=info["family"], sequence=info["id"])
            duration = continuous_metrics(pred[1:], sliced)
            if method == "CNN_V3":
                baseline = pred.copy()
            if baseline is not None and not info["stress"]:
                mask = data["eligible"] & ~valid_m2 & np.isfinite(baseline).all(-1) & np.isfinite(pred).all(-1)
                common[method].append({"slots": int(mask.sum()),
                    "baseline_error_sum": float(np.linalg.norm(baseline - data["gt"], axis=-1)[mask].sum()),
                    "candidate_error_sum": float(np.linalg.norm(pred - data["gt"], axis=-1)[mask].sum())})
            if info["stress"]:
                stress[method].append({"metric": metric, "identity": identity_result, "continuous": duration})
            else:
                metrics[method].append(metric)
                identities[method].append(identity_result)
                stages[method].append(stage)
                durations[method].append({"sequence": info["id"], **duration})
            np.savez_compressed(folder / (method + "-" + info["id"] + ".npz"), prediction=pred)
            print(f"{info['id']} {method} TP={metric['tp']} WL={metric['wrong_location']} FA={metric['false_accept']} wrong-face={identity_result['wrong_face_any_semantic']}", flush=True)
    summaries = {m: aggregate_scores(metrics[m]) for m in METHODS}
    total_stages = {m: {k: sum(r.get(k, 0) for r in stages[m]) for k in set().union(*(r.keys() for r in stages[m]))} for m in METHODS}
    shared = {m: {k: sum(r[k] for r in common[m]) for k in ("slots", "baseline_error_sum", "candidate_error_sum")} for m in METHODS}
    baseline = summaries["CNN_V3"]
    checks = {}
    baseline_wrong = sum(r["wrong_face_any_semantic"] for r in identities["CNN_V3"])
    baseline_rate = baseline_wrong / max(baseline["accepted_recoveries"], 1)
    for m in METHODS[2:]:
        s, c = summaries[m], shared[m]
        wrong = sum(r["wrong_face_any_semantic"] for r in identities[m])
        checks[m] = {"raw_oracle_improved": total_stages[m].get("all_candidate_oracle", 0) > total_stages["CNN_V3"].get("all_candidate_oracle", 0),
            "precision_nondecreasing": (s["recovery_precision"] or 0) >= (baseline["recovery_precision"] or 0),
            "recall_nondecreasing": (s["recovery_recall"] or 0) >= (baseline["recovery_recall"] or 0),
            "identity_rate_nondecreasing_safety": wrong / max(s["accepted_recoveries"], 1) <= baseline_rate,
            "same_support_pixel_nondegrading": c["slots"] > 0 and c["candidate_error_sum"] <= c["baseline_error_sum"]}
    chosen = "CNN_V3"
    for m in METHODS[4:]:
        if all(checks[m].values()) and quality_gate(summaries[m], identities[m], coverage):
            if summaries[m]["tp"] > summaries[chosen]["tp"]:
                chosen = m
    passed = chosen != "CNN_V3" and quality_gate(summaries[chosen], identities[chosen], coverage)
    report = {"status": "RESEARCH_GATE_PASS" if passed else "NO_GO", "selected": chosen,
        "quality_identity_gate": passed, "summaries": summaries, "identity": identities, "stages": total_stages,
        "same_support": shared, "selection_checks": checks, "family_coverage": coverage,
        "continuous": durations, "sequences": metrics, "trusted_seed_mismatch_stress": stress,
        "runtime": {m: {"device": device, "frames": len(v), "p50_ms": float(np.median(v)), "p95_ms": float(np.quantile(v, .95)),
            "scope": "research session only; excludes M2 and decode"} for m, v in timing.items() if v},
        "elapsed_seconds": time.monotonic() - started, "source_hashes": registration["source_hashes"],
        "training_model_sha256": trained["model_sha256"], "registration_sha256": digest(root / "registration.json"),
        "m2_preservation": "exact equality for every finite M2 slot", "independent_qc": "NOT_AVAILABLE",
        "calibration_opened": False, "holdout_opened": False, "production_enabled": False,
        "deferred_on_prerequisite_failure": ["GNN/GRU retraining", "adaptive reference promotion", "calibration", "browser port", "independent pilot"]}
    write_json(folder / "report.json", report)
    write_json(root / "calibration-blocked.json", {"dev_report_sha256": digest(folder / "report.json"),
        "reason": "Dev gate failed" if not passed else "Authorized evaluator protocol and independent QC still required",
        "calibration_opened": False, "holdout_opened": False})
    return report
