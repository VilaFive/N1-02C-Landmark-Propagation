# N2-04B — QC landmark khuôn mặt và khớp người

Source: de-tai-cohort-5a-20261127.xlsx, sheet Đề tài, row 50.
- Mô tả: Kiểm tra đủ số điểm, điểm bị đảo trái/phải, hình học bất thường (tỉ lệ khoảng cách), điểm bị che thiếu cờ visibility.
- Chủ đề gốc: 04 · Quality control check
- Dữ liệu: WFLW, COCO Keypoints
- Mức độ: Cơ bản
- Chỉ số đo (baseline → pilot): Số vòng bị trả lại; NME trước/sau khi dùng tool.
- Tech stack: không quy định.

Team coordinator confirmed switch from M26. Three-week scope: CPU-first local QC workbench; retain React/TS/Konva + FastAPI. No model dependency.
MVP: import native annotations, inspect image/points, structural QC, conservative geometry and swap warnings, visibility validation, report with image/object/point IDs, NME before/after, reviewer workflow with actual manual baseline/pilot. Missing visibility metadata is not proof of occlusion. No automatic correction.
Extensions only after benchmark: CVAT round-trip, interactive edits, configurable rule profiles and bulk performance.
