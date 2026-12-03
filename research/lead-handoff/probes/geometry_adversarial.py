"""Adversarial probe for PR39 geometry validator (synthetic only, no real labels).

Uses PR39's own 3D template for shapes, but probes conditions the PR's experiment does not
sample (yawn amplitude, realistic noise/scale, pitch 25, asymmetric expressions, long clean
sequences) and tracker-realistic failures that are geometrically plausible.

    python -I geometry_adversarial.py <repo>/research/geometry
"""
import math
import random
import sys

sys.path.insert(0, sys.argv[1])
from synthetic_vf50 import Expression, Pose, jitter, project, random_pose, template, to_landmarks  # noqa: E402
from vf50_geometry import GROUPS, Landmark, validate, validate_sequence, to_frame  # noqa: E402

N = 300
SEED0 = 50_000  # disjoint from PR39 dev (0-199) and test (1000-1399) seeds


def pair(rng, expr=Expression(), noise=1.0, scale=130.0, yaw=0.0, pitch=0.0, strength=1.0, edit=None):
    ref_pose = random_pose(rng, strength=0.4)
    ref_pose.scale = scale
    ref = jitter(project(template(Expression()), ref_pose), rng, noise)
    pose = random_pose(rng, ref_pose, strength=strength)
    pose.yaw_deg, pose.pitch_deg = yaw, pitch
    truth = project(template(expr), pose)
    if edit:
        edit(truth, pose)
    cand = jitter(truth, rng, noise)
    return ref, cand, truth, pose


def asym_smile(truth, pose):
    u = pose.scale  # pixels per eye distance
    for i, w in ((30, 1.0), (31, 0.5), (41, 0.5), (42, 0.8)):
        truth[i] += w * u * complex(0.04, -0.07)


def purse(truth, pose):
    u = pose.scale
    c = (truth[30] + truth[36]) / 2
    for i in list(GROUPS["moingoai"]) + list(GROUPS["moitrong"]):
        truth[i] = c + (truth[i] - c) * complex(0.7, 0)


def furrow(truth, pose):
    u = pose.scale
    for i, s in ((4, 1), (3, 0.6), (5, -1), (6, -0.6)):
        truth[i] += u * complex(-0.04 * s, 0.06 * abs(s))


def warn_rate(gen):
    frames = warn = unknown = 0
    for k in range(N):
        rng = random.Random(SEED0 + k)
        ref, cand = gen(rng)[:2]
        r = validate(to_landmarks(ref), to_landmarks(cand))
        frames += 1
        unknown += r.status == "unknown"
        warn += r.status == "warning"
    return warn / frames, unknown / frames


def section(title):
    print("\n## " + title)


section("G1 valid conditions outside PR39's sampling -> frame false-warning rate (lower is better)")
valid = {
    "PR39 baseline: neutral, noise 1px, d=130": lambda r: pair(r),
    "PR39 mouth_open=1.0 (max in PR39)": lambda r: pair(r, Expression(mouth_open=1.0)),
    "yawn mouth_open=2.0": lambda r: pair(r, Expression(mouth_open=2.0)),
    "yawn mouth_open=3.0": lambda r: pair(r, Expression(mouth_open=3.0)),
    "noise 2px, d=100 (closer to real seed/tracker)": lambda r: pair(r, noise=2.0, scale=100.0),
    "noise 2px, d=100, mixed expression": lambda r: pair(r, Expression(eye_open_l=r.uniform(0.2, 1.2), eye_open_r=r.uniform(0.2, 1.2), mouth_open=r.uniform(0, 1), smile=r.uniform(0, .6), brow_raise=r.uniform(0, .6)), noise=2.0, scale=100.0),
    "pitch 25 (looking down)": lambda r: pair(r, pitch=25),
    "yaw 20": lambda r: pair(r, yaw=r.choice([-20, 20])),
    "yaw 20, noise 2px, d=100": lambda r: pair(r, yaw=r.choice([-20, 20]), noise=2.0, scale=100.0),
    "asymmetric smile": lambda r: pair(r, edit=asym_smile),
    "lip pursing": lambda r: pair(r, edit=purse),
    "brow furrow": lambda r: pair(r, edit=furrow),
}
for name, gen in valid.items():
    w, u = warn_rate(gen)
    print(f"| {name} | warn {w:6.1%} | unknown {u:6.1%} |")


section("G2 tracker-realistic failures (truth vs candidate) -> any warning raised? and true error")


def failure_rate(make):
    det = 0
    errs = []
    for k in range(N):
        rng = random.Random(SEED0 + 10_000 + k)
        ref, cand, truth = make(rng)
        r = validate(to_landmarks(ref), to_landmarks(cand))
        det += r.status == "warning"
        errs.append(max(abs(cand[i] - truth[i]) for i in truth))
    errs.sort()
    return det / N, errs[len(errs) // 2]


def rigid_lag(rng):  # M0 copy / tracker stuck on background while the head moves
    ref, _, truth, _ = pair(rng, strength=0.25)
    cand = dict(ref)
    return ref, cand, truth


def stuck_lower_lip(rng):  # tracker does not follow mouth opening
    ref, _, truth, pose = pair(rng, Expression(mouth_open=1.0))
    closed = jitter(project(template(Expression()), pose), rng, 1.0)
    return ref, closed, truth


def stuck_open_eyes(rng):  # blink not followed
    ref, _, truth, pose = pair(rng, Expression(eye_open_l=0.0, eye_open_r=0.0))
    opened = jitter(project(template(Expression()), pose), rng, 1.0)
    return ref, opened, truth


def eye_region_drift(px):
    def make(rng):
        ref, cand, truth, pose = pair(rng)
        off = px * complex(math.cos(a := rng.uniform(0, 6.283)), math.sin(a))
        for i in GROUPS["mattrai"]:
            cand[i] += off
        return ref, cand, truth
    return make


def whole_face_scale_error(rng):  # tracker shrinks the whole template by 6% (coherent drift)
    ref, cand, truth, pose = pair(rng)
    c = sum(cand.values()) / len(cand)
    cand = {i: c + (z - c) * 0.94 for i, z in cand.items()}
    return ref, cand, truth


for name, make in {
    "rigid lag 0.25x PR39 motion (M0 behaviour)": rigid_lag,
    "lower lip stuck while mouth opens": stuck_lower_lip,
    "eyelids stuck open during blink": stuck_open_eyes,
    "one eye region drifts 8 px": eye_region_drift(8),
    "one eye region drifts 15 px": eye_region_drift(15),
    "whole face 6% too small": whole_face_scale_error,
}.items():
    d, e = failure_rate(make)
    print(f"| {name} | detected {d:6.1%} | median max-point error {e:6.1f} px |")


section("G3 interface with VF-046 output (visibility 'unknown', state 'proposed')")
rng = random.Random(SEED0 + 99)
ref, cand, *_ = pair(rng)
as_tracker = [{"id": i, "x": cand[i].real, "y": cand[i].imag, "state": "unknown"} for i in range(50)]
r = validate(to_landmarks(ref), as_tracker)
print(f"naive mapping state=visibility='unknown' -> status={r.status}, reason={r.reason}, not_checked={len(r.not_checked)}")
as_proposed = [{"id": i, "x": cand[i].real, "y": cand[i].imag, "state": "proposed"} for i in range(50)]
r = validate(to_landmarks(ref), as_proposed)
print(f"state='proposed'                         -> status={r.status}, reason={r.reason}, not_checked={len(r.not_checked)}")


section("G4 anchors lost by the tracker (independent loss probability p per point)")
for p in (0.1, 0.2, 0.3):
    unk = 0
    for k in range(N):
        rng = random.Random(SEED0 + 20_000 + k)
        ref, cand, *_ = pair(rng)
        lm = [Landmark(i, None, None, "lost") if rng.random() < p else Landmark(i, cand[i].real, cand[i].imag, "visible") for i in range(50)]
        unk += validate(to_landmarks(ref), lm).status == "unknown"
    print(f"| p={p:.1f} | unknown {unk / N:6.1%} |")
sun = [Landmark(i, None if 14 <= i <= 29 else cand[i].real, None if 14 <= i <= 29 else cand[i].imag, "outside" if 14 <= i <= 29 else "visible") for i in range(50)]
print("sunglasses (BP1: both eyes Outside) ->", validate(to_landmarks(ref), sun).status, validate(to_landmarks(ref), sun).reason)


section("G5 long clean sequences (120 frames, smooth head motion + expression random walk)")


def clean_sequence(rng, n=120):
    ref_pose = random_pose(rng, strength=0.4)
    ref = to_landmarks(jitter(project(template(Expression()), ref_pose), rng, 1.5))
    frames, e, pose = [], [1.0, 1.0, 0.0, 0.0, 0.0], Pose(**vars(ref_pose))
    for t in range(n):
        e = [min(1.2, max(0.0, e[0] + rng.gauss(0, .08))), min(1.2, max(0.0, e[1] + rng.gauss(0, .08))),
             min(1.0, max(0.0, e[2] + rng.gauss(0, .05))), min(0.8, max(0.0, e[3] + rng.gauss(0, .03))),
             min(0.8, max(0.0, e[4] + rng.gauss(0, .03)))]
        pose.tx += rng.gauss(0, 2); pose.ty += rng.gauss(0, 1.5); pose.roll_deg += rng.gauss(0, .4)
        pose.yaw_deg = max(-15, min(15, pose.yaw_deg + rng.gauss(0, .6)))
        pose.pitch_deg = max(-12, min(12, pose.pitch_deg + rng.gauss(0, .5)))
        frames.append(to_landmarks(jitter(project(template(Expression(*e)), pose), rng, 1.5)))
    return ref, frames


seqs, frame_warn, drift_seq, any_unknown = 40, 0, 0, 0
for k in range(seqs):
    rng = random.Random(SEED0 + 30_000 + k)
    ref, frames = clean_sequence(rng)
    out = validate_sequence(ref, frames)
    frame_warn += sum(f["status"] == "warning" for f in out["frames"])
    drift_seq += bool(out["drift"])
    any_unknown += any(f["status"] == "unknown" for f in out["frames"])
print(f"clean frames with a warning: {frame_warn / (seqs * 120):.1%}; sequences with >=1 drift flag: {drift_seq}/{seqs}; "
      f"sequences where drift check was skipped (some frame unknown): {any_unknown}/{seqs}")
