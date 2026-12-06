"""Pin local freeze r2 + mapping bytes; prepare an UNREADY r02 handoff manifest.

Never opens gold, edits freeze, creates human approvals or scores predictions.
Keep the generated manifest and all real data in private/ignored storage.
"""
import argparse
import json
from pathlib import Path

from dmd_intake import DEV_NORMALIZER, config_differences
from evaluator import METHODS, read_json, require, sha256


def relative(root, path):
    path = Path(path).resolve()
    require(path.is_relative_to(root), "Freeze directories must be inside the local manifest directory")
    return path.relative_to(root).as_posix()


def prepare(folders, mapping, output):
    output = Path(output).resolve()
    require(not output.exists(), "Manifest already exists; do not overwrite pinned input")
    root = output.parent
    root.mkdir(parents=True, exist_ok=True)
    mapping_bytes = Path(mapping).read_bytes()
    mapping_path = root / "mapping.csv"
    if mapping_path.exists():
        require(mapping_path.read_bytes() == mapping_bytes, "Existing mapping differs; do not overwrite")
    else:
        with mapping_path.open("xb") as stream:
            stream.write(mapping_bytes)
    manifest = {"schema": "vf047-evaluation-v2", "evidence_class": "authorized-local-dmd",
                "split": "dev", "normalizer": DEV_NORMALIZER, "prediction_freeze_revision": "r2",
                "freezes": [], "seeds": [],
                "gold": {"revision": "r02", "review_status": "awaiting_independent_review", "files": []}}
    for sequence, folder in folders.items():
        folder = Path(folder).resolve()
        data = (folder / "freeze.json").read_bytes()
        freeze = read_json(data)
        require(freeze["batch_sequence"] == sequence and freeze["evidence_class"] == "authorized-local-dmd", "Freeze sequence/evidence mismatch")
        require(freeze["input_mapping_sha256"] == sha256(mapping_bytes), "Source mapping SHA256 differs from freeze")
        line = read_json((folder / f"pred_{sequence}_M0.lineage.json").read_bytes())[0]
        left, right = (dict(freeze["methods"][m]["effective_config"]) for m in ("M1", "M2"))
        for config in (left, right):
            config.pop("algorithm", None)
            config.pop("method", None)
        first = read_json((folder / f"pred_{sequence}_M0.json").read_bytes())[0]
        manifest["freezes"].append({"sequence_id": sequence, "directory": relative(root, folder), "revision": "r2",
                                   "sha256": sha256(data), "checksums_sha256": sha256((folder / "checksums.sha256").read_bytes()),
                                   "source_head": freeze["source_head"], "methods": freeze["methods"],
                                   "frozen_seed": freeze["seed"], "seed_content_hash": line["lineage"]["humanSeed"]["contentHash"],
                                   "expected_frames": len(freeze["input_frames"]), "width": first["width"], "height": first["height"],
                                   "mapping": {"file": "mapping.csv", "sha256": sha256(mapping_bytes)},
                                   "declared_m1_m2_differences": config_differences(left, right)})
        seed = {"sequence_id": sequence, "revision": "reviewed-seed-release", "review_status": "awaiting_review_evidence",
                "frame_index_kind": "original",
                "original_frame": freeze["input_frames"][0]["original_frame"], "image_id": freeze["input_frames"][0]["filename"],
                "annotation_revision": freeze["seed"]["revision"], "annotator_id": "", "reviewer_id": ""}
        for kind, filename in (("release", "release.json"), ("decision", "decision.json"), ("native", "native.json"),
                               ("xml", "labels.xml"), ("normalized", "normalized.json"), ("runner_seed", "runner-seed.json")):
            seed[kind] = {"file": f"seeds/{sequence}/{filename}",
                          "sha256": freeze["seed"]["file_sha256"] if kind == "runner_seed" else ""}
        manifest["seeds"].append(seed)
    with output.open("x", encoding="utf-8") as stream:
        json.dump(manifest, stream, ensure_ascii=False, indent=2, allow_nan=False)
        stream.write("\n")
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--freeze", action="append", required=True, help="SEQUENCE=local-directory")
    parser.add_argument("--mapping", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        pairs = [p.split("=", 1) for p in args.freeze]
        require(all(len(p) == 2 and p[0] for p in pairs) and len(dict(pairs)) == len(pairs), "Invalid/duplicate freeze argument")
        print(prepare(dict(pairs), args.mapping, args.output))
    except (ValueError, KeyError, TypeError, OSError) as exc:
        parser.exit(2, f"Manifest preparation refused: {exc}\n")
