# Hướng dẫn thuật toán tracking VF50

## M0, M1, M2

- **M0 — Static Baseline:** giữ tọa độ seed qua các frame. Cách này đơn giản, nhanh và thường có coverage 100%, nhưng không theo chuyển động.
- **M1 — Optical Flow:** dùng Lucas–Kanade nhiều tầng để tìm chuyển động cục bộ từ ảnh trước sang ảnh sau.
- **M2 — Validated Optical Flow:** chạy luồng tiến và lùi; loại proposal khi sai khác forward–backward vượt ngưỡng hoặc bị ambiguity rejection. Việc bị loại là `lost`, không tự tìm lại và không chứng minh điểm bị che khuất.

Đây là ba phương pháp tracking hình học, không phải ba mô hình deep learning. Source chính nằm ở `packages/qc-core/src/tracking/pairwise.ts`, `image.ts`, `forward-backward.ts` và `config.ts`.

## Đọc kết quả R02

R02 đã được thực thi và đóng băng theo phê duyệt Lead; local freeze integrity đã được xác minh. Quang trực tiếp xác minh bằng PowerShell rằng SHA-256 S05/M0 khớp trường `freeze_checksum_sha256` trong inventory; xem [phụ lục đính chính hash](R02_S05_M0_HASH_CORRECTION_ADDENDUM.md). Codex ghi nhận bằng chứng được cung cấp nhưng không truy cập artifact để tự tính lại hash. Prediction ZIP sẵn sàng trong vùng private nhưng chưa upload; Lead acceptance và independent evaluation còn pending. Báo cáo GitHub không phát hành bảng coverage/runtime hay checksum theo sequence/method ngoài phụ lục đã được cho phép ghi nhận. Không có NME/PCK/gold coverage R02; không kết luận độ chính xác hoặc nguyên nhân mất điểm từ số lost. Lead vẫn cần xác nhận phân loại provenance S05 giữa manifest R02 và nhãn pilot-overlap trong báo cáo handoff. Cấu hình mặc định không đổi.

## Luồng quang học và Lucas–Kanade

Brightness constancy giả định cường độ ảnh của một điểm nhỏ không đổi đáng kể giữa hai frame:

`I(x, y, t) ≈ I(x + u, y + v, t + 1)`.

Khai triển Taylor bậc nhất cho ràng buộc optical flow:

`Ix u + Iy v + It = 0`.

Đây là một phương trình có hai ẩn `u, v`; một pixel không đủ để xác định cả hai. Aperture problem xuất hiện khi chỉ nhìn một đoạn cạnh: chuyển động dọc theo cạnh khó quan sát. Lucas–Kanade giả định các pixel trong một cửa sổ nhỏ có chung chuyển động và giải least squares:

`G d = b`, với `G = Σ w [Ix Iy]ᵀ[Ix Iy]`, `d = [u v]ᵀ`, `b = -Σ w [Ix Iy]ᵀ It`.

Nếu hai trị riêng của ma trận gradient nhỏ, patch thiếu cấu trúc để định vị ổn định. `minEigenvalue` dùng làm điều kiện chất lượng số; hạ ngưỡng quá thấp có thể giữ các proposal nhiễu thay vì tăng thông tin thật.

Ví dụ tổng quát: nhiều pixel có gradient theo cả x và y giúp `G` có đủ hạng. Một patch phẳng hoặc chỉ có một cạnh dài làm một trị riêng nhỏ; bước giải có thể khuếch đại nhiễu.

## Kim tự tháp Gaussian và LK dạng kim tự tháp

Ảnh được làm nhỏ theo nhiều mức Gaussian. Tracker ước lượng ở mức thô trước, rồi phóng đại dịch chuyển để khởi tạo mức mịn. Mục tiêu là tăng vùng hội tụ với chi phí tính toán hữu hạn. Chi tiết nhỏ có thể mất ở mức thô; nhiều mức hơn cũng tốn thời gian và nội suy. `maxLevel` không đồng nghĩa độ chính xác luôn tăng.

Window size điều khiển vùng pixel dùng chung chuyển động. Window lớn tăng số quan sát và khả năng chịu texture yếu, nhưng có thể trộn chuyển động của lông mày/mắt/môi hoặc vùng biên. Window nhỏ giữ tính cục bộ nhưng ít gradient hơn.

## Tìm kiếm thô, ghép patch và nội suy

Coarse search trong `pairwise.ts` so sánh patch tại các displacement lân cận bằng sai số bình phương trung bình (SSD/MSSD theo code), rồi chọn ứng viên tốt nhất. Biên phân biệt runner-up với best là `second_score - best_score`; margin nhỏ cho thấy nhiều ứng viên tương tự và có thể bật ambiguity rejection. Repetitive texture dễ tạo nhiều cực tiểu tương đương.

Bilinear interpolation lấy tổ hợp có trọng số của bốn pixel gần tọa độ thập phân. Nó cho phép ước lượng subpixel nhưng không tạo thêm thông tin ảnh; blur và lượng tử hóa vẫn giới hạn độ chính xác.

Pyramid fallback thử phương án mức khác khi đường tìm ở mức sâu không hội tụ theo điều kiện implementation. Fallback có thể cứu một số track hoặc tốn thêm runtime; nó không phải bằng chứng rằng correspondence đúng.

## Tính nhất quán xuôi–ngược và sai lệch

M2 track `p` từ ảnh trước sang ảnh sau được `p_f`, rồi track ngược thành `p_back`. Sai số là:

`e_FB = ||p - p_back||₂`.

Ví dụ: nếu sai số xuôi-ngược 0.4 px dưới ngưỡng đã khóa, điểm vượt qua phép kiểm tra nhất quán này; điều đó không chứng minh nó cùng semantic landmark. Một pattern lặp có thể tạo vòng đi-về nhất quán nhưng sai điểm.

Khi mỗi frame kế tiếp dùng proposal trước làm input, sai số nhỏ có thể tích lũy theo thời gian. Reacquisition hay đổi reference có thể giảm drift nhưng thay đổi semantics, provenance và khả năng giữ correspondence. Contract hiện hành dùng frame liền kề; non-adjacent reference cần prototype riêng, không giả vờ là frame kế tiếp.

## Tham chiếu và tính nhất quán với người gán nhãn

Consecutive reference dùng frame trước. Fixed seed reference luôn so với ảnh seed, có thể tránh trôi tọa độ nhưng ngày càng khác appearance theo thời gian. Adaptive keyframe có thể đổi ảnh tham chiếu theo chính sách dựa trên age, motion, gradient và consistency quan sát được. Mọi proposal vẫn là draft; chỉ người có quyền mới xác nhận seed/reseed. Proposal không tạo `HumanSeed`, không đổi generation và không hồi sinh `lost`.

## Chỉ số và cách đọc

Pixel error e = sqrt((x_pred-x_gt)^2 + (y_pred-y_gt)^2). NME là lỗi chia normalizer khóa trước. PCK@5 là số eligible slot có proposal hợp lệ trong 5 px chia toàn bộ eligible slots. Coverage là valid proposal slots chia eligible slots. Common-support NME chỉ so IDs được đề xuất bởi mọi method trong cặp so sánh.

Lost không có lỗi bằng 0; nó vẫn nằm trong coverage/PCK denominator. NME thấp trên điểm còn sống không tự cho biết có bao nhiêu điểm bị mất. M0 có thể đạt coverage 100% nhưng sai lớn. FB nhỏ cũng không đảm bảo correspondence semantic đúng. Tracking nhanh không phải toàn bộ thời gian gán nhãn; hiện không có số correction/frame hay time/sequence được evaluator xác nhận.

## Bằng chứng đã đo và giới hạn

Dev synthetic R3 không chọn được candidate theo gate đã đăng ký. Held-out synthetic pairwise (7 case × 3 seed; 1,050 eligible slots/method) cho M0/M1/M2 lần lượt coverage 100.0%/71.05%/65.14%; micro NME 18.42%/1.46%/0.43%; PCK@5 66.57%/70.29%/65.14%. Hard-case coverage là 100%/32.44%/18.89%. M2 proposal lỗi thấp hơn trên các điểm còn sống nhưng mất nhiều điểm hard hơn. Đây là kết quả fixture synthetic cụ thể, không phải DMD accuracy hoặc lời khẳng định method tổng thể tốt hơn.

Mốc kiểm tra riêng trên tập giữ kín gồm 120 khung hình/119 bước, seed tổng hợp 92003; M0/M1/M2 đạt độ bao phủ 100.00%/82.02%/82.00%, NME vi mô 16.7549%/0.8219%/0.8219% và PCK@5 20.86%/81.48%/81.46%. M1 và M2 mất 10 vị trí ngay ở bước chuyển đầu tiên; M2 mất thêm một vị trí. Đây là phép kiểm tra sai lệch chỉ dùng đường cơ sở, không có ứng viên để xác minh. Xem `P3_HELDOUT120_REPORT.md` và `P3_PROFILING_REPORT.md` để biết cấu hình, môi trường chạy và giới hạn.

Historical evaluator dev numbers trong prompt là kết quả do Lead cung cấp, không được đo lại ở sprint này. Q2 P2 audit là chẩn đoán từ diagnostics; không có image review nên không kết luận blur, occlusion, lighting hay head pose là nguyên nhân.

## Hướng nghiên cứu trong tương lai

### Tiên nghiệm chuyển động (chỉ dành cho nghiên cứu)

Chế độ `motionPriorEnabled` tùy chọn ước lượng độ dịch chuyển gần đây của mỗi điểm bằng trung vị bền vững theo từng thành phần, sau đó dịch tâm của vùng tìm kiếm thô. Chế độ cần ít nhất hai bước được chấp nhận; điểm đã mất vẫn giữ trạng thái mất. Định danh thuật toán `motion-prior-v1` và hash cấu hình hiệu lực khác với M1/M2, trong khi các giá trị mặc định vẫn giữ nguyên định danh và hash lịch sử. Trên hai chuỗi phát triển tổng hợp mới, mỗi chuỗi 20 khung hình tịnh tiến tăng dần, nguyên mẫu khớp chính xác độ bao phủ, sai số trên tập hỗ trợ chung và PCK của M1, nhưng không giảm số điểm mất. Thời gian xử lý thay đổi theo seed nên không chọn ứng viên nào. Bản triển khai này không phải bằng chứng về lợi ích trên khuôn mặt thật.

### Thí nghiệm tham chiếu cố định và thích ứng

Điểm vào chỉ dành cho nghiên cứu ngoại tuyến hiện nhận một khung neo thực và một khung đích ở thời điểm sau đó; `PairwiseTracker` thông thường vẫn yêu cầu các khung liền kề. Trên hai chuỗi tịnh tiến tổng hợp, mỗi chuỗi 60 khung hình, theo dõi từ seed cố định đạt độ bao phủ khoảng 63–64% và sai số cuối lớn. Khung tham chiếu thích ứng giảm sai số cuối trên tập hỗ trợ chung 19.5–36.9% so với M2 liền kề, nhưng độ bao phủ giảm 8.1–10.2 điểm phần trăm, đồng thời số lần mất điểm ban đầu và mất điểm kéo dài tăng. Vì vậy, phương pháp không đạt tiêu chí đã định trước. Các đề xuất vẫn là bản nháp và điểm đã mất không được tìm lại. Xem `REFERENCE_STRATEGY_REPORT.md`.

V1 thất bại vì khung neo cũ hơn có thể giảm sai lệch ở các điểm còn theo dõi được nhưng làm mất quá nhiều đề xuất; tiêu chí độ bao phủ đăng ký trước đã loại bỏ sự đánh đổi đó. V2 thay đổi chính sách bằng cách giới hạn tuổi khung neo ở tám khung hình và thử phương án dự phòng M2 liền kề trong cùng bước trước khi đánh dấu các vị trí hiện bị loại là mất. Trong kiểm thử tổng hợp tăng tốc/đảo chiều đã khóa, V2 giữ độ bao phủ và PCK ở mức 100%, không có sai số lớn hoặc điểm mất, đồng thời giảm NME trên tập hỗ trợ chung 41.21% và 45.07%. Sau đó, một kiểm tra phát triển tổng quát hóa riêng biệt đã khóa không đạt mức tăng NME 10% yêu cầu trong cả tám so sánh về xoay, biến dạng cục bộ, che khuất kéo dài và sai khác kết cấu tham chiếu; một ca che khuất cũng vượt giới hạn thời gian xử lý. Vì vậy, bằng chứng chỉ ủng hộ V2 như một ứng viên nghiên cứu cho nhóm chuyển động tổng hợp ban đầu, không phải bộ theo dõi tổng quát hay giá trị mặc định của sản phẩm. Xem `REFERENCE_STRATEGY_REPORT.md`.

Face detector YOLO chỉ tìm vùng mặt; YOLO Pose cần custom schema 50 landmark. SAM 3 mask không tự tạo semantic correspondence. MediaPipe Face Landmarker có schema riêng nên cần mapping 478→VF50 được evaluator xác minh. TAPIR/CoTracker cần kiểm license, model size, runtime và khả năng browser-local. Hybrid có thể phối hợp optical flow và detection nhưng cần đánh giá độc lập. Không model nào được tải hoặc tích hợp trong nghiên cứu này.

## Mốc kiểm tra thực thi manifest

`run-manifest-tracking.mjs` nhận manifest chuỗi có phiên bản và một tệp cấu hình đã duyệt riêng, giải mã từng PNG thành pixel nguồn, chạy bộ theo dõi từng bước M0/M1/M2 hiện có, rồi đóng băng dự đoán cùng lineage/provenance/checksum. Nghiệm thu tổng hợp bao phủ năm chuỗi độc lập, mỗi chuỗi 120 khung hình. Việc này chỉ xác minh thực thi và tính nhất quán của artifact. Đây không phải bằng chứng độ chính xác; chưa mở R02 hoặc gold, và để chạy trên dữ liệu thực vẫn cần seed đã duyệt có thẩm quyền cùng cấu hình được phê duyệt độc lập.

Hiện bộ chạy có kiểm tra tiêm lỗi tổng hợp cho các thay đổi đối với mã nguồn/thời gian chạy được theo dõi và mọi định danh đầu vào đã khai báo sau bước tiền kiểm, lỗi ghi vùng dàn dựng, hủy ngay trước khi phát hành, đầu ra xuất hiện sau tiền kiểm và các lời gọi đồng thời. Lượt chạy không hợp lệ sẽ không phát hành bản đóng băng và chỉ dọn khóa/vùng dàn dựng do chính nó tạo; đầu ra do tiến trình khác tạo được giữ nguyên. Khóa chỉ điều phối các tiến trình cùng tuân thủ. Đây là bằng chứng về cách bộ chạy xử lý lỗi, không phải độ chính xác của bộ theo dõi hay khả năng bảo vệ trước tiến trình tùy ý bỏ qua khóa.

Hồ sơ chi tiết Q7 tùy chọn lấy mẫu các lần gọi nội suy song tuyến tính và ghi nhận việc cấp phát patch, phần tính gradient/phần dư riêng, phần thời gian còn lại của luồng xuôi/ngược, xác thực FB và xác thực đầu ra. Nghiên cứu bật/tắt trên ba ca tổng hợp cho thấy dự đoán khớp chính xác ở cả sáu cặp ca M1/M2. Chi phí trung vị của phép đo dao động từ −4.60% đến +6.69% trên một máy; 63–90% thời gian được quy cho các giai đoạn, phần còn lại chưa được quy nguyên nhân. Đây là bằng chứng chẩn đoán, không phải tuyên bố cải thiện thời gian xử lý. Không thay đổi giá trị mặc định M1/M2.

## Bằng chứng phát triển Adaptive Reference V2

Mất độ bao phủ của V1 khiến phương pháp không đạt tiêu chí lựa chọn đã khóa. V2 dùng các fixture tăng tốc/đảo chiều mới, mỗi chuỗi 120 khung hình, tuổi khung neo tối đa tám khung hình và phương án dự phòng M2 liền kề trong cùng bước trước khi xác nhận trạng thái mất hiện tại; phương pháp không khôi phục ID đã mất ở khung hình trước. V2 vượt qua kiểm thử tổng hợp đã khóa trên các seed 46513/46519 với độ bao phủ/PCK 100%, không có sai số lớn hoặc mất điểm, mức giảm NME 41.21%/45.07% và tỷ lệ thời gian xử lý trung vị 1.019×/0.848×. Tiêu chí phát triển tổng quát hóa riêng không đạt ở các ca xoay, biến dạng, che khuất và sai khác tham chiếu. Các seed kiểm thử tổng quát hóa dành riêng 46713/46719 vẫn chưa được mở. Trạng thái là `DEV_GATE_PASS`, `SYNTHETIC_TEST_PASS`; đây là ứng viên nghiên cứu chỉ dành cho fixture tổng hợp tăng tốc/đảo chiều. Phê duyệt sản phẩm và đánh giá dữ liệu thực vẫn đang chờ. Không thay đổi giá trị mặc định hoặc hợp đồng sản phẩm.

## Photometric normalization in LK refinement

Tùy chọn tinh chỉnh LK ngoại tuyến ước lượng hệ số khuếch đại và độ lệch cục bộ có giới hạn từ mẫu patch nguồn/đích, sau đó chuẩn hóa patch đích trước khi tính cập nhật phần dư. Trong phát triển, tùy chọn này nâng độ bao phủ ở ca chiếu sáng lên 100% và giảm sai số trung bình 96.8–99.6%. Tuy nhiên, phương pháp vẫn bị loại sau kiểm thử đã khóa: sai số trung bình ở đối chứng ảnh sạch tăng 0.01041 px trên seed 46619, vượt giới hạn hồi quy 0.01 px không thay đổi. Giới hạn này đã được khóa trước khi đánh giá kiểm thử; thay đổi sau khi thấy kết quả sẽ làm mất tính độc lập của bằng chứng. Đây là bằng chứng tổng hợp cô lập ở một bước, không phản ánh hiệu năng trên cả chuỗi. Chuẩn hóa affine giữ trạng thái `SYNTHETIC_TEST_FAIL` và không được bật trong M1/M2. Giảm chấn 0.75 có giới hạn không khôi phục được độ bao phủ ở ca chiếu sáng.

Trước bất kỳ đánh giá độc lập nào, reviewer cần xác nhận hash mã nguồn và cấu hình hiệu lực, kiểm tra tập kiểm thử tổng quát hóa còn nguyên chưa bị mở, dùng baseline M0/M1/M2 đã khóa cùng các chỉ số/tiêu chí định trước, giữ gold ngoài tầm truy cập của bộ theo dõi, và báo cáo độ bao phủ/PCK cùng NME có điều kiện. Phê duyệt sản phẩm và đánh giá dữ liệu thực là hai quyết định riêng; chỉ kết quả tổng hợp đạt yêu cầu không thể thay thế cho quyết định nào trong hai quyết định đó.

## Cập nhật đánh giá nghiên cứu — 09/12/2026

Bốn hướng nghiên cứu mới vẫn là tùy chọn ngoại tuyến và không thay đổi giá trị mặc định M1/M2:

- **Conditional Photometric V2:** cải thiện sai số trên nhiều ca thay đổi ánh sáng, nhưng chưa đạt đầy đủ tiêu chí do hạn chế ở gain/bias kết hợp, bỏ sót kích hoạt, hồi quy thời gian và sai khác preregistration: hằng số ngưỡng 0.04 không được ghi trong protocol.
- **Forward–Backward Refinement:** không phát sinh lần retry nào trong 800 vị trí chẩn đoán; chưa có bằng chứng về khả năng cứu điểm. Kết quả này không đủ để kết luận retry chắc chắn không hữu ích.
- **Adaptive Reference V3:** NME trên hỗ trợ chung giảm 28.9% và 29.7% ở ca tăng tốc/đảo chiều; bốn nhóm thử thách còn lại không đạt tiêu chí và có trường hợp vượt ngân sách thời gian.
- **Coarse-search Scratch Reuse:** dự đoán và chẩn đoán khớp chính xác; lợi ích trung vị không đạt ngưỡng 5%, còn p95 ca kết cấu trung bình tăng 10.5% với M1 và 22.8% với M2. Tùy chọn tiếp tục tắt mặc định.

Không candidate nâng cao nào vượt toàn bộ gate; không dùng các kết quả này làm bằng chứng held-out hay dữ liệu thật.
