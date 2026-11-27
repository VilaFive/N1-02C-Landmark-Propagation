"""Offline benchmark; gold never enters review UI. Run: python -m app.benchmark."""
import argparse
import json
from pathlib import Path
from statistics import mean
from .qc import Obj, nme
from .importers import parse_annotations

def index(objects):
    out = {}
    for o in objects:
        key = (o.schema, o.image_id, o.object_id)
        if key in out:
            raise ValueError(f"Duplicate object: {key}")
        out[key] = o
    return out

def evaluate_dataset(before: list[Obj], after: list[Obj], gold: list[Obj]):
    b,a,g = map(index,(before,after,gold))
    if not g:
        raise ValueError("Gold dataset is empty")
    unexpected = sorted((b.keys() | a.keys()) - g.keys())
    if unexpected:
        raise ValueError(f"Predictions without matching gold: {unexpected[:5]}")
    rows=[]
    for key,ref in sorted(g.items()):
        row={"schema":key[0],"image_id":key[1],"object_id":key[2]}
        for name,source in (("before",b),("after",a)):
            if key not in source:
                row[name]={"status":"missing_object","nme":None,"coverage":0,"complete":False}
                continue
            try:
                row[name]={"status":"ok",**nme(source[key],ref)}
            except ValueError as e:
                row[name]={"status":"invalid","error":str(e),"nme":None,"coverage":None,"complete":False}
        rows.append(row)
    summary={}
    for schema in sorted({r["schema"] for r in rows}):
        subset=[r for r in rows if r["schema"]==schema]
        paired=[r for r in subset if all(r[m]["complete"] and r[m]["nme"] is not None for m in ("before","after"))]
        bm=mean(r["before"]["nme"] for r in paired) if paired else None
        am=mean(r["after"]["nme"] for r in paired) if paired else None
        summary[schema]={"gold_objects":len(subset),"complete_pairs":len(paired),
           "excluded_pairs":len(subset)-len(paired),"before_nme":bm,"after_nme":am,
           "delta_nme":am-bm if paired else None,
           "before_incomplete":sum(not r["before"]["complete"] for r in subset),
           "after_incomplete":sum(not r["after"]["complete"] for r in subset)}
    return {"schema_version":1,"note":"Paired complete objects only; excluded cases explicitly reported. Do not interpret before/after as causal without control group.","summary":summary,"objects":rows}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    for arg in ("before","after","gold","output"):
        p.add_argument("--"+arg,required=True,type=Path)
    args=p.parse_args()
    def load(path):
        return parse_annotations("normalized",path.read_text(encoding="utf-8-sig"))
    result=evaluate_dataset(load(args.before),load(args.after),load(args.gold))
    args.output.parent.mkdir(parents=True,exist_ok=True)
    with args.output.open("x",encoding="utf-8") as f:
        json.dump(result,f,ensure_ascii=False,indent=2,allow_nan=False)
    print(json.dumps(result["summary"],indent=2))

if __name__=="__main__":
    main()
