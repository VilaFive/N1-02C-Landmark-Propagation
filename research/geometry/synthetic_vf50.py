"""Synthetic VF50-BP1 faces and corruption scenarios (no real data).

A parametric 3D template follows the BP1 ordering (driver-left on image right,
13 = nose tip, eye/lip contours as in docs/VF50_GUIDELINE.md). Units: the two
eye centres are 1.0 apart. Expressions and pose are explicit parameters, so
every scenario has a known ground truth of which IDs are corrupted.

Nothing here is derived from DMD images or real labels.
"""
from __future__ import annotations

import math
import random
from dataclasses import dataclass

from vf50_geometry import GROUPS, Landmark

IMG_W, IMG_H = 1280, 720
PX_PER_UNIT = 130.0          # eye-centre distance in pixels (DMD driver faces are ~120-160 px)


@dataclass
class Expression:
    eye_open_l: float = 1.0  # 0 closed, 1 neutral, 1.3 wide
    eye_open_r: float = 1.0
    mouth_open: float = 0.0  # 0 closed, 1 wide open
    smile: float = 0.0       # 0 neutral, 1 broad smile
    brow_raise: float = 0.0  # 0 neutral, 1 raised


def template(expr: Expression = Expression()) -> dict[int, tuple[float, float, float]]:
    """3D points (x right, y down, z towards camera) for one expression."""
    P: dict[int, tuple[float, float, float]] = {}
    bump = lambda f: 4 * f * (1 - f)
    # brows: 0 outer tail (image right) -> 4 inner; 5 inner -> 9 outer tail (image left)
    lift = 0.07 * expr.brow_raise
    for k, i in enumerate(GROUPS["longmaytrai"]):
        f = k / 4
        P[i] = (0.78 - 0.50 * f, -0.30 - lift - 0.07 * bump(f), 0.02 + 0.05 * f)
    for k, i in enumerate(GROUPS["longmayphai"]):
        f = k / 4
        P[i] = (-0.28 - 0.50 * f, -0.30 - lift - 0.07 * bump(f), 0.07 - 0.05 * f)
    # nose: 10 root between inner corners, 13 tip
    for k, i in enumerate(GROUPS["songmui"]):
        f = k / 3
        P[i] = (0.0, 0.0 + 0.52 * f, 0.10 + 0.25 * f)
    # eyes: width 0.30, upper lid height 0.075, lower 0.05, scaled by openness
    def eye(ids, outer_x, inner_x, open_):
        o, u1, u2, u3, n, l1, l2, l3 = ids
        hu, hl = 0.075 * open_, 0.05 * open_
        P[o] = (outer_x, 0.0, -0.06)
        P[n] = (inner_x, 0.0, 0.0)
        for f, i in zip((0.25, 0.5, 0.75), (u1, u2, u3)):          # upper: outer -> inner
            P[i] = (outer_x + (inner_x - outer_x) * f, -hu * bump(f) - 0.012 * (1 - open_), -0.03)
        for f, i in zip((0.25, 0.5, 0.75), (l1, l2, l3)):          # lower: inner -> outer
            P[i] = (inner_x + (outer_x - inner_x) * f, hl * bump(f) - 0.012 * (1 - open_), -0.03)
    # mattrai (driver-left, image right): 14 outer, 15-17 upper outer->inner, 18 inner, 19-21 lower inner->outer
    eye(GROUPS["mattrai"], 0.65, 0.35, expr.eye_open_l)
    # matphai (driver-right, image left): 22 inner, 23-25 upper inner->outer, 26 outer, 27-29 lower outer->inner
    _right_eye(P, expr.eye_open_r)
    # mouth
    half = 0.30 + 0.06 * expr.smile
    cy = 0.80 - 0.04 * expr.smile
    drop = 0.22 * expr.mouth_open
    for k, i in enumerate(GROUPS["moingoai"]):
        if i == 30:
            P[i] = (half, cy, 0.03)
        elif i == 36:
            P[i] = (-half, cy, 0.03)
        elif i <= 35:                       # upper 31-35, from 30 (image right) to 36
            f = (0.18, 0.36, 0.50, 0.66, 0.84)[i - 31]
            h = 0.10 * math.sin(math.pi * f) - 0.02 * math.exp(-((f - 0.5) / 0.09) ** 2)
            P[i] = (half - 2 * half * f, cy - h, 0.12)
        else:                               # lower 37-41, from 36 back to 30, equal steps
            f = (i - 36) / 6
            P[i] = (-half + 2 * half * f, cy + (0.12 + drop) * math.sin(math.pi * f), 0.10)
    ih = half - 0.06
    for i in GROUPS["moitrong"]:
        if i == 42:
            P[i] = (ih, cy, 0.05)
        elif i == 46:
            P[i] = (-ih, cy, 0.05)
        elif i <= 45:                       # upper inner 43-45 from 42 to 46
            f = (i - 42) / 4
            P[i] = (ih - 2 * ih * f, cy - (0.01 + 0.03 * expr.mouth_open) * math.sin(math.pi * f), 0.09)
        else:                               # lower inner 47-49 from 46 back to 42
            f = (i - 46) / 4
            P[i] = (-ih + 2 * ih * f, cy + (0.01 + 0.9 * drop) * math.sin(math.pi * f), 0.08)
    return P


def _right_eye(P, open_):
    """BP1 order for matphai: the boundary starts at the inner corner."""
    bump = lambda f: 4 * f * (1 - f)
    inner_x, outer_x = -0.35, -0.65
    hu, hl = 0.075 * open_, 0.05 * open_
    P[22] = (inner_x, 0.0, 0.0)
    P[26] = (outer_x, 0.0, -0.06)
    for f, i in zip((0.25, 0.5, 0.75), (23, 24, 25)):              # upper inner -> outer
        P[i] = (inner_x + (outer_x - inner_x) * f, -hu * bump(f) - 0.012 * (1 - open_), -0.03)
    for f, i in zip((0.25, 0.5, 0.75), (27, 28, 29)):              # lower outer -> inner
        P[i] = (outer_x + (inner_x - outer_x) * f, hl * bump(f) - 0.012 * (1 - open_), -0.03)


@dataclass
class Pose:
    tx: float = 640.0
    ty: float = 330.0
    scale: float = PX_PER_UNIT
    roll_deg: float = 0.0
    yaw_deg: float = 0.0
    pitch_deg: float = 0.0


def project(P3, pose: Pose) -> dict[int, complex]:
    """Rotate (yaw about y, pitch about x), orthographic projection, then 2D similarity."""
    cy, sy = math.cos(math.radians(pose.yaw_deg)), math.sin(math.radians(pose.yaw_deg))
    cp, sp = math.cos(math.radians(pose.pitch_deg)), math.sin(math.radians(pose.pitch_deg))
    rot = complex(math.cos(math.radians(pose.roll_deg)), math.sin(math.radians(pose.roll_deg)))
    out = {}
    for i, (x, y, z) in P3.items():
        x1, z1 = cy * x + sy * z, -sy * x + cy * z
        y1 = cp * y - sp * z1
        out[i] = complex(pose.tx, pose.ty) + pose.scale * rot * complex(x1, y1)
    return out


def to_landmarks(pts: dict[int, complex], states: dict[int, str] | None = None) -> list[Landmark]:
    states = states or {}
    return [Landmark(i, pts[i].real, pts[i].imag, states.get(i, "visible")) for i in sorted(pts)]


def jitter(pts: dict[int, complex], rng: random.Random, sigma_px: float) -> dict[int, complex]:
    return {i: z + complex(rng.gauss(0, sigma_px), rng.gauss(0, sigma_px)) for i, z in pts.items()}


def random_pose(rng: random.Random, base: Pose | None = None, strength: float = 1.0) -> Pose:
    """Frame-to-frame head motion: translation, roll, scale (and optional yaw/pitch)."""
    b = base or Pose()
    return Pose(tx=b.tx + rng.uniform(-80, 80) * strength, ty=b.ty + rng.uniform(-50, 50) * strength,
                scale=b.scale * math.exp(rng.uniform(-0.2, 0.2) * strength),
                roll_deg=b.roll_deg + rng.uniform(-20, 20) * strength,
                yaw_deg=b.yaw_deg, pitch_deg=b.pitch_deg)
