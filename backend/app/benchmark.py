"""Offline WFLW paired NME and net change proxy, not a completed pilot."""
import argparse,json
from pathlib import Path
from statistics import mean
from .metrics import Obj,nme,correction_proxy
from .importers import parse_annotations

def index(objects):
    out={}
    for o in objects:
        key=(o.schema,o.image_id,o.object_id)
        if key in out: raise ValueError(f"Duplicate object: {key}")
        out[key]=o
    return out

def evaluate_dataset(before:list[Obj],after:list[Obj],gold:list[Obj],tolerance_px:float):
    from math import isfinite
    if not isfinite(tolerance_px) or tolerance_px<0: raise ValueError("Invalid tolerance")
    b,a,g=map(index,(before,after,gold))
    if not g: raise ValueError("Gold dataset is empty")
    if (b.keys()|a.keys())-g.keys(): raise ValueError("Predictions without matching gold")
    rows=[]
    for key,ref in sorted(g.items()):
        row={"schema":key[0],"image_id":key[1],"object_id":key[2]}
        for name,source in (("before",b),("after",a)):
            if key not in source:
                row[name]={"status":"missing_object","nme":None,"coverage":0,"complete":False}
            else:
                try: row[name]={"status":"ok",**nme(source[key],ref)}
                except ValueError as e: row[name]={"status":"invalid","error":str(e),"nme":None,"coverage":None,"complete":False}
        row["correction_proxy"]=correction_proxy(b[key],a[key],tolerance_px) if key in b and key in a else None
        rows.append(row)
    paired=[r for r in rows if all(r[m]["complete"] and r[m]["nme"] is not None for m in ("before","after"))]
    bm=mean(r["before"]["nme"] for r in paired) if paired else None
    am=mean(r["after"]["nme"] for r in paired) if paired else None
    changes=[r["correction_proxy"] for r in rows if r["correction_proxy"] is not None]
    proposed=sum(c["proposed_points"] for c in changes)
    changed=sum(c["net_changed_points"] for c in changes)
    summary={"gold_objects":len(rows),"complete_pairs":len(paired),"excluded_pairs":len(rows)-len(paired),
        "before_nme":bm,"after_nme":am,"delta_nme":am-bm if paired else None,
        "before_incomplete":sum(not r["before"]["complete"] for r in rows),
        "after_incomplete":sum(not r["after"]["complete"] for r in rows),
        "proxy_pairs":len(changes),"proxy_excluded_objects":len(rows)-len(changes),
        "proposed_points_in_proxy_pairs":proposed,"net_changed_points":changed,
        "net_change_rate":changed/proposed if proposed else None,"tolerance_px":tolerance_px}
    return {"schema_version":2,"note":"Paired complete NME; net coordinate change is a proxy, not reviewed point correction rate. Exclusions explicit; no causal claim.","summary":{"wflw98":summary},"objects":rows}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    for arg in ("before","after","gold","output"):p.add_argument("--"+arg,required=True,type=Path)
    p.add_argument("--tolerance-px",required=True,type=float)
    args=p.parse_args()
    def load(path):return parse_annotations("normalized",path.read_text(encoding="utf-8-sig"))
    result=evaluate_dataset(load(args.before),load(args.after),load(args.gold),args.tolerance_px)
    args.output.parent.mkdir(parents=True,exist_ok=True)
    with args.output.open("x",encoding="utf-8") as file:json.dump(result,file,ensure_ascii=False,indent=2,allow_nan=False)
    print(json.dumps(result["summary"],indent=2))
if __name__=="__main__":main()
