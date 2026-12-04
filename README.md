# VilaFive — N1-02C

Extension Chrome/Edge hỗ trợ lan truyền 50 landmark khuôn mặt giữa các frame video trong CVAT. Người gán đặt seed, tool đề xuất điểm ở các frame sau, người gán kiểm tra và sửa. Mục tiêu là giảm thời gian và công sửa mà vẫn đạt chuẩn VF50-BP1.

## MVP
Một job CVAT local được phép: seed đã duyệt → tracking qua các frame liên tiếp → xem và áp dụng đề xuất có xác nhận → sửa/lưu bằng CVAT. Kiểm chứng bằng NME, coverage, số điểm sửa và thời gian so với gán tay. Không cần model mới, server hay dashboard. M3/M4 bổ sung sau nếu có lợi.

- [Việc của từng người](docs/PLAN.md#6-nhận-việc-tiếp--0312-sau-audit-tích-hợp) · [Trạng thái](docs/CHAT_HANDOFF.md) · [Nhận việc](docs/START_HERE.md)
- [MVP và nghiệm thu](docs/PRODUCT_SPEC.md) · [Đánh giá](docs/BENCHMARK.md) · [Dữ liệu](docs/DATA_HANDOFF.md)

## Cài và chạy
Người dùng: clone riêng branch `extension-build`, Load unpacked trên Chrome/Edge; cập nhật bằng git pull → Reload → refresh CVAT. [Hướng dẫn](docs/INSTALL_EXTENSION.md).

Dev: Git, Node.js 22+, Python 3.11+ khi cần. `npm ci`, `npm run build`, `npm test`. [Quy tắc agent](AGENTS.md).

## Repo
| Thư mục | Nội dung |
|---|---|
| extension/ | UI, đọc CVAT, tích hợp |
| packages/qc-core/ | Thuật toán TypeScript và hợp đồng |
| research/ | Prototype, thí nghiệm tái lập |
| backend/, benchmark/ | Đánh giá offline, không phải server sản phẩm |
| docs/, scripts/ | Hướng dẫn và công cụ |

Dữ liệu thật chỉ local/Drive riêng được phép; không đưa vào Git.
