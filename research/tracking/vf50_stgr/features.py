"""One causal feature implementation for training and inference; never accepts targets."""
from __future__ import annotations

import numpy as np

from .common import topology, validate_xy
from .geometry import conditioned_affine, patch_evidence

FEATURES = ("x", "y", "base_x", "base_y", "dx", "dy", "vx", "vy", "ax", "ay",
            "m2_valid", "missing", "fb", "lk_residual", "min_eigen", "coarse_score", "coarse_margin",
            "geometry_residual", "neighbor_agreement", "patch_texture", "anchor_age", "since_valid",
            "visible", "occluded", "outside", "unknown", "base_valid", "image_available",
            "ncc", "peak_margin", "peak_dx", "peak_dy", "affine_condition", "loo_instability",
            "support", "neighbor_reliability", "temporal_consistency")
INPUT_CHANNELS = len(FEATURES)*2
MOTION = tuple(FEATURES.index(n) for n in ("dx", "dy", "vx", "vy", "ax", "ay", "since_valid", "temporal_consistency"))
IMAGE = tuple(FEATURES.index(n) for n in ("lk_residual", "min_eigen", "coarse_score", "patch_texture", "ncc", "peak_margin", "peak_dx", "peak_dy", "image_available"))


class FeatureExtractor:
    def __init__(self):
        self.reset()
        self.adjacency = topology()[0]

    def reset(self):
        self.key = None
        self.frame = None
        self.previous = None
        self.velocity = None
        self.last_valid = None

    def step(self, *, gray, anchor_gray, anchor, observed, diagnostics, identity,
             frame_index, anchor_frame=0, seed_visibility=None):
        """Identity=(sequence, driver, generation, seed hash, revision), no gold fields."""
        gray, anchor_gray = np.asarray(gray), np.asarray(anchor_gray)
        if gray.ndim != 2 or gray.shape != anchor_gray.shape or not np.isfinite(gray).all() or not np.isfinite(anchor_gray).all():
            raise ValueError("Invalid original grayscale pixels")
        h, w = gray.shape
        anchor, observed = np.asarray(anchor), np.asarray(observed)
        validate_xy(anchor, w, h)
        valid = validate_xy(observed, w, h)
        if not isinstance(frame_index, int) or frame_index < anchor_frame or not isinstance(anchor_frame, int):
            raise ValueError("Invalid frame mapping")
        if not isinstance(identity, tuple) or len(identity) != 5 or any(v is None for v in identity):
            raise ValueError("Missing lineage identity")
        if self.key != identity or (self.frame is not None and frame_index != self.frame+1):
            self.reset()
            self.key = identity
        if self.last_valid is None:
            self.last_valid = np.full(50, anchor_frame, dtype=int)
        value = np.zeros((50, len(FEATURES)), np.float32)
        mask = np.zeros_like(value)

        def put(name, data, available=True):
            j = FEATURES.index(name)
            a = np.broadcast_to(np.asarray(data), (50,))
            ok = np.broadcast_to(np.asarray(available), (50,)) & np.isfinite(a)
            value[ok, j] = a[ok]
            mask[ok, j] = 1

        put("x", observed[:, 0]/w, valid)
        put("y", observed[:, 1]/h, valid)
        put("m2_valid", valid)
        put("missing", ~valid)
        scale = float(np.linalg.norm((anchor[14]+anchor[18]-anchor[22]-anchor[26])/2))
        scale_valid = np.isfinite(scale) and scale > 1
        fit = conditioned_affine(anchor, observed, w, h) if scale_valid else None
        base = fit["base"] if fit else np.full((50, 2), np.nan, np.float32)
        base_valid = np.isfinite(base).all(-1)
        put("base_x", base[:, 0]/w, base_valid)
        put("base_y", base[:, 1]/h, base_valid)
        put("base_valid", base_valid)
        if fit:
            put("geometry_residual", fit["residual"]/scale)
            put("affine_condition", fit["condition"]/20)
            put("loo_instability", fit["instability"]/scale)
            put("support", fit["support"]/50)
        delta = observed-anchor
        if scale_valid:
            put("dx", delta[:, 0]/scale, valid)
            put("dy", delta[:, 1]/scale, valid)
        velocity = np.full((50, 2), np.nan, np.float32)
        if self.previous is not None and scale_valid:
            joint = valid & np.isfinite(self.previous).all(-1)
            velocity[joint] = observed[joint]-self.previous[joint]
            put("vx", velocity[:, 0]/scale, joint)
            put("vy", velocity[:, 1]/scale, joint)
            if self.velocity is not None:
                accel = velocity-self.velocity
                good = np.isfinite(accel).all(-1)
                put("ax", accel[:, 0]/scale, good)
                put("ay", accel[:, 1]/scale, good)
                put("temporal_consistency", np.linalg.norm(accel, axis=-1)/scale, good)
        degree = self.adjacency.sum(-1)
        neighbor_valid = (self.adjacency@valid.astype(float))/degree
        put("neighbor_reliability", neighbor_valid)
        if fit:
            err = np.linalg.norm(np.nan_to_num(observed-base), axis=-1)
            num = self.adjacency@(np.where(valid & base_valid, err, 0))
            den = self.adjacency@(valid & base_valid).astype(float)
            put("neighbor_agreement", num/np.maximum(den, 1)/scale, den > 0)
        put("anchor_age", (frame_index-anchor_frame)/120)
        self.last_valid[valid] = frame_index
        put("since_valid", (frame_index-self.last_valid)/120)
        # Visibility inherited from the explicit anchor is an input state, not target visibility.
        states = np.full(50, 3) if seed_visibility is None else np.asarray(seed_visibility)
        if states.shape != (50,) or not np.isin(states, [0, 1, 2, 3]).all():
            raise ValueError("Invalid anchor visibility")
        for state, name in enumerate(("visible", "occluded", "outside", "unknown")):
            put(name, states == state)
        diagnostics = diagnostics or [{} for _ in range(50)]
        if len(diagnostics) != 50:
            raise ValueError("Diagnostic slot mismatch")
        for name, key, divisor in (("fb", "fbError", 10), ("coarse_margin", "coarseMatchMargin", 1)):
            arr = np.array([np.nan if d.get(key) is None else d[key] for d in diagnostics], float)
            put(name, arr/divisor)
        evidence = np.zeros((50, 4), np.float32)
        for i in range(50):
            center = observed[i] if valid[i] else base[i]
            if not np.isfinite(center).all():
                continue
            ev = patch_evidence(anchor_gray, gray, anchor[i], center)
            if ev is None:
                continue
            for name, data in (("image_available", 1), ("ncc", ev["ncc"]), ("peak_margin", ev["margin"]),
                               ("patch_texture", ev["texture"]), ("lk_residual", ev["ssd"]),
                               ("coarse_score", ev["ssd"]), ("min_eigen", ev["eigen"]),
                               ("peak_dx", ev["offset"][0]/scale if scale_valid else np.nan),
                               ("peak_dy", ev["offset"][1]/scale if scale_valid else np.nan)):
                j = FEATURES.index(name)
                if np.isfinite(data):
                    value[i, j], mask[i, j] = data, 1
            evidence[i] = (ev["ncc"], ev["margin"], ev["texture"], 1)
        # This residual/score is a research patch measurement, not an invented internal LK diagnostic.
        self.previous, self.velocity, self.frame = observed.copy(), velocity, frame_index
        features = np.concatenate((np.clip(value, -10, 10), mask), -1)
        if not np.isfinite(features).all():
            raise ValueError("Non-finite features")
        return {"features": features, "base": base, "base_valid": base_valid,
                "m2_valid": valid, "evidence": evidence, "scale": scale if scale_valid else None}


def ablate(features, name):
    result = features.copy()
    n = len(FEATURES)
    indexes = MOTION if name == "no_motion" else IMAGE if name == "no_image" else ()
    result[..., list(indexes)] = 0
    result[..., [i+n for i in indexes]] = 0
    return result
