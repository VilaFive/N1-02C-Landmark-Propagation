"""G1--G5 candidates. Fits only inference observations, never target coordinates."""
from __future__ import annotations

from dataclasses import dataclass, field
from itertools import combinations

import numpy as np

from ..vf50_stgr.common import GROUPS


@dataclass
class Candidate:
    xy: np.ndarray
    method: str
    support: tuple[int, ...]
    residual: float
    condition: float
    uncertainty: float
    source: str = "human-seed"
    evidence: dict | None = None
    identity: tuple = ()
    frame: int = -1
    reference_frame: int = 0
    depth: int = 0
    local_consistency: float | None = None
    lineage: dict = field(default_factory=dict)


def in_bounds(xy, width, height):
    return np.isfinite(xy).all(-1) & (xy[..., 0] >= 0) & (xy[..., 0] < width) & (xy[..., 1] >= 0) & (xy[..., 1] < height)


def _fit(a, b, kind, reliability=None):
    """Centered weighted similarity/affine, Huber IRLS with a robust initial fit."""
    minimum = 3 if kind == "similarity" else 4  # redundancy for validation, not 6 everywhere
    if len(a) < minimum:
        return None
    center = a.mean(0)
    scale = np.sqrt(np.mean(np.sum((a-center)**2, axis=1)))
    if not np.isfinite(scale) or scale < 3:
        return None
    x = (a-center)/scale
    spatial = np.linalg.svd(x, compute_uv=False)
    if spatial[-1] < .025 or spatial[0]/spatial[-1] > 50:
        return None
    if kind == "similarity":
        design = np.zeros((len(a)*2, 4))
        design[::2] = np.column_stack((x[:,0], -x[:,1], np.ones(len(a)), np.zeros(len(a))))
        design[1::2] = np.column_stack((x[:,1], x[:,0], np.zeros(len(a)), np.ones(len(a))))
    else:
        design = np.column_stack((x, np.ones(len(a))))
    condition = float(np.linalg.cond(design))
    if condition > 60:
        return None

    def solve(weights):
        if kind == "similarity":
            w = np.repeat(np.sqrt(weights), 2)
            v = np.linalg.lstsq(design*w[:,None], b.reshape(-1)*w, rcond=None)[0]
            return np.array([[v[0],v[1]],[-v[1],v[0]]])/scale, v[2:]
        w = np.sqrt(weights)
        v = np.linalg.lstsq(design*w[:,None], b*w[:,None], rcond=None)[0]
        return v[:2]/scale, v[2]

    reliability = np.ones(len(a)) if reliability is None else np.clip(reliability, .01, 1.)
    # Deterministic bounded trimmed starts make a single gross outlier less influential.
    weights = reliability.copy()
    best = None
    subsets = [np.arange(len(a))]
    rng = np.random.default_rng(103)
    subsets += [rng.choice(len(a), minimum, replace=False) for _ in range(min(16, len(a)*2))]
    for subset in subsets:
        w = np.zeros(len(a)); w[subset] = reliability[subset]
        linear, offset = solve(w)
        e = np.linalg.norm((a-center)@linear+offset-b, axis=-1)
        key = (int((e < 2.5).sum()), -float(np.median(e)))
        if best is None or key > best[0]:
            best = (key, e)
    weights *= np.minimum(1., 1.5/np.maximum(best[1], 1e-8))
    for _ in range(5):
        linear, offset = solve(weights)
        errors = np.linalg.norm((a-center)@linear+offset-b, axis=-1)
        weights = reliability*np.minimum(1., 1.5/np.maximum(errors, 1e-8))
    keep = errors <= 3
    if keep.sum() < minimum or np.median(errors) > 2.5:
        return None
    # Fit only supported inliers after the robust stage.
    linear, offset = solve(reliability*keep)
    singular = np.linalg.svd(linear, compute_uv=False)
    if np.linalg.det(linear) <= 0 or singular.min() < .35 or singular.max() > 2.2:
        return None
    return dict(linear=linear, offset=offset, center=center, scale=scale, condition=condition,
                residual=float(np.median(errors[keep])), keep=keep)


def transform(fit, xy):
    return (xy-fit["center"])@fit["linear"]+fit["offset"]


def _candidate(point, method, ids, fit, anchor, observed, cache):
    xy = transform(fit, point)
    inliers = ids[fit["keep"]]
    # Leave-one-out stability, including the query (extrapolation is query-dependent).
    instability = 0.
    minimum = 3 if method == "G1" else 4
    if len(inliers) > minimum:
        for drop in inliers[::max(1, len(inliers)//5)][:5]:
            selected = inliers[inliers != drop]
            key = (method, "loo", int(drop))
            if key not in cache:
                cache[key] = _fit(anchor[selected], observed[selected], "similarity" if method == "G1" else "affine")
            loo = cache[key]
            if loo is None:
                return None
            instability = max(instability, float(np.linalg.norm(transform(loo, point)-xy)))
    if instability > 3 or np.linalg.norm((point-fit["center"])/fit["scale"]) > 3.5:
        return None
    return Candidate(xy, method, tuple(map(int, inliers)), fit["residual"], fit["condition"],
                     max(.4, instability+fit["residual"]))


def candidates(anchor, observed, semantic_id, width, height, *, methods=None, reliability=None, cache=None):
    anchor, observed = np.asarray(anchor, float), np.asarray(observed, float)
    good = in_bounds(anchor, width, height) & in_bounds(observed, width, height)
    ids = np.flatnonzero(good)
    point = anchor[semantic_id]
    if not np.isfinite(point).all():
        return []
    cache = {} if cache is None else cache  # scoped to this frame/reference only
    enabled = set(("G1","G2","G3","G4","G5") if methods is None else methods)
    result = []
    global_fit = None
    for method, kind in (("G1","similarity"),("G2","affine")):
        if method not in enabled:
            continue
        if method not in cache:
            cache[method] = _fit(anchor[ids], observed[ids], kind, None if reliability is None else np.asarray(reliability)[ids])
        fit = cache[method]
        if fit is not None:
            proposal = _candidate(point, method, ids, fit, anchor, observed, cache)
            if proposal:
                result.append(proposal)
            if method == "G1":
                global_fit = fit
    a,b = next((a,b) for a,b in GROUPS if a <= semantic_id < b)
    local = np.array([j for j in ids if a <= j < b and j != semantic_id])
    if "G3" in enabled and len(local) >= 4 and global_fit is not None:
        # Fit deformation in seed arc parameter, not a midpoint shortcut. A bounded
        # quadratic residual basis preserves the original human seed curve.
        u = np.arange(a,b, dtype=float)
        u = (u-u.mean())/max(1, np.ptp(u))
        x = np.column_stack((np.ones(len(local)), u[local-a], u[local-a]**2))
        q = np.array([1., u[semantic_id-a], u[semantic_id-a]**2])
        condition = float(np.linalg.cond(x))
        if condition < 50 and local.min() < semantic_id < local.max():
            displacement = observed[local]-transform(global_fit, anchor[local])
            beta = np.linalg.lstsq(x, displacement, rcond=None)[0]
            error = float(np.median(np.linalg.norm(x@beta-displacement, axis=-1)))
            spread = max(float(np.linalg.norm(q@np.linalg.pinv(x))), 1.)
            xy = transform(global_fit, point)+q@beta
            if error < 2 and np.linalg.norm(q@beta) < 15:
                result.append(Candidate(xy,"G3",tuple(map(int,local)),error,condition,max(.5, error*spread)))
    # G4: bounded containing triangles. Barycentric interpolation; only positive,
    # nonflipped triangles. Coincident unrelated eyelid/lip points are allowed.
    nearest = sorted(ids, key=lambda j:np.linalg.norm(anchor[j]-point))[:10]
    if "G4" in enabled:
        triangles = []
        for tri in combinations(nearest, 3):
            aa = anchor[list(tri)]; bb = observed[list(tri)]
            mat = np.vstack((aa.T, np.ones(3)))
            determinant = np.linalg.det(mat)
            if abs(determinant) < 10 or np.linalg.cond((aa-aa.mean(0)).T) > 35:
                continue
            weights = np.linalg.solve(mat, np.r_[point,1.])
            current_det = np.linalg.det(np.vstack((bb.T,np.ones(3))))
            if weights.min() < -.001 or current_det*determinant <= 0:
                continue
            linear = np.linalg.lstsq(np.column_stack((aa,np.ones(3))),bb,rcond=None)[0][:2]
            singular = np.linalg.svd(linear,compute_uv=False)
            if singular.min() < .35 or singular.max() > 2.2:
                continue
            triangles.append((sum(np.linalg.norm(aa-point,axis=-1)), tri, weights@bb))
        if triangles:
            _,tri,xy = min(triangles, key=lambda row:row[0])
            result.append(Candidate(xy,"G4",tuple(map(int,tri)),0.,1.,1.))
    if "G5" in enabled and len(ids) >= 8 and global_fit is not None:
        # Regularized thin plate spline on residuals; bounded nearest support.
        selected = np.array(nearest[:10])
        aa = (anchor[selected]-global_fit["center"])/global_fit["scale"]
        query = (point-global_fit["center"])/global_fit["scale"]
        def kernel(d):
            r2 = np.sum(d*d,axis=-1)
            return r2*np.log(np.maximum(r2,1e-12))
        k = kernel(aa[:,None]-aa[None,:]); p = np.column_stack((np.ones(len(aa)),aa))
        system = np.block([[k+.05*np.eye(len(aa)),p],[p.T,np.zeros((3,3))]])
        condition = float(np.linalg.cond(system))
        if condition < 1e6:
            target = observed[selected]-transform(global_fit,anchor[selected])
            beta = np.linalg.solve(system,np.vstack((target,np.zeros((3,2)))))
            displacement = np.r_[kernel(aa-query),1.,query]@beta
            error = float(np.median(np.linalg.norm(np.column_stack((k,p))@beta-target,axis=-1)))
            if np.linalg.norm(displacement) < 12 and error < 2:
                result.append(Candidate(transform(global_fit,point)+displacement,"G5",tuple(map(int,selected)),error,condition,max(.7,error)))
    return [c for c in result if in_bounds(c.xy,width,height)]
