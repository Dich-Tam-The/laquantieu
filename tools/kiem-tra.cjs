/* Kiểm tra tự động website La Quán Tiêu: tìm lỗi và gợi ý hướng cải thiện
   ------------------------------------------------------------
   Khác với check-site.cjs (khoá lại hành vi đã biết), lệnh này đi tìm lỗi mới phát sinh trong nội dung, đường dẫn,
   Google Sheets, video, khả năng tiếp cận, tốc độ và bản đang chạy trên mạng, rồi viết báo cáo tiếng Việt.

     node tools/kiem-tra.cjs                      # in báo cáo, lưu shots/kiem-tra/bao-cao.md
     node tools/kiem-tra.cjs --khong-mang         # bỏ các phần cần mạng (Sheet, video, trang đang chạy)
     node tools/kiem-tra.cjs --ra <tệp.md>        # lưu báo cáo ở chỗ khác
     node tools/kiem-tra.cjs --goc <thư mục>      # kiểm tra một bản khác của website

   Không cần bật máy chủ. Cần Playwright và Chromium; axe-core không bắt buộc (thiếu thì bỏ phần tiếp cận và ghi rõ).
   Ba mức: LỖI (thoát mã 1), CẢNH BÁO, CẢI THIỆN. Phần nào không kiểm tra được thì ghi rõ, không tính là đạt.
   Không ghi gì vào website: mọi thứ tạo thử nằm trong thư mục tạm. */
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), zlib = require('zlib');
const { spawnSync } = require('child_process');

const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const ROOT = path.resolve(arg('--goc') || path.join(__dirname, '..'));
const OUT = path.resolve(arg('--ra') || path.join(__dirname, '..', 'shots', 'kiem-tra', 'bao-cao.md'));
const NET = !process.argv.includes('--khong-mang');
const SITE = 'https://dich-tam-the.github.io/laquantieu/';
const PREFIX = new URL(SITE).pathname;

/* ---------- Kết quả ---------- */
const found = [], skipped = [], done = [];
const add = (muc, nhom, ten, cho, sua) => { cho = [].concat(cho ?? []).filter(Boolean).map(String); found.push({ muc, nhom, ten, cho, sua }); };
const loi = (...a) => add('loi', ...a), canhBao = (...a) => add('canhbao', ...a), caiThien = (...a) => add('caithien', ...a);
const skip = (phan, vi) => skipped.push(`${phan}: ${vi}`);
const pad = n => String(n).padStart(3, '0');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = p => fs.existsSync(path.join(ROOT, p));
const kb = b => Math.round(b / 1024) + ' KB';

async function pool(jobs, size) {
  const q = jobs.slice();
  await Promise.all(Array.from({ length: size }, async () => { while (q.length) await q.shift()(); }));
}
// Mạng chập chờn không được báo thành lỗi website: thử lại, vẫn hỏng thì trả về null
async function get(url, opts = {}) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(12000) });
      if (r.status < 500 && r.status !== 429) return r;
    } catch { /* thử lại */ }
    await new Promise(r => setTimeout(r, 1000 * (i + 1)));
  }
  return null;
}

/* ---------- Dữ liệu: dùng chính tools/update-snapshot.mjs trong thư mục tạm ---------- */
function parseSnapshot(s) {
  const k = n => { const m = s.match(new RegExp('^window\\.' + n + '=(.*);$', 'm')); return m ? JSON.parse(m[1]) : null; };
  return { rows: k('TIEU_SNAPSHOT') || [], spin: k('TIEU_SPIN') || {}, music: k('TIEU_NHAC') || [] };
}
function tempCopy(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lqt-'));
  for (const f of files) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), path.join(dir, f)); }
  return dir;
}
function loadData() {
  const text = read('data/snapshot.js'), saved = parseSnapshot(text);
  if (!NET) { skip('Google Sheets', 'chạy với --khong-mang, dùng bản lưu'); return { ...saved, text, src: 'bản lưu' }; }
  const dir = tempCopy(['tools/update-snapshot.mjs', 'data/snapshot.js']);
  try {
    let r;
    for (let i = 0; i < 3; i++) { r = spawnSync(process.execPath, [path.join(dir, 'tools/update-snapshot.mjs')], { encoding: 'utf8', timeout: 30000 }); if (r.status === 0) break; }
    if (r.status !== 0) {
      const why = (r.stderr || '').split('\n').find(l => l.startsWith('Không cập nhật bản lưu'));
      if (why) loi('Google Sheets', 'Không đọc được dữ liệu hợp lệ từ bảng tính', why, 'Mở bảng tính “Tiêu Sách”, kiểm tra chế độ chia sẻ “Bất kỳ ai có đường liên kết” và xem có dòng nào bị xoá hoặc chèn vào giữa. Trong lúc chờ, website hiện bản lưu cũ.');
      else skip('Google Sheets', 'không kết nối được, dùng bản lưu');
      return { ...saved, text, src: 'bản lưu' };
    }
    const fresh = fs.readFileSync(path.join(dir, 'data/snapshot.js'), 'utf8');
    done.push('Đọc trực tiếp Google Sheets');
    if (fresh !== text) caiThien('Google Sheets', 'Bản lưu dự phòng cũ hơn bảng tính', '', 'Không cần làm gì: bản lưu tự làm mới lúc 03:17 mỗi đêm. Nếu mục này còn lại nhiều ngày liền, mở tab Actions xem “Làm mới bản lưu dữ liệu” có bị lỗi không.');
    return { ...parseSnapshot(fresh), text: fresh, src: 'Google Sheets' };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

function checkData({ rows, music }) {
  const G = 'Nội dung bảng tính';
  const ten = r => `số ${r[12] === '' ? '?' : pad(r[12])} ${String(r[1]).trim()}`;
  const nums = rows.map(r => String(r[12] ?? '').trim()), seen = new Set();
  const bad = rows.filter((r, i) => { const d = !/^\d+$/.test(nums[i]) || +nums[i] >= rows.length || seen.has(+nums[i]); seen.add(+nums[i]); return d; });
  if (bad.length) loi(G, 'Số hiệu bị trùng, trống hoặc không liền mạch', bad.map(ten), 'Kiểm tra cột P của Sheet1: phải là 0, 1, 2, 3… không trùng, không thiếu.');
  const by = (key) => { const m = new Map(); rows.forEach(r => { const k = key(r); if (k !== '') m.set(k, [...(m.get(k) || []), r]); }); return [...m.values()].filter(x => x.length > 1); };
  const qr = by(r => +(String(r[13] ?? '').trim() || r[0]));
  if (qr.length) loi(G, 'Hai pháp khí chung một mã QR', qr.map(g => g.map(ten).join(' = ')), 'Sửa cột I (Mã web) để mỗi cây có một mã riêng. Quét mã trùng sẽ mở nhầm hồ sơ.');
  const dup = by(r => String(r[1]).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim());
  if (dup.length) canhBao(G, 'Danh xưng trùng nhau', dup.map(g => g.map(ten).join(' = ')), 'Xem lại cột C: nếu là hai cây khác nhau thì nên thêm chữ phân biệt; nếu nhập trùng thì hỏi trước khi bỏ, vì xoá dòng làm lệch số hiệu và mã QR.');

  for (const [i, cot, gi] of [[7, 'J', 'ảnh'], [8, 'K', 'video'], [9, 'L', '360°']]) {
    const b = rows.filter(r => { const s = String(r[i] ?? '').trim(); return s && s.split(/[\s,]+/).some(x => !/^https?:\/\//.test(x)); });
    if (b.length) canhBao(G, `Cột ${cot} (${gi}) có chữ không phải đường link`, b.map(ten), `Dán lại link đầy đủ, bắt đầu bằng https://, vào cột ${cot}.`);
  }
  // Chữ viết tắt kiểu nhắn tin. Chỉ gợi ý, vì có thể là chủ ý của Thầy
  const abbr = /(?<![\p{L}\p{M}])(?:nc|ko|đc|dc|vs|ng|bt)(?![\p{L}\p{M}])/giu, cut = [];
  rows.forEach(r => [2, 3, 4, 5, 6].forEach(i => { const m = String(r[i] ?? '').normalize('NFC').match(abbr); if (m) cut.push(`${ten(r)}: “${[...new Set(m)].join('”, “')}”`); }));
  music.forEach(r => [3, 4].forEach(i => { const m = String(r[i] ?? '').normalize('NFC').match(abbr); if (m) cut.push(`bản nhạc ${r[1] || r[5]}: “${[...new Set(m)].join('”, “')}”`); }));
  if (cut.length) caiThien(G, 'Có thể là chữ viết tắt', cut, 'Xem lại và viết đủ chữ (ví dụ “nc” → “nước”, “ko” → “không”) nếu không phải chủ ý.');

  // Độ đầy đủ của hồ sơ
  const n = rows.length, has = i => rows.filter(r => String(r[i] ?? '').trim()).length;
  const empty = rows.filter(r => ![2, 3, 4, 5, 6, 7, 8, 9].some(i => String(r[i] ?? '').trim()));
  const anh = has(7);
  if (anh < n) caiThien(G, `Ảnh: ${anh}/${n} pháp khí có ảnh`, '', anh ? 'Tiếp tục dán link ảnh vào cột J.' : 'Đây là việc đáng làm nhất cho người xem: chưa cây nào có ảnh. Bắt đầu bằng cây số 0 và các cây đã có kệ; tải ảnh lên Drive, chia sẻ công khai, dán link vào cột J.');
  if (empty.length) caiThien(G, `${empty.length}/${n} hồ sơ mới chỉ có tên`, empty.map(ten), 'Thêm ít nhất thể tánh hoặc giải nghĩa. Hồ sơ trống bị ẩn khỏi Google (noindex) cho tới khi có nội dung.');
  caiThien(G, 'Độ đầy đủ các phần khác', [`Thể tánh ${has(2)}/${n}`, `Kệ ${has(3)}/${n}`, `Giải nghĩa ${has(4)}/${n}`, `Ứng dụng ${has(5)}/${n}`, `Video đọc kệ ${has(8)}/${n}`], 'Điền dần khi có tư liệu; phần để trống thì website tự ẩn.');
  done.push(`Nội dung ${n} pháp khí, ${music.length} bản nhạc`);
}

/* ---------- Tệp tĩnh: đường dẫn, sitemap, thẻ mô tả, trang hồ sơ ---------- */
const attrs = (html, name) => [...html.matchAll(new RegExp(`\\s${name}="([^"]*)"`, 'g'))].map(m => m[1].replace(/&amp;/g, '&'));
function checkStatic() {
  const pages = ['index.html', '404.html'];
  (function walk(d) { if (exists(d)) for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const p = `${d}/${e.name}`; if (e.isDirectory()) walk(p); else if (p.endsWith('.html')) pages.push(p); } })('ho-so');
  const missing = new Map(), noTitle = [], h1 = [], paren = [], ids = [], alt = [], titles = new Map();
  for (const p of pages) {
    const html = read(p), base = new URL(p, 'http://x/');
    const refs = [...attrs(html, 'href'), ...attrs(html, 'src'), ...attrs(html, 'srcset').flatMap(s => s.split(',').map(x => x.trim().split(/\s+/)[0]))];
    for (const r of refs) {
      if (!r || r === '/' || /^(#|data:|mailto:|tel:)/.test(r)) continue;
      const u = r.startsWith(SITE) ? new URL(r.slice(SITE.length), 'http://x/') : new URL(r, base);
      if (u.host !== 'x') continue;
      let f = decodeURIComponent(u.pathname).slice(1); if (!f || f.endsWith('/')) f += 'index.html';
      if (!exists(f)) missing.set(f, [...(missing.get(f) || []), p]);
    }
    if (p === '404.html') continue;
    const title = (html.match(/<title>([^<]*)/) || [])[1], desc = (html.match(/<meta name="description" content="([^"]*)/) || [])[1];
    if (!title || !desc || !/<link rel="canonical"/.test(html) || !/property="og:image"/.test(html)) noTitle.push(p);
    titles.set(title, [...(titles.get(title) || []), p]);
    if (p !== 'index.html' && (html.match(/<h1[\s>]/g) || []).length !== 1) h1.push(p);
    const list = attrs(html, 'id'), d = list.filter((x, i) => list.indexOf(x) !== i); if (d.length) ids.push(`${p}: ${[...new Set(d)].join(', ')}`);
    // Dấu ngoặc lẻ: xét chữ đã hiện trên trang, vì website tự bỏ được phần lớn trường hợp
    if (p !== 'index.html' && [...html.matchAll(/<(dd|h1)>([^<]*)/g)].some(m => m[2].split('(').length !== m[2].split(')').length)) paren.push(title.split(' · ').slice(0, 2).reverse().join(' '));
    if (/<img(?![^>]*\salt=)[^>]*>/.test(html)) alt.push(p);
  }
  const G = 'Đường dẫn và trang';
  if (missing.size) loi(G, 'Đường dẫn trỏ tới tệp không có', [...missing].map(([f, ps]) => `${f} (gọi từ ${ps[0]}${ps.length > 1 ? ` và ${ps.length - 1} trang khác` : ''})`), 'Sửa đường dẫn hoặc thêm lại tệp bị thiếu.');
  if (ids.length) loi(G, 'Một trang có hai phần tử trùng id', ids, 'Đổi tên một trong hai id, nếu không link neo và nhãn sẽ trỏ nhầm.');
  if (noTitle.length) canhBao('Google tìm kiếm', 'Thiếu tiêu đề, mô tả, canonical hoặc ảnh chia sẻ', noTitle, 'Bổ sung trong tools/build-pages.mjs (trang hồ sơ) hoặc <head> của index.html.');
  if (h1.length) canhBao('Google tìm kiếm', 'Trang hồ sơ không có đúng một tiêu đề lớn (h1)', h1, 'Sửa mẫu trang trong tools/build-pages.mjs.');
  const dupT = [...titles].filter(([, p]) => p.length > 1); if (dupT.length) canhBao('Google tìm kiếm', 'Nhiều trang trùng tiêu đề', dupT.map(([t, p]) => `${t}: ${p.join(', ')}`), 'Mỗi trang cần tiêu đề riêng để Google phân biệt.');
  if (alt.length) canhBao('Khả năng tiếp cận', 'Ảnh thiếu lời mô tả (alt)', alt, 'Thêm alt cho ảnh; ảnh chỉ để trang trí thì ghi alt="".');

  if (paren.length) caiThien('Nội dung bảng tính', 'Dấu ngoặc đơn bị lẻ', paren, 'Thêm dấu ngoặc còn thiếu hoặc bỏ dấu thừa ở cột C, D, F, G, H.');

  const map = [...read('sitemap.xml').matchAll(/<loc>([^<]+)/g)].map(m => m[1]);
  const file = u => { const p = u.slice(SITE.length); return (!p || p.endsWith('/')) ? p + 'index.html' : p; };
  const lost = map.filter(u => !u.startsWith(SITE) || !exists(file(u))), hidden = map.filter(u => !lost.includes(u) && /name="robots" content="noindex/.test(read(file(u))));
  if (lost.length) loi('Google tìm kiếm', 'Sitemap có trang không tồn tại', lost, 'Chạy node tools/build-pages.mjs.');
  if (hidden.length) canhBao('Google tìm kiếm', 'Sitemap có trang đang chặn Google (noindex)', hidden, 'Chạy node tools/build-pages.mjs.');

  // Trang hồ sơ phải đúng với bản lưu: tạo lại trong thư mục tạm rồi so
  const dir = tempCopy(['tools/build-pages.mjs', 'data/snapshot.js']);
  try {
    const r = spawnSync(process.execPath, [path.join(dir, 'tools/build-pages.mjs')], { encoding: 'utf8', timeout: 30000 });
    if (r.status !== 0) loi(G, 'Không tạo được trang hồ sơ từ bản lưu', (r.stderr || '').split('\n')[0], 'Chạy node tools/build-pages.mjs để xem lỗi đầy đủ.');
    else {
      const all = d => fs.readdirSync(d, { recursive: true }).map(x => String(x).split(path.sep).join('/')).filter(x => x.endsWith('.html')).map(x => 'ho-so/' + x);
      const want = [...all(path.join(dir, 'ho-so')), 'sitemap.xml'], have = pages.filter(p => p.startsWith('ho-so/'));
      const old = want.filter(p => !exists(p) || read(p) !== fs.readFileSync(path.join(dir, p), 'utf8')).concat(have.filter(p => !want.includes(p)));
      if (old.length) canhBao(G, 'Trang hồ sơ chưa khớp với dữ liệu đã lưu', old, 'Chạy node tools/build-pages.mjs rồi đưa kết quả lên. Google và người mở link hồ sơ đang thấy nội dung cũ.');
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  done.push(`Đường dẫn, sitemap và thẻ mô tả của ${pages.length} trang`);
}

/* ---------- Video và ảnh ngoài ---------- */
const ytId = u => /youtu\.?be/i.test(u) && (String(u).match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/)([\w-]{11})/) || [])[1];
const driveId = u => /google/.test(u) ? (u.match(/\/d\/([\w-]+)/) || u.match(/[?&]id=([\w-]+)/) || [])[1] : null;
async function checkMedia({ rows, music, spin }) {
  if (!NET) return skip('Video và ảnh ngoài', 'chạy với --khong-mang');
  const G = 'Video và ảnh', yt = new Map(), img = new Map();
  const links = s => String(s ?? '').split(/[\s,]+/).filter(x => /^https?:/.test(x));
  const put = (u, where, isImg) => { const y = ytId(u); if (y) yt.set(y, where); else if (isImg) { const d = driveId(u); img.set(d ? `https://lh3.googleusercontent.com/d/${d}=w400` : u, where); } };
  rows.forEach(r => { const w = `số ${pad(r[12])} ${String(r[1]).trim()}`; links(r[7]).forEach(u => put(u, w, true)); [8, 9].forEach(i => links(r[i]).forEach(u => put(u, w))); });
  music.forEach(r => links(r[2]).forEach(u => put(u, `Nghe tiêu: ${r[1] || r[5]}`)));
  Object.entries(spin).forEach(([n, s]) => s.f.forEach(u => put(u, `ảnh xoay số ${pad(n)}`, true)));
  // Video đặt thẳng trong mã trang (youtube-nocookie/embed, i.ytimg.com/vi)
  for (const f of ['index.html', 'assets/app.js']) for (const m of read(f).matchAll(/(?:ytimg\.com\/vi|\/embed)\/([\w-]{11})(?=[/?"'])/g)) yt.set(m[1], 'trang Tìm hiểu');
  const dead = [], closed = [], badImg = []; let unknown = 0;
  await pool([
    ...[...yt].map(([id, w]) => async () => {
      const r = await get(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`);
      if (!r) unknown++; else if (r.status === 404 || r.status === 400) dead.push(`${w} (youtu.be/${id})`); else if (r.status === 401 || r.status === 403) closed.push(`${w} (youtu.be/${id})`); else if (!r.ok) unknown++;
    }),
    ...[...img].map(([u, w]) => async () => { const r = await get(u); if (!r) unknown++; else if (!r.ok || !/^image\//.test(r.headers.get('content-type') || '')) badImg.push(w); r?.body?.cancel(); })
  ], 6);
  if (dead.length) loi(G, 'Video YouTube không còn', dead, 'Thay link mới hoặc xoá link trong bảng tính.');
  if (closed.length) loi(G, 'Video YouTube để riêng tư hoặc không cho nhúng', closed, 'Trong YouTube Studio đổi sang Công khai/Không công khai và bật “Cho phép nhúng”.');
  if (badImg.length) loi(G, 'Ảnh không mở được', [...new Set(badImg)], 'Trên Drive, đặt chia sẻ “Bất kỳ ai có đường liên kết”.');
  if (unknown) skip('Video và ảnh ngoài', `${unknown}/${yt.size + img.size} mục không nhận được trả lời rõ ràng`);
  done.push(`${yt.size} video YouTube, ${img.size} ảnh ngoài`);
}

/* ---------- Mở trang bằng trình duyệt ---------- */
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', jpg: 'image/jpeg', m4a: 'audio/mp4', xml: 'application/xml' };
// Phục vụ như GitHub Pages: cùng thư mục con, cùng 404.html, có nén
function serve(snapshot) {
  const srv = http.createServer((q, s) => {
    let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    let f = p.startsWith(PREFIX) ? path.join(ROOT, p.slice(PREFIX.length)) : '';
    if (f && f !== ROOT && !f.startsWith(ROOT + path.sep)) f = '';
    if (f && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    let code = 200; if (!f || !fs.existsSync(f)) { code = 404; f = path.join(ROOT, '404.html'); }
    const ext = path.extname(f).slice(1), h = { 'content-type': MIME[ext] || 'application/octet-stream' };
    let body = f === path.join(ROOT, 'data', 'snapshot.js') ? Buffer.from(snapshot) : fs.readFileSync(f);
    if (/^(html|js|css|xml)$/.test(ext)) { body = zlib.gzipSync(body); h['content-encoding'] = 'gzip'; }
    s.writeHead(code, h); s.end(body);
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}
const VPS = [['máy tính', 1440, 900], ['máy tính bảng', 820, 1180], ['điện thoại', 390, 844]];
const FRAMES = /youtube|ytimg|googlevideo|drive\.google|sketchfab|vimeo|jsdelivr/;
const AXE_VI = {
  'color-contrast': ['Chữ khó đọc vì quá gần màu nền', 'Làm chữ đậm màu hơn; chữ thường cần tương phản ít nhất 4,5:1, chữ lớn 3:1.'],
  'target-size': ['Nút hoặc link quá nhỏ để chạm', 'Tăng vùng bấm lên ít nhất 24×24px hoặc giãn khoảng cách.'],
  'link-name': ['Link không có tên để đọc', 'Thêm chữ hoặc aria-label.'], 'button-name': ['Nút không có tên để đọc', 'Thêm chữ hoặc aria-label.'],
  'image-alt': ['Ảnh thiếu lời mô tả', 'Thêm alt.'], 'label': ['Ô nhập không có nhãn', 'Thêm label hoặc aria-label.'],
  'heading-order': ['Tiêu đề nhảy cấp', 'Dùng h2 rồi h3, không bỏ cấp.'], 'page-has-heading-one': ['Trang không có tiêu đề chính (h1)', 'Đặt tiêu đề lớn nhất của trang là h1.'],
  'region': ['Nội dung nằm ngoài các vùng chính của trang', 'Đưa vào main, nav, header hoặc footer.'],
  'scrollable-region-focusable': ['Vùng cuộn không dùng được bằng bàn phím', 'Thêm tabindex="0" cho vùng cuộn.'],
  'aria-required-children': ['Danh sách tương tác thiếu mục con đúng vai trò', 'Thêm role cho mục con, hoặc bỏ role ở khung khi danh sách trống.'],
  'label-content-name-mismatch': ['Tên đọc cho người khiếm thị khác chữ đang hiện', 'Cho aria-label chứa đúng chữ nhìn thấy trên phần tử, hoặc bỏ aria-label.'],
  'nested-interactive': ['Nút nằm trong nút hoặc link', 'Tách hai phần tử bấm được ra.'], 'link-in-text-block': ['Link trong đoạn chỉ khác màu', 'Gạch chân link.']
};
// Chữ trên nền chuyển màu hoặc có lớp trang trí: axe không kết luận được (trả về "incomplete").
// Ẩn chữ, chụp trang, rồi so màu chữ với màu nền thật ngay tại chỗ của chữ (lấy trung vị để bỏ qua nét trang trí mảnh).
async function measureContrast(page) {
  const n = await page.evaluate(async () => {
    const r = await axe.run(document, { runOnly: ['color-contrast'], resultTypes: ['incomplete'] });
    window.__tp = r.incomplete.flatMap(v => v.nodes).flatMap(x => {
      const e = document.querySelector(x.target[0]); if (!e || e.closest('[aria-hidden=true]')) return [];
      const c = getComputedStyle(e), b = e.getBoundingClientRect(), px = parseFloat(c.fontSize); let o = 1;
      for (let a = e; a; a = a.parentElement) o *= +getComputedStyle(a).opacity;
      const [R, G, B, A = 1] = c.color.match(/[\d.]+/g).map(Number);
      return b.width < 2 || b.height < 2 || o < .05 ? [] : [{ t: x.target[0], x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height, c: [R, G, B], a: A * o, need: px >= 24 || (px >= 18.66 && +c.fontWeight >= 700) ? 3 : 4.5 }];
    });
    return __tp.length;
  });
  if (!n) return { n, bad: [] };
  await page.addStyleTag({ content: '*,*::before,*::after{color:transparent!important;-webkit-text-fill-color:transparent!important;transition:none!important}' });
  const shot = (await page.screenshot({ fullPage: true, animations: 'disabled' })).toString('base64');
  const bad = await page.evaluate(async b64 => {
    const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
    const k = im.naturalWidth / innerWidth, cv = new OffscreenCanvas(im.naturalWidth, im.naturalHeight), g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
    const lum = c => { const [r, g_, b] = c.map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g_ + .0722 * b; };
    return __tp.flatMap(e => {
      const d = g.getImageData(e.x * k, e.y * k, Math.max(1, e.w * k), Math.max(1, e.h * k)).data, step = Math.max(1, Math.floor(d.length / 4 / 400)) * 4, all = [];
      for (let i = 0; i < d.length; i += step) { if (!d[i + 3]) continue; const bg = [d[i], d[i + 1], d[i + 2]], a = lum(e.c.map((v, j) => v * e.a + bg[j] * (1 - e.a))), b = lum(bg); all.push((Math.max(a, b) + .05) / (Math.min(a, b) + .05)); }
      const m = all.sort((a, b) => a - b)[all.length >> 1];
      return m < e.need - .05 ? [`\`${e.t}\` ${m.toFixed(1).replace('.', ',')}:1, cần ${String(e.need).replace('.', ',')}:1`] : [];
    });
  }, shot);
  return { n, bad };
}
async function checkBrowser(data) {
  let chromium, axe = null;
  try { ({ chromium } = require('playwright')); } catch { return skip('Mở trang bằng trình duyệt', 'chưa cài Playwright'); }
  try { axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch { skip('Khả năng tiếp cận', 'chưa cài axe-core'); }
  const srv = await serve(data.text), BASE = `http://127.0.0.1:${srv.address().port}${PREFIX}`;
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    // Mỗi loại trang một mẫu; hồ sơ lấy đủ kiểu: số 0, có kệ, có video, chỉ có tên
    const pick = f => data.rows.find(f)?.[12], kinds = [0, pick(r => r[3] && +r[12]), pick(r => r[8] && +r[12]), pick(r => ![2, 3, 4, 5, 6, 7, 8].some(i => r[i]))];
    const recs = [...new Set(kinds.filter(x => x !== undefined && x !== ''))].map(pad);
    const urls = ['', '#danh-muc', '#bo', '#ke', '#luu-tru', '#tim-hieu', ...(data.music.length ? ['#nghe-tieu', '#phong-nghe'] : []), ...recs.map(n => '#phap-khi-' + n), 'ho-so/', `ho-so/${recs[1] || '000'}/`, '#khong-gian-3d'];
    const js = new Map(), bad = new Map(), wide = [], img = [], blank = [], a11y = new Map(), links = new Set(), faint = []; let measured = 0;
    const note = (m, k, v) => m.set(k, new Set([...(m.get(k) || []), v]));
    const context = async (w, h, o) => { const c = await browser.newContext({ viewport: { width: w, height: h }, ...o }); await c.route(u => FRAMES.test(u.host) || u.host === 'docs.google.com', r => r.abort()); return c; };
    await pool(VPS.flatMap(([vn, w, h]) => urls.map(url => async () => {
      const ctx = await context(w, h, { reducedMotion: 'reduce' }), page = await ctx.newPage(), name = `/${url} (${vn})`;
      page.on('pageerror', e => note(js, e.message.split('\n')[0], name));
      page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|docs\.google/.test(m.text())) note(js, m.text().split('\n')[0].slice(0, 200), name); });
      page.on('response', r => { if (r.url().startsWith(BASE) && r.status() >= 400) note(bad, r.url().slice(BASE.length), name); });
      try {
        await page.goto(BASE + url, { waitUntil: 'load', timeout: 45000 });
        await page.waitForTimeout(url === '#khong-gian-3d' ? 3000 : 700);
        const s = await page.evaluate(() => ({
          over: document.documentElement.scrollWidth - innerWidth, text: (document.querySelector('main')?.innerText || '').trim().length, canvas: !!document.querySelector('#v-3d canvas'),
          img: [...document.images].filter(i => i.complete && !i.naturalWidth && i.src.startsWith(location.origin)).map(i => i.getAttribute('src')),
          links: [...document.querySelectorAll('a[href^="#"]')].map(a => a.getAttribute('href'))
        }));
        if (s.over > 1) wide.push(`${name}: rộng hơn màn hình ${s.over}px`);
        if (url === '#khong-gian-3d' ? !s.canvas : s.text < 20) blank.push(name);
        if (s.img.length) img.push(`${name}: ${s.img.join(', ')}`);
        s.links.forEach(l => links.add(l));
        if (axe && vn !== 'máy tính bảng') {
          await page.evaluate(axe);
          const res = await page.evaluate(() => axe.run(document, { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }).then(r => r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 4).map(n => n.target.join(' ')), n: v.nodes.length }))));
          for (const v of res) { const a = a11y.get(v.id) || { ...v, where: [] }; a.where.push(`${name}: ${v.n} chỗ, ví dụ ${v.nodes.slice(0, 2).map(x => '`' + x + '`').join(', ')}`); a11y.set(v.id, a); }
          // #danh-muc cùng nội dung với trang đầu; nền phòng 3D là khung hình động nên không đo
          if (url !== '#danh-muc' && url !== '#khong-gian-3d') { const m = await measureContrast(page); measured += m.n; if (m.bad.length) faint.push(`${name}: ${m.bad.length} chỗ, ví dụ ${m.bad.slice(0, 3).join('; ')}`); }
        }
      } catch (e) { note(js, 'Không mở được trang: ' + e.message.split('\n')[0], name); }
      await ctx.close();
    })), 4);
    const G = 'Hiển thị', list = m => [...m].map(([k, v]) => `${k}: ${[...v].slice(0, 3).join(', ')}${v.size > 3 ? ` và ${v.size - 3} chỗ khác` : ''}`);
    if (js.size) loi(G, 'Trang báo lỗi JavaScript', list(js), 'Mở trang ở đúng khổ màn hình, xem Console để biết dòng gây lỗi.');
    if (bad.size) loi(G, 'Trang gọi tệp không có', list(bad), 'Thêm lại tệp hoặc sửa đường dẫn.');
    if (blank.length) loi(G, 'Trang mở ra trống', blank, 'Kiểm tra định tuyến trong assets/app.js và dữ liệu của trang này.');
    if (img.length) loi(G, 'Ảnh của website bị hỏng', img, 'Thay ảnh hoặc sửa đường dẫn.');
    if (wide.length) canhBao(G, 'Trang bị cuộn ngang', wide, 'Tìm phần tử rộng hơn màn hình; cho xuống dòng hoặc đặt max-width:100%.');
    if (faint.length) canhBao('Khả năng tiếp cận', 'Chữ khó đọc trên nền có hiệu ứng', faint, 'Làm chữ đậm màu hơn hoặc giảm độ trong suốt của chữ.');
    if (axe) { done.push(`Độ rõ của chữ, trong đó ${measured} đoạn trên nền có hiệu ứng được đo bằng ảnh chụp`); skip('Độ rõ của chữ trong phòng 3D', 'nền là khung hình động, cần xem bằng mắt'); }
    for (const v of a11y.values()) (/critical|serious/.test(v.impact) ? canhBao : caiThien)('Khả năng tiếp cận', AXE_VI[v.id]?.[0] || v.help, v.where, AXE_VI[v.id]?.[1] || `Xem https://dequeuniversity.com/rules/axe/latest/${v.id}`);

    // Đi theo từng link neo và xem trang Nghe tiêu có nối được bản nhạc với cây tiêu không (theo đúng cách app.js hiện ra)
    const ctx = await context(1440, 900, { reducedMotion: 'reduce' }), page = await ctx.newPage();
    await page.goto(BASE); await page.waitForTimeout(500);
    const nums = new Set(data.rows.map(x => +x[12])), dead = [];
    for (const h of links) {
      const m = h.match(/^#phap-khi-(\d+)$/);
      if (m) { if (!nums.has(+m[1])) dead.push(h); continue; }
      if (h === '#') continue;
      await page.evaluate(x => { location.hash = x; }, h); await page.waitForTimeout(150);
      const ok = await page.evaluate(id => { const v = [...document.querySelectorAll('main > [id^="v-"]')].find(e => !e.hidden), t = document.getElementById(id); return !!v && (v.id !== 'v-home' || (!!t && !t.closest('[hidden]'))); }, h.slice(1));
      if (!ok) dead.push(h);
    }
    if (dead.length) loi('Đường dẫn và trang', 'Link trong website không dẫn tới đâu', dead, 'Sửa link hoặc thêm lại phần đích.');
    if (data.music.length) {
      await page.evaluate(() => { location.hash = '#nghe-tieu'; }); await page.waitForTimeout(500);
      const shown = await page.$$eval('#v-nghe .track', a => a.map(t => [t.querySelector('[data-play]')?.dataset.play, !!t.querySelector('.track-tieu')]));
      if (shown.length !== data.music.length) loi(G, 'Trang Nghe tiêu thiếu bản nhạc', `hiện ${shown.length}, bảng tính có ${data.music.length}`, 'Kiểm tra renderMusic() trong assets/app.js.');
      // Cây ngoài bộ sưu tập thì không cần link, không nhắc. Chỉ nhắc khi tên trùng một cây trong bộ mà lệch dấu, hoa thường: nhiều khả năng gõ nhầm
      const tron = t => String(t || '').replace(/\(.*?\)/g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\btieu\b/g, '').replace(/[^a-z0-9]/g, '');
      const ten = new Map(data.rows.map(x => [tron(x[1]), x]).filter(x => x[0]));
      const linked = new Map(shown), lone = data.music.filter(r => r[5] && linked.get(r[2]) === false && ten.has(tron(r[5]))).map(r => `${r[1] || '(chưa có tên bài)'}: “${r[5]}”, có phải số ${pad(ten.get(tron(r[5]))[12])} ${ten.get(tron(r[5]))[1]}?`);
      if (lone.length) canhBao('Nội dung bảng tính', 'Bản nhạc ghi tên cây tiêu lệch với tên trong bộ sưu tập', lone, 'Ở trang NgheTieu, cột F: ghi đúng danh xưng như Sheet1 (kể cả dấu) hoặc ghi số hiệu, để bài nhạc có link tới hồ sơ. Cây ngoài bộ sưu tập thì để nguyên.');
    }
    const q = data.rows.find(x => +x[12] > 0), ma = String(q[13] || q[0]);
    await page.goto(BASE + 'c/' + ma); await page.waitForTimeout(1200);
    const at = new URL(page.url()).hash;
    if (at !== '#phap-khi-' + pad(q[12])) loi('Đường dẫn và trang', 'Quét mã QR không mở đúng hồ sơ', `c/${ma} mở ${at || 'trang đầu'}, đúng ra là số ${pad(q[12])}`, 'Kiểm tra 404.html và phần đọc ?c= trong assets/app.js.');
    await ctx.close();

    // Tốc độ: đo một mình, giả lập điện thoại mạng 4G chậm (cùng mức với Lighthouse)
    const pc = await context(390, 844, { deviceScaleFactor: 2 }), pp = await pc.newPage(), cdp = await pc.newCDPSession(pp);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    let bytes = 0; const big = [], names = new Map();
    cdp.on('Network.responseReceived', e => names.set(e.requestId, e.response.url));
    cdp.on('Network.loadingFinished', e => { bytes += e.encodedDataLength; big.push([e.encodedDataLength, names.get(e.requestId) || '']); });
    await pp.addInitScript(() => { window.__p = { lcp: 0, cls: 0 }; new PerformanceObserver(l => l.getEntries().forEach(e => { __p.lcp = e.startTime; })).observe({ type: 'largest-contentful-paint', buffered: true }); new PerformanceObserver(l => l.getEntries().forEach(e => { if (!e.hadRecentInput) __p.cls += e.value; })).observe({ type: 'layout-shift', buffered: true }); });
    await pp.goto(BASE, { waitUntil: 'load', timeout: 60000 }); await pp.waitForTimeout(2500);
    const p = await pp.evaluate(() => window.__p), sec = (p.lcp / 1000).toFixed(1).replace('.', ',');
    const top = big.sort((a, b) => b[0] - a[0]).slice(0, 3).map(([b, u]) => `${u.replace(BASE, '').split('?')[0]} ${kb(b)}`);
    done.push(`Tốc độ trang đầu trên điện thoại mạng chậm: hiện nội dung chính sau ${sec} giây, tải ${kb(bytes)}, độ xô lệch ${p.cls.toFixed(2).replace('.', ',')}`);
    if (!p.lcp) skip('Tốc độ', 'trình duyệt không trả về số đo');
    if (p.lcp > 2500) (p.lcp > 4000 ? canhBao : caiThien)('Tốc độ', `Trang đầu hiện chậm trên điện thoại (${sec} giây, nên dưới 2,5 giây)`, top.map(x => 'Nặng nhất: ' + x), 'Giảm tệp nặng nhất; chỉ tải phần cần cho màn hình đầu.');
    if (p.cls > 0.1) canhBao('Tốc độ', `Nội dung bị xô lệch khi tải (${p.cls.toFixed(2)}, nên dưới 0,1)`, '', 'Đặt sẵn chiều rộng, chiều cao cho ảnh và phần nạp sau.');
    await pc.close();
    done.push(`${urls.length} trang × ${VPS.length} khổ màn hình${axe ? ', kèm khả năng tiếp cận' : ''}`);
  } finally { await browser.close(); srv.close(); }
}

/* ---------- Bản đang chạy trên mạng ---------- */
async function checkLive() {
  if (!NET) return skip('Website đang chạy', 'chạy với --khong-mang');
  const G = 'Website đang chạy', bad = []; let none = 0;
  const want = [['', 200, /<title>La Quán Tiêu/], ['assets/app.js', 200], ['data/snapshot.js', 200, /TIEU_SNAPSHOT/], ['sitemap.xml', 200, /<urlset/], ['ho-so/', 200], ['ho-so/001/', 200], ['assets/og.jpg', 200], ['c/001', 404, /location\.replace/]];
  await pool(want.map(([p, code, re]) => async () => {
    const r = await get(SITE + p); if (!r) return none++;
    const t = await r.text(); if (r.status !== code || (re && !re.test(t))) bad.push(`/${p}: mã ${r.status}${r.status === code ? ', nội dung không đúng' : ''}`);
  }), 4);
  if (none === want.length) return skip(G, 'không kết nối được từ máy kiểm tra');
  if (bad.length || none) loi(G, 'Có địa chỉ trên website thật không mở được', [...bad, none && `${none} địa chỉ không trả lời sau 3 lần thử`], 'Mở tab Actions, xem lần “pages build and deployment” gần nhất; kiểm tra Settings → Pages.');
  done.push('Website thật tại ' + SITE);
}

/* ---------- Báo cáo ---------- */
function report(data, sec) {
  const ord = { loi: ['Lỗi cần sửa', '🔴'], canhbao: ['Cảnh báo', '🟡'], caithien: ['Hướng cải thiện', '🔵'] };
  const of = m => found.filter(f => f.muc === m), L = of('loi').length, C = of('canhbao').length, K = of('caithien').length;
  const md = s => s.replace(/[<>|]/g, c => ({ '<': '&lt;', '>': '&gt;', '|': '\\|' }[c]));
  const when = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' });
  const out = ['# Báo cáo kiểm tra website La Quán Tiêu', '', `${when} (giờ Việt Nam) · dữ liệu từ ${data?.src || 'bản lưu'} · mất ${sec} giây`, '',
    `**${L ? `Có ${L} lỗi cần sửa.` : 'Không tìm thấy lỗi.'}** ${C} cảnh báo, ${K} hướng cải thiện.${skipped.length ? ` Có ${skipped.length} phần chưa kiểm tra được.` : ''}`, ''];
  for (const m of Object.keys(ord)) {
    const fs_ = of(m); if (!fs_.length) continue;
    out.push(`## ${ord[m][1]} ${ord[m][0]}`, '');
    for (const f of fs_) {
      out.push(`### ${md(f.ten)}`, '', `*${f.nhom}*`, '');
      const li = f.cho.map(x => '- ' + md(x));
      if (li.length > 6) out.push(`<details><summary>${li.length} chỗ</summary>`, '', ...li, '', '</details>', ''); else if (li.length) out.push(...li, '');
      out.push(`**Cách làm:** ${md(f.sua)}`, '');
    }
  }
  if (skipped.length) out.push('## ⚪ Chưa kiểm tra được', '', ...skipped.map(s => '- ' + md(s)), '');
  out.push('## Đã kiểm tra', '', ...done.map(s => '- ' + md(s)), '');
  return out.join('\n');
}

(async () => {
  const t0 = Date.now(); let data = null;
  // Một phần hỏng không làm mất kết quả các phần khác, nhưng phải tính là lỗi
  const run = async (ten, f) => { try { return await f(); } catch (e) { loi('Công cụ kiểm tra', `Phần “${ten}” bị dừng giữa chừng`, e.message.split('\n')[0], 'Chạy lại; nếu vẫn dừng thì sửa tools/kiem-tra.cjs hoặc phần website mà lỗi nhắc tới.'); } };
  data = await run('Google Sheets', loadData);
  if (data) await run('Nội dung', () => checkData(data));
  await run('Tệp tĩnh', checkStatic);
  if (data) await Promise.all([run('Video và ảnh', () => checkMedia(data)), run('Website đang chạy', checkLive), run('Trình duyệt', () => checkBrowser(data))]);
  const md = report(data, Math.round((Date.now() - t0) / 1000));
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, md);
  // Bản cho máy đọc: tools/gui-bao-cao.cjs dùng để biết có gì mới so với lần trước
  fs.writeFileSync(OUT.replace(/\.md$/, '') + '.json', JSON.stringify({ found, skipped }));
  console.log(md); console.log('Đã lưu: ' + OUT);
  process.exit(found.some(f => f.muc === 'loi') ? 1 : 0);
})();
