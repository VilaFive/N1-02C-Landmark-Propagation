"""Measured serial M2 bridge + research timing; no browser inference claim."""
import json
import subprocess
import time
from pathlib import Path

import numpy as np
import torch

from ..vf50_stgr.common import ROOT, GROUPS, digest, write_json
from ..vf50_stgr.dataset import coordinates
from ..vf50_stgr_v3.correspondence import load_model
from .data import load, reserve
from .session import IdentitySession


def runtime(root):
    root = Path(root)
    reserve(root, "runtime_trials")
    folder = root / "runtime"
    folder.mkdir(exist_ok=False)
    info, data, pixels = next(load(root, "dev"))
    frames = 60
    report = json.loads((root / "training/report.json").read_text())
    rows = []
    for device in (["cpu", "cuda"] if torch.cuda.is_available() else ["cpu"]):
        start = time.perf_counter()
        rgba = folder / (device + ".rgba")
        rgba.write_bytes(pixels[:frames].tobytes())
        request = {"schema": "vf50-stgr-synthetic-input-v1", "sequenceId": "v32-runtime-" + device,
            "width": info["width"], "height": info["height"], "frames": frames,
            "rgbaPath": str(rgba.resolve()), "anchor": data["gt"][0].tolist(), "groups": GROUPS}
        request_path, result_path = folder / (device + "-request.json"), folder / (device + "-tracking.json")
        write_json(request_path, request)
        bridge_start = time.perf_counter()
        subprocess.run(["node", str(ROOT / "research/tracking/vf50_stgr/track_fixture.mjs"),
            str(request_path.resolve()), str(result_path.resolve())], check=True, timeout=300, stdout=subprocess.DEVNULL)
        bridge_seconds = time.perf_counter() - bridge_start
        tracked = json.loads(result_path.read_text())
        m2 = coordinates(tracked["methods"]["m2"])
        model, _ = load_model(root / "training/model.pt", device, report["model_sha256"])
        session = IdentitySession(model, pixels[0], data["gt"][0], ("runtime", "driver", 1, info["seed_hash"], "r1"))
        times = []
        for t in range(1, frames):
            if device == "cuda":
                torch.cuda.synchronize()
            tick = time.perf_counter()
            session.step(pixels[t], m2[t], session.identity, t)
            if device == "cuda":
                torch.cuda.synchronize()
            times.append((time.perf_counter() - tick) * 1000)
        rows.append({"device": device, "transitions": frames - 1, "serial_pixels_bridge_research_seconds": time.perf_counter() - start,
            "bridge_seconds": bridge_seconds, "research_p50_ms": float(np.median(times)),
            "research_p95_ms": float(np.quantile(times, .95)), "target_encodes": session.matcher.target_encodes,
            "scope": "serial bridge (M0/M1/M2 + serialization) then research; not interleaved per-frame latency",
            "browser": "NOT_PORTED", "model_sha256": report["model_sha256"]})
    write_json(folder / "report.json", {"runs": rows, "annotation_time_measured": False})
