# VilaFive Product Hub

Trang tĩnh giới thiệu extension 0.10.2 cho BTC/giám khảo Demo Day: giới thiệu, sandbox tracker, tải package, hướng dẫn nhanh, kết quả, kiến trúc, video và nhóm. Không backend, không dependency, không cookie.

## Build

```powershell
python scripts/build_hub.py --package "<đường dẫn tới VilaFive-0.10.2-4c1128f.zip đã nghiệm thu>"
python -m http.server 8765 --directory dist/hub
```

Mở `http://localhost:8765/`. Script chép site vào `dist/hub` (ignored), chép nguyên byte `packages/qc-core/src` từ commit extension-build `c69d6cb` vào `vendor/` cho sandbox, và chép package sau khi kiểm SHA-256 `8b38fbe3…652fca`. Không build lại extension, không sửa tracker.

## Deploy

`dist/hub` là site tĩnh hoàn chỉnh (có `.nojekyll`). Chỉ đưa lên hosting công khai sau khi Lead duyệt nội dung, quyền phân phối package và phạm vi số liệu. Video, slide và thumbnail đang ghi PENDING; cập nhật link thật khi có, không dùng link giả.

## Cập nhật link video, slide
Trong `index.html`, tìm comment `LINK VIDEO` (khối `#video-link` và dòng bảng tài liệu) và `LINK SLIDE` (dòng `#slides-link`). Thay badge PENDING bằng link thật chỉ sau khi đã mở được link bằng cửa sổ ẩn danh. Build lại rồi triển khai lại `dist/hub`.
