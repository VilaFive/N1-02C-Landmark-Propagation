"""One preregistered continuation, explicit cross-face/semantic/occlusion losses."""
import json
import time
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from ..vf50_stgr.common import canonical_hash, digest, seed_all, write_json
from ..vf50_stgr_v3.correspondence import image_tensor, load_model, save_model, sample
from .data import CONFIG, load, registered, reserve


def train(root, parent):
    root, parent = Path(root), Path(parent)
    reserve(root, "cnn_trials")
    expected = registered(root)["models"]["v31"]
    device = "cuda" if torch.cuda.is_available() else "cpu"
    seed_all(CONFIG["seed"])
    rng = np.random.default_rng(CONFIG["seed"])
    model, _ = load_model(parent, device, expected)
    # Mismatch is an explicit stress test, not a legitimate positive training pair.
    sequences = [s for s in load(root, "train") if not s[0]["stress"]]
    optimizer = torch.optim.AdamW(model.parameters(), lr=CONFIG["training"]["lr"], weight_decay=1e-4)
    folder = root / "training"
    folder.mkdir(exist_ok=False)
    losses, exposure = [], {f: 0 for f in CONFIG["families"]}
    started = time.monotonic()
    model.train()
    for step in range(CONFIG["budgets"]["cnn_steps"]):
        if time.monotonic() - started > CONFIG["budgets"]["cnn_seconds"]:
            break
        info, data, pixels = sequences[step % len(sequences)]
        t = int(rng.integers(10, info["frames"]))
        exposure[info["family"]] += 1
        query = torch.tensor(data["gt"][0], device=device)[None]
        ref = image_tensor(pixels[0], device)
        dst = (image_tensor(pixels[t], device) * float(rng.uniform(.8, 1.2))).clamp(0, 1)
        heat, reference, target = model(ref, dst, query)
        h, w = heat.shape[-2:]
        yy, xx = torch.meshgrid(torch.arange(h, device=device), torch.arange(w, device=device), indexing="ij")
        truth = torch.tensor(np.nan_to_num(data["gt"][t]), device=device)
        scaled = truth / heat.new_tensor([info["width"] - 1, info["height"] - 1]) * heat.new_tensor([w - 1, h - 1])
        d2 = (xx[None] - scaled[:, 0, None, None]) ** 2 + (yy[None] - scaled[:, 1, None, None]) ** 2
        gaussian = torch.exp(-d2 / (2 * .85 ** 2))
        gaussian /= gaussian.sum((-2, -1), keepdim=True).clamp_min(1e-12)
        visible = torch.tensor(data["eligible"][t], device=device)
        positive = (heat[0] * gaussian).sum((-2, -1))
        ce = -(gaussian.flatten(1) * (heat[0].flatten(1) / .07).log_softmax(-1)).sum(-1)
        # Same-face wrong semantic includes eye/lip opposite-arc hard negatives.
        descriptors = F.normalize(sample(target, truth[None], (info["width"], info["height"])), dim=-1)[0]
        reference_query = F.normalize(sample(reference, query, (info["width"], info["height"])), dim=-1)[0]
        cross_semantic = reference_query @ descriptors.T
        far = torch.linalg.vector_norm(truth[:, None] - truth[None], dim=-1) > 5
        far &= visible[None]
        semantic = cross_semantic.masked_fill(~far, -1e9).max(-1).values
        peak = heat[0].masked_fill(d2 <= 9, -1e9).flatten(1).max(-1).values
        # All 50 slots on the distractor, not just the same semantic ID.
        other = torch.tensor(np.nan_to_num(data["other"][t]), device=device)[None]
        other_desc = F.normalize(sample(target, other, (info["width"], info["height"])), dim=-1)[0]
        cross_face = (reference_query @ other_desc.T).max(-1).values
        other_valid = bool(np.isfinite(data["other"][t]).all(-1).any())
        contrastive = F.softplus((torch.maximum(peak, semantic) - positive + .08) / .07)
        if other_valid:
            contrastive += F.softplus((cross_face - positive + .08) / .07)
        loss = ((ce + .15 * contrastive) * visible).sum() / visible.sum().clamp_min(1)
        # Invisible points have no localization target; discourage confident global peaks.
        if (~visible).any():
            occlusion = F.relu(heat[0].flatten(1).max(-1).values[~visible] - .8).mean()
            loss += CONFIG["training"]["occlusion_weight"] * occlusion
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(), 5., error_if_nonfinite=True)
        optimizer.step()
        if step % 25 == 0:
            losses.append({"step": step, "loss": float(loss.detach())})
    if device == "cuda":
        torch.cuda.synchronize()
    metadata = {"config_hash_v32": canonical_hash(CONFIG), "parent_model_sha256": expected,
        "train_manifest_sha256": digest(root / "train.json"), "steps": sum(exposure.values()),
        "seconds": time.monotonic() - started, "device": device, "losses": losses, "family_exposure": exposure,
        "objectives": ["dense localization", "cross-face contrastive", "same-face semantic contrastive", "competing peaks", "occlusion suppression"],
        "not_implemented": ["temporal consistency loss", "learned contour loss", "new GNN/GRU"], "old_calibration_used": False}
    save_model(folder / "model.pt", model.eval(), metadata)
    write_json(folder / "report.json", {**metadata, "model_sha256": digest(folder / "model.pt")})
