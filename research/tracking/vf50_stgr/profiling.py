"""CPU inference, Windows process memory and explicit matrix-operation FLOP accounting."""
import ctypes
import time

import numpy as np
import torch

from .engine import load_model


def process_memory():
    if not hasattr(ctypes,"windll"):
        return {"peak_working_set_bytes":None,"note":"Windows process counter unavailable"}
    class Counters(ctypes.Structure):
        _fields_=[("cb",ctypes.c_ulong),("faults",ctypes.c_ulong)]+[
            (name,ctypes.c_size_t) for name in ("peak_wset","wset","peak_paged","paged","peak_nonpaged","nonpaged","pagefile","peak_pagefile","private")]
    counters=Counters();counters.cb=ctypes.sizeof(counters)
    handle=ctypes.windll.kernel32.GetCurrentProcess()
    ctypes.windll.psapi.GetProcessMemoryInfo.argtypes=[ctypes.c_void_p,ctypes.c_void_p,ctypes.c_ulong]
    if not ctypes.windll.psapi.GetProcessMemoryInfo(handle,ctypes.byref(counters),counters.cb):
        return {"peak_working_set_bytes":None,"note":"Process counter read failed"}
    return {"peak_working_set_bytes":int(counters.peak_wset),"working_set_bytes":int(counters.wset),"private_bytes":int(counters.private)}


def matrix_flops(config,window,channels=74):
    h,n,t=config.hidden,50,window
    flops=2*t*n*((channels+config.embedding)*h+2*h*h+12*h)
    if config.spatial!="none":
        flops+=config.depth*(6*t*n*h*h+2*t*n*n*h)
        if config.spatial=="gat":flops+=config.depth*8*t*n*h
    if config.temporal in ("gru","tcn"):flops+=12*t*n*h*h
    elif config.temporal=="transformer":flops+=16*t*n*h*h+4*n*t*t*h
    return {"matrix_flops_per_window":int(flops),"counting":"multiply/add=2 FLOPs; dense PyTorch graph matmul, excludes activations, masks, softmax and feature extraction; not full-model FLOPs"}


@torch.no_grad()
def profile_cpu(checkpoint,features,window=8):
    torch.set_num_threads(2)
    begin=time.perf_counter();model,state=load_model(checkpoint,"cpu")
    load_ms=(time.perf_counter()-begin)*1000
    x=torch.from_numpy(np.asarray(features[-window:])[None])
    before=process_memory();begin=time.perf_counter();model(x);cold_ms=(time.perf_counter()-begin)*1000
    times=[]
    for _ in range(120):
        begin=time.perf_counter();model(x);times.append((time.perf_counter()-begin)*1000)
    after120=process_memory()
    for _ in range(240):model(x)
    after360=process_memory()
    return {"runtime":f"PyTorch {torch.__version__} CPU/2 threads","parameters":model.parameter_count,
            "model_load_ms":load_ms,"cold_ms":cold_ms,"p50_ms":float(np.median(times)),"p95_ms":float(np.quantile(times,.95)),
            "sequence120_ms":sum(times),"before":before,"after120":after120,"after360":after360,
            "feature_extraction_included":False,**matrix_flops(model.config,window)}
