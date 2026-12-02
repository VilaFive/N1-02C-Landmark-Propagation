# Giao diện VilaFive — yêu cầu UI

Yêu cầu giao diện của sản phẩm, không phải bằng chứng tính năng đã chạy (trạng thái: [CHAT_HANDOFF](CHAT_HANDOFF.md)). Mục tiêu duy nhất: annotator bớt thời gian căn từng điểm; review/sửa trực tiếp bằng CVAT. Không làm lại CVAT hay Vin-ER.

## Giao diện
- Khi thu gọn chỉ icon V nhỏ. Kéo thả, click mở/thu gọn; phân biệt drag và click. Giữ panel trong viewport khi resize, không che điều khiển quan trọng. Tối giản, một panel, không tab, không dashboard QC, không settings kỹ thuật, không đoạn hướng dẫn dài.
- Tên VilaFive, trạng thái job/seed, frame/phạm vi khi adapter thực sự cung cấp, tiến độ proposal khi pipeline thực sự cung cấp. Một nút chính thay đổi theo trạng thái. Không có nút đọc frame, chọn task/label, gamma/model, export/import, nhảy lỗi QC. Không suy ra tổng frame hoặc job taxonomy từ số điểm có trong snapshot.
- Nội dung tối thiểu: Đang nhận diện / Job chưa hỗ trợ / Chưa có seed / Bắt đầu tracking / Đang tracking (Dừng) / Cần seed mới (Tiếp tục khi đủ điều kiện) / Đã tạo đề xuất. Tên trạng thái ngắn, tiếng Việt, disabled luôn có lý do ngắn. Không tự nhận job phù hợp/seed hợp lệ nếu adapter chưa xác nhận.
- Một lần user bắt đầu xử lý chuỗi còn lại; không tự chạy khi mở job. Nếu apply cần bước riêng theo quyền được phép, chỉ hiện action đó khi thật sự khả dụng. Không auto-write/save. Không giả nút hoạt động khi backend chưa có. Phân biệt proposal, đã apply, human-reviewed, saved. User review tất cả frame liên quan.
- Overlay chỉ để xem đề xuất nếu cần: mảnh, không intercept pointer, đúng viewport transform/zoom/pan, không giả tọa độ lost, không dùng màu thay state guideline. Không dựng canvas editor mới. Native CVAT nắm chỉnh point/state, undo và save.

## Tối ưu kỹ thuật
Vanilla TypeScript/DOM/CSS, dùng dependency có sẵn; không React/Vite/server, không thêm framework/icon library. DOM tạo một lần, cập nhật đúng phần thay đổi, không remount trên mọi frame; không polling nhanh, không animation liên tục, không layout thrash. Subscribe adapter; khi frame/job/revision đổi, bỏ overlay cũ ngay; rAF coalesce nếu cần; cleanup listener/observer/rAF/unsubscribe khi unmount. Pointer overlay none; drag dùng pointer events/capture, keyboard và focus hợp lý, không chiếm shortcut CVAT. Text từ adapter dùng textContent. Không đụng CVAT DOM/state, không gọi model, không xử lý frame pixels. Không thêm host permission hay network.
Test popup hiện tại và synthetic page fixture, viewport nhỏ/lớn, collapse/expand, drag, resize, ready/unavailable/empty seed, stale/duplicate update, cleanup, overlay projection/no pointer capture. Đo hoặc báo số lần render/DOM listener nếu test được; không bịa RAM/CPU/FPS. UI phải nhẹ cả khi idle và khi đổi frame liên tục.

## Phạm vi và tích hợp
VF-060 (PR24) là làn lịch sử, đã merge. Mọi thay đổi UI hiện theo scope VF-048 trong [INTEGRATION.md](INTEGRATION.md); không dùng scope lịch sử làm blocker.

UI dùng `mountUi(root, adapter, {controls})`. `ReadOnlyAdapter` cung cấp snapshot ready/unavailable, viewport nullable và subscribe; `TrackingControls` cung cấp capability tường minh. Nút thật disabled khi thiếu capability. Trạng thái demo chỉ test bằng fake dependency ghi rõ, không nhầm với live; không dùng ảnh DMD làm fixture UI. Mở rộng contract gửi đề xuất cho Lead, không tự đổi. Không inject content script hay quyền mới từ UI.

- Không thêm nút ẩn overlay.
- Nên nhớ vị trí V ở local nếu làm được mà không tăng quyền; không ghi dữ liệu job hay tọa độ landmark vào storage.
- Khi thu gọn hoặc chuyển job, bỏ overlay cũ theo lifecycle; overlay không chặn chuột.
