"""Which factor drives PR39 false warnings: annotation/tracker noise or face scale? (synthetic)"""
import random, sys, collections
sys.path.insert(0, sys.argv[1])
from synthetic_vf50 import Expression, jitter, project, random_pose, template, to_landmarks
from vf50_geometry import validate
N = 300
print("| noise sigma px/axis | d (eye-centre px) | frames warned | top finding codes |")
for noise in (0.5, 1.0, 1.5, 2.0, 2.5):
    for scale in (130.0, 100.0, 80.0):
        warned, codes = 0, collections.Counter()
        for k in range(N):
            rng = random.Random(70_000 + k)
            rp = random_pose(rng, strength=0.4); rp.scale = scale
            ref = jitter(project(template(Expression()), rp), rng, noise)
            cand = jitter(project(template(Expression()), random_pose(rng, rp)), rng, noise)
            r = validate(to_landmarks(ref), to_landmarks(cand))
            warned += r.status == "warning"; codes.update(f.code for f in r.findings)
        print(f"| {noise} | {scale:.0f} | {warned/N:.1%} | {', '.join(f'{c}:{n}' for c, n in codes.most_common(3))} |")
