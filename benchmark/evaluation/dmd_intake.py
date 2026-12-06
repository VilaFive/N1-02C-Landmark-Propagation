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


def reviewed_xml_gold(root, entry):
    """Bind an actual human decision to the whole conversion request first.

    XML is the authoritative export here, not a fabricated native JSON. Source
    annotation r3/r2/r02 and evaluation batch r02 are separate identities.
    """
    from gold_xml import CONVERTER, SOURCE_FORMAT, check_source_manifest, convert
    require(entry.get("revision") == "r02" and entry.get("review_status") == "reviewed",
            "Gold batch revision/review missing; labels not opened")
    request = read_json(artifact(root, entry["review_request"]))
    decision = read_json(artifact(root, entry["decision"]))
    require(request.get("schema") == "vf047-gold-review-request-v1" and request.get("batch_revision") == "r02"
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


def reviewed_bundle(root, entry, kind):
    """Review metadata/decision are read and checked BEFORE annotation bytes.

    Supports existing seed release manifests. New gold r02 releases use the same
    fields plus release_revision and original_frames. Never creates approvals.
    """
    require(entry.get("review_status") == "reviewed", f"{kind}: missing independent review; labels not opened")
    if kind == "gold" and entry.get("source_format") == "cvat-images-xml-v1":
        return reviewed_xml_gold(root, entry)
    revision = entry.get("revision")
    require(revision == "r02" if kind == "gold" else isinstance(revision, str) and revision,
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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True, help="New private local validation JSON; no gold is read")
    parser.add_argument("--check-seeds", action="store_true", help="Also check reviewed seed evidence; missing producer seed bytes remain a scoring blocker")
    args = parser.parse_args()
    try:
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
