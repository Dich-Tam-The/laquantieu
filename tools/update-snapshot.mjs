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
// Người quản trị cố ý bỏ bớt cây thì ghi rõ số cây còn lại, chỉ cho lần chạy đó: CHO_GIAM=226 node tools/update-snapshot.mjs

import { readFile, writeFile } from 'node:fs/promises';

const SHEET_ID = '1Xfsw0LqgUq0vCm39x6cqBqfrjhUxZgziYQbAaBGJQ4I';
const SHEET_NAME = 'Sheet1';
const RANGE = 'A2:P';
const SPIN_SHEET = 'Anh360';   // trang ảnh xoay 360° (không bắt buộc)
const MUSIC_SHEET = 'NgheTieu';   // trang bản nhạc YouTube (không bắt buộc)
const OUT = new URL('../data/snapshot.js', import.meta.url);

const HEADER = `// Bản lưu dự phòng của bảng tính "Tiêu Sách" (Sheet1), dùng khi không đọc được Google Sheets.
// Mỗi dòng: [A số cũ, C tên, D thể tánh, E kệ, F giải nghĩa, G chức năng/ứng dụng, H ghi chú,
//            J ảnh, K video Thầy đọc kệ, L ảnh 360°, N bộ, O nhóm chức năng, P số hiệu, I mã web (mã QR)]
// TIEU_SPIN: trang "Anh360", { số hiệu: { f: [link ảnh theo thứ tự xoay], l: true nếu xoay ngược } }.
// TIEU_NHAC: trang "NgheTieu", mỗi dòng [phần, tên bài, link, giới thiệu, lời, số hiệu pháp khí, Thầy gợi ý (x)].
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

// Không lưu, không hiện ai dâng tiêu: bỏ dòng dạng “cô A dâng”, “Người dâng: …”. Giữ giống nhau ở app.js, build-pages.mjs, update-snapshot.mjs.
const NGUOI_DANG=/^[\s(.]*(?:(?:cô|chú|anh|chị|em|bác|ông|bà|gia đình|đạo hữu|phật tử)\s.{1,60}\s(?:cúng dường|cúng dàng|dâng|tặng|dâng tặng|dâng tiêu|tặng tiêu)|người (?:dâng|tặng)(?:[\s:–-].*)?)[\s).]*$/iu;
const boNguoiDang=s=>String(s??'').normalize('NFC').split('\n').filter(l=>!NGUOI_DANG.test(l)).join('\n');
// Chuyển phản hồi gviz thành các dòng, cùng cách với hàm live() trong assets/app.js
function toRows(txt) {
  const start = txt.indexOf('{'), end = txt.lastIndexOf('}');
  if (start < 0 || end < 0) fail('phản hồi không phải dữ liệu bảng tính (bảng tính có đang chia sẻ công khai không?)');
  const j = JSON.parse(txt.slice(start, end + 1));
  if (j.status === 'error' || !j.table) fail('Google Sheets báo lỗi: ' + JSON.stringify(j.errors || j.status));
  const v = c => c == null || c.v == null || /^#(REF!|N\/A|VALUE!|NAME\?|DIV\/0!|ERROR!)$/.test(c.v) ? '' : (typeof c.v === 'number' ? c.v : String(c.v));   // ô công thức hỏng coi như trống
  return j.table.rows.map((r, i) => [r.c || [], i]).filter(([c]) => v(c[2]) !== '')
    .map(([c, i]) => [v(c[0]) === '' ? i + 1 : v(c[0]), v(c[2]), v(c[3]), v(c[4]), ...[c[5], c[6], c[7]].map(x => boNguoiDang(v(x))),
      v(c[9]), v(c[10]), v(c[11]), v(c[13]), v(c[14]), v(c[15]), v(c[8])]);
}

// Trang Anh360, cùng cách với parseSpin() trong assets/app.js. Trả về null nếu không đọc được (giữ bản cũ).
const fold = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
async function loadSpin() {
  if (process.argv[2]) return null;
  try {
    const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&headers=0&sheet=${encodeURIComponent(SPIN_SHEET)}&range=A1:AZ`;
    const txt = await (await fetch(url, { headers: { 'cache-control': 'no-cache' } })).text();
    const j = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
    if (!j.table) return null;
    const v = c => c == null || c.v == null ? '' : String(c.v).trim();
    const links = s => s.split(/[\s,]+/).filter(x => /^https?:\/\//.test(x));
    const rows = j.table.rows.map(r => r.c || []);
    if (!rows.length || !fold(v(rows[0][1])).startsWith('ten') || fold(v(rows[0][5])) !== 'anh 1') return null;
    const out = {};
    rows.slice(1).forEach(c => {
      const n = v(c[0]).replace(/\.0$/, ''); if (!/^\d+$/.test(n)) return;
      const f = c.slice(5).flatMap(x => links(v(x))); if (f.length) out[+n] = { f, l: /^tr/.test(fold(v(c[4]))) };
    });
    return out;
  } catch { return null; }
}

// Trang NgheTieu, cùng cách với parseMusic() trong assets/app.js. Trả về null nếu không đọc được (giữ bản cũ).
async function loadMusic() {
  if (process.argv[2]) return null;
  try {
    const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&headers=0&sheet=${encodeURIComponent(MUSIC_SHEET)}&range=A1:G`;
    const txt = await (await fetch(url, { headers: { 'cache-control': 'no-cache' } })).text();
    const j = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
    if (!j.table) return null;
    const v = c => c == null || c.v == null ? '' : String(c.v).replace(/\r/g, '').trim();
    const link = s => s.split(/[\s,]+/).find(x => /^https?:\/\//.test(x)) || '';
    const rows = j.table.rows.map(r => r.c || []);
    if (!rows.length || !fold(v(rows[0][1])).startsWith('ten bai') || !fold(v(rows[0][2])).startsWith('link')) return null;
    const goiY = /goi y/.test(fold(v(rows[0][6])));
    let phan = '';
    return rows.slice(1).map(c => { phan = v(c[0]) || phan; return [phan, v(c[1]), link(v(c[2])), v(c[3]), v(c[4]), v(c[5]), goiY && v(c[6]) && fold(v(c[6])) !== 'khong' ? 'x' : '']; }).filter(r => (r[1] || r[5]) && r[2]);
  } catch { return null; }
}

async function previous() {
  try {
    const s = await readFile(OUT, 'utf8');
    const get = k => { const m = s.match(new RegExp('^window\\.' + k + '=(.*);$', 'm')); return m ? JSON.parse(m[1]) : null; };
    return { rows: get('TIEU_SNAPSHOT') || [], spin: get('TIEU_SPIN') || {}, music: get('TIEU_NHAC') || [] };
  } catch { return { rows: [], spin: {}, music: [] }; }
}

const rows = toRows(await loadText());
if (!rows.length) fail('không có dòng nào có tên pháp khí');
const zeros = rows.filter(r => r[12] === 0 || r[12] === '0').length;
if (zeros !== 1) fail(`cần đúng một pháp khí số 0, nhận được ${zeros}`);
const old = await previous(), prev = old.rows;
if (rows.length < prev.length && +process.env.CHO_GIAM !== rows.length) fail(`số pháp khí giảm từ ${prev.length} xuống ${rows.length}`);
const spin = (await loadSpin()) ?? old.spin;
const music = (await loadMusic()) ?? old.music;

// So sánh dữ liệu, không so sánh văn bản, để không tạo commit khi Sheet không đổi.
if (JSON.stringify(prev) === JSON.stringify(rows) && JSON.stringify(old.spin) === JSON.stringify(spin)
  && JSON.stringify(old.music) === JSON.stringify(music)) {
  console.log(`Bản lưu đã trùng với Sheet (${rows.length} pháp khí).`); process.exit(0);
}
await writeFile(OUT, HEADER + 'window.TIEU_SNAPSHOT=' + JSON.stringify(rows) + ';\n' + 'window.TIEU_SPIN=' + JSON.stringify(spin) + ';\n'
  + 'window.TIEU_NHAC=' + JSON.stringify(music) + ';\n');
console.log(`Đã làm mới bản lưu: ${prev.length} → ${rows.length} pháp khí; ${Object.keys(spin).length} pháp khí có ảnh xoay 360°; ${music.length} bản nhạc.`);
