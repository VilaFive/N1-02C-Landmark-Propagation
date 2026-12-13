"""Actual serial raw pixels -> production M2 -> research Full pipeline.

The tracker bridge additionally computes M0/M1: its overhead is disclosed.
This is Python/Node sequence timing, never a browser benchmark.
"""
import ctypes
import json
import os
import subprocess
import time
from pathlib import Path

import numpy as np
import torch

from ..vf50_stgr.common import ROOT, GROUPS, digest, write_json
from ..vf50_stgr.dataset import coordinates
from ..vf50_stgr_v3.correspondence import load_model
from .data import HERE, load, reserve
from .session import ResearchSession
from .training import load_fusion


def peak_rss():
    if os.name != "nt":
        import resource
        return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss * 1024
    class Counters(ctypes.Structure):
        _fields_ = [("cb", ctypes.c_ulong), ("PageFaultCount", ctypes.c_ulong),
            *[(name, ctypes.c_size_t) for name in ("PeakWorkingSetSize", "WorkingSetSize", "QuotaPeakPagedPoolUsage",
                "QuotaPagedPoolUsage", "QuotaPeakNonPagedPoolUsage", "QuotaNonPagedPoolUsage", "PagefileUsage", "PeakPagefileUsage")]]
    value = Counters()
    value.cb = ctypes.sizeof(value)
    kernel = ctypes.windll.kernel32
    kernel.GetCurrentProcess.restype = ctypes.c_void_p
    if not ctypes.windll.psapi.GetProcessMemoryInfo(ctypes.c_void_p(kernel.GetCurrentProcess()), ctypes.byref(value), value.cb):
        return None
    return int(value.PeakWorkingSetSize)


def runtime(root, base):
    root, base = Path(root), Path(base)
    reserve(root, "runtime")
    folder = root / "runtime"
    folder.mkdir(exist_ok=False)
    info, data, pixels = next(iter(load(root, "dev")))
    count = 60
    raw = np.array(pixels[:count])
    (folder / "frames.rgba").write_bytes(raw.tobytes())
    write_json(folder / "request.json", {"schema": "vf50-stgr-synthetic-input-v1", "sequenceId": "runtime-v31",
        "width": info["width"], "height": info["height"], "frames": count,
        "rgbaPath": str((folder / "frames.rgba").resolve()), "anchor": data["gt"][0].tolist(), "groups": GROUPS})
    started = time.perf_counter()
    subprocess.run(["node", str(HERE.parent / "vf50_stgr/track_fixture.mjs"),
        str((folder / "request.json").resolve()), str((folder / "tracking.json").resolve())], cwd=ROOT, check=True, timeout=180)
    m2_wall = time.perf_counter() - started
    tracking = json.loads((folder / "tracking.json").read_text())
    m2 = coordinates(tracking["methods"]["m2"])
    baseline = json.loads((base / "training/report.json").read_text())
    devices = ["cpu"] + (["cuda"] if torch.cuda.is_available() else [])
    rows = []
    for device in devices:
        model, _ = load_model(base / "training/model.pt", device, baseline["model_sha256"])
        fusion = load_fusion(root, "GNN_GRU", device)
        if device == "cuda":
            torch.cuda.reset_peak_memory_stats()
        who = ("runtime", "driver", 1, info["seed_hash"], "r1")
        times = []
        clock = time.perf_counter()
        session = ResearchSession(model, raw[0], data["gt"][0], who, fusion=fusion)
        for t in range(1, count):
            start = time.perf_counter()
            session.step(raw[t], m2[t], who, t)
            if device == "cuda":
                torch.cuda.synchronize()
            times.append((time.perf_counter() - start) * 1000)
        wall = time.perf_counter() - clock
        rows.append({"device": device, "frames": count - 1, "research_sequence_seconds": wall,
            "serial_pixel_to_m2_to_full_seconds": m2_wall + wall,
            "research_p50_ms": float(np.median(times)), "research_p95_ms": float(np.quantile(times, .95)),
            "parent_peak_rss_bytes": peak_rss(),
            "cuda_peak_allocated_bytes": torch.cuda.max_memory_allocated() if device == "cuda" else None,
            "cuda_peak_reserved_bytes": torch.cuda.max_memory_reserved() if device == "cuda" else None})
    result = {"rows": rows, "m2_bridge_seconds": m2_wall, "tracker_stage_timings": tracking["timings"],
        "cnn_asset_bytes": (base / "training/model.pt").stat().st_size,
        "fusion_asset_bytes": (root / "fusion-training/GNN_GRU.pt").stat().st_size,
        "raw_pixels_sha256": digest(folder / "frames.rgba"), "browser": "NOT_MEASURED",
        "limits": "Batch serial pipeline, not frame-interleaved; tracker bridge includes M0/M1/M2 + JSON + process startup. Research p50/p95 excludes M2. Parent peak RSS includes earlier trials, excludes Node child. No dedicated per-stage GPU profiler, decoded-video timing, browser runtime or human-time claim."}
    write_json(folder / "report.json", result)
    return result
