"""Adaptive image matching and exact final-coordinate, revision-bound evidence."""
from __future__ import annotations

import numpy as np

from ..vf50_stgr.geometry import sample_patch, patch_evidence


def zncc(a, b):
    if a is None or b is None or a.shape != b.shape:
        return None
    a, b = a-a.mean(), b-b.mean()
    denominator = np.linalg.norm(a)*np.linalg.norm(b)
    return float(np.sum(a*b)/denominator) if denominator > 1e-9 else None


def exact_evidence(reference, gray, anchor, final, *, identity, frame, reference_frame,
                   radius=5, search=6, reciprocal=True):
    """Search scores may generate proposals; only this exact patch validates them."""
    template, patch = sample_patch(reference,anchor,radius), sample_patch(gray,final,radius)
    ncc = zncc(template,patch)
    if ncc is None or template.std() < .012 or patch.std() < .012:
        return None
    # Margin is measured against peaks distinct from the FINAL point, not from a
    # nearby stronger peak. Any stronger distant match gives a negative margin.
    yy,xx = np.mgrid[-search:search+1,-search:search+1]
    offsets = np.column_stack((xx.ravel(),yy.ravel()))
    centers = np.asarray(final)+offsets
    h,w = gray.shape
    good = (centers[:,0]>=radius)&(centers[:,1]>=radius)&(centers[:,0]+radius+1<w)&(centers[:,1]+radius+1<h)
    offsets,centers=offsets[good],centers[good]
    py,px=np.mgrid[-radius:radius+1,-radius:radius+1]
    x=centers[:,0,None,None]+px; y=centers[:,1,None,None]+py
    ix,iy=x.astype(int),y.astype(int); fx,fy=x-ix,y-iy
    patches=(1-fy)*((1-fx)*gray[iy,ix]+fx*gray[iy,ix+1])+fy*((1-fx)*gray[iy+1,ix]+fx*gray[iy+1,ix+1])
    centered=patches-patches.mean((1,2),keepdims=True); t=template-template.mean()
    norms=np.linalg.norm(centered,axis=(1,2))*np.linalg.norm(t)
    scores=(centered*t).sum((1,2))/np.maximum(norms,1e-9)
    far=np.linalg.norm(offsets,axis=-1)>=3
    margin=ncc-float(scores[far].max()) if far.any() else 0.
    peak_offset=offsets[int(np.argmax(scores))]
    reverse_error = None
    if reciprocal:
        reverse = patch_evidence(gray,reference,final,anchor,radius=radius,search=3)
        if reverse is None:
            return None
        reverse_error = float(np.linalg.norm(reverse["offset"]))
    gy,gx = np.gradient(patch)
    return {"xy":np.asarray(final,float).tolist(),"anchor":np.asarray(anchor,float).tolist(),
            "identity":identity,"frame":frame,"reference_frame":reference_frame,
            "ncc":ncc,"margin":float(margin),"texture":float(patch.std()),
            "gradient":float(np.mean(np.hypot(gx,gy))),"reciprocal_error":reverse_error,
            "search_peak_offset":peak_offset.tolist(),"descriptor":"zncc"}


def search(reference,gray,anchor,base,uncertainty,age,scale,*,max_radius=16):
    radius = int(np.clip(3+uncertainty+age*.15+scale*.02,4,max_radius))
    peak = patch_evidence(reference,gray,anchor,base,radius=5,search=radius)
    if peak is None:
        return None
    xy = np.asarray(base)+peak["offset"]
    # Fractional pixel refinement; no assumption that interpolation is correct.
    best = peak["ncc"]
    template = sample_patch(reference,anchor,5)
    for step in (.5,.25):
        origin = xy.copy()
        for dx,dy in ((-step,0),(step,0),(0,-step),(0,step)):
            q = origin+[dx,dy]
            value = zncc(template,sample_patch(gray,q,5))
            if value is not None and value > best:
                xy,best = q,value
    return xy


def reacquire(reference,gray,anchor,*,max_tests=1500):
    """Bounded whole-face translation registration independent of M2 anchors.

    Appearance consistency is NOT a biometric identity guarantee. Distinct global
    peaks reject ambiguity, including duplicate faces. Pose/scale mismatch abstains.
    """
    valid = np.isfinite(anchor).all(-1)
    if valid.sum() < 20:
        return None
    h,w = gray.shape
    low = np.floor(anchor[valid].min(0)-10).astype(int)
    high = np.ceil(anchor[valid].max(0)+10).astype(int)
    x0,y0 = np.maximum(low,[0,0]); x1,y1 = np.minimum(high,[w-1,h-1])
    yy,xx = np.mgrid[y0:y1:4,x0:x1:4]
    template = reference[yy,xx]
    if template.size < 100 or template.std() < .02:
        return None
    scores=[]
    for dy in range(-y0,h-y1,4):
        for dx in range(-x0,w-x1,4):
            if len(scores)>=max_tests:
                break
            value = zncc(template,gray[yy+dy,xx+dx])
            if value is not None:
                scores.append((value,dx,dy))
    if not scores:
        return None
    best = max(scores)
    for dy in range(best[2]-3,best[2]+4):
        for dx in range(best[1]-3,best[1]+4):
            if xx.min()+dx<0 or yy.min()+dy<0 or xx.max()+dx>=w or yy.max()+dy>=h:
                continue
            value=zncc(template,gray[yy+dy,xx+dx])
            if value is not None:
                scores.append((value,dx,dy))
    best=max(scores)
    distinct=[s[0] for s in scores if np.hypot(s[1]-best[1],s[2]-best[2]) >= 12]
    margin=best[0]-max(distinct) if distinct else 0.
    if best[0]<.88 or margin<.04:
        return None
    return {"offset":np.array(best[1:]),"ncc":best[0],"margin":margin,
            "independent_of_m2":True,"identity_claim":"reference-appearance-only"}


def evidence_passes(e,xy,identity,frame,reference_frame,config):
    return bool(e and tuple(e["identity"])==tuple(identity) and e["frame"]==frame and
                e["reference_frame"]==reference_frame and np.array_equal(e["xy"],xy) and
                np.isfinite([e["ncc"],e["margin"],e["texture"]]).all() and
                e["ncc"]>=config["min_ncc"] and e["margin"]>=config["min_margin"] and
                e["texture"]>=config["min_texture"] and e["reciprocal_error"] is not None and
                e["reciprocal_error"]<=config["reciprocal_px"])
