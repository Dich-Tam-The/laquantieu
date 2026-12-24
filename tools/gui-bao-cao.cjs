/* Báo kết quả kiểm tra qua email, nhờ một Issue trên GitHub (GitHub tự gửi mail cho người được nhắc tên).
   Chạy trong .github/workflows/kiem-tra.yml:  node tools/gui-bao-cao.cjs <thư mục có bao-cao.md và bao-cao.json>
   - Mỗi lần chạy: cập nhật nội dung Issue "Báo cáo kiểm tra website" (sửa nội dung thì không ai nhận mail).
   - Chỉ gửi mail (viết bình luận) khi có lỗi hoặc cảnh báo mới, khi mục cũ đã hết, khi máy vừa tự sửa, hoặc sáng thứ Hai.
   Biến môi trường: GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_API_URL, NGUOI_NHAN (tên tài khoản GitHub nhận mail),
   LAN_CHAY (link lần chạy), CHUC_NANG (kết quả Cổng 1), TU_SUA (việc máy vừa tự sửa). */
const fs = require('fs'), path = require('path');
const E = process.env, API = `${E.GITHUB_API_URL || 'https://api.github.com'}/repos/${E.GITHUB_REPOSITORY}`;
const TITLE = 'Báo cáo kiểm tra website', MARK = /<!-- trang-thai:([A-Za-z0-9+/=]*) -->/;
const dir = process.argv[2] || '.';

async function api(method, url, body) {
  const r = await fetch(API + url, { method, headers: { authorization: `Bearer ${E.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  if (!r.ok) throw new Error(`${method} ${url}: ${r.status} ${await r.text()}`);
  return r.json();
}
// Chữ lấy từ bảng tính không được nhắc tên người khác trên GitHub
const safe = s => s.replace(/@/g, '@\u200b');

(async () => {
  const has = fs.existsSync(path.join(dir, 'bao-cao.json'));
  const { found, skipped } = has ? JSON.parse(fs.readFileSync(path.join(dir, 'bao-cao.json'), 'utf8')) : { found: [], skipped: [] };
  const md = has ? fs.readFileSync(path.join(dir, 'bao-cao.md'), 'utf8') : '# Báo cáo kiểm tra website La Quán Tiêu\n';
  if (!has) found.push({ muc: 'loi', nhom: 'Công cụ kiểm tra', ten: 'Phần tìm lỗi không chạy xong', cho: [] });
  if (E.CHUC_NANG && E.CHUC_NANG !== 'success') found.push({ muc: 'loi', nhom: 'Chức năng cũ', ten: 'Có chức năng đang chạy sai (Cổng 1)', cho: [] });

  // Khoá của từng mục. Số đo thay đổi mỗi ngày nên bỏ chữ số; nội dung bảng tính thì tính từng chỗ, để thêm một chỗ sai cũng được báo
  const now = {};
  for (const f of found.filter(f => f.muc !== 'caithien')) {
    const icon = f.muc === 'loi' ? '🔴' : '🟡', ten = f.ten.replace(/[\d,.]+/g, '#');
    if (/^(Nội dung bảng tính|Video và ảnh)$/.test(f.nhom) && f.cho.length) f.cho.forEach(c => { now[`${ten}|${c}`] = `${icon} ${f.ten}: ${c}`; }); else now[ten] = `${icon} ${f.ten}`;
  }
  const mine = (await api('GET', '/issues?state=open&creator=github-actions%5Bbot%5D&per_page=100')).find(i => i.title === TITLE && !i.pull_request);
  let old = {}; const m = mine?.body?.match(MARK); if (m) old = JSON.parse(Buffer.from(m[1], 'base64').toString());
  // Lần này có phần không kiểm tra được thì chưa thể nói mục cũ đã hết: giữ lại
  const partial = !has || found.some(f => f.nhom === 'Công cụ kiểm tra') || skipped.some(s => !s.startsWith('Độ rõ của chữ trong phòng 3D'));
  const fresh = Object.keys(now).filter(k => !(k in old)), gone = partial ? [] : Object.keys(old).filter(k => !(k in now));
  const keep = partial ? { ...old, ...now } : now;

  const link = `[Xem lần chạy](${E.LAN_CHAY})`;
  const body = `${safe(md)}\n\n${E.CHUC_NANG ? `Chức năng cũ (Cổng 1): **${E.CHUC_NANG === 'success' ? 'đạt' : 'có lỗi'}**. ` : ''}${link}\n\nIssue này do máy tự cập nhật. Muốn ngừng nhận mail: bấm Unsubscribe ở cột bên phải.\n\n<!-- trang-thai:${Buffer.from(JSON.stringify(keep)).toString('base64')} -->`;
  const errs = Object.values(now).filter(x => x.startsWith('🔴')).length;
  const weekly = E.HANG_NGAY === '1' && new Date(Date.now() + 7 * 36e5).getUTCDay() === 1;
  const li = (t, xs) => xs.length ? [`**${t}**`, '', ...xs.slice(0, 20).map(x => '- ' + safe(x)), ...(xs.length > 20 ? [`- và ${xs.length - 20} mục khác`] : []), ''] : [];
  const mail = [`@${E.NGUOI_NHAN} ${errs ? `Website có ${errs} lỗi cần sửa.` : 'Website không có lỗi.'}`, '',
    ...li('Mới phát hiện', fresh.map(k => now[k])), ...li('Đã hết', gone.map(k => old[k])), ...li('Máy vừa tự sửa', (E.TU_SUA || '').split('\n').filter(Boolean)),
    ...(weekly ? li('Vẫn còn từ trước', Object.keys(now).filter(k => k in old).map(k => now[k])) : [])];

  let issue = mine;
  if (issue) await api('PATCH', `/issues/${issue.number}`, { body }); else issue = await api('POST', '/issues', { title: TITLE, body });
  if (!mine || fresh.length || gone.length || E.TU_SUA || weekly) {
    await api('POST', `/issues/${issue.number}/comments`, { body: [...mail, `Cách sửa từng mục và hướng cải thiện: ${issue.html_url} · ${link}`].join('\n') });
    console.log('Đã gửi mail báo cáo.');
  } else console.log('Không có gì mới, chỉ cập nhật Issue.');
})().catch(e => { console.error(e.message); process.exit(1); });
