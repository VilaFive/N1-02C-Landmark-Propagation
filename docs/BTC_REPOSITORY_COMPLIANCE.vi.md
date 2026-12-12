# Đối chiếu sáu yêu cầu repository — 12/12/2026

Theo yêu cầu BTC do Lead cung cấp: hạn 23:00 ngày 13/12/2026, Demo Day online 14–16/12, video tối đa 3 phút, MVP live và nộp Phoenix Portal. Chưa có nguồn BTC cho biết source bắt buộc nằm trong A-047 hay được dẫn tới repo sản phẩm riêng; không tự kết luận.

| Yêu cầu | Trạng thái | Nguồn và việc còn lại |
|---|---|---|
| 1. Toàn bộ source trên main | **PARTIAL / cần xác nhận cách nộp** | Source extension, qc-core, evaluator, tests và build có trên main repo sản phẩm. Repo A-047 chỉ có `source-tool/README.md`. Hai repo private; chưa xác minh BTC chấp nhận link repo riêng hoặc có quyền đọc. Không sao chép dữ liệu/lịch sử. |
| 2. README tổng thể | **READY sau merge PR tài liệu** | [README](../README.md) mô tả sản phẩm, kết quả, cài đặt, giới hạn và tài liệu. Link MVP public còn chờ deploy/kiểm; A-047 cần merge README chỉ mục riêng. |
| 3. Architecture diagram | **READY sau merge PR tài liệu** | [Kiến trúc Mermaid](ARCHITECTURE.md): CVAT, read/write, seed, tracker, lineage, Apply/Save/reseed, evaluator và sandbox. |
| 4. Đặc tả, thiết kế | **READY sau merge PR tài liệu** | [Chỉ mục specification/design](SPECIFICATION_AND_DESIGN.md) dẫn tới nguồn hiện có, nêu capability 0.10.2 và giới hạn lịch sử. |
| 5. Testing documents | **READY sau merge PR tài liệu; các gate thực nghiệm vẫn pending** | [Testing và evidence](TESTING.md) phân biệt test tự động, runtime, R02, Hub và pilot; không gọi metric pending là nghiệm thu. |
| 6. Weekly logs | **READY sau merge PR A-047** | Tuần 01–04 giữ nguyên; tuần 05 giữ snapshot 10/12 và bổ sung checkpoint 12/12. Cần Lead duyệt/merge vào main A-047. |

**BLOCKED riêng:** MVP public/anonymous chưa được nghiệm thu; publication Hub/package/aggregate cần quyền tương ứng và Lead quyết định. Xem PR #81. R02 chờ Hạ, pilot chưa có số đo. Không dùng địa chỉ local hay repo private làm link truy cập giám khảo khi chưa cấp quyền.

**Một câu hỏi gửi Lab Coach:** “BTC có chấp nhận source đầy đủ trên main của repository sản phẩm riêng được dẫn từ A-047 và cấp quyền đọc cho BTC, hay bắt buộc source phải nằm trực tiếp trên main của A-047?”
