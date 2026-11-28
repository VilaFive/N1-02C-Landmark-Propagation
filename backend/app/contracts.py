"""Provisional VF-50 normalized local annotation format."""
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

class Point(BaseModel):
    model_config=ConfigDict(extra="forbid",allow_inf_nan=False)
    x: float | None
    y: float | None
    visibility: Literal["visible","occluded","outside","unknown"]="unknown"
    @model_validator(mode="after")
    def paired(self):
        if (self.x is None)!=(self.y is None):
            raise ValueError("Both coordinates or neither")
        if self.visibility=="outside" and self.x is not None:
            raise ValueError("Outside has no coordinates")
        if self.visibility=="visible" and self.x is None:
            raise ValueError("Visible requires coordinates")
        return self

class Obj(BaseModel):
    model_config=ConfigDict(extra="forbid",allow_inf_nan=False)
    schema: Literal["vf50"]
    sequence_id: str=Field(min_length=1)
    frame_index: int=Field(ge=0)
    image_id: str=Field(min_length=1)
    object_id: str=Field(min_length=1)
    width: int=Field(gt=0)
    height: int=Field(gt=0)
    points: list[Point]=Field(min_length=50,max_length=50)
    normalizer_px: float | None=Field(default=None,gt=0)
