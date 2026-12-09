# VilaFive — N1-02C

Extension Chrome/Edge hỗ trợ lan truyền 50 landmark khuôn mặt giữa các frame video trong CVAT. Người gán đặt seed, tool đề xuất điểm ở các frame sau, người gán kiểm tra và sửa. Mục tiêu là giảm thời gian và công sửa mà vẫn đạt chuẩn VF50-BP1.

## MVP
Một người gán, một job CVAT local được phép: **seed native của chính người gán → Bắt đầu tracking → proposal → người gán tạo/sửa nhãn native và Save bằng CVAT → reseed khi cần.** Bấm Bắt đầu là xác nhận seed (self mode, bật theo từng job trong tệp quyền); không cần reviewer thứ hai. Independent review chỉ dành cho gold, seed benchmark và evaluation.

Hiện trạng trung thực: trên dữ liệu DMD extension **chỉ đọc** — proposal là overlay tham khảo, không phải nhãn; người gán vẫn tạo mọi nhãn native. Apply (chuyển proposal thành native) chỉ chạy trên fixture synthetic. Chưa có số đo giảm thao tác hay thời gian; không hứa speedup. Kiểm chứng bằng NME/coverage trên gold độc lập và pilot gán tay vs hỗ trợ (đang chuẩn bị). Không cần model mới, server hay dashboard. M3/M4 bổ sung sau nếu có lợi.

- [Checkpoint hiện hành](docs/CHECKPOINT_2026-12-09.md) · [Trạng thái](docs/CHAT_HANDOFF.md) · [Phân công](docs/PLAN.md) · [Nhận việc](docs/START_HERE.md)
- [Sản phẩm và MVP](docs/PRODUCT_SPEC.md) · [Hướng dẫn người gán](docs/ANNOTATOR_GUIDE.md) · [Thuật ngữ](docs/GLOSSARY.md) · [Đánh giá](docs/BENCHMARK.md) · [Dữ liệu](docs/DATA_HANDOFF.md)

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
