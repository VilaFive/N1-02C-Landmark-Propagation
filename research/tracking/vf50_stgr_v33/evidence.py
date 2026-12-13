"""Pixel registration of the seed-selected region; no CNN or evaluation inputs.

Regions are proposed by frozen CNN correspondences. This is independent image
verification, NOT an independent face detector, segmentation or identity system.
"""
import json
from pathlib import Path

import numpy as np

from ..vf50_stgr_v32.association import apply

CONFIG = json.loads((Path(__file__).parent / "protocol.json").read_text())
IDENTITY = np.array([[1., 0.], [0., 1.], [0., 0.]])


def correlation(a, b):
    a, b = a.ravel() - a.mean(), b.ravel() - b.mean()
    denominator = np.linalg.norm(a) * np.linalg.norm(b)
    return float(a @ b / denominator) if denominator > 1e-8 else -1.


class RegionEvidence:
    def __init__(self, reference, seed):
        cfg = CONFIG["region"]
        low, high = seed.min(0) - [10, 16], seed.max(0) + [10, 12]
        x, y = np.meshgrid(np.linspace(low[0], high[0], cfg["grid"]),
                           np.linspace(low[1], high[1], cfg["grid"]))
        self.grid = np.column_stack((x.ravel(), y.ravel()))
        self.root = self.patch(reference, IDENTITY)
        self.root.setflags(write=False)
        self.frame = 0
        self.image = None

    def begin(self, image, frame):
        self.image, self.frame = image, frame

    def patch(self, image, matrix):
        xy = apply(matrix, self.grid)
        im = np.asarray(image)
        gray = im.astype(np.float32) / 255 if im.ndim == 2 else im[..., :3].astype(np.float32).mean(-1) / 255
        height, width = gray.shape
        if (xy < 0).any() or (xy[:, 0] >= width - 1).any() or (xy[:, 1] >= height - 1).any():
            return np.full((CONFIG["region"]["grid"],) * 2, np.nan)
        lo = np.floor(xy).astype(int)
        f = xy - lo
        x, y = lo.T
        values = (gray[y, x] * (1-f[:, 0]) * (1-f[:, 1]) + gray[y, x+1] * f[:, 0] * (1-f[:, 1])
                  + gray[y+1, x] * (1-f[:, 0]) * f[:, 1] + gray[y+1, x+1] * f[:, 0] * f[:, 1])
        return values.reshape((CONFIG["region"]["grid"],) * 2)

    def compare(self, patch, reference):
        if not np.isfinite(patch).all() or not np.isfinite(reference).all():
            return {"ncc": -1., "mae": 1., "quadrant_min": -1., "gradient_ncc": -1., "texture": 0., "passed": False}
        n = patch.shape[0] // 2
        quadrants = [correlation(patch[y:y+n, x:x+n], reference[y:y+n, x:x+n]) for y in (0, n) for x in (0, n)]
        gradient = correlation(np.stack(np.gradient(patch)), np.stack(np.gradient(reference)))
        ncc, mae, texture = correlation(patch, reference), float(np.abs(patch-reference).mean()), float(patch.std())
        cfg = CONFIG["region"]
        passed = (ncc >= cfg["minimum_ncc"] and mae <= cfg["maximum_mae"] and
                  min(quadrants) >= cfg["minimum_quadrant_ncc"] and gradient >= cfg["minimum_gradient_ncc"] and
                  texture >= cfg["minimum_texture"])
        return {"ncc": ncc, "mae": mae, "quadrant_min": min(quadrants), "gradient_ncc": gradient,
                "texture": texture, "passed": bool(passed)}

    def evaluate(self, hypothesis, track=None):
        patch = self.patch(self.image, hypothesis["matrix"])
        root = self.compare(patch, self.root)
        previous = self.compare(patch, track.patch) if track is not None else root
        # Registration must support the proposed transform at its actual location.
        # A better offset is diagnostic only; it never changes output coordinates.
        radius = CONFIG["region"]["registration_radius"]
        scores = []
        for dx, dy in ((-radius, 0), (radius, 0), (0, -radius), (0, radius)):
            shifted = hypothesis["matrix"].copy()
            shifted[2] += [dx, dy]
            p = self.patch(self.image, shifted)
            scores.append(correlation(p, self.root) if np.isfinite(p).all() else -1.)
        registered = root["ncc"] >= max(scores) - .06
        lineage = track is None or track.lineage == "human-seed:0"
        return {"root": root, "previous": previous, "registered": bool(registered),
                "multi_reference": bool(previous["passed"]), "lineage": bool(lineage),
                "verified": bool(root["passed"] and registered and lineage),
                "frame": self.frame, "reference": 0, "matrix": hypothesis["matrix"].tolist(),
                "source": "raw-pixel-region-registration", "independent_detector": False}
