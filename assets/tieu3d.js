/* La Quán Tiêu · Khung xem một cây tiêu ở trang hồ sơ, xoay được mọi phía.
   Kéo ngang: xoay quanh thân. Kéo dọc: lật cây để nhìn vào miệng hoặc đáy. Càng lật, khung càng tới gần nên mặt cắt luôn đầy khung.
   Chỉ dùng cho mô hình do tools/xoay360 dựng (assets/360/<số>/mo-hinh.glb): cao 1 đơn vị, đứng trên y = 0,
   ảnh nét của hai mặt cắt nằm trong extras.haiDau (tools/xoay360/hai-dau.py). Chỉ vẽ lại khi có thay đổi. */
import * as THREE from './vendor/three/three.module.min.js';
import { GLTFLoader } from './vendor/three/GLTFLoader.js';

const NGANG = Math.PI / 2, SANG = 2.4;   // SANG: mức nâng sáng mo-hinh.py đã áp vào vân (--sang); ở đây trả lại màu ảnh chụp
const kep = (v, a, b) => Math.min(b, Math.max(a, v));

const VERT = `varying vec2 vUv; varying vec3 vN, vP;
void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }`;
const FRAG = `uniform sampler2D map, mieng, goc, lo; uniform vec2 vung, co; uniform float suot; varying vec2 vUv; varying vec3 vN, vP;
void main(){
  vec2 q = vec2(vUv.x * 2., (vUv.y - vung.x) / (vung.y - vung.x)), l = vec2(fract(q.x), q.y);
  vec3 t = texture2D(map, vUv).rgb, c = t / (${SANG.toFixed(1)} - dot(t, vec3(.2126, .7152, .0722)) * ${(SANG - 1).toFixed(1)});
  vec3 m = texture2D(mieng, l).rgb, g = texture2D(goc, l).rgb;
  bool dau = vUv.y > vung.x && vUv.y < vung.y;
  if (dau && q.x < 1. && co.x > .5) c = m;
  if (dau && q.x >= 1. && co.y > .5) c = g;
  float f = abs(dot(normalize(vN), normalize(-vP)));
  if (!dau) c *= .5 + .5 * smoothstep(0., .75, f);   // thân tròn: tối dần về hai mép
  gl_FragColor = vec4(c, dau && suot > .5 ? 1. - (q.x < 1. ? texture2D(lo, l).r : texture2D(lo, l).g) : 1.);
  #include <colorspace_fragment>
}`;

// Lòng ống: màu tre (hoặc sơn) sát hai đầu, tối dần vào trong; gần đầu bên kia hắt sáng trở lại
const LONG_V = `attribute float sau; varying float vS; varying vec3 vN, vP;
void main(){ vS = sau; vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }`;
const LONG_F = `uniform vec3 m0, m1; uniform float nguoc; varying float vS; varying vec3 vN, vP;
void main(){
  float gan = mix(vS, 1. - vS, nguoc), xa = 1. - gan;
  vec3 tre = mix(m0, m1, smoothstep(.2, .8, vS));
  float luot = 1. - abs(dot(normalize(vN), normalize(-vP)));   // nhìn càng lướt, thành ống càng bóng
  vec3 c = tre * (.045 * exp(-gan * 14.) * (1. - exp(-gan * 45.)) + .004 + .5 * exp(-xa * 7.) * luot) + vec3(1., .9, .72) * .3 * exp(-xa * 26.) * pow(luot, 6.);
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;
const SANG_F = `varying vec2 vUv; void main(){ float r = length(vUv); gl_FragColor = vec4(mix(vec3(.93, .84, .69), vec3(.66, .5, .32), smoothstep(.4, 1., r)), 1.);
  #include <colorspace_fragment>
}`;

/* Ống rỗng nối hai viền lòng ống (extras.haiDau.long), uốn theo thân. P: đỉnh của lưới mo-hinh.py; huong: góc mô hình đã xoay. */
function longOng(P, long, huong) {
  const N = P.count, V = 49, HANG = (N - 392) / V, S = 48, K = 60, TAU = 2 * Math.PI, dinh = i => [P.getX(i), P.getY(i), P.getZ(i)];
  const tb = i0 => { const c = [0, 0, 0]; for (let i = 0; i < 48; i++) dinh(i0 + i).forEach((v, k) => { c[k] += v / 48; }); return c; };
  const dau = [['mieng', N - 343, 1], ['goc', N - 147, -1]].map(([t, i0, up]) => {
    const L = long[t], c = tb(i0), R = Array.from({ length: 48 }, (_, i) => { const p = dinh(i0 + i); return [Math.atan2(p[0] - c[0], p[2] - c[2]), Math.hypot(p[0] - c[0], p[2] - c[2])]; });
    const bk = g => { let a = 0, b = 0; for (const [h, r] of R) { const d = Math.abs(((g - h) % TAU + TAU + Math.PI) % TAU - Math.PI), w = 1 / (d + .02) ** 2; a += r * w; b += w; } return a / b; };
    const doi = (u, v) => { const x = (.5 - u) * 2 * up, z = (.5 - v) * 2, g = Math.atan2(x, z) + huong, r = Math.hypot(x, z) * bk(g); return [Math.sin(g) * r, Math.cos(g) * r]; };   // điểm trên ảnh → điểm trên mặt cắt, so với tâm c
    const o = doi(...L.tam), ds = L.r.map((r, i) => { const a = i / L.r.length * TAU, p = doi(L.tam[0] + r * Math.cos(a), L.tam[1] + r * Math.sin(a)); return [Math.atan2(p[0] - o[0], p[1] - o[1]), Math.hypot(p[0] - o[0], p[1] - o[1])]; });
    const r = Array.from({ length: S }, (_, i) => { const g = i / S * TAU; let a = 0, b = 0; for (const [h, q] of ds) { const d = Math.abs(((g - h) % TAU + TAU + Math.PI) % TAU - Math.PI), w = 1 / (d + .01) ** 3; a += q * w; b += w; } return a / b; });
    return { o, r, y: c[1], c, tb: r.reduce((a, b) => a + b) / S };
  });
  const than = Array.from({ length: HANG }, (_, i) => tb(i * V)), [A, B] = dau, truc = [], pos = [], sau = [], idx = [];
  for (let k = 0; k <= K; k++) {
    const t = k / K, y = A.y + (B.y - A.y) * t; let j = than.findIndex(c => c[1] <= y); if (j < 0) j = HANG - 1; if (!j) j = 1;
    const a = than[j - 1], b = than[j], f = kep((a[1] - y) / (a[1] - b[1] || 1), 0, 1), x0 = a[0] + (b[0] - a[0]) * f + A.o[0] * (1 - t) + B.o[0] * t, z0 = a[2] + (b[2] - a[2]) * f + A.o[1] * (1 - t) + B.o[1] * t;
    const w = Math.max(0, 1 - Math.min(t, 1 - t) / .06), q = t < .5 ? A : B, tr = (A.tb * (1 - t) + B.tb * t) * (1 - w);   // sát hai đầu theo viền thật, bên trong tròn đều
    truc.push([x0, y, z0, A.tb * (1 - t) + B.tb * t]);
    for (let i = 0; i <= S; i++) { const g = i / S * TAU, r = tr + q.r[i % S] * w; pos.push(x0 + Math.sin(g) * r * 1.03, y, z0 + Math.cos(g) * r * 1.03); sau.push(t); }
    if (k) for (let i = 0; i < S; i++) { const p = (k - 1) * (S + 1) + i, q = p + S + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('sau', new THREE.Float32BufferAttribute(sau, 1)); geo.setIndex(idx); geo.computeVertexNormals();
  const nap = k => {   // vòng sáng bịt đầu bên kia
    const g = new THREE.BufferGeometry(), i0 = k * (S + 1), p = [0, 0, 0], uv = [0, 0], ix = [];
    for (let i = 0; i < S; i++) { const q = pos.slice((i0 + i) * 3, (i0 + i) * 3 + 3); q.forEach((v, n) => { p[n] += v / S; }); p.push(...q); uv.push(Math.sin(i / S * TAU), Math.cos(i / S * TAU)); ix.push(0, i + 1, (i + 1) % S + 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g;
  };
  const M = 256, d = new Uint8Array(M * M * 4), lt = (L, u, v) => { const x = u - L.tam[0], y = v - L.tam[1], n = L.r.length, a = (Math.atan2(y, x) / TAU + 1) % 1 * n, i = Math.floor(a) % n, f = a - Math.floor(a); return kep(((L.r[i] * (1 - f) + L.r[(i + 1) % n] * f) - Math.hypot(x, y)) * 60 + .5, 0, 1) * 255; };
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const i = (y * M + x) * 4, u = (x + .5) / M, v = (y + .5) / M; d[i] = lt(long.mieng, u, v); d[i + 1] = lt(long.goc, u, v); d[i + 3] = 255; }
  const lo = new THREE.DataTexture(d, M, M); lo.magFilter = lo.minFilter = THREE.LinearFilter; lo.needsUpdate = true;
  // Ngắm từ giữa mặt cắt này sang đầu kia: chọn hướng ít vướng thành ống nhất, như người ta nghiêng ống tìm ánh sáng
  const ngam = (E, F) => { let tot = [-9]; const rr = F[3] * .9;
    for (let a = -8; a <= 8; a++) for (let b = -8; b <= 8; b++) { if (a * a + b * b > 64) continue; const X = F[0] + a / 8 * rr, Z = F[2] + b / 8 * rr; let h = 9;
      for (const c of truc) { const f = (c[1] - E[1]) / (F[1] - E[1]); h = Math.min(h, c[3] - Math.hypot(E[0] + (X - E[0]) * f - c[0], E[2] + (Z - E[2]) * f - c[2])); }
      h = Math.min(h, F[3] * .5) - (a * a + b * b) * 1e-6; if (h > tot[0]) tot = [h, X, Z]; }
    return new THREE.Vector3(E[0] - tot[1], E[1] - F[1], E[2] - tot[2]).normalize(); };
  return { geo, nap: [nap(4), nap(K - 4)], lo, ngam: [ngam(A.c, truc[K - 4]), ngam(B.c, truc[4])] };
}

/* host: phần tử chứa. o: { url, so, reduce, onReady(), onMove(dau) }; dau: 'mieng' | 'than' | 'goc' là phần đang nhìn thấy.
   Ném lỗi ngay nếu máy không có WebGL; trả về { el, ready, xem(dau), quay(dx, dy), goc(), tha(), stop() }. */
export function mount(host, o) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const el = renderer.domElement; el.setAttribute('aria-hidden', 'true'); host.append(el);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(16, 1, .05, 20), truc = new THREE.Group(), than = new THREE.Group(), thang = new THREE.Group();
  than.add(thang); truc.add(than); scene.add(truc);
  const don = [];   // những thứ phải giải phóng khi rời hồ sơ
  let nap = null, nguoc = null, ngam = null;   // nhìn suốt ống: hai vòng sáng, chỉ hiện vòng ở đầu bên kia
  let chet = false, xong = false, raf = 0, bk = .05, tamMieng = null, tamGoc = null;
  let yaw = 0, pitch = 0, gan = 1, vYaw = 0, bay = null, dau = '', quay = 0;
  let tren = NGANG, duoi = -NGANG;   // đầu nào chưa có ảnh chụp thì chỉ nghiêng để thấy, không phóng sát vào mặt trống

  // Cây lật quanh điểm giữa; máy lùi tiến để phần nhìn thấy vừa khung
  const v = new THREE.Vector3(), diem = [];
  function dat() {
    const k = THREE.MathUtils.smoothstep(Math.abs(pitch), .9, 1.45);
    if (ngam) thang.quaternion.identity().slerp(ngam[pitch < 0 ? 1 : 0], k);   // càng nhìn thẳng càng ngắm dọc lòng ống
    than.rotation.y = yaw; truc.rotation.x = pitch; truc.updateMatrixWorld(true);
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9, z1 = -9;
    for (const p of diem) { v.copy(p).applyMatrix4(thang.matrixWorld); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); z1 = Math.max(z1, v.z); }
    // Ngắm dần từ giữa thân sang chính giữa mặt cắt, để lúc nhìn thẳng thì mặt cắt nằm giữa khung dù thân cong
    const c = pitch >= 0 ? tamMieng : tamGoc;
    let cx = 0, cy = (y0 + y1) / 2, w = Math.max(x1, -x0) * 2, h = y1 - y0;
    if (c && k) { v.copy(c).applyMatrix4(thang.matrixWorld); cx = v.x * k; cy += (v.y - cy) * k; const r = c.r * 2.1; w += (r - w) * k; h += (r - h) * k; }
    const t = Math.tan(cam.fov * Math.PI / 360), xa = Math.max(h / t, w / t / cam.aspect) / 2 * 1.09 / gan;
    // Mặt cắt gần máy hơn tâm khung: đo khoảng cách từ chỗ gần nhất nên phối cảnh không làm tràn khung
    cam.position.set(cx, cy, z1 + xa); cam.near = Math.max(.01, xa * .5); cam.far = xa + 3; cam.updateProjectionMatrix();
    if (nap) { nap[0].visible = pitch < 0; nap[1].visible = pitch >= 0; nguoc.value = pitch < 0 ? 1 : 0; }
    const d = pitch > .5 ? 'mieng' : pitch < -.5 ? 'goc' : 'than'; if (d !== dau) { dau = d; o.onMove && o.onMove(d); }
  }
  const em = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  let truoc = 0;
  function khung(now) {
    raf = 0; if (chet || !xong) return;
    const dt = Math.min(50, now - truoc || 16); truoc = now; let nua = false;
    if (bay) {
      const p = Math.min(1, (now - bay.t) / bay.d), e = bay.deu ? p : em(p);
      yaw = bay.y0 + (bay.y1 - bay.y0) * e; pitch = bay.p0 + (bay.p1 - bay.p0) * e; gan = bay.g0 + (bay.g1 - bay.g0) * e;
      if (p < 1) nua = true; else bay = null;
    } else if (vYaw && !tay.size) { yaw += vYaw * dt; vYaw *= Math.exp(-dt / 260); if (Math.abs(vYaw) < 2e-5) vYaw = 0; else nua = true; }
    dat(); renderer.render(scene, cam); if (nua) ve();
  }
  const ve = () => { if (!raf && !chet) raf = requestAnimationFrame(khung); };
  function toi(y1, p1, d, deu) {
    vYaw = 0; if (o.reduce || !d) { yaw = y1; pitch = p1; gan = 1; bay = null; } else bay = { t: performance.now(), d, y0: yaw, y1, p0: pitch, p1, g0: gan, g1: 1, deu };
    ve();
  }
  const tron = a => Math.round(a / (2 * Math.PI)) * 2 * Math.PI;   // mặt trước gần nhất, khỏi quay ngược nhiều vòng

  const co = () => {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(w, h, false); cam.aspect = w / h;
    if (xong) { dat(); renderer.render(scene, cam); }   // vẽ ngay: đổi cỡ làm trắng khung
  };
  const ro = new ResizeObserver(co); ro.observe(host);

  /* Tay: một ngón kéo xoay và lật, hai ngón chụm để tới gần */
  const tay = new Map(); let chum = 0, luc = 0;
  const cach = () => { const [a, b] = [...tay.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const xuong = e => {
    if (e.button) return; tay.set(e.pointerId, { x: e.clientX, y: e.clientY }); host.setPointerCapture(e.pointerId); bay = null; vYaw = 0; quay = 1;
    if (tay.size === 2) chum = cach() / gan; host.classList.add('grab');
  };
  const keo = e => {
    const p = tay.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (tay.size === 2) { gan = kep(cach() / (chum || 1), 1, 4); ve(); return; }
    if (tay.size > 2) return;
    const s = 1 / Math.max(260, Math.min(host.clientWidth, host.clientHeight)), now = performance.now();
    api.quay(dx * s * 3.4, dy * s * 2.6); const vt = dx * s * 3.4 * Math.cos(pitch) / Math.max(8, now - luc); vYaw = o.reduce ? 0 : vYaw * .5 + vt * .5; luc = now;
  };
  const len = e => { if (!tay.delete(e.pointerId)) return; if (performance.now() - luc > 80) vYaw = 0; if (!tay.size) host.classList.remove('grab'); ve(); };
  const lan = e => { if (!e.ctrlKey) return; e.preventDefault(); bay = null; gan = kep(gan * Math.exp(-e.deltaY * .01), 1, 4); ve(); };   // chụm trên bàn di; cuộn thường vẫn cuộn trang
  const nghe = [['pointerdown', xuong], ['pointermove', keo], ['pointerup', len], ['pointercancel', len], ['wheel', lan]];
  nghe.forEach(([k, f]) => host.addEventListener(k, f, { passive: false }));

  const api = {
    el,
    quay(dx, dy) { bay = null; quay = 1; yaw += dx; pitch = kep(pitch + dy, duoi, tren); ve(); },
    xem(d) { quay = 1; toi(tron(yaw), d === 'mieng' ? tren : d === 'goc' ? duoi : 0, 1100); },
    tha() { tay.clear(); host.classList.remove('grab'); },   // khung bị dời chỗ giữa lúc đang kéo
    goc: () => ({ yaw, pitch, gan }),
    stop() {
      if (chet) return; chet = true; cancelAnimationFrame(raf); ro.disconnect(); nghe.forEach(([k, f]) => host.removeEventListener(k, f));
      don.forEach(x => { if (x.image && x.image.close) x.image.close(); x.dispose(); }); renderer.dispose(); renderer.forceContextLoss(); el.remove();
    },
  };
  const anh = async (parser, i) => {   // ảnh nét của một mặt cắt
    const t = new THREE.Texture(await createImageBitmap(new Blob([await parser.getDependency('bufferView', i)], { type: 'image/webp' })));
    t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; t.needsUpdate = true; don.push(t); return t;
  };
  api.ready = (async () => {
    const g = await new GLTFLoader().loadAsync(o.url); let mesh; g.scene.traverse(x => { if (x.isMesh) mesh = x; });
    const geo = mesh.geometry, map = mesh.material.map, hd = (g.parser.json.extras || {}).haiDau || {}; don.push(geo, map, mesh.material);
    if (chet) { don.forEach(x => x.dispose()); return; }
    const [m, k] = await Promise.all([hd.mieng, hd.goc].map(i => i == null ? null : anh(g.parser, i).catch(() => null)));
    if (chet) { don.forEach(x => x.dispose()); return; }
    map.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
      uniforms: { map: { value: map }, mieng: { value: m || map }, goc: { value: k || map }, vung: { value: new THREE.Vector2(...(hd.vung || [2, 3])) }, co: { value: new THREE.Vector2(m ? 1 : 0, k ? 1 : 0) }, lo: { value: null }, suot: { value: 0 } } });
    don.push(mat); mesh.material = mat; let ngamGoc = null;
    if (m && k && hd.long) {   // vẽ lòng ống trước, thân sau: chỗ khoét trên mặt cắt để lộ lòng ống
      const g = longOng(geo.attributes.position, hd.long, (o.so >= 1 && o.so <= 150 ? ((o.so - 1) % 50) * 7.2 : 0) * Math.PI / 180);
      const mau = t => new THREE.Vector3(...hd.long[t].mau), mo = new THREE.ShaderMaterial({ vertexShader: LONG_V, fragmentShader: LONG_F, side: THREE.DoubleSide, uniforms: { m0: { value: mau('mieng') }, m1: { value: mau('goc') }, nguoc: { value: 0 } } });
      const ong = new THREE.Mesh(g.geo, mo); ong.renderOrder = -2; mesh.add(ong); don.push(g.geo, mo, g.lo);
      const ms = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: SANG_F, side: THREE.DoubleSide }); don.push(ms);
      nap = g.nap.map(x => { const s = new THREE.Mesh(x, ms); s.renderOrder = -1; mesh.add(s); don.push(x); return s; }); nguoc = mo.uniforms.nguoc;
      ngamGoc = g.ngam;
      mat.uniforms.lo.value = g.lo; mat.uniforms.suot.value = 1; mat.transparent = true;
    }
    // Hàng lỗ bấm quay về phía người xem: mo-hinh.py đã xoay mô hình theo chỗ đứng của cây trong Phòng 3D
    const xoay = new THREE.Group(); xoay.rotation.y = -(o.so >= 1 && o.so <= 150 ? ((o.so - 1) % 50) * 7.2 : 0) * Math.PI / 180; mesh.position.y = -.5; xoay.add(mesh); thang.add(xoay); xoay.updateMatrixWorld(true);
    if (ngamGoc) ngam = ngamGoc.map((d, i) => new THREE.Quaternion().setFromUnitVectors(d.applyAxisAngle(new THREE.Vector3(0, 1, 0), xoay.rotation.y), new THREE.Vector3(0, i ? -1 : 1, 0)));
    // Vành miệng và vành đáy: tâm và bán kính để ngắm; điểm thưa trên thân để đo khung
    const P = geo.attributes.position, M = new THREE.Matrix4().multiplyMatrices(new THREE.Matrix4().makeRotationY(xoay.rotation.y), new THREE.Matrix4().makeTranslation(0, -.5, 0));
    const lay = i => new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(M), N = P.count;
    for (let i = 0; i < N; i += 7) diem.push(lay(i));
    const vanh = i0 => { const a = Array.from({ length: 48 }, (_, i) => lay(i0 + i)), c = a.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(48); c.r = Math.max(...a.map(p => p.distanceTo(c))); return c; };
    if (N > 392) { tamMieng = vanh(N - 343); tamGoc = vanh(N - 147); }   // hai mặt cắt là 2 × 196 đỉnh cuối cùng của lưới
    if (!m) tren = 1; if (!k) duoi = -1;
    xong = true; co();
    if (!quay && !o.reduce) toi(yaw + 2 * Math.PI, 0, 7000, true);   // một vòng chậm để người xem biết là xoay được
    ve(); o.onReady && o.onReady();
  })();
  return api;
}
