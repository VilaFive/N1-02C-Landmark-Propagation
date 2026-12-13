"""Real compact spatial/temporal neural candidates, with four independent heads."""
from __future__ import annotations

from dataclasses import asdict, dataclass
import math

import torch
from torch import nn
from torch.nn import functional as F

from .common import topology
from .features import FEATURES, INPUT_CHANNELS


@dataclass(frozen=True)
class ModelConfig:
    spatial: str = "gnn"
    temporal: str = "gru"
    hidden: int = 16
    embedding: int = 4
    residual_limit: float = .25
    budget: int = 10_000
    depth: int = 1

    def validate(self):
        if self.spatial not in ("none", "gnn", "gat") or self.temporal not in ("none", "gru", "tcn", "transformer"):
            raise ValueError("Unsupported encoder")
        if self.hidden < 4 or self.hidden % 2 or self.embedding < 1 or self.depth not in (1,2) or not 0 < self.residual_limit <= .5:
            raise ValueError("Invalid model dimensions/residual budget")


class GraphEncoder(nn.Module):
    def __init__(self, hidden, attention=False):
        super().__init__()
        self.register_buffer("adjacency", torch.tensor(topology()[0]))
        self.message = nn.Linear(hidden, hidden)
        self.update = nn.Linear(hidden*2, hidden)
        self.attention = attention
        if attention:
            self.query = nn.Linear(hidden, 2, bias=False)
            self.key = nn.Linear(hidden, 2, bias=False)

    def forward(self, h, reliability):
        weights = self.adjacency*reliability[..., None, :]
        if self.attention:
            # Two learned attention scores per edge, with safe empty neighborhoods.
            logits = F.leaky_relu(self.query(h)[..., :, None, :]+self.key(h)[..., None, :, :], .2).mean(-1)
            masked = logits.masked_fill(weights <= 0, -1e4)
            weights = weights*torch.exp(masked-masked.max(-1, keepdim=True).values)
        weights = weights/weights.sum(-1, keepdim=True).clamp_min(1e-8)
        message = torch.matmul(weights, self.message(h).tanh())
        return F.relu(self.update(torch.cat((h, message), -1)))


class TemporalEncoder(nn.Module):
    def __init__(self, hidden, kind):
        super().__init__()
        self.kind, self.hidden = kind, hidden
        if kind == "gru":
            self.cell = nn.GRUCell(hidden, hidden)
        elif kind == "tcn":
            self.conv1 = nn.Conv1d(hidden, hidden, 3, dilation=1)
            self.conv2 = nn.Conv1d(hidden, hidden, 3, dilation=2)
        elif kind == "transformer":
            self.qkv = nn.Linear(hidden, hidden*3)
            self.proj = nn.Linear(hidden, hidden)
            self.ff1 = nn.Linear(hidden, hidden*2)
            self.ff2 = nn.Linear(hidden*2, hidden)

    def forward(self, h, time_mask):
        b,t,n,c = h.shape
        mask = time_mask[:, :, None, None].to(h.dtype)
        h = h*mask
        if self.kind == "none":
            return h
        if self.kind == "gru":
            state = h.new_zeros((b*n,c)); result=[]
            for i in range(t):
                candidate = self.cell(h[:,i].reshape(b*n,c),state)
                good = time_mask[:,i,None,None].expand(b,n,1).reshape(b*n,1)
                state = torch.where(good,candidate,state)
                result.append(state.reshape(b,n,c))
            return torch.stack(result,1)*mask
        z = h.permute(0,2,3,1).reshape(b*n,c,t)
        if self.kind == "tcn":
            a = F.relu(self.conv1(F.pad(z,(2,0))))
            a = a*time_mask[:,None,:].expand(b,n,t).reshape(b*n,1,t)
            z = z+F.relu(self.conv2(F.pad(a,(4,0))))
            return z.reshape(b,n,c,t).permute(0,3,1,2)*mask
        z = z.transpose(1,2)
        positions = (time_mask.cumsum(-1)-1).clamp_min(0).to(h.dtype)[:,:,None]
        freq = torch.exp(torch.arange(0,c,2,device=h.device,dtype=h.dtype)*(-math.log(10000)/c))
        pe = torch.stack((torch.sin(positions*freq),torch.cos(positions*freq)),-1).reshape(b,t,c)
        z = z+pe[:,None].expand(b,n,t,c).reshape(b*n,t,c)
        q,k,v = self.qkv(z).chunk(3,-1)
        def heads(x):
            return x.reshape(b*n,t,2,c//2).transpose(1,2)
        q,k,v = map(heads,(q,k,v))
        logits = q@k.transpose(-1,-2)/math.sqrt(c//2)
        key_mask = time_mask[:,None,:].expand(b,n,t).reshape(b*n,t)
        permitted = torch.ones((t,t),device=h.device,dtype=torch.bool).tril()[None,None]&key_mask[:,None,None,:]
        logits = logits.masked_fill(~permitted,-1e4)
        attention = torch.exp(logits-logits.max(-1,keepdim=True).values)*permitted
        attention = attention/attention.sum(-1,keepdim=True).clamp_min(1e-8)
        joined = (attention@v).transpose(1,2).reshape(b*n,t,c)
        z = z+self.proj(joined)
        z = z+self.ff2(F.relu(self.ff1(z)))
        return z.reshape(b,n,t,c).permute(0,2,1,3)*mask


class VF50STGR(nn.Module):
    def __init__(self, config=ModelConfig()):
        super().__init__()
        config.validate()
        self.config = config
        self.semantic = nn.Embedding(50,config.embedding)
        self.input = nn.Linear(INPUT_CHANNELS+config.embedding,config.hidden)
        self.graph = GraphEncoder(config.hidden,config.spatial=="gat") if config.spatial != "none" else None
        self.graph2 = GraphEncoder(config.hidden,config.spatial=="gat") if config.spatial != "none" and config.depth==2 else None
        self.temporal = TemporalEncoder(config.hidden,config.temporal)
        self.fusion = nn.Linear(config.hidden*2,config.hidden)
        self.residual = nn.Linear(config.hidden,2)
        self.visibility = nn.Linear(config.hidden,3)
        self.log_variance = nn.Linear(config.hidden,2)
        self.rejection = nn.Linear(config.hidden,5)
        # Small residual initialization prevents a fresh model from making large corrections.
        nn.init.zeros_(self.residual.bias)
        nn.init.normal_(self.residual.weight,std=.01)
        nn.init.constant_(self.log_variance.bias,-5)
        if self.parameter_count > config.budget:
            raise ValueError(f"Parameter budget exceeded: {self.parameter_count}>{config.budget}")

    @property
    def parameter_count(self):
        return sum(p.numel() for p in self.parameters() if p.requires_grad)

    def forward(self, x, time_mask=None):
        if x.ndim != 4 or x.shape[2:] != (50,INPUT_CHANNELS) or not torch.isfinite(x).all():
            raise ValueError("Expected finite [B,T,50,C] feature tensor")
        if time_mask is None:
            time_mask = torch.ones(x.shape[:2],device=x.device,dtype=torch.bool)
        if time_mask.shape != x.shape[:2] or time_mask.dtype != torch.bool:
            raise ValueError("Invalid temporal mask")
        embedding = self.semantic.weight[None,None].expand(*x.shape[:2],-1,-1)
        h = F.relu(self.input(torch.cat((x,embedding),-1)))
        if self.graph:
            reliability = x[...,FEATURES.index("m2_valid")]*x[...,FEATURES.index("neighbor_reliability")]
            h = self.graph(h,reliability)
            if self.graph2:
                h = self.graph2(h,reliability)
        temporal = self.temporal(h,time_mask)
        z = F.relu(self.fusion(torch.cat((h,temporal),-1)))
        return {"residual":self.config.residual_limit*torch.tanh(self.residual(z)),
                "visibility":self.visibility(z), "log_variance":self.log_variance(z).clamp(-9,2),
                "rejection":self.rejection(z)}


CANDIDATES = {
    "D1":ModelConfig("none","none"), "D2":ModelConfig("none","gru"),
    "D3":ModelConfig("none","tcn"), "D4":ModelConfig("gnn","none"),
    "D5":ModelConfig("gnn","gru"), "D6":ModelConfig("gnn","tcn"),
    "D7":ModelConfig("gat","gru"), "D8":ModelConfig("gat","tcn"),
    "D9":ModelConfig("none","transformer"), "D10":ModelConfig("gnn","gru",depth=2),
}
