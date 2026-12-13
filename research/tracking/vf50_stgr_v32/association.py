"""Face hypotheses from image correspondences, constant-velocity uncertainty.

No face labels, evaluation coordinates, other-person metadata or future pixels.
The internal ID denotes the seed-selected object within this session only.
"""
import numpy as np

from ..vf50_stgr.common import GROUPS
from .data import CONFIG


def apply(matrix, points):
    return np.column_stack((points, np.ones(len(points)))) @ matrix


def coherent_fit(seed, options, initial):
    cfg = CONFIG["association"]
    matrix = initial.copy()
    xy = np.array([[c["xy"] for c in row[:8]] for row in options])
    similarity = np.array([[c["image_evidence"]["similarity"] for c in row[:8]] for row in options])
    for _ in range(3):
        distance = np.linalg.norm(xy - apply(matrix, seed)[:, None], axis=-1)
        choice = (distance + 3 * (1 - similarity)).argmin(-1)
        selected = xy[np.arange(50), choice]
        support = (distance[np.arange(50), choice] <= cfg["support_pixels"]) & (similarity[np.arange(50), choice] >= .8)
        groups = sum(support[a:b].sum() >= 2 for a, b in GROUPS)
        if support.sum() < cfg["minimum_support"] or groups < cfg["minimum_groups"]:
            return None
        design = np.column_stack((seed[support], np.ones(support.sum())))
        if np.linalg.cond(design - np.r_[seed.mean(0), 0]) > 10000:
            return None
        matrix = np.linalg.lstsq(design, selected[support], rcond=None)[0]
        singular = np.linalg.svd(matrix[:2], compute_uv=False)
        if np.linalg.det(matrix[:2]) <= 0 or singular.min() < .55 or singular.max() > 1.65 or singular.max() / singular.min() > 1.5:
            return None
    residual = np.linalg.norm(selected - apply(matrix, seed), axis=-1)
    # Anatomical groups must agree with the same face transform. No M2 anchors.
    for a, b in GROUPS:
        keep = support[a:b]
        if keep.sum() >= 2 and np.linalg.norm(np.median((selected - apply(matrix, seed))[a:b][keep], axis=0)) > 4:
            return None
    return {"matrix": matrix, "support": int(support.sum()), "groups": groups,
            "residual": float(np.median(residual[support])), "observed": selected, "supported": support}


class FaceAssociation:
    def __init__(self, seed):
        self.seed = np.array(seed, copy=True)
        self.center = self.seed.mean(0)
        self.filter = np.r_[self.center, 1., 0., 0., 0., 0., 0.]
        self.covariance = np.diag([1., 1., .01, .01, 1., 1., .01, .01])
        self.gap = 0
        self.beam = []
        self.last_matrix = np.array([[1., 0.], [0., 1.], [0., 0.]])
        self.track_id = "seed-selected-driver"

    def predict(self):
        transition = np.eye(8)
        transition[:4, 4:] = np.eye(4)
        self.filter = transition @ self.filter
        noise = np.diag([.5, .5, .0001, .0001, .1, .1, .00001, .00001])
        self.covariance = transition @ self.covariance @ transition.T + noise * CONFIG["association"]["process_variance"]
        predicted = self.last_matrix.copy()
        predicted[2] += self.filter[:2] - apply(predicted, self.seed).mean(0)
        return predicted

    def hypotheses(self, options, predicted):
        cfg = CONFIG["association"]
        votes = {}
        for i, row in enumerate(options):
            for c in row[:8]:
                if c["image_evidence"]["similarity"] < .8:
                    continue
                delta = np.array(c["xy"]) - self.seed[i]
                key = tuple(np.rint(delta / cfg["bin_pixels"]).astype(int))
                votes.setdefault(key, set()).add(i)
        starts = [predicted, self.last_matrix]
        for delta in sorted(votes, key=lambda k: -len(votes[k]))[:cfg["bins"]]:
            starts.append(np.array([[1., 0.], [0., 1.], np.array(delta) * cfg["bin_pixels"]]))
        for prior in self.beam:
            m = prior["matrix"].copy()
            m[2] += self.filter[4:6]
            starts.append(m)
        result = []
        for start in starts:
            h = coherent_fit(self.seed, options, start)
            if h is None:
                continue
            center = apply(h["matrix"], self.seed).mean(0)
            if any(np.linalg.norm(center - r["center"]) < 6 for r in result):
                continue
            h["center"] = center
            h["scale"] = float(np.sqrt(np.linalg.det(h["matrix"][:2])))
            h["rotation"] = float(np.arctan2(h["matrix"][0, 1], h["matrix"][0, 0]))
            h["region"] = [*apply(h["matrix"], self.seed).min(0), *apply(h["matrix"], self.seed).max(0)]
            result.append(h)
        return result

    def step(self, options, appearance):
        cfg = CONFIG["association"]
        predicted = self.predict()
        hypotheses = self.hypotheses(options, predicted)
        for h in hypotheses:
            h["appearance"] = float(appearance(apply(h["matrix"], self.seed)))
            innovation = np.r_[h["center"], h["scale"], h["rotation"]] - self.filter[:4]
            measurement = np.diag([4., 4., .02, .02])
            distance = float(innovation @ np.linalg.solve(self.covariance[:4, :4] + measurement, innovation))
            h["motion_distance"] = distance
            h["score"] = h["appearance"] + .15 * h["support"] / 50 - .01 * h["residual"] - min(distance * .002, .4)
            h["viable"] = bool(h["appearance"] >= cfg["minimum_appearance"] and
                (distance <= 36 or self.gap > cfg["maximum_prediction_gap"]))
        hypotheses.sort(key=lambda h: -h["score"])
        self.beam = hypotheses[:cfg["beam"]]
        viable = [h for h in self.beam if h["viable"]]
        best = viable[0] if viable else None
        ambiguous = bool(len(viable) > 1 and viable[0]["score"] - viable[1]["score"] < cfg["ambiguity_gap"])
        if best is None or ambiguous:
            self.gap += 1
            return {"selected": None, "hypotheses": self.beam, "ambiguous": ambiguous, "gap": self.gap,
                    "track_id": self.track_id, "uncertainty": float(np.trace(self.covariance[:2, :2]))}
        measurement = np.r_[best["center"], best["scale"], best["rotation"]]
        gain = self.covariance[:, :4] @ np.linalg.inv(self.covariance[:4, :4] + np.diag([4., 4., .02, .02]))
        self.filter += gain @ (measurement - self.filter[:4])
        self.covariance = (np.eye(8) - gain @ np.eye(8)[:4]) @ self.covariance
        self.last_matrix = best["matrix"].copy()
        self.gap = 0
        return {"selected": best, "hypotheses": self.beam, "ambiguous": False, "gap": 0,
                "track_id": self.track_id, "uncertainty": float(np.trace(self.covariance[:2, :2]))}
