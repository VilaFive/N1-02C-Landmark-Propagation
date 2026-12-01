# VilaFive — N1-02C Landmark Propagation

VinUni AI in Action · Trung bình · Giảm thao tác tay. Đặt landmark ở frame đầu, optical flow hoặc model landmark đề xuất cho frame sau, người chỉ sửa điểm lệch. DMD video khoang xe. NME, số điểm phải sửa/frame, thời gian/chuỗi.

**Sản phẩm chính: extension Chrome/Edge MV3 tích hợp trực tiếp CVAT.** Không xây web annotation riêng, không chuyển job, không export/import để sử dụng tool, không backend/server bắt buộc. Tracking chạy trong browser. Python offline chỉ để nghiên cứu và benchmark trên dữ liệu được phép.
**Hiện trạng:** synthetic popup, contract frame/point, adapter mock, copy baseline, NME/net-change diagnostics. Chưa có CVAT adapter thật, optical flow, overlay, worker, apply hay pilot. Manifest chưa có host permissions. CVAT local/synthetic để dev, không phải bước chuyển job cho người dùng.

## Nguồn chung cho agent
[Đề bài & product spec](docs/PRODUCT_SPEC.md) · [VF-50 guideline](docs/VF50_GUIDELINE.md) · [Tracking research](docs/TRACKING_RESEARCH.md). Đọc trước khi sửa. Product là hỗ trợ gán nhãn, không phải QC dashboard; target 10× chỉ là ví dụ cần đo.

## Build Phase — tối thứ Năm 03/12/2026
[Việc cần làm ngay](docs/BUILD_PHASE.md) · [Link tải DMD và cách chuẩn bị dữ liệu](docs/DATA_PROTOCOL.md). Mục tiêu 10 clip ngắn, bắt đầu 1–2, 1 seed + 4 gold/clip, chạy thuật toán và extension song song. Không cần 200 video hay train model.

## Thành viên dùng tool (không cần code)
Hướng cập nhật Git Pull branch compiled đã được chốt nhưng VF-063 chưa triển khai; hiện fallback: tải artifact đã build từ [GitHub Actions — QC checks](https://github.com/VilaFive/N1-02C-Landmark-Propagation/actions/workflows/ci.yml), run main thành công. Giải nén/cài bằng script vào thư mục cố định, Load unpacked một lần; cập nhật ZIP rồi Reload và refresh CVAT. [Hướng dẫn đầy đủ](docs/INSTALL_EXTENSION.md). Chưa có live CVAT; bản hiện tại mock.

## Developer Windows
Git, Node 22+ và Python 3.11+ (Python cho scope checks và research). Node chỉ build extension.
```powershell
.\scripts\setup.ps1 -Role lead
```
Mở chrome://extensions hoặc edge://extensions → Developer mode → Load unpacked → chọn `dist`. Bấm icon extension, hiện chỉ thấy popup mock. Sau sửa code: `npm run build`, reload extension. Không cần bật server.
Roles: lead/core/geometry/hardcases/tracking/benchmark/all. tracking/benchmark/all thêm Python research venv. Người chỉ label/QC không cần Node/Python, dùng CVAT được phép. Không GPU/Docker/OpenCV/model mặc định.
Offline optional research: cd backend; python -m venv .venv; .\.venv\Scripts\python.exe -m pip install -r requirements.txt; .\.venv\Scripts\python.exe -m pytest -q. Folder backend chỉ là Python research/evaluation, không phải server. Xem BENCHMARK cho CLI, không dùng để chuyển job.

## Start
[Onboarding](docs/START_HERE.md) · [Plan](docs/PLAN.md) · [Design](docs/DESIGN.md) · [Contracts](docs/CONTRACTS.md) · [Benchmark](docs/BENCHMARK.md) · [Lead handoff](docs/CHAT_HANDOFF.md).
Một writer/task/worktree; Codex/Claude hai lane Lead trong PLAN. Không push main/auto-merge; không dữ liệu thật/credentials trong Git.
