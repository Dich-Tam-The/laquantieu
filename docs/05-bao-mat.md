# Kiểm tra bảo mật website La Quán Tiêu

Ngày kiểm tra: 15/12/2026. Phạm vi: mã nguồn trong kho, trang đang chạy trên GitHub Pages, bảng tính Google Sheets "Tiêu Sách" mà website đọc dữ liệu, và quy trình GitHub Actions.

## Tóm tắt

| # | Vấn đề | Mức độ | Trạng thái |
|---|--------|--------|------------|
| 1 | Bảng tính "Tiêu Sách" cho **bất kỳ ai có đường dẫn đều sửa được** | Nghiêm trọng | **Cần chủ bảng tính xử lý tay** |
| 2 | Chèn mã độc (XSS) qua cột Video / Ảnh 360° | Cao | Đã sửa trong mã |
| 3 | Chưa có chính sách bảo mật nội dung (CSP) | Trung bình | Đã thêm |
| 4 | Thư viện model-viewer tải từ CDN không có mã băm kiểm tra (SRI) | Thấp | Đã thêm |
| 5 | Header bảo mật bị giới hạn trên GitHub Pages | Thấp | Ghi nhận |
| 6 | GitHub Actions dùng thẻ phiên bản, không ghim mã commit | Thấp | Ghi nhận |
| 7 | Email cá nhân lộ trong lịch sử commit của kho công khai | Riêng tư | Khuyến nghị |

## 1. Bảng tính cho phép người lạ chỉnh sửa (nghiêm trọng)

Khi mở bảng tính mà **không đăng nhập**, Google trả về cấu hình `"editable":true` cho người dùng ẩn danh. Nghĩa là quyền chia sẻ đang là *"Bất kỳ ai có đường liên kết: Người chỉnh sửa"*.

Mã bảng tính (`SHEET_ID`) nằm công khai trong `assets/app.js` và `tools/update-snapshot.mjs`, nên ai xem mã nguồn trang web cũng có đường liên kết. Hậu quả:

- Người lạ có thể sửa, xoá tên, kệ, thể tánh của pháp khí; website hiển thị ngay vì đọc Sheets trực tiếp.
- Kết hợp với lỗi số 2 (trước khi sửa), họ có thể chèn mã chạy trên website.
- Bản lưu dự phòng `data/snapshot.js` chỉ chặn trường hợp *số dòng giảm*; nội dung bị sửa vẫn được chép vào bản lưu hằng đêm.

**Cách xử lý (chủ bảng tính làm trong Google Sheets):**

1. Mở bảng tính → **Chia sẻ** (Share).
2. Ở mục *Quyền truy cập chung*, giữ "Bất kỳ ai có đường liên kết" nhưng đổi vai trò thành **Người xem** (Viewer). Website chỉ cần quyền xem để đọc dữ liệu.
3. Thêm riêng từng người cần nhập liệu bằng email với vai trò *Người chỉnh sửa*.
4. Mở **Tệp → Nhật ký phiên bản → Xem nhật ký phiên bản** để kiểm tra có ai lạ đã sửa chưa; khôi phục nếu cần.

Kiểm tra lại sau khi đổi: mở đường dẫn bảng tính trong cửa sổ ẩn danh, phải thấy chữ "Chỉ xem".

## 2. Chèn mã độc (XSS) qua đường dẫn tư liệu (đã sửa)

Hàm `mediaHTML()` trong `assets/app.js` nhận nguyên giá trị ô Video (cột K) và Ảnh 360° (cột L) khi ô không bắt đầu bằng `http`. Một ô có nội dung như `javascript:…//vimeo` được đưa thẳng vào `<iframe src>` và chạy mã trên tên miền của website. Đã tái hiện được trên bản chạy thử.

Đã sửa:
- Chỉ nhúng đường dẫn bắt đầu bằng `http://` hoặc `https://` (`safeURL`). YouTube và Google Drive vẫn hoạt động vì website tự dựng lại đường dẫn nhúng từ mã video.
- Nhận diện Kuula / Momento360 / Matterport / Vimeo theo **tên miền thật** của đường dẫn, không theo chuỗi con.
- Liên kết "Mở tư liệu" thêm `rel="noopener noreferrer"`.

## 3. Chính sách bảo mật nội dung, CSP (đã thêm)

`index.html` và `404.html` có thẻ `<meta http-equiv="Content-Security-Policy">`:

- Mã JavaScript chỉ chạy từ chính website, từ `cdn.jsdelivr.net` (model-viewer) và đoạn mã nội tuyến đã được băm sha256. Mã chèn kiểu `javascript:` bị trình duyệt chặn kể cả khi lọt qua lớp kiểm tra trong mã.
- Khung nhúng chỉ cho phép YouTube (nocookie), Google Drive, Sketchfab, Poly.cam, Kuula, Momento360, Matterport, Vimeo.
- Chặn `<object>`, chặn đổi `<base>`, chặn gửi biểu mẫu.

**Lưu ý khi bảo trì:** nếu sửa đoạn `<script>` nội tuyến trong `<head>` của `index.html` hay `404.html`, phải tính lại mã băm sha256 trong CSP, nếu không đoạn mã đó sẽ không chạy. Nếu thêm nguồn nhúng mới (ví dụ một trang 3D khác), phải thêm tên miền vào `frame-src`.

## 4. Mã băm SRI cho model-viewer (đã thêm)

Thư viện `@google/model-viewer@3.5.0` tải từ jsDelivr nay có thuộc tính `integrity` (sha384, tính từ gói chính thức trên npm). Nếu tệp trên CDN bị thay đổi, trình duyệt từ chối chạy. Khi nâng phiên bản model-viewer, phải tính lại mã băm.

## 5. Header bảo mật trên GitHub Pages (ghi nhận)

Trang chạy HTTPS và có `Strict-Transport-Security` (HSTS). GitHub Pages không cho đặt header tuỳ chỉnh, nên không có `X-Frame-Options` / `frame-ancestors` (chống nhúng trang vào web khác). Với một trang trưng bày không có đăng nhập hay biểu mẫu, rủi ro này thấp. Nếu chuyển sang Netlify hoặc Cloudflare Pages (đã có tệp `_redirects`), có thể thêm tệp `_headers` để đặt các header này.

Trong phần cài đặt Pages của kho, nên bật **Enforce HTTPS**.

## 6. GitHub Actions (ghi nhận)

Quy trình `update-snapshot.yml` an toàn: không nhận dữ liệu từ pull request hay issue, quyền giới hạn ở `contents: write`. Có thể tăng cứng thêm bằng cách ghim `actions/checkout` và `actions/setup-node` theo mã commit đầy đủ thay vì thẻ `@v4`.

## 7. Khuyến nghị cho tài khoản

- Bật **xác thực hai lớp (2FA)** cho tài khoản GitHub và tài khoản Google sở hữu bảng tính.
- Bật **bảo vệ nhánh** `main` (Settings → Branches) để tránh đẩy nhầm hoặc xoá lịch sử.
- Kho đang công khai và lịch sử commit chứa email cá nhân. Nếu không muốn lộ email, bật *Keep my email addresses private* trong cài đặt email của GitHub và dùng địa chỉ `@users.noreply.github.com` cho các commit sau.
- Không có mật khẩu, khoá API hay token nào trong mã nguồn (đã rà soát). Mã bảng tính không phải bí mật, nên bảo vệ dữ liệu phải dựa vào quyền chia sẻ ở mục 1.
