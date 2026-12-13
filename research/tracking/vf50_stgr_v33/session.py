"""Causal face-first recovery. Native/M2 values never become fit anchors."""
import copy

import numpy as np

from ..vf50_stgr.common import validate_xy
from ..vf50_stgr_v21.temporal import LandmarkMemory
from ..vf50_stgr_v32.association import apply
from ..vf50_stgr_v32.data import CONFIG
from ..vf50_stgr_v32.matching import contextual_safe as frozen_safe
from ..vf50_stgr_v32.matching import FaceMatcher as FrozenMatcher
from .association import LongGapAssociation, TargetAssociation
from .evidence import RegionEvidence
from .matching import FaceMatcher, contextual_safe


class IdentitySession:
    def __init__(self, model, reference, seed, identity, *, mode="FullTargetLocked"):
        if len(identity) != 5 or any(v is None or v == "" for v in identity):
            raise ValueError("Complete identity/revision required")
        if mode not in ("LongGap_V32", "IndependentTrajectory", "IndependentEvidence", "PresenceGate", "FullTargetLocked"):
            raise ValueError("Unknown mode")
        self.height, self.width = np.asarray(reference).shape[:2]
        validate_xy(seed, self.width, self.height, allow_missing=False)
        self.seed = np.array(seed, copy=True)
        self.seed.setflags(write=False)
        self.identity = tuple(identity)
        self.matcher = (FaceMatcher if mode == "FullTargetLocked" else FrozenMatcher)(model, reference, seed)
        self.region = RegionEvidence(reference, self.seed)
        self.association = (LongGapAssociation(seed) if mode == "LongGap_V32" else
            TargetAssociation(seed, self.region, independent=mode != "IndependentTrajectory",
                              presence=mode in ("PresenceGate", "FullTargetLocked")))
        self.memory = LandmarkMemory()
        for i, p in enumerate(seed):
            self.memory.observe(i, p.tolist(), 0, source="m2", independent=True)
        self.mode, self.frame, self.closed = mode, 0, False

    def invalidate(self):
        self.closed, self.matcher = True, None
        self.association.beam.clear()

    def step(self, image, m2, identity, frame, *, native_ids=(), seed_outside=(), cancelled=False):
        if self.closed or cancelled or tuple(identity) != self.identity or frame != self.frame + 1:
            self.invalidate()
            raise ValueError("Cancelled/stale/reseed/revision")
        try:
            if np.asarray(image).shape[:2] != (self.height, self.width):
                raise ValueError("Image size changed")
            valid = validate_xy(m2, self.width, self.height)
            self.matcher.begin(image, frame)
            self.region.begin(image, frame)
            global_rows = self.matcher.global_candidates()
            face = self.association.step(global_rows, self.matcher.appearance, self.region)
            rows = [list(row) for row in global_rows]
            selected = face["selected"]
            local_by_face = []
            # Each hypothesis has its own candidates and shape.
            for h, hypothesis in enumerate(face["hypotheses"]):
                local = self.matcher.face_candidates(hypothesis, h)
                local_by_face.append(local)
                for i in range(50):
                    rows[i].extend(local[i])
            prediction = np.asarray(m2).copy()
            accepted, shadow = [], []
            chosen = np.full((50, 2), np.nan, np.float32)
            selected_rows = {}
            expected = apply(selected["matrix"], self.seed) if selected is not None else None
            masks = np.ones_like(self.matcher.heat, bool)
            if expected is not None:
                masks = np.array([self.matcher.mask(expected, i) for i in range(50)])
                face_index = next(i for i, h in enumerate(face["hypotheses"]) if h is selected)
                self.matcher.verified_context = bool(selected.get("independently_verified", False) and face.get("presence") == "verified")
                for i in range(50):
                    options = global_rows[i] + local_by_face[face_index][i]
                    plausible = [c for c in options if np.linalg.norm(np.array(c["xy"]) - expected[i]) <= CONFIG["candidate"]["semantic_radius"]]
                    if plausible:
                        c = max(plausible, key=lambda c: c["image_evidence"]["similarity"] - .015 * np.linalg.norm(np.array(c["xy"]) - expected[i]))
                        chosen[i] = c["xy"]
                        selected_rows[i] = copy.deepcopy(c)
                evidence = self.matcher.evidence(chosen, masks, expected)
            else:
                evidence = None
            for i in range(50):
                if valid[i]:
                    if expected is None or np.linalg.norm(m2[i] - expected[i]) > 9:
                        shadow.append({"semantic_id": i, "reason": "face_unverified" if expected is None else "face_disagreement"})
                    # Preserve M2 but do not promote an unverified coordinate to image memory.
                    self.memory.fail(i, frame)
                    continue
                c = selected_rows.get(i)
                if c is None or i in native_ids or i in seed_outside or face["ambiguous"]:
                    self.memory.fail(i, frame)
                    continue
                e = evidence[i][0]
                safe = contextual_safe(e) if self.mode == "FullTargetLocked" else frozen_safe(e)
                gates = {"driver_association": selected is not None and not face["ambiguous"],
                    "driver_presence": face.get("presence") == "verified",
                    "semantic_identity": bool(e["contour"]["compatible"]),
                    "local_image": bool(safe),
                    "coordinate_consistency": bool(e["frame"] == frame and e["reference"] == 0 and e["xy"] == chosen[i].tolist()),
                    "temporal_consistency": bool(frame == self.frame + 1 and np.linalg.norm(chosen[i]-expected[i]) <= CONFIG["candidate"]["semantic_radius"])}
                if self.mode == "FullTargetLocked":
                    # Anatomy does not independently verify a face. Semantic slot
                    # evidence here is spatial/cycle/context, without enabling the
                    # rejected V3.2 standalone semantic filter.
                    gates["semantic_identity"] = bool(np.linalg.norm(chosen[i]-expected[i]) <= CONFIG["candidate"]["semantic_radius"] and e["cycle_px"] <= 3)
                    safe = safe and all(gates.values())
                if not safe:
                    self.memory.fail(i, frame)
                    continue
                c.update(xy=chosen[i].tolist(), image_evidence=e, source="face-conditioned-image",
                    face_hypothesis=face_index, track_id=face["track_id"], visibility="unknown", autoApply=False,
                    gates=gates,
                    lineage={"identity": list(self.identity), "human_seed_hash": self.identity[3],
                        "reference_frame": 0, "depth": 1, "machine_hypothesis": True, "human_confirmed": False})
                prediction[i] = chosen[i]
                accepted.append(c)
                self.memory.observe(i, chosen[i].tolist(), frame, source="machine", independent=False, reference=0)
            self.frame = frame
            return {"prediction": prediction, "accepted": accepted, "shadow": shadow, "candidates": rows,
                "global_candidates": global_rows, "face": face, "state": copy.deepcopy(self.memory.points),
                "production_enabled": False}
        except Exception:
            self.invalidate()
            raise
