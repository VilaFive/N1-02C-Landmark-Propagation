"""Offline M0-M2 evaluation with reviewed dev inputs or synthetic fixtures.

No tracker, CVAT, image decoder or network access. See docs/BENCHMARK.md for the
proposed protocol, input manifest and approval gate before any real evaluation.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
from collections import defaultdict
from pathlib import Path
from statistics import mean, median

METHODS = ("M0", "M1", "M2")
NORMALIZER = "eye-corner-midpoints-v1"
PCK_THRESHOLD_PX = 5.0
REGIONS = (("longmaytrai", 0, 5), ("longmayphai", 5, 10),
           ("songmui", 10, 14), ("mattrai", 14, 22),
           ("matphai", 22, 30), ("moingoai", 30, 42), ("moitrong", 42, 50))


def require(condition, message):
    if not condition:
        raise ValueError(message)


def finite(value):
    return type(value) in (int, float) and math.isfinite(value)


def integer(value):
    return type(value) is int and value >= 0


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def _unique_pairs(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, f"Duplicate JSON key: {key}")
        result[key] = value
    return result


def read_json(data):
    def invalid(value):
        raise ValueError(f"Non-finite JSON number: {value}")
    def number(value):
        result = float(value)
        require(math.isfinite(result), "Non-finite JSON number")
        return result
    return json.loads(data, object_pairs_hook=_unique_pairs, parse_constant=invalid, parse_float=number)


def child(root, name):
    # Reject drive-qualified paths and NTFS streams on every OS, including Linux
    # where pathlib would otherwise treat C:/... as an ordinary relative path.
    require(isinstance(name, str) and name and "\\" not in name and ":" not in name,
            "Expected relative forward-slash path")
    relative = Path(name)
    require(not relative.is_absolute() and ".." not in relative.parts,
            "Input path must stay within its manifest directory")
    path = (root / relative).resolve()
    require(path.is_relative_to(root.resolve()), "Input path escapes manifest directory")
    return path


def checked_bytes(root, name, digest):
    require(isinstance(digest, str) and len(digest) == 64 and
            all(c in "0123456789abcdef" for c in digest), "Invalid SHA256")
    data = child(root, name).read_bytes()
    require(sha256(data) == digest, f"SHA256 mismatch: {name}")
    return data


def point_map(points, width, height, prediction=False, ordered=False):
    require(isinstance(points, list) and len(points) == 50, "Expected 50 VF50 points")
    result = {}
    for position, item in enumerate(points):
        require(isinstance(item, dict), "Malformed point")
        sid = position if ordered else item.get("semantic_id")
        require(integer(sid) and sid < 50 and sid not in result,
                "Missing, duplicate or invalid semantic ID")
        x, y, visibility = item.get("x"), item.get("y"), item.get("visibility")
        require("x" in item and "y" in item, "Missing coordinate fields")
        require(visibility in ("visible", "occluded", "outside", "unknown"), "Invalid visibility")
        require((x is None) == (y is None), "Coordinates must both be null or numbers")
        if x is not None:
            require(finite(x) and finite(y), "Non-finite coordinate")
            require(0 <= x < width and 0 <= y < height, "Out-of-bounds coordinate; do not clamp")
        require(visibility != "outside" or x is None, "Outside coordinates must be null")
        state = item.get("state") if prediction else None
        if prediction:
            require(state in ("proposed", "lost"), "Frozen prediction must be proposed/lost")
            require((state == "lost") == (x is None), "Lost must be null; proposed must have coordinates")
        else:
            require(visibility not in ("visible", "occluded") or x is not None,
                    "Visible/Occluded gold requires coordinates; return to QC")
        result[sid] = {"x": x, "y": y, "visibility": visibility, "state": state}
    return result


def frame_identity(obj, prediction=False):
    require(isinstance(obj, dict), "Malformed frame object")
    frame = obj.get("original_frame") if prediction else obj.get("frame_index")
    require(integer(frame), "Missing original frame index")
    sequence = obj.get("sequence_id")
    face = obj.get("face_id") if prediction else obj.get("object_id")
    require(isinstance(sequence, str) and sequence.strip() and isinstance(face, str) and face.strip(),
            "Sequence and stable face identity required")
    return sequence, frame, face


def normalize_object(obj, prediction=False):
    key = frame_identity(obj, prediction)
    width, height = obj.get("width"), obj.get("height")
    require(integer(width) and width > 0 and integer(height) and height > 0, "Invalid image dimensions")
    require(isinstance(obj.get("image_id"), str) and obj["image_id"], "Missing image identity")
    if not prediction:
        require(obj.get("schema") == "vf50", "Expected normalized vf50 gold")
    # Normalized gold has 50 ordered slots by CONTRACTS; explicit IDs, if present,
    # must be supplied for every point and are joined by semantic ID, never order.
    points = obj.get("points")
    require(isinstance(points, list), "Missing points")
    has_ids = any("semantic_id" in p for p in points if isinstance(p, dict))
    result = {"key": key, "width": width, "height": height, "image_id": obj["image_id"],
              "points": point_map(points, width, height, prediction, ordered=not prediction and not has_ids)}
    return result


def index_objects(objects, prediction=False):
    require(isinstance(objects, list), "Expected annotation array")
    result = {}
    for raw in objects:
        obj = normalize_object(raw, prediction)
        require(obj["key"] not in result, "Duplicate sequence/original-frame/face identity")
        result[obj["key"]] = obj
    return result


def normalizer(points):
    anchors = [points[i] for i in (14, 18, 22, 26)]
    if any(p["visibility"] != "visible" or p["x"] is None for p in anchors):
        return None, "anchor_not_visible"
    a, b, c, d = anchors
    scale = math.hypot((a["x"] + b["x"] - c["x"] - d["x"]) / 2,
                       (a["y"] + b["y"] - c["y"] - d["y"]) / 2)
    if not finite(scale) or scale <= 0:
        return None, "nonpositive_or_nonfinite_scale"
    return scale, "ok"


def ratio(numerator, denominator):
    return numerator / denominator if denominator else None


def average(values):
    return mean(values) if values else None


def percentile(values, q):
    if not values:
        return None
    ordered = sorted(values)
    if len(ordered) == 1:
        return ordered[0]
    pos = q * (len(ordered) - 1)
    lo = math.floor(pos)
    hi = math.ceil(pos)
    return ordered[lo] + (pos - lo) * (ordered[hi] - ordered[lo])


def aggregate(rows):
    eligible = [r for r in rows if r["eligible"]]
    matched = [r for r in eligible if r["valid_prediction"]]
    normalized = [r["normalized_error"] for r in matched if r["normalized_error"] is not None]
    common = [r for r in eligible if r["common_support"]]
    common_nme = [r["normalized_error"] for r in common if r["normalized_error"] is not None]
    errors = [r["error_px"] for r in matched]
    visible_eligible = [r for r in eligible if r["gold_visibility"] == "visible"]
    pck_hits = [r for r in visible_eligible if r["valid_prediction"] and r["error_px"] <= PCK_THRESHOLD_PX]
    frames = defaultdict(list)
    for row in rows:
        frames[(row["sequence_id"], row["original_frame"], row["face_id"])].append(row)
    macro, common_macro, complete = [], [], []
    for frame_rows in frames.values():
        e = [r for r in frame_rows if r["eligible"]]
        n = [r["normalized_error"] for r in e if r["normalized_error"] is not None]
        c = [r["normalized_error"] for r in e if r["common_support"] and r["normalized_error"] is not None]
        if n:
            macro.append(mean(n))
            if len(n) == len(e):
                complete.append(mean(n))
        if c:
            common_macro.append(mean(c))
    return {
        "frame_faces": len(frames), "eligible_points": len(eligible), "valid_points": len(matched),
        "coverage": ratio(len(matched), len(eligible)),
        "nme_points": len(normalized), "nme_micro": average(normalized),
        "nme_frame_faces": len(macro), "nme_macro": average(macro),
        "complete_nme_frame_faces": len(complete), "complete_nme_macro": average(complete),
        "common_support_points": len(common), "common_nme_points": len(common_nme),
        "common_nme_micro": average(common_nme), "common_nme_macro": average(common_macro),
        "error_px_mean": average(errors), "error_px_median": median(errors) if errors else None,
        "error_px_p95": percentile(errors, 0.95),
        "error_px_max": max(errors) if errors else None,
        "pck_5px_eligible_points": len(visible_eligible),
        "pck_5px_hits": len(pck_hits),
        "pck_5px": ratio(len(pck_hits), len(visible_eligible)),
        "gold_outside_points": sum(r["gold_visibility"] == "outside" for r in rows),
        "gold_unknown_points": sum(r["gold_visibility"] == "unknown" for r in rows),
        "lost_eligible_points": sum(r["prediction_status"] == "lost" for r in eligible),
        "missing_object_points": sum(r["prediction_status"] == "missing_object" for r in eligible),
        "prediction_on_gold_outside": sum(r["gold_visibility"] == "outside" and r["valid_prediction"] for r in rows),
        "known_visibility_comparisons": sum(r["visibility_mismatch"] is not None for r in rows),
        "visibility_mismatches": sum(r["visibility_mismatch"] is True for r in rows),
        "prediction_visibility_unknown": sum(r["prediction_visibility"] == "unknown" for r in rows),
        "invalid_normalizer_frame_faces": sum(rs[0]["normalizer_status"] != "ok" for rs in frames.values()),
    }


def evaluate(gold_objects, predictions, seeds, splits=None):
    """Evaluate validated input in original pixels. No I/O and no label mutation."""
    require(set(predictions) == set(METHODS), "Exactly M0, M1, M2 required for common support")
    gold = index_objects(gold_objects)
    require(gold, "Gold is empty")
    sequences = {k[0] for k in gold}
    require(sequences <= seeds.keys(), "Every gold sequence requires an explicit seed frame")
    require(all(integer(v) for v in seeds.values()), "Invalid seed frame")
    scored = {k: v for k, v in gold.items() if k[1] != seeds[k[0]]}
    require(scored, "No non-seed gold frame-faces")
    for key in scored:
        require(key[1] > seeds[key[0]], "Gold target precedes seed")
    indexed = {m: index_objects(predictions[m], True) for m in METHODS}
    rows = []
    for key, ref in sorted(scored.items()):
        scale, scale_status = normalizer(ref["points"])
        candidates = {m: indexed[m].get(key) for m in METHODS}
        # A different face on a scored frame is an identity error, not ordinary loss.
        for method, source in indexed.items():
            require(not any(k[:2] == key[:2] and k not in gold for k in source),
                    f"{method}: unexpected face identity on gold frame")
        for method, candidate in candidates.items():
            if candidate:
                require(all(candidate[f] == ref[f] for f in ("image_id", "width", "height")),
                        f"{method}: frame image identity/dimensions mismatch")
        for sid, point in sorted(ref["points"].items()):
            eligible = point["visibility"] in ("visible", "occluded") and point["x"] is not None
            common = eligible and all(c and c["points"][sid]["state"] == "proposed" and
                                      c["points"][sid]["visibility"] != "outside" for c in candidates.values())
            region = next(name for name, start, end in REGIONS if start <= sid < end)
            for method, candidate in candidates.items():
                pred = candidate["points"][sid] if candidate else None
                valid = bool(pred and pred["state"] == "proposed" and pred["visibility"] != "outside")
                error = math.hypot(pred["x"] - point["x"], pred["y"] - point["y"]) if eligible and valid else None
                normalized_error = error / scale if error is not None and scale else None
                require(error is None or finite(error), "Non-finite pixel error")
                require(normalized_error is None or finite(normalized_error), "Non-finite normalized error")
                known = bool(pred and pred["visibility"] != "unknown" and point["visibility"] != "unknown")
                row = {"method": method, "sequence_id": key[0], "original_frame": key[1],
                       "offset": key[1] - seeds[key[0]], "face_id": key[2], "semantic_id": sid,
                       "region": region, "gold_visibility": point["visibility"],
                       "prediction_visibility": pred["visibility"] if pred else None,
                       "prediction_status": pred["state"] if pred else "missing_object",
                       "eligible": eligible, "valid_prediction": valid, "common_support": bool(common),
                       "normalizer_px": scale, "normalizer_status": scale_status,
                       "error_px": error, "normalized_error": normalized_error,
                       "visibility_mismatch": pred["visibility"] != point["visibility"] if known else None}
                if splits is not None:
                    row["split"] = splits[key[0]]
                rows.append(row)
    summary = []
    for method in METHODS:
        rs = [r for r in rows if r["method"] == method]
        summary.append({"method": method, **aggregate(rs),
                        "unscored_prediction_frame_faces": sum(k not in scored for k in indexed[method]),
                        "excluded_seed_gold_frame_faces": len(gold) - len(scored)})
    tables = {"points": rows, "summary": summary}
    if splits is not None:
        group_specs = [("frames", ("method", "split", "sequence_id", "original_frame", "offset", "face_id")),
                       ("landmarks", ("method", "split", "semantic_id", "region")),
                       ("regions", ("method", "split", "region")),
                       ("visibility", ("method", "split", "gold_visibility")),
                       ("sequences", ("method", "sequence_id")),
                       ("splits", ("method", "split"))]
    else:
        group_specs = [("frames", ("method", "sequence_id", "original_frame", "offset", "face_id")),
                       ("landmarks", ("method", "semantic_id", "region")),
                       ("regions", ("method", "region")),
                       ("visibility", ("method", "gold_visibility")),
                       ("sequences", ("method", "sequence_id"))]
    for name, fields in group_specs:
        groups = defaultdict(list)
        for row in rows:
            groups[tuple(row[f] for f in fields)].append(row)
        if splits is not None and name == "splits":
            for method in METHODS:
                for split_name in sorted(set(splits.values())):
                    groups.setdefault((method, split_name), [])
        if splits is not None and name == "sequences":
            for method in METHODS:
                for seq in sorted(splits):
                    groups.setdefault((method, seq), [])
        tables[name] = [{**dict(zip(fields, key)), **aggregate(rs)} for key, rs in sorted(groups.items())]
    return tables


def load_inputs(manifest_path, expected_spec_sha256=None):
    """Dispatch legacy synthetic inputs, reviewed dev v2, or R02 trusted-spec intake."""
    manifest_path = Path(manifest_path).resolve()
    manifest_bytes = manifest_path.read_bytes()
    manifest = read_json(manifest_bytes)
    root = manifest_path.parent
    require(isinstance(manifest, dict), "Expected evaluator manifest object")
    if manifest.get("schema") == "vf047-evaluation-v2":
        from dmd_intake import load_reviewed_inputs
        return load_reviewed_inputs(manifest_path)
    if manifest.get("schema") == "vf047-evaluation-r02-v1":
        from dmd_intake import load_r02_inputs
        return load_r02_inputs(manifest_path, expected_spec_sha256=expected_spec_sha256)
    require(manifest.get("schema") == "vf047-evaluation-v1", "Unsupported evaluator manifest")
    require(manifest.get("evidence_class") == "synthetic-fixture",
            "Real evaluation disabled: wait for reviewed gold revision and Lead protocol approval")
    require(manifest.get("normalizer") == {"id": NORMALIZER, "approval_status": "pending"},
            "Synthetic run requires the explicit pending normalizer proposal")
    gold_meta = manifest["gold"]
    require(isinstance(gold_meta, dict), "Expected gold metadata object")
    require(gold_meta.get("guideline") == "VF50-BP1" and
            gold_meta.get("review_status") == "synthetic_fixture" and
            gold_meta.get("frame_index_kind") == "original" and
            gold_meta.get("coordinate_space") == "original_pixels", "Invalid gold metadata; gold not opened")
    require(manifest.get("prediction_freeze_revision") == "r2", "Expected explicitly pinned r2 freeze")
    require(isinstance(manifest.get("freezes"), list) and manifest["freezes"], "Missing freezes")
    predictions = {m: [] for m in METHODS}
    seeds, mappings, provenance = {}, {}, []
    for entry in manifest["freezes"]:
        require(isinstance(entry, dict), "Expected freeze entry object")
        require(entry.get("revision") == "r2", "Freeze revision mismatch")
        freeze_root = child(root, entry["directory"])
        freeze_bytes = checked_bytes(freeze_root, "freeze.json", entry["sha256"])
        freeze = read_json(freeze_bytes)
        require(isinstance(freeze, dict), "Expected freeze object")
        require(freeze.get("schema") == "vf046-offline-freeze-v1" and
                freeze.get("evidence_class") == "synthetic-fixture" and
                freeze.get("guideline") == "VF50-BP1", "Wrong freeze schema/evidence/guideline")
        require(set(freeze.get("methods", {})) == set(METHODS), "Freeze must contain M0/M1/M2")
        require(freeze.get("seed", {}).get("review_status") == "synthetic_fixture", "Wrong synthetic seed status")
        checksums_bytes = checked_bytes(freeze_root, "checksums.sha256", entry["checksums_sha256"])
        require(freeze.get("output_checksums_file") == "checksums.sha256", "Unexpected checksum filename")
        checksums = {}
        for line in checksums_bytes.decode("utf-8").splitlines():
            digest, filename = line.split("  ", 1)
            require(filename not in checksums, "Duplicate checksum filename")
            checksums[filename] = digest
        require(checksums.get("freeze.json") == entry["sha256"], "Freeze checksum missing/mismatched")
        # Verify every declared artifact, retaining the exact bytes used below.
        artifacts = {name: checked_bytes(freeze_root, name, digest) for name, digest in checksums.items()}
        sequence = freeze["batch_sequence"]
        require(isinstance(sequence, str) and sequence and sequence not in seeds, "Duplicate/invalid freeze sequence")
        frames = freeze["input_frames"]
        require(isinstance(frames, list) and len(frames) > 1, "Missing ordered freeze mapping")
        originals = [f["original_frame"] for f in frames]
        require(all(integer(f) for f in originals) and originals == sorted(set(originals)), "Invalid original-frame mapping")
        require(len({f["filename"] for f in frames}) == len(frames), "Duplicate mapped image identity")
        require(freeze["original_frame_range"] == [originals[0], originals[-1]], "Freeze range mismatch")
        seeds[sequence] = originals[0]
        mappings[sequence] = {f["original_frame"]: f["filename"] for f in frames}
        run_name = f"run_{sequence}.json"
        require(run_name in artifacts, "Missing checksummed run summary")
        run = read_json(artifacts[run_name])
        require(isinstance(run, dict), "Expected run summary object")
        require(run.get("status") == "complete" and run.get("sequence") == sequence and
                run.get("evidence_class") == "synthetic-fixture", "Incomplete/wrong run summary")
        shared_frame_metadata = None
        for method in METHODS:
            info = run["algorithms"][method]
            config = freeze["methods"][method]
            require(info["config_hash"] == config["config_hash"] and
                    info["algorithm_version"] == config["algorithm"], "Run/freeze method configuration mismatch")
            pred_name = info["prediction_file"]
            require(pred_name in artifacts, "Prediction file not checksummed")
            objects = read_json(artifacts[pred_name])
            require(isinstance(objects, list), "Prediction must be array")
            validated = index_objects(objects, True)
            require(len({k[2] for k in validated}) == 1, "Frozen sequence must retain one stable driver")
            seen = set()
            for obj in objects:
                key = frame_identity(obj, True)
                cvat = obj.get("frame_index")
                require(key[0] == sequence and integer(cvat) and 0 < cvat < len(frames), "Prediction sequence/CVAT frame mismatch")
                require(key[1] == originals[cvat] and obj.get("image_id") == frames[cvat]["filename"],
                        "Prediction original/CVAT/image mapping mismatch")
                require(cvat not in seen, "Duplicate prediction frame")
                seen.add(cvat)
            # Sparse gold is allowed; a purported complete freeze must cover every target.
            require(seen == set(range(1, len(frames))) and info["frames"] == len(objects), "Incomplete frozen predictions")
            frame_metadata = {k: (v["image_id"], v["width"], v["height"]) for k, v in validated.items()}
            if shared_frame_metadata is not None:
                require(frame_metadata == shared_frame_metadata, "Methods must share frame/face/image/dimensions")
            shared_frame_metadata = frame_metadata
            predictions[method].extend(objects)
        provenance.append({"sequence_id": sequence, "revision": entry["revision"],
                           "freeze_sha256": entry["sha256"], "checksums_sha256": entry["checksums_sha256"],
                           "source_head": freeze.get("source_head"), "methods": freeze["methods"],
                           "seed": freeze["seed"]})
    gold_bytes = checked_bytes(root, gold_meta["file"], gold_meta["sha256"])
    gold = read_json(gold_bytes)
    gold_index = index_objects(gold)
    for (sequence, frame, _), obj in gold_index.items():
        require(sequence in mappings and mappings[sequence].get(frame) == obj["image_id"], "Gold image/original-frame mapping mismatch")
    metadata = {"schema": "vf047-report-v1", "evidence_class": "synthetic-fixture",
                "normalizer": manifest["normalizer"], "manifest_sha256": sha256(manifest_bytes),
                "gold_sha256": gold_meta["sha256"], "prediction_freeze_revision": "r2", "freezes": provenance,
                "note": "Synthetic arithmetic/adapter verification only; no real accuracy or pilot results."}
    return gold, predictions, seeds, metadata


def write_plots(tables, output, evidence_class="synthetic-fixture", r02=False):
    # Optional local dependency, never installed by this evaluator.
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    if evidence_class == "synthetic-fixture":
        title = "SYNTHETIC ONLY" + (" (R02 split-separated)" if r02 else "")
    elif r02:
        title = "DMD R02 - split-separated protocol, not mentor confirmed"
    else:
        title = "DMD DEV - internal protocol, not mentor confirmed"

    if r02 and "splits" in tables:
        split_names = sorted({r["split"] for r in tables["splits"]})
        fig, axes = plt.subplots(len(split_names), 3, figsize=(12, 3.5 * len(split_names)), squeeze=False)
        for row_idx, split_name in enumerate(split_names):
            split_rows = [r for r in tables["splits"] if r["split"] == split_name]
            for col_idx, (field, label) in enumerate(zip(("nme_micro", "common_nme_micro", "coverage"),
                                                         ("NME micro (%)", "Common-support NME (%)", "Coverage (%)"))):
                ax = axes[row_idx][col_idx]
                for i, method in enumerate(METHODS):
                    row = next(r for r in split_rows if r["method"] == method)
                    value = row[field]
                    if value is None:
                        ax.text(i, 0, "N/A", ha="center")
                    else:
                        ax.bar(i, value * 100)
                ax.set_xticks(range(3), METHODS)
                ax.set_ylabel(f"[{split_name}] {label}")
                ax.set_ylim(bottom=0)
                if field == "coverage":
                    ax.set_ylim(0, 105)
        fig.suptitle(title + " - do not pool splits")
        fig.tight_layout()
        fig.savefig(output / "comparison.svg")
        fig.savefig(output / "comparison.png", dpi=150)
        plt.close(fig)

        scored_splits = sorted({r["split"] for r in tables["regions"]})
        fig, axes = plt.subplots(len(scored_splits), 2, figsize=(12, 3.5 * len(scored_splits)), squeeze=False)
        regions = [name for name, _, _ in REGIONS]
        for row_idx, split_name in enumerate(scored_splits):
            for method in METHODS:
                rs = [r for r in tables["landmarks"] if r["method"] == method and r["split"] == split_name]
                axes[row_idx][0].plot([r["semantic_id"] for r in rs],
                                      [r["error_px_mean"] if r["error_px_mean"] is not None else math.nan for r in rs], label=method)
                lookup = {r["region"]: r for r in tables["regions"] if r["method"] == method and r["split"] == split_name}
                axes[row_idx][1].plot(range(7), [lookup[name]["error_px_mean"] if name in lookup and lookup[name]["error_px_mean"] is not None else math.nan
                                                 for name in regions], marker="o", label=method)
            axes[row_idx][0].set_xlabel(f"[{split_name}] Semantic ID")
            axes[row_idx][1].set_xticks(range(7), regions, rotation=30, ha="right")
            for ax in axes[row_idx]:
                ax.set_ylabel(f"[{split_name}] Mean error (px)")
                ax.legend()
        fig.suptitle(title + " - split-separated errors; read coverage alongside errors")
        fig.tight_layout()
        fig.savefig(output / "errors.svg")
        fig.savefig(output / "errors.png", dpi=150)
        plt.close(fig)
        return

    summary = tables["summary"]
    fig, axes = plt.subplots(1, 3, figsize=(12, 4))
    for ax, field, label in zip(axes, ("nme_micro", "common_nme_micro", "coverage"),
                               ("NME micro (%)", "Common-support NME (%)", "Coverage (%)")):
        for i, row in enumerate(summary):
            value = row[field]
            if value is None:
                ax.text(i, 0, "N/A", ha="center")
            else:
                ax.bar(i, value * 100)
        ax.set_xticks(range(3), METHODS)
        ax.set_ylabel(label)
        ax.set_ylim(bottom=0)
        if field == "coverage":
            ax.set_ylim(0, 105)
    fig.suptitle(title)
    fig.tight_layout()
    fig.savefig(output / "comparison.svg")
    fig.savefig(output / "comparison.png", dpi=150)
    plt.close(fig)
    fig, axes = plt.subplots(1, 2, figsize=(12, 4))
    for method in METHODS:
        rs = [r for r in tables["landmarks"] if r["method"] == method]
        axes[0].plot([r["semantic_id"] for r in rs],
                     [r["error_px_mean"] if r["error_px_mean"] is not None else math.nan for r in rs], label=method)
        regions = [name for name, _, _ in REGIONS]
        lookup = {r["region"]: r for r in tables["regions"] if r["method"] == method}
        axes[1].plot(range(7), [lookup[name]["error_px_mean"] if lookup[name]["error_px_mean"] is not None else math.nan
                                for name in regions], marker="o", label=method)
    axes[0].set_xlabel("Semantic ID")
    axes[1].set_xticks(range(7), regions, rotation=30, ha="right")
    for ax in axes:
        ax.set_ylabel("Mean error on valid pairs (px)")
        ax.legend()
    fig.suptitle(title + " - read coverage alongside errors")
    fig.tight_layout()
    fig.savefig(output / "errors.svg")
    fig.savefig(output / "errors.png", dpi=150)
    plt.close(fig)


def export_report(tables, metadata, output, plots=False):
    output = Path(output)
    require(not output.exists(), "Output already exists; refusing to overwrite")
    if plots:
        try:
            import matplotlib  # noqa: F401
        except ImportError as exc:
            raise ValueError("--plots requires an existing matplotlib installation; no auto-install") from exc
    output.mkdir(parents=True)
    is_r02 = metadata.get("schema") == "vf047-report-r02-v1"
    for name, rows in tables.items():
        if is_r02 and name == "summary":
            # Never export pooled cross-split accuracy in R02 summary.csv.
            rows = tables["splits"]
        with (output / f"{name}.csv").open("x", encoding="utf-8", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
            writer.writeheader()
            writer.writerows(rows)
    if is_r02:
        report = {**metadata, "summary_by_split": tables["splits"],
                  "splits": tables["splits"], "sequences": tables["sequences"]}
    else:
        report = {**metadata, "summary": tables["summary"]}
        if "splits" in tables:
            report["splits"] = tables["splits"]
            report["sequences"] = tables["sequences"]
    (output / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    synthetic = metadata["evidence_class"] == "synthetic-fixture"
    if is_r02:
        title = "Synthetic R02 evaluation — split-separated" if synthetic else "DMD R02 evaluation — split-separated"
        note = ("Synthetic R02 split-separated check only; no real accuracy or pilot results. Do not pool splits."
                if synthetic else
                "Lead-approved R02 protocol (S01/S02 dev, S03/S04 locked_eval, S05 eval_only); not mentor confirmed. Do not pool splits.")
        lines = ["# " + title, "", note, "",
                 "## Split breakdown (primary — never pool across splits)", "",
                 "| Method | Split | eligible | valid | coverage | NME micro | common NME micro | P95 (px) | PCK@5px | invalid normalizer |",
                 "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|"]
        for r in tables["splits"]:
            values = [r[k] for k in ("eligible_points", "valid_points", "coverage", "nme_micro",
                                     "common_nme_micro", "error_px_p95", "pck_5px", "invalid_normalizer_frame_faces")]
            lines.append(f"| {r['method']} | {r['split']} | " +
                         " | ".join("N/A" if v is None else f"{v:.6g}" for v in values) + " |")
        seq_splits = metadata.get("sequence_splits", {})
        lines.extend(["", "## Sequence breakdown", "",
                      "| Method | Sequence | Split | gold frames | eligible | coverage | NME micro | P95 (px) | PCK@5px |",
                      "|---|---|---|---:|---:|---:|---:|---:|---:|"])
        for r in tables["sequences"]:
            values = [r[k] for k in ("frame_faces", "eligible_points", "coverage", "nme_micro", "error_px_p95", "pck_5px")]
            lines.append(f"| {r['method']} | {r['sequence_id']} | {seq_splits.get(r['sequence_id'], '')} | " +
                         " | ".join("N/A" if v is None else f"{v:.6g}" for v in values) + " |")
        if metadata.get("sequences_without_gold"):
            lines.extend(["", "Sequences without gold targets (gold-based metrics reported as N/A): " +
                          ", ".join(f"{item['sequence_id']} ({item['split']})" for item in metadata["sequences_without_gold"])])
    else:
        title = "Synthetic evaluator check" if synthetic else "DMD dev evaluation"
        note = "Synthetic only; no real accuracy or pilot results." if synthetic else "Lead-approved internal dev protocol; not mentor confirmed. Not a pilot result."
        lines = ["# " + title, "", note, "",
                 "| Method | eligible | valid | coverage | NME micro | common NME micro | P95 (px) | PCK@5px |",
                 "|---|---:|---:|---:|---:|---:|---:|---:|"]
        for r in tables["summary"]:
            values = [r[k] for k in ("eligible_points", "valid_points", "coverage", "nme_micro",
                                     "common_nme_micro", "error_px_p95", "pck_5px")]
            lines.append("| " + r["method"] + " | " + " | ".join("N/A" if v is None else f"{v:.6g}" for v in values) + " |")
    (output / "summary.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    if plots:
        write_plots(tables, output, metadata["evidence_class"], r02=is_r02)
    checksums = [f"{sha256(path.read_bytes())}  {path.name}" for path in sorted(output.iterdir())]
    (output / "checksums.sha256").write_text("\n".join(checksums) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--plots", action="store_true", help="Use already installed matplotlib, no network")
    parser.add_argument("--score-dev", action="store_true", help="Explicitly score reviewed r02 dev gold; never bypass review")
    parser.add_argument("--score-r02", action="store_true", help="Explicitly score reviewed R02 evaluation gold; never bypass review")
    parser.add_argument("--trusted-spec-sha256", help="Independent Lead-confirmed SHA256 of trusted-round-spec.v1.json (required for real DMD R02)")
    args = parser.parse_args()
    try:
        header = read_json(args.manifest.read_bytes())
        require(isinstance(header, dict), "Expected evaluator manifest object")
        schema = header.get("schema")
        if header.get("evidence_class") == "authorized-local-dmd":
            if schema == "vf047-evaluation-r02-v1":
                require(args.score_r02,
                        "Real R02 scoring requires --score-r02 after reviewed gold handoff; use dmd_intake.py for prediction-only validation")
            else:
                require(args.score_dev,
                        "Real scoring requires --score-dev after reviewed r02 handoff; use dmd_intake.py for prediction-only validation")
        gold, predictions, seeds, metadata = load_inputs(args.manifest, expected_spec_sha256=args.trusted_spec_sha256)
        tables = evaluate(gold, predictions, seeds, splits=metadata.get("sequence_splits"))
        export_report(tables, metadata, args.output, args.plots)
    except (ValueError, KeyError, TypeError, OSError) as exc:
        parser.exit(2, f"Evaluation refused: {exc}\n")
    out_summary = tables["splits"] if metadata.get("schema") == "vf047-report-r02-v1" else tables["summary"]
    print(json.dumps({"evidence_class": metadata["evidence_class"], "output": str(args.output),
                      "summary": out_summary}, allow_nan=False, indent=2))


if __name__ == "__main__":
    main()
