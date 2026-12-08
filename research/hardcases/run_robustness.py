"""Offline H3/H4 experiment. Run dev, record its lock, then run test with that lock."""

import argparse
import json
from collections import Counter
from dataclasses import dataclass
from hashlib import sha256
from math import cos, sin, tau
from pathlib import Path
from random import Random
from statistics import median
from sys import getsizeof
from time import perf_counter_ns

from patch_quality import patch, probe, recommend, signals
from run_quality_experiment import CENTER, RADIUS, SIZE, pixels


SEEDS = {"dev": range(8100, 8112), "test": range(9100, 9112)}


@dataclass(frozen=True, slots=True)
class Case:
    name: str
    difficulty: str
    effect: str = "clean"
    severity: float = 0
    shift: float = 0
    center: tuple = CENTER

    @property
    def bad(self):
        # A known obstruction or >2 px point error makes a match unacceptable.
        # An incomplete search ring alone does not imply a wrong match.
        return self.effect in {"blink", "occlusion"} or abs(self.shift) > 2


CLEAN = Case("matched", "easy")
LOW = Case("matched-low-texture", "easy", "low_texture")
GAUSSIAN = Case("gaussian", "medium", "gaussian")
MOTION = Case("motion-blur", "medium", "motion", 2)
BRIGHT = Case("additive-light", "easy", "additive", 42)
BLINK = Case("blink", "hard", "blink")
OCCLUSION = Case("partial-occlusion", "hard", "occlusion")
MATRIX = (
    CLEAN, LOW, GAUSSIAN, BRIGHT, MOTION, OCCLUSION,
    Case("matched-blur-weak-texture", "easy", "matched_blur"),
    Case("contrast-low", "medium", "gain", .45),
    Case("brightness-gain", "medium", "multiply", 1.4),
    Case("motion-blur-mild", "medium", "motion", 1),
    Case("motion-blur-severe", "medium", "motion", 5),
    Case("noise", "medium", "noise", 12),
    Case("translation-correct", "easy", "translated", 4),
    Case("translation-lag", "hard", shift=4),
    Case("subpixel", "medium", shift=.625),
    Case("border-complete-ring", "medium", center=(10, 20)),
    Case("border-incomplete-ring", "medium", center=(9, 20)),
)
SEQUENCES = {
    "blink": (BLINK,),
    "occlusion": (OCCLUSION,) * 5,
    "brightness-burst": (BRIGHT,) * 2,
    "motion-blur-burst": (MOTION,) * 2,
    "persistent-low-texture": (LOW,) * 6,
    "drift": tuple(Case("drift", "hard" if dx > 2 else "medium", shift=dx)
                   for dx in (.5, 1, 2, 3, 4, 5)),
    "noise-recovery": (Case("noise", "medium", "noise", 24),) * 3,
}


def fixture(seed, case):
    rng = Random(seed)
    a, b, c = (rng.uniform(0, tau) for _ in range(3))
    amplitude = 10 if case.effect in {"low_texture", "matched_blur"} else 42
    anchor = case.center[0] - case.severity if case.effect == "translated" else case.center[0]

    def scene(x, y):
        return 124 + amplitude * (sin(.47 * (x - anchor) + a)
                                  + cos(.52 * y + b) + .65 * sin(.69 * (x - anchor) + .43 * y + c))

    def filtered(x, y):
        if case.effect in {"gaussian", "matched_blur"}:
            weights = (1, 4, 6, 4, 1)
            return sum(wx * wy * scene(x + dx, y + dy)
                       for dx, wx in enumerate(weights, -2)
                       for dy, wy in enumerate(weights, -2)) / 256
        if case.effect == "motion":
            radius = int(case.severity)
            return sum(scene(x + dx, y) for dx in range(-radius, radius + 1)) / (2 * radius + 1)
        return scene(x, y)

    reference_scene = filtered if case.effect == "matched_blur" else scene
    source = pixels(reference_scene)
    reference = patch(source, (int(anchor), case.center[1]), RADIUS)
    cx, cy = case.center
    displacement = case.severity if case.effect == "translated" else case.shift

    def transformed(x, y):
        value = filtered(x - displacement, y)
        if case.effect == "additive":
            return value + case.severity
        if case.effect == "gain":
            return 124 + (value - 124) * case.severity
        if case.effect == "multiply":
            return value * case.severity
        if case.effect == "noise":
            return value + rng.gauss(0, case.severity)
        if case.effect == "occlusion" and cx - 3 <= x <= cx + 4 and abs(y - cy) <= 5:
            return 124
        if case.effect == "blink" and abs(x - cx) <= 5 and abs(y - cy) <= 2:
            return 64
        return value

    return reference, pixels(transformed), case.center


def candidate(reasons):
    severe = {"incomplete_patch", "residual", "ambiguity"}.intersection(reasons)
    # Blur, low contrast and texture count once as structural evidence.
    independent = "exposure" in reasons and bool({"blur", "low_contrast", "texture"}.intersection(reasons))
    if severe or independent:
        return "stop"
    return "warn" if reasons else "continue"


@dataclass(slots=True)
class Temporal:
    score: float = 0
    warnings: int = 0
    stable: int = 0
    stopped: int = 0
    held: bool = False

    def observe(self, reasons):
        action = candidate(reasons)
        self.score = .5 * self.score + .5 * {"continue": 0, "warn": 1, "stop": 2}[action]
        self.warnings = self.warnings + 1 if action != "continue" else 0
        self.stable = self.stable + 1 if action == "continue" else 0
        if self.held and self.stable >= 2 and self.score <= .5:
            self.held = False
        if ("incomplete_patch" in reasons or self.score >= 1.5
                or (action == "stop" and self.warnings >= 3)):
            self.held = True
        if self.held:
            self.stopped += 1
            return "reseed" if self.stopped >= 2 else "stop"
        self.stopped = 0
        return "warn" if action != "continue" else "continue"


def percent(n, d):
    return round(n / d, 4) if d else None


def confusion(rows, actions):
    counts = dict.fromkeys(("tp", "tn", "fp", "fn"), 0)
    for case, action in rows:
        positive = action in actions
        outcome = ("tp" if positive else "fn") if case.bad else ("fp" if positive else "tn")
        counts[outcome] += 1
    return counts | {
        "precision": percent(counts["tp"], counts["tp"] + counts["fp"]),
        "recall": percent(counts["tp"], counts["tp"] + counts["fn"]),
    }


STOP = {"stop", "reseed"}


def summarize(rows):
    easy = [(case, action) for case, action in rows if case.difficulty == "easy" and not case.bad]
    hard = [(case, action) for case, action in rows if case.difficulty == "hard" and case.bad]
    return {
        "warn_only": confusion(rows, {"warn"}),
        "warn_or_stop": confusion(rows, STOP | {"warn"}),
        "stop": confusion(rows, STOP),
        "false_stop_count": sum(not case.bad and action in STOP for case, action in rows),
        "easy_false_stop_rate": percent(sum(action in STOP for _, action in easy), len(easy)),
        "hard_missed_stop": sum(action not in STOP for _, action in hard),
        "warnings_per_frame": percent(sum(action == "warn" for _, action in rows), len(rows)),
    }


def timing(values):
    ordered = sorted(values)
    return {"p50_us": round(median(ordered) / 1000, 3),
            "p95_us": round(ordered[(95 * len(ordered) - 1) // 100] / 1000, 3)}


def measure(seed, case, latencies):
    reference, image, center = fixture(seed, case)
    start = perf_counter_ns()
    reasons = signals(probe(reference, image, center))
    latencies.append(perf_counter_ns() - start)
    return reasons


def experiment(seeds):
    spatial = {"baseline": [], "candidate": []}
    temporal = {"baseline": [], "temporal": []}
    latencies = {key: [] for key in ("probe", "baseline", "candidate", "temporal")}
    by_case = {}
    episodes = {key: {} for key in temporal}

    def timed(policy, operation, *args):
        start = perf_counter_ns()
        result = operation(*args)
        latencies[policy].append(perf_counter_ns() - start)
        return result

    for case in MATRIX:
        counts = Counter()
        for seed in seeds:
            reasons = measure(seed, case, latencies["probe"])
            base = timed("baseline", recommend, reasons, 0)
            proposed = timed("candidate", candidate, reasons)
            spatial["baseline"].append((case, base))
            spatial["candidate"].append((case, proposed))
            counts[("baseline", base)] += 1
            counts[("candidate", proposed)] += 1
            for reason in reasons:
                counts[("reason", reason)] += 1
            counts[("overlap", "blur_and_texture")] += {"blur", "texture"}.issubset(reasons)
        by_case[case.name] = {"difficulty": case.difficulty, "bad": case.bad,
                              "counts": {"/".join(k): v for k, v in sorted(counts.items())}}

    for name, event in SEQUENCES.items():
        sequence = (CLEAN,) * 3 + event + (CLEAN,) * 4
        first_bad = next((i for i, case in enumerate(sequence) if case.bad), None)
        for seed in seeds:
            state = Temporal()
            streak = 0
            actions = {key: [] for key in temporal}
            for case in sequence:
                reasons = measure(seed, case, latencies["probe"])
                base = timed("baseline", recommend, reasons, streak)
                streak = streak + 1 if base in STOP else 0
                actions["baseline"].append(base)
                actions["temporal"].append(timed("temporal", state.observe, reasons))
            for policy, values in actions.items():
                rows = list(zip(sequence, values))
                temporal[policy].extend(rows)
                entry = episodes[policy].setdefault(name, {
                    "delay_frames": [], "reseed_delay_frames": [], "missed_hard_episodes": 0,
                    "false_stop_frames": 0, "warnings": 0, "frames": 0,
                })
                if first_bad is not None:
                    delay = next((i - first_bad for i, (case, action) in enumerate(rows)
                                  if case.bad and action in STOP), None)
                    reseed = next((i - first_bad for i, (case, action) in enumerate(rows)
                                   if case.bad and action == "reseed"), None)
                    entry["delay_frames"].append(delay)
                    entry["reseed_delay_frames"].append(reseed)
                    entry["missed_hard_episodes"] += delay is None
                entry["false_stop_frames"] += sum(not case.bad and action in STOP for case, action in rows)
                entry["warnings"] += values.count("warn")
                entry["frames"] += len(rows)

    return {
        "spatial": {key: summarize(rows) for key, rows in spatial.items()},
        "matrix": by_case,
        "temporal": {key: summarize(rows) for key, rows in temporal.items()},
        "episodes": episodes,
        "runtime": {key: timing(values) for key, values in latencies.items()},
        "temporal_state_shallow_bytes": getsizeof(Temporal()),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("split", choices=SEEDS)
    parser.add_argument("--lock")
    args = parser.parse_args()
    here = Path(__file__).resolve()
    digest = sha256()
    for name in (here.name, "patch_quality.py", "run_quality_experiment.py"):
        digest.update(here.with_name(name).read_bytes())
    lock = digest.hexdigest()
    if args.split == "test" and args.lock != lock:
        parser.error("test requires the matching lock printed by the dev run")
    seeds = SEEDS[args.split]
    print(json.dumps({"split": args.split, "seeds": list(seeds), "lock": lock,
                      **experiment(seeds)}, indent=2))


if __name__ == "__main__":
    main()
