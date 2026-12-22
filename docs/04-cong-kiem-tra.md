# Cổng kiểm tra cho đợt tái thiết kế giao diện

Giai đoạn 0, ngày 22/12/2026. Mọi giai đoạn sau phải qua ba cổng dưới đây trước khi xin duyệt. Cổng nào không đạt thì giai đoạn đó chưa xong.

## Chuẩn bị

Chạy máy chủ tĩnh ở thư mục gốc repo:

```bash
python3 -m http.server 8774 --bind 127.0.0.1
```

Cần Playwright và Chromium.

## Cổng 1 · Chức năng cũ: `tools/check-site.cjs`

```bash
node tools/check-site.cjs 8774
```

Lệnh này kiểm tra theo hành vi và dữ liệu, không theo tên lớp CSS. Nếu giao diện mới đổi cấu trúc HTML, chỉ sửa khối `SEL` ở đầu tệp, không sửa phép kiểm tra.

| Phần | Nội dung |
|---|---|
| `data` | 157 hồ sơ, số hiệu 0–156 liền mạch, mỗi số mở đúng danh xưng |
| `routes` | Các trang và đường dẫn cũ: `#the-tanh`, `#hien-vat-NNN`, `#cay-NNN`. Nút Quay lại. Số hiệu không tồn tại |
| `qr` | Mã QR: `/c/NNN`, `/phap-khi/NNN`, `/hien-vat/NNN`, `?c=`, `?p=` (qua `404.html`). Mã QR chưa có trong bản lưu |
| `search` | Tìm theo số, tên, thể tánh, giải nghĩa, loại. Bỏ dấu, “đ” = “d”. Kính lúp ở đầu trang |
| `filters` | Chip chỉ hiện khi có dữ liệu. Số kết quả đúng. Kết hợp lọc với tìm |
| `view` | Phiếu / Sổ, ghi nhớ trong `localStorage['tieu-view']` |
| `halls` | 4 gian 50/50/50/6, phím ← → |
| `record` | Kệ ngắt khổ. Trước / sau. Video Thầy đọc kệ. Khung ảnh khi chưa có ảnh |
| `media` | Dùng dữ liệu giả: ảnh Drive, ảnh xoay 360°, Sketchfab, Vimeo, .glb, link ngoài, chặn `javascript:`. Chia gian theo Bộ |
| `indexes` | Kệ, Bộ, Lưu trữ: số dòng và số liệu |
| `meta` | Tiêu đề trang, mô tả |
| `nav` | Bỏ qua điều hướng. Giữ vị trí cuộn sảnh. Không cuộn ngang ở 1440 / 820 / 390 |
| `motion` | Giảm chuyển động |
| `print` | Kiểu in |
| `live` | Đọc Google Sheets thật, có rơi về bản lưu |

Các phần khác chặn Google Sheets để dữ liệu cố định.

Hai lỗi có sẵn từ trước được in là `KNOWN` và không chặn cổng. Khi được sửa, chúng in `FIXED`.

## Cổng 2 · Phòng 3D: `tools/check-3d.cjs`

```bash
node tools/check-3d.cjs 8774
```

Phải ra ALL PASS.

Chạy trọn bộ mất khoảng 15 phút. Trên máy ảo không có GPU, trình duyệt thử đôi khi bị đóng giữa chừng sau thời gian dài, báo “Target page, context or browser has been closed”. Khi đó, chạy lại riêng phần bị dừng, ví dụ `--only explore`.

## Cổng 3 · Phòng 3D trùng từng điểm ảnh

Mốc đã chụp trên mã chưa sửa và nằm ở `shots/site/before/` (thư mục `shots/` không đưa lên git). Sau mỗi giai đoạn:

```bash
node tools/check-site.cjs 8774 --only shots --shots after
```

```bash
node tools/compare-shots.cjs shots/site/before shots/site/after
```

Ảnh phòng 3D ở cả ba khổ phải khác mốc không quá 0,01% số điểm ảnh. Hai lần chụp trên cùng mã cho kết quả 0%. Ảnh khác biệt nằm ở `shots/site/after/diff/`.

Thêm `--all` để so cả các trang khác. Phần này chỉ để tham khảo, vì các trang đó sẽ thay đổi theo thiết kế.

Lưu ý: ảnh phòng 3D có cả đầu trang chung. Khi đầu trang mới thay vào (giai đoạn 1, thay đổi số 4 và 5 đã duyệt), dải đầu trang sẽ khác. Lúc đó dùng `--top <số px của đầu trang>` để chỉ so phần khung 3D. Việc dùng tham số này phải được ghi rõ trong báo cáo của giai đoạn.

## Lỗi có sẵn ghi nhận ở giai đoạn 0

1. Bấm kính lúp từ một trang khác: trang chuyển tới danh mục, nhưng ô tìm không nhận con trỏ.
2. Đổi trang liên tiếp thật nhanh: trình duyệt báo “Transition was skipped”. Hiển thị không bị ảnh hưởng.

Giai đoạn 0 không sửa hai lỗi này. Chúng sẽ được xử lý khi làm lại đầu trang và hộp tra cứu ở giai đoạn 1.
