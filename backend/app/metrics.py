"""Provisional NME and net-change diagnostics. Actual correction log remains pending."""
from math import hypot,isfinite
from .contracts import Obj,Point
from .importers import identity

def active(p):
    return p.visibility!="outside" and p.x is not None and p.y is not None and isfinite(p.x) and isfinite(p.y)

def distance(a,b):
    return hypot(a.x-b.x,a.y-b.y)

def match(a,b):
    if identity(a)!=identity(b) or (a.image_id,a.width,a.height)!=(b.image_id,b.width,b.height):
        raise ValueError("Frame/face/image identity or dimensions mismatch")
    if len(a.points)!=50 or len(b.points)!=50:raise ValueError("Expected 50 ordered points")

def nme(prediction:Obj,gold:Obj):
    match(prediction,gold)
    scale=gold.normalizer_px
    if scale is None or not isfinite(scale) or scale<=0:raise ValueError("Gold normalizer required; protocol pending approval")
    expected=[i for i,p in enumerate(gold.points) if active(p) and p.visibility in ("visible","occluded")]
    matched=[i for i in expected if active(prediction.points[i])]
    values=[distance(prediction.points[i],gold.points[i])/scale for i in matched]
    if not all(isfinite(v) for v in values):raise ValueError("Non-finite error")
    return {"nme":sum(values)/len(values) if values else None,"gold_points":len(expected),
            "matched_points":len(matched),"coverage":len(matched)/len(expected) if expected else None,
            "complete":bool(expected) and len(matched)==len(expected),"missing_points":[i for i in expected if i not in matched]}

def correction_proxy(before:Obj,after:Obj,tolerance_px:float):
    match(before,after)
    if not isfinite(tolerance_px) or tolerance_px<0:raise ValueError("Invalid tolerance")
    moved=removed=added=visibility_changed=changed=0
    for b,a in zip(before.points,after.points):
        m=active(b) and active(a) and distance(b,a)>tolerance_px
        r=active(b) and not active(a)
        d=not active(b) and active(a)
        v=b.visibility!=a.visibility
        moved+=m;removed+=r;added+=d;visibility_changed+=v;changed+=bool(m or r or d or v)
    return {"net_changed_points":changed,"moved_points":moved,"removed_points":removed,"added_points":added,
            "visibility_changed_points":visibility_changed,"tolerance_px":tolerance_px}
