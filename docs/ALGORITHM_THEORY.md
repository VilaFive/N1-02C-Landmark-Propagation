# Algorithm theory — tài liệu học và trình bày N1-02C
Ngày kiểm tra nguồn: 02/12/2026. Đọc cùng [METHODOLOGY](METHODOLOGY.md), [CONTRACTS](CONTRACTS.md), [VF50_GUIDELINE](VF50_GUIDELINE.md), [BENCHMARK](BENCHMARK.md). Đây là diễn giải và ví dụ tự xây dựng, không phải bản sao paper, không phải kết quả của nhóm. Method IDs M0–M4 không phải member IDs. Mọi thuật toán mở rộng đều là giả thuyết cần thử nghiệm; không bắt buộc training, không dùng gold để chạy tracker.

## 1. Lộ trình đọc theo người
| Ai | Đọc | Phải hiểu và giải thích lại |
|---|---|---|
| TV4 | §2–5, 8–10, nguồn R1–R6/R9 | sparse flow, normal equations, pyramid, FB, loss, model mapping, API và tests |
| TV2 | §6, 8–10, R5/R7/R10 | similarity fit, residual, semantic geometry, counterexamples |
| TV3 | §7–10, R8/R9 | ảnh hưởng blur/exposure, ROI, policy, first loss/recovery |
| TV5 | §9–10, R10 | eligible mask, coverage, NME, freeze và pilot |
| Lead/Codex/Claude | §4–5, 8–10 và METHODOLOGY §8 | original pixels, contract, draft lineage, human review, UI truthful |
Agent đọc lý thuyết trước khi code; không sao chép sample API rồi coi như hiểu. Trình bày assumptions, failure, tham số, test, chứng cứ và giới hạn. Chỉ dùng dữ liệu/Drive được cấp quyền; không upload ảnh, nhãn hoặc paper PDF vào Git.

## 2. M0: Copy baseline và bài toán theo điểm
Với frame đầu I_0, con người gán P_0 gồm tối đa 50 tọa độ có semantic ID. Tọa độ gốc p=(x,y), x sang phải, y xuống dưới; quy ước image-side theo guideline. M0 giữ p_hat(t)=p(0) mọi t>0 trong open-loop. Nếu mặt tịnh tiến +8 px theo x, điểm M0 sai 8 px dù không có lỗi detector. Đây là control tối giản. Không biến copy thành ground truth. Khi pilot có human reseed, đó là protocol riêng. Không thay điểm mất dấu bằng tọa độ cũ rồi tính là valid.

## 3. M1: Lucas–Kanade từ lý thuyết đến phép tính
Nguồn R1–R3. Bài toán registration dùng thông tin gradient ảnh để tìm vị trí khớp; LK sparse phù hợp 50 điểm đã có seed hơn dense flow toàn ảnh. Với ảnh grayscale I,J và điểm p, tìm displacement d=(u,v) tối thiểu hóa SSD trong cửa sổ W:
$$
E(d)=\sum_{q\in W} w_q[I(q)-J(q+d)]^2.
$$
Với motion nhỏ và độ sáng ổn định, tuyến tính hóa quanh vị trí hiện tại cho mỗi pixel:
$$
I_xu+I_yv+I_t=0.
$$
I_x,I_y là gradient theo không gian, I_t là thay đổi intensity theo thời gian (không phải chỉ số frame). Một phương trình hai ẩn không đủ: aperture problem. Giả định motion gần đồng nhất trong cửa sổ nhỏ, xếp các hàng A_q=[I_x,I_y], b_q=-I_t, giải weighted least squares:
$$
A^TWA\,d=A^TWb,\quad
G=\begin{bmatrix}\sum w I_x^2&\sum w I_x I_y\\ \sum w I_x I_y&\sum w I_y^2\end{bmatrix}.
$$
G cần đủ rank và điều kiện số tốt; dùng solver thay vì nghịch đảo mù. Eigenvalue nhỏ cho thấy thông tin yếu theo ít nhất một hướng; vùng da phẳng, cạnh đơn hoặc lặp texture có thể thất bại. API LK iterative dùng cập nhật local warp và nội suy subpixel, không chỉ giải hệ một lần.

**Ví dụ tự tạo, không phải DMD:** A=[[2,0],[0,3],[2,3]], b=[4,3,7], W=identity. G=[[8,6],[6,18]], Aᵀb=[22,30]. Giải d=(2,1). p=(420,310) → (422,311). Nếu mọi hàng A chỉ có gradient x, không suy ra v; phải đánh dấu unreliable hoặc dùng fallback đã kiểm thử. Không tự đổi vị trí điểm seed sang corner detector (mất ngữ nghĩa VF50).
Giả định giới hạn: ảnh đổi sáng, specular reflection, texture mờ, occlusion, nonrigid motion, chuyển động ra khỏi mặt phẳng. Lỗi từng cặp nhỏ có thể tích lũy drift. Độ đúng tại từng semantic ID cần gold độc lập, không suy ra từ SSD thấp.

## 4. Pyramidal LK và triển khai
Nguồn R2/R3/R4. Pyramid làm mịn rồi downsample ảnh; ở level L, tọa độ gần p/2^L và displacement gần d/2^L. Coarse-to-fine: tìm chuyển động ở ảnh nhỏ, truyền ước lượng lên level mịn hơn và refine. Ví dụ motion 24 px ở level 0 còn khoảng 3 px ở level 3. Không có đảm bảo track được mọi motion 24 px: texture, cửa sổ và occlusion vẫn quan trọng. maxLevel=3 nghĩa tối đa 4 level (0..3), không phải 3. Cửa sổ lớn có thể trộn hai vùng chuyển động; cửa sổ nhỏ thiếu texture. Giữ tọa độ output theo ảnh gốc; không nhân scale lần nữa nếu API đã trả original coordinate.
Python PoC (pseudocode, chưa chạy/không phải source module):
- read two same-sized original images; convert consistently to uint8 gray;
- create prevPts float32 N×1×2 from valid reviewed seed/draft IDs; preserve index↔ID mapping;
- call cv2.calcOpticalFlowPyrLK(prevGray,nextGray,prevPts,None,winSize=(21,21),maxLevel=3,criteria=...,minEigThreshold=...);
- check status first, finite/bounds, then map each point to same ID; lost null with reason; do not infer visibility.
OpenCV.js: cv.calcOpticalFlowPyrLK uses Mats and output status/err; verify specific build exports video tracking function, RGBA→gray, Float32 layout, delete Mats in finally; worker/abort and MV3 CSP/offline assets require approval. API err is not calibrated probability, flags affect meaning; err for failed point undefined. Candidate parameters in METHODOLOGY are sweep suggestions only, not official defaults for product. Record actual version/build/window/levels/termination/flags/minEigThreshold. CPU latency and memory tests on same hardware, no server requirement.

## 5. M2: Forward–Backward consistency (FB)
Nguồn R6. Track p from I_t→I_(t+1), yielding q; track q backward to p_back. Define:
$$
e_{FB}=\|p-p_{back}\|_2.
$$
Both directions must succeed and be finite/in-bounds. Example p=(420,310), q=(425,312), p_back=(423,314), e_FB=5 px. Illustrative threshold 2 px flags this point; a threshold of 5 with strict > would not. Declare comparison convention. FB can be small for a wrong repeated feature; it does not certify semantic match, human visibility or eliminate drift. Paper discusses trajectory consistency; our initial method uses adjacent-pair FB, longer cycle checks optional, separately ablated.
Pseudocode:
    forward = lk(prev, next, points)
    backward = lk(next, prev, valid_forward_points)
    for id:
        if either invalid: mark lost with reason
        else if norm(back[id]-prev[id]) > tau: mark uncertain/lost per contract
        else: keep unreviewed proposal
    return candidate, status, reason, raw FB diagnostics (approved research only)
Do not run backward on invalid point; preserve raw M1 output for ablation, no gold. Test forward valid/back fail, threshold equality, stationary/translation, gradual drift, occlusion, repeated texture, out-of-bounds and missing seed. Compare M1/M2 at same config, report coverage loss and common-support NME, not lower NME alone.

## 6. M3: Geometry and semantic consistency
R5/R7/R10 motivate point-pattern alignment, robust fitting and facial boundary geometry, not a proven VF50 checker. TV2 proposes independent per-region rule table and synthetic fixtures. Runtime scale d_t from valid candidate/seed anchors (never gold) normalizes distances:
$$
r_{ij}(t)=\|p_i(t)-p_j(t)\|_2/d_t,\quad e_{ij}=|r_{ij}(t)-r_{ij}(s)|.
$$
Example 20/100=0.2 vs 40/200=0.2, scale alone does not cause warning. If 80/200=0.4, change 0.2 suggests investigate, not automatically reject. Similarity transform:
$$
\min_{a>0,R^TR=I,\det R=1,b}\sum_{i\in A}w_i\|q_i-(aRp_i+b)\|^2.
$$
Estimate centroids, center matched anchors, covariance/SVD rotation without reflection, scale and translation; check nondegenerate anchors and near-zero scale. Umeyama describes unweighted least-squares similarity; our weighted/robust variant is a candidate extension, not attributed as exact paper formula. Normalized per-point residual compares candidate to predicted aligned reference. RANSAC fits from minimal valid samples, counts inliers by threshold and refits on inliers; optional, no random silently unseeded test. 2D similarity cannot capture out-of-plane head pose or facial expression; affine may mask drift, rigid rules can punish blink/lip motion. Example translate (10,20), scale 1.2, rotate 15° all points: valid; swap two IDs or shift one +30 px: synthetic failure. Also valid closed eyes, coincident points, mouth open and yaw counterexamples. Return warning/reason/unknown, never auto-snap to template, never label occluded from residual. Verify mapping MediaPipe per ID (exact/derived/unmatched) and upper brow/nose/eye/lip conventions. TV4 composes checker only after Lead-approved interface.

## 7. M4: Hard cases, image quality and recovery policy
R8 surveys focus operators in shape-from-focus; it is not proof that a blur threshold predicts DMD tracking. TV3 uses consistent ROI and intensity scale (e.g. gray 0..255), reports ROI source/size, resolution/kernel/border:
$$
\mu=\frac1n\sum I_j,\quad \sigma^2=\frac1n\sum(I_j-\mu)^2,\quad B=\operatorname{Var}(\nabla^2 I).
$$
Discrete Laplacian example center -4, four axial neighbors +1; B measures variation of second derivatives. For flat image B≈0, sharp edges may raise B, but noise can also raise B. Blur, contrast, texture, scaling and exposure affect score; do not claim physical blur ground truth. c_dark and c_bright measure fraction below/above declared intensity thresholds (not proof clipping/occlusion). Synthetic tests: clean texture, gaussian blur, noise, brightness change, saturation, resize; keep original ground truth and transforms, label synthetic. Real IR requires metadata. Record first loss t0, affected IDs, consecutive lost duration, confirmed recovery and false recovery, condition/likely cause separated from observation. Candidate preprocessing gamma I'=255*(I/255)^gamma, gamma<1 brightens normalized image, gamma>1 darkens; CLAHE local contrast, consistent pair preprocessing, no recovery of saturated detail. Evaluate one change vs baseline, preserve original coordinate mapping and time.
TV3 sends quality signal definitions, criteria and failure evidence to TV4. TV4 implements bounded adaptive policy: accept valid draft or flag; retry approved processing or candidate recovery if justified; recheck identity/geometry/temporal consistency; unresolved explicit lost and human review. No confidence calibration implied, no magic weighted score. M4 is candidate group method, must show incremental benefit vs M3.

## 8. Optional pretrained model and point trackers
R9: MediaPipe Face Landmarker pipeline includes face detection, face mesh and optional expression/matrix outputs. Current docs describe 478 landmarks; earlier Face Mesh work R11 describes 468 and is not the current mapping. Model-only MP comparator on same frames (different initialization by design); no training required. Convert normalized image coordinates to pixel scale (xW,yH), handle crop/resize inverse and bounds per actual API/model convention. Face presence/tracking thresholds are task-level not VF50 point confidence. VIDEO mode does not know human correction. Multiple faces require driver association; largest face not proof. TV2 mapping, TV4 model and recovery. Optional prior candidate: align mapped model anchors to reviewed seed reference or valid tracker anchors, recheck individual IDs; uncertain/unmatched stays unknown. Compare model-only vs LK and M4-MP vs M4; not mandatory. No downloading weights/dependencies without Lead approval, license/version/hash/offline WASM/MV3 evidence; no remote inference data transfer.
R12 TAPIR (ICCV 2023) uses per-frame initialization and temporal refinement for tracking query points; optional literature comparison only, not approved browser runtime. Generic point trackers may track image features, not VF50 semantic boundaries when obscured. Heavy neural point tracking not prerequisite. Do not promise latency/accuracy without local measurement.

## 9. Evaluation and reproducibility (TV5)
R10 provides face-alignment evaluation context, not our official normalizer. Define gold eligibility before evaluation, eligible reviewed points E, valid predicted subset V. Error = Euclidean original pixel distance, normalized per frame/face by agreed gold-only d>0. NME on V and coverage |V|/|E|, report common-support comparison, exclusions and empty set undefined. Example E=5,V=4, errors 2,3,5,6 px, scale 100 px: NME=(16/4)/100=0.04=4%; coverage=80%. An algorithm dropping all difficult points cannot win merely by NME. Separate per-state errors and guideline tolerances. M0/M1/M2 same input/config except FB, M3 only geometry, M4 only declared adaptive component (separate configs for additional changes), MP independent. Freeze dev-selected config, source/session split, normalization and review before held-out. S01/S02 same session dev, two clips not independent sample. No gold target in tracker. Actual corrections/frame and end-to-end manual vs assisted time from separate human pilot, not pixel-distance proxy; report seed+processing+review+reseed+save, same scope/quality. Speedup T_manual/T_assisted; saving=100(1-T_assisted/T_manual)%. Example hypothetical 100s vs 80s =1.25× and 20%, not project evidence. See BENCHMARK for exact event semantics.
Experiment sheet (private where raw data): method ID/config/commit/runtime, seed version, clip/frame/stride, eligible/valid/missing, NME + common support, latency, case/region, warning/error reason, negative cases, review state; report sanitized aggregate only. Synthetic tests prove implementation properties, not real accuracy.

## 10. Slide and defense preparation
Suggested slide sequence: (1) problem and seed/gold split; (2) LK brightness equation and normal matrix, aperture problem; (3) pyramid diagram with example; (4) FB diagram and limitations; (5) geometry constraints and nonrigid counterexample; (6) quality/recovery flow; (7) staged ablation and metrics; (8) measured result table or explicit pending, limitations; (9) CVAT integration/human review. Each technical slide includes short author/year citation [R#] and full reference slide. Draw original diagrams; do not copy paper figures without rights. Label all numerical examples synthetic/hypothetical. Questions agents should answer: why sparse not dense; what G singular means; why FB is not truth; how preserve semantic ID; why geometry only warns; why blur proxy is not visibility; why no training; how prevent gold leakage; how coverage affects NME; how measure actual time. Codex/Claude use METHODOLOGY §8 and INTEGRATION: only approved integration/review, no tracker implementation duplicate, no algorithm UI knobs.

## References and verification log
Checked 02/12/2026. Links are stable source landing pages or hosted author/institution copies, not repo PDFs. Cite original work, not this summary. Full papers not all read; specific claim scope below. No external benchmark numbers transferred to VilaFive.
| ID | Citation/link | Verification and use |
|---|---|---|
| R1 | Lucas, B.D. & Kanade, T. (1981). An Iterative Image Registration Technique with an Application to Stereo Vision. IJCAI. [Proceedings](https://ijcai.org/proceedings/1981/127), [CMU publication](https://publications.ri.cmu.edu/an-iterative-image-registration-technique-with-an-application-to-stereo-vision-ijcai) | Indexed abstract/metadata verified; proceedings open cache miss. Gradient-based registration; derivation here independently explained. |
| R2 | Bouguet, J.-Y. Pyramidal Implementation of the Lucas Kanade Feature Tracker: Description of the Algorithm. Intel technical report, [Stanford hosted PDF](https://web.stanford.edu/class/cs231m/references/pyr-lucas-kanade-feature-tracker-bouget.pdf) | PDF text opened §1–2; screenshot unavailable (cache miss). SSD/window tradeoff and pyramid. No guessed publication year. |
| R3 | OpenCV. [Optical Flow tutorial](https://docs.opencv.org/4.x/d4/dee/tutorial_optical_flow.html) | Indexed official tutorial/API signature verified, direct open 403. LK concept and Python API; confirm version before code. |
| R4 | OpenCV. [OpenCV.js 4.12 LK tutorial](https://docs.opencv.org/4.12.0/db/d7f/tutorial_js_lucas_kanade.html), [official source documentation](https://github.com/opencv/opencv/blob/5.x/doc/js_tutorials/js_video/js_lucas_kanade/js_lucas_kanade.markdown) | Indexed docs/API verified, tutorial direct open cache miss; no browser build tested. |
| R5 | Umeyama, S. (1991). Least-Squares Estimation of Transformation Parameters Between Two Point Patterns. IEEE TPAMI 13(4), 376–380. [DOI](https://doi.org/10.1109/34.88573), [Stanford PDF](https://web.stanford.edu/class/cs273/refs/umeyama.pdf) | Abstract metadata + PDF first-page screenshot verified. Similarity transform, not facial-specific validation. |
| R6 | Kalal, Z., Mikolajczyk, K., & Matas, J. (2010). Forward-Backward Error: Automatic Detection of Tracking Failures. ICPR. [author institutional PDF](https://cmp.felk.cvut.cz/ftp/articles/matas/kalal-2010-fb_track-icpr.pdf) | PDF abstract/introduction text opened; screenshot cache miss, repository landing page 429. FB principle, no claim VF50 accuracy. PDF/IEEE record [5596017](https://ieeexplore.ieee.org/abstract/document/5596017) confirms paper. |
| R7 | Fischler, M.A. & Bolles, R.C. (1981). Random Sample Consensus. CACM 24(6), 381–395. [DOI](https://doi.org/10.1145/358669.358692), [NTIS abstract](https://ntrl.ntis.gov/NTRL/dashboard/searchResults/titleDetail/ADA637836.xhtml) | Indexed abstract/metadata, not full text. Robust fit concept, optional. |
| R8 | Pertuz, S., Puig, D., & Garcia, M.A. (2013). Analysis of focus measure operators for shape-from-focus. Pattern Recognition 46, 1415–1432. [DOI](https://doi.org/10.1016/j.patcog.2012.11.011), [hosted copy](https://isp-utb.github.io/seminario/papers/Pattern_Recognition_Pertuz_2013.pdf) | PDF text/section 2.1 screenshot verified; publisher 403. Focus operators/limitations; no DMD threshold. |
| R9 | Google AI Edge. [Face Landmarker guide](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker) | Official full guide opened; 478, modes, model architecture, thresholds. Deployment/mapping not tested. |
| R10 | Wu, W. et al. (2018). Look at Boundary: A Boundary-Aware Face Alignment Algorithm. CVPR. [Project](https://wywu.github.io/projects/LAB/LAB.html) | Indexed paper excerpts and project metadata verified; face boundaries and NME context only, no import of WFLW normalization/results. |
| R11 | Kartynnik, Y. et al. (2019). Real-time Facial Surface Geometry from Monocular Video on Mobile GPUs. [Google Research](https://research.google/pubs/real-time-facial-surface-geometry-from-monocular-video-on-mobile-gpus/) | Indexed abstract, earlier 468 mesh, distinguish current R9. |
| R12 | Doersch, C. et al. (2023). TAPIR: Tracking Any Point with Per-Frame Initialization and Temporal Refinement. ICCV, 10061–10072. [CVF paper page](https://openaccess.thecvf.com/content/ICCV2023/html/Doersch_TAPIR_Tracking_Any_Point_with_Per-Frame_Initialization_and_Temporal_Refinement_ICCV_2023_paper.html) | Indexed proceedings metadata/title; optional reading, not implementation or full-paper review. |

Before implementation, read R2/R3/R4/R6 in detail, pin API version and check licensing. Before defense, verify bibliography and read relevant sections of original paper; access blockers must be disclosed. This file provides a learning path and independently derived project examples, not exhaustive literature review.
