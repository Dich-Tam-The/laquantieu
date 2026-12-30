// Tạo trang HTML riêng cho từng pháp khí để Google đọc được, từ bản lưu data/snapshot.js.
// Chạy: node tools/build-pages.mjs     (không cần mạng, không có thư viện phụ thuộc, Node 18 trở lên)
//
// Kết quả:
//   ho-so/index.html       danh sách mọi pháp khí
//   ho-so/NNN/index.html   hồ sơ một pháp khí (NNN = số hiệu chính thức)
//   sitemap.xml            các trang mời Google đọc
//
// Pháp khí mới chỉ có tên thì vẫn có trang, nhưng gắn "noindex" và không vào sitemap, vì Google đánh giá thấp
// website có nhiều trang trống. Khi Sheet có thêm nội dung, lần tạo sau tự bỏ "noindex".
// Không dùng /phap-khi/NNN và /c/NNN: hai đường dẫn đó dành cho mã QR, do 404.html chuyển về trang chính.
// Thư mục ho-so/ do script này tạo lại toàn bộ, không sửa tay.

import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';

// Đổi tên miền: sửa SITE ở đây và các địa chỉ đầy đủ trong <head> của index.html, rồi chạy lại script.
const SITE = 'https://dich-tam-the.github.io/laquantieu/';
const ROOT = new URL('../', import.meta.url);

/* ---------- Dữ liệu: cùng cách đọc với assets/app.js ---------- */
const text = await readFile(new URL('data/snapshot.js', ROOT), 'utf8');
const found = text.match(/^window\.TIEU_SNAPSHOT=(.*);$/m);
if (!found) { console.error('Không đọc được data/snapshot.js'); process.exit(1); }

function clean(s) {
  s = String(s || '').trim().replace(/^\.\s*/, '');
  const o = (s.match(/\(/g) || []).length, c = (s.match(/\)/g) || []).length;
  if (s.startsWith('(') && s.endsWith(')') && o === 1 && c === 1) s = s.slice(1, -1);
  else { if (o > c && s.startsWith('(')) s = s.slice(1); if (c > o && s.endsWith(')')) s = s.slice(0, -1); }
  return s.trim();
}
const links = s => String(s || '').split(/[\s,]+/).filter(x => /^https?:\/\//.test(x));
// Không lưu, không hiện ai dâng tiêu: bỏ dòng dạng “cô A dâng”, “Người dâng: …”. Giữ giống nhau ở app.js, build-pages.mjs, update-snapshot.mjs.
const NGUOI_DANG=/^[\s(.]*(?:(?:cô|chú|anh|chị|em|bác|ông|bà|gia đình|đạo hữu|phật tử)\s.{1,60}\s(?:cúng dường|cúng dàng|dâng|tặng|dâng tặng|dâng tiêu|tặng tiêu)|người (?:dâng|tặng)(?:[\s:–-].*)?)[\s).]*$/iu;
const boNguoiDang=s=>String(s??'').normalize('NFC').split('\n').filter(l=>!NGUOI_DANG.test(l)).join('\n');
// Quy tắc kiểu chữ: Sheet gõ hoa hay thường thế nào, web vẫn hiện một kiểu (không sửa dữ liệu gốc).
// hoaTen: tên gọi và thể tánh, Viết Hoa Đầu Mỗi Từ; giữ số La Mã (II, IV) khi ô không viết hoa toàn bộ.
// hoaCau: đoạn văn, kệ, lời hát, hoa chữ đầu mỗi dòng, phần sau giữ như Sheet (vì có tên riêng). Dòng là link thì để yên.
const hoaTen=s=>{s=String(s||'').normalize('NFC');const caps=s===s.toUpperCase();
  return s.replace(/[\p{L}\p{M}\p{N}'’]+/gu,w=>!caps&&/^[IVX]{2,}$/.test(w)?w:w.toLowerCase().replace(/\p{L}/u,c=>c.toUpperCase()))};
const hoaCau=s=>String(s||'').normalize('NFC').replace(/^([^\p{L}\p{N}\n]*)(\p{L})(?!ttps?:)/gmu,(m,a,c)=>a+c.toUpperCase());
const tachTen = s => [...new Set(String(s || '').split(/[;\n]/).map(x => hoaTen(x.replace(/\s+/g, ' ').trim())).filter(Boolean))];
const items = JSON.parse(found[1]).map(r => ({
  src: +r[0], so: String(r[12] ?? '').trim(), shaku: /shaku\s*hachi/i.test(r[1]), n: NaN,
  name: hoaTen(clean(r[1])).replace(/\(\s*số\s*[\d.]+\.?\s*(?=[^)]*shaku\s*hachi)/i, '(').replace(/shaku\s*hachi/ig, 'Shaku Hachi').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim(),
  the: hoaTen(clean(r[2])), ke: hoaCau(String(r[3] || '').replace(/\r/g, '').trim()), giai: hoaCau(clean(boNguoiDang(r[4]))), ung: hoaCau(clean(boNguoiDang(r[5]))), note: hoaCau(clean(boNguoiDang(r[6]))),
  anh: links(r[7]), video: links(r[8])[0] || '',
  bo: tachTen(r[10]).join(' · '), nhom: tachTen(r[11]).filter(x => !tachTen(r[10]).includes(x)).join(' · ')   // cột N, cột O, như toItem() trong assets/app.js
})).sort((a, b) => a.src - b.src);
if (items.every(d => /^\d+$/.test(d.so))) items.forEach(d => { d.n = +d.so; });
else { let k = 1; const z = items.find(d => d.shaku); items.forEach(d => { d.n = d === z ? 0 : k++; }); }
items.sort((a, b) => a.n - b.n);
if (!items.length || new Set(items.map(d => d.n)).size !== items.length) { console.error('Số hiệu trống hoặc bị trùng, không tạo trang.'); process.exit(1); }

/* ---------- Tiện ích ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(3, '0');
const NO = d => d.n === 0 ? '0' : pad(d.n);
const label = d => d.n === 0 ? 'Pháp khí số 0 · Shaku Hachi' : 'Pháp khí số ' + pad(d.n);
const hasContent = d => !!(d.the || d.ke || d.giai || d.ung || d.note || d.anh.length || d.video);
const short = (s, n) => { s = s.replace(/\s+/g, ' ').trim(); return s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '').replace(/[,;:.\s]+$/, '') + '…'; };
const driveId = u => /google/.test(u) ? (u.match(/\/d\/([\w-]+)/) || u.match(/[?&]id=([\w-]+)/) || [])[1] : null;
const img = (u, w) => driveId(u) ? `https://lh3.googleusercontent.com/d/${driveId(u)}=w${w}` : u;
const json = o => JSON.stringify(o).replace(/</g, '\\u003c');

/* ---------- Khung trang ---------- */
const FONTS = 'https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500&family=Newsreader:opsz,wght@6..72,400&display=swap';
function page({ up, path, title, desc, index = true, image, ld, body }) {
  const url = SITE + path;
  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${index ? '' : '<meta name="robots" content="noindex,follow">\n'}<link rel="canonical" href="${url}">
<meta name="theme-color" content="#0D0E0A">
<meta property="og:type" content="article">
<meta property="og:locale" content="vi_VN">
<meta property="og:site_name" content="La Quán Tiêu">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${esc(image || SITE + 'assets/og.jpg')}">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
<link rel="stylesheet" href="${up}assets/ui/tokens.css?v=20261222a">
<link rel="stylesheet" href="${up}assets/ui/ho-so.css?v=20261223a">
<script type="application/ld+json">${json(ld)}</script>
</head>
<body>
<header class="hs-head"><div class="hs-in">
  <a class="hs-logo" href="${up}">La Quán Tiêu</a>
  <nav aria-label="Điều hướng chính"><a href="${up}ho-so/">Tất cả pháp khí</a><a href="${up}#ke">Kệ</a></nav>
</div></header>
<main class="hs-in">
${body}
</main>
<footer class="hs-foot"><div class="hs-in">
  <a href="${up}">La Quán Tiêu</a>
  <p>Bộ sưu tập pháp khí của TS.&nbsp;Trịnh&nbsp;Thắng</p>
</div></footer>
</body>
</html>
`;
}
const crumbsLd = list => ({ '@type': 'BreadcrumbList', itemListElement: list.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + p })) });

/* ---------- Trang một pháp khí ---------- */
function itemPage(d, prev, next) {
  const path = `ho-so/${pad(d.n)}/`;
  const verse = d.ke.split(/\n\s*\n/).map(p => p.split('\n').map(l => l.trim()).filter(Boolean)).filter(p => p.length);
  const facts = [['Thể tánh', d.the], ['Giải nghĩa', d.giai], ['Ứng dụng', d.ung], ['Ghi chú', d.note], ['Bộ tiêu', d.bo], ['Nhóm chức năng', d.nhom]].filter(x => x[1]);
  const about = [d.the && 'Thể tánh: ' + d.the, d.giai && 'Giải nghĩa: ' + d.giai, d.ung && 'Ứng dụng: ' + d.ung, verse.length && 'Kệ: ' + verse[0].join(', ')]
    .filter(Boolean).map(s => s.replace(/[.\s]+$/, '')).join('. ');
  const desc = short(`${d.name}, pháp khí số ${NO(d)} trong bộ sưu tập La Quán Tiêu của TS. Trịnh Thắng.${about ? ' ' + about + '.' : ''}`, 220);
  return page({
    up: '../../', path, desc, index: hasContent(d), image: d.anh[0] && img(d.anh[0], 1200),
    title: `${d.name} · Pháp khí số ${NO(d)} · La Quán Tiêu`,
    ld: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'CreativeWork', name: d.name, identifier: NO(d), inLanguage: 'vi', url: SITE + path, description: desc, ...(verse.length ? { text: d.ke } : {}),
        isPartOf: { '@type': 'Collection', name: 'La Quán Tiêu', url: SITE } },
      crumbsLd([['La Quán Tiêu', ''], ['Tất cả pháp khí', 'ho-so/'], [d.name, path]])] },
    body: `<nav class="hs-crumbs" aria-label="Vị trí"><a href="../">Tất cả pháp khí</a></nav>
<article>
<p class="hs-no">${esc(label(d))}</p>
<h1>${esc(d.name)}</h1>
${d.anh.length ? `<img class="hs-img" src="${esc(img(d.anh[0], 1200))}" alt="${esc(d.name)}">\n` : ''}${facts.length ? `<dl>${facts.map(([t, v]) => `<div><dt>${t}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>\n` : ''}${verse.length ? `<section class="hs-ke" aria-labelledby="ke"><h2 id="ke">Bài kệ ${esc(d.name)}</h2>
${verse.map(p => `<p>${p.map(esc).join('<br>\n')}</p>`).join('\n')}
</section>\n` : ''}${hasContent(d) ? '' : '<p class="hs-none">Hồ sơ của pháp khí này đang được bổ sung.</p>\n'}<p class="hs-acts"><a class="hs-btn" href="../../#phap-khi-${pad(d.n)}">Xem trong phòng trưng bày</a>${d.video ? `<a href="${esc(d.video)}" rel="noopener">Xem video</a>` : ''}</p>
</article>
<nav class="hs-pager" aria-label="Pháp khí liền kề">${prev ? `<a href="../${pad(prev.n)}/"><span>Số ${NO(prev)}</span>${esc(prev.name)}</a>` : '<i></i>'}${next ? `<a href="../${pad(next.n)}/"><span>Số ${NO(next)}</span>${esc(next.name)}</a>` : ''}</nav>`
  });
}

/* ---------- Danh sách ---------- */
const listPage = () => page({
  up: '../', path: 'ho-so/', title: 'Tất cả pháp khí · La Quán Tiêu',
  desc: `Danh sách ${items.length} pháp khí trong bộ sưu tập La Quán Tiêu của TS. Trịnh Thắng: số hiệu, danh xưng, thể tánh, giải nghĩa và bài kệ của từng cây tiêu.`,
  ld: { '@context': 'https://schema.org', '@graph': [crumbsLd([['La Quán Tiêu', ''], ['Tất cả pháp khí', 'ho-so/']])] },
  body: `<h1>Tất cả pháp khí</h1>
<p class="hs-lede">${items.length} pháp khí trong bộ sưu tập La Quán Tiêu của TS.&nbsp;Trịnh&nbsp;Thắng, xếp theo số hiệu.</p>
<ul class="hs-list">
${items.map(d => { const s = short(d.the || d.giai || (d.ke && 'Kệ: ' + d.ke.split('\n').slice(0, 2).map(l => l.trim()).join(', ')) || '', 90); return `<li><a href="${pad(d.n)}/"><span>${NO(d)}</span><b>${esc(d.name)}</b>${s ? `<small>${esc(s)}</small>` : ''}</a></li>`; }).join('\n')}
</ul>`
});

/* ---------- Ghi tệp ---------- */
await rm(new URL('ho-so/', ROOT), { recursive: true, force: true });
await mkdir(new URL('ho-so/', ROOT), { recursive: true });
await writeFile(new URL('ho-so/index.html', ROOT), listPage());
for (const [i, d] of items.entries()) {
  await mkdir(new URL(`ho-so/${pad(d.n)}/`, ROOT), { recursive: true });
  await writeFile(new URL(`ho-so/${pad(d.n)}/index.html`, ROOT), itemPage(d, items[i - 1], items[i + 1]));
}
const full = items.filter(hasContent);
await writeFile(new URL('sitemap.xml', ROOT), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['', 'ho-so/', ...full.map(d => `ho-so/${pad(d.n)}/`)].map(p => `<url><loc>${SITE}${p}</loc></url>`).join('\n')}
</urlset>
`);
console.log(`Đã tạo ${items.length} trang pháp khí (${full.length} trang có nội dung nằm trong sitemap).`);
