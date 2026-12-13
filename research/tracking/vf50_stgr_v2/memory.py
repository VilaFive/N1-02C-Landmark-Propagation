"""Bounded references with immutable human root and explicit machine ancestry."""
from __future__ import annotations

from dataclasses import dataclass
import numpy as np


@dataclass(frozen=True)
class Reference:
    frame: int
    gray: np.ndarray
    xy: np.ndarray
    kind: str
    identity: tuple
    quality: float
    uncertainty: float = 0.
    depth: int = 0


class ShapeMemory:
    def __init__(self, gray, seed, identity, config, *, seed_frame=0):
        if len(identity)!=5 or any(v is None or v=="" for v in identity):
            raise ValueError("Missing sequence/driver/generation/seed/revision")
        self.identity=tuple(identity); self.config=dict(config); self.closed=False
        self.references=[]
        self._append(Reference(seed_frame,gray,seed,"human-confirmed",self.identity,1.))

    def _append(self, ref):
        gray=np.array(ref.gray,copy=True); xy=np.array(ref.xy,copy=True)
        gray.flags.writeable=False; xy.flags.writeable=False
        self.references.append(Reference(ref.frame,gray,xy,ref.kind,ref.identity,ref.quality,ref.uncertainty,ref.depth))

    @property
    def root(self):
        if self.closed:
            raise ValueError("Invalidated memory requires explicit human reseed")
        return self.references[0]

    def invalidate(self):
        self.references.clear(); self.closed=True

    def add(self, ref):
        if self.closed or tuple(ref.identity)!=self.identity:
            raise ValueError("Stale reference")
        if ref.kind not in ("m2-observation","machine-hypothesis"):
            raise ValueError("Cannot fabricate human confirmation")
        if ref.frame<=self.references[-1].frame or not np.isfinite(ref.gray).all():
            raise ValueError("Noncausal or invalid reference")
        if ref.depth>self.config["max_dependency_depth"] or not 0<=ref.uncertainty<=self.config["max_uncertainty_px"]:
            return False
        if np.isfinite(ref.xy).all(-1).sum()<12 or ref.quality<.7:
            return False
        self._append(ref)
        while len(self.references)>self.config["max_references"]:
            # Seed index 0 cannot be evicted. Prefer coverage, quality and recency.
            drop=min(range(1,len(self.references)),key=lambda j:(self.references[j].quality+.002*self.references[j].frame))
            self.references.pop(drop)
        return True

    def select(self, frame):
        self.root  # fail closed after correction/cancel
        return [r for r in reversed(self.references) if r.frame<=frame and
                (r.kind=="human-confirmed" or frame-r.frame<=self.config["max_machine_age"])]


class TemporalState:
    """Causal alpha-beta prediction, uncertain hypotheses expire from original evidence."""
    def __init__(self, config):
        self.config=config
        self.xy=np.full((50,2),np.nan); self.velocity=np.zeros((50,2))
        self.age=np.zeros(50,int); self.depth=np.zeros(50,int); self.sigma=np.ones(50)
        self.state=np.full(50,"UNRESOLVED",dtype=object); self.last_frame=None

    def predict(self):
        good=np.isfinite(self.xy).all(-1)&(self.age<self.config["max_machine_age"])&(
            self.depth<self.config["max_dependency_depth"])&(self.sigma<self.config["max_uncertainty_px"])
        p=self.xy+self.velocity; p[~good]=np.nan
        return p

    def update(self, baseline, recovered, frame, *, depth=None):
        if self.last_frame is not None and frame!=self.last_frame+1:
            raise ValueError("Temporal gap requires reset")
        observed=np.isfinite(baseline).all(-1); valid=np.isfinite(recovered).all(-1)
        previous=np.isfinite(self.xy).all(-1)
        for i in range(50):
            if observed[i]:
                if previous[i]:
                    self.velocity[i]=.5*self.velocity[i]+.5*(baseline[i]-self.xy[i])
                self.xy[i]=baseline[i]; self.age[i]=0; self.depth[i]=0; self.sigma[i]=.5
                self.state[i]="TRACKED"
            elif valid[i]:
                if previous[i]:
                    self.velocity[i]=.5*self.velocity[i]+.5*(recovered[i]-self.xy[i])
                self.xy[i]=recovered[i]; self.age[i]+=1
                self.depth[i]=1 if depth is None else depth[i]
                self.sigma[i]=min(10,self.sigma[i]+.3)
                self.state[i]="MACHINE_RECOVERED"
            else:
                self.age[i]+=1; self.sigma[i]+=1
                self.state[i]="TEMPORARILY_LOST" if self.age[i]<=self.config["max_machine_age"] else "UNRESOLVED"
        self.last_frame=frame
