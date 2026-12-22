/* Cổng kiểm tra chức năng giao diện ngoài phòng 3D · La Quán Tiêu
   ------------------------------------------------------------
   Khoá lại hành vi hiện có trước khi tái thiết kế giao diện: định tuyến, đường dẫn cũ và mã QR, số hiệu,
   tìm kiếm, bộ lọc, cách hiển thị, gian, hồ sơ, media, kệ, bộ, lưu trữ, metadata, chuyển trang.
   Kiểm tra theo HÀNH VI và DỮ LIỆU, không theo tên lớp CSS, để vẫn dùng được sau khi giao diện đổi.
   Nơi nào bắt buộc phải chọn phần tử, bộ chọn được gom ở khối SEL bên dưới: khi giao diện mới đổi cấu trúc,
   chỉ sửa SEL, không sửa phép kiểm tra.

   Chạy trên trang thật, qua một máy chủ tĩnh ở thư mục gốc repo:
     python3 -m http.server 8774 --bind 127.0.0.1
     node tools/check-site.cjs 8774                    # tất cả các phần
     node tools/check-site.cjs 8774 --only routes,qr
     node tools/check-site.cjs 8774 --shots before     # thêm ảnh chụp mọi trang ở 3 khổ → shots/site/before/
   Google Sheets bị chặn để dữ liệu cố định (bản lưu data/snapshot.js), trừ phần "live".
   Cần Playwright và Chromium. Mỗi kiểm tra in PASS/FAIL; có lỗi thì thoát mã 1. Hết thì in ALL PASS. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');

const port = process.argv[2] || '8774';
const BASE = `http://127.0.0.1:${port}/`;
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const ONLY = arg('--only') ? arg('--only').split(',') : null;
const SHOTS = arg('--shots');
const SECTIONS = ['data', 'routes', 'qr', 'search', 'filters', 'view', 'halls', 'record', 'media', 'indexes', 'meta', 'nav', 'motion', 'print', 'live', 'shots'];
const unknown = (ONLY || []).filter(s => !SECTIONS.includes(s));
if (unknown.length) { console.error('Không có phần kiểm tra: ' + unknown.join(', ') + ' (có: ' + SECTIONS.join(', ') + ')'); process.exit(2); }
const want = s => s === 'shots' ? !!SHOTS && (!ONLY || ONLY.includes(s)) : !ONLY || ONLY.includes(s);
const VIEWPORTS = [{ name: 'desktop', width: 1440, height: 900 }, { name: 'tablet', width: 820, height: 1180 }, { name: 'phone', width: 390, height: 844 }];

/* Bộ chọn phụ thuộc giao diện hiện tại. Giai đoạn sau: chỉ cập nhật ở đây. */
const SEL = {
  views: ['#v-home', '#v-detail', '#v-bo', '#v-ke', '#v-luu-tru', '#v-3d'],
  search: '#q',                       // ô tìm trong danh mục
  count: '#count',                    // dòng đếm kết quả
  results: '#rooms a[href^="#phap-khi-"]',
  chip: k => `[data-f="${k}"]`,
  selBo: '#fBo', selNhom: '#fNhom',
  view: v => `[data-view="${v}"]`,
  hallTab: '#halls [role=tab]',
  notice: '#notice',
  recTitle: '#v-detail h1',
  recVerse: '#v-detail #verse p',
  recPrev: '#v-detail a.prev', recNext: '#v-detail a.next',
  recVideo: '#v-detail .recital iframe',
  stage: '#stage', thumbs: '#v-detail .thumbs button',
  keItems: '#v-ke a[href^="#phap-khi-"]',
  archRows: '#v-luu-tru tbody tr',
  navCurrent: '[data-nav][aria-current=page]',
  find: '[data-find]',
  skip: '.skip'
};

let failed = 0, passed = 0, known = 0;
const ok = (name, cond, why) => { if (cond) { passed++; console.log('PASS ' + name); } else { failed++; console.log('FAIL ' + name + ': ' + (why ?? '')); } };
// Lỗi đã có trên website trước khi tái thiết kế (ghi nhận 22/12/2026). Không chặn cổng kiểm tra, nhưng in KNOWN
// để thấy được; khi đã sửa thì in FIXED để chuyển thành kiểm tra thường.
const KNOWN = {
  'find-focus': 'Bấm kính lúp từ trang khác: chuyển tới danh mục nhưng ô tìm không nhận con trỏ',
  'vt-skipped': 'Đổi trang liên tiếp nhanh: trình duyệt báo “Transition was skipped” (View Transition bị bỏ qua, không ảnh hưởng hiển thị)'
};
const knownIssue = (key, stillBroken) => { if (stillBroken) { known++; console.log('KNOWN ' + KNOWN[key]); } else console.log('FIXED ' + KNOWN[key] + ' → chuyển thành kiểm tra thường'); };
const noise = t => /docs\.google\.com|ERR_TUNNEL|ERR_FAILED|Failed to load resource|net::ERR/.test(t);
const VT_SKIP = /Transition was skipped/;
const pad = n => String(n).padStart(3, '0');

// Dữ liệu tham chiếu: đọc thẳng từ bản lưu, độc lập với app.js
global.window = {};
require(path.join(__dirname, '..', 'data', 'snapshot.js'));
const ROWS = window.TIEU_SNAPSHOT;
const N = ROWS.length;
const has = i => ROWS.filter(r => String(r[i] ?? '').trim());
const KE = has(3).length, THE = has(2).length, VID = has(8).length;
const FLUTE_KE = ROWS.filter(r => +r[12] > 0 && String(r[3] || '').trim()).length;

async function open(browser, vp = VIEWPORTS[0], opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, ...opts });
  if (!opts.live) await ctx.route(/docs\.google\.com/, r => r.abort());
  // Khung nhúng bên ngoài: chỉ kiểm tra mã nhúng được tạo, không tải thật (không phụ thuộc mạng)
  await ctx.route(/youtube-nocookie\.com|drive\.google\.com|sketchfab\.com|vimeo\.com|cdn\.jsdelivr\.net|example\.org/, r => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.vtSkipped = 0;
  page.on('pageerror', e => { if (VT_SKIP.test(e.message)) page.vtSkipped++; else errs.push(e.message); });
  page.on('console', m => { if (m.type() !== 'error' || noise(m.text())) return; if (VT_SKIP.test(m.text())) page.vtSkipped++; else errs.push(m.text()); });
  page.errs = errs;
  page.ctx = ctx;
  return page;
}
const go = async (page, url, wait = 500) => { await page.goto(BASE + url); await page.waitForTimeout(wait); };
const visibleView = page => page.evaluate(ids => ids.filter(id => { const e = document.querySelector(id); return e && !e.hidden; }), SEL.views);
const hash = page => page.evaluate(() => location.hash);

/* ---------- Dữ liệu & số hiệu ---------- */
async function data(browser) {
  const t = 'data: ';
  ok(t + 'bản lưu có 157 dòng', N === 157, N);
  const nums = ROWS.map(r => +r[12]).sort((a, b) => a - b);
  ok(t + 'số hiệu liền mạch 0…' + (N - 1), nums.every((n, i) => n === i), nums.join(','));
  const page = await open(browser);
  await go(page, '#danh-muc', 800);
  // Mỗi số hiệu 0…156 phải mở đúng hồ sơ, danh xưng khớp cột C (sau khi làm gọn hiển thị)
  const bad = [];
  for (const r of ROWS) {
    const n = +r[12];
    await page.evaluate(h => { location.hash = h; }, '#phap-khi-' + pad(n));
    await page.waitForFunction(h => location.hash === h && !document.querySelector('#v-detail').hidden, '#phap-khi-' + pad(n), { timeout: 4000 }).catch(() => {});
    const h1 = (await page.textContent(SEL.recTitle).catch(() => '')) || '';
    const core = String(r[1]).replace(/\(.*$/, '').replace(/^\.\s*/, '').trim();
    if (!h1.includes(core)) bad.push(n + ':' + h1);
  }
  ok(t + 'cả 157 hồ sơ mở đúng danh xưng', !bad.length, bad.slice(0, 5).join(' | '));
  await go(page, '#phap-khi-000');
  ok(t + 'số 0 là Shaku Hachi, tên hiển thị “Tú Ban Tiêu (Shaku Hachi)”', (await page.textContent(SEL.recTitle)).trim() === 'Tú Ban Tiêu (Shaku Hachi)', await page.textContent(SEL.recTitle));
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.ctx.close();
}

/* ---------- Định tuyến & đường dẫn cũ ---------- */
async function routes(browser) {
  const t = 'routes: ';
  const page = await open(browser);
  const cases = [['', '#v-home', 'home'], ['#danh-muc', '#v-home', 'catalogue'], ['#bo', '#v-bo', 'bo'], ['#ke', '#v-ke', 'ke'], ['#luu-tru', '#v-luu-tru', 'luu-tru'], ['#khong-gian-3d', '#v-3d', '3d'], ['#phap-khi-027', '#v-detail', 'catalogue']];
  for (const [h, v, nav] of cases) {
    await go(page, h, 600);
    const vis = await visibleView(page);
    ok(t + `${h || '#'} → ${v}`, vis.length === 1 && vis[0] === v, vis.join(','));
    ok(t + `${h || '#'}: mục menu đang mở “${nav}”`, await page.evaluate(s => document.querySelector(s)?.dataset.nav, SEL.navCurrent) === nav, '');
  }
  // Đường dẫn cũ đổi sang dạng mới, không tạo thêm mục lịch sử
  for (const [from, to] of [['#the-tanh', '#bo'], ['#hien-vat-005', '#phap-khi-005'], ['#cay-004', '#phap-khi-003'], ['#cay-001', '#phap-khi-001']]) {
    await go(page, from, 600);
    ok(t + `${from} → ${to}`, await hash(page) === to, await hash(page));
  }
  // Chuyển qua lại bằng hashchange (không tải lại trang)
  await go(page, '#ke', 400);
  await page.evaluate(() => { window.__keep = 1; location.hash = '#phap-khi-010'; });
  await page.waitForTimeout(500);
  ok(t + 'đổi trang bằng hash không tải lại', await page.evaluate(() => window.__keep === 1 && !document.querySelector('#v-detail').hidden), '');
  await page.goBack(); await page.waitForTimeout(500);
  ok(t + 'nút Quay lại về trang trước', (await hash(page)) === '#ke' && (await visibleView(page))[0] === '#v-ke', await hash(page));
  // Số hiệu không có: thông báo nhẹ rồi về trang đầu
  await go(page, '#phap-khi-999', 700);
  ok(t + 'số hiệu không tồn tại → về trang đầu', (await hash(page)) === '' && (await visibleView(page))[0] === '#v-home', await hash(page));
  ok(t + 'số hiệu không tồn tại → có thông báo', await page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && /Không tìm thấy/.test(e.textContent); }, SEL.notice), '');
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  knownIssue('vt-skipped', page.vtSkipped > 0);
  await page.ctx.close();
}

/* ---------- Mã QR và đường dẫn dạng thư mục (404.html) ---------- */
async function qr(browser) {
  const t = 'qr: ';
  const page = await open(browser);
  const notFound = fs.readFileSync(path.join(__dirname, '..', '404.html'), 'utf8');
  // Máy chủ tĩnh không phục vụ 404.html như GitHub Pages: giả lập bằng cách trả 404.html cho /c/…, /phap-khi/…
  await page.ctx.route(/\/(c|phap-khi|hien-vat)\/\d+\/?(#.*)?$/, r => r.fulfill({ status: 404, contentType: 'text/html', body: notFound }));
  for (const [url, to] of [['c/4', '#phap-khi-003'], ['c/004', '#phap-khi-003'], ['c/1', '#phap-khi-001'], ['phap-khi/12', '#phap-khi-012'], ['hien-vat/7', '#phap-khi-007'], ['?c=4', '#phap-khi-003'], ['?p=12', '#phap-khi-012'], ['?c=157', '#phap-khi-156']]) {
    await go(page, url, 900);
    const u = new URL(page.url());
    ok(t + `/${url} → ${to}`, u.hash === to && !(await visibleView(page)).includes('#v-home') && u.search === '', u.pathname + u.search + u.hash);
  }
  // Mã QR không có trong bản lưu: chờ dữ liệu trực tiếp; Sheet bị chặn nên phải báo không tìm thấy
  await go(page, '?c=9999', 1500);
  ok(t + 'mã QR không tồn tại → thông báo', await page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && /9999/.test(e.textContent); }, SEL.notice), '');
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.ctx.close();
}

/* ---------- Tìm kiếm ---------- */
async function search(browser) {
  const t = 'search: ';
  const page = await open(browser);
  await go(page, '#danh-muc', 700);
  const q = async s => { await page.fill(SEL.search, s); await page.waitForTimeout(250); return page.$$eval(SEL.results, as => as.map(a => a.getAttribute('href'))); };
  ok(t + 'theo số “42” có số 042', (await q('42')).includes('#phap-khi-042'), '');
  ok(t + 'theo số “042” có số 042', (await q('042')).includes('#phap-khi-042'), '');
  ok(t + 'không dấu “tanh khong” ra số 104', (await q('tanh khong')).includes('#phap-khi-104'), '');
  ok(t + 'có dấu “Tánh Không” ra số 104', (await q('Tánh Không')).includes('#phap-khi-104'), '');
  ok(t + 'theo tên “ban nguyet” ra số 002', (await q('ban nguyet')).includes('#phap-khi-002'), '');
  ok(t + '“đ” = “d”: “dao” ra số 011 Đồng Dao', (await q('dong dao')).includes('#phap-khi-011'), '');
  ok(t + 'theo loại “shaku” ra số 0', (await q('shaku')).includes('#phap-khi-000'), '');
  ok(t + 'theo giải nghĩa “phap gioi” ra số 104', (await q('phap gioi')).includes('#phap-khi-104'), '');
  const none = await q('zzzzqqq');
  ok(t + 'không khớp → danh sách rỗng và lời báo', !none.length && /Không tìm thấy/.test(await page.textContent('#rooms')), none.length);
  ok(t + 'dòng đếm “… pháp khí phù hợp”', /phù hợp/.test(await page.textContent(SEL.count)), await page.textContent(SEL.count));
  const all = await q('');
  ok(t + 'xoá ô tìm → về gian, số 0 không nằm trong danh mục', all.length > 0 && !all.includes('#phap-khi-000'), all.length);
  // Nút kính lúp ở đầu trang: tại danh mục thì đưa con trỏ vào ô tìm; từ trang khác thì chuyển tới danh mục
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click(SEL.find); await page.waitForTimeout(500);
  ok(t + 'kính lúp (đang ở danh mục) → ô tìm có con trỏ', await page.evaluate(s => document.activeElement === document.querySelector(s), SEL.search), '');
  await go(page, '#ke', 500);
  await page.click(SEL.find); await page.waitForTimeout(800);
  ok(t + 'kính lúp từ trang Kệ → tới danh mục', (await hash(page)) === '#danh-muc', await hash(page));
  knownIssue('find-focus', !(await page.evaluate(s => document.activeElement === document.querySelector(s), SEL.search)));
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.ctx.close();
}

/* ---------- Bộ lọc ---------- */
async function filters(browser) {
  const t = 'filters: ';
  const page = await open(browser);
  await go(page, '#danh-muc', 700);
  const exists = async k => !!(await page.$(SEL.chip(k)));
  ok(t + 'có chip Tất cả, Kệ, Thể tánh, Video (có dữ liệu)', (await exists('all')) && (await exists('ke')) && (await exists('the')) && (await exists('video')), '');
  ok(t + 'không có chip Ảnh, 360° (chưa có dữ liệu)', !(await exists('anh')) && !(await exists('x360')), '');
  ok(t + 'ô chọn Bộ, Nhóm ẩn khi chưa có dữ liệu', await page.evaluate(([a, b]) => document.querySelector(a).hidden && document.querySelector(b).hidden, [SEL.selBo, SEL.selNhom]), '');
  const n = async () => (await page.$$(SEL.results)).length;
  await page.click(SEL.chip('ke')); await page.waitForTimeout(300);
  ok(t + `Kệ → ${FLUTE_KE} cây tiêu`, (await n()) === FLUTE_KE, await n());
  ok(t + 'chip đang chọn có aria-pressed', (await page.getAttribute(SEL.chip('ke'), 'aria-pressed')) === 'true', '');
  await page.click(SEL.chip('video')); await page.waitForTimeout(300);
  ok(t + `Video → ${VID} pháp khí`, (await n()) === VID, await n());
  await page.fill(SEL.search, '151'); await page.waitForTimeout(250);
  ok(t + 'lọc + tìm cùng lúc (Video + “151”) → 1', (await n()) === 1, await n());
  await page.fill(SEL.search, ''); await page.click(SEL.chip('all')); await page.waitForTimeout(300);
  ok(t + 'Tất cả → về xem theo gian (50)', (await n()) === 50, await n());
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.ctx.close();
}

/* ---------- Cách hiển thị (lưới / sổ) và ghi nhớ ---------- */
async function view(browser) {
  const t = 'view: ';
  const page = await open(browser);
  await go(page, '#danh-muc', 700);
  await page.click(SEL.view('list')); await page.waitForTimeout(300);
  ok(t + 'chuyển sang Sổ', (await page.getAttribute(SEL.view('list'), 'aria-pressed')) === 'true', '');
  ok(t + 'lưu vào localStorage “tieu-view”', (await page.evaluate(() => localStorage.getItem('tieu-view'))) === 'list', '');
  await page.reload(); await page.waitForTimeout(700);
  ok(t + 'tải lại vẫn là Sổ', (await page.getAttribute(SEL.view('list'), 'aria-pressed')) === 'true', '');
  ok(t + 'Sổ vẫn dẫn tới hồ sơ', (await page.$$(SEL.results)).length === 50, (await page.$$(SEL.results)).length);
  await page.click(SEL.view('grid'));
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.ctx.close();
}

/* ---------- Gian (khoảng 50 số hiệu khi chưa có Bộ) ---------- */
async function halls(browser) {
  const t = 'halls: ';
  const page = await open(browser);
  await go(page, '#danh-muc', 700);
  const tabs = await page.$$(SEL.hallTab);
  ok(t + 'có 4 gian', tabs.length === 4, tabs.length);
  const sizes = [];
  for (let i = 0; i < tabs.length; i++) { await (await page.$$(SEL.hallTab))[i].click(); await page.waitForTimeout(200); sizes.push((await page.$$(SEL.results)).length); }
  ok(t + 'số pháp khí mỗi gian 50/50/50/6', sizes.join('/') === '50/50/50/6', sizes.join('/'));
  await (await page.$$(SEL.hallTab))[0].click();
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(200);
  ok(t + 'phím → chuyển gian và giữ tiêu điểm', await page.evaluate(s => { const a = document.activeElement; return a.getAttribute('role') === 'tab' && a.getAttribute('aria-selected') === 'true' && [...document.querySelectorAll(s)].indexOf(a) === 1; }, SEL.hallTab), '');
  ok(t + 'gian II bắt đầu từ số 051', (await page.$$eval(SEL.results, as => as[0].getAttribute('href'))) === '#phap-khi-051', '');
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.ctx.close();
}

/* ---------- Hồ sơ ---------- */
async function record(browser) {
  const t = 'record: ';
  const page = await open(browser);
  await go(page, '#phap-khi-002', 700);
  const ke2 = ROWS.find(r => +r[12] === 2)[3].split(/\n\s*\n/).length;
  ok(t + 'kệ số 002 chia đúng số khổ', (await page.$$(SEL.recVerse)).length === ke2, (await page.$$(SEL.recVerse)).length);
  ok(t + 'kệ giữ nguyên văn (dòng đầu)', (await page.textContent(SEL.recVerse)).includes('Này ai ở đâu xa'), '');
  ok(t + 'trước/sau của 002 là 001/003', (await page.getAttribute(SEL.recPrev, 'href')) === '#phap-khi-001' && (await page.getAttribute(SEL.recNext, 'href')) === '#phap-khi-003', '');
  await go(page, '#phap-khi-000', 500);
  ok(t + 'số 0 không có “trước”, “sau” là 001', !(await page.$(SEL.recPrev)) && (await page.getAttribute(SEL.recNext, 'href')) === '#phap-khi-001', '');
  await go(page, '#phap-khi-156', 500);
  ok(t + 'số cuối không có “sau”', !(await page.$(SEL.recNext)), '');
  // Video Thầy đọc kệ: các số có cột K
  const vids = ROWS.filter(r => String(r[8] || '').trim()).map(r => +r[12]);
  for (const n of vids) {
    await go(page, '#phap-khi-' + pad(n), 500);
    const src = await page.getAttribute(SEL.recVideo, 'src').catch(() => null);
    ok(t + `số ${pad(n)} có video nhúng (youtube-nocookie/drive)`, !!src && /youtube-nocookie\.com\/embed|drive\.google\.com\/file\/d\/.+\/preview/.test(src), src);
  }
  await go(page, '#phap-khi-010', 500);
  ok(t + 'chưa có ảnh: khung tư liệu báo đang thực hiện, không có ảnh giả', await page.evaluate(s => !document.querySelector(s + ' img') && /đang được thực hiện/.test(document.querySelector(s).textContent), SEL.stage), '');
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.ctx.close();
}

/* ---------- Media: dùng dữ liệu giả (bản lưu được thay khi tải) để thử ảnh, ảnh xoay 360°, link độc ---------- */
async function media(browser) {
  const t = 'media: ';
  const page = await open(browser);
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==', 'base64');
  await page.ctx.route(/fake-img|lh3\.googleusercontent\.com/, r => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  const rows = JSON.parse(JSON.stringify(ROWS));
  const row = n => rows.find(r => +r[12] === n);
  row(1)[7] = 'https://drive.google.com/file/d/FAKEID123/view, http://127.0.0.1:' + port + '/fake-img-2.png';
  row(2)[7] = 'javascript:alert(1)';
  row(2)[8] = 'javascript:alert(2)';
  row(5)[9] = 'https://sketchfab.com/3d-models/tieu-0123456789abcdef0123456789abcdef';
  row(6)[9] = 'https://vimeo.com/123456';
  row(7)[9] = 'https://example.org/tieu.glb';
  row(8)[9] = 'https://example.org/tu-lieu';
  // Bộ giả cho số 1–20 và 21–40: gian phải chia theo Bộ, ô chọn Bộ phải hiện, trang Bộ phải có mục lục
  rows.forEach(r => { const n = +r[12]; if (n >= 1 && n <= 20) r[10] = 'Bộ Phong'; else if (n >= 21 && n <= 40) r[10] = 'Bộ Thuỷ'; });
  const spin = { 1: { f: Array.from({ length: 8 }, (_, i) => `http://127.0.0.1:${port}/fake-img-s${i}.png`), l: false }, 3: { f: ['http://127.0.0.1:' + port + '/fake-img-x.png'], l: false } };
  await page.ctx.route(/data\/snapshot\.js/, r => r.fulfill({ contentType: 'application/javascript', body: `window.TIEU_SNAPSHOT=${JSON.stringify(rows)};window.TIEU_SPIN=${JSON.stringify(spin)};` }));
  await go(page, '#phap-khi-001', 900);
  ok(t + 'ảnh xoay 360° đứng đầu, có thanh trượt', !!(await page.$(SEL.stage + ' [role=slider]')), '');
  const th = await page.$$(SEL.thumbs);
  ok(t + 'dãy ảnh: xoay 360° + 2 ảnh', th.length === 3, th.length);
  const v0 = await page.getAttribute(SEL.stage + ' [role=slider]', 'aria-valuenow');
  await page.focus(SEL.stage + ' [role=slider]'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
  const v1 = await page.getAttribute(SEL.stage + ' [role=slider]', 'aria-valuenow');
  ok(t + 'phím ← đổi góc chụp', v0 !== v1, v0 + '→' + v1);
  await th[1].click(); await page.waitForTimeout(300);
  const img = await page.$eval(SEL.stage + ' img', i => ({ src: i.getAttribute('src'), set: i.getAttribute('srcset') })).catch(() => null);
  ok(t + 'ảnh Drive đổi sang lh3, có srcset', !!img && /lh3\.googleusercontent\.com\/d\/FAKEID123=w1600/.test(img.src) && /w2400/.test(img.set || ''), JSON.stringify(img));
  ok(t + 'nút ảnh đang chọn có aria-pressed', (await th[1].getAttribute('aria-pressed')) === 'true', '');
  await go(page, '#phap-khi-002', 600);
  const bad = await page.evaluate(() => [...document.querySelectorAll('[src],[href]')].map(e => e.getAttribute('src') || e.getAttribute('href')).filter(u => /^\s*javascript:/i.test(u)));
  ok(t + 'link “javascript:” trong Sheet không thành src/href', !bad.length, bad.join(' '));
  await go(page, '#phap-khi-003', 500);
  ok(t + 'chuỗi xoay dưới 8 ảnh bị bỏ qua', !(await page.$(SEL.stage + ' [role=slider]')), '');
  const stageHTML = async n => { await go(page, '#phap-khi-' + pad(n), 500); return page.$eval(SEL.stage, e => e.innerHTML); };
  ok(t + 'Sketchfab → khung nhúng sketchfab.com/models/…/embed', /sketchfab\.com\/models\/0123456789abcdef0123456789abcdef\/embed/.test(await stageHTML(5)), '');
  ok(t + 'Vimeo → player.vimeo.com/video/123456', /player\.vimeo\.com\/video\/123456/.test(await stageHTML(6)), '');
  ok(t + '.glb → <model-viewer>', /<model-viewer[^>]+tieu\.glb/.test(await stageHTML(7)), '');
  const ext = await stageHTML(8);
  ok(t + 'link lạ → nút “Mở tư liệu” mở tab mới', /href="https:\/\/example\.org\/tu-lieu"/.test(ext) && /target="_blank"/.test(ext) && /noopener/.test(ext), '');
  // Bộ
  await go(page, '#danh-muc', 600);
  const tabs = await page.$$eval(SEL.hallTab, b => b.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  ok(t + 'có Bộ: gian chia theo Bộ', tabs.some(x => /Bộ Phong/.test(x)) && tabs.some(x => /Bộ Thuỷ/.test(x)), tabs.join(' | '));
  ok(t + 'có Bộ: ô chọn Bộ hiện', await page.evaluate(s => !document.querySelector(s).hidden, SEL.selBo), '');
  await page.selectOption(SEL.selBo, 'Bộ Thuỷ'); await page.waitForTimeout(300);
  ok(t + 'chọn Bộ Thuỷ → 20 pháp khí', (await page.$$(SEL.results)).length === 20, (await page.$$(SEL.results)).length);
  await go(page, '#bo', 600);
  const boTxt = await page.textContent('#v-bo');
  ok(t + 'trang Bộ liệt kê Bộ Phong, Bộ Thuỷ', /Bộ Phong/.test(boTxt) && /Bộ Thuỷ/.test(boTxt), '');
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.ctx.close();
}

/* ---------- Kệ, Bộ, Lưu trữ ---------- */
async function indexes(browser) {
  const t = 'indexes: ';
  const page = await open(browser);
  await go(page, '#ke', 600);
  const ke = await page.$$eval(SEL.keItems, as => as.map(a => a.getAttribute('href')));
  ok(t + `Kệ: ${KE} bài, mỗi bài dẫn tới hồ sơ`, ke.length === KE, ke.length);
  ok(t + 'Kệ: có bài của số 0', ke.includes('#phap-khi-000'), '');
  await go(page, '#bo', 600);
  ok(t + 'Bộ: chưa có dữ liệu → lời giải thích', /cột “Bộ”/.test(await page.textContent('#v-bo')), '');
  await go(page, '#luu-tru', 600);
  ok(t + `Lưu trữ: ${N} dòng`, (await page.$$(SEL.archRows)).length === N, (await page.$$(SEL.archRows)).length);
  const sum = await page.textContent('#v-luu-tru');
  ok(t + `Lưu trữ: đếm đúng kệ ${KE}, thể tánh ${THE}, video ${VID}`, sum.includes(String(KE)) && sum.includes(String(THE)) && sum.includes(String(VID)), '');
  ok(t + 'Lưu trữ: mỗi dòng dẫn tới hồ sơ', (await page.$$('#v-luu-tru tbody a[href^="#phap-khi-"]')).length === N, '');
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.ctx.close();
}

/* ---------- Tiêu đề trang, mô tả ---------- */
async function meta(browser) {
  const t = 'meta: ';
  const page = await open(browser);
  const def = 'La Quán Tiêu · Bộ sưu tập pháp khí của Thầy Trịnh Thắng';
  for (const [h, re] of [['', new RegExp('^' + def + '$')], ['#phap-khi-027', /^Pháp khí số 027 · .+ — La Quán Tiêu$/], ['#phap-khi-000', /^Pháp khí số 0 · Shaku Hachi · .+ — La Quán Tiêu$/], ['#bo', /^Bộ — La Quán Tiêu$/], ['#ke', /^Kệ — La Quán Tiêu$/], ['#luu-tru', /^Lưu trữ — La Quán Tiêu$/], ['#khong-gian-3d', /^Không gian 3D — La Quán Tiêu$/]]) {
    await go(page, h, 600);
    ok(t + `tiêu đề ${h || '#'}`, re.test(await page.title()), await page.title());
  }
  await go(page, '#phap-khi-104', 500);
  ok(t + 'mô tả hồ sơ chứa thể tánh', /Tánh Không/.test(await page.getAttribute('meta[name=description]', 'content')), '');
  await page.ctx.close();
}

/* ---------- Điều hướng: bỏ qua điều hướng, giữ vị trí cuộn sảnh ---------- */
async function nav(browser) {
  const t = 'nav: ';
  const page = await open(browser);
  await go(page, '#phap-khi-020', 600);
  await page.keyboard.press('Tab');
  ok(t + 'Tab đầu tiên tới “Bỏ qua điều hướng”', await page.evaluate(s => document.activeElement === document.querySelector(s), SEL.skip), '');
  await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  ok(t + 'Bỏ qua điều hướng: không đổi đường dẫn, tiêu điểm vào nội dung', (await hash(page)) === '#phap-khi-020' && await page.evaluate(() => document.activeElement.id === 'main'), await hash(page));
  await go(page, '', 600);
  await page.evaluate(() => window.scrollTo(0, 1800)); await page.waitForTimeout(300);
  const y0 = await page.evaluate(() => scrollY);
  await page.evaluate(() => { location.hash = '#ke'; }); await page.waitForTimeout(500);
  await page.evaluate(() => { location.hash = ''; }); await page.waitForTimeout(600);
  const y1 = await page.evaluate(() => scrollY);
  ok(t + 'quay lại sảnh giữ vị trí cuộn', Math.abs(y1 - y0) < 40, y0 + '→' + y1);
  for (const vp of VIEWPORTS) {
    const p = await open(browser, vp);
    for (const h of ['', '#danh-muc', '#phap-khi-001', '#bo', '#ke', '#luu-tru']) {
      await go(p, h, 400);
      const w = await p.evaluate(() => document.documentElement.scrollWidth);
      if (w > vp.width) ok(t + `${vp.name} ${h || '#'}: không cuộn ngang`, false, w);
    }
    ok(t + `${vp.name}: không trang nào cuộn ngang`, true);
    await p.ctx.close();
  }
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.ctx.close();
}

/* ---------- Giảm chuyển động ---------- */
async function motion(browser) {
  const t = 'motion: ';
  const page = await open(browser, VIEWPORTS[0], { reducedMotion: 'reduce' });
  await go(page, '', 600);
  ok(t + 'giảm chuyển động: không bật lớp “motion”', !(await page.evaluate(() => document.documentElement.classList.contains('motion'))), '');
  await go(page, '#phap-khi-001', 600);
  ok(t + 'giảm chuyển động: kệ hiện ngay, không ẩn chờ cuộn', !(await page.evaluate(() => document.querySelector('#verse')?.classList.contains('reveal'))), '');
  await page.ctx.close();
  const p2 = await open(browser);
  await go(p2, '', 600);
  ok(t + 'bình thường: có lớp “motion”', await p2.evaluate(() => document.documentElement.classList.contains('motion')), '');
  await p2.ctx.close();
}

/* ---------- Kiểu in ---------- */
async function print(browser) {
  const t = 'print: ';
  const page = await open(browser);
  await go(page, '#phap-khi-002', 600);
  await page.emulateMedia({ media: 'print' });
  ok(t + 'khi in: ẩn đầu trang', await page.evaluate(() => getComputedStyle(document.querySelector('.mast')).display === 'none'), '');
  const pdf = await page.pdf({ format: 'A4' });
  ok(t + 'in ra PDF được', pdf.length > 5000, pdf.length);
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.ctx.close();
}

/* ---------- Dữ liệu trực tiếp từ Google Sheets (cần mạng) ---------- */
async function live(browser) {
  const t = 'live: ';
  const page = await open(browser, VIEWPORTS[0], { live: true });
  await go(page, '#danh-muc', 6000);
  const src = await page.evaluate(() => document.documentElement.dataset.source || '');
  ok(t + 'đọc Sheet hoặc rơi về bản lưu (có nhãn nguồn)', src === 'sheet' || src === 'snapshot', src);
  ok(t + 'sau khi dữ liệu về vẫn ở danh mục, có pháp khí', (await page.$$(SEL.results)).length > 0, '');
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  console.log('INFO live: nguồn dữ liệu = ' + src);
  await page.ctx.close();
}

/* ---------- Ảnh chụp mốc ---------- */
async function shots(browser) {
  const dir = path.join(__dirname, '..', 'shots', 'site', SHOTS);
  fs.mkdirSync(dir, { recursive: true });
  const pages = [['home', ''], ['home-catalogue', '#danh-muc'], ['record-000', '#phap-khi-000'], ['record-104', '#phap-khi-104'], ['record-004-video', '#phap-khi-004'], ['bo', '#bo'], ['ke', '#ke'], ['luu-tru', '#luu-tru'], ['notfound', '#phap-khi-999']];
  for (const vp of VIEWPORTS) {
    const page = await open(browser, vp, { reducedMotion: 'reduce' });
    for (const [name, h] of pages) {
      await go(page, h, 900);
      // Danh mục nằm trong trang chủ: chụp đúng khung màn hình đang cuộn tới, không chụp cả trang
      await page.screenshot({ path: path.join(dir, `${vp.name}-${name}.png`), fullPage: h !== '#danh-muc' });
    }
    // Phòng 3D: chế độ giảm chuyển động để ảnh cố định (không bay, không xoay), chờ hết hoạt cảnh
    await go(page, '?test3d#khong-gian-3d', 600);
    await page.waitForFunction(() => window.__g3d && !window.__g3d.state().anim, null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(dir, `${vp.name}-3d.png`) });
    await page.ctx.close();
  }
  ok('shots: đã lưu ' + (pages.length + 1) * VIEWPORTS.length + ' ảnh vào shots/site/' + SHOTS, true);
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const run = { data, routes, qr, search, filters, view, halls, record, media, indexes, meta, nav, motion, print, live, shots };
  for (const s of SECTIONS) {
    if (!want(s)) continue;
    try { await run[s](browser); } catch (e) { ok(s + ': chạy xong', false, e.message.split('\n')[0]); }
  }
  await browser.close();
  console.log(`\n${passed} PASS · ${failed} FAIL · ${known} KNOWN (lỗi có sẵn từ trước)`);
  if (failed) { console.log('CÓ LỖI'); process.exit(1); }
  console.log('ALL PASS');
})();
