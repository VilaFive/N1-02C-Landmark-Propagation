# Cài / cập nhật extension cho thành viên (ZIP fallback hiện tại)

Lead đã chốt hướng Git Pull trên branch compiled cố định, xem PRODUCT_SPEC § Distribution. VF-063 chưa triển khai; không hứa branch tồn tại. Hướng dẫn ZIP dưới đây vẫn là fallback chạy được sau PR20 CI.

Không cần clone, Git, Node.js, Python, server hay Chrome Web Store. Cần quyền truy cập repo private và Chrome/Edge cho phép Developer mode. Bản phát hành nội bộ hiện là dev/mock, chưa tracking thật và chưa truy cập CVAT.

## Tải bản build
Vào [GitHub Actions — QC checks](https://github.com/VilaFive/N1-02C-Landmark-Propagation/actions/workflows/ci.yml), chọn run branch main đã SUCCESS có artifact VilaFive-extension. Tải artifact ZIP (GitHub đăng nhập bằng tài khoản được cấp quyền). Không tải Source code ZIP hoặc artifact từ PR. Artifact tự tạo sau khi toàn bộ checks pass, giữ 30 ngày; nếu hết hạn nhờ Lead chạy workflow trên main. Bản build có build-info.json ghi commit/run; manifest version không nhất thiết tăng mỗi commit. Chỉ dùng ZIP đáng tin cậy của nhóm; metadata không phải chữ ký số.

## Lần đầu
Cách không chạy script: tạo thư mục cố định, ví dụ %LOCALAPPDATA%\VilaFive\Extension. Giải nén ZIP vào đó, manifest.json phải nằm ngay trong Extension, không lồng thêm thư mục. Chrome/Edge → chrome://extensions hoặc edge://extensions → Developer mode → Load unpacked → chọn Extension. Pin icon. 
Cách dùng script Windows (khuyên dùng cho cập nhật): tải [update_extension.ps1](https://github.com/VilaFive/N1-02C-Landmark-Propagation/blob/main/scripts/update_extension.ps1) từ repo, lưu ngoài thư mục extension. Kiểm tra nội dung script và chỉ dùng bản tin cậy. Mở PowerShell ở thư mục chứa script:
```powershell
.\update_extension.ps1 -ZipPath "$env:USERPROFILE\Downloads\VilaFive-extension.zip"
```
Đổi ZipPath theo tên thực tế. Script cài vào %LOCALAPPDATA%\VilaFive\Extension, kiểm tra manifest/build identity, stage bản mới rồi thay toàn bộ thư mục, giữ đường dẫn, phục hồi bản cũ nếu thay thế thất bại trước khi cài. Không cần quyền admin; nếu policy tổ chức chặn script, dùng giải nén thủ công, không bypass. Load unpacked một lần ở đúng thư mục.

## Cập nhật
Lưu job CVAT theo workflow được phép, dừng thao tác tracking; tải ZIP mới từ main thành công, chạy lại script với đường dẫn ZIP. Bấm Reload (mũi tên vòng tròn) trên card extension ở chrome://extensions/edge://extensions rồi refresh tab CVAT. Không Remove hay Load unpacked lại; giữ nguyên đường dẫn. Nếu làm thủ công: giải nén vào thư mục tạm, kiểm tra manifest, sao lưu bản cũ, thay toàn bộ nội dung thư mục cố định để tránh file cũ sót lại, không đổi đường dẫn. Không ghi đè thư mục code dev. Chrome không tự cập nhật unpacked extension từ GitHub; bước reload vẫn cần. Không cập nhật giữa lúc đang thao tác; session in-memory có thể mất. Nếu extension đã load ở dist khác, chuyển sang folder cố định một lần; sau đó chỉ update/reload.
Lead/member 4 dev dùng npm run build và reload dist riêng; không dùng thư mục phát hành cho code đang sửa.
