"""One target encoding; global fallback plus candidates for each face hypothesis."""
import math

import numpy as np
import torch
from torch.nn import functional as F

from ..vf50_stgr.common import GROUPS
from ..vf50_stgr_v3.correspondence import Matcher, image_tensor, sample
from ..vf50_stgr_v3.data import CONFIG as V3
from .association import apply
from .contours import prepare_contours, prepared_evidence
from .data import CONFIG


def contextual_safe(e):
    c = CONFIG["candidate"]
    base = bool(e["finite"] and e["similarity"] >= c["minimum_similarity"] and e["cycle_px"] <= c["maximum_cycle"])
    global_safe = e["global_margin"] >= c["conditional_margin"] and e["global_entropy"] <= c["maximum_entropy"]
    explained = (e["competitor_excluded"] and e["conditional_margin"] >= c["conditional_margin"]
                 and e["conditional_entropy"] <= c["maximum_entropy"] and e["contour"]["compatible"])
    return bool(base and (global_safe or explained))


class FaceMatcher(Matcher):
    def __init__(self, model, reference, seed):
        super().__init__(model, reference, seed)
        self.target_encodes = 0

    @torch.inference_mode()
    def begin(self, image, frame):
        if np.asarray(image).shape[:2] != (self.height, self.width) or frame <= self.reference_frame:
            raise ValueError("Dimensions/noncausal frame")
        self.frame = frame
        self.mask_cache, self.contour_cache = {}, {}
        self.dst = self.model.encode(image_tensor(image, self.device))
        self.target_encodes += 1
        self.heat_t = self.query[0] @ self.dst[0].flatten(1)
        self.heat = self.heat_t.cpu().numpy()
        h, w = self.dst.shape[-2:]
        yy, xx = np.mgrid[:h, :w]
        self.grid = np.column_stack((xx.ravel() * (self.width - 1) / (w - 1), yy.ravel() * (self.height - 1) / (h - 1))).astype(np.float32)
        self.grid_t = torch.tensor(self.grid, device=self.device)
        logits = self.heat / V3["training"]["temperature"]
        p = np.exp(logits - logits.max(-1, keepdims=True))
        p /= p.sum(-1, keepdims=True)
        self.entropy = -(p * np.log(np.maximum(p, 1e-12))).sum(-1) / math.log(len(self.grid))

    @torch.inference_mode()
    def appearance(self, xy):
        q = torch.tensor(xy, device=self.device, dtype=torch.float32)[None]
        desc = F.normalize(sample(self.dst, q, (self.width, self.height)), dim=-1)
        return float((desc * self.query).sum(-1).mean())

    def mask(self, expected, i):
        key = expected.tobytes(), i
        if key in self.mask_cache:
            return self.mask_cache[key]
        radius = CONFIG["candidate"]["semantic_radius"]
        distance = np.linalg.norm(self.grid - expected[i], axis=-1)
        mask = distance <= radius
        a, b = next((a, b) for a, b in GROUPS if a <= i < b)
        other = [j for j in range(a, b) if j != i and np.linalg.norm(expected[j] - expected[i]) > 3]
        if other:
            indices = np.flatnonzero(mask)
            alternative = np.linalg.norm(self.grid[indices, None] - expected[other][None], axis=-1).min(-1)
            mask[indices] &= distance[indices] <= alternative + 2
        self.mask_cache[key] = mask
        return mask

    @torch.inference_mode()
    def peaks(self, masks, k, face_id=None, expected=None):
        heat = torch.as_tensor(self.heat, device=self.device)
        grid = torch.as_tensor(self.grid, device=self.device, dtype=torch.float32)
        mask = torch.as_tensor(masks, device=self.device)
        work = heat.masked_fill(~mask, -1e9)
        raw, xy, active = [], [], []
        for _ in range(k):
            indexes = work.argmax(-1)
            finite = work[torch.arange(50, device=self.device), indexes] > -1e8
            centers = grid[indexes]
            d2 = ((grid[None] - centers[:, None]) ** 2).sum(-1)
            local = (d2 <= 8) & mask
            p = (heat / .07).masked_fill(~local, -1e9).softmax(-1)
            refined = p @ grid
            refined[~finite] = float("nan")
            raw.append(centers)
            xy.append(refined)
            active.append(finite)
            work.masked_fill_(d2 <= 25, -1e9)
        xy = torch.stack(xy, dim=1).cpu().numpy()
        raw = torch.stack(raw, dim=1).cpu().numpy()
        active = torch.stack(active, dim=1).cpu().numpy()
        evidence = self.evidence(xy, masks, expected)
        rows = []
        for i in range(50):
            options = []
            for j in range(k):
                if not active[i, j]:
                    continue
                e = evidence[i][j]
                options.append({"semantic_id": i, "xy": xy[i, j].tolist(), "raw": raw[i, j].tolist(),
                    "rank": j, "face_hypothesis": face_id, "reference": 0, "image_evidence": e,
                    "safe_image": contextual_safe(e), "uncertainty": {"normalized_entropy": e["global_entropy"], "calibrated": False}})
            rows.append(options)
        return rows

    def global_candidates(self):
        return self.peaks(np.ones_like(self.heat, bool), V3["candidate"]["top_k"])

    def face_candidates(self, hypothesis, face_id):
        expected = apply(hypothesis["matrix"], self.seed)
        masks = np.array([self.mask(expected, i) for i in range(50)])
        return self.peaks(masks, CONFIG["candidate"]["local_top_k"], face_id, expected)

    @torch.inference_mode()
    def evidence(self, xy, masks=None, expected=None):
        """All evidence is recomputed at returned subpixel coordinates."""
        xy = np.asarray(xy, np.float32)
        if xy.ndim == 2:
            xy = xy[:, None]
        n, k, _ = xy.shape
        if n != 50:
            raise ValueError("50 semantic slots")
        q = torch.tensor(np.nan_to_num(xy), device=self.device)[None]
        feature = F.normalize(sample(self.dst, q.reshape(1, -1, 2), (self.width, self.height)), dim=-1).reshape(n, k, -1)
        sim = (feature * self.query[0, :, None]).sum(-1).cpu().numpy()
        reverse = (feature @ self.ref_features[0].flatten(1)).argmax(-1)
        h, w = self.dst.shape[-2:]
        back = torch.stack(((reverse % w) * (self.width - 1) / (w - 1),
                            (reverse // w) * (self.height - 1) / (h - 1)), -1)
        cycle = torch.linalg.vector_norm(back - torch.tensor(self.seed, device=self.device)[:, None], dim=-1).cpu().numpy()
        if masks is None:
            masks = np.ones_like(self.heat, bool)
        heat = torch.as_tensor(self.heat, device=self.device)
        grid = torch.as_tensor(self.grid, device=self.device, dtype=torch.float32)
        mask = torch.as_tensor(masks, device=self.device)
        distance2 = ((grid[None, None] - q[0, :, :, None]) ** 2).sum(-1)
        distinct = distance2 > 25
        global_score, global_index = heat[:, None].expand(-1, k, -1).masked_fill(~distinct, -1e9).max(-1)
        conditional_score = heat[:, None].expand(-1, k, -1).masked_fill(~(distinct & mask[:, None]), -1e9).max(-1).values
        excluded = ~mask.gather(1, global_index)
        probabilities = (heat / .07).masked_fill(~mask, -1e9).softmax(-1)
        entropies = -(probabilities * probabilities.clamp_min(1e-12).log()).sum(-1) / mask.sum(-1).clamp_min(2).log()
        global_score, global_index, conditional_score, excluded, entropies = [v.cpu().numpy() for v in
            (global_score, global_index, conditional_score, excluded, entropies)]
        result = []
        context = None
        if expected is not None:
            key = expected.tobytes()
            if key not in self.contour_cache:
                self.contour_cache[key] = prepare_contours(self.seed, expected)
            context = self.contour_cache[key]
        for i in range(50):
            entropy = float(entropies[i]) if masks[i].sum() > 1 else 1.
            row = []
            for j in range(k):
                finite = bool(np.isfinite(xy[i, j]).all() and (xy[i, j] >= 0).all()
                    and xy[i, j, 0] < self.width and xy[i, j, 1] < self.height)
                competitor = float(global_score[i, j])
                conditioned = float(conditional_score[i, j]) if conditional_score[i, j] > -1e8 else float(sim[i, j]) - .04
                contour = prepared_evidence(context, i, xy[i, j]) if context is not None and finite else {"compatible": True}
                row.append({"xy": xy[i, j].tolist() if finite else None, "finite": finite,
                    "frame": self.frame, "reference": 0, "similarity": float(sim[i, j]), "cycle_px": float(cycle[i, j]),
                    "global_margin": float(sim[i, j]) - competitor, "margin": float(sim[i, j]) - competitor,
                    "conditional_margin": float(sim[i, j]) - conditioned, "global_entropy": float(self.entropy[i]),
                    "conditional_entropy": entropy, "competitor_xy": self.grid[global_index[i, j]].tolist(),
                    "competitor_excluded": bool(expected is not None and excluded[i, j]), "contour": contour})
            result.append(row)
        return result
