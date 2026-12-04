/* Không gian trưng bày 3D · 150 Cây Tiêu & 01 Shaku Hachi
   ------------------------------------------------------------
   Một phòng trưng bày tròn: pháp khí số 0 (Shaku Hachi) ở trung tâm, 150 cây tiêu đứng trên ba vòng,
   mỗi vòng là một gian (001–050, 051–100, 101–150). Thêm pháp khí mới thì tự thêm vòng.
   Mỗi trụ đứng là VỊ TRÍ của một pháp khí, không phải hình dáng của nó. Khi cột L trong Sheet có
   link mô hình .glb/.gltf, mô hình thật được tải và đặt vào đúng vị trí, thay cho trụ.
   Màu Graphite & Mineral, không phát sáng, không chuyển động lặp. Chỉ vẽ lại khi có thay đổi. */
import * as THREE from './vendor/three/three.module.min.js';
import { OrbitControls } from './vendor/three/OrbitControls.js';
import { GLTFLoader } from './vendor/three/GLTFLoader.js';

const C = {
  bg: '#202629', floor: '#252C2F', line: '#3B4447', rod: '#A9AEA9', rodDim: '#4E5657',
  hover: '#ECEEEB', pick: '#84968F', plinth: '#30383A', label: '#A5AAA5'
};
const ROD_H = 1.6, ROD_R = 0.022, PER_RING = 50, R0 = 3.2, GAP = 2.0;
const ease = t => 1 - Math.pow(1 - t, 3);
const fold = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
const pad = n => String(n).padStart(3, '0');
const isModel = u => /\.(glb|gltf)(\?|#|$)/i.test(u || '');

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
    return { show() {}, hide() {}, update() {} };
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.bg);
  scene.fog = new THREE.Fog(C.bg, 16, 34);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  scene.add(new THREE.HemisphereLight('#DDE3E0', '#1A1F21', 1.15));
  const key = new THREE.DirectionalLight('#FFFFFF', 1.5); key.position.set(4, 10, 7); scene.add(key);

  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, {
    enableDamping: !reduce, dampingFactor: 0.08, enablePan: false, minDistance: 2.6, maxDistance: 26,
    minPolarAngle: THREE.MathUtils.degToRad(12), maxPolarAngle: THREE.MathUtils.degToRad(84), rotateSpeed: 0.6, zoomSpeed: 0.8
  });
  controls.target.set(0, 0.7, 0);

  let dirty = true, visible = false, raf = 0, anim = null;
  controls.addEventListener('change', () => { dirty = true; placeTag(); });

  /* ---------- Bố cục: vị trí của từng pháp khí ---------- */
  let list = [], pos = [], world = new THREE.Group(); scene.add(world);
  let rods, proxies, bases, models = new Map(), hall = -1, hover = -1, sel = -1;
  const tmp = new THREE.Object3D(), col = new THREE.Color();

  function place(d) {
    if (d.n === 0) return new THREE.Vector3(0, 0.3, 0);
    const k = Math.floor((d.n - 1) / PER_RING), i = (d.n - 1) % PER_RING, r = R0 + k * GAP;
    const th = -i * (Math.PI * 2 / PER_RING);
    return new THREE.Vector3(r * Math.sin(th), 0, r * Math.cos(th));
  }
  const ringOf = d => d.n === 0 ? -1 : Math.floor((d.n - 1) / PER_RING);
  const heightOf = d => d.n === 0 ? 1.9 : ROD_H;

  function floorLabel(text, r) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96;
    const g = cv.getContext('2d'); g.fillStyle = C.label; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '400 52px "Cormorant Garamond", Georgia, serif'; g.fillText(text, 256, 50);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.3), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(0, 0.003, r - 0.62); return m;
  }

  function build(data) {
    world.clear(); models.forEach(m => m.removeFromParent()); models = new Map();
    list = data.slice().sort((a, b) => a.n - b.n); pos = list.map(place);
    const rings = Math.max(1, ...list.map(d => ringOf(d) + 1)), rMax = R0 + (rings - 1) * GAP;

    const floor = new THREE.Mesh(new THREE.CircleGeometry(rMax + 2.4, 128), new THREE.MeshStandardMaterial({ color: C.floor, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2; world.add(floor);
    const lineMat = new THREE.MeshBasicMaterial({ color: C.line });
    for (let k = 0; k < rings; k++) {
      const r = R0 + k * GAP, ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.006, r + 0.006, 256), lineMat);
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.002; world.add(ring);
      world.add(floorLabel(`${pad(k * PER_RING + 1)} – ${pad(k * PER_RING + PER_RING)}`, r));
    }
    // Bệ trung tâm cho pháp khí số 0
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.3, 64), new THREE.MeshStandardMaterial({ color: C.plinth, roughness: 0.9 }));
    plinth.position.y = 0.15; world.add(plinth);

    const n = list.length;
    const rodGeo = new THREE.CylinderGeometry(1, 1, 1, 12); rodGeo.translate(0, 0.5, 0);
    rods = new THREE.InstancedMesh(rodGeo, new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 }), n);
    bases = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 0.012, 24), new THREE.MeshStandardMaterial({ color: '#30383A', roughness: 1 }), n);
    // Trụ vô hình to hơn, để dễ chọn bằng chuột và ngón tay
    proxies = new THREE.InstancedMesh(rodGeo, new THREE.MeshBasicMaterial({ visible: false }), n);
    list.forEach((d, i) => {
      const p = pos[i], h = heightOf(d), r = d.n === 0 ? 0.045 : ROD_R;
      tmp.position.copy(p); tmp.scale.set(r, h, r); tmp.updateMatrix(); rods.setMatrixAt(i, tmp.matrix);
      tmp.scale.set(d.n === 0 ? 0.3 : 0.14, h + 0.1, d.n === 0 ? 0.3 : 0.14); tmp.updateMatrix(); proxies.setMatrixAt(i, tmp.matrix);
      tmp.position.y = p.y + 0.006; tmp.scale.set(1, 1, 1); tmp.updateMatrix(); bases.setMatrixAt(i, tmp.matrix);
      if (d.n === 0) bases.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
    });
    world.add(rods, bases, proxies);
    paint(); loadModels(); dirty = true;
  }

  function paint() {
    if (!rods) return;
    list.forEach((d, i) => {
      const c = i === sel ? C.pick : i === hover ? C.hover : (hall >= 0 && ringOf(d) !== hall && d.n !== 0) ? C.rodDim : C.rod;
      rods.setColorAt(i, col.set(c));
    });
    rods.instanceColor.needsUpdate = true; dirty = true;
  }

  // Mô hình thật (.glb/.gltf ở cột L) thay cho trụ, đặt đứng theo chiều dài nhất
  const loader = new GLTFLoader();
  function loadModels() {
    list.forEach((d, i) => {
      if (!isModel(d.model)) return;
      loader.load(d.model, g => {
        const obj = g.scene, box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3());
        if (size.x >= size.y && size.x >= size.z) obj.rotation.z = Math.PI / 2;
        else if (size.z >= size.y && size.z >= size.x) obj.rotation.x = Math.PI / 2;
        const wrap = new THREE.Group(); wrap.add(obj);
        const b2 = new THREE.Box3().setFromObject(wrap), s2 = b2.getSize(new THREE.Vector3()), c2 = b2.getCenter(new THREE.Vector3());
        obj.position.sub(new THREE.Vector3(c2.x, b2.min.y, c2.z));
        wrap.scale.setScalar(heightOf(d) / (s2.y || 1)); wrap.position.copy(pos[i]);
        world.add(wrap); models.set(i, wrap);
        rods.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); rods.instanceMatrix.needsUpdate = true; dirty = true;
      }, undefined, e => console.warn('Không tải được mô hình 3D của pháp khí số ' + d.n, e));
    });
  }

  /* ---------- Máy quay ---------- */
  function overview(k) {
    const r = k >= 0 ? R0 + k * GAP : R0 + 2 * GAP, f = fit();
    return { target: new THREE.Vector3(0, 0.6, 0), cam: new THREE.Vector3(0, (r * 0.95 + 2.5) * f, (r * 1.55 + 5) * f) };
  }
  // Màn hình dọc (điện thoại) cần lùi máy quay để thấy trọn vòng
  const fit = () => Math.pow(Math.max(1, 0.95 / (camera.aspect || 1)), 0.7);
  function closeup(i) {
    const p = pos[i], d = list[i], t = new THREE.Vector3(p.x, p.y + heightOf(d) * 0.5, p.z);
    const out = d.n === 0 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(p.x, 0, p.z).normalize();
    const f = fit(), dist = (d.n === 0 ? 3.6 : 3.3) * f;
    return { target: t, cam: t.clone().add(out.multiplyScalar(dist)).add(new THREE.Vector3(0, dist * 0.95, 0)) };
  }
  function fly(to, dur = 1300) {
    if (reduce) { controls.target.copy(to.target); camera.position.copy(to.cam); controls.update(); dirty = true; return; }
    anim = { t0: performance.now(), dur, ft: controls.target.clone(), fc: camera.position.clone(), to };
  }
  function step(now) {
    if (!anim) return;
    const k = ease(Math.min(1, (now - anim.t0) / anim.dur));
    controls.target.lerpVectors(anim.ft, anim.to.target, k);
    camera.position.lerpVectors(anim.fc, anim.to.cam, k);
    if (k >= 1) anim = null;
    dirty = true; placeTag();
  }

  /* ---------- Chọn pháp khí ---------- */
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hits = ray.intersectObject(proxies, false);
    if (hits.length) return hits[0].instanceId;
    const mh = ray.intersectObjects([...models.values()], true);
    if (mh.length) { for (const [i, m] of models) { let o = mh[0].object; while (o) { if (o === m) return i; o = o.parent } } }
    return -1;
  }
  function setHover(i) {
    if (i === hover) return; hover = i; paint(); canvas.style.cursor = i >= 0 ? 'pointer' : 'grab'; placeTag();
  }
  function placeTag() {
    const i = hover;  // pháp khí đang chọn đã có thẻ thông tin, nhãn nổi chỉ dùng khi rê chuột
    if (i < 0 || !list[i]) { ui.tag.hidden = true; return; }
    const d = list[i], v = pos[i].clone(); v.y += heightOf(d) + 0.12; v.project(camera);
    if (v.z > 1) { ui.tag.hidden = true; return; }
    ui.tag.hidden = false;
    ui.tag.textContent = (d.n === 0 ? '0' : pad(d.n)) + ' · ' + d.name;
    ui.tag.style.transform = `translate(${(v.x + 1) / 2 * canvas.clientWidth}px,${(1 - v.y) / 2 * canvas.clientHeight}px) translate(-50%,-100%)`;
  }
  function select(i, move = true) {
    sel = i; paint(); placeTag();
    const d = list[i];
    if (!d) { ui.card.hidden = true; return; }
    ui.card.hidden = false;
    ui.card.innerHTML = `<p class="g3d-no">${d.n === 0 ? 'Pháp khí số 0 · Shaku Hachi' : 'Pháp khí số ' + pad(d.n)}</p>
      <h2>${esc(d.name)}</h2>${d.the ? `<p class="g3d-the">${esc(d.the)}</p>` : ''}
      <p class="g3d-state">${isModel(d.model) ? 'Mô hình 3D' : 'Mô hình 3D đang được thực hiện'}</p>
      <div class="g3d-act"><a class="go" href="${d.href}">Xem hồ sơ</a>
      <span class="g3d-nav"><button type="button" data-step="-1" aria-label="Pháp khí trước">←</button><button type="button" data-step="1" aria-label="Pháp khí sau">→</button></span></div>`;
    if (move) fly(closeup(i));
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let down = null;
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; anim = null; });
  canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !e.buttons) setHover(pick(e)); });
  canvas.addEventListener('pointerleave', () => setHover(-1));
  canvas.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    const i = pick(e); if (i >= 0) select(i); down = null;
  });
  canvas.addEventListener('keydown', e => {
    const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (k) { e.preventDefault(); select(((sel < 0 ? 0 : sel + k) + list.length) % list.length); }
    else if (e.key === 'Enter' && sel >= 0) location.hash = list[sel].href;
    else if (e.key === 'Escape') { select(-1, false); fly(overview(hall)); }
  });
  ui.card.addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b) select((sel + +b.dataset.step + list.length) % list.length); });
  ui.halls.addEventListener('click', e => {
    const b = e.target.closest('[data-ring]'); if (!b) return;
    const k = +b.dataset.ring;
    if (k === -2) { hall = -1; select(list.findIndex(d => d.n === 0)); }
    else { hall = k; select(-1, false); fly(overview(k)); }
    ui.halls.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    paint();
  });
  ui.find.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return; e.preventDefault();
    const q = fold(ui.find.value.trim()); if (!q) return;
    const i = /^\d+$/.test(q) ? list.findIndex(d => d.n === +q) : list.findIndex(d => fold(d.name + ' ' + d.the).includes(q));
    if (i >= 0) { hall = -1; ui.halls.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.ring === '-1')); select(i); }
    else ui.find.setCustomValidity('Không tìm thấy'), ui.find.reportValidity(), setTimeout(() => ui.find.setCustomValidity(''), 1500);
  });

  /* ---------- Vòng vẽ: chỉ vẽ khi có thay đổi ---------- */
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
    step(now);
    if (controls.update()) dirty = true;
    if (dirty) { renderer.render(scene, camera); dirty = false; }
  }

  build(items);
  let intro = false;
  function begin() {
    if (intro) return; intro = true;
    const start = overview(-1);
    camera.position.copy(start.cam); controls.target.copy(start.target);
    if (!reduce) { camera.position.set(0, 26 * fit(), 14 * fit()); fly(start, 2600); }
    controls.update();
  }

  return {
    show() { if (visible) return; visible = true; resize(); begin(); dirty = true; raf = requestAnimationFrame(loop); },
    hide() { visible = false; cancelAnimationFrame(raf); setHover(-1); },
    update(data) { const keep = sel >= 0 ? list[sel].n : null; build(data); sel = keep == null ? -1 : list.findIndex(d => d.n === keep); paint(); },
    focus(n) { const i = list.findIndex(d => d.n === n); if (i >= 0) select(i); }
  };
}
