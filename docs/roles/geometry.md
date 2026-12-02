# Member 2 — Ground Truth & Landmark Geometry

Assignment: Lead-owned roster in PLAN.md or approved issue. Proposed tasks VF-044 → VF-049 → VF-054. Initial branch `geometry/VF-044-guideline-gold` only after confirmed assignment. Scope: research/geometry/, packages/qc-core/src/geometry/, packages/qc-core/tests/geometry/; no mandatory code. Check .github/scope.json.

VF50_GUIDELINE.md is verified V1 semantic summary. Verify actual job taxonomy/mentor applicability and mapping 478→50 per ID using reviewed gold; upper eyebrow boundary, correct nose endpoint, lips and valid coincident points. No blanket drift threshold or model confidence as state.

## Research question
Làm sao biết điểm vẫn đúng vị trí và đúng ngữ nghĩa qua thời gian?

## Labeling contribution
Head turns, bow/raise, expression and normal sequences; independent manual landmarks, cross-review with member 3. Label counts adjusted after timed sample. No real labels/images in Git. Benchmark coordinates independent QC; report actual time and case coverage.

## 21-day checkpoints
| Days | Task | Work and deliverable |
|---|---|---|
| 1–2 | VF-044 | Read VF50_GUIDELINE and authorized original/diagram; record job applicability and unclear rules and ask Lead about ambiguous visibility. |
| 3–4 | VF-044 | Select authorized dev clips, manually label seed and subsequent chosen frames, record identity and sampling. |
| 5–7 | VF-044 | Cross-review labels, identify contour/eye/lip/nose/brow changes; establish valid vs invalid examples. |
| 8–10 | VF-049 | Create reviewed geometry criteria and synthetic examples (optional scripts) for drift, shape and semantic swaps. |
| 11–14 | VF-049 | Apply criteria to dev tracker output, file reproducible failures for member 4, freeze rule evidence. |
| 15–17 | VF-054 | Review frozen results using assigned independent batch; report aggregate geometry failures without revealing held-out gold for tuning. |
| 18–21 | VF-054 | Deliver reviewed labels through approved channel, geometry checklist, rule limitations and examples for defense. |

## Acceptance
Verified IDs/side/visibility, independent labels and cross-review record, normal and unusual valid cases, false-warning counterexamples, no geometry rule claimed as absolute; optional scripts have tests.

## Fallback
Missing job-specific clarification: only verified subset or mark unknown and ask Lead; prepare case matrix and synthetic examples. Tracker late: independent labeling and manual consistency QC. No need to code to finish core deliverable. Stay within assigned scope; next VF task needs approval.

## Handoff
One issue/PR per assigned task; record checkpoint, actual evidence/test or approved artifact reference, unresolved cases and next. Data-only work may remain outside Git, use sanitized status. Explain input/output, research question and one real or clearly synthetic example. Lean/Guided per START_HERE. No claim that an unreviewed batch passed.

## Immediate Build Phase 03/12
Read BUILD_PHASE.md, DATA_PROTOCOL.md and DATA_HANDOFF.md. First batch 02/12: four independently annotated target frames (2 S01 + 2 S02) from M2 Drive folder if authorized, no tracker suggestion. Verify shared taxonomy/mapping, return annotations in own output folder and cross-review member 3. Do not wait for extension; native CVAT local or authorized shared environment. Actual counts/limits, no mandatory quota. Follow assigned branch/scope; handle/task still needs Lead confirmation.

## Kickoff thực thi VF-044 — không chỉ gán bốn ảnh
Input riêng: `02_gold_m2` (link Restricted Lead gửi), S01 frame gốc 3930/3960, S02 720/750; CVAT local index đối chiếu mapping. Mở README/mapping/taxonomy/status, kiểm đủ 4 PNG; tự gán Shape 7 skeleton/50 ID, không model làm gold, export CVAT XML vào output được phép, ghi ambiguity và cross-review M3. Không cần đợi seed/tracker.
Cùng ngày: lập checklist đúng/sai về khoảng cách tương đối, thứ tự semantic ID, mắt/môi/contour và trạng thái; tạo synthetic 50-point fixtures gồm chuyển động hợp lệ (quay/scale, biểu cảm, nhắm mắt) và lỗi (swap ID, outlier, drift cục bộ). Thử distance ratio, similarity/Procrustes hoặc affine/RANSAC như giả thuyết, không ép mọi mặt rigid. Ghi false positives/counterexamples; không suy ra visibility hoặc sửa tọa độ tự động. Có thể thử mapping MediaPipe 478→VF50 trên synthetic/authorized dev, per-ID evidence, đánh dấu unmatched; không lấy model làm gold. VF-044 chỉ checklist, nghiên cứu/fixture độc lập trong scope; module Geometry Check và dev comparison ở VF-049 sau khi Lead giao. Không sửa tracker/adapter/UI. Bàn giao ngày 03/12: 4 annotation + review status, checklist/ambiguities, ít nhất một ví dụ hợp lệ và một lỗi synthetic có lý giải (không bịa số liệu). Tuần sau module nhận point IDs/coordinates/status, trả warning+reason, thử false-warning và gửi evidence M4; M4 quyết định triển khai recovery, Lead tích hợp.

## Research implementation reference
Read METHODOLOGY §§2,4,6,7. VF-044: 4 independent gold + per-region rule table + synthetic valid/invalid fixture set + draft VF50↔MP mapping evidence (mark unmatched); explain normalized distance/similarity-fit residual and limitations. Work now without tracker. VF-049 after assignment: independent geometry checker with warnings/reasons, stable IDs, missing-anchor handling and false-positive tests; TV4 owns composition for M2→M3. VF-054 frozen audit. No forced shape correction, gold disclosure, tracker changes or hidden-gold tuning. Provide method/config, reproducible test and evidence even when negative.

Required study: ALGORITHM_THEORY §§6,9–10 (R5/R7/R10). Explain similarity fit, normalized distance/residual, nonrigid counterexamples and warning quality before checker implementation.
