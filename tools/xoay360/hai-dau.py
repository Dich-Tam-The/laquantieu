"""Ảnh chụp thẳng miệng và đáy tiêu -> hai mặt cắt thật, nét, trong mo-hinh.glb (chạy sau mo-hinh.py).

  python3 tools/xoay360/hai-dau.py SO_HIEU [--mieng ẢNH,cx,cy,rx,ry,độ] [--goc ẢNH,cx,cy,rx,ry,độ] [--ra assets/360] [--xem tệp.png]

cx,cy,rx,ry: bầu dục phỏng chừng quanh viền ngoài (điểm ảnh); script tự dò viền thật ở gần đó.
độ: hướng trên ảnh (0 = phải, 90 = trên) nằm thẳng hàng lỗ bấm; ở miệng là phía có khuyết thổi.
Mặt cắt nắn tròn theo viền rồi ghi vào hai chỗ của mô hình: ảnh vân chung 512 px (Phòng 3D dùng) và bản 1024 px để riêng
trong extras.haiDau: chỉ khung xem ở trang hồ sơ (assets/tieu3d.js) đọc, Phòng 3D không tốn thêm bộ nhớ hình.
"""
import argparse, io, json, os, struct
import numpy as np
from PIL import Image, ImageFilter, ImageOps
try: import pillow_heif; pillow_heif.register_heif_opener()   # ảnh iPhone
except ImportError: pass
TAU, NT = 2 * np.pi, 360
ROW, VONG, O, THAN, NHO, TO = 160, 49, 64, 2048, 512, 1024   # lưới và ảnh vân do mo-hinh.py tạo ra

def lay(A, x, y):   # nội suy hai chiều
    H, W = A.shape[:2]; x, y = np.clip(x, 0, W - 1.001), np.clip(y, 0, H - 1.001); i, j = x.astype(int), y.astype(int); f, g = (x - i)[..., None], (y - j)[..., None]
    return (A[j, i] * (1 - f) + A[j, i + 1] * f) * (1 - g) + (A[j + 1, i] * (1 - f) + A[j + 1, i + 1] * f) * g

def do_vien(A, cx, cy, rx, ry):
    """Bán kính viền ngoài theo góc (0 = phải, ngược chiều kim đồng hồ): đường khép kín qua chỗ đổi màu mạnh nhất, không xa bầu dục cho trước."""
    t = np.arange(NT) / NT * TAU; e = rx * ry / np.hypot(ry * np.cos(t), rx * np.sin(t)); k = np.linspace(.9, 1.1, 41); r = e[:, None] * k
    m = lambda q: lay(A, cx + q * np.cos(t)[:, None], cy - q * np.sin(t)[:, None])
    d = np.abs(m(r * 1.02) - m(r * .98)).sum(2); d = d / (np.percentile(d, 95, axis=1, keepdims=True) + 6) - ((k - 1) / .1) ** 2 * .45   # chỗ tối cũng có tiếng nói ngang chỗ sáng
    D = np.concatenate([d, d, d]); S = D.copy(); B = np.zeros(D.shape, int); n = len(k); buoc = np.arange(-2, 3); phat = .12 * np.abs(buoc)
    for i in range(1, len(D)):   # quy hoạch động, đi ba vòng rồi lấy vòng giữa cho liền mạch
        c = np.stack([np.where((np.arange(n) + b >= 0) & (np.arange(n) + b < n), S[i - 1][np.clip(np.arange(n) + b, 0, n - 1)], -1e9) - p for b, p in zip(buoc, phat)]); j = c.argmax(0)
        S[i] = D[i] + c[j, np.arange(n)]; B[i] = np.arange(n) + buoc[j]
    v = np.zeros(len(D), int); v[-1] = S[-1].argmax()
    for i in range(len(D) - 1, 0, -1): v[i - 1] = np.clip(B[i][v[i]], 0, n - 1)
    q = e * k[v[NT:2 * NT]]; return np.convolve(np.r_[q[-3:], q, q[:3]], np.ones(7) / 7, 'valid')

def nan(arg):
    """Mặt cắt nắn tròn TO x TO, hướng lỗ bấm lên trên; kèm ảnh cắt để xem lại viền."""
    f, *v = arg.rsplit(',', 5); cx, cy, rx, ry, do = map(float, v); im = ImageOps.exif_transpose(Image.open(f)).convert('RGB')
    h = max(rx, ry) * 1.35; x0, y0 = round(cx - h), round(cy - h); im = im.crop((x0, y0, round(cx + h), round(cy + h)))
    k = min(1, 1600 / im.width); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS); cx, cy, rx, ry = (cx - x0) * k, (cy - y0) * k, rx * k, ry * k
    A = np.asarray(im).astype(np.float32); q = do_vien(np.asarray(im.filter(ImageFilter.GaussianBlur(max(1, rx / 120)))).astype(np.float32), cx, cy, rx, ry)
    y, x = np.mgrid[0:TO, 0:TO]; x, y = (x + .5) / TO * 2 - 1, 1 - (y + .5) / TO * 2; p = np.minimum(np.hypot(x, y), 1) * .985; g = np.arctan2(y, x) + np.radians(do - 90)
    w = p ** 3; R = (np.interp(g % TAU, np.arange(NT + 1) / NT * TAU, np.r_[q, q[0]]) * w + q.mean() * (1 - w)) * p   # chỉ gần mép mới nắn theo viền, lòng ống giữ đúng hình thật
    ra = Image.fromarray(lay(A, cx + R * np.cos(g), cy - R * np.sin(g)).round().astype('uint8'))
    t = np.arange(NT) / NT * TAU; xem = im.copy(); z = np.asarray(xem).copy()
    for s in np.linspace(-1, 1, 3): z[np.clip(cy - (q + s) * np.sin(t), 0, im.height - 1).astype(int), np.clip(cx + (q + s) * np.cos(t), 0, im.width - 1).astype(int)] = [0, 255, 255]
    return ra, Image.fromarray(z)

def ghi(f, so, mat, sang=2.4, huong=None):
    """mat: {'mieng': ảnh nắn, 'goc': ảnh nắn}; đầu nào không có thì giữ như cũ."""
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; js = json.loads(b[20:20 + n]); B = b[28 + n:]
    raw = lambda i: B[js['bufferViews'][i].get('byteOffset', 0):][:js['bufferViews'][i]['byteLength']]
    pr = js['meshes'][0]['primitives'][0]; at = pr['attributes']; vv = lambda i: js['accessors'][i]['bufferView']
    P = np.frombuffer(raw(vv(at['POSITION'])), '<f4').reshape(-1, 3).copy(); UV = np.frombuffer(raw(vv(at['TEXCOORD_0'])), '<f4').reshape(-1, 2).copy()
    than = ROW * VONG; assert len(P) == than + 8 * VONG, 'không phải mô hình do mo-hinh.py tạo ra'
    cu = Image.open(io.BytesIO(raw(js['images'][0]['bufferView']))); W, H = cu.size; co = H > THAN + O; Hm = THAN + NHO + O
    tam = Image.new('RGB', (W, Hm)); tam.paste(cu.crop((0, 0, W, THAN + NHO * co)), (0, 0)); tam.paste(cu.crop((0, H - O, W, H)), (0, Hm - O))
    if not co: y = UV[:, 1] * H; UV[:, 1] = np.where(y > THAN, y + NHO, y) / Hm
    huong = np.radians(huong if huong is not None else ((so - 1) % 50) * 7.2 if 1 <= so <= 150 else 0)   # như mo-hinh.py: hàng lỗ bấm quay về hướng này
    ex = js.setdefault('extras', {}).setdefault('haiDau', {}); moi = {}
    for i, (ten, up) in enumerate((('mieng', 1), ('goc', -1))):
        if ten not in mat: continue
        a = than + i * 4 * VONG; v = P[a + VONG:a + 2 * VONG]; c = v[:-1].mean(0)   # vành ngoài của mặt cắt
        P[a:a + VONG] = P[a + 2 * VONG:a + 4 * VONG] = c   # ảnh đã có cả lòng ống: mặt cắt thành một đĩa liền, phễu lòng ống cũ thu về một điểm
        g = np.arctan2(v[:, 0] - c[0], v[:, 2] - c[2]) - huong; u = np.stack([.5 - up * .5 * np.sin(g), .5 - .5 * np.cos(g)], 1)
        dat = lambda u: np.c_[(i * NHO + 1 + u[:, 0] * (NHO - 2)) / W, (THAN + 1 + u[:, 1] * (NHO - 2)) / Hm]
        UV[a + VONG:a + 2 * VONG] = dat(u); UV[a:a + VONG] = UV[a + 2 * VONG:a + 4 * VONG] = dat(np.full((1, 2), .5))
        q = (np.asarray(mat[ten].resize((NHO, NHO), Image.LANCZOS)) / 255.) ** 2.2; q = q * sang / (1 + q * (sang - 1))
        tam.paste(Image.fromarray((q ** (1 / 2.2) * 255).round().astype('uint8')), (i * NHO, THAN)); o = io.BytesIO(); mat[ten].save(o, 'WEBP', quality=86, method=6); moi[ten] = o.getvalue()
    o = io.BytesIO(); tam.save(o, 'JPEG', qtables=cu.quantization, subsampling=0)   # cùng bảng lượng tử nên vân thân không kém đi
    thay = {vv(at['POSITION']): P.astype('<f4').tobytes(), vv(at['TEXCOORD_0']): UV.astype('<f4').tobytes(), js['images'][0]['bufferView']: o.getvalue()}
    manh = [thay.get(i, raw(i)) for i in range(len(js['bufferViews']))]
    for t, d in moi.items():
        if t in ex: manh[ex[t]] = d
        else: ex[t] = len(manh); manh.append(d); js['bufferViews'].append(dict(buffer=0))
    ex['vung'] = [THAN / Hm, (THAN + NHO) / Hm]; pa = js['accessors'][at['POSITION']]; pa['min'], pa['max'] = P.min(0).tolist(), P.max(0).tolist(); buf = b''
    for w, d in zip(js['bufferViews'], manh): w['byteOffset'], w['byteLength'] = len(buf), len(d); buf += d + b'\0' * (-len(d) % 4)
    js['buffers'][0]['byteLength'] = len(buf); j = json.dumps(js, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(f, 'wb') as o: o.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(buf)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(buf), b'BIN\0') + buf)
    print('hai đầu', f, sorted(moi), (28 + len(j) + len(buf)) // 1024, 'KB')

if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); ap.add_argument('so', type=int); ap.add_argument('--ra', default='assets/360')
    ap.add_argument('--mieng', default=''); ap.add_argument('--goc', default=''); ap.add_argument('--xem', default='', help='ghi ảnh viền đã dò và mặt cắt đã nắn để xem lại'); ap.add_argument('--sang', type=float, default=2.4); a = ap.parse_args()
    kq = {t: nan(v) for t, v in (('mieng', a.mieng), ('goc', a.goc)) if v}
    if a.xem and kq:
        W = Image.new('RGB', (800, 400 * len(kq)))
        for i, (ra, vien) in enumerate(kq.values()): W.paste(vien.resize((400, 400)), (0, 400 * i)); W.paste(ra.resize((400, 400)), (400, 400 * i))
        W.save(a.xem)
    if kq: ghi(f'{a.ra}/{a.so:03d}/mo-hinh.glb', a.so, {t: v[0] for t, v in kq.items()}, a.sang)
