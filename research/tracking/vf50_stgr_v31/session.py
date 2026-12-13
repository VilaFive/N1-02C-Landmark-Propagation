"""Root-image verified geometry proposals and bounded causal machine memory."""
import copy

import numpy as np
import torch
from torch.nn import functional as F

from ..vf50_stgr.common import GROUPS, validate_xy
from ..vf50_stgr_v2.geometry import _fit, transform
from ..vf50_stgr_v21.temporal import LandmarkMemory
from ..vf50_stgr_v3.correspondence import Matcher, image_tensor, sample
from ..vf50_stgr_v3.data import CONFIG as V3
from .data import CONFIG


class ExactMatcher(Matcher):
    @torch.inference_mode()
    def candidates(self, image, frame):
        rows = super().candidates(image, frame)
        self.dst = self.model.encode(image_tensor(image, self.device))
        self.current_frame = frame
        return rows

    @torch.inference_mode()
    def evidence(self, xy):
        """Recompute every acceptance score at the actual final coordinate."""
        xy = np.asarray(xy, np.float32)
        validate_xy(xy, self.width, self.height)
        finite = np.isfinite(xy).all(-1)
        q = torch.tensor(np.nan_to_num(xy), device=self.device)[None]
        point = F.normalize(sample(self.dst, q, (self.width, self.height)), dim=-1)[0]
        sim = (point * self.query[0]).sum(-1)
        n, c = point.shape
        h, w = self.dst.shape[-2:]
        reverse = (point @ self.ref_features[0].reshape(c, -1)).argmax(-1)
        back = torch.stack(((reverse % w) * (self.width - 1) / (w - 1),
            (reverse // w) * (self.height - 1) / (h - 1)), -1)
        cycle = torch.linalg.vector_norm(back - torch.tensor(self.seed, device=self.device), dim=-1)
        heat = self.query[0] @ self.dst[0].reshape(c, -1)
        yy, xx = torch.meshgrid(torch.linspace(0, self.height - 1, h, device=self.device),
            torch.linspace(0, self.width - 1, w, device=self.device), indexing="ij")
        distance = (xx.flatten()[None] - q[0, :, 0, None]) ** 2 + (yy.flatten()[None] - q[0, :, 1, None]) ** 2
        competitor = heat.masked_fill(distance <= V3["candidate"]["nms_pixels"] ** 2, -1e9).max(-1).values
        # Margin uses similarity at final xy, never the old raw-peak score.
        margin = sim - competitor
        sim, cycle, margin = (x.cpu().numpy() for x in (sim, cycle, margin))
        return [{"xy": xy[i].tolist() if finite[i] else None, "frame": self.current_frame,
            "reference": self.reference_frame, "similarity": float(sim[i]),
            "cycle_px": float(cycle[i]), "margin": float(margin[i]), "finite": bool(finite[i])} for i in range(n)]


def ambiguous_driver(candidates):
    """Image-only alternative coherent displacement; identity metadata is unused.

    This conservative duplicate detector is not a complete driver recognizer.
    """
    bins = {}
    cfg = CONFIG["policy"]
    for i, options in enumerate(candidates):
        first = options[0]
        for other in options[1:]:
            delta = np.array(other["xy"]) - first["xy"]
            if np.linalg.norm(delta) < cfg["identity_alternative_radius"]:
                continue
            if other["image_evidence"]["similarity"] < first["image_evidence"]["similarity"] - cfg["identity_similarity_gap"]:
                continue
            key = tuple(np.rint(delta / 12).astype(int))
            bins.setdefault(key, set()).add(i)
    support = max((len(v) for v in bins.values()), default=0)
    return support >= cfg["identity_alternative_min_support"], support


def geometry(seed, m2, candidates):
    top = np.array([r[0]["xy"] for r in candidates])
    image_valid = np.array([r[0]["safe_image"] for r in candidates])
    mv = np.isfinite(m2).all(-1)
    # Production validity alone is not an image verification of an anchor.
    supported = image_valid & (~mv | (np.linalg.norm(m2 - top, axis=-1) <= 3))
    observed = np.where(mv[:, None], m2, top)
    if supported.sum() < CONFIG["policy"]["geometry_min_support"]:
        return None, supported
    fit = _fit(seed[supported], observed[supported], "affine")
    sim = _fit(seed[supported], observed[supported], "similarity")
    if fit is None or sim is None:
        return None, supported
    expected = transform(fit, seed)
    if np.median(np.linalg.norm(expected - transform(sim, seed), axis=-1)) > 3:
        return None, supported
    # Local non-rigid residuals from other image-supported anatomical neighbors.
    global_expected = expected.copy()
    for a, b in GROUPS:
        for i in range(a, b):
            neighbors = np.flatnonzero(supported[a:b]) + a
            neighbors = neighbors[neighbors != i]
            if len(neighbors) >= 3:
                delta = np.median(observed[neighbors] - global_expected[neighbors], axis=0)
                expected[i] += np.clip(delta, -2, 2)
    return expected, supported


def build_features(candidates, expected, memory, frame, width, height):
    """Inference-only CNN/geometry/neighbor/reference/temporal inputs."""
    features = np.zeros((50, 4 * 8 + 8), np.float32)
    for i, options in enumerate(candidates):
        state = memory.points[i]
        for j, c in enumerate(options[:4]):
            e = c["image_evidence"]
            distance = float(np.linalg.norm(np.array(c["xy"]) - expected[i])) if expected is not None else 20.
            features[i, j * 8:(j + 1) * 8] = [c["xy"][0] / width, c["xy"][1] / height,
                e["similarity"], e["margin"], e["cycle_px"] / 10,
                c["uncertainty"]["normalized_entropy"], min(distance, 40) / 20, float(c["safe_image"])]
        neighbors = next((range(a, b) for a, b in GROUPS if a <= i < b))
        reliability = np.mean([memory.points[k]["state"] in ("TRACKED", "MACHINE_RECOVERED") for k in neighbors])
        features[i, -8:] = [*np.clip(np.array(state["velocity"]) / 10, -1, 1),
            min(frame - (state["last_image"] or 0), 100) / 100,
            min(state["failures"], 20) / 20, min(state["successes"], 100) / 100,
            state["depth"] / 3, reliability, float(expected is not None)]
    return features


class ResearchSession:
    def __init__(self, model, reference, seed, identity, *, mode="geometry", fusion=None):
        if model is None or len(identity) != 5 or any(v is None or v == "" for v in identity):
            raise ValueError("Model and complete identity/revision required")
        if mode not in ("cnn", "geometry"):
            raise ValueError("Unknown research policy")
        self.height, self.width = np.asarray(reference).shape[:2]
        validate_xy(seed, self.width, self.height, allow_missing=False)
        self.seed = np.array(seed, copy=True)
        self.identity = tuple(identity)
        self.matcher = ExactMatcher(model, reference, seed)
        self.memory = LandmarkMemory()
        self.frame, self.closed = 0, False
        self.mode, self.fusion = mode, fusion
        self.history = []
        for i, xy in enumerate(seed):
            self.memory.observe(i, xy.tolist(), 0, source="m2", independent=True)

    def invalidate(self):
        self.closed, self.matcher = True, None
        self.history.clear()

    def step(self, image, m2, identity, frame, *, native_ids=(), seed_outside=(), cancelled=False):
        if self.closed or cancelled or tuple(identity) != self.identity or frame != self.frame + 1:
            self.invalidate()
            raise ValueError("Cancelled/stale/reseed/revision")
        try:
            if np.asarray(image).shape[:2] != (self.height, self.width):
                raise ValueError("Image dimensions")
            valid = validate_xy(m2, self.width, self.height)
            if np.asarray(m2).shape != (50, 2):
                raise ValueError("Exactly 50 slots required")
            rows = self.matcher.candidates(image, frame)
        except Exception:
            self.invalidate()
            raise
        expected, support = geometry(self.seed, m2, rows)
        if self.mode == "cnn":
            expected = None
        ambiguous, alternative_support = ambiguous_driver(rows)
        features = build_features(rows, expected, self.memory, frame, self.width, self.height)
        self.history.append(features)
        self.history = self.history[-8:]
        choices = np.zeros(50, int)
        if self.fusion is not None:
            with torch.inference_mode():
                x = torch.tensor(np.array(self.history), device=next(self.fusion.parameters()).device)[None]
                probabilities = self.fusion(x)[0, -1].softmax(-1)
                prob, selected = probabilities.max(-1)
                choices = selected.cpu().numpy()
                choices[prob.cpu().numpy() < CONFIG["policy"]["fusion_probability"]] = 4
        selected = [copy.deepcopy(rows[i][min(int(choices[i]), 3)]) for i in range(50)]
        original = np.array([c["xy"] for c in selected])
        refined = original.copy()
        if self.mode != "cnn" and expected is not None:
            delta = expected - refined
            length = np.linalg.norm(delta, axis=-1)
            shift = delta * np.minimum(.5, CONFIG["policy"]["geometry_max_shift"] / np.maximum(length, 1e-9))[:, None]
            refined[length <= 4] += shift[length <= 4]
        refined = np.clip(refined, [0, 0], [self.width - 1, self.height - 1])
        final_evidence = self.matcher.evidence(refined)
        original_evidence = self.matcher.evidence(original)
        prediction = np.asarray(m2).copy()
        accepted, shadow, corrected = [], [], 0
        for i, c in enumerate(selected):
            if valid[i]:
                if (rows[i][0]["safe_image"] and np.linalg.norm(np.array(m2[i]) - rows[i][0]["xy"]) > 5) or ambiguous:
                    shadow.append({"semantic_id": i, "reason": "identity_ambiguity" if ambiguous else "image_disagreement"})
                self.memory.observe(i, m2[i].tolist(), frame, source="m2")
                continue
            if i in native_ids or i in seed_outside or ambiguous or choices[i] == 4:
                self.memory.fail(i, frame)
                continue
            e, original_e = final_evidence[i], original_evidence[i]
            if e["similarity"] < original_e["similarity"] - .005:
                refined[i], e = original[i], original_e
            cfg = V3["candidate"]
            safe = e["finite"] and e["similarity"] >= cfg["min_similarity"] and e["margin"] >= cfg["min_margin"] and e["cycle_px"] <= cfg["max_cycle_pixels"] and c["uncertainty"]["normalized_entropy"] <= cfg["max_entropy"]
            if expected is not None and np.linalg.norm(refined[i] - expected[i]) > 8:
                safe = False
            if not safe:
                self.memory.fail(i, frame)
                continue
            changed = not np.array_equal(refined[i], original[i])
            corrected += int(changed)
            e = {**e, "identity": list(self.identity), "xy": refined[i].tolist()}
            c.update(xy=refined[i].tolist(), image_evidence=e, source="geometry-image" if changed else "learned-image",
                lineage={"identity": list(self.identity), "human_seed_hash": self.identity[3], "reference_frame": 0,
                    "machine_hypothesis": True, "depth": 1, "human_confirmed": False}, visibility="unknown", autoApply=False)
            self.memory.observe(i, c["xy"], frame, source="human-reference", independent=True,
                reference=0, sigma=1 + 4 * c["uncertainty"]["normalized_entropy"])
            prediction[i] = refined[i]
            accepted.append(c)
        self.frame = frame
        return {"prediction": prediction, "accepted": accepted, "shadow": shadow, "candidates": rows,
            "features": features, "ambiguous_driver": ambiguous, "alternative_support": alternative_support,
            "geometry_corrected": corrected, "state": self.memory.points, "production_enabled": False}
