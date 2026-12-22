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
| G | Chức năng / Ứng dụng | Người quản trị |
| H | Ghi chú | Người quản trị |
| I | Mã web, dùng cho QR | **Tự động** |
| J | Link ảnh. Nhiều ảnh cách nhau bằng dấu cách hoặc xuống dòng; ảnh đầu là ảnh chính | Người quản trị |
| K | Link video Thầy đọc kệ, cho cây có kệ (YouTube, Google Drive). Tự điền khi tải video lên Drive, xem mục “Video và âm thanh” | Người quản trị / **Tự động** |
| L | Link 360° (Sketchfab, Polycam, Kuula, Momento360, Matterport, Vimeo, YouTube, .glb) | Người quản trị |
| M | Trạng thái: còn thiếu gì. Cây có kệ cần video đọc kệ (K); cây chưa có kệ chỉ cần tiếng tiêu (Q) | **Tự động** |
| N | Bộ | Người quản trị |
| O | Nhóm chức năng, cách nhau bằng dấu `;` (tham khảo Sheet2) | Người quản trị |
| P | Số hiệu trên website: Shaku Hachi = 0, các cây tiêu 1, 2, 3… | **Tự động** |
| Q | Link âm thanh tiêu, cho cây không có kệ. Tự điền khi tải lên Drive | Người quản trị / **Tự động** |

Ba cột tự động (I, M, P) được bảo vệ ở chế độ cảnh báo: gõ vào sẽ hiện thông báo nhắc.

## Quy tắc

1. **Chỉ thêm dòng mới ở cuối bảng.** Không chèn vào giữa, không sắp xếp hay xoá dòng. Số hiệu (cột P) và mã QR (cột I) tính theo thứ tự dòng, nên chèn hoặc xoá sẽ làm số và QR của các dòng phía sau bị lệch.
2. **Ảnh và video trên Google Drive** phải chia sẻ “Bất kỳ ai có đường liên kết”, nếu không website không hiển thị được.
3. Bộ lọc **Có ảnh**, **Có 360°**, **Có video**, **Bộ** và **Nhóm chức năng** tự xuất hiện trên website khi có ít nhất một pháp khí được điền cột tương ứng.
4. Đường dẫn QR của mỗi pháp khí: `https://dich-tam-the.github.io/laquantieu/c/<Mã web>`, ví dụ `…/c/004`.

## Ảnh xoay 360° (trang “Anh360”)

Ngoài link 360° ở cột L, mỗi pháp khí có thể có **góc nhìn xoay 360° ghép từ ảnh chụp**: chụp một loạt ảnh quanh hiện vật, dán link vào trang “Anh360”, website tự ghép lại để người xem kéo ngang mà xoay.

Trang `Anh360` đã được tạo sẵn trong bảng tính (21/12/2026) với 157 dòng, số hiệu 0–156, tên ở cột B dẫn tới thư mục ảnh của từng cây.

**Tự động tạo trang và thư mục (cài một lần, trên máy tính):** script [`tools/anh360-apps-script.gs`](../tools/anh360-apps-script.gs) gắn vào bảng tính “Tiêu Sách”. Khi Sheet1 có tiêu mới (có tên ở cột C), script tự tạo thư mục “Số hiệu – Tên” trên Drive và thêm một dòng vào trang `Anh360`, tên ở cột B dẫn tới thư mục đó. Chưa có trang `Anh360` thì script tự tạo. Đổi tên tiêu ở Sheet1 thì tên thư mục và tên trong trang `Anh360` đổi theo. Script không xoá thư mục, dòng hay link ảnh nào.

1. Mở bảng tính → **Tiện ích mở rộng → Apps Script**.
2. Bấm **+** cạnh “Tệp” → **Tập lệnh**, đặt tên `Anh360`, xoá nội dung mẫu, dán toàn bộ tệp script, bấm **Lưu**.
   Nếu khi chạy báo không có quyền: vào **Cài đặt dự án** (bánh răng) → bật “Hiển thị tệp kê khai appsscript.json”, mở tệp `appsscript.json` và thay nội dung bằng [`tools/appsscript.json`](../tools/appsscript.json) (nếu tệp đã có danh sách `oauthScopes` của script khác thì chỉ thêm các dòng còn thiếu), rồi Lưu.
3. Chọn hàm `anh360CaiDat` trên thanh công cụ → **Chạy** → cấp quyền khi Google hỏi (Google có thể báo “ứng dụng chưa được xác minh”: bấm Nâng cao → Đi tới… vì đây là script của chính bạn).

Sau đó script chạy mỗi khi bảng tính thay đổi và 10 phút một lần; trên bảng tính có thêm menu **Ảnh 360 → Đồng bộ… ngay**. Không cần nhập tệp `docs/bang-anh-360.xlsx` nữa (tệp này vẫn dùng được nếu muốn xem trước cấu trúc).

| Cột | Nội dung | Ai điền |
|---|---|---|
| A | Số hiệu trên website (Shaku Hachi = 0), đã điền sẵn 0–156 | Người quản trị thêm dòng mới |
| B | Tên pháp khí (chỉ để dễ nhìn) | Người quản trị |
| C | Số ảnh | **Tự động** |
| D | Trạng thái: chưa có ảnh / cần thêm ảnh / xoay được 360° | **Tự động** |
| E | Chiều xoay: trống hoặc “Phải” = chụp theo chiều kim đồng hồ nhìn từ trên xuống; “Trái” = ngược lại | Người quản trị |
| F → AO | Ảnh 1 … Ảnh 36, đúng thứ tự chụp, không để trống ô giữa dãy. Một ô có thể chứa nhiều link cách nhau bằng dấu cách | Người quản trị |

- Cần **ít nhất 8 ảnh** (mỗi lần xoay 45°); nên chụp **36 ảnh** (mỗi lần 10°) với máy ảnh cố định trên chân, hiện vật đặt trên bàn xoay, ánh sáng và khung hình không đổi.
- **Thư mục ảnh** nằm trong Drive dùng chung của công ty: [Ảnh 360](https://drive.google.com/drive/folders/1G2JaQ-_G3LjcSGqs3K32gmksesgmyIF3) (không tính vào dung lượng Drive cá nhân). Mỗi cây có một thư mục con “Số hiệu – Tên”, do script tự tạo; tên ở cột B trang Anh360 dẫn tới đúng thư mục của cây đó. Thư mục cũ “La Quán Tiêu – Ảnh 360” trên Drive cá nhân không còn dùng.
- Nên thu nhỏ ảnh còn cạnh dài khoảng 1600 px.
- Khi đủ ảnh, hồ sơ pháp khí hiện ô **360°** đầu tiên: ảnh tự xoay chậm một vòng, người xem kéo ngang hoặc bấm phím ← → để xoay. Pháp khí đó cũng được tính vào bộ lọc **360°**.

## Video và âm thanh

Mỗi cây có **một** tư liệu nghe, tuỳ cây có kệ hay không:

- **Cây có kệ** (cột E có chữ): video Thầy đọc kệ, trong đó đã có tiếng tiêu thổi theo bài kệ → **cột K**.
- **Cây không có kệ**: chỉ có tiếng tiêu (tệp âm thanh, hoặc video quay bằng điện thoại) → **cột Q**.

Phần này độc lập với ảnh 360: thư mục riêng, script riêng [`tools/video-apps-script.gs`](../tools/video-apps-script.gs), menu riêng **Video – Âm thanh**.

**Thư mục:** [video - âm thanh](https://drive.google.com/drive/folders/1RojoWk2Ebs6jyS827fbdxUmrTlR262jJ) trong Drive dùng chung của công ty. Script tự tạo cho mỗi cây một thư mục “Số hiệu – Tên” (đổi tên ở Sheet1 thì tên thư mục đổi theo). Tải tệp vào thư mục của cây; script xem cột E để ghi link vào K hay Q, trong vòng 5 phút. Muốn ngay: menu **Video – Âm thanh → Cập nhật video, âm thanh ngay**.

- **Điền kệ vào cột E trước khi tải video đọc kệ.** Nếu tải trước, link sẽ vào cột Q; khi đó cắt link từ Q dán sang K (script không ghi lại tệp đã có ở K hoặc Q).
- Link mới được thêm xuống dòng sau link đã có; link YouTube gõ tay vẫn giữ nguyên. Website phát link đầu tiên ở cột K.
- Script tự bật chia sẻ “Bất kỳ ai có đường liên kết” cho tệp mới. Nếu Drive dùng chung không cho, thông báo sẽ nói số tệp chưa bật; khi đó bật tay trên Drive (hoặc bật cho cả thư mục video - âm thanh).
- Tải nhầm: xoá tệp trên Drive **và** xoá link trong ô. Chỉ xoá link thì lần quét sau link sẽ được thêm lại.
- Cột M (Trạng thái): cây có kệ báo “thiếu video đọc kệ”; cây chưa có kệ báo “thiếu kệ hoặc tiếng tiêu”, có tiếng tiêu rồi thì không báo thiếu kệ nữa.

Trên website, cây có kệ hiện bài kệ và video đọc kệ; cây không có kệ hiện mục **Tiếng tiêu** thay cho mục kệ. Có thêm bộ lọc **Tiếng tiêu**.

**Cài đặt (một lần, trên máy tính):**

1. Mở bảng tính → **Tiện ích mở rộng → Apps Script**.
2. Bấm **+** cạnh “Tệp” → **Tập lệnh**, đặt tên `Video`, xoá nội dung mẫu, dán toàn bộ tệp [`tools/video-apps-script.gs`](../tools/video-apps-script.gs), bấm **Lưu**. Không sửa tệp `Anh360`.
3. **Cài đặt dự án** (bánh răng) → bật “Hiển thị tệp kê khai appsscript.json”; mở `appsscript.json`, thêm dòng `"https://www.googleapis.com/auth/script.external_request"` vào danh sách `oauthScopes` (xem [`tools/appsscript.json`](../tools/appsscript.json)), bấm Lưu.
4. Chọn hàm `videoCaiDat` → **Chạy** → cấp quyền khi Google hỏi (“kết nối với dịch vụ bên ngoài” là để script đọc danh sách tệp trên Drive).

## Không gian 3D

Trang **Không gian 3D** (`…/laquantieu/#khong-gian-3d`) dựng một phòng trưng bày tròn: pháp khí số 0 ở trung tâm, mỗi gian 50 cây tiêu là một vòng. Pháp khí chưa có mô hình hiện bằng một trụ đứng đánh dấu vị trí.

Khi cột L của một pháp khí là link trực tiếp tới tệp mô hình `.glb` hoặc `.gltf`, mô hình đó tự thay cho trụ, được dựng đứng và co theo cùng chiều cao. Lưu ý:
- Link phải tải thẳng được tệp, và máy chủ phải cho phép website khác đọc tệp (CORS). Nên lưu mô hình ngay trong kho mã này (ví dụ thư mục `models/`), hoặc trên dịch vụ hỗ trợ CORS. Link Google Drive thường không dùng được.
- Nên nén mỗi mô hình dưới 5 MB để điện thoại tải nhanh.
- Link Sketchfab, Polycam… vẫn hiển thị trong hồ sơ pháp khí, nhưng không đặt được vào phòng 3D.

## Bản lưu dự phòng

`data/snapshot.js` là bản lưu dùng khi không tải được Google Sheets. GitHub tự làm mới bản lưu mỗi ngày lúc 03:17 giờ Việt Nam (workflow “Làm mới bản lưu dữ liệu” trong tab Actions; có thể bấm Run workflow để chạy ngay). Bản lưu chỉ được ghi đè khi dữ liệu mới hợp lệ: có đúng một pháp khí số 0 và số pháp khí không giảm.

Lưu ý: GitHub tự tắt lịch chạy nếu kho mã không có hoạt động nào trong 60 ngày. Khi đó, vào tab Actions và bật lại workflow.
