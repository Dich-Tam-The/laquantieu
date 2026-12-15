/* Không gian trưng bày 3D · La Quán Tiêu
   ------------------------------------------------------------
   Một phòng trưng bày tròn: pháp khí số 0 (Shaku Hachi) ở trung tâm, các cây tiêu đứng trên các vòng,
   mỗi vòng là một gian 50 pháp khí (001–050, 051–100, 101–150…). Từ số 151 trở đi, pháp khí được đặt rải rác quanh phòng, ngoài vòng thứ ba.
   Mỗi trụ đứng là VỊ TRÍ của một pháp khí, không phải hình dáng của nó. Khi cột L trong Sheet có
   link mô hình .glb/.gltf, mô hình thật được tải và mọc lên ở đúng vị trí, thay cho trụ.

   Chuyển động theo nhịp:
   - Mỗi trụ có trạng thái hiện tại (chiều cao, độ nhấc, màu) tiến dần về trạng thái đích theo đường cong
     giảm tốc, nên mọi thay đổi đều mượt; các thay đổi được xếp lịch lệch nhau để tạo thành nhịp sóng.
   - Mở phòng: số 0 mọc trước, rồi từng gian quét vòng. Chọn gian: các vòng sáng/tối dần theo vệt quét.
     Chọn pháp khí: trụ nhấc lên, các trụ bên cạnh gợn theo. Máy quay bay theo cung tròn quanh vật.
   - Khi đứng yên lâu ở toàn cảnh, phòng xoay rất chậm; chạm vào là dừng.
   - Người xem tắt chuyển động: mọi thứ hiện ngay, không bay, không xoay.
   Chỉ vẽ lại khi có thay đổi. */
import * as THREE from './vendor/three/three.module.min.js';
import { OrbitControls } from './vendor/three/OrbitControls.js';
import { GLTFLoader } from './vendor/three/GLTFLoader.js';

const C = {
  bg: '#100904', floor: '#170E07', line: '#40372E', rod: '#B9A993', rodDim: '#3E3125',
  hover: '#E3D3BD', pick: '#FFEDD7', mark: '#E2671F', plinth: '#26190F', label: '#BCAD9C'
};
const ROD_H = 1.6, ROD_R = 0.022, PER_RING = 50, R0 = 3.2, GAP = 2.0;
// 150 cây đầu đứng trên ba vòng; từ số 151 trở đi đặt rải rác quanh phòng, ngoài vòng thứ ba
const RINGS = 3, LAST = RINGS * PER_RING, R_OUT = R0 + (RINGS - 1) * GAP + 1.5;
// Số giả ngẫu nhiên cố định theo số hiệu: mỗi lần mở trang, pháp khí vẫn đứng đúng chỗ cũ
const rnd = (n, t) => { const x = Math.sin(n * 127.1 + t * 311.7) * 43758.5453; return x - Math.floor(x); };
// Đặt rải rác: thử nhiều chỗ ngẫu nhiên quanh phòng, chọn chỗ đủ xa các pháp khí đã đặt (chỉ xét số nhỏ hơn,
// nên thêm pháp khí mới không làm xê dịch pháp khí cũ)
function scatter(ns) {
  const out = new Map(), done = [];
  ns.slice().sort((a, b) => a - b).forEach(n => {
    const band = 3.2 + done.length * 0.05;
    let best = null, bestD = -1;
    for (let t = 0; t < 48; t++) {
      const th = rnd(n, t * 2) * Math.PI * 2, r = R_OUT + Math.sqrt(rnd(n, t * 2 + 1)) * band;
      const p = new THREE.Vector3(r * Math.sin(th), 0, r * Math.cos(th));
      const d = done.reduce((m, q) => Math.min(m, Math.hypot(p.x - q.x, p.z - q.z)), Infinity);
      if (d >= 1.6) { best = p; break; }
      if (d > bestD) { bestD = d; best = p; }
    }
    done.push(best); out.set(n, best);
  });
  return out;
}
// Bố cục thuần (không phụ thuộc cảnh): số hiệu → toạ độ sàn, vòng, ô. Số 0 ở tâm; 1–150 trên ba vòng; từ 151 rải rác.
export function layout(items) {
  const out = new Map(), sc = scatter(items.map(d => d.n).filter(n => n > LAST));
  for (const d of items) {
    const n = d.n;
    if (n === 0) { out.set(n, { x: 0, z: 0, ring: -1, slot: 0 }); continue; }
    if (n > LAST) { const p = sc.get(n); out.set(n, { x: p.x, z: p.z, ring: RINGS, slot: n - LAST - 1 }); continue; }
    const k = Math.floor((n - 1) / PER_RING), i = (n - 1) % PER_RING, r = R0 + k * GAP, th = -i * (Math.PI * 2 / PER_RING);
    out.set(n, { x: r * Math.sin(th), z: r * Math.cos(th), ring: k, slot: i });
  }
  return out;
}
const IDLE_MS = 7000;                       // đứng yên bao lâu thì phòng bắt đầu xoay chậm
// Nhịp chuyển động: kéo xong thì phòng còn trôi chậm rồi dừng (quán tính); cuộn thì lại gần / lùi xa từ từ
const DAMP = 0.035, SPIN = 0.3, ZOOM_RATE = 3;
const inOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const fold = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
const pad = n => String(n).padStart(3, '0');
const isModel = u => /\.(glb|gltf)(\?|#|$)/i.test(u || '');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function mount(root, items, opts = {}) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = root.querySelector('canvas');
  const ui = {
    card: root.querySelector('.g3d-card'), tag: root.querySelector('.g3d-tag'),
    halls: root.querySelector('.g3d-halls'), find: root.querySelector('.g3d-find input'), fail: root.querySelector('.g3d-fail')
  };

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    ui.fail.hidden = false; canvas.hidden = true;
    return { show() {}, hide() {}, update() {}, focus() {} };
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.bg);
  scene.fog = new THREE.Fog(C.bg, 16, 34);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  // Phòng tối hơn trước để vũng đèn rọi dưới từng trụ hiện rõ; ánh sáng chính rọi gần như thẳng từ trên xuống
  scene.add(new THREE.HemisphereLight('#FFE6C9', '#140B05', 0.6));
  const key = new THREE.DirectionalLight('#FFF1DE', 1.15); key.position.set(1.5, 12, 3); scene.add(key);
  const rim = new THREE.DirectionalLight('#E2671F', 0.55); rim.position.set(-6, 3, -8); scene.add(rim);  // viền ấm phía sau như ánh đèn phòng tối

  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, {
    enableDamping: !reduce, dampingFactor: DAMP, enablePan: false, minDistance: 2.6, maxDistance: 30,
    minPolarAngle: THREE.MathUtils.degToRad(12), maxPolarAngle: THREE.MathUtils.degToRad(84),
    rotateSpeed: 0.42, zoomSpeed: 0.7, autoRotateSpeed: 0
  });
  controls.target.set(0, 0.7, 0);

  let dirty = true, visible = false, raf = 0, anim = null, lastT = 0, idleAt = performance.now();
  controls.addEventListener('change', () => { dirty = true; placeTag(); });
  controls.addEventListener('start', () => wake());

  /* ---------- Bố cục ---------- */
  let list = [], pos = [], world = new THREE.Group(); scene.add(world);
  let rods, proxies, bases, pools, hall = -1, hover = -1, sel = -1;
  let models = new Map();                   // số hiệu → { wrap, scale, i }
  const known = new Set();                  // số hiệu đã có mặt (để chỉ pháp khí MỚI mới mọc lên khi cập nhật)
  // Trạng thái từng trụ: hiện tại (cur) và đích (tgt); lịch thay đổi (plan) để tạo nhịp
  let cur = [], tgt = [], plan = [];
  const tmp = new THREE.Object3D(), col = new THREE.Color(), M0 = new THREE.Matrix4().makeScale(0, 0, 0);

  const ringOf = d => d.n === 0 ? -1 : d.n > LAST ? RINGS : Math.floor((d.n - 1) / PER_RING);
  const slotOf = d => d.n === 0 ? 0 : d.n > LAST ? d.n - LAST - 1 : (d.n - 1) % PER_RING;
  let rFar = R0 + (RINGS - 1) * GAP;       // bán kính xa nhất có pháp khí
  const heightOf = d => d.n === 0 ? 1.9 : ROD_H;
  const radiusOf = d => d.n === 0 ? 0.045 : ROD_R;

  function floorLabel(text, r) {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 192;
    const g = cv.getContext('2d'); g.fillStyle = C.label; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '400 112px "Cormorant Garamond", Georgia, serif'; g.fillText(text, 512, 100);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.49), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, fog: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(0, 0.003, r - 0.72); return m;
  }
  let labels = [];
  // Vòng đánh dấu trên sàn quanh pháp khí đang chọn: phân biệt bằng hình, không chỉ bằng màu
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 64), new THREE.MeshBasicMaterial({ color: C.mark, transparent: true, opacity: 0, depthWrite: false, fog: false }));
  marker.rotation.x = -Math.PI / 2; marker.visible = false; scene.add(marker);
  let markA = 0, markT = 0;
  /* ---------- Đèn rọi từng trụ ----------
     Mỗi trụ có một vũng sáng ấm trên sàn (một lớp phẳng cộng sáng, không phải đèn thật, nên nhẹ máy).
     Độ sáng theo trạng thái trụ: đang mọc lên thì sáng dần, rê chuột / chọn thì sáng hơn, ngoài gian đang xem thì tắt bớt.
     Pháp khí đang chọn có thêm một luồng sáng mờ rọi từ trên xuống. */
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.55)');
    gr.addColorStop(0.7, 'rgba(255,255,255,.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const POOL = new THREE.Color('#E6CDAE');  // ấm nhưng ngả kem, không tươi
  const poolGeo = new THREE.PlaneGeometry(1, 1); poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const beamTex = (() => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 128;
    const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,.35)'); gr.addColorStop(0.88, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,.2)');  // mờ ở chân để mép nón không in vệt trên sàn
    g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const beamGeo = new THREE.CylinderGeometry(0.06, 0.42, 4.2, 40, 1, true); beamGeo.translate(0, 2.1, 0);
  // Ba lớp nón lồng nhau cùng một chất liệu: chồng lên nhau ở lõi, mỏng dần ra mép, nên luồng sáng không có viền cứng
  const beamMat = new THREE.MeshBasicMaterial({ map: beamTex, color: '#E9D5BC', transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.FrontSide, toneMapped: false });
  const beam = new THREE.Group();
  [0.45, 0.72, 1].forEach(k => { const m = new THREE.Mesh(beamGeo, beamMat); m.scale.set(k, 1, k); beam.add(m); });
  beam.material = beamMat; beam.visible = false; scene.add(beam);
  const PC = new THREE.Color(), BEAM = 0.045;
  function poolOf(i) {
    // Độ sáng lấy theo màu trụ (đã chuyển màu mượt): trụ thường ~0.23, rê chuột ~0.37, đang chọn ~0.48, trụ bị làm mờ ~0.02
    const s = cur[i], l = 0.2126 * s.c.r + 0.7152 * s.c.g + 0.0722 * s.c.b;
    return PC.copy(POOL).multiplyScalar(l * l * 0.5 * Math.max(0, Math.min(1, s.h)));
  }
  function placeMarker() {
    const i = sel; markT = i >= 0 && list[i] ? 1 : 0;
    if (!markT) { if (reduce) { markA = 0; marker.visible = false; beam.visible = false; dirty = true; } return; }
    const p = pos[i], r = list[i].n === 0 ? 0.74 : 0.17;
    marker.position.set(p.x, 0.004, p.z); marker.scale.setScalar(r); marker.visible = true;
    beam.position.set(p.x, list[i].n === 0 ? 0.3 : 0, p.z); beam.scale.set(list[i].n === 0 ? 2.2 : 1, 1, list[i].n === 0 ? 2.2 : 1);
    if (reduce) { markA = 1; marker.material.opacity = 0.65; beam.material.opacity = BEAM; beam.visible = true; }
    dirty = true;
  }

  // Lịch thay đổi: sau `delay` giây, đặt đích mới cho trụ i
  function schedule(i, props, delay = 0) {
    if (reduce || delay <= 0) { Object.assign(tgt[i], props); return; }
    plan.push({ at: performance.now() + delay * 1000, i, props });
  }

  function build(data, entrance) {
    // Giữ nguyên trạng thái, lịch nhịp và mô hình đã tải của các pháp khí cũ khi dữ liệu được cập nhật
    const old = new Map(list.map((d, i) => [d.n, { c: cur[i], t: tgt[i] }]));
    const oldPlan = plan.map(p => ({ ...p, n: list[p.i] && list[p.i].n }));
    world.clear(); plan = [];
    list = data.slice().sort((a, b) => a.n - b.n);
    const L = layout(list); pos = list.map(d => { const q = L.get(d.n); return new THREE.Vector3(q.x, d.n === 0 ? 0.3 : 0, q.z); });
    for (const [n, m] of models) { const d = list.find(x => x.n === n); if (!d || d.model !== m.url) models.delete(n); }
    const rings = Math.min(RINGS, Math.max(1, ...list.map(d => ringOf(d) + 1)));
    rFar = Math.max(R0 + (rings - 1) * GAP, ...pos.map(p => Math.hypot(p.x, p.z)));
    const rMax = rFar;
    scene.fog.far = Math.max(34, 26 + rFar);

    const floor = new THREE.Mesh(new THREE.CircleGeometry(rMax + 2.4, 128), new THREE.MeshStandardMaterial({ color: C.floor, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2; world.add(floor);
    const lineMat = new THREE.MeshBasicMaterial({ color: C.line });
    labels = [];
    for (let k = 0; k < rings; k++) {
      const r = R0 + k * GAP, ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.006, r + 0.006, 256), lineMat);
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.002; world.add(ring);
      const lb = floorLabel(`${pad(k * PER_RING + 1)} – ${pad(k * PER_RING + PER_RING)}`, r);
      lb.userData.show = entrance && !reduce ? performance.now() + (0.6 + k * 0.45) * 1000 : 0;
      if (!lb.userData.show) lb.material.opacity = 1;
      labels.push(lb); world.add(lb);
    }
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.3, 64), new THREE.MeshStandardMaterial({ color: C.plinth, roughness: 0.9 }));
    plinth.position.y = 0.15; world.add(plinth);

    const n = list.length;
    const rodGeo = new THREE.CylinderGeometry(1, 1, 1, 12); rodGeo.translate(0, 0.5, 0);
    rods = new THREE.InstancedMesh(rodGeo, new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 }), n);
    rods.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    bases = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 0.012, 24), new THREE.MeshStandardMaterial({ color: C.plinth, roughness: 1 }), n);
    proxies = new THREE.InstancedMesh(rodGeo, new THREE.MeshBasicMaterial({ visible: false }), n);
    pools = new THREE.InstancedMesh(poolGeo, poolMat, n); pools.renderOrder = 1;
    cur = []; tgt = [];
    list.forEach((d, i) => {
      const p = pos[i], h = heightOf(d), fresh = entrance || !known.has(d.n);
      tmp.position.copy(p); tmp.rotation.set(0, 0, 0);
      tmp.scale.set(d.n === 0 ? 0.3 : 0.14, h + 0.1, d.n === 0 ? 0.3 : 0.14); tmp.updateMatrix(); proxies.setMatrixAt(i, tmp.matrix);
      tmp.position.y = p.y + 0.006; tmp.scale.set(1, 1, 1); tmp.updateMatrix(); bases.setMatrixAt(i, d.n === 0 ? M0 : tmp.matrix);
      const base = colorFor(i, d), o = !entrance && old.get(d.n);
      if (o) { cur.push(o.c); tgt.push(o.t); known.add(d.n); return; }
      cur.push({ h: fresh && !reduce ? 0 : 1, lift: 0, c: new THREE.Color(base) });
      tgt.push({ h: fresh && !reduce ? 0 : 1, lift: 0, c: new THREE.Color(base) });
      // Nhịp mọc lên: số 0 trước, rồi mỗi gian quét một vòng, các gian nối nhau
      if (fresh) schedule(i, { h: 1 }, entrance ? (d.n === 0 ? 0.15 : 0.5 + ringOf(d) * 0.45 + (d.n > LAST ? slotOf(d) * 0.06 : slotOf(d) * 0.018)) : 0.2);
      known.add(d.n);
    });
    list.forEach((d, i) => {
      const p = pos[i], w = d.n === 0 ? 2.2 : 0.62;
      tmp.position.set(p.x, p.y + 0.003, p.z); tmp.rotation.set(0, 0, 0); tmp.scale.set(w, 1, w); tmp.updateMatrix(); pools.setMatrixAt(i, tmp.matrix);
    });
    world.add(rods, bases, proxies, pools);
    if (!entrance) oldPlan.forEach(p => { const i = list.findIndex(d => d.n === p.n); if (i >= 0) plan.push({ at: p.at, i, props: p.props }); });
    models.forEach(m => world.add(m.wrap));
    applyAll(); loadModels(); placeMarker(); dirty = true;
  }

  function colorFor(i, d) {
    return i === sel ? C.pick : i === hover ? C.hover : (hall >= 0 && ringOf(d) !== hall && d.n !== 0) ? C.rodDim : C.rod;
  }

  // Đổi màu theo vệt quét: trụ gần phía trước đổi trước, lan dần quanh vòng
  function recolor(sweep) {
    list.forEach((d, i) => {
      const c = new THREE.Color(colorFor(i, d));
      if (c.equals(tgt[i].c)) return;
      let delay = 0;
      if (sweep && !reduce) { const s = slotOf(d) % PER_RING; delay = Math.min(s, PER_RING - s) * 0.012 + Math.max(0, ringOf(d)) * 0.08; }
      schedule(i, { c }, delay);
    });
    dirty = true;
  }

  function applyAll() {
    list.forEach((d, i) => applyOne(i));
    rods.instanceMatrix.needsUpdate = true; if (rods.instanceColor) rods.instanceColor.needsUpdate = true;
    if (pools.instanceColor) pools.instanceColor.needsUpdate = true;
  }
  function applyOne(i) {
    const d = list[i], s = cur[i], p = pos[i], m = models.get(d.n);
    if (m) {
      rods.setMatrixAt(i, M0);
      m.wrap.position.set(p.x, p.y + s.lift, p.z); m.wrap.scale.setScalar(m.scale * Math.max(0.0001, s.h));
    } else {
      const r = radiusOf(d);
      tmp.position.set(p.x, p.y + s.lift, p.z); tmp.rotation.set(0, 0, 0);
      tmp.scale.set(r, Math.max(0.0001, heightOf(d) * s.h), r); tmp.updateMatrix(); rods.setMatrixAt(i, tmp.matrix);
    }
    rods.setColorAt(i, s.c); pools.setColorAt(i, poolOf(i));
  }

  // Mô hình thật (.glb/.gltf ở cột L): dựng đứng theo chiều dài nhất, co bằng chiều cao trụ, mọc lên khi tải xong
  const loader = new GLTFLoader(), loading = new Set();
  function loadModels() {
    list.forEach((d, i) => {
      if (!isModel(d.model) || models.has(d.n) || loading.has(d.n + d.model)) return;
      const url = d.model; loading.add(d.n + url);
      loader.load(url, g => {
        loading.delete(d.n + url);
        const idx = list.findIndex(x => x.n === d.n);
        if (idx < 0 || list[idx].model !== url || models.has(d.n)) return;
        const obj = g.scene, box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3());
        if (size.x >= size.y && size.x >= size.z) obj.rotation.z = Math.PI / 2;
        else if (size.z >= size.y && size.z >= size.x) obj.rotation.x = Math.PI / 2;
        const wrap = new THREE.Group(); wrap.add(obj);
        const b2 = new THREE.Box3().setFromObject(wrap), s2 = b2.getSize(new THREE.Vector3()), c2 = b2.getCenter(new THREE.Vector3());
        obj.position.sub(new THREE.Vector3(c2.x, b2.min.y, c2.z));
        world.add(wrap); models.set(d.n, { wrap, url, scale: heightOf(d) / (s2.y || 1) });
        // Trụ thu xuống, mô hình mọc lên thay chỗ
        if (!reduce) { cur[idx].h = 0; tgt[idx].h = 0; schedule(idx, { h: 1 }, 0.15); }
        applyOne(idx); rods.instanceMatrix.needsUpdate = true; dirty = true;
      }, undefined, e => loading.delete(d.n + url) && console.warn('Không tải được mô hình 3D của pháp khí số ' + d.n, e));
    });
  }

  /* ---------- Máy quay: bay theo cung tròn quanh điểm nhìn ---------- */
  const fit = () => Math.pow(Math.max(1, 0.95 / (camera.aspect || 1)), 0.7);
  function overview(k) {
    const f = fit();
    // Nhìn quanh phòng: máy quay cao hơn, chúc xuống để thấy hết các pháp khí đặt rải rác
    if (k >= RINGS) return { target: new THREE.Vector3(0, 0.3, 0), cam: new THREE.Vector3(0, (rFar * 1.5 + 3) * f, (rFar * 1.3 + 3) * f) };
    const r = k >= 0 ? R0 + k * GAP : Math.max(R0 + 2 * GAP, rFar * 0.85);
    return { target: new THREE.Vector3(0, 0.6, 0), cam: new THREE.Vector3(0, (r * 0.95 + 2.5) * f, (r * 1.55 + 5) * f) };
  }
  function closeup(i) {
    const p = pos[i], d = list[i], t = new THREE.Vector3(p.x, p.y + heightOf(d) * 0.55, p.z);
    const out = d.n === 0 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(p.x, 0, p.z).normalize();
    const f = fit(), dist = (d.n === 0 ? 3.6 : 3.3) * f;
    return { target: t, cam: t.clone().add(out.multiplyScalar(dist)).add(new THREE.Vector3(0, dist * 0.95, 0)) };
  }
  const sph = v => new THREE.Spherical().setFromVector3(v);
  function fly(to) {
    if (reduce) { controls.target.copy(to.target); camera.position.copy(to.cam); controls.update(); dirty = true; return; }
    const ft = controls.target.clone(), fc = camera.position.clone();
    // Nội suy quanh tâm phòng theo toạ độ cầu: góc quay đi đường ngắn nhất, nên máy quay lượn vòng chứ không cắt ngang
    const a = sph(fc), b = sph(to.cam);
    let dth = b.theta - a.theta; dth = Math.atan2(Math.sin(dth), Math.cos(dth));
    const span = Math.abs(dth) * Math.max(a.radius, b.radius) + fc.distanceTo(to.cam);
    const dur = Math.min(3400, Math.max(1500, 900 + span * 110));
    anim = { t0: performance.now(), dur, ft, a, dth, b, to };
    controls.autoRotate = false; spin = 0; zoomTo = 0;
  }
  const S = new THREE.Spherical(), V = new THREE.Vector3();
  function stepCamera(now) {
    if (!anim) return;
    const k = inOut(Math.min(1, (now - anim.t0) / anim.dur));
    controls.target.lerpVectors(anim.ft, anim.to.target, k);
    S.set(THREE.MathUtils.lerp(anim.a.radius, anim.b.radius, k), THREE.MathUtils.lerp(anim.a.phi, anim.b.phi, k), anim.a.theta + anim.dth * k);
    camera.position.setFromSpherical(S);
    if (k >= 1) { camera.position.copy(anim.to.cam); anim = null; idleAt = now; }
    dirty = true; placeTag();
  }

  /* ---------- Vòng cập nhật trạng thái trụ ---------- */
  function stepRods(now, dt) {
    if (!rods) return;
    if (plan.length) {
      const due = plan.filter(p => p.at <= now);
      if (due.length) { plan = plan.filter(p => p.at > now); due.forEach(p => Object.assign(tgt[p.i], p.props)); }
    }
    const kH = 1 - Math.exp(-dt * 7.5), kL = 1 - Math.exp(-dt * 9), kC = 1 - Math.exp(-dt * 8);
    let moved = false;
    for (let i = 0; i < cur.length; i++) {
      const c = cur[i], t = tgt[i];
      const dh = t.h - c.h, dl = t.lift - c.lift;
      const dc = Math.abs(t.c.r - c.c.r) + Math.abs(t.c.g - c.c.g) + Math.abs(t.c.b - c.c.b);
      if (Math.abs(dh) < 1e-4 && Math.abs(dl) < 1e-4 && dc < 1e-4) continue;
      c.h = Math.abs(dh) < 1e-4 ? t.h : c.h + dh * kH;
      c.lift = Math.abs(dl) < 1e-4 ? t.lift : c.lift + dl * kL;
      if (dc < 1e-4) c.c.copy(t.c); else c.c.lerp(t.c, kC);
      applyOne(i); moved = true;
    }
    if (moved) { rods.instanceMatrix.needsUpdate = true; rods.instanceColor.needsUpdate = true; pools.instanceColor.needsUpdate = true; dirty = true; if (hover >= 0) placeTag(); }
    if (Math.abs(markT - markA) > 1e-3) {
      markA += (markT - markA) * (1 - Math.exp(-dt * 8)); if (Math.abs(markT - markA) <= 1e-3) markA = markT;
      marker.material.opacity = markA * 0.65; marker.visible = markA > 0;
      beam.material.opacity = markA * BEAM; beam.visible = markA > 0; dirty = true;
    }
    for (const lb of labels) {
      if (lb.material.opacity >= 1 || !lb.userData.show || now < lb.userData.show) continue;
      lb.material.opacity = Math.min(1, lb.material.opacity + dt * 1.6); dirty = true;
    }
  }

  /* ---------- Chọn pháp khí ---------- */
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hits = ray.intersectObject(proxies, false);
    if (hits.length) return hits[0].instanceId;
    const wraps = [...models.values()].map(m => m.wrap), mh = ray.intersectObjects(wraps, true);
    if (mh.length) for (const [n, m] of models) { let o = mh[0].object; while (o) { if (o === m.wrap) return list.findIndex(d => d.n === n); o = o.parent } }
    return -1;
  }
  function setHover(i) {
    if (i === hover) return;
    const prev = hover; hover = i;
    [prev, i].forEach(j => { if (j >= 0 && list[j]) schedule(j, { c: new THREE.Color(colorFor(j, list[j])), lift: j === sel ? 0.16 : j === i ? 0.04 : 0 }); });
    canvas.style.cursor = i >= 0 ? 'pointer' : 'grab'; placeTag();
  }
  function placeTag() {
    const i = hover;  // pháp khí đang chọn đã có thẻ thông tin; nhãn nổi chỉ dùng khi rê chuột
    if (i < 0 || !list[i]) { ui.tag.hidden = true; return; }
    const d = list[i], v = pos[i].clone(); v.y += heightOf(d) + (cur[i] ? cur[i].lift : 0) + 0.12; v.project(camera);
    if (v.z > 1) { ui.tag.hidden = true; return; }
    ui.tag.hidden = false;
    ui.tag.textContent = (d.n === 0 ? '0' : pad(d.n)) + ' · ' + d.name;
    ui.tag.style.transform = `translate(${canvas.offsetLeft + (v.x + 1) / 2 * canvas.clientWidth}px,${canvas.offsetTop + (1 - v.y) / 2 * canvas.clientHeight}px) translate(-50%,-100%)`;
  }
  // Nhịp gợn: trụ được chọn nhấc lên, ba trụ mỗi bên gợn theo rồi lắng xuống
  function ripple(i) {
    const d = list[i]; if (!d || d.n === 0 || d.n > LAST || reduce) return;
    const ring = ringOf(d), s = slotOf(d);
    for (let k = 1; k <= 3; k++) for (const dir of [-1, 1]) {
      const n = ring * PER_RING + ((s + dir * k + PER_RING) % PER_RING) + 1, j = list.findIndex(x => x.n === n);
      if (j < 0 || j === sel) continue;
      schedule(j, { lift: 0.06 * (1 - (k - 1) / 3) }, k * 0.07);
      schedule(j, { lift: 0 }, k * 0.07 + 0.32);
    }
  }
  function select(i, move = true) {
    const prev = sel; sel = i;
    if (prev >= 0 && list[prev]) schedule(prev, { lift: 0, c: new THREE.Color(colorFor(prev, list[prev])) });
    const d = list[i];
    root.classList.toggle('sel', !!d); root.dataset.state = d ? 'detail' : 'overview'; placeMarker();
    if (!d) { ui.card.hidden = true; placeTag(); dirty = true; return; }
    schedule(i, { lift: 0.16, c: new THREE.Color(C.pick) });
    ripple(i);
    ui.card.hidden = false;
    ui.card.innerHTML = `<p class="g3d-no">${d.n === 0 ? 'Pháp khí số 0 · Shaku Hachi' : 'Pháp khí số ' + pad(d.n)}</p>
      <h2>${esc(d.name)}</h2>${d.the ? `<p class="g3d-the">${esc(d.the)}</p>` : ''}
      <p class="g3d-state">${isModel(d.model) ? 'Mô hình 3D' : 'Mô hình 3D đang được thực hiện'}</p>
      <div class="g3d-act"><a class="go" href="${d.href}">Xem hồ sơ</a>
      <span class="g3d-nav"><button type="button" data-step="-1" aria-label="Pháp khí trước">←</button><button type="button" data-step="1" aria-label="Pháp khí sau">→</button></span></div>`;
    ui.card.classList.remove('in'); void ui.card.offsetWidth; ui.card.classList.add('in');
    placeTag(); dirty = true;
    if (move) fly(closeup(i));
  }
  function wake() { idleAt = performance.now(); controls.autoRotate = false; spin = 0; anim = null; }

  // Cuộn chuột: không nhảy theo từng nấc mà trôi dần tới khoảng cách đích.
  // Bắt sự kiện ở phần tử cha (pha bắt) để thao tác thu phóng bằng hai ngón trên màn cảm ứng vẫn do OrbitControls lo.
  let zoomTo = 0, spin = 0;
  const Z = new THREE.Vector3();
  canvas.parentElement.addEventListener('wheel', e => {
    if (e.target !== canvas) return;
    e.preventDefault(); e.stopPropagation();
    idleAt = performance.now(); controls.autoRotate = false; spin = 0; anim = null;
    const dy = THREE.MathUtils.clamp(e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY, -160, 160);
    const r = zoomTo || camera.position.distanceTo(controls.target);
    zoomTo = THREE.MathUtils.clamp(r * Math.exp(dy * 0.0011), controls.minDistance, controls.maxDistance);
  }, { passive: false, capture: true });
  function stepZoom(dt) {
    if (!zoomTo) return;
    Z.copy(camera.position).sub(controls.target);
    const r = Z.length(), nr = reduce ? zoomTo : r + (zoomTo - r) * (1 - Math.exp(-dt * ZOOM_RATE));
    camera.position.copy(controls.target).add(Z.setLength(nr));
    if (Math.abs(zoomTo - nr) < 0.002) zoomTo = 0;
    dirty = true; placeTag();
  }

  let down = null;
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; wake(); });
  canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !e.buttons) setHover(pick(e)); });
  canvas.addEventListener('pointerleave', () => setHover(-1));
  canvas.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    const i = pick(e); if (i >= 0) select(i); down = null;
  });
  canvas.addEventListener('keydown', e => {
    wake();
    const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (k) { e.preventDefault(); select(((sel < 0 ? 0 : sel + k) + list.length) % list.length); }
    else if (e.key === 'Enter' && sel >= 0) location.hash = list[sel].href;
    else if (e.key === 'Escape') { select(-1, false); fly(overview(hall)); }
  });
  ui.card.addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b) { wake(); select((sel + +b.dataset.step + list.length) % list.length); } });
  ui.halls.addEventListener('click', e => {
    const b = e.target.closest('[data-ring]'); if (!b) return;
    wake();
    const k = +b.dataset.ring;
    ui.halls.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    if (k === -2) { hall = -1; recolor(true); select(list.findIndex(d => d.n === 0)); }
    else { hall = k; select(-1, false); recolor(true); fly(overview(k)); }
  });
  ui.find.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return; e.preventDefault(); wake();
    const q = fold(ui.find.value.trim()); if (!q) return;
    const i = /^\d+$/.test(q) ? list.findIndex(d => d.n === +q) : list.findIndex(d => fold(d.name + ' ' + d.the).includes(q));
    if (i >= 0) {
      if (hall >= 0) { hall = -1; recolor(true); }
      ui.halls.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.ring === '-1'));
      select(i);
    } else { ui.find.setCustomValidity('Không tìm thấy'); ui.find.reportValidity(); setTimeout(() => ui.find.setCustomValidity(''), 1500); }
  });

  /* ---------- Vòng vẽ ---------- */
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    // Màn hình dọc: dời khung nhìn lên một chút vì thẻ thông tin nằm ở dưới
    if (w < h) camera.setViewOffset(w, h, 0, h * 0.1, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix(); dirty = true; placeTag();
  }
  new ResizeObserver(resize).observe(canvas);
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, lastT ? (now - lastT) / 1000 : 0.016); lastT = now;
    stepCamera(now);
    stepRods(now, dt);
    stepZoom(dt);
    // Đứng yên lâu ở toàn cảnh (không chọn pháp khí nào): phòng bắt đầu xoay, tăng tốc dần trong vài giây
    const want = !reduce && !anim && sel < 0 && !zoomTo && now - idleAt > IDLE_MS ? SPIN : 0;
    spin += (want - spin) * (1 - Math.exp(-dt * 0.7));
    if (spin < 1e-3 && !want) spin = 0;
    controls.autoRotateSpeed = spin; controls.autoRotate = spin > 0;
    // Quán tính giống nhau trên màn 60 Hz hay 120 Hz
    controls.dampingFactor = 1 - Math.pow(1 - DAMP, dt * 60);
    if (controls.update(dt)) dirty = true;
    if (dirty) { renderer.render(scene, camera); dirty = false; }
  }

  build(items, true);
  root.dataset.state = 'overview';
  // Móc kiểm tra: chỉ bật khi địa chỉ có ?test3d (tools/check-3d.cjs đọc cảnh và máy quay qua đây)
  if (/[?&]test3d\b/.test(location.search)) window.__g3d = {
    THREE, scene, renderer, camera, controls,
    state: () => ({ mode: root.dataset.state, sel: sel >= 0 && list[sel] ? list[sel].n : null, cam: camera.position.toArray(), target: controls.target.toArray(), fov: camera.fov, anim: !!anim })
  };
  let intro = false;
  function begin() {
    if (intro) return; intro = true;
    const start = overview(-1);
    controls.target.copy(start.target);
    if (reduce) { camera.position.copy(start.cam); controls.update(); return; }
    // Máy quay hạ dần từ trên cao xuống, lượn nửa vòng, cùng lúc các trụ mọc lên
    camera.position.copy(start.cam).applyAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI * 0.35).multiplyScalar(1.7);
    camera.position.y *= 1.6;
    controls.update(); fly(start); anim.dur = 3200;
  }

  return {
    show() { if (visible) return; visible = true; lastT = 0; idleAt = performance.now(); resize(); begin(); dirty = true; raf = requestAnimationFrame(loop); },
    hide() { visible = false; cancelAnimationFrame(raf); setHover(-1); controls.autoRotate = false; },
    // Dữ liệu mới từ Google Sheets: pháp khí mới mọc lên, mô hình mới được tải, phần còn lại giữ nguyên
    update(data) {
      const sig = a => a.map(d => [d.n, d.name, d.the, d.model].join('|')).sort().join('\n');
      if (sig(data) === sig(list)) { list = list.map(d => data.find(x => x.n === d.n) || d); return; }
      const keepN = sel >= 0 && list[sel] ? list[sel].n : null; sel = -1; hover = -1;
      build(data, false);
      if (keepN != null) { const i = list.findIndex(d => d.n === keepN); if (i >= 0) select(i, false); }
    },
    focus(n) { const i = list.findIndex(d => d.n === n); if (i >= 0) select(i); }
  };
}
