/* La Quán Tiêu · Phòng 3D: xem riêng một cây tiêu, ngay trong phòng.
   Cây đứng yên tại chỗ, người xem đi tới: máy quay hạ ngang tầm mắt, bước tới trước mặt cây; phòng và mọi cây khác mờ hẳn đi, chỉ còn
   cây này trong bóng tối, với một vũng sáng dưới chân.
   Kéo ngang là đi vòng quanh cây; kéo xuống là vòng lên trên, cúi nhìn vào miệng; kéo lên là nhìn từ dưới vào đáy, suốt lòng ống.
   Phòng luôn xoay cùng một góc với cây nên cây không bao giờ rời chỗ đứng.
   Phòng vẽ trước (không có cây này), rồi tới lớp tối, rồi tới cây bằng máy quay riêng: góc nhìn hẹp hơn để nhìn sâu được vào lòng ống,
   và tới gần được miệng ống. kp là mức chuyển từ máy quay của phòng (0: trùng khít) sang máy quay riêng (1). */
import * as THREE from './vendor/three/three.module.min.js';
import { SANG, gocDung, longOng, bienLong, LONG_GLSL, khongGian, anhDau } from './long-ong.js?v=20261230h';

const FOV = 16, NGANG = Math.PI / 2, LOP = 1, Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
const kep = (v, a, b) => Math.min(b, Math.max(a, v)), em = t => (1 - Math.cos(Math.PI * t)) / 2;

/* Chuẩn bị một mô hình của máy dựng: vật liệu đổi êm từ ánh sáng của phòng sang màu ảnh chụp, lòng ống (nếu có ảnh hai đầu).
   Trả về null nếu không phải mô hình của máy dựng. */
export function chuanBi(so, g, wrap) {
  const hd = (g.parser.json.extras || {}).haiDau || {}; let mesh = null; wrap.traverse(o => { if (o.isMesh) mesh = o; });
  if (!mesh || !mesh.material.map || !mesh.material.isMeshStandardMaterial) return null;
  const P = mesh.geometry.attributes.position, N = P.count, goc = gocDung(so), mat = mesh.material; if (N <= 392) return null;
  const suot = !!(hd.long && hd.mieng != null && hd.goc != null), L = suot ? longOng(P, hd.long, goc) : null;
  const u = { hdA: { value: mat.map }, hdB: { value: mat.map }, hdLo: { value: L ? L.lo : null }, hdVung: { value: new THREE.Vector2(...(hd.vung || [2, 3])) }, hdNet: { value: new THREE.Vector2() }, hdMo: { value: 0 }, hdSang: { value: 0 }, ...(L ? bienLong(hd.long, L, hd.lo) : {}) };
  mat.customProgramCacheKey = () => 'xem-rieng' + (L ? 1 : 0);   // cây chưa đủ hai đầu có mã vẽ khác, không được dùng chung
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 hdO, hdM, hdT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nhdO = position; hdT = inverse(mat3(modelViewMatrix)) * vec3(0., 1., 0.); hdM = (inverse(modelViewMatrix) * vec4(0., 0., 0., 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D hdA, hdB, hdLo; uniform vec2 hdVung, hdNet; uniform float hdMo, hdSang; varying vec3 hdO, hdM, hdT;\n${L ? LONG_GLSL : ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  vec3 hdAnh = diffuseColor.rgb; bool hdDau = vMapUv.y > hdVung.x && vMapUv.y < hdVung.y;
  hdAnh = hdAnh / (${SANG.toFixed(1)} - dot(hdAnh, vec3(.2126, .7152, .0722)) * ${(SANG - 1).toFixed(1)});
  { vec2 q = vec2(vMapUv.x * 2., (vMapUv.y - hdVung.x) / (hdVung.y - hdVung.x)), l = vec2(fract(q.x), q.y);
    vec3 a = texture2D(hdA, l).rgb, b = texture2D(hdB, l).rgb; vec2 lo = texture2D(hdLo, l).rg;
    if (hdDau) {
      if ((q.x < 1. ? hdNet.x : hdNet.y) > .5) hdAnh = q.x < 1. ? a : b;
      ${L ? 'float k = hdMo * (q.x < 1. ? lo.r : lo.g); if (k > .004) hdAnh = mix(hdAnh, longSau(hdO, hdM, hdAnh, q.x < 1. ? 0. : 1., hdT), k);' : ''}
    } }`)
      .replace('#include <opaque_fragment>', `if (!hdDau) hdAnh *= .5 + .5 * smoothstep(0., .75, abs(dot(normal, normalize(vViewPosition))));
  outgoingLight = mix(outgoingLight, hdAnh, hdSang);
  #include <opaque_fragment>`);
  };
  const o = { so, u, suot, hd, parser: g.parser, goc, bo: [], dau: [hd.mieng != null, hd.goc != null], net: null };
  if (L) o.bo.push(L.lo);
  // Điểm thưa trên thân để đo khung, vành hai đầu để ngắm: theo khung bọc, gốc ở giữa thân
  wrap.updateMatrixWorld(true); const M = mesh.matrixWorld; o.giua = new THREE.Vector3(0, new THREE.Box3().setFromObject(mesh).max.y / 2, 0);
  const lay = i => new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(M).sub(o.giua);
  o.diem = []; for (let i = 0; i < N; i += 7) o.diem.push(lay(i));
  o.vanh = [N - 343, N - 147].map(i0 => { const a = Array.from({ length: 48 }, (_, i) => lay(i0 + i)), c = a.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(48); c.r = Math.max(...a.map(p => p.distanceTo(c))); return c; });
  o.xoay = new THREE.Quaternion().setFromAxisAngle(Y, -goc);   // hàng lỗ bấm quay về phía người xem
  o.ngam = L ? L.ngam.map((d, i) => new THREE.Quaternion().setFromUnitVectors(d.transformDirection(M).applyQuaternion(o.xoay), new THREE.Vector3(0, i ? -1 : 1, 0))) : null;
  return o;
}
export function boDi(o) { if (!o) return; o.xong = true; o.bo.forEach(t => { if (t.image && t.image.close) t.image.close(); t.dispose(); }); }
function moNet(o, ve) {   // ảnh nét của hai mặt cắt: chỉ mở khi xem riêng lần đầu
  if (o.net) return;
  o.net = Promise.all([o.hd.mieng, o.hd.goc].map((i, k) => i == null ? 0 : anhDau(o.parser, i).then(t => {
    if (o.xong) { t.image.close(); t.dispose(); return; }
    o.bo.push(t); (k ? o.u.hdB : o.u.hdA).value = t; k ? o.u.hdNet.value.y = 1 : o.u.hdNet.value.x = 1; ve();
  }))).catch(e => console.warn('Không mở được ảnh mặt cắt', e));
}

/* p: { renderer, scene, camera, controls, canvas, reduce, nen: màu nền (THREE.Color), den: { sky, key } đèn của phòng, an(): bệ trong phòng, không cho lọt vào ảnh chụp ánh sáng, lay(n) → { m, chan, cao, h } hoặc null, dangBay(), ve(), doi(trạng thái) }; e: phòng tối tới đâu */
export function tao(p) {
  const { renderer, scene, camera, controls, canvas, reduce } = p, cam = new THREE.PerspectiveCamera(FOV, 1, .05, 60); cam.layers.set(LOP);
  scene.traverse(o => { if (o.isLight) o.layers.enable(LOP); });
  const toi = { e: { value: 0 }, nen: { value: p.nen }, tl: { value: 1 } };
  const man = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: toi, depthTest: false, depthWrite: false, blending: THREE.CustomBlending,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform float e, tl; uniform vec3 nen; varying vec2 vP;
void main(){ float r = length(vP * vec2(tl, 1.)); gl_FragColor = vec4(nen * (1. + .5 * (1. - smoothstep(0., .9, r))), e);
  #include <colorspace_fragment>
}` }));
  man.frustumCulled = false; man.renderOrder = -10; man.layers.set(LOP); man.visible = false; scene.add(man);

  // Vũng sáng dưới chân cây: chỉ thấy từ trên xuống, nhìn từ đáy lên thì không che
  const vung = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { e: toi.e }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vP; void main(){ vP = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float e; varying vec2 vP; void main(){ float r = length(vP), a = max(0., 1. - r); gl_FragColor = vec4(vec3(.95, .62, .2) * (a * a * .42 + pow(a, 6.) * .3) * e, 1.); }' }));
  vung.scale.setScalar(.62); vung.position.y = -.002; vung.layers.set(LOP);

  let khong = null;   // ánh sáng của phòng quanh cây đang xem
  let s = null;   // { n, o, e, kp, huong: 1 đang tới / -1 đang về, yaw, pitch, gan, vYaw, bay, dau }
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), c = new THREE.Vector3();
  const han = d => s.o.dau[d] ? NGANG : 1;   // đầu chưa có ảnh chụp thì chỉ nghiêng để thấy
  const bay = (y1, p1, d) => { s.vYaw = 0; if (reduce) { s.yaw = y1; s.pitch = p1; s.gan = 1; s.bay = null; } else s.bay = { t: 0, d, y0: s.yaw, y1, p0: s.pitch, p1, g0: s.gan }; p.ve(); };
  const tron = a => Math.round(a / (2 * Math.PI)) * 2 * Math.PI;

  // Tư thế cuối: cây lật quanh điểm giữa, phần nhìn thấy vừa màn hình (như khung xem ở trang hồ sơ). Trả về tâm cây so với máy quay riêng.
  function dung(S) {
    const { o, pitch } = s, k = THREE.MathUtils.smoothstep(Math.abs(pitch), .9, 1.45), up = pitch >= 0 ? 0 : 1, tl = canvas.clientWidth / canvas.clientHeight;
    q.setFromAxisAngle(X, pitch).multiply(q2.setFromAxisAngle(Y, s.yaw));
    if (o.ngam) q.multiply(q2.identity().slerp(o.ngam[up], k));
    q.multiply(o.xoay);
    let x1 = 0, y0 = 9, y1 = -9, z1 = -9;
    for (const d of o.diem) { v.copy(d).applyQuaternion(q); x1 = Math.max(x1, Math.abs(v.x)); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); z1 = Math.max(z1, v.z); }
    let cx = 0, cy = (y0 + y1) / 2, w = x1 * 2, h = y1 - y0;
    if (k && o.dau[up]) { v.copy(o.vanh[up]).applyQuaternion(q); cx = v.x * k; cy += (v.y - cy) * k; const r = o.vanh[up].r * 2.1; w += (r - w) * k; h += (r - h) * k; }
    const t = Math.tan(FOV * Math.PI / 360), xa = Math.max(h / t, w / t / tl) / 2 * (tl < 1 ? 1.28 + .2 * (1 - k) : 1.28) / s.gan;
    return c.set(-cx, -cy + (tl < 1 ? .12 * (1 - k) * t * (z1 + xa) : 0), -(z1 + xa))   // màn dọc: chừa chỗ cho tên cây ở dưới
      .multiplyScalar(S);
  }
  /* Vẽ một hình: phòng, lớp tối, rồi cây */
  function ve() {
    const x = s && p.lay(s.n);
    if (!x) { renderer.render(scene, camera); return; }
    const { m, chan, cao, h } = x, w = m.wrap, ke = em(s.e), k = em(s.kp), tl = canvas.clientWidth / canvas.clientHeight, S = m.scale;
    const cu = { p: w.position.clone(), q: w.quaternion.clone() };
    // Ánh sáng thật quanh chỗ cây đứng, chụp một lần trước khi nhìn vào lòng ống
    if (s.o.suot && !s.chup) { s.chup = true; khong = khong || khongGian(); khong.chupPhong(renderer, scene, p.den, v.set(chan.x, chan.y + cao / 2, chan.z), [w, ...p.an()]); }
    const mo = em(Math.min(1, s.e * 1.7));   // phòng mờ hẳn trước khi tới nơi; mờ hẳn rồi thì khỏi vẽ phòng
    if (mo < 1) { w.visible = false; renderer.render(scene, camera); w.visible = true; } else renderer.clear();
    w.traverse(x => x.layers.enable(LOP)); w.add(vung);   // chỉ cây này được vẽ ở lượt sau
    // Chỗ đang đứng trong phòng, tính theo màn hình: độ lớn và vị trí
    const giua = new THREE.Vector3(chan.x, chan.y + cao / 2, chan.z), sau = Math.max(.3, -v.copy(giua).applyMatrix4(camera.matrixWorldInverse).z), nd = giua.project(camera);
    const s0 = camera.zoom / (sau * Math.tan(camera.fov * Math.PI / 360)), t = Math.tan(FOV * Math.PI / 360), C = dung(S), s1 = 1 / (-C.z * t);
    const lon = Math.pow(s0, 1 - k) * Math.pow(s1, k), f = THREE.MathUtils.lerp(camera.fov, FOV, k), tf = Math.tan(f * Math.PI / 360), D = 1 / (lon * tf);
    const nx = THREE.MathUtils.lerp(nd.x * tl, C.x * s1, k), ny = THREE.MathUtils.lerp(nd.y, C.y * s1, k);
    s.hinh = [nx, ny, lon * cao];   // chỗ và độ lớn của cây trên màn hình
    const Q = camera.quaternion.clone().invert().slerp(q, k);
    cam.position.copy(camera.position); cam.quaternion.copy(camera.quaternion); cam.fov = f; cam.aspect = tl; cam.near = Math.max(.02, (D - cao) * .4); cam.far = D + cao * 2; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    w.quaternion.copy(camera.quaternion).multiply(Q); w.scale.setScalar(S * Math.max(1e-4, h));
    w.position.set(nx / lon, ny / lon, -D).applyQuaternion(camera.quaternion).add(camera.position).sub(v.copy(s.o.giua).multiplyScalar(S).applyQuaternion(w.quaternion));
    s.o.u.hdSang.value = ke; toi.e.value = mo; toi.tl.value = tl; man.visible = true;
    if (s.o.suot) { s.o.u.hdMo.value = 1; s.o.u.kg.value = khong.map; }
    const nen = scene.background; scene.background = null; renderer.autoClear = false; renderer.clearDepth(); renderer.render(scene, cam); renderer.autoClear = true; scene.background = nen;
    // Trả cây về trạng thái của phòng
    w.remove(vung); w.traverse(x => x.layers.disable(LOP));
    w.position.copy(cu.p); w.quaternion.copy(cu.q); s.o.u.hdSang.value = 0; man.visible = false;
    s.o.u.hdMo.value = 0; if (s.o.u.kg) s.o.u.kg.value = null;   // lần chụp sau vẽ cả cây này, không được đang giữ chính ảnh ấy
  }
  function dau() { const d = s.pitch > .6 ? 'mieng' : s.pitch < -.6 ? 'goc' : 'than'; if (d !== s.dau) { s.dau = d; p.doi({ dau: d }); } }
  function buoc(dt) {
    if (!s) return;
    if (!p.lay(s.n)) { xong(); return; }
    const e1 = s.huong > 0 ? 1 : 0;
    if (s.e !== e1) { s.e = reduce ? e1 : kep(s.e + s.huong * dt / (s.huong > 0 ? 2.6 : 1.8), 0, 1); p.ve(); }
    // Tới nơi rồi mới đổi sang máy quay riêng (lúc đó hai hình trùng nhau); về thì trả lại ngay trong lúc lùi ra
    const k1 = s.huong > 0 && !p.dangBay() ? 1 : s.huong > 0 ? s.kp : 0;
    if (s.kp !== k1) { s.kp = reduce ? k1 : kep(s.kp + s.huong * dt / .8, 0, 1); p.ve(); }
    if (s.huong < 0 && !s.e && !s.kp) { xong(); return; }
    if (s.bay) {
      const b = s.bay; b.t = Math.min(1, b.t + dt / b.d); const k = em(b.t); s.yaw = b.y0 + (b.y1 - b.y0) * k; s.pitch = b.p0 + (b.p1 - b.p0) * k; s.gan = b.g0 + (1 - b.g0) * k; if (b.t >= 1) s.bay = null; p.ve();
    } else if (s.vYaw && !tay.size) { s.yaw += s.vYaw * dt * 1000; s.vYaw *= Math.exp(-dt / .45); if (Math.abs(s.vYaw) < 2e-5) s.vYaw = 0; p.ve(); }
    datPhong(); dau();
  }
  // Chỗ đứng xem: ngang tầm mắt, trước mặt cây (phía hàng lỗ bấm), cây cao khoảng 4/5 màn hình
  function choDung(n, fov) {
    const x = p.lay(n), tl = canvas.clientWidth / canvas.clientHeight, t = Math.tan(fov * Math.PI / 360), xa = x.cao / 2 * (tl < 1 ? 1.48 : 1.28) / t;
    return { giua: new THREE.Vector3(x.chan.x, x.chan.y - x.nhac + x.cao / 2, x.chan.z), xa, ha: tl < 1 ? .12 * xa * t : 0 };
  }
  // Máy quay của phòng đi vòng quanh cây cùng một góc với tay người xem
  function datPhong() {
    if (p.dangBay() || s.huong < 0) return;
    const d = choDung(s.n, camera.fov);
    camera.quaternion.setFromAxisAngle(Y, s.o.goc - s.yaw).multiply(q2.setFromAxisAngle(X, -kep(s.pitch, -1.5, 1.5)));
    camera.position.set(0, -d.ha, d.xa).applyQuaternion(camera.quaternion).add(d.giua); controls.target.copy(d.giua); controls.target.y -= d.ha; camera.updateMatrixWorld();
  }
  function xong() { if (!s) return; const n = s.n; s = null; tay.clear(); p.ve(); p.doi({ xong: n }); }

  /* Tay: một ngón xoay và lật, hai ngón chụm (hoặc cuộn) để tới gần; chạm đầu trên / đầu dưới của cây để nhìn vào miệng / đáy, chạm lần nữa để trở lại */
  const tay = new Map(); let chum = 0, luc = 0, nha = null;
  const cach = () => { const [a, b] = [...tay.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const song = () => s && s.huong > 0;
  const nghe = {
    pointerdown(e) { if (!song() || e.button || p.dangBay()) return; tay.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { canvas.setPointerCapture(e.pointerId); } catch (_) {} s.vYaw = 0; nha = { x: e.clientX, y: e.clientY, keo: tay.size > 1 }; if (tay.size === 2) chum = cach() / s.gan; canvas.style.cursor = 'grabbing'; },
    pointermove(e) {
      const t = song() && tay.get(e.pointerId); if (!t) return; const dx = e.clientX - t.x, dy = e.clientY - t.y;
      if (!nha.keo && Math.hypot(e.clientX - nha.x, e.clientY - nha.y) < 6) return; if (!nha.keo) { nha.keo = true; p.doi({ cham: true }); }
      t.x = e.clientX; t.y = e.clientY; s.bay = null;
      if (tay.size === 2) { s.gan = kep(cach() / (chum || 1), 1, 3.5); p.ve(); return; }
      const a = 1 / Math.max(300, Math.min(canvas.clientWidth, canvas.clientHeight)), now = performance.now(); quay(dx * a * 3.2, dy * a * 2.4);
      s.vYaw = reduce ? 0 : kep(s.vYaw * .5 + dx * a * 3.2 / Math.max(8, now - luc) * Math.cos(s.pitch) * .5, -.004, .004); luc = now;
    },
    pointerup(e) { if (!tay.delete(e.pointerId) || !song()) return; canvas.style.cursor = 'grab'; if (performance.now() - luc > 80) s.vYaw = 0; if (tay.size) return;
      if (nha && !nha.keo && e.type === 'pointerup') { cham(e); return; }
      // Buông tay gần cuối chặng thì cây tự lật nốt, để nhìn thẳng vào lòng ống
      const a = Math.abs(s.pitch), h = han(s.pitch < 0 ? 1 : 0);
      if (a > .95 && a < h) bay(s.yaw, Math.sign(s.pitch) * h, .7); else if (a && a < .3) { const vy = s.vYaw; bay(s.yaw + vy * 450, 0, .7); } },
    wheel(e) { if (!song()) return; e.preventDefault(); if (p.dangBay()) return; s.bay = null; s.gan = kep(s.gan * Math.exp(-kep(e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY, -160, 160) * .0015), 1, 3.5); p.ve(); }
  };
  nghe.pointercancel = nghe.pointerup;
  for (const k in nghe) canvas.addEventListener(k, nghe[k], { passive: false });
  function cham(e) {
    if (Math.abs(s.pitch) > .3) { xem('than'); return; }
    const r = canvas.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height;
    if (Math.abs(x) * r.width < Math.max(70, r.width * .08)) { if (y < .4) xem('mieng'); else if (y > .6) xem('goc'); }
  }
  function quay(dx, dy) { if (!song() || p.dangBay()) return; s.bay = null; s.yaw += dx; s.pitch = kep(s.pitch + dy, -han(1), han(0)); p.ve(); }
  function xem(d) { if (!song() || p.dangBay()) return; p.doi({ cham: true }); bay(tron(s.yaw), d === 'mieng' ? han(0) : d === 'goc' ? -han(1) : 0, 1.8); }
  return {
    ve, buoc, quay, xem,
    get n() { return s ? s.n : null; }, get dangXem() { return !!song(); },
    truoc(o) { moNet(o, p.ve); },   // mở sẵn ảnh hai đầu khi vừa chọn cây, để lúc đi tới không khựng
    vao(n, o) {   // trả về tư thế để máy quay của phòng đi tới
      if (s && s.n !== n) xong();
      moNet(o, p.ve);
      s = { n, o, e: s ? s.e : 0, kp: s ? s.kp : 0, huong: 1, yaw: 0, pitch: 0, gan: 1, vYaw: 0, bay: null, dau: 'than' };
      canvas.style.cursor = 'grab'; p.doi({ vao: n });
      const d = choDung(n, 35), t = d.giua.clone(); t.y -= d.ha;
      return { target: t, cam: t.clone().add(new THREE.Vector3(Math.sin(o.goc), 0, Math.cos(o.goc)).multiplyScalar(d.xa)) };
    },
    ra() { if (!song()) return false; s.huong = -1; s.bay = null; s.vYaw = 0; tay.clear(); canvas.style.cursor = 'grab'; p.ve(); p.doi({ ra: s.n }); return true; },
    boNgay() { if (s) xong(); },
    tt: () => s && { n: s.n, e: s.e, kp: s.kp, yaw: s.yaw, pitch: s.pitch, gan: s.gan, dau: s.dau, hinh: s.hinh, bay: !!s.bay || s.huong < 0 || s.e < 1 || s.kp < 1, suot: s.o.suot, net: s.o.u.hdNet.value.toArray() }
  };
}
