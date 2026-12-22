/* So sánh ảnh chụp trước / sau từng điểm ảnh · La Quán Tiêu
   ------------------------------------------------------------
   Dùng cho cổng bảo vệ phòng 3D: ảnh phòng 3D trước và sau mỗi giai đoạn phải gần như trùng khít.
     node tools/compare-shots.cjs shots/site/before shots/site/after            # chỉ ảnh phòng 3D (*-3d.png)
     node tools/compare-shots.cjs shots/site/before shots/site/after --all      # mọi ảnh (chỉ để tham khảo)
     node tools/compare-shots.cjs A B --max 0.05 --tol 16
     node tools/compare-shots.cjs A B --top 130     # bỏ qua 130 px trên cùng (dải đầu trang chung) khi so
   Một điểm ảnh tính là khác khi một kênh màu lệch quá --tol (mặc định 16/255, bỏ qua nhiễu khử răng cưa
   của trình dựng phần mềm). Ảnh đạt khi tỉ lệ điểm khác không quá --max phần trăm (mặc định 0.01%):
   hai lần chụp trên cùng mã cho kết quả trùng khít 0%, nên mọi thay đổi nhìn thấy được đều bị bắt.
   Ảnh khác biệt (điểm khác tô đỏ trên nền mờ) lưu vào <B>/diff/. Chỉ cần Playwright, không cần thư viện ảnh.
   Có ảnh 3D không đạt thì thoát mã 1. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');

const [A, B] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? +process.argv[i + 1] : d; };
const ALL = process.argv.includes('--all'), MAX = arg('--max', 0.01), TOL = arg('--tol', 16), TOP = arg('--top', 0);
if (!A || !B) { console.error('Cách dùng: node tools/compare-shots.cjs <thư mục trước> <thư mục sau> [--all] [--max %] [--tol 0-255]'); process.exit(2); }

(async () => {
  const files = fs.readdirSync(A).filter(f => f.endsWith('.png') && (ALL || /-3d\.png$/.test(f))).sort();
  if (!files.length) { console.error('Không có ảnh để so trong ' + A); process.exit(2); }
  fs.mkdirSync(path.join(B, 'diff'), { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  let bad = 0;
  for (const f of files) {
    const pb = path.join(B, f);
    if (!fs.existsSync(pb)) { console.log('FAIL ' + f + ': thiếu ảnh sau'); bad++; continue; }
    const a = fs.readFileSync(path.join(A, f)).toString('base64'), b = fs.readFileSync(pb).toString('base64');
    const r = await page.evaluate(async ([a, b, tol, top]) => {
      const load = s => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = 'data:image/png;base64,' + s; });
      const [ia, ib] = await Promise.all([load(a), load(b)]);
      if (ia.width !== ib.width || ia.height !== ib.height) return { size: `${ia.width}×${ia.height} → ${ib.width}×${ib.height}` };
      const w = ia.width, h = ia.height, c = new OffscreenCanvas(w, h), x = c.getContext('2d');
      x.drawImage(ia, 0, 0); const da = x.getImageData(0, 0, w, h).data;
      x.clearRect(0, 0, w, h); x.drawImage(ib, 0, 0); const db = x.getImageData(0, 0, w, h).data;
      const out = x.createImageData(w, h); let n = 0; const from = Math.min(h, top) * w * 4;
      for (let i = 0; i < da.length; i += 4) {
        if (i < from) { out.data[i] = out.data[i + 1] = out.data[i + 2] = 255; out.data[i + 3] = 255; continue; }
        const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]));
        const g = (da[i] + da[i + 1] + da[i + 2]) / 3 * .35 + 160;
        if (d > tol) { n++; out.data[i] = 230; out.data[i + 1] = 30; out.data[i + 2] = 30; } else { out.data[i] = out.data[i + 1] = out.data[i + 2] = g; }
        out.data[i + 3] = 255;
      }
      x.putImageData(out, 0, 0);
      const blob = await c.convertToBlob({ type: 'image/png' });
      const buf = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      return { pct: n / (w * Math.max(1, h - Math.min(h, top))) * 100, png: btoa(s) };
    }, [a, b, TOL, TOP]);
    const is3d = /-3d\.png$/.test(f);
    if (r.size) { console.log((is3d ? 'FAIL ' : 'DIFF ') + f + ': đổi kích thước ' + r.size); if (is3d) bad++; continue; }
    fs.writeFileSync(path.join(B, 'diff', f), Buffer.from(r.png, 'base64'));
    const pass = r.pct <= MAX;
    console.log((pass ? 'PASS ' : is3d ? 'FAIL ' : 'DIFF ') + f + ': ' + r.pct.toFixed(3) + '% điểm ảnh khác');
    if (!pass && is3d) bad++;
  }
  await browser.close();
  console.log(bad ? `\n${bad} ảnh phòng 3D khác mốc` : '\nPhòng 3D trùng mốc');
  process.exit(bad ? 1 : 0);
})();
