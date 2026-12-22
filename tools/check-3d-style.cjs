/* Khoá kiểu hiển thị của phòng 3D · La Quán Tiêu
   ------------------------------------------------------------
   Ghi lại kiểu tính toán (getComputedStyle) của MỌI phần tử trong #v-3d, ở 3 khổ màn hình và 3 trạng thái
   (toàn cảnh · đã chọn pháp khí 027 · khám phá gian I), rồi so với mốc. Bất kỳ thuộc tính nào lệch đều bị báo,
   kể cả khi mắt thường chưa thấy: đổi biến màu chung, đổi phông, đổi quy tắc dùng chung như .eyebrow, h1, input.
     python3 -m http.server 8774 --bind 127.0.0.1
     node tools/check-3d-style.cjs 8774 save   shots/3d-style.json     # ghi mốc (trên mã đã duyệt)
     node tools/check-3d-style.cjs 8774 check  shots/3d-style.json     # so với mốc; lệch thì thoát mã 1
   Riêng chiều cao khung 3D (.g3d và canvas) được phép đổi theo chiều cao đầu trang (--mh): thay đổi số 4 đã duyệt
   ngày 22/12/2026. Thêm --strict để so cả chiều cao. */
const { chromium } = require('playwright');
const fs = require('fs');

const [port = '8774', mode = 'check', file = 'shots/3d-style.json'] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const STRICT = process.argv.includes('--strict');
const BASE = `http://127.0.0.1:${port}/`;
const VIEWPORTS = [{ name: 'desktop', width: 1440, height: 900 }, { name: 'tablet', width: 820, height: 1180 }, { name: 'phone', width: 390, height: 844 }];
// Thuộc tính phụ thuộc chiều cao khung (được phép đổi theo --mh), và thuộc tính không ổn định giữa các lần chạy
const HEIGHT_PROPS = new Set(['height', 'block-size', 'inset-block-end', 'bottom', 'perspective-origin', 'transform-origin', 'min-block-size', 'max-block-size']);
const HEIGHT_EL = /^(div\.g3d|canvas)$/;

async function snap(page) {
  return page.evaluate(() => {
    const out = {};
    const root = document.querySelector('#v-3d');
    const els = [root, ...root.querySelectorAll('*')];
    const path = e => { const p = []; for (let x = e; x && x !== root.parentElement; x = x.parentElement) { const i = x.parentElement ? [...x.parentElement.children].indexOf(x) : 0; p.unshift(x.tagName.toLowerCase() + (x.classList.length ? '.' + [...x.classList].filter(c => !/^(in|sel)$/.test(c)).join('.') : '') + ':' + i); } return p.join('>'); };
    for (const e of els) {
      if (e.closest('svg') && e.tagName.toLowerCase() !== 'svg') continue;
      const cs = getComputedStyle(e), o = {};
      for (let i = 0; i < cs.length; i++) { const k = cs[i]; o[k] = cs.getPropertyValue(k); }
      out[path(e)] = o;
    }
    return out;
  });
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const result = {};
  for (const vp of VIEWPORTS) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, reducedMotion: 'reduce' });
    await ctx.route(/docs\.google\.com/, r => r.abort());
    const page = await ctx.newPage();
    await page.goto(BASE + '?test3d#khong-gian-3d');
    await page.waitForFunction(() => window.__g3d && !window.__g3d.state().anim, null, { timeout: 30000 });
    await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(500);
    result[vp.name + '/overview'] = await snap(page);
    await page.fill('.g3d-find input', '27'); await page.press('.g3d-find input', 'Enter');
    await page.waitForFunction(() => !window.__g3d.state().anim, null, { timeout: 20000 }); await page.waitForTimeout(600);
    result[vp.name + '/selected'] = await snap(page);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await page.evaluate(() => window.__g3d.api.explore(1, 10));
    await page.waitForFunction(() => !window.__g3d.state().anim, null, { timeout: 20000 }); await page.waitForTimeout(600);
    result[vp.name + '/explore'] = await snap(page);
    await ctx.close();
  }
  await browser.close();
  if (mode === 'save') {
    fs.mkdirSync(require('path').dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(result));
    const n = Object.values(result).reduce((a, s) => a + Object.keys(s).length, 0);
    console.log(`Đã ghi mốc: ${n} phần tử × trạng thái → ${file}`);
    return;
  }
  const base = JSON.parse(fs.readFileSync(file, 'utf8'));
  let diffs = 0, allowed = 0;
  for (const st of Object.keys(base)) {
    const a = base[st], b = result[st] || {};
    for (const el of Object.keys(a)) {
      if (!b[el]) { diffs++; if (diffs <= 40) console.log(`FAIL ${st} thiếu phần tử ${el}`); continue; }
      for (const k of Object.keys(a[el])) {
        if (a[el][k] === b[el][k]) continue;
        const leaf = el.split('>').pop().replace(/:\d+$/, '');
        if (!STRICT && HEIGHT_PROPS.has(k) && HEIGHT_EL.test(leaf)) { allowed++; continue; }
        diffs++; if (diffs <= 40) console.log(`FAIL ${st} ${el} { ${k}: ${a[el][k]} → ${b[el][k]} }`);
      }
    }
    for (const el of Object.keys(b)) if (!a[el]) { diffs++; if (diffs <= 40) console.log(`FAIL ${st} thêm phần tử ${el}`); }
  }
  console.log(`\n${Object.keys(base).length} trạng thái · ${diffs} khác biệt · ${allowed} khác biệt chiều cao khung được phép`);
  console.log(diffs ? 'CÓ LỖI' : 'ALL PASS');
  process.exit(diffs ? 1 : 0);
})();
