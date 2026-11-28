"""Paired frame/face diagnostics, not measured pilot or actual correction events."""
import argparse,json
from pathlib import Path
from statistics import mean
from math import isfinite
from .metrics import nme,correction_proxy
from .importers import parse_annotations,identity

def index(objects):
    out={}
    for o in objects:
        key=identity(o)
        if key in out:raise ValueError(f"Duplicate identity: {key}")
        out[key]=o
    return out

def evaluate_dataset(before,after,gold,tolerance_px):
    if not isfinite(tolerance_px) or tolerance_px<0:raise ValueError("Invalid tolerance")
    b,a,g=map(index,(before,after,gold))
    if not g:raise ValueError("Gold dataset is empty")
    if (b.keys()|a.keys())-g.keys():raise ValueError("Predictions without matching gold")
    rows=[]
    for key,ref in sorted(g.items()):
        row={"sequence_id":ref.sequence_id,"frame_index":ref.frame_index,"object_id":ref.object_id}
        for name,source in (("before",b),("after",a)):
            if key not in source:row[name]={"status":"missing_object","nme":None,"coverage":0,"complete":False}
            else:
                try:row[name]={"status":"ok",**nme(source[key],ref)}
                except ValueError as e:row[name]={"status":"invalid","error":str(e),"nme":None,"coverage":None,"complete":False}
        row["correction_proxy"]=None
        if key in b and key in a:
            try:row["correction_proxy"]=correction_proxy(b[key],a[key],tolerance_px)
            except ValueError:pass
        rows.append(row)
    paired=[r for r in rows if all(r[m]["complete"] and r[m]["nme"] is not None for m in ("before","after"))]
    frame_groups={}
    for r in rows:frame_groups.setdefault((r["sequence_id"],r["frame_index"]),[]).append(r)
    complete_frames=[rs for rs in frame_groups.values() if all(r["correction_proxy"] is not None for r in rs)]
    net_counts=[sum(r["correction_proxy"]["net_changed_points"] for r in rs) for rs in complete_frames]
    summary={"gold_frame_faces":len(rows),"complete_pairs":len(paired),"excluded_pairs":len(rows)-len(paired),
             "before_nme":mean(r["before"]["nme"] for r in paired) if paired else None,
             "after_nme":mean(r["after"]["nme"] for r in paired) if paired else None,
             "gold_frames":len(frame_groups),"proxy_complete_frames":len(complete_frames),
             "proxy_excluded_frames":len(frame_groups)-len(complete_frames),
             "net_changed_points_per_frame":mean(net_counts) if net_counts else None,
             "actual_points_corrected_per_frame":None,"actual_time_per_sequence":None,"tolerance_px":tolerance_px}
    return {"schema_version":3,"note":"NME paired complete frame-faces; net changes are diagnostic only, not reviewed corrections or time.","summary":summary,"objects":rows}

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
