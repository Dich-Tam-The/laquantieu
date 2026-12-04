# Giai đoạn 3 · Hệ thống thiết kế "Phòng tối" (Darkroom Heritage)

> Không gian càng tĩnh, pháp khí càng có tiếng nói.

Mỗi pháp khí được trình bày như một hiện vật bảo tàng lơ lửng trong bóng tối ấm; chữ kem là trang trí duy nhất.
Nền tảng lấy từ phong cách ORYZO (phòng tối, chữ kem, một màu nhấn hiếm). Mượn thêm hai chi tiết: một vệt sáng dọc
duy nhất ở sảnh (Huly, đổi sang tông ấm) và nhãn căn giữa có đường mờ hai bên (AuthKit).
Không dùng: gradient tím/xanh, kính mờ, đổ bóng, nhiều màu nhấn.

Mã nguồn: `assets/site.css` (thiết kế), `assets/app.js` (dữ liệu & hiển thị), `assets/gallery3d.js` (không gian 3D), `data/snapshot.js` (bản lưu dự phòng).

## 1. Màu sắc

| Biến | Mã | Vai trò | Tương phản |
|---|---|---|---|
| `--bg` | #100904 | Nền chính (walnut, đen ấm; không dùng đen tuyền) | |
| `--bg-2` | #1C130C | Tủ trưng bày, khung tư liệu | |
| `--bark` | #382416 | Nền của **một** nút đặc mỗi màn hình | Chữ kem 12:1 |
| `--light` | #F4E8D8 | Phòng đọc: Thể tánh, Kệ (nhịp tối/sáng) | |
| `--tx` | #FFEDD7 | Chữ chính (kem; không dùng trắng tinh) | 17.3:1 |
| `--tx-2` | #BCAD9C | Chữ phụ | 9.0:1 |
| `--tx-3` | #9F9283 | Siêu dữ liệu, nhãn phụ | 6.5:1 |
| `--accent` | #E2671F | Ember: **chỉ** nhãn danh tính (“Pháp khí số…”, số trên nhãn), dấu chấm nhỏ, vòng chọn trong 3D. Không làm nền nút | 5.8:1 |
| `--accent-l` | #B54200 | Ember trên nền sáng (nhãn phòng đọc) | 4.6:1 |
| `--tx-l` / `--tx-l2` | #24180F / #5A4E42 | Chữ trên nền sáng | 15.6:1 / 6.6:1 |
| `--cork` | #40372E | Đường đứt nét phân mục (trang trí) | |

## 2. Chữ

- **Be Vietnam Pro 500, viết hoa**: điều hướng, nhãn, nút, tiêu đề mục, số liệu (số lớn dùng nét 300). Nhãn 11–12px, giãn chữ .12–.18em.
- **Cormorant Garamond, chữ thường**: “giọng” của pháp khí: danh xưng, thể tánh, kệ, lời dẫn (20–26px). Dòng “& 01 Shaku Hachi” ở sảnh là serif nghiêng.
- Giãn dòng tiêu đề lớn tối thiểu 1.04 (không dùng 0.9 như ORYZO vì dấu tiếng Việt chồng tầng sẽ chạm nhau).
- Số luôn ở dạng **số đứng** (lining).
- Thang cỡ chữ: display 42–120px · title-l 30–60px · title-m 22–32px · lede 20–26px · thân bài 16px · nhãn 11–12px.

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
| Nút | Một nút đặc (nền bark, bo tròn hoàn toàn) mỗi màn hình; nút phụ là viền mảnh bo tròn; liên kết là chữ viết hoa gạch chân. Ảnh và tủ trưng bày giữ cạnh vuông; thẻ thông tin bo 12px |
| Sảnh | Một màn hình, một ý: nhãn → tiêu đề → lời dẫn → hai nút. Một vệt sáng dọc ở giữa (chỉ ở đây), nhãn dọc ở mép phải, lời mời cuộn ở đáy |
| Pháp khí số 0 | Màn hình trưng bày riêng: danh xưng trái · hiện vật giữa (chưa có ảnh thì chỉ hiện số 0) · thể tánh và kệ phải |
| Phân mục | Đường đứt nét mảnh màu cork giữa các mục; trong danh sách vẫn dùng đường liền mảnh để dễ dò |
| Chuyển động | Chuyển trang mờ dần (View Transitions), đầu trang đứng yên. Ở sảnh, chữ trôi chậm hơn trang và mờ dần khi cuộn. Cuộn trong trang mượt. Vệt sáng “thở” rất chậm. Người xem tắt chuyển động: tất cả đứng yên |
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
| `#bo` | Thư mục các bộ nhóm chức năng (Bộ Nghi Lễ, Bộ Sáng Tác…), lấy từ cột N; thể tánh nằm trong hồ sơ từng pháp khí. `#the-tanh` cũ tự chuyển về đây |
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
