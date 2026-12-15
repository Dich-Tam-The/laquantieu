/* Cổng kiểm tra không gian 3D · La Quán Tiêu
   ------------------------------------------------------------
   Chạy trên trang thật, qua một máy chủ tĩnh ở thư mục gốc repo:
     python3 -m http.server 8774 --bind 127.0.0.1
     node tools/check-3d.cjs 8774                 # tất cả các phần
     node tools/check-3d.cjs 8774 --only legacy,layout
   Cần Playwright và Chromium (require('playwright')). Ảnh chụp lưu ở shots/3d/ (đã bỏ qua trong git).
   Mỗi kiểm tra in PASS <tên> hoặc FAIL <tên>: <lý do>; có lỗi thì thoát mã 1. Hết thì in ALL PASS. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');

const port = process.argv[2] || '8774';
const BASE = `http://127.0.0.1:${port}/`;
const oi = process.argv.indexOf('--only');
const ONLY = oi > 0 ? process.argv[oi + 1].split(',') : null;
const want = s => !ONLY || ONLY.includes(s);
const SHOTS = path.join(__dirname, '..', 'shots', '3d');
fs.mkdirSync(SHOTS, { recursive: true });
const VIEWPORTS = [{ name: 'desktop', width: 1440, height: 900 }, { name: 'tablet', width: 820, height: 1180 }, { name: 'phone', width: 390, height: 844 }];

let failed = 0;
const ok = (name, cond, why) => { if (cond) console.log('PASS ' + name); else { failed++; console.log('FAIL ' + name + ': ' + why); } };
// Lỗi mạng tới Google Sheets (bị chặn trong môi trường kiểm tra) không tính
const noise = t => /docs\.google\.com|ERR_TUNNEL|Failed to load resource/.test(t);

// Toạ độ số 1–150 theo công thức; số 151–156 chụp từ code cũ (e48a6e2) trước khi tách hàm layout()
const R0 = 3.2, GAP = 2, PER = 50;
const ring = n => { const k = Math.floor((n - 1) / PER), i = (n - 1) % PER, r = R0 + k * GAP, th = -i * Math.PI * 2 / PER; return [r * Math.sin(th), r * Math.cos(th), k, i]; };
const SCATTER = { 151: [5.17536397, -9.21745109], 152: [5.190984869, 9.305708037], 153: [8.010922438, 4.880981533], 154: [11.315556946, -1.757708768], 155: [6.875233444, -7.937587202], 156: [-9.730010134, -4.325286839] };

async function open(browser, vp, opts = {}) {
  const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height }, ...opts });
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !noise(m.text())) errs.push(m.text()); });
  page.errs = errs;
  return page;
}
async function open3d(browser, vp, opts) {
  const page = await open(browser, vp, opts);
  await page.goto(BASE + '?test3d#khong-gian-3d');
  await page.waitForFunction(() => window.__g3d, null, { timeout: 20000 });
  await page.waitForFunction(() => !window.__g3d.state().anim, null, { timeout: 20000 });
  return page;
}
const settle = page => page.waitForFunction(() => !window.__g3d.state().anim, null, { timeout: 20000 }).then(() => page.waitForTimeout(400));
async function find(page, q) { await page.fill('.g3d-find input', q); await page.press('.g3d-find input', 'Enter'); await settle(page); }

async function site(browser) {
  const page = await open(browser, VIEWPORTS[0]);
  for (const h of ['#', '#danh-muc', '#bo', '#ke', '#luu-tru', '#phap-khi-027']) {
    await page.goto(BASE + h); await page.waitForTimeout(900);
  }
  ok('site: các trang khác không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.close();
}

async function layoutCheck(browser) {
  const page = await open(browser, VIEWPORTS[0]);
  await page.goto(BASE + '#');
  const got = await page.evaluate(async () => {
    const m = await import('/assets/gallery3d.js?check');
    if (!m.layout) return null;
    const items = Array.from({ length: 157 }, (_, n) => ({ n }));
    return [...m.layout(items)].map(([n, q]) => [n, q.x, q.z, q.ring, q.slot]);
  });
  if (!got) { ok('layout: gallery3d.js export layout()', false, 'không có export layout'); await page.close(); return; }
  const bad = [];
  for (const [n, x, z, r, s] of got) {
    let ex;
    if (n === 0) ex = [0, 0, -1, 0];
    else if (n <= 150) ex = ring(n);
    else ex = [...SCATTER[n], 3, n - 151];
    if (Math.abs(x - ex[0]) > 1e-8 || Math.abs(z - ex[1]) > 1e-8 || r !== ex[2] || s !== ex[3]) bad.push(n);
  }
  ok('layout: đủ 157 số', got.length === 157, 'có ' + got.length);
  ok('layout: vị trí khớp công thức và bản chụp', !bad.length, 'lệch ở ' + bad.join(','));
  await page.close();
}

async function legacy(browser, vp) {
  const t = 'legacy[' + vp.name + ']: ';
  const page = await open3d(browser, vp);
  const size = await page.$eval('.g3d canvas', c => [c.width, c.height]);
  ok(t + 'canvas có kích thước', size[0] > 0 && size[1] > 0, size);
  ok(t + 'trạng thái đầu là overview', (await page.getAttribute('.g3d', 'data-state')) === 'overview', await page.getAttribute('.g3d', 'data-state'));
  ok(t + 'có 6 nút gian', (await page.$$('.g3d-halls button')).length === 6, '');
  await page.screenshot({ path: path.join(SHOTS, `legacy-${vp.name}-overview.png`) });

  await find(page, '27');
  ok(t + 'tìm 27 → Pháp khí số 027', (await page.textContent('.g3d-card .g3d-no')).trim() === 'Pháp khí số 027', await page.textContent('.g3d-card .g3d-no'));
  ok(t + 'link hồ sơ #phap-khi-027', (await page.getAttribute('.g3d-card a.go', 'href')) === '#phap-khi-027', await page.getAttribute('.g3d-card a.go', 'href'));
  ok(t + 'trạng thái detail', (await page.getAttribute('.g3d', 'data-state')) === 'detail', '');
  await page.screenshot({ path: path.join(SHOTS, `legacy-${vp.name}-27.png`) });

  await page.focus('.g3d canvas'); await page.keyboard.press('ArrowRight'); await settle(page);
  ok(t + '→ sang 028', (await page.textContent('.g3d-card .g3d-no')).trim() === 'Pháp khí số 028', await page.textContent('.g3d-card .g3d-no'));
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await settle(page);
  ok(t + '← ← về 026', (await page.textContent('.g3d-card .g3d-no')).trim() === 'Pháp khí số 026', await page.textContent('.g3d-card .g3d-no'));
  await page.keyboard.press('Escape'); await settle(page);
  ok(t + 'Escape đóng thẻ', await page.$eval('.g3d-card', e => e.hidden), 'thẻ vẫn hiện');
  ok(t + 'Escape về overview', (await page.getAttribute('.g3d', 'data-state')) === 'overview', '');

  await find(page, '0');
  ok(t + 'tìm 0 → Shaku Hachi', (await page.textContent('.g3d-card .g3d-no')).trim() === 'Pháp khí số 0 · Shaku Hachi', await page.textContent('.g3d-card .g3d-no'));
  await find(page, 'shaku');
  ok(t + 'tìm "shaku" → số 0', (await page.evaluate(() => window.__g3d.state().sel)) === 0, await page.evaluate(() => window.__g3d.state().sel));
  await find(page, 'hat na');
  ok(t + 'tìm tên không dấu "hat na" → 089', (await page.textContent('.g3d-card .g3d-no')).trim() === 'Pháp khí số 089', await page.textContent('.g3d-card .g3d-no'));
  await page.fill('.g3d-find input', 'khongcoten'); await page.press('.g3d-find input', 'Enter');
  ok(t + 'không tìm thấy thì báo', await page.$eval('.g3d-find input', i => !i.validity.valid), 'không báo');

  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    if (want('site')) await site(browser);
    if (want('layout')) await layoutCheck(browser);
    if (want('legacy')) for (const vp of VIEWPORTS) await legacy(browser, vp);
  } catch (e) { failed++; console.log('FAIL lỗi chạy kiểm tra: ' + (e && e.stack || e)); }
  await browser.close();
  if (failed) { console.log(failed + ' FAIL'); process.exit(1); }
  console.log('ALL PASS');
})();
