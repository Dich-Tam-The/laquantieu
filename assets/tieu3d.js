/* La Quán Tiêu · Khung xem một cây tiêu ở trang hồ sơ, xoay được mọi phía.
   Kéo ngang: xoay quanh thân. Kéo dọc: lật cây để nhìn vào miệng hoặc đáy. Càng lật, khung càng tới gần nên mặt cắt luôn đầy khung.
   Chỉ dùng cho mô hình do tools/xoay360 dựng (assets/360/<số>/mo-hinh.glb): cao 1 đơn vị, đứng trên y = 0,
   ảnh nét của hai mặt cắt nằm trong extras.haiDau (tools/xoay360/hai-dau.py). Chỉ vẽ lại khi có thay đổi. */
import * as THREE from './vendor/three/three.module.min.js';
import { GLTFLoader } from './vendor/three/GLTFLoader.js';
import { SANG, gocDung, longOng, vatLieu, khongGian, anhDau } from './long-ong.js?v=20261228l';

const NGANG = Math.PI / 2;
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

/* host: phần tử chứa. o: { url, so, reduce, onReady(), onMove(dau) }; dau: 'mieng' | 'than' | 'goc' là phần đang nhìn thấy.
   Ném lỗi ngay nếu máy không có WebGL; trả về { el, ready, xem(dau), quay(dx, dy), goc(), tha(), stop() }. */
export function mount(host, o) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const el = renderer.domElement; el.setAttribute('aria-hidden', 'true'); host.append(el);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(16, 1, .05, 20), truc = new THREE.Group(), than = new THREE.Group(), thang = new THREE.Group();
  than.add(thang); truc.add(than); scene.add(truc);
  const don = [];   // những thứ phải giải phóng khi rời hồ sơ
  let ho = null, kgXoay = null, ngam = null;   // nhìn suốt ống: hai khoảng hở, chỉ hiện cái ở đầu bên kia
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
    if (ho) { ho[0].visible = pitch < 0; ho[1].visible = pitch >= 0; kgXoay.value.setFromMatrix4(ho[0].matrixWorld); }   // cây lật, không gian đứng yên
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
    const t = await anhDau(parser, i); don.push(t); return t;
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
      const g = longOng(geo.attributes.position, hd.long, gocDung(o.so)), kg = khongGian(), { mo, ms, chung } = vatLieu(hd.long, g, hd.lo, kg.map); kg.gianNho(renderer);
      const ong = new THREE.Mesh(g.geo, mo); ong.renderOrder = -2; mesh.add(ong); don.push(g.geo, mo, ms, g.lo, kg);
      ho = g.ho.map(x => { const s = new THREE.Mesh(x, ms); s.renderOrder = -1; mesh.add(s); don.push(x); return s; }); kgXoay = chung.kgXoay;
      ngamGoc = g.ngam;
      mat.uniforms.lo.value = g.lo; mat.uniforms.suot.value = 1; mat.transparent = true;
    }
    // Hàng lỗ bấm quay về phía người xem: mo-hinh.py đã xoay mô hình theo chỗ đứng của cây trong Phòng 3D
    const xoay = new THREE.Group(); xoay.rotation.y = -gocDung(o.so); mesh.position.y = -.5; xoay.add(mesh); thang.add(xoay); xoay.updateMatrixWorld(true);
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
