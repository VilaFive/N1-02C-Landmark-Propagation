# Danh mục tham khảo N1-02C (tùy chọn)
Chỉ đọc nguồn cần cho vai trò; không bắt cài. Kiểm giấy phép và quyền.
| Vai trò | Nguồn | Mục đích |
|---|---|---|
| Tất cả | [DMD](https://dmd.vicomtech.org/) | Phiên bản, truy cập, giấy phép, kiểm landmark |
| tracking, lead | [OpenCV optical flow](https://docs.opencv.org/4.x/d4/dee/tutorial_optical_flow.html), [OpenCV](https://github.com/opencv/opencv) | Lucas–Kanade, thuận–ngược, chuyển động; so dev thực tế |
| tracking | [OpenCV video tracking API](https://docs.opencv.org/4.x/dc/d6b/group__video__track.html) | Trạng thái/lỗi/tham số |
| geometry, hardcases | [CVAT docs](https://docs.cvat.ai/) | Skeleton, visibility; guideline trường là chuẩn |
| lead | [Chrome extensions](https://developer.chrome.com/docs/extensions/) | Đóng gói MV3 và adapter có quyền |
| tracking | [OpenCV.js optical flow](https://docs.opencv.org/4.x/db/d7f/tutorial_js_lucas_kanade.html), [Web Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API) | Runtime trình duyệt, kiểm API/CSP/giấy phép |
| benchmark | [pytest](https://docs.pytest.org/), [Python time](https://docs.python.org/3/library/time.html) | Test metric và timer |
| Tất cả | [Agent Skills](https://github.com/agentskills/agentskills), [Superpowers](https://github.com/obra/superpowers) | Nguyên tắc làm gọn; công cụ tùy chọn AGENT_TOOLING |

Nguồn không đồng nghĩa phụ thuộc đã duyệt, quyền hay hiệu năng đã xác minh. Nguồn nghiên cứu chi tiết, công thức và giới hạn truy cập: ALGORITHM_THEORY.md.
Repo công khai tham khảo của Quang https://github.com/ThanhQuangPK03714/Tool_Cua_Quang_2A202603083 — xem TRACKING_RESEARCH, không tái sử dụng code/weights khi chưa rõ quyền/license. Guideline VF50 V1 do Lead cung cấp, tóm tắt VF50_GUIDELINE; bản gốc ở nơi được phép, không Git.
Cổng tải DMD xác minh từ trang chính thức 01/12/2026: DATA_PROTOCOL (Gaze & Hands, Drowsiness, Distraction). Portal cần JS, danh sách file trực tiếp chưa kiểm tại đây; truy cập/tải Gaze local theo báo cáo Lead. Bản RGB-only 2026 và điều khoản trong README chính thức.
