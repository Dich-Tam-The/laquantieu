# Cổng kiểm tra cho đợt tái thiết kế giao diện

Giai đoạn 0, ngày 22/12/2026. Mọi giai đoạn sau phải qua ba cổng dưới đây trước khi xin duyệt. Cổng nào không đạt thì giai đoạn đó chưa xong.

## Kiểm tra tự động mỗi ngày: `tools/kiem-tra.cjs`

Ba cổng bên dưới khoá lại hành vi đã biết. Lệnh này đi tìm lỗi mới phát sinh và gợi ý hướng cải thiện.

GitHub tự chạy lúc 04:43 giờ Việt Nam và mỗi lần đưa mã lên (`.github/workflows/kiem-tra.yml`), cùng với Cổng 1. **Đọc báo cáo:** tab Actions → “Kiểm tra website” → lần chạy mới nhất. Dấu đỏ nghĩa là có lỗi. Cổng 2 (phòng 3D) vẫn chạy tay vì mất khoảng 15 phút.

**Tự sửa** (chỉ trên `main`): làm mới bản lưu, tạo lại trang `ho-so/` và sitemap khi cũ hơn dữ liệu. Máy không sửa bảng tính, không sửa lời kệ, không đoán tên cây tiêu; những việc đó chỉ được báo.

**Báo qua mail:** `tools/gui-bao-cao.cjs` cập nhật Issue “Báo cáo kiểm tra website” và nhắc tên tài khoản ghi ở `NGUOI_NHAN` trong workflow, GitHub gửi mail cho tài khoản đó. Chỉ có mail khi có lỗi hoặc cảnh báo mới, khi mục cũ đã hết, khi máy vừa tự sửa, và mỗi sáng thứ Hai. Repo công khai nên Issue cũng công khai.

Chạy tay, không cần bật máy chủ:

```bash
node tools/kiem-tra.cjs
```

| Nhóm | Tìm gì |
|---|---|
| Google Sheets | Bảng tính không đọc được, số hiệu trùng hoặc thiếu, mã QR trùng, tên trùng, link sai, dấu ngoặc lẻ, chữ viết tắt, bản nhạc ghi sai tên cây tiêu, độ đầy đủ hồ sơ |
| Video và ảnh | Video YouTube bị xoá hoặc để riêng tư, ảnh Drive chưa chia sẻ |
| Đường dẫn và Google | Link hỏng, id trùng, sitemap sai, thiếu tiêu đề hay mô tả, trang `ho-so/` cũ hơn dữ liệu |
| Hiển thị | Mở mỗi loại trang ở 3 khổ màn hình: lỗi JavaScript, tệp thiếu, trang trống, ảnh hỏng, cuộn ngang, mã QR |
| Khả năng tiếp cận | Quy tắc WCAG 2.2 AA bằng axe-core; chữ trên nền có hiệu ứng được đo bằng ảnh chụp |
| Tốc độ | Trang đầu trên điện thoại mạng 4G chậm |
| Website thật | Các địa chỉ chính đang mở được |

Chỉ mức **Lỗi** làm lần chạy hiện đỏ. **Cảnh báo** và **Hướng cải thiện** không chặn gì. Phần không kiểm tra được (mất mạng, thiếu axe-core) được ghi riêng, không tính là đạt.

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
| `data` | Mọi hồ sơ trong bản lưu, số hiệu liền mạch từ 0, mỗi số mở đúng danh xưng |
| `routes` | Các trang và đường dẫn cũ: `#the-tanh`, `#hien-vat-NNN`, `#cay-NNN`. Nút Quay lại. Số hiệu không tồn tại |
| `qr` | Mã QR: `/c/NNN`, `/phap-khi/NNN`, `/hien-vat/NNN`, `?c=`, `?p=` (qua `404.html`). Mã QR chưa có trong bản lưu |
| `search` | Ô tìm của danh mục: số, tên, thể tánh, giải nghĩa, loại; bỏ dấu, “đ” = “d”. Hộp tra cứu ở đầu trang: nút kính lúp, phím `/`, số hiệu đi thẳng tới hồ sơ, nhóm kết quả, ↑ ↓ Enter Esc |
| `shell` | Bảng Bộ sưu tập: mở, Esc, bấm ra ngoài, chọn gian, đi tới số hiệu. Menu điện thoại. Đầu trang ban đêm trên phòng 3D. Chiều cao đầu trang 73px trên máy tính |
| `filters` | Chip chỉ hiện khi có dữ liệu. Số kết quả đúng. Kết hợp lọc với tìm |
| `view` | Phiếu / Sổ, ghi nhớ trong `localStorage['tieu-view']` |
| `halls` | Mỗi gian 50 pháp khí, phím ← → |
| `record` | Kệ ngắt khổ. Trước / sau. Video Thầy đọc kệ. Khung ảnh khi chưa có ảnh |
| `media` | Dùng dữ liệu giả: ảnh Drive, ảnh xoay 360°, mô hình xoay mọi phía (lật miệng, đáy; hỏng thì về ảnh xoay), Sketchfab, Vimeo, .glb, link ngoài, chặn `javascript:`. Bộ tiêu lấy từ cột N, nhóm chức năng từ cột O, một cây nhiều nhóm |
| `indexes` | Kệ, Bộ, Lưu trữ: số dòng và số liệu |
| `meta` | Tiêu đề trang, mô tả |
| `nav` | Bỏ qua điều hướng. Giữ vị trí cuộn sảnh. Không cuộn ngang ở 1440 / 820 / 390 |
| `motion` | Giảm chuyển động |
| `print` | Kiểu in |
| `dongbo` | Dữ liệu trực tiếp về khi đang xem: cây mới chưa có trong bản lưu vẫn mở được, video đang phát không bị ngắt, ô `#REF!` coi như trống |
| `live` | Đọc Google Sheets thật, có rơi về bản lưu |

Các phần khác chặn Google Sheets để dữ liệu cố định.

Lỗi có sẵn từ trước, nếu có, được in là `KNOWN` và không chặn cổng; khi đã sửa thì in `FIXED`. Hiện không còn lỗi nào trong danh sách này (xem cuối tài liệu).

## Cổng 2 · Phòng 3D: `tools/check-3d.cjs`

```bash
node tools/check-3d.cjs 8774
```

Phải ra ALL PASS.

Ba phần thêm ngày 24/12/2026: `lifecycle` (tách từ `explore`: thoát khám phá, chạm giữa đường bay), `tint` (đổi màu phòng), `calm` (chữ và nút tự mờ), `steps` (khám phá: nút, chạm cây kế bên, đổi vòng, mở hồ sơ), `speed` (bấm cây tiêu: máy quay trôi tới, không xoáy).

Chạy trọn bộ mất khoảng 15 phút. Trên máy ảo không có GPU, trình duyệt thử đôi khi bị đóng giữa chừng sau thời gian dài, báo “Target page, context or browser has been closed”. Khi đó, chạy lại riêng phần bị dừng, ví dụ `--only explore`.

## Cổng 2b · Kiểu hiển thị phòng 3D: `tools/check-3d-style.cjs`

Thêm ở giai đoạn 1. Lệnh này ghi lại kiểu tính toán của mọi phần tử trong `#v-3d`, ở 3 khổ màn hình × 3 trạng thái (toàn cảnh, đã chọn pháp khí 027, khám phá gian I), rồi so với mốc.

```bash
node tools/check-3d-style.cjs 8774 check shots/3d-style.json
```

Mốc được ghi trên mã chưa sửa bằng `save`. Lệch một thuộc tính là báo lỗi. Ngoại lệ duy nhất là chiều cao khung 3D, được phép đổi theo đầu trang (thay đổi số 4 đã duyệt ngày 22/12/2026). Thêm `--strict` để so cả chiều cao.

**Từ 24/12/2026 phòng 3D dùng chung màu, phông và mép lề với toàn web, nên mốc cũ không còn đúng: muốn dùng lại lệnh này thì ghi mốc mới bằng `save` trước.**

Mốc được ghi lại một lần ở giai đoạn 1, ngày 22/12/2026, sau khi duyệt: trên máy tính bảng (820px), đầu trang mới chỉ còn một dòng (61px thay vì 129px), nên khung 3D cao thêm 68px. Ngoài chiều cao đó, không thuộc tính nào trong `#v-3d` thay đổi. Mốc cũ được giữ trong thư mục nháp của phiên làm việc, không đưa lên git.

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

Lưu ý về màu: ngày 22/12/2026 phòng 3D đổi sang bản “Ấm 1” (đã duyệt): giữ bảng màu Sacred Zen, chỉ cho nền, đá, rãnh, đèn đất, sàn và tường ngả nhẹ sang đỏ rượu. Bản “Đêm khoáng” xanh lam thử trước đó đã được thay. Mốc ảnh trong `shots/site/before/` chụp phòng màu cũ nên không còn dùng để so từng điểm ảnh. Từ đây, mốc ảnh phải chụp lại trên mã đã có màu mới trước khi bắt đầu một giai đoạn.

Lưu ý: ảnh phòng 3D có cả đầu trang chung. Khi đầu trang mới thay vào (giai đoạn 1, thay đổi số 4 và 5 đã duyệt), dải đầu trang sẽ khác. Lúc đó dùng `--top <số px của đầu trang>` để chỉ so phần khung 3D. Việc dùng tham số này phải được ghi rõ trong báo cáo của giai đoạn.

## Lỗi có sẵn ghi nhận ở giai đoạn 0, đã xử lý ở giai đoạn 1

1. Bấm kính lúp từ một trang khác: ô tìm không nhận con trỏ. Nay kính lúp mở hộp tra cứu riêng, con trỏ luôn ở ô nhập. Ô tìm trong danh mục vẫn giữ nguyên.
2. Đổi trang liên tiếp thật nhanh: trình duyệt báo “Transition was skipped”. Nay lời từ chối được bắt lại. Đã thành phép kiểm tra thường trong phần `routes`.
