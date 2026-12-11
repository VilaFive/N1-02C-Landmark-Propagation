# Checkpoint bàn giao — 11/12/2026

**Hiện hành. Demo Day / hạn bàn giao: Chủ nhật 13/12/2026 (theo Lead).** Thay thế các mốc điều phối 09–10/12; giữ tài liệu cũ làm lịch sử. Mentor Duty 10/12 đã báo cáo tiến độ, không demo theo yêu cầu mentor. Lead ước tính tiến độ tổng thể ~90%, không phải accuracy.

## 1. Sản phẩm và Git
- Main được kiểm trực tiếp: `32c95521d22d0a91431648dde79435e6e977666c`. PR #74 evaluator, #75 tracking R02, #76 native Apply đã merge. Check-runs main backend, extension-core, windows-setup, extension-package, extension-publish đều success.
- Extension 0.10.2 (H2), HEAD nghiệm thu `4c1128fb2a94df43a4845303952c76cacf3f8642`: theo báo cáo review độc lập Codex 373/373 tests, 0 skipped, hai fixture P0 pass. CI/extension-build phát hành theo báo cáo Codex; chưa có Release tag theo cùng báo cáo.
- Workflow hiện hành: self seed -> tracking -> proposal -> Apply nhóm/frame/batch -> chỉnh native/kiểm visibility -> Save do người gán -> xác nhận anchor mới khi cần. DMD local được Apply khi có grant đúng job, purpose, range, account và quyền dữ liệu. Không overwrite native, không ghi nhóm thiếu điểm, không Apply stale, không tự Save, không trùng; Stop/retry. Gold/QC/Manual/R02 không được Apply. Visibility kế thừa anchor, bắt buộc kiểm tra.
- Theo nghiệm thu runtime Codex: H2 trên bản sao DMD local (task 96/job 85), Apply/Save/reopen giữ 6 skeleton, không trùng, seed nguyên; chưa xác nhận đầy đủ reseed trên DMD. Demo synthetic fallback 0.9.0 giữ nguyên, không lẫn build. Chỉ hiển thị DMD nếu quyền trình chiếu được xác minh; public demo synthetic.
- Giới hạn: lost không tự phục hồi trong chuỗi, nhóm thiếu điểm bị bỏ qua, provenance proposal chỉ RAM, Undo theo frame, không tự reseed, chưa có accuracy visibility. M3/M4 chưa nối sản phẩm; cache opt-in không mặc định. Không đổi build giữa pilot.

## 2. R02 — đã chấm, chờ Hạ nghiệm thu độc lập
Theo báo cáo Hạ và Claude ngày 11/12 (chưa trực tiếp kiểm output local từ chat):
- 5 sequence x 120 frame = 600 ảnh; 15 prediction freeze M0/M1/M2; 89.250 target slots; 5 seed, preflight PASS theo trust spec độc lập. Không thay freeze.
- Gold: 8 cũ + 52 mới = 60 frame, S01/S02/S03 mỗi 20; S04/S05 không gold. 52 mới đã được chuyển đổi lại đúng schema bằng converter chính thức PR #74, giữ XML/mapping/source manifest nguyên bytes; Hạ xác nhận 3 request mới và decision thực, 3/3 intake PASS. Claude xác nhận checksum 25/25 và receipt 26/26, decision bind request, không trùng seed.
- Evaluator chạy exit 0, final preflight PASS, dùng chính thức request/decision của Hạ, không dùng draft. Manifest bổ sung source_format cho 3 entry (bookkeeping, không sửa file Hạ). Report/CSV/JSON/plots/checksum 67 file ở local private; Hạ cần kiểm lại độc lập trước claim nghiệm thu.
- Bảng dưới là số tổng hợp làm tròn **theo báo cáo Claude, chưa nghiệm thu độc lập**, NME tỷ lệ (0.051 = 5.1%). Không gộp split.

| Method | Split | Gold coverage | NME | Common NME | PCK@5px | Pixel mean / median / P95 |
|---|---|---:|---:|---:|---:|---|
| M0 | dev S01+S02 | 1.000 | 0.187 | 0.186 | 0.108 | 17.9 / 12.0 / 53.0 |
| M1 | dev | 0.978 | 0.051 | 0.051 | 0.681 | 4.9 / 3.2 / 15.7 |
| M2 | dev | 0.978 | 0.051 | 0.051 | 0.681 | 4.9 / 3.2 / 15.7 |
| M0 | locked_eval S03 | 1.000 | N/A | N/A | 0.524 | 10.6 / 4.7 / 31.6 |
| M1 | locked_eval | 0.967 | N/A | N/A | 0.729 | 4.1 / 3.0 / 10.9 |
| M2 | locked_eval | 0.931 | N/A | N/A | 0.729 | 4.0 / 3.0 / 10.6 |

- Dev common NME giảm khoảng 73% so với M0; PCK tăng 10.8% -> 68.1%; S03 52.4% -> 72.9%. M1/M2 giống nhau trên dev. S03 M2 bỏ thêm 30 điểm gold-occluded; trên 782 common points hai method giống nhau (mean 3.99, median 2.95, P95 10.56 px); không claim M2 tăng accuracy. NME S03 N/A vì neo 14/18 occluded, 22/26 outside ở 20 frame. PCK visible, lost fail; coverage eligible khác proposal coverage. S04/S05 chỉ báo proposal/diagnostics, không accuracy. S02 PCK thấp hơn S01 (0.47 vs 0.89 theo report). Complete NME S01 M1/M2 N/A do ID7 lost. Không CI thống kê, mỗi sequence 20 gold một khuôn mặt, protocol mentor_confirmed=false. P0 8 gold là lịch sử; không dùng như tập độc lập thêm.
- Hạ nghiệm thu lại output, metric, split, checksum, rerun đúng manifest nếu cần; không tune hoặc sửa gold/prediction. Nếu chưa nghiệm thu thì ghi đúng trạng thái.

## 3. Pilot — chưa đo
- Dương báo Practice task 1 hoàn tất 11/11; Manual task 3/job 3 và Assisted task 4/job 4 đã tạo, mỗi job 31 frame local 0–30, 31/31 hash ảnh khớp mapping, đúng VF50-BP1, ban đầu trống; chưa đo.
- Codex báo gói pilot chính thức 0.10.2 đã đóng gói 67/67 checksum, 44/44 runtime khớp H2; chưa kiểm cài trên máy Dương, chưa cấp grant thay Lead. Lead gửi ZIP riêng. Dương cài theo hướng dẫn, kiểm thực tế.
- Dương tạo seed ở Manual frame 0 -> Save/export -> Hạ QC độc lập -> import đúng cùng seed sang Assisted -> kiểm hash/canonical equality và target 1–30 trống. Lead cấp read permission self + Apply purpose assisted-pilot cho đúng task 4/job 4, target 1–30; Manual không Apply. Chỉ bắt đầu khi gate đủ, không đổi version/config giữa lượt.
- Cùng Dương, cùng máy, cùng 31 frame/seed/guideline, Manual trước Assisted; learning/order bias, n=1. Seed/setup đo riêng, target 1–30 Manual start -> Save, Assisted Start -> tracking/Apply/review/correction -> Save; log active/wait/pause, thao tác và điểm sửa/bổ sung, QC độc lập hai đầu ra; không suy tốc độ gán từ runtime. Không bịa số liệu. Dùng tài liệu pilot mới, không dùng hướng dẫn B overlay-only lịch sử.

## 4. Mentor Duty 10/12 và lost ID7
- Theo Lead: mentor hỏi vì sao thiếu điểm không ghi nhãn; Lead giải thích chỉ ghi nhóm hoàn chỉnh, không tự bịa tọa độ. Mentor gợi ý hình học và IoU kết hợp ngưỡng để gợi ý annotator. Chưa chốt vùng IoU, chiều ngưỡng, hay thuật toán recovery. Không coi đó là yêu cầu triển khai AI model.
- Diagnostic local do Codex báo: ID7 giữa lông mày phải, bước 0->1 Visible, lk-forward level 0, low-texture-or-singular-gradient, min eigenvalue 4.600462e-6 < 1e-5; coarse margin 0.002709198 qua ngưỡng 1e-5; chưa chạy backward, FB N/A. Không quy cho FB hoặc seed Outside. Bước 1->2 sau reseed thiếu snapshot seed gốc nên chưa kết luận. Lost truyền trong cùng segment, reseed khởi động lại.
- Quang được duyệt audit/evidence/regression, phân tích dev được phép và prototype nhẹ độc lập geometry/IoU (proposal cho người gán, không tự ghi). Không H1–H4 MediaPipe/YOLO/SAM, model weights/dependencies/runtime mới, không đổi tracker/extension/freeze, không tune gold/held-out. S04 chỉ phân tích hồi cứu có quyền. Không rebase/reset/force push nhánh phân kỳ; báo phương án trước. Phối hợp Dương/Hùng, không sửa module người khác. Future Work nếu chưa có bằng chứng.

## 5. Việc còn lại, theo ưu tiên
| Người | Việc | Gate |
|---|---|---|
| Hạ | Nghiệm thu độc lập R02, QC seed/pilot | output private, checksum, đúng split |
| Dương | Cài 0.10.2, seed chung, pilot | Lead grant và QC seed; log thực, không đổi build |
| Quang | Chốt Tracking report/Evidence Matrix, lost analysis | không mở rộng H1–H4; không đọc gold |
| Hùng | Chốt Hard Cases, giới hạn/evidence | không mở tính năng |
| Lead/Codex/Claude | Handoff, báo cáo, slide, video demo, tài liệu cài đặt, kiểm release | không tự merge, không data private lên Git |
| Lead | Chốt claim và nộp BTC ngày 13/12 | R02/pilot ghi trạng thái thật; kiểm rubric/quyền trình chiếu |

## 6. Nhận lại bối cảnh bằng tài khoản khác
Đọc AGENTS, checkpoint này, PLAN, CHAT_HANDOFF, PRODUCT_SPEC, ANNOTATOR_GUIDE, INSTALL_EXTENSION, VF50_GUIDELINE, BENCHMARK, DATA_HANDOFF và role card liên quan; kiểm main/PR/CI/extension-build hiện tại. Đọc nguồn riêng Drive qua quyền thực sự của tài khoản mới, xác minh ACL, checksum và local receipt; không mặc định share repo là share Drive. Không tải/đưa ảnh, XML, tọa độ, credential, model weights, link Drive private hoặc dữ liệu từng frame lên Git. Source private và path local nằm ở handoff Lead gửi riêng. Chat không có filesystem Windows của Lead; Codex/Claude local kiểm file, không đoán. Xác minh GitHub login trước khi viết, Lead squash merge thủ công. Không làm lại R02 hoặc task pilot đã có chỉ vì snapshot cũ. 
