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
// Tên phần sai thì dừng ngay, không "ALL PASS" với 0 kiểm tra
const SECTIONS = ['site', 'layout', 'legacy', 'light', 'wall', 'record', 'ui', 'explore', 'steps', 'perf', 'lifecycle', 'motion', 'e2e', 'edge', 'tint', 'calm', 'speed', 'xoay', 'nhieu'];
const unknown = (ONLY || []).filter(s => !SECTIONS.includes(s));
if (unknown.length) { console.error('Không có phần kiểm tra: ' + unknown.join(', ') + ' (có: ' + SECTIONS.join(', ') + ')'); process.exit(2); }
const SHOTS = path.join(__dirname, '..', 'shots', '3d');
fs.mkdirSync(SHOTS, { recursive: true });
const VIEWPORTS = [{ name: 'desktop', width: 1440, height: 900 }, { name: 'tablet', width: 820, height: 1180 }, { name: 'phone', width: 390, height: 844 }];

let failed = 0;
const ok = (name, cond, why) => { if (cond) console.log('PASS ' + name); else { failed++; console.log('FAIL ' + name + ': ' + why); } };
// Lỗi mạng tới Google Sheets (bị chặn trong môi trường kiểm tra) không tính
const noise = t => /docs\.google\.com|ERR_TUNNEL|Failed to load resource/.test(t);

// Toạ độ số 1–150 theo công thức; số 151–156 chụp từ code cũ (e48a6e2) trước khi tách hàm layout()
const R0 = 3.2, GAP = 2, PER = 50;
const ring = n => { const k = Math.floor((n - 1) / PER), i = (n - 1) % PER, r = R0 + k * GAP, th = i * Math.PI * 2 / PER; return [r * Math.sin(th), r * Math.cos(th), k, i]; };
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
  await page.waitForFunction(() => window.__g3d, null, { timeout: 45000 });
  await page.waitForFunction(() => (s => !s.anim && !s.viewing && !s.mixing)(window.__g3d.state()), null, { timeout: 45000 });
  return page;
}
const settle = page => page.waitForFunction(() => (s => !s.anim && !s.viewing && !s.mixing)(window.__g3d.state()), null, { timeout: 45000 }).then(() => page.waitForTimeout(400));
async function find(page, q) { await page.fill('.g3d-find input', q); await page.press('.g3d-find input', 'Enter'); await settle(page); }

// Ảnh xoay 360° (trang Anh360) xem ngay trong phòng; dữ liệu giả thay cho bản lưu, không đọc Google Sheets
async function xoay(browser) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==', 'base64');
  const snap = fs.readFileSync(path.join(__dirname, '..', 'data', 'snapshot.js'), 'utf8');
  const spin = { 45: { f: Array.from({ length: 8 }, (_, i) => `${BASE}fake-img-${i}.png`), l: false }, 46: { f: [BASE + 'fake-img-0.png'], l: false } };
  for (const [vp, motion] of [[VIEWPORTS[0], 'no-preference'], [VIEWPORTS[0], 'reduce'], [VIEWPORTS[2], 'reduce']]) {
    const t = `xoay[${vp.name}, ${motion}]: `, page = await open(browser, vp, { reducedMotion: motion });
    await page.route(/docs\.google\.com/, r => r.abort());
    await page.route(/fake-img/, r => r.fulfill({ contentType: 'image/png', body: PNG }));
    await page.route(/data\/snapshot\.js/, r => r.fulfill({ contentType: 'application/javascript', body: snap + `;window.TIEU_SNAPSHOT.find(r=>+r[12]===66)[9]='${BASE}assets/360/066/mo-hinh.glb';window.TIEU_SNAPSHOT.find(r=>+r[12]===45)[9]='';window.TIEU_SNAPSHOT.forEach(r=>{if([101,102,103,105,106,107].includes(+r[12]))r[9]='${BASE}assets/360/066/mo-hinh.glb?'+r[12]});window.TIEU_SNAPSHOT.find(r=>+r[12]===104)[9]='${BASE}assets/360/104/mo-hinh.glb';window.TIEU_SPIN=${JSON.stringify(spin)};` }));
    await page.goto(BASE + '?test3d#khong-gian-3d');
    await page.waitForFunction(() => window.__g3d, null, { timeout: 45000 }); await settle(page);
    if (motion === 'no-preference') {
      const vl = () => page.evaluate(() => { const r = []; window.__g3d.scene.traverse(o => { const m = o.material; if (o.userData.phapKhi) r.push([m.roughness, m.metalness, m.map.anisotropy, JSON.stringify(o.userData.phapKhi) + o.getWorldPosition(o.position.clone()).toArray().map(x => x.toFixed(2))]); }); return { r, max: window.__g3d.renderer.capabilities.getMaxAnisotropy() }; });
      let v = await vl(); for (let k = 0; k < 40 && !v.r.length; k++) { await page.waitForTimeout(500); v = await vl(); }
      ok(t + 'mô hình thật: mỗi cây một mảnh, mặt mờ, lọc vân cao nhất', v.r.length >= 1 && new Set(v.r.map(x => x[3])).size === v.r.length && v.r.every(([a, b, c]) => a === 1 && b === 0 && c === v.max), JSON.stringify(v));
    }
    const focus = async n => { await page.evaluate(n => window.__g3d.api.focus(n), n); await settle(page); };
    await focus(46);
    ok(t + 'dưới 8 ảnh: không có nút xoay', !(await page.$('.g3d-card [data-spin]')) && /đang được thực hiện/.test(await page.textContent('.g3d-state')), '');
    await focus(45);
    const g = await page.evaluate(() => { const r = document.querySelector('.g3d-card').getBoundingClientRect(), c = document.querySelector('.g3d canvas').getBoundingClientRect();
      return { card: [r.left, r.top, r.right, r.bottom], pts: window.__g3d.screenPts(45).map(([x, y]) => [c.left + (x + 1) / 2 * c.width, c.top + (1 - y) / 2 * c.height]) }; });
    ok(t + 'bảng hồ sơ không che pháp khí', g.pts.every(([x, y]) => x < g.card[0] || x > g.card[2] || y < g.card[1] || y > g.card[3]), JSON.stringify(g));
    ok(t + 'không còn ghi "đang được thực hiện"', !/đang được thực hiện/.test(await page.textContent('.g3d-state')), '');
    await page.click('.g3d-card [data-spin]'); await page.waitForTimeout(300);
    const val = () => page.getAttribute('.g3d-360 [role=slider]', 'aria-valuenow');
    await page.keyboard.press('ArrowLeft'); const a = await val(); await page.keyboard.press('ArrowLeft'); const b = await val();
    ok(t + 'mở hộp xoay, phím ← đổi góc', a && a !== b, a + '→' + b);
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    ok(t + 'Esc chỉ đóng hộp xoay, trở lại đúng nút', await page.evaluate(() => !document.querySelector('.g3d-360[open]') && !document.querySelector('.g3d-card').hidden && document.activeElement.matches('[data-spin]')), '');
    await page.click('.g3d-card [data-spin]'); await page.evaluate(() => { location.hash = '#danh-muc'; }); await page.waitForTimeout(500);
    ok(t + 'rời phòng thì hộp xoay đóng', !(await page.$('.g3d-360[open]')), '');
    // Xem riêng một cây: không mở khung nào, máy quay đi tới trước mặt cây ngay trong phòng rồi về đúng chỗ
    await page.evaluate(() => { location.hash = '#khong-gian-3d'; }); await page.waitForTimeout(500); await settle(page); await focus(104);
    await page.waitForFunction(() => window.__g3d.modelNs().includes(104), null, { timeout: 45000 }); await settle(page);
    const R = () => page.evaluate(() => window.__g3d.rieng()), yen = async () => { await page.waitForFunction(() => { const r = window.__g3d.rieng(); return !r || !r.bay; }, null, { timeout: 45000 }); await page.waitForTimeout(500); };
    const cv = await (await page.$('.g3d canvas')).boundingBox(), giua = [cv.x + cv.width / 2, cv.y + cv.height / 2];
    const mau = async (x, y, n) => { const b = (await page.screenshot({ clip: { x: x - n / 2, y: y - n / 2, width: n, height: n } })).toString('base64');
      return page.evaluate(async ([b, n]) => { const im = new Image(); im.src = 'data:image/png;base64,' + b; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.drawImage(im, 0, 0, n, n); const p = g.getImageData(0, 0, n, n).data; let s = 0, t = 0; for (let i = 0; i < p.length; i += 4) { if (p[i] > 150) s++; if (p[i] < 90) t++; }   // khoảng hở đầu kia sáng theo ánh sáng của phòng, không phải vòng trắng
        return [s, t]; }, [b, n]); };
    const truoc = await st(page);
    ok(t + 'cây có mô hình: nút "Xem riêng cây này"', (await page.textContent('.g3d-card [data-rieng]')) === 'Xem riêng cây này', '');
    // Ghi lại hình cây trên màn hình suốt đường đi: không được nhảy giữa hai lần vẽ
    await page.evaluate(() => { const a = window.__duong = []; const f = () => { const r = window.__g3d.rieng(); if (r && r.hinh) a.push([performance.now(), r.kp, ...r.hinh]); window.__dr = requestAnimationFrame(f); }; f(); });
    await page.click('.g3d-card [data-rieng]'); await yen(); await page.waitForTimeout(1200);
    const dg = await page.evaluate(() => { cancelAnimationFrame(window.__dr); return window.__duong; }), toi = dg.filter(x => x[1] === 0).pop(), xongd = dg[dg.length - 1];
    // Chỉ khi có chuyển động. Chiều ngang đo bằng bước lớn nhất sau khi tới nơi: khung hình có thể còn đang trượt vào giữa (máy vẽ chậm)
    const sau = dg.filter(x => x[0] >= (toi || [0])[0]), buoc = Math.max(...sau.map((x, i) => i ? Math.abs(x[2] - sau[i - 1][2]) : 0));
    if (motion === 'no-preference') ok(t + 'tới nơi: hình cây nối liền, không giật', !!toi && buoc < .05 && Math.abs(xongd[2]) < .01 && Math.abs(toi[3] - xongd[3]) < .04 && Math.abs(toi[4] / xongd[4] - 1) < .05, JSON.stringify([toi, xongd, buoc]));
    let r = await R();
    const dung = await page.evaluate(() => { const g = window.__g3d, s = g.state(); return Math.abs(s.cam[1] - s.target[1]); });
    // Cây bên cạnh cũng có mô hình: phải mờ hẳn, không được lọt vào hình
    const sangNgoai = async () => { const c = { x: cv.x + cv.width * .03, y: cv.y + cv.height * .2, width: Math.floor(cv.width * .3), height: Math.floor(cv.height * .55) }, b = (await page.screenshot({ clip: c })).toString('base64');
      return page.evaluate(async b => { const im = new Image(); im.src = 'data:image/png;base64,' + b; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let m = 0; for (let i = 0; i < d.length; i += 4) m = Math.max(m, d[i]); return m; }, b); };
    const canh = await page.evaluate(() => window.__g3d.modelNs().filter(n => n !== 104).length); let ngoai = await sangNgoai();
    ok(t + 'xem riêng: mọi cây khác mờ hẳn', canh >= 2 && ngoai < 60, `${canh} mô hình khác, sáng nhất ${ngoai}`);
    ok(t + 'xem riêng: máy quay ngang tầm cây', dung < .01, dung);
    ok(t + 'xem riêng: đã tới trước cây, không hộp nào mở, giao diện phòng lắng đi', r && r.n === 104 && r.e === 1 && !(await page.$('dialog[open]')) && await page.evaluate(() => ['.g3d-card', '.g3d-tools', '.g3d-head'].every(q => getComputedStyle(document.querySelector(q)).visibility === 'hidden')), JSON.stringify(r));
    ok(t + 'xem riêng: lời và kệ nằm trọn trong màn hình', await page.evaluate(() => { const r = document.querySelector('.g3d-loi').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth; }), '');
    ok(t + 'xem riêng: có tên cây và đường trở về', await page.evaluate(() => { const c = document.querySelector('.g3d-rieng'); return !c.hidden && !!c.querySelector('h2').textContent && c.querySelector('.g3d-ve').getBoundingClientRect().height >= 44; }), '');
    await page.screenshot({ path: path.join(SHOTS, `rieng-${vp.name}-than.png`) });
    const keo = async (dx, dy) => { await page.mouse.move(...giua); await page.mouse.down(); await page.mouse.move(giua[0] + dx, giua[1] + dy, { steps: 6 }); await page.mouse.up(); await yen(); };
    await keo(cv.width * .2, 0); r = await R();
    ok(t + 'kéo ngang: cây xoay, không lật', Math.abs(r.yaw) > .2 && Math.abs(r.pitch) < .01, JSON.stringify(r));
    await keo(0, cv.height * .42); r = await R(); let d = await mau(...giua, 100);
    ok(t + 'kéo xuống: nhìn vào miệng, thấy suốt lòng ống', r.dau === 'mieng' && d[0] > 15 && d[0] < 5000 && d[1] > 1200, JSON.stringify([r, d]));
    await page.screenshot({ path: path.join(SHOTS, `rieng-${vp.name}-mieng.png`) });
    await page.mouse.click(...giua); await yen(); ok(t + 'chạm: trở lại thân cây', (await R()).dau === 'than', '');
    await page.mouse.click(giua[0], cv.y + cv.height * .7); await yen(); r = await R(); d = await mau(...giua, 100);
    ok(t + 'chạm đầu dưới: nhìn vào đáy, thấy suốt lòng ống', r.dau === 'goc' && d[0] > 15 && d[0] < 5000 && d[1] > 1200, JSON.stringify([r, d]));
    await page.mouse.wheel(0, -400); await page.waitForTimeout(400); ok(t + 'cuộn: tới gần', (await R()).gan > 1.2, JSON.stringify(await R()));
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Escape'); await page.waitForFunction(() => !window.__g3d.rieng(), null, { timeout: 45000 }); await settle(page); await page.waitForTimeout(900);
    let s = await st(page); const gan = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])) < .02;
    ok(t + 'Esc: máy quay về đúng chỗ cũ, hồ sơ vẫn mở', s.mode === 'detail' && s.sel === 104 && gan(s.cam, truoc.cam) && gan(s.target, truoc.target) && await page.evaluate(() => getComputedStyle(document.querySelector('.g3d-card')).visibility === 'visible' && document.querySelector('.g3d-rieng').hidden), JSON.stringify([s.cam, truoc.cam]));
    // Đang xem riêng mà đi chỗ khác, hoặc rời phòng giữa chừng: không kẹt
    await page.click('.g3d-card [data-rieng]'); await page.waitForTimeout(500); await page.evaluate(() => window.__g3d.api.overview()); await page.waitForFunction(() => !window.__g3d.rieng(), null, { timeout: 45000 }); await settle(page); s = await st(page);
    ok(t + 'đang xem riêng mà về toàn cảnh: thôi xem riêng', s.mode === 'overview' && !(await page.$('.g3d[data-rieng]')), s.mode);
    await page.evaluate(() => window.__g3d.api.explore(2, 3)); await settle(page); await page.click('[data-walk-open]'); await settle(page); await page.click('.g3d-card [data-rieng]'); await yen();
    ok(t + 'từ khám phá: cũng xem riêng được', (await R()).e === 1, '');
    await page.evaluate(() => { location.hash = '#danh-muc'; }); await page.waitForTimeout(400); await page.evaluate(() => { location.hash = '#khong-gian-3d'; }); await page.waitForTimeout(600);
    ok(t + 'rời phòng khi đang xem riêng: lúc trở lại phòng bình thường', !(await R()) && !(await page.$('.g3d[data-rieng]')) && (await st(page)).mode === 'detail', '');
    ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
    await page.close();
  }
}

// Nhiều mô hình (máy tự dựng dần từng cây): chỉ giữ những cây gần chỗ đang xem
async function nhieu(browser) {
  const snap = fs.readFileSync(path.join(__dirname, '..', 'data', 'snapshot.js'), 'utf8');
  for (const [vp, max, them] of [[VIEWPORTS[0], 14, {}], [VIEWPORTS[2], 8, { hasTouch: true, isMobile: true }]]) {
    const t = `nhieu[${vp.name}]: `, page = await open(browser, vp, { reducedMotion: 'reduce', ...them });
    await page.route(/docs\.google\.com/, r => r.abort());
    await page.route(/data\/snapshot\.js/, r => r.fulfill({ contentType: 'application/javascript', body: snap + `;window.TIEU_SNAPSHOT.forEach(r=>{const n=+r[12];if(n>0&&n<=60)r[9]='${BASE}assets/360/066/mo-hinh.glb?'+n});` }));
    await page.goto(BASE + '?test3d#khong-gian-3d');
    await page.waitForFunction(() => window.__g3d, null, { timeout: 45000 }); await settle(page);
    const dem = () => page.evaluate(() => window.__g3d.modelNs());
    const doi = async n => { let v = await dem(); for (let k = 0; k < 40 && !(v.length >= max - 2 && (!n || v.includes(n))); k++) { await page.waitForTimeout(500); v = await dem(); } return v; };
    let v = await doi(); ok(t + '60 mô hình: chỉ tải một phần', v.length >= max - 2 && v.length <= max, v.join(','));
    for (const n of [5, 30, 55]) { await page.evaluate(n => window.__g3d.api.focus(n), n); await settle(page); v = await doi(n); ok(t + `chọn ${n}: mô hình của nó hiện, không giữ quá ${max}`, v.includes(n) && v.length <= max, v.join(',')); }
    ok(t + 'bộ nhớ hình được trả lại', await page.evaluate(m => window.__g3d.renderer.info.memory.textures <= m + 14, max), await page.evaluate(() => window.__g3d.renderer.info.memory.textures));
    ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
    await page.close();
  }
}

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
  ok(t + 'có 4 nút chọn vòng (Toàn bộ / Số 0 chuyển thành Toàn cảnh / Trở về tâm)', (await page.$$('.g3d-halls button')).length === 4, '');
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

// Màu cấm trong cảnh 3D (cam nhấn cũ) và độ chói tối đa của trụ (ngà #E6D5B9)
async function light(browser, vp) {
  const t = 'light[' + vp.name + ']: ';
  const page = await open3d(browser, vp);
  const r = await page.evaluate(() => {
    const { scene, renderer, camera, THREE } = window.__g3d;
    renderer.render(scene, camera);
    let mo = 0; scene.traverse(o => { if (o.userData.phapKhi) mo++; });
    const calls = renderer.info.render.calls - mo;
    let lights = 0, orange = [], emissive = [];
    const bad = new THREE.Color('#E2671F');
    const near = (c, d) => Math.abs(c.r - d.r) + Math.abs(c.g - d.g) + Math.abs(c.b - d.b) < 0.02;
    scene.traverse(o => {
      if (o.isLight) lights++;
      if (o.isLight && near(o.color, bad)) orange.push('light ' + o.type);
      const ms = o.material ? [].concat(o.material) : [];
      for (const m of ms) {
        if (m.color && near(m.color, bad)) orange.push(o.name || o.type);
        if (m.emissive && m.emissiveIntensity > 0 && (m.emissive.r + m.emissive.g + m.emissive.b) > 0) emissive.push(o.name || o.type);
      }
    });
    return { calls, lights, orange, emissive };
  });
  ok(t + 'lượt vẽ toàn cảnh ≤ 20, chưa kể mỗi mô hình một lượt', r.calls <= 20, r.calls);
  ok(t + 'đúng 3 đèn', r.lights === 3, r.lights);
  ok(t + 'không còn màu cam #E2671F', !r.orange.length, r.orange.join(','));
  ok(t + 'không vật liệu phát sáng', !r.emissive.length, r.emissive.join(','));
  // Độ chói màu trụ qua mọi trạng thái: thường, rê chuột, chọn, gian
  const lum = async () => page.evaluate(() => window.__g3d.rodLum());
  const ivory = await page.evaluate(() => { const c = new window.__g3d.THREE.Color('#E6D5B9'); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; });
  let worst = await lum();
  await page.screenshot({ path: path.join(SHOTS, `light-${vp.name}-overview.png`) });
  await page.click('.g3d-halls button[data-ring="1"]'); await settle(page);
  worst = Math.max(worst, await lum());
  await page.screenshot({ path: path.join(SHOTS, `light-${vp.name}-hall2.png`) });
  await find(page, '0'); worst = Math.max(worst, await lum());
  await page.screenshot({ path: path.join(SHOTS, `light-${vp.name}-so0.png`) });
  await find(page, '89'); worst = Math.max(worst, await lum());
  // Không tia sáng / nón sáng: khi đang chọn pháp khí, mọi lớp trong suốt cộng sáng (trừ ánh hắt chân tường) đều phẳng trên sàn;
  // vùng sáng dưới pháp khí chọn tắt dần về 0 ở mép, không có bước nhảy (không viền cứng)
  await page.waitForTimeout(1200);
  const sh = await page.evaluate(() => {
    const { scene, THREE } = window.__g3d, tall = [], box = new THREE.Box3();
    scene.traverse(o => {
      if (!o.isMesh || !o.visible || o.name === 'wash' || o.name === 'wall-veil') return;
      const m = [].concat(o.material)[0]; if (!m || !m.transparent || m.opacity === 0) return;
      if (!(m.blending === THREE.AdditiveBlending || m.map)) return;
      let p = o, vis = true; while (p) { if (!p.visible) vis = false; p = p.parent; } if (!vis) return;
      // Chiều cao của chính lớp đó (hình học × tỉ lệ thế giới); lớp nhân bản (vũng sáng từng trụ) đo từng bản, không gộp độ cao các bệ
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox, sc = new THREE.Vector3(); o.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), sc);
      const ext = new THREE.Vector3().subVectors(bb.max, bb.min).multiply(sc).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion()));
      if (Math.abs(ext.y) > 0.05) tall.push((o.name || o.type) + ' cao ' + Math.abs(ext.y).toFixed(2));
    });
    return { tall, spot: window.__g3d.spotProfile() };
  });
  ok(t + 'không tia / nón sáng khi chọn pháp khí (chỉ còn lớp sáng phẳng trên sàn)', !sh.tall.length, sh.tall.join(', '));
  const prof = sh.spot.profile, step = Math.max(...prof.slice(1).map((v, i) => Math.abs(v - prof[i])));
  ok(t + 'vùng sáng dưới pháp khí chọn: mép tắt hẳn, chuyển tiếp mềm', sh.spot.visible && prof[prof.length - 1] < 0.01 && step < 0.06 && sh.spot.opacity <= 0.3, JSON.stringify({ visible: sh.spot.visible, edge: prof[prof.length - 1], step, opacity: sh.spot.opacity }));
  await page.screenshot({ path: path.join(SHOTS, `light-${vp.name}-89.png`) });
  ok(t + 'trụ sáng nhất không vượt ngà #E6D5B9', worst <= ivory + 1e-6, worst + ' > ' + ivory);
  // Phân cấp vũng sáng: vũng của pháp khí đang chọn ≤ 1.6 lần vũng thường
  const ratio = await page.evaluate(() => window.__g3d.poolRatio());
  ok(t + 'vũng sáng pháp khí chọn ≤ 1.6× vũng thường', ratio <= 1.6 + 1e-6, ratio);
  // Các góc gần ở tầm mắt (chỉ để duyệt bằng mắt), trong mỗi gian và sát tường cạnh pháp khí rải rác
  for (const [name, k, slot] of [['eye-g1', 0, 3], ['eye-g2', 1, 12], ['eye-g3', 2, 30]]) {
    await page.evaluate(([k, slot]) => window.__g3d.look(k, slot), [k, slot]);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS, `light-${vp.name}-${name}.png`) });
  }
  await page.evaluate(() => window.__g3d.lookWall(154));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, `light-${vp.name}-wall.png`) });
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.close();
}

// Tường không che pháp khí: chiếu tia từ máy quay tới điểm giữa và đỉnh mọi pháp khí, ở nhiều góc máy quay
async function wall(browser) {
  const page = await open3d(browser, VIEWPORTS[0]);
  const r = await page.evaluate(() => window.__g3d.wallCheck());
  ok('wall: có tường và tường luôn hiện', r.wall && r.visible, JSON.stringify(r).slice(0, 200));
  ok('wall: không bị che ở mọi góc (' + r.pairs + ' cặp góc × pháp khí, ' + r.poses + ' góc)', r.pairs > 1000 && !r.blocked.length, r.blocked.slice(0, 8).join(' | '));
  ok('wall: không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.close();
}

// Chế độ khám phá: đi dọc vòng, chậm, chỉ khi người xem thao tác, trở về đúng chỗ cũ
// Đo bằng thời gian của cảnh (simT): máy kiểm tra không có GPU chỉ vẽ ~8 khung/giây ở 1440×900, mỗi khung bị giới hạn 0.05 s,
// nên đồng hồ thật chạy nhanh hơn cảnh; trên máy thật 60 khung/giây hai đồng hồ trùng nhau
// Có hạn 40 s thời gian thật: nếu không bao giờ ổn định (ví dụ walk bị mất), báo lỗi kèm trạng thái thay vì treo
const walkSettle = page => page.evaluate(() => new Promise((res, rej) => {
  const t0 = window.__g3d.state().simT, limit = performance.now() + 40000;
  const tick = () => {
    const s = window.__g3d.state(), w = s.walk;
    if (w && !s.anim && Math.abs(w.s - w.t) < 0.02) res((s.simT - t0) * 1000);
    else if (performance.now() > limit) rej(new Error('walkSettle quá 40 s: ' + JSON.stringify(s)));
    else requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}));
const st = page => page.evaluate(() => window.__g3d.state());
// Nút, chạm cây kế bên, đổi vòng, mở hồ sơ trong khám phá
async function steps(browser, vp) {
  const t = 'steps[' + vp.name + ']: ', page = await open3d(browser, vp); let s;
  await page.evaluate(() => window.__g3d.api.explore(1, 0)); await settle(page); await walkSettle(page);
  await page.waitForTimeout(2500);
  const kp = await page.evaluate(() => window.__g3d.keep());
  ok(t + 'chỉ còn vòng đang xem, chữ số trên sàn ẩn', kp.join() === '0,1,0,0,0', kp.join());
  await page.click('[data-walk="1"]'); await page.click('[data-walk="1"]'); await walkSettle(page);
  ok(t + 'bấm → hai lần liền: tới 053', (await st(page)).walk.n === 53, (await st(page)).walk.n);
  await page.click('[data-walk="-1"]'); await walkSettle(page);
  const nb = await page.evaluate(() => { const [x, y] = window.__g3d.screenPts(51)[1], c = document.querySelector('.g3d canvas').getBoundingClientRect(); return { x: c.left + (x + 1) / 2 * c.width, y: c.top + (1 - y) / 2 * c.height, r: window.__g3d.screenPts(53)[1][0] - x }; });
  ok(t + 'số tăng từ trái sang phải', nb.r > 0, nb.r);
  await page.mouse.click(nb.x, nb.y); await walkSettle(page); s = await st(page);
  ok(t + 'chạm cây kế bên: đi tới cây đó, chưa mở hồ sơ', s.mode === 'explore' && s.walk.n === 51, s.mode + ' ' + s.walk.n);
  await page.click('.g3d-halls button[data-ring="0"]'); await settle(page); s = await st(page);
  ok(t + 'chọn gian khác khi đang khám phá: vẫn khám phá, ở vòng mới', s.mode === 'explore' && s.walk.k === 0, s.mode + ' ' + JSON.stringify(s.walk));
  await page.click('[data-walk-open]'); await settle(page); s = await st(page);
  ok(t + 'Xem hồ sơ: mở đúng cây đang xem', s.mode === 'detail' && s.sel === s.walk.n, s.mode + ' ' + s.sel);
  await page.keyboard.press('Escape'); await settle(page);
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.close();
}
async function explore(browser, vp) {
  const t = 'explore[' + vp.name + ']: ';
  const page = await open3d(browser, vp);
  await page.click('.g3d-halls button[data-ring="1"]'); await settle(page);
  const hallCam = (await st(page)).cam;
  await page.evaluate(() => window.__g3d.api.explore(1, 0)); await settle(page); await walkSettle(page);
  let s = await st(page);
  ok(t + 'vào khám phá Gian II', s.mode === 'explore' && s.walk && s.walk.k === 1 && s.walk.n === 51, JSON.stringify(s.walk) + ' ' + s.mode);
  const rad = Math.hypot(s.cam[0], s.cam[2]);
  ok(t + 'đứng ngoài vòng nhìn vào tâm, cao 1.2', rad > 5.2 + 3.4 && rad < 5.2 + 3.7 && Math.abs(s.cam[1] - 1.2) < 0.02, rad.toFixed(3) + ' / ' + s.cam[1].toFixed(3));
  ok(t + 'góc nhìn 40°', Math.abs(s.fov - 40) < 0.01, s.fov);
  await page.screenshot({ path: path.join(SHOTS, `explore-${vp.name}-051.png`) });
  await page.focus('.g3d canvas');
  const times = [];
  for (let k = 0; k < 3; k++) { await page.keyboard.press('ArrowRight'); times.push(await walkSettle(page)); }
  s = await st(page);
  ok(t + '→ ba lần tới số 054', s.walk.n === 54, s.walk.n);
  ok(t + 'mỗi bước ổn định trong 1.0–2.5 s', times.every(x => x >= 1000 && x <= 2500), times.map(x => (x / 1000).toFixed(2)).join(', '));
  await page.screenshot({ path: path.join(SHOTS, `explore-${vp.name}-054.png`) });
  const sc = await page.evaluate(() => window.__g3d.screenOf(54));
  ok(t + 'pháp khí 054 ở giữa khung nhìn, trước mặt', sc && Math.abs(sc[0]) < 0.15 && sc[2] < 1 && Math.abs(sc[1]) < 0.6, JSON.stringify(sc));
  // Kéo ngang 180 px (chuột) hoặc 120 px (chạm) = hai ô, kéo sang trái là đi tới
  const box = await page.$eval('.g3d canvas', c => { const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.25 }; });
  await page.mouse.move(box.x, box.y); await page.mouse.down();
  for (let k = 1; k <= 12; k++) { await page.mouse.move(box.x - 15 * k, box.y); await page.waitForTimeout(16); }
  await page.mouse.up(); await walkSettle(page);
  s = await st(page);
  ok(t + 'kéo chuột 180 px đi đúng hai ô (056)', s.walk.n === 56, s.walk.n);
  // Đứng yên: không trôi
  await page.waitForFunction(() => { const w = window.__g3d.state().walk; return w && w.s === w.t; }, null, { timeout: 6000 });
  const c0 = (await st(page)).cam; await page.waitForTimeout(5000); const c1 = (await st(page)).cam;
  const drift = Math.hypot(c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]);
  ok(t + 'đứng yên 5 s không trôi', drift < 1e-4, drift);
  // Nhảy xa: tới ô 30 (số 081)
  const tj = await page.evaluate(async () => { const t0 = performance.now(); window.__g3d.api.explore(1, 30); return t0; });
  const dur = await walkSettle(page);
  s = await st(page);
  ok(t + 'nhảy tới số 081 thong thả, 3.5–7 s', s.walk.n === 81 && dur >= 3500 && dur <= 7000, s.walk.n + ' / ' + (dur / 1000).toFixed(2) + ' s');
  // Mở hồ sơ ngay trong khám phá rồi đóng: về đúng chỗ đứng trước pháp khí đó
  await find(page, '83'); await walkSettle(page);
  s = await st(page);
  ok(t + 'tìm 83 khi đang khám phá: mở hồ sơ, đi tới ô của nó', s.mode === 'detail' && s.sel === 83 && s.walk && s.walk.n === 83, s.mode + ' ' + s.sel + ' ' + JSON.stringify(s.walk));
  await page.focus('.g3d canvas'); await page.keyboard.press('Escape'); await settle(page);
  s = await st(page);
  ok(t + 'đóng hồ sơ: trở lại khám phá tại 083', s.mode === 'explore' && s.walk.n === 83 && s.sel === null, s.mode + ' ' + JSON.stringify(s.walk));
  // Quấn vòng ở Gian I: ô 49 (050) → ô 0 (001)
  await page.evaluate(() => window.__g3d.api.explore(0, 49)); await settle(page); await walkSettle(page);
  await page.keyboard.press('ArrowRight'); await walkSettle(page);
  s = await st(page);
  ok(t + 'quấn vòng 050 → 001', s.walk.k === 0 && s.walk.n === 1, JSON.stringify(s.walk));
  // Thoát khám phá: về gian đã chọn, đúng tư thế cũ
  await page.keyboard.press('Escape'); await settle(page);
  s = await st(page);
  const back = Math.hypot(s.cam[0] - hallCam[0], s.cam[1] - hallCam[1], s.cam[2] - hallCam[2]);
  ok(t + 'Escape trở về gian, sai lệch < 0.05', s.mode === 'hall' && back < 0.05 && Math.abs(s.fov - 35) < 0.01, s.mode + ' ' + back + ' fov ' + s.fov);
  await page.keyboard.press('Escape'); await settle(page);
  ok(t + 'Escape lần nữa về toàn cảnh', (await st(page)).mode === 'overview', (await st(page)).mode);
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.close();
}
// Vuốt chạm thật trên điện thoại (sự kiện chạm qua CDP): 60 px một ô, vuốt sang trái 120 px là đi tới hai ô
async function exploreTouch(browser) {
  const vp = VIEWPORTS[2], page = await open3d(browser, vp, { hasTouch: true, isMobile: true });
  await page.evaluate(() => window.__g3d.api.explore(2, 10)); await settle(page); await walkSettle(page);
  const cdp = await page.context().newCDPSession(page);
  const box = await page.$eval('.g3d canvas', c => { const r = c.getBoundingClientRect(); return { x: r.left + r.width * 0.75, y: r.top + r.height * 0.3 }; });
  const tp = x => [{ x, y: box.y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: tp(box.x) });
  for (let k = 1; k <= 12; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: tp(box.x - 10 * k) }); await page.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await walkSettle(page);
  const s = await st(page);
  ok('explore[chạm]: vuốt 120 px đi đúng hai ô (111 → 113)', s.walk && s.walk.k === 2 && s.walk.n === 113, JSON.stringify(s.walk));
  ok('explore[chạm]: không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.close();
}
// Bảng hồ sơ trong 3D: nội dung nguyên vẹn, an toàn đầu vào, không che pháp khí, phân cấp ánh sáng
// Kệ gốc lấy thẳng từ data/snapshot.js (cột E, số hiệu cột P), chuẩn hoá như trang hồ sơ: bỏ \r, cắt khoảng trắng hai đầu
const recText = page => page.evaluate(() => {
  const q = s => { const e = document.querySelector('.g3d-card ' + s); return e ? e.innerText : null; };
  return { no: document.querySelector('.g3d-card .g3d-no').textContent, name: q('h2'), the: q('.g3d-the'), giai: q('.g3d-giai'), ung: q('.g3d-ung'), ke: q('.g3d-ke') };
});
// Hình chữ nhật của bảng (phần đang hiện) và toạ độ màn hình của giữa / đỉnh pháp khí đang chọn
const coverCheck = page => page.evaluate(() => {
  const card = document.querySelector('.g3d-card'), cv = document.querySelector('.g3d canvas');
  const r = card.getBoundingClientRect(), c = cv.getBoundingClientRect(), n = window.__g3d.state().sel;
  const pts = window.__g3d.screenPts(n).map(([x, y]) => [c.left + (x + 1) / 2 * c.width, c.top + (1 - y) / 2 * c.height]);
  const inside = ([x, y]) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  const onCanvas = ([x, y]) => x >= c.left && x <= c.right && y >= c.top && y <= c.bottom;
  return { pts, rect: [r.left, r.top, r.right, r.bottom], covered: pts.some(inside), visible: pts.every(onCanvas) };
});
async function record(browser, vp) {
  const t = 'record[' + vp.name + ']: ';
  const page = await open3d(browser, vp);
  const raw = await page.evaluate(() => window.TIEU_SNAPSHOT.map(r => ({ n: +r[12], ke: String(r[3] || '').replace(/\r/g, '').trim(), the: r[2] })));
  await find(page, '27');
  let r = await recText(page);
  ok(t + 'số 027 (không thể tánh, không kệ): chỉ hiện mục có dữ liệu', r.no.trim() === 'Pháp khí số 027' && r.the === null && r.ke === null, JSON.stringify(r));
  let cv = await coverCheck(page);
  ok(t + 'bảng không che pháp khí 027 (giữa và đỉnh, trong khung)', !cv.covered && cv.visible, JSON.stringify(cv));
  await page.screenshot({ path: path.join(SHOTS, `record-${vp.name}-027.png`) });
  // Dịu xung quanh nhưng không tắt: trụ khác ở mức 40–60% độ sáng thường
  const dim = await page.evaluate(() => window.__g3d.dimRange());
  ok(t + 'xung quanh dịu xuống còn 40–60%, không tắt', dim[0] >= 0.4 - 1e-6 && dim[1] <= 0.6 + 1e-6, JSON.stringify(dim));
  await find(page, '89');
  r = await recText(page);
  const k89 = raw.find(x => x.n === 89).ke;
  ok(t + 'số 089: thể tánh "Khởi Nguyên Tánh", kệ 4 dòng', r.the === 'Khởi Nguyên Tánh' && r.ke === k89 && k89.split('\n').length === 4, JSON.stringify(r));
  cv = await coverCheck(page);
  ok(t + 'bảng không che pháp khí 089', !cv.covered && cv.visible, JSON.stringify(cv));
  await page.screenshot({ path: path.join(SHOTS, `record-${vp.name}-089.png`) });
  // Độ dời khung nhìn tính theo chỗ bảng đứng yên (không theo lúc bảng còn trượt vào).
  // Màn rộng: pháp khí đứng ngay bên trái bảng nổi (cách 40–300 px). Tấm đáy: cảnh dời lên đúng nửa phần bảng chiếm.
  const off = await page.evaluate(() => {
    const cam = window.__g3d.camera, c = document.querySelector('.g3d canvas').getBoundingClientRect(), r = document.querySelector('.g3d-card').getBoundingClientRect();
    const w = c.width, h = c.height, side = matchMedia('(min-width:900px) and (orientation:landscape)').matches;
    if (side) { const [x] = window.__g3d.screenPts(window.__g3d.state().sel)[1]; const px = c.left + (x + 1) / 2 * w; return { side, gapPx: r.left - px }; }
    const want = (h - Math.max(h * 0.3, r.top - c.top - 12)) / 2, got = cam.view && cam.view.enabled ? cam.view.offsetY : 0;
    return { side, want, got };
  });
  ok(t + (off.side ? 'pháp khí đứng ngay cạnh bảng nổi (40–300 px)' : 'độ dời khung nhìn khớp chỗ bảng đứng yên (±1.5 px)'), off.side ? off.gapPx >= 40 && off.gapPx <= 300 : Math.abs(off.want - off.got) <= 1.5, JSON.stringify(off));
  // Bàn phím: ← → trong bảng giữ tiêu điểm trên nút vừa bấm
  await page.focus('.g3d-card [data-step="1"]'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  const fStep = await page.evaluate(() => { const a = document.activeElement; return a && a.matches('.g3d-card [data-step="1"]') ? 'ok' : (a && a.tagName); });
  ok(t + 'bàn phím: → trong bảng giữ tiêu điểm trên nút →', fStep === 'ok' && (await st(page)).sel === 90, fStep + ' sel ' + (await st(page)).sel);
  await page.focus('.g3d-card [data-step="-1"]'); await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
  // Bố cục bảng: màn rộng nằm ngang → bảng nổi bên cạnh pháp khí; còn lại → tấm đáy thu gọn sẵn
  const side = await page.evaluate(() => matchMedia('(min-width:900px) and (orientation:landscape)').matches);
  const geo = () => page.evaluate(() => {
    const R = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
    const card = document.querySelector('.g3d-card'), body = card.querySelector('.g3d-body');
    const over = ['.g3d-head', '.g3d-tools', '.g3d-walk', '.g3d-hint'].filter(s => { const e = document.querySelector(s); if (!e || e.hidden || getComputedStyle(e).display === 'none') return false; const a = R(e), b = R(card); return a.w && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t; });
    return { card: R(card), canvas: R(document.querySelector('.g3d canvas')), vh: innerHeight, body: !!body && getComputedStyle(body).display !== 'none', oy: body ? getComputedStyle(body).overflowY : '', over };
  });
  let g = await geo();
  if (side) {
    ok(t + 'màn rộng: bảng nổi rộng 300–340 px', g.card.w >= 300 && g.card.w <= 340, g.card.w);
    ok(t + 'màn rộng: bảng nằm trong khung cảnh, cao theo màn hình, nội dung cuộn bên trong', g.card.t >= g.canvas.t && g.card.b <= g.canvas.b && /auto|scroll/.test(g.oy), JSON.stringify(g.card) + ' ' + g.oy);
    ok(t + 'màn rộng: bảng không đè lên tiêu đề / thanh công cụ', !g.over.length, g.over.join(','));
    ok(t + 'màn rộng: bảng ở cạnh pháp khí (không ở mép phải màn hình)', g.card.r < g.canvas.r - 120, JSON.stringify(g.card));
    ok(t + 'màn rộng: mở sẵn đủ nội dung', g.body, '');
    await page.click('.g3d-card [data-expand]'); await page.waitForTimeout(900);
    const g2 = await geo(); cv = await coverCheck(page);
    ok(t + 'màn rộng: Thu gọn ẩn nội dung, bảng thấp lại, pháp khí vẫn không bị che', !g2.body && g2.card.h < g.card.h && !cv.covered && cv.visible, JSON.stringify({ h0: g.card.h, h1: g2.card.h, cv }));
    await page.click('.g3d-card [data-expand]'); await page.waitForTimeout(900);
  } else {
    ok(t + 'màn hẹp: tấm đáy thu gọn sẵn', !g.body, '');
    ok(t + 'màn hẹp: không đè lên thanh công cụ', !g.over.length, g.over.join(','));
    await page.click('.g3d-card [data-expand]'); await page.waitForTimeout(1800);
    g = await geo(); cv = await coverCheck(page);
    const kev = await page.isVisible('.g3d-card .g3d-ke');
    ok(t + 'màn hẹp: mở "Đọc hồ sơ" cao ≤ 40% màn hình, cuộn bên trong', g.body && kev && g.card.h <= g.vh * 0.4 + 1 && /auto|scroll/.test(g.oy), JSON.stringify({ h: g.card.h, vh: g.vh, kev, oy: g.oy }));
    ok(t + 'màn hẹp: mở trọn mà thân và chân pháp khí 089 vẫn thấy rõ', !cv.covered && cv.visible, JSON.stringify(cv));
    await page.screenshot({ path: path.join(SHOTS, `record-${vp.name}-089-open.png`) });
    // Bảng đang mở vẫn xoay được cảnh (kéo trên phần cảnh còn trống)
    const c0 = (await st(page)).cam;
    const dp = { x: g.canvas.l + g.canvas.w * 0.5, y: g.canvas.t + Math.max(30, (g.card.t - g.canvas.t) * 0.5) };
    await page.mouse.move(dp.x, dp.y); await page.mouse.down();
    for (let k = 1; k <= 10; k++) { await page.mouse.move(dp.x + 12 * k, dp.y); await page.waitForTimeout(20); }
    await page.mouse.up(); await page.waitForTimeout(600);
    const c1 = (await st(page)).cam, moved = Math.hypot(c1[0] - c0[0], c1[2] - c0[2]);
    ok(t + 'màn hẹp: bảng mở vẫn xoay được cảnh', moved > 0.05 && (await st(page)).mode === 'detail', moved);
    await page.click('.g3d-card [data-expand]'); await page.waitForTimeout(600);
  }
  if (vp.width <= 820) { const hh = await page.$eval('.g3d-head h1', e => e.getBoundingClientRect().height); ok(t + 'điện thoại / máy tính bảng dọc: bỏ chữ "Phòng trưng bày" to', hh <= 1, hh); }
  await find(page, '0');
  r = await recText(page);
  cv = await coverCheck(page);
  ok(t + 'số 0: Pháp khí số 0 · Shaku Hachi', r.no.trim() === 'Pháp khí số 0 · Shaku Hachi', r.no);
  ok(t + 'bảng không che Shaku Hachi số 0', !cv.covered && cv.visible, JSON.stringify(cv));
  await page.screenshot({ path: path.join(SHOTS, `record-${vp.name}-000.png`) });
  // Mở trong lúc khám phá: tư thế đi bộ, bảng vẫn không che
  await page.focus('.g3d canvas'); await page.keyboard.press('Escape'); await settle(page);
  await page.evaluate(() => window.__g3d.api.explore(1, 3)); await settle(page); await walkSettle(page);
  await find(page, '54'); await walkSettle(page); await page.waitForTimeout(1500);
  cv = await coverCheck(page);
  ok(t + 'hồ sơ mở khi khám phá: bảng không che pháp khí 054', !cv.covered && cv.visible, JSON.stringify(cv));
  await page.screenshot({ path: path.join(SHOTS, `record-${vp.name}-explore-054.png`) });
  // Khám phá: pháp khí đang đến gần sáng hơn (≤ 1.6), xa hơn 6 ô thì dịu
  // Đóng hồ sơ bằng bàn phím (Tab tới nút, Enter): tiêu điểm về khung 3D để ← → Escape vẫn dùng được
  await page.focus('.g3d-card [data-close]'); await page.keyboard.press('Enter'); await settle(page); await walkSettle(page); await page.waitForTimeout(1200);
  const fClose = await page.evaluate(() => document.activeElement && document.activeElement.matches('.g3d canvas'));
  ok(t + 'bàn phím: Đóng hồ sơ trả tiêu điểm về khung 3D', fClose, String(fClose));
  const foc = await page.evaluate(() => window.__g3d.focusLevels());
  ok(t + 'khám phá: pháp khí trước mặt sáng nhất, hai bên dịu, xa thì mờ', foc.near >= 1.2 && foc.mid < 0.5 && foc.far >= 0.1 && foc.far <= 0.25, JSON.stringify(foc));
  ok(t + 'nút Đóng hồ sơ về khám phá', (await st(page)).mode === 'explore', (await st(page)).mode);
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.close();
}
// Nguyên vẹn mọi kệ, tên, thể tánh; an toàn với dữ liệu có thẻ HTML
async function recordData(browser) {
  const t = 'record[dữ liệu]: ', page = await open3d(browser, VIEWPORTS[0]);
  const rows = await page.evaluate(() => window.TIEU_SNAPSHOT.map(r => ({ n: +r[12], ke: String(r[3] || '').replace(/\r/g, '').trim(), raw: String(r[1] || '') })));
  const withKe = rows.filter(r => r.ke);
  const bad = [];
  for (const r of withKe) {
    await page.evaluate(n => window.__g3d.api.focus(n), r.n);
    const got = await recText(page);
    // Quy tắc kiểu chữ: chỉ được khác Sheet ở chữ hoa đầu dòng
    const thuong = x => x.normalize('NFC').toLowerCase(), dauDong = got.ke.split('\n').every(l => { const c = (l.match(/^[^\p{L}\p{N}]*(\p{L})/u) || [])[1]; return !c || c === c.toUpperCase(); });
    if (thuong(got.ke) !== thuong(r.ke) || !dauDong) bad.push(r.n + ': ' + JSON.stringify(got.ke).slice(0, 80) + ' ≠ ' + JSON.stringify(r.ke).slice(0, 80));
    if (got.name !== got.name.normalize('NFC')) bad.push(r.n + ': tên không NFC');
  }
  ok(t + `kệ hiển thị nguyên vẹn cho cả ${withKe.length} pháp khí có kệ (đủ dòng, dòng trống)`, withKe.length >= 15 && !bad.length, bad.slice(0, 4).join(' | '));
  const blank = withKe.filter(r => /\n\s*\n/.test(r.ke)).map(r => r.n);
  ok(t + 'có kiểm cả kệ nhiều đoạn (dòng trống): ' + blank.join(','), blank.length >= 3, blank.join(','));
  // Tên và thể tánh trong bảng 3D trùng với trang hồ sơ đầy đủ (cùng một cách làm sạch)
  const mism = await page.evaluate(() => window.__g3d.items().filter(d => d.name !== d.name.normalize('NFC')).map(d => d.n));
  ok(t + 'tên chuẩn NFC', !mism.length, mism.join(','));
  let dialog = false; page.on('dialog', d => { dialog = true; d.dismiss(); });
  await page.evaluate(() => {
    const items = window.__g3d.items().map(d => d.n === 27 ? { ...d, name: '<b>x</b>', the: '<img src=x onerror=alert(1)>', ke: '</pre><script>alert(2)</script>\nđòng hai', giai: '"><svg onload=alert(3)>', ung: "a'b&c" } : d);
    window.__g3d.api.update(items);
  });
  await page.evaluate(() => window.__g3d.api.focus(27)); await page.waitForTimeout(500);
  const r = await recText(page);
  const els = await page.$$eval('.g3d-card b, .g3d-card img, .g3d-card script, .g3d-card svg', e => e.length);
  ok(t + 'dữ liệu có thẻ HTML hiện nguyên văn, không sinh phần tử, không chạy', r.name === '<b>x</b>' && r.the === '<img src=x onerror=alert(1)>' && r.ke === '</pre><script>alert(2)</script>\nđòng hai' && r.giai === '"><svg onload=alert(3)>' && r.ung === "a'b&c" && els === 0 && !dialog, JSON.stringify(r) + ' els ' + els + ' dialog ' + dialog);
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.close();
}

// Vòng đời máy trạng thái: ngắt đường bay mở màn, tìm từ một gian, kéo / cuộn khi đang mở hồ sơ trong khám phá
// Thanh điều khiển, chỉ báo khám phá, âm thanh phòng tĩnh
// Đếm số lần tạo AudioContext (bọc hàm khởi tạo trước khi trang chạy) để chứng minh âm thanh không tự phát
const COUNT_AUDIO = () => {
  window.__acCount = 0;
  for (const k of ['AudioContext', 'webkitAudioContext']) {
    const A = window[k]; if (!A) continue;
    window[k] = class extends A { constructor(...a) { super(...a); window.__acCount++; window.__ac = this; } };
  }
};
async function openUi(browser, vp, init) {
  const page = await open(browser, vp);
  await page.addInitScript(init || COUNT_AUDIO);
  await page.goto(BASE + '?test3d#khong-gian-3d');
  await page.waitForFunction(() => window.__g3d, null, { timeout: 45000 });
  await settle(page);
  return page;
}
const vis = (page, sel) => page.$eval(sel, e => !e.hidden && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0).catch(() => false);
const label = (page, act) => page.$eval(`.g3d-bar [data-act="${act}"]`, e => e.textContent.trim()).catch(() => null);
async function ui(browser, vp) {
  const t = 'ui[' + vp.name + ']: ';
  const page = await openUi(browser, vp);
  const labels = {};
  for (const a of ['overview', 'explore', 'exit', 'center', 'close', 'sound']) labels[a] = await label(page, a);
  ok(t + 'đủ nút, đúng nhãn', JSON.stringify(labels) === JSON.stringify({ overview: 'Toàn cảnh', explore: 'Khám phá', exit: 'Thoát khám phá', center: 'Trở về tâm', close: 'Đóng hồ sơ', sound: 'Âm thanh' }), JSON.stringify(labels));
  const halls = await page.$$eval('.g3d-halls button', b => b.map(x => x.textContent.trim()));
  const hallLabel = await page.$eval('.g3d-halls', e => e.getAttribute('aria-label') + '|' + (e.querySelector('.g3d-lbl') || {}).textContent);
  ok(t + 'Chọn vòng: Gian I, II, III, Quanh phòng', halls.join() === 'Gian I,Gian II,Gian III,Quanh phòng' && hallLabel === 'Chọn vòng|Chọn vòng', halls.join() + ' ' + hallLabel);
  ok(t + 'ô Tìm pháp khí', (await page.getAttribute('.g3d-find input', 'aria-label')) === 'Tìm pháp khí', await page.getAttribute('.g3d-find input', 'aria-label'));
  ok(t + 'toàn cảnh: ẩn Thoát khám phá và Đóng hồ sơ; Toàn cảnh đang bật', !(await vis(page, '[data-act="exit"]')) && !(await vis(page, '[data-act="close"]')) && (await page.getAttribute('[data-act="overview"]', 'aria-pressed')) === 'true', '');
  ok(t + 'chưa tạo AudioContext nào', (await page.evaluate(() => window.__acCount)) === 0, String(await page.evaluate(() => window.__acCount)));
  // KHÁM PHÁ không chọn gian: mặc định Gian I
  await page.click('[data-act="explore"]'); await settle(page); await walkSettle(page);
  let s = await st(page);
  ok(t + 'Khám phá (chưa chọn gian) → explore Gian I', s.mode === 'explore' && s.walk.k === 0, s.mode + ' ' + JSON.stringify(s.walk));
  ok(t + 'khám phá: hiện Thoát khám phá, ẩn Đóng hồ sơ', (await vis(page, '[data-act="exit"]')) && !(await vis(page, '[data-act="close"]')), '');
  await page.click('[data-act="exit"]'); await settle(page);
  ok(t + 'Thoát khám phá → về toàn cảnh', (await st(page)).mode === 'overview', (await st(page)).mode);
  // CHỌN VÒNG Gian II → KHÁM PHÁ Gian II → chỉ báo
  await page.click('.g3d-halls button[data-ring="1"]'); await settle(page);
  ok(t + 'Gian II → hall', (await st(page)).mode === 'hall', (await st(page)).mode);
  await page.evaluate(() => window.__g3d.api.explore(1, 6)); await settle(page); await walkSettle(page);
  const name = n => page.evaluate(n => window.__g3d.items().find(d => d.n === n).name, n);
  const pos = () => page.$eval('.g3d-walk .g3d-pos', e => e.textContent.trim());
  let p = await pos();
  ok(t + 'chỉ báo: Gian II · 057 · tên', p === 'Gian II · 057 · ' + await name(57), p);
  ok(t + 'chỉ báo: aria-live polite', (await page.getAttribute('.g3d-walk .g3d-pos', 'aria-live')) === 'polite', '');
  let cur = await page.$$eval('.g3d-prog i', e => [e.length, e.findIndex(x => x.classList.contains('on'))]);
  ok(t + 'vạch tiến trình 50 ô, đang ở ô 7', cur[0] === 50 && cur[1] === 6, JSON.stringify(cur));
  const hint = await page.$eval('.g3d-hint', e => e.innerText);
  ok(t + 'gợi ý khi khám phá nói cách đi dọc vòng', /đi dọc vòng/.test(hint), hint);
  // Chỉ báo không che pháp khí đang đứng trước (giữa và đỉnh)
  const cov = await page.evaluate(() => {
    const w = document.querySelector('.g3d-walk').getBoundingClientRect(), c = document.querySelector('.g3d canvas').getBoundingClientRect();
    return window.__g3d.screenPts(window.__g3d.state().walk.n).map(([x, y]) => [c.left + (x + 1) / 2 * c.width, c.top + (1 - y) / 2 * c.height]).some(([x, y]) => x >= w.left && x <= w.right && y >= w.top && y <= w.bottom);
  });
  ok(t + 'chỉ báo không che pháp khí đang đứng trước', !cov, String(cov));
  await page.screenshot({ path: path.join(SHOTS, `ui-${vp.name}-explore.png`) });
  const hov = await page.evaluate(() => { const a = document.querySelector('.g3d-walk').getBoundingClientRect(), b = document.querySelector('.g3d-hint').getBoundingClientRect(); return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; });
  ok(t + 'gợi ý không đè lên chỉ báo', !hov, String(hov));
  await page.focus('.g3d canvas'); await page.keyboard.press('ArrowRight'); await walkSettle(page);
  p = await pos();
  ok(t + 'đi một ô → chỉ báo đổi sang 058', p === 'Gian II · 058 · ' + await name(58), p);
  // Bấm vào vạch tiến trình: đi tới ô đó
  const box = await page.$eval('.g3d-prog', e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width * (20.5 / 50), y: r.top + r.height / 2 }; });
  await page.mouse.click(box.x, box.y); await walkSettle(page);
  s = await st(page); p = await pos();
  ok(t + 'bấm ô 21 trên vạch → đi tới 071', s.walk.n === 71 && p === 'Gian II · 071 · ' + await name(71), s.walk.n + ' ' + p);
  // TRỞ VỀ TÂM → hồ sơ số 0; ĐÓNG HỒ SƠ (trên thanh) → về khám phá
  await page.click('[data-act="center"]'); await settle(page);
  s = await st(page);
  ok(t + 'Trở về tâm → hồ sơ số 0', s.mode === 'detail' && s.sel === 0, s.mode + ' ' + s.sel);
  ok(t + 'hồ sơ: hiện Đóng hồ sơ, ẩn Thoát khám phá và chỉ báo', (await vis(page, '[data-act="close"]')) && !(await vis(page, '[data-act="exit"]')) && !(await vis(page, '.g3d-walk')), '');
  // Không phần tử điều khiển nào đè lên bảng hồ sơ; nút chạm ≥ 44 px
  const lay = await page.evaluate(() => {
    const card = document.querySelector('.g3d-card').getBoundingClientRect(), bad = [], small = [];
    document.querySelectorAll('.g3d-tools button, .g3d-tools input, .g3d-walk, .g3d-hint').forEach(e => {
      const r = e.getBoundingClientRect(); if (!r.width || getComputedStyle(e).visibility === 'hidden') return;
      if (r.left < card.right && r.right > card.left && r.top < card.bottom && r.bottom > card.top) bad.push(e.className || e.dataset.act || e.tagName);
      if (e.tagName === 'BUTTON' && (r.height < 44 || r.width < 44)) small.push((e.dataset.act || e.textContent.trim()) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
    });
    return { bad, small };
  });
  ok(t + 'không điều khiển nào đè lên bảng hồ sơ', !lay.bad.length, lay.bad.join(','));
  ok(t + 'mọi nút ≥ 44 px', !lay.small.length, lay.small.join(', '));
  await page.screenshot({ path: path.join(SHOTS, `ui-${vp.name}-center.png`) });
  await page.click('[data-act="close"]'); await settle(page); await walkSettle(page);
  s = await st(page);
  ok(t + 'Đóng hồ sơ (thanh) → về khám phá 071', s.mode === 'explore' && s.walk.n === 71, s.mode + ' ' + JSON.stringify(s.walk));
  await page.click('[data-act="overview"]'); await settle(page);
  ok(t + 'Toàn cảnh → overview', (await st(page)).mode === 'overview', (await st(page)).mode);
  await page.screenshot({ path: path.join(SHOTS, `ui-${vp.name}-overview.png`) });
  // Tìm: giữ tìm không dấu và "Không tìm thấy"
  await find(page, 'hat na');
  ok(t + 'tìm "hat na" → 089', (await st(page)).sel === 89, (await st(page)).sel);
  ok(t + 'vẫn chưa tạo AudioContext nào', (await page.evaluate(() => window.__acCount)) === 0, '');
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.close();
}
// Lỗi rà soát cuối: bấm Khám phá khi đang mở hồ sơ trong khám phá; chỉ báo sau khi dữ liệu Sheet đổi tên
async function uiEdge(browser) {
  const t = 'ui[biên]: ', page = await openUi(browser, VIEWPORTS[0]);
  await page.click('.g3d-halls [data-ring="1"]'); await settle(page);
  await page.click('[data-act="explore"]'); await settle(page); await walkSettle(page);
  await page.evaluate(() => window.__g3d.api.focus(57)); await settle(page); await walkSettle(page);
  await page.click('[data-act="explore"]'); await settle(page); await walkSettle(page);
  let s = await st(page);
  ok(t + 'mở hồ sơ trong khám phá rồi bấm Khám phá: đóng hồ sơ, ở lại khám phá trước 057', s.mode === 'explore' && s.walk.n === 57 && await page.$eval('.g3d-card', e => e.hidden), s.mode + ' ' + JSON.stringify(s.walk));
  await page.click('[data-act="exit"]'); await settle(page); s = await st(page);
  ok(t + '… rồi Thoát khám phá: về Gian II ngay một lần bấm', s.mode === 'hall', s.mode + ' sel ' + s.sel);
  await page.evaluate(() => window.__g3d.api.explore(1, 6)); await settle(page); await walkSettle(page);
  await page.evaluate(() => { const it = window.__g3d.items(); it.find(d => d.n === 57).name = 'Tên Mới <i>x</i>'; window.__g3d.api.update(it); });
  await page.waitForTimeout(300);
  const p = await page.$eval('.g3d-pos', e => e.textContent);
  ok(t + 'dữ liệu đổi tên khi đang đứng yên: chỉ báo cập nhật ngay (nguyên văn)', p === 'Gian II · 057 · Tên Mới <i>x</i>' && !(await page.$('.g3d-pos i')), p);
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.close();
}
async function uiSound(browser) {
  const t = 'ui[âm thanh]: ', page = await openUi(browser, VIEWPORTS[0]);
  const snd = () => page.evaluate(() => ({ n: window.__acCount, ...window.__g3d.sound() }));
  ok(t + 'nút âm thanh tắt lúc đầu', (await page.getAttribute('[data-act="sound"]', 'aria-pressed')) === 'false', '');
  await page.click('[data-act="sound"]');
  await page.waitForFunction(() => window.__g3d.sound().state === 'running', null, { timeout: 5000 }).catch(() => {});
  let a = await snd();
  ok(t + 'bấm: tạo đúng 1 AudioContext, đang chạy', a.n === 1 && a.state === 'running' && (await page.getAttribute('[data-act="sound"]', 'aria-pressed')) === 'true', JSON.stringify(a));
  ok(t + 'âm lượng lên dần (chưa đủ ngay)', a.target === 0.05 && a.gain < 0.05, JSON.stringify(a));
  await page.waitForTimeout(2800); a = await snd();
  ok(t + 'sau 2.5 s âm lượng 0.05', Math.abs(a.gain - 0.05) < 0.003, JSON.stringify(a));
  await page.click('[data-act="sound"]');
  await page.waitForFunction(() => window.__g3d.sound().state === 'suspended', null, { timeout: 4000 }).catch(() => {});
  a = await snd();
  ok(t + 'bấm lại: tắt dần rồi suspended', a.state === 'suspended' && (await page.getAttribute('[data-act="sound"]', 'aria-pressed')) === 'false', JSON.stringify(a));
  await page.click('[data-act="sound"]');
  await page.waitForFunction(() => window.__g3d.sound().state === 'running', null, { timeout: 5000 }).catch(() => {});
  a = await snd();
  ok(t + 'bật lại: dùng lại AudioContext cũ', a.n === 1 && a.state === 'running', JSON.stringify(a));
  await page.evaluate(() => { location.hash = '#danh-muc'; });
  await page.waitForFunction(() => window.__g3d.sound().state === 'suspended', null, { timeout: 4000 }).catch(() => {});
  a = await snd();
  ok(t + 'rời trang 3D: âm thanh tắt', a.state === 'suspended' && (await page.getAttribute('[data-act="sound"]', 'aria-pressed')) === 'false', JSON.stringify(a));
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.close();
  const p2 = await openUi(browser, VIEWPORTS[2], () => { delete window.AudioContext; delete window.webkitAudioContext; });
  ok(t + 'trình duyệt không có AudioContext: ẩn nút', !(await vis(p2, '[data-act="sound"]')), '');
  ok(t + 'không có AudioContext: không lỗi console', !p2.errs.length, p2.errs.join(' | '));
  await p2.close();
}

async function lifecycle(browser) {
  const vp = VIEWPORTS[0], t = 'lifecycle: ';
  let page = await open(browser, vp);
  await page.goto(BASE + '?test3d#khong-gian-3d');
  await page.waitForFunction(() => window.__g3d && window.__g3d.state().anim, null, { timeout: 45000 });
  await page.waitForTimeout(500);
  await page.mouse.move(700, 600); await page.mouse.down(); await page.mouse.move(730, 600, { steps: 3 }); await page.mouse.up();
  await page.waitForTimeout(4000);
  let s = await st(page);
  ok(t + 'kéo trong lúc vào phòng: vẫn kết thúc ở overview, fov 35', s.mode === 'overview' && Math.abs(s.fov - 35) < 0.01, s.mode + ' fov ' + s.fov);
  await page.close();
  page = await open(browser, vp);
  await page.goto(BASE + '?test3d#khong-gian-3d');
  await page.waitForFunction(() => window.__g3d && window.__g3d.state().anim, null, { timeout: 45000 });
  await page.waitForTimeout(400);
  await page.click('.g3d-halls button[data-ring="1"]'); await settle(page);
  await page.focus('.g3d canvas'); await page.keyboard.press('Escape'); await settle(page);
  s = await st(page);
  ok(t + 'bấm gian trong lúc vào phòng rồi Escape: về overview (không kẹt enter)', s.mode === 'overview', s.mode);
  // Gian II → tìm 27 → Escape: về đúng Gian II
  await page.click('.g3d-halls button[data-ring="1"]'); await settle(page);
  await find(page, '27');
  await page.focus('.g3d canvas'); await page.keyboard.press('Escape'); await settle(page);
  s = await st(page);
  const pressed = await page.$$eval('.g3d-halls button[aria-pressed=true]', b => b.map(x => x.dataset.ring));
  ok(t + 'tìm từ Gian II rồi Escape: về Gian II', s.mode === 'hall' && pressed.join() === '1', s.mode + ' ' + pressed.join());
  // Hồ sơ mở trong khám phá: kéo / cuộn thì hồ sơ đi theo pháp khí đang đứng trước
  // (bảng hồ sơ nằm bên phải: kéo / cuộn ở phần cảnh còn trống bên trái)
  await page.evaluate(() => window.__g3d.api.explore(1, 10)); await settle(page); await walkSettle(page);
  await find(page, '62'); await walkSettle(page);
  const box = await page.$eval('.g3d canvas', c => { const r = c.getBoundingClientRect(); return { x: r.left + r.width * 0.35, y: r.top + r.height * 0.25 }; });
  await page.mouse.move(box.x, box.y); await page.mouse.down();
  for (let k = 1; k <= 18; k++) { await page.mouse.move(box.x - 15 * k, box.y); await page.waitForTimeout(16); }
  await page.mouse.up(); await walkSettle(page);
  s = await st(page);
  let card = (await page.textContent('.g3d-card .g3d-no')).trim();
  ok(t + 'kéo 270 px khi đang mở hồ sơ 062: hồ sơ theo tới 065', s.mode === 'detail' && s.sel === 65 && s.walk.n === 65 && card === 'Pháp khí số 065', s.mode + ' ' + s.sel + ' ' + (s.walk && s.walk.n) + ' ' + card);
  await page.mouse.move(box.x, box.y); await page.mouse.wheel(0, 100); await page.waitForTimeout(100); await walkSettle(page);
  s = await st(page); card = (await page.textContent('.g3d-card .g3d-no')).trim();
  ok(t + 'cuộn một nấc khi mở hồ sơ: hồ sơ theo tới 066', s.sel === 66 && s.walk.n === 66 && card === 'Pháp khí số 066', s.sel + ' ' + (s.walk && s.walk.n) + ' ' + card);
  await page.focus('.g3d canvas'); await page.keyboard.press('Escape'); await settle(page);
  s = await st(page);
  ok(t + 'đóng hồ sơ: về khám phá trước 066', s.mode === 'explore' && s.walk.n === 66, s.mode + ' ' + JSON.stringify(s.walk));
  // Thoát khám phá rồi chạm ngay giữa đường bay: góc nhìn vẫn về 35°
  await page.keyboard.press('Escape'); await page.waitForTimeout(500); await page.mouse.click(700, 500); await settle(page); await page.waitForTimeout(3000);
  s = await st(page);
  ok(t + 'chạm giữa đường bay ra khỏi khám phá: fov về 35', Math.abs(s.fov - 35) < 0.01 && !s.walk, 'fov ' + s.fov + ' ' + s.mode);
  // Thoát khám phá, 500 ms sau (đang bay) tìm 27, rồi Escape: gian trở về đúng 35°
  await page.click('.g3d-halls button[data-ring="1"]'); await settle(page);
  const hallCam = (await st(page)).cam;   // gian giữ hướng người xem đang nhìn, nên so với chính tư thế vừa đứng
  await page.evaluate(() => window.__g3d.api.explore(1, 10)); await settle(page); await walkSettle(page);
  await page.focus('.g3d canvas'); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  await find(page, '27'); await page.focus('.g3d canvas'); await page.keyboard.press('Escape'); await settle(page); await page.waitForTimeout(3000);
  s = await st(page);
  const dc = Math.hypot(s.cam[0] - hallCam[0], s.cam[1] - hallCam[1], s.cam[2] - hallCam[2]);
  ok(t + 'trở về sau khi bị ngắt giữa đường bay: fov 35 và đúng tư thế Gian II', s.mode === 'hall' && Math.abs(s.fov - 35) < 0.01 && dc < 0.05, s.mode + ' fov ' + s.fov + ' lệch ' + dc);
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.close();
}
async function exploreReduced(browser) {
  const page = await open3d(browser, VIEWPORTS[0], { reducedMotion: 'reduce' });
  await page.evaluate(() => window.__g3d.api.explore(1, 0)); await page.waitForTimeout(150);
  await page.focus('.g3d canvas'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(80);
  const s = await st(page);
  ok('explore[giảm chuyển động]: bước đi tức thì', s.walk && s.walk.s === s.walk.t && s.walk.n === 52 && !s.anim, JSON.stringify(s.walk));
  ok('explore[giảm chuyển động]: không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.close();
}

// Kịch bản đầu-cuối (Completion Criteria của kế hoạch): đi qua trang thật bằng nút, phím, bấm chuột lên cảnh
async function e2e(browser) {
  const t = 'e2e: ', page = await openUi(browser, VIEWPORTS[0]);
  let s = await st(page);
  ok(t + '1. vào phòng, kết thúc ở toàn cảnh', s.mode === 'overview' && !s.anim, s.mode);
  await page.click('.g3d-halls [data-ring="1"]'); await settle(page); s = await st(page);
  ok(t + '2. Chọn vòng Gian II, nhìn từ trên cao', s.mode === 'hall' && s.cam[1] > 5, s.mode + ' y=' + s.cam[1]);
  await page.click('[data-act="explore"]'); await settle(page); await walkSettle(page);
  const pr = await page.$eval('.g3d-prog', e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width * 0.5 / 50, y: r.top + r.height / 2 }; });
  await page.mouse.click(pr.x, pr.y); await walkSettle(page);
  await page.focus('.g3d canvas');
  for (let k = 0; k < 3; k++) { await page.keyboard.press('ArrowRight'); await walkSettle(page); }
  s = await st(page);
  ok(t + '3. Khám phá, đi 3 ô tới 054', s.mode === 'explore' && s.walk.k === 1 && s.walk.n === 54 && (await page.$eval('.g3d-pos', e => e.textContent)).startsWith('Gian II · 054'), JSON.stringify(s.walk));
  const at = await page.evaluate(() => { const [x, y] = window.__g3d.screenOf(54), c = document.querySelector('.g3d canvas').getBoundingClientRect(); return { x: c.left + (x + 1) / 2 * c.width, y: c.top + (1 - y) / 2 * c.height }; });
  await page.mouse.click(at.x, at.y); await settle(page); await walkSettle(page); await page.waitForTimeout(1500);
  s = await st(page); const cv = await coverCheck(page);
  ok(t + '4. bấm pháp khí 054: hồ sơ mở, không che vật', s.mode === 'detail' && s.sel === 54 && !cv.covered && cv.visible, s.mode + ' ' + s.sel + ' ' + JSON.stringify(cv));
  await page.click('[data-act="close"]'); await settle(page); await walkSettle(page); s = await st(page);
  ok(t + '5. Đóng hồ sơ: về khám phá trước 054', s.mode === 'explore' && s.walk.n === 54 && s.walk.s === s.walk.t, JSON.stringify(s.walk));
  await page.click('[data-act="exit"]'); await settle(page); s = await st(page);
  const pressed = await page.$$eval('.g3d-halls button[aria-pressed=true]', b => b.map(x => x.dataset.ring).join());
  ok(t + '6. Thoát khám phá: về Gian II', s.mode === 'hall' && pressed === '1', s.mode + ' ' + pressed);
  await page.click('[data-act="center"]'); await settle(page); s = await st(page);
  ok(t + '7. Trở về tâm: hồ sơ "Pháp khí số 0 · Shaku Hachi"', s.mode === 'detail' && s.sel === 0 && (await page.textContent('.g3d-card .g3d-no')) === 'Pháp khí số 0 · Shaku Hachi', s.mode + ' ' + s.sel);
  await page.click('[data-act="overview"]'); await settle(page); s = await st(page);
  ok(t + '8. Toàn cảnh', s.mode === 'overview' && s.sel === null && await page.$eval('.g3d-card', e => e.hidden), s.mode);
  await page.click('[data-act="sound"]'); await page.waitForFunction(() => window.__g3d.sound().state === 'running', null, { timeout: 5000 }).catch(() => {});
  const on = (await page.evaluate(() => window.__g3d.sound())).state;
  await page.click('[data-act="sound"]'); await page.waitForFunction(() => window.__g3d.sound().state === 'suspended', null, { timeout: 4000 }).catch(() => {});
  const off = (await page.evaluate(() => window.__g3d.sound())).state;
  ok(t + '9. bật rồi tắt âm thanh', on === 'running' && off === 'suspended', on + ' → ' + off);
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.close();
}

// Hiệu năng: chỉ vẽ khi có thay đổi; tỉ lệ điểm ảnh theo loại màn hình
const frames = page => page.evaluate(() => window.__g3d.renderer.info.render.frame);
async function idleFrames(page, t, what) {
  // Để mọi thứ lắng (nhịp gợn, màu, rãnh, khung nhìn): chờ 5 s thời gian cảnh (máy kiểm tra không GPU chạy cảnh chậm hơn đồng hồ thật)
  await page.evaluate(() => new Promise(r => { const t0 = window.__g3d.state().simT, f = () => window.__g3d.state().simT - t0 >= 5 ? r() : requestAnimationFrame(f); f(); }));
  const a = await frames(page); await page.waitForTimeout(3000); const b = await frames(page);
  ok(t + what + ': đứng yên 3 s không vẽ lần nào', b === a, (b - a) + ' lần vẽ');
}
async function perf(browser) {
  const t = 'perf: ', page = await open3d(browser, VIEWPORTS[0]);
  await page.evaluate(() => window.__g3d.api.overview()); await settle(page);
  const calls = await page.evaluate(() => { const g = window.__g3d; g.renderer.render(g.scene, g.camera); let mo = 0; g.scene.traverse(o => { if (o.userData.phapKhi) mo++; }); return g.renderer.info.render.calls - mo; });
  ok(t + 'toàn cảnh ≤ 20 lượt vẽ, chưa kể mô hình', calls <= 20, calls);
  await find(page, '27'); await idleFrames(page, t, 'hồ sơ 027');
  await page.evaluate(() => window.__g3d.api.explore(1, 4)); await settle(page); await walkSettle(page); await idleFrames(page, t, 'khám phá');
  await page.evaluate(() => window.__g3d.api.focus(0)); await settle(page); await idleFrames(page, t, 'hồ sơ số 0');
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.close();
  const dk = await open3d(browser, VIEWPORTS[0], { deviceScaleFactor: 2 });
  ok(t + 'máy tính (chuột, màn 2×): tỉ lệ điểm ảnh 2', (await dk.evaluate(() => window.__g3d.renderer.getPixelRatio())) === 2, await dk.evaluate(() => window.__g3d.renderer.getPixelRatio()));
  await dk.close();
  const ph = await open3d(browser, VIEWPORTS[2], { isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  const pr = await ph.evaluate(() => [matchMedia('(pointer: coarse)').matches, window.__g3d.renderer.getPixelRatio()]);
  ok(t + 'điện thoại (chạm, màn 3×): tỉ lệ điểm ảnh tối đa 1.5', pr[0] && pr[1] === 1.5, JSON.stringify(pr));
  await ph.close();
}
// Giảm chuyển động: mọi chuyển trạng thái xong trong một khung hình (sau đó máy quay không còn nhúc nhích)
// Màu phòng: mặc định cùng màu web, đổi được sang đỏ rượu và ngược lại; các trang khác không đổi
async function tint(browser) {
  const t = 'tint: ', page = await open3d(browser, VIEWPORTS[0]);
  const bg = () => page.evaluate(() => window.__g3d.bg()), head = () => page.evaluate(() => getComputedStyle(document.querySelector('.lq-head')).backgroundColor);
  const on = () => page.$$eval('.g3d-tint', b => b.map(x => x.getAttribute('aria-checked') === 'true' ? 'ruou' : 'vang').join());
  ok(t + 'mới vào: vàng trầm, đúng nền web', (await bg()) === '#0D0E0A' && (await on()) === 'vang', (await bg()) + ' ' + (await on()));
  await page.click('.g3d-tint'); await settle(page); await page.waitForTimeout(1500);
  ok(t + 'bật công tắc đỏ rượu: nền phòng đổi theo', (await bg()) === '#120A09' && (await on()) === 'ruou', (await bg()) + ' ' + (await on()) + ' ' + (await head()));
  const lum = await page.evaluate(() => { const { THREE, rodLum } = window.__g3d, c = new THREE.Color('#E6D5B9'); return rodLum() <= 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b + 1e-6; });
  ok(t + 'đỏ rượu: trụ sáng nhất không vượt ngà', lum, '');
  await page.evaluate(() => { location.hash = '#ke'; }); await page.waitForTimeout(2500);
  ok(t + 'sang trang Kệ: đầu trang về màu web', (await head()) === 'rgb(13, 14, 10)', await head());
  await page.evaluate(() => { location.hash = '#khong-gian-3d'; }); await page.waitForTimeout(1500);
  ok(t + 'quay lại phòng: vẫn đỏ rượu', (await bg()) === '#120A09', await bg());
  await page.click('.g3d-tint'); await settle(page);
  ok(t + 'tắt công tắc: về màu ban đầu', (await bg()) === '#0D0E0A' && (await on()) === 'vang', (await bg()) + ' ' + (await on()));
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.close();
  const p2 = await open3d(browser, VIEWPORTS[0], { reducedMotion: 'reduce' });
  await p2.click('.g3d-tint');
  ok(t + 'giảm chuyển động: đổi màu ngay', (await p2.evaluate(() => window.__g3d.bg())) === '#120A09', '');
  await p2.close();
}
// Phòng tự lắng: chữ và nút mờ đi khi không thao tác, hiện lại khi cần
async function calm(browser) {
  const t = 'calm: ', page = await open3d(browser, { name: 'nho', width: 1100, height: 700 });
  const is = v => page.waitForFunction(v => document.documentElement.classList.contains('calm') === v, v, { timeout: 15000 }).then(() => true, () => false);
  const op = s => page.evaluate(s => +getComputedStyle(document.querySelector(s)).opacity, s);
  for (const [w, h] of [[1440, 900], [1100, 700], [820, 1180], [390, 664]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(600);
    const f = await page.evaluate(() => { scrollTo(0, 9999); const r = document.querySelector('.g3d').getBoundingClientRect(); return [document.documentElement.scrollHeight - innerHeight, scrollY, Math.round(r.bottom - innerHeight), document.querySelector('.lq-foot').offsetHeight + document.querySelector('.lq-head').offsetHeight + Math.round(r.top)].join(); });
    ok(t + `${w}×${h}: phòng chiếm trọn màn hình, không đầu trang, không chân trang`, f === '0,0,0,0', f);
  }
  await page.setViewportSize({ width: 1100, height: 700 });
  ok(t + 'vào phòng, chuột nằm sẵn ở góc trên: vẫn tự mờ', await is(true), '');
  await page.mouse.move(400, 600);
  ok(t + 'vào phòng vài giây thì tự mờ', await is(true), ''); await page.waitForTimeout(2600);
  const o = [await op('.g3d-tools'), await op('.g3d-exit'), await op('.g3d-head h1')];
  ok(t + 'nút và lối ra còn bóng mờ, tiêu đề ẩn', o[0] < .3 && o[0] > .1 && o[1] < .4 && o[1] > .1 && o[2] < .05, o.join());
  await page.mouse.move(420, 610); await page.waitForTimeout(500);
  ok(t + 'chuột ở giữa phòng: vẫn lắng', await is(true), '');
  const b = await page.$eval('.g3d-tools', e => { const r = e.getBoundingClientRect(); return [r.left + 30, r.top + 20]; });
  await page.mouse.move(b[0], b[1]); ok(t + 'chuột tới gần nút: hiện lại', await is(false), '');
  await page.waitForTimeout(3000); ok(t + 'chuột vừa ở nút: chưa mờ', !(await page.evaluate(() => document.documentElement.classList.contains('calm'))), '');
  ok(t + 'chuột đứng yên lâu ở nút: mờ lại', await is(true), '');
  await page.keyboard.press('Tab'); ok(t + 'dùng bàn phím: hiện lại', await is(false), '');
  await page.evaluate(() => document.activeElement.blur()); await is(true);
  await page.evaluate(() => { location.hash = '#ke'; }); await page.waitForTimeout(800);
  await page.evaluate(() => { location.hash = '#khong-gian-3d'; }); await page.waitForTimeout(1500);
  await page.click('.g3d-exit'); await page.waitForTimeout(1200);
  ok(t + 'Rời phòng: về đúng trang đứng trước đó', (await page.evaluate(() => location.hash)) === '#ke' && await page.isVisible('#v-ke'), await page.evaluate(() => location.hash));
  ok(t + 'sang trang khác: chân trang trở lại', await page.isVisible('.lq-foot'), '');
  ok(t + 'sang trang khác: đầu trang sáng bình thường', (await op('.lq-nav')) === 1, await op('.lq-nav'));
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.close();
}
// Bấm vào pháp khí ở mọi phía, kể cả khi phòng đang tự xoay: máy quay trôi tới, không xoáy.
// Đo hướng nhìn (máy quay so với điểm nhìn): đổi hướng ít, chậm, không quay quá đích rồi vòng lại
async function speed(browser) {
  const t = 'speed: ', page = await open3d(browser, { name: 'nho', width: 700, height: 460 });
  const run = n => page.evaluate(n => new Promise(r => {
    const h = s => Math.atan2(s.cam[0] - s.target[0], s.cam[2] - s.target[2]) * 180 / Math.PI, xs = [], t0 = performance.now(); window.__g3d.api.focus(n);
    const f = now => { const s = window.__g3d.state(); xs.push([now, h(s)]);
      if (s.anim || xs.length < 3) return requestAnimationFrame(f);
      let pk = 0, path = 0, net = 0; for (let i = 1; i < xs.length; i++) { const d = ((xs[i][1] - xs[i - 1][1] + 540) % 360 + 360) % 360 - 180; path += Math.abs(d); net += d; pk = Math.max(pk, Math.abs(d) / Math.max(8, xs[i][0] - xs[i - 1][0]) * 1000); }
      r({ n, s: +((performance.now() - t0) / 1000).toFixed(1), pk: Math.round(pk), path: Math.round(path), net: Math.round(Math.abs(net)) }); };
    requestAnimationFrame(f);
  }), n);
  const good = o => o.s >= 2.2 && o.pk <= 35 && o.path <= 52 && o.path - o.net <= 4;
  for (const n of [27, 28, 1, 14, 75, 120, 140, 151, 152, 154, 156, 0]) { const o = await run(n); ok(t + `số ${n}: trôi êm, xoay ≤ 52°, ≤ 35°/s, không đảo chiều`, good(o), JSON.stringify(o)); if (process.env.V) console.log(JSON.stringify(o)); }
  await page.evaluate(() => window.__g3d.api.overview()); await settle(page);
  // Chờ phòng tự xoay rồi bấm
  await page.waitForFunction(() => window.__g3d.controls.autoRotateSpeed > 0.15, null, { timeout: 45000 });
  const o = await run(33); ok(t + 'đang tự xoay mà bấm: đà xoay tắt dần, không xoáy ngược', good(o), JSON.stringify(o)); if (process.env.V) console.log(JSON.stringify(o));
  await page.close();
}
async function motion(browser) {
  const t = 'motion[giảm chuyển động]: ', page = await open3d(browser, VIEWPORTS[0], { reducedMotion: 'reduce' });
  const raf2 = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const steps = [
    ['Gian II', () => document.querySelector('.g3d-halls [data-ring="1"]').click()],
    ['Khám phá', () => document.querySelector('[data-act="explore"]').click()],
    ['đi một ô', () => window.__g3d.api.explore(1, 9)],
    ['Trở về tâm', () => document.querySelector('[data-act="center"]').click()],
    ['Đóng hồ sơ', () => document.querySelector('[data-act="close"]').click()],
    ['Thoát khám phá', () => document.querySelector('[data-act="exit"]').click()],
    ['Toàn cảnh', () => document.querySelector('[data-act="overview"]').click()]
  ];
  for (const [name, fn] of steps) {
    await page.evaluate(fn); await raf2();
    const a = await st(page); await page.waitForTimeout(600); const b = await st(page);
    const still = JSON.stringify([a.cam, a.target, a.fov, a.mode]) === JSON.stringify([b.cam, b.target, b.fov, b.mode]);
    ok(t + name + ': xong ngay trong một khung hình', !a.anim && still && (!a.walk || a.walk.s === a.walk.t), JSON.stringify({ a: [a.mode, a.cam, a.fov], b: [b.mode, b.cam, b.fov] }));
  }
  ok(t + 'không lỗi console', !page.errs.length, page.errs.join(' | '));
  await page.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    if (want('site')) await site(browser);
    if (want('xoay')) await xoay(browser);
    if (want('nhieu')) await nhieu(browser);
    if (want('layout')) await layoutCheck(browser);
    if (want('legacy')) for (const vp of VIEWPORTS) await legacy(browser, vp);
    if (want('light')) for (const vp of [VIEWPORTS[0], VIEWPORTS[2]]) await light(browser, vp);
    if (want('wall')) await wall(browser);
    if (want('record')) { for (const vp of VIEWPORTS) await record(browser, vp); await recordData(browser); }
    if (want('e2e')) await e2e(browser);
    if (want('perf')) await perf(browser);
    if (want('motion')) await motion(browser);
    if (want('tint')) await tint(browser);
    if (want('calm')) await calm(browser);
    if (want('speed')) await speed(browser);
    if (want('ui')) { for (const vp of [...VIEWPORTS, { name: 'laptop', width: 1280, height: 720 }]) await ui(browser, vp); await uiSound(browser); }
    if (want('ui') || want('edge')) await uiEdge(browser);
    if (want('explore')) { for (const vp of [VIEWPORTS[0], VIEWPORTS[2]]) await explore(browser, vp); await exploreTouch(browser); await exploreReduced(browser); }
    if (want('steps')) await Promise.all([VIEWPORTS[0], VIEWPORTS[2]].map(vp => steps(browser, vp)));
    if (want('lifecycle')) await lifecycle(browser);
  } catch (e) { failed++; console.log('FAIL lỗi chạy kiểm tra: ' + (e && e.stack || e)); }
  await browser.close();
  if (failed) { console.log(failed + ' FAIL'); process.exit(1); }
  console.log('ALL PASS');
})();
