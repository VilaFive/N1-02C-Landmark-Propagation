"""Shared pixel CNN -> reference descriptors -> dense multiscale correlation.

No targets, M2, geometry coordinates, semantic detector or future frames here.
The query slot order carries BP1 semantic identity from the human reference.
"""
import math
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from ..vf50_stgr.common import canonical_hash, digest
from .data import CONFIG


def image_tensor(image, device):
    array = np.asarray(image)
    if array.ndim == 3:
        array = array[..., :3].astype(np.float32).mean(-1)
    if array.ndim != 2 or not np.isfinite(array).all():
        raise ValueError("Finite HxW image required")
    # Input contract is uint8 RGBA/gray or floating gray in [0,1].
    if array.max() > 1:
        array = array / 255.
    if array.min() < 0 or array.max() > 1:
        raise ValueError("Pixel range")
    return torch.as_tensor(array.copy(), dtype=torch.float32, device=device)[None,None]


def sample(features, xy, size):
    """Exact original-pixel / align_corners conversion, including odd sizes."""
    width, height = size
    grid = xy / xy.new_tensor([width-1, height-1])*2-1
    return F.grid_sample(features, grid[:, :, None, :], align_corners=True,
        padding_mode="zeros").squeeze(-1).transpose(1,2)


class ImageCorrespondence(nn.Module):
    def __init__(self):
        super().__init__()
        self.encoder = nn.Sequential(
            nn.Conv2d(1,16,5,padding=2), nn.GroupNorm(4,16), nn.SiLU(),
            nn.Conv2d(16,24,3,stride=2,padding=1), nn.GroupNorm(4,24), nn.SiLU(),
            nn.Conv2d(24,32,3,padding=2,dilation=2), nn.GroupNorm(4,32), nn.SiLU(),
            nn.Conv2d(32,32,3,padding=2,dilation=2), nn.GroupNorm(4,32), nn.SiLU())
        self.context = nn.Conv2d(64,32,1)

    def encode(self, image):
        fine = self.encoder(image)
        coarse = self.encoder(F.avg_pool2d(image,2,ceil_mode=True))
        coarse = F.interpolate(coarse, size=fine.shape[-2:], mode="bilinear", align_corners=True)
        return F.normalize(self.context(torch.cat((fine,coarse),1)), dim=1)

    def forward(self, reference, target, queries):
        ref, dst = self.encode(reference), self.encode(target)
        query = F.normalize(sample(ref, queries, (reference.shape[-1],reference.shape[-2])),dim=-1)
        return torch.einsum("bnc,bchw->bnhw", query, dst), ref, dst


def save_model(path, model, metadata):
    path = Path(path)
    if path.exists():
        raise FileExistsError(path)
    with path.open("xb") as stream:
        torch.save({"schema":"vf50-image-correspondence-1", "config_hash":canonical_hash(CONFIG),
            "state":model.state_dict(), "metadata":metadata}, stream)


def load_model(path, device="cpu", expected_sha256=None):
    path = Path(path)
    if not path.is_file():
        raise FileNotFoundError("Missing local correspondence model")
    if expected_sha256 is None or digest(path) != expected_sha256:
        raise ValueError("Model checksum required/mismatch")
    asset = torch.load(path, map_location=device, weights_only=True)
    if asset.get("schema") != "vf50-image-correspondence-1" or asset.get("config_hash") != canonical_hash(CONFIG):
        raise ValueError("Model/protocol mismatch")
    model = ImageCorrespondence().to(device)
    model.load_state_dict(asset["state"], strict=True)
    if not all(torch.isfinite(p).all() for p in model.parameters()):
        raise ValueError("Nonfinite weights")
    return model.eval(), asset["metadata"]


class Matcher:
    def __init__(self, model, reference, seed, *, reference_frame=0):
        self.model = model.eval()
        self.device = next(model.parameters()).device
        self.height, self.width = np.asarray(reference).shape[:2]
        self.seed = np.asarray(seed, np.float32).copy()
        if self.seed.shape != (50,2) or not np.isfinite(self.seed).all():
            raise ValueError("Exactly 50 finite BP1 reference queries required")
        if ((self.seed<0).any() or (self.seed[:,0]>=self.width).any() or (self.seed[:,1]>=self.height).any()):
            raise ValueError("Query out of bounds")
        self.reference_frame = reference_frame
        with torch.inference_mode():
            self.ref_features = model.encode(image_tensor(reference,self.device))
            self.query = F.normalize(sample(self.ref_features,torch.tensor(self.seed,device=self.device)[None],
                (self.width,self.height)),dim=-1)

    @torch.inference_mode()
    def candidates(self, image, frame):
        if np.asarray(image).shape[:2] != (self.height,self.width) or frame <= self.reference_frame:
            raise ValueError("Dimensions or noncausal reference")
        cfg = CONFIG["candidate"]
        dst = self.model.encode(image_tensor(image,self.device))
        heatmap = torch.einsum("bnc,bchw->bnhw", self.query,dst)[0]
        n,h,w = heatmap.shape
        sx,sy = (self.width-1)/(w-1),(self.height-1)/(h-1)
        probability = (heatmap.flatten(1)/CONFIG["training"]["temperature"]).softmax(-1)
        entropy = -(probability*probability.clamp_min(1e-12).log()).sum(-1)/math.log(h*w)
        work = heatmap.clone()
        centers, refined, scores = [], [], []
        gy,gx = torch.meshgrid(torch.arange(h,device=self.device),torch.arange(w,device=self.device),indexing="ij")
        ids = torch.arange(n,device=self.device)
        for _ in range(cfg["top_k"]):
            index = work.flatten(1).argmax(-1)
            y,x = index//w,index%w
            centers.append(torch.stack((x*sx,y*sy),-1))
            local = ((gx[None]-x[:,None,None]).abs()<=cfg["local_radius_cells"]) & ((gy[None]-y[:,None,None]).abs()<=cfg["local_radius_cells"])
            p = (heatmap/CONFIG["training"]["temperature"]).masked_fill(~local,-1e9).flatten(1).softmax(-1).reshape(n,h,w)
            refined.append(torch.stack(((p*gx).sum((1,2))*sx,(p*gy).sum((1,2))*sy),-1))
            scores.append(heatmap[ids,y,x])
            disk = ((gx[None]-x[:,None,None])*sx)**2+((gy[None]-y[:,None,None])*sy)**2 <= cfg["nms_pixels"]**2
            work.masked_fill_(disk,-1e9)
        raw = torch.stack(centers,1)
        xy = torch.stack(refined,1)
        peak = torch.stack(scores,1)
        # Bind evidence to each final subpixel coordinate, not the raw peak.
        point_features = F.normalize(sample(dst,xy.reshape(1,-1,2),(self.width,self.height)),dim=-1).reshape(n,-1,dst.shape[1])
        similarity = (point_features*self.query[0,:,None,:]).sum(-1)
        reverse = torch.einsum("nkc,chw->nkhw",point_features,self.ref_features[0]).flatten(2).argmax(-1)
        reverse_xy = torch.stack(((reverse%w)*sx,(reverse//w)*sy),-1)
        cycle = torch.linalg.vector_norm(reverse_xy-torch.tensor(self.seed,device=self.device)[:,None],dim=-1)
        # A per-candidate competing *distinct* peak. Peak ambiguity is not a probability.
        margin = peak.clone()
        for j in range(cfg["top_k"]):
            others = torch.cat((peak[:,:j],peak[:,j+1:]),1)
            margin[:,j] -= others.max(-1).values
        raw,xy,similarity,cycle,margin,entropy = [v.cpu().numpy() for v in (raw,xy,similarity,cycle,margin,entropy)]
        rows = []
        for i in range(50):
            options = []
            for j in range(cfg["top_k"]):
                uncertainty = float(entropy[i])
                safe = bool(similarity[i,j]>=cfg["min_similarity"] and margin[i,j]>=cfg["min_margin"]
                    and cycle[i,j]<=cfg["max_cycle_pixels"] and uncertainty<=cfg["max_entropy"])
                options.append({"semantic_id":i,"source":"learned-image","raw":raw[i,j].tolist(),"xy":xy[i,j].tolist(),
                    "reference":self.reference_frame,"rank":j,"safe_image":safe,
                    "uncertainty":{"normalized_entropy":uncertainty,"calibrated":False},
                    "image_evidence":{"xy":xy[i,j].tolist(),"frame":frame,"reference":self.reference_frame,
                        "similarity":float(similarity[i,j]),"margin":float(margin[i,j]),"cycle_px":float(cycle[i,j])}})
            rows.append(options)
        return rows
