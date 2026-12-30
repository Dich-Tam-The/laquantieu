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
const SECTIONS = ['data', 'routes', 'qr', 'search', 'shell', 'filters', 'view', 'halls', 'record', 'media', 'indexes', 'music', 'room', 'meta', 'nav', 'motion', 'print', 'dongbo', 'live', 'shots'];
const unknown = (ONLY || []).filter(s => !SECTIONS.includes(s));
if (unknown.length) { console.error('Không có phần kiểm tra: ' + unknown.join(', ') + ' (có: ' + SECTIONS.join(', ') + ')'); process.exit(2); }
const want = s => s === 'shots' ? !!SHOTS && (!ONLY || ONLY.includes(s)) : !ONLY || ONLY.includes(s);
const VIEWPORTS = [{ name: 'desktop', width: 1440, height: 900 }, { name: 'tablet', width: 820, height: 1180 }, { name: 'phone', width: 390, height: 844 }];

/* Bộ chọn phụ thuộc giao diện hiện tại. Giai đoạn sau: chỉ cập nhật ở đây. */
const SEL = {
  views: ['#v-home', '#v-detail', '#v-bo', '#v-ke', '#v-luu-tru', '#v-nghe', '#v-phong', '#v-3d', '#v-tim-hieu'],
  search: '#q',                       // ô tìm trong danh mục
  count: '#count',                    // dòng đếm kết quả
  results: '#rooms a[href^="#phap-khi-"]',
  chip: k => `[data-f="${k}"]`,
  selBo: '#fBo',
  view: v => `[data-view="${v}"]`,
  hallTab: '#halls [role=tab]',
  notice: '#notice',
  recTitle: '#v-detail h1',
  recVerse: '#v-detail #verse p',
  recPrev: '#v-detail a.prev', recNext: '#v-detail a.next',
  recVideo: '#v-detail .recital iframe',
  stage: '#stage', thumbs: '#v-detail .thumbs button',
  keItems: '#v-ke #ke-list a',      // mục lục: mỗi bài một dòng, đường dẫn #ke-NNN
  keVerse: '#ke-read .verse .ln', keRecord: '#ke-read a[href^="#phap-khi-"]',
  archRows: '#v-luu-tru tbody tr',
  // Đầu trang (giai đoạn 1): data-nav có thể gồm nhiều trang, ví dụ nút “Bộ sưu tập” = "catalogue bo"
  navCurrent: k => `[data-nav~="${k}"][aria-current=page]`,
  head: '.lq-head',
  find: '[data-find]',                // nút mở hộp tra cứu (lấy nút đang hiện)
  look: '#lq-look', lookInput: '#lq-look input', lookOpt: '#lq-look .lq-opt',
  panelBtn: '[aria-controls=lq-panel]', panel: '#lq-panel',
  menuBtn: '[data-menu]', menu: '#lq-menu',
  shellHall: k => `#lq-panel [data-hall="${k}"]`, menuHall: k => `#lq-menu [data-hall="${k}"]`,
  goto: '#lq-panel [data-goto]', menuGoto: '#lq-menu [data-goto]',
  skip: '.skip'
};

let failed = 0, passed = 0, known = 0;
const ok = (name, cond, why) => { if (cond) { passed++; console.log('PASS ' + name); } else { failed++; console.log('FAIL ' + name + ': ' + (why ?? '')); } };
// Lỗi đã có trên website trước khi tái thiết kế (ghi nhận 22/12/2026). Không chặn cổng kiểm tra, nhưng in KNOWN
// để thấy được; khi đã sửa thì in FIXED để chuyển thành kiểm tra thường.
// Giai đoạn 1 đã xử lý cả hai lỗi ghi nhận ở giai đoạn 0: kính lúp nay mở hộp tra cứu; View Transition bị bỏ qua
// không còn báo lỗi (đã thành kiểm tra thường trong phần routes).
const KNOWN = {};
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
  await ctx.route(/youtube-nocookie\.com|i\.ytimg\.com|www\.youtube\.com|drive\.google\.com|sketchfab\.com|vimeo\.com|cdn\.jsdelivr\.net|example\.org/, r => r.abort());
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
// Chờ tới khi đúng một trang đang hiện (máy kiểm tra không có card đồ hoạ, rời phòng 3D có thể chậm); quá 4 giây thì để phép thử báo lỗi
const waitView = (page, v) => page.waitForFunction(([ids, v]) => ids.every(id => { const e = document.querySelector(id); return !e || e.hidden === (id !== v); }), [SEL.views, v], { timeout: 4000 }).catch(() => {});
const visibleView = page => page.evaluate(ids => ids.filter(id => { const e = document.querySelector(id); return e && !e.hidden; }), SEL.views);
const hash = page => page.evaluate(() => location.hash);

/* ---------- Dữ liệu & số hiệu ---------- */
async function data(browser) {
  const t = 'data: ';
  ok(t + 'bản lưu có ít nhất 195 dòng', N >= 195, N);
  const nums = ROWS.map(r => +r[12]).sort((a, b) => a - b);
  ok(t + 'số hiệu liền mạch 0…' + (N - 1), nums.every((n, i) => n === i), nums.join(','));
  const page = await open(browser);
  await go(page, '#danh-muc', 800);
  // Mỗi số hiệu phải mở đúng hồ sơ, danh xưng khớp cột C (sau khi làm gọn hiển thị)
  const bad = [];
  for (const r of ROWS) {
    const n = +r[12];
    await page.evaluate(h => { location.hash = h; }, '#phap-khi-' + pad(n));
    await page.waitForFunction(h => location.hash === h && !document.querySelector('#v-detail').hidden, '#phap-khi-' + pad(n), { timeout: 4000 }).catch(() => {});
    const h1 = (await page.textContent(SEL.recTitle).catch(() => '')) || '';
    const core = String(r[1]).trim().replace(/\(.*$/, '').replace(/^\.\s*/, '').trim();
    if (!h1.normalize('NFC').toLowerCase().includes(core.normalize('NFC').toLowerCase())) bad.push(n + ':' + h1);   // web viết hoa đầu mỗi từ, Sheet có thể gõ thường
  }
  ok(t + 'mọi hồ sơ mở đúng danh xưng', !bad.length, bad.slice(0, 5).join(' | '));
  await go(page, '#phap-khi-000');
  ok(t + 'số 0 là Shaku Hachi, tên hiển thị “Tú Ban Tiêu (Shaku Hachi)”', (await page.textContent(SEL.recTitle)).trim() === 'Tú Ban Tiêu (Shaku Hachi)', await page.textContent(SEL.recTitle));
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.ctx.close();
}

/* ---------- Định tuyến & đường dẫn cũ ---------- */
async function routes(browser) {
  const t = 'routes: ';
  const page = await open(browser);
  const cases = [['', '#v-home', 'home'], ['#danh-muc', '#v-home', 'catalogue'], ['#bo', '#v-bo', 'bo'], ['#ke', '#v-ke', 'ke'], ['#luu-tru', '#v-luu-tru', ''], ['#tim-hieu', '#v-tim-hieu', 'tim-hieu'], ['#tim-hieu-dich-tam-the', '#v-tim-hieu', 'tim-hieu'], ['#khong-gian-3d', '#v-3d', '3d'], ['#phap-khi-027', '#v-detail', 'catalogue']];
  for (const [h, v, nav] of cases) {
    await go(page, h, 600); await waitView(page, v);
    const vis = await visibleView(page);
    ok(t + `${h || '#'} → ${v}`, vis.length === 1 && vis[0] === v, vis.join(','));
    // Lưu trữ chỉ có ở chân trang: không mục nào trên thanh đầu trang được sáng
    ok(t + `${h || '#'}: mục menu đang mở “${nav}”`, nav ? !!(await page.$(SEL.navCurrent(nav))) : !(await page.$('[aria-current=page]')), await page.$$eval('[aria-current=page]', a => a.map(x => x.dataset.nav).join(',')));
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
  ok(t + 'đổi trang liên tiếp nhanh: không báo “Transition was skipped” (sửa ở giai đoạn 1)', page.vtSkipped === 0, page.vtSkipped);
  await page.ctx.close();
}

/* ---------- Mã QR và đường dẫn dạng thư mục (404.html) ---------- */
async function qr(browser) {
  const t = 'qr: ';
  const page = await open(browser);
  const notFound = fs.readFileSync(path.join(__dirname, '..', '404.html'), 'utf8');
  // Máy chủ tĩnh không phục vụ 404.html như GitHub Pages: giả lập bằng cách trả 404.html cho /c/…, /phap-khi/…
  await page.ctx.route(/\/(c|phap-khi|hien-vat)\/\d+\/?(#.*)?$/, r => r.fulfill({ status: 404, contentType: 'text/html', body: notFound }));
  for (const [url, to] of [['c/4', '#phap-khi-003'], ['c/004', '#phap-khi-003'], ['c/1', '#phap-khi-001'], ['phap-khi/12', '#phap-khi-012'], ['hien-vat/7', '#phap-khi-007'], ['?c=4', '#phap-khi-003'], ['?p=12', '#phap-khi-012'], ['?c=157', '#phap-khi-155'], ['c/152', '#phap-khi-190']]) {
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
  // Hộp tra cứu ở đầu trang (giai đoạn 1): mở bằng nút kính lúp hoặc phím “/”, đi thẳng tới hồ sơ
  const openLook = async how => { if (how === 'key') { await page.locator('body').focus().catch(() => {}); await page.keyboard.press('/'); } else await page.locator(SEL.find + ':visible').first().click(); await page.waitForTimeout(200); };
  const isOpen = () => page.evaluate(s => document.querySelector(s).open, SEL.look);
  await go(page, '#ke', 500);
  await openLook('click');
  ok(t + 'kính lúp → mở hộp tra cứu, con trỏ ở ô nhập', (await isOpen()) && await page.evaluate(s => document.activeElement === document.querySelector(s), SEL.lookInput), '');
  ok(t + 'hộp tra cứu trống: có gợi ý đi nhanh', (await page.$$(SEL.lookOpt)).length > 0, '');
  await page.keyboard.type('42'); await page.waitForTimeout(150);
  ok(t + 'tra “42”: dòng đầu là “Đi tới pháp khí số 042”', /Đi tới pháp khí số 042/.test(await page.textContent(SEL.lookOpt)) && (await page.getAttribute(SEL.lookOpt, 'aria-selected')) === 'true', '');
  await page.keyboard.press('Enter'); await page.waitForTimeout(600);
  ok(t + 'Enter → hồ sơ 042, hộp đóng', (await hash(page)) === '#phap-khi-042' && !(await isOpen()), await hash(page));
  await openLook('key');
  ok(t + 'phím “/” mở hộp tra cứu', await isOpen(), '');
  const lookFor = async q => { await page.fill(SEL.lookInput, q); await page.waitForTimeout(150); return page.$$eval(SEL.lookOpt, as => as.map(a => a.getAttribute('href'))); };
  ok(t + 'tra không dấu “tanh khong” → số 104', (await lookFor('tanh khong')).includes('#phap-khi-104'), '');
  ok(t + 'tra “ban nguyet” → số 002', (await lookFor('ban nguyet')).includes('#phap-khi-002'), '');
  ok(t + 'tra một câu kệ “nay ai o dau xa” → số 002', (await lookFor('nay ai o dau xa')).includes('#phap-khi-002'), '');
  ok(t + 'tra giải nghĩa “phap gioi” → số 104', (await lookFor('phap gioi')).includes('#phap-khi-104'), '');
  const grp = await page.$$eval('#lq-look .lq-look__grp', g => g.map(x => x.textContent));
  ok(t + 'kết quả chia nhóm', grp.length >= 1, grp.join(','));
  ok(t + 'chỗ khớp được đánh dấu', !!(await page.$('#lq-look mark')), '');
  await lookFor('zzzzqqq');
  ok(t + 'không khớp → lời báo', /Không tìm thấy/.test(await page.textContent('#lq-look-res')), '');
  await lookFor('tanh');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
  ok(t + '↓ ↓ chọn dòng thứ ba', (await page.$$eval(SEL.lookOpt, as => as.findIndex(a => a.getAttribute('aria-selected') === 'true'))) === 2, '');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  ok(t + 'Esc đóng hộp tra cứu', !(await isOpen()), '');
  // Phím “/” khi đang gõ trong ô tìm của danh mục: không mở hộp tra cứu
  await go(page, '#danh-muc', 600);
  await page.focus(SEL.search); await page.keyboard.type('1/2');
  ok(t + '“/” trong ô tìm danh mục: vẫn gõ được, không mở hộp', !(await isOpen()) && (await page.inputValue(SEL.search)) === '1/2', await page.inputValue(SEL.search));
  await page.fill(SEL.search, '');
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.ctx.close();
}

/* ---------- Khung chung: bảng Bộ sưu tập, đi tới số hiệu, menu điện thoại, đầu trang ban đêm ---------- */
async function shell(browser) {
  const t = 'shell: ';
  const page = await open(browser);
  await go(page, '#ke', 600);
  const vis = s => page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && getComputedStyle(e).display !== 'none'; }, s);
  ok(t + 'desktop: chiều cao đầu trang 73px như cũ (--mh)', (await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--mh').trim())) === '73px', await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--mh')));
  await page.click(SEL.panelBtn); await page.waitForTimeout(150);
  ok(t + 'bấm Bộ sưu tập → mở bảng, aria-expanded', (await vis(SEL.panel)) && (await page.getAttribute(SEL.panelBtn, 'aria-expanded')) === 'true', '');
  ok(t + 'bảng có đủ gian (50 số mỗi gian)', (await page.$$('#lq-panel [data-hall]')).length === Math.ceil((ROWS.length - 1) / 50), (await page.$$('#lq-panel [data-hall]')).length);
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  ok(t + 'Esc đóng bảng, tiêu điểm về nút', !(await vis(SEL.panel)) && await page.evaluate(s => document.activeElement === document.querySelector(s), SEL.panelBtn), '');
  await page.click(SEL.panelBtn); await page.mouse.click(700, 800); await page.waitForTimeout(100);
  ok(t + 'bấm ra ngoài đóng bảng', !(await vis(SEL.panel)), '');
  await page.click(SEL.panelBtn); await page.click(SEL.shellHall(2)); await page.waitForTimeout(700);
  ok(t + 'chọn Gian III → danh mục, bắt đầu từ 101', (await hash(page)) === '#danh-muc' && (await page.$$eval(SEL.results, as => as[0].getAttribute('href'))) === '#phap-khi-101' && !(await vis(SEL.panel)), await hash(page));
  ok(t + 'tab gian trong danh mục cũng chuyển theo', (await page.$$eval(SEL.hallTab, b => b.findIndex(x => x.getAttribute('aria-selected') === 'true'))) === 2, '');
  await page.click(SEL.panelBtn); await page.click(SEL.shellHall(0)); await page.waitForTimeout(500);
  ok(t + 'đang ở danh mục, chọn Gian I → về 001', (await page.$$eval(SEL.results, as => as[0].getAttribute('href'))) === '#phap-khi-001', '');
  const goto = async (sel, v) => { await page.fill(sel + ' input', v); await page.press(sel + ' input', 'Enter'); await page.waitForTimeout(500); };
  await page.click(SEL.panelBtn); await goto(SEL.goto, '7');
  ok(t + 'đi tới số “7” → hồ sơ 007', (await hash(page)) === '#phap-khi-007', await hash(page));
  await page.click(SEL.panelBtn); await goto(SEL.goto, '0');
  ok(t + 'đi tới số “0” → Shaku Hachi', (await hash(page)) === '#phap-khi-000', await hash(page));
  await page.click(SEL.panelBtn); await goto(SEL.goto, '999');
  ok(t + 'số không có → báo ngay trong bảng, không đổi trang', (await hash(page)) === '#phap-khi-000' && /Không có pháp khí số 999/.test(await page.textContent('#lq-panel .lq-msg')), await page.textContent('#lq-panel .lq-msg'));
  await page.fill(SEL.goto + ' input', 'ab');
  ok(t + 'ô số hiệu chỉ nhận chữ số', (await page.inputValue(SEL.goto + ' input')) === '', await page.inputValue(SEL.goto + ' input'));
  await page.keyboard.press('Escape');
  // Đầu trang ban đêm trên phòng 3D
  await go(page, '#khong-gian-3d', 800);
  // Màu chuẩn đọc từ biến trong ui/tokens.css (--giay: đầu trang, giống nhau ở mọi trang kể cả phòng 3D), không ghi cứng
  const tok = v => page.evaluate(v => { const d = document.createElement('i'); d.style.color = getComputedStyle(document.documentElement).getPropertyValue(v); document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; }, v);
  const giay = await tok('--giay');
  const g = await page.evaluate(() => { const c = (s, k) => getComputedStyle(document.querySelector(s))[k]; return [c('.g3d', 'backgroundColor') === c('body', 'backgroundColor'), /Noto Serif Display/.test(c('.g3d-head h1', 'fontFamily')), c('.g3d-head h1', 'textTransform') === 'none'].join() });
  ok(t + 'phòng 3D: nền và phông tiêu đề trùng với toàn web', g === 'true,true,true', g);
  ok(t + 'phòng 3D: đầu trang ẩn, có lối “Rời phòng”', !(await page.isVisible(SEL.head)) && await page.isVisible('.g3d-exit'), '');
  await go(page, '#ke', 600); await waitView(page, '#v-ke');
  const bg2 = await page.evaluate(s => getComputedStyle(document.querySelector(s)).backgroundColor, SEL.head);
  ok(t + 'rời phòng 3D: đầu trang hiện lại', bg2 === giay && await page.isVisible(SEL.head), bg2 + ' / ' + giay);
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.ctx.close();

  // Điện thoại: menu toàn màn hình
  const m = await open(browser, VIEWPORTS[2]);
  await go(m, '#ke', 600);
  ok(t + 'điện thoại: đầu trang 61px (60 + đường kẻ)', (await m.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--mh').trim())) === '61px', '');
  ok(t + 'điện thoại: ẩn menu ngang, hiện nút menu', !(await m.locator('.lq-nav').isVisible()) && await m.locator(SEL.menuBtn).isVisible(), '');
  await m.click(SEL.menuBtn); await m.waitForTimeout(150);
  ok(t + 'điện thoại: mở menu, khoá cuộn trang', (await m.locator(SEL.menu).isVisible()) && (await m.getAttribute(SEL.menuBtn, 'aria-expanded')) === 'true' && await m.evaluate(() => document.body.classList.contains('lq-lock')), '');
  await m.click(SEL.menuHall(1)); await m.waitForTimeout(700);
  ok(t + 'điện thoại: chọn Gian II → danh mục 051, menu đóng', (await hash(m)) === '#danh-muc' && (await m.$$eval(SEL.results, as => as[0].getAttribute('href'))) === '#phap-khi-051' && !(await m.locator(SEL.menu).isVisible()) && !(await m.evaluate(() => document.body.classList.contains('lq-lock'))), '');
  await m.click(SEL.menuBtn);
  await m.fill(SEL.menuGoto + ' input', '12'); await m.press(SEL.menuGoto + ' input', 'Enter'); await m.waitForTimeout(500);
  ok(t + 'điện thoại: đi tới số 12', (await hash(m)) === '#phap-khi-012' && !(await m.locator(SEL.menu).isVisible()), await hash(m));
  await m.click(SEL.menuBtn); await m.keyboard.press('Escape'); await m.waitForTimeout(100);
  ok(t + 'điện thoại: Esc đóng menu', !(await m.locator(SEL.menu).isVisible()), '');
  await m.locator(SEL.find + ':visible').first().click(); await m.waitForTimeout(200);
  const box = await m.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.width, r.height]; }, SEL.look);
  ok(t + 'điện thoại: hộp tra cứu phủ toàn màn hình', box[0] === 390 && box[1] === 844, box.join('×'));
  ok(t + 'điện thoại: không lỗi console', !m.errs.length, m.errs.join(' | '));
  await m.ctx.close();
}

/* ---------- Bộ lọc ---------- */
async function filters(browser) {
  const t = 'filters: ';
  const page = await open(browser);
  await go(page, '#danh-muc', 700);
  const exists = async k => !!(await page.$(SEL.chip(k)));
  ok(t + 'có chip Tất cả, Kệ, Thể tánh, Video (có dữ liệu)', (await exists('all')) && (await exists('ke')) && (await exists('the')) && (await exists('video')), '');
  const co = await page.evaluate(() => ({ anh: window.TIEU_SNAPSHOT.some(r => /https?:/.test(r[7] || '')),
    x360: window.TIEU_SNAPSHOT.some(r => /https?:/.test(r[9] || '')) || Object.values(window.TIEU_SPIN || {}).some(s => s.f.length >= 8) }));
  ok(t + 'chip Ảnh, 360° chỉ hiện khi có dữ liệu', (await exists('anh')) === co.anh && (await exists('x360')) === co.x360, JSON.stringify(co));
  const hasBo = await page.evaluate(() => window.TIEU_SNAPSHOT.some(r => String(r[10] || '').trim() || String(r[11] || '').trim()));   // cột N, cột O của bảng tính
  ok(t + 'ô chọn Bộ chỉ hiện khi có dữ liệu', (await page.evaluate(a => document.querySelector(a).hidden, SEL.selBo)) === !hasBo, 'có dữ liệu: ' + hasBo);
  const n = async () => (await page.$$(SEL.results)).length;
  await page.click(SEL.chip('ke')); await page.waitForTimeout(300);
  ok(t + `Kệ → ${FLUTE_KE} cây tiêu`, (await n()) === FLUTE_KE, await n());
  ok(t + 'chip đang chọn có aria-pressed', (await page.getAttribute(SEL.chip('ke'), 'aria-pressed')) === 'true', '');
  await page.click(SEL.chip('video')); await page.waitForTimeout(300);
  ok(t + `Video → ${VID} pháp khí`, (await n()) === VID, await n());
  await page.fill(SEL.search, '190'); await page.waitForTimeout(250);
  ok(t + 'lọc + tìm cùng lúc (Video + “190”) → 1', (await n()) === 1, await n());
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

/* ---------- Gian (khoảng 50 số hiệu) ---------- */
async function halls(browser) {
  const t = 'halls: ';
  const page = await open(browser);
  await go(page, '#danh-muc', 700);
  const tabs = await page.$$(SEL.hallTab);
  ok(t + 'có đủ gian (50 số mỗi gian)', tabs.length === Math.ceil((ROWS.length - 1) / 50), tabs.length);
  const sizes = [];
  for (let i = 0; i < tabs.length; i++) { await (await page.$$(SEL.hallTab))[i].click(); await page.waitForTimeout(200); sizes.push((await page.$$(SEL.results)).length); }
  ok(t + 'mỗi gian 50 pháp khí, gian cuối phần còn lại', sizes.join('/') === Array.from({ length: Math.ceil((ROWS.length - 1) / 50) }, (_, i) => Math.min(50, ROWS.length - 1 - i * 50)).join('/'), sizes.join('/'));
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
  await go(page, '#phap-khi-' + pad(ROWS.length - 1), 500);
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
  rows.forEach(r => { r[9] = ''; });   // Sheet thật thêm mô hình dần: xoá hết để bài kiểm tra chỉ dùng mô hình tự đặt bên dưới
  row(1)[7] = 'https://drive.google.com/file/d/FAKEID123/view, http://127.0.0.1:' + port + '/fake-img-2.png';
  row(2)[7] = 'javascript:alert(1)';
  row(2)[8] = 'javascript:alert(2)';
  for (const n of [5, 6, 7, 8]) row(n)[7] = '';   // Sheet thật thêm ảnh dần: ảnh thật sẽ đứng trước tư liệu cần thử
  row(5)[9] = 'https://sketchfab.com/3d-models/tieu-0123456789abcdef0123456789abcdef';
  row(6)[9] = 'https://vimeo.com/123456';
  row(7)[9] = 'https://example.org/tieu.glb';
  row(8)[9] = 'https://example.org/tu-lieu';
  row(10)[7] = `http://127.0.0.1:${port}/fake-img-2.webp?v=bcef349e6a6`; row(10)[9] = 'https://example.org/mo-hinh.glb?v=bcef349e6a6';
  Object.assign(row(9), { 1: 'BẢN nguyệt tiêu', 2: 'linh vọng HỘI NGUỒN', 3: 'này ai ở Ta Bà\ntiếng trăng', 4: '(cung thỉnh các bậc Thánh Tôn)' });
  Object.assign(row(50), { 2: '', 3: '', 4: '', 5: 'Dâng hiến về nguồn\ncô Thử Nghiệm dâng', 6: 'Người dâng: Ai Đó', 8: '' });
  Object.assign(row(51), { 2: '', 3: '', 4: '', 5: '', 6: '', 8: '' });
  // Nhóm chức năng giả ở cột O, số 11–20 thuộc cả hai nhóm; bộ tiêu giả ở cột N, số 1–5 ghi trùng tên bộ ở cả cột O
  rows.forEach(r => { const n = +r[12]; r[10] = n >= 1 && n <= 5 ? 'BỘ trăng' : ''; r[11] = n >= 1 && n <= 5 ? 'Bộ Trăng; Bộ Phong' : n >= 1 && n <= 10 ? 'BỘ PHONG' : n >= 11 && n <= 20 ? 'Bộ phong; Bộ Thuỷ;' : n >= 21 && n <= 40 ? 'Bộ Thuỷ' : ''; });
  const spin = { 1: { f: Array.from({ length: 8 }, (_, i) => `http://127.0.0.1:${port}/fake-img-s${i}.png`), l: false }, 3: { f: ['http://127.0.0.1:' + port + '/fake-img-x.png'], l: false } };
  await page.ctx.route(/data\/snapshot\.js/, r => r.fulfill({ contentType: 'application/javascript', body: `window.TIEU_SNAPSHOT=${JSON.stringify(rows)};window.TIEU_SPIN=${JSON.stringify(spin)};` }));
  // Mô hình của máy dựng: tệp thật trong repo; số 12 trỏ tới tệp hỏng
  const G = 'https://dich-tam-the.github.io/laquantieu/assets/360/';
  row(194)[9] = G + '194/mo-hinh.glb?v=bec5fef6aa6'; row(194)[7] = `http://127.0.0.1:${port}/fake-img-1.webp https://drive.google.com/file/d/FAKEMIENG/view https://drive.google.com/file/d/FAKEGOC/view`; row(12)[9] = G + '012/mo-hinh.glb'; spin[12] = spin[1];
  await page.ctx.route(/laquantieu\/assets\/360\/\d+\/mo-hinh\.glb/, r => { const f = path.join(__dirname, '..', 'assets/360', r.request().url().match(/360\/(\d+)/)[1], 'mo-hinh.glb'); r.fulfill({ body: fs.existsSync(f) ? fs.readFileSync(f) : 'hỏng', contentType: 'model/gltf-binary', headers: { 'access-control-allow-origin': '*' } }); });
  const muc = () => page.$$eval('#v-detail dt', x => x.map(e => e.textContent).join('|'));
  await go(page, '#phap-khi-010', 900);
  const anh10 = await page.$eval('#stage', e => (e.querySelector('iframe') ? 'iframe ' : '') + (e.querySelector('img') ? 'ảnh' : '')); await page.click('.thumbs .t360'); const mh10 = await page.$eval('#stage', e => e.firstElementChild.tagName);
  ok(t + 'link ảnh, mô hình có ?v=<mã 11 ký tự> không bị nhầm là YouTube', anh10 === 'ảnh' && mh10 === 'MODEL-VIEWER', anh10 + ' / ' + mh10);
  await go(page, '#phap-khi-050', 900);
  ok(t + 'chỉ hiện phần có thông tin; không hiện ai dâng tiêu', (await muc()) === 'Ứng dụng' && !/Thử Nghiệm|Ai Đó|chưa có/i.test(await page.textContent('#v-detail')) && (await page.textContent('#v-detail dd')) === 'Dâng hiến về nguồn' && !(await page.$('#v-detail .verse-room')), await muc());
  await go(page, '#phap-khi-051', 900);
  ok(t + 'chỉ có tên: không có mục trống', (await muc()) === '' && !(await page.$('#v-detail .facts-wrap, #v-detail .verse-room')), await muc());
  await go(page, '#phap-khi-009', 900);
  const chu = await page.textContent('#v-detail');
  ok(t + 'kiểu chữ: một kiểu dù Sheet gõ hoa hay thường', ['Bản Nguyệt Tiêu', 'Linh Vọng Hội Nguồn', 'Này ai ở Ta Bà', 'Tiếng trăng', 'Cung thỉnh các bậc Thánh Tôn'].every(x => chu.includes(x)), '');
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
  // Xoay mọi phía
  await go(page, '#phap-khi-194', 500); await page.waitForSelector('.tieu3d.ok', { timeout: 20000 });
  const dau = () => page.$eval('.t3-dau [aria-pressed=true]', b => b.dataset.dau), k3 = await page.$eval('.t3-khung', e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height }; });
  ok(t + 'mô hình 3D thay cho ảnh xoay, chỉ một ô 360°', (await page.$$('.thumbs .t360')).length <= 1 && !(await page.$('#stage model-viewer, #stage .spin')) && (await dau()) === 'than', '');
  ok(t + 'có mô hình: ảnh chụp hai đầu không hiện riêng', (await page.$$(SEL.thumbs)).length === 2 && !/FAKEMIENG|FAKEGOC/.test(await page.innerHTML('#v-detail')), (await page.$$(SEL.thumbs)).length);
  const lat = async s => { await page.mouse.move(k3.x, k3.y); await page.mouse.down(); await page.mouse.move(k3.x, k3.y + s * k3.h * .45, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(500); return dau(); };
  const l1 = await lat(1), l2 = await lat(-1), l3 = await lat(-1);
  ok(t + 'kéo xuống thấy miệng, kéo lên về thân rồi tới đáy', l1 === 'mieng' && l2 === 'than' && l3 === 'goc', [l1, l2, l3].join(' → '));
  await page.click('.t3-dau [data-dau=mieng]'); await page.waitForTimeout(1600);
  ok(t + 'nút Miệng lật tới miệng', (await dau()) === 'mieng', '');
  // Nhìn suốt ống, theo ảnh chụp thật: đầu kia chỉ là khoảng nền mờ, sáng hơn thành ống tối quanh nó nhưng không rực lên
  const kc = await (await page.$('.t3-khung canvas')).boundingBox(), hinh = (await page.screenshot({ clip: { x: kc.x + kc.width / 2 - 60, y: kc.y + kc.height / 2 - 60, width: 120, height: 120 } })).toString('base64');
  const sangToi = await page.evaluate(async b => { const im = new Image(); im.src = 'data:image/png;base64,' + b; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 120; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 120, 120); const d = x.getImageData(0, 0, 120, 120).data; let s = 0, t = 0, r = 0; for (let i = 0; i < d.length; i += 4) { if (d[i] > 50) s++; if (d[i] < 35) t++; if (d[i] > 170) r++; } return [s, t, r]; }, hinh);
  ok(t + 'nhìn suốt ống: thấy khoảng hở ở đầu kia, không rực sáng', sangToi[0] > 15 && sangToi[0] < 4000 && sangToi[1] > 2000 && sangToi[2] < 100, `${sangToi[0]} mờ sáng / ${sangToi[1]} tối / ${sangToi[2]} rực`);
  await page.evaluate(() => dispatchEvent(new HashChangeEvent('hashchange'))); await page.waitForTimeout(300);
  ok(t + 'hồ sơ vẽ lại: khung xem giữ nguyên, không tải lại', !!(await page.$('.tieu3d.ok')) && (await dau()) === 'mieng' && (await page.$$('#stage canvas')).length === 1, '');
  await go(page, '#danh-muc', 300);
  ok(t + 'rời hồ sơ: gỡ khung 3D', !(await page.$('.t3-khung canvas')), '');
  await go(page, '#phap-khi-012', 1500);
  ok(t + 'mô hình hỏng → trở về ảnh xoay', !!(await page.$(SEL.stage + ' .spin')) && !(await page.$('.tieu3d')), '');
  const stageHTML = async n => { await go(page, '#phap-khi-' + pad(n), 500); return page.$eval(SEL.stage, e => e.innerHTML); };
  ok(t + 'Sketchfab → khung nhúng sketchfab.com/models/…/embed', /sketchfab\.com\/models\/0123456789abcdef0123456789abcdef\/embed/.test(await stageHTML(5)), '');
  ok(t + 'Vimeo → player.vimeo.com/video/123456', /player\.vimeo\.com\/video\/123456/.test(await stageHTML(6)), '');
  ok(t + '.glb → <model-viewer>', /<model-viewer[^>]+tieu\.glb/.test(await stageHTML(7)), '');
  const ext = await stageHTML(8);
  ok(t + 'link lạ → nút “Mở tư liệu” mở tab mới', /href="https:\/\/example\.org\/tu-lieu"/.test(ext) && /target="_blank"/.test(ext) && /noopener/.test(ext), '');
  // Bộ
  await go(page, '#danh-muc', 600);
  const tabs = await page.$$eval(SEL.hallTab, b => b.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  ok(t + 'có Bộ: gian vẫn chia theo số hiệu', tabs.length >= 3 && !tabs.some(x => /Bộ/.test(x)), tabs.join(' | '));
  ok(t + 'có Bộ: ô chọn Bộ hiện', await page.evaluate(s => !document.querySelector(s).hidden, SEL.selBo), '');
  await page.selectOption(SEL.selBo, 'Bộ Thuỷ'); await page.waitForTimeout(300);
  ok(t + 'chọn Bộ Thuỷ → 30 pháp khí', (await page.$$(SEL.results)).length === 30, (await page.$$(SEL.results)).length);
  await go(page, '#bo', 600);
  const boN = await page.$$eval('#v-bo .bo-group', s => s.map(x => x.closest('.bo-phan').querySelector('h2').textContent + '/' + x.querySelector('h3').textContent + ':' + x.querySelectorAll('li a').length).join('|'));
  ok(t + 'trang Bộ: bộ tiêu và nhóm chức năng tách riêng, tên trùng chỉ tính là bộ, cây thuộc hai nhóm có mặt ở cả hai', boN === 'Bộ tiêu/Bộ Trăng:5|Nhóm chức năng/Bộ Phong:20|Nhóm chức năng/Bộ Thuỷ:30', boN);
  await page.hover('.bo-btn'); await page.waitForTimeout(300);
  ok(t + 'trỏ vào “Chọn bộ” → thấy đủ bộ và nhóm', (await page.$$('.bo-panel li:not([hidden])')).length === 3 && await page.isVisible('.bo-panel'), '');
  await page.fill('.bo-panel input', 'thuy'); 
  const bq = await page.$$eval('.bo-panel li:not([hidden]) a', a => a.map(x => x.textContent).join(' | '));
  ok(t + 'tìm bộ không dấu: “thuy” → Bộ Thuỷ lên đầu, bộ kia ghi tên cây trùng', bq === 'Bộ Thuỷ | Bộ PhongThuỷ Liên Tiêu | Bộ TrăngThuỷ Liên Tiêu', bq);
  await page.press('.bo-panel input', 'Enter'); await page.waitForTimeout(1300);
  const bg = await page.evaluate(() => ({ open: !document.querySelector('.bo-panel').hidden, now: document.querySelector('.bo-btn .now').textContent, top: Math.round(document.querySelectorAll('.bo-group')[2].querySelector('h3').getBoundingClientRect().top - document.querySelector('.bo-pick').getBoundingClientRect().bottom) }));
  ok(t + 'Enter → tới đúng bộ, tên bộ không bị che', !bg.open && bg.now === 'Bộ Thuỷ' && bg.top >= 0 && bg.top < 200, JSON.stringify(bg));
  await page.click('.bo-btn'); await page.keyboard.press('Escape');
  ok(t + 'Esc đóng danh sách bộ', !(await page.isVisible('.bo-panel')), '');
  await go(page, '#phap-khi-015', 600);
  ok(t + 'hồ sơ ghi cả hai nhóm', /Bộ Phong · Bộ Thuỷ/.test(await page.textContent('#v-detail')), '');
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.ctx.close();
}

/* ---------- Kệ, Bộ, Lưu trữ ---------- */
async function indexes(browser) {
  const t = 'indexes: ';
  const page = await open(browser);
  await go(page, '#ke', 600);
  const ke = await page.$$eval(SEL.keItems, as => as.map(a => a.getAttribute('href')));
  ok(t + `Kệ: ${KE} bài trong mục lục`, ke.length === KE, ke.length);
  ok(t + 'Kệ: có bài của số 0', ke.includes('#ke-000'), '');
  const bad = [];
  for (const h of ke) {
    await go(page, h, 60);
    const [rec, got, no] = await page.evaluate(([r, v]) => { const n = +location.hash.slice(4), src = String(TIEU_SNAPSHOT.find(r => +r[12] === n)[3]), k = s => s.normalize('NFC').toLowerCase(), ten = k(document.querySelector('#ke-name').textContent); return [document.querySelector(r).getAttribute('href'), [...document.querySelectorAll(v)].map(x => k(x.textContent)).join('\n') === k(src).split('\n').map(l => l.trim()).filter(Boolean).filter((l, i) => i || l !== ten).join('\n'), document.querySelectorAll('#ke-list [aria-current]').length]; }, [SEL.keRecord, SEL.keVerse]);
    if (rec !== h.replace('#ke-', '#phap-khi-') || !got || no !== 1) bad.push(h);
  }
  ok(t + 'Kệ: mỗi bài mở trọn nguyên văn (trừ dòng tựa trùng danh xưng), dẫn tới đúng hồ sơ', !bad.length, bad.join());
  await go(page, '#ke-104', 400);
  const kieu = await page.$$eval('#ke-read .verse .ln', a => [...new Set(a.map(x => { const c = getComputedStyle(x); return [c.fontSize, c.fontStyle, c.lineHeight, getComputedStyle(x, '::after').content].join(); }))]);
  ok(t + 'Kệ: câu đầu cùng kiểu với mọi câu, không dấu chấm ngăn', kieu.length === 1 && kieu[0].endsWith('none'), kieu.join(' | '));
  await go(page, '#ke', 400);
  const leads = await page.$$eval('#ke-list a', a => a.filter(x => x.querySelector('.nm').textContent === x.querySelector('.kl').textContent).length);
  ok(t + 'Kệ: câu mở đầu không lặp lại danh xưng', leads === 0, leads);
  const nos = await page.$$eval('#ke-list a', a => a.filter(x => !x.querySelector('svg') && +x.querySelector('.no').textContent === +x.hash.slice(4)).length);
  ok(t + 'Kệ: mục lục chỉ để số hiệu, không hình; đầu trang đọc cũng chỉ có chữ', nos === KE && await page.locator('#ke-read header svg').count() === 0 && /^\d+$/.test(await page.textContent('#ke-read .no')), nos);
  await page.fill('#ke-q', 'thac no'); await page.waitForTimeout(150);
  const kq = await page.$$eval('#ke-list a', a => a.map(x => x.hash + x.querySelector('.kl').textContent).join());
  ok(t + 'Kệ: tìm một câu không dấu → đúng bài, hiện đúng câu', kq === '#ke-104Ào ào như thác nở', kq);
  await page.fill('#ke-q', 'zzzz'); await page.waitForTimeout(150);
  ok(t + 'Kệ: tìm không có → báo rõ', /Chưa có bài kệ/.test(await page.textContent('.ke-none')), '');
  await page.fill('#ke-q', ''); await page.selectOption('#ke-sort', 'ten'); await page.waitForTimeout(150);
  const ns = await page.$$eval('#ke-list .nm', a => a.map(x => x.textContent.replace(/\u00a0/g, ' ')));
  ok(t + 'Kệ: không đếm số bài, số câu', !/\d+ (bài|câu)/.test(await page.textContent('#v-ke')), '');
  ok(t + 'Kệ: xếp theo tên; chỉ có hai cách xếp', ns.length === KE && ns.every((v, i) => !i || ns[i - 1].localeCompare(v, 'vi') <= 0) && await page.locator('#ke-sort option').count() === 2, ns.join());
  await page.selectOption('#ke-sort', 'so');
  await page.click('[data-gian="3"]'); await page.waitForTimeout(150);
  const kg = await page.$$eval('#ke-list a', a => a.map(x => +x.hash.slice(4)));
  const kgDung = ROWS.filter(r => String(r[3] || '').trim() && +r[12] >= 151 && +r[12] <= 200).length;
  ok(t + 'Kệ: lọc 151–200 → đúng bài trong khoảng', kg.length === kgDung && kg.every(n => n >= 151 && n <= 200), kg.join());
  await page.fill('#ke-q', 'thac no'); await page.waitForTimeout(150);
  const kr = await page.$$eval('#ke-list a', a => a.length);
  await page.click('[data-ke-xoa]'); await page.waitForTimeout(150);
  ok(t + 'Kệ: lọc và tìm cùng lúc không ra bài → “Xem tất cả” trả lại đủ mục lục', kr === 0 && (await page.$$('#ke-list a')).length === KE, kr);
  await go(page, '#ke-003', 400);
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300);
  const kn = await hash(page); await page.click('.ke-nav .prev'); await page.waitForTimeout(300);
  ok(t + 'Kệ: phím → sang bài sau, nút Bài trước quay lại', kn === '#ke-004' && (await hash(page)) === '#ke-003', kn);
  const kf = () => page.$$eval('#ke-read iframe', x => x.map(f => f.src).join());
  const k0 = await kf(); await page.click('[data-ke-play]'); const k1 = await kf(); await page.click('[data-ke-play]'); const k2 = await kf();
  ok(t + 'Kệ: nghe cây tiêu: chưa bấm thì chưa tải, bấm thì phát đúng bản, bấm nữa thì dừng', !k0 && /XMZpHQXkGQQ/.test(k1) && !k2, k1);
  await page.click('[data-ke-play]'); await page.click('.ke-nav .next'); await page.waitForTimeout(300);
  ok(t + 'Kệ: sang bài khác thì tiếng dừng', !(await kf()), '');
  await go(page, '#ke-003', 300); await page.click('[data-ke-play]'); await go(page, '#bo', 300);
  ok(t + 'Kệ: rời trang thì tiếng dừng', !(await kf()), '');
  await go(page, '#ke-999', 300);
  ok(t + 'Kệ: số không có bài → vẫn ở trang Kệ', (await visibleView(page)).join() === '#v-ke' && (await page.$$(SEL.keVerse)).length > 0, '');
  const kp = await open(browser, VIEWPORTS[2]);
  await go(kp, '#ke', 500); await kp.evaluate(() => scrollTo({ top: 700, behavior: 'instant' })); await kp.waitForTimeout(100);
  await kp.evaluate(() => addEventListener('pointerdown', () => { window.y0 ??= scrollY; }, true));
  await kp.click('[href="#ke-108"]'); await kp.waitForTimeout(400);
  ok(t + 'Kệ, điện thoại: chọn bài → trang đọc, từ đầu trang', await kp.isVisible('#ke-read') && !(await kp.isVisible('#ke-list')) && await kp.evaluate(() => scrollY) === 0, '');
  await kp.click('.ke-back'); await kp.waitForTimeout(400);
  const ky = await kp.evaluate(() => [scrollY, y0]);
  ok(t + 'Kệ, điện thoại: về mục lục đúng chỗ cũ', await kp.isVisible('#ke-list') && !(await kp.isVisible('#ke-read')) && ky[1] > 0 && Math.abs(ky[0] - ky[1]) < 3, ky.join());
  ok(t + 'Kệ, điện thoại: không lỗi console', !kp.errs.length, kp.errs.join(' | '));
  await kp.ctx.close();
  await go(page, '#bo', 600);
  const hasBo = await page.evaluate(() => window.TIEU_SNAPSHOT.some(r => String(r[10] || '').trim() || String(r[11] || '').trim()));
  const boOk = hasBo ? await page.locator('#v-bo a[href^="#phap-khi-"]').count() > 0 : /cột O/.test(await page.textContent('#v-bo'));
  ok(t + 'Bộ: có dữ liệu → có pháp khí, chưa có → lời giải thích', boOk, 'có dữ liệu: ' + hasBo);
  await go(page, '#luu-tru', 600);
  const lk = await page.$$eval('a[href="#luu-tru"]', a => a.map(x => x.closest('footer') ? 'chân trang' : 'chỗ khác').join());
  ok(t + 'Lưu trữ: đường dẫn chỉ nằm ở chân trang', lk === 'chân trang', lk);
  ok(t + `Lưu trữ: ${N} dòng`, (await page.$$(SEL.archRows)).length === N, (await page.$$(SEL.archRows)).length);
  const sum = await page.textContent('#v-luu-tru');
  ok(t + `Lưu trữ: đếm đúng kệ ${KE}, thể tánh ${THE}, video ${VID}`, sum.includes(String(KE)) && sum.includes(String(THE)) && sum.includes(String(VID)), '');
  ok(t + 'Lưu trữ: mỗi dòng dẫn tới hồ sơ', (await page.$$('#v-luu-tru tbody a[href^="#phap-khi-"]')).length === N, '');
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.ctx.close();
}

/* ---------- Dữ liệu trực tiếp về khi đang xem: phản hồi gviz giả lập, đến chậm ---------- */
async function dongbo(browser) {
  const t = 'dongbo: ', COT = [0, 2, 3, 4, 5, 6, 7, 9, 10, 11, 13, 14, 15, 8];
  const gviz = rows => 'x(' + JSON.stringify({ status: 'ok', table: { rows: rows.map(r => { const c = Array(16).fill(null); COT.forEach((k, i) => { if (r[i] !== '') c[k] = { v: r[i] }; }); return { c }; }) } }) + ');';
  const moi = [999, 'Cây Thử Mới', '', '', 'Mô tả', '', '', '', '', '', '', '', N, 999];
  // Sheet chỉ trả lời khi gọi page.tha(): không phụ thuộc máy nhanh hay chậm
  const mo = async (url, rows) => {
    const page = await open(browser), cho = new Promise(f => { page.tha = f; });
    if (rows) await page.ctx.route(/docs\.google\.com.*sheet=Sheet1/, async r => { await cho; await r.fulfill({ contentType: 'text/plain', headers: { 'access-control-allow-origin': '*' }, body: gviz(rows) }).catch(() => {}); });
    await page.goto(BASE + url); return page;
  };
  const xong = async page => { page.tha(); await page.waitForFunction(() => document.documentElement.dataset.source); await page.waitForTimeout(400); };
  const lan = async (ten, f) => { let page; try { page = await f(p => page = p); } catch (e) { ok(t + ten, false, e.message.split('\n')[0]); } finally { await page?.ctx.close(); } };
  const kv = ROWS.find(r => String(r[3]).trim() && /youtu/.test(r[8])), so = pad(+kv[12]);
  await Promise.all([
    ...['#phap-khi-' + N, '?p=' + N, '?c=999'].map(u => lan('cây mới ' + u, async () => {
      const page = await mo(u, [...ROWS, moi]); await xong(page);
      ok(t + `cây mới chưa có trong bản lưu, mở ${u}: đợi Sheet rồi hiện hồ sơ`, await hash(page) === '#phap-khi-' + N && /Cây Thử Mới/.test(await page.textContent('#v-detail')) && !page.errs.length, await hash(page) + page.errs.join()); return page; })),
    ...[[ROWS, 'Sheet đọc được'], [null, 'mất mạng']].map(([rows, ten]) => lan(ten, async () => {
      const page = await mo('#phap-khi-900', rows); await xong(page);
      ok(t + `số không tồn tại, ${ten}: về trang đầu và báo`, /số 900/.test(await page.textContent('#notice')) && (await visibleView(page)).join() === '#v-home', await hash(page)); return page; })),
    lan('ô hỏng', async () => {
      const page = await mo('#phap-khi-003', ROWS.map(r => +r[12] === 3 ? r.map((x, i) => i === 11 ? '#REF!' : x) : r)); await xong(page);
      ok(t + 'ô công thức hỏng (#REF!) coi như trống', !/#REF/i.test(await page.textContent('#v-detail')), await page.textContent('#v-detail .facts')); return page; }),
    ...[[ROWS, 'Sheet không đổi'], [[...ROWS, moi], 'Sheet có cây mới']].flatMap(([rows, ten]) => [
      lan('video kệ', async () => {
        const page = await mo('#ke-' + so, rows); await page.click('[data-ke-play]'); const truoc = await page.locator('.ke-nghe iframe').count(); await xong(page);
        ok(t + `đang phát ở trang Kệ, ${ten}: không ngắt`, truoc === 1 && await page.locator('.ke-nghe iframe').count() === 1, 'mất khung phát'); return page; }),
      lan('video hồ sơ', async () => {
        const page = await mo('#phap-khi-' + so, rows); await page.evaluate(() => { document.querySelector('.recital iframe').dataset.cu = 1; }); await xong(page);
        ok(t + `video ở hồ sơ, ${ten}: không tải lại`, await page.locator('.recital iframe[data-cu]').count() === 1, 'khung bị vẽ lại'); return page; })]),
    lan('hồ sơ đổi', async () => {
      const page = await mo('#phap-khi-003', ROWS.map(r => +r[12] === 3 ? r.map((x, i) => i === 4 ? 'Lời vừa sửa' : x) : r)); await xong(page);
      ok(t + 'hồ sơ đang xem có sửa trong Sheet: cập nhật ngay', /Lời vừa sửa/.test(await page.textContent('#v-detail')), ''); return page; })
  ]);
}

/* ---------- Nghe tiêu: trang “NgheTieu” giả lập qua phản hồi gviz ---------- */
async function music(browser) {
  const t = 'music: ';
  let page = await open(browser);
  await go(page, '#nghe-tieu', 600);
  const real = await page.evaluate(() => (window.TIEU_NHAC || []).length);
  const navShown = p => p.evaluate(() => [...document.querySelectorAll('[data-music]')].filter(x => !x.hidden).length);
  ok(t + 'mở được trang; có dữ liệu thì chỉ hiện phần có bài', (await visibleView(page))[0] === '#v-nghe' && await page.evaluate(n => { const s = [...document.querySelectorAll('#v-nghe section')]; return n ? s.length > 0 && s.every(x => x.querySelector('article')) : s.length >= 4; }, real), '');
  if (!real) ok(t + 'chưa có bản nhạc: ẩn khỏi menu', (await navShown(page)) === 0, '');
  await page.ctx.close();

  const cell = v => v === '' ? null : { v };
  const sheet = rows => '/*O_o*/\ngoogle.visualization.Query.setResponse(' + JSON.stringify({ status: 'ok', table: { rows: rows.map(r => ({ c: r.map(cell) })) } }) + ');';
  const HEAD = ['Phần', 'Tên bài', 'Link YouTube', 'Giới thiệu', 'Lời bài hát', '', 'Thầy gợi ý'];
  const ROW = [HEAD,
    ['Bài hát', 'Bài thử A', 'https://youtu.be/AAAAAAAAAAA', 'Giới thiệu thử', 'Dòng một\nDòng hai', 12, 'Có'],
    ['', 'Bài thử B <b>', 'https://www.youtube.com/watch?v=BBBBBBBBBBB&t=5', 'Một\nHai\nBa\nBốn', '', ''],
    ['Tiêu thiền', 'Thiền thử', 'https://www.youtube.com/playlist?list=PLabc_123', '', '', 'Thủy Liên Tiêu'],
    ['Nội lực', 'Nội lực thử', 'https://youtube.com/shorts/CCCCCCCCCCC', '', '', 'Shaku Hachi - Tú Ban Tiêu'],
    ['Hoà tấu', 'Hoà tấu thử', 'https://youtu.be/DDDDDDDDDDD', '', '', 'Tân Thủy Liên Tiêu'],
    ['Hoà tấu', '', 'https://youtu.be/FFFFFFFFFFF', '', '', 'Thụy Liên Tiêu'],
    ['Thưởng Thức Tiêu', '', 'https://youtube.com/shorts/EEEEEEEEEEE?si=x', '', '', 'Thủy Liên Tiêu'],
    ['Nội lực', 'Link độc', 'javascript:alert(1)', '', '', ''],
    ['Nội lực', 'Chưa có link', '', '', '', '']];
  const withSheet = async (rows, vp) => { const p = await open(browser, vp); await p.ctx.route(/docs\.google\.com.*NgheTieu/, r => r.fulfill({ contentType: 'text/javascript; charset=utf-8', headers: { 'access-control-allow-origin': '*' }, body: sheet(rows) })); return p; };
  page = await withSheet(ROW);
  await go(page, '#nghe-tieu', 900);
  const per = await page.$$eval('#v-nghe section', s => s.map(x => x.id + ':' + x.querySelectorAll('article').length).join(' '));
  ok(t + 'chia đúng phần, ô trống theo dòng trên, bỏ dòng thiếu link', per === 'nghe-tieu-bai-hat:2 nghe-tieu-tieu-thien:1 nghe-tieu-noi-luc:1 nghe-tieu-hoa-tau:2 nghe-tieu-thuong-thuc-tieu:1', per);
  ok(t + 'có bản nhạc: hiện trên menu', (await navShown(page)) >= 3 && !!(await page.$(SEL.navCurrent('nghe'))), '');
  ok(t + 'tên bài không thành HTML', (await page.$$eval('#v-nghe h3', h => h.map(x => x.textContent))).includes('Bài Thử B <B>'), '');
  await page.click('#nghe-tieu-noi-luc .fav');
  ok(t + 'trái tim: lưu bài yêu thích theo mã video', (await page.evaluate(() => localStorage.getItem('tieu-yeu-thich'))) === '["CCCCCCCCCCC"]' && (await page.getAttribute('#nghe-tieu-noi-luc .fav', 'aria-pressed')) === 'true', '');
  await go(page, '#phong-nghe', 900);
  const doors = await page.$$eval('.pn-door li', l => l.slice(0, 2).map(x => x.textContent).join('|'));
  ok(t + 'cửa phòng nghe: Thầy gợi ý (cột G) và yêu thích đứng đầu', doors === 'Bản Thầy gợi ý1 bản|Bài yêu thích1 bản', doors);
  await go(page, '#nghe-tieu', 900);
  ok(t + 'số hiệu 12 dẫn tới hồ sơ 012', !!(await page.$('#v-nghe article a[href="#phap-khi-012"]')), '');
  ok(t + 'ghi tên pháp khí cũng dẫn tới hồ sơ', !!(await page.$('#nghe-tieu-tieu-thien a[href="#phap-khi-003"]')) && !!(await page.$('#nghe-tieu-noi-luc a[href="#phap-khi-000"]')), '');
  ok(t + 'lời dài điền ở cột Giới thiệu: thu gọn thành “Lời bài hát”', await page.evaluate(() => { const a = document.querySelectorAll('#v-nghe article')[1], d = a.querySelector('details'); return !a.querySelector('.track-gt') && !!d && !d.open && d.querySelector('summary').textContent === 'Lời bài hát' && /Bốn/.test(d.textContent); }), '');
  const tt = await page.$eval('#nghe-tieu-thuong-thuc-tieu article', a => a.querySelector('h3').textContent + '|' + a.querySelector('a').textContent + '|' + a.querySelector('a').getAttribute('href'));
  ok(t + 'trống tên bài: lấy tên cây tiêu', tt === 'Thuỷ Liên Tiêu|Pháp khí số 003|#phap-khi-003', tt);
  ok(t + 'tên gần giống (thêm chữ, khác dấu): giữ nguyên chữ, không nối nhầm', await page.$eval('#nghe-tieu-hoa-tau', x => !x.querySelector('a') && /Tân Thủy Liên Tiêu/.test(x.textContent) && /Thụy Liên Tiêu/.test(x.textContent)), '');
  ok(t + 'chưa bấm thì chưa tải khung YouTube', !(await page.$('#v-nghe iframe')), '');
  ok(t + 'ảnh bìa lỗi thì bỏ, vẫn còn nút phát', !(await page.$('#v-nghe img')) && (await page.$$('#v-nghe [data-play]')).length === 7, '');
  const srcs = () => page.$$eval('#v-nghe iframe', f => f.map(x => x.getAttribute('src')).join(' '));
  const play = async i => { await page.locator('#v-nghe article').nth(i).locator('[data-play]').click(); return srcs(); };
  let s = await play(0);
  ok(t + 'bấm phát: nhúng đúng video', s === 'https://www.youtube-nocookie.com/embed/AAAAAAAAAAA?rel=0&autoplay=1', s);
  s = await play(2);
  ok(t + 'phát bản khác: bản trước dừng; danh sách phát nhúng được', s === 'https://www.youtube-nocookie.com/embed/videoseries?list=PLabc_123&autoplay=1', s);
  await page.evaluate(() => { location.hash = '#ke'; }); await page.waitForTimeout(500);
  ok(t + 'rời trang thì dừng phát', !(await page.$('#v-nghe iframe')), '');
  await go(page, '?x#nghe-tieu-noi-luc', 1200);
  ok(t + 'liên kết thẳng tới phần Nội lực', await page.evaluate(() => { const r = document.querySelector('#nghe-tieu-noi-luc').getBoundingClientRect(); return scrollY > 0 && r.top < innerHeight && r.bottom > 0; }), '');
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.ctx.close();
  // Đổi tên phần trong Sheet: hiện đúng tên mới, và trở lại tab là thấy, không cần tải lại
  const LIVE = [HEAD, ['Bài hát', 'A', 'https://youtu.be/AAAAAAAAAAA', '', '', '']];
  page = await withSheet(LIVE);
  await go(page, '#nghe-tieu', 5500);
  LIVE[1][0] = 'Bài hát mùa xuân'; LIVE.push(['DÂNG TIÊU', 'B', 'https://youtu.be/BBBBBBBBBBB', '', '', '']);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await page.waitForTimeout(700);
  const names = () => page.$$eval('#v-nghe h2', h => h.map(x => x.firstChild.textContent).join('|'));
  ok(t + 'trở lại tab: thấy tên phần mới, đúng kiểu chữ dù Sheet gõ hoa', (await names()) === 'Dâng Tiêu|Bài Hát Mùa Xuân', await names());
  await page.locator('#v-nghe [data-play]').first().click(); await page.waitForTimeout(5000);
  LIVE[1][0] = 'Khác';
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await page.waitForTimeout(700);
  ok(t + 'đang phát: trở lại tab không ngắt bài', !!(await page.$('#v-nghe iframe')) && (await names()) === 'Dâng Tiêu|Bài Hát Mùa Xuân', await names());
  await page.ctx.close();
  // Sheet chưa có trang NgheTieu: Google trả về trang đầu tiên → phải bỏ qua
  page = await withSheet([['', '', 'Tên Tiêu', 'Thể Tánh', 'Kệ', ''], [1, '', 'Tiêu thử', 'x', 'y', '']]);
  await go(page, '#nghe-tieu', 900);
  ok(t + 'Google trả về nhầm trang khác: bỏ qua', (await page.$$('#v-nghe article')).length === real, '');
  await page.ctx.close();
  for (const vp of VIEWPORTS) {
    const p = await withSheet(ROW, vp); await go(p, '#nghe-tieu', 900);
    ok(t + vp.name + ': không cuộn ngang', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '');
    if (SHOTS) { const dir = path.join(__dirname, '..', 'shots', 'site', SHOTS); fs.mkdirSync(dir, { recursive: true }); await p.emulateMedia({ reducedMotion: 'reduce' }); await p.evaluate(() => document.querySelectorAll('.rv').forEach(x => x.classList.add('in'))); await p.waitForTimeout(1200); await p.screenshot({ path: path.join(dir, `${vp.name}-nghe-tieu.png`), fullPage: true }); }
    await p.ctx.close();
  }
}

/* ---------- Phòng nghe: iframe_api của YouTube được thay bằng bản giả, để tự phát tín hiệu hết bài / lỗi ---------- */
async function room(browser) {
  const t = 'room: ';
  const loi = Array.from({ length: 40 }, (_, i) => 'Dòng ' + (i + 1)).join('\n');
  const L = (p, n, id, gt = '', l = '', so = '') => [p, n, 'https://youtu.be/' + id.repeat(11), gt, l, so];
  const nhac = [L('Bài hát', 'Bài một', 'A', '', loi, '12'), L('Bài hát', 'Bài hai', 'B', 'Giới thiệu ngắn'), L('Bài hát', 'Bài ba', 'C'), ['Tiêu thiền', 'Danh sách', 'https://www.youtube.com/playlist?list=PLabc', '', '', '']];
  const API = `window.YT={Player:function(f,o){const p=window.__p={ids:[],idx:0,loadVideoById(i){p.ids.push(i)},getPlaylist:()=>['x','y'],getPlaylistIndex:()=>p.idx,t:65,d:245,s:-1,v:80,m:false,getCurrentTime:()=>p.t,getDuration:()=>p.d,seekTo(x){p.t=x},getPlayerState:()=>p.s,playVideo(){p.fire('onStateChange',1)},pauseVideo(){p.fire('onStateChange',2)},getVolume:()=>p.v,setVolume(x){p.v=x},isMuted:()=>p.m,mute(){p.m=true},unMute(){p.m=false},fire:(k,d)=>{if(k==='onStateChange')p.s=d;o.events[k]({target:p,data:d})}};setTimeout(()=>o.events.onReady({target:p}),0)}};onYouTubeIframeAPIReady();`;
  const start = async (vp, api = true) => {
    const p = await open(browser, vp);
    await p.ctx.route(/data\/snapshot\.js/, r => r.fulfill({ contentType: 'application/javascript', body: `window.TIEU_SNAPSHOT=${JSON.stringify(ROWS)};window.TIEU_NHAC=${JSON.stringify(nhac)};` }));
    if (api) await p.ctx.route(/youtube\.com\/iframe_api/, r => r.fulfill({ contentType: 'application/javascript', body: API }));
    return p;
  };
  const page = await start();
  const h1 = () => page.textContent('#v-phong h1');
  const src = () => page.$eval('#v-phong iframe', f => f.getAttribute('src')).catch(() => '');
  await go(page, '#nghe-tieu', 600);
  ok(t + 'trang Nghe tiêu có lối vào phòng nghe', !!(await page.$('#v-nghe a[href="#phong-nghe"]')), '');
  await go(page, '#phong-nghe', 500);
  const doors = await page.$$eval('#v-phong .pn-door li a', a => a.map(x => x.getAttribute('href')).join(' '));
  ok(t + 'cửa phòng: chỉ các phần có bài', doors === '#phong-nghe-bai-hat #phong-nghe-tieu-thien', doors);
  ok(t + 'ẩn đầu trang', await page.evaluate(s => getComputedStyle(document.querySelector(s)).display === 'none', SEL.head), '');
  await page.click('#v-phong .pn-door li a'); await page.waitForTimeout(700);
  ok(t + 'vào phần Bài hát: phát bài một', (await h1()) === 'Bài Một' && /embed\/AAAAAAAAAAA\?.*autoplay=1.*enablejsapi=1/.test(await src()), await src());
  ok(t + 'lời hiện bên cạnh, có liên kết pháp khí 012', (await page.textContent('.pn-text')).includes('Dòng 40') && !!(await page.$('.pn-sub a[href="#phap-khi-012"]')), '');
  ok(t + 'máy tính: cả phòng gọn trong một màn hình', await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), await page.evaluate(() => document.documentElement.scrollHeight));
  await page.evaluate(() => __p.fire('onStateChange', 1));
  ok(t + 'đang phát thì không chuyển bài', (await h1()) === 'Bài Một', '');
  // Điều khiển trình phát
  const lab = k => page.getAttribute(`.pn-bar [data-pn=${k}]`, 'aria-label');
  const P = k => page.evaluate(x => __p[x], k);
  const vid = () => page.$eval('.pn-vid', e => { const b = e.getBoundingClientRect(); return [b.width, b.height, b.left, b.top].map(Math.round); });
  ok(t + 'đang phát: nút thành Tạm dừng; hiện 1:05 / 4:05', (await lab('play')) === 'Tạm dừng' && (await page.textContent('.pn-t')) === '1:05' && (await page.textContent('.pn-d')) === '4:05', await page.textContent('.pn-seek'));
  await page.click('.pn-bar [data-pn=play]');
  ok(t + 'bấm Tạm dừng', (await P('s')) === 2 && (await lab('play')) === 'Phát', '');
  await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press(' ');
  ok(t + 'phím cách: phát lại', (await P('s')) === 1, '');
  await page.evaluate(() => __p.fire('onStateChange', 2));
  ok(t + 'tạm dừng ngay trên khung YouTube: nút đổi theo', (await lab('play')) === 'Phát', '');
  await page.focus('.pn-seek input'); await page.keyboard.press('End');
  ok(t + 'tua bằng bàn phím tới cuối', (await P('t')) === 245, await P('t'));
  const sb = await (await page.$('.pn-seek input')).boundingBox();
  await page.mouse.click(sb.x + sb.width / 2, sb.y + sb.height / 2);
  ok(t + 'bấm giữa thanh tiến trình: tới giữa bài', Math.abs((await P('t')) - 122) < 6, await P('t'));
  await page.focus('.pn-vol input'); await page.keyboard.press('Home');
  ok(t + 'âm lượng về 0: nút thành Bật tiếng', (await P('v')) === 0 && (await lab('mute')) === 'Bật tiếng' || (await page.waitForTimeout(600), await lab('mute')) === 'Bật tiếng', '');
  await page.click('[data-pn=mute]');
  ok(t + 'bật tiếng lại từ 0', (await P('v')) === 50 && !(await P('m')), await P('v'));
  await page.click('[data-pn=mute]');
  ok(t + 'tắt tiếng', await P('m') && (await lab('mute')) === 'Bật tiếng', '');
  await page.click('[data-pn=mute]');
  // Tĩnh tâm
  const v0 = await vid();
  await page.click('[data-pn=calm]'); await page.waitForTimeout(1200);
  const v1 = await vid(), W = page.viewportSize().width;
  ok(t + 'tĩnh tâm: ẩn lời, thanh điều khiển, đầu phòng', !(await page.isVisible('.pn-text')) && !(await page.isVisible('.pn-seek')) && !(await page.isVisible('.pn-top a')), '');
  ok(t + 'tĩnh tâm: video giữ cỡ, vào giữa, không bị tải lại', v1[0] === v0[0] && v1[1] === v0[1] && v1[3] === v0[3] && Math.abs(v1[2] + v1[0] / 2 - W / 2) < 2 && /AAAAAAAAAAA/.test(await src()), v0 + ' → ' + v1);
  ok(t + 'tĩnh tâm: nút Hiện lại phòng đang được chọn', await page.evaluate(() => document.activeElement.dataset.pn === 'uncalm'), '');
  if (SHOTS) { const dir = path.join(__dirname, '..', 'shots', 'site', SHOTS); fs.mkdirSync(dir, { recursive: true }); await page.screenshot({ path: path.join(dir, 'desktop-phong-tinhtam.png') }); }
  await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
  ok(t + 'Esc: tiêu điểm về nút Tĩnh tâm', await page.evaluate(() => document.activeElement.dataset.pn === 'calm'), '');
  ok(t + 'Esc: trở lại như cũ', (await page.isVisible('.pn-text')) && String(await vid()) === String(v0), await vid());
  await page.evaluate(() => __p.fire('onStateChange', 0));
  ok(t + 'hết bài tự sang bài kế, cùng trình phát', (await h1()) === 'Bài Hai' && (await page.evaluate(() => __p.ids.join())) === 'BBBBBBBBBBB', await h1());
  ok(t + 'bài chỉ có giới thiệu ngắn: hiện giới thiệu', (await page.textContent('.pn-text')) === 'Giới thiệu ngắn', '');
  ok(t + 'đổi bài: video không đổi cỡ và chỗ', String(await vid()) === String(v0), await vid());
  await page.evaluate(() => __p.fire('onError', 150));
  ok(t + 'video không cho nhúng: báo và dẫn sang YouTube', (await page.getAttribute('.pn-msg a', 'href')) === 'https://youtu.be/BBBBBBBBBBB', '');
  await page.click('[data-pn="1"]');
  ok(t + 'nút Sau; ở bài cuối nút Sau tắt', (await h1()) === 'Bài Ba' && (await page.getAttribute('[data-pn="1"]', 'aria-disabled')) === 'true' && (await page.textContent('.pn-msg')) === '' && !(await page.isVisible('.pn-text')), '');
  await page.evaluate(() => __p.fire('onStateChange', 0));
  ok(t + 'hết bài cuối: dừng, có báo hết phần', (await h1()) === 'Bài Ba' && /Đã hết phần/.test(await page.textContent('.pn-msg')), '');
  await page.click('[data-pn=list]'); await page.click('[data-pn-i="0"]');
  ok(t + 'chọn bài từ danh sách', (await h1()) === 'Bài Một' && !(await page.$('#v-phong dialog[open]')), '');
  await page.click('[data-pn=list]'); await page.click('#v-phong dialog ul a'); await page.waitForTimeout(700);
  ok(t + 'sang phần khác từ danh sách', /videoseries\?list=PLabc&/.test(await src()), await src());
  await page.evaluate(() => __p.fire('onStateChange', 0));
  ok(t + 'danh sách phát: chưa hết danh sách thì chưa báo hết', (await page.textContent('.pn-msg')) === '', '');
  await page.evaluate(() => { __p.idx = 1; __p.fire('onStateChange', 0); });
  ok(t + 'danh sách phát: hết video cuối mới báo hết', /Đã hết/.test(await page.textContent('.pn-msg')), '');
  await page.click('.pn-top a'); await page.waitForTimeout(600);
  ok(t + 'rời phòng: dừng phát, đầu trang trở lại', !(await page.$('#v-phong iframe')) && (await visibleView(page))[0] === '#v-nghe' && await page.isVisible(SEL.head), '');
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.ctx.close();
  const off = await start(undefined, false);
  await go(off, '#phong-nghe-bai-hat', 700); await off.click('[data-pn="1"]');
  ok(t + 'không tải được iframe_api: vẫn phát và bấm Sau được', /embed\/BBBBBBBBBBB/.test(await off.$eval('#v-phong iframe', f => f.getAttribute('src'))) && !(await off.isVisible('.pn-seek')) && !off.errs.length, off.errs.join(' | '));
  await off.ctx.close();
  // Riêng từng người nghe
  const me = await start(); await me.clock.install();
  await go(me, '#phong-nghe-bai-hat', 0); await me.clock.runFor(1500);
  const heard = () => me.evaluate(() => localStorage.getItem('tieu-luot-nghe'));
  await me.waitForFunction(() => window.__p); await me.clock.runFor(1000);
  await me.evaluate(() => __p.fire('onStateChange', 1)); await me.clock.runFor(20000);
  await me.evaluate(() => __p.fire('onStateChange', 2)); await me.clock.runFor(60000);
  ok(t + 'nghe 20 giây rồi tạm dừng: chưa tính là một lần nghe', (await heard()) === null, await heard());
  await me.evaluate(() => __p.fire('onStateChange', 1)); await me.clock.runFor(60000);
  ok(t + 'nghe quá 30 giây: tính đúng một lần', (await heard()) === '{"AAAAAAAAAAA":1}', await heard());
  await me.click('.pn-side .fav');
  await me.evaluate(() => { localStorage.setItem('tieu-luot-nghe', '{"CCCCCCCCCCC":5,"BBBBBBBBBBB":2,"AAAAAAAAAAA":1}'); });
  await me.reload(); await me.clock.runFor(1000);
  await me.evaluate(() => { location.hash = '#phong-nghe'; }); await me.clock.runFor(1000);
  const own = await me.$$eval('.pn-door li', l => l.map(x => x.textContent).join('|'));
  ok(t + 'cửa phòng: yêu thích 1 bản, nghe nhiều 2 bản (từ 2 lần)', /^Bài yêu thích1 bản\|Bài bạn nghe nhiều2 bản\|/.test(own), own);
  if (SHOTS) await me.screenshot({ path: path.join(__dirname, '..', 'shots', 'site', SHOTS, 'desktop-phong-cuarieng.png') });
  await me.evaluate(() => { location.hash = '#phong-nghe-nghe-nhieu'; }); await me.clock.runFor(1000);
  ok(t + 'nghe nhiều: xếp từ cao xuống', (await me.$$eval('.pn-list ol li', l => l.map(x => x.textContent).join('|'))) === 'Bài BaĐang nghe|Bài Hai2 lần', '');
  await me.evaluate(() => { location.hash = '#phong-nghe'; }); await me.clock.runFor(1000);
  await me.click('[data-pn-clear]');
  ok(t + 'xoá số lần nghe: mục nghe nhiều mất, yêu thích còn', (await heard()) === '{}' && !(await me.$('a[href="#phong-nghe-nghe-nhieu"]')) && !!(await me.$('a[href="#phong-nghe-yeu-thich"]')), '');
  ok(t + 'riêng từng người: không lỗi console', !me.errs.length, me.errs.join(' | '));
  await me.ctx.close();
  for (const vp of VIEWPORTS) {
    const p = await start(vp);
    for (const [n, h] of [['cua', '#phong-nghe'], ['loi', '#phong-nghe-bai-hat'], ['khongloi', '#phong-nghe-tieu-thien']]) {
      await go(p, h, 900);
      ok(t + `${vp.name} ${n}: không cuộn ngang`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '');
      if (SHOTS) { const dir = path.join(__dirname, '..', 'shots', 'site', SHOTS); fs.mkdirSync(dir, { recursive: true }); await p.screenshot({ path: path.join(dir, `${vp.name}-phong-${n}.png`) }); }
    }
    await p.ctx.close();
  }
}

/* ---------- Tiêu đề trang, mô tả ---------- */
async function meta(browser) {
  const t = 'meta: ';
  const page = await open(browser);
  const def = 'La Quán Tiêu · Bộ sưu tập pháp khí của TS. Trịnh Thắng';
  for (const [h, re] of [['', new RegExp('^' + def + '$')], ['#phap-khi-027', /^Pháp khí số 027 · .+ — La Quán Tiêu$/], ['#phap-khi-000', /^Pháp khí số 0 · Shaku Hachi · .+ — La Quán Tiêu$/], ['#bo', /^Bộ — La Quán Tiêu$/], ['#ke', /^Kệ — La Quán Tiêu$/], ['#tim-hieu', /^Tìm hiểu — La Quán Tiêu$/], ['#luu-tru', /^Lưu trữ — La Quán Tiêu$/], ['#nghe-tieu', /^Nghe tiêu — La Quán Tiêu$/], ['#khong-gian-3d', /^Không gian 3D — La Quán Tiêu$/]]) {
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
  await go(p2, '#tim-hieu', 2600);
  ok(t + 'Tìm hiểu: sóng âm có vẽ', await p2.$eval('.ab-wave canvas', c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(v => v)), '');
  for (let y = 0; y < 6000; y += 500) { await p2.evaluate(v => scrollTo({ top: v, behavior: 'instant' }), y); await p2.waitForTimeout(90); }
  await p2.waitForTimeout(1500);
  ok(t + 'Tìm hiểu: cuộn hết trang thì mọi phần đều đã hiện', await p2.$$eval('#v-tim-hieu :is(.mv,.mv-w,.mv-img)', e => e.length > 20 && e.every(x => x.classList.contains('in'))), '');
  const inked = sel => p2.$eval(sel, c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(v => v));
  await go(p2, '', 1500);
  ok(t + 'trang đầu: quầng sáng có vẽ', await inked('.hall .rings'), '');
  await p2.mouse.move(10, 400); await p2.mouse.move(420, 430, { steps: 8 });   // ánh sáng đang chạy thì sang trang khác
  await p2.evaluate(() => { location.hash = '#luu-tru'; });
  ok(t + 'rời trang đầu khi ánh sáng đang chạy: trang không treo', await Promise.race([p2.waitForTimeout(900).then(() => p2.evaluate(() => 1)), new Promise(r => setTimeout(r, 6000, 0))]) === 1, '');
  await go(p2, '#nghe-tieu', 1500);
  ok(t + 'Nghe tiêu: dải sóng có vẽ', await inked('.nghe-wave'), '');
  await go(p2, '#ke', 1500);
  await p2.evaluate(() => document.querySelector('#ke-read .verse').lastElementChild.scrollIntoView({ block: 'center' })); await p2.waitForTimeout(2800);   // câu dưới màn hình chỉ rơi xuống khi cuộn tới
  ok(t + 'Kệ: câu trong bài đã hiện đủ', await p2.$$eval(SEL.keVerse, e => e.length > 3 && e.every(x => +getComputedStyle(x).opacity > .9)), '');
  await p2.ctx.close();
  // Con trỏ: một quầng sáng dùng chung, tới nơi rồi đứng yên (không vẽ khi rảnh)
  const p5 = await open(browser);
  for (const h of ['', '#danh-muc', '#bo', '#ke', '#nghe-tieu', '#tim-hieu', '#khong-gian-3d', '#luu-tru']) {
    await go(p5, h, 500); await p5.mouse.move(300, 300); await p5.mouse.move(700, 500, { steps: 4 }); await p5.waitForTimeout(/3d/.test(h) ? 4000 : 1300);
    const c = await p5.evaluate(() => { const e = document.querySelectorAll('.cur'), b = e[0].getBoundingClientRect(); return [e.length, Math.round(b.left + b.width / 2), Math.round(b.top + b.height / 2), getComputedStyle(e[0]).opacity > .5].join() });
    ok(t + `con trỏ ở ${h || 'trang đầu'}: đúng một quầng sáng, đi theo chuột`, c === '1,700,500,true', c);
  }
  // Máy chậm thì quầng sáng tới nơi muộn hơn: chờ tối đa 6 giây cho dừng hẳn; vẽ mãi không dừng thì vẫn là lỗi
  let lt; for (let k = 0; k < 12 && lt !== '0,true'; k++) lt = await p5.evaluate(() => new Promise(r => { let n = 0; const o = requestAnimationFrame; window.requestAnimationFrame = f => { n++; return o(f) }; setTimeout(() => { window.requestAnimationFrame = o; r([n, [...document.querySelectorAll('.ledger-table .dot.on')].slice(0, 5).every(d => getComputedStyle(d).scale === '1' || getComputedStyle(d).scale === 'none')].join()) }, 500) }));
  ok(t + 'Lưu trữ: dấu tư liệu hiện đủ, chuột đứng yên thì không vẽ', lt === '0,true', lt);
  await go(p5, '#gioi-thieu', 900);
  await p5.evaluate(() => document.querySelector('#intro-verse').lastElementChild.scrollIntoView({ block: 'center' })); await p5.waitForTimeout(3600);
  ok(t + 'Lời giới thiệu: cuộn tới cuối thì mọi câu trên màn hình đều hiện', await p5.evaluate(() => [...document.querySelectorAll('#intro-verse .ln')].filter(l => { const b = l.getBoundingClientRect(); return b.top > 80 && b.bottom < innerHeight * .9 }).every(l => getComputedStyle(l).opacity > .95)), '');
  ok(t + 'con trỏ, lưu trữ, lời giới thiệu: không lỗi console', !p5.errs.length, p5.errs.join(' | '));
  await p5.ctx.close();
  const p3 = await open(browser, VIEWPORTS[0], { reducedMotion: 'reduce' });
  await go(p3, '#tim-hieu', 600);
  ok(t + 'Tìm hiểu, giảm chuyển động: không ẩn phần nào', await p3.$$eval('#v-tim-hieu *', e => e.every(x => +getComputedStyle(x).opacity >= .9 && !/\bmv/.test(x.className)) && getComputedStyle(document.querySelector('.ab-wave')).display === 'none'), '');
  await go(p3, '#ke', 600);
  ok(t + 'Kệ, giảm chuyển động: câu hiện ngay', await p3.$$eval(SEL.keVerse, e => e.length > 3 && e.every(x => getComputedStyle(x).opacity === '1')), '');
  await p3.ctx.close();
}

/* ---------- Kiểu in ---------- */
async function print(browser) {
  const t = 'print: ';
  const page = await open(browser);
  await go(page, '#phap-khi-002', 600);
  await page.emulateMedia({ media: 'print' });
  ok(t + 'khi in: ẩn đầu trang', await page.evaluate(s => getComputedStyle(document.querySelector(s)).display === 'none', SEL.head), '');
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
  const run = { data, routes, qr, search, shell, filters, view, halls, record, media, indexes, music, room, meta, nav, motion, print, dongbo, live, shots };
  for (const s of SECTIONS) {
    if (!want(s)) continue;
    try { await run[s](browser); } catch (e) { ok(s + ': chạy xong', false, e.message.split('\n')[0]); }
  }
  await browser.close();
  console.log(`\n${passed} PASS · ${failed} FAIL · ${known} KNOWN (lỗi có sẵn từ trước)`);
  if (failed) { console.log('CÓ LỖI'); process.exit(1); }
  console.log('ALL PASS');
})();
