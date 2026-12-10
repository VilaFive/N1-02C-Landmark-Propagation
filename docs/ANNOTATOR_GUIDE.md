# Hướng dẫn nhanh cho annotator (self mode)

Dành cho người gán landmark dùng extension VilaFive trên CVAT local 2.83.0. Một người, không reviewer. Thuật ngữ: [GLOSSARY](GLOSSARY.md). Không gửi ảnh, nhãn, tọa độ, token hay đường dẫn riêng lên AI, Git hay Drive chung.

## Bạn cần biết trước
- **Apply chỉ có khi Lead cấp quyền Apply cho đúng job và khoảng frame** (mục "Quyền Apply theo job" trong trang quyền). Không có quyền: extension chỉ hiện proposal tham khảo, bạn gán bằng công cụ CVAT như cũ.
- Apply ghi proposal thành **nhãn native chưa Save** (nguồn `auto`): chỉ nhóm đủ điểm, không ghi nhóm đã có nhãn, không ghi điểm lost, visibility **kế thừa từ anchor và chưa được xác minh**: trước khi hoàn thành bạn phải kiểm tra và chỉnh Visible/Occluded từng điểm theo VF50-BP1. Không phải gold/QC. Extension **không bao giờ Save**; bỏ bằng Undo (mỗi frame một bước) hoặc không Save.
- Proposal không phải nhãn. Chưa có số liệu chứng minh nó giúp nhanh hơn; đó là điều pilot đang kiểm.
- Đừng cài lại/đổi extension giữa lúc đang làm một lượt đo. Cập nhật theo [INSTALL_EXTENSION](INSTALL_EXTENSION.md) khi Lead yêu cầu.

## Chuẩn bị một lần
1. Extension đúng bản (xem `build-info.json`), Load unpacked, Chrome/Edge.
2. Lead đưa tệp quyền cho job của bạn (có `seedMode: "self"` và `readPixels: true`; mẫu ở [INSTALL_EXTENSION](INSTALL_EXTENSION.md#mẫu-tệp-quyền-self-mode-placeholder)). Icon VilaFive → Tệp cấp quyền → Cấp quyền → F5 CVAT. Quyền Apply (nếu được dùng) do Lead cấp trên máy, theo job; bỏ qua "Seed đã review".
3. Nếu panel đòi "bằng chứng review" thì job đang ở chế độ independent: báo Lead, đừng tự tìm gói reviewed.

## Quy trình chính
Seed → Track toàn đoạn → Apply nhiều frame → lướt kiểm tra → chỉnh điểm chưa đạt → Save.
1. Mở job. Ở frame seed, gán đủ 7 nhóm / 50 ID theo [VF50-BP1](VF50_GUIDELINE.md). **Save** bằng CVAT.
2. Bấm **V** mở panel, bấm **Bắt đầu tracking** (chính là xác nhận nhãn hiện tại làm anchor). Chờ thanh tiến độ xong.
3. Mở **Apply nhiều frame** → chọn phạm vi (toàn đoạn / từ frame hiện tại / khoảng frame) → xem số frame, nhóm, landmark, nhóm lost/đã có native → **Apply hàng loạt** → xác nhận một lần. Có thể **Dừng Apply**; báo cáo ghi đúng phần đã ghi, Apply lại bỏ qua nhóm đã có (không trùng).
4. Lướt từng frame, kéo điểm lệch, gán nhóm lost bằng CVAT. Sửa khi rà soát **không** bắt reseed và không đụng frame khác.
5. **Save** bằng CVAT.

Làm từng frame cũng được: tick nhóm trong danh sách 7 nhóm → **Apply nhóm đã chọn**, hoặc **Apply cả frame**; nhóm còn lại gán bằng CVAT.

## Khi proposal lệch nhiều: Xác nhận frame & tiếp tục
- Sửa một frame k (sau anchor) làm proposal **sau** k thành "cũ" (vẫn hiện nét đứt để tham khảo, không Apply được). Proposal của k và các frame trước giữ nguyên; tiến độ không mất.
- Muốn tính lại từ k: hoàn thiện đủ 7 nhóm ở k (Apply hoặc CVAT), bấm **Xác nhận frame & tiếp tục**. Tracking chạy tiếp từ k; không cần quay về frame đầu.
- Visible/Occluded/Outside do bạn quyết. Outside là ngoài ảnh **hoặc không đủ căn cứ ước lượng**; bị che nhưng đủ căn cứ là Occluded; áp quy tắc theo cụm (kính râm: Outside cả hai mắt). Quy tắc dùng proposal trong lượt đo do Lead chốt ở [PILOT_PROTOCOL](../benchmark/evaluation/PILOT_PROTOCOL.md).

## Khi có sự cố
Panel báo lỗi, "Cần seed mới", CVAT mất kết nối: dừng, chụp panel V, báo Lead, giữ nguyên thư mục làm việc. Không chạy lại lệnh tạo task. Sau khi reload tab, seed trong RAM mất: đứng tại frame đã gán đủ 50 điểm và bấm Bắt đầu lại.

## Thông báo thường gặp
| Panel | Nghĩa |
|---|---|
| Chưa có seed | Frame này chưa đủ 50 điểm; gán rồi bấm Bắt đầu. |
| Sẵn sàng / Đã tạo đề xuất | Proposal từ anchor đã sẵn sàng; nhóm "Sẵn sàng" Apply được (nếu có quyền). |
| Thiếu điểm | Nhóm có ID lost/Outside ở anchor: gán bằng CVAT. |
| Native / Đã Apply | Nhóm đã có nhãn (bạn gán hoặc VilaFive Apply chưa sửa); không bị ghi đè. |
| Cũ | Proposal tính trước khi bạn sửa frame trước đó; xem banner để biết frame nào, Xác nhận frame đó để tính lại. |
| Job này chưa được Lead cấp quyền Apply | Bình thường nếu Lead chưa cấp; gán bằng CVAT. |
| Frame n nằm ngoài phạm vi quyền Apply | Quyền chỉ phủ khoảng frame Lead cấp. |
