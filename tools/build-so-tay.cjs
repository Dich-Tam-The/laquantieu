// Tạo sổ tay in khổ A6 (105 × 148 mm) từ bản lưu data/snapshot.js: mỗi pháp khí một mã QR, cây có kệ được in trọn bài.
// Cần ba thư viện, không lưu trong kho mã:   npm i --no-save qrcode pdf-lib playwright
// Chạy:   node tools/build-so-tay.cjs
//
// Kết quả:
//   so-tay/so-tay-la-quan-tieu.pdf      đúng khổ A6, để xem và chia sẻ
//   so-tay/so-tay-la-quan-tieu-in.pdf   thêm 3 mm tràn lề mỗi cạnh (111 × 154 mm), để gửi nhà in
//
// Mã QR dùng đường dẫn chính thức …/c/<mã web> (cột I), giống mã QR đi kèm từng cây (docs/04-huong-dan-sheet.md).

const fs = require('fs'), path = require('path');
const QR = require('qrcode');
const { PDFDocument } = require('pdf-lib');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const SITE = 'https://dich-tam-the.github.io/laquantieu/';
const OUT = path.join(ROOT, 'so-tay');
const BLEED = 3;        // mm tràn lề mỗi cạnh
const PER = 4;          // số pháp khí mỗi trang ở phần danh sách
const INDEX_PER = 44;   // số dòng mỗi trang tra tên

/* ---------- Dữ liệu: giữ giống các hàm cùng tên trong tools/build-pages.mjs ---------- */
function clean(s) {
  s = String(s || '').trim().replace(/^\.\s*/, '');
  const o = (s.match(/\(/g) || []).length, c = (s.match(/\)/g) || []).length;
  if (s.startsWith('(') && s.endsWith(')') && o === 1 && c === 1) s = s.slice(1, -1);
  else { if (o > c && s.startsWith('(')) s = s.slice(1); if (c > o && s.endsWith(')')) s = s.slice(0, -1); }
  return s.trim();
}
const NGUOI_DANG=/^[\s(.]*(?:(?:cô|chú|anh|chị|em|bác|ông|bà|gia đình|đạo hữu|phật tử)\s.{1,60}\s(?:cúng dường|cúng dàng|dâng|tặng|dâng tặng|dâng tiêu|tặng tiêu)|người (?:dâng|tặng)(?:[\s:–-].*)?)[\s).]*$/iu;
const boNguoiDang=s=>String(s??'').normalize('NFC').split('\n').filter(l=>!NGUOI_DANG.test(l)).join('\n');
const hoaTen=s=>{s=String(s||'').normalize('NFC');const caps=s===s.toUpperCase();
  return s.replace(/[\p{L}\p{M}\p{N}'’]+/gu,w=>!caps&&/^[IVX]{2,}$/.test(w)?w:w.toLowerCase().replace(/\p{L}/u,c=>c.toUpperCase()))};
const hoaCau=s=>String(s||'').normalize('NFC').replace(/^([^\p{L}\p{N}\n]*)(\p{L})(?!ttps?:)/gmu,(m,a,c)=>a+c.toUpperCase());

const found = fs.readFileSync(path.join(ROOT, 'data/snapshot.js'), 'utf8').match(/^window\.TIEU_SNAPSHOT=(.*);$/m);
if (!found) throw new Error('Không đọc được data/snapshot.js');
const items = JSON.parse(found[1]).map(r => {
  const full = hoaTen(clean(r[1]));
  return {
    n: /^\d+$/.test(String(r[12]).trim()) ? +r[12] : NaN, ma: String(r[13] || '').trim(),
    shaku: /shaku\s*hachi/i.test(full), name: full.replace(/\s*\([^)]*shaku\s*hachi\s*\)/i, '').trim(),
    the: hoaTen(clean(r[2])), ke: hoaCau(String(r[3] || '').replace(/\r/g, '').trim()),
    giai: hoaCau(clean(boNguoiDang(r[4]))), ung: hoaCau(clean(boNguoiDang(r[5]))), video: /^https?:/.test(String(r[8] || '').trim())
  };
}).sort((a, b) => a.n - b.n);
if (items.some(d => isNaN(d.n) || !/^\d+$/.test(d.ma)) || new Set(items.map(d => d.n)).size !== items.length || new Set(items.map(d => +d.ma)).size !== items.length)
  throw new Error('Số hiệu hoặc mã web bị trống hay trùng, không tạo sổ.');

// Bài "Hơi Thở Tiêu Trúc Thanh Bình" lấy thẳng từ trang chủ để không có hai bản
const verseHTML = (fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').match(/id="intro-verse">([\s\S]*?)<\/div>/) || [])[1];
if (!verseHTML) throw new Error('Không tìm thấy lời giới thiệu trong index.html');
const intro = [...verseHTML.matchAll(/<p>([\s\S]*?)<\/p>/g)].map(m => [...m[1].matchAll(/class="ln"[^>]*>([^<]*)</g)].map(x => x[1]));

/* ---------- Mảnh dựng trang ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NO = d => d.n === 0 ? '0' : String(d.n).padStart(3, '0');
function qr(url, cls = '') {
  const { modules: m } = QR.create(url, { errorCorrectionLevel: 'M' });
  let p = '';
  for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.get(y, x)) {
    let w = 1; while (x + w < m.size && m.get(y, x + w)) w++;
    p += `M${x} ${y}h${w}v1h-${w}z`; x += w;
  }
  return `<svg class="qr ${cls}" viewBox="0 0 ${m.size} ${m.size}" shape-rendering="crispEdges"><path d="${p}"/></svg>`;
}
const qrOf = (d, c) => qr(SITE + 'c/' + d.ma, c);
const mark = c => `<svg class="${c}" viewBox="0 0 32 32" fill="none"><path d="M19.6 1.45A15 15 0 1 1 12.4 1.45" stroke="currentColor" stroke-width=".5" stroke-linecap="round" opacity=".5"/><rect x="15.4" y="6.2" width="1.2" height="21.8" rx=".6" fill="currentColor"/><circle cx="16" cy="3.1" r="1.3" fill="#C7A447"/></svg>`;

const ke = items.filter(d => d.ke), rest = items.filter(d => !d.ke);
const pages = [];   // { cls, body, folio }
const add = (cls, body, folio = false) => pages.push({ cls, body, folio });

const KE_START = 8;                                   // trang chẵn: số hiệu bên trái, bài kệ bên phải
ke.forEach((d, i) => { d.page = KE_START + 2 * i; });
const LIST_START = KE_START + 2 * ke.length + 1;       // sau một trang mở phần
rest.forEach((d, i) => { d.page = LIST_START + Math.floor(i / PER); });

add('dark cover', `${mark('mark')}<h1>La Quán Tiêu</h1><p>Sổ tay pháp khí</p>`);
add('dark', '');
add('title', `<h1>La Quán Tiêu</h1><p class="sub">Bộ sưu tập pháp khí<br>của TS.&nbsp;Trịnh&nbsp;Thắng</p><p class="motto">Không gian càng tĩnh,<br>Pháp khí càng có tiếng nói</p>`);
add('use', `<h2>Cách dùng sổ</h2>
<p>Mỗi pháp khí có một số hiệu và một mã QR. Mở máy ảnh điện thoại, đưa vào mã, rồi chạm đường dẫn hiện ra để mở hồ sơ của cây tiêu ấy.</p>
<p>Phần đầu là những cây có kệ, in trọn bài. Phần sau là các cây còn lại, xếp theo số hiệu. Cuối sổ có bảng tra theo tên và vài trang để ghi chép.</p>
<p>Hồ sơ trên mạng được bổ sung dần. Mã trong sổ vẫn dẫn tới bản mới nhất.</p>`, true);
add('intro', `<h2>Hơi Thở Tiêu Trúc Thanh Bình</h2><p class="by">Lời giới thiệu của Thầy</p>${intro.map(k => `<p class="kho">${k.map(esc).join('<br>')}</p>`).join('')}`, true);
add('dark open', '<h2>Những cây có kệ</h2>');
add('toc', `<ol>${ke.map(d => `<li><b>${NO(d)}</b><span>${esc(d.name)}</span><i>${d.page}</i></li>`).join('')}</ol>`, true);

for (const d of ke) {
  add('dark plate', `<p class="so">${NO(d)}</p><div class="ten"><h2>${esc(d.name)}</h2>${d.shaku ? '<p class="loai">Shaku Hachi</p>' : ''}${d.the ? `<p class="the">${esc(d.the)}</p>` : ''}</div>
<div class="scan">${qrOf(d)}<p>${d.video ? 'Quét để mở hồ sơ và xem Thầy đọc kệ' : 'Quét để mở hồ sơ'}</p></div>`);
  const khos = d.ke.split(/\n\s*\n/).map(k => k.split('\n').map(l => l.trim()).filter(Boolean));
  const rows = khos.flat().length + (khos.length - 1) * .8;
  const size = rows <= 10 ? 12 : rows <= 16 ? 10.5 : rows <= 22 ? 9.5 : 8.6;
  const lead = Math.min(size * .3528 * 1.62, 118 / rows);
  add('ke', `<div class="bai" style="font-size:${size}pt;line-height:${lead.toFixed(2)}mm">${khos.map(k => `<p>${k.map(esc).join('<br>')}</p>`).join('')}</div>`, true);
}

add('dark open', '<h2>Các cây tiêu</h2>');
for (let i = 0; i < rest.length; i += PER)
  add('list', rest.slice(i, i + PER).map(d => { const t = d.ung || d.giai; return `<article>${qrOf(d)}<div><p class="no">${NO(d)}</p><h3>${esc(d.name)}</h3>${d.shaku ? '<p class="loai">Shaku Hachi</p>' : ''}${d.the ? `<p class="the">${esc(d.the)}</p>` : ''}${t ? `<p class="ung${t.length > 130 ? ' dai' : ''}">${esc(t.replace(/\s*\n\s*/g, '. ').replace(/\.\. /g, '. '))}</p>` : ''}</div></article>`; }).join(''), true);

const byName = [...items].sort((a, b) => a.name.localeCompare(b.name, 'vi') || a.n - b.n);
for (let i = 0; i < byName.length; i += INDEX_PER)
  add('idx', `<h2>${i ? '' : 'Tra theo tên'}</h2><ol>${byName.slice(i, i + INDEX_PER).map(d => `<li><span>${esc(d.name)}</span><i>${d.page}</i></li>`).join('')}</ol>`, true);

// Trang ghi chép: ít nhất 4, thêm cho tròn bội số 4 cùng hai trang bìa sau
do add('note', '<h2>Ghi chép</h2>' + '<hr>'.repeat(15), true); while (pages.filter(p => p.cls === 'note').length < 4 || (pages.length + 2) % 4);
add('dark', '');
add('dark back', `<div class="scan">${qr(SITE)}<p>Vào phòng trưng bày La&nbsp;Quán&nbsp;Tiêu</p></div>`);
items.forEach(d => { if (!pages[d.page - 1].body.includes(`>${NO(d)}<`)) throw new Error('Sai số trang của pháp khí ' + d.n); });

const html = `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>La Quán Tiêu · Sổ tay pháp khí</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500&family=Noto+Serif+Display:wght@300;400&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;1,6..72,400&display=block">
<style>
@page{size:${105 + 2 * BLEED}mm ${148 + 2 * BLEED}mm;margin:0}
*{margin:0;padding:0;box-sizing:border-box}
html{-webkit-print-color-adjust:exact;font-variant-numeric:lining-nums}
body{font:400 8.2pt/1.6 "Be Vietnam Pro";color:#1A1B15}
/* Trang trong để nguyên màu giấy; chỉ trang tối mới phủ mực */
.pg{position:relative;width:${105 + 2 * BLEED}mm;height:${148 + 2 * BLEED}mm;padding:${BLEED}mm;overflow:hidden;break-after:page}
.pg:last-child{break-after:auto}
.in{position:relative;width:105mm;height:148mm;padding:12mm 11mm 14mm 15mm}
.pg:nth-child(even) .in{padding:12mm 15mm 14mm 11mm}   /* lề phía gáy rộng hơn */
h1,h2,h3{font-weight:400}
ol{list-style:none}
.folio{position:absolute;bottom:6.5mm;right:11mm;font-size:7pt;line-height:1;color:#5E5C4F}
.pg:nth-child(even) .folio{right:auto;left:11mm}
.dark{background:#0D0E0A;color:#DCD7CA}
.qr{display:block;fill:#0D0E0A}
.loai{font-size:7.2pt;color:#6B5733}
.the{font:italic 400 10pt/1.35 Newsreader}

.cover .in,.back .in{padding:0!important}
.cover .mark{position:absolute;left:18.5mm;top:20mm;width:68mm;height:68mm}
.cover h1{position:absolute;left:0;right:0;top:101mm;text-align:center;font:300 27pt/1.1 "Noto Serif Display"}
.cover p{position:absolute;left:0;right:0;top:116mm;text-align:center;font-size:9pt;color:#ABA897}

.title .in{display:flex;flex-direction:column}
.title h1{font:300 25pt/1.1 "Noto Serif Display";margin-top:30mm}
.title .sub{margin-top:5mm;font-size:9pt}
.title .motto{margin-top:auto;font:italic 400 11.5pt/1.5 Newsreader}
.use h2,.intro h2{text-wrap:balance;font:400 16pt/1.2 "Noto Serif Display"}
.use p:not(.folio){margin-top:4mm;font-size:9pt;line-height:1.65}
.intro .by{margin:1.5mm 0 5mm;font-size:7.6pt;color:#5E5C4F}
.intro .kho{font:400 10pt/5.1mm Newsreader;margin-bottom:3.2mm}

.open{background:#0D2123}
.open .in{display:flex;align-items:flex-end}
.open h2{font:300 25pt/1.15 "Noto Serif Display"}
.toc .in{display:flex;align-items:center}
.toc ol{width:100%}
.toc li,.idx li{display:flex;align-items:baseline}
.toc li{padding:1.35mm 0;font:400 11pt/1.3 Newsreader}
.toc b{width:11mm;font:400 8pt/1 "Be Vietnam Pro";color:#6B5733}
.toc i,.idx i{margin-left:auto;font:400 7.6pt/1 "Be Vietnam Pro"}

.plate{background:#0D2123}
.plate .in{display:flex;flex-direction:column}
.plate .so{font:300 58pt/1 "Noto Serif Display";color:#C7A447;margin-left:-.6mm}
.plate .ten{margin-top:9mm}
.plate h2{font:400 21pt/1.2 Newsreader;text-wrap:balance}
.plate .loai{color:#ABA897;font-size:8.5pt;margin-top:1.5mm}
.plate .the{color:#DCD7CA;font-size:12pt;margin-top:3mm;text-wrap:balance}
.plate .scan{margin-top:auto;display:flex;align-items:flex-end;gap:5mm}
.scan .qr{flex:none;width:33mm;height:33mm;padding:3.4mm;background:#DCD7CA}
.scan p{font-size:7.8pt;line-height:1.5;color:#ABA897}
.ke .in{display:flex;align-items:center;padding-top:10mm!important}
.bai{font-family:Newsreader}
.bai p+p{margin-top:.8em}

.list .in{padding-top:11mm!important;padding-bottom:9mm!important}
.list article{height:32mm;display:flex;align-items:flex-start;gap:5.5mm;overflow:hidden}
.list .qr{flex:none;width:21mm;height:21mm;margin-top:.6mm}
.list article>div{min-width:0;flex:1}
.no{font-size:7.4pt;line-height:1.2;font-weight:500;color:#6B5733}
.list h3{font:400 12.5pt/1.2 Newsreader;margin-top:.5mm}
.list .the{font-size:9.2pt;line-height:1.2;margin-top:.5mm}
.ung{font-size:7pt;line-height:1.45;margin-top:.8mm}
.ung.dai{font-size:6.5pt;line-height:1.35}

.idx h2{height:9mm;font:400 16pt/1.1 "Noto Serif Display"}
.idx ol{columns:2;column-gap:4mm;column-fill:auto;height:112mm}
.idx li{break-inside:avoid;height:5.09mm;font:400 7.7pt/5.09mm Newsreader;white-space:nowrap}
.idx i{font-size:7pt;padding-left:1.5mm}
.note h2{font:400 11pt/1.2 Newsreader}
.note hr{border:0;border-top:.15mm solid #A9A797;height:7.5mm}
.note h2{height:14mm}
.back .scan{position:absolute;left:0;right:0;top:50mm;text-align:center}
.back .qr{margin:0 auto 5mm}
</style></head><body>${pages.map((p, i) => `<section class="pg ${p.cls}"><div class="in">${p.body}${p.folio ? `<p class="folio">${i + 1}</p>` : ''}</div></section>`).join('')}</body></html>`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  try {
    const pg = await b.newPage();
    await pg.setContent(html, { waitUntil: 'networkidle' });
    const bad = await pg.evaluate(async () => {
      await document.fonts.ready;
      const out = [];
      for (const f of ['Newsreader', 'Be Vietnam Pro', 'Noto Serif Display']) if (![...document.fonts].some(x => x.family.replace(/"/g, '') === f && x.status === 'loaded')) out.push('Chưa tải được phông ' + f);
      const mm = document.querySelector('.in').getBoundingClientRect().width / 105;
      document.querySelectorAll('.pg').forEach((p, i) => {
        const r = p.querySelector('.in').getBoundingClientRect();
        p.querySelectorAll('h1,h2,h3,p:not(.folio),li,span,.qr').forEach(e => { const q = e.getBoundingClientRect();
          const w = document.createRange(); w.selectNodeContents(e); const t = e.matches('.qr') ? q : w.getBoundingClientRect();
          if (t.width && (t.right > r.right - 5 * mm || t.left < r.left + 5 * mm && !e.closest('.cover') || t.bottom > r.bottom - 9 * mm)) out.push('Tràn trang ' + (i + 1) + ': ' + e.textContent.slice(0, 40)); });
        p.querySelectorAll('article').forEach(a => { const d = a.lastElementChild; const h = d.getBoundingClientRect().height; if (h > 29 * mm) out.push(Math.round(h / mm) + " mm "+'Ô quá dài trang ' + (i + 1) + ': ' + d.textContent.slice(0, 40)); });
        p.querySelectorAll('.idx li').forEach(l => { if (l.scrollWidth > l.clientWidth + 1) out.push('Dòng tra tên quá dài: ' + l.textContent); });
      });
      return out;
    });
    if (bad.length) throw new Error(bad.join('\n'));
    // Dựng một lần có tràn lề. Bản in ghi khung cắt (TrimBox); bản xem thu khung trang về đúng A6.
    const raw = await pg.pdf({ preferCSSPageSize: true, printBackground: true });
    const mm = 72 / 25.4;
    for (const [file, crop] of [['so-tay-la-quan-tieu-in.pdf', false], ['so-tay-la-quan-tieu.pdf', true]]) {
      const doc = await PDFDocument.load(raw);
      if (doc.getPageCount() !== pages.length) throw new Error(`PDF có ${doc.getPageCount()} trang, đúng ra là ${pages.length}`);
      doc.setTitle('La Quán Tiêu · Sổ tay pháp khí'); doc.setLanguage('vi');
      for (const p of doc.getPages()) {
        const box = [BLEED * mm, p.getHeight() - (BLEED + 148) * mm, 105 * mm, 148 * mm];
        p.setTrimBox(...box);
        if (crop) { p.setMediaBox(...box); p.setCropBox(...box); p.setBleedBox(...box); }
      }
      fs.writeFileSync(path.join(OUT, file), await doc.save());
    }
  } finally { await b.close(); }
  console.log(`${items.length} pháp khí, ${ke.length} cây có kệ, ${pages.length} trang → so-tay/`);
})().catch(e => { console.error(e.message); process.exit(1); });
