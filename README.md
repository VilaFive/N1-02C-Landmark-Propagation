# VilaFive — N1-02C

**Propagate landmark qua frame video** — AI in Action, VinUniversity.

Nhóm làm extension hỗ trợ gán nhãn khuôn mặt trên CVAT. Người gán nhãn đặt 50 điểm ở frame đầu, tool đề xuất landmark ở các frame sau, người dùng kiểm tra và sửa những điểm lệch. Mục tiêu là giảm thời gian gán nhãn mà vẫn đúng guideline VF-50.

## Tiến độ

- Đã chốt đề tài và guideline.
- Đã có dữ liệu DMD Gaze và chọn hai chuỗi đầu để thử nghiệm.
- Adapter đọc CVAT local 2.83.0 và UI tối giản đã merge, chưa ghép vào cùng runtime.
- Branch `extension-build` đã chạy CI; VF-048 đang chờ tích hợp, thuật toán chưa có.
- Chưa có kết quả NME, số điểm sửa hay thời gian thực nghiệm.

## Cài extension

```powershell
git clone --single-branch --branch extension-build https://github.com/VilaFive/N1-02C-Landmark-Propagation.git VilaFive-Extension
```

Load unpacked thư mục VilaFive-Extension một lần trong Chrome/Edge. Sau đó chỉ Pull → Reload → refresh CVAT. Bản hiện tại là demo, chưa tracking thật. [Hướng dẫn](docs/INSTALL_EXTENSION.md).

## Cài bản dev

Cần Git, Node.js 22+ và Python 3.11+.

```powershell
.\scripts\setup.ps1 -Role lead
npm run build
```

Mở `chrome://extensions` (hoặc `edge://extensions`), bật Developer mode, Load unpacked thư mục `dist`. Hiện mới có popup mô phỏng; chưa chạy trực tiếp trên job CVAT. Sau khi build lại chỉ cần Reload extension.

Người chỉ dùng tool không cần Node/Python.

## Phân công

| Phần việc | Nội dung |
|---|---|
| Lead | Extension và tích hợp CVAT |
| Geometry | Guideline, ground truth |
| Hard cases | Chọn dữ liệu và phân tích ca khó |
| Tracking | Optical Flow, model landmark |
| Benchmark | Kiểm tra chéo và đo hiệu quả |

## Tài liệu

- [Việc cần làm ngay — Build Phase 03/12](docs/BUILD_PHASE.md)
- [Đề bài và yêu cầu tool](docs/PRODUCT_SPEC.md) · [UI](docs/UI_SPEC.md)
- [Guideline VF-50](docs/VF50_GUIDELINE.md) · [Dữ liệu DMD](docs/DATA_PROTOCOL.md) · [Bàn giao qua Drive](docs/DATA_HANDOFF.md)
- [Phân công](docs/PLAN.md) · [Bắt đầu làm việc](docs/START_HERE.md)
- [Thuật toán](docs/TRACKING_RESEARCH.md) · [Benchmark](docs/BENCHMARK.md)

GitHub chỉ chứa code/tài liệu kỹ thuật. Dữ liệu và nhãn để local trong `data/`, trao đổi qua Drive riêng khi được phép; không đưa lên Git. Mỗi người làm đúng phần được giao, tạo PR để nhóm review.
