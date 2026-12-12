# Kiến trúc VilaFive 0.10.2

Nguồn hiện trạng là [checkpoint 11/12](CHECKPOINT_2026-12-11.md), [integration](INTEGRATION.md) và [hợp đồng](CONTRACTS.md); các đoạn đánh dấu lịch sử trong tài liệu cũ không mô tả capability hiện tại.

[Xem sơ đồ SVG](architecture-vilafive.svg) · Sơ đồ Mermaid dưới đây có thể hiển thị trực tiếp trên GitHub.

```mermaid
flowchart LR
  CV["CVAT 2.83.0 local\nảnh + nhãn native"] --> R{"Quyền đọc\nđúng job và frame"}
  R --> A["Adapter CVAT\nseed native + pixel gốc"]
  A --> T["Tracker browser-local\nM0 copy · M1 LK · M2 FB"]
  T --> P["Proposal / lost / stale\nlineage theo anchor"]
  P --> H["Annotator review\nvị trí và visibility"]
  H --> G{"Quyền Apply\njob, frame, mục đích, tài khoản"}
  G --> W["Native writer\nApply nhóm / frame / batch"]
  W --> CV
  H -->|"sửa native, Save"| CV
  CV -->|"xác nhận frame đã sửa đủ seed"| A
  F["Prediction freeze + gold được duyệt\nngoại tuyến, private"] --> E["Evaluator độc lập\nmetrics theo split"]
  U["Product Hub sandbox\nfixture synthetic, pairwise open-loop"] -.->|"dùng lõi tracker; không CVAT Apply"| T
```

## Biên trách nhiệm

- CVAT quản lý ảnh và annotation; extension chạy trong browser và dùng API công khai được phép. Quyền đọc pixel và quyền Apply tách riêng. Gold, QC, Manual và R02 không nhận Apply; mất quyền hoặc proposal cũ phải chặn ghi.
- Seed native ở self mode được annotator xác nhận. Tracker M0/M1/M2 tạo proposal, không phải gold hay nhãn đã duyệt. Lost không có tọa độ; lineage đánh dấu proposal phụ thuộc là cũ khi anchor hoặc nhãn native thay đổi.
- Apply theo nhóm/frame/batch chỉ ghi nhóm hợp lệ khi đủ quyền, không ghi đè nhóm native; batch có Stop/retry. Extension không tự Save. Người gán rà visibility, chỉnh, Save và xác nhận anchor mới khi cần.
- Evaluator chạy offline độc lập với workflow CVAT, đối chiếu nguồn được duyệt và báo metric theo split. Raw DMD, gold, freeze và provenance chi tiết nằm ngoài repository.
- Product Hub ở PR riêng dùng fixture tự sinh và lõi tracker pairwise; không chạy StepTracker, lineage, native Apply hoặc CVAT cloud. Chưa coi Hub là đã phát hành cho tới khi có deployment và kiểm truy cập.

Geometry/IoU là nghiên cứu synthetic chưa tích hợp; VF50-STGR mới thiết kế. Không đưa vào sơ đồ production. Quyền sử dụng dữ liệu không tự suy từ quyền truy cập code.
