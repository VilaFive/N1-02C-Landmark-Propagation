# Hướng dẫn thuật toán tracking VF50

## M0, M1, M2

- **M0 — Static Baseline:** giữ tọa độ seed qua các frame. Cách này đơn giản, nhanh và thường có coverage 100%, nhưng không theo chuyển động.
- **M1 — Optical Flow:** dùng Lucas–Kanade nhiều tầng để tìm chuyển động cục bộ từ ảnh trước sang ảnh sau.
- **M2 — Validated Optical Flow:** chạy luồng tiến và lùi; loại proposal khi sai khác forward–backward vượt ngưỡng hoặc bị ambiguity rejection. Việc bị loại là `lost`, không tự tìm lại và không chứng minh điểm bị che khuất.

Đây là ba phương pháp tracking hình học, không phải ba mô hình deep learning. Source chính nằm ở `packages/qc-core/src/tracking/pairwise.ts`, `image.ts`, `forward-backward.ts` và `config.ts`.

## Optical flow và Lucas–Kanade

Brightness constancy giả định cường độ ảnh của một điểm nhỏ không đổi đáng kể giữa hai frame:

`I(x, y, t) ≈ I(x + u, y + v, t + 1)`.

Khai triển Taylor bậc nhất cho ràng buộc optical flow:

`Ix u + Iy v + It = 0`.

Đây là một phương trình có hai ẩn `u, v`; một pixel không đủ để xác định cả hai. Aperture problem xuất hiện khi chỉ nhìn một đoạn cạnh: chuyển động dọc theo cạnh khó quan sát. Lucas–Kanade giả định các pixel trong một cửa sổ nhỏ có chung chuyển động và giải least squares:

`G d = b`, với `G = Σ w [Ix Iy]ᵀ[Ix Iy]`, `d = [u v]ᵀ`, `b = -Σ w [Ix Iy]ᵀ It`.

Nếu hai trị riêng của ma trận gradient nhỏ, patch thiếu cấu trúc để định vị ổn định. `minEigenvalue` dùng làm điều kiện chất lượng số; hạ ngưỡng quá thấp có thể giữ các proposal nhiễu thay vì tăng thông tin thật.

Ví dụ tổng quát: nhiều pixel có gradient theo cả x và y giúp `G` có đủ hạng. Một patch phẳng hoặc chỉ có một cạnh dài làm một trị riêng nhỏ; bước giải có thể khuếch đại nhiễu.

## Gaussian pyramid và pyramidal LK

Ảnh được làm nhỏ theo nhiều mức Gaussian. Tracker ước lượng ở mức thô trước, rồi phóng đại dịch chuyển để khởi tạo mức mịn. Mục tiêu là tăng vùng hội tụ với chi phí tính toán hữu hạn. Chi tiết nhỏ có thể mất ở mức thô; nhiều mức hơn cũng tốn thời gian và nội suy. `maxLevel` không đồng nghĩa độ chính xác luôn tăng.

Window size điều khiển vùng pixel dùng chung chuyển động. Window lớn tăng số quan sát và khả năng chịu texture yếu, nhưng có thể trộn chuyển động của lông mày/mắt/môi hoặc vùng biên. Window nhỏ giữ tính cục bộ nhưng ít gradient hơn.

## Coarse search, patch matching và nội suy

Coarse search trong `pairwise.ts` so sánh patch tại các displacement lân cận bằng sai số bình phương trung bình (SSD/MSSD theo code), rồi chọn ứng viên tốt nhất. Biên phân biệt runner-up với best là `second_score - best_score`; margin nhỏ cho thấy nhiều ứng viên tương tự và có thể bật ambiguity rejection. Repetitive texture dễ tạo nhiều cực tiểu tương đương.

Bilinear interpolation lấy tổ hợp có trọng số của bốn pixel gần tọa độ thập phân. Nó cho phép ước lượng subpixel nhưng không tạo thêm thông tin ảnh; blur và lượng tử hóa vẫn giới hạn độ chính xác.

Pyramid fallback thử phương án mức khác khi đường tìm ở mức sâu không hội tụ theo điều kiện implementation. Fallback có thể cứu một số track hoặc tốn thêm runtime; nó không phải bằng chứng rằng correspondence đúng.

## Forward–backward consistency và drift

M2 track `p` từ ảnh trước sang ảnh sau được `p_f`, rồi track ngược thành `p_back`. Sai số là:

`e_FB = ||p - p_back||₂`.

Ví dụ: nếu sai số xuôi-ngược 0.4 px dưới ngưỡng đã khóa, điểm vượt qua phép kiểm tra nhất quán này; điều đó không chứng minh nó cùng semantic landmark. Một pattern lặp có thể tạo vòng đi-về nhất quán nhưng sai điểm.

Khi mỗi frame kế tiếp dùng proposal trước làm input, sai số nhỏ có thể tích lũy theo thời gian. Reacquisition hay đổi reference có thể giảm drift nhưng thay đổi semantics, provenance và khả năng giữ correspondence. Contract hiện hành dùng frame liền kề; non-adjacent reference cần prototype riêng, không giả vờ là frame kế tiếp.

## Reference và tính nhất quán với annotator

Consecutive reference dùng frame trước. Fixed seed reference luôn so với ảnh seed, có thể tránh trôi tọa độ nhưng ngày càng khác appearance theo thời gian. Adaptive keyframe có thể đổi ảnh tham chiếu theo chính sách dựa trên age, motion, gradient và consistency quan sát được. Mọi proposal vẫn là draft; chỉ người có quyền mới xác nhận seed/reseed. Proposal không tạo `HumanSeed`, không đổi generation và không hồi sinh `lost`.

## Metrics và cách đọc

Pixel error e = sqrt((x_pred-x_gt)^2 + (y_pred-y_gt)^2). NME là lỗi chia normalizer khóa trước. PCK@5 là số eligible slot có proposal hợp lệ trong 5 px chia toàn bộ eligible slots. Coverage là valid proposal slots chia eligible slots. Common-support NME chỉ so IDs được đề xuất bởi mọi method trong cặp so sánh.

Lost không có lỗi bằng 0; nó vẫn nằm trong coverage/PCK denominator. NME thấp trên điểm còn sống không tự cho biết có bao nhiêu điểm bị mất. M0 có thể đạt coverage 100% nhưng sai lớn. FB nhỏ cũng không đảm bảo correspondence semantic đúng. Tracking nhanh không phải toàn bộ thời gian gán nhãn; hiện không có số correction/frame hay time/sequence được evaluator xác nhận.

## Evidence đã đo và giới hạn

Dev synthetic R3 không chọn được candidate theo gate đã đăng ký. Held-out synthetic pairwise (7 case × 3 seed; 1,050 eligible slots/method) cho M0/M1/M2 lần lượt coverage 100.0%/71.05%/65.14%; micro NME 18.42%/1.46%/0.43%; PCK@5 66.57%/70.29%/65.14%. Hard-case coverage là 100%/32.44%/18.89%. M2 proposal lỗi thấp hơn trên các điểm còn sống nhưng mất nhiều điểm hard hơn. Đây là kết quả fixture synthetic cụ thể, không phải DMD accuracy hoặc lời khẳng định method tổng thể tốt hơn.

Checkpoint held-out riêng gồm 120 frame/119 bước, seed synthetic 92003, cho M0/M1/M2 coverage 100.00%/82.02%/82.00%, micro NME 16.7549%/0.8219%/0.8219%, PCK@5 20.86%/81.48%/81.46%. M1 và M2 mất 10 slot ngay transition đầu; M2 mất thêm một slot. Đây là baseline-only drift check, không có candidate để xác minh. Xem `P3_HELDOUT120_REPORT.md` và `P3_PROFILING_REPORT.md` để biết config, runtime và giới hạn.

Historical evaluator dev numbers trong prompt là kết quả do Lead cung cấp, không được đo lại ở sprint này. Q2 P2 audit là chẩn đoán từ diagnostics; không có image review nên không kết luận blur, occlusion, lighting hay head pose là nguyên nhân.

## Hướng nghiên cứu tương lai

### Motion prior (research-only)

An opt-in `motionPriorEnabled` mode estimates each point's recent displacement with a robust component-wise median, then offsets the center of the coarse search. It needs at least two accepted steps; lost points stay lost. Its `motion-prior-v1` algorithm identity and effective-config hash differ from M1/M2, while the defaults retain their historical identities and hashes. On two new 20-frame gradual-translation synthetic development sequences, the prototype matched M1's coverage, common-support error and PCK exactly, with no loss reduction. Runtime varied by seed, so no candidate was selected. The implementation is not evidence of real-face benefit.

### Fixed and adaptive reference experiment

An offline-only research entry point now accepts an honest anchor frame and a later target; the ordinary PairwiseTracker still requires adjacent frames. On two 60-frame synthetic translation sequences, fixed-seed tracking had about 63–64% coverage and large final errors. Adaptive keyframes lowered final common-support error by 19.5–36.9% versus consecutive M2, but coverage fell by 8.1–10.2 percentage points and first/carried losses increased. The predeclared gate therefore rejected the candidate. Proposals remain drafts and lost points are not reacquired. See `REFERENCE_STRATEGY_REPORT.md`.

V1 failed because its older anchor could reduce drift among surviving points while losing too many proposals; the preregistered coverage gate rejected that trade-off. V2 changed the policy by limiting anchor age to eight frames and trying a same-step consecutive M2 fallback before current rejected slots were marked lost. On its locked acceleration/reversal synthetic test, V2 preserved 100% coverage and PCK, had no gross errors or losses, and reduced common-support NME by 41.21% and 45.07%. A separate frozen generalization development check then missed the required 10% NME gain in all eight rotation, localized-deformation, persistent-occlusion, and reference-texture-mismatch comparisons; one occlusion case also exceeded the runtime limit. The evidence therefore supports V2 only as a research candidate for its original synthetic motion family, not as a general tracker or product default. See `REFERENCE_STRATEGY_REPORT.md`.

Face detector YOLO chỉ tìm vùng mặt; YOLO Pose cần custom schema 50 landmark. SAM 3 mask không tự tạo semantic correspondence. MediaPipe Face Landmarker có schema riêng nên cần mapping 478→VF50 được evaluator xác minh. TAPIR/CoTracker cần kiểm license, model size, runtime và khả năng browser-local. Hybrid có thể phối hợp optical flow và detection nhưng cần đánh giá độc lập. Không model nào được tải hoặc tích hợp trong nghiên cứu này.

## Manifest execution checkpoint

`run-manifest-tracking.mjs` accepts a versioned sequence manifest and a separate approved-config file, decodes each PNG into source pixels, runs the existing M0/M1/M2 step tracker, and freezes predictions plus lineage/provenance/checksums. Synthetic acceptance covered five independent 120-frame sequences. This verifies execution and artifact consistency only. It is not accuracy evidence; no R02 or gold was opened, and real execution still needs an authorized reviewed seed and independently approved config.

The runner now has synthetic fault-injection coverage for changes to tracked source/runtime and every declared input identity after preflight, staging write failure, cancellation immediately before publish, an output appearing after preflight, and concurrent calls. Invalid runs do not publish a freeze and clean only their own lock/staging; output created by another process is preserved. Its lock coordinates cooperating processes only. This is evidence about runner failure behavior, not tracker accuracy or protection from arbitrary processes that ignore the lock.

The opt-in Q7 detail profile samples bilinear interpolation calls and records patch allocation, gradient/residual exclusive work, forward/backward remainder, FB validation and output validation. A three-case synthetic on/off study found exact prediction parity in all six M1/M2 case pairs. Median instrumentation overhead ranged −4.60% to +6.69% on one host, with 63–90% stage attribution; the rest remains unattributed. This is diagnostic evidence, not a runtime improvement claim. No M1/M2 defaults changed.

## Adaptive Reference V2 development evidence

V1's coverage loss failed its frozen selection gate. V2 used new 120-frame acceleration/reversal fixtures, maximum anchor age eight, and same-step consecutive fallback before current loss was committed; it never revived an ID already lost on a previous frame. V2 passed the locked synthetic test on seeds 46513/46519 with 100% coverage/PCK, zero gross errors/loss, NME reductions of 41.21%/45.07%, and median runtime ratios of 1.019×/0.848×. Its separate generalization development gate failed across rotation, deformation, occlusion, and reference mismatch. Reserved generalization test seeds 46713/46719 remain unopened. Status is `DEV_GATE_PASS`, `SYNTHETIC_TEST_PASS`, research candidate for acceleration/reversal synthetic fixtures only; product approval and real-data evaluation remain pending. No default or production contract changed.

## Photometric normalization in LK refinement

An offline LK refinement option estimates bounded local gain and bias from source/target patch samples, then normalizes the target patch before computing residual updates. It raised illumination-case coverage to 100% and cut mean error by 96.8–99.6% in development. It was still rejected after the locked test: clean-control mean error increased 0.01041 px on seed 46619, exceeding the unchanged 0.01 px regression limit. That limit was frozen before test evaluation; changing it after seeing the result would invalidate the test as independent evidence. This is isolated single-step synthetic evidence, not full-sequence performance. Affine normalization remains `SYNTHETIC_TEST_FAIL` and is not enabled by M1/M2. Bounded 0.75 damping did not recover illumination-case coverage.

Before any independent evaluation, reviewers should confirm the source and effective-config hashes, verify the untouched generalization test split stays unopened, use the locked M0/M1/M2 baseline and predeclared metrics/gates, keep gold inaccessible to the tracker, and report coverage/PCK alongside conditional NME. Product approval and real-data evaluation are separate decisions; a passing synthetic result alone cannot supply either.
