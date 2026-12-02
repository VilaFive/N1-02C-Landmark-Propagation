# N1-02C — quy trình đánh giá (đề xuất, chưa có pilot xác nhận)

Yêu cầu đề bài: NME so ground truth, số điểm phải sửa/frame, thời gian/chuỗi. DMD Gaze và taxonomy CVAT local 2.83.0 đã xác minh theo báo cáo local; quyền chia sẻ, held-out và pilot còn cần kiểm. Ngữ nghĩa VF50-BP1 trong VF50_GUIDELINE.md; không trộn V1. Cả nhóm đóng góp nhãn/review theo batch; gold độc lập, kiểm chéo, visibility tranh luận thì giải quyết hoặc ghi chưa rõ. Không lấy dự đoán làm gold, không video/nhãn thật trong Git. Tách dev và held-out theo nguồn/clip/người nếu biết, không rò rỉ frame liền kề.

## Mốc ban đầu
Đọc BUILD_PHASE, DATA_PROTOCOL, DATA_HANDOFF. 10 clip ứng viên, S01/S02 cùng session chỉ dev. Hai seed + tám gold ban đầu cần xác nhận review. Một seed người gán + bốn gold độc lập mỗi clip; open-loop dự đoán mọi frame đúng thứ tự, chấm các frame gold không phải seed và báo coverage. Copy/LK dùng cùng seed/stride; model-only tùy chọn riêng. Cùng tập đích đủ điều kiện. Chốt normalizer trước so sánh, nếu chưa rõ hỏi mentor và ghi tạm thời. Số điểm sửa/thời gian thật cần pilot người dùng riêng trên đoạn đầy đủ (ví dụ 5–10 frame liên tiếp ban đầu, ghi đúng phạm vi), cân bằng clip/thứ tự/chất lượng review, bấm giờ mọi bước. Chưa đo thì không ngoại suy. 10× chỉ là mục tiêu minh họa.

## Điều kiện
Gán tay từ đầu vs hỗ trợ trực tiếp CVAT được phép, không bắt export/import/editor khác. Chỉ job dev local/tổng hợp tới khi có quyền; thu metric cần quyền rõ, nếu bị từ chối ghi blocker. CLI offline chỉ nghiên cứu được phép, không chuyển job. Cân bằng độ khó, người gán và thứ tự; tránh nhớ nhãn cùng người, ẩn gold độc lập. So thuật toán riêng: Copy, LK, FB, geometry, adaptive, MediaPipe model-only tùy chọn, cùng seed/stride/reset cho phương pháp seed-based. Tách open-loop khỏi tương tác reseed. Khoảng ngày 14 khóa SHA/cấu hình, seed, clip/split, normalizer, tolerance, thời gian, tiêu chí review. Không tune gold ẩn; sửa quan trọng sau khóa cần validation độc lập mới.

## Chỉ số
- NME: trung bình khoảng cách pixel của các điểm gold hợp lệ có prediction, chia scale gold dương mỗi frame/mặt. Không âm thầm dùng chuẩn WFLW. Đề xuất khoảng cách hai mắt nếu xác định tin cậy hoặc quy trình scale khác được ghi rõ cho profile/che khuất; mentor/nhóm thống nhất, không trộn chuẩn. Visible/occluded biết vị trí hợp lệ theo guideline; Outside/unknown loại và đếm. Điểm thiếu phản ánh trong coverage; NME frame-face đầy đủ và trường hợp thiếu báo riêng.
- Điểm cần sửa/frame: số ID mặt/điểm duy nhất thực sự cần sửa ở frame không seed đã review, theo tolerance tọa độ khai báo trước hoặc sửa visibility xác minh. Đếm added/missing/reverted riêng, nêu quy ước event và độ đầy đủ review; không tính 50 điểm gán tay từ đầu như lỗi model. Báo số điểm sửa/frame review, coverage, frame loại. Net-diff không phải bằng chứng event thực tế.
- Thời gian/chuỗi: tổng thời gian thao tác và chờ từ mốc bắt đầu/kết thúc thống nhất, tách seed, xử lý tự động, sửa/reseed, review/save và nghỉ; dùng đồng hồ đơn điệu, ghi duration thật. Cùng phạm vi/chất lượng, báo phần cứng và số frame. Không bịa timing hoặc kết luận nhân quả thiếu kiểm soát.

## Guideline và mục tiêu
Dung sai ±5 px Visible, ±20 px Occluded. Bổ sung tỷ lệ đạt dung sai theo quy ước khoảng cách thống nhất (đề xuất Euclidean, mentor xác nhận), sai trạng thái và coverage riêng. Không tự duyệt. Dung sai sự kiện sửa khai báo riêng. Người gán review tất cả frame liên quan, giữ hai lượt kiểm nếu V1 áp dụng. Đo seed/chờ/inference/review/reseed/save, không chỉ frame dễ. Ví dụ 10 phút→1 phút/frame sau seed chỉ mục tiêu. Báo tốc độ toàn chuỗi và lỗi, tách điều kiện bình thường/khó.

## QC theo batch linh hoạt
TV5 kiểm batch nhỏ khi có thể. Metadata batch ở local được phép, không raw Git: batch_id, reviewer, split, clip/frame/stride, đầu ra (QC gold/nhãn độc lập/pilot/audit metric), version, status queued/in_progress/reviewed/unresolved/blocked, số đã kiểm, điểm tranh luận, bàn giao. Bốn người khác tiếp tục dev; Lead bố trí reviewer độc lập thay thế, không tự duyệt nhãn mình. Kết quả cuối cần bằng chứng độc lập đã kiểm. TV2/3 kiểm chéo guideline/ca khó; TV1/4 gán/dùng tool, TV5 audit. Bắt đầu đo một mẫu/người; ví dụ kế hoạch 27 clip × 10 frame × 50 điểm không phải quota.

## Khung code hiện có
Backend nhập dữ liệu chuẩn hóa, normalizer_px gold tường minh, NME và chẩn đoán net-change. CLI tại backend:
```
python -m app.benchmark --before ../results/before.json --after ../results/after.json --gold ../results/gold.json --output ../results/run.json --tolerance-px 1
```
1 px chỉ ví dụ, chưa duyệt. Cần đối tượng VF50 chuẩn hóa đúng thứ tự (CONTRACTS). Gom thay đổi trên mọi mặt khớp trong frame, báo đầy đủ/loại. Không biết frame seed hay event review/timing thực; chỉ dùng subset không seed đúng mục đích chẩn đoán, không coi pilot chính thức. Log sửa, timer, benchmark video đầy đủ và pilot DMD chưa hoàn tất.

## So sánh từng cải tiến
METHODOLOGY §6 quy định mask đủ điều kiện/hợp lệ, NME theo frame, sai số trên tập điểm hợp lệ chung, coverage, tùy chọn precision/recall cảnh báo và công tương tác. Chốt chuẩn trước chấm. Ablation M0–M4 chỉ thay một thành phần, MP riêng, open-loop tách human reseed; loại/không xác định không coi bằng 0. Đây là đề xuất bổ sung, chưa có kết quả. TV5 phụ trách quy trình/khóa cấu hình; tracker không nhận gold.

**VF50-BP1 (02/12):** bên giải phẫu người lái, 10 giữa hai khóe trong, 13 chóp mũi, môi ngoài cần 33/39 và ≥6/12, kính râm Outside hai mắt. Không trộn V1. Đọc VF50_GUIDELINE/START_HERE trước khi gán, mapping hay đánh giá.
