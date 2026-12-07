"""Make a tiny, explicitly synthetic freeze-r2-shaped fixture with known answers."""
import argparse
import copy
import json
from pathlib import Path

from evaluator import METHODS, NORMALIZER, sha256


def write_json(path, value):
    path.write_text(json.dumps(value, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    return sha256(path.read_bytes())


def gold_object(frame, sequence="SYN01"):
    points = [{"x": 200.0 + i, "y": 200.0, "visibility": "visible"} for i in range(50)]
    # Left and right canthal midpoints (410,100) and (310,100): d=100 px.
    for sid, x in ((14, 420), (18, 400), (22, 320), (26, 300)):
        points[sid] = {"x": x, "y": 100.0, "visibility": "visible"}
    points[1]["visibility"] = "occluded"
    for sid in (48, 49):
        points[sid] = {"x": None, "y": None, "visibility": "outside"}
    return {"schema": "vf50", "sequence_id": sequence, "frame_index": frame,
            "image_id": f"synthetic_{frame}.png", "object_id": "synthetic-driver", "width": 1000,
            "height": 800, "points": points}


def prediction(gold, cvat, method):
    dx, dy = {"M0": (3, 4), "M1": (0, 2), "M2": (0, 1)}[method]
    points = []
    for sid, point in enumerate(gold["points"]):
        lost = point["x"] is None or method == "M2" and sid == 0
        points.append({"semantic_id": sid, "x": None if lost else point["x"] + dx,
                       "y": None if lost else point["y"] + dy, "visibility": "unknown",
                       "state": "lost" if lost else "proposed"})
    # Deliberately reverse order; the evaluator must use semantic_id.
    return {"sequence_id": gold["sequence_id"], "frame_index": cvat,
            "original_frame": gold["frame_index"], "image_id": gold["image_id"],
            "face_id": gold["object_id"], "width": gold["width"], "height": gold["height"],
            "points": list(reversed(points)), "original_prediction": copy.deepcopy(points)}


def make_fixture(root):
    root = Path(root)
    if root.exists():
        raise ValueError("Fixture output already exists")
    root.mkdir(parents=True)
    freeze_dir = root / "freeze_SYN01_r2"
    freeze_dir.mkdir()
    frames = [gold_object(100 + offset) for offset in range(4)]
    # Sparse gold: seed + target 101 + target 103; dense target 102 is unscored.
    # Frame 103: known occluded anchor -> invalid primary normalizer, still coverage.
    frames[3]["points"][14]["visibility"] = "occluded"
    gold_hash = write_json(root / "gold.synthetic.json", [frames[i] for i in (0, 1, 3)])
    algorithms, configs = {}, {}
    for method in METHODS:
        filename = f"pred_SYN01_{method}.json"
        write_json(freeze_dir / filename, [prediction(g, cvat, method) for cvat, g in enumerate(frames) if cvat])
        algorithms[method] = {"algorithm_version": f"synthetic-{method}-v1", "config_hash": sha256(method.encode()),
                              "frames": 3, "prediction_file": filename}
        configs[method] = {"algorithm": algorithms[method]["algorithm_version"],
                           "config_hash": algorithms[method]["config_hash"],
                           "effective_config": {"synthetic": True}}
    write_json(freeze_dir / "run_SYN01.json", {"status": "complete", "sequence": "SYN01",
                                             "evidence_class": "synthetic-fixture", "algorithms": algorithms})
    freeze = {"schema": "vf046-offline-freeze-v1", "evidence_class": "synthetic-fixture",
              "guideline": "VF50-BP1", "source_head": "synthetic-no-tracker-executed",
              "batch_sequence": "SYN01", "original_frame_range": [100, 103],
              "seed": {"review_status": "synthetic_fixture", "revision": "synthetic-seed-v1"},
              "input_frames": [{"original_frame": f["frame_index"], "filename": f["image_id"],
                                "png_sha256": "0" * 64} for f in frames],
              "methods": configs, "output_checksums_file": "checksums.sha256"}
    freeze_hash = write_json(freeze_dir / "freeze.json", freeze)
    # No images are generated or read: zero hashes here describe fictional inputs.
    checksums = "\n".join(f"{sha256(p.read_bytes())}  {p.name}" for p in sorted(freeze_dir.iterdir())) + "\n"
    (freeze_dir / "checksums.sha256").write_bytes(checksums.encode("utf-8"))
    manifest = {"schema": "vf047-evaluation-v1", "evidence_class": "synthetic-fixture",
                "prediction_freeze_revision": "r2",
                "normalizer": {"id": NORMALIZER, "approval_status": "pending"},
                "gold": {"file": "gold.synthetic.json", "sha256": gold_hash, "guideline": "VF50-BP1",
                         "review_status": "synthetic_fixture", "frame_index_kind": "original",
                         "coordinate_space": "original_pixels"},
                "freezes": [{"directory": freeze_dir.name, "revision": "r2", "sha256": freeze_hash,
                             "checksums_sha256": sha256(checksums.encode())}]}
    write_json(root / "manifest.synthetic.json", manifest)
    return root / "manifest.synthetic.json"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    print(make_fixture(parser.parse_args().output))
