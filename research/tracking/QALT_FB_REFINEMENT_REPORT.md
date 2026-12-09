# Tinh chỉnh xuôi–ngược có giới hạn — kết quả phát triển

**Trạng thái:** `DEV_GATE_FAIL`; `SYNTHETIC_TEST_NOT_RUN`; không chọn ứng viên nào.

## Thí nghiệm đã đóng băng

Quy trình thử nghiệm: `QALT_FB_REFINEMENT_PROTOCOL.json`, SHA-256 `9169264f4d033c6b1eda7a94367b0f3673c664d6a531efe5e6a0f14b5304efd7`.

Mã nguồn: `c4c874a3f94aeb081ab8cf9f40b4f321fc9c35ad`; Node `v22.17.1`; hai seed phát triển tổng hợp mới là `47201` và `47207`; tám nhóm bộ ca thử một bước; cấu hình M2 và byte đầu vào giống hệt nhau. Ứng viên cho phép tối đa một lần thử hiệu chỉnh có giới hạn sau lỗi `forward-backward-inconsistent`; mọi kiểm tra LK, độ mơ hồ, biên, định danh và FB hiện có vẫn được bật. Không dùng DMD, gold hay seed kiểm thử dành riêng.

| Phương pháp | SHA-256 cấu hình |
|---|---|
| M2 nền | `d43ddc96f373216d4b799b3970ff85ced1751c6900c919aeb9f5b471c62327f6` |
| Thử lại hiệu chỉnh FB có giới hạn một lần | `3e29362607c50a606f35bfeff10fac703dd8b79ab051b537d988f9dce440b17c` |

Đầu ra thô theo từng điểm: `qalt-fb-refinement-dev-results-20261209.json`, SHA-256 `80d949a27861e3034f910cc0566a28e373a14eca84a7318d9194be54ef13150a`.

## Kết quả

Phương pháp nền tạo ra **0** điểm `forward-backward-inconsistent` trong 800 vị trí chẩn đoán điểm đang hoạt động. Vì vậy ứng viên không thử lại lần nào, không chấp nhận lần thử lại nào và không cứu được điểm nào. Độ bao phủ, PCK, sai số trên tập hỗ trợ chung và trạng thái điểm đặc trưng khớp chính xác với phương pháp nền trong mọi bộ ca thử. Đường đi không thử lại đạt tương đương chính xác; không phát sinh lỗi lớn hay cứu nhầm điểm; tỷ lệ p50/p95 thời gian chạy đo được nằm trong giới hạn 1.25.

Tiêu chí đã khóa yêu cầu PCK cải thiện ít nhất 2 điểm phần trăm trong từng nhóm mục tiêu (dịch chuyển lớn, đảo chiều và xoay). Vì không ca nào kích hoạt chính sách, cả ba tiêu chí đều trượt trên cả hai seed. Các seed kiểm thử `47213` và `47219` vẫn chưa mở. Không tinh chỉnh hoặc chạy lại trên các seed đã dùng.

Kết quả này cho thấy các ca một bước đã khóa không kích hoạt nguyên nhân lỗi mà chính sách này hướng tới. Kết quả không xác lập hiệu quả hay sự kém hiệu quả trên chuỗi nhiều khung hình, video khuôn mặt hoặc dữ liệu DMD. Phần triển khai vẫn là mã nghiên cứu bật tùy chọn; giá trị mặc định M1/M2 không đổi.

## Tái lập

```powershell
npm run build
node --test research/tracking/conditional-photometric-v2.test.mjs
node research/tracking/run-fb-refinement-v1.mjs <private-output-directory> dev
```

Bộ chạy ghi chẩn đoán theo từng điểm và checksum vào thư mục đầu ra riêng. Cố ý không chạy tập kiểm thử vì tiêu chí phát triển đã thất bại.
