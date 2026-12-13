"""Prepared IO adapter boundary only. No install, hub load, download or inference.

50 query rows retain seed semantic order. Provider visibility stays research
evidence, never BP1 visibility. Offline execution has no entry point here.
"""
import numpy as np
from ..vf50_stgr.common import validate_xy


def queries(seed, width, height, provider):
    validate_xy(seed,width,height,allow_missing=False)
    xy=np.asarray(seed,np.float32)
    if provider=="cotracker3-online":
        return np.concatenate((np.zeros((50,1),np.float32),xy),1)[None]  # B,N,(t,x,y)
    if provider=="tapir-causal":
        return np.concatenate((np.zeros((50,1),np.float32),xy[:,::-1]),1)[None]  # B,N,(t,y,x)
    raise PermissionError("Only prepared causal query adapters; no offline execution")


def inference(*args,**kwargs):
    raise PermissionError("BLOCKED: approved local source/weights/license receipt and measured causal API adapter required; no external model loaded")
