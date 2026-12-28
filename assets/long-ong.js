/* La Quán Tiêu · Lòng ống của mô hình do tools/xoay360 dựng: ống rỗng, vòng sáng ở đầu bên kia, mặt nạ khoét hai mặt cắt.
   Dùng chung cho khung xem ở trang hồ sơ (tieu3d.js) và Phòng 3D (gallery3d.js). */
import * as THREE from './vendor/three/three.module.min.js';

export const SANG = 2.4;   // mức nâng sáng mo-hinh.py đã áp vào vân (--sang); ảnh nét của hai mặt cắt thì giữ màu ảnh chụp
const kep = (v, a, b) => Math.min(b, Math.max(a, v));
// mo-hinh.py đã xoay mô hình theo chỗ đứng của cây trong Phòng 3D (ba vòng đầu, 50 cây mỗi vòng)
export const gocDung = so => (so >= 1 && so <= 150 ? ((so - 1) % 50) * 7.2 : 0) * Math.PI / 180;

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
export function longOng(P, long, huong) {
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

/* mo: thành trong của ống; ms: vòng sáng */
export function vatLieu(long) {
  const mau = t => new THREE.Vector3(...long[t].mau);
  return {
    mo: new THREE.ShaderMaterial({ vertexShader: LONG_V, fragmentShader: LONG_F, side: THREE.DoubleSide, uniforms: { m0: { value: mau('mieng') }, m1: { value: mau('goc') }, nguoc: { value: 0 } } }),
    ms: new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: SANG_F, side: THREE.DoubleSide })
  };
}
/* Ảnh nét của một mặt cắt, nằm trong tệp mô hình */
export async function anhDau(parser, i) {
  const t = new THREE.Texture(await createImageBitmap(new Blob([await parser.getDependency('bufferView', i)], { type: 'image/webp' })));
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; t.needsUpdate = true; return t;
}
