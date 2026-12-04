# Lý thuyết thuật toán — tài liệu học và trình bày N1-02C

Ngày kiểm nguồn 02/12/2026. Đọc cùng [METHODOLOGY](METHODOLOGY.md), [CONTRACTS](CONTRACTS.md), [VF50_GUIDELINE](VF50_GUIDELINE.md), [BENCHMARK](BENCHMARK.md). Đây là diễn giải và ví dụ tự xây dựng, không phải bản sao bài báo hay kết quả của nhóm. M0–M4 là mã phương pháp, không phải thành viên. Mọi mở rộng là giả thuyết cần thử; không bắt buộc huấn luyện, không dùng gold làm input tracker.

## 1. Đọc theo vai trò
| Người | Phần cần đọc | Nội dung phải giải thích được |
|---|---|---|
| Quang TV4 | §2–5, 8–10, R1–R6/R9 | optical flow thưa, phương trình chuẩn, tháp ảnh, FB, mất dấu, mapping, API/test |
| Dương TV2 | §6, 8–10, R5/R7/R10 | căn chỉnh similarity, residual, hình học ngữ nghĩa, phản ví dụ |
| Hùng TV3 | §7–10, R8/R9 | blur/exposure, ROI, chính sách, mất dấu đầu/hồi phục |
| Hạ TV5 | §9–10, R10 | tập đủ điều kiện, coverage, NME, khóa và pilot |
| Hải/Codex/Claude | §4–5, 8–10 và METHODOLOGY §8 | pixel gốc, hợp đồng, nguồn bản nháp, review người dùng, UI thật |
Agent đọc lý thuyết trước code; không chỉ gọi API. Giải thích giả định, lỗi, tham số, test, bằng chứng, giới hạn. Chỉ dùng Drive/data có quyền; không upload ảnh/nhãn hoặc PDF paper vào Git.

## 2. M0: Copy đối chứng và bài toán theo điểm
Frame đầu I_0 có P_0 tối đa 50 tọa độ do người gán, mỗi điểm có ID ngữ nghĩa. Tọa độ gốc p=(x,y), x sang phải, y xuống dưới; ID theo bên giải phẫu người lái (VF50-BP1), không phụ thuộc trục x. M0 giữ p_hat(t)=p(0) mọi t>0 trong open-loop. Nếu mặt dịch +8 px theo x, M0 sai 8 px dù không lỗi detector. Đây là đối chứng tối giản. Không biến copy thành gold. Khi pilot có reseed của người dùng, đó là quy trình khác. Không dùng tọa độ cũ cho điểm mất dấu rồi tính hợp lệ.

## 3. M1: Lucas–Kanade từ lý thuyết đến phép tính
Nguồn R1–R3. Bài toán đăng ký ảnh (image registration) dùng gradient tìm vị trí khớp. LK thưa phù hợp 50 điểm seed hơn tính dense flow toàn ảnh. Với ảnh xám I,J và điểm p, tìm dịch chuyển d=(u,v) tối thiểu hóa tổng bình phương sai khác (SSD) trong cửa sổ W:
$$
E(d)=\sum_{q\in W}w_q[I(q)-J(q+d)]^2.
$$
Khi chuyển động nhỏ, độ sáng ổn định, tuyến tính hóa quanh vị trí hiện tại mỗi pixel:
$$
I_xu+I_yv+I_t=0.
$$
I_x,I_y là gradient không gian, I_t là thay đổi cường độ theo thời gian (không phải chỉ số frame). Một phương trình hai ẩn không đủ: bài toán khẩu độ (aperture problem). Giả định chuyển động gần đồng nhất trong cửa sổ nhỏ, xếp các hàng A_q=[I_x,I_y], b_q=-I_t, giải bình phương tối thiểu có trọng số:
$$
A^TWA\,d=A^TWb,\quad
G=\begin{bmatrix}\sum w I_x^2&\sum w I_x I_y\\ \sum w I_x I_y&\sum w I_y^2\end{bmatrix}.
$$
G cần đủ hạng và điều kiện số tốt; dùng solver thay vì nghịch đảo mù. Trị riêng nhỏ cho thấy thông tin yếu ít nhất một hướng; vùng da phẳng, cạnh đơn hoặc texture lặp có thể thất bại. LK lặp dùng cập nhật phép biến đổi ảnh và nội suy dưới pixel, không chỉ giải hệ một lần.

**Ví dụ tự tạo, không phải DMD:** A=[[2,0],[0,3],[2,3]], b=[4,3,7], W=ma trận đơn vị. G=[[8,6],[6,18]], Aᵀb=[22,30]. Giải d=(2,1). p=(420,310) → (422,311). Nếu tất cả hàng A chỉ có gradient x, không suy được v; đánh dấu không tin cậy hoặc dùng phương án thay thế đã kiểm. Không tự chuyển seed sang corner detector (mất ngữ nghĩa VF50).
Giới hạn: đổi sáng, phản chiếu, texture mờ, che khuất, chuyển động phi cứng, chuyển động ra ngoài mặt phẳng. Lỗi từng cặp nhỏ tích lũy drift. Độ đúng ID ngữ nghĩa cần gold độc lập, không suy từ SSD thấp.

## 4. Pyramidal LK — tháp ảnh và triển khai
R2/R3/R4. Tháp ảnh làm mịn rồi giảm kích thước; ở level L, tọa độ gần p/2^L, dịch chuyển gần d/2^L. Thô→mịn: tìm chuyển động ảnh nhỏ, truyền ước lượng lên level mịn, tinh chỉnh. Ví dụ 24 px ở level 0 còn khoảng 3 px ở level 3. Không đảm bảo track được mọi chuyển động 24 px: texture, cửa sổ, che khuất vẫn quan trọng. maxLevel=3 là tối đa 4 level (0..3), không phải 3. Cửa sổ lớn có thể trộn hai vùng chuyển động; nhỏ có thể thiếu texture. Output tọa độ ảnh gốc; không nhân scale lần nữa nếu API đã trả tọa độ gốc.
Python PoC (mã giả, chưa chạy, không phải module nguồn):
- Đọc hai ảnh gốc cùng kích thước, chuyển nhất quán sang grayscale uint8.
- Tạo prevPts float32 N×1×2 từ ID seed/draft hợp lệ; giữ ánh xạ chỉ số↔ID.
- Gọi cv2.calcOpticalFlowPyrLK(prevGray,nextGray,prevPts,None,winSize=(21,21),maxLevel=3,criteria=...,minEigThreshold=...).
- Kiểm status trước, hữu hạn/biên, gán lại đúng ID; lost null kèm lý do; không suy visibility.
OpenCV.js: cv.calcOpticalFlowPyrLK dùng Mat, output status/err. Kiểm build cụ thể có export chức năng video tracking; RGBA→gray, layout Float32, xóa Mat trong finally. Worker/abort, MV3 CSP/tài nguyên offline cần duyệt. err không phải xác suất hiệu chuẩn, ý nghĩa phụ thuộc flags; err điểm lỗi không xác định. Tham số METHODOLOGY chỉ gợi ý thử, không phải mặc định sản phẩm. Ghi phiên bản/build/window/levels/termination/flags/minEigThreshold thật. Đo CPU latency và RAM trên cùng phần cứng, không cần server.

## 5. M2: Kiểm tra nhất quán thuận–ngược (Forward–Backward)
R6. Track p từ I_t→I_(t+1) ra q; track q ngược ra p_back:
$$
e_{FB}=\|p-p_{back}\|_2.
$$
Hai chiều phải thành công, hữu hạn và trong ảnh. Ví dụ p=(420,310), q=(425,312), p_back=(423,314), e_FB=5 px. Ngưỡng minh họa 2 px cảnh báo; ngưỡng 5 với điều kiện > thì không. Ghi rõ quy ước so sánh. FB có thể nhỏ với feature lặp bị nhầm; không chứng minh đúng ngữ nghĩa/visibility hay hết drift. Paper bàn nhất quán quỹ đạo; nhóm dùng FB từng cặp trước, kiểm chu kỳ dài tùy chọn và thử riêng.
Mã giả:
    forward = lk(prev, next, points)
    backward = lk(next, prev, valid_forward_points)
    for id:
        if either invalid: mark lost with reason
        else if norm(back[id]-prev[id]) > tau: mark uncertain/lost per contract
        else: keep unreviewed proposal
    return candidate, status, reason, raw FB diagnostics (approved research only)
Không track ngược điểm forward lỗi; giữ M1 thô để ablation, không gold. Test forward hợp lệ/back lỗi, bằng ngưỡng, tĩnh/dịch chuyển, drift dần, che khuất, texture lặp, ra biên, seed thiếu. So M1/M2 cùng config, báo giảm coverage và NME trên tập điểm chung, không chỉ NME thấp.

## 6. M3: Hình học và nhất quán ngữ nghĩa
R5/R7/R10 là cơ sở căn chỉnh tập điểm, robust fit, biên mặt; không chứng minh checker VF50. TV2 đề xuất bảng quy tắc theo vùng và mẫu tổng hợp. Scale runtime d_t từ neo seed/candidate hợp lệ (không gold) chuẩn hóa khoảng cách:
$$
r_{ij}(t)=\|p_i(t)-p_j(t)\|_2/d_t,\quad e_{ij}=|r_{ij}(t)-r_{ij}(s)|.
$$
Ví dụ 20/100=0.2 vs 40/200=0.2, chỉ đổi scale không gây cảnh báo. Nếu 80/200=0.4, chênh 0.2 gợi ý kiểm, không tự loại. Phép similarity:
$$
\min_{a>0,R^TR=I,\det R=1,b}\sum_{i\in A}w_i\|q_i-(aRp_i+b)\|^2.
$$
Ước lượng trọng tâm, trừ tâm neo tương ứng, covariance/SVD để xoay không phản chiếu, scale và tịnh tiến; kiểm neo không suy biến và scale gần 0. Umeyama mô tả least-squares similarity không trọng số; biến thể có trọng số/robust của nhóm là đề xuất mở rộng, không gán là công thức nguyên paper. Residual chuẩn hóa mỗi điểm so candidate với reference đã căn. RANSAC lấy mẫu tối thiểu hợp lệ, đếm inlier theo ngưỡng, fit lại trên inlier; tùy chọn, test ngẫu nhiên phải kiểm seed. Similarity 2D không mô hình hết pose ngoài mặt phẳng/biểu cảm; affine có thể giấu drift, quy tắc cứng phạt nhầm nhắm mắt/môi.
Ví dụ tịnh tiến (10,20), scale 1.2, xoay 15° mọi điểm: hợp lệ; đảo hai ID hoặc dịch riêng một điểm +30 px: lỗi tổng hợp. Thêm phản ví dụ nhắm mắt, điểm trùng hợp lệ, há miệng, yaw. Trả cảnh báo/lý do/unknown, không tự ép tọa độ theo template, không gán occluded từ residual. Mapping MediaPipe từng ID (khớp trực tiếp/suy ra/không khớp), kiểm biên trên mày/mũi/mắt/môi. TV2 sở hữu checker TypeScript/test, Lead/Codex kết nối khi giao diện được duyệt.

## 7. M4: Ca khó, chất lượng ảnh và chính sách khôi phục
R8 khảo sát chỉ số nét trong shape-from-focus, không chứng minh ngưỡng blur dự đoán tracking DMD. TV3 dùng ROI nhất quán và scale intensity (ví dụ xám 0..255), báo nguồn/kích thước ROI, độ phân giải/kernel/border:
$$
\mu=\frac1n\sum I_j,\quad \sigma^2=\frac1n\sum(I_j-\mu)^2,\quad B=\operatorname{Var}(\nabla^2 I).
$$
Ví dụ Laplacian rời rạc tâm -4, bốn lân cận trục +1; B đo biến thiên đạo hàm bậc hai. Ảnh phẳng B≈0, cạnh nét có thể tăng B nhưng nhiễu cũng tăng. Blur, tương phản, texture, scale, exposure ảnh hưởng điểm; không gọi là ground truth độ mờ. c_dark/c_bright là tỷ lệ dưới/trên ngưỡng intensity khai báo (không chứng minh clipping/che khuất). Test tổng hợp: texture sạch, gaussian blur, noise, đổi sáng, bão hòa, resize; giữ ground truth/phép biến đổi, ghi synthetic. IR thật cần metadata. Ghi frame mất đầu t0, ID ảnh hưởng, độ dài mất liên tiếp, hồi phục đã xác nhận/hồi phục sai, điều kiện/giả thuyết nguyên nhân tách quan sát.
Tiền xử lý gamma I'=255*(I/255)^gamma, gamma<1 làm sáng ảnh chuẩn hóa, gamma>1 làm tối; CLAHE tăng tương phản cục bộ, xử lý cặp nhất quán, không khôi phục chi tiết bão hòa mất. So một thay đổi với baseline, giữ mapping tọa độ gốc/thời gian.
TV3 sở hữu định nghĩa tín hiệu, bằng chứng và module chính sách TypeScript/test. Lead/Codex kết nối, TV4 chỉ hỗ trợ tracker core khi được giao. Chính sách có giới hạn: giữ draft hợp lệ hoặc cảnh báo; thử xử lý/phương án hồi phục được duyệt nếu có căn cứ; kiểm danh tính/hình học/thời gian; không giải quyết thì lost và người review. Không tự coi confidence hiệu chuẩn, không trọng số thần kỳ. M4 là ứng viên cần chứng minh hơn M3.

## 8. Model pretrained và tracker điểm nâng cao (tùy chọn)
R9: MediaPipe Face Landmarker gồm phát hiện mặt, face mesh, output biểu cảm/ma trận tùy chọn. Docs hiện mô tả 478 landmark; nghiên cứu Face Mesh R11 đời trước 468, không phải mapping hiện tại. MP model-only đối chứng cùng frame (khác khởi tạo có chủ đích), không train. Tọa độ chuẩn hóa sang pixel (xW,yH), inverse crop/resize và biên theo API/model thực. Ngưỡng face presence/tracking cấp task không phải confidence từng điểm VF50. VIDEO mode không biết người sửa seed. Nhiều mặt cần liên kết tài xế, mặt lớn nhất không chứng minh. TV2 mapping; model/recovery tùy chọn, phân công riêng nếu Lead duyệt. Prior tùy chọn: căn neo model đã map theo reference seed hoặc neo tracker hợp lệ, kiểm từng ID; không khớp/chưa rõ thì thiếu. So model-only vs LK và M4-MP vs M4; không bắt buộc. Không tải weights/deps nếu chưa Lead duyệt; kiểm license/version/hash/WASM offline/MV3; không đưa ảnh lên remote inference.
R12 TAPIR (ICCV 2023) khởi tạo mỗi frame và tinh chỉnh theo thời gian để track điểm truy vấn, chỉ đọc so sánh, chưa duyệt runtime browser. Tracker tổng quát có thể bám feature ảnh, không đảm bảo biên ngữ nghĩa VF50 khi bị che. Deep point tracking nặng không là điều kiện tiên quyết. Không hứa latency/accuracy khi chưa đo.

## 9. Đánh giá và tái lập (TV5)
R10 là bối cảnh đánh giá face alignment, không phải normalizer chính thức nhóm. Định nghĩa gold đủ điều kiện E trước chấm, V là tập con prediction hợp lệ. Sai số Euclidean pixel gốc, chuẩn hóa mỗi frame/mặt bằng d>0 chỉ từ gold. NME trên V và coverage |V|/|E|; so giao điểm chung, số loại, tập rỗng không xác định. Ví dụ E=5,V=4, lỗi 2,3,5,6 px, scale 100 px: NME=(16/4)/100=0.04=4%; coverage=80%. Không thắng chỉ vì bỏ điểm khó. Sai trạng thái/dung sai guideline riêng. M0/M1/M2 cùng input/config trừ FB, M3 chỉ geometry, M4 chỉ thành phần thích nghi khai báo (config khác cho thay đổi thêm), MP độc lập. Khóa config chọn dev, split nguồn/session, chuẩn hóa/review trước held-out. S01/S02 cùng session không độc lập. Tracker không gold đích. Số sửa/frame và thời gian gán tay vs hỗ trợ toàn quy trình cần pilot người dùng riêng, không proxy khoảng cách pixel; báo seed+xử lý+review+reseed+save cùng phạm vi/chất lượng. Speedup=T_manual/T_assisted; saving=100(1-T_assisted/T_manual)%. Ví dụ giả định 100s vs 80s =1.25× và 20%, không phải kết quả nhóm. BENCHMARK quy định event.
Phiếu thử nghiệm (private nếu raw): mã method/config/commit/runtime, phiên bản seed, clip/frame/stride, đủ điều kiện/hợp lệ/thiếu, NME + tập chung, latency, ca/vùng, lý do warning/error, phản ví dụ, review state. Chỉ aggregate không nhạy cảm ra Git. Test tổng hợp chứng minh thuộc tính triển khai, không phải accuracy thật.

## 10. Chuẩn bị slide và bảo vệ
Gợi ý slide: (1) bài toán/seed-gold; (2) phương trình LK/ma trận chuẩn, aperture; (3) sơ đồ pyramid/ví dụ; (4) FB/giới hạn; (5) geometry/phản ví dụ phi cứng; (6) chất lượng/recovery; (7) ablation/chỉ số; (8) bảng số liệu đo hoặc chưa có, giới hạn; (9) CVAT/review người dùng. Mỗi slide kỹ thuật trích tác giả/năm [R#], slide nguồn đầy đủ. Tự vẽ hình, không sao chép hình paper thiếu quyền. Mọi ví dụ số ghi synthetic/giả định.
Câu hỏi agent phải giải thích: tại sao sparse thay dense; G suy biến là gì; vì sao FB không phải đáp án; giữ ID thế nào; vì sao geometry chỉ cảnh báo; vì sao blur proxy không phải visibility; vì sao không train; chống rò gold; coverage ảnh hưởng NME; đo thời gian thật thế nào. Codex/Claude theo METHODOLOGY §8 và INTEGRATION: chỉ tích hợp/review được giao, không viết trùng tracker, không thêm nút thuật toán.

## Nguồn tham khảo và mức xác minh
Kiểm ngày 02/12/2026. Giữ tiêu đề tác giả/năm nguyên bản để trích dẫn; link trang nguồn/bản tác giả hoặc trường, không lưu PDF vào repo. Không phải mọi paper đã đọc toàn văn, phạm vi xác minh ở bảng; không chuyển số liệu benchmark ngoài thành kết quả VilaFive.
| ID | Tài liệu / liên kết | Mức xác minh và mục đích |
|---|---|---|
| R1 | Lucas, B.D. & Kanade, T. (1981). An Iterative Image Registration Technique with an Application to Stereo Vision. IJCAI. [Proceedings](https://ijcai.org/proceedings/1981/127), [CMU publication](https://publications.ri.cmu.edu/an-iterative-image-registration-technique-with-an-application-to-stereo-vision-ijcai) | Đã kiểm metadata/tóm tắt được lập chỉ mục; mở proceedings bị cache miss. Đăng ký ảnh dựa gradient; phần dẫn xuất ở đây tự giải thích. |
| R2 | Bouguet, J.-Y. Pyramidal Implementation of the Lucas Kanade Feature Tracker: Description of the Algorithm. Intel technical report, [Stanford hosted PDF](https://web.stanford.edu/class/cs231m/references/pyr-lucas-kanade-feature-tracker-bouget.pdf) | Đã mở văn bản PDF §1–2; không lấy được screenshot (cache miss). SSD, đánh đổi cửa sổ và pyramid. Không đoán năm công bố. |
| R3 | OpenCV. [Optical Flow tutorial](https://docs.opencv.org/4.x/d4/dee/tutorial_optical_flow.html) | Đã kiểm tutorial/API chính thức qua chỉ mục, mở trực tiếp 403. Khái niệm LK/Python API; kiểm phiên bản trước code. |
| R4 | OpenCV. [OpenCV.js 4.12 LK tutorial](https://docs.opencv.org/4.12.0/db/d7f/tutorial_js_lucas_kanade.html), [official source documentation](https://github.com/opencv/opencv/blob/5.x/doc/js_tutorials/js_video/js_lucas_kanade/js_lucas_kanade.markdown) | Đã kiểm chỉ mục docs/API, mở tutorial bị cache miss; chưa thử build trình duyệt. |
| R5 | Umeyama, S. (1991). Least-Squares Estimation of Transformation Parameters Between Two Point Patterns. IEEE TPAMI 13(4), 376–380. [DOI](https://doi.org/10.1109/34.88573), [Stanford PDF](https://web.stanford.edu/class/cs273/refs/umeyama.pdf) | Đã kiểm metadata tóm tắt và ảnh trang đầu PDF. Similarity transform, không phải kiểm chứng riêng landmark mặt. |
| R6 | Kalal, Z., Mikolajczyk, K., & Matas, J. (2010). Forward-Backward Error: Automatic Detection of Tracking Failures. ICPR. [author institutional PDF](https://cmp.felk.cvut.cz/ftp/articles/matas/kalal-2010-fb_track-icpr.pdf) | Đã mở văn bản abstract/introduction PDF; screenshot cache miss, trang repository 429. Nguyên lý FB, không claim độ chính xác VF50. Bản ghi IEEE xác nhận paper. |
| R7 | Fischler, M.A. & Bolles, R.C. (1981). Random Sample Consensus. CACM 24(6), 381–395. [DOI](https://doi.org/10.1145/358669.358692), [NTIS abstract](https://ntrl.ntis.gov/NTRL/dashboard/searchResults/titleDetail/ADA637836.xhtml) | Đã kiểm metadata/tóm tắt qua chỉ mục, chưa toàn văn. Ý tưởng robust fit, tùy chọn. |
| R8 | Pertuz, S., Puig, D., & Garcia, M.A. (2013). Analysis of focus measure operators for shape-from-focus. Pattern Recognition 46, 1415–1432. [DOI](https://doi.org/10.1016/j.patcog.2012.11.011), [hosted copy](https://isp-utb.github.io/seminario/papers/Pattern_Recognition_Pertuz_2013.pdf) | Đã mở văn bản PDF và screenshot §2.1; publisher 403. Chỉ số độ nét/giới hạn; không có ngưỡng DMD. |
| R9 | Google AI Edge. [Face Landmarker guide](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker) | Đã mở hướng dẫn chính thức; 478 điểm, chế độ, kiến trúc và ngưỡng. Chưa test triển khai/mapping. |
| R10 | Wu, W. et al. (2018). Look at Boundary: A Boundary-Aware Face Alignment Algorithm. CVPR. [Project](https://wywu.github.io/projects/LAB/LAB.html) | Đã kiểm trích đoạn paper và metadata dự án qua chỉ mục; bối cảnh biên mặt và NME, không dùng kết quả/normalization WFLW cho VF50. |
| R11 | Kartynnik, Y. et al. (2019). Real-time Facial Surface Geometry from Monocular Video on Mobile GPUs. [Google Research](https://research.google/pubs/real-time-facial-surface-geometry-from-monocular-video-on-mobile-gpus/) | Đã kiểm tóm tắt qua chỉ mục; mesh 468 đời trước, phân biệt R9. |
| R12 | Doersch, C. et al. (2023). TAPIR: Tracking Any Point with Per-Frame Initialization and Temporal Refinement. ICCV, 10061–10072. [CVF paper page](https://openaccess.thecvf.com/content/ICCV2023/html/Doersch_TAPIR_Tracking_Any_Point_with_Per-Frame_Initialization_and_Temporal_Refinement_ICCV_2023_paper.html) | Đã kiểm metadata/tên bài proceedings qua chỉ mục; đọc tùy chọn, chưa review toàn văn/triển khai. |

Trước triển khai đọc kỹ R2/R3/R4/R6, khóa phiên bản API và kiểm giấy phép. Trước bảo vệ kiểm lại thư mục nguồn và đọc mục liên quan của bài gốc; ghi rõ nguồn không truy cập được. Đây là lộ trình học và ví dụ tự dẫn xuất của nhóm, không phải tổng quan tài liệu toàn diện.

Ngữ nghĩa nhãn (VF50-BP1) chỉ theo [VF50_GUIDELINE](VF50_GUIDELINE.md); không trộn V1.

## 11. Học từ checkpoint thực nghiệm 03/12/2026 (không phải kết quả DMD)
Nguồn: [Báo cáo nghiên cứu tracking tại ea9c0ac](https://github.com/VilaFive/N1-02C-Landmark-Propagation/blob/ea9c0ac6b2b2f0a56bf82a4c8df281a72b577bcb/research/tracking/README.md), [PR39 geometry](https://github.com/VilaFive/N1-02C-Landmark-Propagation/pull/39), [PR38 integration](https://github.com/VilaFive/N1-02C-Landmark-Propagation/pull/38). Các số là báo cáo/thực nghiệm của agent trong branch/PR, chưa tái lập độc lập và chưa merge tại snapshot. Xem CHAT_HANDOFF trước khi học trạng thái hiện tại.

### 11.1 LK thực sự theo dõi gì?
Sparse LK lấy cửa sổ ảnh quanh mỗi điểm seed và tìm dịch chuyển cục bộ giữa hai ảnh. Không cần detect lại toàn mặt, không cần flow dense toàn ảnh; chuyển động chung của mặt có thể dùng trong M3 như ràng buộc bổ sung. M0 copy (112,78) sang frame sau vẫn (112,78); LK có thể dự đoán (114,79) nếu patch tương ứng dịch (2,1). Đó là ước lượng theo ảnh, không phải đảm bảo đúng khóe mắt. Khi patch thiếu texture/che khuất hoặc match mơ hồ, đề xuất lost/null/unknown thay vì tự kết luận Outside/Occluded. Human review theo BP1.

### 11.2 Kết quả TV4 — vì sao coverage và sai số phải đọc cùng nhau?
35 điều kiện × 3 texture seeds × 8 variants = 840 method-runs. 4284 eligible observations ở bảng tổng hợp. Sai số Euclid chỉ tính prediction còn tọa độ; gross error >5 px là thống kê thử nghiệm, không phải confidence hay ngưỡng production.
| Phương pháp | Coverage | Mean error (px) | Gross >5 px |
|---|---:|---:|---:|
| M0 copy | 100% | 8.618 | 1005 |
| M1 LK nguyên bản | 78.1% | 1.932 | 106 |
| M1 coarse | 77.9% | 2.428 | 126 |
| M1 coarse + pyramid fallback | 84.9% | 2.236 | 129 |
| M1+FB | 78.5% | 0.176 | 8 |
| M2 cấu hình hiện tại | 79.4% | 0.364 | 16 |

FB loại nhiều match sai nhưng không đảm bảo correspondence. Một ca near-boundary M2 error 226.862 px, FB 1.650 px (<2 px), coarse margin nhỏ; cả hai lượt có thể hội tụ về feature sai. M2 chỉ 52.6% coverage ở image-quality group, 52.7% synthetic face proxy. Đọc tail/max/strata và common support, không chọn dựa mean đơn lẻ. Backward initialization và coarse search cần ablation, không tự promote cấu hình. Synthetic 21-frame open-loop test 480 pairwise method-runs: M1/M2 8000/8000 predictions, mean 0.053 px, nhưng harness relabel draft thành seed để thử toán học, không human review; chưa chứng minh 120-frame DMD drift. Browser benchmark 1280×720 M2 median 873.15 ms/p95 1607.8 ms (8 mẫu, không decode/render/CVAT), chưa realtime hoặc tiết kiệm thời gian annotator.

### 11.3 TV2 — geometry phát hiện lỗi chứ không ép mặt cứng
Similarity 2D tìm scale/rotation/translation, không reflection; RANSAC chọn neo bền vững; residual và quy tắc local/contour giúp phát hiện điểm lạc. Nếu chỉ dùng tỉ lệ toàn mặt, há miệng có thể bị coi là lỗi dù hợp lệ. PR39 báo 400 synthetic test seeds: false-positive frame há miệng 1.8%, nhắm mắt 6.2% với full validator; đảo ID xa recall/precision 96.9/93.7%, đảo trái/phải 100/80.7%, outlier 20 px 86.8/71.7%, vùng trôi 20 px 82.6/99.7%. Drift 8 px qua 8 frame chỉ phát hiện 38% chuỗi lỗi; báo sai 5% chuỗi hợp lệ. Yaw 30° vượt mô hình 2D; thiếu neo → unknown. Đây là prototype cảnh báo, chưa nối tracker và chưa đủ bằng chứng sửa tự động. Precision = TP/(TP+FP), recall = TP/(TP+FN); ví dụ 100 lỗi thật, phát hiện 87, bỏ sót 13, 35 cảnh báo nhầm thì recall 87%, precision 87/122 ≈71.3%. Ví dụ minh họa, không phải số đo bổ sung của nhóm.

### 11.4 Tích hợp, benchmark và câu hỏi mentor
PR38 đọc pixel gốc và session pairwise fixture, chưa production tracker, overlay/apply hoặc multi-frame. Draft lineage cần giữ seed người gán, prediction trung gian, frame key/generation, nguồn thuật toán; khi correction/reseed phải vô hiệu hóa downstream phụ thuộc. Không biến proposed thành reviewed. Evaluator cần join đúng frame gold thưa, khóa normalizer độc lập, ghi coverage/missing và NME trên support đủ điều kiện, không lấy lost=0. Audit C4 mới là probe cần kiểm lại trên backend thật. Muốn chứng minh tiết kiệm thời gian, đo pilot gán tay vs hỗ trợ với review/sửa thật, không suy từ NME.
Câu hỏi tự kiểm: (1) Vì sao một góc mắt được LK theo dõi bằng patch chứ không phải nhận dạng mắt? (2) FB nhỏ nhưng error lớn có thể xảy ra thế nào? (3) M0 coverage 100% có tốt hơn M2 không? (4) M3 phân biệt chớp mắt với drift bằng gì và khi nào phải unknown? (5) Vì sao cần Hùng nghiên cứu blur/che khuất dù đã có FB? (6) Nếu một điểm lost, NME và coverage báo thế nào? (7) Khi người dùng sửa frame 10, vì sao các prediction downstream cần lineage? (8) Nhóm đã chứng minh gì và chưa chứng minh gì trước Mentor Duty? Giải từng câu, không học thuộc con số.

### 11.5 Phản biện tích hợp 03/12 — điều cần hiểu (synthetic, xem research/lead-handoff)
Số liệu và cách tái lập: [research/lead-handoff](../research/lead-handoff/README.md). Đây là probe synthetic, không phải kết quả DMD.
- **Hợp đồng phải khớp giữa các module.** Tracker trả `visibility: "unknown"` cho mọi điểm `proposed` (đúng: tracker không suy visibility), nhưng session PR38 coi đó là "tự suy visibility" và từ chối. Mỗi PR pass test riêng (149/149) mà ghép lại vẫn lỗi (9/9 test nghiệm thu fail). Bài học: test hợp đồng phải dùng output thật của module bên kia, không dùng fixture tự viết.
- **Lineage (C1).** Lan truyền nhiều frame cần reference ở mỗi bước là seed *hoặc* draft trước, trong khi gốc lineage luôn là seed người duyệt. Nếu chỉ cho phép seed làm input thì không đi quá 1 frame; nếu đổi nhãn draft thành seed thì mất ranh giới "đã duyệt".
- **Revision theo nội dung (C2).** Một proposal phụ thuộc vào seed và ảnh, không phụ thuộc số lần người dùng mở frame. Hash nội dung nhãn ổn định khi quay lại frame; bộ đếm phiên thì không.
- **Geometry nhạy nhiễu.** Ngưỡng hiệu chỉnh ở nhiễu 1 px / khoảng cách mắt 130 px cho báo sai 0,7%. Ở 1,5 px / 100 px là 61%, ở 2 px là 98%: ngưỡng tính bằng pixel phải theo nhiễu đo được. Lỗi "hợp hình dạng" (trễ cả mặt như M0, môi dưới hoặc mí đứng yên) gần như không bị phát hiện, vì validator chỉ so hình dạng với seed, không nhìn ảnh.
- **Đo trước khi tối ưu.** 85% thời gian một bước M1 nằm ở chuyển xám + pyramid (kiểm yield từng pixel chậm ~20× so với theo hàng), không phải ở phương trình LK.
- **Gold thưa.** Với chuyển động có chu kỳ, 4 frame gold có thể rơi đúng lúc mặt quay về chỗ cũ, làm M0 trông tốt (success 0,395 trên 4 frame vs 0,055 trên 119 frame). Luôn báo theo offset và theo chuỗi.

Câu hỏi tự kiểm:
1. Vì sao 149 test pass mà sản phẩm vẫn không chạy được với tracker thật?
2. Điều gì khiến draft không được phép trở thành seed?
3. Vì sao success@BP1 khó "ăn gian" hơn NME khi bỏ điểm khó?
4. Một validator hình học có phát hiện được lỗi của M0 khi đầu di chuyển không, và vì sao?

## 12. Lộ trình tự học của Lead (04/12/2026)

Dành cho chat học dự án của Hải, không phải phân công thêm module hay yêu cầu triển khai. Mục tiêu: tự giải thích toàn bộ pipeline N1-02C, đọc code/kết quả thật và trả lời mentor bằng hiểu biết của mình.

| Buổi | Chủ đề | Tự làm được |
|---|---|---|
| 1 | M0, optical flow, LK và pyramid (§2–4) | Tính một ví dụ dịch chuyển, giải thích giả định và aperture problem |
| 2 | FB, mất dấu và tracking drift (§5, §11) | Tính FB error; nêu phản ví dụ FB nhỏ nhưng sai ngữ nghĩa, phân biệt lost với Outside |
| 3 | Geometry và chất lượng ảnh (§6–7) | Giải thích similarity/residual, blur/occlusion, false alarm, khi nào unknown |
| 4 | NME, coverage và thực nghiệm (§9, BENCHMARK) | Tính tay NME/coverage, phân biệt common support, correction events, thời gian tracker và annotator |
| 5 | Drift, reseed và chọn keyframe | So sánh reseed cố định và theo tín hiệu rủi ro; giữ lineage và review người dùng |
| 6 | Tổng hợp, code thật và bảo vệ (§10–11, CONTRACTS) | Giải thích end-to-end, tự phản biện kết quả và giới hạn của MVP |

Hướng tìm hiểu riêng: tracking drift theo khoảng cách đến seed, ưu tiên frame review (adaptive keyframe selection). Khi có prediction freeze và kết quả gold độc lập, phân tích NME/coverage theo offset 30/60/90/119 trên S01/S02; chỉ dev, gold thưa, không kết luận drift tăng đơn điệu hoặc khái quát sang session khác. Có thể làm ví dụ synthetic trước. So sánh giả thuyết reseed định kỳ với theo rủi ro trên cùng budget review, không dùng gold ẩn làm seed/tune và không tự duyệt/bỏ review. Hùng sở hữu tín hiệu ca khó/chính sách M4; Lead học cách phối hợp tín hiệu và phân tích trade-off ở cấp chuỗi, không viết lại module. Chưa giao task sản phẩm mới; ưu tiên MVP và thực nghiệm hiện tại.

### Prompt cho chat học dự án

> Tiếp tục học VilaFive N1-02C với tôi (Lead PHai237). Dùng GitHub connector đọc main của https://github.com/VilaFive/N1-02C-Landmark-Propagation, docs/CHAT_HANDOFF.md và docs/ALGORITHM_THEORY.md §12; kiểm PR mới nhất để phân biệt checkpoint lịch sử và hiện tại. Đọc METHODOLOGY, BENCHMARK, CONTRACTS và code thật khi liên quan. Tiếp tục bài đang học nếu đã có tiến độ trong chat; nếu chưa, hỏi nhanh tôi đang hiểu gì rồi bắt đầu buổi phù hợp. Dạy từng ý bằng tiếng Việt: trực giác → ví dụ số nhỏ → công thức/ký hiệu → code của nhóm → giới hạn → một câu tự kiểm, chờ tôi trả lời rồi sửa hiểu nhầm. Ưu tiên LK, FB, NME và drift; không dồn cả lộ trình vào một câu trả lời, không học thuộc văn mẫu. Phân biệt lý thuyết, synthetic, DMD thật và MVP; không bịa số liệu. Chat học read-only, không sửa repo hay giao việc.
