# VilaFive — N1-02C Landmark Propagation

Extension Chrome/Edge hỗ trợ lan truyền 50 landmark khuôn mặt giữa các frame video trong CVAT. Người gán đặt seed, tool đề xuất điểm ở các frame sau, người gán kiểm tra và sửa. Mục tiêu là giảm thời gian và công sửa mà vẫn đạt chuẩn VF50-BP1.

## MVP
Một người gán, một job CVAT local được phép: **seed native của chính người gán → Bắt đầu tracking → proposal → Apply nhóm/frame/batch có quyền → người gán kiểm/sửa nhãn native và Save bằng CVAT → reseed khi cần.** Bấm Bắt đầu là xác nhận seed (self mode, bật theo từng job trong tệp quyền); không cần reviewer thứ hai. Independent review chỉ dành cho gold, seed benchmark và evaluation.

Hiện trạng 12/12: extension 0.10.2 hỗ trợ native Apply trên CVAT local được cấp quyền, kể cả DMD được phép; chỉ ghi nhóm hoàn chỉnh, không ghi đè native, không tự Save. R02 đã chấm 60 gold, chờ nghiệm thu độc lập. Pilot chưa đo; không hứa speedup. M3/M4 chưa tích hợp. Theo thông báo Lead nhận từ BTC, hạn nộp 23:00 ngày 13/12/2026 và Demo Day online 14–16/12/2026.

## Bài toán và giải pháp

Gán 50 landmark xuyên suốt video có thể đòi hỏi nhiều thao tác lặp khi người lái chuyển động hoặc bị che. VilaFive dùng seed do annotator xác nhận, tracker M0/M1/M2 và proposal để hỗ trợ review; nhãn cuối vẫn do người gán kiểm, chỉnh và Save trong CVAT. Tính năng gồm tracking, lost/stale, lineage, Apply nhóm/frame/hàng loạt có quyền, Stop/retry và reseed. Visibility cần review; không khẳng định tiết kiệm thời gian trước khi pilot được đo.

## Kiến trúc và bằng chứng

[Sơ đồ kiến trúc](docs/ARCHITECTURE.md) · [Đặc tả và thiết kế](docs/SPECIFICATION_AND_DESIGN.md) · [Kiểm thử và evidence](docs/TESTING.md) · [Đối chiếu yêu cầu BTC](docs/BTC_REPOSITORY_COMPLIANCE.vi.md).

R02 đã chấm 60 gold, chờ Hạ nghiệm thu độc lập. Dev S01/S02 và locked S03 báo riêng; S03 NME N/A do normalizer không hợp lệ, S04/S05 không có gold. Không suy accuracy từ NME hay kết luận M2 vượt M1. Bảng số liệu và mẫu số: [báo cáo R02](research/tracking/VF046_R02_REAL_DATA_REPORT.md). Geometry/IoU là synthetic research, VF50-STGR mới ở mức thiết kế.

**MVP/interactive demo:** Product Hub đang chuẩn bị trong [PR #81](https://github.com/VilaFive/N1-02C-Landmark-Propagation/pull/81); link public chỉ thêm sau publication được duyệt và kiểm truy cập không đăng nhập. Hub sandbox synthetic không phải CVAT cloud hoặc benchmark DMD. Video tối đa 3 phút theo yêu cầu Lead nhận từ BTC; link video/slide sẽ cập nhật sau khi hoàn thành.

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
