# Build Phase — milestone 03/12/2026 (Thursday evening, Vietnam)

Nguồn đề chính thức: ảnh LMS đề của đội do Lead cung cấp, khớp CSV dòng N1-02C. Propagate landmark qua frame video; giảm thao tác tay; DMD (video khoang xe); optical flow HOẶC model landmark; người đặt landmark frame đầu rồi chỉ sửa điểm lệch. Đầu ra gợi ý baseline → pilot: NME so ground truth, số điểm phải sửa/frame, thời gian/chuỗi. Không yêu cầu train model hay 200 video. Chưa có rubric riêng buổi báo cáo; kế hoạch dưới là mục tiêu nhóm, không phải quy định của Vin.

## Cập nhật 01/12 — bắt đầu triển khai
Theo báo cáo kiểm tra local của Codex do Lead cung cấp: 3 archive Gaze tải hoàn chỉnh, CRC/tar pass, giữ nguyên nguồn; chỉ trích face MP4 và gaze JSON (~1,12 GB), 17.145 frame decoded, RGB H.264 1280×720 ~29,76 FPS, timestamp tăng; gaze/blink metadata không có VF50 trong phần đã kiểm tra. Chọn 10 khoảng 120 frame (~4,03s), đã lưu 50 ảnh seed/gold ứng viên nhưng chưa gán/duyệt. Lead đã kiểm tra contact sheet và duyệt S01/S02 làm dev, cùng source/session nên KHÔNG coi là held-out độc lập. S01 gần chính diện, ổn định; S02 thay đổi hướng đầu/nhìn và môi nhẹ. Chi tiết frame gốc/inventory chỉ lưu local, xem DATA_PROTOCOL. Chưa xác nhận IR, thiếu sáng thật, ngược sáng mạnh, che landmark hoặc extreme profile; không gọi tay tiền cảnh là occlusion. Dừng tải thêm lúc này. 
Sau đó Codex tạo 4 job local, tách tracker/gold. 2 seed và 8 gold vẫn chưa gán theo báo cáo cuối.
   
## Cập nhật tối 01/12
Theo báo cáo local: VF-043 adapter đọc CVAT 2.83.0, 39/39 test + 9/9 browser check; 4 job tracking/gold, tracker 403 với gold; proxy loopback-only. VF-060 mock UI 28/28 test sau capability guard. PR24/25/26 đã merge, main 6dfa80d CI pass, extension-build 032cba6 publish khớp source. Manifest/runtime hiện vẫn popup mock; chưa có tracking, viewport/pixels/apply thật hoặc NME. Lead đã giao Claude VF-048 checkpoint 1 (INTEGRATION.md); Codex dừng để tránh xung đột. Gán nhãn ngày 02/12, phân 4 gold/người cho 2 và 3, người 4 thử thuật toán, 5 review độc lập. Dữ liệu qua Drive riêng nếu được phép, xem DATA_HANDOFF; chưa upload.
 
## Input / Output
Input sản phẩm: chuỗi frame theo đúng thứ tự thời gian thuộc job CVAT được phép, frame đầu có landmark VF-50 do người gán/duyệt; taxonomy 7 skeleton/50 semantic ID, native label/element IDs, visibility, driver identity, frame index/timestamp/stride, original image dimensions và revision. Không suy ra ảnh rời của lab là video. 
Output sản phẩm: đề xuất vị trí/state chưa review theo frame/face/ID, trong tọa độ ảnh gốc, lineage seed và thuật toán/version, trạng thái lost/unknown rõ ràng. Người review, sửa native CVAT, xác nhận theo quyền cho phép, giữ nguyên nhãn đã duyệt. Không auto-write/save; no extra job transfer. Output đánh giá: NME trước/sau chỉnh, coverage và state errors, số điểm thực sự phải sửa/frame, tổng thời gian/chuỗi, baseline vs pilot. Không hiển thị dashboard QC trong extension.
Input benchmark tách riêng: gold độc lập, seed, các proposal chưa chỉnh, kết quả sau review, log thời gian/correction, normalization/tolerance agreed. Không đưa gold frame mục tiêu vào thuật toán trong open-loop.

## Dữ liệu
Đọc DATA_PROTOCOL.md trước khi tải/gán. Mục tiêu 10 clip 3–5 giây từ RGB face view DMD (có thể dùng khoảng thời gian trong file gốc, không phân phối clip đã cắt); ưu tiên lấy 1–2 clip trước để chạy PoC, mở rộng 5 rồi 10 nếu thời gian cho phép. 10 là mục tiêu đề xuất, không phải quota; chỉ 5 clip có gold tốt vẫn báo cáo được hạn chế. 1 seed + 4 frame gold độc lập/clip, 50 frame danh nghĩa/2.500 ID nếu đủ 10 clip. Các frame khác chạy tracking tuần tự, không phải gán tay hết để tính NME mẫu. Với clip 100 frame ví dụ seed 0, gold 25/50/75/99. Thêm 1–2 chuỗi pilot ngắn riêng, review/gán đủ toàn bộ frame thuộc phạm vi pilot và đo thời gian cả chuỗi, không ngoại suy thời gian từ 5 mẫu. Pilot dùng chuỗi/điều kiện tương đương, kiểm soát order/difficulty, giữ gold hidden. Có thể dùng segment 5–10 frame liên tiếp làm pilot ban đầu nếu thời gian hạn chế, ghi rõ số frame/FPS/stride; không gọi là 3–5s đầy đủ. Không cần dataset training. 
Dữ liệu thật/label/ảnh/chứng cứ định danh không đưa lên Git hay dịch vụ ngoài khi chưa được phép. Chỉ aggregate đã khử định danh và synthetic fixtures được commit.

## Chia việc trước báo cáo
| Thành viên / task | Bắt đầu ngay | Bàn giao tối thứ 5 |
|---|---|---|
| 1 Lead VF-048 | Claude ghép adapter + UI, Lead gán 2 seed và kiểm thử bản build. Codex paused. | Prototype extension, demo đúng trạng thái mock/approved CVAT, 2 clip seed/gold, blockers. |
| 2 Geometry VF-044 | Xác minh VF50, gán 4 gold đã phân, cross-review với 3/1. | Gold đã review, rule/ambiguities và mapping evidence; không cần code. |
| 3 Hardcases VF-045 | Dùng inventory đã có; 4 gold được phân, tìm thêm ca khó theo evidence sau; không tải thêm ngay. | Inventory local, source/permissions/frame order/condition, gold và failure examples; không cần code. |
| 4 Tracking VF-046 | Bắt đầu synthetic fixture và thử copy + pyramidal LK; MediaPipe model-only comparator nếu runtime/permission sẵn; gán 1 clip. | Algorithm PoC với same seed/stride, prediction, status, latency, comparison trên dev; Python research runner được chấp nhận tại milestone, browser runtime vẫn là mục tiêu sản phẩm. |
| 5 Benchmark VF-047 | Nhận batch nhỏ, kiểm chéo gold/metrics, gán hoặc QC 1 clip khi có thời gian. | Kết quả QC đã hoàn thành, NME/coverage/timing/correction audit; ghi batch chưa xong. Không chặn dev; Lead bố trí backup reviewer độc lập nếu cần. |
Số clip 2/3/3/1/1 chỉ là phân bổ mục tiêu, cân đối lại sau 1 sample timed; nếu người 5 bận, người khác gán và reviewer độc lập xác nhận. Không tự xác nhận gold mình gán. Roster/branch cần Lead xác nhận; task chưa active nếu chưa giao. VF-063 đã xong distribution, không phải tracking acceptance.

## Trình tự và deadline
- 01/12: xác minh quyền DMD và CVAT, chọn 1–2 clip có face, chuẩn bị seed/gold; song song Codex/Claude làm adapter/UI synthetic, member 4 làm LK synthetic/approved data. Không đợi đủ 10 video. 
- 02/12: chạy copy/LK cùng input, nếu khả thi thêm MediaPipe; hoàn thành gold mẫu và cross-review; đo NME/coverage trên clip đã có gold, thử pilot nhỏ khi có in-place tool đủ dùng. Nếu extension chưa integrate, offline algorithm PoC được báo cáo đúng là offline, không coi là sản phẩm cuối. Không dùng offline inference runtime để bắt người dùng chuyển job.
- 03/12 trước tối: khóa version/evidence; demo seed→proposal→human review nếu tích hợp được; báo bảng kết quả thực tế, số frame/clip, method/config, limitations. Báo NME, corrections và time khi thực sự đo; thiếu metric ghi chưa đo/blocker. Không claim 10×, pilot hoặc live CVAT từ mock/synthetic.
 
## Nghiệm thu báo cáo
Minimum: input/output và protocol rõ, synthetic regression và/hoặc DMD PoC thật có provenance, ít nhất một seed→tracking demo và ground truth độc lập nếu có dữ liệu được phép, so copy vs image-based nếu thực hiện được. Target: 5–10 clip, 3 phương pháp, prototype extension, 1–2 pilot nhỏ có actual correction/time. Không cần hybrid hoàn chỉnh/training/100% case success. NME scale phải được thống nhất và ghi rõ trước khi chạy (xem BENCHMARK), report missing coverage. Không thay correction count bằng net-diff proxy hoặc NME. Review đầy đủ theo guideline (hai lượt nếu áp dụng). Nếu data/permission chưa đến, synthetic/local demo + blocker rõ, hỏi mentor; không tìm mirror đã rút quyền. 
Sau báo cáo tiếp tục 21-day PLAN, cập nhật số lượng theo measured workload. Không đưa dữ liệu thật vào Git.
