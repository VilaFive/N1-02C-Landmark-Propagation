"""Fresh procedural train/dev only. Opaque ordered masks replace min compositing."""
import json
import subprocess
import time
from pathlib import Path

import numpy as np

from ..vf50_stgr.common import ROOT, GROUPS, canonical_hash, digest, write_json
from ..vf50_stgr.dataset import coordinates
from ..vf50_stgr_v2.dataset import render

HERE = Path(__file__).resolve().parent
CONFIG = json.loads((HERE / "protocol.json").read_text())


def sources():
    paths = []
    for folder in ("vf50_stgr", "vf50_stgr_v2", "vf50_stgr_v21", "vf50_stgr_v3", "vf50_stgr_v31", "vf50_stgr_v32"):
        paths += [p for p in (HERE.parent / folder).rglob("*")
                  if p.suffix in (".py", ".json", ".mjs") and "reports" not in p.parts]
    paths += list((ROOT / "packages/qc-core/src").rglob("*.ts"))
    paths += [ROOT / "scripts/vf50_bp1_labels.json", ROOT / "package.json", ROOT / "tsconfig.json"]
    return {p.relative_to(ROOT).as_posix(): digest(p) for p in sorted(set(paths))}


def register(root, v3, v31):
    assets = {"v3": Path(v3), "v31": Path(v31)}
    hashes = {}
    for key, path in assets.items():
        report = json.loads((path.parent / "report.json").read_text())
        if digest(path) != report["model_sha256"]:
            raise ValueError("Frozen model checksum mismatch")
        hashes[key] = digest(path)
    root = Path(root)
    root.mkdir(parents=True, exist_ok=False)
    write_json(root / "registration.json", {"protocol": CONFIG, "source_hashes": sources(),
        "config_hash": canonical_hash(CONFIG), "models": hashes, "synthetic_only": True,
        "source_head": subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip(),
        "old_calibration_opened": False, "holdout_opened": False})


def registered(root):
    r = json.loads((Path(root) / "registration.json").read_text())
    if r["config_hash"] != canonical_hash(CONFIG) or r["source_hashes"] != sources():
        raise ValueError("Registered source/protocol changed")
    return r


def reserve(root, kind):
    registered(root)
    cap = CONFIG["budgets"][kind]
    folder = Path(root) / "ledger"
    folder.mkdir(exist_ok=True)
    for i in range(cap):
        try:
            with (folder / f"{kind}-{i}.json").open("x") as f:
                json.dump({"kind": kind, "slot": i, "config_hash": canonical_hash(CONFIG)}, f)
            return
        except FileExistsError:
            pass
    raise PermissionError("Experiment cap exhausted: " + kind)


def face_alpha(gt, width, height):
    """Opaque ellipse covers skin/contours; only its narrow boundary is antialiased."""
    yy, xx = np.mgrid[:height, :width]
    center = np.nanmean(gt, axis=0) + [0, -4]
    rx = max(np.ptp(gt[:, 0]) * .83, 38)
    ry = max(np.ptp(gt[:, 1]) * 1.08, 48)
    radius = ((xx - center[0]) / rx) ** 2 + ((yy - center[1]) / ry) ** 2
    return np.clip((1.03 - radius) / .06, 0, 1).astype(np.float32)


def layer(canvas, patch, alpha, dx):
    width = patch.shape[1]
    canvas[:, dx:dx + width] = canvas[:, dx:dx + width] * (1 - alpha[..., None]) + patch * alpha[..., None]


def synthetic(seed, frames, family):
    width, height = CONFIG["size"]
    base_family = "pose" if family == "head_pose" else "full_loss" if family == "full_loss" else "expression"
    im, gt, vis, eligible, events = render(seed, frames, width, height, base_family)
    duplicate = family in ("duplicate", "similar_faces")
    di, dg, _, _, _ = render(seed if duplicate else seed + 17039, frames, width, height, "expression")
    if family == "similar_faces":
        di = di.copy()
        di[..., :3] = np.clip(di[..., :3].astype(float) * .96 + 3, 0, 255).astype(np.uint8)
    canvas = np.full((frames, height, width + 112, 4), 33, np.uint8)
    canvas[..., 3] = 255
    other = np.full_like(gt, np.nan)
    identity_case = family in CONFIG["families"][:8]
    for t in range(frames):
        progress = t / max(frames - 1, 1)
        dx = int(92 * progress) if family == "crossing" else 0
        ox = 112 - int(92 * progress) if family == "crossing" else 55 if family == "near_driver" else 112
        present = not (family == "disappear_return" and frames // 3 <= t < 2 * frames // 3)
        foreground = np.full((height, width + 112, 3), 33., np.float32)
        if present:
            layer(foreground, im[t, ..., :3], face_alpha(gt[t], width, height), dx)
            gt[t, :, 0] += dx
        else:
            eligible[t] = False
            vis[t] = 2
            gt[t] = np.nan
        if identity_case and t >= 10:
            alpha = face_alpha(dg[t], width, height)
            layer(foreground, di[t, ..., :3], alpha, ox)
            other[t] = dg[t] + [ox, 0]
            if present:
                q = np.rint(np.nan_to_num(gt[t]) - [ox, 0]).astype(int)
                inside = (q[:, 0] >= 0) & (q[:, 0] < width) & (q[:, 1] >= 0) & (q[:, 1] < height)
                covered = np.zeros(50, bool)
                covered[inside] = alpha[q[inside, 1], q[inside, 0]] > .15
                eligible[t, covered] = False
                vis[t, covered] = 1
            events[t] = family
        canvas[t, ..., :3] = np.round(np.clip(foreground, 0, 255)).astype(np.uint8)
    if family == "reference_mismatch":
        # Stress only: seed provenance cannot in general be inferred from pixels.
        f = np.full((height, width + 112, 3), 33., np.float32)
        layer(f, di[0, ..., :3], face_alpha(dg[0], width, height), 0)
        canvas[0, ..., :3] = f.astype(np.uint8)
    return canvas, dict(gt=gt, eligible=eligible, visibility=vis, other=other), events


def generate(root, split):
    if split not in ("train", "dev"):
        raise PermissionError("Only fresh train/dev; no calibration/gold/holdout API")
    root = Path(root)
    reserve(root, "generate_" + split)
    rows, started = [], time.monotonic()
    for family_index, family in enumerate(CONFIG["families"]):
        for replica in range(CONFIG["seeds_per_family"][split]):
            if time.monotonic() - started > CONFIG["budgets"]["generation_seconds"]:
                raise TimeoutError("Generation time cap")
            seed = CONFIG["seed"] + (100000 if split == "dev" else 0) + family_index * 1009 + replica * 137
            frames = CONFIG["frames"]["long_term_dev"] if family == "long_term" and split == "dev" else CONFIG["frames"][split]
            pixels, data, events = synthetic(seed, frames, family)
            name = f"v32-{split}-{family_index:02d}-{replica}"
            folder = root / name
            folder.mkdir(exist_ok=False)
            (folder / "frames.rgba").write_bytes(pixels.tobytes())
            height, width = pixels.shape[1:3]
            request = {"schema": "vf50-stgr-synthetic-input-v1", "sequenceId": name, "width": width,
                "height": height, "frames": frames, "rgbaPath": str((folder / "frames.rgba").resolve()),
                "anchor": data["gt"][0].tolist(), "groups": GROUPS}
            write_json(folder / "request.json", request)
            if split == "dev":
                subprocess.run(["node", str(HERE.parent / "vf50_stgr/track_fixture.mjs"),
                    str((folder / "request.json").resolve()), str((folder / "tracking.json").resolve())],
                    cwd=ROOT, check=True, timeout=300)
                tracked = json.loads((folder / "tracking.json").read_text())
                data["m2"] = coordinates(tracked["methods"]["m2"])
            normalizer = np.linalg.norm((data["gt"][:, 14] + data["gt"][:, 18] - data["gt"][:, 22] - data["gt"][:, 26]) / 2, axis=-1)
            normalizer[~(data["visibility"][:, [14, 18, 22, 26]] == 0).all(-1)] = np.nan
            np.savez_compressed(folder / "targets.npz", **data, normalizer=normalizer)
            info = {"id": name, "seed": seed, "family": family, "replica": replica, "frames": frames,
                "width": width, "height": height, "stress": family == "reference_mismatch",
                "seed_hash": canonical_hash(request["anchor"]), "events": events,
                "hashes": {n: digest(folder / n) for n in ("frames.rgba", "targets.npz", "request.json")}}
            if split == "dev":
                info.update(tracker_configs=tracked["configs"], m2_ms=tracked["timings"]["m2"])
                info["hashes"]["tracking.json"] = digest(folder / "tracking.json")
            write_json(folder / "info.json", info)
            rows.append(info)
            print(f"generated {name} {family} frames={frames}", flush=True)
    write_json(root / (split + ".json"), {"registration_sha256": digest(root / "registration.json"), "sequences": rows})


def load(root, split):
    if split not in ("train", "dev"):
        raise PermissionError("No locked/gold loader")
    root = Path(root)
    registered(root)
    manifest = json.loads((root / (split + ".json")).read_text())
    if manifest["registration_sha256"] != digest(root / "registration.json"):
        raise ValueError("Manifest registration changed")
    for info in manifest["sequences"]:
        folder = (root / info["id"]).resolve()
        if not folder.is_relative_to(root.resolve()):
            raise ValueError("Path escape")
        for name, expected in info["hashes"].items():
            if digest(folder / name) != expected:
                raise ValueError("Asset changed")
        with np.load(folder / "targets.npz", allow_pickle=False) as z:
            arrays = {k: z[k] for k in z.files}
        pixels = np.memmap(folder / "frames.rgba", dtype=np.uint8, mode="r",
            shape=(info["frames"], info["height"], info["width"], 4))
        yield info, arrays, pixels
