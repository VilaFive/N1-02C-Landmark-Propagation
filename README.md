# VilaFive — N1-02C

**Lan truyền landmark khuôn mặt qua các frame video** — AI in Action, VinUniversity.

Người gán nhãn đặt 50 điểm ở frame đầu (seed), extension đề xuất điểm ở các frame tiếp theo, người dùng kiểm tra và sửa trên CVAT. Mục tiêu giảm công sửa và thời gian mà vẫn đúng VF50. Không bắt buộc huấn luyện model.

## Thành viên và việc đầu tiên
| Thành viên | Phụ trách | Việc đầu tiên |
|---|---|---|
| Phạm Hải (TV1, Lead) | Tích hợp CVAT | 2 seed, pixel capture và tích hợp |
| Phạm Văn Dương (TV2) | Dữ liệu và hình học | 4 ảnh gold + nghiên cứu kiểm tra hình học |
| Lê Trần Phi Hùng (TV3) | Dữ liệu và ca khó | 4 ảnh gold + quản lý clip, nghiên cứu chất lượng ảnh |
| Nguyễn Thanh Quang (TV4) | Thuật toán tracking | Copy, Lucas–Kanade, kiểm tra thuận–ngược |
| Nguyễn Nhật Hạ (TV5) | QC và đánh giá | Kiểm tra nhãn theo batch nhỏ, NME/coverage |

**Bắt đầu tại [PLAN.md](docs/PLAN.md)** — phân công, task và sản phẩm bàn giao. Agent đọc [AGENTS.md](AGENTS.md), [START_HERE.md](docs/START_HERE.md), sau đó role card tương ứng. Bốn ảnh/người chỉ là batch đầu, không phải toàn bộ công việc.

## Phương pháp
Copy (M0) → LK tháp ảnh (M1) → kiểm tra thuận–ngược (M2) → kiểm tra hình học (M3) → xử lý thích nghi/khôi phục (M4). Đây là hướng thử nghiệm, chưa có kết quả chứng minh cải tiến. MediaPipe là đối chứng tùy chọn.
- [Phương pháp và thiết kế thí nghiệm](docs/METHODOLOGY.md) · [Lý thuyết, công thức, nguồn và slide](docs/ALGORITHM_THEORY.md).
- [Quy tắc VF50](docs/VF50_GUIDELINE.md) · [Dữ liệu và bàn giao Drive](docs/DATA_HANDOFF.md) · [Đánh giá](docs/BENCHMARK.md).
- [Mốc 03/12](docs/BUILD_PHASE.md) · [Yêu cầu sản phẩm](docs/PRODUCT_SPEC.md) · [Tích hợp](docs/INTEGRATION.md).

## Tiến độ
PR30 đã ghép nút V và adapter CVAT local có cấp quyền; chưa có pipeline lấy pixel ảnh gốc, tracking và áp dụng kết quả hoàn chỉnh. Hai chuỗi S01/S02 dùng thử nghiệm dev, không phải tập kiểm thử độc lập. Chưa có NME, số điểm sửa và thời gian đo thực tế được xác nhận. PR32/33 đã bổ sung kế hoạch và lý thuyết.

## Cài đặt
Người dùng extension:
```powershell
git clone --single-branch --branch extension-build https://github.com/VilaFive/N1-02C-Landmark-Propagation.git VilaFive-Extension
```
Load unpacked thư mục clone một lần ở Chrome/Edge; sau đó Pull → Reload → refresh CVAT. [Hướng dẫn](docs/INSTALL_EXTENSION.md). Không cần Node/Python cho người dùng. Bản hiện tại chưa tracking thật.

Người phát triển: Git, Node.js 22+, Python 3.11+ khi cần; clone main riêng, chạy `./scripts/setup.ps1 -Role <role>` (lead/geometry/hardcases/tracking/benchmark), `npm run build` nếu phát triển extension, Load unpacked dist. Người làm data/QC không bắt buộc cài môi trường code.

GitHub chỉ chứa code/tài liệu; ảnh, nhãn, dữ liệu thật ở local/Drive riêng được phép. Không push main; tạo PR theo task và phạm vi trong PLAN.
