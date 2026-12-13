"""One capped localization trial, supervised only on new synthetic train pixels."""
import json
import time
from pathlib import Path

import numpy as np
import torch
from torch.nn import functional as F

from ..vf50_stgr.common import digest, write_json
from .correspondence import ImageCorrespondence, save_model
from .data import CONFIG, load, reserve


def train(root):
    root = Path(root)
    if not (root / "phase-a/report.json").is_file():
        raise PermissionError("Measure candidate ceiling before training localization")
    reserve(root,"training",CONFIG["budgets"]["training_trials"])
    folder = root / "training"
    folder.mkdir(exist_ok=False)
    torch.manual_seed(CONFIG["seed"])
    torch.set_num_threads(2)
    rng = np.random.default_rng(CONFIG["seed"])
    device = "cuda" if torch.cuda.is_available() else "cpu"
    sequences = []
    for info,data,pixels in load(root,"train"):
        images = torch.tensor(np.asarray(pixels[...,0]).copy(),dtype=torch.float32)/255.
        sequences.append((images[:,None],data))
    model = ImageCorrespondence().to(device)
    save_model(folder / "untrained.pt",model,{"trained":False,"seed":CONFIG["seed"]})
    optimizer = torch.optim.AdamW(model.parameters(),lr=CONFIG["training"]["learning_rate"],weight_decay=1e-4)
    if device=="cuda":
        torch.cuda.reset_peak_memory_stats()
    started = time.monotonic()
    history=[]
    model.train()
    for step in range(CONFIG["budgets"]["training_steps"]):
        if time.monotonic()-started >= CONFIG["budgets"]["training_seconds"]:
            break
        batch=[]
        for _ in range(CONFIG["training"]["batch"]):
            images,data=sequences[int(rng.integers(len(sequences)))]
            t=int(rng.integers(1,len(images)))
            r=0 if rng.random()<.7 else int(rng.integers(t))
            source=data["gt"][r].copy()
            target=data["gt"][t].copy()
            visible=data["eligible"][r]&data["eligible"][t]&np.isfinite(source).all(-1)&np.isfinite(target).all(-1)
            source[~np.isfinite(source).all(-1)]=0
            target[~np.isfinite(target).all(-1)]=0
            # Explicit actual production M2 failures receive more localization weight.
            weight=np.where(np.isfinite(data["m2"][t]).all(-1),1.,2.)
            batch.append((images[r],images[t],source,target,visible,weight,data["eligible"][r]))
        ref,dst=[torch.stack([b[j] for b in batch]).to(device) for j in (0,1)]
        query,target=[torch.tensor(np.stack([b[j] for b in batch]),device=device,dtype=torch.float32) for j in (2,3)]
        visible=torch.tensor(np.stack([b[4] for b in batch]),device=device)
        weight=torch.tensor(np.stack([b[5] for b in batch]),device=device,dtype=torch.float32)
        source_visible=torch.tensor(np.stack([b[6] for b in batch]),device=device)
        # Global independent translations prevent an implicit small-motion search prior.
        b,_,h,w=dst.shape
        shift=torch.tensor(rng.uniform(-.22,.22,(b,2)),device=device,dtype=torch.float32)
        theta=torch.eye(2,3,device=device)[None].repeat(b,1,1)
        theta[:,:,2]=-shift
        dst=F.grid_sample(dst,F.affine_grid(theta,dst.shape,align_corners=True),align_corners=True,padding_mode="border")
        target=target+shift[:,None]*target.new_tensor([(w-1)/2,(h-1)/2])
        visible &= (target[:,:,0]>=0)&(target[:,:,0]<w)&(target[:,:,1]>=0)&(target[:,:,1]<h)
        ref=(ref*float(rng.uniform(.7,1.25))+float(rng.uniform(-.04,.04))).clamp(0,1)
        dst=(dst*float(rng.uniform(.7,1.25))+float(rng.uniform(-.04,.04))).clamp(0,1)
        heatmap,_,_=model(ref,dst,query)
        hh,ww=heatmap.shape[-2:]
        yy,xx=torch.meshgrid(torch.arange(hh,device=device),torch.arange(ww,device=device),indexing="ij")
        truth=target/target.new_tensor([w-1,h-1])*target.new_tensor([ww-1,hh-1])
        gaussian=torch.exp(-((xx[None,None]-truth[:,:,0,None,None])**2+(yy[None,None]-truth[:,:,1,None,None])**2)/(2*CONFIG["training"]["heatmap_sigma_cells"]**2))
        gaussian=gaussian/gaussian.sum((-2,-1),keepdim=True).clamp_min(1e-12)
        # Dense cross-entropy includes near-contour / same-face hard negatives.
        per_query=-(gaussian.flatten(2)*(heatmap.flatten(2)/CONFIG["training"]["temperature"]).log_softmax(-1)).sum(-1)
        loss=(per_query*visible*weight).sum()/(visible*weight).sum().clamp_min(1)
        occluded=source_visible&~visible
        negative=F.relu(heatmap.flatten(2).max(-1).values-.5)
        loss=loss+.1*(negative*occluded).sum()/occluded.sum().clamp_min(1)
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(),5.)
        optimizer.step()
        if step%25==0:
            history.append({"step":step,"loss":float(loss.detach()),"visible":int(visible.sum()),"seconds":time.monotonic()-started})
            print(f"CNN step={step} loss={history[-1]['loss']:.4f} t={history[-1]['seconds']:.1f}s",flush=True)
    if device=="cuda":torch.cuda.synchronize()
    metadata={"trained":True,"device":device,"steps":step+1,"seconds":time.monotonic()-started,
        "parameters":sum(p.numel() for p in model.parameters()),"seed":CONFIG["seed"],
        "peak_cuda_allocated_bytes":torch.cuda.max_memory_allocated() if device=="cuda" else None,
        "train_manifest_sha256":digest(root/"train.json"),"history":history,
        "objective":"dense localization plus occlusion negative loss; no ranking GNN/GRU trials",
        "synthetic_domain_gap":True}
    save_model(folder/"model.pt",model.eval(),metadata)
    write_json(folder/"report.json",{**metadata,"model_sha256":digest(folder/"model.pt"),"untrained_sha256":digest(folder/"untrained.pt")})
    return metadata
