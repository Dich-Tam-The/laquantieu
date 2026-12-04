// Làm mới bản lưu dự phòng data/snapshot.js từ Google Sheets "Tiêu Sách" (Sheet1).
// Chạy: node tools/update-snapshot.mjs            (đọc Sheet qua mạng)
//       node tools/update-snapshot.mjs <tệp.json> (đọc phản hồi gviz đã lưu, dùng để thử)
// Không có thư viện phụ thuộc. Cần Node 18 trở lên.
//
// Bảo vệ dữ liệu: bản lưu chỉ được ghi đè khi dữ liệu mới hợp lệ
//   - có ít nhất một dòng có tên,
//   - có đúng một pháp khí số 0 (Shaku Hachi),
//   - số pháp khí không giảm so với bản lưu hiện có (Sheet chỉ thêm dòng ở cuối).
// Nếu không đạt, script dừng với mã lỗi và giữ nguyên bản lưu cũ.

import { readFile, writeFile } from 'node:fs/promises';

const SHEET_ID = '1Xfsw0LqgUq0vCm39x6cqBqfrjhUxZgziYQbAaBGJQ4I';
const SHEET_NAME = 'Sheet1';
const RANGE = 'A2:P';
const OUT = new URL('../data/snapshot.js', import.meta.url);

const HEADER = `// Bản lưu dự phòng của bảng tính "Tiêu Sách" (Sheet1), dùng khi không đọc được Google Sheets.
// Mỗi dòng: [A số cũ, C tên, D thể tánh, E kệ, F giải nghĩa, G chức năng/ứng dụng, H ghi chú,
//            J ảnh, K video Thầy đọc kệ, L ảnh 360°, N bộ, O nhóm chức năng, P số hiệu, I mã web (mã QR)]
// Không sửa tay nội dung ở đây: tệp này được tools/update-snapshot.mjs làm mới tự động từ Google Sheets.
`;

function fail(msg) { console.error('Không cập nhật bản lưu: ' + msg); process.exit(1); }

async function loadText() {
  const local = process.argv[2];
  if (local) return readFile(local, 'utf8');
  const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&headers=0&sheet=${encodeURIComponent(SHEET_NAME)}&range=${RANGE}`;
  const res = await fetch(url, { headers: { 'cache-control': 'no-cache' } });
  if (!res.ok) fail(`Google Sheets trả về mã ${res.status}`);
  return res.text();
}

// Chuyển phản hồi gviz thành các dòng, cùng cách với hàm live() trong assets/app.js
function toRows(txt) {
  const start = txt.indexOf('{'), end = txt.lastIndexOf('}');
  if (start < 0 || end < 0) fail('phản hồi không phải dữ liệu bảng tính (bảng tính có đang chia sẻ công khai không?)');
  const j = JSON.parse(txt.slice(start, end + 1));
  if (j.status === 'error' || !j.table) fail('Google Sheets báo lỗi: ' + JSON.stringify(j.errors || j.status));
  const v = c => c == null || c.v == null ? '' : (typeof c.v === 'number' ? c.v : String(c.v));
  return j.table.rows.map((r, i) => [r.c || [], i]).filter(([c]) => v(c[2]) !== '')
    .map(([c, i]) => [v(c[0]) === '' ? i + 1 : v(c[0]), v(c[2]), v(c[3]), v(c[4]), v(c[5]), v(c[6]), v(c[7]),
      v(c[9]), v(c[10]), v(c[11]), v(c[13]), v(c[14]), v(c[15]), v(c[8])]);
}

async function previousRows() {
  try {
    const s = await readFile(OUT, 'utf8');
    const i = s.indexOf('window.TIEU_SNAPSHOT=');
    return JSON.parse(s.slice(i + 'window.TIEU_SNAPSHOT='.length).trim().replace(/;$/, ''));
  } catch { return []; }
}

const rows = toRows(await loadText());
if (!rows.length) fail('không có dòng nào có tên pháp khí');
const zeros = rows.filter(r => r[12] === 0 || r[12] === '0').length;
if (zeros !== 1) fail(`cần đúng một pháp khí số 0, nhận được ${zeros}`);
const prev = await previousRows();
if (rows.length < prev.length) fail(`số pháp khí giảm từ ${prev.length} xuống ${rows.length}`);

// So sánh dữ liệu, không so sánh văn bản, để không tạo commit khi Sheet không đổi.
if (JSON.stringify(prev) === JSON.stringify(rows)) { console.log(`Bản lưu đã trùng với Sheet (${rows.length} pháp khí).`); process.exit(0); }
await writeFile(OUT, HEADER + 'window.TIEU_SNAPSHOT=' + JSON.stringify(rows) + ';\n');
console.log(`Đã làm mới bản lưu: ${prev.length} → ${rows.length} pháp khí.`);
