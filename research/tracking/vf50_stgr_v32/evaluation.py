"""Post-inference identity, oracle and continuous-run scoring, never a policy."""
import numpy as np


def ratio(a, b):
    return float(a / b) if b else None


def runs(mask):
    mask = np.asarray(mask, bool)
    starts = np.flatnonzero(mask & ~np.r_[False, mask[:-1]])
    ends = np.flatnonzero(mask & ~np.r_[mask[1:], False])
    return list(zip(starts.tolist(), ends.tolist()))


def identity_metrics(pred, data, centers=None):
    valid = np.isfinite(pred).all(-1)
    lost = ~np.isfinite(data["m2"]).all(-1)
    accepted = valid & lost
    driver = data["gt"]
    other = data["other"]
    with np.errstate(invalid="ignore"):
        own_dist = np.linalg.norm(pred[..., None, :] - driver[:, None], axis=-1)
        other_dist = np.linalg.norm(pred[..., None, :] - other[:, None], axis=-1)
    own_nearest = np.where(np.isfinite(own_dist), own_dist, np.inf).min(-1)
    other_nearest = np.where(np.isfinite(other_dist), other_dist, np.inf).min(-1)
    present = np.isfinite(other).all(-1).any(-1)
    ambiguous = accepted & (other_nearest <= 5) & (own_nearest <= 5)
    wrong = accepted & (other_nearest <= 5) & (own_nearest > 5)
    # Region-level assignment catches predictions between distractor landmarks too.
    region_wrong = np.zeros_like(wrong)
    for t in range(len(pred)):
        op = other[t][np.isfinite(other[t]).all(-1)]
        dp = driver[t][np.isfinite(driver[t]).all(-1)]
        if len(op) < 3:
            continue
        center = op.mean(0)
        scale = np.maximum(np.ptp(op, axis=0) * .65, 5)
        inside_other = (((pred[t] - center) / scale) ** 2).sum(-1) <= 1
        if len(dp) >= 3:
            dc, ds = dp.mean(0), np.maximum(np.ptp(dp, axis=0) * .65, 5)
            inside_driver = (((pred[t] - dc) / ds) ** 2).sum(-1) <= 1
        else:
            inside_driver = np.zeros(50, bool)
        region_wrong[t] = accepted[t] & inside_other & ~inside_driver
    wrong |= region_wrong
    semantic_error = np.linalg.norm(pred - driver, axis=-1)
    semantic_swap = accepted & (own_nearest <= 5) & (semantic_error > 5) & ~wrong
    wrong_frame = wrong.any(-1)
    association_eligible = np.isfinite(driver).all(-1).any(-1)
    assigned = np.zeros(len(pred), int)
    face_correct, face_wrong = 0, 0
    if centers is not None:
        for t, center in enumerate(centers):
            if center is None:
                continue
            dp = driver[t][np.isfinite(driver[t]).all(-1)]
            op = other[t][np.isfinite(other[t]).all(-1)]
            own = np.linalg.norm(np.asarray(center) - dp.mean(0)) if len(dp) else np.inf
            alt = np.linalg.norm(np.asarray(center) - op.mean(0)) if len(op) else np.inf
            if own <= 8 and alt <= 8:
                assigned[t] = 3
            elif own <= 8:
                assigned[t] = 1
                face_correct += 1
            elif alt <= 8:
                assigned[t] = 2
                face_wrong += 1
    observed = assigned[(assigned == 1) | (assigned == 2)]
    switches = int((observed[1:] != observed[:-1]).sum()) if len(observed) else 0
    correct_runs = runs(assigned == 1)
    return {"accepted_proposals": int(accepted.sum()), "distractor_frames": int(present.sum()),
        "distractor_lost_slots": int((lost & present[:, None]).sum()),
        "accepted_during_distractor": int((accepted & present[:, None]).sum()),
        "ambiguous_overlap_accepted": int(ambiguous.sum()), "wrong_face_any_semantic": int(wrong.sum()),
        "wrong_face_region": int(region_wrong.sum()), "wrong_face_frames": int(wrong_frame.sum()),
        "same_face_semantic_swaps": int(semantic_swap.sum()),
        "eye_semantic_swaps_per_id": {str(i): int(semantic_swap[:, i].sum()) for i in range(14, 30)},
        "lip_semantic_swaps_per_id": {str(i): int(semantic_swap[:, i].sum()) for i in range(30, 50)},
        "wrong_driver_episodes": len(runs(wrong_frame)),
        "wrong_face_rate_accepted": ratio(int(wrong.sum()), int(accepted.sum())),
        "wrong_face_rate_distractor_unambiguous": ratio(int(wrong.sum()), int((accepted & present[:, None] & ~ambiguous).sum())),
        "face_association_eligible_frames": int(association_eligible.sum()), "face_association_correct": face_correct,
        "face_association_wrong": face_wrong, "face_association_recall": ratio(face_correct, int(association_eligible.sum())),
        "association_observed_frames": int((assigned != 0).sum()), "association_ambiguous_frames": int((assigned == 3).sum()),
        "track_identity_switches": switches, "identity_fragmentation": max(0, len(correct_runs) - 1),
        "distractor_only_frames": int((present & ~association_eligible).sum()),
        "distractor_only_rejected_frames": int((present & ~association_eligible & ~accepted.any(-1)).sum()),
        "association_definition": "center within 8px of all-slot face center, ambiguous if both; region error uses target bounding ellipse; metrics are synthetic operational definitions"}


def continuous_metrics(pred, data):
    lost = ~np.isfinite(data["m2"]).all(-1)
    error = np.linalg.norm(pred - data["gt"], axis=-1)
    eligible = data["eligible"] & lost
    good = eligible & (error <= 5)
    durations, delays, reloss, drift = [], [], 0, 0
    episodes, unrecovered = 0, 0
    for i in range(50):
        for start, end in runs(good[:, i]):
            durations.append(end - start + 1)
            if end + 1 < len(good) and eligible[end + 1, i]:
                reloss += 1
        for start, end in runs(eligible[:, i]):
            episodes += 1
            found = np.flatnonzero(good[start:end + 1, i])
            if len(found):
                delays.append(int(found[0]))
            else:
                unrecovered += 1
        drift += int((eligible[:, i] & np.isfinite(error[:, i]) & (error[:, i] > 5)).sum())
    return {"continuous_correct_runs": len(durations), "continuous_duration_max": max(durations, default=0),
        "continuous_duration_mean": float(np.mean(durations)) if durations else None,
        "reloss_after_correct_run": reloss, "drift_slots": drift, "eligible_episodes": episodes,
        "episodes_never_recovered": unrecovered, "time_to_recovery_mean": float(np.mean(delays)) if delays else None,
        "unresolved_eligible": int((eligible & ~good).sum()), "time_unit": "consecutive actual frames"}


def candidate_counts(out, target, eligible, lost):
    counts = {k: 0 for k in ("lost_eligible", "global_raw_oracle", "global_subpixel_oracle", "all_candidate_oracle", "correct_face_candidate_oracle", "semantic_candidate_oracle", "safe_candidate_oracle")}
    face = out.get("face", {})
    hypotheses = face.get("hypotheses", [])
    for i in np.flatnonzero(eligible & lost):
        counts["lost_eligible"] += 1
        rows = out["candidates"][i]
        global_rows = out.get("global_candidates", out["candidates"])[i]
        counts["global_raw_oracle"] += int(any(np.linalg.norm(np.asarray(c["raw"]) - target[i]) <= 5 for c in global_rows))
        counts["global_subpixel_oracle"] += int(any(np.linalg.norm(np.asarray(c["xy"]) - target[i]) <= 5 for c in global_rows))
        correct = [c for c in rows if np.linalg.norm(np.asarray(c["xy"]) - target[i]) <= 5]
        counts["all_candidate_oracle"] += bool(correct)
        face_correct = []
        for c in correct:
          for face_id, h in enumerate(hypotheses):
            if c.get("face_hypothesis") is not None and c["face_hypothesis"] != face_id:
                continue
            from .association import apply
            shape = apply(h["matrix"], out["seed"])
            support = np.isfinite(target).all(-1) & eligible
            if (support.any() and np.median(np.linalg.norm(shape[support] - target[support], axis=-1)) <= 8
                    and np.linalg.norm(np.asarray(c["xy"]) - shape[i]) <= 9):
                face_correct.append(c)
                break
        counts["correct_face_candidate_oracle"] += bool(face_correct)
        semantic = [c for c in face_correct if c["image_evidence"].get("contour", {}).get("compatible", False)]
        counts["semantic_candidate_oracle"] += bool(semantic)
        counts["safe_candidate_oracle"] += any(c["safe_image"] for c in semantic)
    return {k: int(v) for k, v in counts.items()}
