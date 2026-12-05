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
| K | Link video Thầy đọc kệ (YouTube, Google Drive) | Người quản trị |
| L | Link 360° (Sketchfab, Polycam, Kuula, Momento360, Matterport, Vimeo, YouTube, .glb) | Người quản trị |
| M | Trạng thái: còn thiếu gì | **Tự động** |
| N | Bộ | Người quản trị |
| O | Nhóm chức năng, cách nhau bằng dấu `;` (tham khảo Sheet2) | Người quản trị |
| P | Số hiệu trên website: Shaku Hachi = 0, các cây tiêu 1, 2, 3… | **Tự động** |

Ba cột tự động (I, M, P) được bảo vệ ở chế độ cảnh báo: gõ vào sẽ hiện thông báo nhắc.

## Quy tắc

1. **Chỉ thêm dòng mới ở cuối bảng.** Không chèn vào giữa, không sắp xếp hay xoá dòng. Số hiệu (cột P) và mã QR (cột I) tính theo thứ tự dòng, nên chèn hoặc xoá sẽ làm số và QR của các dòng phía sau bị lệch.
2. **Ảnh và video trên Google Drive** phải chia sẻ “Bất kỳ ai có đường liên kết”, nếu không website không hiển thị được.
3. Bộ lọc **Có ảnh**, **Có 360°**, **Có video**, **Bộ** và **Nhóm chức năng** tự xuất hiện trên website khi có ít nhất một pháp khí được điền cột tương ứng.
4. Đường dẫn QR của mỗi pháp khí: `https://dich-tam-the.github.io/laquantieu/c/<Mã web>`, ví dụ `…/c/004`.

## Không gian 3D

Trang **Không gian 3D** (`…/laquantieu/#khong-gian-3d`) dựng một phòng trưng bày tròn: pháp khí số 0 ở trung tâm, mỗi gian 50 cây tiêu là một vòng. Pháp khí chưa có mô hình hiện bằng một trụ đứng đánh dấu vị trí.

Khi cột L của một pháp khí là link trực tiếp tới tệp mô hình `.glb` hoặc `.gltf`, mô hình đó tự thay cho trụ, được dựng đứng và co theo cùng chiều cao. Lưu ý:
- Link phải tải thẳng được tệp, và máy chủ phải cho phép website khác đọc tệp (CORS). Nên lưu mô hình ngay trong kho mã này (ví dụ thư mục `models/`), hoặc trên dịch vụ hỗ trợ CORS. Link Google Drive thường không dùng được.
- Nên nén mỗi mô hình dưới 5 MB để điện thoại tải nhanh.
- Link Sketchfab, Polycam… vẫn hiển thị trong hồ sơ pháp khí, nhưng không đặt được vào phòng 3D.

Mô hình đã có trong kho mã (thư mục `models/`), điền vào cột L:

| Số hiệu | Pháp khí | Link cột L |
|---|---|---|
| 137 | Long Hội Tiêu | `https://dich-tam-the.github.io/laquantieu/models/137-long-hoi-tieu.glb` |

Cách dựng mô hình từ ảnh chụp điện thoại: xem `tools/tieu-360/README.md`.

## Bản lưu dự phòng

`data/snapshot.js` là bản lưu dùng khi không tải được Google Sheets. GitHub tự làm mới bản lưu mỗi ngày lúc 03:17 giờ Việt Nam (workflow “Làm mới bản lưu dữ liệu” trong tab Actions; có thể bấm Run workflow để chạy ngay). Bản lưu chỉ được ghi đè khi dữ liệu mới hợp lệ: có đúng một pháp khí số 0 và số pháp khí không giảm.

Lưu ý: GitHub tự tắt lịch chạy nếu kho mã không có hoạt động nào trong 60 ngày. Khi đó, vào tab Actions và bật lại workflow.
