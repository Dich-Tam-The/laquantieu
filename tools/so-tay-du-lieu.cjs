// Dữ liệu cho sổ tay in, đọc từ bản lưu data/snapshot.js. Dùng chung cho build-so-tay.cjs và build-indesign.cjs.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');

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

module.exports = { items, intro };
