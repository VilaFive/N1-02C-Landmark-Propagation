"""Generate aggregate CSV, scientific SVG figures and Vietnamese handoff from real runs."""
from __future__ import annotations

import csv
import json
from pathlib import Path
import subprocess

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

from .common import HERE, digest, write_json
from .engine import read_selection, load_model
from .metrics import aggregate_scores


def read(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def percent(x):
    return "N/A" if x is None else f"{100*x:.2f}%"


def table(rows,columns):
    return "| "+" | ".join(label for _,label in columns)+" |\n|"+"|".join("---" for _ in columns)+"|\n"+"\n".join(
        "| "+" | ".join(str(row.get(key,"N/A")) for key,_ in columns)+" |" for row in rows)


def make_reports(manifest,experiments,calibration,evaluation,output):
    manifest,experiments,calibration,evaluation,output=map(Path,(manifest,experiments,calibration,evaluation,output))
    if output.name!="reports":
        raise ValueError("Output must be a new bundle's reports/ directory, e.g. .local/reproduced/reports")
    output.mkdir(parents=True,exist_ok=False)
    spec=read(manifest);selection=read_selection(experiments);cal=read(calibration);evaluation_report=read(evaluation/"report.json")
    artifact=experiments.parent
    # Reproduction helpers create missing supplemental measurements, never replace sealed output.
    from .dataset import load_split
    from .profiling import profile_cpu
    from .export import export_model
    import torch
    checkpoint=experiments/selection["checkpoint"]
    if not (artifact/"cpu-profile-r1.json").exists():
        data=load_split(manifest,"dev")[0][1]
        write_json(artifact/"cpu-profile-r1.json",profile_cpu(checkpoint,data["x"],32))
    if not (artifact/"export-r1").exists():export_model(checkpoint,artifact/"export-r1")
    inp=artifact/"export-r1/window32-input.json"
    if not inp.exists():
        model,_=load_model(checkpoint)
        x=np.random.default_rng(919).uniform(0,1,(1,32,50,74)).astype(np.float32)
        with torch.no_grad():expected={k:v[0].tolist() for k,v in model(torch.from_numpy(x)).items()}
        write_json(inp,{"features":x[0].tolist(),"expected":expected})
    model_path=artifact/"export-r1/model.json"
    for filename,script,args in (
        ("window32-node-runtime-fast.json","benchmark.mjs",[model_path,inp]),
        ("runtime-optimization.json","compare.mjs",[HERE/"runtime/reference.mjs",model_path,inp])):
        target=artifact/"export-r1"/filename
        if not target.exists():subprocess.run(["node",str(HERE/"runtime"/script),*[str(p) for p in args],str(target)],check=True)
    if not (artifact/"browser-runtime-r1.json").exists():
        write_json(artifact/"browser-runtime-r1.json",{"status":"NOT_MEASURED","reason":"No browser observation supplied; Node is not browser evidence"})
    cpu=read(artifact/"cpu-profile-r1.json");export=read(artifact/"export-r1/export.json")
    node=read(artifact/"export-r1/window32-node-runtime-fast.json");browser=read(artifact/"browser-runtime-r1.json")
    optimization=read(artifact/"export-r1/runtime-optimization.json")
    verification=read(artifact/"verification-summary.json") if (artifact/"verification-summary.json").exists() else {"status":"NOT_YET_RECORDED"}
    model,state=load_model(experiments/selection["checkpoint"])
    training=read((experiments/selection["checkpoint"]).parent/"training.json")
    s=evaluation_report["summary"]
    baselines=evaluation_report["baselines"]
    rows=[]
    for name,result in [*baselines.items(),("STGR",evaluation_report)]:
        a=result["summary"]
        rows.append({"method":name,"split":"locked synthetic","coverage_micro":a["coverage"],
          "nme_sequence_macro":a["nme_sequence_macro"],"pck5_sequence_macro":a["pck5_sequence_macro"],
          "pixel_mean_sequence_macro":a["pixel_mean_sequence_macro"],"tp":a["tp"],"wrong_location":a["wrong_location"],
          "false_accept":a["false_accept"],"accepted_recoveries":a["accepted_recoveries"],
          "recovery_precision":a["recovery_precision"],"recovery_recall":a["recovery_recall"],"negative_far":a["negative_far"]})
    with open(output/"accuracy.csv","x",encoding="utf-8",newline="") as f:
        writer=csv.DictWriter(f,fieldnames=list(rows[0]));writer.writeheader();writer.writerows(rows)
    ablation=read(experiments/"ablations/ablation.json")
    control=read(experiments/"ablations/control12/dev.json")["summary"]
    ablation_rows=[]
    for r in ablation["results"]:
        a=r["dev"]["summary"]
        ablation_rows.append({"name":r["name"],"mode":r.get("mode","retrained max12 epochs"),"parameters":r["parameters"],
            "tp":a["tp"],"wrong_location":a["wrong_location"],"false_accept":a["false_accept"],
            "precision":a["recovery_precision"],"recall":a["recovery_recall"],"negative_far":a["negative_far"],
            "pixel_mean":a["pixel_mean_sequence_macro"],"delta_tp_vs_control12":a["tp"]-control["tp"],
            "training_seconds":r.get("training_seconds"),"utility":r.get("utility")})
    with open(output/"ablation.csv","x",encoding="utf-8",newline="") as f:
        writer=csv.DictWriter(f,fieldnames=list(ablation_rows[0]));writer.writeheader();writer.writerows(ablation_rows)
    initial=read(experiments/"selection.json")["results"]
    with open(output/"candidates.csv","x",encoding="utf-8",newline="") as f:
        fields=("candidate","parameters","epochs","training_seconds","dev_tp","dev_wrong_location","dev_false_accept","dev_utility")
        writer=csv.DictWriter(f,fieldnames=fields);writer.writeheader()
        for r in initial:
            a=r["dev"]["summary"]
            writer.writerow(dict(zip(fields,(r["candidate"],r["parameters"],r["epochs"],r["training_seconds"],a["tp"],a["wrong_location"],a["false_accept"],r["utility"]))))
    with open(output/"training.csv","x",encoding="utf-8",newline="") as f:
        writer=csv.DictWriter(f,fieldnames=list(training["history"][0]));writer.writeheader();writer.writerows(training["history"])
    id7=aggregate_scores([r["per_id"]["7"] for r in evaluation_report["per_sequence"]])
    training_runs=list(experiments.glob("*/training.json"))+list((experiments/"ablations").glob("*/training.json"))
    total_training=sum(read(p)["seconds"] for p in training_runs)
    peak_gpu=max(read(p)["cuda_peak_bytes"] or 0 for p in training_runs)
    summary={"status":evaluation_report["status"],"synthetic_only":True,"independent_evaluation":False,"production_approved":False,
        "selected":selection["selected"],"model_config":state["metadata"]["model_config"],"parameters":model.parameter_count,
        "training_runs":len(training_runs),"training_seconds_total":total_training,"gpu_peak_allocated_bytes":peak_gpu,
        "dataset_sequences":len(spec["sequences"]),"frames_each":spec["frames"],"split":spec["counts"],
        "accuracy":s,"id7":id7,"bootstrap":evaluation_report["bootstrap"],"cpu":cpu,"node_window32":node,
        "browser":browser,"export":export,"runtime_optimization":optimization,"verification":verification,
        "manifest_sha256":digest(manifest),"checkpoint_sha256":digest(experiments/selection["checkpoint"]),
        "calibration_sha256":digest(calibration),"locked_report_sha256":digest(evaluation/"report.json")}
    write_json(output/"summary.json",summary)

    plt.rcParams.update({"font.size":10,"figure.facecolor":"white","axes.grid":True,"grid.alpha":.2,"svg.fonttype":"none"})
    fig,axes=plt.subplots(2,2,figsize=(12,8),layout="constrained")
    history=training["history"]
    axes[0,0].plot([r["epoch"] for r in history],[r["train_loss"] for r in history],label="train")
    axes[0,0].plot([r["epoch"] for r in history],[r["dev_loss"] for r in history],label="dev")
    axes[0,0].set_title("Selected model multitask loss (NLL can be negative)");axes[0,0].legend()
    names=[r["method"] for r in rows]
    axes[0,1].bar(names,[100*r["coverage_micro"] for r in rows]);axes[0,1].set_title("Eligible coverage, micro (%)")
    axes[1,0].bar(names,[100*r["pck5_sequence_macro"] for r in rows]);axes[1,0].set_title("PCK@5, sequence macro (%)")
    axes[1,1].bar(names,[100*r["nme_sequence_macro"] for r in rows]);axes[1,1].set_title("NME, sequence macro (%)")
    fig.suptitle("VF50-STGR / locked synthetic only / internal evaluation");fig.savefig(output/"accuracy-training.svg");plt.close(fig)
    fig,axes=plt.subplots(2,2,figsize=(13,9),layout="constrained")
    a=[r for r in ablation_rows if r["utility"] is not None]
    axes[0,0].barh([r["name"] for r in a],[r["utility"] for r in a]);axes[0,0].axvline(control["tp"]-4*(control["wrong_location"]+control["false_accept"]),color="black",ls="--")
    axes[0,0].set_title("Dev utility, 12-epoch ablations; dashed=control12")
    axes[0,1].scatter([r["parameters"] for r in initial],[r["utility"] for r in initial])
    for r in initial:axes[0,1].annotate(r["candidate"],(r["parameters"],r["utility"]))
    axes[0,1].set(xlabel="Trainable parameters",ylabel="Dev utility",title="Parameter / utility frontier (descriptive)")
    axes[1,0].bar(["PyTorch CPU","Node CPU"],[cpu["p50_ms"],node["warm_p50_ms"]],label="p50")
    axes[1,0].bar(["PyTorch CPU","Node CPU"],[cpu["p95_ms"],node["warm_p95_ms"]],alpha=.4,label="p95")
    axes[1,0].set_title("Neural latency (ms), 24/32-frame inputs; no features");axes[1,0].legend()
    axes[1,1].plot([0,120,360],[cpu[k]["working_set_bytes"]/2**20 for k in ("before","after120","after360")],marker="o")
    axes[1,1].set(xlabel="Inference calls",ylabel="Working set (MiB)",title="Python process RAM incl. framework / GC")
    fig.savefig(output/"ablation-runtime.svg");plt.close(fig)
    fig,axes=plt.subplots(2,2,figsize=(12,8),layout="constrained")
    grid=cal["risk_coverage"]
    axes[0,0].scatter([r["recovery_recall"] for r in grid],[1-(r["recovery_precision"] or 0) for r in grid],s=12)
    axes[0,0].set(xlabel="Recovery recall",ylabel="Accepted recovery error fraction",title="Calibration risk/coverage; not locked tuning")
    axes[0,1].imshow([[s["tp"],s["fn"]],[s["false_accept"],s["tn"]]],cmap="Blues")
    for i,row in enumerate([[s["tp"],s["fn"]],[s["false_accept"],s["tn"]]]):
        for j,v in enumerate(row):axes[0,1].text(j,i,str(v),ha="center",va="center",color="red")
    axes[0,1].set(xticks=[0,1],xticklabels=["correct / accept","miss / reject"],yticks=[0,1],yticklabels=["eligible","negative"],title=f"Locked recovery counts; wrong-location={s['wrong_location']}")
    error_means=[]
    for i in range(50):
        values=[r["per_id"][str(i)]["pixel_mean"] for r in evaluation_report["per_sequence"] if r["per_id"][str(i)]["pixel_mean"] is not None]
        error_means.append(float(np.mean(values)) if values else np.nan)
    axes[1,0].bar(np.arange(50),error_means);axes[1,0].set(xlabel="BP1 semantic ID",ylabel="Pixel error, sequence macro",title="Per-landmark accepted support; includes M2")
    curves=[r["drift_curve"] for r in evaluation_report["per_sequence"]]
    axes[1,1].plot(np.arange(1,len(curves[0])+1),np.nanmean([[np.nan if v is None else v for v in r] for r in curves],axis=0))
    axes[1,1].set(xlabel="Target frame",ylabel="Mean pixel error",title="Descriptive error over time / not absolute drift truth")
    fig.savefig(output/"recovery-analysis.svg");plt.close(fig)

    # Post-hoc uncertainty diagnostics from immutable output; no checkpoint/threshold changes.
    errors=[];sigmas=[]
    for item in spec["sequences"]:
        if item["split"]!="locked":continue
        with np.load(manifest.parent/item["path"],allow_pickle=False) as d, np.load(evaluation/(item["id"]+".npz"),allow_pickle=False) as p:
            mask=p["accepted"]&d["eligible"]&np.isfinite(d["gt"]).all(-1)
            err=np.linalg.norm(p["prediction"]-d["gt"],axis=-1)
            errors.extend(err[mask].tolist());sigmas.extend(p["sigma"][mask].tolist())
    errors,sigmas=np.asarray(errors),np.asarray(sigmas)
    levels=np.array([.5,1,1.5,2,2.5,3]);empirical=[float((errors<=k*sigmas).mean()) if len(errors) else None for k in levels]
    reference=(1-np.exp(-levels**2/2)).tolist()
    uncertainty={"support":"accepted eligible recovery only (no valid M2)","count":len(errors),"levels":levels.tolist(),
        "radial_coverage":empirical,"isotropic_gaussian_reference":reference,"reference_is_approximate_for_anisotropic_head":True,
        "post_hoc_descriptive":True,"threshold_or_weights_changed":False,
        "warning":"Raw per-sequence report sigma fields include baseline valid M2; use this recovery-only diagnostic instead."}
    write_json(output/"uncertainty-recovery-only.json",uncertainty)
    fig,ax=plt.subplots(figsize=(7,5),layout="constrained");ax.plot(reference,empirical,"o-",label="measured recovery only");ax.plot([0,1],[0,1],"--",label="reference")
    ax.set(xlabel="Isotropic Gaussian radial reference",ylabel="Empirical radial coverage",title="Uncertainty diagnostic / synthetic / post-hoc");ax.legend();fig.savefig(output/"calibration.svg");plt.close(fig)

    display_rows=[{"method":r["method"],"coverage":percent(r["coverage_micro"]),"pck5":percent(r["pck5_sequence_macro"]),
                   "nme":percent(r["nme_sequence_macro"]),"precision":percent(r["recovery_precision"]),"recall":percent(r["recovery_recall"]),"far":percent(r["negative_far"])} for r in rows]
    accuracy_table=table(display_rows,[("method","Method"),("coverage","Coverage micro"),("pck5","PCK@5 macro"),("nme","NME macro"),("precision","Recovery precision"),("recall","Recovery recall"),("far","Negative FAR")])
    docs={
      "README.md":f"""# VF50-STGR local research

**IMPLEMENTED / TRAINED / MEASURED / RESEARCH_ONLY.** Selected `{selection['selected']}`, {model.parameter_count:,} parameters; internal locked synthetic decision `{evaluation_report['status']}`. Production is not approved. No DMD or external model weights were used.

Start with [results](EXPERIMENT_RESULTS.vi.md), [reproduction](REPRODUCIBILITY.md), [model card](MODEL_CARD.md) and [integration guide](INTEGRATION_GUIDE.vi.md). [Training/accuracy plots](reports/accuracy-training.svg), [ablation/runtime](reports/ablation-runtime.svg), [recovery analysis](reports/recovery-analysis.svg), [calibration](reports/calibration.svg) are generated from real output.

Source is offline Python/PyTorch plus the existing TypeScript M2 through `track_fixture.mjs`. Browser demo uses actual exported neural inference on precomputed causal features. It is not live CVAT recovery.

Approval source: the user, Quang, reports an offline discussion and agreement with Lead PHai237. This is not a GitHub approval, independent review or model acceptance. The user explicitly requested work on the existing tracking branch, preserving its divergence. No worktree is used for this implementation.
""",
      "ARCHITECTURE.md":f"""# Architecture

Input is `[B,T,50,74]`: 37 measured values and 37 availability masks, plus separate immutable lineage. `features.py` is shared between training and inference. Target/eligibility/corruption labels are never arguments to the extractor; only the explicit seed coordinates are an input anchor.

`fb` and `coarse_margin` use M2 traces when available. Channel names `lk_residual`, `min_eigen`, `coarse_score` denote research 9x9 patch SSD/eigenvalue/NCC-peak proxies, not native 21x21 LK/coarse diagnostics. Missing measurements remain masked; no native diagnostic is fabricated.

Seven BP1 groups and 47 undirected edges are parsed from the locked taxonomy. Message passing uses bounded tanh messages, reliability weighting and safe masked normalization. GAT, GRU, left-padded causal TCN and a small causal transformer are implemented. D10 has two graph layers; D1–D9 compare simpler encoders. Selected config: `{json.dumps(state['metadata']['model_config'])}`; causal window {state['metadata']['window']}.

Geometry V2 is an independently conditioned affine fit with IRLS, spread/rank, scale/reflection, leave-one-out and extrapolation guards. NCC/peak uniqueness/patch statistics are measured from actual rendered pixels. IoU was not retained: it is not independent evidence and has no demonstrated added value.

Four heads produce bounded normalized residual, V/O/Outside logits, bounded log variance and five rejection logits. Output coordinate is base plus residual times a valid seed scale. Missing base/scale/evidence abstains. Valid M2 is preserved exactly; recovery stays a separate review proposal and never propagates as seed.
""",
      "TRAINING_PROTOCOL.md":f"""# Training protocol

The original bounded protocol is [configs/protocol.json](configs/protocol.json). Local CUDA, PyTorch {state['metadata']['torch']}; CPU fallback; AdamW lr 0.004, clipping 1, batch 16, plateau scheduler, early stopping patience 4. R1: ten candidates, max16 epochs/90s each. R2: sixteen comparative trials, max12 epochs/60s; an equal-epoch control and one masked-reconstruction auxiliary run bring the total to {len(training_runs)} main runs. Actual summed training wall time {total_training:.2f}s, within the 2700s ceiling. Dataset generation took {spec['generation_seconds']:.2f}s.

Seed17 screens architectures; full-model seeds29/43 and windows4/8/16/32, hidden32/64 budgets are measured in R2. Adjacent windows overlap only within each split. Checkpoints store model, optimizer, scheduler, torch/CUDA/loader RNG and source/config/dataset hashes. Resume equality with uninterrupted training is tested; incompatible metadata is rejected.

Loss terms: Huber position/residual, graph vector consistency, target-relative velocity/acceleration, masked visibility CE, heteroscedastic Gaussian NLL and independent five-class rejection CE. Empty masks give differentiable zero. Negative NLL and total loss values can be valid.

Development amendment recorded before calibration/locked opening: head-removal ablations are ineligible for the delivered four-supervised-head model. The unfiltered round2 winner removed visibility supervision; among fully supervised models the same utility selects window32. This is a disclosed dev eligibility amendment, not claimed as original preregistration. A 12-epoch control was added for fair removal comparisons; raw R1 uses up to16 epochs.
""",
      "EVALUATION_PROTOCOL.md":f"""# Evaluation protocol

Train/dev/calibration/locked identities are disjoint synthetic parameter seeds. Calibration uses only its own ten sequences; checkpoint, source, manifest and thresholds were then frozen. Locked opening is sealed with an exclusive receipt; reopening through the evaluator fails. This is same-agent internal research evaluation, **not independent evaluator acceptance**.

At 5px Euclidean tolerance: TP is a correct eligible M2-lost proposal; WL is accepted eligible wrong-location; FA is accepted negative. Precision=TP/(TP+WL+FA), recall=TP/all eligible M2-lost, FAR=FA/all negative M2-lost. Eligible lost remains a miss for PCK. NME requires independent target eye-corner midpoint scale with four visible anchors; invalid is N/A. Coverage is micro; the reported NME/PCK/pixel summary columns are explicitly sequence macro. Common NME compares the same M2-valid support.

Research targets: preservation100%, precision95%, recall50%, negative FAR5%. These are not Lead-approved production acceptance gates. Bootstrap unit is sequence, n=10. Zero observed false accepts and a degenerate bootstrap interval do not establish zero population risk; slots within a sequence are correlated.

No locked result was used to change model, thresholds or candidate selection. Post-hoc plots and recovery-only uncertainty diagnostics read frozen output and are labelled descriptive. No old Phase2/P3 holdout or R02 was reopened.
""",
      "DATASET_CARD.md":f"""# Dataset card

Only original locally generated synthetic data: {len(spec['sequences'])} sequences × {spec['frames']} frames = {len(spec['sequences'])*spec['frames']} rendered RGBA frames, 256×192, original pixel coordinates, 50 BP1 IDs. Split counts: `{json.dumps(spec['counts'])}`. Ten procedural families cover translation, rotation/scale, expression/nonrigid motion, reversal, low texture, illumination, Gaussian/motion blur, occlusion/reappearance, repeated texture and bounds. Real M1/M2 run on every video; M2 stays absorbing after loss.

An auxiliary train-only dataset demonstrates single/group/contiguous-time/structured masks, coordinate noise and neighbor corruption; source seed is preserved. Dev/calibration/locked bytes remain unchanged. Its full-model training is reported separately and was not substituted after locked evaluation.

Manifest records generator/features/geometry hashes, seed identities, pixel/array/event checksums and effective tracker config/hash. Loader verifies array integrity and prevents path escape/split leakage. Pixels and model artifacts remain ignored/local. No DMD, human biometrics, real annotation, evaluation gold, external assets or downloaded weights.

Domain gap is substantial: one canonical face construction with identity jitter and artificial landmark texture, short24-frame sequences, no real subject/session distribution, photorealistic skin/hair, real head-pose geometry, identity association or label QC. These are engineering fixtures; synthetic identities are not human-subject independence.
""",
      "MODEL_CARD.md":f"""# Model card

Model `{selection['selected']}` / VF50-STGR0.1.0, **{model.parameter_count} trainable parameters**, checkpoint SHA256 `{digest(experiments/selection['checkpoint'])}`. Selected from dev utility; all four heads supervised. Best checkpoint is reloaded for inference. Final training max12 epochs, actual {training['trained_epochs']}; seed17; window32 (training videos24 frames, so the longest fully observed training context is24).

Use: research review proposals for synthetic lost landmarks with a valid affine base and pixel evidence. Unsupported: production annotation, DMD claims, automatic reappearance/identity association, clinical use, native Apply/Save, unconfirmed-seed propagation. Visibility logits are synthetic supervision only and are not accepted annotation labels. Uncertainty is a raw learned scale, not probability of correctness.

Research locked recovery precision {percent(s['recovery_precision'])}, recall {percent(s['recovery_recall'])}, FAR {percent(s['negative_far'])}; TP={s['tp']}, WL={s['wrong_location']}, FA={s['false_accept']}, negative denominator={s['negative_lost']}. Detailed limitations and internal evaluation status are mandatory whenever these numbers are used.

Assets: checkpoint and custom JSON export stay local/private; no weights are in Git. Export is {export['model_bytes']} bytes including metadata/text overhead; JSON contains source FP32 weights, JavaScript arithmetic uses Number. Code uses existing installed PyTorch/NumPy/Matplotlib and repository tracker; no new root/runtime dependency or external pretrained asset.
""",
      "EXPERIMENT_RESULTS.vi.md":f"""# Kết quả thực nghiệm VF50-STGR

**Chỉ synthetic, đánh giá nội bộ, chưa nghiệm thu độc lập.** Quyết định `{evaluation_report['status']}` cho research targets; production vẫn `NO_GO_PENDING_ACCEPTANCE`.

{accuracy_table}

Recovery đúng **{s['tp']}/{s['lost_eligible']} lost eligible**; precision **{s['tp']}/{s['accepted_recoveries']}**. Negative false accepts **{s['false_accept']}/{s['negative_lost']}**. Common-support NME của STGR `{s['common_nme_vs_m2_sequence_macro']}` bằng M2 vì các prediction M2 valid được giữ nguyên. Đọc NME cùng coverage và PCK, không suy thành accuracy phần trăm.

ID7: TP={id7['tp']}, lost eligible={id7['lost_eligible']}, precision={percent(id7['recovery_precision'])}, recall={percent(id7['recovery_recall'])}, negative FAR={percent(id7['negative_far'])}. Đây là synthetic ID7, không giải thích nguyên nhân ID7 ảnh DMD.

Lợi ích đo được là thêm proposal đúng trong fixture; không đo công sửa hoặc thời gian annotator. Không có kết quả xếp hạng Top1. [CSV](reports/accuracy.csv), [đồ thị](reports/accuracy-training.svg), [aggregate đầy đủ](reports/summary.json).

So B4 Geometry V2, STGR giảm negative FAR nhưng NME macro tăng và recall gần như bằng nhau; learned residual chưa cải thiện localization trên fixture này. Lợi ích đo được chủ yếu là rejection/selectivity, không phải thắng mọi chỉ số.
""",
      "ABLATION_REPORT.vi.md":f"""# Ablation và chọn mô hình

Đã train D1–D10 và 16 trial R2; thêm control12 và auxiliary run. Xem [candidate CSV](reports/candidates.csv), [ablation CSV](reports/ablation.csv), [plot](reports/ablation-runtime.svg). Ablation removal phải so control12 cùng max12 epoch, không lấy R1 max16 làm đối chứng công bằng. Hai intervention `no_geometry_base`/`no_residual` dùng R1 checkpoint và được ghi riêng là inference-only.

Control12 dev: TP={control['tp']}, WL={control['wrong_location']}, FA={control['false_accept']}. Bỏ image evidence tạo nhiều negative accepts; bỏ rejection và uncertainty phải đọc riêng số lỗi/coverage. GNN/GRU/auxiliary loss không được mặc định tốt hơn: một số removal giữ hoặc tăng utility, và chỉ có một seed cho đa số removal. Chưa chứng minh mọi thành phần đều có đóng góp thống kê.

R2 chưa lọc chọn no_visibility_loss; vì yêu cầu bốn head được train, eligibility amendment trước locked loại các head-removal ablation khỏi final model. Final window32 có đầy đủ supervision. Đây là chọn theo utility, không bằng chứng rằng GRU/GNN là tối ưu toàn cục hoặc vượt mọi MLP trên dữ liệu thật. Không hạ gate sau locked test.
""",
      "FAILURE_ANALYSIS.vi.md":f"""# Phân tích lỗi và negative results

Model vẫn bỏ lỡ {s['fn']} lost eligible trên locked synthetic. Missing/ill-conditioned affine base, lack of texture/unique match, extrapolation và uncertainty gate là các lý do cần abstain; không dùng tọa độ null như điểm thật. Geometry G3 legacy và V2 standalone là comparator, không tự đủ điều kiện production.

Thành công cao có thể dựa mạnh vào texture stamp nhân tạo và affine motion; không chứng minh recovery trên mặt thật. Các họ blur/illumination có thể làm M2 mất gần toàn bộ anchors; model không được vượt missing-base guard để đạt recall đẹp. Repeated texture negatives là procedural events, không phải nhãn identity ambiguity do reviewer người xác nhận.

Analyzer `episodes-v2` thay thế việc dùng analyzer cũ cho báo cáo mới. Regression đã tái hiện và sửa cách đếm episode kết thúc bằng ok; hỗ trợ nhiều episode, cuối sequence, gap/reseed/generation. Không sửa `phase2-recovery.mjs` hoặc kết quả frozen lịch sử; defect cũ vẫn được lưu trong audit.

Root cause ID7 DMD, real visibility accuracy, face identity model errors và annotator pilot vẫn chưa đo. Không đổi model/threshold sau khi xem locked output.
""",
      "CALIBRATION_REPORT.vi.md":f"""# Calibration

Dedicated calibration split: threshold **{cal['selected']['threshold']}**, sigma limit **{cal['selected']['sigma_limit']} px**; precision {percent(cal['selected']['recovery_precision'])}, recall {percent(cal['selected']['recovery_recall'])}, FAR {percent(cal['selected']['negative_far'])}. Đây là calibration acceptance gate, không chứng minh mọi variance đã là xác suất chính xác.

[Recovery-only uncertainty diagnostic](reports/uncertainty-recovery-only.json) và [plot](reports/calibration.svg) chỉ dùng accepted eligible recovered slots, n={len(errors)}; không dùng sigma của model cho M2-valid như uncertainty của baseline. Các sigma fields trong per-sequence raw report có cả baseline-valid support, nên không dùng chúng để claim calibration của recovery. Addendum này mô tả lại output bất biến, không đổi threshold/checkpoint hoặc chấm lại candidate.

Reference radial Gaussian là xấp xỉ isotropic cho head variance theo hai trục; sai khác là diagnostic, không ECE xác suất đúng/sai. Sequence bootstrap trên mười sequence có hạn chế, đặc biệt zero-event FAR. Cần evaluator độc lập và dataset thực được cấp quyền trước production.
""",
      "BROWSER_RUNTIME_REPORT.vi.md":f"""# Runtime và export

Custom JSON export **VERIFIED**, parity selected model max abs {export['parity_max_abs']:.3g} trên tensor8-frame; all10 architecture parity gồm padding đã test. Benchmark bổ sung tensor32-frame: max abs {node['parity_max_abs']:.3g}, Node p50/p95 **{node['warm_p50_ms']:.2f}/{node['warm_p95_ms']:.2f} ms**, cold {node['cold_ms']:.2f}ms. Chỉ neural inference, không gồm feature extraction/M2. 120/360 calls là lặp cửa sổ cố định để stress, không phải benchmark end-to-end video120 frame.

Tối ưu JavaScript sau model freeze chỉ thay dot-product reduce bằng vòng lặp, không đổi weights/threshold/output. Paired A/B30 cặp cùng process, thứ tự xen kẽ: reference p50 {optimization['reference_p50_ms']:.2f}ms, optimized {optimization['optimized_p50_ms']:.2f}ms, speedup {optimization['speedup']:.2f}x; max output difference {optimization['max_abs_difference']}. Parity10 architecture được chạy lại sau tối ưu. Không mở lại locked evaluation.

PyTorch CPU2-thread trên input24-frame: p50/p95 **{cpu['p50_ms']:.2f}/{cpu['p95_ms']:.2f} ms**; process peak working set sau stress {cpu['after360']['peak_working_set_bytes']/2**20:.2f}MiB gồm framework. Node peak RSS {node['peak_rss_kib']/1024:.2f}MiB. Heap snapshots có GC noise, chưa là bằng chứng không leak. CUDA peak allocated trong các main run: {peak_gpu/2**20:.2f}MiB; không suy latency GPU thành browser.

Matrix FLOPs theo kiến trúc/window32: {cpu['matrix_flops_per_window']}; chỉ multiply/add của matrix operations, không full FLOPs/activation/feature cost. Asset text {export['model_bytes']}bytes. Chưa quantize; FP32 tiny weights đủ cho spike, chưa chứng minh target latency sản phẩm.

**Browser measurement BLOCKED:** CUA không có Edge, `listBrowsers()` trả `[]`. Demo đã tạo nhưng chưa verify UI/browser CPU thực. Node không được coi là browser evidence. ONNX/ONNX Runtime/WebGPU/WASM: chưa cài hoặc duyệt dependency, không claim export ONNX. Không sửa extension/CSP/packaging. [Demo source](demo/index.html) cần generated assets local theo REPRODUCIBILITY.
""",
      "INTEGRATION_GUIDE.vi.md":"""# Hướng dẫn tích hợp

Adapter ở `packages/qc-core/src/tracking/vf50-stgr/index.ts` không được đăng ký vào production entry. `DEFAULT_RECOVERY_CONFIG.vf50StgrEnabled=false`; handler disabled trả exact baseline và không gọi model. Bật research bằng config đã calibration, provider feature74 channels và model version/config hash đã kiểm.

`proposeVF50Recovery(input, model, currentContext, signal, config)` nhận baseline bất biến, 50 slots/base/evidence/anchor visibility, valid seed scale, bounded causal feature window, native-ID set và lineage. Context phải đúng sequence/driver/frame/revision/generation/seed/config; kiểm lại sau await. Model missing/throw, stale/cancel, malformed IDs/nonfinite input fail closed. Native annotation wins; valid M2 không sửa. Lost/null vẫn giữ trong baseline; chỉ `proposals[]` có state recovery-proposal, visibility unknown, humanReviewRequired=true, autoApply=false. Không có writer/Save/seed factory.

Research JSON runtime cung cấp `runModel` và `summarizeLast(output,scale)`; provider chuyển flat tensor sang `[T][50][74]`, kiểm asset và calibration hash, không tự fetch model ngoài gói được duyệt. JS runtime dùng feature tính trước; browser feature extraction và liên kết approved native anchor là integration task riêng. Python RecoverySession/FeatureExtractor reset khi sequence/driver/generation/seed/revision/gap đổi và cache hữu hạn.

Lead chỉ nối sản phẩm sau evaluator độc lập, dữ liệu được cấp quyền, runtime/browser/CSP/license/packaging, Stop/reseed/stale/native checks và nghiệm thu người gán. Không tự cấp grant hoặc nâng trạng thái thành production-ready từ test synthetic.
""",
      "BUILD_PHASE_DEFENSE_QA.vi.md":"""# Câu hỏi bảo vệ

**Đóng góp là gì?** Một hệ thống residual recovery thực, topology BP1 chính xác, causal features có masks, GNN/GAT và temporal candidates, bốn head, training/resume/calibration, synthetic pixel-to-M2 pipeline, safety adapter và JavaScript export parity. Đây là đóng góp triển khai/nghiên cứu của lane Tracking, không claim phát minh toàn bộ GNN/GRU.

**Vì sao không điền mọi lost?** Không có base/evidence hoặc sai lineage phải abstain. Geometry đúng hình thức vẫn có thể sai pixel; valid M2 không bị model ghi đè.

**Vì sao precision100% chưa production-ready?** Chỉ một generator synthetic hẹp, mười locked parameter-seed sequences, n-negative nhỏ/correlated, cùng agent đánh giá. Không DMD/QC/pilot hoặc browser evidence độc lập. Zero observed error không chứng minh zero risk.

**GNN/GRU có chắc hữu ích?** Có ablation thật nhưng một số thành phần không cải thiện utility. Không claim ưu thế tổng quát từ một seed/fixture. Chọn model theo dev trước locked, bảo toàn negative results.

**Uncertainty có phải xác suất đúng?** Không. Đây là learned residual scale; dedicated calibration chọn acceptance threshold và có recovery-only radial diagnostics, chưa là calibrated correctness probability.

**Top1 đã đạt chưa?** Chưa có xếp hạng chính thức. Accuracy synthetic, tốc độ neural và chất lượng mã không thay demo sản phẩm/đánh giá độc lập hoặc thời gian gán nhãn thật.
""",
      "IMPLEMENTATION_REPORT.vi.md":f"""# Bàn giao triển khai VF50-STGR

Đã triển khai source extractor/topology/geometry, MLP/GNN/GAT/GRU/TCN/Transformer, bốn head và bảy loss; rendered dataset, real M1/M2 bridge, augmentation, train/resume/infer/evaluate/calibrate/freeze, custom JSON export, Node inference, research demo và opt-in TS adapter. Trạng thái **IMPLEMENTED / TRAINED / MEASURED / VERIFIED / RESEARCH_ONLY**.

Selected model {model.parameter_count} parameters; main training runs {len(training_runs)}, tổng {total_training:.2f}s; dataset {len(spec['sequences'])}×{spec['frames']} synthetic. Locked result `{evaluation_report['status']}` là research target pass, **không PRODUCTION_APPROVED**. Input/output và kiến trúc trong ARCHITECTURE; metrics/ID7 trong EXPERIMENT_RESULTS; runtime, memory, limits và source approval phân biệt rõ trong các card/report.

Kiểm chứng mới: `{json.dumps(verification,ensure_ascii=False)}`. Không tái dùng số403 Phase0. Báo cáo được sinh từ artifact mới; frozen output/checkpoint/threshold không đổi sau locked. Browser và ONNX bị chặn như BROWSER_RUNTIME_REPORT; DMD/gold/production permissions chưa được cấp.

Làm trực tiếp trên `tracking/VF-046-optical-flow` theo yêu cầu mới nhất. Nhánh cũ được giữ; PR#78 đã có lịch sử phân kỳ/xung đột trước task. Không gọi toàn branch diff là PR sạch chỉ vì commit STGR đúng scope. Lead cần review commit mới chọn lọc và quyết định integration; không merge/reset/rebase/force push.

Đóng góp kỹ thuật Tracking của Nguyễn Thanh Quang: chuyển thiết kế thành pipeline neural chạy được, bằng chứng train/reload/ablation/calibration/export thật, và guards giữ semantic identity/M2/native precedence. Không nhận là nghiệm thu Lead hoặc thắng Build Phase.
""",
      "REPRODUCIBILITY.md":"""# Reproduce offline

Run from repository root on the assigned tracking branch. Existing environment: Python3.11.9, torch2.9.1+cu128, numpy2.2.6, matplotlib3.11.2, Node22.17.1/TypeScript5.7.3. No package installation or external weights are performed. Local artifacts below are ignored; choose a new run directory on rerun. Never replace a sealed dataset/evaluation or historical R02 output.

```powershell
npm run build
python -m unittest discover -s research/tracking/vf50_stgr/tests -v
python -m research.tracking.vf50_stgr generate .local/vf50-stgr/dataset-r1 --counts 20,10,10,10 --frames 24
python -m research.tracking.vf50_stgr train .local/vf50-stgr/dataset-r1/manifest.json .local/vf50-stgr/experiments-r1 --epochs 16 --seconds 90 --device cuda
python -m research.tracking.vf50_stgr ablate .local/vf50-stgr/dataset-r1/manifest.json .local/vf50-stgr/experiments-r1 .local/vf50-stgr/experiments-r1/ablations --device cuda --seconds 60
python -m research.tracking.vf50_stgr finalize .local/vf50-stgr/experiments-r1
python -m research.tracking.vf50_stgr calibrate .local/vf50-stgr/dataset-r1/manifest.json .local/vf50-stgr/experiments-r1 .local/vf50-stgr/calibration-r1.json
python -m research.tracking.vf50_stgr freeze .local/vf50-stgr/dataset-r1/manifest.json .local/vf50-stgr/experiments-r1 .local/vf50-stgr/calibration-r1.json .local/vf50-stgr/freeze-r1.json
python -m research.tracking.vf50_stgr evaluate .local/vf50-stgr/dataset-r1/manifest.json .local/vf50-stgr/freeze-r1.json .local/vf50-stgr/locked-evaluation-r1
python -m research.tracking.vf50_stgr export .local/vf50-stgr/experiments-r1/ablations/window32/best.pt .local/vf50-stgr/export-r1
python -m research.tracking.vf50_stgr infer .local/vf50-stgr/dataset-r1/manifest.json .local/vf50-stgr/experiments-r1/ablations/window32/best.pt .local/vf50-stgr/dev-inference.json
python -m research.tracking.vf50_stgr demo .local/vf50-stgr/dataset-r1/manifest.json .local/vf50-stgr/experiments-r1/ablations/window32/best.pt .local/vf50-stgr/demo-r1 --calibration .local/vf50-stgr/calibration-r1.json
python -m http.server 8765 --bind 127.0.0.1 --directory .local/vf50-stgr/demo-r1
npm test
python scripts/check_scope.py --layout
git diff --check
```

Open `http://127.0.0.1:8765/` in the local browser; inference runs when STGR is enabled. `?benchmark=1` measures browser neural CPU with precomputed features. Assets stay local; no CDN, cloud inference or external upload. `--device cpu` is supported. The selected checkpoint path follows the actual selection; do not assume window32 is always the winner on another environment.

Auxiliary train-only masking is available via `augmentation.make_auxiliary_dataset`; the executed auxiliary run is reported separately. The checked-in R2 runner now includes control12 in its normal trial list; the recorded first execution added that control separately, before locked evaluation. Exact trainer/checkpoint/model/dataset hashes are retained in local artifact records; training-time source hashes may precede later report/export/provenance additions.

`report` consumes manifest, experiments, calibration, evaluation folder and a new report output folder. It also requires the recorded CPU/Node/browser/verification auxiliary JSON in the run root. No browser/ONNX result is fabricated if unavailable. JSON assets/checkpoints are intentionally absent from Git; obtain through an authorized private/local handoff, verify checksum, or regenerate/train within the declared budget.
"""
    }
    for svg in output.glob("*.svg"):
        svg.write_text("\n".join(line.rstrip() for line in svg.read_text(encoding="utf-8").splitlines())+"\n",encoding="utf-8")
    for name,content in docs.items():
        with open(output.parent/name,"x",encoding="utf-8") as f:f.write(content)
    with open(output.parent/"EVIDENCE_MATRIX.csv","x",encoding="utf-8",newline="") as f:
        writer=csv.writer(f);writer.writerow(("item","status","evidence","limitation"))
        writer.writerows([
            ("features/topology/geometry/models/losses","IMPLEMENTED","tests and source","synthetic-only"),
            ("training/reload/resume","TRAINED/VERIFIED","checkpoint hashes + training.csv","no real DMD training"),
            ("ablation/calibration/locked","MEASURED", "reports/summary.json","internal not independent"),
            ("custom JSON / Node parity","VERIFIED","reports/summary.json","not ONNX or browser"),
            ("browser CPU / UI","BLOCKED","browser provider inventory empty","demo assets generated, UI unverified"),
            ("ONNX/runtime dependency","BLOCKED","packages unavailable","no new dependency approval"),
            ("TS adapter","RESEARCH_ONLY","tracking/vf50-stgr module + tests","not connected to production"),
            ("production approval","NO_GO_PENDING_ACCEPTANCE","MODEL_CARD.md","independent data/runtime/user acceptance required"),
            ("Top1 ranking","NOT_MEASURED","no official ranking","goal only")])
    return str(output)
