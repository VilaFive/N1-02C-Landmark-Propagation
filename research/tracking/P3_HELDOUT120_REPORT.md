# P3 held-out 120-frame baseline

## Protocol and provenance

Evidence class: **synthetic-only**. This was a baseline verification run with no candidate selection or tuning. It used 120 frames, 119 adjacent steps, a 256×192 VF50 face proxy, seed `92003`, and the preregistered schedule `dx=0.11`, `dy=-0.17` pixels/frame and `0.0008` radians/frame. Ground truth was passed only to the scorer. Pyramid reuse was off.

The separately locked protocol is `P3_HELDOUT120_PROTOCOL.json` (SHA-256 `97afd135ad2dc08a4260e7caa1bffa01d88ead46c0ded921def9fd7d2e6c9112`). The frozen runner commit was `cc013b6d2f848b88810d8e7528a255af153e87b9`; the effective configs were M1 `c144aeeb534fdfd24a0831c94bf7368aa175a52a50300c87884adb65ef50f723` and M2 `e20b234a98379e10684b7ac2c67f57aeacd306deffd87c3db32f52f96ff776ef`.

The private output contains the aggregate summary, per-frame metrics, resource measurements, and checksum manifest outside the repository. The available per-frame CSV is aggregated by frame; it does not contain point coordinates, per-ID loss lineage, or per-region error rows. The aggregate summary SHA-256 is `50e23f0d58d642d6eb1bb5993d27beeaadaceef0214c3d1e499a6501e59a7fcd`.

## Results

| Method | Eligible | Proposed | Lost | Coverage | Micro NME | PCK@5 px | Pixel mean / p95 | Runtime median / p95 per step |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| M0 | 5,950 | 5,950 | 0 | 100.00% | 16.7549% | 20.86% | 12.010 / 23.547 px | 0.048 / 0.215 ms |
| M1 | 5,950 | 4,880 | 1,070 | 82.02% | 0.8219% | 81.48% | 0.589 / 1.720 px | 143.25 / 178.46 ms |
| M2 | 5,950 | 4,879 | 1,071 | 82.00% | 0.8219% | 81.46% | 0.589 / 1.735 px | 193.19 / 235.80 ms |

M1 and M2 lost points in the first tracked frame (10 slots each) and had matching loss locations thereafter except one additional M2 loss. Their final-frame micro NME was 1.9796%, with 82% coverage. M0 retained all proposals but accumulated a 23.831 px mean error on the final frame. These results show open-loop drift and loss behavior on this specific synthetic motion; they do not estimate real-face or DMD performance. M2 added runtime without improving this sequence's aggregate error or coverage.

The pairwise held-out run and this long-sequence run are separate Q4 checkpoints. No candidate was available for long-sequence verification.
