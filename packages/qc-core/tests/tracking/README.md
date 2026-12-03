# Kiểm thử tracker browser-local

`tracker.test.mjs` dùng texture tổng hợp được sinh bằng seed cố định, không chứa ảnh người. Bao phủ:

- M0, ID/face ID, frame key, proposal/lost và input immutability.
- RGBA→grayscale, Gaussian pyramid, gradient, bilinear interpolation.
- LK tịnh tiến nguyên/subpixel và chuyển động lớn qua pyramid.
- M2 thuận–nghịch, residual Euclidean và ngưỡng bao gồm dấu bằng.
- Texture phẳng/aperture, biên, scale/rotation, blur, thay đổi sáng, noise và che khuất như stress cases; không yêu cầu tracker bịa điểm ở ca thiếu bằng chứng.
- Input/config sai, semantic ID, tọa độ, thiếu điểm, điểm trùng, cancellation trước và trong xử lý, tính tái lập.

Lệnh kiểm thử đầy đủ: `npm test`. Lệnh test có phạm vi: `npm run build` rồi `node --test packages/qc-core/tests/tracking/tracker.test.mjs`.
