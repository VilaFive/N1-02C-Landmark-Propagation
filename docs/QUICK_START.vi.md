# Bắt đầu nhanh — extension VilaFive 0.10.2

Dành cho thành viên lần đầu cài VilaFive. Cài mất khoảng 10 phút; chi tiết đầy đủ ở [INSTALL_EXTENSION](INSTALL_EXTENSION.md) và [ANNOTATOR_GUIDE](ANNOTATOR_GUIDE.md).

## 0. Cần có trước
- Tài khoản GitHub có quyền đọc repo private này (link tải chỉ mở được khi đã đăng nhập).
- Chrome hoặc Edge, cho phép Developer mode.
- CVAT **2.83.0** chạy tại `http://localhost:8080` hoặc `http://127.0.0.1:8080`. Kiểm phiên bản bằng `http://localhost:8080/api/server/about`. Phiên bản hoặc địa chỉ khác thì extension tự tắt; không có cách bỏ qua.
- Từ Lead: **tệp quyền đọc** cho đúng job của bạn và, nếu được dùng Apply, **quyền Apply theo job**. Không dùng tệp quyền của người khác.

## 1. Tải đúng package
Bản bàn giao Demo Day là **0.10.2**, do CI build từ main `7b9f14f` (run `48859194267`, 5/5 job đạt). Runtime trùng package đã nghiệm thu H2 (PR #76).

Link dưới đây là **link nội bộ**, chỉ mở được bằng tài khoản GitHub có quyền repo private. Giám khảo/BTC dùng link tải công khai trên Product Hub khi Lead công bố.

- **Tải ZIP, không cần Git:** [VilaFive 0.10.2 — extension-build `c69d6cb`](https://github.com/VilaFive/N1-02C-Landmark-Propagation/archive/c69d6cb12a178b50e6ea8b346dec4252204b4c74.zip). Link cố định theo commit, không đổi khi main có bản mới.
- **Dùng Git, cập nhật bằng pull:** làm theo [INSTALL_EXTENSION](INSTALL_EXTENSION.md#cài-lần-đầu). Branch `extension-build` luôn là bản mới nhất từ main; tại 12/12/2026 đó là 0.10.2.

Kiểm sau khi tải: `manifest.json` có `"version": "0.10.2"`; `build-info.json` có `"commit": "7b9f14fc5b851b52510f22b6f4507957d02a941e"`.

Không dùng: ZIP cũ trên Actions, bản tự build bằng npm, bản demo 0.9.0, hoặc ZIP nhận qua chat/Drive mà không kiểm hai dòng trên.

## 2. Giải nén và Load unpacked
1. Giải nén ZIP vào một thư mục cố định, ví dụ `C:\VilaFive\extension-0.10.2`. Bên trong có thư mục `VilaFive-N1-02C-Landmark-Propagation-c69d6cb…`; đó là thư mục chứa `manifest.json`.
2. Mở `chrome://extensions` hoặc `edge://extensions` → bật **Developer mode** → **Load unpacked** → chọn **thư mục chứa `manifest.json`** (không chọn thư mục cha, không chọn `extension/`).
3. Ghim icon VilaFive lên thanh công cụ trình duyệt (biểu tượng mảnh ghép → ghim).
4. Không xóa hoặc di chuyển thư mục sau khi Load; trình duyệt đọc trực tiếp từ đó.

## 3. Cấp quyền
VilaFive có **hai lối vào**, đừng nhầm:

| Ở đâu | Dùng để |
|---|---|
| Icon VilaFive trên **thanh công cụ trình duyệt** | Trang quyền: nạp tệp quyền đọc, quyền Apply, thu hồi |
| Icon **V** nhỏ nổi trên **trang CVAT** (kéo thả được) | Panel làm việc: tracking, proposal, Apply |

- **Quyền đọc (bắt buộc):** icon trên thanh công cụ → **Tệp cấp quyền** → chọn tệp Lead gửi → **Cấp quyền** → F5 tab CVAT. Tệp phải có `"readPixels": true` và `"seedMode": "self"` cho job của bạn.
- **Quyền Apply (tùy job):** Lead cấp trực tiếp trên máy bạn, hoặc gửi tệp để bạn **Nạp tệp** trong mục **Quyền Apply theo job**; đối chiếu mã SHA-256 với Lead → F5. Không có quyền Apply thì vẫn xem proposal và gán bằng CVAT như thường.
- Gold, QC, Manual và R02 **không bao giờ** nhận Apply, kể cả khi có quyền.

## 4. Sử dụng: sáu bước
1. **Seed:** mở job, ở frame đầu gán đủ 7 nhóm / 50 ID theo [VF50-BP1](VF50_GUIDELINE.md) → **Save** bằng CVAT.
2. **Tracking:** bấm **V** → **Bắt đầu tracking**. Bấm nút này là xác nhận seed. Chờ thanh tiến độ xong.
3. **Apply:**
   - Từng frame: tick nhóm → **Apply nhóm đã chọn**, hoặc **Apply cả frame**.
   - Nhiều frame: **Apply nhiều frame** → chọn phạm vi → **Apply hàng loạt** → xác nhận. Có thể **Dừng Apply**; Apply lại không tạo trùng.
4. **Rà soát:** kéo điểm lệch; gán bằng CVAT các nhóm báo **Thiếu điểm**; **kiểm Visible/Occluded từng điểm**, vì visibility được kế thừa từ seed và chưa được xác minh.
5. **Save** bằng CVAT. Extension không bao giờ tự Save; muốn bỏ thì Undo hoặc không Save.
6. **Reseed khi proposal lệch nhiều:** tại frame k, hoàn thiện đủ 7 nhóm → **Xác nhận frame & tiếp tục**. Sau khi F5 tab, seed trong bộ nhớ mất: đứng ở frame đã đủ 50 điểm và bấm **Bắt đầu tracking** lại.

## 5. Lỗi thường gặp
| Hiện tượng | Nguyên nhân thường gặp | Xử lý |
|---|---|---|
| Load unpacked báo *Manifest file is missing* | Chọn sai thư mục | Chọn thư mục chứa `manifest.json` |
| Không thấy nút V trên CVAT | Sai địa chỉ, CVAT không phải 2.83.0, chưa F5 | Dùng `localhost:8080`, kiểm `/api/server/about`, F5 |
| Panel đòi "bằng chứng review" | Job chưa có `seedMode: "self"` | Báo Lead sửa tệp quyền; không tự tìm gói reviewed |
| Bắt đầu tracking bị khóa | Chưa đủ 50 điểm, hoặc `originalFrames` không phủ đủ frame | Gán đủ seed; nếu vẫn khóa, báo Lead |
| "Job này chưa được Lead cấp quyền Apply" / "Frame n nằm ngoài phạm vi" | Chưa có quyền hoặc ngoài khoảng frame | Bình thường; gán bằng CVAT hoặc xin Lead cấp |
| "Tài khoản không đủ quyền" | Tài khoản CVAT không phải chủ task, người được giao hoặc admin | Đăng nhập đúng tài khoản |
| "Task/job này có tên thuộc nhánh Manual/gold/QC/R02" | Tên task chứa từ bị chặn | Cố ý chặn; Lead đổi tên task thử rồi cấp lại |
| Proposal hiện "Cũ" | Bạn đã sửa một frame trước đó | Xác nhận frame đó để tính lại |
| Mất proposal sau F5 | Proposal chỉ nằm trong bộ nhớ | Bắt đầu tracking lại từ frame đủ 50 điểm |

Lỗi khác: dừng, chụp panel V, báo Lead; không Save nếu nghi ngờ nhãn sai, không reset CVAT.

## 6. Thử khi chưa có job được giao
- Không dùng gold, R02, job private hoặc tệp quyền của người khác.
- Dùng CVAT 2.83.0 riêng (không nâng hoặc reset CVAT đang chứa gold). Cài theo hướng dẫn chính thức của CVAT với tag `v2.83.0`: `git clone --depth 1 --branch v2.83.0 https://github.com/cvat-ai/cvat`, rồi `docker compose up -d`, rồi tạo tài khoản bằng `docker exec -it cvat_server bash -ic 'python3 ~/manage.py createsuperuser'`.
- Tạo task từ các frame **liên tiếp** của video synthetic hoặc video bạn có quyền sử dụng; nhãn lấy từ [`scripts/vf50_bp1_labels.json`](../scripts/vf50_bp1_labels.json) (Raw labels). Tên task không chứa `manual`, `gold`, `qc` hoặc `r02`.
- Gửi Lead Job ID, Task ID và số frame. Lead tạo tệp quyền đọc (frame liền nhau: `originalFrames` là `0→0, 1→1, …`) và quyền Apply mục đích **Test/demo** cho đúng job đó.

## 7. Cập nhật
Không cập nhật hoặc đổi bản giữa một lượt đo hay khi đang demo. Khi Lead yêu cầu: Git → `git pull --ff-only` → Reload trên trang extensions → F5 CVAT; ZIP → tải link mới Lead gửi, Load unpacked thư mục mới, gỡ bản cũ.
