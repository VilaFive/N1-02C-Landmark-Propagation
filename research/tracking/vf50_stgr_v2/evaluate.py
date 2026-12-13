"""Exactly one new holdout opening after checksum/source/config freeze."""
import json
from pathlib import Path

from ..vf50_stgr.common import digest, write_json, canonical_hash
from .session import PROTOCOL
from .experiments import collect, source_hashes
from .dataset import generate
from .model import Predictor
from .comparators import compare_v1


def evaluate(root):
    root=Path(root); frozen=json.loads((root/"freeze.json").read_text())
    checkpoint=root/frozen["checkpoint"]
    if frozen["protocol_hash"]!=canonical_hash(PROTOCOL) or frozen["source_hashes"]!=source_hashes() or digest(checkpoint)!=frozen["checkpoint_sha256"]:
        raise ValueError("Frozen source/config/weights mismatch")
    write_json(root/"locked-opened.json",{"freeze_sha256":digest(root/"freeze.json"),"independent":False,
        "policy":"single attempt, including failure; no retuning"})
    generate(root,"locked")
    geometry=collect(root,"locked",allow_locked=True)
    predictor=Predictor(checkpoint)
    full=collect(root,"locked",allow_locked=True,model=predictor,threshold=frozen["threshold"],suffix="validated")
    legacy=compare_v1(root,"locked",allow_locked=True)
    s=full["summary"]
    passed=(s["recovery_precision"] or 0)>=1 and (s["recovery_recall"] or 0)>=.85 and s["wrong_location"]+s["false_accept"]==0
    report={"geometry":geometry["summary"],"validation":full["summary"],"v1":{k:v["summary"] for k,v in legacy.items() if isinstance(v,dict) and "summary" in v},
        "status":"RESEARCH_TARGET_MET" if passed else "NO_GO","production_approved":False,
        "independently_verified":False,"holdout_openings":1,"freeze_sha256":digest(root/"freeze.json")}
    write_json(root/"locked-result.json",report)
    return report
