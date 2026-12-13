"""One CNN continuation and three bounded ranking trials on NEW train only."""
import json
import time
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from ..vf50_stgr.common import canonical_hash, digest, seed_all, write_json
from ..vf50_stgr.models import GraphEncoder, TemporalEncoder
from ..vf50_stgr_v3.correspondence import image_tensor, load_model, save_model
from .data import CONFIG, load, reserve
from .session import ResearchSession


class CandidateFusion(nn.Module):
    """Reuse the existing graph and causal GRU blocks; rank, never move points."""
    def __init__(self, name):
        super().__init__()
        if name not in ("GNN", "GRU", "GNN_GRU"):
            raise ValueError("Unsupported preregistered architecture")
        self.name = name
        self.semantic = nn.Embedding(50, 4)
        self.input = nn.Linear(44, 16)
        self.graph = GraphEncoder(16) if "GNN" in name else None
        self.temporal = TemporalEncoder(16, "gru" if "GRU" in name else "none")
        self.ranking = nn.Linear(32, 5)

    def forward(self, x):
        if x.ndim != 4 or x.shape[2:] != (50, 40) or not torch.isfinite(x).all():
            raise ValueError("Finite causal [B,T,50,40] features required")
        semantic = self.semantic.weight[None, None].expand(*x.shape[:2], -1, -1)
        h = F.relu(self.input(torch.cat((x, semantic), -1)))
        if self.graph is not None:
            h = self.graph(h, x[..., -2].clamp(0, 1))
        temporal = self.temporal(h, torch.ones(x.shape[:2], device=x.device, dtype=torch.bool))
        return self.ranking(torch.cat((h, temporal), -1))


def cnn_train(root, base):
    root, base = Path(root), Path(base)
    reserve(root, "cnn_training")
    folder = root / "cnn-training"
    folder.mkdir(exist_ok=False)
    seed_all(CONFIG["seed"])
    rng = np.random.default_rng(CONFIG["seed"])
    device = "cuda" if torch.cuda.is_available() else "cpu"
    original = json.loads((base / "training/report.json").read_text())
    model, _ = load_model(base / "training/model.pt", device, original["model_sha256"])
    sequences = list(load(root, "train"))
    optimizer = torch.optim.AdamW(model.parameters(), lr=.0002, weight_decay=1e-4)
    started = time.monotonic()
    losses = []
    model.train()
    for step in range(CONFIG["budgets"]["cnn_steps"]):
        if time.monotonic() - started >= CONFIG["budgets"]["cnn_seconds"]:
            break
        info, data, pixels = sequences[int(rng.integers(len(sequences)))]
        t = int(rng.integers(1, info["frames"]))
        source = data["gt"][0]
        target = np.nan_to_num(data["gt"][t])
        visible = torch.tensor(data["eligible"][t], device=device)
        ref, dst = (image_tensor(x, device) for x in (pixels[0], pixels[t]))
        # Photometric augmentation without privileged geometry at inference.
        dst = (dst * float(rng.uniform(.8, 1.2))).clamp(0, 1)
        heat, _, _ = model(ref, dst, torch.tensor(source, device=device)[None])
        h, w = heat.shape[-2:]
        yy, xx = torch.meshgrid(torch.arange(h, device=device), torch.arange(w, device=device), indexing="ij")
        truth = torch.tensor(target, device=device) / heat.new_tensor([info["width"] - 1, info["height"] - 1]) * heat.new_tensor([w - 1, h - 1])
        d2 = (xx[None] - truth[:, 0, None, None]) ** 2 + (yy[None] - truth[:, 1, None, None]) ** 2
        gaussian = torch.exp(-d2 / (2 * .85 ** 2))
        gaussian /= gaussian.sum((-2, -1), keepdim=True).clamp_min(1e-12)
        ce = -(gaussian.flatten(1) * (heat[0].flatten(1) / .07).log_softmax(-1)).sum(-1)
        # Explicit competing image peaks outside the correct local neighborhood.
        positive = (heat[0] * gaussian).sum((-2, -1))
        hard = heat[0].masked_fill(d2 <= 9, -1e9).flatten(1).max(-1).values
        loss = ((ce + .1 * F.softplus((hard - positive + .08) / .07)) * visible).sum() / visible.sum().clamp_min(1)
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(), 5, error_if_nonfinite=True)
        optimizer.step()
        if step % 25 == 0:
            losses.append({"step": step, "loss": float(loss.detach())})
    if device == "cuda":
        torch.cuda.synchronize()
    metadata = {"config_hash_v31": canonical_hash(CONFIG), "steps": step + 1,
        "seconds": time.monotonic() - started, "device": device, "losses": losses,
        "parent_model_sha256": original["model_sha256"], "train_manifest_sha256": digest(root / "train.json"),
        "objective": "dense localization + explicit hard-negative contrastive peak loss"}
    save_model(folder / "model.pt", model.eval(), metadata)
    write_json(folder / "report.json", {**metadata, "model_sha256": digest(folder / "model.pt")})


def fusion_train(root, base):
    root, base = Path(root), Path(base)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    report = json.loads((base / "training/report.json").read_text())
    cnn, _ = load_model(base / "training/model.pt", device, report["model_sha256"])
    traces = []
    for info, data, pixels in load(root, "train"):
        session = ResearchSession(cnn, pixels[0], data["gt"][0], (info["id"], "driver", 1, info["seed_hash"], "r1"))
        x, labels, masks = [], [], []
        for t in range(1, info["frames"]):
            out = session.step(pixels[t], data["m2"][t], session.identity, t)
            rank = np.full(50, 4, np.int64)
            for i, rows in enumerate(out["candidates"]):
                if data["eligible"][t, i]:
                    errors = np.linalg.norm(np.array([c["xy"] for c in rows[:4]]) - data["gt"][t, i], axis=-1)
                    if errors.min() <= 5:
                        rank[i] = errors.argmin()
            x.append(out["features"])
            labels.append(rank)
            masks.append(~np.isfinite(data["m2"][t]).all(-1))
        traces.append((np.array(x), np.array(labels), np.array(masks)))
    folder = root / "fusion-training"
    folder.mkdir(exist_ok=False)
    np.savez_compressed(folder / "train-traces.npz", **{f"s{i}_{key}": value for i, row in enumerate(traces) for key, value in zip(("x", "rank", "mask"), row)})
    for index, name in enumerate(("GNN", "GRU", "GNN_GRU")):
        reserve(root, "fusion_training")
        seed_all(CONFIG["seed"] + index)
        rng = np.random.default_rng(CONFIG["seed"] + index)
        model = CandidateFusion(name).to(device)
        optimizer = torch.optim.AdamW(model.parameters(), lr=.003)
        started = time.monotonic()
        history = []
        for step in range(CONFIG["budgets"]["fusion_steps"]):
            if time.monotonic() - started >= CONFIG["budgets"]["fusion_seconds"]:
                break
            xs, ys, ms = [], [], []
            for _ in range(8):
                x, y, mask = traces[int(rng.integers(len(traces)))]
                end = int(rng.integers(8, len(x) + 1))
                xs.append(x[end - 8:end]); ys.append(y[end - 8:end]); ms.append(mask[end - 8:end])
            x = torch.tensor(np.array(xs), device=device)
            y = torch.tensor(np.array(ys), device=device)
            mask = torch.tensor(np.array(ms), device=device)
            ce = F.cross_entropy(model(x).reshape(-1, 5), y.reshape(-1), reduction="none").reshape_as(mask)
            loss = (ce * mask * torch.where(y == 4, 5., 1.)).sum() / mask.sum().clamp_min(1)
            optimizer.zero_grad(set_to_none=True)
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 2., error_if_nonfinite=True)
            optimizer.step()
            if step % 30 == 0:
                history.append({"step": step, "loss": float(loss.detach())})
        if device == "cuda":
            torch.cuda.synchronize()
        torch.save({"name": name, "state": model.state_dict(), "config_hash": canonical_hash(CONFIG)}, folder / (name + ".pt"))
        write_json(folder / (name + ".json"), {"name": name, "steps": step + 1, "seconds": time.monotonic() - started,
            "device": device, "parameters": sum(p.numel() for p in model.parameters()), "history": history,
            "model_sha256": digest(folder / (name + ".pt")), "residual_enabled": False,
            "limits": "Single train-policy traces, not on-policy DAgger or independent risk calibration"})
        print("trained fusion " + name, flush=True)


def load_fusion(root, name, device):
    folder = Path(root) / "fusion-training"
    report = json.loads((folder / (name + ".json")).read_text())
    if digest(folder / (name + ".pt")) != report["model_sha256"]:
        raise ValueError("Fusion weight checksum")
    asset = torch.load(folder / (name + ".pt"), map_location=device, weights_only=True)
    if asset["config_hash"] != canonical_hash(CONFIG):
        raise ValueError("Fusion protocol mismatch")
    model = CandidateFusion(name).to(device)
    model.load_state_dict(asset["state"])
    return model.eval()
