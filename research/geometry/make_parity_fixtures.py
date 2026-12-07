"""Generate the Python -> TypeScript parity fixtures for the locked geometry validator.

    cd research/geometry
    python make_parity_fixtures.py            # write the fixture file
    python make_parity_fixtures.py --check    # regenerate in memory, compare with the file (tolerance)

Synthetic data only (synthetic_vf50.py). Seeds 2_000_000+ are reserved for fixtures and are
disjoint from dev (0-199, 60_000+, 90_000+), test (1000-1399) and the Lead probes.

Each case stores the exact inputs (contract shape: {semanticId, position, visibility, state},
coordinates rounded to 1e-3 px before validation) and the full-precision Python output.
A case is kept only if every per-ID score is at least MIN_MARGIN away from the decision
threshold 1.0, so that last-bit floating differences cannot flip a decision; the remaining
margin is stored per case. The TypeScript port must match statuses, reasons, not_checked,
finding IDs/codes exactly and scores/evidence/fit numbers within the stated tolerance.
"""
from __future__ import annotations

import argparse
import cmath
import json
import math
import random
import sys
from dataclasses import asdict
from pathlib import Path

from synthetic_vf50 import Expression, Pose, jitter, project, random_pose, template
from vf50_geometry import (GROUPS, VERSION, Config, config_fingerprint, structural_check, validate,
                           validate_sequence)

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "packages" / "qc-core" / "tests" / "geometry" / "fixtures" / f"vf50-geometry-parity-{VERSION.split('/')[1]}.json"
SEED_BASE = 2_000_000
MIN_MARGIN = 0.02
MAX_TRIES = 300
TOLERANCE = {"abs": 1e-9, "rel": 1e-9}


# ---------------------------------------------------------------------------- inputs
def contract_points(pts: dict[int, complex], vis: dict[int, str] | None = None,
                    state: dict[int, str] | None = None, default_state: str = "seed") -> list[dict]:
    vis, state = vis or {}, state or {}
    out = []
    for i in range(50):
        z = pts.get(i)
        v = vis.get(i, "visible")
        pos = None if z is None or v == "outside" else {"x": round(z.real, 3), "y": round(z.imag, 3)}
        out.append({"semanticId": i, "position": pos, "visibility": v, "state": state.get(i, default_state)})
    return out


def tracker_points(pts, vis=None, state=None):
    """M2 output shape: visibility unknown, state proposed (CONTRACTS)."""
    vis = {i: "unknown" for i in range(50)} | (vis or {})
    return contract_points(pts, vis, state, default_state="proposed")


def pair(rng, expr=Expression(), noise=1.0, scale=130.0, yaw=0.0, pitch=0.0, strength=0.4, ref_noise=None):
    rp = random_pose(rng, strength=strength)
    rp.scale = scale
    ref = jitter(project(template(Expression()), rp), rng, noise if ref_noise is None else ref_noise)
    p = random_pose(rng, rp, strength=strength)
    p.yaw_deg, p.pitch_deg = yaw, pitch
    return ref, jitter(project(template(expr), p), rng, noise), rp, p


# ---------------------------------------------------------------------------- cases
def has(rep, code, ids=None):
    hits = {f.id for f in rep.findings if f.code == code}
    return bool(hits) if ids is None else set(ids) <= hits


def ok(rep):
    return rep.status == "ok"


def move(c, ids, delta):
    c = dict(c)
    for i in ids:
        c[i] += delta
    return c


def case_valid(name, desc, **kw):
    def build(rng):
        ref, cand, *_ = pair(rng, **kw)
        return contract_points(ref), tracker_points(cand)
    return {"name": name, "kind": "pair", "description": desc, "build": build, "accept": ok}


def case_error(name, desc, mutate, accept, **kw):
    def build(rng):
        ref, cand, _, p = pair(rng, **kw)
        return contract_points(ref), tracker_points(mutate(cand, p, rng))
    return {"name": name, "kind": "pair", "description": desc, "build": build, "accept": accept}


def _swap(c, i, j):
    c = dict(c); c[i], c[j] = c[j], c[i]
    return c


def _slide(c, p, rng):
    # move upper-lip point 32 along the lip towards 33 by ~70% of the gap: lateral shift only
    c = dict(c); c[32] = c[32] + 0.7 * (c[33] - c[32])
    return c


def _corner(c, p, rng):
    c = dict(c); c[30] = c[30] + 0.35 * (c[30] - c[36])     # mouth corner pulled outwards
    return c


def _crossing(c, p, rng):
    c = dict(c); c[16], c[20] = c[20] + 0.3 * (c[20] - c[16]), c[16]    # upper lid below lower lid
    return c


def _inner_out(c, p, rng):
    c = dict(c); c[44] = c[33] + 0.6 * (c[33] - c[44])    # inner upper lip above outer upper lip
    return c


def _spike(c, p, rng):
    c = dict(c); c[2] += 14 * cmath.exp(1j * rng.uniform(0, 2 * math.pi))
    return c


CASES = [
    case_valid("valid_rigid", "Head translation/roll/scale only, 1 px noise."),
    case_valid("valid_eyes_closed", "Both eyes closed: lid points coincide.", expr=Expression(eye_open_l=0.0, eye_open_r=0.0)),
    case_valid("valid_yawn", "Yawn (mouth_open=2): anisotropic mouth tolerance.", expr=Expression(mouth_open=2.0)),
    case_valid("valid_smile_brow", "Broad smile and raised brows.", expr=Expression(smile=1.0, brow_raise=1.0)),
    case_valid("valid_pitch_25", "Pitch 25 deg explained by the nose.", pitch=25.0),
    case_valid("valid_yaw_15", "Yaw 15 deg.", yaw=15.0),
    case_valid("valid_noisy_small_face", "2 px noise on a small face (d ~ 100 px).", noise=2.0, scale=100.0),
    {"name": "valid_occluded_and_lost", "kind": "pair",
     "description": "Occluded points are checked with a wider tolerance; lost track and outside are not checked.",
     "build": lambda rng: (lambda r, c: (contract_points(r, {33: "occluded"}),
                                         tracker_points(c, {33: "occluded", 5: "outside"}, {41: "lost"})))(*pair(rng)[:2]),
     "accept": lambda rep: ok(rep) and {5, 41} <= set(rep.not_checked) and 33 not in rep.not_checked},
    case_error("err_swap_far_eye", "IDs 15 and 17 swapped.", lambda c, p, r: _swap(c, 15, 17),
               lambda rep: has(rep, "order_inversion", {15, 17}) or rep.flagged_ids >= {15, 17}),
    case_error("err_mirror_swap", "Outer eye corners 14/26 swapped (left/right).", lambda c, p, r: _swap(c, 14, 26),
               lambda rep: {14, 26} <= rep.flagged_ids),
    case_error("err_outlier_30", "ID 33 moved 30 px.", lambda c, p, r: move(c, [33], 30 * cmath.exp(1j * 0.7)),
               lambda rep: 33 in rep.flagged_ids),
    case_error("err_spike_brow", "Brow point 2 moved ~14 px.", _spike, lambda rep: has(rep, "local_shape_spike", {2})),
    case_error("err_slide_lip", "Upper-lip point 32 slid along the contour.", _slide, lambda rep: has(rep, "lateral_shift", {32})),
    case_error("err_corner_shift", "Mouth corner 30 pulled outwards.", _corner, lambda rep: has(rep, "corner_shift", {30})),
    case_error("err_contour_crossing", "Upper lid 16 below lower lid 20.", _crossing, lambda rep: has(rep, "contour_crossing")),
    case_error("err_inner_outside_outer", "Inner upper lip 44 above the outer lip.", _inner_out,
               lambda rep: has(rep, "inner_outside_outer", {44})),
    case_error("err_mouth_block", "Whole mouth shifted 25 px across the face.",
               lambda c, p, r: move(c, GROUPS["moingoai"] + GROUPS["moitrong"], 25 * cmath.exp(1j * math.radians(p.roll_deg))),
               lambda rep: has(rep, "region_offset")),
    case_error("err_eye_block", "Whole driver-left eye displaced 25 px (leave-one-eye-out).",
               lambda c, p, r: move(c, GROUPS["mattrai"], 25),
               lambda rep: set(GROUPS["mattrai"]) <= rep.flagged_ids and len(rep.flagged_ids - set(GROUPS["mattrai"])) <= 1),
    {"name": "unknown_missing_anchors", "kind": "pair", "description": "Five anchors outside: no normaliser.",
     "build": lambda rng: (lambda r, c: (contract_points(r), tracker_points(c, {i: "outside" for i in (10, 14, 18, 22, 26)})))(*pair(rng)[:2]),
     "accept": lambda rep: rep.status == "unknown"},
    {"name": "unknown_sunglasses", "kind": "pair", "description": "Both eyes outside in the reference.",
     "build": lambda rng: (lambda r, c: (contract_points(r, {i: "outside" for i in range(14, 30)}), tracker_points(c)))(*pair(rng)[:2]),
     "accept": lambda rep: rep.status == "unknown"},
    {"name": "unknown_out_of_plane", "kind": "pair", "description": "Pitch 50 deg: beyond the 2D model.",
     "build": lambda rng: (lambda r, c: (contract_points(r), tracker_points(c)))(*pair(rng, pitch=50.0)[:2]),
     "accept": lambda rep: rep.status == "unknown"},
    {"name": "unknown_implausible_scale", "kind": "pair", "description": "Candidate scaled x3.",
     "build": lambda rng: (lambda r, c: (contract_points(r), tracker_points({i: 3 * z for i, z in c.items()})))(*pair(rng)[:2]),
     "accept": lambda rep: rep.status == "unknown"},
]


def seq_case(name, desc, corrupt):
    def build(rng):
        ref_pose = Pose()
        ref = jitter(project(template(Expression()), ref_pose), rng, 0.5)
        frames = []
        for t in range(1, 9):
            pts = jitter(project(template(Expression()), Pose(tx=640 + 3 * t)), rng, 0.5)
            if corrupt:
                pts[13] += 2.2 * t
            frames.append(tracker_points(pts))
        return contract_points(ref), frames
    accept = (lambda res: 13 in {d["id"] for d in res["drift"]}) if corrupt else (lambda res: not res["drift"])
    return {"name": name, "kind": "sequence", "description": desc, "build": build, "accept": accept}


# Appended last so that adding them did not change the seeds of the earlier cases.
LIMITS = [
    # Known limits (README §3.4): pose compensation hides these errors, but must report the IDs.
    case_error("limit_nose_drag_as_pose", "Tracker drags 11-13 with a tip-growing offset (12 px): read as pitch.",
               lambda c, p, r: {i: z + ({11: 0.35, 12: 0.7, 13: 1.0}.get(i, 0) * 12j * cmath.exp(1j * math.radians(p.roll_deg)))
                                for i, z in c.items()},
               lambda rep: rep.fit.get("pose", {}).get("explained") and set(rep.pose_skipped) == set(GROUPS["songmui"])
               and not rep.flagged_ids & set(GROUPS["songmui"])),
    case_error("limit_mouth_shift_under_pitch", "Whole mouth shifted 14 px across the face under 20 deg pitch.",
               lambda c, p, r: move(c, GROUPS["moingoai"] + GROUPS["moitrong"], 14 * cmath.exp(1j * math.radians(p.roll_deg))),
               lambda rep: rep.fit.get("pose", {}).get("explained")
               and set(GROUPS["moingoai"] + GROUPS["moitrong"]) <= set(rep.pose_compensated), pitch=20.0),
]

SEQUENCES = [seq_case("seq_creeping_nose_tip", "Nose tip creeps 2.2 px/frame for 8 frames.", True),
             seq_case("seq_clean", "Clean 8-frame sequence: no drift.", False)]


# ---------------------------------------------------------------------------- outputs
def _num(v):
    if isinstance(v, float):
        return v if math.isfinite(v) else repr(v)
    if isinstance(v, dict):
        return {str(k): _num(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [_num(x) for x in v]
    return v


def report_raw(rep) -> dict:
    return {"status": rep.status, "reason": rep.reason, "not_checked": rep.not_checked,
            "findings": [{"id": f.id, "code": f.code, "score": f.score, "evidence": _num(f.evidence)}
                         for f in sorted(rep.findings, key=lambda f: (f.id, f.code))],
            "scores": {str(k): v for k, v in sorted(rep.scores.items())},
            "fit": _num(rep.fit), "pose_skipped": rep.pose_skipped,
            "pose_compensated": {str(k): v for k, v in sorted(rep.pose_compensated.items())}}


def compare(got, want, tol=TOLERANCE, path="$") -> list[str]:
    """Parity rule shared with the TypeScript port. Strings, ints, booleans, None, keys and list
    lengths must match exactly (status, reason, IDs, codes, not_checked); floats must satisfy
    |got - want| <= abs + rel * |want|. Returns the list of mismatches (empty = parity)."""
    num = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)
    if isinstance(want, float) or (isinstance(got, float) and num(want)):
        if not num(got) or abs(got - want) > tol["abs"] + tol["rel"] * abs(want):
            return [f"{path}: {got!r} != {want!r}"]
        return []
    if isinstance(want, dict):
        if not isinstance(got, dict) or sorted(got) != sorted(want):
            return [f"{path}: keys {sorted(got) if isinstance(got, dict) else got!r} != {sorted(want)}"]
        return [m for k in want for m in compare(got[k], want[k], tol, f"{path}.{k}")]
    if isinstance(want, list):
        if not isinstance(got, list) or len(got) != len(want):
            return [f"{path}: length/type differs"]
        return [m for i, (g, w) in enumerate(zip(got, want)) for m in compare(g, w, tol, f"{path}[{i}]")]
    return [] if (got == want and type(got) is type(want)) else [f"{path}: {got!r} != {want!r}"]


def margin(scores) -> float | None:
    vals = [abs(s - 1.0) for s in scores if math.isfinite(s)]
    return min(vals) if vals else None


def run_case(spec, cfg, index):
    for k in range(MAX_TRIES):
        seed = SEED_BASE + 1000 * index + k
        rng = random.Random(seed)
        if spec["kind"] == "pair":
            ref, cand = spec["build"](rng)
            rep = validate(ref, cand, cfg)
            m = margin(rep.scores.values())
            if not spec["accept"](rep) or (m is not None and m < MIN_MARGIN):
                continue
            return {"name": spec["name"], "kind": "pair", "description": spec["description"], "seed": seed,
                    "input": {"reference": ref, "candidate": cand}, "min_score_margin": m,
                    "expected": report_raw(rep)}
        ref, frames = spec["build"](rng)
        res = validate_sequence(ref, frames, cfg)
        reps = [validate(ref, f, cfg) for f in frames]
        m = margin([s for r in reps for s in r.scores.values()])
        if not spec["accept"](res) or (m is not None and m < MIN_MARGIN):
            continue
        return {"name": spec["name"], "kind": "sequence", "description": spec["description"], "seed": seed,
                "input": {"reference": ref, "frames": frames}, "min_score_margin": m,
                "expected": {"frames": [report_raw(r) for r in reps], "drift": res["drift"],
                             "suspicious_ids_last_frame": res["suspicious_ids_last_frame"]}}
    raise RuntimeError(f"no seed satisfied case {spec['name']} within {MAX_TRIES} tries")


def structural_cases():
    base = project(template(Expression()), Pose())
    lip = contract_points(base, {33: "occluded"})
    mirrored = contract_points({i: complex(1280 - z.real, z.imag) for i, z in base.items()})
    out = []
    for name, desc, pts in (("structural_outer_lip_33_occluded", "BP1 rule: 33/39 must be visible.", lip),
                            ("structural_mirrored", "Image mirrored: left/right swapped.", mirrored),
                            ("structural_clean", "Template face: no issue.", contract_points(base))):
        out.append({"name": name, "kind": "structural", "description": desc, "input": {"landmarks": pts, "width": 1280, "height": 720},
                    "expected": _num(structural_check(pts, 1280, 720))})
    return out


def build() -> dict:
    cfg = Config()
    cfg_dict = asdict(cfg)
    cfg_dict["checks"] = sorted(cfg_dict["checks"])
    cfg_dict["scale_range"] = list(cfg_dict["scale_range"])
    cases = [run_case(s, cfg, i) for i, s in enumerate(CASES + SEQUENCES + LIMITS)] + structural_cases()
    codes = sorted({f["code"] for c in cases if c["kind"] == "pair" for f in c["expected"]["findings"]}
                   | {d["code"] for c in cases if c["kind"] == "sequence" for d in c["expected"]["drift"]})
    return {"version": VERSION, "config_id": config_fingerprint(cfg), "config": cfg_dict,
            "generator": "research/geometry/make_parity_fixtures.py", "data": "synthetic only (synthetic_vf50.py)",
            "tolerance": TOLERANCE, "min_score_margin": MIN_MARGIN, "codes_covered": codes, "cases": cases}


def dumps(obj) -> str:
    """Readable header, one compact line per case (smaller file, one diff line per case)."""
    def enc(v):
        return json.dumps(v, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    head = [f" {enc(k)}: {enc(v)}," for k, v in obj.items() if k != "cases"]
    body = [f"  {enc(c)}{',' if i < len(obj['cases']) - 1 else ''}" for i, c in enumerate(obj["cases"])]
    return "\n".join(["{", *head, ' "cases": [', *body, " ]", "}"]) + "\n"


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--check", action="store_true", help="fail if the committed fixture is not reproduced")
    ap.add_argument("--out", type=Path, default=OUT)
    args = ap.parse_args(argv)
    text = dumps(build())
    if args.check:
        if not args.out.exists():
            print(f"MISSING: {args.out}")
            return 1
        diff = compare(json.loads(text), json.loads(args.out.read_text(encoding="utf-8")))
        print("parity fixtures reproduced (within tolerance)" if not diff
              else f"MISMATCH ({len(diff)}):\n" + "\n".join(diff[:20]))
        return 0 if not diff else 1
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(text, encoding="utf-8", newline="\n")
    data = json.loads(text)
    print(f"{len(data['cases'])} cases -> {args.out}\ncodes: {', '.join(data['codes_covered'])}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
