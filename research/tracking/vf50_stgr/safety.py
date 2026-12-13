"""Research proposal gate; it never edits baseline coordinates, seed or native labels."""
from __future__ import annotations

from collections import deque
import copy

import numpy as np


def recovery_gate(m2, base, residual, scale, evidence, confidence, sigma, *, threshold=1.,
                  sigma_limit=float("inf"), enabled=False, anchor_visibility=None, image_gate=True):
    m2=np.asarray(m2); base=np.asarray(base)
    if m2.shape != (50,2) or base.shape != (50,2):
        raise ValueError("VF50 slot mismatch")
    result=m2.copy(); accepted=np.zeros(50,bool)
    if not enabled or not np.isfinite(scale) or scale<=1:
        return result,accepted
    arrays=[np.asarray(a) for a in (residual,evidence,confidence,sigma)]
    residual,evidence,confidence,sigma=arrays
    if residual.shape!=(50,2) or evidence.shape!=(50,4) or confidence.shape!=(50,) or sigma.shape!=(50,):
        raise ValueError("Model output shape mismatch")
    lost=~np.isfinite(m2).all(-1)
    candidate=base+residual*scale
    valid=np.isfinite(candidate).all(-1) & np.isfinite(residual).all(-1)
    valid &= np.isfinite(confidence)&np.isfinite(sigma)&(sigma>=0)
    valid &= (candidate[:,0]>=0)&(candidate[:,0]<256)&(candidate[:,1]>=0)&(candidate[:,1]<192)
    valid &= (np.abs(residual)<=.5).all(-1)&(confidence>=threshold)&(sigma<=sigma_limit)
    if image_gate:
        valid &= (evidence[:,3]>0)&(evidence[:,0]>=.3)&(evidence[:,1]>=.005)&(evidence[:,2]>=.008)
    if anchor_visibility is not None:
        valid &= np.asarray(anchor_visibility)!=2
    accepted=lost&valid
    result[accepted]=candidate[accepted]
    return result,accepted


class RecoverySession:
    """Bounded causal cache; context changes discard all unconfirmed proposals."""
    def __init__(self, window=8):
        if window not in (4,8,16,32):
            raise ValueError("Unsupported temporal window")
        self.window=window; self.history=deque(maxlen=window); self.context=None; self.frame=None

    def reset(self):
        self.history.clear(); self.context=None; self.frame=None

    def append(self, features, context, frame, *, cancelled=False):
        if cancelled:
            self.reset(); return None
        if not isinstance(context,tuple) or len(context)!=5:
            self.reset(); raise ValueError("Missing lineage")
        if context!=self.context or (self.frame is not None and frame!=self.frame+1):
            self.reset()
        self.context,self.frame=context,frame
        self.history.append(np.asarray(features).copy())
        return np.stack(self.history)
