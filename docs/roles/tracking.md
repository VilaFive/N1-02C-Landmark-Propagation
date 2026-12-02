# Member 4 — Tracking Algorithm & Recovery

Assignment: Lead-owned roster in PLAN.md or approved issue. Proposed tasks VF-046 → VF-051 → VF-056. Initial branch `tracking/VF-046-optical-flow` only after confirmed assignment. Scope: packages/qc-core/src/tracking/, packages/qc-core/tests/tracking/, backend/app/tracking/, backend/tests/tracking/, research/tracking/. Product browser implementation required; Python prototype optional. Check .github/scope.json.

Read VF50_GUIDELINE.md and TRACKING_RESEARCH.md before choosing mapping/algorithm. Quang repo reference; no reuse without permission/license. Compare model-only, LK and hybrid; browser-local, automatic preprocessing, no UI knobs.

## Research question
Làm sao hạn chế drift và xử lý mất dấu khi tracking landmark?

## Labeling contribution
Rapid motion, blur, grayscale/IR, dark/overexposed/backlight; label simple/medium clips to understand errors; member 2/3 cross-review. No real labels/images in Git. Benchmark coordinates independent QC; report actual time and case coverage.

## 21-day checkpoints
| Days | Task | Work and deliverable |
|---|---|---|
| 1–2 | VF-046 | Research LK optical flow and run synthetic motion fixture; read PairwiseTracker contract; verify LK browser API, CSP, license and dependencies with Lead. |
| 3–4 | VF-046 | Implement browser-local pairwise tracking with original image pixels, status and correct semantic IDs. |
| 5–7 | VF-046 | Test forward/backward consistency, out-of-bounds, no texture, loss and identity; report real baseline comparison on dev. |
| 8–10 | VF-051 | Develop consistent pair preprocessing, drift/loss, MediaPipe prior/recovery candidate or explicit stop/reseed; use case evidence from members 2/3. |
| 11–14 | VF-051 | Compare configurations on same dev seeds/stride, report NME/coverage/runtime, freeze algorithm and config. |
| 15–17 | VF-056 | Analyze frozen held-out aggregate failure categories from Benchmark; no tuning on hidden gold. |
| 18–21 | VF-056 | Deliver tested browser tracker module and reproducible runner/config, CPU/RAM, cancellation and limits; no server dependency. |

## Acceptance
Actual browser-local image-based tracking (not copy), status per point, missing/lost explicit, no guessed visibility, seed preserved, forward/back checks, recovery policy, test evidence and fair baseline comparison.

## Fallback
No approved OpenCV dependency/video: synthetic array/translation tests and interface, ask Lead before install. No gold: use known synthetic shifts and dev fixture; no claims about real accuracy. Stay within assigned scope; next VF task needs approval.

## Handoff
One issue/PR per assigned task; record checkpoint, actual evidence/test or approved artifact reference, unresolved cases and next. Data-only work may remain outside Git, use sanitized status. Explain input/output, research question and one real or clearly synthetic example. Lean/Guided per START_HERE. No claim that an unreviewed batch passed.

## Immediate Build Phase 03/12
Read BUILD_PHASE.md, DATA_PROTOCOL.md and DATA_HANDOFF.md. First batch 02/12: receive S01/S02 full 120-frame sequences + reviewed seeds and mapping from M4 folder if authorized. No gold access. Start copy/LK synthetic and approved real data, MediaPipe comparator if feasible; Python research PoC okay for milestone, browser implementation still required. Lead/Codex owns VF-048 integration, do not edit extension/shared interfaces. Actual counts/limits, no mandatory quota. Follow assigned branch/scope; handle/task still needs Lead confirmation.

## Kickoff thực thi VF-046 — tracking không phải training
Input riêng: `04_tracking` (link Restricted Lead gửi), 2 chuỗi S01 3900–4019 và S02 690–809, 120 frame/clip stride 1, reviewed_seed khi Lead bàn giao. Đọc README/mapping/taxonomy/status; kiểm đủ ảnh và thứ tự, không truy cập gold/evaluation. Thiếu seed/data: bắt đầu synthetic motion fixture ngay. Không cần train model. Copy baseline giữ tọa độ seed, rồi pyramidal Lucas–Kanade (Python OpenCV calcOpticalFlowPyrLK PoC được phép cho 03/12), thêm forward–backward consistency, out-of-bounds/lost/texture tests. Không giả tọa độ cho lost, không đổi semantic ID/visibility. Same seed/stride/frames, giữ prediction nguyên bản, method/version/config, latency và coverage. Kết quả dự kiến tối đa 2×119×50 ID mỗi method, không phải claim đủ coverage. Bàn giao code/test trong scope, output real riêng trên Drive sau freeze, báo method/config/status, không code UI/adapter; Lead tích hợp. MediaPipe pretrained per-ID mapping có M2 hỗ trợ, model-only/hybrid là mở rộng tùy thời gian và quyền/deps; không bắt buộc ngày 03/12. VF-051 recovery/stop/reseed chỉ sau Lead giao, phối hợp evidence M2/M3; không tự nhận task mới. Browser-local là mục tiêu cuối, không bắt người dùng cài Python/server.

## Research implementation reference
Read METHODOLOGY §§2,3,5,6,7. VF-046: M0 Copy, M1 pyramidal LK, M2 FB check isolated on same seed/frames, synthetic known-motion/texture/boundary/loss tests and frozen raw predictions. Explain LK least squares, conditioning, FB error and parameter rationale; candidate grids dev only, not guideline thresholds. VF-051 after assignment: compose approved TV2 checker (M3) and TV3 adaptive policy (M4), optional MP comparator/recovery after mapping/license/runtime approval. VF-056 frozen regression. No mandatory training, no UI/adapter/evaluator changes, no gold access. Preserve method/status/lineage, report runtime and actual evidence, not simply API call.

Required study before VF-046: ALGORITHM_THEORY §§2–5,8–10; derive normal equations and explain aperture problem, pyramid, FB example, failure cases, API parameters and tests. Use verified sources R1–R4/R6/R9, cite in research/slide notes. Do not copy external sample wholesale or assume model weights approved.
