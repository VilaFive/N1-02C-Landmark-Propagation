# Q7 profiling and stress evidence

## Existing profiling evidence

The repository has a frozen synthetic Node profile at `node-profile-cache-p1-final-2026-12-06.json`, source head `2810976eb9d1d937c994298730a31835fa205c97`, using 1280×720 frames, 50 landmarks, six measured runs after two warmups and exact prediction state/position/visibility parity between cache-off/on. The run records per-step and sequence wall time, cache lookup/hash time, scheduler yields/wait, and buffer memory observations. Its result is historical P1 evidence, not remeasured on the current P3 source and not a DMD latency estimate.

The P3 held-out pairwise baseline run recorded method wall-time median/p95. M0/M1/M2 medians were 0.072/236.4/314.8 ms and p95 values were 0.255/5991.7/5854.4 ms on this shared Windows runtime. The large tails indicate noisy one-machine timing; no CPU sample time or production latency claim is made.

## Pareto and limits

The one-factor dev comparison is in `accuracy_coverage_runtime_pareto.csv`. No candidate is Pareto-selected because none passed the frozen quality/coverage/PCK/tail/runtime gates. Window 31 had higher coverage but failed quality and runtime gates; window 15 traded accuracy for lower runtime; maxLevel 4 added time without a quality gain in the measured cases.

Existing tracking tests exercise deterministic repeated runs, buffer integrity, abort/cancellation, odd/edge inputs, low texture, repeated patterns and M0/M1/M2 behavior. The P3 long-sequence seed-46046 run has 120 frames and 119 steps, but is a separate debug/dev run. The held-out 120-frame schedule, expanded multi-size stress grid, memory growth study for long sequences, and reference-strategy cost comparison remain pending. No safety check was removed and pyramid reuse remains opt-in.
