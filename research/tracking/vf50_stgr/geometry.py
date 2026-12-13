"""Conditioned robust affine base and measured pixel evidence, independent of GT."""
from __future__ import annotations

import numpy as np


def sample_patch(gray, point, radius=4):
    x, y = np.asarray(point, dtype=float)
    h, w = gray.shape
    if not np.isfinite([x, y]).all() or x-radius < 0 or y-radius < 0 or x+radius+1 >= w or y+radius+1 >= h:
        return None
    yy, xx = np.mgrid[-radius:radius+1, -radius:radius+1]
    xx, yy = xx+x, yy+y
    ix, iy = xx.astype(int), yy.astype(int)
    fx, fy = xx-ix, yy-iy
    return ((1-fy)*((1-fx)*gray[iy, ix]+fx*gray[iy, ix+1]) +
            fy*((1-fx)*gray[iy+1, ix]+fx*gray[iy+1, ix+1])).astype(np.float32)


def patch_evidence(anchor_gray, target_gray, anchor, base, radius=4, search=5):
    template = sample_patch(anchor_gray, anchor, radius)
    if template is None or float(template.std()) < .015:
        return None
    t = template-template.mean()
    sy, sx = np.mgrid[-search:search+1, -search:search+1]
    offsets = np.column_stack((sx.ravel(), sy.ravel()))
    centers = offsets+np.asarray(base)
    h,w = target_gray.shape
    good = ((centers[:,0]-radius >= 0) & (centers[:,0]+radius+1 < w) &
            (centers[:,1]-radius >= 0) & (centers[:,1]+radius+1 < h))
    centers, offsets = centers[good], offsets[good]
    if not len(centers):
        return None
    yy,xx = np.mgrid[-radius:radius+1,-radius:radius+1]
    x = centers[:,0,None,None]+xx; y = centers[:,1,None,None]+yy
    ix,iy = x.astype(int), y.astype(int)
    fx,fy = x-ix,y-iy
    patches = ((1-fy)*((1-fx)*target_gray[iy,ix]+fx*target_gray[iy,ix+1]) +
               fy*((1-fx)*target_gray[iy+1,ix]+fx*target_gray[iy+1,ix+1]))
    centered = patches-patches.mean(axis=(1,2),keepdims=True)
    norms = np.linalg.norm(centered,axis=(1,2))
    good = patches.std(axis=(1,2)) >= .008
    if not good.any():
        return None
    scores = (centered*t).sum(axis=(1,2))/np.maximum(norms*np.linalg.norm(t),1e-8)
    scores[~good] = -2
    index = int(np.argmax(scores))
    best = (float(scores[index]),*offsets[index],patches[index])
    # Compare distinct peaks rather than adjacent samples of one broad peak.
    far = good & (np.linalg.norm(offsets-offsets[index],axis=-1) >= 3)
    margin = best[0]-float(scores[far].max()) if far.any() else 0.
    gy, gx = np.gradient(best[3])
    tensor = np.array([[np.mean(gx*gx), np.mean(gx*gy)], [np.mean(gx*gy), np.mean(gy*gy)]])
    return {"ncc": best[0], "margin": margin, "offset": np.array(best[1:3], np.float32),
            "ssd": float(np.mean((template-best[3])**2)), "texture": float(best[3].std()),
            "eigen": float(np.linalg.eigvalsh(tensor)[0])}


def conditioned_affine(anchor, current, width, height):
    """IRLS with spatial rank, reflection, spread and leave-one-out checks."""
    valid = np.isfinite(anchor).all(-1) & np.isfinite(current).all(-1)
    valid &= (current[:, 0] >= 0) & (current[:, 0] < width) & (current[:, 1] >= 0) & (current[:, 1] < height)
    if valid.sum() < 6:
        return None
    a, b = anchor[valid], current[valid]
    center = a.mean(0)
    scale = float(np.sqrt(np.mean((a-center)**2)))
    if scale < 5:
        return None
    x = np.column_stack(((a-center)/scale, np.ones(len(a))))
    condition = float(np.linalg.cond(x))
    if condition > 15:
        return None
    weights = np.ones(len(a))
    beta = None
    for _ in range(5):
        beta = np.linalg.solve(x.T@(weights[:, None]*x)+np.diag([1e-4, 1e-4, 1e-8]), x.T@(weights[:, None]*b))
        errors = np.linalg.norm(x@beta-b, axis=-1)
        weights = np.minimum(1., 2./np.maximum(errors, 1e-6))
    inliers = errors <= 3
    if inliers.sum() < 6 or np.median(errors) > 2.5:
        return None
    linear = beta[:2]/scale
    determinant = float(np.linalg.det(linear))
    singular = np.linalg.svd(linear, compute_uv=False)
    if determinant <= 0 or singular.min() < .55 or singular.max() > 1.7:
        return None
    all_x = np.column_stack(((anchor-center)/scale, np.ones(50)))
    base = all_x@beta
    loo = []
    # At most 12 leave-one-out fits bound runtime even with 50 anchors.
    selected = np.flatnonzero(inliers)
    for i in selected[::max(1, len(selected)//12)][:12]:
        keep = inliers.copy()
        keep[i] = False
        if keep.sum() < 5 or np.linalg.cond(x[keep]) > 20:
            return None
        fit = np.linalg.lstsq(x[keep], b[keep], rcond=None)[0]
        loo.append(np.linalg.norm(all_x@fit-base, axis=-1))
    instability = np.max(loo, axis=0)
    extrapolation = np.linalg.norm((anchor-center)/scale, axis=-1)
    usable = (instability <= 3) & (extrapolation <= 4) & np.isfinite(base).all(-1)
    usable &= (base[:, 0] >= 0) & (base[:, 0] < width) & (base[:, 1] >= 0) & (base[:, 1] < height)
    base[~usable] = np.nan
    return {"base": base.astype(np.float32), "valid": usable, "condition": condition,
            "residual": float(np.median(errors)), "instability": instability.astype(np.float32),
            "support": int(inliers.sum())}
