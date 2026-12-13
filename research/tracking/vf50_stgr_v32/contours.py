"""Local eye/lip coordinates and arc parameter; closed contours may coincide.

This is a conservative image-candidate compatibility check, not a landmark
generator. When the seed eye is nearly closed its vertical sign is untrusted.
"""
import numpy as np


ARCS = ((14, 18, (14, 15, 16, 17, 18), (14, 21, 20, 19, 18)),
        (22, 26, (22, 23, 24, 25, 26), (22, 29, 28, 27, 26)),
        (30, 36, (30, 31, 32, 33, 34, 35, 36), (30, 41, 40, 39, 38, 37, 36)),
        (42, 46, (42, 43, 44, 45, 46), (42, 49, 48, 47, 46)))


def local_coordinates(point, start, end):
    axis = end - start
    length = max(np.linalg.norm(axis), 1e-8)
    tangent = axis / length
    normal = np.array([-tangent[1], tangent[0]])
    delta = point - start
    return np.array([delta @ tangent / length, delta @ normal]), tangent, normal


def arc_length(points):
    distances = np.r_[0., np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=-1))]
    return distances / max(distances[-1], 1e-8)


def prepare_contours(seed, expected):
    result = {}
    for left, right, upper, lower in ARCS:
        before = {j: local_coordinates(seed[j], seed[left], seed[right])[0] for j in set(upper + lower)}
        opening = np.ptp([v[1] for v in before.values()])
        _, tangent, normal = local_coordinates(expected[left], expected[left], expected[right])
        length = max(np.linalg.norm(expected[right] - expected[left]), 1e-8)
        for curve in (upper, lower):
            u = arc_length(seed[list(curve)])
            for position, j in enumerate(curve):
                if j in result:
                    continue
                first, last = max(0, position - 1), min(len(curve) - 1, position + 1)
                chord = expected[curve[last]] - expected[curve[first]]
                chord /= max(np.linalg.norm(chord), 1e-8)
                result[j] = dict(start=expected[left], tangent=tangent, normal=normal, length=length,
                    before=before[j], opening=float(opening), arc_parameter=float(u[position]),
                    tangent_agreement=float(chord @ tangent),
                    curvature=float(np.linalg.norm(expected[curve[first]] - 2 * expected[j] + expected[curve[last]])))
    return result


def prepared_evidence(context, semantic_id, point, tolerance=3.):
    c = context.get(semantic_id)
    if c is None:
        return {"compatible": True, "model": "non-contour semantic slot"}
    delta = point - c["start"]
    along, normal = float(delta @ c["tangent"] / c["length"]), float(delta @ c["normal"])
    side_known = c["opening"] >= 2.
    wrong_side = side_known and abs(c["before"][1]) > 1. and normal * c["before"][1] < -tolerance
    return {"compatible": bool(-.1 <= along <= 1.1 and abs(along - c["before"][0]) <= .22 and not wrong_side),
        "arc_parameter": c["arc_parameter"], "along": along, "normal": normal, "side_known": bool(side_known),
        "tangent_agreement": c["tangent_agreement"], "curvature": c["curvature"], "opening": c["opening"],
        "model": "seed arc + local pose projection; no fitted deformable spline"}


def contour_evidence(seed, expected, semantic_id, point, tolerance=3.):
    return prepared_evidence(prepare_contours(seed, expected), semantic_id, point, tolerance)
