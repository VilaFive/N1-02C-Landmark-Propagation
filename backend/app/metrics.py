"""Offline WFLW review metrics. Not model inference."""
from math import hypot, isfinite
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

class Point(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    x: float | None
    y: float | None
    confidence: float | None = Field(default=None, ge=0, le=1)
    @model_validator(mode="after")
    def paired_coordinates(self):
        if (self.x is None) != (self.y is None):
            raise ValueError("Both coordinates or neither are required")
        return self

class Obj(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    schema: Literal["wflw98"]
    image_id: str
    object_id: str
    points: list[Point] = Field(min_length=98, max_length=98)
    width: int | None = Field(default=None, gt=0)
    height: int | None = Field(default=None, gt=0)
    bbox: tuple[float, float, float, float] | None = None
    occlusion: bool | None = None

def active(p):
    return p.x is not None and p.y is not None and isfinite(p.x) and isfinite(p.y)

def distance(a,b):
    return hypot(a.x-b.x,a.y-b.y)

def match(a,b):
    if (a.schema,a.image_id,a.object_id)!=(b.schema,b.image_id,b.object_id):
        raise ValueError("Identity/schema mismatch")
    if len(a.points)!=98 or len(b.points)!=98:
        raise ValueError("WFLW requires 98 ordered points; use null coordinates for missing")

def nme(prediction: Obj, gold: Obj):
    match(prediction,gold)
    if not active(gold.points[60]) or not active(gold.points[72]):
        raise ValueError("Missing gold eye normalizer")
    scale=distance(gold.points[60],gold.points[72])
    if not isfinite(scale) or scale<=0:
        raise ValueError("Invalid gold normalization")
    expected=[i for i,p in enumerate(gold.points) if active(p)]
    matched=[i for i in expected if active(prediction.points[i])]
    values=[distance(prediction.points[i],gold.points[i])/scale for i in matched]
    if not all(isfinite(v) for v in values):
        raise ValueError("Non-finite error")
    return {"nme":sum(values)/len(values) if values else None,"gold_points":len(expected),
            "matched_points":len(matched),"coverage":len(matched)/len(expected) if expected else None,
            "complete":bool(expected) and len(matched)==len(expected),
            "missing_points":[i for i in expected if i not in matched]}

def correction_proxy(before: Obj, after: Obj, tolerance_px: float):
    """Net coordinate-change proxy, NOT evidence of completed human review."""
    match(before,after)
    if not isfinite(tolerance_px) or tolerance_px<0:
        raise ValueError("Invalid correction tolerance")
    proposed=[i for i,p in enumerate(before.points) if active(p)]
    moved=[i for i in proposed if active(after.points[i]) and distance(before.points[i],after.points[i])>tolerance_px]
    removed=[i for i in proposed if not active(after.points[i])]
    added=[i for i in range(98) if not active(before.points[i]) and active(after.points[i])]
    changed=len(moved)+len(removed)
    return {"proposed_points":len(proposed),"net_changed_points":changed,"moved_points":len(moved),
            "removed_points":len(removed),"added_points":len(added),
            "net_change_rate":changed/len(proposed) if proposed else None,"tolerance_px":tolerance_px}
