# Cài và cập nhật VilaFive

Cần Git (hoặc GitHub Desktop), quyền vào repo private và Chrome/Edge cho phép Developer mode. Không cần Node.js, Python, ZIP, giải nén hay chạy script cho người chỉ dùng extension.

## Cài lần đầu
Phần phân phối đã merge và branch `extension-build` đã xuất thành công. Cài demo hiện tại bằng:
```powershell
git clone --single-branch --branch extension-build https://github.com/VilaFive/N1-02C-Landmark-Propagation.git VilaFive-Extension
```
Mở chrome://extensions hoặc edge://extensions → Developer mode → Load unpacked → chọn đúng thư mục VilaFive-Extension (manifest.json nằm ngay root). Giữ nguyên đường dẫn. Nếu đã load dist cũ, chuyển sang folder mới một lần. GitHub Desktop: clone repo vào folder riêng, chọn branch extension-build rồi Load unpacked folder đó.

## Mỗi lần cập nhật
Lưu công việc CVAT theo quy trình cho phép, dừng tracking. Mở terminal trong folder đã clone:
```powershell
git pull --ff-only
```
Hoặc bấm Pull origin trong GitHub Desktop khi đang ở extension-build. Vào trang extensions, bấm Reload trên VilaFive, refresh tab CVAT. Không Remove/Load lại, không build, không chạy script, không tải ZIP. Browser không tự reload unpacked extension từ Git; không tự reload trong lúc đang gán nhãn. Không sửa/commit trực tiếp branch generated. Nếu pull lỗi, giữ bản cũ và hỏi Lead; không reset dữ liệu. 
Main là source; extension-build do CI xuất bản sau khi toàn bộ main checks pass, chỉ runtime đã build + build-info.json (source SHA/run). PR chưa merge hoặc CI fail không cập nhật branch. Kiểm tra [branch](https://github.com/VilaFive/N1-02C-Landmark-Propagation/tree/extension-build) và [Actions](https://github.com/VilaFive/N1-02C-Landmark-Propagation/actions/workflows/ci.yml) trước lần clone đầu. Nếu publisher báo skip stale, phiên bản hiện có là bản đã publish gần nhất; Lead rerun main khi cần. Không force push; publisher serialize và kiểm tra source main trước push. Bản ZIP cũ còn trên Actions làm fallback khẩn cấp, không dùng hằng ngày. 
Tích hợp checkpoint 1 (sau review/merge và CI publish): icon V chạy trực tiếp trên CVAT local 2.83.0; tracking vẫn disabled vì chưa có thuật toán. Bản phân phối không chứa job ID hay mapping của máy Lead.

Cấp quyền một lần: bấm icon VilaFive trên thanh extension → chọn tệp quyền local do Lead chuẩn bị từ inventory được phép → Cấp quyền → refresh tab CVAT. Tệp chỉ có origin local, job/driver identity và mapping frame; không chứa credentials hay nhãn. Quyền lưu trong extension qua Git Pull/Reload, không cần build/script/server phụ mỗi lần cập nhật. Khi đổi quyền hoặc thu hồi, phiên đang mở dừng ngay; refresh tab để nạp quyền mới. Gold phải ở tài khoản/job riêng, ngoài allowlist. Không chia sẻ tệp local hay mở proxy ra mạng khi chưa được phép.

Chỉ localhost/127.0.0.1:8080 được hỗ trợ; không CVAT Online, không auto-apply/save. Developer làm source trong worktree khác; npm build chỉ dành cho dev/CI.

Pixel/session checkpoint: đọc pixel cần `readPixels: true` riêng từng job trong tệp quyền local; grant cũ chỉ đọc metadata/annotation, không tự mở rộng. Nạp lại tệp qua giao diện cấp quyền rồi refresh CVAT nếu Lead đã duyệt phạm vi. Không lưu ảnh/nhãn vào cấu hình quyền. Bản 0.9.0 chuẩn bị pixel pair/session; Start vẫn disabled khi chưa có tracker TV4 và cơ chế nhận seed được duyệt, không tự coi seed BP1 pending_review là đã duyệt.
# Chế độ seed

Mặc định mỗi job cần seed đã review độc lập (mục dưới). Workflow một annotator: Lead thêm `"seedMode": "self"` (kèm `"readPixels": true`) vào job trong tệp quyền; khi đó chỉ cần gán seed trên CVAT rồi bấm Bắt đầu, không cần gói reviewed. Seed self không phải bằng chứng review độc lập. Chi tiết: [INTEGRATION.md](INTEGRATION.md).

# Seed đã được review

Sau khi được Lead cấp quyền job/pixel và gói reviewed hợp lệ, mở trang quyền extension; chọn cùng lúc `manifest.reviewed.json` và `seed.normalized.reviewed.json`, bấm **Nạp seed đã duyệt**, rồi refresh CVAT. Không cần build hoặc server phụ. Tệp grant phải dùng cùng driver identity và mapping với gói BP1. Nhập gói không phải thao tác duyệt mới; chỉ dùng gói có quyết định reviewer độc lập đã được Lead xác minh. Sai hash/nội dung native thì Start bị khóa. Apply hiện chưa được cấp quyền; không tự lưu.
