"""Lossless, pending-review CVAT Shape intake. No approvals or scores are made.

Only explicitly authorized/QC'd source revisions may be passed to this script.
The review request pins source bytes and a deterministic conversion for Lead.
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

from evaluator import REGIONS, finite, index_objects, integer, read_json, require, sha256

CONVERTER = "vf047-cvat-shape-v1"
SOURCE_FORMAT = "cvat-images-xml-v1"
SOURCE_REVISION_RE = re.compile(r"^(?:r[0-9]+|S[0-9]{2}-BP1-[0-9]{8}-r[0-9]{2,})$")
BATCH_REVISION_RE = re.compile(r"^(?:r02|R02_[0-9]{8})$")


def valid_source_revision(source_revision, sequence=None):
    if not isinstance(source_revision, str) or not SOURCE_REVISION_RE.fullmatch(source_revision):
        return False
    if source_revision.startswith("S") and isinstance(sequence, str):
        return source_revision.startswith(sequence + "-BP1-")
    return True


def convert(xml_bytes, mapping_bytes, sequence, expected_frames, source_revision, face_id="driver"):
    """Join by sequence + local image ID + basename, never by XML order or x.

    Outside's unusable display coordinates are retained verbatim in source_xml;
    evaluator coordinates are null by CONTRACTS. Visible/Occluded aren't rounded.
    """
    require(valid_source_revision(source_revision, sequence), "Explicit source annotation revision required")
    require(isinstance(expected_frames, list) and expected_frames and
            all(integer(i) for i in expected_frames) and expected_frames == sorted(set(expected_frames)), "Invalid expected gold frames")
    require(isinstance(face_id, str) and face_id.strip(), "Explicit stable driver identity required")
    rows = list(csv.DictReader(io.StringIO(mapping_bytes.decode("utf-8-sig"))))
    selected = [r for r in rows if r.get("sequence_id") == sequence]
    require(selected, "Missing sequence in gold mapping")
    by_name, by_local, by_original = {}, {}, {}
    for r in selected:
        require(all(re.fullmatch(r"[0-9]+", r.get(k, "")) for k in
                    ("cvat_frame_index", "original_frame", "width", "height")), "Invalid gold mapping integers")
        local, original = int(r["cvat_frame_index"]), int(r["original_frame"])
        name = r.get("filename", "")
        require(name and "/" not in name and "\\" not in name and name not in by_name and
                local not in by_local and original not in by_original, "Duplicate/invalid gold mapping")
        require(re.fullmatch(r"[0-9a-f]{64}", r.get("png_sha256", "")), "Missing mapped image SHA256")
        by_name[name] = r
        by_local[local] = r
        by_original[original] = r
    require(set(by_original) == set(expected_frames), "Gold mapping missing/unexpected frame")
    require(b"<!DOCTYPE" not in xml_bytes.upper() and b"<!ENTITY" not in xml_bytes.upper(), "XML entities/DTD unsupported")
    try:
        root = ET.fromstring(xml_bytes)
    except ET.ParseError as exc:
        raise ValueError("Malformed CVAT XML") from exc
    require(root.tag == "annotations" and root.findtext("version") == "1.1" and not root.findall("track"), "Expected CVAT images 1.1 Shape XML")
    images = root.findall("image")
    require(len(images) == len(expected_frames), "XML missing/unexpected frame")
    objects, seen = [], set()
    groups = {name: set(range(lo, hi)) for name, lo, hi in REGIONS}
    for image in images:
        name = image.get("name", "")
        require(name in by_name and name not in seen, "XML duplicate/unmapped image")
        seen.add(name)
        row = by_name[name]
        require(image.get("id") == row["cvat_frame_index"] and
                image.get("width") == row["width"] and image.get("height") == row["height"], "XML local frame/dimensions mapping mismatch")
        skeletons, points = set(), {}
        for skeleton in image:
            label = skeleton.get("label")
            require(skeleton.tag == "skeleton" and label in groups and label not in skeletons,
                    "Expected exactly seven unique BP1 skeleton Shapes")
            skeletons.add(label)
            require(skeleton.get("outside", "0") in ("0", "1") and skeleton.get("occluded", "0") in ("0", "1"), "Invalid skeleton visibility flags")
            ids = set()
            for point in skeleton:
                require(point.tag == "points" and re.fullmatch(r"[0-9]+", point.get("label", "")), "Invalid semantic ID element")
                sid = int(point.get("label"))
                require(sid in groups[label] and sid not in points, "Wrong skeleton/duplicate semantic ID")
                ids.add(sid)
                require(point.get("outside") in ("0", "1") and point.get("occluded") in ("0", "1"), "Missing/invalid point visibility flags")
                text = point.get("points", "")
                require(len(text.split(",")) == 2 and ";" not in text, "Expected one coordinate pair per semantic ID")
                try:
                    x, y = map(float, text.split(","))
                except ValueError as exc:
                    raise ValueError("Invalid XML coordinates") from exc
                require(finite(x) and finite(y), "Non-finite XML coordinates")
                outside = skeleton.get("outside", "0") == "1" or point.get("outside") == "1"
                occluded = skeleton.get("occluded", "0") == "1" or point.get("occluded") == "1"
                visibility = "outside" if outside else "occluded" if occluded else "visible"
                if not outside:
                    require(0 <= x < int(row["width"]) and 0 <= y < int(row["height"]), "XML out-of-bounds coordinate; do not clamp")
                points[sid] = {"semantic_id": sid, "x": None if outside else x, "y": None if outside else y,
                               "visibility": visibility, "source_xml": {"points": text, "outside": point.get("outside"),
                               "occluded": point.get("occluded"), "skeleton_outside": skeleton.get("outside", "0"),
                               "skeleton_occluded": skeleton.get("occluded", "0")}}
            require(ids == groups[label], "Missing semantic ID in skeleton")
        require(skeletons == set(groups) and set(points) == set(range(50)), "Missing skeleton/semantic IDs")
        objects.append({"schema": "vf50", "guideline": "VF50-BP1", "sequence_id": sequence,
                        "frame_index": int(row["original_frame"]), "source_cvat_frame_index": int(row["cvat_frame_index"]),
                        "image_id": name, "object_id": face_id, "width": int(row["width"]), "height": int(row["height"]),
                        "source_annotation_revision": source_revision, "points": [points[i] for i in range(50)]})
    objects.sort(key=lambda o: o["frame_index"])
    index_objects(objects)
    return objects


def json_bytes(value):
    return (json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode("utf-8")


def check_source_manifest(raw, xml_bytes, mapping_bytes, sequence, revision):
    """Check supplied export manifest shapes (P0 legacy and R02 Sxx-BP1) without changing them."""
    source = read_json(raw)
    require(source.get("sequence_id", source.get("sequence")) == sequence and
            source.get("guideline_version", source.get("guideline")) == "VF50-BP1", "Source manifest sequence/guideline mismatch")
    require(source.get("review_status", source.get("status")) in ("pending_review", "reviewed"),
            "Source manifest review state unsupported; revision must be resolved by Lead")
    xml_hash = sha256(xml_bytes)
    if "revision" in source:
        require(source["revision"] == revision, "Source manifest annotation revision mismatch")
    else:
        require(isinstance(source.get("xml_file"), str) and source["xml_file"].endswith("_" + revision + ".xml")
                and source.get("xml_sha256") == xml_hash, "Source manifest XML revision/hash mismatch")
    for hash_key in ("xml_sha256", "annotations_xml_sha256", "native_xml_sha256"):
        if hash_key in source:
            require(source[hash_key] == xml_hash, "Source manifest XML SHA256 mismatch")
    if revision.startswith("S"):
        require(any(k in source for k in ("xml_sha256", "annotations_xml_sha256", "native_xml_sha256")),
                "R02 source manifest must pin XML SHA256")
    if "mapping_sha256" in source:
        require(source["mapping_sha256"] == sha256(mapping_bytes), "Source manifest mapping SHA256 mismatch")
    actual = [row for row in csv.DictReader(io.StringIO(mapping_bytes.decode("utf-8-sig"))) if row["sequence_id"] == sequence]
    declared = source.get("mapping")
    if declared is not None:
        require(isinstance(declared, list) and sorted(declared, key=lambda r: int(r["original_frame"])) ==
                sorted(actual, key=lambda r: int(r["original_frame"])), "Source manifest/mapping rows mismatch")
        return
    frames = source.get("frames")
    require(isinstance(frames, list) and frames, "Source manifest frame mapping missing")
    if all(isinstance(frame, dict) and isinstance(frame.get("mapping"), dict) for frame in frames):
        declared = [frame["mapping"] for frame in frames]
        require(sorted(declared, key=lambda r: int(r["original_frame"])) ==
                sorted(actual, key=lambda r: int(r["original_frame"])), "Source manifest/mapping rows mismatch")
        return
    # R02 manifest shapes: S01/S03 annotation_source_manifest.json or S02 manifest.json
    actual_sorted = sorted(actual, key=lambda r: int(r["original_frame"]))
    require(len(frames) == len(actual_sorted), "Source manifest/mapping frame count mismatch")
    frames_sorted = sorted(frames, key=lambda f: int(f["original_frame"]))
    for decl, act in zip(frames_sorted, actual_sorted):
        require(int(decl["cvat_frame_index"]) == int(act["cvat_frame_index"])
                and int(decl["original_frame"]) == int(act["original_frame"])
                and decl["filename"] == act["filename"], "Source manifest/mapping frame identity mismatch")
        decl_sha = decl.get("png_sha256", decl.get("input_sha256"))
        require(decl_sha == act["png_sha256"], "Source manifest/mapping image SHA256 mismatch")
        if "width" in decl:
            require(int(decl["width"]) == int(act["width"]), "Source manifest/mapping width mismatch")
        if "height" in decl:
            require(int(decl["height"]) == int(act["height"]), "Source manifest/mapping height mismatch")


def prepare(xml, mapping, source_manifest, sequence, frames, source_revision, annotator, reviewer, output, native=None, face_id="driver", batch_revision="r02"):
    require(isinstance(batch_revision, str) and BATCH_REVISION_RE.fullmatch(batch_revision), "Invalid batch revision")
    require(annotator.strip() and reviewer.strip() and annotator.strip().casefold() != reviewer.strip().casefold(), "Independent reviewer required")
    # Read only explicitly named files. Original sources stay untouched.
    inputs = {"xml": Path(xml), "mapping": Path(mapping), "source_manifest": Path(source_manifest)}
    if native is not None:
        inputs["source_native"] = Path(native)
    data = {key: path.read_bytes() for key, path in inputs.items()}
    check_source_manifest(data["source_manifest"], data["xml"], data["mapping"], sequence, source_revision)
    objects = convert(data["xml"], data["mapping"], sequence, frames, source_revision, face_id)
    output = Path(output)
    require(not output.exists(), "Review output must be a new directory")
    output.mkdir(parents=True)
    artifacts = {}
    for key, raw in data.items():
        suffix = inputs[key].suffix
        filename = key + suffix
        (output / filename).write_bytes(raw)
        artifacts[key] = {"file": filename, "sha256": sha256(raw), "source_filename": inputs[key].name}
    raw = json_bytes(objects)
    (output / "normalized.json").write_bytes(raw)
    artifacts["normalized"] = {"file": "normalized.json", "sha256": sha256(raw)}
    request = {"schema": "vf047-gold-review-request-v1", "review_status": "awaiting_lead_review",
               "guideline": "VF50-BP1", "batch_revision": batch_revision, "source_format": SOURCE_FORMAT,
               "source_annotation_revision": source_revision, "annotation_revision": "xml-sha256:" + artifacts["xml"]["sha256"],
               "sequence_id": sequence, "original_frames": frames, "face_id": face_id, "frame_index_kind": "original",
               "annotator_id": annotator, "reviewer_id": reviewer, "converter": CONVERTER, "artifacts": artifacts}
    request_raw = json_bytes(request)
    (output / "review_request.json").write_bytes(request_raw)
    # This is deliberately incomplete, never a human decision.
    template = {"schema": "vf047-gold-review-decision-v1", "decision": "pending_review", "checked_twice": False,
                "reviewer_id": reviewer, "annotator_id": annotator, "reviewed_at": None,
                "request_sha256": sha256(request_raw)}
    (output / "decision.PENDING.template.json").write_bytes(json_bytes(template))
    return request


def main():
    p = argparse.ArgumentParser(description=__doc__)
    for key in ("xml", "mapping", "source-manifest", "output"):
        p.add_argument("--" + key, type=Path, required=True)
    p.add_argument("--native", type=Path)
    for key in ("sequence", "source-revision", "annotator", "reviewer"):
        p.add_argument("--" + key, required=True)
    p.add_argument("--frames", type=int, nargs="+", required=True)
    p.add_argument("--face-id", default="driver")
    p.add_argument("--batch-revision", default="r02")
    a = p.parse_args()
    try:
        request = prepare(a.xml, a.mapping, a.source_manifest, a.sequence, a.frames, a.source_revision,
                          a.annotator, a.reviewer, a.output, a.native, a.face_id, a.batch_revision)
        print(f"Prepared {len(request['original_frames'])} frames; awaiting real Lead decision. No scoring.")
    except (ValueError, OSError, ET.ParseError) as exc:
        p.exit(2, f"Gold preparation refused: {exc}\n")


if __name__ == "__main__":
    main()
