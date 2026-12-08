# P3 held-out 120-frame metric audit

Revision: 2026-12-08. Evidence class: synthetic-only; reanalysis of the existing frozen output, not a new run or candidate-selection input.

## Artifact integrity

The retained private output was read-only. Its checksum manifest verified the aggregate JSON, per-frame metrics CSV, and resource usage CSV (3/3 PASS). The output contains per-frame aggregate measurements only; it has no per-ID prediction coordinates or loss states.

## Tracked-offset results

Offsets are the runner's `frame_index` (adjacent step from the seed). Values below are per-frame aggregate NME and mean pixel error; coverage includes all 50 eligible slots.

| Method | Offset | Coverage | NME | Pixel mean (px) | Lost slots |
|---|---:|---:|---:|---:|---:|
| M0 | 1 | 100% | 0.2790% | 0.2000 | 0 |
| M0 | 10 | 100% | 2.7902% | 2.0000 | 0 |
| M0 | 30 | 100% | 8.3726% | 6.0015 | 0 |
| M0 | 60 | 100% | 16.7510% | 12.0071 | 0 |
| M0 | 90 | 100% | 25.1353% | 18.0170 | 0 |
| M0 | 119 | 100% | 33.2459% | 23.8306 | 0 |
| M1 | 1 | 84% | 0.0688% | 0.0493 | 8 |
| M1 | 10 | 82% | 0.1019% | 0.0730 | 9 |
| M1 | 30 | 82% | 0.3105% | 0.2226 | 9 |
| M1 | 60 | 82% | 0.7357% | 0.5274 | 9 |
| M1 | 90 | 82% | 1.2895% | 0.9243 | 9 |
| M1 | 119 | 82% | 1.9796% | 1.4190 | 9 |
| M2 | 1 | 82% | 0.0537% | 0.0385 | 9 |
| M2 | 10 | 82% | 0.1019% | 0.0730 | 9 |
| M2 | 30 | 82% | 0.3105% | 0.2226 | 9 |
| M2 | 60 | 82% | 0.7357% | 0.5274 | 9 |
| M2 | 90 | 82% | 1.2895% | 0.9243 | 9 |
| M2 | 119 | 82% | 1.9796% | 1.4190 | 9 |

The first target frame already has losses: 8 slots for M1 and 9 for M2. M0 has no lost slots. M1 loses one additional slot by offset 10; aggregate counts remain stable after that. These are slot counts only; the saved output cannot identify which semantic IDs were lost.

## Remaining metric limits

The frame aggregates support total and per-frame NME/coverage/pixel error, PCK, and lost-slot counts. They do not support common-support NME, facial-region metrics, first-loss IDs or per-ID offsets, per-landmark survival, or a per-ID drift trajectory. Those metrics remain N/A for this frozen run. The runner now writes a point-level metrics CSV for any future run; the historical freeze was not rerun or overwritten.
