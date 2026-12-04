/* 150 Cây Tiêu & 01 Shaku Hachi
   Dữ liệu: Google Sheets "Tiêu Sách" (Sheet1), dự phòng bằng data/snapshot.js.
   Giao diện chỉ hiển thị những gì có trong dữ liệu. Không tạo nội dung thay thế. */
(()=>{
'use strict';

const CONFIG={
  sheetId:'1Xfsw0LqgUq0vCm39x6cqBqfrjhUxZgziYQbAaBGJQ4I',
  sheetName:'Sheet1',
  range:'A2:P',
  site:'150 Cây Tiêu & 01 Shaku Hachi'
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

/* ---------- Mô hình dữ liệu ---------- */
// Dòng: [A số cũ, C tên, D thể tánh, E kệ, F giải nghĩa, G chức năng, H ghi chú, J ảnh, K video, L 360°, N bộ, O nhóm, P số hiệu, I mã web]
// Mã web (cột I) là mã in trên QR: …/c/<mã web>. Nếu thiếu, dùng số ở cột A.
function toItem(r){const src=+r[0];return{
  src, so:String(r[12]??'').trim(), n:NaN, ma:+(String(r[13]??'').trim()||src),
  raw:String(r[1]||'').trim(), name:clean(r[1]),
  the:clean(r[2]), ke:String(r[3]||'').replace(/\r/g,'').trim(),
  giai:clean(r[4]), ung:clean(r[5]), note:clean(r[6]),
  anh:String(r[7]||'').trim(), video:String(r[8]||'').trim(), v360:String(r[9]||'').trim(),
  bo:clean(r[10]), nhom:String(r[11]||'').split(/[;\n]/).map(s=>s.trim()).filter(Boolean)
}}
const isShaku=d=>/shaku\s*hachi/i.test(d.raw);
// Tên hiển thị (không sửa dữ liệu gốc): "Tú Ban Tiêu (số 0.151. Shakuhachi)" → "Tú Ban Tiêu (Shaku Hachi)".
// Bỏ phần số cũ "số 0.151." trong ngoặc, viết thống nhất "Shaku Hachi".
const dname=d=>d.name.replace(/\(\s*số\s*[\d.]+\.?\s*(?=[^)]*shaku\s*hachi)/i,'(').replace(/shaku\s*hachi/ig,'Shaku Hachi').trim();
const label=d=>d.n===0?'Pháp khí số 0 · Shaku Hachi':'Pháp khí số '+pad(d.n);
const kind=d=>d.n===0?'Shaku Hachi':'Tiêu';

// Số hiệu chính thức lấy từ cột P. Nếu cột P chưa đủ, tự quy đổi: Shaku Hachi = 0, các cây còn lại 1–150 theo thứ tự cột A.
function number(items){
  items.sort((a,b)=>a.src-b.src);
  if(items.every(d=>/^\d+$/.test(d.so)))items.forEach(d=>d.n=+d.so);
  else{let k=1;items.forEach(d=>{d.n=isShaku(d)?0:k++})}
  items.sort((a,b)=>a.n-b.n);
  const ok=items.length===151&&items.every((d,i)=>d.n===i);
  if(!ok)console.warn('Số hiệu không khớp cấu trúc 0 + 1–150',items.map(d=>[d.src,d.n,d.name]));
  return items;
}
let DATA=number((window.TIEU_SNAPSHOT||[]).map(toItem));
const byN=n=>DATA.find(d=>d.n===n);
const ZERO=()=>byN(0);
const byQR=code=>DATA.find(d=>d.ma===+code);
const FLUTES=()=>DATA.filter(d=>d.n>0);

/* ---------- Media ---------- */
function driveId(u){if(!/google/.test(u))return null;const m=u.match(/\/d\/([\w-]+)/)||u.match(/[?&]id=([\w-]+)/);return m?m[1]:null}
const imgSrc=(u,w=1600)=>{const d=driveId(u);return d?'https://lh3.googleusercontent.com/d/'+d+'=w'+w:u};
const imgSet=(u,ws)=>driveId(u)?ws.map(w=>imgSrc(u,w)+' '+w+'w').join(', '):'';
const ytId=u=>(u.match(/(?:youtu\.be\/|v=|shorts\/|embed\/|live\/)([\w-]{11})/)||[])[1];
let mvLoaded=false;
function loadMV(){if(mvLoaded)return;mvLoaded=true;const s=document.createElement('script');s.type='module';s.src='https://cdn.jsdelivr.net/npm/@google/model-viewer@3.5.0/dist/model-viewer.min.js';document.head.appendChild(s)}
function mediaHTML(u,kind,title){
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
function renderHall(){
  const f=FLUTES(),c=k=>f.concat(ZERO()||[]).filter(d=>d[k]).length;
  const cells=[[f.length,`Cây tiêu · số 1–${f.length}`],[DATA.filter(d=>d.n===0).length,'Shaku Hachi · số 0'],[c('ke'),'Bài kệ đã ghi nhận'],[c('the'),'Thể tánh đã xác lập']];
  const media=[[c('anh'),'Pháp khí có ảnh'],[c('v360'),'Pháp khí có tư liệu 360°']].filter(x=>x[0]>0);
  $('ledger').innerHTML=cells.concat(media).slice(0,4).map(x=>`<div><b>${x[0]}</b><span>${x[1]}</span></div>`).join('');
  const z=ZERO(),el=$('zero');
  if(!z){el.hidden=true;return}
  const stanza=z.ke.split(/\n\s*\n/)[0]||'';
  el.hidden=false;
  el.innerHTML=`<div class="wrap">
    <div class="glyph num" aria-hidden="true">0</div>
    <div>
      <p class="eyebrow">Pháp khí số 0 · Shaku Hachi</p>
      <h2 id="t-zero" class="title-l">${esc(dname(z))}</h2>
      ${z.the?`<p class="lede" style="margin-top:16px">${esc(z.the)}</p>`:''}
      ${stanza?`<p class="stanza">${esc(stanza.split('\n').map(s=>s.trim()).join('\n'))}</p>`:''}
      <a class="go" href="#${hid(0)}">Xem hồ sơ pháp khí</a>
    </div></div>`;
}

/* ---------- Danh mục ---------- */
const state={filter:'all',query:'',bo:'',nhom:'',view:(()=>{try{return localStorage.getItem('tieu-view')||'grid'}catch(e){return 'grid'}})()};
const FILTERS=[['all','Tất cả'],['ke','Có kệ'],['the','Có thể tánh'],['anh','Có ảnh'],['v360','Có 360°'],['video','Có video']];
function fillSelect(el,lbl,vals,cur){
  vals=[...new Set(vals)].sort((a,b)=>a.localeCompare(b,'vi'));el.hidden=!vals.length;
  el.innerHTML=`<option value="">${lbl}</option>`+vals.map(v=>`<option${v===cur?' selected':''}>${esc(v)}</option>`).join('');
}
function renderFilters(){
  const f=FLUTES();
  // Chỉ hiển thị bộ lọc có dữ liệu thực tế
  $('chips').innerHTML=FILTERS.map(([k,l])=>{const n=k==='all'?f.length:f.filter(d=>d[k]).length;if(!n)return '';
    return `<button class="chip" data-f="${k}" aria-pressed="${state.filter===k}">${l}<small>${n}</small></button>`}).join('');
  if(!f.some(d=>d[state.filter])&&state.filter!=='all')state.filter='all';
  fillSelect($('fBo'),'Tất cả các bộ',f.map(d=>d.bo).filter(Boolean),state.bo);
  fillSelect($('fNhom'),'Mọi nhóm chức năng',f.flatMap(d=>d.nhom),state.nhom);
  document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===state.view));
}
function entryHTML(d){
  const p=links(d.anh)[0],has=[d.ke&&'Kệ',d.anh&&'Ảnh',d.v360&&'360°',d.video&&'Video'].filter(Boolean);
  return `<a class="entry" href="#${hid(d.n)}">
    <div class="frame">${p?`<img src="${esc(imgSrc(p,600))}" srcset="${esc(imgSet(p,[400,600,900]))}" sizes="(max-width:600px) 100vw, 300px" alt="" loading="lazy" decoding="async">`:`<span class="n" aria-hidden="true">${d.n===0?'0':pad(d.n)}</span>`}</div>
    <div class="cap"><span class="no">${d.n===0?'SỐ 0 · SHAKU HACHI':'SỐ '+pad(d.n)}</span><h4>${esc(dname(d))}</h4>${d.the?`<p>${esc(d.the)}</p>`:''}${has.length?`<span class="has">${has.join(' · ')}</span>`:''}</div></a>`;
}
function rowHTML(d){
  const has=[d.ke&&'Kệ',d.anh&&'Ảnh',d.v360&&'360°',d.video&&'Video'].filter(Boolean);
  return `<a class="row" href="#${hid(d.n)}"><span class="no">${d.n===0?'0':pad(d.n)}</span><b>${esc(dname(d))}</b><i>${esc(d.the)}</i><span>${has.join(' · ')}</span></a>`;
}
function renderList(){
  const q=fold(state.query.trim());
  const match=d=>(state.filter==='all'||d[state.filter])&&(!state.bo||d.bo===state.bo)&&(!state.nhom||d.nhom.includes(state.nhom))
    &&(!q||fold([pad(d.n),String(d.n),d.name,kind(d),d.the,d.giai,d.ung,d.bo,d.nhom.join(' ')].join(' ')).includes(q));
  // Pháp khí số 0 có không gian riêng ở trên; chỉ xuất hiện trong danh mục khi người xem tìm kiếm.
  const rows=DATA.filter(d=>(d.n>0||q)&&match(d));
  const total=FLUTES().length;
  $('count').textContent=(q||state.filter!=='all'||state.bo||state.nhom)?`${rows.length} pháp khí phù hợp`:`${total} pháp khí`;
  if(!rows.length){$('rooms').innerHTML='<p class="empty">Không tìm thấy pháp khí phù hợp.</p>';return}
  const hasBo=FLUTES().some(d=>d.bo),groups=new Map();
  const roomOf=d=>{if(d.n===0)return 'Pháp khí số 0 · Shaku Hachi';if(hasBo)return d.bo||'Chưa xếp bộ';const a=Math.floor((d.n-1)/50)*50+1;return `Số ${pad(a)} – ${pad(a+49)}`};
  rows.forEach(d=>{const g=roomOf(d);if(!groups.has(g))groups.set(g,[]);groups.get(g).push(d)});
  const list=state.view==='list';
  $('rooms').innerHTML=[...groups].map(([g,ds])=>`<section class="room"><div class="room-h"><h3>${esc(g)}</h3><span class="meta">${ds.length} pháp khí</span></div>
    <div class="${list?'list':'grid'}">${ds.map(list?rowHTML:entryHTML).join('')}</div></section>`).join('');
}

/* ---------- Hồ sơ pháp khí ---------- */
function verseHTML(ke){
  return ke.split(/\n\s*\n/).map(st=>`<p>${st.split('\n').map(l=>esc(l.trim())).filter(Boolean).join('<br>')}</p>`).join('');
}
function renderDetail(n){
  const i=DATA.findIndex(d=>d.n===n);if(i<0){notFound('Pháp khí số '+n);location.replace('#');return}
  const d=DATA[i],prev=DATA[i-1],next=DATA[i+1],name=dname(d);
  const items=links(d.anh).map((u,j)=>({k:'img',u,t:`Ảnh ${j+1}`}));
  const v=links(d.v360)[0]||d.v360;if(d.v360)items.push({k:'v360',u:v,t:'Góc nhìn 360°'});
  const facts=[['Thể tánh',d.the,'lg'],['Giải nghĩa',d.giai],['Chức năng · Ứng dụng',d.ung],['Bộ',d.bo],['Nhóm chức năng',d.nhom.join(' · ')],['Ghi chú',d.note]].filter(x=>x[1]);
  const pending=[!d.the&&'thể tánh',!d.giai&&'giải nghĩa',!d.ung&&'chức năng',!d.ke&&'bài kệ',!items.length&&'tư liệu hình ảnh'].filter(Boolean);
  const vid=links(d.video)[0]||d.video;
  $('v-detail').innerHTML=`
  <div class="wrap">
    <nav class="crumbs" aria-label="Vị trí"><a href="#danh-muc">Pháp khí</a> &nbsp;/&nbsp; ${esc(label(d))}</nav>
    <header class="ident">
      <div class="glyph num" aria-hidden="true">${d.n===0?'0':pad(d.n)}</div>
      <div>
        <p class="eyebrow">${esc(label(d))}</p>
        <h1 class="title-l">${esc(name)}</h1>
        ${d.the?`<p class="alt">${esc(d.the)}</p>`:''}
      </div>
    </header>
    <div class="dossier">
      <section aria-label="Tư liệu thị giác">
        <div class="vis-stage" id="stage"></div>
        <div class="vis-bar">${items.length>1?`<div class="thumbs" role="group" aria-label="Chọn góc nhìn">${items.map((m,j)=>m.k==='img'
          ?`<button data-m="${j}" aria-pressed="${j===0}" aria-label="${esc(m.t)}"><img src="${esc(imgSrc(m.u,200))}" alt="" loading="lazy"></button>`
          :`<button class="t360" data-m="${j}" aria-pressed="${j===0}" aria-label="${esc(m.t)}">360°</button>`).join('')}</div>`:'<span></span>'}
          <span class="vis-cap" id="viscap"></span></div>
      </section>
      <section aria-labelledby="t-facts">
        <p class="eyebrow" id="t-facts" style="margin-bottom:24px">Thể tánh &amp; chức năng</p>
        ${facts.length?`<dl class="facts">${facts.map(f=>`<div><dt>${f[0]}</dt><dd${f[2]?` class="${f[2]}"`:''}>${esc(f[1])}</dd></div>`).join('')}</dl>`:''}
        ${pending.length?`<p class="pending">Hồ sơ đang được bổ sung: ${pending.join(', ')}.</p>`:''}
      </section>
    </div>
  </div>
  ${d.ke||vid?`<section class="verse-room" aria-labelledby="t-verse"><div class="wrap">
    ${d.ke?`<p class="eyebrow">Bài kệ</p><h2 id="t-verse">${esc(name)}</h2><div class="verse">${verseHTML(d.ke)}</div><div class="seal" aria-hidden="true"></div>`:`<h2 id="t-verse" class="title-m" style="font-style:normal">Thầy đọc kệ</h2>`}
    ${vid?`<div class="recital"><p class="eyebrow">Thầy đọc kệ</p><div class="vid">${mediaHTML(vid,'video','Thầy đọc kệ '+name)}</div></div>`:''}
  </div></section>`:''}
  <div class="wrap"><nav class="pager" aria-label="Pháp khí liền kề">
    ${prev?`<a class="prev" href="#${hid(prev.n)}"><span class="meta">← Số ${prev.n===0?'0':pad(prev.n)}</span><b>${esc(dname(prev))}</b></a>`:'<span></span>'}
    <a class="home" href="#danh-muc">Toàn bộ pháp khí</a>
    ${next?`<a class="next" href="#${hid(next.n)}"><span class="meta">Số ${pad(next.n)} →</span><b>${esc(dname(next))}</b></a>`:'<span></span>'}
  </nav></div>`;
  const show=j=>{
    const st=$('stage'),cap=$('viscap');
    if(!items.length){st.innerHTML=`<div class="vis-empty"><span class="n num" aria-hidden="true">${d.n===0?'0':pad(d.n)}</span><p>Tư liệu hình ảnh của pháp khí này đang được thực hiện.</p></div>`;cap.textContent='';return}
    const m=items[j];st.innerHTML=mediaHTML(m.u,m.k,`${name}: ${m.t}`);
    cap.textContent=m.k==='v360'?'Góc nhìn 360° · kéo để xoay':(items.filter(x=>x.k==='img').length>1?`${m.t} / ${items.filter(x=>x.k==='img').length}`:'');
    document.querySelectorAll('.thumbs button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.m===j));
  };
  show(0);
  $('v-detail').onclick=e=>{const b=e.target.closest('[data-m]');if(b)show(+b.dataset.m)};
  setMeta(`${label(d)} · ${name} — ${CONFIG.site}`,[label(d)+' · '+name,d.the,d.giai].filter(Boolean).join('. ')+'.');
}

/* ---------- Chỉ mục Thể tánh ---------- */
function renderThe(){
  const xs=DATA.filter(d=>d.the).sort((a,b)=>a.the.localeCompare(b.the,'vi'));
  $('v-the-tanh').innerHTML=`<div class="wrap">
    <header class="index-head"><p class="eyebrow">Thể tánh</p><h1 class="title-l" style="margin-top:16px">Thể tánh của các pháp khí</h1>
    <p class="lede">Thể tánh đã được xác lập cho ${xs.length} trên ${DATA.length} pháp khí. Danh mục sẽ tiếp tục được bổ sung theo tư liệu gốc.</p></header>
    <div class="idx">${xs.map(d=>`<a href="#${hid(d.n)}"><span class="k">${esc(d.the)}</span><span class="w"><span class="num">${d.n===0?'0':pad(d.n)}</span>${esc(dname(d))}</span></a>`).join('')}</div>
  </div>`;
  setMeta(`Thể tánh — ${CONFIG.site}`,'Danh mục thể tánh của các pháp khí trong bộ sưu tập 150 Cây Tiêu & 01 Shaku Hachi.');
}

/* ---------- Chỉ mục Kệ ---------- */
function renderKe(){
  const xs=DATA.filter(d=>d.ke);
  $('v-ke').innerHTML=`<div class="wrap">
    <header class="index-head"><p class="eyebrow">Kệ</p><h1 class="title-l" style="margin-top:16px">Những bài kệ</h1>
    <p class="lede">${xs.length} bài kệ đã được ghi nhận. Mỗi bài kệ gắn với một pháp khí và được trình bày nguyên văn.</p></header>
    <div class="verses">${xs.map(d=>{const first=d.ke.split(/\n\s*\n/)[0].split('\n').map(s=>s.trim()).filter(Boolean).slice(0,4).join('\n');
      return `<a href="#${hid(d.n)}"><span class="no">${d.n===0?'SỐ 0 · SHAKU HACHI':'SỐ '+pad(d.n)}</span><h3>${esc(dname(d))}</h3><blockquote>${esc(first)}</blockquote></a>`}).join('')}</div>
  </div>`;
  setMeta(`Kệ — ${CONFIG.site}`,'Những bài kệ gắn với các pháp khí trong bộ sưu tập 150 Cây Tiêu & 01 Shaku Hachi.');
}

/* ---------- Metadata ---------- */
const DEF_DESC=document.querySelector('meta[name=description]').content,DEF_TITLE=document.title;
function setMeta(t,desc){document.title=t;document.querySelector('meta[name=description]').content=desc||DEF_DESC}

/* ---------- Định tuyến ---------- */
// Đường dẫn mới: #phap-khi-NNN (số hiệu chính thức). Đường dẫn cũ theo số cột A: #cay-NNN, /c/NNN, ?c=NNN.
const VIEWS=['v-home','v-detail','v-the-tanh','v-ke'];
let current='',homeScroll=0;
function canonicalize(){
  const h=location.hash;let m;
  if((m=h.match(/^#cay-(\d+)$/))){const d=byQR(m[1]);if(!d)notFound('mã '+m[1]);history.replaceState(null,'',d?'#'+hid(d.n):'#');return}
  if((m=h.match(/^#hien-vat-(\d+)$/))){history.replaceState(null,'','#'+hid(+m[1]));return}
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
  else if(h==='#the-tanh'){view='v-the-tanh';nav='the-tanh'}
  else if(h==='#ke'){view='v-ke';nav='ke'}
  else if(h==='#danh-muc')nav='catalogue';
  if(current==='v-home'&&view!=='v-home')homeScroll=window.scrollY;
  if(view!=='v-home'&&$('notice'))$('notice').hidden=true;
  VIEWS.forEach(v=>$(v).hidden=v!==view);
  document.querySelectorAll('[data-nav]').forEach(a=>{if(a.dataset.nav===nav)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  if(view==='v-detail'){renderDetail(+m[1]);window.scrollTo(0,0)}
  else if(view==='v-the-tanh'){renderThe();window.scrollTo(0,0)}
  else if(view==='v-ke'){renderKe();window.scrollTo(0,0)}
  else{
    renderHall();renderList();setMeta(DEF_TITLE,DEF_DESC);
    if(h==='#danh-muc'||h==='#zero'){const t=$(h.slice(1));if(t)t.scrollIntoView()}
    else if(current&&current!=='v-home')window.scrollTo(0,homeScroll);
    else if(!h)window.scrollTo(0,0);
  }
  current=view;
}

/* ---------- Sự kiện ---------- */
$('chips').addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(!b)return;state.filter=b.dataset.f;document.querySelectorAll('[data-f]').forEach(x=>x.setAttribute('aria-pressed',x===b));renderList()});
document.querySelector('.views').addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(!b)return;state.view=b.dataset.view;try{localStorage.setItem('tieu-view',state.view)}catch(_){}
  document.querySelectorAll('[data-view]').forEach(x=>x.setAttribute('aria-pressed',x===b));renderList()});
$('q').addEventListener('input',e=>{state.query=e.target.value;renderList()});
$('fBo').addEventListener('change',e=>{state.bo=e.target.value;renderList()});
$('fNhom').addEventListener('change',e=>{state.nhom=e.target.value;renderList()});
window.addEventListener('hashchange',route);

/* ---------- Đồng bộ Google Sheets ---------- */
async function live(){
  try{
    const url=`https://docs.google.com/spreadsheets/d/${CONFIG.sheetId}/gviz/tq?tqx=out:json&headers=0&sheet=${encodeURIComponent(CONFIG.sheetName)}&range=${CONFIG.range}`;
    const txt=await (await fetch(url,{cache:'no-store'})).text();
    const j=JSON.parse(txt.slice(txt.indexOf('{'),txt.lastIndexOf('}')+1));
    const v=c=>c==null||c.v==null?'':(typeof c.v==='number'?c.v:String(c.v));
    // Mọi dòng có tên (cột C) đều được hiển thị; nếu cột A còn trống thì dùng thứ tự dòng.
    const rows=j.table.rows.map((r,i)=>[r.c||[],i]).filter(([c])=>v(c[2])!=='')
      .map(([c,i])=>[v(c[0])===''?i+1:v(c[0]),v(c[2]),v(c[3]),v(c[4]),v(c[5]),v(c[6]),v(c[7]),v(c[9]),v(c[10]),v(c[11]),v(c[13]),v(c[14]),v(c[15]),v(c[8])]);
    if(rows.length){DATA=number(rows.map(toItem));renderFilters();const y=window.scrollY;current='';route();window.scrollTo(0,y);$('sync').textContent='Dữ liệu đồng bộ trực tiếp từ bảng tính “Tiêu Sách”.'}
  }catch(e){$('sync').textContent='Đang hiển thị bản lưu của bảng tính “Tiêu Sách”.'}
  resolvePending();
}

initialURL();renderFilters();route();live();
})();
