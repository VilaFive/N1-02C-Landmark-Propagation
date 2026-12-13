"""New synthetic identities and manifests; exact production M1/M2 observations.

The renderer draws continuous contours/skin texture, never ID-coded stamps.
Its convex surface is a surrogate, NOT a validated 3D human face or DMD.
"""
import json
import subprocess
import time
from pathlib import Path

import numpy as np

from ..vf50_stgr.common import ROOT, GROUPS, canonical_hash, digest, topology, write_json
from ..vf50_stgr.dataset import coordinates
from ..vf50_stgr_v2.dataset import render

HERE = Path(__file__).resolve().parent
CONFIG = json.loads((HERE / "protocol.json").read_text())


def sources():
    paths = list(HERE.rglob("*.py")) + list(HERE.rglob("*.mjs")) + [HERE / "protocol.json",
        HERE.parent / "vf50_stgr_v2/dataset.py", HERE.parent / "vf50_stgr/track_fixture.mjs",
        HERE.parent / "vf50_stgr_v21/runtime/kernel.mjs", HERE.parent / "vf50_stgr_v21/protocol.json"]
    return {p.relative_to(ROOT).as_posix(): digest(p) for p in paths if "__pycache__" not in str(p)}


def register(root):
    root = Path(root)
    root.mkdir(parents=True, exist_ok=False)
    write_json(root / "registration.json", {"protocol": CONFIG, "config_hash": canonical_hash(CONFIG),
        "source_hashes": sources(), "topology_sha256": topology()[2], "synthetic_only": True,
        "old_holdout_opened": False, "locked_generated": False,
        "source_head": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()})


def registered(root):
    record = json.loads((Path(root) / "registration.json").read_text())
    if record["config_hash"] != canonical_hash(CONFIG):
        raise ValueError("Protocol changed after registration")
    correction_path = Path(root) / "source-correction.json"
    corrections = {}
    if correction_path.exists():
        correction = json.loads(correction_path.read_text())
        if correction["registration_sha256"] != digest(Path(root) / "registration.json"):
            raise ValueError("Correction registration mismatch")
        corrections = correction["files"]
        allowed = {"research/tracking/vf50_stgr_v3/"+n for n in ("data.py", "session.py", "benchmark.py")}
        if set(corrections)-allowed:
            raise ValueError("Correction cannot change protocol, CNN, training or oracle")
    for name, sha in record["source_hashes"].items():
        expected = sha
        if name in corrections:
            if corrections[name]["before_sha256"] != sha:
                raise ValueError("Correction original source mismatch")
            expected = corrections[name]["after_sha256"]
        if digest(ROOT / name) != expected:
            raise ValueError("Registered source changed: " + name)
    return record


def reserve(root, kind, cap):
    """Exclusive create consumes a trial before work, including failed trials.

    Atomic file slots enforce the cap across processes and restarts. No reset API.
    """
    registered(root)
    folder = Path(root) / "ledger"
    folder.mkdir(exist_ok=True)
    for slot in range(cap):
        path = folder / f"{kind}-{slot}.json"
        try:
            with path.open("x", encoding="utf-8") as stream:
                json.dump({"kind": kind, "slot": slot, "config_hash": canonical_hash(CONFIG)}, stream)
            return path
        except FileExistsError:
            continue
    raise PermissionError(f"Hard cap exhausted: {kind} ({cap})")


def generate(root, split):
    if split not in CONFIG["splits"]:
        raise PermissionError("Only preregistered train/dev/calibration; no locked access")
    root = Path(root)
    registered(root)
    if split == "calibration" and not (root / "candidate-qualified.json").exists():
        raise PermissionError("Candidate gate must pass before calibration generation")
    rows = []
    width, height = CONFIG["size"]
    for i in range(CONFIG["splits"][split]):
        sequence = f"v3-{split}-{i:02d}"
        folder = root / sequence
        folder.mkdir(exist_ok=False)
        seed = CONFIG["seed"] + list(CONFIG["splits"]).index(split)*100000 + i*131
        family = CONFIG["families"][i % 6]
        frames = CONFIG["lengths"][split][i]
        start = time.monotonic()
        images, gt, vis, eligible, events = render(seed, frames, width, height,
            "pose" if family == "reentry" else family)
        if family == "reentry":
            a, b = frames//3, frames//2
            images[a:b, :, :, :3] = 31
            gt[a:b] = np.nan
            vis[a:b] = 2
            eligible[a:b] = False
            events[a:b] = ["full_disappearance"]*(b-a)
        pixels = folder / "frames.rgba"
        pixels.write_bytes(images.tobytes())
        request = {"schema": "vf50-stgr-synthetic-input-v1", "sequenceId": sequence,
            "width": width, "height": height, "frames": frames, "rgbaPath": str(pixels.resolve()),
            "anchor": gt[0].tolist(), "groups": GROUPS}
        write_json(folder / "request.json", request)
        subprocess.run(["node", str(HERE.parent / "vf50_stgr/track_fixture.mjs"),
            str((folder / "request.json").resolve()), str((folder / "tracking.json").resolve())],
            cwd=ROOT, check=True, timeout=600)
        tracked = json.loads((folder / "tracking.json").read_text())
        normalizer = np.linalg.norm((gt[:,14]+gt[:,18]-gt[:,22]-gt[:,26])/2, axis=-1)
        normalizer[~(vis[:,[14,18,22,26]] == 0).all(-1)] = np.nan
        np.savez_compressed(folder / "targets.npz", gt=gt, visibility=vis, eligible=eligible,
            normalizer=normalizer, m2=coordinates(tracked["methods"]["m2"]),
            m1=coordinates(tracked["methods"]["m1"]), m0=np.repeat(gt[:1], frames, axis=0))
        info = {"id": sequence, "seed": seed, "family": family, "frames": frames,
            "width": width, "height": height, "seed_hash": tracked["seedHash"],
            "pixels_sha256": digest(pixels), "targets_sha256": digest(folder / "targets.npz"),
            "tracking_sha256": digest(folder / "tracking.json"), "tracker_configs": tracked["configs"],
            "m2_ms": tracked["timings"]["m2"], "events": events}
        write_json(folder / "info.json", info)
        rows.append(info)
        print(f"generated {sequence} {family} frames={frames} {time.monotonic()-start:.1f}s", flush=True)
    write_json(root / (split + ".json"), {"registration_sha256": digest(root / "registration.json"), "sequences": rows})


def load(root, split):
    if split not in CONFIG["splits"]:
        raise PermissionError("No locked/gold/real data loader")
    root = Path(root)
    registered(root)
    manifest = json.loads((root / (split + ".json")).read_text())
    if manifest["registration_sha256"] != digest(root / "registration.json"):
        raise ValueError("Registration mismatch")
    for info in manifest["sequences"]:
        folder = (root / info["id"]).resolve()
        if not folder.is_relative_to(root.resolve()):
            raise ValueError("Path escape")
        for name, key in [("frames.rgba", "pixels_sha256"), ("targets.npz", "targets_sha256"), ("tracking.json", "tracking_sha256")]:
            if digest(folder / name) != info[key]:
                raise ValueError("Dataset hash mismatch")
        with np.load(folder / "targets.npz", allow_pickle=False) as arrays:
            data = {k: arrays[k] for k in arrays.files}
        pixels = np.memmap(folder / "frames.rgba", mode="r", dtype=np.uint8,
            shape=(info["frames"], info["height"], info["width"], 4))
        yield info, data, pixels
