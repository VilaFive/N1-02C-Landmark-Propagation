# Hướng dẫn nhanh cho annotator (self mode)

Dành cho người gán landmark dùng extension VilaFive trên CVAT local 2.83.0. Một người, không reviewer. Thuật ngữ: [GLOSSARY](GLOSSARY.md). Không gửi ảnh, nhãn, tọa độ, token hay đường dẫn riêng lên AI, Git hay Drive chung.

## Bạn cần biết trước
- **Trên dữ liệu DMD extension chỉ đọc.** Nó hiện proposal để tham khảo; **không có Apply**, không tạo nhãn, không Save. Bạn tạo và kéo mọi điểm bằng công cụ CVAT và Save bằng nút Save của CVAT.
- Proposal không phải nhãn. Chưa có số liệu chứng minh nó giúp nhanh hơn; đó là điều pilot đang kiểm.
- Đừng cài lại/đổi extension giữa lúc đang làm một lượt đo. Cập nhật theo [INSTALL_EXTENSION](INSTALL_EXTENSION.md) khi Lead yêu cầu.

## Chuẩn bị một lần
1. Extension đúng bản (xem `build-info.json`), Load unpacked, Chrome/Edge.
2. Lead đưa tệp quyền cho job của bạn (có `seedMode: "self"` và `readPixels: true`; mẫu ở [INSTALL_EXTENSION](INSTALL_EXTENSION.md#mẫu-tệp-quyền-self-mode-placeholder)). Icon VilaFive → Tệp cấp quyền → Cấp quyền → F5 CVAT. Chỉ dùng mục "Tệp cấp quyền"; bỏ qua "Seed đã review" và "Quyền Apply".
3. Nếu panel đòi "bằng chứng review" thì job đang ở chế độ independent: báo Lead, đừng tự tìm gói reviewed.

## Quy trình
1. Mở job. Ở frame seed, gán đủ 7 skeleton / 50 ID theo [VF50-BP1](VF50_GUIDELINE.md). **Save** bằng CVAT.
2. Bấm **V** mở panel. Khi thấy **Sẵn sàng**, bấm **Bắt đầu tracking**. Bấm này chính là xác nhận nhãn hiện tại làm seed. Chờ **Đã tạo đề xuất**. Dừng/Tiếp tục dùng nút **Dừng**/**Tiếp tục**. **Đừng sửa nhãn khi đang chạy** (sẽ hủy lần chạy).
3. Sang frame sau bằng điều hướng CVAT. Vòng tròn mỏng = proposal. Tự tạo/kéo điểm tới vị trí đúng theo ảnh, không tin proposal mù. Lost = không có đề xuất cho ID đó; tự quyết theo guideline, không đặt điểm giả.
4. Ngay khi bạn gán nhãn native ở một frame, proposal từ frame đó trở đi bị bỏ (nhãn native luôn thắng). Dấu `+` vàng là tham chiếu chỉ đọc từ lần chạy trước (không phải đề xuất mới). Muốn proposal mới: đứng tại frame vừa gán đủ 50 điểm và bấm **Bắt đầu tracking** (reseed), rồi chờ chạy lại.
5. Quy tắc dùng `+` hay reseed trong lượt đo là một quy tắc cố định do Lead chốt trong [PILOT_PROTOCOL](../benchmark/evaluation/PILOT_PROTOCOL.md); ngoài lượt đo, tùy bạn.
6. Visible/Occluded/Outside do bạn quyết. Outside là ngoài ảnh **hoặc không đủ căn cứ ước lượng**; bị che nhưng đủ căn cứ là Occluded; áp quy tắc theo cụm (kính râm: Outside cả hai mắt).
7. **Save** bằng CVAT khi xong.

## Khi có sự cố
Panel báo lỗi, "Cần seed mới", CVAT mất kết nối: dừng, chụp panel V, báo Lead, giữ nguyên thư mục làm việc. Không chạy lại lệnh tạo task. Sau khi reload tab, seed trong RAM mất: đứng tại frame đã gán đủ 50 điểm và bấm Bắt đầu lại.

## Thông báo thường gặp
| Panel | Nghĩa |
|---|---|
| Chưa có seed | Frame này chưa đủ 50 điểm; gán rồi bấm Bắt đầu. |
| Sẵn sàng | Đủ điều kiện; bấm Bắt đầu tracking. |
| Đang tracking | Đang tính proposal; có thể Dừng. |
| Đã tạo đề xuất · chưa duyệt | Proposal xong; kiểm bằng CVAT, tự gán. "Apply chưa được cấp quyền" là bình thường trên DMD. |
| Cần seed mới | Có sửa native hoặc seed đổi: đứng tại frame đủ 50 điểm, bấm Bắt đầu. |
| "cần seed được duyệt tại đó" | Câu chữ cũ; ở self mode nghĩa là đứng tại frame có nhãn đó rồi bấm Bắt đầu. |
