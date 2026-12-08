"""VF50-BP1 geometry validator prototype, v0.2.1 (VF-044, research only).

The validator compares a candidate frame (tracker proposal) with a reviewed
reference frame (seed) and returns *warnings only*: suspicious IDs, a reason
code and numeric evidence. It never edits coordinates or visibility.

Pipeline (see README.md for the derivation and the defence notes):
  1. Robust 2D similarity fit on quasi-rigid anchors (eye corners, upper nose):
     exhaustive 2-point hypotheses (RANSAC-style, deterministic) + weighted
     least-squares refit on inliers (Umeyama 1991 without reflection, written
     with complex numbers).
  2. Normalised distances: every distance is divided by d_t = |a| * d_ref,
     d_ref = distance between the two eye centres of the reference.
  3. Checks, each with an explicit tolerance in normalised units:
       anchor_outlier, global_residual, lateral_shift, order_inversion,
       contour_crossing, local_shape_spike, inner_outside_outer,
       region_offset.
  4. Sequence mode adds `drift`: a per-ID score that grows monotonically over
     a window while staying below the single-frame threshold.

Pure Python standard library; Python >= 3.11.

Version lock: VERSION names the algorithm, config_fingerprint() the parameters. Both are part
of every report; the TypeScript port must reproduce the parity fixtures generated for exactly
this pair (make_parity_fixtures.py). Any change of behaviour bumps VERSION.
"""
from __future__ import annotations

import hashlib
import json
import math
from dataclasses import asdict, dataclass, field

VERSION = "vf50-geometry/0.2.1"

# --------------------------------------------------------------------------
# VF50-BP1 topology (scripts/vf50_bp1_labels.json, docs/VF50_GUIDELINE.md)
# Left/right follow the driver's anatomy: on a frontal, non-mirrored image the
# driver's left side appears on the image right.
# --------------------------------------------------------------------------
GROUPS: dict[str, tuple[int, ...]] = {
    "longmaytrai": (0, 1, 2, 3, 4),        # 0 outer tail -> 4 inner head
    "longmayphai": (5, 6, 7, 8, 9),        # 5 inner head -> 9 outer tail
    "songmui": (10, 11, 12, 13),           # 10 between inner eye corners -> 13 nose tip
    "mattrai": tuple(range(14, 22)),       # 14 outer, 15-17 upper, 18 inner, 19-21 lower
    "matphai": tuple(range(22, 30)),       # 22 inner, 23-25 upper, 26 outer, 27-29 lower
    "moingoai": tuple(range(30, 42)),      # 30 corner, 31-35 upper, 36 corner, 37-41 lower
    "moitrong": tuple(range(42, 50)),      # 42 corner, 43-45 upper, 46 corner, 47-49 lower
}
CLOSED = {"mattrai", "matphai", "moingoai", "moitrong"}
REGION_OF = {i: g for g, ids in GROUPS.items() for i in ids}
# Corner pair defining each region's local frame (first, last along the upper boundary).
CORNERS = {
    "longmaytrai": (0, 4), "longmayphai": (5, 9), "songmui": (10, 13),
    "mattrai": (14, 18), "matphai": (22, 26), "moingoai": (30, 36), "moitrong": (42, 46),
}
# Upper/lower boundary pairs that BP1 allows to coincide (closed eye / closed mouth).
UPPER_LOWER = {
    "mattrai": ((15, 21), (16, 20), (17, 19)),
    "matphai": ((23, 29), (24, 28), (25, 27)),
    "moingoai": ((31, 41), (32, 40), (33, 39), (34, 38), (35, 37)),
    "moitrong": ((43, 49), (44, 48), (45, 47)),
}
# Quasi-rigid anchors for the global fit (eye corners, upper nose). Nose tip (12, 13) is excluded
# on purpose: it protrudes and moves under yaw/pitch.
ANCHORS = (10, 11, 14, 18, 22, 26)
# A point is checked when it has finite coordinates and is not Outside/lost. Tracker output
# (CONTRACTS: visibility "unknown", track state "proposed"/"review") is therefore checked too;
# v0.1 skipped it, so M3 silently checked nothing on real M2 output.
UNUSABLE_STATES = {"outside", "lost"}


@dataclass(frozen=True)
class Landmark:
    id: int
    x: float | None
    y: float | None
    state: str = "visible"  # visible | occluded | outside | lost | unknown | proposed ...

    @property
    def usable(self) -> bool:
        return (self.state not in UNUSABLE_STATES and self.x is not None and self.y is not None
                and math.isfinite(self.x) and math.isfinite(self.y))

    @property
    def z(self) -> complex:
        return complex(self.x, self.y)


@dataclass
class Config:
    """Tolerances in units of d_t (eye-centre distance in the candidate frame).

    Chosen a priori from the geometry of the VF50 definition (see README §4),
    checked on synthetic dev seeds only. They are not calibrated on real data.
    """
    fit_inlier: float = 0.08          # anchor residual to be an inlier of the fit
    min_inliers: int = 3
    scale_range: tuple[float, float] = (0.5, 2.0)
    residual: dict[str, float] = field(default_factory=lambda: {
        "anchor": 0.08, "songmui": 0.15, "longmaytrai": 0.22, "longmayphai": 0.22,
        "mattrai": 0.15, "matphai": 0.15, "moingoai": 0.45, "moitrong": 0.55})
    occluded_factor: float = 2.0      # BP1 tolerance Occluded/Visible = 20/5; we use a milder 2x
    # Along-face (towards the chin) residual tolerance. Jaw opening (yawn) moves the lips along the
    # face axis far more than across it, so the mouth gets an anisotropic gross-error tolerance.
    residual_along: dict[str, float] = field(default_factory=lambda: {"moingoai": 1.0, "moitrong": 1.1})
    # ---- noise model (v0.2) -------------------------------------------------------------------
    # sigma = per-axis std of the *difference* reference->candidate for one point, in pixels.
    # It is estimated in every frame from the across-face component of the Laplacian change on
    # eyes, brows and nose (invariant to pose, region shifts, blinks): median|x| / (0.6745*sqrt(1.5)),
    # then sigma = max(noise_floor_px, noise_safety * sigma_local). The anchor residual RMS is kept
    # as a diagnostic only (max_model_rms). Every rule tolerance is max(relative * size, z * c * sigma),
    # c = noise gain of that metric (README §2.6).
    # v0.1 used a fixed sigma of 1.5 px and k = 4..5 without the noise gain -> 61-98% false
    # warnings once real noise was 1.5-2 px per axis (Lead audit, research/lead-handoff).
    noise_floor_px: float = 1.5
    adaptive_noise: bool = True
    noise_safety: float = 1.25        # sigma used = max(floor, noise_safety * sigma_hat)
    z: float = 4.0                    # ~100 tests per frame: z=4 keeps the frame-level rate low
    z_order: float = 2.0              # order inversion must exceed the reference gap AND z_order*sigma
    max_model_rms: float = 0.06       # sigma/d_t above this: anchors do not fit a 2D similarity -> unknown
    lateral: float = 0.12             # |u_t - u_s| as a fraction of the region width
    order_gap: float = 0.15           # min |u_i - u_j| in reference to test an order inversion
    crossing: float = 0.12            # v(upper) - v(lower), fraction of region width
    spike: dict[str, float] = field(default_factory=lambda: {
        "longmaytrai": 0.15, "longmayphai": 0.15, "songmui": 0.15, "mattrai": 0.15, "matphai": 0.15,
        "moingoai": 0.22, "moitrong": 0.30})   # change of Laplacian coordinate, fraction of region size
    inner_margin_px: float = 2.0
    # ---- out-of-plane head rotation (v0.2) ----------------------------------------------------
    # The nose protrudes (root < bridge < tip in depth), so pitch/yaw move 11-13 coherently in one
    # direction with a magnitude that grows towards the tip. When that pattern is present the nose
    # residual is attributed to pose: nose residual checks are skipped (Report.pose_skipped) and the
    # other tolerances are widened by the parallax bound (Report.pose_compensated). Above
    # pose_unknown the 2D model is not trusted at all.
    # LIMITATION: this is an explanation, not evidence that the points are correct. A tracker that
    # drags 11-13 with a tip-growing offset mimics pose and is not flagged; an error smaller than the
    # parallax bound (e.g. the whole mouth shifted ~14 px under 20 deg pitch) is hidden. Consumers
    # must treat pose_skipped / pose_compensated IDs as "not verified", never as "ok" (README §3.4).
    pose_check: bool = True
    pose_min: float = 0.06            # tip residual (units of d_t) from which pose is considered
    pose_cos: float = 0.8             # min cosine between the residual directions of 12 and 13
    pose_depth_ratio: float = 0.75    # |r11| <= ratio * |r13|: parallax grows towards the tip
    pose_parallax: bool = True        # widen residual/offset tolerances by the nose-tip parallax bound
    pose_eye_share: float = 0.5       # eye-block tolerance += share * parallax (base point 10 moves)
    pose_unknown: float = 0.30        # tip residual above this (~ >40 deg) -> status unknown
    offset_lateral: float = 0.07      # region centre offset across the face axis
    offset_vertical: float = 0.15     # region centre offset along the face axis
    offset_eye: float = 0.07          # eye block offset (2D median), units of d_t
    drift_window: int = 6             # minimum number of frames for a trend
    drift_ratio: float = 0.5          # final score (mean of last 2 frames) >= ratio * threshold
    drift_growth: float = 0.35        # increase from the first 2 to the last 2 frames
    drift_rho: float = 0.8            # Spearman rank correlation of score vs time
    # Ablation switches used by run_experiment.py (the proposed method uses the defaults).
    fit_mode: str = "robust"          # robust | ls_all (plain Procrustes on every usable point)
    checks: frozenset = frozenset({"anchor_outlier", "global_residual", "lateral_shift", "order_inversion", "corner_shift",
                                   "contour_crossing", "local_shape_spike", "inner_outside_outer",
                                   "region_offset"})


def config_fingerprint(cfg: "Config | None" = None) -> str:
    """SHA-256 (first 16 hex) of the canonical JSON of a Config: identifies the parameter set."""
    d = asdict(cfg or Config())
    d["checks"] = sorted(d["checks"])
    d["scale_range"] = list(d["scale_range"])
    raw = json.dumps(d, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]


@dataclass
class Finding:
    id: int
    code: str
    score: float            # metric / tolerance; >= 1 means warning in single-frame mode
    evidence: dict

    def as_dict(self) -> dict:
        return {"id": self.id, "code": self.code, "score": round(self.score, 3),
                "evidence": {k: (round(v, 4) if isinstance(v, float) else v) for k, v in self.evidence.items()}}


@dataclass
class Report:
    status: str                       # ok | warning | unknown
    reason: str | None
    fit: dict
    findings: list[Finding]
    scores: dict[int, float]          # per-ID max score (continuous, for drift)
    not_checked: list[int]
    config_id: str = ""
    # Pose compensation is NOT evidence that a point is correct (README §3.4):
    pose_skipped: list[int] = field(default_factory=list)          # residual check skipped (nose)
    pose_compensated: dict[int, float] = field(default_factory=dict)  # id -> tolerance added, px

    @property
    def flagged_ids(self) -> set[int]:
        return {f.id for f in self.findings}

    def as_dict(self) -> dict:
        return {"version": VERSION, "config": self.config_id,
                "status": self.status, "reason": self.reason, "fit": self.fit,
                "suspicious_ids": sorted(self.flagged_ids),
                "findings": [f.as_dict() for f in sorted(self.findings, key=lambda f: (f.id, f.code))],
                "not_checked": self.not_checked, "pose_skipped": self.pose_skipped,
                "pose_compensated": {str(k): round(v, 3) for k, v in sorted(self.pose_compensated.items())}}


# --------------------------------------------------------------------------
# Similarity transform q ~ a*p + b with complex a (rotation + uniform scale)
# --------------------------------------------------------------------------
def fit_similarity(src: list[complex], dst: list[complex], w: list[float] | None = None) -> tuple[complex, complex]:
    """Weighted least squares 2D similarity (Umeyama 1991, no reflection).

    Minimises sum w_i |dst_i - (a*src_i + b)|^2. With centred points
    p' = p - p_bar, q' = q - q_bar the optimum is
        a = sum w q' conj(p') / sum w |p'|^2,   b = q_bar - a p_bar.
    A complex a encodes scale |a| and rotation arg(a); reflections cannot occur.
    """
    w = w or [1.0] * len(src)
    sw = sum(w)
    pb = sum(wi * p for wi, p in zip(w, src)) / sw
    qb = sum(wi * q for wi, q in zip(w, dst)) / sw
    den = sum(wi * abs(p - pb) ** 2 for wi, p in zip(w, src))
    if den < 1e-12:
        raise ValueError("degenerate anchors")
    a = sum(wi * (q - qb) * (p - pb).conjugate() for wi, p, q in zip(w, src, dst)) / den
    return a, qb - a * pb


def robust_similarity(ref: dict[int, Landmark], cand: dict[int, Landmark], ids: list[int],
                      tol: float, min_inliers: int) -> tuple[complex, complex, list[int], list[int]] | None:
    """Deterministic RANSAC: every anchor pair is a minimal sample (2 points fix a similarity).

    Inlier test |q - (a p + b)| <= tol * |a| * d_ref is done in reference units so the threshold
    is scale invariant and tolerant to small out-of-plane misfit. Best = most inliers, then lowest
    residual sum. (A least-median criterion was tried in v0.2 development: it isolates a displaced
    eye better but made pitch/yaw frames fail; the displaced eye is tested separately instead.)
    """
    d_ref = eye_distance(ref)
    best = None
    for i_idx in range(len(ids)):
        for j_idx in range(i_idx + 1, len(ids)):
            i, j = ids[i_idx], ids[j_idx]
            dp = ref[j].z - ref[i].z
            if abs(dp) < 0.2 * d_ref:
                continue
            a = (cand[j].z - cand[i].z) / dp
            b = cand[i].z - a * ref[i].z
            if abs(a) < 1e-9:
                continue
            res = {k: abs(cand[k].z - (a * ref[k].z + b)) / (abs(a) * d_ref) for k in ids}
            inl = [k for k in ids if res[k] <= tol]
            key = (len(inl), -sum(min(r, tol) for r in res.values()))
            if best is None or key > best[0]:
                best = (key, inl)
    if best is None or len(best[1]) < min_inliers:
        return None
    inl = best[1]
    a, b = fit_similarity([ref[k].z for k in inl], [cand[k].z for k in inl])
    out = [k for k in ids if k not in inl]
    return a, b, inl, out


def eye_distance(frame: dict[int, Landmark]) -> float:
    need = (14, 18, 22, 26)
    if not all(k in frame and frame[k].usable for k in need):
        return float("nan")
    left = (frame[14].z + frame[18].z) / 2
    right = (frame[22].z + frame[26].z) / 2
    return abs(left - right)


# --------------------------------------------------------------------------
# Local (region) frame: u along the corner axis, v towards the chin.
# --------------------------------------------------------------------------
def local_uv(z: complex, c1: complex, c2: complex, down: complex) -> tuple[float, float]:
    axis = c2 - c1
    L = abs(axis)
    rel = z - c1
    u = (rel * axis.conjugate()).real / (L * L)
    v = (rel * down.conjugate()).real / L
    return u, v


def _region_frame(frame, region, down):
    c1, c2 = CORNERS[region]
    if not (frame[c1].usable and frame[c2].usable) or abs(frame[c2].z - frame[c1].z) < 1e-6:
        return None
    return frame[c1].z, frame[c2].z, down


def _cyclic_neighbours(region):
    ids = GROUPS[region]
    if region in CLOSED:
        return {ids[k]: (ids[k - 1], ids[(k + 1) % len(ids)]) for k in range(len(ids))}
    return {ids[k]: (ids[k - 1], ids[k + 1]) for k in range(1, len(ids) - 1)}


def _laplacian(frame, i, nb, fr):
    a, b = nb
    if not (frame[i].usable and frame[a].usable and frame[b].usable):
        return None
    c1, c2, down = fr
    L = abs(c2 - c1)
    delta = frame[i].z - (frame[a].z + frame[b].z) / 2
    return delta / L  # complex, in units of region width (global orientation removed later)


def _point_in_poly(z: complex, poly: list[complex]) -> bool:
    inside = False
    for k in range(len(poly)):
        p1, p2 = poly[k], poly[k - 1]
        if (p1.imag > z.imag) != (p2.imag > z.imag):
            x = (p2.real - p1.real) * (z.imag - p1.imag) / (p2.imag - p1.imag) + p1.real
            if z.real < x:
                inside = not inside
    return inside


def _dist_to_poly(z: complex, poly: list[complex]) -> float:
    best = float("inf")
    for k in range(len(poly)):
        p1, p2 = poly[k], poly[k - 1]
        d = p2 - p1
        t = 0.0 if abs(d) < 1e-12 else max(0.0, min(1.0, ((z - p1) * d.conjugate()).real / abs(d) ** 2))
        best = min(best, abs(z - (p1 + t * d)))
    return best


# --------------------------------------------------------------------------
# Main entry points
# --------------------------------------------------------------------------
def to_frame(landmarks) -> dict[int, Landmark]:
    """Accept a list of Landmark or dicts; missing IDs become 'lost'.

    Dicts may be {id,x,y,state}, {id,x,y,visibility,state} or the TypeScript contract
    {semanticId, position: {x,y} | null, visibility, state}: track state "lost" wins,
    otherwise the visibility (visible|occluded|outside|unknown) is used. Visibility is never inferred.
    """
    frame = {}
    for lm in landmarks:
        if isinstance(lm, dict) and "semanticId" in lm:
            pos = lm.get("position")
            lm = {"id": lm["semanticId"], "x": pos["x"] if pos else None, "y": pos["y"] if pos else None,
                  "visibility": lm.get("visibility"), "state": lm.get("state")}
        if isinstance(lm, dict):
            st = lm.get("state")
            if st != "lost" and lm.get("visibility"):
                st = lm["visibility"]
            lm = Landmark(int(lm["id"]), lm.get("x"), lm.get("y"), st or "unknown")
        frame[lm.id] = lm
    for i in range(50):
        frame.setdefault(i, Landmark(i, None, None, "lost"))
    return frame


def validate(reference, candidate, cfg: Config | None = None) -> Report:
    """Compare a candidate frame with a reviewed reference frame. Warnings only."""
    cfg = cfg or Config()
    rep = _validate(reference, candidate, cfg)
    rep.config_id = config_fingerprint(cfg)
    return rep


def _validate(reference, candidate, cfg: Config) -> Report:
    ref, cand = to_frame(reference), to_frame(candidate)
    both = [i for i in range(50) if ref[i].usable and cand[i].usable]
    not_checked = [i for i in range(50) if i not in both]
    d_ref = eye_distance(ref)
    if not math.isfinite(d_ref) or d_ref < 1e-6:
        return Report("unknown", "no_reference_normaliser", {}, [], {}, list(range(50)))
    anchors = [k for k in ANCHORS if k in both]
    if len(anchors) < cfg.min_inliers:
        return Report("unknown", "insufficient_anchors", {"anchors": anchors}, [], {}, list(range(50)))
    if cfg.fit_mode == "ls_all":
        a_ls, b_ls = fit_similarity([ref[k].z for k in both], [cand[k].z for k in both])
        fit = (a_ls, b_ls, anchors, [])
    else:
        fit = robust_similarity(ref, cand, anchors, cfg.fit_inlier, cfg.min_inliers)
    if fit is None:
        return Report("unknown", "inconsistent_anchors", {"anchors": anchors}, [], {}, list(range(50)))
    a, b, inliers, outliers = fit
    scale = abs(a)
    if not cfg.scale_range[0] <= scale <= cfg.scale_range[1]:
        return Report("unknown", "implausible_scale", {"scale": scale}, [], {}, list(range(50)))
    d_t = scale * d_ref
    # Noise estimate. A fixed inlier radius truncates large-but-valid residuals and biases sigma low
    # exactly when the frame is noisy, so the inlier set is re-selected with a noise-aware radius:
    # robust scale = median |r| / 1.1774 (Rayleigh median), 50% breakdown over the anchors.
    if cfg.adaptive_noise and fit_mode_robust(cfg) and len(anchors) >= 4:
        r_all = {k: abs(cand[k].z - (a * ref[k].z + b)) for k in anchors}
        s_med = _median(list(r_all.values())) / 1.1774
        radius = max(cfg.fit_inlier * d_t, 3.5 * max(s_med, cfg.noise_floor_px / math.sqrt(2)))
        inl2 = [k for k in anchors if r_all[k] <= radius]
        if len(inl2) >= cfg.min_inliers and set(inl2) != set(inliers):
            a, b = fit_similarity([ref[k].z for k in inl2], [cand[k].z for k in inl2])
            inliers, outliers = inl2, [k for k in anchors if k not in inl2]
            scale = abs(a)
            d_t = scale * d_ref
    # Unbiased RMS over the anchor inliers (4 similarity parameters, 2 coordinates per point).
    # Diagnostic only: it mixes point noise with model misfit (pose, a displaced region pulling the
    # fit), so it is NOT used for tolerances; see sigma_local below.
    res_in = [abs(cand[k].z - (a * ref[k].z + b)) for k in inliers]
    dof = 2 * len(res_in) - 4
    sigma_hat = math.sqrt(sum(r * r for r in res_in) / dof) if dof > 0 else float("nan")
    if math.isfinite(sigma_hat) and sigma_hat / d_t > cfg.max_model_rms:
        return Report("unknown", "anchors_not_similar", {"sigma_hat_px": sigma_hat, "d_t_px": d_t},
                      [], {}, list(range(50)))
    # Face frame of the reference: x from driver-right eye to driver-left eye, "down" = +90 deg.
    axis_ref = (ref[14].z + ref[18].z) / 2 - (ref[22].z + ref[26].z) / 2
    rot_ref = axis_ref / abs(axis_ref)
    down_ref = rot_ref * 1j
    down = a / scale * down_ref                 # same direction carried into the candidate
    pred = {i: a * ref[i].z + b for i in range(50) if ref[i].usable}
    to_face = lambda i: (cand[i].z - pred[i]) / d_t / (a / scale) / rot_ref   # real=across, imag=along

    # Out-of-plane rotation explained by the nose (see Config.pose_*).
    pose = {"explained": False}
    if cfg.pose_check and all(k in both for k in (11, 12, 13)):
        r11, r12, r13 = (to_face(k) for k in (11, 12, 13))
        cos = (r12 * r13.conjugate()).real / (abs(r12) * abs(r13) + 1e-12)
        # parallax must grow with depth (bridge 11 protrudes about half as much as the tip 13): a
        # compromise fit pulled by a displaced eye shifts the nose almost uniformly and is rejected
        coherent = (abs(r13) >= cfg.pose_min and cos >= cfg.pose_cos and abs(r11) <= abs(r12) <= abs(r13)
                    and abs(r11) <= cfg.pose_depth_ratio * abs(r13))
        pose = {"explained": coherent, "tip_residual": abs(r13), "cos_12_13": cos,
                "across": r13.real, "along": r13.imag}
        if coherent and abs(r13) > cfg.pose_unknown:
            return Report("unknown", "out_of_plane_pose", {"pose": pose}, [], {}, list(range(50)))
    pose_skip = set(GROUPS["songmui"]) if pose["explained"] else set()
    # Parallax bound: the nose tip is the most protruding landmark, so under an out-of-plane rotation
    # no other point can move relative to the eye-corner plane by more than the tip does. When pose
    # is explained, a depth-ordered share of |r13| (units of d_t) is added to the residual/offset
    # tolerances: eye points lie almost in the reference plane of the eye-corner fit (0.2), nose
    # root/bridge 10/11 protrude about half as much as the tip (0.6), brows/mouth get the full bound.
    parallax = pose["tip_residual"] if (pose["explained"] and cfg.pose_parallax) else 0.0
    depth_share = lambda i: 0.6 if i in (10, 11) else 0.2 if REGION_OF[i] in ("mattrai", "matphai") else 1.0

    # Region frames and Laplacian (local shape) changes, in pixels in the face frame.
    rot_t = (a / scale).conjugate()                  # undo candidate rotation
    frames_rt = {}
    for region in GROUPS:
        fr_s = _region_frame(ref, region, down_ref)
        fr_t = _region_frame(cand, region, down)
        if fr_s is not None and fr_t is not None:
            frames_rt[region] = (fr_s, fr_t, abs(fr_t[1] - fr_t[0]))
    lap_vec: dict[str, dict[int, complex]] = {}
    for region, (fr_s, fr_t, width_t) in frames_rt.items():
        lap_vec[region] = {}
        for i, nb in _cyclic_neighbours(region).items():
            if i in both and all(n in both for n in nb):
                ds = _laplacian(ref, i, nb, fr_s)
                dt = _laplacian(cand, i, nb, fr_t)
                if ds is not None and dt is not None:
                    lap_vec[region][i] = (dt * rot_t - ds) * width_t / rot_ref
    # Noise estimate from local shape: the across-face component of the Laplacian change of eye,
    # brow and nose points. It is unaffected by rigid motion, out-of-plane pose to first order and a
    # region moved as a block, and barely by blinks/brow raise (which act along the face), so it
    # measures point noise only. Per axis it is N(0, 1.5 sigma^2): sigma = median|x| / (0.6745*sqrt1.5).
    # About 24 samples -> far more stable than the 8-dof anchor residual estimate.
    loc = [abs(v.real) for r in ("mattrai", "matphai", "longmaytrai", "longmayphai", "songmui")
           for v in lap_vec.get(r, {}).values()]
    sigma_local = _median(loc) / (0.6745 * math.sqrt(1.5)) if len(loc) >= 6 else sigma_hat
    sigma = cfg.noise_floor_px
    if cfg.adaptive_noise and math.isfinite(sigma_local):
        sigma = max(sigma, cfg.noise_safety * sigma_local)

    findings: list[Finding] = []
    scores: dict[int, float] = {i: 0.0 for i in both}

    def add(i, code, metric, tol, drift_ok=True, **ev):
        """Record a check. drift_ok=False keeps expression-sensitive metrics out of the drift score."""
        if code not in cfg.checks:
            return
        s = metric / tol
        if drift_ok and i in scores:
            scores[i] = max(scores[i], s)
        if s >= 1.0:
            findings.append(Finding(i, code, s, {"value": metric, "tolerance": tol, **ev}))

    def tol_px(rel, size_px, gain=1.0):
        """max(relative tolerance, z * noise gain * sigma) in pixels."""
        return max(rel * size_px, cfg.z * gain * sigma)

    occ = lambda i: cfg.occluded_factor if (ref[i].state == "occluded" or cand[i].state == "occluded") else 1.0
    # Leverage of the similarity fit (as in linear regression): the prediction a*p+b carries the
    # fit error, which grows with the distance of p from the anchor centroid (rotation/scale error
    # times lever arm). Var(pred) ~ sigma^2 * (1/n + |p - p_bar|^2 / sum|p_k - p_bar|^2).
    a_pts = [ref[k].z for k in inliers]
    a_bar = sum(a_pts) / len(a_pts)
    a_ss = sum(abs(q - a_bar) ** 2 for q in a_pts) or 1e-12
    lev = lambda z: 1.0 / len(a_pts) + abs(z - a_bar) ** 2 / a_ss
    noise_d = lambda i: cfg.z * sigma * math.sqrt(1.0 + lev(ref[i].z)) / d_t   # residual noise, units of d_t

    # Eye block offset, leave-one-eye-out. Both eye corners are anchors, so when a whole eye drifts
    # the global fit can bend towards it (count-based RANSAC accepts a compromise within the loose
    # radius). Each eye is therefore predicted from a fit that excludes it: the other eye's corners +
    # nose root 10 (11 is left out: its depth makes it pose sensitive). The 2D median offset of the 8
    # points is compared with max(offset_eye, z*sigma*sqrt(leverage + 1.57/n)). Only the eye with the
    # larger score is reported, since one displaced eye also shifts the other eye's prediction.
    # Under an out-of-plane rotation the nose root 10 (a base point) moves by about 0.3 of the tip
    # parallax and the 3-point fit amplifies it, so pose_eye_share * |r13| is added to the tolerance.
    eye_hits = []
    undecided = []
    base_suspicious = set(outliers)
    for region, other in (("mattrai", (22, 26, 10)), ("matphai", (14, 18, 10))):
        pts = [i for i in GROUPS[region] if i in both]
        base = [k for k in other if k in both]
        if len(pts) < 5 or len(base) < 3:
            continue
        if any(k in base_suspicious for k in base):
            # a base point already has its own finding: a biased fit would blame this whole eye
            undecided.append(f"eye_block:{region}")
            continue
        a_e, b_e = fit_similarity([ref[k].z for k in base], [cand[k].z for k in base])
        if abs(a_e) < 1e-9:
            continue
        # Base consistency (3 points, 4 parameters -> 2 spare dof). If this eye is fine but the
        # OTHER eye moved, the base mixes moved corners with the unmoved nose root and does not fit:
        # the test would blame the wrong eye, so it is left undecided.
        base_rms = math.sqrt(sum(abs(cand[k].z - (a_e * ref[k].z + b_e)) ** 2 for k in base) / 2.0)
        if base_rms > cfg.z * sigma + 0.3 * parallax * d_t:
            undecided.append(f"eye_block:{region}")
            continue
        rot_e = a_e / abs(a_e)
        offs = [(cand[i].z - (a_e * ref[i].z + b_e)) / (abs(a_e) * d_ref) / rot_e / rot_ref for i in pts]
        off = complex(_median([o.real for o in offs]), _median([o.imag for o in offs]))
        bz = [ref[k].z for k in base]
        bb = sum(bz) / len(bz)
        bss = sum(abs(q - bb) ** 2 for q in bz) or 1e-12
        centre = sum(ref[i].z for i in pts) / len(pts)
        lev_e = 1.0 / len(bz) + abs(centre - bb) ** 2 / bss
        tol_e = (max(cfg.offset_eye, cfg.z * sigma * math.sqrt(lev_e + 1.57 / len(pts)) / (abs(a_e) * d_ref))
                 + cfg.pose_eye_share * parallax)
        eye_hits.append((abs(off) / tol_e, region, pts, abs(off), tol_e))
    moved_eye = None
    if eye_hits:
        sc, region, pts, val, tol_e = max(eye_hits)
        for k in pts:
            add(k, "region_offset", val, tol_e, axis="eye_block", region=region)
        if sc >= 1.0:
            moved_eye = region
            # The global fit may have bent towards the moved eye (its corners are anchors); refit
            # without them so the remaining checks are not blamed on mouth/brows.
            keep = [k for k in anchors if k not in GROUPS[region]]
            if len(keep) >= cfg.min_inliers:
                a, b = fit_similarity([ref[k].z for k in keep], [cand[k].z for k in keep])
                inliers, outliers = keep, [k for k in anchors if k not in keep]
                scale = abs(a)
                d_t = scale * d_ref
                down = a / scale * down_ref
                pred = {i: a * ref[i].z + b for i in range(50) if ref[i].usable}
                a_pts = [ref[k].z for k in inliers]
                a_bar = sum(a_pts) / len(a_pts)
                a_ss = sum(abs(q - a_bar) ** 2 for q in a_pts) or 1e-12


    # 1) anchors rejected by the robust fit + global residual for every point
    for i in both:
        if i in pose_skip or (moved_eye and REGION_OF[i] == moved_eye):
            continue
        e = abs(cand[i].z - pred[i]) / d_t
        if i in ANCHORS:
            add(i, "anchor_outlier" if i in outliers else "global_residual", e,
                max(cfg.residual["anchor"] * occ(i), noise_d(i)) + depth_share(i) * parallax,
                residual_px=abs(cand[i].z - pred[i]))
        else:
            region = REGION_OF[i]
            tol_a = max(cfg.residual[region] * occ(i), noise_d(i)) + depth_share(i) * parallax
            tol_l = max(cfg.residual_along.get(region, cfg.residual[region]) * occ(i), noise_d(i)) + depth_share(i) * parallax
            f = to_face(i)
            metric = max(abs(f.real), abs(f.imag) * tol_a / tol_l)   # anisotropic, expressed on tol_a
            # residual of deformable regions grows with expression -> not used for drift (except nose)
            add(i, "global_residual", metric, tol_a, drift_ok=region == "songmui",
                residual_px=abs(cand[i].z - pred[i]), across=f.real, along=f.imag)

    # 2) region-local checks (expression invariant).
    #    Pass A: Laplacian spikes. They do not depend on which corner is right, so they run first
    #    and, together with the residual checks, mark suspicious region corners.
    def opening(region):
        """Largest upper-lower gap (px, candidate scale) in reference or candidate."""
        gaps = [0.0]
        for up, lo in UPPER_LOWER.get(region, ()):
            if up in both and lo in both:
                gaps += [abs(ref[up].z - ref[lo].z) * scale, abs(cand[up].z - cand[lo].z)]
        return max(gaps)

    for region, (fr_s, fr_t, width_t) in frames_rt.items():
        nbs = _cyclic_neighbours(region)
        lap = dict(lap_vec[region])
        # Closed contours: opening an eye/mouth changes the curvature *across* the contour (face
        # "along" axis) in proportion to the opening; a slid or misplaced point changes it *along*
        # the contour. The across-contour part therefore gets a tolerance that grows with opening.
        spike_tol = tol_px(cfg.spike[region], width_t, gain=math.sqrt(1.5))
        spike_tol_v = tol_px(cfg.spike[region], width_t + opening(region), gain=math.sqrt(1.5))
        lap = {i: (max(abs(v.real), abs(v.imag) * spike_tol / spike_tol_v) if region in CLOSED else abs(v))
               for i, v in lap.items()}
        for i, val in lap.items():
            nb = nbs[i]
            if val >= max(lap.get(nb[0], 0.0), lap.get(nb[1], 0.0)):   # attribute to the local maximum
                add(i, "local_shape_spike", val, spike_tol * occ(i),
                    drift_ok=region not in ("moingoai", "moitrong"), neighbours=list(nb))

    #    Pass B: rules in the region frame (u along the corner axis, v towards the chin).
    #    A suspicious corner makes the frame unreliable: report only the corner.
    suspicious = {f.id for f in findings}
    skipped_regions = [r for r in GROUPS if r not in frames_rt]
    for region, (fr_s, fr_t, width_t) in frames_rt.items():
        ids = GROUPS[region]
        corners = CORNERS[region]
        if any(c in suspicious for c in corners):
            skipped_regions.append(region)
            continue
        uv_s = {i: local_uv(ref[i].z, *fr_s) for i in ids if i in both}
        uv_t = {i: local_uv(cand[i].z, *fr_t) for i in ids if i in both}
        inner_ids = [i for i in uv_s if i not in corners]
        # lateral position along the region axis (catches slides and swaps), in pixels.
        # Noise gain: the point and both corners enter u, weights 1, (1-u), u.
        lat_tol = {}
        for i in inner_ids:
            u0 = min(1.0, max(0.0, uv_s[i][0]))
            lat_tol[i] = tol_px(cfg.lateral, width_t, gain=math.sqrt(1 + u0 * u0 + (1 - u0) ** 2)) * occ(i)
        du = {i: (uv_t[i][0] - uv_s[i][0]) * width_t for i in inner_ids}
        # Corner attribution: a displaced corner c1 (c2) re-scales the whole axis, so every inner
        # point moves by du_i ~ alpha*(1-u_i) + beta*u_i (corner c1 moved by -alpha / c2 by -beta
        # along the axis, in px). If that 2-parameter pattern explains all lateral shifts, the
        # corner is reported (corner_shift) instead of blaming every inner point.
        explained = set()
        if len(inner_ids) >= 4 and any(abs(du[i]) >= lat_tol[i] for i in inner_ids):   # >= 2 spare dof
            us = [uv_s[i][0] for i in inner_ids]
            s11 = sum((1 - u) ** 2 for u in us); s22 = sum(u * u for u in us); s12 = sum((1 - u) * u for u in us)
            r1 = sum((1 - u) * du[i] for u, i in zip(us, inner_ids)); r2 = sum(u * du[i] for u, i in zip(us, inner_ids))
            det = s11 * s22 - s12 * s12
            if det > 1e-9:
                al, be = (r1 * s22 - r2 * s12) / det, (r2 * s11 - r1 * s12) / det
                fit_ok = all(abs(du[i] - (al * (1 - u) + be * u)) < 0.5 * lat_tol[i] for u, i in zip(us, inner_ids))
                c1, c2 = corners
                big = max((abs(al), c1), (abs(be), c2))
                c_tol = tol_px(cfg.lateral, width_t, gain=math.sqrt(2.0))
                if fit_ok and big[0] >= c_tol:
                    explained = set(inner_ids)
                    findings.append(Finding(big[1], "corner_shift", big[0] / c_tol,
                                            {"axis_shift_px": -(al if big[1] == c1 else be), "tolerance": c_tol,
                                             "explains": sorted(inner_ids)}))
                    scores[big[1]] = max(scores.get(big[1], 0.0), big[0] / c_tol)
        for i in inner_ids:
            if i in explained:
                continue
            add(i, "lateral_shift", abs(du[i]), lat_tol[i], u_ref=uv_s[i][0], u_cand=uv_t[i][0])
        # order inversion between points well separated in the reference, inverted beyond noise.
        # Attribution by vote: a single misplaced point inverts with several partners, a swapped
        # pair with each other.
        if "order_inversion" in cfg.checks:
            # BP1 defines an order only along one boundary: upper lid/lip with upper, lower with
            # lower (v0.1 also paired upper with lower points that share the same nominal u, which
            # turned noise into "inversions"). Upper<->lower swaps are caught by contour_crossing.
            if region in UPPER_LOWER:
                chains = [[p[0] for p in UPPER_LOWER[region]], [p[1] for p in UPPER_LOWER[region]]]
            else:
                chains = [inner_ids]
            inv: dict[int, list[int]] = {}
            for chain in chains:
                chain = [i for i in chain if i in uv_s]
                for x in range(len(chain)):
                    for y in range(x + 1, len(chain)):
                        i, j = chain[x], chain[y]
                        gap = uv_s[j][0] - uv_s[i][0]
                        if (abs(gap) * width_t >= max(cfg.order_gap * width_t, cfg.z_order * sigma)
                                and (uv_t[j][0] - uv_t[i][0]) * math.copysign(1, gap) * width_t < -cfg.z_order * sigma):
                            inv.setdefault(i, []).append(j)
                            inv.setdefault(j, []).append(i)
            if inv:
                top = max(len(v) for v in inv.values())
                for k, partners in inv.items():
                    if len(partners) == top:
                        findings.append(Finding(k, "order_inversion", 1.0 + 0.1 * len(partners),
                                                {"inverted_with": sorted(partners), "u_ref": uv_s[k][0],
                                                 "u_cand": uv_t[k][0]}))
                        scores[k] = max(scores.get(k, 0.0), 1.0)
        # upper boundary must not go below the lower boundary (coincidence allowed)
        cross_tol = tol_px(cfg.crossing, width_t)
        for up, lo in UPPER_LOWER.get(region, ()):
            if up in uv_t and lo in uv_t:
                cross = (uv_t[up][1] - uv_t[lo][1]) * width_t
                if cross > 0:
                    for k in (up, lo):
                        add(k, "contour_crossing", cross, cross_tol, drift_ok=False, pair=[up, lo])
        # region offset (a whole region drifting as a block): component-wise median of the residual
        # vectors in the face frame, so one bad point cannot move it (breakdown point 50%)
        pts = [i for i in ids if i in both]
        if region in ("moingoai", "moitrong", "longmaytrai", "longmayphai") and len(pts) >= 3:
            offs = [to_face(i) for i in pts]
            lat = abs(_median([o.real for o in offs]))
            ver = abs(_median([o.imag for o in offs]))
            centre = sum(ref[i].z for i in pts) / len(pts)
            med_noise = cfg.z * sigma * math.sqrt(lev(centre) + 1.57 / len(pts)) / d_t   # fit error + median
            for k in pts:
                add(k, "region_offset", lat, max(cfg.offset_lateral, med_noise) + parallax, axis="across_face",
                    region=region)
                add(k, "region_offset", ver, max(cfg.offset_vertical, med_noise) + parallax, drift_ok=False,
                    axis="along_face", region=region)

    # 3) inner lip must stay inside the outer lip polygon; skipped when the outer contour itself
    #    is suspicious (a bad outer point would otherwise blame the inner lip)
    outer_ids = GROUPS["moingoai"]
    outer_bad = any(f.id in outer_ids and f.code != "region_offset" for f in findings)
    if ("inner_outside_outer" in cfg.checks and not outer_bad and all(cand[i].usable for i in outer_ids)):
        outer = [cand[i].z for i in outer_ids]
        for i in GROUPS["moitrong"]:
            if cand[i].usable and not _point_in_poly(cand[i].z, outer):
                dist = _dist_to_poly(cand[i].z, outer)
                margin = max(cfg.inner_margin_px, cfg.z_order * sigma)
                if dist > margin:
                    findings.append(Finding(i, "inner_outside_outer", dist / margin, {"distance_px": dist}))

    # 4) attribution of pair rules: if only one member of a crossing pair has other evidence,
    #    keep the crossing on that member only.
    other = {}
    for f in findings:
        if f.code != "contour_crossing":
            other.setdefault(f.id, set()).add(f.code)
    keep = []
    for f in findings:
        if f.code == "contour_crossing":
            partner = [p for p in f.evidence["pair"] if p != f.id][0]
            if f.id not in other and partner in other:
                continue
        keep.append(f)
    findings = keep

    findings = _dedupe(findings)
    status = "warning" if findings else "ok"
    fit_info = {"scale": scale, "rotation_deg": math.degrees(math.atan2(a.imag, a.real)),
                "translation": [b.real, b.imag], "d_ref_px": d_ref, "d_t_px": d_t,
                "anchor_inliers": inliers, "anchor_outliers": outliers,
                "sigma_px": sigma, "sigma_local_px": sigma_local, "sigma_anchor_px": sigma_hat, "pose": pose,
                "undecided_checks": undecided,
                "regions_without_local_checks": skipped_regions}
    # IDs whose tolerance was widened by the parallax bound (largest widening of any check, px).
    pose_comp = {}
    if parallax > 0:
        for i in both:
            if i in pose_skip:
                continue
            share = depth_share(i)
            if REGION_OF[i] in ("mattrai", "matphai"):
                share = max(share, cfg.pose_eye_share)
            pose_comp[i] = share * parallax * d_t
    return Report(status, None, fit_info, findings, scores, not_checked,
                  pose_skipped=sorted(pose_skip & set(both)), pose_compensated=pose_comp)


def fit_mode_robust(cfg: Config) -> bool:
    return cfg.fit_mode == "robust"


def _median(v):
    v = sorted(v)
    n = len(v)
    return v[n // 2] if n % 2 else (v[n // 2 - 1] + v[n // 2]) / 2


def _spearman(x, y):
    def ranks(v):
        order = sorted(range(len(v)), key=lambda k: v[k])
        r = [0.0] * len(v)
        for pos, k in enumerate(order):
            r[k] = float(pos)
        return r
    rx, ry = ranks(x), ranks(y)
    mx, my = sum(rx) / len(rx), sum(ry) / len(ry)
    num = sum((a - mx) * (b - my) for a, b in zip(rx, ry))
    den = math.sqrt(sum((a - mx) ** 2 for a in rx) * sum((b - my) ** 2 for b in ry))
    return num / den if den else 0.0


def _dedupe(findings):
    best = {}
    for f in findings:
        k = (f.id, f.code)
        if k not in best or f.score > best[k].score:
            best[k] = f
    return list(best.values())


def validate_sequence(reference, frames, cfg: Config | None = None) -> dict:
    """Validate every frame against the reference and add `drift` findings.

    Drift = a per-ID score (only expression-invariant metrics) that is still below
    the single-frame threshold but rises with time: Spearman rho >= drift_rho over
    the whole sequence and a clear increase from the first to the last frames. This is the
    only check that uses time; it can flag errors earlier than per-frame rules.
    """
    cfg = cfg or Config()
    reports = [validate(reference, f, cfg) for f in frames]
    drift: list[Finding] = []
    if len(reports) >= cfg.drift_window and all(r.status != "unknown" for r in reports):
        n = len(reports)
        for i in range(50):
            series = [r.scores.get(i) for r in reports]
            if any(s is None for s in series):
                continue
            first, last_ = (series[0] + series[1]) / 2, (series[-1] + series[-2]) / 2
            rho = _spearman(list(range(n)), series)
            if (last_ >= cfg.drift_ratio and last_ - first >= cfg.drift_growth and rho >= cfg.drift_rho
                    and series[-1] < 1.0):
                drift.append(Finding(i, "drift", last_ / cfg.drift_ratio,
                                     {"score_series": [round(s, 3) for s in series], "spearman_rho": rho}))
    last = reports[-1]
    return {"version": VERSION, "config": config_fingerprint(cfg),
            "frames": [r.as_dict() for r in reports], "drift": [d.as_dict() for d in drift],
            "suspicious_ids_last_frame": sorted(last.flagged_ids | {d.id for d in drift})}


# --------------------------------------------------------------------------
# Single-frame structural QC (no reference), used for seed/gold review aid.
# --------------------------------------------------------------------------
BP1_MIN_VISIBLE = {"mattrai": 4, "matphai": 4, "longmaytrai": 3, "longmayphai": 3,
                   "moingoai": 6, "moitrong": 4, "songmui": 2}


def structural_check(landmarks, width: int | None = None, height: int | None = None) -> list[dict]:
    """BP1 rules that hold in any single frame. Returns issues (severity error|warning)."""
    f = to_frame(landmarks)
    issues = []

    def issue(sev, code, ids, **ev):
        issues.append({"severity": sev, "code": code, "ids": list(ids), "evidence": ev})

    for i in range(50):
        if f[i].state == "lost":
            issue("error", "missing_id", [i])
        elif f[i].usable and width and height and not (0 <= f[i].x <= width and 0 <= f[i].y <= height):
            issue("error", "outside_image", [i], x=f[i].x, y=f[i].y)
    for g, ids in GROUPS.items():
        states = [f[i].state for i in ids]
        n_out = states.count("outside")
        n_vis = states.count("visible")
        if 0 < n_out < len(ids):
            issue("warning", "partial_outside", ids, outside=n_out)
        if n_out < len(ids) and n_vis < BP1_MIN_VISIBLE[g]:
            issue("error" if g == "moingoai" else "warning", "below_visible_threshold", ids,
                  visible=n_vis, threshold=BP1_MIN_VISIBLE[g])
    if not all(f[i].state == "outside" for i in GROUPS["moingoai"]):
        if not (f[33].state == "visible" and f[39].state == "visible"):
            issue("error", "bp1_outer_lip_33_39", [33, 39])
    # side and order heuristics: assume frontal, non-mirrored image (BP1)
    u = lambda i: f[i].usable
    if all(u(k) for k in (14, 18, 22, 26)):
        axis = (f[14].z + f[18].z) / 2 - (f[22].z + f[26].z) / 2      # driver right -> driver left
        down = axis * 1j / abs(axis)
        proj = lambda i: (f[i].z * axis.conjugate()).real / abs(axis)
        if axis.real <= 0:
            issue("warning", "side_mirrored_or_swapped", (14, 18, 22, 26),
                  note="driver-left eye is not on image right; check mirror/ID swap")
        for l, r in ((0, 9), (14, 26), (30, 36), (42, 46), (4, 5), (18, 22)):
            if u(l) and u(r) and not proj(l) > proj(r):
                issue("warning", "left_right_order", (l, r))
        if u(10) and u(13) and not ((f[13].z - f[10].z) * down.conjugate()).real > 0:
            issue("warning", "nose_tip_not_below_root", (10, 13))
        if u(10) and not min(proj(18), proj(22)) <= proj(10) <= max(proj(18), proj(22)):
            issue("warning", "nose_root_not_between_inner_corners", (10, 18, 22))
        for region in ("mattrai", "matphai", "moingoai", "moitrong"):
            fr = _region_frame(f, region, down)
            if fr is None:
                continue
            for up, lo in UPPER_LOWER[region]:
                if u(up) and u(lo):
                    vu = local_uv(f[up].z, *fr)[1]
                    vl = local_uv(f[lo].z, *fr)[1]
                    if (vu - vl) > max(Config.crossing, Config.z * Config.noise_floor_px / abs(fr[1] - fr[0])):
                        issue("warning", "contour_crossing", (up, lo), dv=vu - vl)
            ids = [i for i in GROUPS[region] if i not in CORNERS[region] and u(i)]
            upper = [i for i in ids if any(i == p[0] for p in UPPER_LOWER[region])]
            lower = [i for i in ids if any(i == p[1] for p in UPPER_LOWER[region])]
            for seq in (upper, list(reversed(lower))):
                us = [local_uv(f[i].z, *fr)[0] for i in seq]
                if any(us[k + 1] <= us[k] for k in range(len(us) - 1)):
                    issue("warning", "contour_order", seq, u=us)
    if all(u(i) for i in GROUPS["moingoai"]):
        poly = [f[i].z for i in GROUPS["moingoai"]]
        for i in GROUPS["moitrong"]:
            if u(i) and not _point_in_poly(f[i].z, poly) and _dist_to_poly(f[i].z, poly) > 2.0:
                issue("warning", "inner_outside_outer", [i], distance_px=_dist_to_poly(f[i].z, poly))
    return issues
