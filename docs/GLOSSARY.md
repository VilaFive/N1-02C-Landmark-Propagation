# Thuật ngữ VilaFive

Một nghĩa cho mỗi từ. Khi tài liệu cũ dùng khác, theo bảng này. Sản phẩm là **extension hỗ trợ annotator gán landmark trên CVAT**; không phải hệ thống QC, nền tảng duyệt nhiều người hay dashboard.

## Workflow sản phẩm
| Thuật ngữ | Nghĩa |
|---|---|
| Annotator | Người gán landmark trong CVAT. |
| Seed | Nhãn native (50 ID VF50-BP1) ở một frame, dùng làm đầu vào tracking. |
| Self-confirmed seed | Ở self mode, nhãn native hiện tại được dùng làm seed khi annotator bấm Bắt đầu tracking. Chỉ nằm trong RAM của phiên; không phải bằng chứng review độc lập. |
| Proposal | Kết quả tracking đề xuất cho frame tiếp theo (vòng tròn mỏng). Chưa phải nhãn, chưa được duyệt. Lost = không có tọa độ (null). |
| Dấu `+` (tham chiếu) | Ảnh chụp RAM của proposal cũ, chỉ đọc, hiện khi proposal hiện hành đã bị bỏ sau khi sửa native. Không phải seed hay đề xuất. |
| Native annotation | Nhãn thực sự lưu trong CVAT do annotator tạo/sửa và Save. Luôn thắng proposal. |
| Apply | Chuyển proposal thành native annotation **chưa Save** (cần quyền Apply theo job do Lead cấp và xác nhận). Từ 0.10.2 chạy trên job CVAT local được cấp, kể cả DMD được phép; không bao giờ cho gold/QC/Manual/R02. |
| Reseed | Bắt đầu tracking lại từ một frame native đã gán/chỉnh đủ 50 điểm (đứng tại frame đó, bấm Bắt đầu tracking). |
| Added | Điểm native mới do annotator tạo. Khi job không có quyền Apply, mọi điểm do người gán tạo là `added`. |
| Correction | Chỉ gọi là "sửa prediction" khi có snapshot proposal gốc **và** bằng chứng đối chiếu với nhãn sau sửa. Không suy từ nhãn cuối. Hiện chưa có snapshot nên correction metric là N/A. |
| Self mode | `seedMode: "self"` trong tệp quyền của job: annotator tự xác nhận seed, không reviewer. Workflow chính của annotator. |
| Independent mode | Không có `seedMode` hoặc `"independent"` (mặc định của code): seed cần review độc lập. Dành cho benchmark/seed freeze. |

## Chất lượng và đánh giá (tách khỏi workflow annotator)
| Thuật ngữ | Nghĩa |
|---|---|
| Independent review | Reviewer khác annotator kiểm seed benchmark hoặc gold, ghi quyết định thật. Không phải bước của workflow annotator thông thường. |
| Gold / Gold QC | Nhãn ground truth đã qua kiểm hai lượt bởi người độc lập, và việc kiểm đó. Tracker không đọc gold. |
| Prediction freeze | Kết quả tracking đóng băng (config, hash, lineage) để evaluator chấm sau. |
| Practice | Lượt làm quen, không tính vào kết quả. |
| Manual A | Lượt gán tay hoàn toàn bằng CVAT native. |
| Assisted B | Lượt có extension. Trên DMD hiện là **overlay-assisted read-only**: proposal chỉ để tham khảo, annotator vẫn tạo mọi nhãn native. Không phải Apply-assisted. |
| Visibility (người gán) | Visible / Occluded / Outside do annotator quyết định theo guideline. Khác trạng thái tracker (proposed/lost); tracker không suy visibility. |

## Lưu ý về chữ "QC" và "approval"
- "QC" trong tên repo, `packages/qc-core` và CI "QC checks" là tên lịch sử; không mô tả chức năng extension. Dùng "gold QC" chỉ cho kiểm tra chất lượng ground truth.
- `approvedBy`, `ApprovalProvider` trong code nói về **danh tính seed** (`self:` hoặc `reviewer:`), không phải duyệt chất lượng nhãn. "Review" trong tài liệu: *independent review* (người khác kiểm seed/gold) khác với việc annotator tự xem proposal.
