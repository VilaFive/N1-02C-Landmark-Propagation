"""One bounded development round: controlled removals, windows, budgets and seeds."""
from dataclasses import replace
import json
from pathlib import Path

from .common import digest, write_json
from .dataset import load_split
from .engine import train_trial, load_model, evaluate_rows
from .models import CANDIDATES


def ablation_study(manifest,experiments,output,device="cpu",seconds=60):
    experiments,output=Path(experiments),Path(output)
    output.mkdir(parents=True,exist_ok=False)
    control=CANDIDATES["D10"]
    trials=[("control12",control,"full",8,17)]
    trials.extend((name,control,name,8,17) for name in ("no_image","no_motion","no_geometry_loss","no_temporal_loss",
            "no_uncertainty","no_rejection","no_visibility_loss"))
    trials.extend([("no_spatial",replace(control,spatial="none"),"full",8,17),
                   ("no_temporal",replace(control,temporal="none"),"full",8,17)])
    trials.extend((f"window{w}",control,"full",w,17) for w in (4,16,32))
    trials.extend([("small",replace(control,hidden=32,budget=50000),"full",8,17),
                   ("extended",replace(control,hidden=64,budget=250000),"full",8,17),
                   ("seed29",control,"full",8,29),("seed43",control,"full",8,43)])
    write_json(output/"budget.json",{"round":2,"trials":len(trials),"epochs_each":12,"seconds_each":seconds,
        "max_train_seconds":len(trials)*seconds,"split":"train/dev only","control":"D10 seed17/window8 from round1",
        "selection":"same dev utility as round1; ablation checkpoints can replace control only before calibration/freeze"})
    rows=load_split(manifest,"dev");results=[]
    for name,config,ablation,window,seed in trials:
        folder=output/name
        training=train_trial(manifest,folder,config=config,candidate="D10",ablation=ablation,window=window,
                             seed=seed,epochs=12,seconds=seconds,device=device)
        model,_=load_model(folder/"best.pt",device)
        report,_=evaluate_rows(model,rows,window,ablation=ablation,device=device)
        summary=report["summary"];utility=summary["tp"]-4*(summary["wrong_location"]+summary["false_accept"])
        result={"name":name,"candidate":f"R2-{name}","parameters":training["parameters"],"epochs":training["trained_epochs"],
                "training_seconds":training["seconds"],"dev":report,"utility":utility,
                "checkpoint":str((folder/"best.pt").relative_to(experiments)).replace("\\","/"),
                "checkpoint_sha256":digest(folder/"best.pt")}
        results.append(result);write_json(folder/"dev.json",report)
        print(f"ABLATION {name}: tp={summary['tp']} wl={summary['wrong_location']} fa={summary['false_accept']} utility={utility}",flush=True)
    control_checkpoint=experiments/"D10/best.pt"
    control_model,state=load_model(control_checkpoint,device)
    for name in ("no_geometry_base","no_residual"):
        report,_=evaluate_rows(control_model,rows,8,ablation=name,device=device)
        results.append({"name":name,"mode":"inference intervention, not retrained", "parameters":control_model.parameter_count,"dev":report})
    initial=json.loads((experiments/"selection.json").read_text())
    ranked=initial["results"]+[r for r in results if "utility" in r]
    chosen=max(ranked,key=lambda r:(r["utility"],-r["parameters"]))
    selection={"schema":"vf50-stgr-dev-selection-v1","manifest_sha256":digest(manifest),
               "results":ranked,"selected":chosen["candidate"],"checkpoint":chosen["checkpoint"],
               "checkpoint_sha256":chosen["checkpoint_sha256"],"parent_selection_sha256":digest(experiments/"selection.json"),
               "status":"ROUND2_DEV_SELECTED_NOT_PRODUCTION_APPROVED"}
    write_json(experiments/"selection-round2.json",selection)
    result={"summary":{"trials_trained":len(trials),"inference_interventions":2,"selected":chosen["candidate"]},
            "control":"D10/round1","results":results}
    write_json(output/"ablation.json",result)
    return result
