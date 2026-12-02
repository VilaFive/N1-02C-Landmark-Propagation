# Build Phase — mốc báo cáo 03/12/2026 (tối thứ Năm)

Tiêu chí và phạm vi của mốc. Ai làm gì: [PLAN §6](PLAN.md#6-nhận-việc-tiếp--0312-sau-audit-tích-hợp). Trạng thái đã đạt: [CHAT_HANDOFF](CHAT_HANDOFF.md). Dữ liệu đã kiểm: [DATA_PROTOCOL](DATA_PROTOCOL.md#dữ-liệu-đã-kiểm-0112).

## Đề bài
Nguồn: ảnh LMS đề của đội do Lead cung cấp, khớp CSV dòng N1-02C. Propagate landmark qua frame video; giảm thao tác tay; DMD (video khoang xe); optical flow **hoặc** model landmark; người đặt landmark ở frame đầu rồi chỉ sửa điểm lệch. Đầu ra gợi ý baseline → pilot: NME so ground truth, số điểm phải sửa/frame, thời gian/chuỗi. Không yêu cầu train model hay 200 video. Chưa có rubric riêng cho buổi báo cáo; tiêu chí dưới đây là mục tiêu nhóm, không phải quy định của Vin.

## Input / Output
**Input sản phẩm:** chuỗi frame đúng thứ tự thời gian thuộc job CVAT được phép; frame đầu có landmark VF50 do người gán/duyệt; taxonomy 7 skeleton/50 ID ngữ nghĩa; ID label/element native; visibility; danh tính driver; frame index/timestamp/stride; kích thước ảnh gốc; revision. Không suy ra ảnh rời của lab là video.

**Output sản phẩm:** đề xuất vị trí/state chưa review theo frame/face/ID, ở tọa độ ảnh gốc, kèm lineage seed, thuật toán/version, trạng thái lost/unknown rõ ràng. Người dùng review, sửa trên CVAT native, xác nhận theo quyền cho phép; nhãn đã duyệt giữ nguyên. Không auto-write/save, không chuyển job, không dashboard QC trong extension.

**Output đánh giá:** NME trước/sau chỉnh, coverage và lỗi trạng thái, số điểm thực sự phải sửa/frame, tổng thời gian/chuỗi, baseline so với pilot.

**Input benchmark (tách riêng):** gold độc lập, seed, proposal chưa chỉnh, kết quả sau review, log thời gian/correction, normalization/tolerance đã thống nhất. Không đưa gold của frame đích vào thuật toán khi chạy open-loop.

## Dữ liệu cho mốc
Đọc [DATA_PROTOCOL](DATA_PROTOCOL.md) trước khi tải/gán.
- **Clip:** 10 clip 3–5 giây từ face view RGB của DMD (dùng khoảng thời gian trong file gốc, không phân phối clip đã cắt). Làm 1–2 clip trước để chạy PoC, mở rộng lên 5 rồi 10 nếu kịp. 10 là mục tiêu, không phải quota; chỉ có 5 clip gold tốt vẫn báo cáo được, kèm hạn chế.
- **Seed và gold:** 1 seed + 4 frame gold độc lập mỗi clip (ví dụ clip 100 frame: seed 0, gold 25/50/75/99). Các frame khác chạy tracking tuần tự; không gán tay hết chỉ để tính NME.
- **Pilot:** 1–2 chuỗi ngắn riêng, review/gán đủ mọi frame trong phạm vi và đo thời gian cả chuỗi; không ngoại suy từ 5 mẫu. Kiểm soát thứ tự/độ khó, giữ gold ẩn. Có thể bắt đầu bằng đoạn 5–10 frame liên tiếp, ghi rõ số frame/FPS/stride, không gọi là 3–5 s đầy đủ.
- Không cần dataset training. Dữ liệu thật/nhãn/ảnh không đưa lên Git hay dịch vụ ngoài khi chưa được phép; chỉ commit aggregate khử định danh và fixture synthetic.

## Nghiệm thu báo cáo
- **Tối thiểu:**
  - input/output và protocol rõ;
  - synthetic regression và/hoặc DMD PoC thật có provenance;
  - ít nhất một demo seed → tracking, kèm ground truth độc lập nếu có dữ liệu được phép;
  - so sánh copy với phương pháp dựa trên ảnh nếu làm được.
- **Mục tiêu:** 5–10 clip, 3 phương pháp, prototype extension, 1–2 pilot nhỏ có correction/time đo thật.
- **Không bắt buộc:** hybrid hoàn chỉnh, training, hay thành công 100% ca.
- **Cách tính:**
  - Scale NME phải được thống nhất và ghi rõ trước khi chạy (xem [BENCHMARK](BENCHMARK.md)).
  - Báo cáo coverage bị thiếu.
  - Không thay số điểm sửa bằng net-diff proxy hoặc NME.
  - Review đầy đủ theo guideline (hai lượt nếu áp dụng).
- **Nếu data/quyền chưa đến:** demo synthetic/local và nêu rõ blocker, hỏi mentor; không tìm mirror đã rút quyền.

## Trình bày tối 03/12
Khóa version/evidence trước giờ báo cáo. Báo bảng kết quả thực tế: số frame/clip, method/config, giới hạn. Báo NME, số điểm sửa và thời gian **chỉ khi đã đo thật**; thiếu thì ghi "chưa đo" hoặc blocker. PoC offline được báo đúng là offline, không coi là sản phẩm cuối. Không claim 10×, pilot hay CVAT live từ mock/synthetic. Không chạy tracking thật từ seed `pending_review`. Phân biệt rõ mock / synthetic / offline / local CVAT / Online. Sau báo cáo tiếp tục kế hoạch 21 ngày trong PLAN và cập nhật số lượng theo khối lượng đo được.
