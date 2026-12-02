# N1-02C — product requirements / nguồn chung cho mọi agent

## Đề chính thức
Nguồn: de-tai-cohort-5a-20261128.csv, dòng N1-02C (snapshot). Tên: Propagate landmark qua frame video. Khối: Giảm thao tác tay. Chủ đề gốc 02 · Tracking vật thể qua frame. Mức Trung bình. Dữ liệu DMD (video khoang xe). Mô tả: annotator đặt landmark ở frame đầu, optical flow hoặc landmark model đề xuất cho các frame sau, người chỉ sửa điểm lệch. Đầu ra baseline → pilot: NME so ground truth, số điểm phải sửa/frame, thời gian/chuỗi. Tech stack trong CSV để trống. Không bắt buộc train model. Không nhầm với bài lab ảnh rời hoặc đề tài QC/pre-label độc lập.
Ontology theo [VF50_GUIDELINE](VF50_GUIDELINE.md); đọc khi sửa geometry/algorithm/adapter/metrics. Tài liệu này chỉ chứa yêu cầu; trạng thái thực hiện ở [CHAT_HANDOFF](CHAT_HANDOFF.md).

## Input / Output and first milestone
Input: authorized ordered DMD face video/CVAT sequence, human-reviewed first-frame VF50 seed, job taxonomy/IDs, point visibility and frame/driver identity in original pixels. Output: per-frame VF50 draft proposals with lineage/status, native human-reviewed annotations, and independent evaluation (NME, actual points corrected/frame, time/sequence). Benchmark gold is not tracker input. [BUILD_PHASE.md](BUILD_PHASE.md) defines first milestone 03/12; [DATA_PROTOCOL.md](DATA_PROTOCOL.md) contains official DMD download portals and selection/labeling protocol. 10 short clips, 1 seed + 4 sampled gold each is proposed, not official quota; start 1–2 clips and develop concurrently. Pilot separately measures full selected sequences.
 
## Mục tiêu do Lead chốt
Sản phẩm hỗ trợ GÁN NHÃN, không phải dashboard QC. Cho annotator landmark đủ sát biên để review và chỉnh nhẹ bằng CVAT native, giảm việc căn từng điểm. Ví dụ kỳ vọng 10 phút/ảnh xuống khoảng 1 phút/frame sau seed, gần 10× throughput; chỉ là mục tiêu minh họa, không phải kết quả hay SLA. Tính cả seed, inference, waiting, reseed, review/save trong time/sequence; không giảm bước review bắt buộc của guideline để đạt số đẹp. Chất lượng cuối do người review. Member 5 QC/benchmark độc lập phía sau, không biến UI thành QC suite.

## Trải nghiệm bắt buộc
UI implementation and performance acceptance: [UI_SPEC.md](UI_SPEC.md); tích hợp theo [INTEGRATION.md](INTEGRATION.md). No extra UI feature/dependencies without Lead review.
- Extension Chrome/Edge MV3 chạy trực tiếp job CVAT được phép, không mở web riêng, không tải/export/import/chuyển job, không server/GPU/model install bắt buộc, không cloud inference.
- Tự phát hiện khi vào/đổi job/frame; đọc metadata taxonomy, loại skeleton, các label/child ID, actual frame range/stride, trạng thái và tất cả skeleton thuộc driver/face đã xác định, kể cả job trống chưa gán. Không dựa vào số skeleton có sẵn để nhận diện job; không bỏ ID hoặc tự chọn largest face. Nếu unsupported/không được phép thì báo ngắn và fail closed. Không giả lập live.
- Tự đồng bộ sau chỉnh sửa bằng CVAT; không nút Đọc frame, không dropdown chọn task, không reload trang mỗi thao tác. Không can thiệp nút native, không tự lưu.
- V nổi nhỏ kéo thả, thu gọn chỉ V; panel một màn hình, ít chữ, responsive, không tab, không menu phức tạp, không nút kỹ thuật gamma/CLAHE/model, không dashboard hoặc nút nhảy lỗi QC. Một hành động chính theo trạng thái: Bắt đầu tracking → Dừng → Tiếp tục khi cần. Hiện job phù hợp/không phù hợp, frame/range, tiến độ đã xử lý, lý do bị chặn; không gọi proposal là nhãn đã review. Có nút xác nhận áp dụng chỉ nếu cơ chế được phép cần bước riêng. Không có nút thừa.
- Mặc định tracking toàn bộ frame hợp lệ còn lại trong cùng chuỗi từ seed người đã gán/duyệt. Không mặc định 150 frame hoặc mọi ảnh rời là video. Chỉ đi đúng thứ tự thời gian; không bỏ frame âm thầm, không lan sang shot/camera/driver khác. Không có mặt thì không gán. Giữ nhãn có sẵn và nhãn người sửa, không duplicate. Khi đã có nhãn do người xác nhận thì dùng làm mốc mới. User native review từng frame và chỉnh điểm/state. Khi sửa một frame, invalidate/recompute phần proposal phía sau phụ thuộc vào nó, không ghi đè nhãn đã sửa/duyệt. Chi tiết trạng thái lưu/undo/confirm cần chốt với adapter; không tự coi tất cả nhãn có sẵn là gold.
- Nội bộ có thể propagate tạm từ proposal qua nhiều frame để tạo bản nháp (chưa review), theo dõi drift/loss và nguồn seed; tuyệt đối không giả làm human-reviewed. Dừng/skip có lý do khi mất bằng chứng, không vẽ tọa độ đoán để đủ frame. Phân biệt proposal computed, applied, reviewed, saved. Dừng/cancel và stale job/frame/revision guard. Không auto-write/auto-save. Chỉ apply có explicit user action và permission; nếu read-only, overlay/native manual edit, không tuyên bố đạt mục tiêu in-place propagation nếu chưa hỗ trợ apply.
- Model và preprocessing tự chọn trong pipeline; thuật toán phức tạp không đẩy lên UI. Nút V/flow mock phải được người dùng thử trước khi chốt layout thật.

## Distribution — VF-063
Clone branch compiled extension-build một lần, Load unpacked folder cố định, mỗi bản mới chỉ Git Pull → Reload → refresh CVAT. Không tải ZIP/giải nén/build/script/Node/Python cho người dùng. GitHub Actions dùng artifact đã qua main CI, publisher có contents:write riêng, serialize, kiểm tra source SHA và main trước push, fast-forward không force, runtime allowlist và build identity, test temporary Git remote. Branch generated chỉ CI ghi, source main tách riêng. Không PR build distribution, không download code từ extension hay auto-reload giữa job. Runtime asset mới cần review packaging allowlist (model/WASM, license). ZIP chỉ là fallback. Hướng dẫn cài/cập nhật: [INSTALL_EXTENSION.md](INSTALL_EXTENSION.md).

## Quyền và ranh giới kỹ thuật
Kiểm phiên bản CVAT và chỉ dùng API/UI công khai được phép. Các quyền tách riêng: đọc metadata/pixel/skeleton; ghi/apply; ghi log. Chưa được phép thì chỉ dùng mock/local. Không dùng private API/hook/token/cookie, không bypass CORS, không đưa data ra ngoài, không tự ghi/lưu.
- Chỉ đọc được: đề xuất bằng overlay, người dùng sửa trên native.
- Không đọc được: báo blocker, demo local/tổng hợp.
- Không giả thành công live.

ID frame/mặt/ngữ nghĩa, kích thước, revision và thao tác apply phải rõ ràng. Bỏ kết quả lỗi thời khi chuyển frame/job, sửa nhãn hoặc hủy. CVAT native là nguồn nhãn chuẩn. Mở rộng hợp đồng (seed gốc của người, draft trung gian, nhãn đã duyệt bất biến) cần Lead duyệt: [CONTRACTS](CONTRACTS.md); đề xuất lineage chưa duyệt ở [research/lead-handoff](../research/lead-handoff/README.md).

Thang nghiệm thu:
1. Adapter có quyền khả thi + UI mô phỏng độc lập.
2. So sánh tracker trình duyệt từ seed và xử lý ca khó.
3. Tích hợp; apply có quyền, guard và tính lại; log được phép.
4. Pilot độc lập trong CVAT: chất lượng review, chỉ số và tốc độ thật.

CI pass không có nghĩa là tool live hoạt động.

## Definition of done
Có video/chuỗi được phép, seed chuẩn VF50, actual in-place proposal workflow đã kiểm thử, không mất/đổi ID hoặc ghi đè chỉnh sửa, review bằng CVAT native, browser runtime ổn định, no unnecessary UI. NME, số điểm sửa/frame, time/sequence đo công bằng baseline→pilot, độc lập gold, cả hard cases và normal, không invented success. Nếu chưa được phép đọc/write/metrics, report blocker, local CVAT synthetic dev only. Xem TRACKING_RESEARCH, CONTRACTS, BENCHMARK, PLAN và role card.
