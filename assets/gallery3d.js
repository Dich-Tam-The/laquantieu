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
import { mergeGeometries } from './vendor/three/BufferGeometryUtils.js';
import { SANG, gocDung, longOng, vatLieu, anhDau } from './long-ong.js?v=20261228d';

// Bảng màu Sacred Zen: nền, gỗ tối, đồng cổ, vàng ấm, ngà ấm. Không neon, không ánh trắng lạnh.
// Bản 24/12/2026: cùng màu với toàn web. Nền đúng --bg #0D0E0A; đá, tường và ánh sáng là vàng hổ phách đậm, không ngả xanh (25/12/2026).
// Trụ sáng nhất (đang chọn) chỉ tới màu ngà, không vượt quá: pháp khí không bao giờ "phát sáng".
// Hai bảng màu, đổi bằng công tắc "Đỏ rượu": vang (mặc định, cùng màu với toàn web) và ruou (đỏ rượu, bản đầu tiên của phòng).
// C là bảng đang dùng; vật liệu và đèn mang nhãn userData.k để đổi màu êm khi người xem chọn bảng khác (setTint).
const TINTS = {
  // Vàng kim đậm, no màu (sắc 37–41°) trên sàn than trung tính, để khác hẳn bản đỏ rượu (nâu đỏ, đèn ngà nhạt). Đừng kéo về sắc 44–50° như --accent: vàng chanh khi tối đi hoặc cộng sáng lên nền đen sẽ ngả xanh ô liu
  vang: {
    bg: '#0D0E0A', bronze: '#80601C', gold: '#F0A61E', rod: '#D89E38', rodDim: '#4C3714', hover: '#EBC55E', pick: '#EDD28C',
    groove: '#080704', plinth: '#46340F', label: '#BC9434', floor: '#2D2529', wall: '#8A663E', wash: '#E8A432',
    sky: '#EBE0C8', ground: '#0D0B08', key: '#F2E2BC', center: '#F5CC66', spot: '#F0BE48', pool: '#F2AA2C'
  },
  // Sàn và tường của bản đỏ rượu đã nhân bù phần ngả màu của vân đá, vân gỗ (vân vẽ theo bản vang)
  ruou: {
    bg: '#120A09', bronze: '#60452D', gold: '#B18A5C', rod: '#B3A288', rodDim: '#4A3B2D', hover: '#D6C4A6', pick: '#E6D5B9',
    groove: '#0C0605', plinth: '#3A2919', label: '#A8957A', floor: '#462E28', wall: '#AC7166', wash: '#C9A97E',
    sky: '#EADBC2', ground: '#140A09', key: '#EFDDC2', center: '#E8CFA6', spot: '#E3CDA8', pool: '#DCC29C'
  }
};
const C = { ...TINTS.vang };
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
    const k = Math.floor((n - 1) / PER_RING), i = (n - 1) % PER_RING, r = R0 + k * GAP, th = i * (Math.PI * 2 / PER_RING);   // nhìn từ ngoài vào tâm, số tăng từ trái sang phải
    out.set(n, { x: r * Math.sin(th), z: r * Math.cos(th), ring: k, slot: i });
  }
  return out;
}
const IDLE_MS = 7000;                       // đứng yên bao lâu thì phòng bắt đầu xoay chậm
// Nhịp chuyển động: kéo xong thì phòng còn trôi chậm rồi dừng (quán tính); cuộn thì lại gần / lùi xa từ từ
const DAMP = 0.035, SPIN = 0.3, ZOOM_RATE = 3;
// Nhịp êm: vào từ từ, ra từ từ, tốc độ giữa chặng chỉ gấp 1,57 lần trung bình (bản cũ gấp 3)
const soft = t => (1 - Math.cos(Math.PI * t)) / 2;
const fold = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
const pad = n => String(n).padStart(3, '0');
const ROMAN = ['I', 'II', 'III'];
const isModel = u => /\.(glb|gltf)(\?|#|$)/i.test(u || '');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function mount(root, items, opts = {}) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = root.querySelector('canvas');
  const ui = {
    card: root.querySelector('.g3d-card'), tag: root.querySelector('.g3d-tag'),
    halls: root.querySelector('.g3d-halls'), find: root.querySelector('.g3d-find input'), fail: root.querySelector('.g3d-fail'),
    tools: root.querySelector('.g3d-tools'), bar: root.querySelector('.g3d-bar'), walk: root.querySelector('.g3d-walk'), open: root.querySelector('[data-walk-open]'),
    tint: root.querySelector('.g3d-tint'), pos: root.querySelector('.g3d-pos'), prog: root.querySelector('.g3d-prog')
  };
  const act = a => ui.bar.querySelector(`[data-act="${a}"]`);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    ui.fail.hidden = false; canvas.hidden = true;
    return { show() {}, hide() {}, update() {}, focus() {} };
  }
  // Màn cảm ứng (điện thoại, máy tính bảng) vẽ tối đa 1.5× để nhẹ máy, đỡ nóng; màn chuột tối đa 2×
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.bg);
  scene.fog = new THREE.Fog(C.bg, 18, 48);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  /* Sáu lớp ánh sáng, chỉ ba đèn thật (nhẹ máy):
     A nền: ánh trời ngà ấm rất dịu (HemisphereLight) và một ánh chính rọi gần như thẳng từ trên xuống.
     B ba vòng: dải sáng hắt rất nhẹ trong lòng ba rãnh sàn; gian đang xem sáng hơn, gian khác lắng xuống.
     C từng pháp khí: màu trụ (rê chuột, chọn, gian) chuyển mượt, sáng nhất chỉ tới màu ngà.
     D trung tâm: một đèn điểm ấm trên Shaku Hachi số 0, cùng vũng sáng lớn quanh bệ.
     E chân trụ: vũng sáng ấm dưới mỗi trụ (lớp cộng sáng phẳng, không phải đèn thật).
     F kiến trúc: ánh champagne hắt gián tiếp từ khe giấu dưới chân tường, loang lên tường và ra mặt sàn. */
  const sky = new THREE.HemisphereLight(C.sky, C.ground, 0.45); sky.userData.k = 'sky'; scene.add(sky);
  const key = new THREE.DirectionalLight(C.key, 0.85); key.userData.k = 'key'; key.position.set(1.5, 12, 3); scene.add(key);
  const center = new THREE.PointLight(C.center, 1.6, 5.5, 1.6); center.userData.k = 'center'; center.position.set(0, 3.6, 0); scene.add(center);

  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, {
    enableDamping: !reduce, dampingFactor: DAMP, enablePan: false, minDistance: 2.6, maxDistance: 30,
    minPolarAngle: THREE.MathUtils.degToRad(12), maxPolarAngle: THREE.MathUtils.degToRad(84),
    rotateSpeed: 0.42, zoomSpeed: 0.7, autoRotateSpeed: 0
  });
  controls.target.set(0, 0.7, 0);

  let simT = 0;                              // thời gian của cảnh (giây), dùng để đo nhịp chuyển động khi kiểm tra
  let dirty = true, visible = false, raf = 0, anim = null, lastT = 0, idleAt = performance.now();
  controls.addEventListener('change', () => { dirty = true; placeTag(); });
  controls.addEventListener('start', () => { wake(); restPose = null; });

  /* ---------- Bố cục ---------- */
  let list = [], pos = [], world = new THREE.Group(); scene.add(world);
  let rods, proxies, bases, pools, hall = -1, hover = -1, sel = -1;
  const hasSpin = d => !!(opts.onSpin && d.spin && d.spin.length);   // có chuỗi ảnh xoay (trang Anh360)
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

  const tag3 = (k, m) => { m.userData.k = k; return m; };
  function floorLabel(text, r) {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 192;
    const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 192); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '400 104px "Newsreader", Georgia, serif'; g.fillText(text, 512, 100);
    const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4;   // chỉ dùng làm độ trong (một kênh): nhiễu canvas không thể ra màu
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.49), tag3('label', new THREE.MeshBasicMaterial({ color: C.label, alphaMap: tex, transparent: true, depthWrite: false, opacity: 0, fog: false })));
    m.rotation.x = -Math.PI / 2; m.position.set(0, 0.003, r - 0.72); return m;
  }
  let labels = [];
  /* Kết cấu tính thẳng ra điểm ảnh, KHÔNG qua canvas: Safari trên iPhone (chống theo dõi) và vài trình duyệt khác
     chèn nhiễu màu vào ảnh đọc từ canvas, hiện thành đốm hồng, tím, xanh trên bệ và sàn. */
  function dataTex(data, w, h, srgb = true) {
    const t = new THREE.DataTexture(data, w, h);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  }
  // Đốm sáng tròn: trắng, độ trong theo khoảng cách tới tâm (0 ở tâm, 1 ở mép)
  function radialTex(N, f) {
    const d = new Uint8Array(N * N * 4).fill(255);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const r = Math.hypot(x + 0.5 - N / 2, y + 0.5 - N / 2) / (N / 2);
      d[(y * N + x) * 4 + 3] = r >= 1 ? 0 : Math.round(f(r) * 255);
    }
    return dataTex(d, N, N);
  }
  /* Vùng sáng dưới pháp khí đang chọn: một vệt sáng mềm trên sàn như ánh đèn rọi tán xạ, tắt dần về 0 ở mép
     (hàm cos nâng lên mũ, không có bước nhảy), không có tia, không có nón sáng. Không phải đèn thật. */
  const SPOT_A = 0.22;
  const spotTex = radialTex(256, r => Math.pow(0.5 + 0.5 * Math.cos(Math.PI * r), 1.6));
  const marker = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), tag3('spot', new THREE.MeshBasicMaterial({ map: spotTex, color: C.spot, transparent: true, opacity: 0,
    depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
  marker.rotation.x = -Math.PI / 2; marker.visible = false; marker.name = 'spot'; marker.renderOrder = 1; scene.add(marker);
  let markA = 0, markT = 0;
  /* ---------- Đèn rọi từng trụ ----------
     Mỗi trụ có một vũng sáng ấm trên sàn (một lớp phẳng cộng sáng, không phải đèn thật, nên nhẹ máy).
     Độ sáng theo trạng thái trụ: đang mọc lên thì sáng dần, rê chuột / chọn thì sáng hơn, ngoài gian đang xem thì tắt bớt. */
  const glowTex = radialTex(128, r => r < 0.35 ? 1 - 0.45 * r / 0.35 : r < 0.7 ? 0.55 - 0.41 * (r - 0.35) / 0.35 : 0.14 * (1 - r) / 0.3);
  const POOL = new THREE.Color(C.pool);  // pha giữa vàng ấm và ngà, không tươi
  const poolGeo = new THREE.PlaneGeometry(1, 1); poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const PC = new THREE.Color(), lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  // Phân cấp vũng sáng theo độ chói màu trụ (đã chuyển mượt): trụ thường = 1, rê chuột / chọn tối đa 1.6 lần, trụ bị làm dịu gần tắt
  let L_ROD = lum(new THREE.Color(C.rod)), POOL_K = 0.2, POOL_MAX = 1.6;
  const poolLevel = c => Math.min(POOL_MAX, lum(c) / L_ROD);
  function poolOf(i) {
    const s = cur[i];
    return PC.copy(POOL).multiplyScalar(poolLevel(s.c) * POOL_K * Math.max(0, Math.min(1, s.h)) * keepOf(list[i]));
  }
  function placeMarker() {
    const i = sel >= 0 ? sel : up; markT = i >= 0 && list[i] ? 1 : 0;
    if (!markT) { if (reduce) { markA = 0; marker.visible = false; dirty = true; } return; }
    const p = pos[i], r = list[i].n === 0 ? 3.4 : 1.5;
    if (!(walk && markA > 0.5)) marker.position.set(p.x, 0.004, p.z); marker.scale.setScalar(r); marker.visible = true;
    if (reduce) { markA = 1; marker.material.opacity = SPOT_A; }
    dirty = true;
  }

  // Lịch thay đổi: sau `delay` giây, đặt đích mới cho trụ i
  function schedule(i, props, delay = 0) {
    if (reduce || delay <= 0) { Object.assign(tgt[i], props); return; }
    plan.push({ at: performance.now() + delay * 1000, i, props });
  }

  /* ---------- Kiến trúc: sàn đá, ba rãnh, tường gỗ thấp có hắt sáng chân tường ---------- */
  // Kết cấu đá tự nhiên: hạt nhỏ và các mảng loang lớn, tính bằng số (không tải tệp)
  function stoneTex(seed, base, amp, warm) {
    const N = 512, d = new Uint8ClampedArray(N * N * 4), px = new Float32Array(N * N * 3), W = warm ? [1.02, 0.99, 0.86] : [1, 1, 1], LIGHT = [255, 240, 220];
    let x = seed; const rn = () => (x = (x * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < N * N; i++) { const v = base + (rn() - 0.5) * amp; for (let c = 0; c < 3; c++) px[i * 3 + c] = v * W[c]; }
    for (let k = 0; k < 70; k++) {
      const cx = rn() * N, cy = rn() * N, r = 20 + rn() * 90, dark = rn() < 0.55;
      for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(N, cy + r); y++) for (let u = Math.max(0, Math.floor(cx - r)); u < Math.min(N, cx + r); u++) {
        const q = 1 - Math.hypot(u + 0.5 - cx, y + 0.5 - cy) / r; if (q <= 0) continue;
        const a = (dark ? 0.10 : 0.05) * q, j = (y * N + u) * 3;
        for (let c = 0; c < 3; c++) px[j + c] = px[j + c] * (1 - a) + (dark ? 0 : LIGHT[c] * q * a);
      }
    }
    for (let i = 0; i < N * N; i++) { for (let c = 0; c < 3; c++) d[i * 4 + c] = px[i * 3 + c]; d[i * 4 + 3] = 255; }
    const t = dataTex(new Uint8Array(d.buffer), N, N, warm); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  }
  const stoneMap = stoneTex(7, 150, 34, true);
  const stoneRough = stoneTex(11, 205, 60, false);
  // Vân gỗ dọc, mờ, không hoa văn: các thớ sáng tối rất nhẹ trên nền gỗ nâu đen
  const woodTex = (() => {
    const W = 1024, d = new Uint8ClampedArray(W * 4), px = new Float32Array(W * 3), LIGHT = [255, 236, 210];   // thớ dọc: một hàng điểm là đủ
    let x = 3; const rn = () => (x = (x * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < W; i++) { px[i * 3] = 116; px[i * 3 + 1] = 108; px[i * 3 + 2] = 82; }
    for (let k = 0; k < 420; k++) {
      const p = rn() * W, e = p + 1 + rn() * 6, dark = rn() < 0.5, a = dark ? 0.05 + rn() * 0.12 : 0.03 + rn() * 0.05;
      for (let i = Math.floor(p); i < Math.min(W, e); i++) {
        const q = a * (Math.min(i + 1, e) - Math.max(i, p));   // phần điểm ảnh bị thớ phủ
        for (let c = 0; c < 3; c++) px[i * 3 + c] = px[i * 3 + c] * (1 - q) + (dark ? 0 : LIGHT[c] * q);
      }
    }
    for (let i = 0; i < W; i++) { for (let c = 0; c < 3; c++) d[i * 4 + c] = px[i * 3 + c]; d[i * 4 + 3] = 255; }
    const t = dataTex(new Uint8Array(d.buffer), W, 1); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  })();
  // Dải màu theo đỉnh (vertex color) cho lớp cộng sáng: đậm ở nguồn sáng giấu, nhạt dần theo bình phương, không có mép cứng
  function fade(geo, f) {
    const p = geo.attributes.position, cs = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const k = f(p.getX(i), p.getY(i), p.getZ(i)); cs[i * 3] = cs[i * 3 + 1] = cs[i * 3 + 2] = k; }
    geo.setAttribute('color', new THREE.BufferAttribute(cs, 3)); return geo;
  }
  const washMat = (k, opacity, side) => tag3(k, new THREE.MeshBasicMaterial({ color: C[k], vertexColors: true, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side }));
  let grooves = [], wallMesh = null, R_WALL = 0;
  const WALL_H = 1.1;
  function buildRoom(rMax, rings) {
    R_WALL = rMax + 2.2;
    const rep = R_WALL / 2.2;
    stoneMap.repeat.set(rep, rep); stoneRough.repeat.set(rep, rep);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(R_WALL + 0.05, 160),
      tag3('floor', new THREE.MeshStandardMaterial({ color: C.floor, map: stoneMap, roughnessMap: stoneRough, roughness: 0.86, metalness: 0 })));
    floor.rotation.x = -Math.PI / 2; floor.name = 'floor'; world.add(floor);
    // Ba rãnh tròn đồng tâm đúng bán kính ba vòng: lòng rãnh tối, đáy rãnh có một dải sáng hắt rất mảnh, quanh đó loang nhẹ
    grooves = [];
    for (let k = 0; k < rings; k++) {
      const r = R0 + k * GAP;
      const g = new THREE.Mesh(new THREE.RingGeometry(r - 0.05, r + 0.05, 256), tag3('groove', new THREE.MeshBasicMaterial({ color: C.groove })));
      g.rotation.x = -Math.PI / 2; g.position.y = 0.0015; g.name = 'groove'; world.add(g);
      // Lõi sáng mảnh (độ sáng 1) và quầng loang (0.4, nhạt dần theo bình phương) gộp chung một lưới, một lượt vẽ
      const core = fade(new THREE.RingGeometry(r - 0.012, r + 0.012, 256), () => 1); core.translate(0, 0, 0.0005);
      const halo = fade(new THREE.RingGeometry(r - 0.16, r + 0.16, 256, 4), (x, y) => { const d = Math.abs(Math.hypot(x, y) - r) / 0.16; return 0.4 * (1 - d) * (1 - d); });
      const glow = new THREE.Mesh(mergeGeometries([core, halo]), washMat('gold', 0, THREE.FrontSide));
      glow.rotation.x = -Math.PI / 2; glow.position.y = 0.002; glow.renderOrder = 1; world.add(glow);
      grooves.push({ glow, a: 0, t: grooveTarget(k) });
    }
    // Tường gỗ cong thấp, chỉ vẽ mặt trong (BackSide): từ ngoài nhìn vào, nửa tường gần máy quay không vẽ nên không bao giờ che cảnh
    // Thân tường giữ vân gỗ; từ khoảng giữa trở lên tối dần (vẫn đặc, không trong suốt) để mép trên hoà vào nền, không thành đường viền
    const wallGeo = fade(new THREE.CylinderGeometry(R_WALL, R_WALL, WALL_H, 200, 10, true), (x, y) => {
      const h = (y + WALL_H / 2) / WALL_H, t = Math.min(1, Math.max(0, (h - 0.4) / 0.6)), e = t * t * (3 - 2 * t);
      return 1 - 0.45 * e;
    });
    wallMesh = new THREE.Mesh(wallGeo,
      tag3('wall', new THREE.MeshStandardMaterial({ color: C.wall, map: woodTex, vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.BackSide })));
    woodTex.repeat.set(Math.round(R_WALL * 1.2), 1);
    wallMesh.position.y = WALL_H / 2; wallMesh.name = 'wall'; world.add(wallMesh);
    // Lớp phủ đúng màu nền ở nửa trên mặt tường (tường gỗ phía sau vẫn đặc): mép trên tan vào nền đen ô liu, không còn đường viền
    const veilGeo = new THREE.CylinderGeometry(R_WALL - 0.005, R_WALL - 0.005, WALL_H, 200, 10, true), vp = veilGeo.attributes.position, va = new Float32Array(vp.count * 4);
    for (let i = 0; i < vp.count; i++) {
      const h = (vp.getY(i) + WALL_H / 2) / WALL_H, t = Math.min(1, Math.max(0, (h - 0.42) / 0.58));
      va[i * 4] = va[i * 4 + 1] = va[i * 4 + 2] = 1; va[i * 4 + 3] = t * t * (3 - 2 * t);
    }
    veilGeo.setAttribute('color', new THREE.BufferAttribute(va, 4));
    const veil = new THREE.Mesh(veilGeo, tag3('bg', new THREE.MeshBasicMaterial({ color: C.bg, vertexColors: true, transparent: true, depthWrite: false, side: THREE.BackSide })));
    veil.position.y = WALL_H / 2; veil.renderOrder = 2; veil.name = 'wall-veil'; world.add(veil);
    // Hắt sáng từ khe giấu dưới chân tường: loang lên mặt tường và ra mặt sàn, mờ dần, không thấy nguồn
    const up = new THREE.Mesh(fade(new THREE.CylinderGeometry(R_WALL - 0.01, R_WALL - 0.01, 0.95, 200, 6, true), (x, y) => { const k = 1 - (y + 0.475) / 0.95; return k * k; }),
      washMat('wash', 0.3, THREE.BackSide));
    up.position.y = 0.475; up.renderOrder = 1; up.name = 'wash';
    const out = new THREE.Mesh(fade(new THREE.RingGeometry(R_WALL - 1.4, R_WALL, 200, 6), (x, y) => { const k = 1 - (R_WALL - Math.hypot(x, y)) / 1.4; return k * k; }),
      washMat('wash', 0.13, THREE.FrontSide));
    out.rotation.x = -Math.PI / 2; out.position.y = 0.003; out.renderOrder = 1; out.name = 'wash';
    world.add(up, out);
  }
  // Rãnh của gian đang xem (hoặc cả ba khi xem toàn bộ) sáng hơn; các rãnh khác lắng xuống
  const grooveTarget = k => hall < 0 || hall >= RINGS || hall === k ? 1 : 0.35;
  function stepGrooves(dt) {
    for (let k = 0; k < grooves.length; k++) {
      const g = grooves[k]; g.t = grooveTarget(k);
      if (Math.abs(g.t - g.a) < 1e-3 && g.glow.material.opacity) continue;
      g.a = reduce ? g.t : g.a + (g.t - g.a) * (1 - Math.exp(-dt * 2.5));
      g.glow.material.opacity = 0.17 * g.a; dirty = true;
    }
  }

  function build(data, entrance) {
    // Giữ nguyên trạng thái, lịch nhịp và mô hình đã tải của các pháp khí cũ khi dữ liệu được cập nhật
    const old = new Map(list.map((d, i) => [d.n, { c: cur[i], t: tgt[i] }]));
    const oldPlan = plan.map(p => ({ ...p, n: list[p.i] && list[p.i].n }));
    world.clear(); plan = [];
    list = data.slice().sort((a, b) => a.n - b.n);
    const L = layout(list); pos = list.map(d => { const q = L.get(d.n); return new THREE.Vector3(q.x, d.n === 0 ? 0.3 : 0, q.z); });
    for (const [n, m] of models) { const d = list.find(x => x.n === n); if (!d || d.model !== m.url) { models.delete(n); boOng(m); } }
    const rings = Math.min(RINGS, Math.max(1, ...list.map(d => ringOf(d) + 1)));
    rFar = Math.max(R0 + (rings - 1) * GAP, ...pos.map(p => Math.hypot(p.x, p.z)));
    const rMax = rFar;
    scene.fog.far = Math.max(48, 34 + rFar * 1.1);

    buildRoom(rMax, rings); washA = 1;
    labels = [];
    for (let k = 0; k < rings; k++) {
      const r = R0 + k * GAP;
      const lb = floorLabel(`${pad(k * PER_RING + 1)} – ${pad(k * PER_RING + PER_RING)}`, r);
      lb.userData.show = entrance && !reduce ? performance.now() + (0.6 + k * 0.45) * 1000 : 0;
      if (!lb.userData.show) lb.material.opacity = 1;
      lb.userData.k = 1; labels.push(lb); world.add(lb);
    }
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.3, 64), tag3('plinth', new THREE.MeshStandardMaterial({ color: C.plinth, roughness: 0.7, metalness: 0.25 })));
    plinth.position.y = 0.15; world.add(plinth);

    const n = list.length;
    const rodGeo = new THREE.CylinderGeometry(1, 1, 1, 12); rodGeo.translate(0, 0.5, 0);
    rods = new THREE.InstancedMesh(rodGeo, new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 }), n);
    rods.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    bases = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 0.012, 24), tag3('bronze', new THREE.MeshStandardMaterial({ color: C.bronze, roughness: 0.75, metalness: 0.2 })), n);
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

  /* Phân cấp ánh sáng theo tương tác (không pháp khí nào phát sáng; sáng nhất là màu ngà):
     đang chọn → ngà; rê chuột → ngà nhạt; gian khác khi đang xem một gian → trầm.
     Mở hồ sơ: mọi trụ khác dịu còn một nửa. Khám phá: chỉ trụ trước mặt sáng, hai bên dịu dần ra xa. */
  const SOFT = 0.5, NEAR_SLOTS = 6;
  function wrapD(d) { return ((d % PER_RING) + PER_RING * 1.5) % PER_RING - PER_RING / 2; }
  function walkSlot() { return walk ? ((Math.round(walk.s) % PER_RING) + PER_RING) % PER_RING : -1; }
  const baseColor = (i, d) => i === sel ? C.pick : i === hover ? C.hover : (hall >= 0 && ringOf(d) !== hall && d.n !== 0) ? C.rodDim : C.rod;
  function colorFor(i, d) {
    const c = new THREE.Color(baseColor(i, d));
    if (i === sel || i === hover) return c;
    if (mode === 'detail' && sel >= 0) return c.multiplyScalar(SOFT);
    if (walk && mode === 'explore' && d.n > 0 && d.n <= LAST && ringOf(d) === walk.k) {
      const ds = Math.abs(wrapD(slotOf(d) - walkSlot()));
      if (ds === 0) return c.set(C.pick);
      return c.multiplyScalar(ds > NEAR_SLOTS ? 0.2 : 0.56 - 0.06 * ds);
    }
    if (walk && mode === 'explore' && d.n === 0) return c.multiplyScalar(SOFT);
    return c;
  }

  /* ---------- Màu phòng: đổi cả phòng từ bảng này sang bảng kia trong khoảng 1,6 giây ---------- */
  let tint = 'vang', mix = null;
  function setTint(name) {
    if (!TINTS[name] || name === tint) return;
    tint = name; Object.assign(C, TINTS[name]); L_ROD = lum(new THREE.Color(C.rod));
    ui.tint.setAttribute('aria-checked', String(name === 'ruou'));
    document.documentElement.dataset.tint = name;            // khung giao diện và đầu trang đổi nền theo (g3d.css)
    const xs = [[scene.background, C.bg], [scene.fog.color, C.bg], [POOL, C.pool], [sky.groundColor, C.ground]];
    scene.traverse(o => { if (o.isLight && o.userData.k) xs.push([o.color, C[o.userData.k]]); });
    const seen = new Set();
    scene.traverse(o => { const m = o.material; if (m && m.userData.k && !seen.has(m)) { seen.add(m); xs.push([m.color, C[m.userData.k]]); } });
    mix = { t: 0, xs: xs.map(([c, to]) => ({ c, a: c.clone(), b: new THREE.Color(to) })) };
    recolor(false); if (reduce) stepTint(9);
  }
  function stepTint(dt) {
    if (!mix) return;
    mix.t = Math.min(1, mix.t + dt / 1.6); const k = soft(mix.t);
    mix.xs.forEach(x => x.c.lerpColors(x.a, x.b, k));
    if (mix.t >= 1) mix = null;
    applyAll(); dirty = true;
  }

  // Đổi màu theo vệt quét: trụ gần phía trước đổi trước, lan dần quanh vòng
  function recolor(sweep) {
    list.forEach((d, i) => {
      const c = colorFor(i, d);
      if (c.equals(tgt[i].c)) return;
      let delay = 0;
      if (sweep && !reduce) { const s = slotOf(d) % PER_RING; delay = Math.min(s, PER_RING - s) * 0.012 + Math.max(0, ringOf(d)) * 0.08; }
      schedule(i, { c }, delay);
    });
    dirty = true;
  }

  function applyAll() {
    list.forEach((d, i) => applyOne(i));
    rods.instanceMatrix.needsUpdate = bases.instanceMatrix.needsUpdate = true; if (rods.instanceColor) rods.instanceColor.needsUpdate = true;
    if (pools.instanceColor) pools.instanceColor.needsUpdate = true;
  }
  function applyOne(i) {
    const d = list[i], s = cur[i], p = pos[i], m = models.get(d.n), kp = keepOf(d);
    if (d.n !== 0) { tmp.position.set(p.x, p.y + 0.006, p.z); tmp.rotation.set(0, 0, 0); tmp.scale.setScalar(Math.max(0.0001, kp)); tmp.updateMatrix(); bases.setMatrixAt(i, tmp.matrix); }
    if (m) {
      rods.setMatrixAt(i, M0);
      m.wrap.position.set(p.x, p.y + s.lift, p.z); m.wrap.scale.setScalar(m.scale * Math.max(0.0001, s.h * kp));
      if (m.q) { const g = heightOf(d) / 2; m.wrap.quaternion.copy(m.q); m.wrap.position.y += g + LOOK_UP * m.k; m.wrap.position.sub(V.set(0, g, 0).applyQuaternion(m.q)); }   // đang ngả để nhìn suốt: quay quanh điểm giữa thân
    } else {
      const r = radiusOf(d);
      tmp.position.set(p.x, p.y + s.lift, p.z); tmp.rotation.set(0, 0, 0);
      tmp.scale.set(r, Math.max(0.0001, heightOf(d) * s.h * kp), kp > 0 ? r : 0.0001); tmp.updateMatrix(); rods.setMatrixAt(i, tmp.matrix);
    }
    rods.setColorAt(i, s.c); pools.setColorAt(i, poolOf(i));
  }

  // Mô hình thật (.glb/.gltf ở cột L): dựng đứng theo chiều dài nhất, co bằng chiều cao trụ, mọc lên khi tải xong
  // Mặt mờ, không phản chiếu đèn. Đèn phòng rọi từ trên xuống nên thân đứng rất tối: mặt càng dựng đứng càng bắt sáng
  // nhiều hơn (LIFT lần), mặt nằm ngang giữ nguyên. Pháp khí chỉ sáng nhờ đèn của phòng, không tự phát sáng.
  // Lọc vân dị hướng ở mức cao nhất của máy: thân tròn nhìn nghiêng vẫn nét.
  const ANISO = renderer.capabilities.getMaxAnisotropy(), LIFT = 3;
  function matte(root3) {
    root3.traverse(o => {
      if (!o.isMesh) return; o.userData.phapKhi = true;
      const nor = o.geometry.attributes.normal, old = o.geometry.attributes.color; let lit = false;
      for (const m of [].concat(o.material)) {
        if (m.map) m.map.anisotropy = ANISO;
        if (m.isMeshStandardMaterial) { m.roughness = 1; m.metalness = 0; m.metalnessMap = m.roughnessMap = null; if (nor) m.vertexColors = lit = true; }
      }
      if (!lit) return;
      const c = new Float32Array(nor.count * 3);
      for (let i = 0; i < nor.count; i++) {
        const k = 1 + (LIFT - 1) * (1 - Math.min(1, Math.abs(nor.getY(i))));
        c[i * 3] = k * (old ? old.getX(i) : 1); c[i * 3 + 1] = k * (old ? old.getY(i) : 1); c[i * 3 + 2] = k * (old ? old.getZ(i) : 1);
      }
      o.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3));
    });
  }
  /* ---------- Nhìn suốt lòng ống ----------
     Mô hình có viền lòng ống (extras.haiDau.long): khoét hai mặt cắt và đặt ống rỗng vào trong. Ở hồ sơ một pháp khí, nút Miệng / Đáy
     làm cây ngả đầu đó về phía máy quay, máy quay tới gần và ngắm dọc lòng ống. Ảnh nét của mặt cắt chỉ mở khi bấm xem lần đầu. */
  const LOOK_UP = 0.15, LOOK_FOV = 16;
  let look = null;   // { n, dau: 0 miệng | 1 đáy, ve: tư thế máy quay để trở về, fov }
  function khoetOng(d, g, wrap) {
    const hd = (g.parser.json.extras || {}).haiDau || {}; let mesh = null; wrap.traverse(o => { if (o.isMesh) mesh = o; });
    if (!mesh || !hd.long || hd.mieng == null || hd.goc == null || !mesh.material.map) return null;
    const P = mesh.geometry.attributes.position, N = P.count, goc = gocDung(d.n), L = longOng(P, hd.long, goc), { mo, ms } = vatLieu(hd.long), mat = mesh.material;
    const u = { hdA: { value: mat.map }, hdB: { value: mat.map }, hdLo: { value: L.lo }, hdVung: { value: new THREE.Vector2(...hd.vung) }, hdNet: { value: 0 }, hdMo: { value: 0 } };
    mat.alphaToCoverage = true;   // mép lỗ khoét mịn mà không phải xếp thứ tự vẽ
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D hdA, hdB, hdLo; uniform vec2 hdVung; uniform float hdNet, hdMo;')
        .replace('#include <map_fragment>', `#include <map_fragment>
  { vec2 q = vec2(vMapUv.x * 2., (vMapUv.y - hdVung.x) / (hdVung.y - hdVung.x)), l = vec2(fract(q.x), q.y);
    vec3 a = texture2D(hdA, l).rgb, b = texture2D(hdB, l).rgb; vec2 lo = texture2D(hdLo, l).rg;
    if (q.y > 0. && q.y < 1.) {
      vec3 c = q.x < 1. ? a : b;   // ảnh nét giữ màu ảnh chụp: nâng sáng cho bằng vân thân
      if (hdNet > .5) diffuseColor.rgb = c * ${SANG.toFixed(1)} / (1. + dot(c, vec3(.2126, .7152, .0722)) * ${(SANG - 1).toFixed(1)});
      diffuseColor.a = 1. - hdMo * (q.x < 1. ? lo.r : lo.g);
      if (diffuseColor.a < .02) discard;
    } }`);
    };
    const ong = new THREE.Mesh(L.geo, mo), nap = L.nap.map(x => new THREE.Mesh(x, ms)); mesh.add(ong, ...nap); ong.visible = nap[0].visible = nap[1].visible = false;
    // Tâm, bán kính vành hai đầu và hướng ngắm, tính theo toạ độ của khung bọc
    wrap.updateMatrixWorld(true); const M = mesh.matrixWorld, lay = i => new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(M);
    const vanh = [N - 343, N - 147].map(i0 => { const a = Array.from({ length: 48 }, (_, i) => lay(i0 + i)), c = a.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(48); return { c, r: Math.max(...a.map(p => p.distanceTo(c))) }; });
    return { u, ong, nap, nguoc: mo.uniforms.nguoc, vanh, ngam: L.ngam.map(v => v.transformDirection(M)), truoc: new THREE.Vector3(Math.sin(goc), 0, Math.cos(goc)).transformDirection(M), parser: g.parser, hd, bo: [L.lo], net: null };
  }
  function moNet(m) {   // ảnh nét của hai mặt cắt
    const o = m.ong; if (o.net) return;
    o.net = Promise.all([o.hd.mieng, o.hd.goc].map(i => anhDau(o.parser, i))).then(ts => {
      if (m.bo) { ts.forEach(t => { t.image.close(); t.dispose(); }); return; }
      o.bo.push(...ts); o.u.hdA.value = ts[0]; o.u.hdB.value = ts[1]; o.u.hdNet.value = 1; dirty = true;
    }).catch(e => console.warn('Không mở được ảnh mặt cắt', e));
  }
  // Ngả cây tới tư thế q (null: đứng thẳng lại)
  function nga(m, q, dur) {
    m.nga = { a: m.q ? m.q.clone() : new THREE.Quaternion(), b: q || new THREE.Quaternion(), k0: m.q ? m.k : 0, k1: q ? 1 : 0, t: 0, dur: reduce ? 0 : dur }; m.q = m.nga.a.clone(); m.k = m.nga.k0;
  }
  function stepLook(dt) {
    if (look && !models.has(look.n)) leaveLook();
    // Trở về từ chỗ ngắm sát: giới hạn lại gần tăng dần theo máy quay, không giật
    const xa = camera.position.distanceTo(controls.target);
    controls.minDistance = look ? 0.05 : Math.min(MIN_D, Math.max(controls.minDistance, xa));
    for (const [n, m] of models) {
      // Chỉ mở lòng ống ở cây đang chọn hoặc đang ngả; cây ở xa giữ mặt cắt vẽ sẵn, đỡ ba lượt vẽ mỗi cây
      const mo = !!m.ong && (!!m.q || !!list[sel] && list[sel].n === n);
      if (m.ong && m.ong.ong.visible !== mo) { m.ong.ong.visible = mo; m.ong.u.hdMo.value = mo ? 1 : 0; dirty = true; }
      if (!m.nga) continue;
      const x = m.nga; x.t = x.dur ? Math.min(1, x.t + dt / x.dur) : 1; const e = soft(x.t), i = list.findIndex(d => d.n === n);
      m.q.slerpQuaternions(x.a, x.b, e); m.k = x.k0 + (x.k1 - x.k0) * e;
      if (x.t >= 1) { m.nga = null; if (!x.k1) { m.q = null; m.wrap.quaternion.identity(); } }
      const day = !!m.q && V.set(0, 1, 0).applyQuaternion(m.q).dot(Z.copy(camera.position).sub(controls.target)) < 0;   // đầu nào quay về máy quay
      m.ong.nap[0].visible = day; m.ong.nap[1].visible = !!m.q && !day; m.ong.nguoc.value = day ? 1 : 0;
      if (i >= 0) applyOne(i); dirty = true;
    }
  }
  function lookAt(dau) {
    const d = list[sel], m = d && models.get(d.n); if (!m || !m.ong || mode !== 'detail') return;
    if (walk) { walk.s = walk.t; walk.v = 0; }
    const ve = look ? look.ve : walk ? eyePose(walk.k, walk.s) : { cam: (restPose ? restPose.cam : camera.position).clone(), target: (restPose ? restPose.target : controls.target).clone() }, fov = look ? look.fov : fovTo;
    look = { n: d.n, dau, ve, fov }; moNet(m); setHover(-1); frameFree(); controls.enabled = false; controls.minDistance = 0.05;
    const huong = ve.cam.clone().sub(ve.target).normalize(), o = m.ong, H = heightOf(d);
    // Trục ngắm trùng hướng nhìn; mặt trước quay xuống khi xem miệng, quay lên khi xem đáy, như ở trang hồ sơ
    const he = (z, y) => { const b = y.clone().addScaledVector(z, -y.dot(z)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(b.clone().cross(z), b, z)); };
    const q = he(huong, dau ? UP : UP.clone().negate()).multiply(he(o.ngam[dau], o.truoc).invert());
    const p = pos[sel], tam = o.vanh[dau].c.clone().multiplyScalar(m.scale); tam.y -= H / 2; tam.applyQuaternion(q).add(p); tam.y += tgt[sel].lift + H / 2 + LOOK_UP;
    // Mặt cắt chiếm khoảng 70% phần cảnh còn trống bên cạnh (hoặc phía trên) bảng hồ sơ
    const w = canvas.clientWidth, h = canvas.clientHeight, trong = side ? Math.min(side.trai, h) : Math.min(w, Math.max(h * 0.3, ui.card.offsetTop - canvas.offsetTop - 12));
    const xa = o.vanh[dau].r * m.scale / (0.7 * trong / h / viewTo.z * Math.tan(LOOK_FOV * Math.PI / 360));
    fly({ target: tam, cam: tam.clone().addScaledVector(huong, xa) }, LOOK_FOV);
    nga(m, q, anim ? anim.dur / 1000 * 0.8 : 0); if (reduce) stepLook(0);
    syncLook(); dirty = true;
  }
  // Thôi nhìn suốt: cây đứng thẳng lại. Người gọi tự đưa máy quay đi (closeLook: về chỗ xem hồ sơ)
  function leaveLook() {
    if (!look) return; const m = models.get(look.n); look = null; controls.enabled = !walk; frameFree();
    if (m && m.q) { nga(m, null, 1.8); if (reduce) stepLook(0); } syncLook(); dirty = true;
  }
  function closeLook() { if (!look) return false; const { ve, fov } = look; leaveLook(); fly(ve, fov); return true; }
  function syncLook() {
    const r = ui.card.querySelector('.g3d-suot'); if (!r) return; const m = list[sel] && models.get(list[sel].n);
    r.hidden = !(m && m.ong); r.querySelectorAll('[data-look]').forEach(b => b.setAttribute('aria-pressed', String(!!look && look.dau === +b.dataset.look)));
  }
  const loader = new GLTFLoader(), loading = new Set();
  // Mỗi mô hình khoảng 1 MB và tốn nhiều bộ nhớ hình: chỉ giữ những cây gần chỗ đang xem, cây khác hiện trụ. Có ít mô hình thì tải hết.
  const GIU = matchMedia('(pointer: coarse)').matches ? 6 : 12;
  function ganNhat(k) {   // số hiệu k cây có mô hình gần điểm nhìn nhất; cây đang chọn luôn đứng đầu
    const co = list.map((d, i) => i).filter(i => isModel(list[i].model));
    if (co.length <= k) return new Set(co.map(i => list[i].n));
    const t = (restPose || controls).target, xa = i => i === sel ? -1 : Math.hypot(pos[i].x - t.x, pos[i].z - t.z);
    return new Set(co.map(i => [xa(i), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, k).map(x => list[x[1]].n));
  }
  const boOng = m => { m.bo = true; if (m.ong) m.ong.bo.forEach(t => { if (t.image.close) t.image.close(); t.dispose(); }); };
  let modelAt = 0;
  function stepModels() {
    if (simT - modelAt < 0.4) return; modelAt = simT;
    const giu = ganNhat(GIU + 2);   // dư hai cây để không tải rồi bỏ liên tục khi đứng giữa hai vùng
    for (const [n, m] of models) {
      if (giu.has(n)) continue;
      world.remove(m.wrap); models.delete(n); dirty = true; boOng(m);
      m.wrap.traverse(o => { if (o.isMesh) { o.geometry.dispose(); for (const q of [].concat(o.material)) { if (q.map) { q.map.dispose(); if (q.map.image && q.map.image.close) q.map.image.close(); } q.dispose(); } } });
      const i = list.findIndex(d => d.n === n); if (i >= 0) { applyOne(i); rods.instanceMatrix.needsUpdate = true; }
    }
    loadModels();
  }
  const hong = new Set();   // link hỏng: không thử lại mãi
  function loadModels() {
    const can = ganNhat(GIU);
    list.forEach((d, i) => {
      if (!can.has(d.n) || hong.has(d.model) || loading.size >= 4 || models.has(d.n) || loading.has(d.n + d.model)) return;
      const url = d.model; loading.add(d.n + url);
      loader.load(url, g => {
        loading.delete(d.n + url);
        const idx = list.findIndex(x => x.n === d.n);
        if (idx < 0 || list[idx].model !== url || models.has(d.n)) return;
        matte(g.scene);
        const obj = g.scene, box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3());
        if (size.x >= size.y && size.x >= size.z) obj.rotation.z = Math.PI / 2;
        else if (size.z >= size.y && size.z >= size.x) obj.rotation.x = Math.PI / 2;
        const wrap = new THREE.Group(); wrap.add(obj);
        const b2 = new THREE.Box3().setFromObject(wrap), s2 = b2.getSize(new THREE.Vector3()), c2 = b2.getCenter(new THREE.Vector3());
        obj.position.sub(new THREE.Vector3(c2.x, b2.min.y, c2.z));
        let ong = null; try { ong = khoetOng(d, g, wrap); } catch (e) { console.warn('Không dựng được lòng ống của pháp khí số ' + d.n, e); }
        world.add(wrap); models.set(d.n, { wrap, url, scale: heightOf(d) / (s2.y || 1), ong, q: null, k: 0 }); syncLook();
        // Trụ thu xuống, mô hình mọc lên thay chỗ
        if (!reduce) { cur[idx].h = 0; tgt[idx].h = 0; schedule(idx, { h: 1 }, 0.15); }
        applyOne(idx); rods.instanceMatrix.needsUpdate = true; dirty = true;
      }, undefined, e => { loading.delete(d.n + url); hong.add(url); console.warn('Không tải được mô hình 3D của pháp khí số ' + d.n, e); });
    });
  }

  /* ---------- Máy quay: bay theo cung tròn quanh điểm nhìn ---------- */
  const fit = () => Math.pow(Math.max(1, 0.95 / (camera.aspect || 1)), 0.7);
  // az: hướng đứng của máy quay (mặc định là mặt trước). Người xem đang nhìn từ hướng nào thì giữ hướng đó, phòng không phải xoay lại.
  const UP = new THREE.Vector3(0, 1, 0);
  function overview(k, az = 0) {
    const f = fit();
    // Nhìn quanh phòng: máy quay cao hơn, chúc xuống để thấy hết các pháp khí đặt rải rác
    if (k >= RINGS) return { target: new THREE.Vector3(0, 0.3, 0), cam: new THREE.Vector3(0, (rFar * 1.5 + 3) * f, (rFar * 1.3 + 3) * f).applyAxisAngle(UP, az) };
    const r = k >= 0 ? R0 + k * GAP : Math.max(R0 + 2 * GAP, rFar * 0.85);
    return { target: new THREE.Vector3(0, 0.6, 0), cam: new THREE.Vector3(0, (r * 0.95 + 2.5) * f, (r * 1.55 + 5) * f).applyAxisAngle(UP, az) };
  }
  // Hướng máy quay đang đứng so với điểm nhìn, và hiệu hai góc theo đường ngắn nhất
  const heading = () => Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
  const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  /* Chỗ đứng xem một pháp khí. Có az (hướng đang nhìn): chọn phía ngoài hoặc phía tâm phòng, phía nào gần hướng đang nhìn hơn,
     rồi giữ lệch tối đa 50° để các cây cùng vòng không che nhau. Nhờ vậy máy quay gần như không phải xoay, chỉ trôi tới. */
  function closeup(i, az = null) {
    const p = pos[i], d = list[i], t = new THREE.Vector3(p.x, p.y + heightOf(d) * 0.55, p.z);
    const f = fit(), dist = (d.n === 0 ? 3.6 : 3.3) * f;
    let a;
    if (d.n === 0) a = az == null ? 0 : az;
    else {
      // Tường chỉ vẽ mặt trong nên đứng phía ngoài nhìn vào cũng không bị che
      const outer = Math.atan2(p.x, p.z), inner = outer + Math.PI;
      a = az == null ? (d.n > LAST ? inner : outer) : Math.abs(turn(outer, az)) <= Math.PI / 2 ? outer : inner;
      if (az != null) a += Math.max(-0.87, Math.min(0.87, turn(a, az) * 0.85));
    }
    return { target: t, cam: t.clone().add(new THREE.Vector3(Math.sin(a) * dist, dist * 0.95, Math.cos(a) * dist)) };
  }
  /* Khám phá: đứng ngoài vòng, đối diện MỘT pháp khí, nhìn vào tâm. Cây đang xem ở gần nhất và ở giữa, các cây kế bên
     lùi dần về hai phía theo vòng tròn; đứng lệch 9° nên cây số 0 ở tâm hiện bên cạnh, không nấp sau cây đang xem. */
  function eyePose(k, s) {
    const R = R0 + k * GAP, th = s * (Math.PI * 2 / PER_RING), a = th + 0.16, x = R * Math.sin(th), z = R * Math.cos(th);
    return { target: new THREE.Vector3(x, 0.62, z), cam: new THREE.Vector3(x + EYE_D * Math.sin(a), 1.2, z + EYE_D * Math.cos(a)) };
  }
  const sph = v => new THREE.Spherical().setFromVector3(v);
  const MIN_D = controls.minDistance, FOV = 35, FOV_WALK = 40, EYE_D = 3.7;
  let fovTo = FOV;
  function setFov(f) { if (Math.abs(camera.fov - f) > 1e-6) { camera.fov = f; camera.updateProjectionMatrix(); } }
  // Huỷ đường bay giữa chừng (người xem chạm, kéo, cuộn): máy quay dừng tại chỗ, nhưng phần kết thúc vẫn chạy
  // (trạng thái sau khi vào phòng, góc nhìn đích tiếp tục chuyển êm trong vòng vẽ), nên không bao giờ kẹt giữa hai trạng thái
  function stopAnim() { if (!anim) return; const done = anim.done; anim = null; if (done) done(); }
  // Tư thế nghỉ của trạng thái hiện tại (đích của đường bay gần nhất); bỏ đi khi người xem tự xoay / thu phóng máy quay
  let restPose = null;
  function fly(to, fov = FOV, done = null) {
    fovTo = fov; restPose = { cam: to.cam.clone(), target: to.target.clone() };
    if (reduce) { controls.target.copy(to.target); camera.position.copy(to.cam); setFov(fov); controls.update(); dirty = true; anim = null; if (done) done(); return; }
    const ft = controls.target.clone(), fc = camera.position.clone();
    // Điểm nhìn đi thẳng tới đích; máy quay giữ vị trí tương đối với điểm nhìn (toạ độ cầu quanh ĐIỂM NHÌN, không quanh tâm phòng),
    // nên chỉ trôi tới, không lượn vòng. Trước đây lượn quanh tâm phòng: bấm cây phía đối diện là cả phòng xoáy nửa vòng.
    const a = sph(fc.clone().sub(ft)), b = sph(to.cam.clone().sub(to.target)), dth = turn(a.theta, b.theta);
    const dur = Math.min(6500, 2200 + ft.distanceTo(to.target) * 130 + Math.abs(a.radius - b.radius) * 90 + Math.abs(dth) * 1300);
    // Phòng đang tự xoay thì đà xoay ấy tắt dần trong lúc trôi, không khựng rồi đảo chiều
    anim = { at: 0, last: performance.now(), dur, ft, a, dth, b, to, f0: camera.fov, f1: fov, done, w: -spin * Math.PI / 30 * dur / 1000 };
    controls.autoRotate = false; spin = 0; zoomTo = 0;
  }
  const S = new THREE.Spherical(), V = new THREE.Vector3();
  function stepCamera(now) {
    if (!anim) return;
    // Máy khựng một nhịp thì đi tiếp từ chỗ cũ, không nhảy vọt
    anim.at += Math.min(120, Math.max(0, now - anim.last)); anim.last = now;
    const u = Math.min(1, anim.at / anim.dur), k = soft(u);
    controls.target.lerpVectors(anim.ft, anim.to.target, k);
    S.set(THREE.MathUtils.lerp(anim.a.radius, anim.b.radius, k), THREE.MathUtils.lerp(anim.a.phi, anim.b.phi, k), anim.a.theta + anim.dth * k + anim.w * u * (1 - u) * (1 - u));
    camera.position.setFromSpherical(S).add(controls.target);
    setFov(THREE.MathUtils.lerp(anim.f0, anim.f1, k));
    if (anim.at >= anim.dur) { const done = anim.done; camera.position.copy(anim.to.cam); anim = null; idleAt = now; if (done) done(); }
    dirty = true; placeTag();
  }

  /* ---------- Vòng cập nhật trạng thái trụ ---------- */
  /* Khám phá: các vòng khác (và chữ số trên sàn) lặn xuống, chỉ còn vòng đang xem và cây số 0; rời khám phá thì mọc lại. */
  const keep = [1, 1, 1, 1], keepOf = d => d.n === 0 ? 1 : keep[ringOf(d)], hiddenRing = d => !!walk && d.n !== 0 && ringOf(d) !== walk.k;
  let washA = 1;
  function stepKeep(dt) {
    let ch = false;
    for (let k = 0; k < 4; k++) {
      const t = !walk || walk.k === k ? 1 : 0; if (keep[k] === t) continue;
      keep[k] = reduce ? t : keep[k] + (t - keep[k]) * (1 - Math.exp(-dt * 3)); if (Math.abs(t - keep[k]) < 2e-3) keep[k] = t; ch = true;
    }
    if (ch) { applyAll(); dirty = true; }
    const lt = walk || look ? 0 : 1;
    // Viền sáng chân tường cũng lắng xuống để mắt dừng ở cây trước mặt
    if (washA !== (walk ? 0.35 : 1)) {
      const w = walk ? 0.35 : 1; washA = reduce || Math.abs(w - washA) < 5e-3 ? w : washA + (w - washA) * (1 - Math.exp(-dt * 3));
      world.children.forEach(o => { if (o.name === 'wash') o.material.opacity = (o.userData.a ??= o.material.opacity) * washA; }); dirty = true;
    }
    for (const lb of labels) if (lb.userData.k !== lt) {
      const u = lb.userData; u.k = reduce ? lt : u.k + (lt - u.k) * (1 - Math.exp(-dt * 4)); if (Math.abs(lt - u.k) < 5e-3) u.k = lt;
      lb.material.opacity = u.k; lb.visible = u.k > 0; dirty = true;
    }
  }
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
      marker.material.opacity = markA * SPOT_A; marker.visible = markA > 0; dirty = true;
    }
    for (const lb of labels) {
      if (walk || look || lb.material.opacity >= 1 || !lb.userData.show || now < lb.userData.show) continue;
      lb.material.opacity = Math.min(1, lb.material.opacity + dt * 1.6); dirty = true;
    }
  }

  /* ---------- Chọn pháp khí ---------- */
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hits = ray.intersectObject(proxies, false).filter(h => !hiddenRing(list[h.instanceId]));
    if (hits.length) return hits[0].instanceId;
    const wraps = [...models.values()].map(m => m.wrap), mh = ray.intersectObjects(wraps, true);
    if (mh.length) for (const [n, m] of models) { let o = mh[0].object; while (o) { if (o === m.wrap) return list.findIndex(d => d.n === n); o = o.parent } }
    return -1;
  }
  function setHover(i) {
    if (i === hover) return;
    const prev = hover; hover = i;
    [prev, i].forEach(j => { if (j >= 0 && list[j]) schedule(j, { c: colorFor(j, list[j]), lift: j === sel ? 0.16 : j === up ? UP_LIFT : j === i ? 0.04 : 0 }); });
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
  /* ---------- Năm trạng thái máy quay ----------
     enter (vào phòng) → overview (toàn cảnh) ⇄ hall (chọn gian, nhìn từ trên cao) ⇄ explore (đứng trước từng cây của một vòng)
     ⇄ detail (hồ sơ một pháp khí). Mỗi lần đi sâu hơn, trạng thái hiện tại được cất vào ngăn `back`;
     Escape / đóng hồ sơ / thoát khám phá lấy ra và bay về đúng tư thế, góc nhìn, gian, chỗ đứng cũ (RETURN).
     Toàn cảnh xoá ngăn. Chỉ `go*` và `stepWalk` đổi máy quay. */
  let mode = 'enter', back = [], walk = null, shownSlot = -1;   // walk: { k vòng, s vị trí liên tục (ô), v vận tốc, t ô đích }
  const BACK_MAX = 8, UP_LIFT = 0.1;
  let up = -1;                               // khám phá: pháp khí trước mặt được nhấc nhẹ, vùng sáng trên sàn trượt theo
  function liftWalk() {
    const n = walk && mode === 'explore' ? walk.k * PER_RING + walkSlot() + 1 : -1, i = n < 0 ? -1 : list.findIndex(d => d.n === n);
    if (i === up) return; const p = up; up = i;
    if (p >= 0 && list[p] && p !== sel) schedule(p, { lift: 0 });
    if (i >= 0 && i !== sel) schedule(i, { lift: UP_LIFT });
    placeMarker();
  }
  function setMode(m) {
    leaveLook();
    mode = m; root.dataset.state = m; controls.enabled = !walk;
    if (!walk) { shownSlot = -1; root.dataset.walk = ''; liftWalk(); } else { shownSlot = -1; showWalk(); }
    syncBar();
  }
  // Thanh điều khiển theo trạng thái: Thoát khám phá chỉ khi khám phá, Đóng hồ sơ chỉ khi mở hồ sơ
  function syncBar() {
    act('overview').setAttribute('aria-pressed', mode === 'overview');
    act('explore').setAttribute('aria-pressed', mode === 'explore');
    act('exit').hidden = mode !== 'explore';
    act('close').hidden = mode !== 'detail';
    ui.walk.hidden = mode !== 'explore';
  }
  function snapshot() {
    if (look) return { mode, hall, sel: look.n, cam: look.ve.cam.clone(), target: look.ve.target.clone(), fov: look.fov, walk: walk && { k: walk.k, t: walk.t } };
    return { mode: mode === 'enter' ? 'overview' : mode, hall, sel: sel >= 0 && list[sel] ? list[sel].n : null, cam: (restPose ? restPose.cam : camera.position).clone(), target: (restPose ? restPose.target : controls.target).clone(), fov: fovTo, walk: walk && { k: walk.k, t: walk.t } };
  }
  function pushBack() { back.push(snapshot()); if (back.length > BACK_MAX) back.shift(); }
  const pressHall = v => ui.halls.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.ring === String(v)));

  /* Bảng hồ sơ trong không gian: số, tên, thể tánh, giải nghĩa, ứng dụng và trọn bài kệ (giữ nguyên xuống dòng, dòng trống).
     Mọi chữ từ Google Sheets đi qua esc(); mục nào trống thì không hiện. Màn hẹp: bảng nằm dưới, chỉ hiện phần đầu,
     "Đọc hồ sơ" mở phần còn lại. */
  const sec = (cls, label, v) => v ? `<section class="g3d-sec"><h3>${label}</h3><p class="${cls}">${esc(v)}</p></section>` : '';
  // Mở / thu nội dung: màn rộng mở sẵn, màn hẹp thu sẵn; người xem bấm thì giữ lựa chọn đó tới khi đóng hồ sơ
  let recOpen = null;
  const SIDE = matchMedia('(min-width:900px) and (orientation:landscape)');
  function showCard(i) {
    const d = list[i], open = recOpen ?? SIDE.matches;
    const body = sec('g3d-giai', 'Giải nghĩa', d.giai) + sec('g3d-ung', 'Ứng dụng', d.ung) + sec('g3d-ke', 'Kệ', d.ke)
      + `<p class="g3d-state">${isModel(d.model) ? 'Mô hình 3D' : hasSpin(d) ? 'Có ảnh xoay 360°' : 'Mô hình 3D đang được thực hiện'}</p>`;
    ui.card.hidden = false;
    ui.card.classList.toggle('open', open);
    ui.card.innerHTML = `<div class="g3d-rhead"><p class="g3d-no">${d.n === 0 ? 'Pháp khí số 0 · Shaku Hachi' : 'Pháp khí số ' + pad(d.n)}</p>
      <span class="g3d-nav"><button type="button" data-step="-1" aria-label="Pháp khí trước">←</button><button type="button" data-step="1" aria-label="Pháp khí sau">→</button></span><button type="button" class="g3d-close" data-close aria-label="Đóng hồ sơ" title="Đóng hồ sơ">×</button></div>
      <h2>${esc(d.name)}</h2>${d.the ? `<p class="g3d-the">${esc(d.the)}</p>` : ''}
      <div class="g3d-body">${body}</div>
      <div class="g3d-suot" role="group" aria-label="Nhìn suốt lòng ống" hidden><span>Nhìn suốt ống</span><button type="button" data-look="0" aria-pressed="false">Miệng</button><button type="button" data-look="1" aria-pressed="false">Đáy</button></div>
      ${hasSpin(d) ? '<button type="button" class="g3d-spin" data-spin aria-haspopup="dialog">Xoay 360°</button>' : ''}
      <div class="g3d-act"><button type="button" class="g3d-more" data-expand aria-expanded="${open}">${open ? 'Thu gọn' : 'Đọc hồ sơ'}</button><a class="go" href="${esc(d.href)}">Xem hồ sơ đầy đủ</a></div>`;
    syncLook();
    ui.card.classList.remove('in'); void ui.card.offsetWidth; ui.card.classList.add('in');
    layoutCard();
  }
  /* Bảng nổi bên cạnh pháp khí (màn rộng nằm ngang): pháp khí đứng ở điểm A, bảng rộng 320 px đặt cách A một khoảng;
     cả cụm (pháp khí + bảng) nằm giữa màn hình, tránh tiêu đề và thanh công cụ; cao tối đa vừa khung cảnh, cuộn bên trong.
     Màn khác: tấm đáy (CSS), thu gọn sẵn. */
  const PANEL_W = 320;
  let side = null;
  function layoutCard() {
    const st = ui.card.style;
    if (ui.card.hidden || !SIDE.matches) { side = null; st.left = st.top = st.maxHeight = ''; frameFree(); return; }
    const w = canvas.clientWidth, h = canvas.clientHeight, cl = canvas.offsetLeft, ct = canvas.offsetTop; if (!w || !h) return;
    const d = list[sel], gap = d && d.n === 0 ? 220 : 110;
    const boxes = [root.querySelector('.g3d-head'), ui.tools].filter(e => e && e.offsetWidth)
      .map(e => ({ l: e.offsetLeft - cl, r: e.offsetLeft - cl + e.offsetWidth, b: e.offsetTop - ct + e.offsetHeight }));
    let A = (w - gap - PANEL_W) / 2;
    // Còn chỗ thì lùi cụm sang trái cho bảng khỏi chạm thanh công cụ bên phải (giữ pháp khí không quá sát mép trái)
    const tools = boxes[boxes.length - 1];
    if (tools && A + gap + PANEL_W > tools.l - 16) A = Math.max(w * 0.26, tools.l - 16 - PANEL_W - gap);
    const left = Math.min(A + gap, w - PANEL_W - 16);
    let top = 16;
    for (const b of boxes) if (b.l < left + PANEL_W && b.r > left) top = Math.max(top, b.b + 12);
    const maxH = h - 16 - top;
    if (st.maxHeight !== maxH + 'px') st.maxHeight = maxH + 'px';
    const H = Math.min(ui.card.offsetHeight, maxH), y = Math.round(Math.max(top, Math.min(h - 16 - H, h / 2 - H / 2)));
    if (st.left !== cl + left + 'px') st.left = cl + left + 'px';
    if (st.top !== ct + y + 'px') st.top = ct + y + 'px';
    side = { A, trai: left };
    frameFree();
  }
  // Đặt pháp khí đang chọn (màu, nhấc, vòng đánh dấu, thẻ); không đụng tới máy quay
  function mark(i) {
    const prev = sel; sel = i;
    if (prev >= 0 && list[prev]) schedule(prev, { lift: 0, c: colorFor(prev, list[prev]) });
    const d = list[i];
    root.classList.toggle('sel', !!d); placeMarker();
    if (!d) { ui.card.hidden = true; ui.card.classList.remove('open'); recOpen = null; layoutCard(); placeTag(); dirty = true; return; }
    schedule(i, { lift: 0.16, c: new THREE.Color(C.pick) });
    ripple(i); showCard(i); placeTag(); dirty = true;
  }

  // DETAIL: mở hồ sơ. Đang khám phá mà pháp khí cùng vòng: giữ tư thế đi bộ và đi tới đứng trước nó.
  function goDetail(i, { move = true, push = true } = {}) {
    const d = list[i]; if (!d) return;
    const daNhin = !!look, inRing = walk && d.n > 0 && d.n <= LAST && ringOf(d) === walk.k;
    if (push && mode !== 'detail') {
      pushBack();
      // Đóng hồ sơ thì trở lại khám phá ngay trước pháp khí vừa xem
      if (inRing) back[back.length - 1].walk.t = slotOf(d);
    }
    // Đã ở hồ sơ trong khám phá và chuyển sang pháp khí khác cùng vòng: chỗ trở về đi theo pháp khí mới
    else if (inRing && mode === 'detail') { const top = back[back.length - 1]; if (top && top.walk && top.walk.k === walk.k) top.walk.t = slotOf(d); }
    if (!inRing && walk) { walk = null; }
    setMode('detail'); mark(i); recolor(false);
    if (inRing && daNhin) { walk.s = walk.t = slotOf(d); walk.v = 0; fly(eyePose(walk.k, walk.s), FOV_WALK); showWalk(); }
    else if (inRing) walkTo(slotOf(d));
    else if (move) fly(closeup(i, heading()), FOV);
  }
  function goOverview() {
    back = []; walk = null; hall = -1; pressHall(-1);
    setMode('overview'); mark(-1); recolor(true); fly(overview(-1, heading()), FOV);
  }
  function goHall(k) {
    if (mode !== 'hall') pushBack();
    walk = null; hall = k; pressHall(k);
    setMode('hall'); mark(-1); recolor(true); fly(overview(k, heading()), FOV);
  }
  // EXPLORE: vào vòng k ở ô slot (mặc định: ô của pháp khí đang chọn trong vòng, hoặc ô gần hướng máy quay nhất)
  function goExplore(k, slot) {
    if (k < 0 || k >= RINGS) return;
    if (slot == null) {
      const d = list[sel];
      if (d && d.n > 0 && d.n <= LAST && ringOf(d) === k) slot = slotOf(d);
      else slot = ((Math.round(Math.atan2(camera.position.x, camera.position.z) / (Math.PI * 2 / PER_RING)) % PER_RING) + PER_RING) % PER_RING;
    }
    if (walk && walk.k === k && mode === 'explore') { walkTo(slot); return; }
    // Đang mở hồ sơ trong lúc khám phá cùng vòng: Khám phá nghĩa là đóng hồ sơ, ở lại khám phá
    // (không cất thêm trạng thái hồ sơ vào ngăn trở về, để Thoát khám phá vẫn thoát ngay một lần)
    if (walk && walk.k === k && mode === 'detail') {
      const top = back[back.length - 1];
      if (top && top.mode === 'explore' && top.walk && top.walk.k === k) { goBack(); walkTo(slot); return; }
    }
    if (mode !== 'explore') pushBack();
    walk = { k, s: slot, v: 0, t: slot }; hall = k; pressHall(k);
    setMode('explore'); mark(-1); recolor(true);
    fly(eyePose(k, slot), FOV_WALK);
  }
  // RETURN: về trạng thái trước
  function goBack() {
    const b = back.pop();
    if (!b) { if (mode !== 'overview') goOverview(); return; }
    hall = b.hall; pressHall(b.mode === 'overview' ? -1 : b.hall);
    walk = b.walk ? { k: b.walk.k, s: b.walk.t, v: 0, t: b.walk.t } : null;
    setMode(b.mode); mark(b.sel == null ? -1 : list.findIndex(d => d.n === b.sel)); recolor(true);
    fly(walk ? eyePose(walk.k, walk.s) : { cam: b.cam, target: b.target }, b.fov);
  }

  /* ---------- Đi dọc vòng ----------
     Vị trí s (đơn vị ô) theo sau ô đích t bằng một lò xo tắt dần tới hạn: khởi đầu êm, dừng êm, không vọt quá.
     Tốc độ tối đa 1.2 ô mỗi giây khi bước từng ô; nhảy xa (bấm số, tìm) thì nhanh hơn để tới nơi trong khoảng 3 giây.
     Không có lệnh nào thì đứng yên: không tự đi, không tự xoay. */
  const WALK_W = 3.2, WALK_VMAX = 1.2;
  function walkTo(t) { if (!walk) return; walk.t = t; walk.vmax = Math.max(WALK_VMAX, Math.abs(wrapD(t - walk.s)) / 3.8); walk.soft = true; if (reduce) { walk.s = t; walk.v = 0; applyWalk(); } }
  function walkStep(dir) {
    if (!walk) return;
    // Giữ phím: chỉ nhận bước mới khi gần tới ô đích, nên đi liền mà không nhanh hơn nhịp chậm
    const t = Math.round(walk.t);
    if (!reduce && Math.abs(wrapD(walk.t - walk.s)) > 0.5) return;
    walkTo(((t + dir) % PER_RING + PER_RING) % PER_RING);
  }
  function applyWalk() {
    const p = eyePose(walk.k, walk.s); camera.position.copy(p.cam); controls.target.copy(p.target); marker.position.set(p.target.x, 0.004, p.target.z); dirty = true; placeTag(); showPos(); showWalk();
  }
  function stepWalk(dt) {
    if (!walk || anim || look) return;
    const d = wrapD(walk.t - walk.s);
    if (Math.abs(d) < 1e-4 && Math.abs(walk.v) < 1e-4) { if (walk.s !== walk.t) { walk.s = walk.t; walk.v = 0; applyWalk(); } return; }
    // Lò xo tắt dần tới hạn, tích phân theo bước nhỏ để ổn định ở mọi tốc độ khung hình
    for (let h = dt, n = Math.ceil(dt / 0.008), q = h / n, j = 0; j < n; j++) {
      const e = wrapD(walk.t - walk.s);
      const vm = walk.vmax || WALK_VMAX, v0 = walk.v;
      walk.v += (WALK_W * WALK_W * e - 2 * WALK_W * walk.v) * q;
      // Lấy đà từ từ (không áp dụng khi đang kéo tay, để cảnh bám theo tay)
      if (walk.soft && Math.abs(walk.v) > Math.abs(v0)) walk.v = v0 + Math.max(-vm * 1.6 * q, Math.min(vm * 1.6 * q, walk.v - v0));
      walk.v = Math.max(-vm, Math.min(vm, walk.v));
      walk.s = ((walk.s + walk.v * q) % PER_RING + PER_RING) % PER_RING;
    }
    // Còn cách dưới 0.003 ô (khoảng 1–2 mm) và gần như đứng yên: đặt đúng vào ô, ngừng vẽ lại
    if (Math.abs(wrapD(walk.t - walk.s)) < 0.003 && Math.abs(walk.v) < 0.01) { walk.s = walk.t; walk.v = 0; walk.vmax = 0; }
    applyWalk();
  }
  // Đang mở hồ sơ trong lúc khám phá mà người xem kéo / cuộn đi chỗ khác: hồ sơ đi theo pháp khí ở ô đích
  function syncDetail() {
    if (mode !== 'detail' || !walk) return;
    const n = walk.k * PER_RING + (((Math.round(walk.t) % PER_RING) + PER_RING) % PER_RING) + 1, i = list.findIndex(d => d.n === n);
    if (i >= 0) { if (i !== sel) goDetail(i, { push: false }); return; }
    // Ô chưa có pháp khí: đóng hồ sơ, ở lại khám phá (bỏ ảnh chụp đã cất khi mở hồ sơ)
    back.pop(); setMode('explore'); mark(-1); recolor(false);
  }
  // Chỉ báo: "Gian II · 057" và tên, lấy theo ô ĐÍCH nên bấm là đổi ngay, đi xa không nhấp nháy từng tên
  let shownPos = '';
  function showPos() {
    if (!walk) return;
    const sl = ((Math.round(walk.t) % PER_RING) + PER_RING) % PER_RING, n = walk.k * PER_RING + sl + 1, d = list.find(x => x.n === n);
    const key = n + '|' + (d ? d.name : ''); if (key === shownPos) return; shownPos = key;
    const [num, sep, name] = ui.pos.children;
    num.textContent = `Gian ${ROMAN[walk.k]} · ${pad(n)}`; sep.textContent = d ? ' · ' : ''; name.textContent = d ? d.name : '';
    name.classList.remove('in'); void name.offsetWidth; name.classList.add('in');
    ui.open.hidden = !d;
    ui.prog.querySelectorAll('i').forEach((x, j) => x.classList.toggle('on', j === sl));
  }
  function showWalk() {
    const sl = walkSlot(); if (sl === shownSlot) return; shownSlot = sl;
    root.dataset.walk = sl < 0 ? '' : pad(walk.k * PER_RING + sl + 1);
    liftWalk(); shownPos = ''; showPos();
    if (list.length) recolor(false);
  }

  function wake() { idleAt = performance.now(); controls.autoRotate = false; spin = 0; if (!walk && !look) stopAnim(); }

  // Cuộn chuột: không nhảy theo từng nấc mà trôi dần tới khoảng cách đích.
  // Bắt sự kiện ở phần tử cha (pha bắt) để thao tác thu phóng bằng hai ngón trên màn cảm ứng vẫn do OrbitControls lo.
  // Khi khám phá: mỗi nấc cuộn là một bước, tối đa một bước mỗi 450 ms.
  let zoomTo = 0, spin = 0, wheelAt = 0;
  const Z = new THREE.Vector3();
  canvas.parentElement.addEventListener('wheel', e => {
    if (e.target !== canvas) return;
    e.preventDefault(); e.stopPropagation();
    idleAt = performance.now(); controls.autoRotate = false; spin = 0;
    if (look) return;
    if (walk) { const now = performance.now(); if (Math.abs(e.deltaY) > 2 && now - wheelAt > 450) { wheelAt = now; walkStep(Math.sign(e.deltaY)); syncDetail(); } return; }
    stopAnim(); restPose = null;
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

  // Kéo ngang khi khám phá: 90 px (chuột) hoặc 60 px (chạm) cho một ô, kéo sang trái là đi tới; thả tay thì dừng ở ô gần nhất
  let down = null;
  canvas.addEventListener('pointerdown', e => {
    down = { x: e.clientX, y: e.clientY, px: e.pointerType === 'mouse' ? 90 : 60, t: walk ? walk.t : 0, id: e.pointerId };
    if (walk && !look) { try { canvas.setPointerCapture(e.pointerId); } catch (_) {} }
    wake();
  });
  canvas.addEventListener('pointermove', e => {
    if (look) return;
    if (walk && down && e.pointerId === down.id && !anim) {
      const ds = (down.x - e.clientX) / down.px;
      if (Math.abs(down.x - e.clientX) > 6) { walk.t = ((down.t + ds) % PER_RING + PER_RING) % PER_RING; walk.vmax = WALK_VMAX * 2; walk.soft = false; down.moved = true; if (reduce) { walk.s = walk.t; applyWalk(); } }
      return;
    }
    if (e.pointerType === 'mouse' && !e.buttons) setHover(pick(e));
  });
  canvas.addEventListener('pointerleave', () => setHover(-1));
  const endDrag = e => {
    if (!down) return;
    const moved = down.moved || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6;
    if (walk && down.moved) { walkTo(Math.round(walk.t) % PER_RING); syncDetail(); }
    if (look) { if (!moved && e.type === 'pointerup') closeLook(); down = null; return; }   // chạm vào cảnh: thôi nhìn suốt
    if (!moved && e.type === 'pointerup') { const i = pick(e); if (i >= 0) {
      // Khám phá: chạm cây kế bên thì đi tới cây đó; chạm cây trước mặt thì mở hồ sơ
      if (mode === 'explore' && list[i].n !== 0 && slotOf(list[i]) !== walkSlot()) walkTo(slotOf(list[i])); else goDetail(i);
    } }
    down = null;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('keydown', e => {
    wake();
    const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (k && mode === 'explore') { e.preventDefault(); walkStep(k); }
    else if (k) { e.preventDefault(); goDetail(((sel < 0 ? 0 : sel + k) + list.length) % list.length); }
    else if (e.key === 'Enter' && sel >= 0) location.hash = list[sel].href;
    else if (e.key === 'Escape') { e.preventDefault(); if (!closeLook()) goBack(); }
  });
  ui.card.addEventListener('click', e => {
    // Bảng được dựng lại / ẩn đi: giữ tiêu điểm bàn phím ở chỗ dùng tiếp được (nút vừa bấm, hoặc khung 3D)
    const had = ui.card.contains(document.activeElement);
    const b = e.target.closest('[data-step]');
    if (b) { const st = b.dataset.step; wake(); goDetail((sel + +st + list.length) % list.length); if (had) ui.card.querySelector(`[data-step="${st}"]`)?.focus({ preventScroll: true }); return; }
    if (e.target.closest('[data-close]')) { wake(); goBack(); if (had) canvas.focus({ preventScroll: true }); return; }
    const nhin = e.target.closest('[data-look]');
    if (nhin) { wake(); if (look && look.dau === +nhin.dataset.look) closeLook(); else lookAt(+nhin.dataset.look); return; }
    if (e.target.closest('[data-spin]')) { wake(); opts.onSpin(list[sel].n); return; }
    const x = e.target.closest('[data-expand]');
    if (x) { const o = recOpen = ui.card.classList.toggle('open'); x.setAttribute('aria-expanded', o); x.textContent = o ? 'Thu gọn' : 'Đọc hồ sơ'; layoutCard(); }
  });
  ui.card.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); wake(); if (closeLook()) return; goBack(); canvas.focus({ preventScroll: true }); } });
  // Bảng đổi cỡ (mở / thu, xoay máy): khung nhìn dời theo để pháp khí luôn nằm ở phần cảnh còn trống
  new ResizeObserver(() => layoutCard()).observe(ui.card);
  ui.halls.addEventListener('click', e => {
    const b = e.target.closest('[data-ring]'); if (!b) return;
    wake(); const k = +b.dataset.ring;
    if (mode === 'explore' && k < RINGS) goExplore(k); else goHall(k);   // đang khám phá: chuyển sang đi dọc vòng khác
  });
  ui.bar.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    wake();
    const a = b.dataset.act;
    if (a === 'overview') goOverview();
    else if (a === 'explore') { goExplore(hall >= 0 && hall < RINGS ? hall : 0); canvas.focus({ preventScroll: true }); }   // ← → dùng được ngay
    else if (a === 'exit' || a === 'close') { goBack(); if (b.hidden) canvas.focus({ preventScroll: true }); }
    else if (a === 'center') goDetail(list.findIndex(d => d.n === 0));
    else if (a === 'sound') setSound(!snd.on);
  });
  ui.tint.addEventListener('click', () => { wake(); setTint(tint === 'ruou' ? 'vang' : 'ruou'); });
  ui.walk.addEventListener('click', e => {
    if (!walk) return;
    const b = e.target.closest('.g3d-go');
    if (b) { wake(); walkTo(((Math.round(walk.t) + +b.dataset.walk) % PER_RING + PER_RING) % PER_RING); return; }
    if (e.target.closest('[data-walk-open]')) { wake(); const n = walk.k * PER_RING + ((Math.round(walk.t) % PER_RING) + PER_RING) % PER_RING + 1, i = list.findIndex(d => d.n === n); if (i >= 0) { goDetail(i); canvas.focus({ preventScroll: true }); } }
  });
  // Bấm vào hàng chấm: đi tới ô đó
  ui.prog.addEventListener('click', e => {
    if (!walk) return;
    const r = ui.prog.getBoundingClientRect(), sl = Math.max(0, Math.min(PER_RING - 1, Math.floor((e.clientX - r.left) / r.width * PER_RING)));
    wake(); walkTo(sl);
  });

  /* ---------- Âm thanh phòng tĩnh ----------
     Nhiễu nâu tự tạo, lọc thấp 380 Hz, rất nhỏ. Tắt sẵn; chỉ tạo AudioContext ở lần bấm đầu.
     Bật: âm lượng lên dần trong 2.5 s tới 0.05. Tắt: xuống trong 1 s rồi tạm dừng. Rời trang 3D thì tắt. */
  const AC = window.AudioContext || window.webkitAudioContext;
  const snd = { ctx: null, gain: null, on: false, off: 0 };
  if (!AC) act('sound').hidden = true;
  function setSound(on) {
    if (!AC || on === snd.on) return;
    snd.on = on; act('sound').setAttribute('aria-pressed', on);
    if (on && !snd.ctx) {
      const ctx = snd.ctx = new AC(), len = ctx.sampleRate * 6, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      let v = 0;
      for (let i = 0; i < len; i++) { v = (v + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = v * 3.5; }
      // Nối đầu cuối liền nhau để vòng lặp không có tiếng tách
      const jump = d[len - 1] - d[0];
      for (let i = 0; i < len; i++) d[i] -= jump * i / (len - 1);
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
      snd.gain = ctx.createGain(); snd.gain.gain.value = 0;
      src.connect(lp).connect(snd.gain).connect(ctx.destination); src.start();
    }
    if (!snd.ctx) return;
    clearTimeout(snd.off);
    const ctx = snd.ctx, g = snd.gain.gain, t = ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    if (on) { g.linearRampToValueAtTime(0.05, t + 2.5); ctx.resume(); }
    else { g.linearRampToValueAtTime(0, t + 1); snd.off = setTimeout(() => { if (!snd.on) ctx.suspend(); }, 1050); }
  }
  ui.find.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return; e.preventDefault(); wake();
    const q = fold(ui.find.value.trim()); if (!q) return;
    const i = /^\d+$/.test(q) ? list.findIndex(d => d.n === +q) : list.findIndex(d => fold(d.name + ' ' + d.the).includes(q));
    if (i >= 0) {
      goDetail(i);
    } else { ui.find.setCustomValidity('Không tìm thấy'); ui.find.reportValidity(); setTimeout(() => ui.find.setCustomValidity(''), 1500); }
  });

  /* ---------- Vòng vẽ ---------- */
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    placeTop(); layoutCard();
    frameFree(true); applyView(); dirty = true; placeTag();
    if (look) lookAt(look.dau);   // xoay máy, đổi cỡ cửa sổ: canh lại khoảng cách
  }
  /* Khung nhìn tránh bảng hồ sơ: bảng bên phải thì dời cảnh sang trái nửa phần bảng chiếm; bảng ở dưới thì dời lên
     (đang khám phá thì thu khung cho vừa phần cảnh còn trống phía trên bảng). Đổi dần (không giật) trong vòng vẽ.
     Không có bảng: màn hình dọc vẫn dời lên 10% như trước để chừa chỗ cho lời dẫn ở dưới. */
  const view = { x: 0, y: 0, z: 1 }, viewTo = { x: 0, y: 0, z: 1 };
  // Bảng hồ sơ bên phải bắt đầu ngay dưới thanh công cụ (thanh cao thấp tuỳ số nút đang hiện)
  function placeTop() { root.style.setProperty('--g3d-top', Math.round(ui.tools.offsetTop + ui.tools.offsetHeight + 12) + 'px'); }
  new ResizeObserver(() => { placeTop(); layoutCard(); }).observe(ui.tools);
  function frameFree(snap) {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    viewTo.x = 0; viewTo.y = w < h ? h * (walk ? 0.06 : 0.1) : 0; viewTo.z = 1;
    if (!ui.card.hidden) {
      // Đo hộp bố cục (offset*), không đo hộp đang trượt vào (transform của hoạt ảnh m-rise): số đúng ngay từ đầu
      const c = { left: canvas.offsetLeft, top: canvas.offsetTop }, r = { left: ui.card.offsetLeft, top: ui.card.offsetTop };
      if (side) viewTo.x = w / 2 - (look ? side.trai / 2 : side.A);   // nhìn suốt: mặt cắt nằm giữa phần trống bên trái bảng
      // Chỉ thu khung khi đứng ở tầm mắt (khám phá: pháp khí gần và cao) hoặc khi bảng mở trọn; nhìn cận từ trên cao thì dời lên là đủ
      else if (r.top - c.top > h * 0.2) { const free = Math.max(h * 0.3, r.top - c.top - 12); viewTo.y = (h - free) / 2; if (walk || ui.card.classList.contains('open')) viewTo.z = free / h; }
    }
    if (snap || reduce) { Object.assign(view, viewTo); applyView(); }   // tắt chuyển động: dời khung ngay, không thì bảng che pháp khí
    dirty = true;
  }
  function applyView() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    camera.zoom = view.z;
    if (view.x || view.y) camera.setViewOffset(w, h, view.x, view.y, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  const VIEW_W = 2.6, viewV = { x: 0, y: 0, z: 0 };
  function stepView(dt) {
    const e = Math.abs(viewTo.x - view.x) + Math.abs(viewTo.y - view.y) + Math.abs(viewTo.z - view.z) * 100;
    if (e < 0.05 && Math.abs(viewV.x) + Math.abs(viewV.y) < 0.5) { viewV.x = viewV.y = viewV.z = 0; if (e) { Object.assign(view, viewTo); applyView(); dirty = true; } return; }
    // Lò xo tắt dần: khởi động từ 0 nên khung hình không giật khi bảng hồ sơ hiện ra
    const q = dt / 2;
    for (let n = 0; n < 2; n++) for (const a of ['x', 'y', 'z']) { viewV[a] += (VIEW_W * VIEW_W * (viewTo[a] - view[a]) - 2 * VIEW_W * viewV[a]) * q; view[a] += viewV[a] * q; }
    applyView(); dirty = true; placeTag();
  }
  new ResizeObserver(resize).observe(canvas);
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, lastT ? (now - lastT) / 1000 : 0.016); lastT = now; simT += dt;
    stepCamera(now);
    if (!anim && Math.abs(camera.fov - fovTo) > 1e-3) { setFov(reduce ? fovTo : camera.fov + (fovTo - camera.fov) * (1 - Math.exp(-dt * 3))); if (Math.abs(camera.fov - fovTo) <= 1e-3) setFov(fovTo); dirty = true; }
    stepWalk(dt); stepLook(dt);
    stepRods(now, dt); stepKeep(dt);
    stepGrooves(dt);
    stepTint(dt);
    stepZoom(dt);
    stepView(dt);
    stepModels();
    // Đứng yên lâu ở toàn cảnh (không chọn pháp khí nào): phòng bắt đầu xoay, tăng tốc dần trong vài giây
    const want = !reduce && !anim && mode === 'overview' && !zoomTo && now - idleAt > IDLE_MS ? SPIN : 0;
    spin += (want - spin) * (1 - Math.exp(-dt * 0.7));
    if (spin < 1e-3 && !want) spin = 0;
    controls.autoRotateSpeed = spin; controls.autoRotate = spin > 0;
    if (spin > 0) restPose = null;               // phòng đang tự xoay: tư thế nghỉ là chỗ máy quay đang đứng
    // Quán tính giống nhau trên màn 60 Hz hay 120 Hz
    controls.dampingFactor = 1 - Math.pow(1 - DAMP, dt * 60);
    // Khi đi dọc vòng, OrbitControls tạm nghỉ: máy quay tự hướng về điểm nhìn (kể cả trong lúc bay vào / bay ra)
    if (walk) { if (dirty) camera.lookAt(controls.target); }
    else if (controls.update(dt)) dirty = true;
    if (dirty) { renderer.render(scene, camera); dirty = false; }
  }

  build(items, true);
  setMode('enter');
  // Móc kiểm tra: chỉ bật khi địa chỉ có ?test3d (tools/check-3d.cjs đọc cảnh và máy quay qua đây)
  if (/[?&]test3d\b/.test(location.search)) window.__g3d = {
    THREE, scene, renderer, camera, controls,
    modelNs: () => [...models.keys()],
    nhinSuot: () => ({ dau: look && look.dau, minD: controls.minDistance, nghieng: [...models].filter(([, m]) => m.q).map(([n]) => n), nga: [...models.values()].some(m => m.nga), net: !!look && models.get(look.n).ong.u.hdNet.value, suot: [...models].filter(([, m]) => m.ong).map(([n]) => n) }),
    state: () => ({ mode: root.dataset.state, sel: sel >= 0 && list[sel] ? list[sel].n : null, cam: camera.position.toArray(), target: controls.target.toArray(), fov: camera.fov, anim: !!anim, simT, tint, mixing: !!mix, viewing: Math.abs(viewTo.x - view.x) + Math.abs(viewTo.y - view.y) > 0.5,
      back: back.length, walk: walk && { k: walk.k, s: walk.s, t: walk.t, n: walk.k * PER_RING + walkSlot() + 1 } }),
    // Toạ độ màn hình (−1…1) của điểm giữa pháp khí số n theo máy quay hiện tại; z > 1 là ở sau lưng máy quay
    hallPose: k => overview(k).cam.toArray(),
    screenOf(n) { const i = list.findIndex(d => d.n === n); if (i < 0) return null; camera.updateMatrixWorld(); const v = pos[i].clone(); v.y += heightOf(list[i]) * 0.5; v.project(camera); return [v.x, v.y, v.z]; },
    keep: () => [...keep, labels.length ? labels[0].material.opacity : 0],
    items: () => list.map(d => ({ ...d })),
    // Độ sáng vùng sáng dưới pháp khí chọn dọc bán kính (từ tâm ra mép, 64 mẫu, đọc từ chính ảnh tô)
    spotProfile() {
      const c = spotTex.image, N = c.width, d = c.data.subarray(N * N * 2, N * N * 2 + N * 4), profile = [];
      for (let k = 0; k < 64; k++) { const x = Math.min(N - 1, Math.round(N / 2 + k * (N / 2 - 1) / 63)); profile.push(d[x * 4 + 3] / 255); }
      return { profile, opacity: marker.material.opacity, visible: marker.visible };
    },
    sound: () => ({ state: snd.ctx ? snd.ctx.state : null, gain: snd.gain ? snd.gain.gain.value : 0, target: snd.on ? 0.05 : 0 }),
    // Toạ độ màn hình (−1…1) của điểm giữa và đỉnh pháp khí số n
    screenPts(n) { const i = list.findIndex(d => d.n === n); if (i < 0) return []; camera.updateMatrixWorld(); return [0, 0.5, 1].map(f => { const v = pos[i].clone(); v.y += heightOf(list[i]) * f + (cur[i] ? cur[i].lift : 0); v.project(camera); return [v.x, v.y]; }); },
    // Độ sáng đích của mọi trụ khác (trừ trụ đang chọn), chia cho độ sáng thường của trụ đó
    dimRange() { const r = list.map((d, i) => i === sel ? null : lum(tgt[i].c) / lum(new THREE.Color(baseColor(i, d)))).filter(x => x != null); return [Math.min(...r), Math.max(...r)]; },
    focusLevels() {
      const L = lum(new THREE.Color(C.rod)), at = s => { const n = walk.k * PER_RING + ((s % PER_RING) + PER_RING) % PER_RING + 1, i = list.findIndex(d => d.n === n); return lum(tgt[i].c) / L; };
      const s = walkSlot(); return { slot: s, near: at(s), mid: at(s + 3), far: at(s + 12) };
    },
    bg: () => '#' + scene.background.getHexString().toUpperCase(),
    rodLum: () => Math.max(...cur.map(c => lum(c.c)), ...tgt.map(t => lum(t.c))),
    poolRatio: () => Math.max(...tgt.map(t => poolLevel(t.c))),
    // Xem thử ở tầm mắt trên lối đi sát mép trong vòng k, nhìn pháp khí ở ô slot (khung nhìn khám phá đã duyệt)
    look(k, slot) { const p = eyePose(k, slot); anim = null; fovTo = camera.fov = FOV_WALK; camera.updateProjectionMatrix(); controls.target.copy(p.target); camera.position.copy(p.cam); controls.update(); dirty = true; },
    lookWall(n) {
      const i = list.findIndex(d => d.n === n), p = pos[i], dir = new THREE.Vector3(p.x, 0, p.z).normalize();
      anim = null; fovTo = camera.fov = 50; camera.updateProjectionMatrix();
      controls.target.set(p.x, 0.8, p.z); camera.position.copy(dir.clone().multiplyScalar(Math.hypot(p.x, p.z) - 2.4)).setY(1.15); controls.update(); dirty = true;
    },
    wallCheck() {
      const poses = [], base = overview(-1);
      for (const dist of [controls.minDistance, base.cam.distanceTo(base.target), controls.maxDistance])
        for (let a = 0; a < 24; a++) {
          const v = base.cam.clone().sub(base.target).setLength(dist).applyAxisAngle(new THREE.Vector3(0, 1, 0), a * Math.PI / 12);
          poses.push({ name: `orbit d${dist.toFixed(1)} a${a}`, cam: base.target.clone().add(v) });
        }
      for (let k = 0; k <= RINGS; k++) poses.push({ name: 'gian ' + k, cam: overview(k).cam });
      for (const n of [0, 1, 50, 150, 151, 152, 153, 154, 155, 156]) { const i = list.findIndex(d => d.n === n); if (i >= 0) poses.push({ name: 'ho so ' + n, cam: closeup(i).cam }); }
      for (let k = 0; k < RINGS; k++) for (let sl = 0; sl < PER_RING; sl += 5) poses.push({ name: `kham pha ${k}/${sl}`, cam: eyePose(k, sl).cam });
      const rc = new THREE.Raycaster(), blocked = []; let pairs = 0;
      wallMesh.updateMatrixWorld();
      for (const ps of poses) list.forEach((d, i) => {
        for (const y of [heightOf(d) * 0.5, heightOf(d)]) {
          const pt = pos[i].clone(); pt.y += y;
          const dir = pt.clone().sub(ps.cam), dist = dir.length(); rc.set(ps.cam, dir.normalize()); rc.far = dist - 1e-3;
          pairs++;
          if (rc.intersectObject(wallMesh, false).length) blocked.push(ps.name + ' → số ' + d.n);
        }
      });
      return { wall: !!wallMesh, visible: !!wallMesh && wallMesh.visible && wallMesh.parent === world, poses: poses.length, pairs, blocked };
    }
  };
  let intro = false;
  function begin() {
    if (intro) return; intro = true;
    const start = overview(-1);
    controls.target.copy(start.target);
    const ready = () => { if (mode === 'enter') setMode('overview'); };
    if (reduce) { camera.position.copy(start.cam); controls.update(); ready(); return; }
    // VÀO PHÒNG: máy quay hạ dần từ trên cao xuống, chỉ nghiêng nhẹ, cùng lúc các trụ mọc lên
    camera.position.copy(start.cam).applyAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI * 0.15).multiplyScalar(1.7);
    camera.position.y *= 1.6;
    controls.update(); fly(start, FOV, ready); anim.dur = 4200;
  }

  const api = {
    show() { if (visible) return; visible = true; lastT = 0; idleAt = performance.now(); resize(); begin(); dirty = true; raf = requestAnimationFrame(loop); },
    hide() { visible = false; cancelAnimationFrame(raf); setHover(-1); controls.autoRotate = false; setSound(false); },
    // Dữ liệu mới từ Google Sheets: pháp khí mới mọc lên, mô hình mới được tải, phần còn lại giữ nguyên
    update(data) {
      const sig = a => a.map(d => [d.n, d.name, d.the, d.model, d.giai, d.ung, d.ke, hasSpin(d)].join('|')).sort().join('\n');
      if (sig(data) === sig(list)) { list = list.map(d => data.find(x => x.n === d.n) || d); return; }
      const keepN = sel >= 0 && list[sel] ? list[sel].n : null; sel = -1; hover = -1;
      build(data, false);
      if (keepN != null) { const i = list.findIndex(d => d.n === keepN); if (i >= 0) mark(i); }
      if (walk) { shownSlot = -1; showWalk(); }   // chỉ báo khám phá lấy tên mới
    },
    focus(n) { const i = list.findIndex(d => d.n === n); if (i >= 0) goDetail(i); },
    // Khám phá vòng k (0–2), đứng trước ô slot (0–49); bỏ trống slot thì chọn ô gần nhất
    explore(k, slot) { wake(); goExplore(k, slot); },
    overview() { wake(); goOverview(); },
    back() { wake(); goBack(); }
  };
  if (window.__g3d) window.__g3d.api = api;
  return api;
}
