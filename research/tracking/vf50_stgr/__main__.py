"""Local command line entrypoint; no downloads or account/network access."""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

os.environ.setdefault("CUBLAS_WORKSPACE_CONFIG", ":4096:8")


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    commands=parser.add_subparsers(dest="command",required=True)
    gen=commands.add_parser("generate")
    gen.add_argument("output");gen.add_argument("--frames",type=int,default=24)
    gen.add_argument("--counts",default="20,10,10,10");gen.add_argument("--seed",type=int,default=461213)
    train=commands.add_parser("train")
    train.add_argument("manifest");train.add_argument("output")
    train.add_argument("--candidates",default="D1,D2,D3,D4,D5,D6,D7,D8,D9,D10")
    train.add_argument("--epochs",type=int,default=16);train.add_argument("--seconds",type=int,default=90)
    train.add_argument("--device",default="cpu")
    final=commands.add_parser("finalize")
    final.add_argument("experiments")
    trial=commands.add_parser("trial")
    trial.add_argument("manifest");trial.add_argument("output");trial.add_argument("--candidate",default="D10")
    trial.add_argument("--epochs",type=int,default=16);trial.add_argument("--seconds",type=int,default=90)
    trial.add_argument("--window",type=int,choices=(4,8,16,32),default=8)
    trial.add_argument("--seed",type=int,default=17);trial.add_argument("--device",default="cpu")
    trial.add_argument("--ablation",default="full");trial.add_argument("--resume")
    cal=commands.add_parser("calibrate")
    cal.add_argument("manifest");cal.add_argument("experiments");cal.add_argument("output")
    fr=commands.add_parser("freeze")
    fr.add_argument("manifest");fr.add_argument("experiments");fr.add_argument("calibration");fr.add_argument("output")
    ev=commands.add_parser("evaluate")
    ev.add_argument("manifest");ev.add_argument("frozen");ev.add_argument("output")
    inf=commands.add_parser("infer")
    inf.add_argument("manifest");inf.add_argument("checkpoint");inf.add_argument("output")
    inf.add_argument("--split",choices=("train","dev","calibration"),default="dev")
    ex=commands.add_parser("export")
    ex.add_argument("checkpoint");ex.add_argument("output")
    ab=commands.add_parser("ablate")
    ab.add_argument("manifest");ab.add_argument("experiments");ab.add_argument("output")
    ab.add_argument("--device",default="cpu");ab.add_argument("--seconds",type=int,default=60)
    rep=commands.add_parser("report")
    rep.add_argument("manifest");rep.add_argument("experiments");rep.add_argument("calibration");rep.add_argument("evaluation");rep.add_argument("output")
    demo=commands.add_parser("demo")
    demo.add_argument("manifest");demo.add_argument("checkpoint");demo.add_argument("output")
    demo.add_argument("--calibration")
    args=parser.parse_args()
    if args.command=="generate":
        from .dataset import generate
        counts=tuple(map(int,args.counts.split(",")))
        if len(counts)!=4 or min(counts)<1 or not 4<=args.frames<=120:
            parser.error("Four positive split counts and 4..120 frames required")
        print(generate(args.output,counts,args.frames,args.seed))
    elif args.command in ("train","trial","calibrate","freeze","evaluate","infer","ablate","finalize"):
        from . import engine
        if args.command=="train":
            result=engine.train_candidates(args.manifest,args.output,args.candidates.split(","),args.epochs,args.seconds,args.device)
            print(json.dumps({"selected":result["selected"]}))
        elif args.command=="finalize":
            result=engine.finalize_selection(args.experiments)
            print(json.dumps({"selected":result["selected"],"excluded":result["excluded_head_removal_ablations"]}))
        elif args.command=="trial":
            result=engine.train_trial(args.manifest,args.output,candidate=args.candidate,epochs=args.epochs,seconds=args.seconds,
                window=args.window,seed=args.seed,device=args.device,ablation=args.ablation,resume=args.resume)
            print(json.dumps({k:result[k] for k in ("status","parameters","trained_epochs","seconds")}))
        elif args.command=="calibrate":
            result=engine.calibrate(args.manifest,args.experiments,args.output)
            print(json.dumps({"selected":result["selected"],"feasible":result["calibration_risk_feasible"]}))
        elif args.command=="freeze":
            print(json.dumps(engine.freeze(args.manifest,args.experiments,args.calibration,args.output)))
        elif args.command=="evaluate":
            result=engine.locked_evaluate(args.manifest,args.frozen,args.output)
            print(json.dumps({"status":result["status"],"summary":result["summary"]}))
        elif args.command=="infer":
            from .common import write_json
            from .dataset import load_split
            model,state=engine.load_model(args.checkpoint)
            result,_=engine.evaluate_rows(model,load_split(args.manifest,args.split),state["metadata"]["window"],details=True)
            write_json(args.output,result)
            print(json.dumps(result["summary"]))
        else:
            from .experiments import ablation_study
            print(json.dumps(ablation_study(args.manifest,args.experiments,args.output,args.device,args.seconds)["summary"]))
    elif args.command=="export":
        from .export import export_model
        print(json.dumps(export_model(args.checkpoint,args.output)))
    elif args.command=="report":
        from .reports import make_reports
        print(make_reports(args.manifest,args.experiments,args.calibration,args.evaluation,args.output))
    elif args.command=="demo":
        from .export import make_demo
        print(make_demo(args.manifest,args.checkpoint,args.output,args.calibration))


if __name__=="__main__":
    main()
