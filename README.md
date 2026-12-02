# VilaFive — N1-02C

**Lan truyền landmark khuôn mặt qua các frame video** — AI in Action, VinUniversity.

Người gán nhãn đặt 50 điểm VF50 ở frame đầu (seed). Hệ thống đề xuất điểm ở các frame tiếp theo, người dùng kiểm tra và sửa ngay trên CVAT. Mục tiêu: giảm công sửa và thời gian mà vẫn đúng VF50-BP1. Không bắt buộc huấn luyện model.

## Thành viên
| Thành viên | Phụ trách | Role card |
|---|---|---|
| Phạm Hải (TV1, Lead) | Tích hợp CVAT/extension, điều phối | [lead](docs/roles/lead.md) |
| Phạm Văn Dương (TV2) | Dữ liệu và hình học landmark | [geometry](docs/roles/geometry.md) |
| Lê Trần Phi Hùng (TV3) | Dữ liệu và ca khó | [hardcases](docs/roles/hardcases.md) |
| Nguyễn Thanh Quang (TV4) | Thuật toán tracking | [tracking](docs/roles/tracking.md) |
| Nguyễn Nhật Hạ (TV5) | QC và đánh giá độc lập | [benchmark](docs/roles/benchmark.md) |

## Bắt đầu
- **Nhận việc (người và agent):** [START_HERE](docs/START_HERE.md) có một prompt chung duy nhất. Quy tắc bắt buộc: [AGENTS.md](AGENTS.md).
- **Ai làm gì, việc hiện hành:** [PLAN](docs/PLAN.md) (§6).
- **Trạng thái và checkpoint:** [CHAT_HANDOFF](docs/CHAT_HANDOFF.md).
- **Học phương pháp:** [ALGORITHM_THEORY](docs/ALGORITHM_THEORY.md) (công thức, nguồn, câu hỏi tự kiểm) và [METHODOLOGY](docs/METHODOLOGY.md) (thiết kế thí nghiệm M0–M4).

Bảng "chủ đề → tài liệu nguồn" nằm ở đầu [AGENTS.md](AGENTS.md).

## Phương pháp
Copy (M0) → LK tháp ảnh (M1) → kiểm tra thuận–ngược (M2) → cảnh báo hình học (M3) → xử lý thích nghi/khôi phục (M4). Đây là hướng thử nghiệm; mỗi bước chỉ được giữ khi có bằng chứng. MediaPipe là đối chứng tùy chọn.

## Cài đặt
**Người dùng extension:**
```powershell
git clone --single-branch --branch extension-build https://github.com/VilaFive/N1-02C-Landmark-Propagation.git VilaFive-Extension
```
Load unpacked thư mục clone một lần ở Chrome/Edge; sau đó mỗi lần cập nhật: Pull → Reload → refresh CVAT. Xem [hướng dẫn](docs/INSTALL_EXTENSION.md). Không cần Node/Python.

**Người phát triển:** Git, Node.js 22+, Python 3.11+ khi cần. Clone main riêng, chạy `./scripts/setup.ps1 -Role <role>` (lead/geometry/hardcases/tracking/benchmark); `npm run build` nếu phát triển extension. Người làm data/QC không bắt buộc cài môi trường code.

GitHub chỉ chứa code và tài liệu. Ảnh, nhãn, dữ liệu thật ở local/Drive riêng được phép ([DATA_HANDOFF](docs/DATA_HANDOFF.md)). Không push main; mở PR theo task và phạm vi trong PLAN.
