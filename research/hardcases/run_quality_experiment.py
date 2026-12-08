"""Reproduce the VF-045 synthetic comparison and CPU probe timing."""

import json
from math import cos, sin, tau
from random import Random
from statistics import median
from sys import argv
from time import perf_counter_ns

from patch_quality import patch, probe, recommend, signals


SIZE, RADIUS, DX = 41, 6, 4
CENTER = (20, 20)
BAD_FRAMES = range(2, 5)
CASES = ("clean", "mild_exposure", "exposure_shift", "blur", "dark", "bright", "occlusion",
         "repeated", "lag")
CONTROL = {"clean", "mild_exposure", "exposure_shift"}
BASELINES = ("blur", "exposure", "low_contrast", "texture", "residual", "ambiguity")


def pixels(function):
    return tuple(tuple(max(0, min(255, round(function(x, y)))) for x in range(SIZE))
                 for y in range(SIZE))


def scene(variant):
    rng = Random(4500 + variant)
    a, b, c = (rng.uniform(0, tau) for _ in range(3))
    return pixels(lambda x, y: 125 + 46 * sin(.48 * x + a)
                  + 40 * cos(.53 * y + b) + 32 * sin(.69 * x + .44 * y + c))


def degrade(image, case):
    if case == "blur":
        def box(x, y):
            return sum(image[min(SIZE - 1, max(0, y + j))][min(SIZE - 1, max(0, x + i))]
                       for i in range(-3, 4) for j in range(-3, 4)) / 49

        return pixels(box)
    if case == "occlusion":
        return pixels(lambda x, y: 124 if 20 <= x <= 29 and 14 <= y <= 26 else image[y][x])
    if case == "dark":
        return pixels(lambda x, y: image[y][x] * .045)
    if case == "bright":
        return pixels(lambda x, y: image[y][x] + 180)
    if case == "mild_exposure":
        return pixels(lambda x, y: image[y][x] + 30)
    if case == "exposure_shift":
        return pixels(lambda x, y: image[y][x] + 42)
    if case == "repeated":
        return pixels(lambda x, y: 125 + 39 * sin(tau * x / 4) + 42 * cos(tau * y / 4))
    return image


def sequence(case, variant):
    source = scene(variant)
    reference = patch(source, CENTER, RADIUS)
    translated = pixels(lambda x, y: source[y][max(x - DX, 0)])
    changed = degrade(translated, case)
    for frame in range(7):
        event = frame in BAD_FRAMES
        proposal = CENTER if event and case == "lag" else (CENTER[0] + DX, CENTER[1])
        yield frame, reference, changed if event else translated, proposal, event and case not in CONTROL


def evaluate():
    counts = {method: dict(tp=0, fp=0, fn=0, tn=0)
              for method in (*BASELINES, "combined")}
    by_case = {}
    latency_us = []
    for case in CASES:
        summary = dict(first_loss={}, first_recovery={}, missed_episodes=0,
                       false_recovery=0, false_stop_frames=0)
        by_case[case] = summary
        for variant in range(12):
            streak = 0
            first_loss = first_recovery = None
            for frame, reference, image, proposal, bad in sequence(case, variant):
                start = perf_counter_ns()
                reasons = signals(probe(reference, image, proposal, RADIUS))
                action = recommend(reasons, streak)
                latency_us.append((perf_counter_ns() - start) / 1000)
                for method, tally in counts.items():
                    warned = bool(reasons) if method == "combined" else method in reasons
                    outcome = ("tp" if warned else "fn") if bad else ("fp" if warned else "tn")
                    tally[outcome] += 1

                stopped = action in {"stop", "reseed"}
                if stopped and bad and first_loss is None:
                    first_loss = frame
                if stopped and not bad:
                    summary["false_stop_frames"] += 1
                if first_loss is not None and streak and action == "continue":
                    if bad:
                        summary["false_recovery"] += 1
                    elif first_recovery is None:
                        first_recovery = frame
                streak = streak + 1 if stopped else 0
            if first_loss is None and case not in CONTROL:
                summary["missed_episodes"] += 1
            for key, frame in (("first_loss", first_loss), ("first_recovery", first_recovery)):
                if frame is not None:
                    summary[key][frame] = summary[key].get(frame, 0) + 1
    return {"frames": len(latency_us), "counts": counts, "cases": by_case,
            "median_probe_microseconds": round(median(latency_us), 1)}


def parity_frames():
    """Stream the same synthetic inputs and Python results to the TypeScript runner."""
    for case in CASES:
        for variant in range(12):
            streak = 0
            for frame, reference, image, proposal, bad in sequence(case, variant):
                quality = probe(reference, image, proposal, RADIUS)
                reasons = signals(quality)
                action = recommend(reasons, streak)
                yield dict(case=case, variant=variant, frame=frame, bad=bad,
                           reference=[pixel for row in reference for pixel in row],
                           pixels=[pixel for row in image for pixel in row],
                           width=SIZE, height=SIZE, proposal=proposal,
                           metrics=vars(quality), reasons=reasons, action=action)
                streak = streak + 1 if action in {"stop", "reseed"} else 0


def boundary_parity_cases():
    """Independent cases outside the frozen 756-frame experiment."""
    source = pixels(lambda x, y: 48 + (x * 79 + y * 23 + (y * SIZE + x) ** 2) % 144)
    cases = []
    for shift in (37, 38, 39):
        candidate = pixels(lambda x, y: source[y][x] + shift)
        cases.append((f"brightness-plus-{shift}", CENTER, source, candidate, 0))
    for x, y in ((9, 20), (10, 20), (30, 20), (31, 20), (20, 9), (20, 10),
                 (20, 30), (20, 31)):
        cases.append((f"border-{x}-{y}", (x, y), source, source, 1))
    for level in (8, 9, 246, 247):
        candidate = pixels(lambda x, y: level if x < CENTER[0] else source[y][x])
        cases.append((f"gray-{level}", CENTER, candidate, candidate, 0))
    blurred = degrade(scene(0), "blur")
    candidate = pixels(lambda x, y: 128 + (blurred[y][x] - 128) * .5)
    cases.append(("blur-and-texture", CENTER, candidate, candidate, 0))
    for case, center, reference_image, candidate, previous_stops in cases:
        reference = patch(reference_image, center, RADIUS)
        quality = probe(reference, candidate, center)
        reasons = signals(quality)
        yield dict(case=case, proposal=center, previous_stops=previous_stops,
                   reference=[pixel for row in reference for pixel in row],
                   pixels=[pixel for row in candidate for pixel in row],
                   width=SIZE, height=SIZE, metrics=None if quality is None else vars(quality),
                   reasons=reasons, action=recommend(reasons, previous_stops))


if __name__ == "__main__":
    if argv[1:] == ["--parity-frames"]:
        for sample in parity_frames():
            print(json.dumps(sample))
        for sample in boundary_parity_cases():
            print(json.dumps(sample))
    else:
        print(json.dumps(evaluate(), indent=2))
