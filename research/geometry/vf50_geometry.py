"""VF50-BP1 geometry validator prototype (VF-044, research only).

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
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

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
# Quasi-rigid anchors for the global fit. Nose tip (12, 13) is excluded on
# purpose: it protrudes and moves under yaw.
ANCHORS = (10, 11, 14, 18, 22, 26)
USABLE_STATES = {"visible", "occluded"}


@dataclass(frozen=True)
class Landmark:
    id: int
    x: float | None
    y: float | None
    state: str = "visible"  # visible | occluded | outside | lost | unknown

    @property
    def usable(self) -> bool:
        return (self.state in USABLE_STATES and self.x is not None and self.y is not None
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
    # Region rules: threshold_px = max(relative * region_width_px, k_sigma * noise_px).
    # noise_px is the assumed per-point jitter of seed/tracker (BP1 Visible +-5 px ~ 3 sigma).
    noise_px: float = 1.5
    lateral: float = 0.12             # |u_t - u_s| as a fraction of the region width
    lateral_k: float = 4.0
    order_gap: float = 0.15           # min |u_i - u_j| in reference to test an order inversion
    crossing: float = 0.12            # v(upper) - v(lower), fraction of region width
    crossing_k: float = 4.0
    spike: dict[str, float] = field(default_factory=lambda: {
        "longmaytrai": 0.15, "longmayphai": 0.15, "songmui": 0.15, "mattrai": 0.15, "matphai": 0.15,
        "moingoai": 0.22, "moitrong": 0.30})   # change of Laplacian coordinate, fraction of region width
    spike_k: float = 5.0
    inner_margin_px: float = 2.0
    offset_lateral: float = 0.07      # region centre offset across the face axis
    offset_vertical: float = 0.15     # region centre offset along the face axis
    drift_window: int = 6             # minimum number of frames for a trend
    drift_ratio: float = 0.5          # final score (mean of last 2 frames) >= ratio * threshold
    drift_growth: float = 0.35        # increase from the first 2 to the last 2 frames
    drift_rho: float = 0.8            # Spearman rank correlation of score vs time
    # Ablation switches used by run_experiment.py (the proposed method uses the defaults).
    fit_mode: str = "robust"          # robust | ls_all (plain Procrustes on every usable point)
    checks: frozenset = frozenset({"anchor_outlier", "global_residual", "lateral_shift", "order_inversion",
                                   "contour_crossing", "local_shape_spike", "inner_outside_outer",
                                   "region_offset"})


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

    @property
    def flagged_ids(self) -> set[int]:
        return {f.id for f in self.findings}

    def as_dict(self) -> dict:
        return {"status": self.status, "reason": self.reason, "fit": self.fit,
                "suspicious_ids": sorted(self.flagged_ids),
                "findings": [f.as_dict() for f in sorted(self.findings, key=lambda f: (f.id, f.code))],
                "not_checked": self.not_checked}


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

    Inlier test |q - (a p + b)| <= tol * |a| * d_ref is done in reference units so
    the threshold is scale invariant. Best = most inliers, then lowest residual sum.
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
    """Accept a list of Landmark or dicts {id,x,y,state}; missing IDs become 'lost'."""
    frame = {}
    for lm in landmarks:
        if isinstance(lm, dict):
            lm = Landmark(int(lm["id"]), lm.get("x"), lm.get("y"), lm.get("state") or "unknown")
        frame[lm.id] = lm
    for i in range(50):
        frame.setdefault(i, Landmark(i, None, None, "lost"))
    return frame


def validate(reference, candidate, cfg: Config | None = None) -> Report:
    """Compare a candidate frame with a reviewed reference frame. Warnings only."""
    cfg = cfg or Config()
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
    # Face frame of the reference: x from driver-right eye to driver-left eye, "down" = +90 deg.
    axis_ref = (ref[14].z + ref[18].z) / 2 - (ref[22].z + ref[26].z) / 2
    rot_ref = axis_ref / abs(axis_ref)
    down_ref = rot_ref * 1j
    down = a / scale * down_ref                 # same direction carried into the candidate
    pred = {i: a * ref[i].z + b for i in range(50) if ref[i].usable}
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

    def tol_px(rel, width_px, k):
        return max(rel * width_px, k * cfg.noise_px)

    occ = lambda i: cfg.occluded_factor if (ref[i].state == "occluded" or cand[i].state == "occluded") else 1.0

    # 1) anchors rejected by the robust fit + global residual for every point
    for i in both:
        e = abs(cand[i].z - pred[i]) / d_t
        if i in ANCHORS:
            add(i, "anchor_outlier" if i in outliers else "global_residual", e, cfg.residual["anchor"] * occ(i),
                residual_px=abs(cand[i].z - pred[i]))
        else:
            # residual of deformable regions grows with expression -> not used for drift (except nose)
            add(i, "global_residual", e, cfg.residual[REGION_OF[i]] * occ(i), drift_ok=REGION_OF[i] == "songmui",
                residual_px=abs(cand[i].z - pred[i]))

    # 2) region-local checks (expression invariant).
    #    Pass A: Laplacian spikes. They do not depend on which corner is right, so they run first
    #    and, together with the residual checks, mark suspicious region corners.
    rot_t = (a / scale).conjugate()                  # undo candidate rotation
    frames_rt = {}
    for region in GROUPS:
        fr_s = _region_frame(ref, region, down_ref)
        fr_t = _region_frame(cand, region, down)
        if fr_s is not None and fr_t is not None:
            frames_rt[region] = (fr_s, fr_t, abs(fr_t[1] - fr_t[0]))
    for region, (fr_s, fr_t, width_t) in frames_rt.items():
        nbs = _cyclic_neighbours(region)
        lap = {}
        for i, nb in nbs.items():
            if i in both and all(n in both for n in nb):
                ds = _laplacian(ref, i, nb, fr_s)
                dt = _laplacian(cand, i, nb, fr_t)
                if ds is not None and dt is not None:
                    lap[i] = abs(dt * rot_t - ds) * width_t      # pixels
        spike_tol = tol_px(cfg.spike[region], width_t, cfg.spike_k)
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
        # lateral position along the region axis (catches slides and swaps), in pixels
        lat_tol = tol_px(cfg.lateral, width_t, cfg.lateral_k)
        for i in inner_ids:
            add(i, "lateral_shift", abs(uv_t[i][0] - uv_s[i][0]) * width_t, lat_tol * occ(i),
                u_ref=uv_s[i][0], u_cand=uv_t[i][0])
        # order inversion between points well separated in the reference. Attribution by vote:
        # a single misplaced point inverts with several partners, a swapped pair with each other.
        if "order_inversion" in cfg.checks:
            inv: dict[int, list[int]] = {}
            for x in range(len(inner_ids)):
                for y in range(x + 1, len(inner_ids)):
                    i, j = inner_ids[x], inner_ids[y]
                    gap = uv_s[j][0] - uv_s[i][0]
                    if abs(gap) >= cfg.order_gap and (uv_t[j][0] - uv_t[i][0]) * gap < 0:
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
        cross_tol = tol_px(cfg.crossing, width_t, cfg.crossing_k)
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
            offs = [(cand[i].z - pred[i]) / d_t / (a / scale) / rot_ref for i in pts]  # real=across, imag=along
            lat = abs(_median([o.real for o in offs]))
            ver = abs(_median([o.imag for o in offs]))
            for k in pts:
                add(k, "region_offset", lat, cfg.offset_lateral, axis="across_face", region=region)
                add(k, "region_offset", ver, cfg.offset_vertical, drift_ok=False, axis="along_face", region=region)

    # 3) inner lip must stay inside the outer lip polygon; skipped when the outer contour itself
    #    is suspicious (a bad outer point would otherwise blame the inner lip)
    outer_ids = GROUPS["moingoai"]
    outer_bad = any(f.id in outer_ids and f.code != "region_offset" for f in findings)
    if ("inner_outside_outer" in cfg.checks and not outer_bad and all(cand[i].usable for i in outer_ids)):
        outer = [cand[i].z for i in outer_ids]
        for i in GROUPS["moitrong"]:
            if cand[i].usable and not _point_in_poly(cand[i].z, outer):
                dist = _dist_to_poly(cand[i].z, outer)
                if dist > cfg.inner_margin_px:
                    findings.append(Finding(i, "inner_outside_outer", dist / cfg.inner_margin_px,
                                            {"distance_px": dist}))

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
                "regions_without_local_checks": skipped_regions}
    return Report(status, None, fit_info, findings, scores, not_checked)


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
    return {"frames": [r.as_dict() for r in reports], "drift": [d.as_dict() for d in drift],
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
                    if (vu - vl) > max(Config.crossing, 4.0 * Config.noise_px / abs(fr[1] - fr[0])):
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
