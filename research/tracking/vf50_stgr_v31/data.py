"""Preregistered synthetic assets and hard caps; no real/locked data loader."""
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
    paths = [p for p in HERE.rglob("*") if p.suffix in (".py", ".json") and "reports" not in p.parts]
    # Full local research/core source closure, not just the new wrapper.
    for folder in ("vf50_stgr", "vf50_stgr_v2", "vf50_stgr_v21", "vf50_stgr_v3"):
        paths += [p for p in (HERE.parent / folder).rglob("*") if p.suffix in (".py", ".mjs", ".json") and "reports" not in p.parts]
    paths += list((ROOT / "packages/qc-core/src/tracking").rglob("*.ts"))
    paths += [ROOT / "scripts/vf50_bp1_labels.json"]
    return {p.relative_to(ROOT).as_posix(): digest(p) for p in sorted(set(paths))}


def register(root, base):
    root, base = Path(root), Path(base)
    root.mkdir(parents=True, exist_ok=False)
    training = json.loads((base / "training/report.json").read_text())
    model = base / "training/model.pt"
    if digest(model) != training["model_sha256"]:
        raise ValueError("Frozen V3 weights mismatch")
    write_json(root / "registration.json", {"protocol": CONFIG, "config_hash": canonical_hash(CONFIG),
        "source_hashes": sources(), "topology_sha256": topology()[2],
        "base_model_sha256": digest(model), "base_evidence_sha256": digest(base / "calibration/report.json"),
        "source_head": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip(),
        "synthetic_only": True, "locked_generated": False})


def registered(root):
    r = json.loads((Path(root) / "registration.json").read_text())
    if r["config_hash"] != canonical_hash(CONFIG) or r["source_hashes"] != sources():
        raise ValueError("Registered source/protocol closure changed")
    return r


def reserve(root, kind):
    registered(root)
    cap = CONFIG["budgets"][kind]
    ledger = Path(root) / "ledger"
    ledger.mkdir(exist_ok=True)
    for slot in range(cap):
        try:
            with (ledger / f"{kind}-{slot}.json").open("x") as f:
                json.dump({"kind": kind, "slot": slot}, f)
            return
        except FileExistsError:
            pass
    raise PermissionError("Hard cap exhausted: " + kind)


def synthetic(seed, frames, family):
    width, height = CONFIG["size"]
    identity_case = family in CONFIG["families"][4:]
    im, gt, vis, eligible, events = render(seed, frames, width, height,
        "pose" if family in ("pose", "head_pose") else family if not identity_case else "expression")
    other = np.full_like(gt, np.nan)
    reference = im[0].copy()
    if not identity_case:
        return im, gt, vis, eligible, other, reference, events
    duplicate = family in ("duplicate", "similar_faces")
    di, dg, _, de, _ = render(seed if duplicate else seed + 17039, frames, width, height,
        "pose" if family == "head_pose" else "expression")
    if family == "similar_faces":
        di = di.copy()
        di[..., :3] = np.clip(di[..., :3].astype(float) * .96 + 3, 0, 255).astype(np.uint8)
    canvas = np.full((frames, height, width + 96, 4), 33, np.uint8)
    canvas[..., 3] = 255
    for t in range(frames):
        dx = int(65 * t / max(1, frames - 1)) if family == "crossing" else 0
        ox = 96 - dx if family == "crossing" else 48 if family == "near_driver" else 96
        absent = family == "disappear_return" and frames // 3 <= t < 2 * frames // 3
        if not absent:
            canvas[t, :, dx:dx + width, :3] = im[t, ..., :3]
            gt[t, :, 0] += dx
        else:
            eligible[t] = False
            vis[t] = 2
            gt[t] = np.nan
        # No distractor in the trusted reference; causal entrance at frame 10.
        if t >= 10:
            patch = canvas[t, :, ox:ox + width, :3]
            canvas[t, :, ox:ox + width, :3] = np.minimum(patch, di[t, ..., :3])
            other[t] = dg[t] + [ox, 0]
            events[t] = family
    if family == "reference_mismatch":
        # Intentionally wrong-person reference pixels at unchanged query locations.
        # Metadata remains identical: this benchmark exposes, never bypasses, the risk.
        canvas[0, :, :width, :3] = di[0, ..., :3]
    return canvas, gt, vis, eligible, other, canvas[0].copy(), events


def generate(root, split):
    if split not in CONFIG["splits"]:
        raise PermissionError("No locked/gold data API")
    root = Path(root)
    registered(root)
    if split == "calibration":
        from .benchmark import quality_gate
        freeze_path, report_path = root / "calibration-freeze.json", root / "benchmark/report.json"
        if not freeze_path.is_file() or not report_path.is_file():
            raise PermissionError("Identity/quality gate and frozen policy required")
        freeze, report = json.loads(freeze_path.read_text()), json.loads(report_path.read_text())
        chosen = report["selected"]
        if (freeze.get("dev_report_sha256") != digest(report_path) or
                freeze.get("registration_sha256") != digest(root / "registration.json") or
                freeze.get("selected") != chosen or freeze.get("policy") != CONFIG["policy"] or
                not quality_gate(report["summaries"][chosen], report["identity"][chosen])):
            raise PermissionError("Invalid calibration gate/freeze")
    rows = []
    started = time.monotonic()
    for i in range(CONFIG["splits"][split]):
        if time.monotonic() - started > CONFIG["budgets"]["generate_seconds"]:
            raise TimeoutError("Synthetic generation budget")
        family = CONFIG["families"][i] if split == "dev" else CONFIG["families"][4 + i] if split == "calibration" else CONFIG["families"][(0, 1, 3, 6)[i]]
        frames = CONFIG["dev_lengths"][i] if split == "dev" else 100 if split == "calibration" else 100
        seed = CONFIG["seed"] + list(CONFIG["splits"]).index(split) * 100000 + i * 137
        im, gt, vis, eligible, other, reference, events = synthetic(seed, frames, family)
        name = f"v31-{split}-{i:02d}"
        folder = root / name
        folder.mkdir(exist_ok=False)
        height, width = im.shape[1:3]
        (folder / "frames.rgba").write_bytes(im.tobytes())
        request = {"schema": "vf50-stgr-synthetic-input-v1", "sequenceId": name,
            "width": width, "height": height, "frames": frames, "rgbaPath": str((folder / "frames.rgba").resolve()),
            "anchor": gt[0].tolist(), "groups": GROUPS}
        write_json(folder / "request.json", request)
        subprocess.run(["node", str(HERE.parent / "vf50_stgr/track_fixture.mjs"),
            str((folder / "request.json").resolve()), str((folder / "tracking.json").resolve())], cwd=ROOT, check=True, timeout=300)
        tracked = json.loads((folder / "tracking.json").read_text())
        normalizer = np.linalg.norm((gt[:, 14] + gt[:, 18] - gt[:, 22] - gt[:, 26]) / 2, axis=-1)
        np.savez_compressed(folder / "targets.npz", gt=gt, eligible=eligible, visibility=vis,
            other=other, normalizer=normalizer, m2=coordinates(tracked["methods"]["m2"]),
            m1=coordinates(tracked["methods"]["m1"]), m0=np.repeat(gt[:1], frames, axis=0))
        info = {"id": name, "seed": seed, "family": family, "frames": frames, "width": width, "height": height,
            "seed_hash": tracked["seedHash"], "identity_case": family in CONFIG["families"][4:],
            "hashes": {n: digest(folder / n) for n in ("frames.rgba", "targets.npz", "tracking.json")},
            "m2_ms": tracked["timings"]["m2"], "events": events}
        write_json(folder / "info.json", info)
        rows.append(info)
        print(f"generated {name} {family} {frames} frames", flush=True)
    write_json(root / (split + ".json"), {"registration_sha256": digest(root / "registration.json"), "sequences": rows})


def load(root, split):
    if split not in CONFIG["splits"]:
        raise PermissionError("No holdout API")
    root = Path(root)
    registered(root)
    manifest = json.loads((root / (split + ".json")).read_text())
    if manifest["registration_sha256"] != digest(root / "registration.json"):
        raise ValueError("Manifest registration mismatch")
    for info in manifest["sequences"]:
        folder = (root / info["id"]).resolve()
        if not folder.is_relative_to(root.resolve()):
            raise ValueError("Path escape")
        for name, sha in info["hashes"].items():
            if digest(folder / name) != sha:
                raise ValueError("Dataset checksum mismatch")
        with np.load(folder / "targets.npz", allow_pickle=False) as z:
            arrays = {k: z[k] for k in z.files}
        pixels = np.memmap(folder / "frames.rgba", dtype=np.uint8, mode="r",
            shape=(info["frames"], info["height"], info["width"], 4))
        yield info, arrays, pixels
