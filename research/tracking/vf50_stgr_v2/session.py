"""Online research cascade: geometry -> search -> rank -> exact evidence -> QC.

M2 is an immutable baseline. Predictions and machine references never become seeds.
"""
from __future__ import annotations

from collections import Counter
from dataclasses import replace
import json
from pathlib import Path
import time

import numpy as np

from ..vf50_stgr.common import canonical_hash, validate_xy
from . import VERSION
from .geometry import Candidate, candidates, in_bounds
from .matching import exact_evidence, evidence_passes, search, reacquire
from .memory import ShapeMemory, Reference, TemporalState

PROTOCOL=json.loads(Path(__file__).with_name("protocol.json").read_text())
METHODS=("G1","G2","G3","G4","G5","TEMPORAL","REFERENCE","GLOBAL")
FEATURES=("residual","condition","support","uncertainty","age","ncc","margin","texture",
          "reciprocal","local_consistency",*METHODS)


def feature_vector(c,frame):
    e=c.evidence or {}
    return np.array([c.residual/5,min(c.condition,1e5)/1e5,len(c.support)/50,c.uncertainty/10,
        (frame-c.reference_frame)/120,e.get("ncc",0),e.get("margin",0),e.get("texture",0),
        (e.get("reciprocal_error") if e.get("reciprocal_error") is not None else 10)/10,
        (c.local_consistency if c.local_consistency is not None else 10)/10,
        *[float(c.method==m) for m in METHODS]],np.float32)


class RecoveryV2:
    def __init__(self,gray,seed,identity,*,config=None,seed_visibility=None,methods=None,model=None,threshold=0.,residual=False):
        self.config=json.loads(json.dumps(config or PROTOCOL))
        h,w=np.asarray(gray).shape; validate_xy(seed,w,h)
        if not np.isfinite(gray).all() or self.config["memory"]["max_references"]<1:
            raise ValueError("Invalid pixels/config")
        self.memory=ShapeMemory(gray,seed,identity,self.config["memory"])
        self.temporal=TemporalState(self.config["memory"])
        self.identity=tuple(identity); self.frame=-1; self.shape=(h,w)
        self.methods=methods or METHODS; self.model=model; self.threshold=threshold; self.residual=residual
        self.visibility=np.full(50,3) if seed_visibility is None else np.asarray(seed_visibility).copy()
        if self.visibility.shape!=(50,) or not np.isin(self.visibility,[0,1,2,3]).all():
            raise ValueError("Invalid seed visibility")
        self.config_hash=canonical_hash(self.config)
        self.closed=False

    def invalidate(self):
        self.memory.invalidate(); self.closed=True

    def step(self,gray,m2,identity,frame,*,native_ids=(),cancelled=False,collect=False):
        started=time.perf_counter()
        if cancelled or tuple(identity)!=self.identity:
            self.invalidate()
        if self.closed:
            raise ValueError("Cancelled/stale; explicit reseed required")
        gray=np.asarray(gray); m2=np.array(m2,float,copy=True)
        if gray.shape!=self.shape or not np.isfinite(gray).all() or frame!=self.frame+1:
            self.invalidate(); raise ValueError("Invalid pixels/nonadjacent frame")
        h,w=gray.shape; valid=validate_xy(m2,w,h); result=m2.copy(); proposals={}; rejected=Counter(); rows=[]
        root=self.memory.root
        if frame==0:
            self.temporal.update(m2,result,frame); self.frame=frame
            return {"prediction":result,"proposals":{},"rejections":{},"rows":[],"milliseconds":0.,"state":self.temporal.state.copy()}
        references=self.memory.select(frame)
        scale=float(np.linalg.norm((root.xy[14]+root.xy[18]-root.xy[22]-root.xy[26])/2))
        if not np.isfinite(scale) or scale<=1:
            rejected["invalid_normalization"]+=int((~valid).sum())
            self.temporal.update(m2,result,frame); self.frame=frame
            return {"prediction":result,"proposals":{},"rejections":dict(rejected),"rows":[],"milliseconds":(time.perf_counter()-started)*1000,"state":self.temporal.state.copy()}
        caches={r.frame:{} for r in references}; prediction=self.temporal.predict()
        registration=None
        if valid.sum()<6 and "GLOBAL" in self.methods:
            registration=reacquire(root.gray,gray,root.xy)
        # Shadow-only M2 audit: no coordinate is overwritten even when suspicious.
        shadow=[]
        for i in np.flatnonzero(valid):
            if np.isfinite(prediction[i]).all() and np.linalg.norm(m2[i]-prediction[i])>5:
                shadow.append({"semantic_id":int(i),"reason":"temporal_disagreement"})
        for i in np.flatnonzero(~valid):
            if i in native_ids or self.visibility[i]==2:
                rejected["native_precedence" if i in native_ids else "seed_outside_guard"]+=1
                continue
            generated=[]
            # New candidate generation is attempted EVERY frame, regardless of
            # previous loss duration; memory expiry never makes loss absorbing.
            usable_references=[ref for ref in references if np.isfinite(ref.xy[i]).all()]
            chosen_references=usable_references[:1]
            # New M2 keyframes can lack precisely the slot we are recovering.
            # Keep the immutable human reference eligible even when two recent
            # observations overlap in age. Never replace it with missing xy.
            if np.isfinite(root.xy[i]).all() and all(ref.frame!=root.frame for ref in chosen_references):
                chosen_references.append(root)
            for ref in chosen_references:
                options=candidates(ref.xy,m2,i,w,h,methods=[m for m in self.methods if m.startswith("G") and m!="GLOBAL"],cache=caches[ref.frame])
                for c in options:
                    c.source=ref.kind; c.reference_frame=ref.frame; c.depth=ref.depth
                    c.uncertainty+=ref.uncertainty
                    c.lineage={"root":self.identity[3],"reference":ref.frame,"support_source":"m2-current"}
                    generated.append((c,ref))
            if np.isfinite(prediction[i]).all() and "TEMPORAL" in self.methods:
                generated.append((Candidate(prediction[i].copy(),"TEMPORAL",(),0.,1.,self.temporal.sigma[i],
                    reference_frame=root.frame,depth=int(self.temporal.depth[i])+1),root))
            if registration is not None:
                generated.append((Candidate(root.xy[i]+registration["offset"],"GLOBAL",(),1-registration["ncc"],1.,2.,reference_frame=0),root))
            if not generated:
                rejected["insufficient_anchors" if valid.sum()<4 else "no_base"]+=1
                continue
            # Budget: expensive pixel search only for distinct geometry locations.
            # Equal anchors/nearby methods are correlated evidence, never extra votes.
            distinct=[]
            for c,ref in sorted(generated,key=lambda row:row[0].uncertainty):
                if not any(ref.frame==r.frame and np.linalg.norm(c.xy-other.xy)<.6 for other,r in distinct):
                    distinct.append((c,ref))
            finalists=[]
            for c,ref in distinct[:4]:
                c.identity=self.identity; c.frame=frame
                base=c.xy.copy()
                refined=search(ref.gray,gray,ref.xy[i],base,c.uncertainty,frame-ref.frame,scale,
                               max_radius=self.config["matching"]["max_radius"])
                if refined is None:
                    rejected["poor_texture"]+=1; continue
                c=replace(c,xy=refined)
                c.local_consistency=float(np.linalg.norm(refined-base))
                c.evidence=exact_evidence(ref.gray,gray,ref.xy[i],c.xy,identity=self.identity,frame=frame,reference_frame=ref.frame)
                if c.evidence is None:
                    rejected["poor_texture"]+=1; continue
                features=feature_vector(c,frame)
                accept_score=1.; delta=np.zeros(2); sigma=0.
                if self.model is not None:
                    accept_score,delta,sigma=self.model(features)
                if collect:
                    rows.append({"semantic_id":int(i),"features":features,"xy":c.xy.copy(),"method":c.method,
                                 "support":c.support,"reference":ref.frame,"safe":bool(
                                     in_bounds(c.xy,w,h) and c.depth<=self.config["memory"]["max_dependency_depth"] and
                                     c.uncertainty<=8 and c.local_consistency<=max(3.,min(8.,2*c.uncertainty)) and
                                     evidence_passes(c.evidence,c.xy,self.identity,frame,ref.frame,self.config["matching"])),
                                 "quality":c.evidence["ncc"]+c.evidence["margin"]-.015*c.uncertainty})
                if self.residual:
                    if not np.isfinite(delta).all() or np.linalg.norm(delta)>3:
                        rejected["uncertainty_rejection"]+=1; continue
                    c=replace(c,xy=c.xy+delta)
                    # Mandatory re-measurement AFTER residual. Old peak score is
                    # never used to accept the new coordinate.
                    c.evidence=exact_evidence(ref.gray,gray,ref.xy[i],c.xy,identity=self.identity,frame=frame,reference_frame=ref.frame)
                if not in_bounds(c.xy,w,h):
                    rejected["out_of_frame"]+=1; continue
                if not np.isfinite([accept_score,sigma]).all() or accept_score<self.threshold or (self.model is not None and self.threshold>=1):
                    rejected["rejection_head_rejection"]+=1; continue
                if c.depth>self.config["memory"]["max_dependency_depth"] or c.uncertainty+sigma>8:
                    rejected["uncertainty_rejection"]+=1; continue
                if not evidence_passes(c.evidence,c.xy,self.identity,frame,ref.frame,self.config["matching"]):
                    rejected["ambiguous_image_matching"]+=1; continue
                # Don't turn the uncertainty search envelope into permission for
                # an unconstrained jump to another semantic contour.
                if c.local_consistency>max(3.,min(8.,2*c.uncertainty)):
                    rejected["incorrect_global_transform"]+=1; continue
                quality=c.evidence["ncc"]+c.evidence["margin"]-.015*c.uncertainty
                finalists.append((quality,c))
            if not finalists:
                rejected["unresolved"]+=1; continue
            finalists.sort(key=lambda row:row[0],reverse=True)
            best=finalists[0][1]
            conflicting=[c for q,c in finalists[1:] if np.linalg.norm(c.xy-best.xy)>4 and abs(q-finalists[0][0])<.08]
            if conflicting:
                rejected["candidate_disagreement"]+=1; continue
            # Select an actual image-validated candidate, never average conflicts.
            result[i]=best.xy; proposals[int(i)]=best
        self.temporal.update(m2,result,frame,depth=np.array([proposals[i].depth+1 if i in proposals else 0 for i in range(50)]))
        if frame%8==0 and valid.sum()>=20:
            # Independent M2 observations only. Machine references are supported
            # by the bank API but NOT automatically promoted by this session.
            self.memory.add(Reference(frame,gray,m2,"m2-observation",self.identity,float(valid.mean()),.5,0))
        self.frame=frame
        return {"prediction":result,"proposals":proposals,"rejections":dict(rejected),"rows":rows,
                "state":self.temporal.state.copy(),"shadow_m2":shadow,
                "milliseconds":(time.perf_counter()-started)*1000,"version":VERSION,"config_hash":self.config_hash}
