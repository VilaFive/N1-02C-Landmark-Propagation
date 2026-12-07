"""Synthetic benchmark for the VF50 geometry validator (VF-044).

Compares four methods on identical synthetic data:
  ratio       distance ratios r_ij = |p_i - p_j| / d to the anchors (no alignment)
  ls_all      plain Procrustes (least-squares similarity on every point) + residual
  robust_res  robust anchor similarity (deterministic RANSAC) + residual only
  full        robust similarity + region rules (proposed prototype)

Point-level counts per scenario: TP = corrupted IDs flagged, FN = corrupted IDs
not flagged, FP = clean IDs flagged. Seeds 0-199 = dev (used while writing the
rules), seeds 1000-1399 = test (reported). Usage:
    python run_experiment.py            # writes synthetic_report.md + synthetic_results.json
"""
from __future__ import annotations

import json
import math
import random
import statistics
import sys
from pathlib import Path

from synthetic_vf50 import Expression, Pose, jitter, project, random_pose, template, to_landmarks
from vf50_geometry import CORNERS, GROUPS, Config, eye_distance, to_frame, validate, validate_sequence

HERE = Path(__file__).resolve().parent
RATIO_ANCHORS = (10, 11, 14, 18, 22, 26)   # baseline kept identical to v0.1
NOISE_PX = 1.0
MIRROR = {0: 9, 1: 8, 2: 7, 3: 6, 4: 5, 14: 26, 15: 25, 16: 24, 17: 23, 18: 22, 19: 29, 20: 28, 21: 27,
          30: 36, 31: 35, 32: 34, 37: 41, 38: 40, 42: 46, 43: 45, 47: 49}


# ---------------------------------------------------------------- methods
def ratio_method(ref, cand, tol=0.08):
    """METHODOLOGY §4 baseline: |r_ij(t) - r_ij(s)| with j over anchors, d = own eye distance."""
    R, C = to_frame(ref), to_frame(cand)
    dr, dc = eye_distance(R), eye_distance(C)
    if not (math.isfinite(dr) and math.isfinite(dc)):
        return None
    flagged = set()
    for i in range(50):
        if not (R[i].usable and C[i].usable):
            continue
        diffs = [abs(abs(C[i].z - C[j].z) / dc - abs(R[i].z - R[j].z) / dr)
                 for j in RATIO_ANCHORS if j != i and R[j].usable and C[j].usable]
        if diffs and statistics.median(diffs) > tol:
            flagged.add(i)
    return flagged


RESIDUAL_ONLY = frozenset({"anchor_outlier", "global_residual"})
METHODS = {
    "ratio": lambda r, c: ratio_method(r, c),
    "ls_all": lambda r, c: _flags(validate(r, c, Config(fit_mode="ls_all", checks=RESIDUAL_ONLY))),
    "robust_res": lambda r, c: _flags(validate(r, c, Config(checks=RESIDUAL_ONLY))),
    "full": lambda r, c: _flags(validate(r, c, Config())),
}


def _flags(report):
    return None if report.status == "unknown" else report.flagged_ids


# ---------------------------------------------------------------- scenarios
def base_pair(rng, expr=None, pose_strength=1.0, yaw=0.0, pitch=0.0):
    ref_pose = random_pose(rng, strength=0.4)
    ref = jitter(project(template(Expression()), ref_pose), rng, NOISE_PX)
    pose = random_pose(rng, ref_pose, strength=pose_strength)
    pose.yaw_deg, pose.pitch_deg = yaw, pitch
    cand = jitter(project(template(expr or Expression()), pose), rng, NOISE_PX)
    return ref, cand, ref_pose, pose


def random_expression(rng):
    return Expression(eye_open_l=rng.uniform(0.2, 1.2), eye_open_r=rng.uniform(0.2, 1.2),
                      mouth_open=rng.choice([0.0, rng.uniform(0, 1)]), smile=rng.uniform(0, 0.6),
                      brow_raise=rng.uniform(0, 0.6))


def unit_px(pose):
    return pose.scale  # pixels per eye-centre distance


VALID = {
    "rigid_motion": lambda rng: base_pair(rng),
    "eyes_closed": lambda rng: base_pair(rng, Expression(eye_open_l=0.0, eye_open_r=0.0)),
    "one_eye_closed": lambda rng: base_pair(rng, Expression(eye_open_l=0.0)),
    "mouth_open": lambda rng: base_pair(rng, Expression(mouth_open=1.0)),
    "smile": lambda rng: base_pair(rng, Expression(smile=1.0)),
    "brow_raise": lambda rng: base_pair(rng, Expression(brow_raise=1.0)),
    "mixed_expression": lambda rng: base_pair(rng, random_expression(rng)),
    "yaw_15": lambda rng: base_pair(rng, yaw=rng.choice([-15, 15])),
    "pitch_15": lambda rng: base_pair(rng, pitch=rng.choice([-15, 15])),
    "yaw_30 (stress)": lambda rng: base_pair(rng, yaw=rng.choice([-30, 30])),
}


def _swap(c, i, j):
    c[i], c[j] = c[j], c[i]
    return {i, j}


def err_swap_far(rng):
    ref, c, *_ = base_pair(rng, random_expression(rng))
    region = rng.choice(["mattrai", "matphai", "moingoai", "moitrong", "longmaytrai", "longmayphai"])
    ids = [i for i in GROUPS[region] if i not in CORNERS[region]]
    i, j = rng.sample(ids, 2)
    while abs(ids.index(i) - ids.index(j)) < 2 and len(ids) > 3:
        i, j = rng.sample(ids, 2)
    return ref, c, _swap(c, i, j)


def err_swap_adjacent(rng):
    ref, c, *_ = base_pair(rng, random_expression(rng))
    region = rng.choice(list(GROUPS))
    ids = GROUPS[region]
    k = rng.randrange(len(ids) - 1)
    return ref, c, _swap(c, ids[k], ids[k + 1])


def err_swap_mirror(rng):
    ref, c, *_ = base_pair(rng, random_expression(rng))
    i = rng.choice(list(MIRROR))
    return ref, c, _swap(c, i, MIRROR[i])


def err_outlier(px):
    def gen(rng):
        ref, c, _, pose = base_pair(rng, random_expression(rng))
        i = rng.randrange(50)
        ang = rng.uniform(0, 2 * math.pi)
        c[i] += px * pose.scale / 130.0 * complex(math.cos(ang), math.sin(ang))
        return ref, c, {i}
    return gen


def err_region_shift(px):
    def gen(rng):
        ref, c, _, pose = base_pair(rng, random_expression(rng))
        region = rng.choice(["mouth", "longmaytrai", "longmayphai"])
        ids = GROUPS["moingoai"] + GROUPS["moitrong"] if region == "mouth" else GROUPS[region]
        ang = rng.uniform(0, 2 * math.pi)
        off = px * pose.scale / 130.0 * complex(math.cos(ang), math.sin(ang))
        for i in ids:
            c[i] += off
        return ref, c, set(ids)
    return gen


def err_slide(rng):
    """One contour point slides ~60% of the way to its neighbour (semantic slide along the boundary)."""
    ref, c, *_ = base_pair(rng, random_expression(rng))
    region = rng.choice(["mattrai", "matphai", "moingoai", "moitrong", "longmaytrai", "longmayphai"])
    ids = [i for i in GROUPS[region] if i not in CORNERS[region]]
    i = rng.choice(ids)
    seq = GROUPS[region]
    k = seq.index(i)
    nb = seq[k + rng.choice([-1, 1])] if 0 < k < len(seq) - 1 else seq[k - 1]
    c[i] = c[i] + 0.6 * (c[nb] - c[i])
    return ref, c, {i}


ERRORS = {
    "swap_far (same region)": err_swap_far,
    "swap_adjacent": err_swap_adjacent,
    "swap_mirror (left/right)": err_swap_mirror,
    "outlier_8px": err_outlier(8), "outlier_12px": err_outlier(12), "outlier_20px": err_outlier(20),
    "outlier_30px": err_outlier(30), "outlier_45px": err_outlier(45),
    "region_shift_10px": err_region_shift(10), "region_shift_20px": err_region_shift(20),
    "slide_along_contour": err_slide,
}


def unknown_case(rng):
    ref, c, *_ = base_pair(rng)
    lm = to_landmarks(c, {i: "outside" for i in (14, 18, 22, 26, 10)})
    return ref, lm


# ---------------------------------------------------------------- drift (sequence)
def drift_sequence(rng, corrupt: bool, n=8, final_px=8.0):
    """Gradual head motion and expression change; optionally one region creeps away."""
    ref_pose = random_pose(rng, strength=0.4)
    ref = to_landmarks(jitter(project(template(Expression()), ref_pose), rng, NOISE_PX))
    target = random_expression(rng)
    end_pose = random_pose(rng, ref_pose, strength=0.6)
    region = rng.choice(["nose", "mouth", "brow"])
    ids = {"nose": (12, 13), "mouth": GROUPS["moingoai"] + GROUPS["moitrong"], "brow": GROUPS["longmaytrai"]}[region]
    ang = rng.uniform(0, 2 * math.pi)
    frames = []
    for t in range(1, n + 1):
        f = t / n
        e = Expression(1 + (target.eye_open_l - 1) * f, 1 + (target.eye_open_r - 1) * f,
                       target.mouth_open * f, target.smile * f, target.brow_raise * f)
        pose = Pose(ref_pose.tx + (end_pose.tx - ref_pose.tx) * f, ref_pose.ty + (end_pose.ty - ref_pose.ty) * f,
                    ref_pose.scale * (end_pose.scale / ref_pose.scale) ** f,
                    ref_pose.roll_deg + (end_pose.roll_deg - ref_pose.roll_deg) * f)
        pts = jitter(project(template(e), pose), rng, NOISE_PX)
        if corrupt:
            off = final_px * f * pose.scale / 130.0 * complex(math.cos(ang), math.sin(ang))
            for i in ids:
                pts[i] += off
        frames.append(to_landmarks(pts))
    return ref, frames, (set(ids) if corrupt else set())


# ---------------------------------------------------------------- evaluation
def evaluate(seeds, n_drift=200):
    out = {"valid": {}, "error": {}, "unknown": {}, "drift": {}}
    for name, gen in VALID.items():
        row = {m: {"fp_points": 0, "frames_with_fp": 0, "frames": 0, "points": 0, "unknown": 0} for m in METHODS}
        for s in seeds:
            ref, cand, *_ = gen(random.Random(s))
            R, C = to_landmarks(ref), to_landmarks(cand)
            for m, fn in METHODS.items():
                fl = fn(R, C)
                r = row[m]
                r["frames"] += 1
                r["points"] += 50
                if fl is None:
                    r["unknown"] += 1
                    continue
                r["fp_points"] += len(fl)
                r["frames_with_fp"] += bool(fl)
        out["valid"][name] = row
    for name, gen in ERRORS.items():
        row = {m: {"tp": 0, "fn": 0, "fp": 0, "frames": 0, "frames_detected": 0, "unknown": 0} for m in METHODS}
        for s in seeds:
            ref, cand, bad = gen(random.Random(s))
            R, C = to_landmarks(ref), to_landmarks(cand)
            for m, fn in METHODS.items():
                fl = fn(R, C)
                r = row[m]
                r["frames"] += 1
                if fl is None:
                    r["unknown"] += 1
                    r["fn"] += len(bad)
                    continue
                r["tp"] += len(fl & bad)
                r["fn"] += len(bad - fl)
                r["fp"] += len(fl - bad)
                r["frames_detected"] += bool(fl & bad)
        out["error"][name] = row
    unk = {"frames": 0, "unknown": 0}
    for s in seeds:
        ref, lm = unknown_case(random.Random(s))
        rep = validate(to_landmarks(ref), lm)
        unk["frames"] += 1
        unk["unknown"] += rep.status == "unknown"
    out["unknown"]["anchors_outside"] = unk
    for corrupt in (False, True):
        key = "creeping_region_8px" if corrupt else "valid_gradual_change"
        d = {"sequences": 0, "drift_flag_seq": 0, "single_frame_flag_seq": 0, "drift_tp": 0, "drift_fp": 0,
             "bad_points": 0}
        for s in seeds[:n_drift]:
            ref, frames, bad = drift_sequence(random.Random(10_000 + s), corrupt)
            res = validate_sequence(ref, frames)
            drift_ids = {x["id"] for x in res["drift"]}
            last_ids = set(res["frames"][-1]["suspicious_ids"])
            d["sequences"] += 1
            d["drift_flag_seq"] += bool(drift_ids)
            d["single_frame_flag_seq"] += bool(last_ids)
            d["drift_tp"] += len(drift_ids & bad)
            d["drift_fp"] += len(drift_ids - bad)
            d["bad_points"] += len(bad)
        out["drift"][key] = d
    return out


def _pct(a, b):
    return "–" if b == 0 else f"{100 * a / b:.1f}%"


def render(res, seeds_desc):
    L = [f"# Kết quả thực nghiệm tổng hợp — Geometry Validator VF-044\n",
         f"Sinh bởi `python run_experiment.py`. Dữ liệu **tổng hợp** ({seeds_desc}), nhiễu Gauss σ={NOISE_PX}px "
         "mỗi trục, khoảng cách hai tâm mắt ≈130px. Không có ảnh hay nhãn thật. Số liệu chỉ chứng minh thuộc "
         "tính của thuật toán trên mô hình tổng hợp, không phải độ chính xác trên DMD.\n",
         "## 1. Cảnh báo sai trên chuyển động/biểu cảm hợp lệ\n",
         "Tỷ lệ frame có ≥1 cảnh báo (thấp hơn là tốt) và tỷ lệ điểm bị cảnh báo sai.\n",
         "| Kịch bản hợp lệ | " + " | ".join(f"{m} frame / điểm" for m in METHODS) + " |",
         "|---|" + "---|" * len(METHODS)]
    for name, row in res["valid"].items():
        cells = [f"{_pct(r['frames_with_fp'], r['frames'])} / {_pct(r['fp_points'], r['points'])}"
                 + (f" (unknown {r['unknown']})" if r["unknown"] else "") for r in row.values()]
        L.append(f"| {name} | " + " | ".join(cells) + " |")
    L += ["\n## 2. Phát hiện lỗi tracking (mức điểm)\n",
          "Recall = TP/(TP+FN) trên các ID bị làm hỏng; Precision = TP/(TP+FP). FP ở đây gồm cả điểm sạch "
          "bị kéo theo (ví dụ điểm láng giềng của điểm lỗi).\n",
          "| Lỗi | " + " | ".join(f"{m} recall / precision" for m in METHODS) + " |",
          "|---|" + "---|" * len(METHODS)]
    for name, row in res["error"].items():
        cells = [f"{_pct(r['tp'], r['tp'] + r['fn'])} / {_pct(r['tp'], r['tp'] + r['fp'])}" for r in row.values()]
        L.append(f"| {name} | " + " | ".join(cells) + " |")
    u = res["unknown"]["anchors_outside"]
    L += ["\n## 3. Trường hợp không đủ căn cứ\n",
          f"Mất cả 5 neo (10, 14, 18, 22, 26 = outside): `full` trả `unknown` ở {_pct(u['unknown'], u['frames'])} "
          "frame (mong muốn 100%: không đủ neo thì không phán xét).\n",
          "## 4. Drift theo chuỗi (8 frame, `full` + kiểm tra drift)\n",
          "| Chuỗi | Số chuỗi | Chuỗi có cờ drift | Chuỗi bị cảnh báo đơn frame ở frame cuối | Điểm drift đúng | Điểm drift sai |",
          "|---|---|---|---|---|---|"]
    for k, d in res["drift"].items():
        L.append(f"| {k} | {d['sequences']} | {_pct(d['drift_flag_seq'], d['sequences'])} | "
                 f"{_pct(d['single_frame_flag_seq'], d['sequences'])} | "
                 f"{d['drift_tp']}/{d['bad_points']} | {d['drift_fp']} |")
    return "\n".join(L) + "\n"


def main():
    test = list(range(1000, 1400))
    res = evaluate(test)
    (HERE / "synthetic_results.json").write_text(json.dumps(res, indent=1), encoding="utf-8")
    (HERE / "synthetic_report.md").write_text(render(res, "400 seed kiểm thử 1000–1399"), encoding="utf-8")
    print(render(res, "test seeds 1000-1399"))


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--dev":
        print(render(evaluate(list(range(0, 200))), "dev seeds 0-199"))
    else:
        main()
