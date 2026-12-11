> **Cập nhật 11/12:** [Checkpoint hiện hành](CHECKPOINT_2026-12-11.md) và [Annotator Guide](ANNOTATOR_GUIDE.md) mô tả capability 0.10.2. Những mô tả DMD read-only hoặc Apply chỉ synthetic dưới đây nếu còn là chính sách lịch sử, không áp dụng cho job local đã cấp grant hợp lệ.

# Sản phẩm và MVP

## Đề chính thức
N1-02C — Propagate landmark qua frame video DMD (nguồn CSV đề tài 28/11/2026). Annotator đặt landmark ở frame đầu, optical flow hoặc landmark model đề xuất cho các frame tiếp theo, người dùng sửa điểm lệch. Đầu ra: NME so ground truth, số điểm phải sửa/frame, thời gian/chuỗi. Không bắt buộc train model.

## MVP
Một extension Chrome/Edge MV3 trên CVAT local được phép, hỗ trợ 50 điểm [VF50-BP1](VF50_GUIDELINE.md), cho **một annotator**: Human seed → Tracking → Proposal → Native correction → Save → Reseed. Thuật ngữ: [GLOSSARY](GLOSSARY.md).
- Nhận đúng job/driver/frame, pixel gốc, 7 skeleton/50 ID.
- **Seed (self mode, workflow chính):** nhãn native hiện tại của người gán; bấm Bắt đầu là xác nhận, không reviewer/receipt/issue/gói seed. Bật theo từng job (`seedMode: "self"` trong tệp quyền); code vẫn mặc định independent. **Independent review** (seed đã review bởi người khác) là chế độ tùy chọn cho benchmark/seed freeze, không phải bước của annotator.
- Start: chạy M2 (M1 là biến thể; M0 copy là đối chứng) qua frame liên tiếp, giữ ID và nguồn seed. M3/M4, model recovery không chặn MVP.
- Hiện proposal (overlay tham khảo, chưa phải nhãn), tiến độ và lý do mất dấu. Stop, Resume, reseed (Start lại từ frame đã gán đủ 50 điểm). Không bịa điểm/visibility; lost = null.
- **Proposal ≠ native annotation.** Nhãn native do CVAT nắm; người gán sửa, undo và Save bằng CVAT. Extension không tự save, không ghi đè nhãn đã sửa.
- **Apply** (chuyển proposal thành native, có xác nhận và quyền) **hiện chỉ chạy trên fixture synthetic**. Trên DMD extension chỉ đọc: người gán tự tạo nhãn native theo overlay; không gọi đó là Apply hay gán nhãn tự động.

## Trải nghiệm bắt buộc
Một icon V kéo thả/thu gọn, một panel, một nút chính theo trạng thái. Tự nhận job/frame, không reload, không tab/dashboard/nút thông số. Hiện đúng capability và lý do disabled. Không server riêng, cloud inference, export/import hoặc chuyển job. [UI](UI_SPEC.md), [tích hợp](INTEGRATION.md), [hợp đồng](CONTRACTS.md).

## Nghiệm thu MVP
1. Build và load unpacked trên Chrome/Edge; đúng job và seed thật, không mock tracker.
2. Chạy thử 5–10 frame liên tiếp trên video được phép, giữ nguyên ID và tọa độ gốc; lost=null/unknown.
3. Start/Stop/reseed; đổi job/frame, sửa seed, mất quyền hoặc cancel không để kết quả cũ ghi đè. Không duplicate, native annotation luôn thắng.
4. Apply có xác nhận nếu đủ quyền; review/sửa/lưu native. **Trạng thái hiện tại:** Apply chỉ synthetic; trên DMD đạt mức overlay read-only + gán native, chưa đạt workflow Apply — ghi rõ blocker, không gọi overlay là MVP hoàn chỉnh.
5. So M0/M1/M2 trên DMD dev với gold độc lập, NME/coverage. Pilot riêng gán tay vs hỗ trợ cùng chất lượng, đo tổng thời gian; số điểm sửa chỉ đo được khi có Apply hoặc snapshot proposal (hiện N/A). Không dùng synthetic hoặc thời gian chạy tracker thay kết quả người dùng.

Mục tiêu giảm công sửa và thời gian, **không hứa 10× hay ngưỡng NME khi chưa đo**; hiện chưa có số đo nào về thời gian gán nhãn. Tiêu chí đánh giá ở [BENCHMARK](BENCHMARK.md), kế hoạch ở [PLAN](PLAN.md), tiến độ ở [CHAT_HANDOFF](CHAT_HANDOFF.md).

## Distribution
Clone branch extension-build, Load unpacked một lần; cập nhật git pull → Reload → refresh CVAT. Chỉ CI publish từ main đã kiểm tra, không sửa branch generated; giữ allowlist, source SHA, fast-forward và không thêm runtime dependency/quyền nếu chưa duyệt. [Cài đặt](INSTALL_EXTENSION.md).

## Quyền và ranh giới kỹ thuật
Chỉ API/UI công khai được phép. Quyền đọc pixel/metadata, apply và log tách riêng. Không bypass CORS/private hook, token/cookie hoặc đưa dữ liệu ra ngoài. Không gold trong tracker; seed self không phải bằng chứng độc lập; không tự duyệt gold/seed benchmark của mình. Khi thiếu quyền, tắt capability; khi thiếu dữ liệu, dùng synthetic ghi rõ. Không mở rộng shared contract/dependency nếu chưa duyệt.

## Definition of done
Workflow CVAT dùng được, kiểm thử mất dấu/chỉnh sửa/hủy, dữ liệu thật được phép, kết quả đối chứng độc lập và pilot đo thực tế. CI pass không thay thế nghiệm thu sản phẩm.
