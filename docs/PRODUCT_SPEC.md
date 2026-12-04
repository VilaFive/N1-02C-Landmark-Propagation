# Sản phẩm và MVP

## Đề chính thức
N1-02C — Propagate landmark qua frame video DMD (nguồn CSV đề tài 28/11/2026). Annotator đặt landmark ở frame đầu, optical flow hoặc landmark model đề xuất cho các frame tiếp theo, người dùng sửa điểm lệch. Đầu ra: NME so ground truth, số điểm phải sửa/frame, thời gian/chuỗi. Không bắt buộc train model.

## MVP
Một extension Chrome/Edge MV3 trên CVAT local được phép, hỗ trợ 50 điểm [VF50-BP1](VF50_GUIDELINE.md).
- Nhận đúng job/driver/frame, pixel gốc, 7 skeleton/50 ID, seed được người duyệt.
- Start: chạy M1 hoặc M2 qua frame liên tiếp, giữ ID và nguồn seed. M0 copy là đối chứng; M3/M4, model recovery và xử lý nâng cao không chặn MVP.
- Hiện đề xuất, tiến độ và lý do mất dấu. Stop, reseed và tính lại khi có chỉnh sửa. Không bịa điểm/visibility.
- Apply có xác nhận và quyền; review, sửa, undo/save bằng CVAT native. Không ghi đè nhãn đã sửa/duyệt, không tự save. Nếu chỉ có quyền đọc, demo overlay và sửa tay, ghi rõ chưa đạt workflow Apply.

## Trải nghiệm bắt buộc
Một icon V kéo thả/thu gọn, một panel, một nút chính theo trạng thái. Tự nhận job/frame, không reload, không tab/dashboard/nút thông số. Hiện đúng capability và lý do disabled. Không server riêng, cloud inference, export/import hoặc chuyển job. [UI](UI_SPEC.md), [tích hợp](INTEGRATION.md), [hợp đồng](CONTRACTS.md).

## Nghiệm thu MVP
1. Build và load unpacked trên Chrome/Edge; đúng job và seed thật, không mock tracker.
2. Chạy thử 5–10 frame liên tiếp trên video được phép, giữ nguyên ID và tọa độ gốc; lost=null/unknown.
3. Start/Stop/reseed; đổi job/frame, sửa seed, mất quyền hoặc cancel không để kết quả cũ ghi đè. Không duplicate, native annotation luôn thắng.
4. Apply có xác nhận nếu đủ quyền; review/sửa/lưu native. Thiếu quyền thì báo blocker, không gọi overlay là MVP hoàn chỉnh.
5. So M0/M1/M2 trên DMD dev với gold độc lập, NME/coverage. Pilot riêng gán tay vs hỗ trợ cùng chất lượng, đo số điểm sửa và tổng thời gian. Không dùng synthetic hoặc thời gian chạy tracker thay kết quả người dùng.

Mục tiêu giảm công sửa và thời gian, không hứa 10× hay ngưỡng NME khi chưa đo. Tiêu chí đánh giá ở [BENCHMARK](BENCHMARK.md), kế hoạch ở [PLAN](PLAN.md), tiến độ ở [CHAT_HANDOFF](CHAT_HANDOFF.md).

## Distribution
Clone branch extension-build, Load unpacked một lần; cập nhật git pull → Reload → refresh CVAT. Chỉ CI publish từ main đã kiểm tra, không sửa branch generated; giữ allowlist, source SHA, fast-forward và không thêm runtime dependency/quyền nếu chưa duyệt. [Cài đặt](INSTALL_EXTENSION.md).

## Quyền và ranh giới kỹ thuật
Chỉ API/UI công khai được phép. Quyền đọc pixel/metadata, apply và log tách riêng. Không bypass CORS/private hook, token/cookie hoặc đưa dữ liệu ra ngoài. Không tự approve seed, không gold trong tracker. Khi thiếu quyền, tắt capability; khi thiếu dữ liệu, dùng synthetic ghi rõ. Không mở rộng shared contract/dependency nếu chưa duyệt.

## Definition of done
Workflow CVAT dùng được, kiểm thử mất dấu/chỉnh sửa/hủy, dữ liệu thật được phép, kết quả đối chứng độc lập và pilot đo thực tế. CI pass không thay thế nghiệm thu sản phẩm.
