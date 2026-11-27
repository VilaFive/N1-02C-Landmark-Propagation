"""Deterministic CPU-only QC. Warnings require human review."""
from math import hypot, isfinite, sqrt
from typing import Literal
from pydantic import BaseModel, Field, ConfigDict, field_validator

class Point(BaseModel):
    model_config = ConfigDict(extra="forbid")
    x: float
    y: float
    v: int | None = None

class Obj(BaseModel):
    model_config = ConfigDict(extra="forbid")
    schema: Literal["wflw98", "coco17"]
    image_id: str
    object_id: str
    points: list[Point] = Field(max_length=256)
    width: int | None = Field(default=None, gt=0)
    height: int | None = Field(default=None, gt=0)
    bbox: tuple[float, float, float, float] | None = None
    occlusion: bool | None = None
    declared_count: int | None = None

COCO_NAMES = "nose left_eye right_eye left_ear right_ear left_shoulder right_shoulder left_elbow right_elbow left_wrist right_wrist left_hip right_hip left_knee right_knee left_ankle right_ankle".split()
POSE_PAIRS = [(5,7,6,8),(7,9,8,10),(11,13,12,14),(13,15,14,16)]
def finite(p):
    return isfinite(p.x) and isfinite(p.y)
def active(o, p):
    return finite(p) and (o.schema == "wflw98" or p.v in (1,2))
def distance(a,b):
    return hypot(a.x-b.x,a.y-b.y)
def check(o: Obj):
    issues = []
    def add(code, severity, ids, message):
        issues.append({"image_id":o.image_id,"object_id":o.object_id,"code":code,
                       "severity":severity,"points":ids,"message":message})
    expected = 98 if o.schema == "wflw98" else 17
    if len(o.points) != expected:
        add("POINT_COUNT","error",[],f"Expected {expected}, got {len(o.points)}")
    valid = {}
    for i,p in enumerate(o.points):
        if not finite(p):
            add("NONFINITE","error",[i],"Non-finite coordinate")
            continue
        if o.schema == "coco17":
            if p.v not in (0,1,2):
                add("VISIBILITY","error",[i],"COCO visibility must be 0, 1 or 2")
            if p.v == 0 and (p.x != 0 or p.y != 0):
                add("UNLABELED_COORD","error",[i],"v=0 requires x=y=0")
        elif p.v is not None:
            add("WFLW_VISIBILITY","warning",[i],"Native WFLW has no per-point visibility; check mapping")
        if not active(o,p):
            continue
        valid[i] = p
        if (o.width is not None and not 0 <= p.x < o.width) or (o.height is not None and not 0 <= p.y < o.height):
            add("OUTSIDE_IMAGE","warning",[i],"Labeled point outside image; review guideline")
    if o.schema=="coco17" and o.declared_count is not None:
        if o.declared_count != sum(p.v in (1,2) for p in o.points):
            add("DECLARED_COUNT","error",[],"num_keypoints differs from labeled point count")
    if o.schema=="wflw98" and o.occlusion:
        add("OCCLUSION_REVIEW","notice",[],"Face-level occlusion; inspect points manually (per-point flag unavailable)")
    # Exact coincidence is a warning: legitimate occlusion/projection can overlap.
    seen = {}
    for i,p in valid.items():
        key=(p.x,p.y)
        if key in seen:
            add("COINCIDENT","warning",[seen[key],i],"Identical coordinates; inspect possible duplicate")
        else:
            seen[key]=i
    if o.schema=="wflw98" and all(i in valid for i in (60,64,68,72,54)):
        a,b,c,d,n=[valid[i] for i in (60,64,68,72,54)]
        # Compare eye center ordering relative to approximate image-horizontal axis.
        # Only flag near-horizontal eye centers; cannot establish anatomical side.
        ax,ay=(a.x+b.x)/2,(a.y+b.y)/2
        bx,by=(c.x+d.x)/2,(c.y+d.y)/2
        if ax>bx and abs(ay-by)<0.5*abs(ax-bx):
            add("EYE_ORDER","warning",[60,64,68,72],"Eye groups reversed in near-horizontal image; check orientation")
        widths=sorted([distance(a,b),distance(c,d)])
        if widths[1]>0 and widths[0]/widths[1]<0.2:
            add("EYE_RATIO","warning",[60,64,68,72],"Eye width ratio below 0.2; check pose and landmarks")
    if o.schema=="coco17":
        for a,b,c,d in POSE_PAIRS:
            if all(i in valid and valid[i].v==2 for i in (a,b,c,d)):
                lengths=sorted([distance(valid[a],valid[b]),distance(valid[c],valid[d])])
                if lengths[1]>0 and lengths[0]/lengths[1]<0.2:
                    add("LIMB_RATIO","warning",[a,b,c,d],"Projected limb length ratio below 0.2; check foreshortening")
        # Suspected isolated swap: assigning paired endpoints to opposite parents
        # would greatly shorten the total projected distance. Crossing is valid.
        for a,b,c,d in POSE_PAIRS:
            if all(i in valid and valid[i].v==2 for i in (a,b,c,d)):
                direct=distance(valid[a],valid[b])+distance(valid[c],valid[d])
                swapped=distance(valid[a],valid[d])+distance(valid[c],valid[b])
                if direct>0 and swapped<0.35*direct:
                    add("POSSIBLE_SWAP","warning",[b,d],"Swapped endpoints shorten limbs; inspect crossed pose before correction")
    return issues

def nme(prediction: Obj, gold: Obj):
    if (prediction.schema,prediction.image_id,prediction.object_id)!=(gold.schema,gold.image_id,gold.object_id):
        raise ValueError("Prediction and gold identity/schema must match")
    count=98 if gold.schema=="wflw98" else 17
    if len(gold.points)!=count or len(prediction.points)!=count:
        raise ValueError("Both objects must have full ordered schema")
    if gold.schema=="wflw98":
        scale=distance(gold.points[60],gold.points[72])
    else:
        if not gold.bbox or min(gold.bbox[2:])<=0:
            raise ValueError("Gold bbox must have positive width and height")
        scale=sqrt(gold.bbox[2]*gold.bbox[3])
    if not isfinite(scale) or scale<=0:
        raise ValueError("Invalid gold normalization")
    expected=[i for i,p in enumerate(gold.points) if active(gold,p)]
    matched=[i for i in expected if active(prediction,prediction.points[i])]
    values=[distance(prediction.points[i],gold.points[i])/scale for i in matched]
    if not all(isfinite(v) for v in values):
        raise ValueError("Non-finite error")
    return {"nme":sum(values)/len(values) if values else None,
            "gold_points":len(expected),"matched_points":len(matched),
            "coverage":len(matched)/len(expected) if expected else None,
            "complete":bool(expected) and len(matched)==len(expected),
            "missing_points":[i for i in expected if i not in matched]}
