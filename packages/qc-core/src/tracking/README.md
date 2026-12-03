# VF-046 — tracker Pairwise browser-local

Module không phụ thuộc thư viện ảnh, DOM, CVAT hay mạng; nhận hai frame RGBA gốc và một seed VF50 đã được người dùng xác nhận. Caller vẫn chịu trách nhiệm cấp quyền, xác minh danh tính tài xế và loại bỏ kết quả stale.

```ts
import {
  createCopyTracker,
  createLucasKanadeTracker,
  createForwardBackwardTracker,
} from "./tracking/index.js";

const tracker = createForwardBackwardTracker();
const result = await tracker.track(input, abortController.signal);
```

Ba tracker cùng tuân thủ `PairwiseTracker` mà không thay đổi shared contract:

- M0 dùng `copyBaseline` hiện có làm đối chứng; điểm có tọa độ trở thành `proposed`, điểm thiếu thành `lost`.
- M1 chuyển RGBA sang xám chuẩn hóa, tạo Gaussian pyramid separable 5-tap, rồi ước lượng dịch chuyển sparse coarse-to-fine bằng LK lặp và nội suy song tuyến.
- M2 dùng cùng cấu hình M1, track ngược và kiểm `e_FB = ||p - p_back||₂`; chỉ nhận khi `e_FB <= fbThreshold`.

Mặc định thử nghiệm: cửa sổ 21×21, `maxLevel=3` (tối đa bốn level kể cả level 0), 30 vòng lặp, epsilon 0.01, trị riêng nhỏ nhất 1e-5 trên ảnh xám [0,1], ngưỡng FB 2 px. Đây là cấu hình ứng viên cần đánh giá trên dữ liệu dev được phép, không phải ngưỡng guideline hay cấu hình production đã được duyệt. Số level thực tế giảm theo kích thước ảnh và được ghi trong diagnostics nghiên cứu.

Validation kiểm tra frame liền kề/cùng sequence, khóa seed khớp frame trước, revision hợp lệ, kích thước và buffer RGBA, profile, face/semantic ID duy nhất, trạng thái seed/corrected và tọa độ hữu hạn/trong ảnh. Không đòi đủ 50 điểm để tránh bịa điểm còn thiếu. Frame đầu ra dùng key đích và tọa độ ảnh gốc. Thành công là `proposed`; thất bại theo điểm là `position: null`, `state: "lost"`, `visibility: "unknown"`. Không suy visibility từ lỗi flow. Hủy hoặc input không hợp lệ trả `unavailable`; không có partial frame thành công.

`trackPairWithDiagnostics` dành cho thí nghiệm trong `research/tracking/`; diagnostics không được thêm vào shared contract. FB error không phải confidence đã hiệu chuẩn, và kiểm tra thuận–ngược không đảm bảo đúng ID/ngữ nghĩa. Tracker pairwise chỉ nhận seed đã duyệt theo contract hiện tại; không tự nối draft trung gian, recovery, reseed hay apply.
