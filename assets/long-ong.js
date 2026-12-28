/* La Quán Tiêu · Lòng ống của mô hình do tools/xoay360 dựng: ống rỗng hở hai đầu, sáng nhờ ánh sáng của không gian; mặt nạ khoét hai mặt cắt.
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

const LO = 24;   // số lỗ bấm nhiều nhất
// Mắt quen dần với chỗ tối: độ sáng nén lại, sắc giữ nguyên
const CHUNG = `uniform samplerCube kg; uniform mat3 kgXoay;
vec3 sang(vec3 d, float mo, vec3 quen){ vec3 c = textureLod(kg, kgXoay * d, mo).rgb; float y = dot(textureLod(kg, kgXoay * quen, 5.).rgb, vec3(.2126, .7152, .0722)) + 1e-4; c *= .42 * pow(y / .12, .3) / y; float m = max(c.r, max(c.g, c.b)); return c * (m > .4 ? (.4 + .42 * (1. - exp(-(m - .4) / .42))) / m : 1.); }
vec3 sang(vec3 d, float mo){ return sang(d, mo, d); }`;
const LONG_V = `attribute vec2 cho; varying vec2 vC; varying vec3 vO, vM;
void main(){ vC = cho; vO = position; vM = (inverse(modelViewMatrix) * vec4(0., 0., 0., 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const LONG_F = `${CHUNG}
uniform vec3 m0, m1; uniform float dai, soLo; uniform vec3 lo[${LO}]; varying vec2 vC; varying vec3 vO, vM;
float hs(float x){ return fract(sin(x * 91.17) * 43758.5); }
float tho(float g, float z, float n){ float x = g * n, i = floor(x), f = smoothstep(0., 1., x - i), k = floor(z); vec2 a = vec2(hs(mod(i, n) + k * 7.), hs(mod(i + 1., n) + k * 7.)); return mix(a.x, a.y, f); }
float nhan(float D){ float x = D * .5; return max(0., (x * x + .5) / sqrt(x * x + 1.) - x); }   // phần bầu trời của miệng ống mà một điểm trên thành ống nhìn thấy, cách miệng D lần bán kính
void main(){
  float z = vC.x * dai, D0 = z, D1 = dai - z, g = vC.y * 6.2831853; vec3 tia = normalize(vO - vM);
  float thoa = tho(vC.y, 0., 96.) * .6 + tho(vC.y, 3., 37.) * .4;   // thớ tre chạy dọc
  vec3 tre = mix(m0, m1, smoothstep(.15, .85, vC.x)) * (.86 + .28 * thoa);
  vec3 S0 = sang(vec3(0., 1., 0.), 5.), S1 = sang(vec3(0., -1., 0.), 5.);
  // Ánh sáng khuếch tán: thẳng từ hai đầu, rồi dội qua lại giữa thành ống
  vec3 c = tre * (S0 * nhan(D0) + S1 * nhan(D1)) + tre * tre * (S0 * exp(-D0 * .42) + S1 * exp(-D1 * .42)) * .3;
  // Lỗ bấm: miệng lỗ hắt sáng, và rọi nhạt lên thành đối diện
  vec3 p = vec3(sin(g), z, cos(g)), np = -vec3(p.x, 0., p.z);
  for (int i = 0; i < ${LO}; i++) { if (float(i) >= soLo) break;
    vec3 l = lo[i], h = vec3(sin(l.y), l.x * dai, cos(l.y)), nh = -vec3(h.x, 0., h.z), v = h - p; float d2 = dot(v, v) + .02, d = sqrt(d2);
    vec3 S = sang(-nh, 5.);
    c += tre * S * l.z * l.z * max(0., dot(np, v) / d) * max(0., -dot(nh, v) / d) / d2;
    float net = fwidth(z), e = max(l.z * .35, net); c += (tre * .7 + .05) * S * .5 * (1. - smoothstep(l.z - e, l.z + e, d)) * min(1., l.z * 1.5 / net); }   // xa quá thì lỗ nhỏ hơn điểm ảnh: nhạt đi, không lấm tấm
  // Thành ống nhẵn, nhìn lướt thì soi bóng đầu bên kia: tia dội mấy lần mới ra tới miệng thì mờ đi bấy nhiêu
  float mu = min(.999, abs(dot(np, tia))), doc = mu / sqrt(max(1e-4, 1. - mu * mu)); bool xuong = tia.y < 0.; float D = xuong ? D1 : D0;
  float bong = (.03 + .97 * pow(1. - mu, 5.)) * (.22 + .05 * thoa); c += (xuong ? S1 : S0) * mix(vec3(1.), tre * 1.6, .55) * pow(bong, 1. + D * doc * .5);
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;
const HO_F = `${CHUNG} varying vec3 vO, vM; void main(){
  // Khoảng hở nhỏ, nhìn từ xa chỉ thấy một mẩu của phòng: mở rộng góc nhìn (như ghé mắt sát ống rồi đưa qua lại) để nhận ra không gian ở đầu kia
  vec3 d = normalize(vO - vM); gl_FragColor = vec4(sang(normalize(vec3(d.x * 14., d.y, d.z * 14.)), 1.6, vec3(0., sign(d.y), 0.)), 1.);
  #include <colorspace_fragment>
}`;

/* Ống rỗng nối hai viền lòng ống (extras.haiDau.long), uốn theo thân. P: đỉnh của lưới mo-hinh.py; huong: góc mô hình đã xoay. */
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
  const than = Array.from({ length: HANG }, (_, i) => tb(i * V)), [A, B] = dau, truc = [], pos = [], cho = [], idx = [];
  for (let k = 0; k <= K; k++) {
    const t = k / K, y = A.y + (B.y - A.y) * t; let j = than.findIndex(c => c[1] <= y); if (j < 0) j = HANG - 1; if (!j) j = 1;
    const a = than[j - 1], b = than[j], f = kep((a[1] - y) / (a[1] - b[1] || 1), 0, 1), x0 = a[0] + (b[0] - a[0]) * f + A.o[0] * (1 - t) + B.o[0] * t, z0 = a[2] + (b[2] - a[2]) * f + A.o[1] * (1 - t) + B.o[1] * t;
    const w = Math.max(0, 1 - Math.min(t, 1 - t) / .06), q = t < .5 ? A : B, tr = (A.tb * (1 - t) + B.tb * t) * (1 - w);   // sát hai đầu theo viền thật, bên trong tròn đều
    truc.push([x0, y, z0, A.tb * (1 - t) + B.tb * t]);
    for (let i = 0; i <= S; i++) { const g = i % S / S * TAU, r = tr + q.r[i % S] * w; const loe = 1.03 + .07 * w, X = Math.sin(g) * r * loe, Z = Math.cos(g) * r * loe; pos.push(x0 + X, y + w * (q.ngh[0] * (q.o[0] + X) + q.ngh[1] * (q.o[1] + Z)), z0 + Z);   // mặt cắt nghiêng thì đầu lòng ống nghiêng theo
      cho.push(t, i / S); }
    if (k) for (let i = 0; i < S; i++) { const p = (k - 1) * (S + 1) + i, q = p + S + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('cho', new THREE.Float32BufferAttribute(cho, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const ho = k => {   // khoảng hở ở đầu bên kia: nhìn qua đó thấy không gian
    const g = new THREE.BufferGeometry(), i0 = k * (S + 1), p = [0, 0, 0], ix = [];
    for (let i = 0; i < S; i++) { const q = pos.slice((i0 + i) * 3, (i0 + i) * 3 + 3); q.forEach((v, n) => { p[n] += v / S; }); p.push(...q); ix.push(0, i + 1, (i + 1) % S + 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g;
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
  return { geo, huong, ho: [ho(0), ho(K)], lo, dai: (A.y - B.y) / ((A.tb + B.tb) / 2), ngam: [ngam(A.c, truc[K - 4]), ngam(B.c, truc[4])] };
}

/* mo: thành trong của ống; ms: khoảng hở đầu bên kia. L: kết quả của longOng; lo: các lỗ bấm [chỗ 0–1 từ miệng xuống, độ, bán kính so với chiều dài];
   kg: ảnh khối của không gian. kgXoay đổi hướng trong mô hình ra hướng trong không gian. */
export function vatLieu(long, L, lo = [], kg = null) {
  const mau = t => new THREE.Vector3(...long[t].mau), chung = { kg: { value: kg }, kgXoay: { value: new THREE.Matrix3() } };
  return {
    chung,
    mo: new THREE.ShaderMaterial({ vertexShader: LONG_V, fragmentShader: LONG_F, side: THREE.DoubleSide, uniforms: { ...chung, m0: { value: mau('mieng') }, m1: { value: mau('goc') }, dai: { value: L.dai }, soLo: { value: Math.min(LO, lo.length) },
      lo: { value: Array.from({ length: LO }, (_, i) => lo[i] ? new THREE.Vector3(lo[i][0], lo[i][1] * Math.PI / 180 + L.huong, lo[i][2] * L.dai) : new THREE.Vector3()) } } }),
    ms: new THREE.ShaderMaterial({ vertexShader: 'varying vec3 vO, vM; void main(){ vO = position; vM = (inverse(modelViewMatrix) * vec4(0., 0., 0., 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: HO_F, side: THREE.DoubleSide, uniforms: chung })
  };
}
/* Ảnh nét của một mặt cắt, nằm trong tệp mô hình */
export async function anhDau(parser, i) {
  const t = new THREE.Texture(await createImageBitmap(new Blob([await parser.getDependency('bufferView', i)], { type: 'image/webp' })));
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; t.needsUpdate = true; return t;
}
