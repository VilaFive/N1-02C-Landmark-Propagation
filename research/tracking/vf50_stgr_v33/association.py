"""Separate bounded trajectory posteriors, immutable driver lineage and abstention."""
import copy
from dataclasses import dataclass

import numpy as np

from ..vf50_stgr_v32.association import FaceAssociation as FrozenAssociation, apply
from .evidence import CONFIG, IDENTITY


class LongGapAssociation(FrozenAssociation):
    """Single-rule causal intervention: replace only the long-gap bypass.

    The frozen decision runs on a transaction copy. A rejected measurement never
    enters the live posterior, beam or confirmed transform.
    """
    def __init__(self, seed):
        super().__init__(seed)
        self.pending = None
        self.confirmations = 0

    def step(self, options, appearance, evidence=None):
        if self.gap <= CONFIG["trajectory"]["maximum_gap"]:
            self.pending, self.confirmations = None, 0
            return super().step(options, appearance)
        trial = copy.deepcopy(self)
        out = FrozenAssociation.step(trial, options, appearance)
        best = out["selected"]
        proof = evidence.evaluate(best) if evidence is not None and best is not None else None
        verified = [h for h in out["hypotheses"] if evidence.evaluate(h)["verified"]] if evidence is not None else []
        if proof is not None and proof["verified"] and len(verified) == 1:
            center = best["center"]
            self.confirmations = self.confirmations + 1 if self.pending is not None and np.linalg.norm(center-self.pending) <= 9 else 1
            self.pending = center.copy()
            if self.confirmations >= CONFIG["trajectory"]["confirmation_frames"]:
                self.__dict__.update(trial.__dict__)
                self.pending, self.confirmations = None, 0
                return out
        else:
            self.pending, self.confirmations = None, 0
        self.predict()
        self.gap += 1
        out.update(selected=None, gap=self.gap, state="reacquisition_candidate" if proof and proof["verified"] else "driver_lost")
        return out


@dataclass
class Trajectory:
    track_id: str
    filter: np.ndarray
    covariance: np.ndarray
    matrix: np.ndarray
    region: list
    patch: np.ndarray
    lineage: str
    last_confirmed: int = 0
    missed: int = 0
    uncertainty: float = 0.
    appearance: dict = None

    def predict(self, seed):
        transition = np.eye(8)
        transition[:4, 4:] = np.eye(4)
        self.filter = transition @ self.filter
        self.covariance = transition @ self.covariance @ transition.T + np.diag([.25, .25, .00005, .00005, .05, .05, .000005, .000005])
        predicted = self.matrix.copy()
        predicted[2] += self.filter[:2] - apply(predicted, seed).mean(0)
        return predicted

    def distance(self, h):
        delta = np.r_[h["center"], h["scale"], h["rotation"]] - self.filter[:4]
        return float(delta @ np.linalg.solve(self.covariance[:4, :4] + np.diag([4., 4., .02, .02]), delta))

    def observe(self, h, patch, frame, proof):
        measurement = np.r_[h["center"], h["scale"], h["rotation"]]
        gain = self.covariance[:, :4] @ np.linalg.inv(self.covariance[:4, :4] + np.diag([4., 4., .02, .02]))
        self.filter += gain @ (measurement-self.filter[:4])
        self.covariance = (np.eye(8)-gain @ np.eye(8)[:4]) @ self.covariance
        self.matrix, self.region, self.patch = h["matrix"].copy(), list(h["region"]), patch.copy()
        self.last_confirmed, self.missed, self.appearance = frame, 0, copy.deepcopy(proof)


class TargetAssociation:
    def __init__(self, seed, evidence, *, independent=True, presence=True):
        self.seed = np.array(seed, copy=True)
        self.seed.setflags(write=False)
        center = seed.mean(0)
        region = [*seed.min(0), *seed.max(0)]
        driver = Trajectory("seed-selected-driver", np.r_[center, 1., 0., 0., 0., 0., 0.],
                            np.diag([1., 1., .01, .01, 1., 1., .01, .01]), IDENTITY.copy(), region,
                            evidence.root.copy(), "human-seed:0")
        self.tracks = [driver]
        self.beam, self.pending = [], []
        self.frame, self.serial = 0, 0
        self.independent, self.presence = independent, presence
        self.proposer = FrozenAssociation(seed)

    @property
    def driver(self):
        return self.tracks[0]

    def alternative(self, h, evidence, count):
        branch = copy.deepcopy(self.driver)
        confirmed = branch.last_confirmed
        branch.observe(h, evidence.patch(evidence.image, h["matrix"]), self.frame, h["independent_evidence"])
        # This posterior is a hypothesis, not a confirmed driver measurement.
        branch.last_confirmed = confirmed
        branch.track_id = "driver-hypothesis"
        return {"center": h["center"].copy(), "matrix": h["matrix"].copy(), "count": count, "trajectory": branch}

    def step(self, options, appearance, evidence):
        cfg = CONFIG["trajectory"]
        self.frame += 1
        predicted = [track.predict(self.seed) for track in self.tracks]
        # The frozen fitter proposes regions only. Its posterior is never updated.
        self.proposer.last_matrix = self.driver.matrix.copy()
        self.proposer.filter = self.driver.filter.copy()
        self.proposer.beam = [{"matrix": m} for m in predicted[1:]]
        hypotheses = self.proposer.hypotheses(options, predicted[0])
        for h in hypotheses:
            h["appearance"] = float(appearance(apply(h["matrix"], self.seed)))
            h["motion_distance"] = self.driver.distance(h)
            h["independent_evidence"] = evidence.evaluate(h, self.driver)
            h["score"] = h["appearance"] + .15*h["support"]/50 - .01*h["residual"] - min(h["motion_distance"]*.002, .4)
            h["independently_verified"] = h["independent_evidence"]["verified"]
        hypotheses.sort(key=lambda h: -h["score"])
        self.beam = hypotheses[:cfg["maximum_tracks"]]
        long_gap = self.driver.missed > cfg["maximum_gap"]
        viable = []
        for h in self.beam:
            proof = h["independent_evidence"]
            verified = proof["verified"] if self.independent else True
            # Unverified appearance never bypasses the motion gate, even with a
            # large predicted covariance; long gaps require independent proof.
            motion = h["motion_distance"] <= cfg["motion_gate"] if not long_gap else self.independent and proof["verified"]
            h["viable"] = bool(verified and motion and h["appearance"] >= .8)
            if h["viable"]:
                viable.append(h)
        best = max(viable, key=lambda h: h["independent_evidence"]["root"]["ncc"] if self.independent else h["score"], default=None)
        ambiguous = False
        if best is not None:
            for h in self.beam:
                if h is best:
                    continue
                close = np.linalg.norm(h["center"]-best["center"]) < cfg["separation_pixels"]
                score_gap = (best["independent_evidence"]["root"]["ncc"]-h["independent_evidence"]["root"]["ncc"]) if self.independent else best["score"]-h["score"]
                competing = h["independently_verified"] if self.independent else h["viable"]
                if close or (competing and score_gap < cfg["competition_gap"]):
                    ambiguous = True
            # A known distractor owns a separate appearance/trajectory. Do not
            # steal its observation simply because it is also seed-like.
            for other in self.tracks[1:]:
                same_patch = evidence.compare(evidence.patch(evidence.image, best["matrix"]), other.patch)["passed"]
                if same_patch and other.missed <= cfg["maximum_gap"] and np.linalg.norm(other.filter[:2]-best["center"]) < cfg["separation_pixels"]:
                    ambiguous = True
        selected, state = None, "driver_lost"
        pending = []
        if best is not None and not ambiguous:
            old = next((p for p in self.pending if np.linalg.norm(p["center"]-best["center"]) <= 9), None)
            count = old["count"]+1 if old is not None else 1
            pending.append(self.alternative(best, evidence, count))
            needs_confirmation = long_gap or (self.presence and self.driver.missed > 0)
            if needs_confirmation and count < cfg["confirmation_frames"]:
                state = "reacquisition_candidate"
            elif self.presence and not best["independent_evidence"]["multi_reference"] and not long_gap:
                state = "tracking_degraded"
            else:
                selected = best
                state = "driver_reacquired" if self.driver.missed else "tracking_reliable"
        elif ambiguous:
            state = "identity_ambiguous"
            # Bounded uncommitted alternatives survive crossings, never fused.
            alternatives = [h for h in self.beam if h["independently_verified"] or h["viable"]]
            pending = [self.alternative(h, evidence, 0) for h in alternatives[:cfg["maximum_tracks"]]]
        elif self.frame == 1:
            state = "driver_not_observed"
        self.pending = pending
        used = set()
        if selected is not None:
            self.driver.observe(selected, evidence.patch(evidence.image, selected["matrix"]), self.frame, selected["independent_evidence"])
            used.add(id(selected))
        else:
            self.driver.missed += 1
        # Mutual unique assignment per distractor; uncertain assignments coast.
        for track in self.tracks[1:]:
            candidates = [h for h in self.beam if id(h) not in used and track.distance(h) <= cfg["motion_gate"]]
            compatible = [h for h in candidates if evidence.compare(evidence.patch(evidence.image, h["matrix"]), track.patch)["passed"]]
            if len(compatible) == 1 and not ambiguous:
                h = compatible[0]
                track.observe(h, evidence.patch(evidence.image, h["matrix"]), self.frame, h["independent_evidence"])
                used.add(id(h))
            else:
                track.missed += 1
        self.tracks = [self.driver] + [t for t in self.tracks[1:] if t.missed <= cfg["distractor_retention"]]
        for h in self.beam:
            if len(self.tracks) >= cfg["maximum_tracks"]:
                break
            if id(h) in used or h["viable"] or any(np.linalg.norm(t.filter[:2]-h["center"]) < cfg["separation_pixels"] for t in self.tracks):
                continue
            patch = evidence.patch(evidence.image, h["matrix"])
            if not np.isfinite(patch).all():
                continue
            self.serial += 1
            self.tracks.append(Trajectory(f"distractor-{self.serial}", np.r_[h["center"], h["scale"], h["rotation"], 0., 0., 0., 0.],
                np.diag([1., 1., .01, .01, 1., 1., .01, .01]), h["matrix"].copy(), list(h["region"]), patch.copy(),
                f"unconfirmed-instance:{self.frame}", self.frame))
        uncertainty = float(np.trace(self.driver.covariance[:2, :2]))
        for track in self.tracks:
            track.uncertainty = float(np.trace(track.covariance[:2, :2]))
        return {"selected": selected, "hypotheses": self.beam, "ambiguous": ambiguous, "gap": self.driver.missed,
                "track_id": self.driver.track_id, "uncertainty": uncertainty, "state": state,
                "presence": "verified" if selected is not None else "unknown",
                "alternatives": [{"id": f"driver-hypothesis-{i}", "position": p["trajectory"].filter[:2].tolist(),
                    "velocity": p["trajectory"].filter[4:6].tolist(), "scale": float(p["trajectory"].filter[2]),
                    "rotation": float(p["trajectory"].filter[3]), "covariance": p["trajectory"].covariance.tolist(),
                    "region": p["trajectory"].region, "lineage": p["trajectory"].lineage,
                    "last_confirmed": p["trajectory"].last_confirmed, "missed": self.driver.missed,
                    "appearance": p["trajectory"].appearance, "confirmation_count": p["count"],
                    "association_uncertainty": float(np.trace(p["trajectory"].covariance[:2, :2]))}
                    for i, p in enumerate(self.pending)],
                "tracks": [{"id": t.track_id, "position": t.filter[:2].tolist(), "velocity": t.filter[4:6].tolist(),
                    "scale": float(t.filter[2]), "rotation": float(t.filter[3]), "covariance": t.covariance.tolist(),
                    "region": t.region, "last_confirmed": t.last_confirmed, "lineage": t.lineage,
                    "missed": t.missed, "association_uncertainty": t.uncertainty, "appearance": t.appearance} for t in self.tracks]}
