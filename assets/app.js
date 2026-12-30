/* La Quán Tiêu
   Dữ liệu: Google Sheets "Tiêu Sách" (Sheet1), dự phòng bằng data/snapshot.js.
   Giao diện chỉ hiển thị những gì có trong dữ liệu. Không tạo nội dung thay thế. */
(()=>{
'use strict';

const CONFIG={
  sheetId:'1Xfsw0LqgUq0vCm39x6cqBqfrjhUxZgziYQbAaBGJQ4I',
  sheetName:'Sheet1',
  range:'A2:P',
  spinSheet:'Anh360',   // trang "Ảnh xoay 360°": số hiệu + chuỗi ảnh chụp quanh hiện vật (xem docs/bang-anh-360.xlsx)
  musicSheet:'NgheTieu', // trang bản nhạc: phần, tên bài, link YouTube (xem docs/04-huong-dan-sheet.md)
  site:'La Quán Tiêu'
};

/* ---------- Tiện ích ---------- */
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(3,'0');
const fold=s=>String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/gi,'d').toLowerCase();
const links=s=>String(s||'').split(/[\s,]+/).filter(x=>/^https?:\/\//.test(x));
const hid=n=>'phap-khi-'+pad(n);
// Làm gọn khi hiển thị (không thay đổi dữ liệu gốc): bỏ dấu chấm đầu dòng, dấu ngoặc lẻ.
function clean(s){s=String(s||'').trim().replace(/^\.\s*/,'');const o=(s.match(/\(/g)||[]).length,c=(s.match(/\)/g)||[]).length;
  if(s.startsWith('(')&&s.endsWith(')')&&o===1&&c===1)s=s.slice(1,-1);else{if(o>c&&s.startsWith('('))s=s.slice(1);if(c>o&&s.endsWith(')'))s=s.slice(0,-1)}return s.trim()}

// Không lưu, không hiện ai dâng tiêu: bỏ dòng dạng “cô A dâng”, “Người dâng: …”. Giữ giống nhau ở app.js, build-pages.mjs, update-snapshot.mjs.
const NGUOI_DANG=/^[\s(.]*(?:(?:cô|chú|anh|chị|em|bác|ông|bà|gia đình|đạo hữu|phật tử)\s.{1,60}\s(?:cúng dường|cúng dàng|dâng|tặng|dâng tặng|dâng tiêu|tặng tiêu)|người (?:dâng|tặng)(?:[\s:–-].*)?)[\s).]*$/iu;
const boNguoiDang=s=>String(s??'').normalize('NFC').split('\n').filter(l=>!NGUOI_DANG.test(l)).join('\n');
// Quy tắc kiểu chữ: Sheet gõ hoa hay thường thế nào, web vẫn hiện một kiểu (không sửa dữ liệu gốc).
// hoaTen: tên gọi và thể tánh, Viết Hoa Đầu Mỗi Từ; giữ số La Mã (II, IV) khi ô không viết hoa toàn bộ.
// hoaCau: đoạn văn, kệ, lời hát, hoa chữ đầu mỗi dòng, phần sau giữ như Sheet (vì có tên riêng). Dòng là link thì để yên.
// Giữ giống hai hàm cùng tên trong tools/build-pages.mjs.
const hoaTen=s=>{s=String(s||'').normalize('NFC');const caps=s===s.toUpperCase();
  return s.replace(/[\p{L}\p{M}\p{N}'’]+/gu,w=>!caps&&/^[IVX]{2,}$/.test(w)?w:w.toLowerCase().replace(/\p{L}/u,c=>c.toUpperCase()))};
const hoaCau=s=>String(s||'').normalize('NFC').replace(/^([^\p{L}\p{N}\n]*)(\p{L})(?!ttps?:)/gmu,(m,a,c)=>a+c.toUpperCase());

/* ---------- Mô hình dữ liệu ---------- */
// Dòng: [A số cũ, C tên, D thể tánh, E kệ, F giải nghĩa, G chức năng, H ghi chú, J ảnh, K video, L 360°, N bộ, O nhóm, P số hiệu, I mã web]
// Mã web (cột I) là mã in trên QR: …/c/<mã web>. Nếu thiếu, dùng số ở cột A.
const tachTen=s=>[...new Set(String(s||'').split(/[;\n]/).map(x=>hoaTen(x.replace(/\s+/g,' ').trim())).filter(Boolean))];
function toItem(r){const src=+r[0];return{
  src, so:String(r[12]??'').trim(), n:NaN, ma:+(String(r[13]??'').trim()||src),
  raw:String(r[1]||'').trim(), name:hoaTen(clean(r[1])),
  the:hoaTen(clean(r[2])), ke:hoaCau(String(r[3]||'').replace(/\r/g,'').trim()),
  giai:hoaCau(clean(boNguoiDang(r[4]))), ung:hoaCau(clean(boNguoiDang(r[5]))), note:hoaCau(clean(boNguoiDang(r[6]))),
  anh:String(r[7]||'').trim(), video:String(r[8]||'').trim(), v360:String(r[9]||'').trim(),
  // Bộ tiêu (Thiên Thư, La Bình…) lấy từ cột N, nhóm chức năng (Cầu An, Chữa Lành…) từ cột O; mỗi ô có thể ghi nhiều tên, cách nhau bằng dấu “;”.
  // Tên đã là bộ của cây thì không lặp lại ở nhóm chức năng.
  bo:tachTen(r[10]), nhom:tachTen(r[11]).filter(x=>!tachTen(r[10]).includes(x)),
  spin:[], x360:!!String(r[9]||'').trim()
}}
const isShaku=d=>/shaku\s*hachi/i.test(d.raw);
// Tên hiển thị (không sửa dữ liệu gốc): "Tú Ban Tiêu (số 0.151. Shakuhachi)" → "Tú Ban Tiêu (Shaku Hachi)".
// Bỏ phần số cũ "số 0.151." trong ngoặc, viết thống nhất "Shaku Hachi".
const dname=d=>d.name.replace(/\(\s*số\s*[\d.]+\.?\s*(?=[^)]*shaku\s*hachi)/i,'(').replace(/shaku\s*hachi/ig,'Shaku Hachi').replace(/\(\s+/g,'(').replace(/\s+\)/g,')').trim();
const label=d=>d.n===0?'Pháp khí số 0 · Shaku Hachi':'Pháp khí số '+pad(d.n);
const kind=d=>d.n===0||isShaku(d)?'Shaku Hachi':'Tiêu';

// Số hiệu chính thức lấy từ cột P. Nếu cột P chưa đủ, tự quy đổi: cây Shaku Hachi đầu tiên = 0, các cây còn lại 1, 2, 3… theo thứ tự cột A.
function number(items){
  items.sort((a,b)=>a.src-b.src);
  if(items.every(d=>/^\d+$/.test(d.so)))items.forEach(d=>d.n=+d.so);
  else{let k=1;const z=items.find(isShaku);items.forEach(d=>{d.n=d===z?0:k++})}
  items.sort((a,b)=>a.n-b.n);
  const ok=items.every((d,i)=>d.n===i);
  if(!ok)console.warn('Số hiệu không liền mạch từ 0 (thiếu hoặc trùng số)',items.map(d=>[d.src,d.n,d.name]));
  return items;
}
// Ảnh xoay 360° (trang Anh360): { số hiệu: {f:[link ảnh theo thứ tự], l:true nếu xoay ngược} }. Cần ít nhất 8 ảnh.
const SPIN_MIN=8;
let SPIN=window.TIEU_SPIN||{};
function attachSpin(items){items.forEach(d=>{const s=SPIN[d.n];d.spin=s&&s.f.length>=SPIN_MIN?(s.l?s.f.slice().reverse():s.f):[];d.x360=!!(d.v360||d.spin.length)});return items}
let DATA=attachSpin(number((window.TIEU_SNAPSHOT||[]).map(toItem)));
const byN=n=>DATA.find(d=>d.n===n);
const ZERO=()=>byN(0);
const byQR=code=>DATA.find(d=>d.ma===+code);
const FLUTES=()=>DATA.filter(d=>d.n>0);


/* ---------- Chuyển động ----------
   Tiết chế, theo nhịp bảo tàng: hiện dần khi cuộn tới (một lần), số liệu đếm lên, ảnh lắng xuống khi tải xong.
   Chỉ bật khi trình duyệt hỗ trợ và người xem không tắt chuyển động (lớp "motion" đặt ở <head>).
   Nếu JavaScript lỗi, mọi nội dung vẫn hiện đầy đủ: trạng thái ẩn chỉ được gán bằng JavaScript. */
const MOTION=document.documentElement.classList.contains('motion')&&'IntersectionObserver' in window;
const seen=new Set();   // phần tử danh mục đã hiện một lần thì không lặp lại hiệu ứng
const rvIO=MOTION?new IntersectionObserver(es=>{
  let i=0;
  es.filter(e=>e.isIntersecting).forEach(e=>{const el=e.target;rvIO.unobserve(el);
    el.style.setProperty('--d',Math.min(i++,8)*0.07+'s');el.classList.add('in');if(el.dataset.k)seen.add(el.dataset.k)});
},{threshold:.12,rootMargin:'0px 0px -5% 0px'}):null;
let quiet=false;  // lần vẽ lại sau khi tải dữ liệu trực tiếp: không chạy lại hiệu ứng
function rv(els,key){
  if(!MOTION||quiet&&!key)return;
  els.forEach(el=>{const k=key?key(el):'';if(k){if(seen.has(k))return;el.dataset.k=k}el.classList.add('rv');rvIO.observe(el)});
}
function countUp(el){
  const n=+el.textContent;if(!(n>1))return;const t0=performance.now(),D=1500;el.textContent='0';
  const f=t=>{const p=Math.min(1,(t-t0)/D);el.textContent=Math.round(n*(1-Math.pow(1-p,3)));if(p<1)requestAnimationFrame(f)};
  requestAnimationFrame(f);
}
if(MOTION){
  const io=new IntersectionObserver(es=>{if(es[0].isIntersecting){io.disconnect();$('ledger').querySelectorAll('b').forEach(countUp)}},{threshold:.4});
  io.observe($('ledger'));
}
// Ảnh pháp khí: hiện dần và lắng xuống khi đã tải xong
const markImg=e=>{const t=e.target;if(t.tagName==='IMG')t.classList.add('ld')};
document.addEventListener('load',markImg,true);document.addEventListener('error',markImg,true);
const markLoaded=()=>document.querySelectorAll('img:not(.ld)').forEach(i=>{if(i.complete)i.classList.add('ld')});

/* ---------- Media ---------- */
function driveId(u){if(!/google/.test(u))return null;const m=u.match(/\/d\/([\w-]+)/)||u.match(/[?&]id=([\w-]+)/);return m?m[1]:null}
const imgSrc=(u,w=1600)=>{const d=driveId(u);return d?'https://lh3.googleusercontent.com/d/'+d+'=w'+w:u};
const imgSet=(u,ws)=>driveId(u)?ws.map(w=>imgSrc(u,w)+' '+w+'w').join(', '):'';
const ytId=u=>/youtu\.?be/i.test(u)&&(u.match(/(?:youtu\.be\/|v=|shorts\/|embed\/|live\/)([\w-]{11})/)||[])[1]||'';   // chỉ link YouTube: ảnh của máy dựng có ?v=<mã 11 ký tự>
let mvLoaded=false;
function loadMV(){if(mvLoaded)return;mvLoaded=true;const s=document.createElement('script');s.type='module';s.src='https://cdn.jsdelivr.net/npm/@google/model-viewer@3.5.0/dist/model-viewer.min.js';document.head.appendChild(s)}
function mediaHTML(u,kind,title){
  // Chỉ nhận đường dẫn http(s): ô Sheet ghi sai (vd. javascript:…) không bao giờ thành src/href
  if(!/^https?:\/\//i.test(String(u||'').trim()))return '';
  const y=ytId(u);if(y)return `<iframe src="https://www.youtube-nocookie.com/embed/${esc(y)}?rel=0${kind==='v360'?'&loop=1&playlist='+esc(y):''}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy" title="${esc(title)}"></iframe>`;
  const d=driveId(u);if(d&&kind!=='img')return `<iframe src="https://drive.google.com/file/d/${esc(d)}/preview" allow="autoplay; fullscreen" allowfullscreen loading="lazy" title="${esc(title)}"></iframe>`;
  if(/\.(glb|gltf)(\?|$)/i.test(u)){loadMV();return `<model-viewer src="${esc(u)}" camera-controls touch-action="pan-y" shadow-intensity="0.6" exposure="0.9" alt="${esc(title)}"></model-viewer>`}
  let m=u.match(/sketchfab\.com\/(?:3d-models\/[^/]*-|models\/)([0-9a-f]{32})/);if(m)return `<iframe src="https://sketchfab.com/models/${m[1]}/embed?autostart=1&ui_theme=dark" allow="autoplay; fullscreen; xr-spatial-tracking" allowfullscreen title="${esc(title)}"></iframe>`;
  m=u.match(/poly\.cam\/capture\/([\w-]+)/);if(m)return `<iframe src="https://poly.cam/capture/${esc(m[1])}/embed" allowfullscreen title="${esc(title)}"></iframe>`;
  if(kind==='img'||/\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(u))return `<img src="${esc(imgSrc(u,1600))}" srcset="${esc(imgSet(u,[800,1200,1600,2400]))}" sizes="(max-width:900px) 100vw, 58vw" alt="${esc(title)}" decoding="async">`;
  if(/kuula\.co|momento360|matterport|vimeo/.test(u)){const v=u.match(/vimeo\.com\/(\d+)/);return `<iframe src="${esc(v?'https://player.vimeo.com/video/'+v[1]:u)}" allow="autoplay; fullscreen; xr-spatial-tracking; gyroscope; accelerometer" allowfullscreen title="${esc(title)}"></iframe>`}
  return `<div class="ext"><p>Tư liệu này được lưu ở trang ngoài.</p><a class="go" href="${esc(u)}" target="_blank" rel="noopener">Mở tư liệu</a></div>`;
}

/* ---------- Sảnh ---------- */
const NO=d=>d.n===0?'0':pad(d.n);
const firstImg=d=>links(d.anh)[0];
function vitHTML(d,ws,sizes,lazy=true,ghost=false){
  const p=firstImg(d);
  if(!p&&ghost)return `<span class="ghost" aria-hidden="true">${NO(d)}</span>`;
  return p?`<img src="${esc(imgSrc(p,ws[1]))}" srcset="${esc(imgSet(p,ws))}" sizes="${sizes}" alt="${esc(dname(d))}"${lazy?' loading="lazy"':''} decoding="async">`
    :`<div class="void" aria-hidden="true"><i></i><span>Chưa có ảnh</span></div>`;
}
function renderHall(){
  const all=DATA,c=k=>all.filter(d=>d[k]).length;
  const cells=[[all.filter(d=>kind(d)==='Tiêu').length,'Cây tiêu'],[all.filter(d=>kind(d)!=='Tiêu').length,'Shaku Hachi'],[c('the'),'Thể tánh'],[c('ke'),'Kệ']];
  $('ledger').innerHTML=cells.map(x=>`<div><b>${x[0]}</b><span>${x[1]}</span></div>`).join('');
  const z=ZERO(),el=$('zero');
  if(!z){el.hidden=true;return}
  const stanza=z.ke.split(/\n\s*\n/)[0]||'';
  el.hidden=false;
  // Màn hình trưng bày riêng: danh xưng bên trái, hiện vật ở giữa (chưa có ảnh thì chỉ hiện số 0), lời bên phải
  el.innerHTML=`<div class="wrap">
    <div class="z-l">
      <p class="eyebrow">Pháp khí số 0 · Shaku Hachi</p>
      <h2 id="t-zero">${esc(dname(z))}</h2>
    </div>
    <a class="vit" href="#${hid(0)}" aria-label="Số 0 · ${esc(dname(z))}">${vitHTML(z,[600,900,1400],'(max-width:900px) 100vw, 30vw',true,true)}</a>
    <div class="z-r">
      ${z.the?`<p class="lede">${esc(z.the)}</p>`:''}
      ${stanza?`<p class="stanza">${esc(stanza.split('\n').map(s=>s.trim()).join('\n'))}</p>`:''}
      <a class="go" href="#${hid(0)}">Xem hồ sơ pháp khí</a>
    </div></div>`;
  rv(el.querySelectorAll('.vit,.eyebrow,h2,.lede,.stanza,.go'),x=>'zero-'+[...x.parentNode.children].indexOf(x)+x.tagName);
}

/* ---------- Không gian trưng bày ---------- */
const state={filter:'all',query:'',bo:'',hall:0,view:(()=>{try{return localStorage.getItem('tieu-view')||'grid'}catch(e){return 'grid'}})()};
const FILTERS=[['all','Tất cả'],['ke','Kệ'],['the','Thể tánh'],['anh','Ảnh'],['x360','360°'],['video','Video']];
function fillSelect(el,lbl,parts,cur){
  parts=parts.map(([t,vs])=>[t,[...new Set(vs)].sort((a,b)=>a.localeCompare(b,'vi'))]).filter(p=>p[1].length);el.hidden=!parts.length;
  el.innerHTML=`<option value="">${lbl}</option>`+parts.map(([t,vs])=>`<optgroup label="${t}">${vs.map(v=>`<option${v===cur?' selected':''}>${esc(v)}</option>`).join('')}</optgroup>`).join('');
}
function renderFilters(){
  if(typeof renderShell==='function')queueMicrotask(renderShell);
  const f=FLUTES();
  // Chỉ hiển thị bộ lọc có dữ liệu thực tế
  $('chips').innerHTML=FILTERS.map(([k,l])=>{const n=k==='all'?f.length:f.filter(d=>d[k]).length;if(!n)return '';
    return `<button class="chip" data-f="${k}" aria-pressed="${state.filter===k}">${l}<small>${n}</small></button>`}).join('');
  if(!f.some(d=>d[state.filter])&&state.filter!=='all')state.filter='all';
  fillSelect($('fBo'),'Tất cả bộ và nhóm',[['Bộ tiêu',f.flatMap(d=>d.bo)],['Nhóm chức năng',f.flatMap(d=>d.nhom)]],state.bo);
  document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===state.view));
}
// Mỗi pháp khí: tủ trưng bày + nhãn giấy (số hiệu, loại, danh xưng, thể tánh)
function entryHTML(d){
  return `<a class="entry" href="#${hid(d.n)}">
    <div class="vit">${vitHTML(d,[400,600,900],'(max-width:600px) 50vw, 240px',true,true)}</div>
    <div class="cartel"><span class="no">${NO(d)}</span><span class="kind">${kind(d)}</span><h3>${esc(dname(d))}</h3>${d.the?`<p>${esc(d.the)}</p>`:''}</div></a>`;
}
function rowHTML(d){
  const has=[d.ke&&'Kệ',d.anh&&'Ảnh',d.x360&&'360°',d.video&&'Video'].filter(Boolean);
  return `<a class="row" href="#${hid(d.n)}"><span class="no">${NO(d)}</span><b>${esc(dname(d))}</b><i>${esc(d.the)}</i><span>${has.join(' · ')}</span></a>`;
}
// Gian trưng bày: theo khoảng 50 số hiệu. Không chia theo Bộ, vì một pháp khí có thể thuộc nhiều bộ.
function hallsOf(){
  const f=FLUTES();
  const max=f.reduce((a,d)=>Math.max(a,d.n),0),out=[];
  for(let a=1;a<=max;a+=50){const ds=f.filter(d=>d.n>=a&&d.n<a+50);if(ds.length)out.push({t:`${pad(a)} – ${pad(a+49)}`,s:`Gian ${['I','II','III','IV','V','VI','VII','VIII'][out.length]||out.length+1}`,ds})}
  return out;
}
function renderList(still){
  listHTML();
  const items=$('rooms').querySelectorAll('.entry,.row');
  if(still){items.forEach(x=>seen.add(state.view+x.getAttribute('href')));return}
  rv(items,x=>state.view+x.getAttribute('href'));
}
function listHTML(){
  const q=fold(state.query.trim()),filtered=q||state.filter!=='all'||state.bo;
  const match=d=>(state.filter==='all'||d[state.filter])&&(!state.bo||d.bo.includes(state.bo)||d.nhom.includes(state.bo))
    &&(!q||fold([pad(d.n),String(d.n),d.name,kind(d),d.the,d.giai,d.ung,d.bo.join(' '),d.nhom.join(' ')].join(' ')).includes(q));
  const list=state.view==='list',wrap=ds=>`<div class="${list?'list':'grid'}">${ds.map(list?rowHTML:entryHTML).join('')}</div>`;
  const halls=hallsOf(),tabs=$('halls');
  if(!filtered&&halls.length>1){
    // Xem từng gian để không phải cuộn qua cả 150 pháp khí
    if(state.hall>=halls.length)state.hall=0;
    tabs.hidden=false;
    tabs.innerHTML=halls.map((h,i)=>`<button role="tab" id="hall-${i}" aria-selected="${i===state.hall}" aria-controls="rooms" tabindex="${i===state.hall?0:-1}" data-hall="${i}">${esc(h.t)}<small>${esc(h.s)}</small></button>`).join('');
    const h=halls[state.hall];
    $('count').textContent=`${h.ds.length} trên ${FLUTES().length} pháp khí`;
    $('rooms').setAttribute('role','tabpanel');$('rooms').setAttribute('aria-labelledby','hall-'+state.hall);
    $('rooms').innerHTML=wrap(h.ds);return;
  }
  tabs.hidden=true;$('rooms').removeAttribute('role');$('rooms').removeAttribute('aria-labelledby');
  // Pháp khí số 0 có không gian riêng ở trên; chỉ xuất hiện trong danh mục khi người xem tìm kiếm.
  const rows=DATA.filter(d=>(d.n>0||q)&&match(d));
  $('count').textContent=filtered?`${rows.length} pháp khí phù hợp`:`${FLUTES().length} pháp khí`;
  if(!rows.length){$('rooms').innerHTML='<p class="empty">Không tìm thấy pháp khí phù hợp.</p>';return}
  if(rows.length<=24||!filtered&&halls.length<2){$('rooms').innerHTML=wrap(rows);return}
  const groups=new Map(),roomOf=d=>d.n===0?'Pháp khí số 0 · Shaku Hachi':(halls.find(h=>h.ds.includes(d))||{t:''}).t;
  rows.forEach(d=>{const g=roomOf(d);if(!groups.has(g))groups.set(g,[]);groups.get(g).push(d)});
  $('rooms').innerHTML=[...groups].map(([g,ds])=>`<section class="room"><div class="room-h"><h3>${esc(g)}</h3><span class="meta">${ds.length} pháp khí</span></div>${wrap(ds)}</section>`).join('');
}

/* ---------- Hồ sơ pháp khí ---------- */
// Kệ: mỗi dòng một phần tử để hiện lần lượt
function verseHTML(ke){
  let k=0;
  return ke.split(/\n\s*\n/).map(st=>`<p>${st.split('\n').map(l=>l.trim()).filter(Boolean).map(l=>`<span class="ln" style="transition-delay:${(k++)*0.22}s">${esc(l)}</span>`).join('')}</p>`).join('');
}
const NONE='Chưa có tư liệu';
/* Xoay 360° từ chuỗi ảnh: kéo ngang (chuột hoặc ngón tay) hay phím ← → để đổi góc chụp.
   Tải trước mọi ảnh; khi đủ thì tự xoay chậm một vòng (trừ khi người xem tắt chuyển động), chạm vào là dừng. */
let spinStop=null;
function spinView(st,frames,title){
  const n=frames.length,src=frames.map(u=>imgSrc(u,1200));
  st.innerHTML=`<div class="spin" tabindex="0" role="slider" aria-label="${esc(title)}" aria-valuemin="1" aria-valuemax="${n}" aria-valuenow="1">
    <img src="${esc(src[0])}" alt="${esc(title)}" draggable="false" decoding="async"><span class="spin-load" aria-hidden="true"><i></i></span></div>`;
  const box=st.firstElementChild,img=box.querySelector('img'),bar=box.querySelector('.spin-load i');
  let cur=0,ready=0,auto=0,raf=0,dead=false,drag=null;
  const set=k=>{k=((Math.round(k)%n)+n)%n;if(k===cur)return;cur=k;img.src=src[k];box.setAttribute('aria-valuenow',k+1)};
  const stopAuto=()=>{if(raf)cancelAnimationFrame(raf);raf=0;auto=-1};
  const start=()=>{if(dead||auto||REDUCE)return;auto=1;const t0=performance.now(),D=Math.max(4000,n*160);
    const f=t=>{if(auto<0)return;const p=(t-t0)/D;set(p*n);if(p<1)raf=requestAnimationFrame(f);else set(0)};raf=requestAnimationFrame(f)};
  const pre=src.map(u=>{const im=new Image();im.decoding='async';
    im.onload=im.onerror=()=>{if(dead)return;ready++;bar.style.width=(ready/n*100)+'%';if(ready===n){box.classList.add('ok');start()}};im.src=u;return im});
  box.addEventListener('pointerdown',e=>{stopAuto();drag={x:e.clientX,k:cur};box.setPointerCapture(e.pointerId);box.classList.add('grab')});
  box.addEventListener('pointermove',e=>{if(!drag)return;const w=box.clientWidth||1;set(drag.k-(e.clientX-drag.x)/w*n*1.2)});
  const up=()=>{drag=null;box.classList.remove('grab')};
  box.addEventListener('pointerup',up);box.addEventListener('pointercancel',up);
  box.addEventListener('keydown',e=>{const k={ArrowRight:-1,ArrowLeft:1}[e.key];if(!k)return;e.preventDefault();stopAuto();set(cur+k)});
  return()=>{dead=true;stopAuto();pre.forEach(im=>im.onload=im.onerror=null)};
}
/* Mô hình của máy dựng (assets/360/<số>/mo-hinh.glb): xoay quanh thân và lật được để xem miệng, đáy (assets/tieu3d.js).
   Ảnh chính diện hiện ngay trong lúc tải; máy không có WebGL hay tải hỏng thì trở về chuỗi ảnh xoay.
   Dữ liệu trực tiếp về làm hồ sơ vẽ lại: khung đang xem được dời sang chỗ mới, không tải lại. */
const laTieu3d=u=>/\/assets\/360\/\d+\/mo-hinh\.glb(\?|$)/i.test(u||'');
let tieu3d=null;
function tieu3dStop(){if(tieu3d){tieu3d.stop();tieu3d=null}}
function tieu3dView(st,d,url,title){
  if(tieu3d&&tieu3d.url===url){tieu3d.tha();st.replaceChildren(tieu3d.box);return}
  tieu3dStop();
  const poster=d.spin[0]||firstImg(d)||'',DAU=[['mieng','Miệng'],['than','Thân'],['goc','Đáy']];
  st.innerHTML=`<div class="tieu3d"><div class="t3-khung" tabindex="0" role="group" aria-label="${esc(title)}. Phím ← → để xoay, ↑ ↓ để lật xem miệng và đáy">${poster?`<img src="${esc(imgSrc(poster,1200))}" alt="${esc(title)}" draggable="false" decoding="async">`:''}</div>
    <div class="t3-dau" role="group" aria-label="Chọn phần muốn xem" hidden>${DAU.map(([k,t])=>`<button type="button" data-dau="${k}" aria-pressed="${k==='than'}">${t}</button>`).join('')}</div></div>`;
  const box=st.firstElementChild,k=box.querySelector('.t3-khung'),nut=box.querySelector('.t3-dau');
  let v=null;const o=tieu3d={url,box,tha:()=>v&&v.tha(),stop:()=>{if(v)v.stop();v=null},get v(){return v}};
  // Hỏng ở bước nào cũng về chuỗi ảnh xoay
  const hong=e=>{if(tieu3d!==o)return;console.warn('Không hiện được mô hình 3D, dùng ảnh xoay',e);tieu3dStop();const s=$('stage');if(!s||!s.contains(box))return;
    if(d.spin.length)spinStop=spinView(s,d.spin,title);else{s.innerHTML=poster?mediaHTML(poster,'img',title):'';}
    $('viscap').textContent=d.spin.length?'Góc nhìn 360° · kéo để xoay':''};
  import('./tieu3d.js?v=20261230h').then(m=>{if(tieu3d!==o)return;
    v=m.mount(k,{url,so:d.n,reduce:REDUCE,onReady:()=>{box.classList.add('ok');nut.hidden=false},
      onMove:x=>nut.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.dau===x))});
    return v.ready}).catch(hong);
  nut.onclick=e=>{const b=e.target.closest('[data-dau]');if(b&&v)v.xem(b.dataset.dau)};
  k.onkeydown=e=>{const q={ArrowLeft:[-.18,0],ArrowRight:[.18,0],ArrowUp:[0,-.16],ArrowDown:[0,.16]}[e.key];if(!q||!v||!box.classList.contains('ok'))return;e.preventDefault();v.quay(...q)};
}
function renderDetail(n){
  const i=DATA.findIndex(d=>d.n===n);if(i<0){
    // Cây mới có thể chưa kịp vào bản lưu: đợi Sheet rồi mới báo không tìm thấy
    if(!synced){tieu3dStop();$('v-detail').innerHTML='<div class="wrap"><p class="lede" role="status">Đang mở hồ sơ…</p></div>';setMeta(`Pháp khí số ${pad(n)} — ${CONFIG.site}`);return}
    notFound('số '+n);location.replace('#');return}
  const d=DATA[i],prev=DATA[i-1],next=DATA[i+1],name=dname(d);
  // Ảnh xoay 360° đặt lên đầu: đây là cách xem hiện vật đầy đủ nhất
  const v=links(d.v360)[0]||'';
  // Cây đã có mô hình lật xem được miệng, đáy: ảnh chụp hai đầu (link Drive script thêm vào cột J) không hiện riêng nữa
  const anh=links(d.anh),may=laTieu3d(v)?anh.filter(u=>!driveId(u)):anh;
  const items=(may.length?may:anh).map((u,j)=>({k:'img',u,t:`Ảnh ${j+1}`}));
  if(laTieu3d(v))items.unshift({k:'x3d',u:v,t:'Xoay mọi phía'});
  else if(d.spin.length)items.unshift({k:'spin',u:d.spin[0],t:'Xoay 360°'});
  if(v&&!laTieu3d(v))items.push({k:'v360',u:v,t:'Góc nhìn 360°'});
  const vid=links(d.video)[0]||'';
  // Có thông tin nào thì hiện phần đó, không ghi "chưa có"
  const facts=[['Thể tánh',d.the],['Giải nghĩa',d.giai],['Ứng dụng',d.ung],['Ghi chú',d.note],['Bộ tiêu',d.bo.join(' · ')],['Nhóm chức năng',d.nhom.join(' · ')]].filter(x=>x[1]);
  const docs=[['Ảnh',d.anh],['360°',d.x360],['Kệ',d.ke],['Video',vid]].filter(x=>x[1]);
  $('v-detail').innerHTML=`
  <div class="wrap">
    <nav class="crumbs" aria-label="Vị trí"><span><a href="#danh-muc">Không gian trưng bày</a> &nbsp;/&nbsp; ${esc(label(d))}</span></nav>
    <div class="sheet">
      <header class="dossier head">
        <p class="kind">${esc(label(d))}</p>
        <h1>${esc(name)}</h1>
      </header>
      <section class="visual" aria-label="Tư liệu thị giác">
        <div class="vit" id="stage"></div>
        <div class="vis-bar">${items.length>1?`<div class="thumbs" role="group" aria-label="Chọn góc nhìn">${items.map((m,j)=>m.k==='img'
          ?`<button data-m="${j}" aria-pressed="${j===0}" aria-label="${esc(m.t)}"><img src="${esc(imgSrc(m.u,200))}" alt="" loading="lazy"></button>`
          :`<button class="t360${m.k==='spin'||m.k==='x3d'?' tspin':''}" data-m="${j}" aria-pressed="${j===0}" aria-label="360° · ${esc(m.t.replace(/ ?360°/,''))}"><span>360°</span></button>`).join('')}</div>`:'<span></span>'}
          <span class="vis-cap" id="viscap"></span></div>
      </section>
      ${facts.length||docs.length?`<section class="dossier facts-wrap" aria-label="Hồ sơ">
        ${facts.length?`<dl class="facts">${facts.map(([t,x])=>`<div><dt>${t}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl>`:''}
        ${docs.length?`<p class="docs" aria-label="Tư liệu đã có">${docs.map(x=>`<span class="on">${x[0]}</span>`).join('')}</p>`:''}
      </section>`:''}
    </div>
  </div>
  ${d.ke||vid?`<section class="verse-room" aria-labelledby="t-verse"><div class="wrap">
    <p class="label">${d.ke?'Kệ':'Video'}</p><h2 id="t-verse">${esc(name)}</h2>
    ${d.ke?`<div class="verse" id="verse">${verseHTML(d.ke)}</div><div class="end" aria-hidden="true"></div>`:''}
    ${vid?`<div class="recital"><div class="vid">${mediaHTML(vid,'video','Video · '+name)}</div></div>`:''}
  </div></section>`:''}
  <div class="wrap"><nav class="pager" aria-label="Pháp khí liền kề">
    ${prev?`<a class="prev" href="#${hid(prev.n)}"><span>← Số ${NO(prev)}</span><b>${esc(dname(prev))}</b></a>`:'<span></span>'}
    <a class="home" href="#danh-muc">Toàn bộ pháp khí</a>
    ${next?`<a class="next" href="#${hid(next.n)}"><span>Số ${NO(next)} →</span><b>${esc(dname(next))}</b></a>`:'<span></span>'}
  </nav></div>`;
  const show=j=>{
    const st=$('stage'),cap=$('viscap');
    if(!items.length){tieu3dStop();st.innerHTML=`<div class="void"><i></i><span>Tư liệu hình ảnh đang được thực hiện</span></div>`;cap.textContent='';return}
    if(spinStop){spinStop();spinStop=null}
    const m=items[j],imgs=items.filter(x=>x.k==='img').length;
    if(m.k!=='x3d')tieu3dStop();
    if(m.k==='x3d')tieu3dView(st,d,m.u,`${name}: ${m.t}`);
    else if(m.k==='spin')spinStop=spinView(st,d.spin,`${name}: ${m.t}`);else st.innerHTML=mediaHTML(m.u,m.k,`${name}: ${m.t}`);
    cap.textContent=m.k==='x3d'?'Kéo ngang để xoay · kéo dọc để xem miệng, đáy':m.k==='v360'||m.k==='spin'?'Góc nhìn 360° · kéo để xoay':(imgs>1?`${m.t} / ${imgs}`:'');
    document.querySelectorAll('.thumbs button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.m===j));
  };
  show(0);
  $('v-detail').onclick=e=>{const b=e.target.closest('[data-m]');if(b)show(+b.dataset.m)};
  revealVerse($('verse'));
  rv(document.querySelectorAll('#v-detail .crumbs,#v-detail .head>*,#v-detail .visual,#v-detail .facts>div,#v-detail .docs'));
  setMeta(`${label(d)} · ${name} — ${CONFIG.site}`,[label(d)+' · '+name,d.the,d.giai].filter(Boolean).join('. ')+'.');
}
// Hiện từng dòng kệ một lần khi cuộn tới. Bỏ qua nếu người xem tắt chuyển động.
function revealVerse(el){
  if(!el||!('IntersectionObserver' in window)||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  el.classList.add('reveal');
  // Từng câu rơi xuống khi trang cuộn tới nó
  const io=new IntersectionObserver(es=>{let i=0;es.filter(e=>e.isIntersecting).forEach(e=>{e.target.style.transitionDelay=Math.min(i++,9)*.16+'s';e.target.classList.add('in');io.unobserve(e.target)})},{rootMargin:'0px 0px -8% 0px'});
  el.querySelectorAll('.ln').forEach(l=>io.observe(l));
}

/* ---------- Thư mục Bộ ---------- */
// Hai phần: bộ tiêu (cột N) rồi nhóm chức năng (cột O). Pháp khí thuộc nhiều bộ, nhóm có mặt ở từng nơi. Phần chưa có dữ liệu thì không hiện.
// Thể tánh của từng pháp khí nằm trong phần thông tin của hồ sơ, nên ở đây chỉ dẫn tới hồ sơ.
function renderBo(){
  let k=0;
  const parts=[['Bộ tiêu','bo'],['Nhóm chức năng','nhom']].map(([ten,cot])=>{const m=new Map();
    DATA.forEach(d=>d[cot].forEach(b=>{if(!m.has(b))m.set(b,[]);m.get(b).push(d)}));
    return {ten,cot,gs:[...m].sort((a,b)=>a[0].localeCompare(b[0],'vi')).map(([t,ds])=>({t,ds,i:k++}))}}).filter(p=>p.gs.length);
  $('v-bo').innerHTML=`<div class="wrap">
    <header class="index-head"><p class="eyebrow">Bộ</p><h1 class="title-l" style="margin-top:16px">Bộ tiêu và nhóm chức năng</h1>
    ${k?'':'<p class="lede">Các bộ tiêu và nhóm chức năng sẽ hiện ở đây khi cột N “Bộ” hoặc cột O “Nhóm chức năng” trong bảng tính được điền.</p>'}</header>
    ${k>1?`<div class="bo-pick"><button type="button" class="bo-btn" aria-expanded="false" aria-controls="bo-panel"><span class="lb">Chọn bộ, nhóm</span><span class="now"></span></button>
      <div class="bo-panel" id="bo-panel" hidden><input type="search" aria-label="Tìm theo tên bộ, tên nhóm hoặc tên cây tiêu" placeholder="Tìm tên bộ, nhóm, cây tiêu" autocomplete="off" spellcheck="false">
      ${parts.map(p=>`<div class="bo-list"><p id="bo-l-${p.cot}">${p.ten}</p><ul aria-labelledby="bo-l-${p.cot}">${p.gs.map(({t,ds,i})=>`<li data-i="${i}" data-c="${esc(ds.map(d=>pad(d.n)+' '+dname(d)).join('|'))}"><a href="#bo" data-bo-go="${i}">${esc(t)}<small></small></a></li>`).join('')}</ul></div>`).join('')}
      <p class="none" role="status"></p></div></div>`:''}
    ${parts.map(p=>`<section class="bo-phan" data-phan="${p.cot}" aria-labelledby="bo-p-${p.cot}"><h2 id="bo-p-${p.cot}">${p.ten}</h2>
    ${p.gs.map(({t,ds,i})=>`<section class="bo-group" aria-labelledby="bo-${i}">
      <h3 id="bo-${i}" tabindex="-1">${t.split(/,\s*/).map(esc).join(', <br>')}</h3>
      <ul>${ds.map(d=>`<li><a href="#${hid(d.n)}"><span class="num">${NO(d)}</span><span class="k">${esc(dname(d))}</span>${d.the?`<span class="w">${esc(d.the)}</span>`:''}</a></li>`).join('')}</ul>
    </section>`).join('')}</section>`).join('')}
  </div>`;
  boPick();
  rv(document.querySelectorAll('#v-bo .index-head>*,#v-bo .bo-phan>h2,#v-bo .bo-group h3,#v-bo .bo-group li'));
  setMeta(`Bộ — ${CONFIG.site}`,'Các bộ tiêu và nhóm chức năng của pháp khí trong bộ sưu tập La Quán Tiêu.');
}

// Ô "Chọn bộ": trỏ vào hoặc bấm thì mở danh sách các bộ, gõ để tìm; đi theo trang và ghi tên bộ đang xem.
const PICK={open:false,pin:false,q:''};
function boPick(open=PICK.open){
  const w=$('v-bo').querySelector('.bo-pick');if(!w)return;const pn=w.querySelector('.bo-panel'),q=w.querySelector('input');
  PICK.open=open;if(!open){PICK.pin=false;PICK.q=''}
  pn.hidden=!open;w.querySelector('.bo-btn').setAttribute('aria-expanded',open);if(q.value!==PICK.q)q.value=PICK.q;
  // Bộ trùng tên lên đầu; bộ chỉ có cây trùng tên thì ghi thêm tên cây đó
  const words=fold(PICK.q).split(/\s+/).filter(Boolean),has=x=>words.every(k=>fold(x).includes(k));let n=0;
  pn.querySelectorAll('.bo-list').forEach(box=>{const ul=box.querySelector('ul');[...ul.children].map(l=>{const a=l.querySelector('a'),name=has(a.firstChild.data),c=name?'':l.dataset.c.split('|').find(has)||'';
    l.hidden=!name&&!c;l.toggleAttribute('data-ten',name);n+=!l.hidden;a.querySelector('small').textContent=c.replace(/^\d+ /,'');return[name?0:1,+l.dataset.i,l]}).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).forEach(x=>ul.append(x[2]));
    box.hidden=!ul.querySelector('li:not([hidden])')});
  // Phần có tên trùng đứng trước; chưa gõ gì thì Bộ tiêu rồi Nhóm chức năng
  const hop=[...pn.querySelectorAll('.bo-list')],muc=b=>(b.querySelector('[data-ten]')?0:2)+(b.querySelector('#bo-l-bo')?0:1);
  hop.sort((x,y)=>muc(x)-muc(y)).forEach(b=>pn.insertBefore(b,pn.querySelector('.none')));
  pn.querySelector('.none').textContent=n?'':'Chưa có bộ hay nhóm nào khớp.';boNow();
}
function boNow(){
  const w=$('v-bo').querySelector('.bo-pick');if(!w||$('v-bo').hidden)return;const b=w.getBoundingClientRect(),gs=[...$('v-bo').querySelectorAll('.bo-group')];let on=-1;
  gs.forEach((g,i)=>{if(g.getBoundingClientRect().top<b.bottom+innerHeight*.18)on=i});
  const stuck=b.top<=parseFloat(getComputedStyle(w).top)+1;w.classList.toggle('stuck',stuck);
  const ls=[...w.querySelectorAll('[data-bo-go]')].sort((a,b)=>a.dataset.boGo-b.dataset.boGo);ls.forEach((l,i)=>stuck&&i===on?l.setAttribute('aria-current','true'):l.removeAttribute('aria-current'));
  w.querySelector('.now').textContent=stuck&&on>=0?ls[on].firstChild.data:'';
}
{const box=$('v-bo'),pick=()=>box.querySelector('.bo-pick');let t=0,mute=false;   // mute: vừa đóng bằng Esc hoặc vừa chọn xong, đợi con trỏ rời ra rồi mới mở lại khi trỏ vào
  box.addEventListener('click',e=>{
    if(e.target.closest('.bo-btn')){const o=!(PICK.open&&PICK.pin);boPick(o);PICK.pin=o;return}
    const a=e.target.closest('[data-bo-go]');if(!a)return;e.preventDefault();
    const h=$('bo-'+a.dataset.boGo);mute=true;boPick(false);h.focus({preventScroll:true});h.closest('.bo-group').scrollIntoView({behavior:REDUCE?'auto':'smooth'})});
  box.addEventListener('input',e=>{if(e.target.closest('.bo-panel')){PICK.q=e.target.value;PICK.pin=true;boPick(true)}});
  box.addEventListener('keydown',e=>{const w=pick();if(!w||!w.contains(e.target)||!PICK.open)return;
    if(e.key==='Escape'){e.stopPropagation();mute=true;boPick(false);w.querySelector('.bo-btn').focus()}
    if(e.key==='Enter'&&e.target.matches('input'))(w.querySelector('li[data-ten] a')||w.querySelector('li:not([hidden]) a'))?.click();
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){const x=[w.querySelector('input'),...w.querySelectorAll('li:not([hidden]) a')],i=x.indexOf(e.target);e.preventDefault();x[Math.min(x.length-1,Math.max(0,i+(e.key==='ArrowDown'?1:-1)))].focus()}});
  if(matchMedia('(hover:hover) and (pointer:fine)').matches){
    box.addEventListener('pointerover',e=>{const w=pick();if(!w)return;if(e.target.closest('.bo-btn,.bo-panel')){clearTimeout(t);t=0;if(!PICK.open&&!mute)boPick(true)}
      else if(mute)mute=false;
      else if(PICK.open&&!PICK.pin&&!t)t=setTimeout(()=>{t=0;if(!PICK.pin&&!pick()?.contains(document.activeElement))boPick(false)},260)});
  }
  document.addEventListener('pointerdown',e=>{if(PICK.open&&!pick()?.contains(e.target))boPick(false)});
  box.addEventListener('focusout',e=>{if(PICK.open&&e.relatedTarget&&!pick()?.contains(e.relatedTarget))boPick(false)});
  addEventListener('scroll',boNow,{passive:true});
  addEventListener('hashchange',()=>{if(PICK.open)boPick(false)});}

/* ---------- Kệ: mục lục và trang đọc ----------
   Mục lục nhận ra bài bằng số hiệu, danh xưng và câu mở đầu; bên cạnh là trọn bài đang chọn.
   Mỗi bài có đường dẫn riêng (#ke-003). Máy tính: hai cột. Điện thoại: mục lục trước, chọn bài thì sang trang đọc. */
const KE={q:'',sort:'so',gian:'',n:null,y:0};   // gian: khoảng số hiệu đang lọc, '' là tất cả
const KE_RE=/^#ke(?:-(\d+))?$/,KE_WIDE=matchMedia('(min-width:900px)');
const KE_SORT=[['so','Theo số hiệu'],['ten','Theo tên']];
const keLines=d=>d.ke.split('\n').map(l=>l.trim()).filter(Boolean);
// Vài bài ghi tên cây ở dòng đầu như tựa đề: câu mở đầu và trang đọc bỏ dòng ấy, vì danh xưng đã ở ngay trên
const keText=d=>{const ls=keLines(d),k=s=>fold(s).replace(/[^a-z0-9]+/g,' ').trim();return ls.length>1&&k(ls[0])===k(dname(d))?d.ke.trim().split('\n').slice(1).join('\n').trim():d.ke.trim()};
const keStanzas=d=>keText(d).split(/\n\s*\n/).map(st=>st.split('\n').map(l=>l.trim()).filter(Boolean)).filter(x=>x.length);
const keVerses=d=>keStanzas(d).flat();
// Lọc theo số hiệu: mỗi khoảng 50 số như các gian; chỉ hiện khoảng có bài kệ
const keGian=d=>Math.max(0,Math.ceil(d.n/50)-1);
const keGians=()=>[...new Set(DATA.filter(d=>d.ke).map(keGian))].sort((a,b)=>a-b);
const keGianTen=g=>`${g?pad(g*50+1):'0'}–${pad(g*50+50)}`;
function keList(){
  const words=fold(KE.q).split(/\s+/).filter(Boolean),xs=DATA.filter(d=>d.ke&&(KE.gian===''||keGian(d)===KE.gian)&&words.every(w=>fold([d.n,pad(d.n),dname(d),d.the,d.ke].join(' ')).includes(w)));
  if(KE.sort==='ten')xs.sort((a,b)=>dname(a).localeCompare(dname(b),'vi'));
  return xs;
}
// Dòng dẫn: câu mở đầu; khi đang tìm thì là câu có chữ cần tìm
const keLead=d=>{const ls=keVerses(d),q=fold(KE.q).trim();return q&&ls.find(l=>fold(l).includes(q))||ls[0]||''};
function renderKe(){
  const old=document.activeElement,typing=old&&old.id==='ke-q'?old.selectionStart:-1;
  $('v-ke').innerHTML=`<div class="ke-room">
      <nav class="ke-toc" aria-label="Mục lục các bài kệ">
        <div class="ke-tools"><h1 class="title-l">Những bài kệ</h1>
          <select id="ke-sort" aria-label="Sắp xếp">${KE_SORT.map(([k,t])=>`<option value="${k}"${k===KE.sort?' selected':''}>${t}</option>`).join('')}</select>
          <label class="search"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6"/><path d="M13 13l5 5"/></svg>
          <input id="ke-q" type="search" placeholder="Tìm tên hoặc một câu kệ" aria-label="Tìm bài kệ" autocomplete="off" spellcheck="false" value="${esc(KE.q)}"></label>
          <div class="ke-gian" role="group" aria-label="Lọc theo số hiệu">${['',...keGians()].map(g=>`<button type="button" data-gian="${g}" aria-pressed="${g===KE.gian}">${g===''?'Tất cả':keGianTen(g)}</button>`).join('')}</div></div>
        <ol class="ke-list" id="ke-list"></ol><div class="ke-none"><p role="status"></p><button type="button" class="go" data-ke-xoa>Xem tất cả bài kệ</button></div>
      </nav>
      <article class="ke-read" id="ke-read" aria-labelledby="ke-name"></article>
  </div>`;
  if(typing>=0){const q=$('ke-q');q.focus({preventScroll:true});q.setSelectionRange(typing,typing)}
  keDraw();kePick(true);
  rv(document.querySelectorAll('#v-ke .ke-tools h1,#v-ke .ke-list li'));
}
function keDraw(){
  const xs=keList();
  $('ke-list').innerHTML=xs.map(d=>`<li><a href="#ke-${pad(d.n)}" data-ke="${d.n}"${d.n===KE.n?' aria-current="true"':''}><span class="no">${NO(d)}</span><span class="nm">${esc(dname(d).replace(/\([^()]*\)$/,m=>m.replace(/ /g,'\u00a0')))}</span><span class="kl">${esc(keLead(d))}</span>${d.video?'<small>Video</small>':''}</a></li>`).join('');
  const none=$('v-ke').querySelector('.ke-none');none.classList.toggle('co',!xs.length);none.firstChild.textContent=xs.length?'':'Chưa có bài kệ nào khớp.';
  $('v-ke').querySelectorAll('[data-gian]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.gian===String(KE.gian)));
  keNav();
}
// Bài trước, bài sau theo đúng thứ tự đang xếp trong mục lục
function keNav(){
  const el=$('ke-read').querySelector('.ke-nav');if(!el)return;
  let xs=keList();if(!xs.some(d=>d.n===KE.n)){const {q,gian}=KE;KE.q=KE.gian='';xs=keList();Object.assign(KE,{q,gian})}
  const i=xs.findIndex(d=>d.n===KE.n),a=(d,c,t)=>d?`<a class="${c}" href="#ke-${pad(d.n)}"><span>${t(NO(d))}</span><b>${esc(dname(d))}</b></a>`:'<i></i>';
  el.innerHTML=a(xs[i-1],'prev',n=>`← Số ${n}`)+'<a class="home" href="#ke">Mục lục</a>'+a(xs[i+1],'next',n=>`Số ${n} →`);
}
/* Nghe cây tiêu này: các bản trong trang NgheTieu thổi bằng chính cây tiêu ấy, rồi tới video của bài kệ (cột K).
   Khung phát chỉ tải khi bấm; mỗi lúc một bản. Bấm lần nữa, sang bài khác hoặc rời trang thì dừng. */
function keNghe(d){
  const nhac=MUSIC.filter(r=>r[2]&&fluteOf(r[5])===d),xs=nhac.map(r=>[r[2],trackName(r)]),vid=links(d.video)[0];
  if(vid)xs.push([vid,'Video bài kệ']);
  return xs.length?`<h3>${nhac.length?'Nghe cây tiêu này':'Xem và nghe'}</h3><ul>${xs.map(([u,t])=>`<li><button type="button" data-ke-play="${esc(u)}" aria-expanded="false"><i>${PI.play}</i><span>${esc(t)}</span><small>Phát</small></button><div class="khung${/\/shorts\//.test(u)?' doc':''}"></div></li>`).join('')}</ul>`:'';
}
function kePlay(b){
  const mine=playing&&playing.b===b;musicStop();if(mine)return;
  const u=b.dataset.kePlay,t=b.querySelector('span').textContent,box=b.nextElementSibling;
  const set=on=>{b.setAttribute('aria-expanded',on);b.querySelector('i').innerHTML=on?PI.stop:PI.play;b.querySelector('small').textContent=on?'Dừng':'Phát'};
  playing={b,box,html:'',off:()=>set(false)};set(true);
  box.innerHTML=mediaHTML(u,'video',t+' · '+$('ke-name').textContent).replace('?rel=0','?rel=0&autoplay=1&playsinline=1');
}
// Mở bài theo đường dẫn. first: vừa vào trang Kệ (không giành tiêu điểm)
function kePick(first){
  const m=location.hash.match(KE_RE),asked=m&&m[1]!==undefined?DATA.find(d=>d.ke&&d.n===+m[1]):null,box=$('v-ke');
  const d=asked||(first?null:DATA.find(x=>x.ke&&x.n===KE.n))||keList()[0]||DATA.find(x=>x.ke);
  box.classList.toggle('reading',!!asked);
  setMeta(`${asked?dname(asked)+' · ':''}Kệ — ${CONFIG.site}`,asked?`Bài kệ của ${dname(asked)}: ${keVerses(asked).slice(0,2).join(', ')}.`:'Những bài kệ gắn với các pháp khí trong bộ sưu tập La Quán Tiêu.');
  if(!d){$('ke-read').innerHTML='';return}
  if(playing&&(d.n!==KE.n||!asked&&!KE_WIDE.matches))musicStop();
  if(first||d.n!==KE.n){
    KE.n=d.n;
    const facts=[['Thể tánh',d.the],['Giải nghĩa',d.giai],['Ứng dụng',d.ung],['Bộ tiêu',d.bo.join(' · ')],['Nhóm chức năng',d.nhom.join(' · ')]].filter(x=>x[1]);
    // Tên có phần trong ngoặc, như “(Shaku Hachi)”: phần ấy xuống dòng, chữ nhỏ
    const ten=esc(dname(d)).replace(/\s*(\([^()]*\))$/,' <small>$1</small>');
    $('ke-read').innerHTML=`<a class="ke-back" href="#ke"><span aria-hidden="true">←</span> Mục lục</a>
      <header><p class="no">${NO(d)}</p><h2 id="ke-name" tabindex="-1">${ten}</h2></header>
      <div class="verse">${verseHTML(keText(d))}</div>
      <section class="ke-nghe" aria-label="Nghe và xem">${keNghe(d)}</section>
      <section class="ke-hoso" aria-label="Pháp khí">${facts.length?`<dl class="facts">${facts.map(([t,x])=>`<div><dt>${t}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl>`:''}
        <a class="go" href="#${hid(d.n)}">Mở hồ sơ pháp khí</a></section>
      <nav class="pager ke-nav" aria-label="Bài kệ liền kề"></nav>`;
    $('ke-read').classList.toggle('still',quiet);
    keNav();if(!quiet)revealVerse($('ke-read').querySelector('.verse'));
  }
  const ul=$('ke-list');ul.querySelectorAll('a').forEach(a=>+a.dataset.ke===d.n?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current'));
  const on=ul.querySelector('[aria-current]');
  if(on&&KE_WIDE.matches){const a=on.getBoundingClientRect(),b=ul.getBoundingClientRect();if(a.top<b.top||a.bottom>Math.min(b.bottom,innerHeight)-8)ul.scrollTop+=a.top-b.top-(Math.min(b.bottom,innerHeight)-b.top-a.height)/2}
  if(first)return;
  if(!KE_WIDE.matches)scrollTo({top:asked?0:KE.y,behavior:'instant'});
  else{const y=$('ke-read').getBoundingClientRect().top-MAST.offsetHeight;if(y<0)scrollBy({top:y,behavior:'instant'})}
  if(asked&&!ul.contains(document.activeElement)||asked&&!KE_WIDE.matches)$('ke-name').focus({preventScroll:true});
  else if(!asked&&!KE_WIDE.matches)on?.focus({preventScroll:true});
}
// Điện thoại: nhớ chỗ đang đứng trong mục lục để quay lại đúng chỗ
$('v-ke').addEventListener('click',e=>{if(e.target.closest('.ke-list a'))KE.y=scrollY});
$('v-ke').addEventListener('input',e=>{if(e.target.id==='ke-q'){KE.q=e.target.value;keDraw()}});
$('v-ke').addEventListener('change',e=>{if(e.target.id==='ke-sort'){KE.sort=e.target.value;keDraw()}});
$('v-ke').addEventListener('click',e=>{
  const g=e.target.closest('[data-gian]'),p=e.target.closest('[data-ke-play]');
  if(p)return kePlay(p);
  if(g){KE.gian=g.dataset.gian===''?'':+g.dataset.gian;keDraw();$('ke-list').scrollTop=0}
  if(e.target.closest('[data-ke-xoa]')){KE.q=KE.gian='';$('ke-q').value='';keDraw();$('ke-q').focus({preventScroll:true})}
});
// Phím ← → sang bài kề, khi không gõ chữ, không mở hộp thoại
document.addEventListener('keydown',e=>{
  if(current!=='v-ke'||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  if(e.target.closest('input,select,textarea,dialog,.lq-head')||document.querySelector('dialog[open]')||!$('ke-read').offsetParent)return;
  const a=$('ke-read').querySelector(e.key==='ArrowLeft'?'.ke-nav .prev':'.ke-nav .next');if(a){e.preventDefault();a.click()}
});

/* ---------- Nghe tiêu: các bản nhạc trên YouTube ----------
   Dữ liệu: trang "NgheTieu" của bảng tính, mỗi dòng [phần, tên bài, link, giới thiệu, lời, số hiệu pháp khí, Thầy gợi ý].
   Bốn phần có sẵn, chỉ hiện khi có bài; mọi tên phần khác trong Sheet tự thành một phần mới ở cuối trang.
   Mục "Nghe tiêu" trên menu chỉ hiện khi đã có ít nhất một bản nhạc. */
const MUSIC_GROUPS=[['bai-hat','Bài hát Thầy sáng tác cùng tiêu'],['tieu-thien','Các bản tiêu thiền'],['dang-tieu','Dâng tiêu'],['noi-luc','Các bản nội lực']];
const kieuNhac=r=>[hoaTen(r[0]),hoaTen(r[1]),r[2],hoaCau(r[3]),hoaCau(r[4]),hoaTen(r[5]),r[6]];
let MUSIC=(window.TIEU_NHAC||[]).map(kieuNhac),musicDrawn='';
function musicGroups(){
  const m=new Map(MUSIC_GROUPS.map(([k,t])=>[k,{t:hoaTen(t),xs:[]}]));
  // Chỉ nhận đúng tên phần có sẵn (tên ngắn trong Sheet hoặc tên đầy đủ trên web); tên khác thành phần mới
  const slug=s=>fold(s).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  MUSIC.forEach(r=>{const s=slug(r[0]),own=MUSIC_GROUPS.find(([k,t])=>s===k||s===slug(t)),k=own?own[0]:r[0]?s||'khac':'bai-hat';
    if(!m.has(k))m.set(k,{t:r[0],xs:[]});m.get(k).xs.push(r)});
  return [...m].map(([k,g])=>({id:'nghe-tieu-'+k,...g}));
}
const ytList=u=>/youtu/.test(u)?(u.match(/[?&]list=([\w-]+)/)||[])[1]:'';
// Cột F ghi số hiệu ("12") hoặc danh xưng ("Thủy Liên Tiêu", "Shaku Hachi - Tú Ban Tiêu").
// Chỉ nối khi đúng nguyên tên trong Sheet1, kể cả dấu; không đoán tên gần giống. Chỉ bỏ qua hoa thường và chỗ đặt dấu thanh (Thủy = Thuỷ).
const TONE=/[\u0300\u0301\u0303\u0309\u0323]/g;
const nameKey=s=>String(s).replace(/\(.*$/,'').normalize('NFD').toLowerCase().split(/\s+/).filter(Boolean).map(w=>w.replace(TONE,'')+(w.match(TONE)||[]).join('')).join(' ');
function fluteOf(s){
  if(!s)return null;if(/^\d+$/.test(s))return byN(+s)||null;
  const qs=[s,...s.split(/\s+[-–—]\s+/)].map(nameKey).filter(Boolean);
  return DATA.find(d=>qs.includes(nameKey(d.name)))||null;
}
// Ngoài thẻ chỉ hiện lời giới thiệu ngắn. Chữ dài (trên 2 dòng hoặc 160 ký tự) thu vào mục bấm mở, dù điền ở cột nào.
const longText=s=>s.length>160||s.split('\n').filter(x=>x.trim()).length>2;
const foldHTML=(t,s)=>`<details><summary>${t}</summary><p>${esc(s)}</p></details>`;
/* Riêng của từng người nghe: bài yêu thích và số lần nghe, chỉ lưu trong trình duyệt của họ, không gửi đi đâu.
   Khoá là mã video (hoặc danh sách phát), nên đổi tên bài hay đổi thứ tự dòng trong Sheet không làm mất. */
const store=(k,d)=>{let v=d;try{const x=JSON.parse(localStorage.getItem(k));if(x&&Array.isArray(x)===Array.isArray(d)&&typeof x==='object')v=x}catch(e){}
  return {get v(){return v},set v(x){v=x;try{localStorage.setItem(k,JSON.stringify(x))}catch(e){}}}};
const FAV=store('tieu-yeu-thich',[]),HEARD=store('tieu-luot-nghe',{});
const trackKey=r=>ytId(r[2])||ytList(r[2])||r[2],heardOf=r=>+HEARD.v[trackKey(r)]||0;
const favHTML=(k,ten)=>`<button type="button" class="fav" data-fav="${esc(k)}" aria-pressed="${FAV.v.includes(k)}" aria-label="Yêu thích: ${esc(ten)}" title="Yêu thích"><svg width="20" height="20" viewBox="0 0 20 20" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M10 16.5S3 12.6 3 7.8A3.7 3.7 0 0 1 10 6a3.7 3.7 0 0 1 7 1.8c0 4.8-7 8.7-7 8.7z"/></svg></button>`;
document.addEventListener('click',e=>{const b=e.target.closest('[data-fav]');if(!b)return;const k=b.dataset.fav,on=!FAV.v.includes(k);
  FAV.v=on?[...FAV.v,k]:FAV.v.filter(x=>x!==k);
  document.querySelectorAll('[data-fav]').forEach(x=>{if(x.dataset.fav===k)x.setAttribute('aria-pressed',on)})});
// Phần chỉ giới thiệu tiếng của một cây tiêu có thể để trống tên bài: lấy danh xưng cây tiêu làm tên
const trackName=r=>{if(r[1])return r[1];const d=fluteOf(r[5]);return d?dname(d):r[5]};
function trackHTML(r,song){
  const [,,u,gt,loi,so]=r,ten=trackName(r),y=ytId(u),d=fluteOf(so);
  return `<article class="track">
    <div class="track-vid"><button type="button" data-play="${esc(u)}" aria-label="Phát: ${esc(ten)}">${y?`<img src="https://i.ytimg.com/vi/${esc(y)}/hqdefault.jpg" alt="" loading="lazy" decoding="async">`:''}<span class="track-play" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor"><path d="M6 3.5v13l11-6.5z"/></svg></span></button></div>
    <div class="track-h"><h3>${esc(ten)}</h3>${favHTML(trackKey(r),ten)}</div>
    ${gt&&!longText(gt)?`<p class="track-gt">${esc(gt)}</p>`:''}
    ${d?`<a class="track-tieu" href="#${hid(d.n)}">${esc(label(d))}${r[1]?': '+esc(dname(d)):''}</a>`:r[1]&&so&&!/^\d+$/.test(so)?`<p class="track-gt">${esc(so)}</p>`:''}
    ${gt&&longText(gt)?foldHTML(song&&!loi?'Lời bài hát':'Giới thiệu',gt):''}
    ${loi?foldHTML('Lời bài hát',loi):''}
  </article>`;
}
function renderMusic(){
  setMeta(`Nghe tiêu — ${CONFIG.site}`,'Các bài hát TS. Trịnh Thắng sáng tác cùng tiêu, các bản tiêu thiền và các bản nội lực.');
  // Dữ liệu không đổi thì không vẽ lại, để không ngắt bản nhạc đang phát
  const key=JSON.stringify([MUSIC,DATA.map(d=>d.n+d.name)]);if(key===musicDrawn)return;musicDrawn=key;
  const gs=musicGroups().filter(g=>g.xs.length||!MUSIC.length);
  $('v-nghe').innerHTML=`<div class="wrap">
    <header class="index-head"><p class="eyebrow">Nghe tiêu</p><h1 class="title-l" style="margin-top:16px">Tiếng tiêu của Thầy</h1>
    <canvas class="nghe-wave" aria-hidden="true"></canvas>
    <nav class="bo-toc" aria-label="Các phần">${gs.map(g=>`<a href="#${g.id}">${esc(g.t)}<small>${g.xs.length}</small></a>`).join('')}</nav>
    ${MUSIC.length?'<a class="cta" href="#phong-nghe">Vào phòng nghe</a>':''}</header>
    ${gs.map(g=>`<section class="bo-group" id="${g.id}" aria-labelledby="${g.id}-t">
      <h2 id="${g.id}-t">${esc(g.t)}<small>${g.xs.length}</small></h2>
      ${g.xs.length?`<div class="tracks">${g.xs.map(r=>trackHTML(r,g.id==='nghe-tieu-bai-hat')).join('')}</div>`:`<p class="track-none">${NONE}</p>`}
    </section>`).join('')}
  </div>`;
  rv(document.querySelectorAll('#v-nghe .index-head>*,#v-nghe .bo-group h2,#v-nghe .track'));
}
// Khung YouTube chỉ tải khi bấm phát; mỗi lúc chỉ phát một bản, rời trang thì dừng.
let playing=null;
// Ảnh bìa không tải được: bỏ ảnh, giữ khung và nút phát
$('v-nghe').addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.remove()},true);
function musicStop(){if(!playing)return;playing.box.innerHTML=playing.html;playing.off?.();playing=null}
$('v-nghe').addEventListener('click',e=>{
  const b=e.target.closest('[data-play]');if(!b)return;
  musicStop();
  const box=b.parentElement,u=b.dataset.play,y=ytId(u),l=ytList(u),title=box.parentElement.querySelector('h3').textContent;
  playing={box,html:box.innerHTML};
  const src=y?`${y}?rel=0&autoplay=1`:l?`videoseries?list=${l}&autoplay=1`:'';
  box.innerHTML=src?`<iframe src="https://www.youtube-nocookie.com/embed/${esc(src)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="${esc(title)}"></iframe>`:mediaHTML(u,'video',title);
  box.querySelector('iframe,a')?.focus();
});

/* ---------- Phòng nghe: nghe lần lượt các bản trong một phần ----------
   #phong-nghe: chọn phần; #phong-nghe-tieu-thien…: vào phòng của phần đó. Đầu và chân trang được ẩn (site.css).
   Ba khu vực: video · thông tin và lời · điều khiển. Khung video giữ nguyên cỡ và chỗ khi đổi bài.
   Trình phát YouTube luôn hiện (quy định của YouTube), điều khiển qua iframe_api. Không tải được iframe_api thì
   ẩn các nút cần nó (lớp no-api); người nghe dùng nút có sẵn trên khung YouTube và nút Trước, Sau của phòng. */
let room=null,ytApi=null;
const ROOM_RE=/^#phong-nghe(-|$)/,roomHash=g=>g.id.replace('nghe-tieu','phong-nghe');
function loadYT(){
  return ytApi||(ytApi=new Promise((ok,no)=>{
    if(window.YT&&window.YT.Player)return ok();
    window.onYouTubeIframeAPIReady=ok;
    const s=document.createElement('script');s.src='https://www.youtube.com/iframe_api';
    s.onerror=()=>{ytApi=null;s.remove();no(new Error('iframe_api'))};document.head.appendChild(s)}));
}
const PN=s=>$('v-phong').querySelector(s),PNA=s=>$('v-phong').querySelectorAll(s);
const pnIco=d=>`<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const PI={play:pnIco('<path fill="currentColor" d="M6 3.5v13l11-6.5z"/>'),pause:pnIco('<path d="M7 4v12M13 4v12" stroke-width="2.5"/>'),
  stop:pnIco('<path fill="currentColor" d="M5.5 5.5h9v9h-9z"/>'),prev:pnIco('<path fill="currentColor" d="M16 4v12l-9-6z"/><path d="M4.5 4v12"/>'),next:pnIco('<path fill="currentColor" d="M4 4v12l9-6z"/><path d="M15.5 4v12"/>'),
  vol:pnIco('<path d="M3 7.5v5h3l4 3.5V4L6 7.5zM13 7.5a3.5 3.5 0 0 1 0 5M15 5a7 7 0 0 1 0 10"/>'),mute:pnIco('<path d="M3 7.5v5h3l4 3.5V4L6 7.5zM13 8l4 4M17 8l-4 4"/>')};
const mmss=t=>{t=Math.max(0,Math.floor(t||0));const h=Math.floor(t/3600),m=Math.floor(t/60)%60,x=String(t%60).padStart(2,'0');return h?`${h}:${String(m).padStart(2,'0')}:${x}`:`${m}:${x}`};
// Các lối nghe thêm, đứng trước các phần: Thầy gợi ý (từ Sheet), yêu thích và nghe nhiều (riêng người nghe)
const ROOM_OWN=/-(yeu-thich|nghe-nhieu)$/;
function roomExtras(){
  const top=MUSIC.filter(r=>heardOf(r)>=2).sort((a,b)=>heardOf(b)-heardOf(a)).slice(0,10);
  return [{id:'nghe-tieu-thay-goi-y',t:'Bản Thầy gợi ý',xs:MUSIC.filter(r=>r[6])},
    {id:'nghe-tieu-yeu-thich',t:'Bài yêu thích',xs:FAV.v.map(k=>MUSIC.find(r=>trackKey(r)===k)).filter(Boolean)},
    {id:'nghe-tieu-nghe-nhieu',t:'Bài bạn nghe nhiều',xs:top}].filter(g=>g.xs.length);
}
const roomTop=()=>`<div class="pn-top"><p>Phòng nghe</p><a href="#nghe-tieu">Rời phòng</a></div>`;
function renderRoom(){
  const el=$('v-phong'),ex=roomExtras(),ps=musicGroups().filter(g=>g.xs.length),gs=[...ex,...ps],g=gs.find(x=>'#'+roomHash(x)===location.hash);
  setMeta(`${g?g.t+' · ':''}Phòng nghe — ${CONFIG.site}`,'Phòng nghe tiêu: nghe lần lượt từng bản trong không gian tĩnh.');
  // Đang nghe mà bỏ tim hết hay thứ tự nghe nhiều đổi: phòng đang mở giữ nguyên danh sách của nó
  if(room&&ROOM_OWN.test(room.id)&&'#'+roomHash(room)===location.hash){room.xs=room.xs.map(r=>MUSIC.find(x=>trackKey(x)===trackKey(r))||r);roomInfo();return}
  if(!g){
    roomStop();
    const ul=xs=>`<ul>${xs.map(x=>`<li><a href="#${roomHash(x)}"><b>${esc(x.t)}</b><span>${x.xs.length} bản</span></a></li>`).join('')}</ul>`;
    el.innerHTML=`<div class="pn">${roomTop()}
      <div class="pn-door"><h1 class="title-l" tabindex="-1">Phòng nghe tiêu</h1>
      ${gs.length?`<p class="lede">Chọn một phần để bắt đầu nghe.</p>${ex.length?ul(ex)+'<h2>Theo phần</h2>':''}${ul(ps)}${FAV.v.length||Object.keys(HEARD.v).length?`<p class="pn-note">Bài yêu thích và số lần nghe chỉ lưu trong trình duyệt này.${Object.keys(HEARD.v).length?' <button type="button" data-pn-clear>Xoá số lần nghe</button>':''}</p>`:''}`:`<p class="lede">${NONE}</p>`}</div></div>`;
    return;
  }
  // Dữ liệu trực tiếp về khi đang nghe: chỉ cập nhật chữ, không động tới trình phát
  if(room&&room.id===g.id){
    const u=room.xs[room.i][2],i=g.xs.findIndex(r=>r[2]===u);
    if(i>=0){room.xs=g.xs;room.i=i;roomInfo();return}
  }
  roomStop();
  const btn=(k,label,ico,cls='')=>`<button type="button" class="pn-ico ${cls}" data-pn="${k}" aria-label="${label}">${ico}</button>`;
  el.innerHTML=`<div class="pn">${roomTop()}
    <div class="pn-stage"><div class="pn-vid"></div>
      <div class="pn-side"><div class="pn-head"><div aria-live="polite"><h1></h1><p class="pn-sub"></p><p class="pn-msg"></p></div><span class="pn-fav"></span></div><div class="pn-text" tabindex="0" role="region" aria-label="Lời"></div></div></div>
    <div class="pn-bar" role="group" aria-label="Điều khiển">
      <div class="pn-main">${btn('-1','Bài trước',PI.prev)}${btn('play','Phát',PI.play,'pn-play pn-api')}${btn('1','Bài tiếp theo',PI.next)}</div>
      <div class="pn-seek pn-api"><span class="pn-t">0:00</span><input type="range" min="0" max="0" step="1" value="0" disabled aria-label="Vị trí trong bài"><span class="pn-d">0:00</span></div>
      <div class="pn-vol pn-api">${btn('mute','Tắt tiếng',PI.vol)}<input type="range" min="0" max="100" step="1" value="100" aria-label="Âm lượng"></div>
      <div class="pn-more"><button type="button" data-pn="list" aria-haspopup="dialog">Danh sách</button><button type="button" data-pn="calm">Tĩnh tâm</button></div></div>
    <div class="pn-calmbar" role="group" aria-label="Chế độ tĩnh tâm"><p></p>${btn('play','Phát',PI.play,'pn-api')}<button type="button" data-pn="uncalm">Hiện lại phòng</button></div>
    <dialog class="pn-list" aria-labelledby="pn-list-t"><div class="pn-list-h"><h2 id="pn-list-t">${esc(g.t)}</h2><button type="button" data-pn="close">Đóng</button></div><ol></ol>
      ${gs.length>1?`<p>Phần khác</p><ul>${gs.filter(x=>x!==g).map(x=>`<li><a href="#${roomHash(x)}">${esc(x.t)}</a></li>`).join('')}</ul>`:''}</dialog></div>`;
  room={id:g.id,t:g.t,xs:g.xs,i:0,yt:null,token:null,drag:false,timer:setInterval(roomTick,500)};
  roomPlay(0);
}
function roomInfo(){
  const r0=room.xs[room.i],[,,,gt,loi,so]=r0,ten=trackName(r0),d=fluteOf(so),n=room.xs.length;
  PN('h1').textContent=PN('.pn-calmbar p').textContent=ten;
  const fk=trackKey(room.xs[room.i]);if(PN('.pn-fav').dataset.k!==fk){PN('.pn-fav').dataset.k=fk;PN('.pn-fav').innerHTML=favHTML(fk,ten)}
  PN('.pn-sub').innerHTML=[`Bản ${room.i+1} trên ${n}`,d?`<a href="#${hid(d.n)}">${esc(r0[1]?dname(d):label(d))}</a>`:r0[1]&&so&&!/^\d+$/.test(so)?esc(so):''].filter(Boolean).join('<i aria-hidden="true">·</i>');
  // Giới thiệu ngắn và lời cùng nằm trong khung cuộn; không có gì thì không hiện khung
  const box=PN('.pn-text'),html=[gt&&!longText(gt)?`<p class="pn-gt">${esc(gt)}</p>`:'',loi?`<p>${esc(loi)}</p>`:'',gt&&longText(gt)?`<p>${esc(gt)}</p>`:''].join('');
  box.hidden=!html;if(room.html!==html){room.html=html;box.innerHTML=html;box.scrollTop=0}
  PN('[data-pn="-1"]').setAttribute('aria-disabled',room.i===0);PN('[data-pn="1"]').setAttribute('aria-disabled',room.i===n-1);
  PN('ol').innerHTML=room.xs.map((r,i)=>`<li><button type="button" data-pn-i="${i}"${i===room.i?' aria-current="true"':''}>${esc(trackName(r))}${i===room.i?'<small>Đang nghe</small>':/nghe-nhieu$/.test(room.id)?`<small>${heardOf(r)} lần</small>`:''}</button></li>`).join('');
}
// Đồng bộ nút và thanh trượt theo trình phát, kể cả khi người nghe bấm ngay trên khung YouTube
function roomState(on){
  PNA('[data-pn=play]').forEach(b=>{if(b.dataset.on===String(on))return;b.dataset.on=on;b.innerHTML=on?PI.pause:PI.play;b.setAttribute('aria-label',on?'Tạm dừng':'Phát')});
}
function pnFill(r){r.style.setProperty('--v',(r.max>0?r.value/r.max*100:0)+'%')}
function roomTime(t,d){
  const r=PN('.pn-seek input');r.max=Math.floor(d||0);r.disabled=!d;r.value=t;pnFill(r);
  r.setAttribute('aria-valuetext',`${mmss(t)} trên ${mmss(d)}`);PN('.pn-t').textContent=mmss(t);PN('.pn-d').textContent=mmss(d);
}
function roomVol(v,m){
  const r=PN('.pn-vol input'),b=PN('[data-pn=mute]');r.value=m?0:v;pnFill(r);
  const k=String(!!m||v===0);if(b.dataset.on!==k){b.dataset.on=k;b.innerHTML=k==='true'?PI.mute:PI.vol;b.setAttribute('aria-label',k==='true'?'Bật tiếng':'Tắt tiếng')}
}
function roomTick(){
  if(!room||!room.yt)return;const y=room.yt,now=performance.now();
  // Một lần nghe: phát thật đủ 30 giây (bài ngắn: nửa bài); tua không tính, mỗi lượt mở bài tính một lần
  if(y.getPlayerState()===1&&!room.counted){room.heard+=Math.min(5000,now-room.at);const d=y.getDuration()||0;
    if(d&&room.heard>=Math.min(30,d/2)*1000){room.counted=true;const r=room.xs[room.i];HEARD.v={...HEARD.v,[trackKey(r)]:heardOf(r)+1}}}
  room.at=now;
  if(!room.drag)roomTime(y.getCurrentTime()||0,y.getDuration()||0);
  if(!room.volDrag)roomVol(y.getVolume(),y.isMuted());
}
const pnSaved=()=>{try{const v=localStorage.getItem('tieu-am-luong');return v===null?null:+v}catch(e){return null}};
function roomPlay(i){
  const box=PN('.pn-vid'),msg=PN('.pn-msg');
  room.i=i;room.heard=0;room.counted=false;room.at=performance.now();room.drag=false;msg.textContent='';roomInfo();roomTime(0,0);roomState(false);
  const u=room.xs[i][2],y=ytId(u),l=y?'':ytList(u),title=trackName(room.xs[i]);
  room.list=!!l;
  // Cùng một trình phát cho các bài sau: trình duyệt điện thoại vẫn cho tự phát
  if(room.yt&&y){room.yt.loadVideoById(y);box.querySelector('iframe').title=title;return}
  room.yt=null;const token=room.token={};PN('.pn').classList.toggle('no-api',!y&&!l);
  if(!y&&!l){box.innerHTML=mediaHTML(u,'video',title);return}
  box.innerHTML=`<iframe src="https://www.youtube-nocookie.com/embed/${esc(y?y+'?':'videoseries?list='+l+'&')}rel=0&playsinline=1&autoplay=1&enablejsapi=1&origin=${encodeURIComponent(location.origin)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="${esc(title)}"></iframe>`;
  const fr=box.firstElementChild,mine=()=>room&&room.token===token;
  loadYT().then(()=>{
    if(!mine())return;
    new window.YT.Player(fr,{events:{
      onReady:e=>{if(!mine())return;room.yt=e.target;const v=pnSaved();if(v!==null)e.target.setVolume(v);roomTick()},
      onStateChange:e=>{
        if(!mine())return;
        roomState(e.data===1||e.data===3);roomTick();   // 1 đang phát, 3 đang tải thêm, 0 hết bài
        if(e.data!==0)return;
        room.heard=0;room.counted=false;   // nghe lại từ đầu tính lượt mới
        if(room.list){const p=e.target.getPlaylist()||[];if(e.target.getPlaylistIndex()<p.length-1)return}
        if(room.i<room.xs.length-1)roomPlay(room.i+1);else msg.textContent=`Đã hết phần “${room.t}”.`},
      onError:()=>{if(!mine())return;roomState(false);roomCalm(false);msg.innerHTML=`Video này không phát được ở đây. <a href="${esc(room.xs[room.i][2])}" target="_blank" rel="noopener">Mở trên YouTube</a>`}
    }});
  }).catch(()=>{if(mine())PN('.pn').classList.add('no-api')});
}
function roomToggle(){const y=room&&room.yt;if(!y)return;const s=y.getPlayerState();if(s===1||s===3)y.pauseVideo();else{PN('.pn-msg').textContent='';y.playVideo()}}
/* Chế độ tĩnh tâm: ẩn mọi thứ trừ video, tên bài nhỏ và nút trở lại. Video giữ nguyên cỡ, chỉ trượt vào giữa. */
function roomShift(){
  const v=PN('.pn-vid');if(!v)return;const st=v.parentElement;
  v.style.setProperty('--dx',PN('.pn').classList.contains('pn-calm')?(st.offsetWidth-v.offsetWidth)/2-(v.offsetLeft-st.offsetLeft)+'px':'0px');
}
function roomCalm(on){
  const p=PN('.pn');if(!p||p.classList.contains('pn-calm')===on)return;
  p.classList.toggle('pn-calm',on);roomShift();if(innerWidth<=900)window.scrollTo(0,0);
  PN(on?'[data-pn=uncalm]':'[data-pn=calm]').focus({preventScroll:true});
}
window.addEventListener('resize',()=>{if(room)roomShift()});
function roomStop(){if(!room)return;clearInterval(room.timer);room=null;$('v-phong').innerHTML=''}
$('v-phong').addEventListener('click',e=>{
  const dlg=PN('dialog');
  if(e.target.closest('[data-pn-clear]')){HEARD.v={};renderRoom();PN('.pn-door h1').focus();return}
  if(dlg&&e.target===dlg){dlg.close();return}
  const b=e.target.closest('button');if(!b||!room)return;
  if(b.dataset.pnI){dlg.close();if(+b.dataset.pnI!==room.i)roomPlay(+b.dataset.pnI);return}
  const k=b.dataset.pn,y=room.yt;if(!k)return;
  if(k==='list')dlg.showModal();else if(k==='close')dlg.close();
  else if(k==='calm'||k==='uncalm')roomCalm(k==='calm');
  else if(k==='play')roomToggle();
  else if(k==='mute'){if(!y)return;
    // isMuted() của YouTube cập nhật chậm: hiện ngay trạng thái mới
    if(y.isMuted()||y.getVolume()===0){y.unMute();const v=y.getVolume()||50;y.setVolume(v);roomVol(v,false)}else{y.mute();roomVol(0,true)}}
  else if(b.getAttribute('aria-disabled')!=='true')roomPlay(room.i+ +k);
});
$('v-phong').addEventListener('input',e=>{
  const r=e.target;if(!room||r.type!=='range')return;pnFill(r);
  if(r.closest('.pn-seek')){room.drag=true;PN('.pn-t').textContent=mmss(r.value);r.setAttribute('aria-valuetext',`${mmss(r.value)} trên ${mmss(r.max)}`)}
  else if(room.yt){room.volDrag=true;const v=+r.value;if(v&&room.yt.isMuted())room.yt.unMute();room.yt.setVolume(v)}
});
$('v-phong').addEventListener('change',e=>{
  const r=e.target;if(!room||r.type!=='range')return;
  if(r.closest('.pn-seek')){room.drag=false;if(room.yt)room.yt.seekTo(+r.value,true)}
  else{room.volDrag=false;try{localStorage.setItem('tieu-am-luong',r.value)}catch(_){}}
});
// Phím cách: phát hoặc tạm dừng; Esc: ra khỏi chế độ tĩnh tâm
document.addEventListener('keydown',e=>{
  if(!room||PN('dialog[open]')||LOOK.open)return;
  if(e.key==='Escape')roomCalm(false);
  else if(e.key===' '&&!e.target.closest('button,a,input,.pn-text')){e.preventDefault();roomToggle()}
});

/* ---------- Lưu trữ: sổ đăng ký tư liệu ---------- */
function renderArchive(){
  const cols=[['the','Thể tánh'],['giai','Giải nghĩa'],['ung','Ứng dụng'],['ke','Kệ'],['anh','Ảnh'],['x360','360°'],['video','Video']];
  const cnt=k=>DATA.filter(d=>d[k]).length;
  $('v-luu-tru').innerHTML=`<div class="wrap">
    <header class="index-head"><p class="eyebrow">Lưu trữ</p><h1 class="title-l" style="margin-top:16px">Sổ đăng ký tư liệu</h1>
    <p class="lede">Tình trạng hồ sơ của ${DATA.length} pháp khí. Ô đánh dấu cho biết tư liệu đã được ghi nhận.</p></header>
    <div class="archive-sum"><div><b>${DATA.length}</b><span>Pháp khí</span></div>${cols.map(([k,l])=>`<div><b>${cnt(k)}</b><span>${l}</span></div>`).join('')}</div>
    <div class="scroll-x"><table class="ledger-table">
      <caption class="sr">Tư liệu đã có của từng pháp khí</caption>
      <thead><tr><th scope="col">Số</th><th scope="col">Danh xưng</th><th scope="col" class="opt">Thể tánh</th>${cols.map(([k,l],j)=>`<th scope="col" class="c${j<3?' opt':''}">${l}</th>`).join('')}</tr></thead>
      <tbody>${DATA.map(d=>`<tr><td class="n">${NO(d)}</td><td class="t"><a href="#${hid(d.n)}">${esc(dname(d))}</a></td><td class="opt">${esc(d.the)}</td>${cols.map(([k,l],j)=>`<td class="c${j<3?' opt':''}"><span class="dot${d[k]?' on':''}" style="--j:${j}" role="img" aria-label="${l}: ${d[k]?'đã có':'chưa có'}"></span></td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>
  </div>`;
  if(MOTION&&!quiet)$('v-luu-tru').querySelectorAll('.archive-sum b').forEach(countUp);
  rv(document.querySelectorAll('#v-luu-tru .index-head>*,#v-luu-tru .archive-sum,#v-luu-tru tbody tr'));
  setMeta(`Lưu trữ — ${CONFIG.site}`,'Sổ đăng ký tư liệu của bộ sưu tập La Quán Tiêu.');
}


/* ---------- Không gian trưng bày 3D ----------
   Thư viện 3D chỉ được tải khi người xem mở trang này (assets/gallery3d.js). */
let g3d=null,g3dLoading=false;
const items3d=()=>DATA.map(d=>({n:d.n,name:dname(d),the:d.the,href:'#'+hid(d.n),model:links(d.v360)[0]||'',spin:d.spin,giai:d.giai,ung:d.ung,ke:d.ke}));
/* Phòng 3D tự lắng: vào phòng vài giây thì tiêu đề và các nút mờ đi (html.calm, kiểu ở g3d.css), chỉ còn không gian.
   Hiện lại khi chuột động đậy gần nút (vừa bấm “Phòng 3D” thì chuột nằm sẵn ở góc trên: đứng yên 5 giây vẫn mờ), khi chạm vùng nút, khi dùng bàn phím; kéo xoay phòng thì mờ ngay. */
let lastHash='#';
let calmT=0,calmOn=false,calmKey=0;
function calm3d(){
  const H=document.documentElement,WAIT=3500;
  const busy=()=>{const a=document.activeElement,ui='.g3d-head,.g3d-tools';
    return !!document.querySelector('dialog[open]')||(a&&a.closest&&a.closest(ui)&&a.matches(':focus-visible')&&(a.tagName!=='INPUT'||performance.now()-calmKey<6000))};
  const hide=()=>{clearTimeout(calmT);calmT=0;if(current!=='v-3d'){H.classList.remove('calm');return}if(busy()){calmT=setTimeout(hide,1000);return}H.classList.add('calm')};
  const wake=ms=>{H.classList.remove('calm');clearTimeout(calmT);calmT=setTimeout(hide,ms||WAIT)};
  wake(5500);                                            // lúc mới vào: để xem kịp tiêu đề và các nút
  if(calmOn)return;calmOn=true;
  const near=e=>[...document.querySelectorAll('.g3d-tools,.g3d-exit')].some(t=>{const r=t.getBoundingClientRect(),m=36;
    return e.clientX>r.left-m&&e.clientX<r.right+m&&e.clientY<r.bottom+m});
  const on=()=>current==='v-3d';
  addEventListener('pointermove',e=>{if(!on()||e.pointerType!=='mouse'||e.buttons)return;
    if(near(e))wake(5000);else if(!calmT&&!H.classList.contains('calm'))calmT=setTimeout(hide,1600)},{passive:true});
  addEventListener('pointerdown',e=>{if(!on())return;if(e.target.tagName==='CANVAS')hide();else if(near(e))wake()},{passive:true,capture:true});
  addEventListener('keydown',e=>{if(!on())return;calmKey=performance.now();if(e.key==='Tab'||e.target.tagName==='INPUT')wake()});
  document.addEventListener('focusin',e=>{if(on()&&e.target.closest('.g3d-head,.g3d-tools')&&e.target.matches(':focus-visible'))wake()});
}
// Ảnh xoay 360° xem ngay trong phòng 3D: hộp nổi, chỉ tải ảnh khi mở, dọn khi đóng
function spinOpen(n){
  const d=byN(n),host=$('v-3d').querySelector('.g3d');if(!d||!d.spin.length)return;
  let dlg=host.querySelector('.g3d-360');
  if(!dlg){
    dlg=document.createElement('dialog');dlg.className='g3d-360';dlg.setAttribute('aria-labelledby','g3d-360-t');host.append(dlg);
    let stop=null;
    dlg.play=d=>{dlg.innerHTML=`<div class="g3d-360-h"><h2 id="g3d-360-t">${esc(dname(d))}</h2><button type="button" class="g3d-close" data-close aria-label="Đóng ảnh xoay">×</button></div><div class="vit"></div><p>Kéo ngang hoặc bấm ← → để xoay</p>`;
      stop=spinView(dlg.querySelector('.vit'),d.spin,`${dname(d)}: Xoay 360°`);dlg.showModal();dlg.querySelector('.spin').focus({preventScroll:true})};
    dlg.addEventListener('click',e=>{if(e.target===dlg||e.target.closest('[data-close]'))dlg.close()});
    dlg.addEventListener('close',()=>{if(stop)stop();stop=null;dlg.innerHTML='';host.querySelector('.g3d-card [data-spin]')?.focus({preventScroll:true})});
    addEventListener('hashchange',()=>{if(dlg.open)dlg.close()});
  }
  if(!dlg.open)dlg.play(d);
}
function renderGallery(){
  const el=$('v-3d');
  setMh();
  if(!el.firstElementChild){
    const top=FLUTES().reduce((a,d)=>Math.max(a,d.n),0),rings=Math.min(3,Math.ceil(top/50)),scat=top>150,R=['I','II','III'];
    el.innerHTML=`<div class="g3d">
      <canvas tabindex="0" role="img" aria-label="Không gian trưng bày 3D: pháp khí số 0 ở trung tâm, các cây tiêu đứng trên ${rings} vòng${scat?', các cây từ số 151 đặt rải rác quanh phòng':''}. Phím mũi tên để chọn pháp khí, Enter để mở hồ sơ."></canvas>
      <div class="g3d-tag" aria-hidden="true" hidden></div>
      <header class="g3d-head"><a class="g3d-exit" href="#"><span aria-hidden="true">←</span> <b>Rời phòng</b></a><h1 class="title-m">Phòng trưng bày</h1>
        <p class="g3d-note">Mỗi trụ đứng đánh dấu vị trí của một pháp khí. Mô hình 3D của từng pháp khí sẽ lần lượt thay vào.</p></header>
      <div class="g3d-tools">
        <div class="g3d-ctl">
          <div class="g3d-bar" role="group" aria-label="Điều khiển không gian 3D"><button type="button" data-act="overview" aria-pressed="true">Toàn cảnh</button><button type="button" data-act="explore" aria-pressed="false">Khám phá</button><button type="button" data-act="exit" hidden>Thoát khám phá</button><button type="button" data-act="center">Trở về tâm</button><button type="button" data-act="close" hidden>Đóng hồ sơ</button><button type="button" data-act="sound" aria-pressed="false">Âm thanh</button></div>
          <div class="g3d-halls" role="group" aria-label="Chọn vòng"><span class="g3d-lbl" aria-hidden="true">Chọn vòng</span>${Array.from({length:rings},(_,k)=>`<button type="button" data-ring="${k}" aria-pressed="false">Gian ${R[k]||k+1}</button>`).join('')}${scat?'<button type="button" data-ring="3" aria-pressed="false">Quanh phòng</button>':''}</div>
        </div>
        <div class="g3d-row"><button type="button" class="g3d-tint" role="switch" aria-checked="false" aria-label="Màu phòng đỏ rượu" title="Đổi màu phòng"><i aria-hidden="true"></i></button>
        <label class="g3d-find search"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6"/><path d="M13 13l5 5"/></svg><input type="search" placeholder="Tìm pháp khí…" aria-label="Tìm pháp khí" autocomplete="off"></label></div>
      </div>
      <div class="g3d-walk" hidden><button type="button" class="g3d-go" data-walk="-1" aria-label="Pháp khí trước">←</button><div class="g3d-mid"><p class="g3d-pos" aria-live="polite"><span></span><span class="g3d-sep"></span><strong></strong></p><button type="button" class="g3d-see" data-walk-open>Xem hồ sơ</button></div><button type="button" class="g3d-go" data-walk="1" aria-label="Pháp khí sau">→</button><div class="g3d-prog" aria-hidden="true">${'<i></i>'.repeat(50)}</div></div>
      <aside class="g3d-card" aria-live="polite" hidden></aside>
      <div class="g3d-rieng" hidden><button type="button" class="g3d-ve"><span aria-hidden="true">←</span> Trở về phòng</button><div class="g3d-loi" aria-live="polite"></div><p class="g3d-chi">Kéo ngang để đi quanh cây · kéo xuống nhìn vào miệng, kéo lên nhìn vào đáy</p></div>
      <p class="g3d-hint"><span class="h-l">Kéo để xoay · cuộn hoặc chụm để phóng to · chọn một trụ để xem</span><span class="h-s">Kéo để xoay · chạm một trụ để xem</span><span class="h-w h-wl">Kéo ngang hoặc ← → để đi dọc vòng</span><span class="h-w h-ws">Kéo ngang để đi dọc vòng</span></p>
      <div class="g3d-fail" hidden><p>Thiết bị này chưa hiển thị được không gian 3D.</p><a class="go" href="#danh-muc">Xem danh mục pháp khí</a></div>
    </div>`;
  }
  if(current!=='v-3d')calm3d();                           // chỉ khi bước vào phòng, không phải mỗi lần dữ liệu cập nhật
  el.querySelector('.g3d-exit').setAttribute('href',lastHash);   // trở lại đúng trang vừa đứng trước khi vào phòng
  setMeta(`Không gian 3D — ${CONFIG.site}`,'Phòng trưng bày 3D của bộ sưu tập La Quán Tiêu.');
  if(g3d){g3d.show();return}
  if(g3dLoading)return;g3dLoading=true;
  // Số trên sàn vẽ bằng phông của web nên chờ phông (tối đa 1,5 giây) rồi mới dựng phòng
  const font=Promise.race([document.fonts.load('400 104px Newsreader','001 – 150').catch(()=>0),new Promise(r=>setTimeout(r,1500))]);
  Promise.all([import('./gallery3d.js?v=20261230h'),font]).then(([m])=>{if(current!=='v-3d'){g3dLoading=false;return}   // đã rời phòng trước khi tải xong: khỏi dựng
    g3d=m.mount(el.querySelector('.g3d'),items3d(),{onSpin:spinOpen,rieng:laTieu3d});g3d.show()})
    .catch(e=>{console.error(e);el.querySelector('.g3d-fail').hidden=false;el.querySelector('canvas').hidden=true});
}

/* ---------- Metadata ---------- */
const DEF_DESC=document.querySelector('meta[name=description]').content,DEF_TITLE=document.title;
function setMeta(t,desc){document.title=t;document.querySelector('meta[name=description]').content=desc||DEF_DESC}

/* ---------- Tìm hiểu: khung YouTube chỉ tải khi bấm phát, gỡ đi khi rời trang; mục đang đọc sáng lên ---------- */
const abVid=$('ab-vid'),abPoster=abVid.innerHTML;
abVid.addEventListener('click',e=>{if(!e.target.closest('button'))return;
  abVid.innerHTML='<iframe src="https://www.youtube-nocookie.com/embed/GFtKaAd0YuY?rel=0&autoplay=1" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="TS. Trịnh Thắng: Chân dung và hành trình"></iframe>';
  abVid.firstChild.focus()});
function aboutStop(){if(abVid.querySelector('iframe'))abVid.innerHTML=abPoster}
const abLinks=[...document.querySelectorAll('.about-nav a')];
function aboutSpy(){
  if($('v-tim-hieu').hidden)return;
  const at=abLinks.filter(a=>$(a.hash.slice(1)).getBoundingClientRect().top<innerHeight*.45).pop()||abLinks[0];
  abLinks.forEach(a=>a===at?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current'));
}
addEventListener('scroll',aboutSpy,{passive:true});

/* Chuyển động của phần Tìm hiểu (trang riêng và lối vào ở sảnh). Trạng thái ẩn chỉ gán ở đây, nên JavaScript lỗi thì nội dung vẫn hiện. */
if(MOTION){
  const V=$('v-tim-hieu'),q=(s,r=document)=>[...r.querySelectorAll(s)];
  const io=new IntersectionObserver(es=>{let i=0;
    es.filter(e=>e.isIntersecting).forEach(e=>{const el=e.target;io.unobserve(el);el.style.setProperty('--d',Math.min(i++,9)*.07+'s');el.classList.add('in')});
  },{threshold:.1,rootMargin:'0px 0px -8% 0px'});
  const add=(els,c)=>els.forEach(el=>{el.classList.add(c);io.observe(el)});
  const words=(el,f)=>{el.innerHTML=el.textContent.trim().split(/\s+/).map(f).join(' ')};
  q('.title-l',V).forEach(h=>words(h,(w,i)=>`<span class="w"><span style="--i:${i}">${esc(w)}</span></span>`));
  add(q('.title-l',V),'mv-w');
  add(q('.ab-frame'),'mv-img');
  add(q('.ab-bio>.eyebrow,.ab-bio>.lede,.ab-years>div,.ab-h,.ab-film p,.ab-l>li,.ab-dtt>p:not(.lede),.ab-dtt>.go,.ab-lqt .lede,.ab-lqt p:not(.lede),.ab-lqt .cta,.ab-lqt .go,.ab-lqt blockquote span',V).concat(q('.ask a')),'mv');
  const read=V.querySelector('.ab-dtt .lede');words(read,w=>`<span>${esc(w)}</span>`);read.classList.add('mv-read');
  const lit=q('span',read),film=$('ab-vid'),frames=q('.ab-frame'),clamp=x=>Math.min(1,Math.max(0,x));
  const FINE=matchMedia('(hover:hover) and (pointer:fine)').matches,P={x:0,y:0,on:false},at=new Map(),rows=FINE?[]:q('.ab-years>div,.ab-l>li',V).concat(q('.ask a')),smooth=x=>x*x*(3-2*x);let raf=0;
  // Mỗi biến trượt dần về đích; vòng lặp tự dừng khi mọi thứ đã yên
  let moving=false;
  const ease=(el,k,to,unit='px',r=.12)=>{const id=k+(el.id||frames.indexOf(el)),v=at.has(id)?at.get(id):to,n=Math.abs(to-v)<(unit?.2:.002)?to:v+(to-v)*r;
    if(n!==to)moving=true;at.set(id,n);el.style.setProperty(k,n.toFixed(unit?1:3)+unit)};
  function frame(){
    raf=0;moving=false;const H=innerHeight,W=innerWidth;
    frames.forEach(f=>{const r=f.getBoundingClientRect();if(!r.width||r.bottom<0||r.top>H)return;
      const s=((r.top+r.height/2)/H-.5)*2,lim=r.height*.035;   // trong phần dư 4% mỗi cạnh của ảnh phóng 1.08
      const nx=P.on?(P.x/W-.5)*-2:0,ny=P.on?(P.y/H-.5)*-2:0;
      ease(f,'--px',nx*r.width*.03);ease(f,'--py',Math.max(-lim,Math.min(lim,-s*lim*.8+ny*lim*.4)))});
    if(!V.hidden){
      const r=film.parentNode.getBoundingClientRect(),fr={top:r.top+parseFloat(getComputedStyle(film.parentNode).paddingTop)};
      film.style.setProperty('--f',clamp((H-fr.top)/(H*.5)).toFixed(3));
      const t=read.getBoundingClientRect(),p=clamp((H*.92-t.top)/(H*.42));
      lit.forEach((s,i)=>s.style.setProperty('--o',(.2+.8*clamp(p*(lit.length+6)/6-i/6)).toFixed(2)));
      if(FINE){
        const c=film.getBoundingClientRect(),over=P.on&&P.x>c.left&&P.x<c.right&&P.y>c.top&&P.y<c.bottom;
        ease(film,'--mx',over?(P.x-c.left-c.width/2)*.22:0);ease(film,'--my',over?(P.y-c.top-c.height/2)*.22:0);
      }
    }
    if(!FINE){   // không có chuột: dòng ở tầm mắt sáng lên, ảnh phóng dần khi cuộn qua
      rows.forEach(e=>{const r=e.getBoundingClientRect();if(!r.height||r.bottom<-80||r.top>H+80)return;
        e.style.setProperty('--n',smooth(clamp(1.25-Math.abs(r.top+r.height/2-H*.48)/(H*.17))).toFixed(3))});
      frames.forEach(f=>{const r=f.getBoundingClientRect();if(r.height&&r.bottom>0&&r.top<H)f.style.setProperty('--z',(1+.3*clamp((H*.16-r.top)/r.height)).toFixed(3))});
    }
    if(moving)kick();
  }
  function kick(){if(!raf)raf=requestAnimationFrame(frame)}
  addEventListener('scroll',kick,{passive:true});addEventListener('resize',kick);addEventListener('hashchange',()=>setTimeout(kick,60));
  if(FINE){addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;P.x=e.clientX;P.y=e.clientY;P.on=true;if(!V.hidden||current==='v-home')kick()},{passive:true});
    document.documentElement.addEventListener('mouseleave',()=>{P.on=false;kick()})}
  setTimeout(kick,60);

  /* Dàn sóng âm: nhiều đường song song uốn cùng nhịp, từ đầu cây tiêu xòe ra, rồi băng ngang trang ở mỗi chỗ chuyển phần,
     phần này sang phải thì phần sau về trái. Cuộn nhanh thì sóng dâng cao, chuột đi qua thì dàn mở ra.
     Người xem dừng tay thì sóng lắng dần rồi đứng yên (không vẽ nữa). */
  const cv=V.querySelector('.ab-wave canvas'),cx=cv.getContext('2d');
  let W=0,H=0,band=[],t=0,life=0,last=0,fr=0,sy=null,pow=0;const M={x:0,y:0,k:0};
  function measure(){
    if(V.hidden)return;
    const o=V.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);W=V.clientWidth;H=cv.clientHeight||innerHeight;   // không dùng innerHeight: trên điện thoại nó đổi khi thanh địa chỉ co lại
    if(cv.width!==Math.round(W*d)||cv.height!==Math.round(H*d)){cv.width=Math.round(W*d);cv.height=Math.round(H*d)}cx.setTransform(d,0,0,d,0,0);
    const box=e=>{const r=(typeof e==='string'?V.querySelector(e):e).getBoundingClientRect();return{x:r.left-o.left,y:r.top-o.top,w:r.width,h:r.height}};
    const im=box('.ab-frame'),big=W>=700,old=band,sz=big?1:.72;
    // x0: nơi bắt đầu; dir: chiều chảy; tilt: đầu kia thấp hơn bao nhiêu; S: nửa bề rộng dàn; fan: xòe từ một điểm
    band=[big?{x0:im.x+im.w*.72,dir:1,y:im.y+im.h*.43,tilt:im.h*.34,S:120,A:34,fan:1}:{x0:0,dir:1,y:im.y+im.h-34,tilt:-46,S:58,A:30},
      {x0:W,dir:-1,y:box('.ab-film').y-10*sz,tilt:60*sz,S:95*sz,A:46*sz},
      {x0:0,dir:1,y:box('.ab-dtt').y-20*sz,tilt:70*sz,S:120*sz,A:56*sz},
      {x0:W,dir:-1,y:box('.ab-lqt').y-20*sz,tilt:60*sz,S:105*sz,A:50*sz},
      {x0:0,dir:1,y:o.height-70*sz,tilt:-40*sz,S:110*sz,A:50*sz}];
    band.forEach((b,n)=>b.p=old.length===band.length?old[n].p:0);
  }
  function wave(now){
    fr=0;if(V.hidden||!band.length)return;
    const dt=Math.min(.05,(now-last)/1000||.016);last=now;
    const vt=V.getBoundingClientRect().top,top=Math.max(0,-vt),dy=sy===null?0:Math.abs(top-sy);sy=top;
    life=Math.max(0,life-dt/(FINE?4.5:8));const v=smooth(Math.min(1,life*1.6));t+=dt*v*(1+pow);
    pow+=(Math.min(1,dy/45)-pow)*(dy?.12:.035);
    M.k+=((P.on?v:0)-M.k)*.08;M.x+=(P.x-M.x)*.12;M.y+=(P.y-Math.max(0,vt)-M.y)*.12;
    cx.clearRect(0,0,W,H);let busy=false;
    const N=W<700?15:20,step=W<700?8:14,len=Math.max(360,W*.58),k1=Math.PI*2/len;
    band.forEach((b,n)=>{
      const y0=b.y-top,far=b.S+b.A*2+Math.abs(b.tilt);if(y0<-far||y0>H+far)return;
      const L=b.dir>0?W-b.x0:b.x0,rise=H*1.02-b.y+Math.max(0,V.offsetHeight-H),want=clamp((H*1.02-y0)/Math.max(40,Math.min(H*.42,rise)));   // dàn cuối trang: hiện đủ khi cuộn hết
      if(want>b.p){b.p+=(want-b.p)*Math.min(1,dt*2.2);if(want-b.p>.004)busy=true}
      const head=b.p*1.35,al=q=>clamp((head-q)/.35)*(b.fan?1:.25+.75*Math.sin(Math.PI*clamp(q*.9+.05)));
      for(let i=0;i<N;i++){
        const u=i/(N-1)*2-1,gold=i===Math.floor(N*.5)||i===Math.floor(N*.2),a=(gold?.5:.34)*(W<700?1.35:1)*(1-.6*u*u)*(b.fan?.72:1);
        const g=cx.createLinearGradient(b.x0,0,b.x0+b.dir*L,0);for(let q=0;q<=1.001;q+=.125)g.addColorStop(Math.min(1,q),`rgba(${gold?'199,164,71':'150,184,184'},${(a*al(q)).toFixed(3)})`);
        cx.strokeStyle=g;cx.lineWidth=gold?1.3:1;cx.beginPath();
        for(let s=0;s<=L+step;s+=step){
          const q=s/L,x=b.x0+b.dir*s,open=b.fan?.02+.98*smooth(clamp(q*1.15)):.42+.58*Math.sin(q*3.6+n*1.3+t*.16)**2;
          const amp=b.A*(1+pow*.7)*(b.fan?clamp(q*1.6):1);
          let y=y0+b.tilt*(b.fan?q:q-.5)+u*b.S*open+amp*(Math.sin(s*k1-t*1.15+u*.75+n)*.68+Math.sin(s*k1*2.3-t*1.8+u*1.5)*.26);
          if(M.k>.01){const dx=x-M.x,ey=y-M.y;y+=Math.tanh(ey/60)*Math.exp(-(dx*dx/30000+ey*ey/22000))*(FINE?40:62)*M.k}   // dàn mở ra quanh con trỏ
          s?cx.lineTo(x,y):cx.moveTo(x,y);
        }
        cx.stroke();
      }
    });
    if(W<=680){const nb=V.querySelector('.about-nav').getBoundingClientRect().bottom-Math.max(0,vt);if(nb>0)cx.clearRect(0,0,W,nb)}   // không vẽ đè lên thanh mục
    if(life>0||busy||pow>.02||M.k>.02)fr=requestAnimationFrame(wave);
  }
  const wake=()=>{if(V.hidden)return;life=1;if(!fr){last=performance.now();fr=requestAnimationFrame(wave)}};
  new ResizeObserver(()=>{measure();wake()}).observe(V);
  addEventListener('resize',()=>{measure();wake()});addEventListener('scroll',wake,{passive:true});if(FINE)addEventListener('pointermove',wake,{passive:true});
  // Màn hình chạm: ngón tay thay con trỏ, chạm vào thì sóng dội lên
  if(!FINE){
    const touch=e=>{if(V.hidden)return;const p=e.touches[0];if(!p)return;P.x=p.clientX;P.y=p.clientY;P.on=true;
      if(e.type==='touchstart'){M.x=P.x;M.y=P.y-Math.max(0,V.getBoundingClientRect().top);pow=Math.min(1.6,pow+.9)}wake()},off=()=>{P.on=false};
    V.addEventListener('touchstart',touch,{passive:true});V.addEventListener('touchmove',touch,{passive:true});
    for(const n of['touchend','touchcancel'])V.addEventListener(n,off,{passive:true});
  }
}

/* ---------- Định tuyến ---------- */
// Đường dẫn mới: #phap-khi-NNN (số hiệu chính thức). Đường dẫn cũ theo số cột A: #cay-NNN, /c/NNN, ?c=NNN.
const VIEWS=['v-home','v-detail','v-bo','v-ke','v-luu-tru','v-nghe','v-phong','v-3d','v-tim-hieu'];
let current='',homeScroll=0;
function canonicalize(){
  const h=location.hash;let m;
  if((m=h.match(/^#cay-(\d+)$/))){const d=byQR(m[1]);if(!d)notFound('mã '+m[1]);history.replaceState(null,'',d?'#'+hid(d.n):'#');return}
  if((m=h.match(/^#hien-vat-(\d+)$/))){history.replaceState(null,'','#'+hid(+m[1]));return}
  if(h==='#the-tanh'){history.replaceState(null,'','#bo');return}
}
function initialURL(){
  const qs=new URLSearchParams(location.search),path=location.pathname;
  const pm=path.match(/^(.*?\/)(?:c|phap-khi|hien-vat)\/\d+\/?$/),base=pm?pm[1]:path;
  const oldN=path.match(/\/c\/(\d+)/)?.[1]??qs.get('c');
  const newN=path.match(/\/(?:phap-khi|hien-vat)\/(\d+)/)?.[1]??qs.get('p');
  let target=null;
  if(newN!=null&&/^\d+$/.test(newN))target='#'+hid(+newN);
  else if(oldN!=null&&/^\d+$/.test(oldN)){const d=byQR(oldN);if(d)target='#'+hid(d.n);else pendingQR={base,code:oldN}}
  else if(oldN!=null||newN!=null)notFound('mã '+(oldN??newN));
  if(target)history.replaceState(null,'',base+target);
  else if(pm)history.replaceState(null,'',base+location.hash);
}
// Mã QR chưa có trong bản lưu: chờ dữ liệu trực tiếp từ Sheet rồi thử lại (pháp khí mới thêm vào Sheet).
let pendingQR=null;
function resolvePending(){
  if(!pendingQR)return;const {base,code}=pendingQR;pendingQR=null;
  const d=byQR(code);
  if(d){history.replaceState(null,'',base+'#'+hid(d.n));current='';route()}
  else notFound('mã '+code);
}
// Thông báo nhẹ khi mã QR hoặc số hiệu không tồn tại, thay vì im lặng đưa về trang đầu.
function notFound(what){
  const el=$('notice');if(!el)return;
  el.innerHTML=`<div class="wrap"><p>Không tìm thấy pháp khí với ${esc(what)}. Bạn có thể tra cứu trong danh mục bên dưới.</p></div>`;
  el.hidden=false;
}
function route(){
  canonicalize();
  const h=location.hash;let view='v-home',nav='home',m;
  if((m=h.match(/^#phap-khi-(\d+)$/))){view='v-detail';nav='catalogue'}
  else if(h==='#bo'){view='v-bo';nav='bo'}
  else if(KE_RE.test(h)){view='v-ke';nav='ke'}
  else if(h==='#luu-tru'){view='v-luu-tru';nav='luu-tru'}
  else if(/^#tim-hieu(-|$)/.test(h)){view='v-tim-hieu';nav='tim-hieu'}
  else if(/^#nghe-tieu(-|$)/.test(h)){view='v-nghe';nav='nghe'}
  else if(ROOM_RE.test(h)){view='v-phong';nav='nghe'}
  else if(h==='#khong-gian-3d'){view='v-3d';nav='3d'}
  else if(h==='#danh-muc')nav='catalogue';
  if(current==='v-home'&&view!=='v-home')homeScroll=window.scrollY;
  if(view!=='v-home'&&$('notice'))$('notice').hidden=true;
  if(view!=='v-nghe'&&!(view==='v-ke'&&current==='v-ke'))musicStop();   // trong trang Kệ, kePick tự lo
  if(view!=='v-ke')document.querySelector('#ke-read iframe')?.remove();   // rời trang thì video thôi phát
  if(view!=='v-phong')roomStop();
  if(view!=='v-tim-hieu')aboutStop();
  if(view!=='v-detail')tieu3dStop();
  VIEWS.forEach(v=>$(v).hidden=v!==view);
  document.documentElement.dataset.view=view;
  document.querySelectorAll('[data-nav]').forEach(a=>{if(a.dataset.nav.split(' ').includes(nav))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  shellClose();
  if(view==='v-detail'){renderDetail(+m[1]);window.scrollTo(0,0)}
  else if(view==='v-bo'){renderBo();window.scrollTo(0,0)}
  else if(view==='v-ke'){if(current==='v-ke')kePick();else{renderKe();window.scrollTo(0,0)}}
  else if(view==='v-luu-tru'){renderArchive();window.scrollTo(0,0)}
  else if(view==='v-nghe'){renderMusic();
    const s=h!=='#nghe-tieu'&&$(h.slice(1));   // #nghe-tieu-noi-luc…: mở đúng phần
    if(s)s.scrollIntoView({behavior:current==='v-nghe'&&!REDUCE?'smooth':'auto'});else window.scrollTo(0,0)}
  else if(view==='v-tim-hieu'){
    setMeta(`Tìm hiểu — ${CONFIG.site}`,'Giới thiệu TS. Trịnh Thắng, Dịch Tâm Thể và bộ sưu tập La Quán Tiêu.');
    const s=h!=='#tim-hieu'&&$(h.slice(1));   // #tim-hieu-thay…: mở đúng phần
    if(s)s.scrollIntoView({behavior:current===view&&!REDUCE?'smooth':'auto'});else window.scrollTo(0,0);
    aboutSpy()}
  else if(view==='v-phong'){renderRoom();if(current!=='v-phong'||!quiet)window.scrollTo(0,0)}
  else if(view==='v-3d'){renderGallery();window.scrollTo(0,0)}
  else{
    renderHall();renderList();setMeta(DEF_TITLE,DEF_DESC);
    if(!$('intro-verse').classList.contains('reveal'))revealVerse($('intro-verse'));
    if(h==='#danh-muc'||h==='#zero'||h==='#gioi-thieu'){const t=$(h.slice(1));if(t)t.scrollIntoView({behavior:current==='v-home'&&!REDUCE?'smooth':'auto'})}
    else if(current&&current!=='v-home')window.scrollTo(0,homeScroll);
    else if(!h)window.scrollTo(0,0);
  }
  if(view!=='v-3d'){document.documentElement.classList.remove('calm');clearTimeout(calmT);if(g3d)g3d.hide()}
  markLoaded();
  current=view;if(view!=='v-3d')lastHash=location.hash||'#';
}

/* ---------- Sự kiện ---------- */
$('chips').addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(!b)return;state.filter=b.dataset.f;document.querySelectorAll('[data-f]').forEach(x=>x.setAttribute('aria-pressed',x===b));renderList()});
document.querySelector('.views').addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(!b)return;state.view=b.dataset.view;try{localStorage.setItem('tieu-view',state.view)}catch(_){}
  document.querySelectorAll('[data-view]').forEach(x=>x.setAttribute('aria-pressed',x===b));renderList()});
$('halls').addEventListener('click',e=>{const b=e.target.closest('[data-hall]');if(!b)return;state.hall=+b.dataset.hall;renderList();$('halls').querySelector('[aria-selected=true]').focus()});
$('halls').addEventListener('keydown',e=>{const k={ArrowRight:1,ArrowLeft:-1}[e.key];if(!k)return;const n=$('halls').children.length;state.hall=(state.hall+k+n)%n;renderList();$('halls').querySelector('[aria-selected=true]').focus()});
$('q').addEventListener('input',e=>{state.query=e.target.value;renderList(true)});
$('fBo').addEventListener('change',e=>{state.bo=e.target.value;renderList()});
// "Bỏ qua điều hướng": đưa tiêu điểm vào nội dung của trang đang xem, không đổi đường dẫn (nếu đổi, bộ định tuyến sẽ đưa về trang chủ)
document.querySelector('.skip')?.addEventListener('click',e=>{e.preventDefault();const m=$('main');m.focus({preventScroll:true})});
// Chuyển giữa các trang: mờ dần sang nhau (nếu trình duyệt hỗ trợ và người xem không tắt chuyển động)
const REDUCE=matchMedia('(prefers-reduced-motion: reduce)').matches;
const viewOf=h=>/^#phap-khi-\d+$/.test(h)?'v-detail':/^#tim-hieu(-|$)/.test(h)?'v-tim-hieu':/^#nghe-tieu(-|$)/.test(h)?'v-nghe':ROOM_RE.test(h)?'v-phong':KE_RE.test(h)?'v-ke':({'#bo':'v-bo','#the-tanh':'v-bo','#luu-tru':'v-luu-tru','#khong-gian-3d':'v-3d'})[h]||'v-home';
window.addEventListener('hashchange',()=>{
  // Rời phòng 3D thì chuyển ngay: hiệu ứng mờ phải chụp lại cả phòng, máy yếu sẽ khựng gần một giây
  if(!REDUCE&&document.startViewTransition&&current&&current!=='v-3d'&&viewOf(location.hash)!==current){
    const t=document.startViewTransition(route);const ok=()=>{};t.ready.catch(ok);t.finished.catch(ok);t.updateCallbackDone.catch(ok);
  }else route();
});
// Cuộn: đầu trang hiện đường kẻ; ở sảnh, chữ trôi lên chậm hơn trang và mờ dần, vệt sáng trôi ngược lại
const MAST=document.querySelector('.lq-head'),HALL=document.querySelector('.hall');let tick=false;
// Chỗ của chữ trong sảnh, để vệt sáng dọc lặn đi sau chữ rồi hiện lại (site.css, .halo::before)
let RAY=null;
function measureRay(){
  const w=HALL.querySelector('.wrap'),e=w.querySelector('.eyebrow'),a=w.querySelector('.acts'),c=HALL.querySelector('.cue');if(!HALL.offsetHeight)return;
  RAY=[w.offsetTop+e.offsetTop,w.offsetTop+a.offsetTop+a.offsetHeight,c.offsetTop+c.firstElementChild.offsetTop,c.offsetTop+c.firstElementChild.offsetTop+c.firstElementChild.offsetHeight];
  RAY.forEach((v,i)=>HALL.style.setProperty('--b'+(i+1),v+'px'));
}
{const o=new ResizeObserver(measureRay);o.observe(HALL);o.observe(HALL.querySelector('.wrap'))}
function onScroll(){
  tick=false;const y=window.scrollY;MAST.classList.toggle('scrolled',y>8);
  if(REDUCE||current!=='v-home')return;
  const h=HALL.offsetHeight||1,k=Math.min(1,y/h);
  HALL.style.setProperty('--py',(y*.32).toFixed(1)+'px');HALL.style.setProperty('--po',(1-k*1.15).toFixed(3));
}
window.addEventListener('scroll',()=>{if(!tick){tick=true;requestAnimationFrame(onScroll)}},{passive:true});
// Chiều cao thật của thanh đầu trang (đổi khi menu xuống dòng) cho mọi trang: cột ảnh dính của hồ sơ, khung 3D
function setMh(){if(!MAST.offsetHeight)return;   // phòng nghe ẩn đầu trang
  document.documentElement.style.setProperty('--mh',MAST.offsetHeight+'px')}
setMh();window.addEventListener('resize',setMh);window.addEventListener('load',setMh);if(document.fonts)document.fonts.ready.then(setMh);

/* ---------- Khung chung: bảng Bộ sưu tập, menu điện thoại, đi tới số hiệu, hộp tra cứu (giai đoạn 1) ---------- */
const ROMAN=['I','II','III'];
// Nhãn gian cho bảng và menu: Gian I–III (50 số mỗi gian) và Quanh phòng (từ 151)
function shellHalls(){
  const hs=hallsOf();
  return hs.map((g,k)=>{const ns=g.ds.map(d=>d.n),r=`${pad(Math.min(...ns))} – ${pad(Math.max(...ns))}`;
    return {k,t:k<3?'Gian '+ROMAN[k]:'Quanh phòng',s:r}});
}
function renderShell(){
  const z=ZERO(),bo=DATA.filter(d=>d.bo.length||d.nhom.length).length;
  const main=`<li><a href="#danh-muc" data-nav="catalogue"><span>Tất cả pháp khí</span><small>${DATA.length}</small></a></li>`+
    (z?`<li><a href="#${hid(0)}"><span>Pháp khí số 0</span><small>Shaku Hachi</small></a></li>`:'')+
    `<li><a href="#bo" data-nav="bo"><span>Theo bộ</span><small>${bo?bo+' pháp khí':'chưa có dữ liệu'}</small></a></li>`;
  const halls=shellHalls().map(g=>`<li><a href="#danh-muc" data-hall="${g.k}"><span>${esc(g.t)}</span><small>${esc(g.s)}</small></a></li>`).join('');
  document.querySelectorAll('[data-shell=main]').forEach(u=>u.innerHTML=main);
  document.querySelectorAll('[data-shell=halls]').forEach(u=>u.innerHTML=halls);
  document.querySelectorAll('[data-music]').forEach(x=>x.hidden=!MUSIC.length);
}
const PANEL=$('lq-panel'),PANEL_BTN=document.querySelector('[aria-controls=lq-panel]'),MENU=$('lq-menu'),MENU_BTN=document.querySelector('[data-menu]');
function panel(open){PANEL.hidden=!open;PANEL_BTN.setAttribute('aria-expanded',open)}
function menu(open){MENU.hidden=!open;MENU_BTN.setAttribute('aria-expanded',open);MENU_BTN.setAttribute('aria-label',open?'Đóng menu':'Mở menu');
  MENU_BTN.querySelector('path').setAttribute('d',open?'M4 4l12 12M16 4 4 16':'M2 6h16M2 14h16');document.body.classList.toggle('lq-lock',open);
  // Menu phủ toàn màn hình: phần phía sau không nhận tiêu điểm
  document.querySelectorAll('#main,.lq-foot').forEach(x=>x.inert=open)}
function shellClose(){if(!PANEL.hidden)panel(false);if(!MENU.hidden)menu(false)}
PANEL_BTN.addEventListener('click',()=>{const o=PANEL.hidden;panel(o);if(o)PANEL.querySelector('a')?.focus()});
MENU_BTN.addEventListener('click',()=>menu(MENU.hidden));
// Tab ra khỏi bảng Bộ sưu tập: đóng bảng
PANEL.addEventListener('focusout',e=>{const to=e.relatedTarget;if(to&&!PANEL.contains(to)&&to!==PANEL_BTN)panel(false)});
document.addEventListener('click',e=>{if(!PANEL.hidden&&!e.target.closest('#lq-panel,[aria-controls=lq-panel]'))panel(false)});
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;
  if(!PANEL.hidden){panel(false);PANEL_BTN.focus()}else if(!MENU.hidden){menu(false);MENU_BTN.focus()}});
window.addEventListener('resize',()=>{if(!MENU.hidden&&innerWidth>=960)menu(false)});
// Chọn gian: mở danh mục đúng gian
document.addEventListener('click',e=>{const a=e.target.closest('[data-hall]');if(!a||!a.closest('[data-shell]'))return;
  e.preventDefault();state.hall=+a.dataset.hall;shellClose();
  if(location.hash!=='#danh-muc')location.hash='#danh-muc';else{renderList();$('danh-muc').scrollIntoView()}});
// Bấm một liên kết trong bảng/menu trỏ tới đúng trang đang mở: vẫn đóng bảng/menu
document.addEventListener('click',e=>{const a=e.target.closest('#lq-panel a,#lq-menu a');if(a&&a.getAttribute('href')===location.hash)shellClose()});
// Đi tới số hiệu
document.querySelectorAll('[data-goto]').forEach(f=>f.addEventListener('submit',e=>{
  e.preventDefault();const v=f.querySelector('input').value.trim(),msg=f.parentElement.querySelector('.lq-msg');
  const max=DATA.reduce((a,d)=>Math.max(a,d.n),0);
  if(!/^\d{1,3}$/.test(v)){msg.textContent=`Nhập một số hiệu từ 0 đến ${max}.`;return}
  const d=byN(+v);if(!d){msg.textContent=`Không có pháp khí số ${v}. Số hiệu từ 0 đến ${max}.`;return}
  msg.textContent='';f.querySelector('input').value='';shellClose();location.hash='#'+hid(d.n)}));
document.querySelectorAll('[data-goto] input').forEach(i=>i.addEventListener('input',()=>{i.value=i.value.replace(/\D/g,'');i.closest('.lq-goto').querySelector('.lq-msg').textContent=''}));

// Hộp tra cứu: số hiệu đi thẳng tới hồ sơ; còn lại chia nhóm Danh xưng · Thể tánh · Kệ · Giải nghĩa và ứng dụng
const LOOK=$('lq-look'),LQ=LOOK.querySelector('input'),LRES=$('lq-look-res');
let lookOpts=[],lookAt=-1,lookFrom=null;
// Bỏ dấu từng ký tự để vị trí khớp trên chuỗi bỏ dấu trùng vị trí trên chuỗi gốc (đánh dấu đúng chữ)
function foldMap(s){const ch=[...String(s||'')];const f=ch.map(c=>fold(c));return f.every(x=>x.length===1)?{ch,f:f.join('')}:{ch,f:null}}
function hl(s,q){const {ch,f}=foldMap(s);const i=f?f.indexOf(q):-1;if(i<0)return esc(s);
  return esc(ch.slice(0,i).join(''))+'<mark>'+esc(ch.slice(i,i+q.length).join(''))+'</mark>'+esc(ch.slice(i+q.length).join(''))}
// Đoạn ngắn quanh chỗ khớp (một dòng kệ, một vế giải nghĩa)
function snip(s,q){const parts=String(s||'').split(/\n+|(?<=[.;])\s+/).map(x=>x.trim()).filter(Boolean);const p=parts.find(x=>fold(x).includes(q))||parts[0]||'';return hl(p.length>140?p.slice(0,140)+'…':p,q)}
function lookRender(){
  const raw=LQ.value.trim(),q=fold(raw);lookOpts=[];let html='';
  const opt=(href,n,title,sub,cls='')=>{const i=lookOpts.length;lookOpts.push(href);
    return `<li><a class="lq-opt${cls}" id="lq-o${i}" role="option" aria-selected="false" href="${href}" tabindex="-1"><span class="n">${n}</span><b>${title}</b>${sub?`<span>${sub}</span>`:''}</a></li>`};
  const group=(t,list)=>list.length?`<p class="lq-look__grp" aria-hidden="true">${t}</p><ul class="lq-look__list" role="group" aria-label="${t}">${list.join('')}</ul>`:'';
  if(!q){
    html=`<p class="lq-look__tips">Gõ số hiệu (ví dụ 42), danh xưng, thể tánh hoặc một câu kệ. Tìm không cần dấu.</p>`+
      group('Đi nhanh',[ZERO()&&opt('#'+hid(0),'0',esc(dname(ZERO())),'Pháp khí ở tâm phòng'),opt('#danh-muc','',"Tất cả pháp khí",DATA.length+' pháp khí'),opt('#ke','','Kệ',DATA.filter(d=>d.ke).length+' bài kệ'),MUSIC.length&&opt('#nghe-tieu','','Nghe tiêu',MUSIC.length+' bản'),MUSIC.length&&opt('#phong-nghe','','Phòng nghe tiêu',''),opt('#khong-gian-3d','','Phòng trưng bày 3D','')].filter(Boolean));
  }else{
    const num=/^\d{1,3}$/.test(raw)?byN(+raw):null,seenN=new Set(),take=(arr,k=6)=>arr.slice(0,k);
    if(num){html+=group('Số hiệu',[opt('#'+hid(num.n),NO(num),'Đi tới pháp khí số '+NO(num),esc(dname(num))+(num.the?' · <i>'+esc(num.the)+'</i>':''),' lq-opt--go')]);seenN.add(num.n)}
    const by=(f)=>DATA.filter(d=>!seenN.has(d.n)&&fold(f(d)||'').includes(q));
    const names=take(by(d=>dname(d)+' '+kind(d)+' '+(d.n===0?'0':pad(d.n)))) ;names.forEach(d=>seenN.add(d.n));
    html+=group('Danh xưng',names.map(d=>opt('#'+hid(d.n),NO(d),hl(dname(d),q),d.the?'<i>'+esc(d.the)+'</i>':esc(kind(d)))));
    const the=take(DATA.filter(d=>d.the&&fold(d.the).includes(q)));
    html+=group('Thể tánh',the.map(d=>opt('#'+hid(d.n),NO(d),esc(dname(d)),'<i>'+hl(d.the,q)+'</i>')));
    const ke=take(DATA.filter(d=>d.ke&&fold(d.ke).includes(q)));
    html+=group('Kệ',ke.map(d=>opt('#'+hid(d.n),NO(d),esc(dname(d)),'<i>'+snip(d.ke,q)+'</i>')));
    const gu=take(DATA.filter(d=>fold((d.giai||'')+' '+(d.ung||'')).includes(q)));
    html+=group('Giải nghĩa và ứng dụng',gu.map(d=>opt('#'+hid(d.n),NO(d),esc(dname(d)),snip(fold(d.giai).includes(q)?d.giai:d.ung,q))));
    if(!lookOpts.length)html=`<p class="lq-look__empty">Không tìm thấy “${esc(raw)}”. Thử số hiệu, một phần danh xưng hoặc thể tánh.</p>`;
  }
  LRES.innerHTML=html;lookMove(lookOpts.length?0:-1);
}
function lookMove(i){lookAt=i;LRES.querySelectorAll('.lq-opt').forEach((a,j)=>a.setAttribute('aria-selected',j===i));
  if(i<0){LQ.removeAttribute('aria-activedescendant');return}
  const a=$('lq-o'+i);LQ.setAttribute('aria-activedescendant',a.id);a.scrollIntoView({block:'nearest'})}
function lookOpen(){if(LOOK.open)return;lookFrom=document.activeElement;shellClose();LQ.value='';lookRender();LOOK.showModal();LQ.focus()}
function lookGo(href){LOOK.close();if(location.hash===href&&href==='#danh-muc')$('danh-muc').scrollIntoView();else location.hash=href}
LQ.addEventListener('input',lookRender);
LQ.addEventListener('keydown',e=>{const n=lookOpts.length;
  if(e.key==='ArrowDown'&&n){e.preventDefault();lookMove((lookAt+1)%n)}
  else if(e.key==='ArrowUp'&&n){e.preventDefault();lookMove((lookAt-1+n)%n)}
  else if(e.key==='Enter'&&lookAt>=0){e.preventDefault();lookGo(lookOpts[lookAt])}
  // Ô type=search: Esc mặc định chỉ xoá chữ; ở đây Esc luôn đóng hộp
  else if(e.key==='Escape'){e.preventDefault();LOOK.close()}});
LRES.addEventListener('click',e=>{const a=e.target.closest('.lq-opt');if(!a)return;e.preventDefault();lookGo(a.getAttribute('href'))});
LRES.addEventListener('mousemove',e=>{const a=e.target.closest('.lq-opt');if(a)lookMove(+a.id.slice(4))});
LOOK.addEventListener('click',e=>{if(e.target===LOOK||e.target.closest('[data-close]'))LOOK.close()});
LOOK.addEventListener('close',()=>{if(lookFrom&&document.contains(lookFrom)&&!lookFrom.closest('[hidden]'))lookFrom.focus({preventScroll:true});lookFrom=null});
document.querySelectorAll('[data-find]').forEach(b=>b.addEventListener('click',e=>{e.preventDefault();lookOpen()}));
// Phím "/" (và Ctrl/⌘ K) mở tra cứu, trừ khi đang gõ chữ ở ô nhập
document.addEventListener('keydown',e=>{const t=e.target,typing=t.closest&&t.closest('input,textarea,select,[contenteditable=true]');
  if((e.key==='/'&&!typing&&!e.ctrlKey&&!e.metaKey&&!e.altKey)||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k')){e.preventDefault();lookOpen()}});

/* ---------- Đồng bộ Google Sheets ---------- */
let synced=false;   // đã đọc xong Sheet (hoặc chắc chắn không đọc được)
// Nhận dữ liệu mới. Chỉ vẽ lại khi trang đang xem có gì đổi, để không ngắt video người xem vừa bấm.
function nhan(next){
  const js=JSON.stringify,cho=!synced&&current==='v-detail'&&!byN(+location.hash.replace(/\D/g,''));synced=true;
  if(js(next)===js(DATA)){if(cho)route();return}
  const m=location.hash.match(/^#phap-khi-(\d+)$/),quanh=xs=>{const i=xs.findIndex(d=>m&&d.n===+m[1]);return i<0?'':js(xs.slice(Math.max(0,i-1),i+2))};
  const giu=playing||quanh(DATA)&&quanh(DATA)===quanh(next);
  DATA=next;renderFilters();
  if(!giu){const y=window.scrollY;current='';quiet=true;route();quiet=false;window.scrollTo(0,y)}
  if(g3d)g3d.update(items3d());
}
// Mạng treo: không để người xem đợi mãi
setTimeout(()=>{if(!synced)nhan(DATA)},8000);
async function live(){
  const sp=liveSpin();   // đọc trang Anh360 song song với Sheet1
  try{
    const url=`https://docs.google.com/spreadsheets/d/${CONFIG.sheetId}/gviz/tq?tqx=out:json&headers=0&sheet=${encodeURIComponent(CONFIG.sheetName)}&range=${CONFIG.range}`;
    const txt=await (await fetch(url,{cache:'no-store'})).text();
    const j=JSON.parse(txt.slice(txt.indexOf('{'),txt.lastIndexOf('}')+1));
    // Ô công thức hỏng coi như trống, giống tools/update-snapshot.mjs
    const v=c=>c==null||c.v==null||/^#(REF!|N\/A|VALUE!|NAME\?|DIV\/0!|ERROR!)$/.test(c.v)?'':(typeof c.v==='number'?c.v:String(c.v));
    // Mọi dòng có tên (cột C) đều được hiển thị; nếu cột A còn trống thì dùng thứ tự dòng.
    const rows=j.table.rows.map((r,i)=>[r.c||[],i]).filter(([c])=>v(c[2])!=='')
      .map(([c,i])=>[v(c[0])===''?i+1:v(c[0]),v(c[2]),v(c[3]),v(c[4]),v(c[5]),v(c[6]),v(c[7]),v(c[9]),v(c[10]),v(c[11]),v(c[13]),v(c[14]),v(c[15]),v(c[8])]);
    await sp;
    if(rows.length){nhan(attachSpin(number(rows.map(toItem))));document.documentElement.dataset.source='sheet'}
  }catch(e){document.documentElement.dataset.source='snapshot';
    await sp;nhan(attachSpin(DATA.map(d=>({...d}))))}
  resolvePending();
}

// Trang NgheTieu (bản nhạc). Kiểm tra hàng tiêu đề như trang Anh360; không đọc được thì giữ bản lưu.
async function liveMusic(){
  try{
    const url=`https://docs.google.com/spreadsheets/d/${CONFIG.sheetId}/gviz/tq?tqx=out:json&headers=0&sheet=${encodeURIComponent(CONFIG.musicSheet)}&range=A1:G`;
    const txt=await (await fetch(url,{cache:'no-store'})).text();
    const xs=parseMusic(JSON.parse(txt.slice(txt.indexOf('{'),txt.lastIndexOf('}')+1)))?.map(kieuNhac);
    if(!xs||(playing&&JSON.stringify(xs)!==JSON.stringify(MUSIC)))return;   // đang phát: không vẽ lại giữa bài
    MUSIC=xs;renderShell();if(current==='v-phong')renderRoom();
    if(current==='v-ke'&&!playing){const d=DATA.find(x=>x.n===KE.n),el=$('ke-read').querySelector('.ke-nghe');if(d&&el)el.innerHTML=keNghe(d)}
    if(current==='v-nghe'){const y=window.scrollY;renderMusic();const s=y===0&&location.hash!=='#nghe-tieu'&&$(location.hash.slice(1));if(s)s.scrollIntoView();else window.scrollTo(0,y)}
  }catch(e){}
}
// Giữ cùng cách đọc với loadMusic() trong tools/update-snapshot.mjs
function parseMusic(j){
  if(!j.table)return null;
  const v=c=>c==null||c.v==null?'':String(c.v).replace(/\r/g,'').trim(),rows=j.table.rows.map(r=>r.c||[]);
  if(!rows.length||!fold(v(rows[0][1])).startsWith('ten bai')||!fold(v(rows[0][2])).startsWith('link'))return null;
  const goiY=/goi y/.test(fold(v(rows[0][6])));   // cột G “Thầy gợi ý”: ô có chữ (trừ “Không”) là được gợi ý
  let phan='';   // ô "Phần" để trống: lấy theo dòng phía trên
  return rows.slice(1).map(c=>{phan=v(c[0])||phan;return [phan,v(c[1]),links(v(c[2]))[0]||'',v(c[3]),v(c[4]),v(c[5]),goiY&&v(c[6])&&fold(v(c[6]))!=='khong'?'x':'']}).filter(r=>(r[1]||r[5])&&r[2]);
}

// Trang Anh360 (ảnh xoay 360°). Kiểm tra hàng tiêu đề để chắc đúng trang: gviz trả về trang đầu tiên nếu tên trang không tồn tại.
async function liveSpin(){
  try{
    const url=`https://docs.google.com/spreadsheets/d/${CONFIG.sheetId}/gviz/tq?tqx=out:json&headers=0&sheet=${encodeURIComponent(CONFIG.spinSheet)}&range=A1:AZ`;
    const txt=await (await fetch(url,{cache:'no-store'})).text();
    const map=parseSpin(JSON.parse(txt.slice(txt.indexOf('{'),txt.lastIndexOf('}')+1)));
    if(map){SPIN=map;return true}
  }catch(e){}
  return false;
}
function parseSpin(j){
  if(!j.table)return null;
  const v=c=>c==null||c.v==null?'':String(c.v).trim(),rows=j.table.rows.map(r=>r.c||[]);
  // Chỉ kiểm tra cột B và F: gviz có thể bỏ chữ ở hàng tiêu đề của cột toàn số (cột A).
  if(!rows.length||!fold(v(rows[0][1])).startsWith('ten')||fold(v(rows[0][5]))!=='anh 1')return null;
  const out={};
  rows.slice(1).forEach(c=>{const n=v(c[0]);if(!/^\d+$/.test(n.replace(/\.0$/,'')))return;
    const f=c.slice(5).flatMap(x=>links(v(x)));if(f.length)out[+n]={f,l:/^tr/i.test(fold(v(c[4])))}});
  return out;
}

// Trở lại tab đang mở sẵn: đọc lại NgheTieu để thấy ngay chỗ vừa sửa trong Sheet. Đang nghe thì để yên.
let musicAt=Date.now();
document.addEventListener('visibilitychange',()=>{
  if(document.hidden||playing||room||Date.now()-musicAt<5000)return;
  musicAt=Date.now();liveMusic()});

initialURL();renderFilters();route();live();liveMusic();
rv(document.querySelectorAll('[data-rv]'));

/* ---------- Chuyển động riêng của từng trang ----------
   Trang đầu: quầng sáng và vòng âm. Lời giới thiệu, Kệ: từng câu rơi xuống, câu đang đọc sáng lên. Bộ sưu tập, Lưu trữ: thứ gần con trỏ sáng lên. Nghe tiêu: dải sóng âm.
   Màn hình chạm không có con trỏ: tủ, bài kệ, bản nhạc ở tầm mắt tự sáng lên (--n từ 0 đến 1).
   Danh sách được vẽ lại khi có dữ liệu mới, nên phần tử luôn được tìm lại, không giữ sẵn. Trừ ánh sáng ở sảnh, không ai chạm thì không vẽ. */
if(MOTION){
  const FINE=matchMedia('(hover:hover) and (pointer:fine)').matches,clamp=x=>Math.min(1,Math.max(0,x)),smooth=x=>x*x*(3-2*x);
  const fit=(c,cx)=>{const d=Math.min(2,devicePixelRatio||1),w=c.clientWidth,h=c.clientHeight;if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){c.width=Math.round(w*d);c.height=Math.round(h*d)}cx.setTransform(d,0,0,d,0,0);cx.clearRect(0,0,w,h);return[w,h]};

  /* Trang đầu: quầng sáng tròn ở giữa, thở chậm; mỗi hơi chỉ một vòng âm mờ đi qua ("quán âm").
     Cố ý một màu, không nét chồng nhau. Chỉ vẽ khi sảnh còn trên màn hình. */
  const sc=HALL.querySelector('.rings'),sx=sc.getContext('2d'),seal=HALL.querySelector('.seal');
  const BREATH=9;let rg=[],rf=0,rl=0,rt=0,next=2.6;
  function drawRings(now){
    rf=0;if(current!=='v-home'||!sc.clientWidth||!sc.clientHeight||scrollY>HALL.offsetHeight)return;
    const dt=Math.min(.05,(now-rl)/1000||.016);rl=now;rt+=dt;
    const[w,h]=fit(sc,sx),o=sc.getBoundingClientRect(),c=seal.getBoundingClientRect(),X=c.left-o.left+c.width/2,Y=c.top-o.top+c.height/2,small=w<700,u=small?.6:1;
    // Quầng sáng tròn, tâm ở chấm vàng, cùng màu vàng trầm với bản không chuyển động (.halo::after)
    const k=.21*clamp(rt/2.4)*(.86+.14*Math.sin((rt-2.6)/BREATH*Math.PI*2)),R=small?230:340,g=sx.createRadialGradient(X,Y,0,X,Y,R);
    for(const[t,f]of[[0,1],[.2,.82],[.4,.5],[.6,.22],[.8,.06],[1,0]])g.addColorStop(t,`rgba(176,142,58,${(k*f).toFixed(4)})`);
    sx.fillStyle=g;sx.fillRect(X-R,Y-R,R*2,R*2);
    // Giọt sáng: một đoạn sáng hơn, mảnh như chính vệt sáng, trôi đều từ trên xuống; lặn sau khối chữ, qua chấm vàng đúng lúc vòng sáng lan ra, rồi hiện lại bên dưới
    if(RAY){const[b1,b2,b3,b4]=RAY,v=h/4.2,p=parseFloat(HALL.style.getPropertyValue('--py'))||0,L=Math.min(120,h*.14);
      const see=y=>y<b1-10?clamp((b1-10-y)/(b1*.5)):y<b2+p+10?0:y<b3-6?clamp((y-b2-p-10)/Math.max(1,b3-b2-p-20)):y<b4+6?0:clamp((h-y)/Math.max(1,h-b4-10));
      const cx0=Math.round(w/2)+.5,G=sx.createLinearGradient(cx0-13,0,cx0+13,0);
      for(const[q,a]of[[0,0],[.25,.05],[.4,.2],[.5,.6],[.6,.2],[.75,.05],[1,0]])G.addColorStop(q,`rgba(255,226,160,${a})`);
      for(const t of[rt-next,rt-next+BREATH]){const y=Y+t*v;if(y<0||y-L>h)continue;
        for(let d=-10;d<L;d+=2){const a=(d<0?1+d/10:(1-d/L)**2)*see(y-d);if(a<.01)continue;   // đầu giọt tan mềm, đuôi kéo dài; có ánh tỏa hẹp quanh lõi
          sx.globalAlpha=a*.8;sx.fillStyle=G;sx.fillRect(cx0-13,y-d,26,2);sx.globalAlpha=a;sx.fillStyle='#FFF8E6';sx.fillRect(cx0-.5,y-d,1,2)}}
      sx.globalAlpha=1}
    if(rt>=next){rg.push({x:X,y:Y,r:0,R:Math.hypot(Math.max(X,w-X),Math.max(Y,h-Y)),a:.17});next=rt+BREATH}
    rg=rg.filter(g=>(g.r+=(small?62:104)*dt)<g.R);
    rg.forEach(g=>{const q=g.r/g.R,a=g.a*clamp(g.r/90)*(1-q),b=10+q*46,r0=Math.max(0,g.r-b),r1=g.r+b;if(a<.003)return;
      const G=sx.createRadialGradient(g.x,g.y,r0,g.x,g.y,r1);for(const[t,f]of[[0,0],[.25,.18],[.5,1],[.75,.18],[1,0]])G.addColorStop(t,`rgba(228,208,164,${(a*f).toFixed(4)})`);
      sx.fillStyle=G;sx.beginPath();sx.arc(g.x,g.y,r1,0,Math.PI*2);sx.closePath();sx.moveTo(g.x+r0,g.y);sx.arc(g.x,g.y,r0,0,Math.PI*2);sx.fill('evenodd')});
    rf=requestAnimationFrame(drawRings);
  }
  const ring=()=>{if(!rf&&current==='v-home'){rl=performance.now();rf=requestAnimationFrame(drawRings)}};
  new ResizeObserver(ring).observe(sc);
  HALL.addEventListener('pointerdown',e=>{if(rg.length>4)return;const o=sc.getBoundingClientRect();rg.push({x:e.clientX-o.left,y:e.clientY-o.top,r:0,R:Math.max(300,o.width*.4),a:.18});ring()},{passive:true});

  /* Nghe tiêu: dải sóng ở đầu trang. hot: độ sáng từng thanh */
  let wf=0,wl=0,wt=0,wlife=0,wx=null,hot=[],wk=0;
  function drawWave(now){
    wf=0;const c=$('v-nghe').querySelector('.nghe-wave');if(!c||!c.clientWidth||!c.clientHeight)return;
    const cx=c.getContext('2d'),dt=Math.min(.05,(now-wl)/1000||.016);wl=now;const[w,h]=fit(c,cx),gap=w<600?6:8,n=Math.floor(w/gap);
    wlife=Math.max(0,wlife-dt/5);const v=smooth(Math.min(1,wlife*1.6));wt+=dt*v;wk+=((wx===null?0:1)-wk)*.1;
    if(hot.length!==n)hot=Array(n).fill(0);
    const head=(wt*.09%1.25)*n;
    for(let i=0;i<n;i++){
      const q=i/n,env=.18+.82*Math.abs(Math.sin(q*9.2+.6)*Math.sin(q*3.1+.35))**.8,rip=.55+.45*Math.sin(i*1.93)*Math.sin(i*.61+2),beat=1+.38*v*Math.sin(wt*4.2-i*.34);
      const near=wx===null?0:Math.exp(-((i*gap-wx)**2)/5200),play=Math.exp(-((i-head)**2)/(n*.5))*v;
      hot[i]+=(Math.max(near,play)-hot[i])*.14;const a=hot[i];
      const bh=Math.max(3,h*.8*env*rip*beat*(.72+.5*a));
      cx.fillStyle=`rgba(${Math.round(150+49*a)},${Math.round(146+18*a)},${Math.round(128-57*a)},${(.34+.6*a).toFixed(3)})`;
      cx.beginPath();cx.roundRect?cx.roundRect(i*gap,(h-bh)/2,2.5,bh,1.25):cx.rect(i*gap,(h-bh)/2,2.5,bh);cx.fill();
    }
    if(wlife>0||wk>.02&&wx!==null&&Math.abs(1-wk)>.02||hot.some((a,i)=>a>.02&&wx===null))wf=requestAnimationFrame(drawWave);
  }
  const sing=()=>{if(current!=='v-nghe')return;wlife=1;if(!wf){wl=performance.now();wf=requestAnimationFrame(drawWave)}};
  $('v-nghe').addEventListener('pointermove',e=>{const c=e.target.closest('.index-head')&&$('v-nghe').querySelector('.nghe-wave');wx=c?e.clientX-c.getBoundingClientRect().left:null;if(c)sing()},{passive:true});
  $('v-nghe').addEventListener('pointerleave',()=>{wx=null;sing()});
  new ResizeObserver(sing).observe($('v-nghe'));

  /* Con trỏ chuột: MỘT quầng sáng tròn vàng mờ dùng chung cho mọi trang (.cur). Quy tắc: quầng đi theo tay,
     tới chỗ bấm được thì thu lại và sáng hơn; thứ nằm gần quầng thì sáng lên (--n). Không trang nào có con trỏ riêng. */
  let L=null,lf=0,cur=null,cx=0,cy=0,cs=1,lt=0;
  // Đo hết rồi mới gán, và chỉ gán khi đổi: bảng Lưu trữ có gần 200 dòng
  const setN=xs=>xs.forEach(([e,v])=>{if(e._n!==v){e._n=v;v===''?e.style.removeProperty('--n'):e.style.setProperty('--n',v)}});
  const pace=(k,dt)=>1-Math.pow(1-k,dt*60);
  const HOT='a,button,select,input,summary,label,[role=button],[role=tab]';
  function light(now){
    lf=0;if(!L)return;const dt=Math.min(.1,Math.max(.004,(now-lt)/1000));lt=now;
    const show=L.on&&current!=='v-phong',to=show&&L.hot?.62:1;
    cx+=(L.x-cx)*pace(.16,dt);cy+=(L.y-cy)*pace(.16,dt);cs+=(to-cs)*pace(.12,dt);
    cur.style.transform=`translate3d(${cx.toFixed(1)}px,${cy.toFixed(1)}px,0) scale(${cs.toFixed(3)})`;cur.style.opacity=show?(L.hot?1:.8):0;
    const near=(q,f)=>setN([...document.querySelectorAll(q)].map(e=>[e,e.getBoundingClientRect()]).filter(([,b])=>b.bottom>-40&&b.top<innerHeight+40).map(([e,b])=>[e,L.on?f(b).toFixed(2):'']));
    if(current==='v-home')near('#rooms .entry .vit,.zero .vit',b=>clamp(1-Math.hypot(Math.max(b.left-cx,0,cx-b.right),Math.max(b.top-cy,0,cy-b.bottom))/220));
    else if(current==='v-luu-tru')near('#v-luu-tru tbody tr',b=>smooth(clamp(1-Math.abs(cy-(b.top+b.bottom)/2)/190)));
    if(Math.abs(L.x-cx)+Math.abs(L.y-cy)>.4||Math.abs(to-cs)>.004)lf=requestAnimationFrame(light);
  }
  const lamp=()=>{if(L&&!lf){lt=performance.now()-16;lf=requestAnimationFrame(light)}};
  if(FINE){
    cur=document.createElement('div');cur.className='cur';cur.setAttribute('aria-hidden','true');document.body.append(cur);
    addEventListener('pointermove',e=>{if(!L){cx=e.clientX;cy=e.clientY}L={x:e.clientX,y:e.clientY,on:true,hot:!!(e.target.closest&&e.target.closest(HOT))||e.target.style?.cursor==='pointer'};lamp();read()},{passive:true});
    document.documentElement.addEventListener('mouseleave',()=>{if(L){L.on=false;lamp();read()}});
  }
  /* Lời giới thiệu và lời kệ trong hồ sơ: câu ở tầm mắt (hoặc ngang con trỏ) sáng lên, các câu khác dịu xuống */
  let vf=0,fy=null;const INTRO=$('gioi-thieu');
  function verse(){
    vf=0;const v=current==='v-home'?$('intro-verse'):current==='v-detail'?$('verse'):null;if(!v)return;
    const b=v.getBoundingClientRect(),H=innerHeight;if(b.bottom<-H*.3||b.top>H*1.3){fy=null;return}
    const p=L&&L.on&&L.y>b.top-40&&L.y<b.bottom+40,to=Math.min(b.bottom,Math.max(b.top,p?L.y:H*.46));fy=fy===null?to:fy+(to-fy)*.12;
    const top=INTRO.getBoundingClientRect().top;setN([...v.querySelectorAll('.ln')].map(l=>{const r=l.getBoundingClientRect();return[l,smooth(clamp(1.12-Math.abs(fy-(r.top+r.bottom)/2)/(H*.24))).toFixed(2)]}));
    if(v.id==='intro-verse'){INTRO.style.setProperty('--fy',(fy-top).toFixed(1)+'px');INTRO.style.setProperty('--go',p?0:1)}
    if(Math.abs(to-fy)>.5)vf=requestAnimationFrame(verse);
  }
  const read=()=>{if(!vf)vf=requestAnimationFrame(verse)};
  addEventListener('scroll',read,{passive:true});
  /* Màn hình chạm: thứ đang ở tầm mắt sáng lên */
  let ef=0;const EYE={'v-home':'#rooms .entry .vit,.zero .vit','v-nghe':'#v-nghe .track','v-bo':'#v-bo .bo-group','v-luu-tru':'#v-luu-tru tbody tr'};
  function eye(){
    ef=0;const s=EYE[current];if(!s)return;const H=innerHeight,m=H*.46;
    const xs=[...document.querySelectorAll(s)].map(e=>[e,e.getBoundingClientRect()]).filter(([,r])=>r.height&&r.bottom>-60&&r.top<H+60).map(([e,r])=>[e,smooth(clamp(1-Math.max(r.top-m,0,m-r.bottom)/(H*.14))).toFixed(2)]);
    setN(xs);if(current==='v-nghe')xs.forEach(([e,v])=>e.classList.toggle('near',v>.95));
  }
  const look=()=>{if(!FINE&&!ef)ef=requestAnimationFrame(eye)};
  addEventListener('scroll',()=>{if(FINE)L&&lamp();else look();if(current==='v-home'&&scrollY<HALL.offsetHeight)ring();if(current==='v-nghe'&&scrollY<innerHeight)sing()},{passive:true});
  new ResizeObserver(look).observe($('main'));
  addEventListener('hashchange',()=>setTimeout(()=>{look();sing();ring();read();lamp()},80));
  setTimeout(()=>{look();sing();ring();read()},120);
}
})();
