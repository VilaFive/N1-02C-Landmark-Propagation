# Roadmap và phân công đề xuất

Không gán tên khi nhóm chưa thống nhất; 5 vai trò:
| Vai trò | Deliverable | Tiêu chí bàn giao |
|---|---|---|
| 1 — Lead/backend | API, storage, tích hợp | Chạy local, schema và integration test |
| 2 — AI | SAM và SAM2 adapter | Mask thật từ point/box, model setup, device/error handling |
| 3 — Mask/data | Mask editor logic, BDD100K và CVAT | Fixture, tọa độ, round-trip |
| 4 — Frontend | Konva editor, UX, manual/assisted | Prompt, preview, chỉnh và accept, undo |
| 5 — Benchmark/QC | Gold, event log, metrics, report | Protocol, raw log, test/đánh giá |

Tất cả tham gia pilot, review và báo cáo đóng góp.

## Milestones
- [x] Chọn đề tài và hướng C.
- [x] Chọn local web stack với người điều phối.
- [ ] Review/merge bootstrap, cài dependencies, smoke test trên Windows.
- [ ] M1: mẫu ảnh hợp lệ, SAM/SAM2 inference adapter, end-to-end point/box → mask.
- [ ] M2: manual + assisted editor, storage, export/import round-trip, undo.
- [ ] M3: instrument clicks/time, gold và evaluation, pilot thử nhỏ.
- [ ] M4: benchmark chính thức, error analysis, demo và report.
- [ ] Mở rộng nếu đủ thời gian: SAM3, cache optimization, batch, CVAT API.

Deadline, hardware, owner từng issue và sample size chưa xác nhận.
