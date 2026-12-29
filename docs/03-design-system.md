# Hệ thống thiết kế “Dark Mineral – Inner Gold”

> Không gian càng tĩnh,<br>
> Pháp khí càng có tiếng nói

Tên “TS. Trịnh Thắng” luôn nằm trọn trên một dòng: trong chữ hiển thị viết `TS.&nbsp;Trịnh&nbsp;Thắng`.

Cập nhật ở giai đoạn 1 và 2 (22/12/2026), thay cho hệ “Phòng tối” (Darkroom Heritage) trước đây.
Mỗi pháp khí được trình bày như hiện vật trong một phòng đá tối; vàng trầm là ánh sáng bên trong, dùng ít.
Bảng màu đọc từ các bức tranh tham chiếu của chủ website: đen ô liu, xanh sâu thành mảng loang, lõi vàng.
Không dùng: trắng, kem, be, xám lạnh, xanh cyan, đỏ, neon, kính mờ, lớp vân phủ.

Mã nguồn: `assets/ui/tokens.css` và `assets/ui/shell.css` (khung chung: đầu trang, bảng Bộ sưu tập, menu, hộp tra cứu, chân trang),
`assets/site.css` (thân trang), `assets/g3d.css` (phòng 3D, dùng chung biến màu và phông), `assets/app.js` (dữ liệu & hiển thị),
`assets/gallery3d.js` (không gian 3D), `data/snapshot.js` (bản lưu dự phòng).

## 1. Màu sắc

Thân trang (`site.css`, tên biến giữ như cũ):

| Biến | Mã | Vai trò | Tương phản trên #0D0E0A |
|---|---|---|---|
| `--bg` | #0D0E0A | Nền chính (đen ô liu) | |
| `--bg-2` | #13140F | Tủ trưng bày, khung tư liệu | |
| `--bark` | #3A2513 | Nền của **một** nút đặc mỗi màn hình (óc chó), viền vàng trầm mảnh | Chữ 10.0:1 |
| `--tx` | #DCD7CA | Chữ chính | 13.5:1 |
| `--tx-2` | #ABA897 | Chữ phụ | 8.1:1 |
| `--tx-3` | #959384 | Siêu dữ liệu, nhãn phụ | 6.3:1 |
| `--accent` | #C7A447 | Vàng trầm: **chỉ** nhãn danh tính (“Pháp khí số…”), số hiệu, dấu chấm nhỏ. Không làm nền rộng | 8.1:1 |
| `--light` | #0B0C08 | Phòng đọc (Kệ, Bộ, khối kệ trong hồ sơ): nền đen dưới các tầng xanh | |
| `--teal-veil` · `--teal-deep` · `--teal-patch` · `--teal-core` | #0A1417 · #0C181B · #13242A · #172B33 | Ba tầng xanh sâu của phòng đọc: lớp mờ phủ rộng, mảng loang ở rìa, lõi sáng | Chữ phụ 6.1:1, siêu dữ liệu 4.75:1 ở lõi sáng nhất |
| `--cork` | #3A3628 | Đường đứt nét phân mục (trang trí) | |

Khung chung (`ui/tokens.css`): cùng giá trị, tên riêng (`--giay`, `--muc`, `--cham`, `--son`, `--than`…). Nút chính của khung là nền vàng #B08E3A, chữ đen (6.3:1).

Phòng 3D (24/12/2026): **cùng màu, phông và mép lề với toàn web**. Khung giao diện dùng chung biến của `site.css`; màu trong cảnh nằm ở bảng `C` của `gallery3d.js`: nền đúng `--bg`, trụ và ánh sáng là vàng kim đậm (sắc 37–41°, 25/12/2026) trên sàn than trung tính, khác hẳn bản đỏ rượu, không dùng vàng chanh `--accent` trong cảnh vì khi tối đi sẽ ngả xanh. Nút điều khiển theo kiểu menu đầu trang, góc khung 2px. Phòng chiếm trọn màn hình, không đầu trang, không chân trang; lối ra là “← Rời phòng”, về đúng trang vừa đứng. Vào phòng vài giây thì tiêu đề và nút tự mờ đi, hiện lại khi chuột tới gần, chạm hoặc dùng bàn phím. Một công tắc nhỏ không ghi tên cho đổi giữa vàng trầm (mặc định mỗi lần mở trang) và đỏ rượu (bản đầu tiên). Khám phá: đứng ngoài vòng, đối diện từng cây một; chỉ còn vòng đang xem và cây số 0, các vòng khác và chữ số trên sàn ẩn; cây trước mặt sáng nhất và được nhấc nhẹ; tên, hai mũi tên, “Xem hồ sơ” và hàng chấm ở giữa đáy, không khung, không vạch. Số tăng từ trái sang phải khi nhìn từ ngoài vào tâm. Bấm vào cây nào, máy quay giữ hướng đang nhìn và trôi tới (2–6 giây), không lượn vòng quanh phòng, không đảo chiều.

## 2. Chữ

- **Noto Serif Display, viết thường**: tiêu đề lớn (sảnh, các trang, danh xưng trong hồ sơ) và số hiệu chờ ảnh trong hốc.
- **Newsreader**: “giọng” của pháp khí: danh xưng trong danh sách, thể tánh, kệ, lời dẫn; logo và khung chung.
- **Be Vietnam Pro 500**: điều hướng, nhãn, nút, số liệu. Nhãn 11–12px viết hoa, giãn chữ .12–.18em.
- Cả hai phông có chân đặt dấu tiếng Việt đúng ở cỡ lớn.
- Số luôn ở dạng **số đứng** (lining).
- Thang cỡ chữ: display 48–128px · title-l 36–64px · title-m 26–36px · lede 20–26px · thân bài 16px · nhãn 11–12px.

## 3. Khoảng cách & lưới

- Thang khoảng cách 8: 4 · 8 · 16 · 24 · 40 · 64 · 104 · 168.
- Chiều rộng tối đa 1320px. Lề hai bên 20–64px, co giãn theo khổ màn hình.
- Danh mục: lưới tự động, ô tối thiểu 232px. Trên điện thoại là 2 cột.

## 4. Thành phần

| Thành phần | Quy tắc |
|---|---|
| Ô pháp khí | Hốc trưng bày: đá tối, viền đồng mảnh phía trên, ánh vàng trầm hắt từ đáy, rìa ngả xanh sâu. Có ảnh thì ảnh nằm gọn trong hốc. **Chưa có ảnh thì chỉ hiện số hiệu** (Noto Serif Display, vàng mờ), không dùng hình minh hoạ thay ảnh thật |
| Danh sách | Dạng sổ đăng ký: số · tên · thể tánh · tư liệu |
| Bộ lọc | Chỉ hiện bộ lọc khi có dữ liệu (hiện có: Tất cả, Có kệ, Có thể tánh). Ảnh/360°/Video/Bộ/Nhóm tự xuất hiện khi Sheet có dữ liệu |
| Tư liệu thị giác | Ảnh và 360° trong **cùng một khung**. 360° là một ô trong dãy ảnh thu nhỏ. Không có dữ liệu thì không có nút |
| Thể tánh & chức năng | Danh sách định nghĩa, ngăn bằng đường mảnh. Chỉ hiện trường có dữ liệu; các trường còn thiếu gom vào một dòng “Hồ sơ đang được bổ sung” |
| Phòng đọc kệ | Nền đen với ba tầng xanh sâu, căn giữa, ngắt khổ theo dòng trống trong Sheet. Video “Thầy đọc kệ” nằm trong phòng này. Không có kệ và video thì không có phòng đọc |
| Nút | Một nút đặc (nền óc chó, viền vàng trầm mảnh, bo tròn hoàn toàn) mỗi màn hình; nút phụ là viền mảnh bo tròn; liên kết là chữ viết hoa gạch chân. Ảnh và tủ trưng bày giữ cạnh vuông; thẻ thông tin bo 12px |
| Sảnh | Một màn hình, một ý: nhãn → tiêu đề → lời dẫn → hai nút. Một vệt sáng dọc ở giữa (chỉ ở đây), nhãn dọc ở mép phải, lời mời cuộn ở đáy |
| Pháp khí số 0 | Màn hình trưng bày riêng: danh xưng trái · hiện vật giữa (chưa có ảnh thì chỉ hiện số 0) · thể tánh và kệ phải |
| Phân mục | Đường đứt nét mảnh màu cork giữa các mục; trong danh sách vẫn dùng đường liền mảnh để dễ dò |
| Chuyển động | Chuyển trang mờ dần (View Transitions), đầu trang đứng yên. Ở sảnh, chữ trôi chậm hơn trang và mờ dần khi cuộn. Cuộn trong trang mượt. Vệt sáng “thở” rất chậm. Người xem tắt chuyển động: tất cả đứng yên Phần Tìm hiểu: chữ rơi từ trên xuống rồi lắng lại, tiêu đề rơi từng chữ, ảnh mở từ trên xuống, khung video lớn dần và lời về Dịch Tâm Thể sáng dần theo độ cuộn; có chuột thì thêm quầng sáng theo con trỏ, ảnh nghiêng nhẹ theo chiều sâu, nút phát hút về con trỏ. Mỗi phần chỉ hiện một lần. Sóng âm (`.ab-wave`): dàn đường song song uốn cùng nhịp sau nội dung, xòe từ đầu cây tiêu trong ảnh rồi băng ngang trang ở chỗ chuyển phần, cuộn nhanh thì dâng cao, mở ra quanh con trỏ, lắng và đứng yên khoảng 4,5 giây sau khi dừng tay. Màn hình chạm: ngón tay thay con trỏ, chạm thì sóng dội lên, dòng ở tầm mắt sáng lên, ảnh phóng dần khi cuộn, sóng lắng sau 8 giây; ảnh Thầy tràn hết bề ngang. Mỗi trang một chi tiết riêng, không lặp lại nhau: trang đầu có quầng sáng tròn vàng trầm quanh chấm vàng, thở chậm 9 giây, mỗi hơi một vòng âm mờ (không cầu vồng, không nét chồng); Bộ sưu tập có đèn soi trong tủ theo con trỏ; **Con trỏ chuột: một quầng sáng tròn vàng mờ dùng chung cho mọi trang (`.cur`), tới chỗ bấm được thì thu lại; tên đang trỏ chuyển vàng, không gạch chân, không trượt; không trang nào có con trỏ riêng**; Lời giới thiệu rơi từng câu và câu đang đọc sáng lên; Lưu trữ có dấu tư liệu lần lượt sáng, dòng gần con trỏ sáng lên; Bộ có ô “Chọn bộ” đi theo trang (trỏ hoặc bấm mở danh sách, có ô tìm); Kệ có bài đang đọc rơi xuống từng câu; Nghe tiêu có dải sóng âm và vòng ngân quanh nút phát. Màn hình chạm: thứ ở tầm mắt tự sáng lên. Trừ ánh sáng ở sảnh, không ai chạm thì đứng yên. |
| Hồ sơ pháp khí | Đầu hồ sơ chỉ ghi “Pháp khí số 003” rồi đến danh xưng. Không lặp lại khối “Số hiệu” cỡ lớn |
| Vùng bấm | Mọi nút, liên kết điều hướng, bộ lọc cao tối thiểu 44px (kể cả trong không gian 3D) |
| Điều hướng trên điện thoại | Một hàng cuộn ngang; mục đang mở luôn được đưa vào khung nhìn, mép còn mục bị che thì mờ dần |
| Không gian 3D | Pháp khí đang chọn: trụ sáng nhất, nhấc lên và có vòng xanh khoáng trên sàn (không chỉ đổi màu). Khi đã chọn, lời dẫn và gợi ý ẩn đi, tiêu đề và công cụ nằm trên nền phẳng. Trên điện thoại, tiêu đề và công cụ nằm trên cảnh 3D, không chồng lên |
| Kệ trên điện thoại | Cỡ chữ 19.5px; dòng dài tự ngắt cân đối (`text-wrap: balance`), không để một chữ lẻ xuống dòng |

## 5. Cấu trúc trang

| Đường dẫn | Nội dung |
|---|---|
| `#` | Sảnh: tiêu đề, số liệu, Pháp khí số 0, danh mục 150 cây tiêu (chia theo khoảng 50 số hiệu; lọc được theo Bộ) |
| `#phap-khi-NNN` | Hồ sơ pháp khí: danh tính → tư liệu thị giác + thể tánh & chức năng → phòng đọc kệ → pháp khí liền kề |
| `#bo` | Thư mục các bộ theo chức năng (Cầu An, Sáng Tác…), lấy từ cột O, một pháp khí có thể thuộc nhiều bộ; thể tánh nằm trong hồ sơ từng pháp khí. `#the-tanh` cũ tự chuyển về đây |
| `#tim-hieu` | Giới thiệu TS. Trịnh Thắng, Dịch Tâm Thể, La Quán Tiêu, trên nền phòng đọc như Kệ và Bộ. Vào thẳng từng phần: `#tim-hieu-thay`, `#tim-hieu-dich-tam-the`, `#tim-hieu-la-quan-tieu`; thanh mục dính dưới đầu trang. Khung YouTube chỉ tải khi bấm phát. Nội dung nằm trong `index.html`, tiểu sử theo tài liệu “Bio Trinh Thang” |
| `#ke`, `#ke-NNN` | Bài kệ, lấy từ cột E. **Mục lục** (nền `#0B0C08`): số hiệu ở cột riêng · danh xưng · câu mở đầu nghiêng; không đếm số bài, số câu; tìm không dấu theo số, tên hoặc câu kệ; xếp theo số hiệu hoặc tên; lọc theo khoảng 50 số hiệu, chỉ hiện khoảng có bài. **Trang đọc** (nền `#0A1518`), theo thứ tự: số hiệu rất lớn như in chìm, tan dần xuống chân → tên bài đứng phía trước số (không vòng, không đường kẻ) → trọn bài, mọi câu cùng một kiểu chữ (câu đầu là câu kệ, không phải tựa: không tách riêng, không chấm vàng), khổ cách khổ bằng khoảng trống → “Nghe cây tiêu này” (bản trong trang NgheTieu thổi bằng cây ấy và video cột K; khung phát chỉ tải khi bấm, mỗi lúc một bản) → thể tánh, giải nghĩa, ứng dụng, bộ → Mở hồ sơ pháp khí → bài trước, bài sau (cũng bằng phím ← →). Từ 900px: hai cột. Dưới 900px: mục lục và trang đọc là hai màn hình, mục lục hai cột chữ từ 640px. Dùng lại thành phần chung, không vẽ riêng: `.title-l`, `.search`, `.go`, `.facts`, `.pager`; bộ lọc đang chọn như thẻ Gian; nút phát như trang Nghe tiêu. Dòng đầu trùng danh xưng chỉ hiện một lần |
| `#nghe-tieu` | Bản nhạc YouTube theo phần (bài hát, tiêu thiền, nội lực), lấy từ trang `NgheTieu`. Khung YouTube chỉ tải khi bấm phát |
| `#phong-nghe` | Phòng nghe: chọn phần, rồi nghe lần lượt từng bản. Ẩn đầu và chân trang, một quầng sáng thở rất chậm sau video. Video không đổi cỡ khi đổi bài hay vào chế độ tĩnh tâm. Không vẽ sóng âm: YouTube không cho website đọc dữ liệu âm thanh, hình giả sẽ gây hiểu nhầm |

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
