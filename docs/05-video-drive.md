# Tự gắn video Thầy đọc kệ từ Google Drive

Thả video vào thư mục Drive video đọc kệ và đặt tên tệp bằng số hiệu. Trong vòng 10 phút, link video tự được ghi vào **cột K** của bảng tính “Tiêu Sách”, và website hiện video trong hồ sơ pháp khí đó. Không cần YouTube.

Script nằm ở [`tools/gan-video-drive.gs`](../tools/gan-video-drive.gs) và chạy trong tài khoản Google của người cài, nên không tốn phí.

## Cài đặt (một lần)

1. Mở bảng tính “Tiêu Sách” → **Tiện ích mở rộng → Apps Script**.
2. Xoá đoạn mã mẫu trong `Mã.gs` (hoặc `Code.gs`), dán toàn bộ nội dung tệp `tools/gan-video-drive.gs` vào, rồi bấm **Lưu** (biểu tượng đĩa mềm).
3. Quay lại bảng tính và tải lại trang. Trên thanh menu xuất hiện mục **Video đọc kệ**.
4. Chọn **Video đọc kệ → Cài đặt lần đầu**. Google sẽ hỏi quyền truy cập Drive và bảng tính: chọn tài khoản → *Nâng cao* → *Đi tới … (không an toàn)* → **Cho phép**. Đây là script của chính bạn nên Google mới hiện cảnh báo này.
5. Chạy lại **Cài đặt lần đầu** một lần nữa nếu lần đầu chỉ hiện bảng hỏi quyền. Khi xong, bảng tính báo “Đã cài đặt xong” kèm link thư mục.

Script theo dõi thư mục video có sẵn ghi ở dòng `thuMucCho` đầu script (hiện là
[thư mục video đọc kệ](https://drive.google.com/drive/folders/1qBoSUZjcFFv6YF5fNgAPrBEND5lT7TDg)) và tạo thêm hai thư mục con trong đó:

```
<thư mục video>/   ← thả video thẳng vào đây
├── Đã gắn/        ← video đã ghi vào cột K
└── Cần xem lại/   ← video chưa gắn được, xem lý do ở trang NhatKyVideo
```

cùng trang **NhatKyVideo** trong bảng tính để ghi lại mọi việc.

### Thư mục của công ty và dung lượng Drive

Video tính vào dung lượng của ai phụ thuộc vào **loại thư mục**, không phụ thuộc vào ai tạo thư mục:

| Thư mục nằm ở | Video tính dung lượng của |
|---|---|
| **Drive dùng chung** (Shared drives) của công ty | Công ty. Không tốn Drive cá nhân |
| “Drive của tôi” của một người khác, được chia sẻ cho bạn (“Được chia sẻ với tôi”) | **Người tải video lên**, tức là vẫn tốn Drive của bạn |

Khi chạy Cài đặt lần đầu, script cho biết thư mục thuộc loại nào. Nếu là Drive dùng chung, cần thêm hai điều:
- Tài khoản cài script phải là thành viên của Drive dùng chung với vai trò **Quản lý nội dung** hoặc **Người quản lý**, để tạo thư mục con, di chuyển video và đổi chia sẻ.
- Drive dùng chung phải cho phép chia sẻ tệp với người ngoài công ty. Nhiều công ty tắt quyền này. Khi đó script không mở được chia sẻ “Bất kỳ ai có đường liên kết”, website không phát được video, và video sẽ vào “Cần xem lại” kèm lý do. Cần nhờ quản trị viên Google Workspace của công ty bật quyền này.

Muốn đổi thư mục: dán link thư mục mới vào `thuMucCho`, lưu, rồi chạy lại Cài đặt lần đầu. Để trống `thuMucCho: ''` thì script tự tạo thư mục “Video đọc kệ (La Quán Tiêu)/Chờ gắn” trong Drive của người cài.

Người cài nên là chủ bảng tính, và phải là **chủ hoặc người có quyền chỉnh sửa** thư mục video. Script chạy dưới tên người cài: nếu người cài không có quyền chia sẻ một video (ví dụ video do người khác tải lên và chủ thư mục chặn chia sẻ lại), video đó sẽ vào “Cần xem lại”.

## Dùng hằng ngày

1. Đặt tên video **bắt đầu bằng số hiệu trên website** (cột P), phần sau tuỳ ý:
   - `4.mp4`, `004.mp4`, `4 Tiêu bốn.mov` → pháp khí số 4
   - `0.mp4` → Shaku Hachi
2. Tải video vào **thư mục video** (bằng máy tính hoặc ứng dụng Google Drive trên điện thoại). Không thả vào hai thư mục con.
3. Đợi tối đa 10 phút, hoặc chọn **Video đọc kệ → Gắn video ngay** để chạy liền.

Mỗi video được gắn, script sẽ:
- mở chia sẻ **“Bất kỳ ai có đường liên kết đều có thể xem”** (website cần quyền này để phát video);
- ghi link vào cột K đúng dòng có số hiệu đó;
- chuyển video sang **Đã gắn**.

Website đọc bảng tính mỗi lần có người mở trang, nên video hiện ngay. Sau khi tải lên, Google Drive cần vài phút để xử lý video. Nếu website báo video chưa phát được, đợi một lúc rồi mở lại trang.

## Khi video nằm ở “Cần xem lại”

Xem cột **Kết quả** ở trang NhatKyVideo:

| Lý do | Cách sửa |
|---|---|
| Tên tệp phải bắt đầu bằng số hiệu | Đổi tên tệp, chuyển lại vào thư mục video |
| Không có pháp khí số … | Kiểm tra số hiệu ở cột P; pháp khí phải đã có tên ở cột C |
| Cột K của số … đã có link | Script không ghi đè. Muốn thay video cũ: xoá ô K của pháp khí đó, rồi chuyển video mới về thư mục video |
| Không phải tệp video | Chỉ nhận tệp video (mp4, mov, m4v, webm…) |

## Tắt hoặc đổi

- **Tắt chạy tự động:** Video đọc kệ → Tắt chạy tự động. Chạy Cài đặt lần đầu để bật lại.
- **Đổi chu kỳ chạy:** sửa `soPhut` ở đầu script (1, 5, 10, 15 hoặc 30), lưu, rồi chạy lại Cài đặt lần đầu.
- Có thể đổi tên hoặc di chuyển thư mục video trong Drive; script nhận thư mục theo mã nên vẫn chạy đúng.
