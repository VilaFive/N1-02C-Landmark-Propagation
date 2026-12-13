"""Causal repeated root-image re-detection, bounded machine hypotheses and QC.

The immutable human image independently revalidates every accepted hypothesis.
No machine reference promotion and no M2-valid overwrite. Browser integration is
deliberately deferred until the development candidate/risk gates are met.
"""
import numpy as np

from ..vf50_stgr.common import validate_xy
from ..vf50_stgr_v2.geometry import _fit, transform
from ..vf50_stgr_v21.temporal import LandmarkMemory
from .correspondence import Matcher
from .data import CONFIG


class ImageSession:
    def __init__(self, model, reference, seed, identity):
        if model is None:
            raise ValueError("Missing model; no silent fallback")
        if len(identity)!=5 or any(x is None or x=="" for x in identity):
            raise ValueError("Incomplete identity/revision")
        self.height,self.width = np.asarray(reference).shape[:2]
        validate_xy(seed,self.width,self.height,allow_missing=False)
        self.seed = np.array(seed,copy=True)
        self.identity = tuple(identity)
        self.matcher = Matcher(model,reference,seed)
        self.memory = LandmarkMemory()
        self.frame = 0
        self.closed = False
        for i,p in enumerate(seed):
            self.memory.observe(i,p.tolist(),0,source="m2",independent=True)

    def invalidate(self):
        self.closed = True
        self.matcher = None

    def step(self, image, m2, identity, frame, *, native_ids=(), seed_outside=(), cancelled=False):
        if self.closed or cancelled or tuple(identity)!=self.identity or frame!=self.frame+1:
            self.invalidate()
            raise ValueError("Cancelled/stale/reseed/revision; create a new session")
        if np.asarray(image).shape[:2] != (self.height,self.width):
            self.invalidate()
            raise ValueError("Dimensions changed")
        valid = validate_xy(m2,self.width,self.height)
        m2 = np.asarray(m2)
        prediction = m2.copy()
        # Whole-image matching runs even if all fifty production M2 points are lost.
        candidates = self.matcher.candidates(image,frame)
        pose = _fit(self.seed[valid],m2[valid],"similarity") if valid.sum()>=3 else None
        expected = transform(pose,self.seed) if pose is not None else None
        accepted,shadow = [],[]
        for i,options in enumerate(candidates):
            for c in options:
                c["lineage"] = {"identity":list(self.identity),"human_seed_hash":self.identity[3],
                    "reference_frame":0,"machine_hypothesis":True,"depth":1}
                c["image_evidence"]["identity"] = list(self.identity)
                c["geometry_support"] = int(valid.sum()) if pose is not None else 0
                c["safe"] = bool(c["safe_image"] and (expected is None or np.linalg.norm(np.asarray(c["xy"])-expected[i])<=8))
            if valid[i]:
                if options[0]["safe_image"] and np.linalg.norm(m2[i]-options[0]["xy"])>5:
                    shadow.append({"semantic_id":i,"reason":"image_disagreement","candidate":options[0]["xy"]})
                self.memory.observe(i,m2[i].tolist(),frame,source="m2")
                continue
            if i in native_ids or i in seed_outside:
                self.memory.fail(i,frame)
                continue
            safe = [c for c in options[:CONFIG["candidate"]["shortlist"]] if c["safe"]]
            if not safe:
                self.memory.fail(i,frame)
                continue
            c = safe[0]
            # This reset comes from the immutable human-reference pixels. The
            # previous machine coordinate alone can never reset the evidence age.
            self.memory.observe(i,c["xy"],frame,source="human-reference",independent=True,
                reference=0,sigma=1+4*c["uncertainty"]["normalized_entropy"])
            prediction[i] = c["xy"]
            accepted.append({**c,"visibility":"unknown","autoApply":False})
        self.frame = frame
        return {"prediction":prediction,"candidates":candidates,"accepted":accepted,"shadow":shadow,
            "state":self.memory.points,"production_enabled":False}
