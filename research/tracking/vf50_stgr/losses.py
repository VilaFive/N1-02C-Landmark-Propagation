"""Individually masked multitask losses; empty support remains differentiable."""
from __future__ import annotations

import torch
from torch.nn import functional as F

from .common import topology

DEFAULT_WEIGHTS = {"position":10.,"residual":1.,"geometry":.2,"temporal":.2,
                   "visibility":.15,"uncertainty":.02,"rejection":1.}


def masked_mean(value, mask):
    while mask.ndim < value.ndim:
        mask = mask.unsqueeze(-1)
    mask = mask.expand_as(value)
    return torch.where(mask,value,torch.zeros_like(value)).sum()/mask.sum().clamp_min(1)


def rejection_targets(batch):
    base_valid = torch.isfinite(batch["base"]).all(-1)
    error = torch.linalg.vector_norm(torch.nan_to_num(batch["base"]-batch["gt"]),dim=-1)
    target = torch.ones_like(batch["visibility"])
    target[batch["eligible"] & (error <= 5)] = 0
    target[~batch["eligible"]] = 2
    target[~batch["eligible"] & (batch["visibility"] == 0)] = 4
    target[~base_valid | (batch["evidence"][...,3] == 0)] = 3
    return target


def multitask_loss(output, batch, weights=None, class_weights=None):
    weights = {**DEFAULT_WEIGHTS,**(weights or {})}
    scale_good = torch.isfinite(batch["scale"]) & (batch["scale"] > 1)
    scale = torch.nan_to_num(batch["scale"],nan=1.)[:,:,None,None].clamp_min(1)
    base_good = torch.isfinite(batch["base"]).all(-1)
    observed = torch.isfinite(batch["m2"]).all(-1)
    time = batch["score_mask"][:,:,None]
    gt_good = torch.isfinite(batch["gt"]).all(-1)
    coordinate_mask = time & base_good & gt_good & batch["eligible"] & ~observed & scale_good[:,:,None]
    base,gt = torch.nan_to_num(batch["base"]),torch.nan_to_num(batch["gt"])
    prediction = base+output["residual"]*scale
    residual_target = (gt-base)/scale
    losses = {}
    losses["position"] = masked_mean(F.smooth_l1_loss(prediction/256,gt/256,reduction="none"),coordinate_mask)
    losses["residual"] = masked_mean(F.smooth_l1_loss(output["residual"],residual_target,reduction="none"),coordinate_mask)
    nll = .5*(output["log_variance"]+torch.exp(-output["log_variance"])*(output["residual"]-residual_target).square())
    losses["uncertainty"] = masked_mean(nll,coordinate_mask)
    hybrid = torch.where(observed[...,None],torch.nan_to_num(batch["m2"]),prediction)
    point_mask = time & gt_good & (observed | base_good) & batch["eligible"] & scale_good[:,:,None]
    edges = torch.tensor(topology()[1],device=gt.device)
    a,b = edges[:,0],edges[:,1]
    edge_mask = point_mask[...,a]&point_mask[...,b]&(~observed[...,a]|~observed[...,b])
    edge_error = ((hybrid[...,a,:]-hybrid[...,b,:])-(gt[...,a,:]-gt[...,b,:]))/scale
    losses["geometry"] = masked_mean(F.smooth_l1_loss(edge_error,torch.zeros_like(edge_error),reduction="none"),edge_mask)
    difference = (hybrid-gt)/scale
    velocity = difference[:,1:]-difference[:,:-1]
    motion_mask = point_mask[:,1:]&point_mask[:,:-1]
    losses["temporal"] = masked_mean(F.smooth_l1_loss(velocity,torch.zeros_like(velocity),reduction="none"),motion_mask)
    if difference.shape[1] > 2:
        accel = velocity[:,1:]-velocity[:,:-1]
        losses["temporal"] = losses["temporal"]+masked_mean(accel.abs(),motion_mask[:,1:]&motion_mask[:,:-1])*.25
    visibility_mask = time & (batch["visibility"] < 3)
    vis_loss = F.cross_entropy(output["visibility"].reshape(-1,3),batch["visibility"].clamp(0,2).reshape(-1),reduction="none").reshape_as(visibility_mask)
    losses["visibility"] = masked_mean(vis_loss,visibility_mask)
    rej_mask = time & ~observed
    rej_loss = F.cross_entropy(output["rejection"].reshape(-1,5),rejection_targets(batch).reshape(-1),
                              weight=class_weights,reduction="none").reshape_as(rej_mask)
    losses["rejection"] = masked_mean(rej_loss,rej_mask)
    total = sum(weights[k]*v for k,v in losses.items())
    if not torch.isfinite(total):
        raise FloatingPointError("Non-finite multitask loss")
    return total,losses
