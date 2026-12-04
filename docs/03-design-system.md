# Giai đoạn 3 · Hệ thống thiết kế Quiet Heritage

> Không gian càng tĩnh, pháp khí càng có tiếng nói.

Mã nguồn: `assets/site.css` (thiết kế), `assets/app.js` (dữ liệu & hiển thị), `data/snapshot.js` (bản lưu dự phòng).

## 1. Màu sắc

| Biến | Mã | Vai trò | Tương phản |
|---|---|---|---|
| `--obsidian` | #171B1A | Nền chính | |
| `--mineral` | #252A27 | Nền phụ, khung ảnh, khu Pháp khí số 0 | |
| `--ivory` | #D6CBB7 | Nền phòng đọc kệ | |
| `--brass` | #A99570 | Số hiệu, nhãn, đường nhấn | 6.0:1 trên obsidian |
| `--oxide` | #713D35 | Nhãn “Bài kệ”, dấu ấn | 5.4:1 trên ivory. **Không dùng làm chữ trên nền tối** (2.0:1) |
| `--ash` | #B8B6A7 | Chữ phụ | 8.5:1 trên obsidian |
| `--ink` | #ECE6DA | Chữ chính trên nền tối | 14:1 |
| `--dim` | #8E8D82 | Siêu dữ liệu | 5.2:1 trên obsidian. Không dùng trên nền mineral |
| `--ink-dark-soft` | #5E5340 | Chữ phụ trên ivory | 4.7:1 |

Không dùng gradient, glow, đổ bóng, bo góc.

## 2. Chữ

- **Cormorant Garamond**: tiêu đề, tên pháp khí, số hiệu, thể tánh (in nghiêng), bài kệ.
- **Be Vietnam Pro** (300/400/500): nội dung tư liệu, điều hướng, nhãn.
- Nhãn (eyebrow): 11.5px, viết hoa, giãn chữ .16em, màu brass.
- Số luôn ở dạng **số đứng** (lining), vì số kiểu cổ của Cormorant làm số hiệu khó đọc.
- Thang cỡ chữ: display 48–112px · title-l 36–64px · title-m 28–40px · lede 17–20px · thân bài 16px · meta 13px.

## 3. Khoảng cách & lưới

- Thang khoảng cách 8: 4 · 8 · 16 · 24 · 40 · 64 · 104 · 168.
- Chiều rộng tối đa 1320px. Lề hai bên 20–64px, co giãn theo khổ màn hình.
- Danh mục: lưới tự động, ô tối thiểu 232px. Trên điện thoại là 2 cột.

## 4. Thành phần

| Thành phần | Quy tắc |
|---|---|
| Ô pháp khí | Khung 4:3 trên nền mineral. Có ảnh thì ảnh nằm gọn trong khung. **Chưa có ảnh thì chỉ hiện số hiệu**, không dùng hình minh hoạ thay ảnh thật |
| Danh sách | Dạng sổ đăng ký: số · tên · thể tánh · tư liệu |
| Bộ lọc | Chỉ hiện bộ lọc khi có dữ liệu (hiện có: Tất cả, Có kệ, Có thể tánh). Ảnh/360°/Video/Bộ/Nhóm tự xuất hiện khi Sheet có dữ liệu |
| Tư liệu thị giác | Ảnh và 360° trong **cùng một khung**. 360° là một ô trong dãy ảnh thu nhỏ. Không có dữ liệu thì không có nút |
| Thể tánh & chức năng | Danh sách định nghĩa, ngăn bằng đường mảnh. Chỉ hiện trường có dữ liệu; các trường còn thiếu gom vào một dòng “Hồ sơ đang được bổ sung” |
| Phòng đọc kệ | Nền ivory, căn giữa, ngắt khổ theo dòng trống trong Sheet. Video “Thầy đọc kệ” nằm trong phòng này. Không có kệ và video thì không có phòng đọc |
| Chuyển động | Chỉ đổi màu chữ và viền khi tương tác (≤ 200ms). Tôn trọng `prefers-reduced-motion` |
| Hồ sơ pháp khí | Đầu hồ sơ chỉ ghi “Pháp khí số 003” rồi đến danh xưng. Không lặp lại khối “Số hiệu” cỡ lớn |
| Vùng bấm | Mọi nút, liên kết điều hướng, bộ lọc cao tối thiểu 44px (kể cả trong không gian 3D) |
| Điều hướng trên điện thoại | Một hàng cuộn ngang; mục đang mở luôn được đưa vào khung nhìn, mép còn mục bị che thì mờ dần |
| Không gian 3D | Pháp khí đang chọn: trụ sáng nhất, nhấc lên và có vòng xanh khoáng trên sàn (không chỉ đổi màu). Khi đã chọn, lời dẫn và gợi ý ẩn đi, tiêu đề và công cụ nằm trên nền phẳng. Trên điện thoại, tiêu đề và công cụ nằm trên cảnh 3D, không chồng lên |
| Kệ trên điện thoại | Cỡ chữ 19.5px; dòng dài tự ngắt cân đối (`text-wrap: balance`), không để một chữ lẻ xuống dòng |

## 5. Cấu trúc trang

| Đường dẫn | Nội dung |
|---|---|
| `#` | Sảnh: tiêu đề, số liệu, Pháp khí số 0, danh mục 150 cây tiêu (chia theo Bộ, hoặc theo khoảng số 1–50 / 51–100 / 101–150 khi chưa có Bộ) |
| `#phap-khi-NNN` | Hồ sơ pháp khí: danh tính → tư liệu thị giác + thể tánh & chức năng → phòng đọc kệ → pháp khí liền kề |
| `#the-tanh` | Chỉ mục thể tánh, lấy từ cột D |
| `#ke` | Chỉ mục bài kệ, lấy từ cột E |

Các đường dẫn cũ `#cay-NNN`, `/c/NNN`, `?c=NNN` (số theo cột A) tự chuyển sang `#phap-khi-NNN`.
`/phap-khi/NNN` được chuyển hướng: bằng `404.html` trên GitHub Pages, bằng `_redirects` trên Netlify.

Khu **Tư liệu lưu trữ (Archive)** chưa có trên thanh điều hướng vì chưa có tư liệu được xác nhận.

## 6. Thuật ngữ

- Gọi chung là **pháp khí**, không dùng “hiện vật”.
- “Pháp khí số 0 · Shaku Hachi”, “Pháp khí số 003”.
- Viết **Shaku Hachi** (hai chữ).
- Dùng **Thể tánh** (đã xác nhận 04/12/2026), không dùng “Pháp tánh”.
- Tên hiển thị của pháp khí số 0: **Tú Ban Tiêu (Shaku Hachi)**. Website bỏ phần “số 0.151.” khi hiển thị; tên gốc trong Sheet giữ nguyên.

## 7. Nơi đặt website

GitHub Pages, lấy nội dung từ nhánh `main`: https://dich-tam-the.github.io/laquantieu/
Đường dẫn `/laquantieu/phap-khi/NNN` và `/laquantieu/c/NNN` được `404.html` chuyển về đúng hồ sơ. Tệp `_redirects` chỉ có tác dụng nếu sau này chuyển sang Netlify.
