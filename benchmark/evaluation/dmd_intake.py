"""Read-only dev intake. Prediction validation never opens gold or calls a tracker.

Manifest v2 is evaluator-local, not a shared tracker/CVAT contract. Trust comes
from Lead's pinned handoff and independent review evidence, not from this JSON
being a signature. See BENCHMARK.md for the supported release/review metadata.
"""
from __future__ import annotations

import argparse
import copy
import csv
import io
import json
import re
import subprocess
from datetime import datetime
from pathlib import Path

from evaluator import (METHODS, NORMALIZER, checked_bytes, child, finite,
                       index_objects, integer, read_json, require, sha256)

DEV_NORMALIZER = {"id": NORMALIZER, "approval_status": "lead_approved_dev",
                  "approved_by": "PHai237", "approved_on": "2026-12-06",
                  "scope": "dev", "mentor_confirmed": False}
R02_SPLITS = ("dev", "locked_eval", "eval_only")
R02_REQUIRED_SEQUENCES = ("S01", "S02", "S03", "S04", "S05")
LOCKED_SEQUENCE_SPLITS = {"S01": "dev", "S02": "dev", "S03": "locked_eval",
                          "S04": "locked_eval", "S05": "eval_only"}
R02_PROTOCOL = {"id": "vf047-r02-protocol-v1", "normalizer_id": NORMALIZER,
                "pck_threshold_px": 5.0, "pck_visibility_scope": "visible_eligible",
                "pck_lost_counts_as_fail": True, "pixel_percentiles": ["median", "p95"],
                "approval_status": "lead_approved_r02", "approved_by": "PHai237",
                "approved_on": "2026-12-09", "splits": LOCKED_SEQUENCE_SPLITS,
                "mentor_confirmed": False}


def digest(value, length=64):
    return isinstance(value, str) and re.fullmatch(r"[0-9a-f]{%d}" % length, value) is not None


def artifact(root, ref):
    require(isinstance(ref, dict), "Missing pinned artifact descriptor")
    return checked_bytes(root, ref["file"], ref["sha256"])


def js_hash(value):
    """Match producer JSON.stringify numbers exactly, including integer-valued floats.

    Node's standard crypto/JSON only; no tracker imports, network or installations.
    """
    script = "const fs=require('node:fs'),c=require('node:crypto');process.stdout.write(c.createHash('sha256').update(JSON.stringify(JSON.parse(fs.readFileSync(0,'utf8')))).digest('hex'));"
    try:
        run = subprocess.run(["node", "-e", script], input=json.dumps(value, ensure_ascii=False, allow_nan=False),
                             text=True, encoding="utf-8", capture_output=True, check=True, timeout=15)
    except (OSError, subprocess.SubprocessError) as exc:
        raise ValueError("Existing Node is required for exact producer semantic/config SHA256") from exc
    require(digest(run.stdout), "Invalid semantic digest response")
    return run.stdout


def semantic_hash(obj):
    pts = obj["points"]
    return js_hash(["vf50", obj["width"], obj["height"], [[obj["key"][2],
                    [[i, p["x"], p["y"], p["visibility"]] for i, p in sorted(pts.items())]]]])


def open_manifest(path):
    path = Path(path).resolve()
    raw = path.read_bytes()
    manifest = read_json(raw)
    require(isinstance(manifest, dict) and manifest.get("schema") == "vf047-evaluation-v2", "Expected evaluator manifest v2")
    require(manifest.get("evidence_class") in ("authorized-local-dmd", "synthetic-fixture"), "Unsupported evidence class")
    require(manifest.get("split") == "dev" and manifest.get("normalizer") == DEV_NORMALIZER,
            "Only the exact Lead-approved initial dev protocol is authorized")
    require(manifest.get("prediction_freeze_revision") == "r2", "Expected freeze revision r2")
    require(isinstance(manifest.get("freezes"), list) and manifest["freezes"], "Missing freezes")
    return path.parent, manifest, sha256(raw)


def check_timestamp(value):
    require(isinstance(value, str), "Missing review timestamp")
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValueError("Invalid review timestamp") from exc
    require(parsed.tzinfo is not None, "Review timestamp needs timezone")


def has_identity(text, identity):
    return isinstance(text, str) and re.search(r"(?<![a-z0-9_-])" + re.escape(identity) + r"(?![a-z0-9_-])", text, re.I) is not None


def reviewed_xml_gold(root, entry, allowed_batch_revisions=("r02",)):
    """Bind an actual human decision to the whole conversion request first.

    XML is the authoritative export here, not a fabricated native JSON. Source
    annotation r3/r2/r02/Sxx-BP1-YYYYMMDD-rNN and evaluation batch revision are
    separate identities.
    """
    from gold_xml import CONVERTER, SOURCE_FORMAT, check_source_manifest, convert
    batch_rev = entry.get("revision")
    require(batch_rev in allowed_batch_revisions and entry.get("review_status") == "reviewed",
            "Gold batch revision/review missing; labels not opened")
    request = read_json(artifact(root, entry["review_request"]))
    decision = read_json(artifact(root, entry["decision"]))
    require(request.get("schema") == "vf047-gold-review-request-v1" and request.get("batch_revision") == batch_rev
            and request.get("guideline") == "VF50-BP1" and request.get("converter") == CONVERTER
            and request.get("source_format") == SOURCE_FORMAT and request.get("frame_index_kind") == "original",
            "Gold request protocol mismatch; labels not opened")
    require(decision.get("schema") == "vf047-gold-review-decision-v1" and decision.get("decision") == "reviewed"
            and decision.get("checked_twice") is True and decision.get("request_sha256") == entry["review_request"]["sha256"],
            "Independent gold review missing/request hash mismatch; labels not opened")
    check_timestamp(decision.get("reviewed_at"))
    for key in ("sequence_id", "original_frames", "source_annotation_revision", "annotation_revision", "annotator_id", "reviewer_id"):
        require(entry.get(key) == request.get(key) and entry.get(key) is not None,
                f"Gold {key} differs from reviewed request; labels not opened")
    annotator, reviewer = request["annotator_id"], request["reviewer_id"]
    require(isinstance(annotator, str) and annotator.strip() and isinstance(reviewer, str) and reviewer.strip()
            and annotator.strip().casefold() != reviewer.strip().casefold()
            and decision.get("reviewer_id") == reviewer and decision.get("annotator_id") == annotator,
            "Gold independent review identities mismatch; labels not opened")
    require(request["annotation_revision"] == "xml-sha256:" + request["artifacts"]["xml"]["sha256"],
            "Gold annotation revision/hash mismatch; labels not opened")
    expected = request["original_frames"]
    require(isinstance(expected, list) and expected and all(integer(f) for f in expected)
            and expected == sorted(set(expected)), "Gold reviewed frame set invalid")
    # Source labels are read only after the entire request and real decision pass.
    artifacts = request["artifacts"]
    require(set(artifacts) in ({"xml", "mapping", "source_manifest", "normalized"},
                              {"xml", "mapping", "source_manifest", "source_native", "normalized"}), "Gold source artifacts incomplete")
    request_dir = child(root, entry["review_request"]["file"]).parent
    data = {key: artifact(request_dir, ref) for key, ref in artifacts.items()}
    check_source_manifest(data["source_manifest"], data["xml"], data["mapping"], request["sequence_id"], request["source_annotation_revision"])
    require(entry.get("frame_index_kind") == "original", "Gold normalized index must be original")
    converted = convert(data["xml"], data["mapping"], request["sequence_id"], expected,
                        request["source_annotation_revision"], request["face_id"])
    normalized = read_json(data["normalized"])
    require(normalized == converted, "Gold normalized artifact differs from deterministic XML conversion")
    return normalized, index_objects(normalized), request


def reviewed_bundle(root, entry, kind, allowed_batch_revisions=("r02",)):
    """Review metadata/decision are read and checked BEFORE annotation bytes.

    Supports existing seed release manifests. New gold r02/R02 releases use the same
    fields plus release_revision and original_frames. Never creates approvals.
    """
    require(entry.get("review_status") == "reviewed", f"{kind}: missing independent review; labels not opened")
    if kind == "gold" and entry.get("source_format") == "cvat-images-xml-v1":
        return reviewed_xml_gold(root, entry, allowed_batch_revisions=allowed_batch_revisions)
    revision = entry.get("revision")
    require(revision in allowed_batch_revisions if kind == "gold" else isinstance(revision, str) and revision,
            f"{kind}: wrong release revision; labels not opened")
    annotator, reviewer = entry.get("annotator_id"), entry.get("reviewer_id")
    require(isinstance(annotator, str) and annotator.strip() and isinstance(reviewer, str) and reviewer.strip()
            and annotator.strip().casefold() != reviewer.strip().casefold(), f"{kind}: reviewer must differ from annotator")
    release = read_json(artifact(root, entry["release"]))
    require(release.get("review_status") == "reviewed" and release.get("guideline") == "VF50-BP1"
            and release.get("checked_twice") is True, f"{kind}: release not reviewed BP1; labels not opened")
    require(has_identity(release.get("annotator"), annotator) and has_identity(release.get("reviewer"), reviewer),
            f"{kind}: canonical identities do not match review release")
    require(release.get("source_revision") == entry.get("annotation_revision")
            == "native-sha256:" + release.get("native_annotation_sha256", ""), f"{kind}: annotation revision mismatch")
    require(release.get("sequence_id") == entry.get("sequence_id"), f"{kind}: review sequence mismatch")
    if kind == "gold":
        require(release.get("release_revision") == "r02" and release.get("original_frames") == entry.get("original_frames"),
                "Gold release r02/frame set mismatch; labels not opened")
    else:
        require(release.get("seed_approved") is True and release.get("original_frame") == entry.get("original_frame"),
                "Seed review frame/approval mismatch")
    check_timestamp(release.get("reviewed_at"))
    require(release.get("review_decision_sha256") == entry["decision"]["sha256"], "Review decision not bound to release")
    decision = read_json(artifact(root, entry["decision"]))
    require(decision.get("decision") == "reviewed" and decision.get("checked_twice") is True
            and decision.get("guideline") == "VF50-BP1" and decision.get("sequence_id") == entry["sequence_id"]
            and has_identity(decision.get("reviewer"), reviewer), "Independent review decision missing/invalid; labels not opened")
    require(decision.get("reviewed_at") == release["reviewed_at"]
            and decision.get("source_annotation_sha256") == release["native_annotation_sha256"]
            and decision.get("xml_sha256") == release.get("xml_sha256"), "Review decision artifact/revision mismatch")
    for ref, hash_key in (("native", "native_annotation_sha256"), ("xml", "xml_sha256"), ("normalized", "normalized_sha256")):
        require(entry[ref]["sha256"] == release.get(hash_key) and digest(entry[ref]["sha256"]), "Release artifact SHA256 mismatch")
    # All metadata/review checks above are completed before any label is opened.
    artifact(root, entry["native"])
    artifact(root, entry["xml"])
    normalized = read_json(artifact(root, entry["normalized"]))
    require(entry.get("frame_index_kind") in ("original", "cvat"), "Explicit normalized frame index kind required")
    if entry["frame_index_kind"] == "cvat":
        # Existing reviewed seed releases store local CVAT frame 0. The released
        # metadata binds that index to its original image/frame. Adapt in RAM only.
        require(kind == "seed" and len(normalized) == 1
                and normalized[0]["frame_index"] == release["cvat_frame_index"]
                and normalized[0]["image_id"] == release["filename"], "Reviewed seed local/original frame mapping mismatch")
        normalized = copy.deepcopy(normalized)
        normalized[0]["frame_index"] = release["original_frame"]
    objects = index_objects(normalized)
    expected = entry["original_frames"] if kind == "gold" else [entry["original_frame"]]
    require(isinstance(expected, list) and expected and all(integer(i) for i in expected)
            and expected == sorted(set(expected)), "Invalid approved frame set")
    require({(k[0], k[1]) for k in objects} == {(entry["sequence_id"], i) for i in expected}
            and len(objects) == len(expected), "Reviewed normalized frame/face set mismatch")
    for raw in normalized:
        require(raw.get("guideline", "VF50-BP1") == "VF50-BP1" and raw.get("review_status", "reviewed") == "reviewed",
                "Normalized labels contradict approved metadata")
    return normalized, objects, release


def config_differences(left, right, prefix=""):
    result = []
    for key in sorted(set(left) | set(right)):
        path = prefix + key
        if key not in left or key not in right:
            result.append({"path": path, "M1": left.get(key), "M2": right.get(key)})
        elif isinstance(left[key], dict) and isinstance(right[key], dict):
            result.extend(config_differences(left[key], right[key], path + "."))
        elif left[key] != right[key]:
            result.append({"path": path, "M1": left[key], "M2": right[key]})
    return result


def check_mapping(root, entry, freeze):
    require(entry["mapping"]["sha256"] == freeze["input_mapping_sha256"], "Mapping SHA256 not bound to freeze")
    rows = list(csv.DictReader(io.StringIO(artifact(root, entry["mapping"]).decode("utf-8-sig"))))
    selected = [r for r in rows if r["sequence_id"] == freeze["batch_sequence"]]
    require(len(selected) == len(freeze["input_frames"]), "Mapping missing frames")
    selected.sort(key=lambda r: int(r["cvat_frame_index"]))
    for cvat, (row, frozen) in enumerate(zip(selected, freeze["input_frames"])):
        require(int(row["cvat_frame_index"]) == cvat and int(row["original_frame"]) == frozen["original_frame"]
                and row["filename"] == frozen["filename"]
                and row.get("png_sha256", row.get("sha256")) == frozen["png_sha256"], "Mapping CVAT/original/image/SHA256 mismatch")
        require(int(row["width"]) == entry["width"] and int(row["height"]) == entry["height"], "Mapping dimensions mismatch")


def check_lineage(rows, objects, freeze, method, entry):
    require(isinstance(rows, list) and len(rows) == len(objects), "Missing lineage frames")
    by_frame = {}
    sequence = freeze["batch_sequence"]
    seed_original = freeze["input_frames"][0]["original_frame"]
    revision = freeze["seed"]["revision"]
    cfg = freeze["methods"][method]
    for row in rows:
        cvat = row["target"]["frameIndex"]
        require(integer(cvat) and cvat > 0 and cvat not in by_frame, "Invalid/duplicate lineage target")
        by_frame[cvat] = row
    previous_lost = set()
    reasons_allowed = {"seed-outside", "edge", "tracker-lost", "fb-inconsistent", "ambiguous", "step-failed"}
    for obj in sorted(objects, key=lambda o: o["frame_index"]):
        cvat = obj["frame_index"]
        require(cvat in by_frame, "Missing lineage target")
        row, lineage = by_frame[cvat], by_frame[cvat]["lineage"]
        previous_original = freeze["input_frames"][cvat - 1]["original_frame"]
        require(row["target"] == {"sequenceId": sequence, "frameIndex": cvat, "revision": revision}
                and row["target_original_frame"] == obj["original_frame"]
                and row["image_id"] == obj["image_id"], "Lineage target/revision/mapping mismatch")
        require(row["source_draft_key"] == {"sequenceId": sequence, "frameIndex": cvat - 1, "revision": revision}
                and row["source_frame_index"] == lineage["parentOriginalFrame"] == previous_original,
                "Lineage parent/revision mismatch")
        require(lineage["humanSeed"] == {"sequenceId": sequence, "originalFrame": seed_original,
                                         "cvatFrame": 0, "contentHash": entry["seed_content_hash"]}, "Lineage seed mismatch")
        require(integer(lineage["hops"]) and integer(lineage["generation"])
                and lineage["method"] == method and lineage["algorithm"] == cfg["algorithm"]
                and lineage["configHash"] == cfg["config_hash"] and lineage["hops"] == cvat
                and lineage["generation"] == 1, "Lineage method/config/hops/generation mismatch; open-loop only")
        require(finite(row["runtime_ms"]) and row["runtime_ms"] >= 0, "Invalid frozen runtime")
        lost = {p["semantic_id"] for p in obj["points"] if p["state"] == "lost"}
        require(previous_lost <= lost, "Lost point recovered without authorized open-loop recovery")
        previous_lost = lost
        reasons = row["loss_reasons"]
        require(isinstance(reasons, list) and len(reasons) == len(lost)
                and {r["semanticId"] for r in reasons} == lost
                and all(r["faceId"] == obj["face_id"] and r["reason"] in reasons_allowed for r in reasons),
                "Lineage loss reasons/IDs mismatch")


def check_original_prediction(obj):
    raw = obj.get("original_prediction")
    require(isinstance(raw, list) and len(raw) == 50, "Missing immutable original prediction")
    by_id = {}
    for p in raw:
        sid, x, y = p.get("semantic_id"), p.get("x"), p.get("y")
        require(integer(sid) and sid < 50 and sid not in by_id and p.get("face_id") == obj["face_id"], "Original prediction semantic/face mismatch")
        require((x is None) == (y is None) and (x is None or finite(x) and finite(y)), "Invalid original coordinates")
        require(p.get("state") in ("proposed", "lost") and (p["state"] == "lost") == (x is None)
                and p.get("visibility") == "unknown", "Invalid original prediction state")
        by_id[sid] = p
    for final in obj["points"]:
        if final["state"] == "proposed":
            p = by_id[final["semantic_id"]]
            require(p["state"] == "proposed" and (p["x"], p["y"]) == (final["x"], final["y"]),
                    "Normalized proposal differs from immutable original")


def validate_predictions(path):
    """Validate freeze bytes, config, mapping and lineage WITHOUT touching gold."""
    root, manifest, manifest_sha = open_manifest(path)
    predictions, seeds, mappings, audit = {m: [] for m in METHODS}, {}, {}, []
    for entry in manifest["freezes"]:
        require(entry.get("revision") == "r2", "Wrong freeze revision")
        folder = child(root, entry["directory"])
        freeze = read_json(checked_bytes(folder, "freeze.json", entry["sha256"]))
        require(freeze.get("schema") == "vf046-offline-freeze-v1" and freeze.get("guideline") == "VF50-BP1"
                and freeze.get("evidence_class") == manifest["evidence_class"], "Wrong freeze evidence/schema/guideline")
        sequence = freeze["batch_sequence"]
        require(sequence == entry["sequence_id"] and sequence not in seeds, "Wrong/duplicate sequence")
        require(freeze.get("source_head") == entry["source_head"] and digest(entry["source_head"], 40)
                and freeze.get("source_worktree_modified") == [], "Unpinned or dirty producer source revision")
        require(freeze["methods"] == entry["methods"] and set(freeze["methods"]) == set(METHODS), "Effective method/config revision mismatch")
        for config in freeze["methods"].values():
            require(digest(config["config_hash"]) and js_hash(config["effective_config"]) == config["config_hash"], "Effective config SHA256 mismatch")
        for field in ("input_mapping_sha256", "input_status_sha256", "input_taxonomy_sha256",
                      "input_checksums_manifest_sha256", "guideline_config_sha256"):
            require(digest(freeze[field]), "Malformed frozen input provenance SHA256")
        for hashes in (freeze["source_sha256"], freeze["build_provenance"]["compiled_runtime_sha256"]):
            require(isinstance(hashes, dict) and hashes and all(digest(h) for h in hashes.values()), "Missing source/runtime provenance hashes")
        require(freeze["seed"]["review_status"] == "reviewed" and freeze["seed"] == entry["frozen_seed"]
                and digest(entry["seed_content_hash"]), "Seed revision/status/hash mismatch")
        frames = freeze["input_frames"]
        require(len(frames) == entry["expected_frames"] and len(frames) > 1, "Missing input frames")
        originals = [f["original_frame"] for f in frames]
        require(all(integer(f) for f in originals) and originals == list(range(originals[0], originals[0] + len(frames)))
                and freeze["original_frame_range"] == [originals[0], originals[-1]], "Noncontiguous original mapping/range")
        require(len({f["filename"] for f in frames}) == len(frames) and all(digest(f["png_sha256"]) for f in frames), "Invalid mapped image hash/identity")
        check_mapping(root, entry, freeze)
        require(freeze["output_checksums_file"] == "checksums.sha256", "Wrong checksum manifest")
        checks = checked_bytes(folder, "checksums.sha256", entry["checksums_sha256"])
        artifacts = {}
        for line in checks.decode("utf-8").splitlines():
            h, name = line.split("  ", 1)
            require(name not in artifacts, "Duplicate checksum filename")
            artifacts[name] = checked_bytes(folder, name, h)
        require("freeze.json" in artifacts and sha256(artifacts["freeze.json"]) == entry["sha256"], "Unchecksummed freeze")
        run = read_json(artifacts[f"run_{sequence}.json"])
        require(run["status"] == "complete" and run["sequence"] == sequence and run["evidence_class"] == manifest["evidence_class"]
                and run["frames"] == len(frames) and run["originalFrameRange"] == freeze["original_frame_range"]
                and set(run["methods"]) == set(METHODS), "Incomplete/wrong run summary")
        require(run["seedRevision"] == freeze["seed"]["revision"] and run["seedSha256"] == freeze["seed"]["file_sha256"], "Run seed revision/hash mismatch")
        shared = None
        for method in METHODS:
            info, cfg = run["algorithms"][method], freeze["methods"][method]
            require(info["config_hash"] == cfg["config_hash"] and info["algorithm_version"] == cfg["algorithm"], "Run/freeze config mismatch")
            objects = read_json(artifacts[info["prediction_file"]])
            indexed = index_objects(objects, True)
            require(len(indexed) == info["frames"] == len(frames) - 1, "Missing prediction frames")
            require(len({k[2] for k in indexed}) == 1, "Driver changed in frozen sequence")
            seen = set()
            for obj in objects:
                cvat = obj["frame_index"]
                require(integer(cvat) and 0 < cvat < len(frames) and cvat not in seen, "Invalid/duplicate CVAT frame")
                seen.add(cvat)
                require(obj["sequence_id"] == sequence and obj["original_frame"] == originals[cvat]
                        and obj["image_id"] == frames[cvat]["filename"] and obj["width"] == entry["width"] and obj["height"] == entry["height"], "Prediction mapping/image/dimensions mismatch")
                require(all(p["visibility"] == "unknown" for p in obj["points"]), "Frozen tracker visibility must remain unknown")
                check_original_prediction(obj)
            require(seen == set(range(1, len(frames))), "Missing target frame")
            metadata = {k: (o["image_id"], o["width"], o["height"]) for k, o in indexed.items()}
            require(shared is None or shared == metadata, "Method target/driver identities differ")
            shared = metadata
            proposed = sum(p["state"] == "proposed" for o in objects for p in o["points"])
            require(info["total_landmark_slots"] == len(objects) * 50 and info["proposed"] == proposed
                    and info["lost"] == len(objects) * 50 - proposed, "Frozen point counts mismatch")
            require(info["lineage_file"] in artifacts, "Missing checksummed lineage")
            check_lineage(read_json(artifacts[info["lineage_file"]]), objects, freeze, method, entry)
            predictions[method].extend(objects)
        left, right = (dict(freeze["methods"][m]["effective_config"]) for m in ("M1", "M2"))
        for config in (left, right):
            config.pop("algorithm", None)
            config.pop("method", None)
        differences = config_differences(left, right)
        require(differences == entry["declared_m1_m2_differences"], "Undeclared M1/M2 configuration difference")
        seeds[sequence] = originals[0]
        mappings[sequence] = {f["original_frame"]: f["filename"] for f in frames}
        audit.append({"sequence_id": sequence, "frame_count": len(frames), "target_count_per_method": len(frames) - 1,
                      "freeze_sha256": entry["sha256"], "checksums_sha256": entry["checksums_sha256"],
                      "source_head": entry["source_head"], "methods": entry["methods"],
                      "m1_m2_non_identity_config_differences": differences,
                      "producer_source_runtime": "hashes pinned from freeze; build not rerun"})
    return root, manifest, manifest_sha, predictions, seeds, mappings, audit


def check_seed_bundles(root, manifest, predictions, seeds, require_runner=True):
    require({s["sequence_id"] for s in manifest["seeds"]} == set(seeds)
            and len(manifest["seeds"]) == len(seeds), "Missing/duplicate reviewed seed bundle")
    statuses = []
    for entry in manifest["seeds"]:
        normalized, indexed, release = reviewed_bundle(root, entry, "seed")
        sequence = entry["sequence_id"]
        freeze_entry = next(f for f in manifest["freezes"] if f["sequence_id"] == sequence)
        seed = next(iter(indexed.values()))
        require(seed["key"][1] == seeds[sequence] and seed["image_id"] == entry["image_id"]
                and seed["width"] == freeze_entry["width"] and seed["height"] == freeze_entry["height"], "Reviewed seed identity/dimensions mismatch")
        require(release["source_revision"] == freeze_entry["frozen_seed"]["revision"]
                and semantic_hash(seed) == freeze_entry["seed_content_hash"], "Reviewed seed semantic hash/revision differs from lineage")
        # Producer seed bytes are a separate artifact from reviewed normalized bytes.
        # No reconstruction or substitution is allowed when the exact file is absent.
        require(entry["runner_seed"]["sha256"] == freeze_entry["frozen_seed"]["file_sha256"], "Producer seed file SHA256 mismatch")
        runner_present = child(root, entry["runner_seed"]["file"]).is_file()
        if require_runner or runner_present:
            raw = read_json(artifact(root, entry["runner_seed"]))
            require(raw["revision"] == release["source_revision"] and raw["review_status"] == "reviewed"
                    and raw["guideline"] == "VF50-BP1", "Producer seed metadata mismatch")
            parsed = index_objects([raw])
            require(parsed == indexed, "Producer seed does not match independently reviewed normalized labels")
        for obj in predictions["M0"]:
            if obj["sequence_id"] == sequence:
                require(obj["face_id"] == seed["key"][2], "Seed/prediction driver mismatch")
                for p in obj["points"]:
                    reference = seed["points"][p["semantic_id"]]
                    require((p["x"], p["y"]) == (reference["x"], reference["y"]), "M0 differs from reviewed seed")
        statuses.append({"sequence_id": sequence, "independent_seed_review": "verified",
                         "semantic_seed_lineage_match": "verified",
                         "producer_seed_bytes": "verified" if runner_present else "not_received"})
    return statuses


def load_reviewed_inputs(path):
    root, manifest, manifest_sha, predictions, seeds, mappings, audit = validate_predictions(path)
    gold_meta = manifest.get("gold", {})
    require(gold_meta.get("revision") == "r02" and gold_meta.get("review_status") == "reviewed"
            and gold_meta.get("files"), "Gold r02 independently reviewed handoff missing; gold not opened")
    # Preflight all entries first: never open an earlier gold file when any release
    # in the batch is explicitly pending/needs-correction/wrong revision.
    require(all(g.get("revision") == "r02" and g.get("review_status") == "reviewed" for g in gold_meta["files"]),
            "Gold batch contains unapproved/wrong revision labels; gold not opened")
    check_seed_bundles(root, manifest, predictions, seeds)
    gold, hashes = [], []
    for entry in gold_meta["files"]:
        normalized, objects, review = reviewed_bundle(root, entry, "gold")
        for (sequence, frame, _), obj in objects.items():
            require(sequence in mappings and frame != seeds[sequence] and mappings[sequence].get(frame) == obj["image_id"], "Gold mapping/seed/frame mismatch")
        if entry.get("source_format") == "cvat-images-xml-v1":
            freeze_entry = next(f for f in manifest["freezes"] if f["sequence_id"] == entry["sequence_id"])
            frozen_mapping = list(csv.DictReader(io.StringIO(artifact(root, freeze_entry["mapping"]).decode("utf-8-sig"))))
            request_dir = child(root, entry["review_request"]["file"]).parent
            gold_mapping = list(csv.DictReader(io.StringIO(artifact(request_dir, review["artifacts"]["mapping"]).decode("utf-8-sig"))))
            for row in gold_mapping:
                if row["sequence_id"] != entry["sequence_id"]:
                    continue
                matches = [r for r in frozen_mapping if r["sequence_id"] == row["sequence_id"] and r["original_frame"] == row["original_frame"]]
                require(len(matches) == 1 and all(matches[0][k] == row[k] for k in
                        ("filename", "width", "height", "png_sha256")), "Gold/freeze mapping image SHA/dimensions mismatch")
            hashes.append({"source_annotation_revision": entry["source_annotation_revision"],
                           "annotation_revision": entry["annotation_revision"], "review_request_sha256": entry["review_request"]["sha256"],
                           "decision_sha256": entry["decision"]["sha256"], "artifacts": review["artifacts"]})
        else:
            hashes.append({"normalized_sha256": entry["normalized"]["sha256"],
                           "release_sha256": entry["release"]["sha256"], "decision_sha256": entry["decision"]["sha256"]})
        gold.extend(normalized)
    index_objects(gold)  # Reject overlapping releases/duplicate frame-faces.
    if any(g.get("source_format") == "cvat-images-xml-v1" for g in gold_meta["files"]):
        expected = gold_meta.get("expected_frame_set")
        require(isinstance(expected, list) and expected and all(isinstance(k, list) and len(k) == 2 and
                isinstance(k[0], str) and integer(k[1]) for k in expected), "Missing expected gold frame set")
        actual = [(o["sequence_id"], o["frame_index"]) for o in gold]
        require(len(actual) == len(expected) == len(set(map(tuple, expected))) and set(actual) == set(map(tuple, expected)),
                "Incomplete/extra gold batch frame set")
    metadata = {"schema": "vf047-report-v2", "evidence_class": manifest["evidence_class"], "split": "dev",
                "normalizer": DEV_NORMALIZER, "manifest_sha256": manifest_sha, "gold_revision": "r02",
                "gold_artifacts": hashes, "prediction_freeze_revision": "r2", "freezes": audit,
                "note": "Internal initial dev experiment, not mentor confirmed; not pilot correction/time results."}
    return gold, predictions, seeds, metadata


def open_r02_manifest(path):
    path = Path(path).resolve()
    raw = path.read_bytes()
    manifest = read_json(raw)
    require(isinstance(manifest, dict) and manifest.get("schema") == "vf047-evaluation-r02-v1",
            "Expected R02 evaluator manifest vf047-evaluation-r02-v1")
    require(manifest.get("evidence_class") in ("authorized-local-dmd", "synthetic-fixture"),
            "Unsupported evidence class")
    require(isinstance(manifest.get("round_id"), str) and manifest["round_id"].strip(),
            "Missing R02 round_id")
    require(manifest.get("normalizer") == DEV_NORMALIZER,
            "Only the locked eye-corner-midpoints-v1 normalizer protocol is authorized")
    require(manifest.get("protocol") == R02_PROTOCOL,
            "R02 evaluation requires the exact Lead-approved R02 protocol binding")
    require(isinstance(manifest.get("sequences"), list) and manifest["sequences"],
            "Missing R02 sequences")
    return path.parent, manifest, sha256(raw)


def _check_tracking_manifest(root, mf, freeze, summary, approval, round_id, sequence, method, evidence_class, entry):
    tm_ref = mf.get("tracking_manifest")
    tm_bytes = artifact(root, tm_ref)
    require(freeze.get("manifest_sha256") == tm_ref["sha256"],
            f"{sequence}/{method}: freeze manifest_sha256 differs from pinned tracking_manifest")
    tm = read_json(tm_bytes)
    require(isinstance(tm, dict), f"{sequence}/{method}: malformed tracking_manifest")
    require(tm.get("round_id") == round_id and freeze.get("round_id") == round_id,
            f"{sequence}/{method}: round_id mismatch with locked R02 handoff")
    require(tm.get("sequence_id") == sequence and tm.get("evidence_class") == evidence_class,
            f"{sequence}/{method}: tracking_manifest sequence/evidence mismatch")
    expected_out_rev = mf.get("output_revision")
    require(isinstance(expected_out_rev, str) and expected_out_rev.strip()
            and tm.get("output_revision") == expected_out_rev
            and summary.get("output_revision") == expected_out_rev,
            f"{sequence}/{method}: output_revision mismatch with locked R02 handoff")
    require(tm.get("taxonomy") == freeze.get("taxonomy")
            and tm.get("taxonomy", {}).get("guideline") == "VF50-BP1",
            f"{sequence}/{method}: tracking_manifest taxonomy mismatch")
    tm_algo = tm.get("algorithm", {})
    require(tm_algo.get("method") == method
            and tm_algo.get("candidate_id") == approval["candidate_id"]
            and tm_algo.get("algorithm_id") == approval["algorithm_id"]
            and tm_algo.get("config_sha256") == approval["config_sha256"]
            and tm_algo.get("effective_config") == approval["effective_config"]
            and tm_algo.get("source_sha256") == approval["source_sha256"],
            f"{sequence}/{method}: tracking_manifest algorithm/source differs from approval")
    tm_seed = tm.get("reviewed_seed", {})
    require(tm_seed.get("revision") == freeze["seed"]["revision"]
            and tm_seed.get("status") == freeze["seed"]["review_status"]
            and tm_seed.get("sha256") == freeze["seed"]["sha256"],
            f"{sequence}/{method}: tracking_manifest seed differs from freeze")
    tm_frames = tm.get("frames")
    require(isinstance(tm_frames, list) and len(tm_frames) == len(freeze["input_frames"]),
            f"{sequence}/{method}: tracking_manifest frame count mismatch")
    for tf, ff in zip(tm_frames, freeze["input_frames"]):
        require(tf.get("frame_id") == ff["frame_id"]
                and tf.get("frame_index") == ff["frame_index"]
                and tf.get("original_frame") == ff["original_frame"]
                and tf.get("sha256") == ff["sha256"]
                and tf.get("width") == entry["width"] and tf.get("height") == entry["height"],
                f"{sequence}/{method}: tracking_manifest frames differ from freeze")
    return tm


def _check_manifest_approval(root, ref, freeze, method, evidence_class):
    approval = read_json(artifact(root, ref))
    require(freeze.get("approved_config_sha256") == ref["sha256"],
            f"{method}: freeze approved_config_sha256 mismatch")
    require(approval.get("schema") == "vf046-approved-config-v1" and approval.get("method") == method,
            f"{method}: invalid approved config schema/method")
    algo = freeze["algorithm"]
    require(approval.get("candidate_id") == algo.get("candidate_id")
            and approval.get("algorithm_id") == algo.get("algorithm_id")
            and approval.get("effective_config") == algo.get("effective_config")
            and approval.get("config_sha256") == algo.get("config_sha256")
            and digest(algo.get("config_sha256"))
            and js_hash(algo["effective_config"]) == algo["config_sha256"],
            f"{method}: approved config/algorithm/hash mismatch")
    require(approval.get("source_head") == freeze.get("source_head") and digest(freeze.get("source_head"), 40),
            f"{method}: approved source_head mismatch")
    for a_key, f_key in (("source_sha256", "source_provenance"), ("runtime_sha256", "runtime_provenance")):
        hashes = freeze.get(f_key)
        require(isinstance(hashes, dict) and hashes and all(digest(h) for h in hashes.values())
                and approval.get(a_key) == hashes, f"{method}: {f_key} mismatch with approval")
    is_synthetic = evidence_class == "synthetic-fixture"
    require(approval.get("synthetic_only") is is_synthetic,
            f"{method}: approval synthetic_only conflicts with evidence_class")
    if not is_synthetic:
        for key in ("approval_id", "approved_by", "approved_at"):
            require(isinstance(approval.get(key), str) and approval[key].strip(),
                    f"{method}: missing real-data Lead approval metadata ({key})")
    return approval


def _check_r02_mapping(root, entry, input_frames):
    rows = list(csv.DictReader(io.StringIO(artifact(root, entry["mapping"]).decode("utf-8-sig"))))
    selected = [r for r in rows if r["sequence_id"] == entry["sequence_id"]]
    require(len(selected) == len(input_frames), "R02 mapping missing frames")
    selected.sort(key=lambda r: int(r["cvat_frame_index"]))
    by_orig = {}
    for cvat, (row, frozen) in enumerate(zip(selected, input_frames)):
        require(int(row["cvat_frame_index"]) == cvat == frozen["frame_index"]
                and int(row["original_frame"]) == frozen["original_frame"]
                and row["filename"] == frozen["frame_id"]
                and row.get("png_sha256", row.get("sha256")) == frozen["sha256"],
                "R02 mapping CVAT/original/frame_id/SHA256 mismatch")
        require(int(row["width"]) == entry["width"] and int(row["height"]) == entry["height"],
                "R02 mapping dimensions mismatch")
        by_orig[frozen["original_frame"]] = row
    return by_orig


def _check_r02_lineage(rows, objects, freeze, method, seed_content_hash):
    require(isinstance(rows, list) and len(rows) == len(objects), "Missing R02 lineage frames")
    by_frame = {}
    sequence = freeze["sequence_id"]
    frames = freeze["input_frames"]
    seed_original = frames[0]["original_frame"]
    revision = freeze["seed"]["revision"]
    algo = freeze["algorithm"]
    for row in rows:
        cvat = row["target"]["frameIndex"]
        require(integer(cvat) and cvat > 0 and cvat not in by_frame, "Invalid/duplicate R02 lineage target")
        by_frame[cvat] = row
    previous_lost = set()
    reasons_allowed = {"seed-outside", "edge", "tracker-lost", "fb-inconsistent", "ambiguous", "step-failed"}
    for obj in sorted(objects, key=lambda o: o["frame_index"]):
        cvat = obj["frame_index"]
        require(cvat in by_frame, "Missing R02 lineage target")
        row, lineage = by_frame[cvat], by_frame[cvat]["lineage"]
        previous_original = frames[cvat - 1]["original_frame"]
        require(row["target"] == {"sequenceId": sequence, "frameIndex": cvat, "revision": revision}
                and row["target_original_frame"] == obj["original_frame"]
                and row["image_id"] == obj["image_id"], "R02 lineage target/revision/image mismatch")
        require(row["source_draft_key"] == {"sequenceId": sequence, "frameIndex": cvat - 1, "revision": revision}
                and row["source_frame_index"] == lineage["parentOriginalFrame"] == previous_original,
                "R02 lineage parent/revision mismatch")
        require(lineage["humanSeed"] == {"sequenceId": sequence, "originalFrame": seed_original,
                                         "cvatFrame": 0, "contentHash": seed_content_hash},
                "R02 lineage humanSeed mismatch")
        require(integer(lineage["hops"]) and integer(lineage["generation"])
                and lineage["method"] == method and lineage["algorithm"] == algo["algorithm_id"]
                and lineage["configHash"] == algo["config_sha256"] and lineage["hops"] == cvat
                and lineage["generation"] == 1, "R02 lineage method/config/hops/generation mismatch; open-loop only")
        require(finite(row["runtime_ms"]) and row["runtime_ms"] >= 0, "Invalid R02 frozen runtime")
        lost = {p["semantic_id"] for p in obj["points"] if p["state"] == "lost"}
        require(previous_lost <= lost, "Lost point recovered without authorized open-loop recovery")
        previous_lost = lost
        reasons = row["loss_reasons"]
        require(isinstance(reasons, list) and len(reasons) == len(lost)
                and {r["semanticId"] for r in reasons} == lost
                and all(r["faceId"] == obj["face_id"] and r["reason"] in reasons_allowed for r in reasons),
                "R02 lineage loss reasons/IDs mismatch")


def validate_r02_predictions(path):
    """Validate R02 per-method vf046-manifest-freeze-v1 freezes WITHOUT touching gold."""
    root, manifest, manifest_sha = open_r02_manifest(path)
    evidence_class = manifest["evidence_class"]
    predictions = {m: [] for m in METHODS}
    seeds, mappings, splits, seed_meta, audit = {}, {}, {}, {}, []
    for entry in manifest["sequences"]:
        sequence = entry.get("sequence_id")
        require(isinstance(sequence, str) and sequence.strip() and sequence not in seeds,
                "Invalid/duplicate R02 sequence_id")
        split = entry.get("split")
        require(split in R02_SPLITS, f"{sequence}: unsupported split {split!r}")
        if sequence in LOCKED_SEQUENCE_SPLITS:
            require(split == LOCKED_SEQUENCE_SPLITS[sequence],
                    f"{sequence}: split must be {LOCKED_SEQUENCE_SPLITS[sequence]!r}")
        splits[sequence] = split
        require(entry.get("freeze_format", "vf046-manifest-freeze-v1") == "vf046-manifest-freeze-v1",
                f"{sequence}: expected vf046-manifest-freeze-v1")
        method_freezes = entry.get("method_freezes")
        require(isinstance(method_freezes, dict) and set(method_freezes) == set(METHODS),
                f"{sequence}: must provide M0, M1, and M2 per-method freezes")
        require(digest(entry.get("seed_content_hash")), f"{sequence}: missing seed_content_hash")
        shared_identity = None
        shared_frame_meta = None
        method_audit = {}
        for method in METHODS:
            mf = method_freezes[method]
            folder = child(root, mf["directory"])
            freeze = read_json(checked_bytes(folder, "freeze.json", mf["sha256"]))
            require(freeze.get("schema") == "vf046-manifest-freeze-v1"
                    and freeze.get("sequence_id") == sequence
                    and freeze.get("evidence_class") == evidence_class
                    and freeze.get("taxonomy", {}).get("guideline") == "VF50-BP1",
                    f"{sequence}/{method}: wrong freeze schema/sequence/evidence/guideline")
            require(freeze.get("algorithm", {}).get("method") == method,
                    f"{sequence}/{method}: freeze algorithm method mismatch")
            approval = _check_manifest_approval(root, mf["approved_config"], freeze, method, evidence_class)
            require(freeze.get("checksums_file") == "checksums.sha256", f"{sequence}/{method}: wrong checksums_file")
            checks = checked_bytes(folder, "checksums.sha256", mf["checksums_sha256"])
            artifacts = {}
            for line in checks.decode("utf-8").splitlines():
                h, name = line.split("  ", 1)
                require(name not in artifacts, f"{sequence}/{method}: duplicate checksum entry")
                artifacts[name] = checked_bytes(folder, name, h)
            require("freeze.json" in artifacts and sha256(artifacts["freeze.json"]) == mf["sha256"],
                    f"{sequence}/{method}: unchecksummed freeze.json")
            summary_name = freeze.get("summary_file")
            require(summary_name == f"run_{sequence}.json" and summary_name in artifacts,
                    f"{sequence}/{method}: missing checksummed run summary")
            summary = read_json(artifacts[summary_name])
            frames = freeze["input_frames"]
            require(isinstance(frames, list) and len(frames) == entry["expected_frames"] and len(frames) > 1,
                    f"{sequence}/{method}: input_frames count mismatch")
            originals = [f["original_frame"] for f in frames]
            require(all(integer(f) for f in originals)
                    and originals == list(range(originals[0], originals[0] + len(frames)))
                    and freeze["original_frame_range"] == [originals[0], originals[-1]],
                    f"{sequence}/{method}: noncontiguous original_frame_range")
            require(len({f["frame_id"] for f in frames}) == len(frames)
                    and all(digest(f["sha256"]) for f in frames),
                    f"{sequence}/{method}: invalid input_frames identity/SHA256")
            require(summary.get("schema") == "vf046-manifest-run-summary-v1"
                    and summary.get("status") == "complete"
                    and summary.get("evidence_class") == evidence_class
                    and summary.get("sequence_id") == sequence
                    and summary.get("method") == method
                    and summary.get("algorithm_id") == freeze["algorithm"]["algorithm_id"]
                    and summary.get("config_sha256") == freeze["algorithm"]["config_sha256"]
                    and summary.get("frame_count") == len(frames)
                    and summary.get("target_steps") == len(frames) - 1,
                    f"{sequence}/{method}: incomplete/mismatched run summary")
            _check_tracking_manifest(root, mf, freeze, summary, approval, manifest["round_id"],
                                     sequence, method, evidence_class, entry)
            expected_seed_status = "synthetic_fixture" if evidence_class == "synthetic-fixture" else "reviewed"
            require(freeze.get("seed", {}).get("review_status") == expected_seed_status
                    and digest(freeze["seed"].get("sha256")),
                    f"{sequence}/{method}: invalid frozen seed status/hash")
            identity = (freeze["input_frames"], freeze["original_frame_range"], freeze["seed"],
                        freeze["taxonomy"], freeze["source_head"], freeze["source_provenance"],
                        freeze["runtime_provenance"])
            require(shared_identity is None or shared_identity == identity,
                    f"{sequence}/{method}: M0/M1/M2 freezes differ in input/seed/source/runtime identity")
            shared_identity = identity
            pred_name = f"pred_{sequence}_{method}.json"
            lineage_name = f"pred_{sequence}_{method}.lineage.json"
            require(pred_name in artifacts and lineage_name in artifacts,
                    f"{sequence}/{method}: missing checksummed prediction or lineage")
            raw_objects = read_json(artifacts[pred_name])
            require(isinstance(raw_objects, list) and len(raw_objects) == len(frames) - 1,
                    f"{sequence}/{method}: prediction frame count mismatch")
            # Adapt frame_id -> image_id in RAM only; never modify frozen bytes.
            objects = []
            seen = set()
            for obj in raw_objects:
                require(isinstance(obj, dict) and isinstance(obj.get("frame_id"), str) and obj["frame_id"],
                        f"{sequence}/{method}: missing prediction frame_id")
                adapted = dict(obj, image_id=obj["frame_id"])
                cvat = adapted.get("frame_index")
                require(integer(cvat) and 0 < cvat < len(frames) and cvat not in seen,
                        f"{sequence}/{method}: invalid/duplicate CVAT frame")
                seen.add(cvat)
                require(adapted["sequence_id"] == sequence and adapted["original_frame"] == originals[cvat]
                        and adapted["image_id"] == frames[cvat]["frame_id"]
                        and adapted["width"] == entry["width"] and adapted["height"] == entry["height"],
                        f"{sequence}/{method}: prediction mapping/dimensions mismatch")
                require(all(p.get("visibility") == "unknown" for p in adapted["points"]),
                        f"{sequence}/{method}: tracker visibility must remain unknown")
                objects.append(adapted)
            require(seen == set(range(1, len(frames))), f"{sequence}/{method}: missing target frame")
            indexed = index_objects(objects, True)
            require(len({k[2] for k in indexed}) == 1, f"{sequence}/{method}: driver changed in sequence")
            frame_meta = {k: (o["image_id"], o["width"], o["height"]) for k, o in indexed.items()}
            require(shared_frame_meta is None or shared_frame_meta == frame_meta,
                    f"{sequence}/{method}: M0/M1/M2 target/driver identities differ")
            shared_frame_meta = frame_meta
            proposed = sum(p["state"] == "proposed" for o in objects for p in o["points"])
            lost = len(objects) * 50 - proposed
            require(summary["nominal_slots"] == len(objects) * 50
                    and summary["proposed"] == proposed and summary["lost"] == lost,
                    f"{sequence}/{method}: summary slot counts mismatch")
            _check_r02_lineage(read_json(artifacts[lineage_name]), objects, freeze, method, entry["seed_content_hash"])
            predictions[method].extend(objects)
            method_audit[method] = {
                "freeze_sha256": mf["sha256"], "checksums_sha256": mf["checksums_sha256"],
                "tracking_manifest_sha256": mf["tracking_manifest"]["sha256"],
                "approved_config_sha256": mf["approved_config"]["sha256"],
                "output_revision": mf["output_revision"],
                "candidate_id": approval["candidate_id"], "algorithm_id": approval["algorithm_id"],
                "config_sha256": approval["config_sha256"],
            }
        mapping_rows = _check_r02_mapping(root, entry, shared_identity[0])
        seeds[sequence] = shared_identity[0][0]["original_frame"]
        mappings[sequence] = mapping_rows
        seed_meta[sequence] = {
            "frozen_seed": shared_identity[2], "seed_content_hash": entry["seed_content_hash"],
            "width": entry["width"], "height": entry["height"],
            "image_id": shared_identity[0][0]["frame_id"],
        }
        audit.append({
            "sequence_id": sequence, "split": split, "frame_count": len(shared_identity[0]),
            "target_count_per_method": len(shared_identity[0]) - 1,
            "source_head": shared_identity[4], "methods": method_audit,
        })
    require(set(seeds) == set(R02_REQUIRED_SEQUENCES) and len(audit) == len(R02_REQUIRED_SEQUENCES),
            "Incomplete/unexpected R02 sequence set; complete round requires exact S01-S05 (15/15 freezes)")
    return root, manifest, manifest_sha, predictions, seeds, mappings, splits, seed_meta, audit


def check_r02_seeds(root, manifest, predictions, seeds, seed_meta):
    evidence_class = manifest["evidence_class"]
    seed_entries = manifest.get("seeds", [])
    require({s["sequence_id"] for s in seed_entries} == set(seeds) and len(seed_entries) == len(seeds),
            "Missing/duplicate R02 seed bundle")
    statuses = []
    for entry in seed_entries:
        sequence = entry["sequence_id"]
        meta = seed_meta[sequence]
        if evidence_class == "synthetic-fixture":
            require(entry.get("review_status") == "synthetic_fixture", "Synthetic R02 seed must declare synthetic_fixture")
            require(entry["runner_seed"]["sha256"] == meta["frozen_seed"]["sha256"], "Synthetic seed SHA256 mismatch")
            raw = read_json(artifact(root, entry["runner_seed"]))
            require(raw.get("revision") == meta["frozen_seed"]["revision"]
                    and raw.get("review_status") == "synthetic_fixture"
                    and raw.get("guideline") == "VF50-BP1", "Synthetic seed metadata mismatch")
            indexed = index_objects([raw])
            seed = next(iter(indexed.values()))
        else:
            _, indexed, release = reviewed_bundle(root, entry, "seed")
            seed = next(iter(indexed.values()))
            require(release["source_revision"] == meta["frozen_seed"]["revision"], "Reviewed seed revision mismatch")
            require(entry["runner_seed"]["sha256"] == meta["frozen_seed"]["sha256"], "Producer seed file SHA256 mismatch")
            raw = read_json(artifact(root, entry["runner_seed"]))
            require(raw.get("revision") == release["source_revision"]
                    and raw.get("review_status") == "reviewed"
                    and raw.get("guideline") == "VF50-BP1", "Producer seed metadata mismatch")
            require(index_objects([raw]) == indexed, "Producer seed differs from reviewed normalized seed")
        require(seed["key"][1] == seeds[sequence] and seed["image_id"] == meta["image_id"]
                and seed["width"] == meta["width"] and seed["height"] == meta["height"],
                "R02 seed identity/dimensions mismatch")
        require(semantic_hash(seed) == meta["seed_content_hash"], "R02 seed semantic hash differs from lineage")
        for obj in predictions["M0"]:
            if obj["sequence_id"] == sequence:
                require(obj["face_id"] == seed["key"][2], "Seed/M0 driver mismatch")
                for p in obj["points"]:
                    ref = seed["points"][p["semantic_id"]]
                    require((p["x"], p["y"]) == (ref["x"], ref["y"]), "M0 differs from reviewed seed")
        statuses.append({"sequence_id": sequence, "seed_verified": True})
    return statuses


def load_r02_inputs(path):
    root, manifest, manifest_sha, predictions, seeds, mappings, splits, seed_meta, audit = validate_r02_predictions(path)
    round_id = manifest["round_id"]
    allowed_gold_revisions = ("r02", round_id)
    gold_meta = manifest.get("gold", {})
    require(gold_meta.get("review_status") == "reviewed" and isinstance(gold_meta.get("files"), list) and gold_meta["files"],
            "R02 reviewed gold handoff missing; gold not opened")
    # Preflight all gold entries before opening any label file.
    require(all(g.get("revision") in allowed_gold_revisions and g.get("review_status") == "reviewed"
                for g in gold_meta["files"]),
            "R02 gold batch contains unapproved/wrong revision labels; gold not opened")
    check_r02_seeds(root, manifest, predictions, seeds, seed_meta)
    gold, hashes = [], []
    for entry in gold_meta["files"]:
        normalized, objects, review = reviewed_bundle(root, entry, "gold", allowed_batch_revisions=allowed_gold_revisions)
        for (sequence, frame, _), obj in objects.items():
            require(sequence in mappings and frame != seeds[sequence]
                    and frame in mappings[sequence]
                    and mappings[sequence][frame]["filename"] == obj["image_id"],
                    "R02 gold mapping/seed/frame mismatch")
        if entry.get("source_format") == "cvat-images-xml-v1":
            request_dir = child(root, entry["review_request"]["file"]).parent
            gold_mapping = list(csv.DictReader(io.StringIO(artifact(request_dir, review["artifacts"]["mapping"]).decode("utf-8-sig"))))
            seq_map = mappings[entry["sequence_id"]]
            for row in gold_mapping:
                if row["sequence_id"] != entry["sequence_id"]:
                    continue
                orig = int(row["original_frame"])
                require(orig in seq_map, "R02 gold mapping frame not in frozen sequence")
                frozen_row = seq_map[orig]
                require(all(frozen_row[k] == row[k] for k in ("filename", "width", "height", "png_sha256")),
                        "R02 gold/freeze mapping image SHA/dimensions mismatch")
            hashes.append({
                "sequence_id": entry["sequence_id"], "batch_revision": entry["revision"],
                "source_annotation_revision": entry["source_annotation_revision"],
                "annotation_revision": entry["annotation_revision"],
                "review_request_sha256": entry["review_request"]["sha256"],
                "decision_sha256": entry["decision"]["sha256"],
                "artifacts": review["artifacts"],
            })
        else:
            hashes.append({
                "sequence_id": entry["sequence_id"], "batch_revision": entry["revision"],
                "normalized_sha256": entry["normalized"]["sha256"],
                "release_sha256": entry["release"]["sha256"],
                "decision_sha256": entry["decision"]["sha256"],
            })
        gold.extend(normalized)
    index_objects(gold)
    expected = gold_meta.get("expected_frame_set")
    require(isinstance(expected, list) and expected and all(isinstance(k, list) and len(k) == 2
            and isinstance(k[0], str) and integer(k[1]) for k in expected),
            "Missing expected R02 gold frame set")
    actual = [(o["sequence_id"], o["frame_index"]) for o in gold]
    require(len(actual) == len(expected) == len(set(map(tuple, expected))) and set(actual) == set(map(tuple, expected)),
            "Incomplete/extra R02 gold batch frame set")
    gold_sequences = {seq for seq, _ in actual}
    sequences_without_gold = [{"sequence_id": seq, "split": splits[seq]}
                              for seq in sorted(splits) if seq not in gold_sequences]
    metadata = {
        "schema": "vf047-report-r02-v1", "round_id": round_id,
        "evidence_class": manifest["evidence_class"],
        "protocol": R02_PROTOCOL,
        "sequence_splits": splits,
        "sequences_without_gold": sequences_without_gold,
        "normalizer": DEV_NORMALIZER, "manifest_sha256": manifest_sha,
        "round_complete": True, "freeze_count": len(audit) * len(METHODS),
        "gold_count": len(actual), "gold_artifacts": hashes,
        "freezes": audit,
        "note": "R02 split-separated evaluation (S01/S02 dev, S03/S04 locked_eval, S05 eval_only); do not pool splits.",
    }
    return gold, predictions, seeds, metadata


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True, help="New private local validation JSON; no gold is read")
    parser.add_argument("--check-seeds", action="store_true", help="Also check reviewed seed evidence; missing producer seed bytes remain a scoring blocker")
    args = parser.parse_args()
    try:
        header = read_json(args.manifest.read_bytes())
        if isinstance(header, dict) and header.get("schema") == "vf047-evaluation-r02-v1":
            root, manifest, _, predictions, seeds, _, splits, seed_meta, audit = validate_r02_predictions(args.manifest)
            result = {"status": "predictions_validated_only", "schema": "vf047-evaluation-r02-v1",
                      "round_id": manifest["round_id"], "round_complete": True,
                      "freeze_count": len(audit) * len(METHODS),
                      "gold_opened": False, "scoring_performed": False,
                      "protocol": R02_PROTOCOL, "normalizer": DEV_NORMALIZER,
                      "sequence_splits": splits, "freezes": audit}
            if args.check_seeds:
                result["seed_checks"] = check_r02_seeds(root, manifest, predictions, seeds, seed_meta)
        else:
            root, manifest, _, predictions, seeds, _, audit = validate_predictions(args.manifest)
            result = {"status": "predictions_validated_only", "gold_opened": False, "scoring_performed": False,
                      "normalizer": DEV_NORMALIZER, "freezes": audit}
            if args.check_seeds:
                result["seed_checks"] = check_seed_bundles(root, manifest, predictions, seeds, require_runner=False)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        with args.output.open("x", encoding="utf-8") as stream:
            json.dump(result, stream, indent=2, allow_nan=False)
        print("Prediction checks passed. Gold not opened; NME/pilot not run.")
    except (ValueError, KeyError, TypeError, OSError) as exc:
        parser.exit(2, f"Intake refused: {exc}\n")


if __name__ == "__main__":
    main()
