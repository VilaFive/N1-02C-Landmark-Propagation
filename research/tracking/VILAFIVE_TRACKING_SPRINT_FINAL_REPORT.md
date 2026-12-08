# Báo cáo sprint tracking VilaFive Q1–Q8

**Trạng thái:** `SPRINT_PARTIAL_WITH_VERIFIED_BLOCKERS`.

Phần nghiên cứu synthetic và audit được phép đã tạo evidence có thể kiểm tra. Q5 còn thiếu phép so sánh reference ngoài frame liền kề; Q6 R02 chờ data handoff; một số stress/Q7 và held-out 120-frame run chưa làm. PR cần Lead review và CI. Không tuyên bố sprint hoàn tất hoặc đạt Top 1.

## Tóm tắt điều hành

- Q1: hardening analyzer và audit read-only 24 historical P2 freezes; PR audit riêng #67 đang chờ review.
- Q2: failure analysis và synthetic 120-frame reproduction đã chạy. DMD-derived diagnostic tables và figures ở private output; không đưa dữ liệu đó vào Git. Nguyên nhân hình ảnh không được suy ra khi không có image review.
- Q3: 17 one-factor experiments trên synthetic dev. Không candidate nào đạt toàn bộ gate đã đăng ký; giữ M1/M2 hiện hành.
- Q4: metric tests pass; baseline M0/M1/M2 chạy một lần trên pairwise synthetic held-out và trong checkpoint 120-frame riêng (seed 92003). Không có candidate để xác minh.
- Q5: ba reference strategy và giới hạn contract được ghi lại; fixed/adaptive chưa benchmark.
- Q6: R02 không chạy vì chưa có reviewed-seed handoff hợp lệ. Runner hiện hành vẫn giới hạn S01/S02.
- Q7: tổng hợp historical synthetic profile, P3 timings, Pareto và stress evidence; held-out sequence/memory stress còn pending.
- Q8: guide tiếng Việt, bài trình bày và defense Q&A đã tạo.

## Branches, provenance và PR

- Repository: `VilaFive/N1-02C-Landmark-Propagation`; GitHub login xác minh là `ThanhQuangPK03714`.
- Main baseline khi bắt đầu: `d1ae3fffe7f7f5592d0e15edcef247927ec91375`.
- Audit branch: `tracking/VF-046-p2-audit`, commit `c172889`, PR [#67](https://github.com/VilaFive/N1-02C-Landmark-Propagation/pull/67). PR chưa merge. Latest observed checks: scope, backend, extension-core, Windows setup and extension package SUCCESS; publish SKIPPED per workflow.
- Research branch: `tracking/VF-046-p3-dev-accuracy`; source/freeze commits trong branch history; xem `git log` và PR riêng sau khi mở.
- P2 historical source được giữ nguyên; P0/P1/P2 không chạy lại. P3 dev, held-out và Q5 debug evidence đều ghi rõ synthetic class.
- File `docs/METHODOLOGY.md` có thay đổi người dùng từ trước ở worktree gốc; được giữ nguyên và không thuộc nhánh P3.

## Q1 — P2 analyzer audit

Analyzer kiểm tra effective numerical config và flags, config/source provenance, identity/state consistency, uniqueness của diagnostics, lineage/frame hop và reconciliation của timing. Negative tests bao gồm config tamper tự-consistent, source-head tamper, diagnostic trùng, mismatch state, timing âm và lineage identity mismatch. 8 focused analyzer tests pass; 24 historical freezes/15 artifacts được audit read-only. Báo cáo raw và finding matrix chứa DMD-derived details nên chỉ lưu private. PR #67 cần Lead review và CI.

## Q2 — Failure analysis

Full-sequence analysis tách first loss khỏi carried loss, diagnostic stage khỏi accuracy, và quan sát solver khỏi giả thuyết thị giác. Synthetic seed 46046 có 120 frame/119 step, được tách khỏi P3 dev/test. Q2 pack chứa bảng first loss, carry, vùng mặt, stage, eigen/convergence, drift offsets, survival, loss/runtime cùng SVG. Các artifact dựa trên DMD diagnostics vẫn ở private storage. Chúng không đo gold accuracy và không chứng minh blur/occlusion/lighting/head pose.

## Q3/Q4 — Synthetic accuracy research

Protocol khóa trước khi tuning; test seeds và schedules riêng dev. Normalizer là khoảng cách giữa midpoint góc mắt ground truth IDs 14/18 và 22/26. Lost giữ trong denominator coverage/PCK; empty support là N/A. Metric validation có 5 tests pass.

R3 dev có 318 method runs trên 17 one-factor experiments. Không factor nào đạt đồng thời ≥5% common-support NME gain, coverage loss ≤1 điểm phần trăm, PCK không giảm, p95 error budget và runtime budget. Ví dụ: window 31 tăng coverage 4 điểm nhưng NME gain chỉ khoảng 0.4% và p95 runtime vượt ngân sách; window 15 làm common-support NME xấu đi. Không có controlled combination được biện minh; candidate list rỗng.

Sau khi freeze source/config và ghi hash test manifest, baseline-only held-out chạy đúng một lần trên 7 fixture × 3 seeds, 1,050 eligible slots mỗi method:

| Method | Evidence | Coverage | Pixel mean | Pixel median | Pixel p95 | Micro NME | PCK@5 | Runtime median / p95 |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| M0 | Synthetic test | 100.00% | 4.199 px | 0.405 px | 14.866 px | 18.42% | 66.57% | 0.072 / 0.255 ms |
| M1 | Synthetic test | 71.05% | 0.350 px | 0.055 px | 2.051 px | 1.46% | 70.29% | 236.4 / 5991.7 ms |
| M2 | Synthetic test | 65.14% | 0.117 px | 0.040 px | 0.335 px | 0.43% | 65.14% | 314.8 / 5854.4 ms |

M0 luôn đề xuất nên coverage cao nhưng có error lớn. M2 có error thấp trên proposals còn lại nhưng coverage hard-case thấp hơn M1. Runtime p95 dao động mạnh trên một Windows runtime; không phải production latency. Đây là pairwise synthetic evidence, không phải real-face/DMD generalization. Không có candidate held-out result vì không candidate được chọn.

### Held-out long-sequence checkpoint riêng

`P3_HELDOUT120_REPORT.md` ghi baseline-only run 120 frame/119 bước đã khóa riêng. M0/M1/M2 lần lượt đạt coverage 100%, 82.02%, 82.00% và micro NME 16.7549%, 0.8219%, 0.8219%; M1/M2 đều mất 10 slot ngay transition đầu, M2 mất thêm một slot. Đây là kiểm tra drift synthetic, không phải candidate verification. Prediction/lineage thô ở private temp output; báo cáo ghi SHA-256 của aggregate summary.

## Q5 — Reference strategy

Consecutive LK là baseline được hỗ trợ hiện tại. Fixed seed và adaptive keyframe cần reference non-adjacent. Shared step/pairwise validation yêu cầu frame adjacency; không được giả frame liền kề hoặc thay đổi shared contract trong task này. Vì vậy fixed/adaptive comparison và offline prototype chưa chạy. Report có strategy matrix, adaptive policy proposal dựa trên tracker-visible inputs, cùng blocker/interface proposal. Không tạo human seed, approval hoặc hồi sinh lost.

## Q6 — Manifest runner / R02

Preflight status `BLOCKED_DATA_HANDOFF`: authorized tracking handoff không có reviewed-seed R02 package đầy đủ. Không truy cập role folder khác, gold/evaluation, hoặc chạy R02. `run-dmd-offline.mjs` hiện kiểm soát S01/S02, mapping/checksum, seed review, config/runtime provenance, path, cancellation, lock và atomic no-overwrite; arbitrary manifest-driven sequence path và broad manifest tests chưa được thêm. R02 chỉ chạy sau khi Lead cấp source, ACL/license, index/mapping, dimensions/checksums, reviewed seed, taxonomy và locked config/output revision.

## Q7 — Profiling và stress

Historical P1 profile ghi source SHA, warmups, measured repeats, cache parity, per-step/sequence timing, scheduler/cache và buffer memory. P3 held-out baseline có timing như bảng trên. Existing tests cover determinism, buffer integrity, cancellation, edge/invalid input, low texture và repeated texture. Stress 120-frame debug run có sẵn. Historical profile không được gọi là P3 remeasurement; held-out long sequence, expanded image-size/memory growth matrix và stage CSV mới còn pending.

## Q8 — Handoff học thuật toán

Đã tạo `TRACKING_ALGORITHM_GUIDE.md`, `TRACKING_MENTOR_PRESENTATION.txt` và `TRACKING_DEFENSE_QA.md`. Các file giải thích brightness constancy, optical-flow constraint, LK least squares, eigenvalue, pyramid, coarse patch matching, interpolation, fallback, forward-backward, drift, reference, NME/PCK/coverage và annotator trade-offs. Không có correction/frame hoặc time/sequence thật được tuyên bố.

## Tests, scope, CI

- `npm test`: build và extension suite PASS, 324/324.
- Offline runner compatibility suite: 31/31 PASS.
- P3 metric suite: 5/5 PASS.
- P2 analyzer suite trên branch P3: 2/2 PASS; audit branch focused mutation suite trước đó: 8/8 PASS.
- Python unittest: 14/14 PASS.
- `python scripts/check_scope.py --layout`: PASS trước commit artifacts cuối; branch base/head check sẽ chạy sau commit.
- PR nghiên cứu [#68](https://github.com/VilaFive/N1-02C-Landmark-Propagation/pull/68): scope, backend, extension-core, Windows setup và extension-package PASS; extension-publish SKIPPED theo workflow. Kết quả được xác minh trên HEAD `5fab0f1`.

## Artifact index

- `Q1_Q8_REQUIREMENT_TRACEABILITY_MATRIX.csv`: per-requirement status and remaining issue.
- `P3_EXPERIMENT_PROTOCOL.md`, `P3_HELDOUT120_PROTOCOL.json`, `P3_HELDOUT120_REPORT.md`, synthetic manifests, candidate freeze, dev/test CSV/JSON summaries and six SVG charts.
- `P3_DEV_RESULTS.md`, `P3_ACCURACY_RESEARCH_REPORT.md`, `metric_validation_report.md`.
- `REFERENCE_STRATEGY_REPORT.md`, `MANIFEST_DRIVEN_RUNNER.md`, `R02_PREFLIGHT_REPORT.md`, `P3_PROFILING_REPORT.md`.
- Q8 guide, presentation and Q&A documents.
- Private audit and Q2 raw reports are excluded from the repository; checksums and local execution ledgers remain in ignored/private storage.

## Next actions

1. Lead reviews PR #67 and its CI.
2. Open the separate P3 research PR and inspect CI on its actual HEAD.
3. Lead supplies the authorized R02 reviewed-seed batch and evaluator confirms the allowed aggregate handoff.
4. Implement a separately specified non-adjacent offline reference API before fixed/adaptive tests.
5. Run the still-pending held-out 120-frame and expanded Q7 stress matrix only after a new frozen protocol.
