# Dựng mô hình 360° cho một cây tiêu từ ảnh chụp

Mẫu đầu tiên: **Long Hội Tiêu** (pháp khí số 137, số cũ 138) → `models/137-long-hoi-tieu.glb`.

Mô hình được dựng từ 9 ảnh chụp bằng điện thoại, không cần máy quét 3D:

- 4 ảnh thân cây (chụp từ trên xuống, xoay cây giữa các lần chụp) → trải thành lớp vân tre bọc quanh ống.
  Các đốt trên từng ảnh được dóng cho trùng nhau; vệt sáng phản chiếu được làm phẳng; nhãn giấy dán được xoá.
- 2 ảnh cận hai đầu ống → mặt đầu thổi (có khấc) và mặt đầu dưới.
- Hình khối: ống tre có gờ đốt, thuôn nhẹ, có lòng ống, khấc thổi ở đầu trên. Lỗ bấm hiện theo ảnh.

Kích thước thật chưa đo: tạm lấy dài 54,5 cm, đường kính khoảng 2,9 cm (tỉ lệ đo trên ảnh).
Website tự co mô hình theo khung, nên sai số kích thước không ảnh hưởng hiển thị.

## Chạy lại

Đặt ảnh vào một thư mục làm việc với tên `i1.jpg, i2.jpg, i6.jpg, i7.jpg` (thân), `i8.jpg` (đầu thổi), `i9.jpg` (đầu dưới), rồi:

```
python3 build.py          # tạo side.png (vân thân) và lm.json (vị trí đốt)
python3 mesh.py out.glb   # dựng khối và ghi tệp .glb
```

Số đo mép ống (`geo.py`), vị trí hai đầu và các đốt trên từng ảnh (`LM` trong `build.py`), tâm và bán kính
mặt đầu ống (`polar(...)` trong `mesh.py`) được đo tay cho bộ ảnh này. Cây khác cần đo lại các số đó.

## Gợi ý khi chụp cây tiếp theo

- Chụp thẳng từ trên xuống, cây nằm ngang giữa khung, cùng một khoảng cách cho mọi ảnh.
- Xoay cây mỗi lần khoảng 90°: 4 ảnh là đủ một vòng (có thể chụp 6–8 ảnh cho đều hơn).
- Tránh nắng gắt và nhãn dán; chụp thêm hai ảnh cận hai đầu ống.
- Nếu đo được chiều dài thật, ghi vào cột Ghi chú để chỉnh lại kích thước mô hình.
