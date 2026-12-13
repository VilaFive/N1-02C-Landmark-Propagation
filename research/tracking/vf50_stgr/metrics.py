"""Explicit recovery denominators, common support, calibration and sequence summaries."""
from __future__ import annotations

import numpy as np

from .common import GROUPS, GROUP_NAMES


def ratio(a,b):
    return float(a/b) if b else None


def score(prediction, gt, eligible, m2, normalizer, *, selection=None, uncertainty=None):
    prediction,gt,m2 = map(np.asarray,(prediction,gt,m2))
    eligible = np.asarray(eligible,bool).copy()
    if prediction.shape != gt.shape or prediction.shape[-2:] != (50,2) or m2.shape != gt.shape:
        raise ValueError("Metric shape/semantic mismatch")
    slots = np.ones(eligible.shape,bool) if selection is None else np.asarray(selection,bool)
    valid = np.isfinite(prediction).all(-1)
    if np.isinf(prediction).any() or (np.isfinite(prediction).sum(-1)==1).any():
        raise ValueError("Malformed prediction")
    gt_valid = np.isfinite(gt).all(-1)
    eligible &= gt_valid
    error = np.linalg.norm(prediction-gt,axis=-1)
    lost = ~np.isfinite(m2).all(-1)
    recovery = valid & lost & slots
    positive = eligible & lost & slots
    negative = ~eligible & lost & slots
    tp = int((recovery & positive & (error<=5)).sum())
    wl = int((recovery & positive & (error>5)).sum())
    fa = int((recovery & negative).sum())
    pos,neg,accepted = int(positive.sum()),int(negative.sum()),int(recovery.sum())
    fn,tn = pos-tp,neg-fa
    support = eligible & valid & slots
    errors=error[support]
    scales=np.broadcast_to(np.asarray(normalizer)[...,None],eligible.shape)
    nme_mask=support & np.isfinite(scales) & (scales>0)
    precision,recall=ratio(tp,accepted),ratio(tp,pos)
    result={"eligible":int((eligible&slots).sum()),"valid":int(support.sum()),
        "coverage":ratio(int(support.sum()),int((eligible&slots).sum())),
        "pixel_mean":float(errors.mean()) if errors.size else None,
        "pixel_median":float(np.median(errors)) if errors.size else None,
        "pixel_p95":float(np.quantile(errors,.95)) if errors.size else None,
        "nme":float((error[nme_mask]/scales[nme_mask]).mean()) if nme_mask.any() else None,
        "nme_count":int(nme_mask.sum()),"normalizer_invalid_frames":int((~np.isfinite(normalizer)).sum()),
        "pck2":ratio(int((support&(error<=2)).sum()),int((eligible&slots).sum())),
        "pck5":ratio(int((support&(error<=5)).sum()),int((eligible&slots).sum())),
        "pck10":ratio(int((support&(error<=10)).sum()),int((eligible&slots).sum())),
        "lost_eligible":pos,"negative_lost":neg,"accepted_recoveries":accepted,
        "tp":tp,"fn":fn,"wrong_location":wl,"false_accept":fa,"tn":tn,
        "recovery_precision":precision,"recovery_recall":recall,
        "recovery_f1":ratio(2*tp,2*tp+wl+fa+fn),"negative_far":ratio(fa,neg),
        "false_recovery_fraction":ratio(wl+fa,accepted),"wrong_location_rate":ratio(wl,pos),
        "identity_error_rate":None,"identity_note":"No face detector/association benchmark; hard identity guards tested separately"}
    if uncertainty is not None:
        sigma=np.asarray(uncertainty)
        if sigma.shape != error.shape:
            raise ValueError("Uncertainty shape mismatch")
        u=support & np.isfinite(sigma) & (sigma>0)
        result["uncertainty_count"]=int(u.sum())
        result["uncertainty_1sigma_coverage"]=ratio(int((u&(error<=sigma)).sum()),int(u.sum()))
        # For isotropic radial error with per-axis sigma, P(r<=sigma)=1-exp(-1/2).
        result["uncertainty_calibration_error"]=abs(result["uncertainty_1sigma_coverage"]-(1-np.exp(-.5))) if u.any() else None
    return result


def detailed_scores(prediction, data, uncertainty=None):
    common = np.isfinite(prediction).all(-1) & np.isfinite(data["m2"]).all(-1)
    result=score(prediction,data["gt"],data["eligible"],data["m2"],data["normalizer"],uncertainty=uncertainty)
    result["common_nme_vs_m2"]=score(prediction,data["gt"],data["eligible"],data["m2"],data["normalizer"],selection=common)["nme"]
    result["m2_common_nme"]=score(data["m2"],data["gt"],data["eligible"],data["m2"],data["normalizer"],selection=common)["nme"]
    result["per_id"]={}
    for i in range(50):
        select=np.zeros(data["eligible"].shape,bool); select[...,i]=True
        result["per_id"][str(i)]=score(prediction,data["gt"],data["eligible"],data["m2"],data["normalizer"],selection=select)
    result["groups"]={}
    for (a,b),name in zip(GROUPS,GROUP_NAMES):
        select=np.zeros(data["eligible"].shape,bool); select[...,a:b]=True
        result["groups"][name]=score(prediction,data["gt"],data["eligible"],data["m2"],data["normalizer"],selection=select)
    errors=np.linalg.norm(prediction-data["gt"],axis=-1)
    good=np.isfinite(errors)&data["eligible"]
    result["drift_curve"]=[float(errors[t][good[t]].mean()) if good[t].any() else None for t in range(len(errors))]
    return result


def aggregate_scores(rows):
    keys=("tp","fn","wrong_location","false_accept","tn","eligible","valid","lost_eligible","negative_lost","accepted_recoveries")
    out={k:sum(r[k] for r in rows) for k in keys}
    out.update(recovery_precision=ratio(out["tp"],out["accepted_recoveries"]),
               recovery_recall=ratio(out["tp"],out["lost_eligible"]),negative_far=ratio(out["false_accept"],out["negative_lost"]),
               coverage=ratio(out["valid"],out["eligible"]),
               false_recovery_fraction=ratio(out["wrong_location"]+out["false_accept"],out["accepted_recoveries"]))
    # Clearly named sequence macro: do not silently average it as a micro statistic.
    for k in ("pixel_mean","pixel_median","pixel_p95","nme","common_nme_vs_m2","pck2","pck5","pck10"):
        values=[r[k] for r in rows if r.get(k) is not None]
        out[k+"_sequence_macro"]=float(np.mean(values)) if values else None
    return out


def bootstrap_sequences(rows, seed=17, repeats=500):
    if len(rows)<5:
        return {"status":"INSUFFICIENT_SEQUENCES"}
    rng=np.random.default_rng(seed); values={k:[] for k in ("recovery_precision","recovery_recall","negative_far")}
    for _ in range(repeats):
        a=aggregate_scores([rows[int(i)] for i in rng.integers(0,len(rows),len(rows))])
        for k in values:
            if a[k] is not None:values[k].append(a[k])
    return {"unit":"sequence","repeats":repeats,"intervals_95":{
        k:{"ci":np.quantile(v,[.025,.975]).tolist() if v else None,"defined_resamples":len(v)} for k,v in values.items()}}


def trajectory_metrics(prediction,m2,eligible):
    """Descriptive proposal survival/reappearance, never a new seed/lineage."""
    from .episodes import analyze_episodes
    valid=np.isfinite(prediction).all(-1);baseline=np.isfinite(m2).all(-1)
    records=[]
    for t in range(len(m2)):
        for i in range(50):records.append(dict(sequence="synthetic",driver="driver",generation=1,
            semantic_id=i,frame=t,lost=not bool(baseline[t,i])))
    episodes=analyze_episodes(records)
    durations=[e["last_lost"]-e["start"]+1 for e in episodes["episodes"]]
    delays=[]
    for e in episodes["episodes"]:
        i=e["identity"][-1]
        observed=np.flatnonzero(valid[e["start"]:e["last_lost"]+1,i]&eligible[e["start"]:e["last_lost"]+1,i])
        if len(observed):delays.append(int(observed[0]))
    reappeared=eligible[1:]&~eligible[:-1]&~baseline[1:]
    return {"analyzer":"episodes-v2","baseline_first_losses":episodes["first_loss"],"baseline_carried_loss_slots":episodes["carried_loss"],
            "baseline_loss_duration_mean":float(np.mean(durations)) if durations else None,
            "baseline_loss_duration_max":max(durations) if durations else None,
            "recovery_latency_frames_mean":float(np.mean(delays)) if delays else None,
            "episodes_with_proposal":len(delays),"reappearance_eligible":int(reappeared.sum()),
            "reappearance_proposal_rate":ratio(int((reappeared&valid[1:]).sum()),int(reappeared.sum())),
            "note":"Reappearance measures proposal availability, not correctness; no propagation of recovered points"}
