"""Versioned metadata, atomic artifacts and the exact BP1 graph."""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import random
import xml.etree.ElementTree as ET

import numpy as np

ROOT = Path(__file__).resolve().parents[3]
HERE = Path(__file__).resolve().parent
VERSION = "vf50-stgr-0.1.0"
GROUPS = ((0, 5), (5, 10), (10, 14), (14, 22), (22, 30), (30, 42), (42, 50))
GROUP_NAMES = ("left_brow", "right_brow", "nose", "left_eye", "right_eye", "outer_lip", "inner_lip")


def digest(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def canonical_hash(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()).hexdigest()


def write_json(path, value, *, replace=False):
    """Refuse overwrites by default; a temporary file is never a published run."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists() and not replace:
        raise FileExistsError(path)
    raw = json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    temporary = path.with_suffix(path.suffix + ".tmp")
    with open(temporary, "x", encoding="utf-8") as f:
        f.write(raw)
    if replace:
        os.replace(temporary, path)
    else:
        # Hard link publishes without an overwrite race, on the same filesystem.
        try:
            os.link(temporary, path)
        finally:
            temporary.unlink()


def topology():
    path = ROOT / "scripts/vf50_bp1_labels.json"
    edges, ids = [], []
    for group in json.loads(path.read_text(encoding="utf-8")):
        svg = ET.fromstring("<svg>" + group["svg"] + "</svg>")
        nodes = {n.attrib["data-node-id"]: int(n.attrib["data-label-name"]) for n in svg.iter("circle")}
        ids.extend(nodes.values())
        edges.extend((nodes[n.attrib["data-node-from"]], nodes[n.attrib["data-node-to"]]) for n in svg.iter("line"))
    if sorted(ids) != list(range(50)) or len(edges) != 47:
        raise ValueError("BP1 topology mismatch")
    adjacency = np.eye(50, dtype=np.float32)
    for a, b in edges:
        adjacency[a, b] = adjacency[b, a] = 1
    return adjacency, edges, digest(path)


def seed_all(seed):
    import torch
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)
    torch.set_num_threads(2)
    torch.use_deterministic_algorithms(True)


def validate_xy(xy, width, height, *, allow_missing=True):
    xy = np.asarray(xy)
    if xy.shape[-2:] != (50, 2):
        raise ValueError("Expected 50 semantic slots")
    partial = np.isfinite(xy).sum(-1) == 1
    if partial.any() or np.isinf(xy).any():
        raise ValueError("Partial/non-finite coordinate")
    valid = np.isfinite(xy).all(-1)
    if not allow_missing and not valid.all():
        raise ValueError("Missing coordinate")
    if ((xy[..., 0][valid] < 0) | (xy[..., 0][valid] >= width) |
            (xy[..., 1][valid] < 0) | (xy[..., 1][valid] >= height)).any():
        raise ValueError("Out-of-bounds coordinate")
    return valid
