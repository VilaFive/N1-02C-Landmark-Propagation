# VilaFive — N1-02C

Extension Chrome/Edge hỗ trợ lan truyền 50 landmark khuôn mặt giữa các frame video trong CVAT. Người gán đặt seed, tool đề xuất điểm ở các frame sau, người gán kiểm tra và sửa. Mục tiêu là giảm thời gian và công sửa mà vẫn đạt chuẩn VF50-BP1.

## MVP
Một người gán, một job CVAT local được phép: **seed native của chính người gán → Bắt đầu tracking → proposal → Apply nhóm/frame/batch có quyền → người gán kiểm/sửa nhãn native và Save bằng CVAT → reseed khi cần.** Bấm Bắt đầu là xác nhận seed (self mode, bật theo từng job trong tệp quyền); không cần reviewer thứ hai. Independent review chỉ dành cho gold, seed benchmark và evaluation.

Hiện trạng 11/12: extension 0.10.2 hỗ trợ native Apply trên CVAT local được cấp quyền, kể cả DMD được phép; chỉ ghi nhóm hoàn chỉnh, không ghi đè native, không tự Save. R02 đã chấm 60 gold theo báo cáo, chờ nghiệm thu độc lập. Pilot chưa đo; không hứa speedup. M3/M4 chưa tích hợp. Demo Day 13/12/2026.

- [Checkpoint hiện hành](docs/CHECKPOINT_2026-12-11.md) · [Trạng thái](docs/CHAT_HANDOFF.md) · [Phân công](docs/PLAN.md) · [Nhận việc](docs/START_HERE.md)
- [Sản phẩm và MVP](docs/PRODUCT_SPEC.md) · [Hướng dẫn người gán](docs/ANNOTATOR_GUIDE.md) · [Thuật ngữ](docs/GLOSSARY.md) · [Đánh giá](docs/BENCHMARK.md) · [Dữ liệu](docs/DATA_HANDOFF.md)

## Cài và chạy
**Tải extension 0.10.2 (bản bàn giao Demo Day, link nội bộ cần quyền repo):** [ZIP cố định theo commit](https://github.com/VilaFive/N1-02C-Landmark-Propagation/archive/c69d6cb12a178b50e6ea8b346dec4252204b4c74.zip) · [Bắt đầu nhanh](docs/QUICK_START.vi.md). Cần CVAT local 2.83.0 tại localhost:8080 và tệp quyền do Lead cấp.

Người dùng Git: clone riêng branch `extension-build`, Load unpacked trên Chrome/Edge; cập nhật bằng git pull → Reload → refresh CVAT. [Hướng dẫn](docs/INSTALL_EXTENSION.md).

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
