# Giai đoạn 1 · Audit hiện trạng

Ngày kiểm tra: 04/12/2026 · Nhánh: `claude/determined-euler-2k92qs`
Phạm vi: toàn bộ mã nguồn trong repo và bảng tính “Tiêu Sách” (`1Xfsw0Lq…JQ4I`). Ở giai đoạn này **chưa sửa dữ liệu hay giao diện**.

---

## 1. Mã nguồn

| Tệp | Vai trò |
|---|---|
| `index.html` | Toàn bộ website trong một tệp (262 dòng): CSS, HTML, JS, cộng một bản lưu dữ liệu (`SNAPSHOT`) nhúng sẵn |
| `404.html` | Bản sao y hệt `index.html`, để GitHub Pages phục vụ đường dẫn `/c/001` |
| `_redirects` | `/c/*  /index.html  200` dùng cho Netlify |
| `.nojekyll` | Tắt Jekyll trên GitHub Pages |

Không có công cụ build, không có thư viện phụ thuộc. Chỉ tải thêm model-viewer từ CDN khi có tệp `.glb/.gltf`.

### Chức năng đang hoạt động

- **Đồng bộ Google Sheets**: đọc `Sheet1!A2:O300` qua endpoint `gviz` công khai. Nếu không đọc được thì dùng `SNAPSHOT` và ghi “Đang hiển thị bản lưu”.
- **Danh mục**: lưới thẻ, chia nhóm theo cột “Bộ” (hiện cột này trống nên mọi thẻ nằm chung một nhóm “Toàn bộ sưu tập”).
- **Tìm kiếm**: bỏ dấu tiếng Việt, tìm theo số hiệu, tên, thể tánh, giải nghĩa, ứng dụng, bộ, nhóm.
- **Bộ lọc**: các nút “Đã có kệ / Có video / Có 360°”; hai ô chọn Bộ và Nhóm chức năng tự ẩn khi chưa có dữ liệu.
- **Trang chi tiết**: `#cay-001`. Gồm sân khấu media có tab Ảnh/360°/Video và ảnh thu nhỏ, phiếu pháp khí, bài kệ, điều hướng trước/sau.
- **Media hỗ trợ**: ảnh Google Drive (qua `lh3.googleusercontent.com`), YouTube, video Drive, `.glb/.gltf`, Sketchfab, Polycam, Kuula, Momento360, Matterport, Vimeo, ảnh trực tiếp.
- **URL**: `#cay-NNN`, `/c/NNN`, `?c=NNN` (hai dạng sau được đổi về dạng hash).
- **Xử lý dữ liệu còn thiếu**: ô trống hiển thị “Đang cập nhật”; không có media thì hiện hình minh hoạ kèm thông báo.

### Vấn đề so với brief

| # | Vấn đề | Mức độ |
|---|---|---|
| A1 | Cả website gọi là **“151 Cây Tiêu”** và đếm “151 pháp khí”. Brief yêu cầu dùng “150 + 1” | Cao |
| A2 | Đánh số **1–151**, Shakuhachi nằm ở **số 3** (xem mục 2) | Cao: cần quyết định |
| A3 | Có các hiệu ứng brief yêu cầu bỏ: quả cầu sáng “thở”, ba vòng sóng lan, chữ “hít vào… thở ra…”, vầng sáng sau bài kệ, các dòng kệ hiện dần kèm làm mờ | Cao |
| A4 | Bảng màu nâu–vàng (`#1a120e`, `#d6ae74`) không đúng bảng Quiet Heritage | Trung bình |
| A5 | Thẻ trên trang danh mục có bo góc, nảy lên khi rê chuột, và dãy nhãn “Kệ/Ảnh/Video/360°” trông như dashboard | Trung bình |
| A6 | Hình minh hoạ ống tiêu bằng SVG xuất hiện như ảnh hiện vật. Có thể bị hiểu nhầm là ảnh thật | Trung bình |
| A7 | Trang chi tiết tách media thành các **tab** riêng (Ảnh / Góc 360° / Thầy đọc kệ). Brief yêu cầu gộp ảnh và 360° vào một khu tư liệu thị giác | Trung bình |
| A8 | Hàm `clean()` tự cắt dấu ngoặc và dấu chấm đầu dòng trong nội dung. Chỉ ảnh hưởng hiển thị, dữ liệu gốc không đổi, nhưng đây là một kiểu “biên tập ngầm” cần được đồng ý | Thấp |
| A9 | Không có meta description, Open Graph, canonical hay dữ liệu cấu trúc. Vì định tuyến bằng `#`, công cụ tìm kiếm chỉ thấy **một trang** | Trung bình (SEO) |
| A10 | Một số cặp màu chữ/nền có độ tương phản thấp (`#8a7663` trên `#251a13`, `#8f7c68` trên nền tối) | Trung bình (a11y) |
| A11 | `404.html` là bản sao thủ công của `index.html`: sửa một tệp mà quên tệp kia thì hai bản lệch nhau | Thấp |
| A12 | Các cột B (ngày), I (Mã web), M (Trạng thái) trong Sheet chưa được dùng | Thông tin |

## 2. Dữ liệu Google Sheets “Tiêu Sách”

### Sheet1: cấu trúc cột

| Cột | Tiêu đề | Web đang dùng? | Ghi chú |
|---|---|---|---|
| A | (STT) | ✔ số hiệu | 1 → 151 |
| B | (không tiêu đề) | ✘ | Ngày, có 17 mốc từ 14/11/2026 đến 03/12/2026, ghi ở dòng đầu mỗi đợt |
| C | Tên Tiêu | ✔ | |
| D | Thể Tánh | ✔ | |
| E | Kệ | ✔ | |
| F | Giải nghĩa | ✔ | |
| G | Chức năng/Ứng dụng | ✔ | |
| H | (không tiêu đề) | ✔ “Ghi chú” | Chỉ có 2 ô: “tầng trệt” (82), “cung thỉnh (đặc biệt trong Pháp Hội)” (98) |
| I | Mã web | ✘ | 001 → 151 |
| J | Ảnh (link) | ✔ | **trống toàn bộ** |
| K | Video Thầy đọc kệ (link) | ✔ | **trống toàn bộ** |
| L | Ảnh 360° (link) | ✔ | **trống toàn bộ** |
| M | Trạng thái | ✘ | Chuỗi tự sinh, ví dụ “Thiếu: kệ · ảnh · video · 360” |
| N | Bộ | ✔ | **trống toàn bộ** |
| O | Nhóm chức năng | ✔ | **trống toàn bộ** |

### Mức độ đầy đủ (151 dòng)

| Trường | Có dữ liệu | Thiếu |
|---|---|---|
| Tên | 151 | 0 |
| Thể tánh | 23 | 128 |
| Bài kệ | 9 (số 1, 2, 3, 4, 5, 6, 90, 105, 109) | 142 |
| Giải nghĩa | ~90 | ~61 |
| Chức năng/Ứng dụng | 14 | 137 |
| Ảnh / Video / 360° | 0 / 0 / 0 | 151 |
| Bộ / Nhóm chức năng | 0 / 0 | 151 |

`SNAPSHOT` nhúng trong `index.html` hiện **khớp** với Sheet.

### Sheet2: bản nháp phân loại chức năng

Có 14 nhóm: Cầu an · Cầu siêu · Sám hối chuyển nghiệp · Lễ pháp hội · Điền hoàn long mạch, động thổ, nhập trạch · Chữa lành · Tạ ơn · Dẫn lối hành trình Đại Trí · Lễ ban phước · Khai trương · Phát nguyện · Kết thúc nguyện/chặng đường · Tịnh hoá tứ đại · Sáng tác.
Dòng 1 có ghi chú rời: “trinh”, “cầu an, long mạch”, “thấu điền, la nộ, cự lôi, phước như, tú ban, naro”.
→ Danh sách này chưa được gán cho từng hiện vật nên **chưa dùng làm bộ lọc**.

### Điểm bất thường cần xác nhận (không tự sửa)

1. **Shakuhachi**: dòng 3 là “Tú Ban Tiêu (số 0.151. Shakuhachi)”. Hiện vật này đang mang số 3, trong khi dãy số chạy đến 151. Ghi chú “0.151” cũng chưa rõ nghĩa.
2. **Cột D (Thể tánh)** của số 1 và số 2 có vẻ là một câu kệ hoặc mô tả hơn là tên một “tánh”, ví dụ “Rong chơi đại lạc - đại lạc rong rơi”. Số 68 cũng là một câu mô tả dài.
3. **Cột F** có nhiều ô bị thiếu hoặc thừa dấu ngoặc, và có dấu chấm đầu dòng (“. Sa Mộc Tiêu”).
4. Một vài lỗi gõ có thể có: “Nc trong dẫn lối” (số 4), “dDtâm linh” (số 52), “thấu ddienf” (Sheet2). Bài kệ thuộc loại **không được tự sửa**.
5. Tên ở các số 121, 125, 151 có khoảng trắng thừa ở cuối.
6. Cột B (ngày) gợi ý rằng các hiện vật được định danh theo từng đợt, từ 14/11 đến 03/12/2026. Đây có thể là dữ liệu quý cho phần “Nguồn gốc”.

## 3. Kết luận Giai đoạn 1

- Hạ tầng kỹ thuật đủ tốt để giữ lại: đọc Sheet, bản lưu dự phòng, tìm kiếm, URL `/c/NNN`.
- Phần cần làm lại là **giao diện** và **cách gọi tên, cách đánh số** bộ sưu tập.
- Bộ lọc khả thi ngay lúc này: số hiệu, có/không có kệ, có/không có thể tánh. Lọc theo Bộ và Nhóm chức năng phải chờ dữ liệu.
- **Điểm chặn**: chưa thể triển khai cấu trúc “0 + 1–150” khi chưa thống nhất cách đối chiếu với số hiệu 1–151 đang có trong Sheet.
