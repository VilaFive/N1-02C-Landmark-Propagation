# Member 5 — Independent Evaluation & Benchmark

Assignment: Lead-owned roster in PLAN.md or approved issue. Proposed tasks VF-047 → VF-052 → VF-057. Initial branch `benchmark/VF-047-eval-protocol` only after confirmed assignment. Scope: backend/app/metrics.py, backend/app/benchmark.py, backend/tests/test_face.py, backend/tests/test_benchmark.py, benchmark/evaluation/, docs/BENCHMARK.md; no mandatory coding. Check .github/scope.json.

Read PRODUCT_SPEC, VF50_GUIDELINE and BENCHMARK. 10× is an illustrative goal, not observed. Report seed/processing/review/save, position/state and missing coverage, independent gold and per-condition results. No QC dashboard required.

## Research question
Tool có thực sự tiết kiệm thời gian và công sửa mà vẫn đảm bảo chất lượng?

## Labeling contribution
Small mixed held-out batches, independent labeling or QC; never see same clip's gold while acting as pilot annotator. Other four continue dev; no daily availability needed. No real labels/images in Git. Benchmark coordinates independent QC; report actual time and case coverage.

## 21-day checkpoints
| Days | Task | Work and deliverable |
|---|---|---|
| 1–2 | VF-047 | Agree metric definitions, normalizer, tolerance, seed/stride, privacy and receive one small independent QC batch. |
| 3–4 | VF-047 | Label or QC a short mixed batch when available; record reviewed/unresolved and return via approved channel. |
| 5–7 | VF-047 | Cross-review next queued batch or audit independent gold; Lead assigns substitute independent reviewer if unavailable. |
| 8–10 | VF-052 | Dry-run metric and timing protocol on synthetic data; validate denominator/exclusions, use prepared script if desired. |
| 11–14 | VF-052 | Verify frozen SHA/config, independent split and batch status; choose manageable pilot units. |
| 15–17 | VF-057 | Run independent manual/assisted trial or audit completed paired batches when available, verify actual times and corrections. |
| 18–21 | VF-057 | Summarize completed QC, NME, corrections/frame, time/sequence, missing coverage and limitations; mark unfinished explicitly. |

## Acceptance
Independent gold or review, batch status and reviewer, correct NME normalizer, reviewed correction count and timer provenance, seed/reseed policy, exclusions and coverage, reproducible summary. No proxy as measured correction/time.

## Fallback
If unavailable, queue self-contained batches and hand off status; Lead arranges independent backup reviewer. Other four develop on dev without waiting. If tool late, validate gold/protocol and mark actual pilot blocked. No mandatory code. Stay within assigned scope; next VF task needs approval.

## Handoff
One issue/PR per assigned task; record checkpoint, actual evidence/test or approved artifact reference, unresolved cases and next. Data-only work may remain outside Git, use sanitized status. Explain input/output, research question and one real or clearly synthetic example. Lean/Guided per START_HERE. No claim that an unreviewed batch passed.

## Immediate Build Phase 03/12
Read BUILD_PHASE.md, DATA_PROTOCOL.md and DATA_HANDOFF.md. First batch 02/12: receive eight target gold labels and two seed review tasks through restricted Drive, independent QC when available. Receive frozen predictions separately from M4, never share gold with tracker; audit metric definitions, coverage and actual corrections/time if measured. No dev gate. Actual counts/limits, no mandatory quota. Follow assigned branch/scope; handle/task still needs Lead confirmation.

## Kickoff thực thi VF-047 — QC độc lập, không chặn dev
Input riêng `05_evaluation` (link Restricted Lead gửi); kiểm README/mapping/taxonomy/status và số ảnh, chưa coi output đã có. Nhận seed reference qua Lead, gold M2/M3 và frozen predictions M4 qua evaluator-only paths khi sẵn. Chia batch QC: 2 seed/100 ID, 4 gold M2/200 ID, 4 gold M3/200 ID; có thể tách từng ảnh, ghi reviewer, lỗi ID/coordinate/visibility, pass/needs fix/unresolved, không tự duyệt nhãn mình. Nếu chưa có label/prediction, chuẩn bị protocol NME normalizer/denominator/exclusions, coverage, state errors, correction count thực đo, time/sequence, synthetic dry-run trong scope; không đợi M4. Khi bận báo batch pending, Lead chỉ định independent backup. Không chia sẻ gold với tracker; không dùng cùng clip gold đã xem để làm pilot annotator. Bàn giao 03/12 các batch đã QC + metric protocol/actual measured results nếu đủ, nêu rõ chưa đo/blocker. Không suy số điểm sửa hoặc thời gian từ NME; không mandatory code. Không truy cập batch người khác trừ được chỉ định reviewer, không thay tracker/geometry/UI.

## Research implementation reference
Read METHODOLOGY §§2,6,7 and BENCHMARK. VF-047: QC small batches and agree eligibility/normalizer/tolerance/aggregation, synthetic examples of coverage/missing/undefined and common-support error; no wait for tracker. VF-052 after assignment: audit frozen configs, staged ablation M0–M4 and separate MP, per-method coverage/error on common support, false-warning/latency only with evidence, split/freeze. VF-057 independent held-out and manual/assisted actual pilot audit. No unmeasured correction/time or self-approved gold. Async small queue and backup reviewer preserve workload and independent evidence; report actual pending batches.

Read ALGORITHM_THEORY §§9–10 and BENCHMARK for numerical examples and common-support/coverage comparison. Agree normalization before evaluation; synthetic numbers are not results.
