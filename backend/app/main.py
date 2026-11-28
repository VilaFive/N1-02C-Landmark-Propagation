from fastapi import FastAPI,HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel,Field
from typing import Literal
from .contracts import Obj
from .metrics import nme
from .importers import parse_annotations
app=FastAPI(title="VilaFive N1-02C Landmark Propagation",version="0.6.0")
app.add_middleware(CORSMiddleware,allow_origins=["http://localhost:5173","http://127.0.0.1:5173"],allow_methods=["GET","POST"],allow_headers=["Content-Type"])
class ImportRequest(BaseModel):
    format:Literal["normalized"]
    text:str=Field(max_length=20_000_000)
class NMERequest(BaseModel):
    prediction:Obj
    gold:Obj
@app.get("/api/health")
def health():return {"status":"ok","project":"N1-02C","tracking":"unavailable"}
@app.post("/api/import")
def import_data(req:ImportRequest):
    try:return {"objects":parse_annotations(req.format,req.text)}
    except (ValueError,KeyError,TypeError,AttributeError,IndexError,OverflowError) as e:raise HTTPException(422,str(e)) from e
@app.post("/api/nme")
def evaluate(req:NMERequest):
    try:return nme(req.prediction,req.gold)
    except ValueError as e:raise HTTPException(422,str(e)) from e
