"""Generate local-only demo from real inference artifacts, never checked into Git."""
import json
from pathlib import Path
import shutil
import numpy as np

from ..vf50_stgr.common import ROOT, digest, canonical_hash, write_json
from .dataset import load, HERE
from .session import PROTOCOL


def _list(x):
    if isinstance(x,np.ndarray): return _list(x.tolist())
    if isinstance(x,list):
        if len(x)==2 and all(isinstance(v,(float,int)) for v in x) and not np.isfinite(x).all():
            return None
        return [_list(v) for v in x]
    return x


def prepare(root):
    root=Path(root); output=root/"demo"; output.mkdir(exist_ok=False)
    for file in (HERE/"demo").iterdir(): shutil.copy2(file,output/file.name)
    shutil.copytree(HERE/"runtime",output/"runtime")
    shutil.copytree(ROOT/"dist/packages/qc-core",output/"core")
    shutil.copy2(root/"model.json",output/"model.json")
    manifest={"config":PROTOCOL,"config_hash":canonical_hash(PROTOCOL),"model_sha256":digest(output/"model.json"),
        "threshold":json.loads((root/"freeze.json").read_text())["threshold"],"sequences":[]}
    for info,data,_ in load(root,"dev"):
        folder=output/info["id"]; folder.mkdir()
        shutil.copy2(root/info["id"]/"frames.rgba",folder/"frames.rgba")
        record={"gt":_list(data["gt"]),"eligible":data["eligible"].tolist()}
        for name in ("geometry_v2","stgr_v1"):
            with np.load(root/"dev-full"/(info["id"]+"-"+name+".npz")) as arr: record[name]=_list(arr["prediction"])
        with np.load(root/"dev-full"/(info["id"]+".npz")) as arr: record["full_v2"]=_list(arr["prediction"])
        write_json(folder/"record.json",record)
        manifest["sequences"].append({**{k:info[k] for k in ("id","frames","width","height","seed_hash")},
            "pixels":info["id"]+"/frames.rgba","record":info["id"]+"/record.json"})
    write_json(output/"manifest.json",manifest)
    return output
