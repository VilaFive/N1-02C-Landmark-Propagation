# Template tổng hợp pilot — điền sau khi có log và QC

**Trạng thái hiện tại:** chưa có pilot đo; các ô trống là chưa ghi nhận, không phải 0. Không commit dữ liệu/frame/ID thật vào template này.

## Gate trước pilot

| Điều kiện | Giá trị cần ghi/xác nhận |
|---|---|
| Annotator / reviewer nội bộ |  |
| Seed QC revision/hash |  |
| Manual task/job | task 3 / job 3 |
| Assisted task/job | task 4 / job 4 |
| Frame range và số frame | 0–30 / 31 |
| Extension/config ở cả hai lượt | 0.10.2 /  |
| Apply permission (account, purpose, job, range) | Assisted only /  |
| Seed import equality và target 1–30 trống |  |
| QC reviewer + hoàn tất |  |
| Protocol revision được Lead/Hạ chốt |  |

## Bảng kết quả

| Chỉ số | Manual | Assisted | Cách tính / ghi chú |
|---|---:|---:|---|
| Số frame target đã QC hoàn tất |  |  | Loại seed/reseed frame |
| Active time (s) |  |  | Tổng seed + processing + waiting + review + correction + reseed + save |
| Tool wait (s) |  |  | Tách riêng, không cộng trùng processing |
| Pause (s) |  |  | Báo riêng, trừ khỏi active time |
| Số ID/frame cần sửa |  |  | Unique ID trên frame hoàn tất; reviewer xác nhận |
| Corrections/frame |  |  | Tổng ID cần sửa / frame target QC hoàn tất |
| Số ID bổ sung / missing / visibility đổi |  |  | Ghi riêng theo correction log |
| Số lần reseed |  |  | Theo log thực tế |
| QC cuối pass / reviewed frames |  |  | Reviewer độc lập; ghi scope/protocol |

## Biểu đồ (điền sau QC)

1. **Active time (seconds):** cột Manual và Assisted; cùng số frame/task/seed.
2. **Corrections per completed target frame:** cột Manual và Assisted, đếm unique ID cần sửa.
3. **Final QC:** thể hiện pass/eligible hoặc lỗi theo đúng metric reviewer đã khóa; không tự suy NME nếu chưa có ground truth/quyền.

Không vẽ cột bằng 0 cho ô trống. Sau khi log đủ, ghi rõ mẫu số, frame bị loại, thứ tự thử, learning/order bias và mọi giới hạn n=1. Speedup/saving chỉ tính nếu cả hai active total dương, đầy đủ và chất lượng cuối tương đương theo QC độc lập.

## Quyết định

| Câu hỏi | Kết luận sau pilot |
|---|---|
| Hai lượt cùng seed/frame/guideline/build? |  |
| QC cuối độc lập và tương đương? |  |
| So sánh thời gian hợp lệ? |  |
| Corrections/frame và reseed count |  |
| Hạn chế / excluded trials |  |
| Lead acceptance |  |
