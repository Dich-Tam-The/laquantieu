/* La Quán Tiêu · Lòng ống của mô hình do tools/xoay360 dựng: ảnh chụp thật ở gần, ống hở ở xa, sáng nhờ ánh sáng của không gian.
   Dùng chung cho khung xem ở trang hồ sơ (tieu3d.js) và Phòng 3D (gallery3d.js). */
import * as THREE from './vendor/three/three.module.min.js';

export const SANG = 2.4;   // mức nâng sáng mo-hinh.py đã áp vào vân (--sang); ảnh nét của hai mặt cắt thì giữ màu ảnh chụp
const kep = (v, a, b) => Math.min(b, Math.max(a, v));
// mo-hinh.py đã xoay mô hình theo chỗ đứng của cây trong Phòng 3D (ba vòng đầu, 50 cây mỗi vòng)
export const gocDung = so => (so >= 1 && so <= 150 ? ((so - 1) % 50) * 7.2 : 0) * Math.PI / 180;

/* Ánh sáng của không gian: một ảnh khối (cube) chụp quanh chỗ cây đứng. Phòng 3D chụp chính căn phòng (chupPhong); hồ sơ chụp một gian nhỏ
   cùng màu (gianNho). Lòng ống không có nguồn sáng riêng: đầu bên kia hở, nhìn qua thấy không gian; thành trong sáng lên nhờ ánh sáng lọt vào
   từ hai đầu và các lỗ bấm. */
const HUONG_V = 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
// Trần: ánh trời của phòng và quầng của đèn chính. Trong phòng hai đèn này không có hình nên phải vẽ ra thì mới "nhìn thấy" được
const tran = u => new THREE.Mesh(new THREE.SphereGeometry(40, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: u, vertexShader: HUONG_V,
  fragmentShader: `uniform vec3 troi, dat, chinh, huong; varying vec3 vD;
void main(){ vec3 d = normalize(vD); gl_FragColor = vec4(mix(dat, troi, smoothstep(-.1, 1., d.y)) * .32 + chinh * 1.6 * exp(14. * (dot(d, huong) - 1.)), 1.); }` }));
export function khongGian() {
  const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const may = new THREE.CubeCamera(.05, 90, rt);
  const chup = (r, scene) => { const c = r.autoClear; r.autoClear = true; may.update(r, scene); r.autoClear = c; };
  return {
    map: rt.texture,
    /* den: { sky, key } là đèn thật của phòng; an: những thứ không được lọt vào ảnh (cây đang xem) */
    chupPhong(r, scene, den, cho, an) {
      const t = tran({ troi: { value: den.sky.color.clone().multiplyScalar(den.sky.intensity) }, dat: { value: den.sky.groundColor }, chinh: { value: den.key.color.clone().multiplyScalar(den.key.intensity) }, huong: { value: den.key.position.clone().normalize() } });
      const cu = an.map(x => x.visible); an.forEach(x => { x.visible = false; }); t.position.copy(cho); t.renderOrder = -20; scene.add(t); may.position.copy(cho);
      chup(r, scene); scene.remove(t); t.geometry.dispose(); t.material.dispose(); an.forEach((x, i) => { x.visible = cu[i]; });
    },
    // Gian nhỏ của trang hồ sơ: người xem nhìn ngang về phía bức tường được hắt sáng từ chân, như tường Phòng 3D
    gianNho(r) {
      const g = new THREE.Scene(), t = new THREE.Mesh(new THREE.SphereGeometry(40, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: HUONG_V, fragmentShader: `varying vec3 vD;
void main(){ vec3 d = normalize(vD); float cao = d.y + .035;
  vec3 tuong = vec3(.62, .36, .13) * exp(-max(cao, 0.) * 9.) + vec3(.2, .16, .11) * smoothstep(-.1, 1., d.y), san = vec3(.5, .29, .1) * exp(max(-d.y, 0.) * -3.) * .55 + vec3(.02, .016, .012);
  gl_FragColor = vec4(mix(san, tuong, smoothstep(-.012, .012, cao)) + vec3(.95, .85, .68) * .9 * exp(10. * (dot(d, normalize(vec3(.12, .9, .3))) - 1.)), 1.); }` }));
      g.add(t); chup(r, g); t.geometry.dispose(); t.material.dispose();
    },
    dispose() { rt.dispose(); }
  };
}

const LO = 24, KHUC = 32;   // số lỗ bấm nhiều nhất; số khúc của lòng ống
/* Lòng ống vẽ ngay trên mặt cắt: mỗi điểm trong vòng lòng ống bắn một tia đi dọc ống cong, xem tia lọt sang đầu kia hay chạm thành ở đâu.
   Đoạn thành gần mắt lấy nguyên từ ảnh chụp mặt cắt (ánh sáng thật lúc chụp); phần này chỉ thêm chỗ ảnh không thấy được: đoạn sâu và đầu kia.
   Mắt lấy nét ở mặt cắt nên đầu kia, lỗ bấm và mép ống ở xa đều nhoè. */
export const LONG_GLSL = `uniform samplerCube kg; uniform mat3 kgXoay; uniform vec4 truc[${KHUC}]; uniform vec3 m0, m1, den0, den1; uniform float dai, soLo; uniform vec3 lo[${LO}];
vec3 sangKg(vec3 d, float mo, vec3 quen){   // mắt quen dần với chỗ tối: độ sáng nén lại, sắc giữ gần nguyên
  vec3 c = textureLod(kg, kgXoay * d, mo).rgb; float y = dot(textureLod(kg, kgXoay * quen, 5.).rgb, vec3(.2126, .7152, .0722)) + 1e-4; c *= .36 * pow(y / .12, .25) / y;
  c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, .72) * vec3(1.05, 1., .88); float m = max(c.r, max(c.g, c.b)); return c * (m > .35 ? (.35 + .4 * (1. - exp(-(m - .35) / .4))) / m : 1.); }
float nhanKg(float D){ float x = D * .5; return max(0., (x * x + .5) / sqrt(x * x + 1.) - x); }   // phần trời của miệng ống mà một điểm trên thành nhìn thấy, cách miệng D lần bán kính
vec3 longTia(vec3 vao, vec3 d, vec2 lech, float dau, vec3 S, vec3 gan, vec3 xa, vec2 tren){   // một tia đi vào ống; lech: độ lệch ở đầu kia, so với bán kính
  float ho = 9., hit = -1., sT = 1., s0 = 1., zT = 0.; vec2 q = vec2(0.), qe = q;
  for (int i = 0; i < ${KHUC}; i++) {
    vec4 t = dau < .5 ? truc[i] : truc[${KHUC - 1} - i]; float f = float(i) / ${KHUC - 1}., z = f * dai; vec2 p = vao.xz + d.xz * ((t.y - vao.y) / d.y) + lech * t.w * f - t.xz; float s = 1. - length(p) / t.w;
    if (i == 0) { s0 = max(s, 0.); continue; }
    if (hit < 0. && s < 0.) { hit = mix(zT, z, clamp(sT / (sT - s + 1e-5), 0., 1.)); q = p; }
    ho = min(ho, s); sT = s; zT = z; qe = p; }
  vec3 kgian = sangKg(normalize(vec3(d.x * 14., d.y, d.z * 14.)), 3., vec3(0., sign(d.y), 0.)) * .08, c = vec3(0.); float mep = smoothstep(-.07, .07, ho);   // đầu kia chỉ là khoảng nền mờ, không tự sáng (theo ảnh chụp suốt ống)
  float liem = max(0., dot(normalize(qe + 1e-5), -tren)); kgian += mix(xa * 1.5, vec3(1.), .6) * S * 1.7 * pow(liem, 1.6) * (1. - smoothstep(.04, .2, sT));   // mép đầu kia bắt đèn thành vành lưỡi liềm mảnh
  if (hit > 0.) {
    float D = dai - hit, zM = dau < .5 ? hit : dai - hit, g = atan(q.x, q.y), doc = max(.02, s0) / max(hit, 1.), mu = doc / sqrt(1. + doc * doc); vec3 tre = mix(gan, xa, smoothstep(.15, .85, hit / dai));
    float duoi = smoothstep(-.35, .95, dot(normalize(q + 1e-5), -tren));   // ánh sáng từ trên xuống nên phía dưới của lòng ống bắt sáng
    c = tre * S * (.05 + .3 * duoi) * nhanKg(D);
    // Bóng của đầu kia trên thành ống: thành không nhẵn như gương nên mờ; đoạn sát mắt đã có trong ảnh chụp
    c += S * mix(vec3(1.), tre * 1.8, .6) * pow((.03 + .97 * pow(1. - min(mu, .99), 5.)) * .13, 1. + D * doc * .9) * smoothstep(1., 7., hit) * smoothstep(1., 9., D) * (.08 + .5 * duoi);
    vec3 p = vec3(sin(g), zM, cos(g)), L = sangKg(vec3(p.x, 0., p.z), 5., vec3(p.x, 0., p.z)); float nh = .15 + hit * .04;
    for (int i = 0; i < ${LO}; i++) { if (float(i) >= soLo) break;   // lỗ bấm: vành lỗ hắt sáng, rọi nhạt sang thành đối diện
      vec3 l = lo[i], h = vec3(sin(l.y), l.x * dai, cos(l.y)), v = h - p; float r = l.z, d2 = dot(v, v) + nh * nh, kc = sqrt(d2);
      d2 += .6; c += tre * L * r * r * .1 * pow(max(0., dot(-vec3(p.x, 0., p.z), vec3(h.x, 0., h.z))), 3.) * max(0., dot(-vec3(p.x, 0., p.z), v) / kc) * max(0., dot(vec3(h.x, 0., h.z), v) / kc) / d2;
      c += (tre * .6 + .03) * L * .035 * (1. - smoothstep(r - r * .5, r + nh, length(v))) * r / (r + nh); }
  }
  return mix(c, kgian, mep);
}
vec3 longSau(vec3 vao, vec3 mat, vec3 anh, float dau, vec3 len){   // dau: 0 nhìn từ miệng, 1 nhìn từ đáy; anh: màu ảnh chụp ở điểm này; len: phía trên của khung nhìn
  vec3 d = normalize(vao - mat), den = dau < .5 ? den0 : den1, gan = dau < .5 ? m0 : m1, xa = dau < .5 ? m1 : m0, truoc = vec3(0., sign(d.y), 0.), S = sangKg(truoc, 5., truoc);
  // Ảnh chụp: bỏ lớp mờ xám đều, chỗ ngả xanh vì mất nét thì trả về màu tre
  vec3 a = max(anh - den, 0.); float la = dot(a, vec3(.2126, .7152, .0722)); a = mix(a, gan / dot(gan, vec3(.2126, .7152, .0722)) * la, smoothstep(-.05, .25, (a.b - a.r) / (la + .002)));
  // Ống kính lấy nét ở mặt cắt: nhiều tia qua cùng một điểm, càng xuống sâu càng toả ra
  vec3 c = vec3(0.); vec2 tren = normalize(len.xz + 1e-5); float x = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
  for (int i = 0; i < 8; i++) { float k = float(i), g = k * 2.39996 + x; c += longTia(vao, d, vec2(cos(g), sin(g)) * sqrt((k + .5) / 8.) * .09, dau, S, gan, xa, tren); }
  return a + c / 8.;
}`;

/* Trục và bán kính lòng ống, uốn theo thân, nối hai viền lòng ống (extras.haiDau.long); mặt nạ lòng ống; hướng ngắm. P: đỉnh của lưới mo-hinh.py; huong: góc mô hình đã xoay. */
export function longOng(P, long, huong) {
  const N = P.count, V = 49, HANG = (N - 392) / V, S = 48, K = 60, TAU = 2 * Math.PI, dinh = i => [P.getX(i), P.getY(i), P.getZ(i)];
  const tb = i0 => { const c = [0, 0, 0]; for (let i = 0; i < 48; i++) dinh(i0 + i).forEach((v, k) => { c[k] += v / 48; }); return c; };
  const dau = [['mieng', N - 343, 1], ['goc', N - 147, -1]].map(([t, i0, up]) => {
    const L = long[t], c = tb(i0), R = Array.from({ length: 48 }, (_, i) => { const p = dinh(i0 + i); return [Math.atan2(p[0] - c[0], p[2] - c[2]), Math.hypot(p[0] - c[0], p[2] - c[2])]; });
    const bk = g => { let a = 0, b = 0; for (const [h, r] of R) { const d = Math.abs(((g - h) % TAU + TAU + Math.PI) % TAU - Math.PI), w = 1 / (d + .02) ** 2; a += r * w; b += w; } return a / b; };
    const doi = (u, v) => { const x = (.5 - u) * 2 * up, z = (.5 - v) * 2, g = Math.atan2(x, z) + huong, r = Math.hypot(x, z) * bk(g); return [Math.sin(g) * r, Math.cos(g) * r]; };   // điểm trên ảnh → điểm trên mặt cắt, so với tâm c
    const o = doi(...L.tam), ds = L.r.map((r, i) => { const a = i / L.r.length * TAU, p = doi(L.tam[0] + r * Math.cos(a), L.tam[1] + r * Math.sin(a)); return [Math.atan2(p[0] - o[0], p[1] - o[1]), Math.hypot(p[0] - o[0], p[1] - o[1])]; });
    const r = Array.from({ length: S }, (_, i) => { const g = i / S * TAU; let a = 0, b = 0; for (const [h, q] of ds) { const d = Math.abs(((g - h) % TAU + TAU + Math.PI) % TAU - Math.PI), w = 1 / (d + .01) ** 3; a += q * w; b += w; } return a / b; });
    let ax = 0, az = 0, q2 = 0; for (let i = 0; i < 48; i++) { const p = dinh(i0 + i), x = p[0] - c[0], z = p[2] - c[2]; ax += x * (p[1] - c[1]); az += z * (p[1] - c[1]); q2 += (x * x + z * z) / 2; }
    return { ngh: [ax / q2, az / q2], o, r, y: c[1], c, tb: r.reduce((a, b) => a + b) / S };
  });
  const than = Array.from({ length: HANG }, (_, i) => tb(i * V)), [A, B] = dau, truc = [];
  for (let k = 0; k <= K; k++) {
    const t = k / K, y = A.y + (B.y - A.y) * t; let j = than.findIndex(c => c[1] <= y); if (j < 0) j = HANG - 1; if (!j) j = 1;
    const a = than[j - 1], b = than[j], f = kep((a[1] - y) / (a[1] - b[1] || 1), 0, 1), x0 = a[0] + (b[0] - a[0]) * f + A.o[0] * (1 - t) + B.o[0] * t, z0 = a[2] + (b[2] - a[2]) * f + A.o[1] * (1 - t) + B.o[1] * t;
    truc.push([x0, y, z0, (A.tb * (1 - t) + B.tb * t) * 1.02]);
  }
  const M = 256, d = new Uint8Array(M * M * 4), lt = (L, u, v) => { const x = u - L.tam[0], y = v - L.tam[1], n = L.r.length, a = (Math.atan2(y, x) / TAU + 1) % 1 * n, i = Math.floor(a) % n, f = a - Math.floor(a); return kep(((L.r[i] * (1 - f) + L.r[(i + 1) % n] * f) - Math.hypot(x, y)) * 60 + .5, 0, 1) * 255; };
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const i = (y * M + x) * 4, u = (x + .5) / M, v = (y + .5) / M; d[i] = lt(long.mieng, u, v); d[i + 1] = lt(long.goc, u, v); d[i + 3] = 255; }
  const lo = new THREE.DataTexture(d, M, M); lo.magFilter = lo.minFilter = THREE.LinearFilter; lo.needsUpdate = true;
  // Ngắm từ giữa mặt cắt này sang đầu kia: chọn hướng ít vướng thành ống nhất, như người ta nghiêng ống tìm ánh sáng
  const ngam = (E, F) => { let tot = [-9]; const rr = F[3] * .9;
    for (let a = -8; a <= 8; a++) for (let b = -8; b <= 8; b++) { if (a * a + b * b > 64) continue; const X = F[0] + a / 8 * rr, Z = F[2] + b / 8 * rr; let h = 9;
      for (const c of truc) { const f = (c[1] - E[1]) / (F[1] - E[1]); h = Math.min(h, c[3] - Math.hypot(E[0] + (X - E[0]) * f - c[0], E[2] + (Z - E[2]) * f - c[2])); }
      h = Math.min(h, F[3] * .5) - (a * a + b * b) * 1e-6; if (h > tot[0]) tot = [h, X, Z]; }
    return new THREE.Vector3(E[0] - tot[1], E[1] - F[1], E[2] - tot[2]).normalize(); };
  const T = Array.from({ length: KHUC }, (_, i) => { const x = i / (KHUC - 1) * K, j = Math.min(K - 1, Math.floor(x)), f = x - j; return new THREE.Vector4(...truc[j].map((v, n) => v * (1 - f) + truc[j + 1][n] * f)); });
  return { truc: T, huong, lo, dai: (A.y - B.y) / ((A.tb + B.tb) / 2), ngam: [ngam(A.c, truc[K - 4]), ngam(B.c, truc[4])] };
}

/* Biến cho LONG_GLSL. L: kết quả của longOng; lo: các lỗ bấm [chỗ 0–1 từ miệng xuống, độ, bán kính so với chiều dài];
   kg: ảnh khối của không gian. kgXoay đổi hướng trong mô hình ra hướng trong không gian. */
export function bienLong(long, L, lo = [], kg = null) {
  const v3 = a => new THREE.Vector3(...(a || [0, 0, 0]));
  return {
    kg: { value: kg }, kgXoay: { value: new THREE.Matrix3() }, truc: { value: L.truc }, dai: { value: L.dai }, soLo: { value: Math.min(LO, lo.length) },
    m0: { value: v3(long.mieng.mau) }, m1: { value: v3(long.goc.mau) }, den0: { value: v3(long.mieng.den) }, den1: { value: v3(long.goc.den) },
    lo: { value: Array.from({ length: LO }, (_, i) => lo[i] ? new THREE.Vector3(lo[i][0], lo[i][1] * Math.PI / 180 + L.huong, lo[i][2] * L.dai) : new THREE.Vector3()) }
  };
}
/* Ảnh nét của một mặt cắt, nằm trong tệp mô hình */
export async function anhDau(parser, i) {
  const t = new THREE.Texture(await createImageBitmap(new Blob([await parser.getDependency('bufferView', i)], { type: 'image/webp' })));
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; t.needsUpdate = true; return t;
}
