# Adapter local (mốc lịch sử)

Chỉ CVAT 2.83.0; đọc điểm mở rộng công khai `cvatUI.registerComponent` và callback `globalStateDidUpdate`. Không dùng hook Redux/React riêng, sửa nhãn, tự lưu hoặc gọi mạng ngoài cùng origin `/api/server/about`.

- `vf50.ts`: kiểm tra đủ bảy tên, 50 ID ngữ nghĩa, ID nhãn/nút lúc chạy và cạnh.
- `live.ts`: quyền job/tài xế tường minh, ánh xạ frame, snapshot bất biến và vô hiệu hóa revision.
- `cvat-plugin.ts`: vòng đời, nhận job trống và cập nhật nhãn CVAT chưa lưu.
- `getMetadata()` giữ danh tính skeleton/element gốc, frame gốc và taxonomy.
- `getState()` triển khai hợp đồng chỉ đọc; điểm native ở trạng thái `review`, không tự coi là seed/gold đã duyệt. Nhãn thiếu vẫn thiếu, nhóm tài xế mơ hồ thì từ chối.

Build bằng `npm run build`. Chạy test chỉ trong worktree này (Node mặc định có thể dò cả worktree lân cận bị ignore):
```powershell
$Vf43Tests = @(rg --files extension/tests packages/qc-core/tests -g '*.test.mjs')
node --test @Vf43Tests
node research/lead-adapter/build_local.mjs
```
`build_local.mjs` đọc bản chuẩn bị local bị ignore và tạo `.local/vf043-extension`, gói kiểm chứng MV3 chỉ localhost. Load unpacked thư mục đó trên Chrome/Edge, mở job CVAT local được phép. Không chèn điều khiển UI. Điểm truy cập runtime: `window.vilaFiveVF043.adapter`. Manifest/UI/hợp đồng chung không đổi ở mốc adapter ban đầu.

`prepare_local.py --approved-local-dmd` cần quyền dữ liệu local rõ ràng và `.local/vf043/accounts.json` bị ignore. Tạo task chuỗi đầy đủ và task gold bốn ảnh tách biệt, kiểm thứ tự frame upload và tài khoản tracker nhận 403/404 với gold. Không tạo nhãn thật. Dùng chủ sở hữu tracker/gold không phải admin tách riêng; admin không phải ranh giới cô lập gold.

Kiểm tra trình duyệt tường minh (Playwright/Chromium đã cài, không cài thêm):
```text
node research/lead-adapter/verify_local.mjs <playwright-index.mjs> <chromium.exe>
```
Test chỉ ghi fixture trong task tổng hợp được đặt tên. Kiểm MV3 thật, đủ 50 ID, visibility, kéo native trước Save, Undo, điều hướng, job chuỗi trống được cấp quyền và server từ chối gold. Nhãn thật vẫn trống. Bằng chứng local, tài khoản, ảnh, job ID và mapping frame ở ngoài Git.

Giới hạn tại mốc adapter ban đầu: chưa pixel capture, viewport transform, tracking, apply hay ghép UI. Đọc metadata/frame trên phiên bản đã kiểm, từ chối origin/job/version không hỗ trợ, nhãn bị lọc, thiếu mapping hoặc không rõ tài xế. Sau dispose, callback công khai bất hoạt (phiên bản này không có API hủy đăng ký plugin). Refresh trang sau reload extension. Trạng thái tích hợp mới hơn xem docs/INTEGRATION.md.

Nguồn giao diện đã kiểm trong CVAT v2.83.0 cài local: `cvat-ui/src/components/plugins-entrypoint.tsx`, `cvat-ui/src/cvat-store.ts`, `cvat-core/src/labels.ts`, `object-state.ts`, `frames.ts`. Không sao chép code bên thứ ba.
