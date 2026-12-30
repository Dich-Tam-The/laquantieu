# Hướng dẫn cập nhật bảng tính “Tiêu Sách”

Website đọc trực tiếp Sheet1 của bảng tính mỗi khi có người mở trang. Điền vào Sheet là website đổi theo, không cần sửa mã nguồn.

Bảng tính phải giữ chế độ chia sẻ **“Bất kỳ ai có đường liên kết đều có thể xem”**. Nếu tắt chế độ này, website chỉ hiển thị bản lưu dự phòng.

## Các cột

| Cột | Nội dung | Ai điền |
|---|---|---|
| A | Số thứ tự gốc. Có thể để trống ở dòng mới | Người quản trị |
| B | Ngày | Người quản trị (website chưa dùng) |
| C | **Tên pháp khí**. Dòng có tên mới hiện trên website | Người quản trị |
| D | Thể tánh | Người quản trị |
| E | Kệ. Xuống dòng bằng Ctrl+Enter; để một dòng trống giữa hai khổ | Người quản trị |
| F | Giải nghĩa | Người quản trị |
| G | Chức năng / Ứng dụng: chỉ ghi điều riêng của cây mà tên nhóm ở cột O chưa nói | Người quản trị |
| H | Ghi chú | Người quản trị |
| I | Mã web, dùng cho QR | **Tự động** |
| J | Link ảnh. Nhiều ảnh cách nhau bằng dấu cách hoặc xuống dòng; ảnh đầu là ảnh chính | Người quản trị |
| K | Link video Thầy đọc kệ (YouTube, Google Drive) | Người quản trị |
| L | Link 360° (Sketchfab, Polycam, Kuula, Momento360, Matterport, Vimeo, YouTube, .glb) | Người quản trị |
| M | Trạng thái: còn thiếu gì | **Tự động** |
| N | **Bộ tiêu** (ví dụ `Thiên Thư`, `La Bình`), gõ tay. Một cây thuộc nhiều bộ thì cách nhau bằng dấu `;`. Hiện ở phần “Bộ tiêu” của trang Theo bộ | Người quản trị |
| O | **Nhóm chức năng**, hiện ở phần “Nhóm chức năng” của trang Theo bộ. **Tự lọc từ cột G** (xem “Tự xếp nhóm chức năng” bên dưới), gõ tay đè lên được. Tên bộ tiêu ghi ở cột N, không ghi ở đây. Một cây có thể thuộc nhiều nhóm, cách nhau bằng dấu `;` (ví dụ `Cầu an; Chữa lành`) và có mặt ở từng nhóm. Viết hoa hay thường đều được, nhưng dấu phải giống nhau | Người quản trị |
| P | Số hiệu trên website: Tú Ban Tiêu = 0, các cây khác 1, 2, 3… Như Hạ mang số 190, Lôi Vũ Tuỳ Phong 191; các cây khác theo thứ tự dòng và chừa hai số đó; cây thêm mới ở cuối bảng nhận số kế tiếp | **Tự động** |

Ba cột tự động (I, M, P) được bảo vệ ở chế độ cảnh báo: gõ vào sẽ hiện thông báo nhắc.

## Quy tắc

1. **Chỉ thêm dòng mới ở cuối bảng.** Không chèn vào giữa, không sắp xếp hay xoá dòng. Số hiệu (cột P) và mã QR (cột I) tính theo thứ tự dòng, nên chèn hoặc xoá sẽ làm số và QR của các dòng phía sau bị lệch.
2. **Ảnh và video trên Google Drive** phải chia sẻ “Bất kỳ ai có đường liên kết”, nếu không website không hiển thị được.
3. Bộ lọc **Có ảnh**, **Có 360°**, **Có video** và **Bộ** tự xuất hiện trên website khi có ít nhất một pháp khí được điền cột tương ứng.
4. Đường dẫn QR của mỗi pháp khí: `https://dich-tam-the.github.io/laquantieu/c/<Mã web>`, ví dụ `…/c/004`.

5. Thể tánh, giải nghĩa, ứng dụng, ghi chú, kệ **để trống thì website bỏ hẳn phần đó**, không ghi “chưa có”.
6. **Không ghi ai dâng tiêu.** Nếu lỡ có dòng như “cô A dâng” hoặc “Người dâng: …” ở cột F, G, H thì website và bản lưu tự bỏ dòng đó. Bảng tính chia sẻ công khai, nên vẫn cần xoá trong Sheet.

## Kiểu chữ trên website

Trong Sheet gõ hoa hay thường đều được, website tự hiện theo một kiểu. Chữ trong Sheet không bị sửa.

| Nội dung | Kiểu trên website | Ví dụ |
|---|---|---|
| Tên pháp khí, thể tánh, bộ, tên bài, tên phần | Viết Hoa Đầu Mỗi Từ | `bản nguyệt TIÊU` → Bản Nguyệt Tiêu |
| Giải nghĩa, ứng dụng, ghi chú, nhóm chức năng, giới thiệu | Hoa chữ đầu mỗi dòng, phần sau giữ như đã gõ | `chữa lành bằng âm thanh` → Chữa lành bằng âm thanh |
| Kệ, lời bài hát | Hoa chữ đầu mỗi dòng, phần sau giữ như đã gõ | |

Đoạn văn gõ hoa toàn bộ thì website vẫn hiện hoa toàn bộ, vì không tự biết chữ nào là tên riêng.

## Tự xếp nhóm chức năng (trang “TuKhoaBo”)

Mỗi ô ở cột O có công thức dò từ khoá trong cột G. Trang `TuKhoaBo` ghi mỗi nhóm một dòng: cột A tên nhóm, cột B các từ khoá cách nhau bằng dấu phẩy. Cột C (số cây) và D (mẫu dò) tự tính, không gõ vào.

- Thêm từ khoá: ghi vào cột B. Thêm nhóm: ghi vào dòng trống tiếp theo (tới dòng 30). Đổi tên nhóm ở cột A thì mọi cây đổi theo, trừ các ô đã gõ tay.
- Không phân biệt hoa thường, nhưng dấu phải giống; chữ có hai cách đặt dấu thì ghi cả hai (`tịnh hóa, tịnh hoá`).
- Tự chọn nhóm cho một cây: gõ đè vào ô cột O; xoá trắng ô thì cây đó không thuộc nhóm nào. Muốn tự động lại: chép ô cột O của cây khác vào.
- Công thức có sẵn tới dòng 1000 của Sheet1. Công thức chỉ dò chữ, không hiểu nghĩa: thêm từ khoá xong nên xem lại cột O.

## Ảnh xoay 360° (trang “Anh360”)

Ngoài link 360° ở cột L, mỗi pháp khí có thể có **góc nhìn xoay 360° ghép từ ảnh chụp**: chụp một loạt ảnh quanh hiện vật, dán link vào trang “Anh360”, website tự ghép lại để người xem kéo ngang mà xoay.

Trang `Anh360` đã được tạo sẵn trong bảng tính (21/12/2026) với 157 dòng (nay script tự thêm khi có cây mới), tên ở cột B dẫn tới thư mục ảnh của từng cây.

**Tự động tạo trang và thư mục (cài một lần, trên máy tính):** script [`tools/anh360-apps-script.gs`](../tools/anh360-apps-script.gs) gắn vào bảng tính “Tiêu Sách”. Khi Sheet1 có tiêu mới (có tên ở cột C), script tự tạo thư mục “Số hiệu – Tên” trên Drive và thêm một dòng vào trang `Anh360`, tên ở cột B dẫn tới thư mục đó. Chưa có trang `Anh360` thì script tự tạo. Đổi tên tiêu ở Sheet1 thì tên thư mục và tên trong trang `Anh360` đổi theo. Script không xoá thư mục hay dòng nào, và không sửa link ảnh đã điền tay.

**Tự điền link ảnh:** thả ảnh xoay vào thư mục của cây, script điền vào Ảnh 1 … Ảnh 36 theo thứ tự chụp.
- **Không cần đặt tên ảnh.** Thứ tự lấy theo số máy ảnh tự đặt (`IMG_5648`, `IMG_5649`…); tên lộn xộn thì theo thứ tự tải lên. Mỗi cây chỉ thả đúng một vòng ảnh, chụp lần lượt theo một chiều.
- Đã có từ 8 ảnh dựng sẵn (`01.jpg`, `Xoay 01.jpg`…) thì script chỉ dùng các ảnh đó.
- Nhiều hơn 36 ảnh thì lấy 36 ảnh cách đều.
- **Thư mục có video:** thả video quay trọn một vòng bàn xoay vào cùng thư mục. Cột AP ghi “Có video”, cột D ghi “có video chờ dựng” cho tới khi đủ 36 ảnh. Script không tự cắt video: ảnh xoay phải được dựng riêng, đặt tên toàn số (`01.webp` … `36.webp`) hoặc `Xoay 01.jpg` … `Xoay 36.jpg`. Khi có video, ảnh máy ảnh như `IMG_5648.jpg` được coi là ảnh tham chiếu và không điền vào dãy xoay.
- **Ảnh hai đầu tiêu:** thả vào thư mục con **Hai đầu** trong thư mục của cây (script tự tạo), không cần đặt tên. Script thêm link vào cuối cột J của Sheet1 để hồ sơ hiện ảnh, và cột AQ ghi “Đủ hai đầu” hoặc “Thiếu một đầu”. Cột J đang trống thì ảnh xoay đầu tiên được đặt làm ảnh chính; chưa có ảnh xoay thì script chờ. Xoá link khỏi cột J thì script không thêm lại ảnh đó.
- Dòng đã có link điền tay thì script để yên. Muốn script điền lại thì xoá trắng các ô ảnh của dòng đó.
- Script xem 25 thư mục mỗi 10 phút, nên có thể mất hơn một giờ mới tới lượt. Muốn có ngay: menu **Ảnh 360 → Đồng bộ… ngay** (lần đầu có thể phải chọn hai lần vì script còn tạo thư mục con).

**Máy tự dựng từ 12 ảnh:** thả đúng **12 ảnh** quanh thân vào thư mục của cây (chụp lần lượt theo vạch bàn xoay, ảnh đầu có hàng lỗ bấm quay thẳng vào máy), và 2 ảnh hai đầu vào thư mục con **Hai đầu** (hàng lỗ bấm hướng lên trên ảnh; hoặc để chung thành ảnh 13, 14). Script ghi cây đó vào trang `HangCho360`; workflow “Dựng ảnh 360” trên GitHub ([`anh-360.yml`](../.github/workflows/anh-360.yml), chỉ chạy trên `main`) tách nền, khử bóng, dựng 36 góc và mô hình Phòng 3D; xong thì script điền link vào trang Anh360 và cột J, L của Sheet1. Link điền tay được giữ nguyên. Cột “Trạng thái” của `HangCho360` cho biết cây đang ở bước nào. Muốn làm lại: thay ảnh trong thư mục. Tổng hợp các lỗi đã gặp, cách chữa, cách chấm điểm và dựng lại cây cũ: [`docs/06-anh-360.md`](06-anh-360.md).

**Chữ tên trên thân tiêu:** áp dụng cho mọi cây, không cần thư mục ảnh riêng cho phần chữ.

- Khi chụp: trong 12 ảnh có một ảnh chữ tên quay thẳng vào máy, lấy nét vào chữ. Vệt bóng đèn không đè lên chữ; nếu bị đè thì dời đèn sang bên trước khi chụp cả vòng rồi giữ nguyên đèn và máy cho đủ 12 ảnh.
- Khi dựng, máy tự làm: căn độ cao từng ảnh (thân cong nên cùng một chữ nằm cao thấp khác nhau), lấy nét chữ từ ảnh rõ nhất thay vì trộn nhiều ảnh, tránh chỗ dính bóng, giữ đúng màu và độ sáng của tiêu sẫm. Mô hình Phòng 3D dùng chung bản vân này.
- Trước khi đưa một cách dựng mới lên website: so chữ tên với ảnh chụp gốc ở vài góc, chữ phải đọc được như trong ảnh gốc.

**Vân và đốt phải đúng như cây thật:** áp dụng cho mọi cây.

- Khi chụp: máy đặt ngang tầm giữa thân tiêu, giữ nguyên máy suốt 12 ảnh.
- Khi dựng, máy tự làm: tính góc nhìn chếch ở đỉnh và gốc (vòng đốt trong ảnh hơi võng) để vòng đốt liền, không gãy khúc; chỉ làm nét nhẹ để vân không bị xoăn.
- Trước khi đưa một cách dựng mới lên website: đặt cạnh ảnh chụp cùng góc, so vòng đốt và vân ở gần miệng, giữa thân và gần gốc.

**Dáng cong phải đúng như cây thật:** áp dụng cho mọi cây.

- Cây cong đứng trên đế sẽ tự nghiêng, có cây tới 15°. Cứ đặt tự nhiên cho vững, không cần kê cho thẳng.
- Khi dựng, máy tự làm: xoay cả hình cho đứng (không xô ngang từng hàng), để độ cong, vòng đốt, miệng và gốc đúng như ảnh gốc. Gốc cây cong vì vậy hơi nghiêng trên trang, đúng dáng thật. Mọi góc xoay dùng chung một chiều cao, tiêu không dài ra ngắn lại khi xoay. Mô hình Phòng 3D cũng theo dáng này.
- Trước khi đưa một cách dựng mới lên website: xoay ảnh gốc cho thân đứng rồi đặt cạnh ảnh dựng cùng góc, so độ cong, độ nghiêng của vòng đốt và gốc.

**Đang dùng bản script cũ:** thay cả tệp `appsscript.json` (thêm quyền `script.external_request`), dán đè toàn bộ tệp mới rồi chạy lại `anh360CaiDat` một lần (lịch chạy đã đổi tên hàm).

1. Mở bảng tính → **Tiện ích mở rộng → Apps Script**.
2. Bấm **+** cạnh “Tệp” → **Tập lệnh**, đặt tên `Anh360`, xoá nội dung mẫu, dán toàn bộ tệp script, bấm **Lưu**.
   Nếu khi chạy báo không có quyền: vào **Cài đặt dự án** (bánh răng) → bật “Hiển thị tệp kê khai appsscript.json”, mở tệp `appsscript.json` và thay nội dung bằng [`tools/appsscript.json`](../tools/appsscript.json) (nếu tệp đã có danh sách `oauthScopes` của script khác thì chỉ thêm các dòng còn thiếu), rồi Lưu.
3. Chọn hàm `anh360CaiDat` trên thanh công cụ → **Chạy** → cấp quyền khi Google hỏi (Google có thể báo “ứng dụng chưa được xác minh”: bấm Nâng cao → Đi tới… vì đây là script của chính bạn).

Sau đó script chạy mỗi khi bảng tính thay đổi và 10 phút một lần; trên bảng tính có thêm menu **Ảnh 360 → Đồng bộ… ngay**. Không cần nhập tệp `docs/bang-anh-360.xlsx` nữa (tệp này vẫn dùng được nếu muốn xem trước cấu trúc).

| Cột | Nội dung | Ai điền |
|---|---|---|
| A | Số hiệu trên website (Tú Ban Tiêu = 0), theo cột P của Sheet1 | Script tự thêm dòng mới |
| B | Tên pháp khí (chỉ để dễ nhìn) | Người quản trị |
| C | Số ảnh | **Tự động** |
| D | Trạng thái: chưa có ảnh / cần thêm ảnh / xoay được 360°, kèm có hay chưa có mô hình 3D | **Tự động** |
| E | Chiều xoay: trống hoặc “Phải” = chụp theo chiều kim đồng hồ nhìn từ trên xuống; “Trái” = ngược lại | Người quản trị |
| F → AO | Ảnh 1 … Ảnh 36, đúng thứ tự chụp, không để trống ô giữa dãy. Một ô có thể chứa nhiều link cách nhau bằng dấu cách | Script tự điền từ thư mục, hoặc người quản trị |

- Cần **ít nhất 8 ảnh** (mỗi lần xoay 45°); nên chụp **36 ảnh** (mỗi lần 10°) với máy ảnh cố định trên chân, hiện vật đặt trên bàn xoay, ánh sáng và khung hình không đổi.
- **Thư mục ảnh** tạm nằm trên Drive cá nhân (từ 25/12/2026, vì Drive dùng chung của công ty hết dung lượng): [La Quán Tiêu – Ảnh 360](https://drive.google.com/drive/folders/1STMs-DsxaUyY2n5lQc9NRW2z217cuEGO). Mỗi cây có một thư mục con “Số hiệu – Tên”, do script tự tạo; tên ở cột B trang Anh360 dẫn tới đúng thư mục của cây đó. Script chỉ đọc một thư mục gốc, nên ảnh thả vào thư mục [Ảnh 360](https://drive.google.com/drive/folders/1G2JaQ-_G3LjcSGqs3K32gmksesgmyIF3) trong Drive dùng chung lúc này sẽ không được nhận; đừng xoá thư mục đó vì ảnh hai đầu của cây 045 trên website vẫn lấy từ đấy. Muốn đổi lại: sửa `ROOT_FOLDER_ID` ở đầu script `Anh360` rồi bấm **Lưu**.
- Nên thu nhỏ ảnh còn cạnh dài khoảng 1600 px.
- **Cách nhanh hơn, từ video:** quay một vòng bàn xoay rồi chạy [`tools/xoay360/xoay.py`](../tools/xoay360/xoay.py). Script lấy 36 góc cách đều, tách nền, chỉnh màu theo ảnh chụp cùng cây và lưu vào `assets/360/<số hiệu 3 chữ số>/`. Sau khi ảnh đã lên website mới dán link (`https://dich-tam-the.github.io/laquantieu/assets/360/066/01.webp` …) vào trang Anh360.
- **Xem mọi phía:** cây đã có mô hình `assets/360/<số>/mo-hinh.glb` ở cột L thì ô **360°** trong hồ sơ là mô hình: kéo ngang để xoay quanh thân, kéo dọc (hoặc bấm **Miệng · Thân · Đáy**) để lật xem hai đầu. Hai mặt cắt lấy từ 2 ảnh hai đầu; cây chưa có 2 ảnh này thì chỉ nghiêng được. Vì đã lật xem được nên cây có mô hình không hiện riêng các ảnh Drive ở cột J, chỉ hiện ảnh dựng sẵn; link trong Sheet vẫn giữ nguyên. Ảnh cần chụp lại: trang `CanChupLai` của bảng tính, xem [`docs/05-can-chup-lai.md`](05-can-chup-lai.md). Mặt cắt bị lệch thì làm lại bằng [`tools/xoay360/hai-dau.py`](../tools/xoay360/hai-dau.py) (chạy sau `mo-hinh.py`, kể cả sau `--chi-van`).
- **Nhìn suốt lòng ống:** `hai-dau.py` tự ghi viền lòng ống vào mô hình khi có đủ hai đầu (`--long`: chỉ làm lại viền); khung xem khoét hai đầu theo viền đó và dựng thành trong uốn theo thân, hai đầu hở thật. Không có nguồn sáng đặt sẵn trong ống: trình xem chụp ánh sáng quanh chỗ cây đứng (Phòng 3D: chính căn phòng; hồ sơ: một gian nhỏ cùng màu), nhìn qua ống là thấy không gian đó. Đoạn thành ống gần mắt giữ nguyên ảnh chụp thật của mặt cắt; phần sâu chỉ thêm ánh sáng lọt vào từ đầu kia và các lỗ bấm, đầu kia là khoảng nền mờ với một vành lưỡi liềm ở mép dưới, chỉnh theo ảnh chụp suốt ống thật (044, 097, 186). Vị trí lỗ bấm nằm trong mô hình (`extras.haiDau.lo`), máy tự ghi khi dựng. Ống cong nhiều (000, 048, 134) thì không thấy đầu kia, chỉ thấy ánh hắt.
- **Trong Phòng 3D:** bấm vào một cây, rồi bấm "Xem riêng cây này" (hoặc chạm lần nữa vào cây): máy quay đi tới trước mặt cây, phòng lắng tối, cây đứng yên tại chỗ. Kéo ngang để đi quanh cây, kéo xuống / lên để nhìn vào miệng / đáy và suốt lòng ống, cuộn hoặc chụm để tới gần; "Trở về phòng" hoặc Esc thì lùi về chỗ cũ (`assets/xem-rieng.js`; lòng ống dùng chung với hồ sơ ở `assets/long-ong.js`)
- **Ảnh suốt ống:** thả 2 ảnh vào thư mục con “Suốt ống” của cây, ảnh nhìn từ miệng trước, từ đáy sau. Hướng đầu kia về cửa sổ hoặc tờ giấy trắng được chiếu sáng, máy thẳng tâm lỗ, lấy nét vào thành trong, đừng để vòng sáng cháy loá. Cột AR trang Anh360 ghi đủ hay thiếu. Máy chưa tự dùng các ảnh này khi dựng.
- Cây chưa có mô hình mà đủ ảnh thì hồ sơ hiện ô **360°** đầu tiên: ảnh tự xoay chậm một vòng, người xem kéo ngang hoặc bấm phím ← → để xoay. Pháp khí đó cũng được tính vào bộ lọc **360°**.

## Nghe tiêu (trang “NgheTieu”)

Trang **Nghe tiêu** (`…/laquantieu/#nghe-tieu`) đọc từ một trang riêng trong bảng tính, tên đúng là `NgheTieu` (viết liền, không dấu). Hàng 1 là tiêu đề, mỗi hàng sau là một bản nhạc:

| Cột | Tiêu đề ở hàng 1 | Nội dung |
|---|---|---|
| A | Phần | `Bài hát`, `Tiêu thiền`, `Dâng tiêu` hoặc `Nội lực`. Để trống thì lấy theo dòng phía trên. Ba tên `Bài hát`, `Tiêu thiền`, `Nội lực` hiện trên web bằng tên đầy đủ (“Bài hát Thầy sáng tác cùng tiêu”…). Mọi tên khác thành một phần riêng ở cuối trang |
| B | Tên bài | Có thể để trống nếu cột F đã ghi cây tiêu: website lấy tên cây tiêu làm tên |
| C | Link YouTube | Bắt buộc. Link một video hoặc cả danh sách phát |
| D | Giới thiệu | Không bắt buộc. Tối đa 2 dòng ngắn thì hiện ngay dưới tên bài; dài hơn thì thu gọn, bấm mới mở |
| E | Lời bài hát | Không bắt buộc. Luôn thu gọn, bấm mới mở. Xuống dòng bằng Ctrl+Enter |
| F | Số hiệu pháp khí | Không bắt buộc. Số hiệu (`12`) hoặc danh xưng (`Thủy Liên Tiêu`): hiện liên kết tới hồ sơ cây tiêu đó. Tên phải đúng như trong Sheet1, kể cả dấu; chưa có trong Sheet1 thì website giữ nguyên chữ đã ghi, không tự thay bằng tên gần giống, và tự nối khi Sheet1 có tên đó. Cây ngoài bộ sưu tập không cần link, báo cáo kiểm tra không nhắc |
| G | Thầy gợi ý | Không bắt buộc. Chọn `Có`: bài vào mục “Bản Thầy gợi ý” ở cửa phòng nghe |

- Tiêu đề cột B và C phải giữ nguyên “Tên bài” và “Link YouTube”, vì website dựa vào đó để nhận đúng trang.
- Sửa xong, tải lại trang web hoặc rời tab rồi quay lại là thấy (Google có thể chậm vài phút). Đang phát nhạc thì web chờ, không đổi giữa bài.
- Thứ tự trên website theo thứ tự dòng trong bảng; ở đây được phép sắp xếp, chèn và xoá dòng.
- Video YouTube để **Công khai** hoặc **Không công khai (Unlisted)**, và phải cho phép nhúng. Video **Riêng tư** không phát được.
- Mục “Nghe tiêu” chỉ hiện trên menu khi đã có ít nhất một bản nhạc.
- **Phòng nghe** (`#phong-nghe`): không gian nghe riêng, mỗi lúc một bài, hết bài tự sang bài kế trong cùng phần, theo thứ tự dòng trong bảng. Lời hiện bên cạnh video. Có nút phát, tua, âm lượng, danh sách bài và chế độ tĩnh tâm (chỉ còn video, bấm “Hiện lại phòng” hoặc phím Esc để trở lại). Phòng nghe không có bảng nhập liệu riêng.
- **Riêng từng người nghe:** nút trái tim lưu bài vào “Bài yêu thích”; bài nghe từ 2 lần trong phòng nghe vào “Bài bạn nghe nhiều”. Hai mục này chỉ lưu trong trình duyệt của người nghe, website không nhận được số liệu nào. Liên kết thẳng: `#phong-nghe-bai-hat`, `#phong-nghe-tieu-thien`, `#phong-nghe-noi-luc`.
- Liên kết thẳng tới từng phần: `#nghe-tieu-bai-hat`, `#nghe-tieu-tieu-thien`, `#nghe-tieu-noi-luc`.

## Không gian 3D

Trang **Không gian 3D** (`…/laquantieu/#khong-gian-3d`) dựng một phòng trưng bày tròn: pháp khí số 0 ở trung tâm, mỗi gian 50 cây tiêu là một vòng. Pháp khí chưa có mô hình hiện bằng một trụ đứng đánh dấu vị trí.

Pháp khí có từ 8 ảnh xoay trong trang `Anh360` thì bảng hồ sơ trong phòng có nút **Xoay 360°**, bấm vào xem ngay tại chỗ. Ảnh xoay không tự thành mô hình: trụ chỉ được thay khi có tệp `.glb`.

**Làm từ 12 ảnh (nên dùng, nét hơn video):** chạy [`tools/xoay360/lam-anh.py`](../tools/xoay360/lam-anh.py) với thư mục 12 ảnh và số hiệu; ra đủ 36 góc xoay, ảnh chính diện và mô hình Phòng 3D. Cách chụp ghi ở đầu tệp.

Ảnh chụp thiếu sáng thì máy tự nâng sáng vừa phải, giữ nguyên sắc màu; chụp đủ sáng vẫn đẹp hơn nhiều. Củ rễ lồi lõm mà đáy còn dính mặt đế thì chạy lại với `--got-de` rồi xem lại hình (đã dùng cho cây 179); gốc nhẵn hoặc sẫm màu thì đừng bật, sẽ gọt lẹm vào tiêu.

**Khử bóng đèn:** chạy `xoay.py` với `--lon <thư mục>`, rồi [`tools/xoay360/sach-bong.py`](../tools/xoay360/sach-bong.py) để xoá vết bóng và làm nét 36 góc (`--mau` lấy màu theo ảnh chụp không bóng).

**Mô hình dựng từ video:** sau khi có 36 góc xoay, chạy [`tools/xoay360/mo-hinh.py`](../tools/xoay360/mo-hinh.py) để tạo `assets/360/<số>/mo-hinh.glb`, rồi dán link tệp đó vào cột L. Có ảnh chụp thẳng miệng ống và gốc tiêu thì thêm `--mieng`, `--goc` để hai đầu là mặt cắt thật. Công cụ tự khử vệt đèn trên thân; mô hình cũ chỉ cần thay vân thì thêm `--chi-van`.

Khi cột L của một pháp khí là link trực tiếp tới tệp mô hình `.glb` hoặc `.gltf`, mô hình đó tự thay cho trụ, được dựng đứng và co theo cùng chiều cao. Lưu ý:
- Link phải tải thẳng được tệp, và máy chủ phải cho phép website khác đọc tệp (CORS). Nên lưu mô hình ngay trong kho mã này (ví dụ thư mục `models/`), hoặc trên dịch vụ hỗ trợ CORS. Link Google Drive thường không dùng được.
- Nên nén mỗi mô hình dưới 5 MB để điện thoại tải nhanh.
- Link Sketchfab, Polycam… vẫn hiển thị trong hồ sơ pháp khí, nhưng không đặt được vào phòng 3D.

## Bản lưu dự phòng

`data/snapshot.js` là bản lưu dùng khi không tải được Google Sheets. GitHub tự làm mới bản lưu mỗi ngày lúc 03:17 giờ Việt Nam (workflow “Làm mới bản lưu dữ liệu” trong tab Actions; có thể bấm Run workflow để chạy ngay). Bản lưu chỉ được ghi đè khi dữ liệu mới hợp lệ: có đúng một pháp khí số 0 và số pháp khí không giảm.

Lưu ý: GitHub tự tắt lịch chạy nếu kho mã không có hoạt động nào trong 60 ngày. Khi đó, vào tab Actions và bật lại workflow.
