"""M3 use case: candidate = tracked seed. Seed annotation noise is carried along (common to ref and cand),
so only tracker error is relative noise. Synthetic, PR39 template."""
import random, sys
sys.path.insert(0, sys.argv[1])
from synthetic_vf50 import Expression, project, random_pose, template, to_landmarks
from vf50_geometry import validate
N = 300
print("| seed noise sigma | tracker noise sigma | d px | frames warned |")
for seed_n in (2.0,):
    for trk in (0.5, 1.0, 1.5, 2.0):
        for scale in (130.0, 100.0):
            warned = 0
            for k in range(N):
                rng = random.Random(80_000 + k)
                rp = random_pose(rng, strength=0.4); rp.scale = scale; cp = random_pose(rng, rp)
                t0, t1 = project(template(Expression()), rp), project(template(Expression()), cp)
                rot = (cp.scale / rp.scale) * complex(__import__("math").cos(__import__("math").radians(cp.roll_deg - rp.roll_deg)), __import__("math").sin(__import__("math").radians(cp.roll_deg - rp.roll_deg)))
                n = {i: complex(rng.gauss(0, seed_n), rng.gauss(0, seed_n)) for i in t0}
                ref = {i: t0[i] + n[i] for i in t0}
                cand = {i: t1[i] + rot * n[i] + complex(rng.gauss(0, trk), rng.gauss(0, trk)) for i in t1}
                warned += validate(to_landmarks(ref), to_landmarks(cand)).status == "warning"
            print(f"| {seed_n} | {trk} | {scale:.0f} | {warned/N:.1%} |")
