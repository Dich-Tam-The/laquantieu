"""36 góc xoay đã tách nền, bỏ đế (xoay.py) -> mô hình 3D .glb cho Phòng 3D.

  python3 -I tools/xoay360/mo-hinh.py SO_HIEU [--ra assets/360] [--mat 0.45] [--sang 2.4]

Mỗi góc chụp góp một dải dọc ở giữa thân; các dải ghép thành vân trải phẳng quanh thân. Bán kính và độ cong
của thân đo theo từng hàng từ viền của cả 36 góc. Kết quả: assets/360/<số>/mo-hinh.glb, trục y hướng lên.
"""
import argparse, io, json, os, struct
import numpy as np
from PIL import Image

ap = argparse.ArgumentParser(); ap.add_argument('so', type=int); ap.add_argument('--ra', default='assets/360')
ap.add_argument('--sang', type=float, default=2.4, help='nâng sáng vân (phòng rất tối)')
ap.add_argument('--mat', type=float, default=0, help='chỗ của hàng lỗ bấm trên vân trải (0–1, xem ảnh VAN=...): mặt này quay ra phía người xem')
ap.add_argument('--huong', type=float, help='hướng nhìn ra của chỗ đứng, độ; bỏ trống thì tính theo số hiệu (1–150)'); 
MT = 'ẢNH,cx,cy,R,ix,iy,r,độ: tâm và bán kính vòng ngoài, tâm và bán kính lòng ống (điểm ảnh), hướng trên ảnh (0 = phải, 90 = trên) nằm thẳng hàng lỗ bấm'
ap.add_argument('--mieng', help='ảnh chụp thẳng miệng ống. ' + MT); ap.add_argument('--goc', help='ảnh chụp thẳng gốc tiêu, như --mieng; độ = ? thì tự dò theo viền')
a = ap.parse_args()
d = os.path.join(a.ra, f'{a.so:03d}')
N, TW, TH, SEG, ROW = 36, 1024, 2048, 48, 160
Z = np.stack([np.asarray(Image.open(f'{d}/{i:02d}.webp').convert('RGBA')) for i in range(1, N + 1)]).astype(np.float32)
A = Z[..., 3] > 128; H, W = A.shape[1:]; TAU = 2 * np.pi

# 1. Viền từng hàng: tâm thân và bán kính
L = np.where(A.any(2), A.argmax(2), -1).astype(float); R = np.where(A.any(2), W - 1 - A[:, :, ::-1].argmax(2), -1).astype(float)
C, G = (L + R) / 2, (R - L + 1) / 2
mid = W // 2; col = A[:, :, mid - 3:mid + 4].all(2)
y0 = int(max(np.where(c)[0][0] for c in col)) + 2; y1 = int(min(np.where(c)[0][-1] for c in col)) - 2
rad = np.median(G, 0)
def muot(v, k): return np.convolve(np.pad(v, k, 'edge'), np.ones(2 * k + 1) / (2 * k + 1), 'valid')
# đáy bị bo tròn khi bỏ đế: kéo dài bán kính từ đoạn ngay phía trên
wide = y0 + int(np.argmax(rad[y0:y1 + 1])); g = np.arange(y0, y1 + 1)
rad[wide:] = rad[wide]; rad = muot(rad, 1)

# 2. Góc thật giữa hai hình kề nhau: khớp vân của phần chồng lên nhau
ang = np.arange(-40, 41) * TAU / 360
def trai(k, th, ys):   # màu tại góc th (so với chính diện) của hình k
    x = C[k][ys][:, None] + rad[ys][:, None] * np.sin(th)[None]
    x = np.clip(x, 0, W - 1.001); i = x.astype(int); f = (x - i)[..., None]; q = Z[k][ys]; n = np.arange(len(ys))[:, None]
    return q[n, i] * (1 - f) + q[n, i + 1] * f
ys = np.arange(y0 + 5, y1 - 5, 2); P = [trai(k, ang, ys)[..., :3].mean(2) for k in range(N)]
P = [p - np.apply_along_axis(muot, 1, p, 8) for p in P]
step = []
for k in range(N):
    p, q = P[k], P[(k + 1) % N]; s = []
    for o in range(2, 22):
        u, v = p[:, o:], q[:, :p.shape[1] - o]; m = slice(5, -5); u, v = u[:, m], v[:, m]
        s.append((u * v).sum() / np.sqrt((u * u).sum() * (v * v).sum() + 1e-6))
    j = int(np.argmax(s)); e = 0
    if 0 < j < len(s) - 1: e = (s[j - 1] - s[j + 1]) / (2 * (s[j - 1] - 2 * s[j] + s[j + 1]) - 1e-9)
    step.append(2 + j + np.clip(e, -.5, .5))
step = np.array(step); print('bước góc đo từ vân', step.round(1).tolist(), 'tổng', step.sum().round(1))
if not 300 < step.sum() < 420: print('không khớp được vân, dùng bước đều 10°'); step = np.full(N, 10.)
phi = np.r_[0, np.cumsum(step)[:-1]] * TAU / step.sum()

# 3. Đường tâm cong trong không gian
M = np.c_[np.cos(phi), -np.sin(phi), np.ones(N)]
bx, bz = np.linalg.lstsq(M, C[:, y0:y1 + 1] , rcond=None)[0][:2]
cut = wide - y0; bx[cut:] = bx[max(cut - 1, 0)]; bz[cut:] = bz[max(cut - 1, 0)]
bx, bz = muot(bx, 6), muot(bz, 6); print('thân cong tối đa', np.hypot(bx - bx.mean(), bz - bz.mean()).max().round(1), 'điểm ảnh, bán kính', rad[y0].round(1), '→', rad[y1].round(1))

# 4. Vân trải phẳng: mỗi điểm lấy từ các hình nhìn thẳng vào nó, trộn mềm
beta = (np.arange(TW) + .5) / TW * TAU; yt = np.linspace(y0, y1, TH).round().astype(int)
acc = np.zeros((TH, TW, 3), np.float32); wt = np.zeros((TH, TW, 1), np.float32)
for k in range(N):
    th = (beta - phi[k] + np.pi) % TAU - np.pi; c = np.where(np.abs(th) < np.radians(11))[0]
    q = trai(k, th[c], yt); w = (np.cos(th[c] / np.radians(11) * np.pi / 2) ** 2)[None, :, None] * (q[..., 3:] / 255) ** 4 + 1e-6
    acc[:, c] += q[..., :3] * w; wt[:, c] += w
lin = (np.clip(acc / wt, 0, 255) / 255) ** 2.2; lin = lin * a.sang / (1 + lin * (a.sang - 1))
T = (lin ** (1 / 2.2) * 255).round().astype('uint8'); tex = Image.fromarray(T); b = io.BytesIO(); tex.save(b, 'JPEG', quality=88); tex.save(os.environ.get('VAN', '/dev/null'), 'PNG')

# 5. Lưới: thân, vành miệng, lòng ống
sc = 1 / (y1 - y0); yr = np.linspace(y0, y1, ROW).round().astype(int); th = np.linspace(0, TAU, SEG + 1)
# Phòng 3D đặt mô hình không xoay; cây số n đứng ở góc (n-1)%50 * 7,2° và người xem đứng phía ngoài vòng
huong = a.huong if a.huong is not None else ((a.so - 1) % 50) * 7.2 if 1 <= a.so <= 150 else 0
rot = np.radians(huong) - a.mat * TAU; bx, bz = bx * np.cos(rot) + bz * np.sin(rot), bz * np.cos(rot) - bx * np.sin(rot)
cx, cz, r = (bx[yr - y0] - bx.mean()) * sc, (bz[yr - y0] - bz.mean()) * sc, rad[yr] * sc; Y = (y1 - yr) * sc
sn, cs = np.sin(th + rot), np.cos(th + rot)
pos = np.stack([cx[:, None] + r[:, None] * sn, np.repeat(Y[:, None], SEG + 1, 1), cz[:, None] + r[:, None] * cs], 2)
dr = -np.gradient(r, Y); nor = np.stack([np.tile(sn, (ROW, 1)), np.repeat(dr[:, None], SEG + 1, 1), np.tile(cs, (ROW, 1))], 2)
nor /= np.linalg.norm(nor, axis=2, keepdims=True)
uv = np.stack(np.meshgrid(th / TAU, (yr - y0) / (y1 - y0)), 2)
def luoi(n, m, dao=False):
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m - 1), indexing='ij'); p = (i * m + j).ravel(); q = p + m
    f = np.stack([p, q, p + 1, p + 1, q, q + 1], 1); return (f[:, ::-1] if dao else f).ravel()
def vanh(i, ri, ro, y, up, y2=None):   # vành phẳng từ bán kính ri tới ro
    p = np.concatenate([np.stack([cx[i] + q * sn, np.full(SEG + 1, yy), cz[i] + q * cs], 1) for q, yy in ((ri, y if y2 is None else y2), (ro, y))])
    return p, np.tile([0, up, 0], (len(p), 1)), luoi(2, SEG + 1, dao=up < 0)
prims = [(pos.reshape(-1, 3), nor.reshape(-1, 3), luoi(ROW, SEG + 1), 0, uv.reshape(-1, 2))]
# Hai mặt cắt: ảnh thật nếu có, nằm cạnh nhau trong một ảnh vân 1024x512
MC = np.zeros((512, 1024, 3), np.uint8); co = False
for i, y, up, arg in ((0, Y[0], 1, a.mieng), (ROW - 1, Y[-1], -1, a.goc)):
    tl, u, m = .6 if up > 0 else .34, None, 1
    if arg:
        f, *v, goc = arg.split(','); X0, Y0, Ro, X1, Y1, Ri = map(float, v); tl = Ri / Ro; Ro *= .965; h = Ro * 1.06; co = True; m = 3
        anh = Image.open(f).convert('RGB'); o = 0 if up > 0 else 512
        q = (np.asarray(anh.crop([round(z) for z in (X0 - h, Y0 - h, X0 + h, Y0 + h)]).resize((512, 512), Image.LANCZOS)) / 255.) ** 2.2
        MC[:, o:o + 512] = ((q * a.sang / (1 + q * (a.sang - 1))) ** (1 / 2.2) * 255).round()
        # nhìn từ trên: góc t trên thân -> (sin t, cos t) trên ảnh; nhìn từ dưới thì lật dọc
        if goc == '?':
            sang = np.asarray(anh.convert('L')).astype(float); t = np.arange(360) * TAU / 360
            pv = np.mean([sang[(Y0 + up * Ro * k * np.cos(t)).astype(int), (X0 + Ro * k * np.sin(t)).astype(int)] for k in np.linspace(.9, 1, 8)], 0)
            tv = T[int(TH * .975):].mean((0, 2)); tv = np.interp(np.arange(360) / 360 * TW, np.arange(TW), tv)
            ch = lambda z: (lambda w: w / w.std())(np.convolve(np.r_[z, z, z], np.ones(5) / 5, 'same')[360:720] - z.mean())
            sc_ = np.array([(ch(tv) * np.roll(ch(pv), k)).mean() for k in range(360)]); k = int(sc_.argmax()); xa = np.abs((np.arange(360) - k + 180) % 360 - 180) > 15
            print('dò hướng gốc: lệch', k, 'độ, tương quan', sc_[k].round(2), ', ứng viên kế', sc_[xa].max().round(2)); t0 = -k * TAU / 360
        else:
            g0 = np.radians(float(goc)); t0 = np.arctan2(np.cos(g0), -np.sin(g0) * up) - a.mat * TAU
        s_, c_ = np.sin(th + t0), np.cos(th + t0) * up
        px = np.concatenate([np.stack([cx_ + R_ * s_, cy_ + R_ * c_], 1) for cx_, cy_, R_ in ((X1, Y1, Ri * 1.02), (X0, Y0, Ro))])
        u = (px - [X0 - h, Y0 - h]) / (2 * h); u[:, 0] = (u[:, 0] * 512 + o) / 1024
    prims += [(*vanh(i, r[i] * tl, r[i], y, up), m, u), (*vanh(i, 1e-5, r[i] * tl, y, up, y - up * .06), 2, None)]

rim = (np.median(T[4:20], (0, 1)) / 255) ** 2.2
buf, views, acs, pr = b'', [], [], []
def them(raw, target=None):
    global buf
    buf += b'\0' * (-len(buf) % 4); v = dict(buffer=0, byteOffset=len(buf), byteLength=len(raw)); buf += raw
    if target: v['target'] = target
    views.append(v); return len(views) - 1
def ac(x, t, kind, target):
    x = np.ascontiguousarray(x, t); e = dict(bufferView=them(x.tobytes(), target), componentType={'<f4': 5126, '<u2': 5123}[t], count=len(x), type=kind)
    if kind == 'VEC3': e.update(min=x.min(0).tolist(), max=x.max(0).tolist())
    acs.append(e); return len(acs) - 1
for p, n, ix, m, u in prims:
    at = dict(POSITION=ac(p, '<f4', 'VEC3', 34962), NORMAL=ac(n, '<f4', 'VEC3', 34962))
    if u is not None: at['TEXCOORD_0'] = ac(u, '<f4', 'VEC2', 34962)
    pr.append(dict(attributes=at, indices=ac(ix, '<u2', 'SCALAR', 34963), material=m))
img = [them(b.getvalue())]
if co: b = io.BytesIO(); Image.fromarray(MC).save(b, 'JPEG', quality=88); img.append(them(b.getvalue()))
mat = lambda **k: dict(pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=.62, **k))
js = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0)], meshes=[dict(primitives=pr)],
          materials=[mat(baseColorTexture=dict(index=0)), mat(baseColorFactor=[*map(float, rim), 1]), mat(baseColorFactor=[.012, .008, .005, 1])] + [mat(baseColorTexture=dict(index=1))] * co,
          textures=[dict(source=i, sampler=0) for i in range(len(img))], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=33071)],
          images=[dict(bufferView=i, mimeType='image/jpeg') for i in img], accessors=acs, bufferViews=views, buffers=[dict(byteLength=len(buf))])
buf += b'\0' * (-len(buf) % 4); js['buffers'][0]['byteLength'] = len(buf); j = json.dumps(js, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
with open(f'{d}/mo-hinh.glb', 'wb') as f:
    f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(buf)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(buf), b'BIN\0') + buf)
print('xong', f'{d}/mo-hinh.glb', (28 + len(j) + len(buf)) // 1024, 'KB')
