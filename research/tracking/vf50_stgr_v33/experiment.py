"""One registered synthetic development comparison; no training/locked-data API."""
import argparse
import json
import subprocess
import time
from pathlib import Path

import numpy as np
import torch

from ..vf50_stgr.common import ROOT, GROUPS, canonical_hash, digest, write_json, seed_all
from ..vf50_stgr.dataset import coordinates
from ..vf50_stgr.metrics import aggregate_scores, detailed_scores
from ..vf50_stgr_v3.correspondence import load_model
from ..vf50_stgr_v32.data import synthetic
from ..vf50_stgr_v32.evaluation import candidate_counts, continuous_metrics, identity_metrics, runs, ratio
from ..vf50_stgr_v32.session import IdentitySession as FrozenSession
from .evidence import CONFIG
from .session import IdentitySession

HERE = Path(__file__).parent
METHODS = CONFIG["methods"]


def sources():
    paths = []
    for folder in ("vf50_stgr", "vf50_stgr_v2", "vf50_stgr_v21", "vf50_stgr_v3", "vf50_stgr_v31", "vf50_stgr_v32", "vf50_stgr_v33"):
        paths += [p for p in (HERE.parent / folder).rglob("*") if p.suffix in (".py", ".json", ".mjs") and "reports" not in p.parts]
    paths += list((ROOT / "packages/qc-core/src").rglob("*.ts"))
    paths += [ROOT / "package.json", ROOT / "tsconfig.json", ROOT / "scripts/vf50_bp1_labels.json"]
    return {p.relative_to(ROOT).as_posix(): digest(p) for p in sorted(set(paths))}


def register(root, model):
    model = Path(model)
    parent = json.loads((model.parent / "report.json").read_text())
    if digest(model) != parent["model_sha256"]:
        raise ValueError("Frozen V3.2 weight checksum mismatch")
    root = Path(root)
    root.mkdir(parents=True, exist_ok=False)
    write_json(root / "registration.json", {"protocol": CONFIG, "config_hash": canonical_hash(CONFIG),
        "source_hashes": sources(), "model_sha256": digest(model),
        "source_head": subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip(),
        "data": "new procedural dev only; no real images, calibration, gold or holdout",
        "registered_before_generation": True, "training_trials": 0})


def registered(root):
    r = json.loads((Path(root) / "registration.json").read_text())
    if r["source_hashes"] != sources() or r["config_hash"] != canonical_hash(CONFIG):
        raise ValueError("Registered sources/protocol changed")
    return r


def reserve(root, stage):
    registered(root)
    if stage not in ("generate", "benchmark"):
        raise PermissionError("No training/calibration/holdout stage")
    folder = Path(root) / "ledger"
    folder.mkdir(exist_ok=True)
    with (folder / (stage+"-0.json")).open("x", encoding="utf-8") as stream:
        json.dump({"stage": stage, "cap": 1, "config_hash": canonical_hash(CONFIG)}, stream)


def fixture(seed, frames, family):
    base = family if family in ("crossing", "disappear_return", "eyes", "mouth", "long_term", "full_loss") else "two_faces"
    pixels, data, events = synthetic(seed, frames, base)
    # Physical image occluders, never invented M2 masks. They create opportunities
    # for actual StepTracker loss followed by visible eligible recovery.
    spans = [(18, 32)] + ([(280, 310)] if frames >= 600 else [])
    for start, end in spans:
        for t in range(start, min(end, frames)):
            points = data["gt"][t]
            finite = np.isfinite(points).all(-1)
            if not finite.any():
                continue
            low = np.maximum(np.floor(points[finite].min(0)-18).astype(int), [0, 0])
            high = np.minimum(np.ceil(points[finite].max(0)+18).astype(int), [pixels.shape[2], pixels.shape[1]])
            if family == "partial_occlusion":
                high[0] = int(points[finite, 0].mean())
            lx, ly = low
            hx, hy = high
            if family == "motion_blur":
                im = pixels[t, ..., :3].astype(float)
                pixels[t, ..., :3] = np.round(sum(np.roll(im, d, axis=1) for d in range(-9, 10))/19).astype(np.uint8)
                events[t] = "horizontal_motion_blur"
            else:
                pixels[t, ly:hy, lx:hx, :3] = 61
                covered = finite & (points[:, 0] >= lx) & (points[:, 0] < hx) & (points[:, 1] >= ly) & (points[:, 1] < hy)
                data["eligible"][t, covered] = False
                data["visibility"][t, covered] = 1
                events[t] = "physical_partial_occluder" if family == "partial_occlusion" else "physical_full_occluder"
    return pixels, data, events


def support_audit(data):
    lost = ~np.isfinite(data["m2"]).all(-1)
    eligible = lost & data["eligible"]
    present = np.isfinite(data["gt"]).all(-1).any(-1)
    other = np.isfinite(data["other"]).all(-1).any(-1)
    reentry = np.flatnonzero(present[1:] & ~present[:-1])+1
    return {"lost_eligible": int(eligible[1:].sum()),
        "eligible_recovery_episodes": sum(len(runs(eligible[1:, i])) for i in range(50)),
        "absent_distractor_frames": int((~present & other).sum()),
        "negative_lost": int((lost[1:] & ~data["eligible"][1:]).sum()),
        "reentry_frames": int(len(reentry)),
        "reentry_lost_eligible": int(sum(eligible[t:min(t+24, len(eligible))].sum() for t in reentry))}


def generate(root):
    root = Path(root)
    reserve(root, "generate")
    rows, audits, started = [], [], time.monotonic()
    for index, family in enumerate(CONFIG["families"]):
        for replica in range(CONFIG["replicas"]):
            if time.monotonic()-started > CONFIG["budgets"]["generation_seconds"]:
                raise TimeoutError("Generation budget consumed")
            seed = CONFIG["seed"] + index*1009 + replica*137
            frames = CONFIG["long_frames"] if family == "long_term" else CONFIG["frames"]
            pixels, data, events = fixture(seed, frames, family)
            name = f"v33-dev-{index:02d}-{replica}"
            folder = root / name
            folder.mkdir(exist_ok=False)
            (folder / "frames.rgba").write_bytes(pixels.tobytes())
            height, width = pixels.shape[1:3]
            request = {"schema": "vf50-stgr-synthetic-input-v1", "sequenceId": name, "width": width, "height": height,
                "frames": frames, "rgbaPath": str((folder / "frames.rgba").resolve()), "anchor": data["gt"][0].tolist(), "groups": GROUPS}
            write_json(folder / "request.json", request)
            subprocess.run(["node", str(HERE.parent / "vf50_stgr/track_fixture.mjs"),
                str((folder / "request.json").resolve()), str((folder / "tracking.json").resolve())], cwd=ROOT, check=True, timeout=300)
            tracked = json.loads((folder / "tracking.json").read_text())
            data["m2"] = coordinates(tracked["methods"]["m2"])
            normalizer = np.linalg.norm((data["gt"][:, 14]+data["gt"][:, 18]-data["gt"][:, 22]-data["gt"][:, 26])/2, axis=-1)
            normalizer[~(data["visibility"][:, [14, 18, 22, 26]] == 0).all(-1)] = np.nan
            np.savez_compressed(folder / "targets.npz", **data, normalizer=normalizer)
            info = {"id": name, "family": family, "seed": seed, "replica": replica, "frames": frames, "width": width, "height": height,
                "seed_hash": canonical_hash(request["anchor"]), "events": events, "tracker_configs": tracked["configs"],
                "m2_ms": tracked["timings"]["m2"], "hashes": {n: digest(folder / n) for n in ("frames.rgba", "targets.npz", "request.json", "tracking.json")}}
            write_json(folder / "info.json", info)
            rows.append(info)
            audits.append({"sequence": name, "family": family, **support_audit(data)})
            print(f"generated {name} {family}: {audits[-1]['lost_eligible']} lost eligible", flush=True)
    write_json(root / "dev.json", {"registration_sha256": digest(root / "registration.json"), "sequences": rows})
    checks = {}
    for family in CONFIG["families"]:
        records = [r for r in audits if r["family"] == family]
        checks[family] = all(r["lost_eligible"] >= CONFIG["support"]["minimum_lost_eligible"] and
            r["eligible_recovery_episodes"] >= CONFIG["support"]["minimum_episodes"] for r in records)
    disappear = [r for r in audits if r["family"] == "disappear_return"]
    checks["absent_and_reentry"] = all(r["absent_distractor_frames"] > 0 and r["reentry_lost_eligible"] >= CONFIG["support"]["minimum_reentry_lost"] for r in disappear)
    write_json(root / "support-audit.json", {"sequences": audits, "checks": checks, "sufficient": all(checks.values()),
        "note": "Actual M2 failures on new procedural pixel stress; zero-support families are insufficient, never successful recovery"})


def load(root):
    root = Path(root)
    registered(root)
    manifest = json.loads((root / "dev.json").read_text())
    if manifest["registration_sha256"] != digest(root / "registration.json"):
        raise ValueError("Registration mismatch")
    for info in manifest["sequences"]:
        folder = (root / info["id"]).resolve()
        if not folder.is_relative_to(root.resolve()):
            raise ValueError("Path escape")
        for name, expected in info["hashes"].items():
            if digest(folder / name) != expected:
                raise ValueError("Fixture hash mismatch")
        with np.load(folder / "targets.npz", allow_pickle=False) as z:
            data = {k: z[k] for k in z.files}
        pixels = np.memmap(folder / "frames.rgba", dtype=np.uint8, mode="r", shape=(info["frames"], info["height"], info["width"], 4))
        yield info, data, pixels


def gate(summary, identity, support, common):
    return {"precision": (summary["recovery_precision"] or 0) >= CONFIG["gate"]["precision"],
        "recall": (summary["recovery_recall"] or 0) >= CONFIG["gate"]["recall"],
        "zero_wrong_face": sum(r["wrong_face_any_semantic"] for r in identity) == 0,
        "zero_negative_fa": summary["false_accept"] == 0,
        "support": support["sufficient"],
        "localization_common_support": common["slots"] > 0 and common["candidate_error_sum"] <= common["baseline_error_sum"]}


def benchmark(root, model_path):
    root = Path(root)
    reserve(root, "benchmark")
    registration = registered(root)
    support = json.loads((root / "support-audit.json").read_text())
    folder = root / "benchmark"
    folder.mkdir(exist_ok=False)
    seed_all(CONFIG["seed"])
    device = "cuda" if torch.cuda.is_available() else "cpu"
    model, _ = load_model(model_path, device, registration["model_sha256"])
    metrics, identities, continuous, oracles, timing, commons, interventions = ({m: [] for m in METHODS} for _ in range(7))
    started = time.monotonic()
    for info, data, pixels in load(root):
        # Only the immutable seed, live pixels, M2 proposals and revision enter
        # inference. All targets, presence and other-face metadata stay here.
        seed = data["gt"][0].copy()
        identity = (info["id"], "driver", 1, info["seed_hash"], "synthetic-v33-r1")
        baseline = None
        for method in METHODS:
            session = (FrozenSession(model, pixels[0], seed, identity, mode="conditioned") if method == "Frozen_V32" else
                       IdentitySession(model, pixels[0], seed, identity, mode=method))
            predictions, centers, stages, proposals, long_gaps = [data["m2"][0].copy()], [], {}, [], []
            for t in range(1, info["frames"]):
                if time.monotonic()-started > CONFIG["budgets"]["benchmark_seconds"]:
                    raise TimeoutError("Registered benchmark budget consumed; do not restart")
                before_gap = session.association.gap if method in ("Frozen_V32", "LongGap_V32") else session.association.driver.missed
                if device == "cuda":
                    torch.cuda.synchronize()
                tick = time.perf_counter()
                out = session.step(pixels[t], data["m2"][t], identity, t)
                if device == "cuda":
                    torch.cuda.synchronize()
                timing[method].append((time.perf_counter()-tick)*1000)
                predictions.append(out["prediction"].copy())
                face = out["face"]["selected"]
                centers.append(face["center"].tolist() if face is not None else None)
                out["seed"] = seed
                count = candidate_counts(out, data["gt"][t], data["eligible"][t], ~np.isfinite(data["m2"][t]).all(-1))
                for key, value in count.items():
                    stages[key] = stages.get(key, 0)+value
                if before_gap > CONFIG["trajectory"]["maximum_gap"]:
                    driver_center = np.nanmean(data["gt"][t], 0) if np.isfinite(data["gt"][t]).all(-1).any() else None
                    other_center = np.nanmean(data["other"][t], 0) if np.isfinite(data["other"][t]).all(-1).any() else None
                    wrong = bool(face is not None and other_center is not None and np.linalg.norm(face["center"]-other_center) <= 8 and
                                 (driver_center is None or np.linalg.norm(face["center"]-driver_center) > 8))
                    long_gaps.append({"frame": t, "accepted_association": face is not None, "wrong_driver": wrong,
                        "motion_distance": face["motion_distance"] if face is not None else None})
                proposals.append({"frame": t, "accepted": out["accepted"], "face": out["face"]})
            pred = np.array(predictions)
            valid_m2 = np.isfinite(data["m2"]).all(-1)
            np.testing.assert_array_equal(pred[valid_m2], data["m2"][valid_m2])
            sliced = {k: v[1:] for k, v in data.items()}
            metric = detailed_scores(pred[1:], sliced)
            metric.update(sequence=info["id"], family=info["family"])
            ident = identity_metrics(pred[1:], sliced, centers)
            absent = ~np.isfinite(sliced["gt"]).all(-1).any(-1)
            accepted = np.isfinite(pred[1:]).all(-1) & ~np.isfinite(sliced["m2"]).all(-1)
            ident.update(sequence=info["id"], family=info["family"], false_accept_driver_absent=int((accepted & absent[:, None]).sum()))
            metrics[method].append(metric)
            identities[method].append(ident)
            continuous[method].append({"sequence": info["id"], "family": info["family"], **continuous_metrics(pred[1:], sliced)})
            oracles[method].append(stages)
            interventions[method].append({"sequence": info["id"], "events": long_gaps})
            if baseline is None:
                baseline = pred.copy()
            mask = data["eligible"] & ~valid_m2 & np.isfinite(pred).all(-1) & np.isfinite(baseline).all(-1)
            commons[method].append({"slots": int(mask.sum()), "baseline_error_sum": float(np.linalg.norm(baseline-data["gt"], axis=-1)[mask].sum()),
                "candidate_error_sum": float(np.linalg.norm(pred-data["gt"], axis=-1)[mask].sum())})
            np.savez_compressed(folder / (method+"-"+info["id"]+".npz"), prediction=pred)
            # Private receipts retain coordinate/frame/reference evidence, including
            # independent posterior state. Aggregates alone are published.
            def jsonable(value):
                if isinstance(value, np.ndarray):
                    return value.tolist()
                if isinstance(value, np.generic):
                    return value.item()
                raise TypeError(type(value).__name__)
            with (folder / (method+"-"+info["id"]+"-proposals.json")).open("x", encoding="utf-8") as stream:
                json.dump(proposals, stream, default=jsonable, allow_nan=False)
            print(f"{info['id']} {method} TP={metric['tp']} FA={metric['false_accept']} wrong-face={ident['wrong_face_any_semantic']}", flush=True)
    summaries = {m: aggregate_scores(metrics[m]) for m in METHODS}
    totals = {m: {k: sum(r.get(k, 0) for r in oracles[m]) for k in set().union(*(r.keys() for r in oracles[m]))} for m in METHODS}
    common = {m: {k: sum(r[k] for r in commons[m]) for k in ("slots", "baseline_error_sum", "candidate_error_sum")} for m in METHODS}
    checks = gate(summaries["FullTargetLocked"], identities["FullTargetLocked"], support, common["FullTargetLocked"])
    report = {"status": "RESEARCH_GATE_PASS" if all(checks.values()) else "NO_GO", "checks": checks,
        "summaries": summaries, "identity": identities, "continuous": continuous, "oracles": totals, "same_support": common,
        "sequences": metrics, "long_gap_interventions": interventions, "support": support,
        "runtime": {m: {"frames": len(v), "p50_ms": float(np.median(v)), "p95_ms": float(np.quantile(v, .95)), "device": device} for m, v in timing.items()},
        "elapsed_seconds": time.monotonic()-started, "model_sha256": registration["model_sha256"], "registration_sha256": digest(root / "registration.json"),
        "source_hashes": registration["source_hashes"], "m2_preservation": "exact for every finite slot", "production_enabled": False,
        "independent_qc": "NOT_AVAILABLE", "calibration_opened": False, "holdout_opened": False,
        "metric_note": "Wrong-face and negative FA overlap; do not sum. Region proxies are synthetic operational metrics. Runtime excludes M2/decode; no browser or human-time claim."}
    write_json(folder / "report.json", report)
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("register", "generate", "benchmark"))
    parser.add_argument("root")
    parser.add_argument("--model", default=".local/vf50-stgr-v32-r1-registered/training/model.pt")
    args = parser.parse_args()
    if args.action == "register":
        register(args.root, args.model)
    elif args.action == "generate":
        generate(args.root)
    else:
        benchmark(args.root, args.model)
