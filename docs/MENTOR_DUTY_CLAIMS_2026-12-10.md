# Mentor Duty 10/12 và Demo Day 17/12 — bảng claim và bằng chứng

Bản đề xuất chờ Lead duyệt (09/12/2026, main `19d4157`). Mỗi claim chỉ được nói theo cột "Câu được phép". Cột "Trạng thái": **Đã kiểm** (đã xác minh từ artifact/test), **Theo báo cáo** (người/agent báo, chưa kiểm lại), **Synthetic** (chỉ fixture), **Chưa có**. Thuật ngữ: [GLOSSARY](GLOSSARY.md). Phân biệt khi trình bày: synthetic demo, DMD thật, CI PASS, browser smoke, pilot người dùng, evaluation accuracy — không dùng cái này thay cái kia.

| # | Claim | Bằng chứng | Trạng thái | Câu được phép |
|---|---|---|---|---|
| 1 | Workflow một annotator chạy được | PR #72 merged; `npm test` 389/389 trên main; harness một tài khoản 7/7 trên fixture synthetic | Đã kiểm (unit), Theo báo cáo (harness), Synthetic | "Workflow seed → tracking → proposal → sửa native → reseed chạy trên fixture synthetic, kiểm bằng test tự động." |
| 2 | Chạy trên CVAT thật bằng Chrome | Smoke của Lead trên bản `8810ed3`, job synthetic, một phần checklist; Practice DMD đang chạy | Theo báo cáo, một phần | "Đã smoke một phần trên Chrome với job synthetic; kiểm trên DMD đang tiến hành (Practice)." Chỉ nói "đạt" cho mục Lead/Dương thực sự điền pass |
| 3 | Apply | Apply 22/22 trên fixture `vf-apply-noise-v1`; DMD không có writer | Synthetic | "Apply chỉ chạy trên fixture synthetic. Trên DMD extension chỉ đọc." Không nói DMD hỗ trợ Apply |
| 4 | DMD overlay read-only | Rehearsal 1280×720 trên ảnh synthetic; chưa chạy tay trên DMD cho tới khi Practice xong | Chưa có (DMD) | "Trên DMD extension hiện proposal để tham khảo; annotator tự tạo nhãn native." Chỉ nói đã chạy khi Practice có kết quả |
| 5 | Độ chính xác M1/M2 (P0) | 8 gold dev (hai chuỗi cùng session); 399 điểm đủ điều kiện, 389 common support; NME common support M0 21,3719% → M1/M2 4,2261% (giảm tương đối 80,2260%); coverage M1/M2 97,4937%; sai số trung bình M1/M2 4,0575 px | Đã nghiệm thu (dev) | "Trên 8 gold dev của hai chuỗi cùng session, M1/M2 giảm NME so với M0 từ ~21,4% xuống ~4,2% với coverage ~97,5%. Đây là kết quả dev, không phải tổng quát hóa." |
| 6 | Giới hạn của P0 | Normalizer `eye-corner-midpoints-v1` là protocol dev nội bộ, chưa mentor xác nhận; M1 và M2 trùng kết quả trên gold; ID 7 (lông mày) mất ở 8/8 frame; chưa có PCK/dung sai; gold dùng khoảng cách frame lớn so với pilot 10 frame | Đã nghiệm thu (giới hạn) | Luôn nêu cùng claim 5. Không nói "forward-backward cải thiện độ chính xác" (chưa tách được) |
| 7 | Giảm thời gian/thao tác gán | Không có số đo; DMD read-only không loại bỏ thao tác nào | **Chưa có** | "Chưa đo. Pilot sơ bộ (n=1) đang chuẩn bị." **Cấm** nói speedup, tiết kiệm, giảm thao tác |
| 8 | Correction burden | Không có snapshot proposal; B đọc-chỉ không tạo correction | Chưa có (N/A) | "Chưa đo được correction trên DMD vì không có Apply/snapshot." |
| 9 | Pilot người dùng | Practice đang làm; A/B chưa mở; chưa có log | Chưa có | "Pilot chưa đo." Nếu có sau này: "thăm dò, n=1, thứ tự cố định, B là overlay đọc-chỉ" |
| 10 | R02 | Quang preflight 15/15 theo báo cáo; chưa có prediction freeze; evaluator R02 (Hạ) chưa merge | Chưa có | "R02 đang thực hiện; chưa có kết quả." Chỉ nêu số khi freeze hợp lệ và chấm xong |
| 11 | Nghiên cứu cải tiến tracking | P2/P3 17 thí nghiệm, 318 lượt, không ứng viên; Photometric V2, Adaptive Reference V3, FB refinement, coarse scratch: DEV_GATE_FAIL trên synthetic | Đã kiểm hồ sơ | "Đã thử các cải tiến; không đạt tiêu chí đăng ký trước nên giữ M1/M2 mặc định." Không nêu như tính năng |
| 12 | Tối ưu runtime (cache pyramid) | Quang báo giảm median 32–44% (theo mô tả PR); chưa evaluator kiểm; opt-in, tắt | Theo báo cáo | "Có tùy chọn tối ưu runtime, chưa bật, chưa kiểm độc lập." Không suy ra độ trễ trong CVAT |
| 13 | Runtime tracker | Số synthetic 256×192 trên Node (p95 tới vài giây); chưa đo trên DMD trong Chrome | Synthetic | "Chưa đo độ trễ trên ảnh DMD trong trình duyệt." Practice sẽ cho số `processing` đầu tiên |
| 14 | M3 hình học, M4 chất lượng | M3 prototype Python 0.2.1; M4 module TS có test; không nối vào extension | Đã kiểm hồ sơ | "Đang nghiên cứu, chưa tích hợp vào sản phẩm." |
| 15 | Gold | 8 gold nghiệm thu; 52 gold mới đã gán, đang QC, chưa có số release | Đã nghiệm thu 8; còn lại Theo báo cáo | "8 gold đã nghiệm thu; phần còn lại đang QC." Không gọi 60 là đã QC |
| 16 | Quyền và bảo vệ dữ liệu | Chỉ localhost:8080 và CVAT 2.83.0; pixel chỉ GET theo quyền từng job; không tự Save | Đã kiểm code | "Extension chỉ đọc pixel/annotation qua API công khai theo quyền từng job; không tự lưu." |
| 17 | Dữ liệu DMD khi trình bày | Giấy phép CC BY-NC-ND; không đưa ảnh/nhãn thật lên Git/AI | Chờ Lead | Mặc định dùng fixture synthetic cho hình; DMD chỉ trình bày số tổng hợp. Lead quyết nếu muốn chiếu ảnh DMD |
| 18 | CI PASS | CI main xanh `19d4157`, `extension-build` publish | Đã kiểm | "CI/test tự động đạt." Không nói CI PASS là nghiệm thu người dùng hay accuracy |

## Cách nói cho từng buổi
- **Mentor Duty 10/12:** P0 là bằng chứng chính, kèm giới hạn (claim 5–6). Demo ở mức synthetic và nói rõ DMD read-only. R02: in-progress. Pilot: chưa đo. Không hứa kết quả cho 17/12.
- **Demo Day 17/12:** giữ cùng ngưỡng. Chỉ thêm R02/pilot nếu đã có dữ liệu hợp lệ trước hạn cắt Lead chốt và đã qua QC/evaluator độc lập; số nào chưa có thì ghi "chưa đo".
