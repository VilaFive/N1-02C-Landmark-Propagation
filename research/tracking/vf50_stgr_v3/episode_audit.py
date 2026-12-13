"""Post-hoc long-term metrics including drift errors AND missing predictions.

The legacy episode helper's drift mean conditions on correct hits. These extra
metrics explicitly include every eligible slot after first correct recovery.
"""
import numpy as np


def audit(prediction, data):
    prediction=np.asarray(prediction)
    valid=np.isfinite(prediction).all(-1)
    baseline=np.isfinite(data["m2"]).all(-1)
    eligible=data["eligible"]
    error=np.linalg.norm(prediction-data["gt"],axis=-1)
    correct=valid&eligible&(error<=5)
    after=np.zeros_like(eligible)
    delays=[];reappears=0;resolved=0;transitions=0
    for i in range(50):
        for start in np.flatnonzero(~baseline[1:,i]&baseline[:-1,i])+1:
            ends=np.flatnonzero(baseline[start:,i])
            end=int(start+ends[0]) if len(ends) else len(prediction)
            hit=np.flatnonzero(correct[start:end,i])
            if len(hit):
                first=int(start+hit[0]);after[first:end,i]=eligible[first:end,i]
                transitions+=int((correct[first:end-1,i]&eligible[first+1:end,i]&~correct[first+1:end,i]).sum())
        for start in np.flatnonzero(eligible[1:,i]&~eligible[:-1,i]&~baseline[1:,i])+1:
            reappears+=1
            ends=np.flatnonzero(~eligible[start:,i])
            end=int(start+ends[0]) if len(ends) else len(prediction)
            hit=np.flatnonzero(correct[start:end,i])
            if len(hit):resolved+=1;delays.append(int(hit[0]))
    supported=after&valid
    values=error[supported]
    return {"post_recovery_eligible_slots":int(after.sum()),"post_recovery_valid_slots":int(supported.sum()),
        "post_recovery_missing_slots":int((after&~valid).sum()),
        "post_recovery_wrong_location_slots":int((after&valid&(error>5)).sum()),
        "post_recovery_error_mean_supported_px":float(values.mean()) if len(values) else None,
        "post_recovery_error_p95_supported_px":float(np.quantile(values,.95)) if len(values) else None,
        "post_recovery_error_max_supported_px":float(values.max()) if len(values) else None,
        "correct_to_unresolved_or_wrong_transitions":transitions,
        "reappearance_events":reappears,"reappearance_events_eventually_correct":resolved,
        "time_from_eligible_reappearance_to_correct_mean":float(np.mean(delays)) if delays else None,
        "time_from_eligible_reappearance_to_correct_max":max(delays) if delays else None,
        "unresolved_reappearance_events":reappears-resolved,
        "note":"No interpolation/coordinate filling. Supported drift includes errors >5px; missing slots reported separately, not assigned zero error."}
