"""Aggregate reporting only; never exports pixels, targets, weights or trajectories."""
import csv
import json
from pathlib import Path

import numpy as np

from ..vf50_stgr.common import GROUP_NAMES, GROUPS, write_json, digest
from ..vf50_stgr.metrics import aggregate_scores
from .model import load_table,Predictor
from .experiments import baselines,replay


def build(root,output):
    root=Path(root); output=Path(output); output.mkdir(exist_ok=False)
    def read(name): return json.loads((root/name).read_text())
    frozen=read("freeze.json"); selection=read("training/selection.json")
    dev=read("dev-full/report.json"); table=load_table(root/"dev-full/candidates.npz")
    predictor=Predictor(root/frozen["checkpoint"]); scores,_,_=predictor.scores(table)
    methods={"G1_global":["G1"],"G2_affine":["G2"],"G1_G2":["G1","G2"],
        "global_local":["G1","G2","G3","G4"],"nonrigid":["G1","G2","G3","G4","G5"],
        "without_temporal":["G1","G2","G3","G4","G5","GLOBAL"],"without_global_reacquisition":["G1","G2","G3","G4","G5","TEMPORAL"],
        "geometry_all":None,"learned_validation":None}
    ablations={}
    for name,enabled in methods.items():
        report,_=replay(root,"dev",table,methods=enabled,scores=scores if name=="learned_validation" else None,
                        threshold=frozen["threshold"] if name=="learned_validation" else 0.)
        ablations[name]=report["summary"]
    locked=read("locked-result.json") if (root/"locked-result.json").exists() else {"status":"NOT_MEASURED"}
    validated=read("locked-validated/report.json") if (root/"locked-validated/report.json").exists() else None
    browser=read("browser-status.json") if (root/"browser-status.json").exists() else {"status":"NOT_MEASURED"}
    node=read("node-pipeline-120.json") if (root/"node-pipeline-120.json").exists() else {"status":"NOT_MEASURED"}
    summary={"status":"NO_GO","scope":"INTERNAL_SYNTHETIC_RESEARCH_ONLY","protocol_sha256":digest(root/"registration.json"),
        "freeze_sha256":digest(root/"freeze.json"),"dev_geometry":dev["summary"],"dev_baselines":baselines(root,"dev"),
        "frozen_v1_new_dev":read("dev-v1.json"),"conditional_ablation":ablations,
        "conditional_ablation_limit":"shared full-cascade causal references/temporal trace; not independently rerun end-to-end ablations",
        "locked":locked,"model_parameters":selection["selected"]["parameters"],"localization":selection["selected"]["localization"],
        "residual_enabled":False,"calibration_risk_feasible":frozen["calibration_risk_feasible"],"threshold":frozen["threshold"],
        "failure_atlas":dev["failure_atlas"],"accepted_methods":dev["accepted_methods"],"browser":browser,"node":node,
        "pilot":{"status":"NOT_MEASURED","manual_operation_reduction":None,"human_active_time_reduction":None,"end_to_end_time_reduction":None},
        "independently_verified":False,"production_approved":False,"integration_ready":False}
    if validated:
        summary["locked_detail"]={k:validated[k] for k in ("summary","sequence_bootstrap","latency_recovery_ms","peak_reference_bytes")}
        summary["locked_groups"]={name:aggregate_scores([r["groups"][name] for r in validated["per_sequence"]]) for name in GROUP_NAMES}
        summary["locked_id7"]=aggregate_scores([r["per_id"]["7"] for r in validated["per_sequence"]])
        summary["episodes"]=[{"sequence":r["sequence"],**{k:v for k,v in r["episodes"].items() if k!="episodes"}} for r in validated["per_sequence"]]
    write_json(output/"summary.json",summary)
    with open(output/"conditional-ablation.csv","x",newline="",encoding="utf-8") as f:
        writer=csv.DictWriter(f,fieldnames=["method",*next(iter(ablations.values())).keys()]); writer.writeheader()
        for name,row in ablations.items(): writer.writerow({"method":name,**row})
    return summary
