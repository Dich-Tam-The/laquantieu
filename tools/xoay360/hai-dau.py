"""Ảnh chụp thẳng miệng và đáy tiêu -> hai mặt cắt thật, nét, trong mo-hinh.glb (chạy sau mo-hinh.py).

  python3 tools/xoay360/hai-dau.py SO_HIEU [--mieng ẢNH,cx,cy,rx,ry,độ] [--goc ẢNH,cx,cy,rx,ry,độ] [--ra assets/360] [--xem tệp.png]

cx,cy,rx,ry: bầu dục phỏng chừng quanh viền ngoài (điểm ảnh); script tự dò viền thật ở gần đó.
độ: hướng trên ảnh (0 = phải, 90 = trên) nằm thẳng hàng lỗ bấm; ở miệng là phía có khuyết thổi.
Bóng đèn trong lòng ống và vệt loá trên mặt tre tự khử; còn sót thì thêm --dom, --can.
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

LUM = np.array([.2126, .7152, .0722])
def mo(v, k):   # làm mờ một lớp số thực: ba lượt trung bình trượt, gần như Gauss
    r = max(1, round((np.sqrt(4 * k * k + 1) - 1) / 2)); v = np.asarray(v, np.float64)
    for _ in range(3):
        for ax in (0, 1):
            w = np.moveaxis(v, ax, 0); c = np.cumsum(np.concatenate([np.repeat(w[:1], r + 1, 0), w, np.repeat(w[-1:], r, 0)]), 0); v = np.moveaxis((c[2 * r + 1:] - c[:-2 * r - 1]) / (2 * r + 1), 0, ax)
    return v
def co_gian(v, n): return np.asarray(Image.fromarray(v.astype(np.float32)).resize((n, n), Image.BILINEAR))
def lap(a, m):
    """Lấp chỗ m bằng màu xung quanh, từ gần tới xa."""
    ra = a.copy(); con = m.copy(); g = (~m).astype(np.float32)
    for k in (3, 6, 12, 24, 48, 96):
        w = mo(g, k); q = np.stack([mo(a[..., c] * g, k) for c in range(3)], 2) / np.maximum(w, 1e-6)[..., None]; du = con & (w > (.15 if k < 96 else 1e-6)); ra[du] = q[du]; con &= ~du
    w = np.clip(mo(m.astype(np.float32), 2) * 1.6, 0, 1)[..., None]; return a * (1 - w) + ra * w

def khu_bong(im, can=False, dom=(), deu=0, sang=1):
    """Bỏ bóng đèn trên mặt cắt đã nắn tròn: đốm sáng lơ lửng trong lòng ống, vệt loá trắng xanh trên mặt tre.
    deu (0..1): san chỗ sáng chỗ tối quanh vành cho đều; đừng dùng khi miệng có mặt vát sáng thật. sang: nhân độ sáng cả mặt cắt.
    can: san đều vệt sáng rộng (chỉ khi mặt cắt không có mặt vát sáng thật). dom: các đốm chỉ tay, (x, y, r) theo phần của cạnh ảnh."""
    a = (np.asarray(im) / 255.) ** 2.2; n = 256; y, x = np.mgrid[0:n, 0:n]; p = np.hypot(x - n / 2 + .5, y - n / 2 + .5) / (n / 2)
    # 1. Lòng ống: ánh sáng thật chỉ tắt dần từ miệng vào. Chỗ nào phải băng qua khoảng tối mới tới được thì là bóng đèn: hạ xuống bằng khoảng tối đó
    Y = co_gian(mo(a @ LUM, 2), n); vanh = np.median(Y[(p > .72) & (p < .92)]); s = np.where(p > .85, Y, 0)
    while True:
        t = np.asarray(Image.fromarray(s.astype(np.float32)).filter(ImageFilter.MaxFilter(3))); t = np.maximum(s, np.minimum(np.where(t < vanh * .3, t * .86, t), Y))   # càng vào sâu càng tối, nên đốm dính sát thành ống cũng tắt
        if np.abs(t - s).max() < 1e-6: break
        s = t
    toi = s < vanh * .3; long_ = np.zeros((n, n), bool); long_[p < .12] = toi[p < .12]
    while True:   # phần tối liền với giữa ảnh
        t = (np.asarray(Image.fromarray((long_ * 255).astype('uint8')).filter(ImageFilter.MaxFilter(3))) > 0) & toi
        if (t == long_).all(): break
        long_ = t
    k = np.where(long_, np.minimum(1, (s + 1e-5) / (Y + 1e-5)), 1); a = a * np.clip(co_gian(mo(k, 1.2), TO), 0, 1)[..., None]
    sau = long_ & (Y < vanh * .12) & (p < .7); sau = np.asarray(Image.fromarray((sau * 255).astype('uint8')).filter(ImageFilter.MinFilter(9))) > 0
    w = co_gian(mo(sau, 2.5), TO); w = np.clip(w * 2 - 1, 0, 1)[..., None]; g = co_gian(sau.astype(np.float32), TO); a = a * (1 - w) + np.stack([mo(a[..., c] * g, 14) for c in range(3)], 2) / np.maximum(mo(g, 14), 1e-3)[..., None] * w   # hình đốm còn hằn mờ thì nhoà nốt, chỉ ở phần sâu
    L = co_gian(long_.astype(np.float32), TO) > .3; yy, xx = np.mgrid[0:TO, 0:TO] / TO; m = np.zeros((TO, TO), bool)
    tx, ty = x[long_].mean(), y[long_].mean(); g = np.arctan2(y - ty, x - tx); d = np.hypot(x - tx, y - ty); t = np.arange(72) / 72 * TAU   # lòng ống kể cả đốm sáng nằm lọt trong đó: đường cong trơn quanh phần tối
    r = np.array([np.percentile(np.r_[0, d[long_ & (np.abs((g - z + np.pi) % TAU - np.pi) < .06)]], 97) for z in t]); C = lambda z: np.stack([np.ones_like(z), np.cos(z), np.sin(z), np.cos(2 * z), np.sin(2 * z)], -1); u = np.ones(72, bool)
    for _ in range(6): c = np.linalg.lstsq(C(t[u]), r[u], rcond=None)[0]; u = (r > C(t) @ c - 3) & (r < C(t) @ c + 12)
    kin = np.clip(co_gian(np.clip((C(g) @ c - d) / 4, 0, 1), TO), 0, 1)
    for u, v, q in dom:   # trong lòng ống thì tắt đi, trên mặt tre thì lấp bằng màu quanh đó
        d = np.hypot(xx - u, yy - v)
        if L[d < q].mean() > .25: a = a * (1 - .93 * np.clip((q - d) / (q * .35), 0, 1) * kin)[..., None]
        else: m |= d < q
    if m.any(): a = lap(a, m)
    # 2. Mặt tre: loá đèn vừa sáng hơn vừa nhạt màu hơn mặt tre cùng vòng
    P = np.hypot(xx - .5, yy - .5) * 2; Y = a @ LUM; Ym = mo(Y, 2); am = (mo(a[..., 0], 2) - mo(a[..., 2], 2)) / (mo(a[..., 0], 2) + .004); m = np.zeros((TO, TO), bool); nen = np.ones((TO, TO))
    for r0 in np.arange(.2, 1.02, .04):
        v = (P >= r0) & (P < r0 + .04); d = v & ~L & (P < 1)
        if d.sum() < 500: continue
        yr, ar = np.median(Ym[d]), np.median(am[d]); m |= v & ~L & (Ym > yr * 1.15 + .004) & (am < ar * .72); nen[v] = yr
    m = np.asarray(Image.fromarray((m * 255).astype('uint8')).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(13))) > 0
    m &= ~L; gan = np.clip(mo(m, 8) * 6, 0, 1)[..., None]; a = a * (1 - gan) + lap(a, m | (P > .975)) * gan   # không lấy màu nền ngoài viền để vá
    if can:
        w = (~L & (P < 1)).astype(np.float32); t = mo((a @ LUM) * w, 28) / np.maximum(mo(w, 28), 1e-3) / np.maximum(mo(nen, 14), 1e-4); a = np.where(L[..., None], a, a * ((1.12 / np.maximum(t, 1.12)) ** .85)[..., None])
    if deu:   # so từng phía với độ sáng chung của vành; chỉ chỉnh phần sáng tối thay đổi chậm nên vân tre giữ nguyên
        w = (~L & (P < .97)).astype(np.float32); Y = a @ LUM; tb = np.median(Y[w > 0]); w *= Y > tb * .12; w *= Y < tb * 5   # khuyết thổi tối hẳn không tính
        t = np.exp(mo(np.log(Y + 1e-4) * w, 70) / np.maximum(mo(w, 70), 1e-3)); g = np.clip((np.exp((np.log(t) * w).sum() / w.sum()) / t) ** deu, .45, 2.2)
        v = np.clip(mo(~L, 8) * 2 - 1, 0, 1); a = a * (1 + (g - 1) * v)[..., None]
    if sang != 1: a = a * sang / (1 + a * max(0, sang - 1))
    return Image.fromarray((np.clip(a, 0, 1) ** (1 / 2.2) * 255).round().astype('uint8'))

def vien_den(im):
    """Mép miệng trên vân thân: chỗ lấy nhầm nền đen thì kéo màu tre ngay dưới lên."""
    a = np.asarray(im).copy(); t = a[:70].max(2) < 14; den = np.logical_and.accumulate(np.asarray(Image.fromarray((t * 255).astype('uint8')).filter(ImageFilter.MaxFilter(7))) > 0, 0).sum(0)
    for x in np.where((den > 0) & (den < 60))[0]: a[:den[x] + 3, x] = a[den[x] + 3, x]
    print('mép miệng lấp', int((den > 0).sum()), 'cột'); return Image.fromarray(a)

def am_lai(a, ref=None):
    """Bỏ ánh xanh tím hắt lên thân tre vàng (a tuyến tính): giữ độ sáng, đưa sắc về màu ấm của chính cây đó."""
    R_ = a[..., 0] + 1e-5; g, b, Y = a[..., 1] / R_, a[..., 2] / R_, a @ LUM
    if ref is None: v = Y > .01; ref = np.percentile(g[v], 55), np.percentile(b[v], 40)
    x = np.clip((b - ref[1]) / .05, 0, 1); x = np.maximum(x, np.clip(mo(x, 2) * 1.5, 0, 1)); o = np.stack([R_, R_ * np.clip(g, ref[0] * .85, ref[0]), R_ * np.minimum(b, ref[1])], 2)
    Yo = np.where(b > ref[1] + .08, np.minimum(Y, mo(Y, 10)), Y); o = o * (Yo / (o @ LUM + 1e-6))[..., None]; x = (x * np.clip((Y - .004) / .008, 0, 1))[..., None]   # chữ mực để yên
    return a * (1 - x) + o * x, ref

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

def cham(im):
    """Ảnh chụp có đủ tốt không (đo trên mặt cắt chưa sửa): trả về lý do cần chụp lại, hoặc rỗng. Ngưỡng đặt theo 23 cây đã xem bằng mắt."""
    Y = (np.asarray(im) / 255.) ** 2.2 @ LUM; y, x = np.mgrid[0:TO, 0:TO]; p = np.hypot(x - TO / 2 + .5, y - TO / 2 + .5) / (TO / 2); w = (p > .74) & (p < .94)
    l = np.log(Y + .003); sang, net = np.median(Y[w]), np.percentile(np.abs(mo(l, 2) - mo(l, 8))[w], 75)
    if sang < .0065 and net < .12: return 'quá tối'
    return 'mờ hoặc tối, ít thấy vân tre' if net < .06 else ''

def den_long(im, v):
    """Mức đen của ảnh trong lòng ống (tuyến tính): ảnh mất nét phủ một lớp mờ xám xanh, khung xem trừ đi."""
    a = (np.asarray(im.resize((256, 256), Image.LANCZOS)) / 255.) ** 2.2; y, x = np.mgrid[0:256, 0:256] + .5; x, y = x / 256 - v['tam'][0], y / 256 - v['tam'][1]
    r = np.r_[v['r'], v['r'][0]]; w = np.hypot(x, y) < .85 * np.interp(np.arctan2(y, x) % TAU, np.linspace(0, TAU, len(r)), r); z = a[w]; Y = z @ LUM
    return [round(float(q), 5) for q in np.median(z[Y <= np.percentile(Y, 12)], 0)]

def vien_long(im, n=48):
    """Viền phần lòng ống đã tối hẳn trên mặt cắt: tâm, n bán kính (0 = phải, đi theo chiều v tăng), theo phần của cạnh ảnh; kèm màu thành ống sát viền (tuyến tính)."""
    a = (np.asarray(im.resize((256, 256), Image.LANCZOS)) / 255.) ** 2.2; Y = mo(a @ LUM, 1.2); y, x = np.mgrid[0:256, 0:256] + .5; p = np.hypot(x - 128, y - 128) / 128
    vanh = np.median(Y[(p > .72) & (p < .92)]); t = np.arange(n) / n * TAU; C = np.stack([np.ones(n)] + [f(k * t) for k in range(1, 4) for f in (np.cos, np.sin)], 1); tot = None
    for ng in (.1, .16, .25, .4):   # ảnh tối thì lòng ống không hẳn tối hơn mặt tre nhiều: nới ngưỡng tới khi viền ra tròn trịa
        toi = (Y < max(vanh * ng, .0012)) & (p < .8); v = (p < .15) & toi
        while True:
            w = (np.asarray(Image.fromarray((v * 255).astype('uint8')).filter(ImageFilter.MaxFilter(3))) > 0) & toi
            if (w == v).all(): break
            v = w
        if v.sum() < 800: continue
        cx, cy = x[v].mean(), y[v].mean(); g, d = np.arctan2(y - cy, x - cx), np.hypot(x - cx, y - cy)
        r = np.array([np.percentile(np.r_[0, d[v & (np.abs((g - z + np.pi) % TAU - np.pi) < .08)]], 96) for z in t]); dac = v.sum() / (np.pi * np.median(r) ** 2)
        r = np.minimum(r, np.median(r) * 1.25); r = C @ np.linalg.lstsq(C, r, rcond=None)[0] - 1.5; meo = (r.max() - r.min()) / r.mean() + abs(1 - min(dac, 1)) * 2   # khuyết thổi tối liền với lòng ống: không khoét lan vào đó
        if tot is None or meo < tot[0] * .75: tot = (meo, cx, cy, r)
        if meo < .6: break
    if tot is None: return None
    _, cx, cy, r = tot; g, d = np.arctan2(y - cy, x - cx), np.hypot(x - cx, y - cy)
    q = d / np.interp(g % TAU, np.r_[t, TAU], np.r_[r, r[0]]); w = (q > 1.02) & (q < 1.3); w &= Y >= np.percentile(Y[w], 60)
    return dict(tam=[round(cx / 256, 4), round(cy / 256, 4)], r=[round(float(z) / 256, 4) for z in r], mau=[round(float(z), 4) for z in np.median(a[w], 0)])

def ghi_long(f, tay={}):
    """Thêm viền lòng ống vào mô hình đã có hai mặt cắt nét, để khung xem nhìn được suốt ống. Không đụng tới ảnh vân."""
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; js = json.loads(b[20:20 + n]); B = b[28 + n:]; ex = js.get('extras', {}).get('haiDau', {}); ra = {}
    for t in ('mieng', 'goc'):
        if t in ex: v = js['bufferViews'][ex[t]]; k = vien_long(Image.open(io.BytesIO(B[v['byteOffset']:][:v['byteLength']])).convert('RGB')); ra.update({t: k} if k else {})
        if t in tay and t in ra: u, w, r = tay[t]; ra[t].update(tam=[u, w], r=[r] * len(ra[t]['r']))   # ảnh quá tối: chỉ tay vòng lòng ống
    ex.pop('long', None)
    if len(ra) < 2: print('chưa đủ hai đầu để nhìn suốt', f); return
    for t in ra: v = js['bufferViews'][ex[t]]; ra[t]['den'] = den_long(Image.open(io.BytesIO(B[v['byteOffset']:][:v['byteLength']])).convert('RGB'), ra[t])
    ex['long'] = ra; j = json.dumps(js, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(f, 'wb') as o: o.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(B)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(B), b'BIN\0') + B)
    print('nhìn suốt', f, {t: (v['tam'], round(float(np.mean(v['r'])), 3), v['mau']) for t, v in ra.items()})

def ghi(f, so, mat, sang=2.4, huong=None, am=False):
    """mat: {'mieng': ảnh nắn, 'goc': ảnh nắn}; đầu nào không có thì giữ như cũ."""
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; js = json.loads(b[20:20 + n]); B = b[28 + n:]
    raw = lambda i: B[js['bufferViews'][i].get('byteOffset', 0):][:js['bufferViews'][i]['byteLength']]
    pr = js['meshes'][0]['primitives'][0]; at = pr['attributes']; vv = lambda i: js['accessors'][i]['bufferView']
    P = np.frombuffer(raw(vv(at['POSITION'])), '<f4').reshape(-1, 3).copy(); UV = np.frombuffer(raw(vv(at['TEXCOORD_0'])), '<f4').reshape(-1, 2).copy()
    than = ROW * VONG; assert len(P) == than + 8 * VONG, 'không phải mô hình do mo-hinh.py tạo ra'
    cu = Image.open(io.BytesIO(raw(js['images'][0]['bufferView']))); W, H = cu.size; co = H > THAN + O; Hm = THAN + NHO + O
    tam = Image.new('RGB', (W, Hm)); tam.paste(cu.crop((0, 0, W, THAN + NHO * co)), (0, 0)); tam.paste(cu.crop((0, H - O, W, H)), (0, Hm - O))
    tren = vien_den(tam.crop((0, 0, W, THAN)))
    if am: tren = Image.fromarray((np.clip(am_lai((np.asarray(tren) / 255.) ** 2.2)[0], 0, 1) ** (1 / 2.2) * 255).round().astype('uint8'))
    tam.paste(tren, (0, 0))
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

def mo_glb(f): b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; return json.loads(b[20:20 + n]), b[28 + n:]

def giu(cu, f, so):
    """Dựng lại thân mà không chụp lại hai đầu: chép mặt miệng, mặt đáy và lòng ống (đã căn tay) từ mô hình cũ sang mô hình mới."""
    js, B = mo_glb(cu); ex = js.get('extras', {}).get('haiDau', {}); lay_ = lambda i: B[js['bufferViews'][i].get('byteOffset', 0):][:js['bufferViews'][i]['byteLength']]; ten = [t for t in ('mieng', 'goc') if t in ex]
    if not ten: print('mô hình cũ không có mặt cắt nét', cu); return
    ghi(f, so, {t: Image.open(io.BytesIO(lay_(ex[t]))).convert('RGB') for t in ten})
    van = Image.open(io.BytesIO(lay_(js['images'][0]['bufferView']))).convert('RGB'); j2, B2 = mo_glb(f); v = j2['images'][0]['bufferView']; e2 = j2['extras']['haiDau']; bv = j2['bufferViews']
    manh = [B2[w['byteOffset']:][:w['byteLength']] for w in bv]; moi = Image.open(io.BytesIO(manh[v])); bang = moi.quantization; moi = moi.convert('RGB')
    for t in ten: manh[e2[t]] = lay_(ex[t]); i = ('mieng', 'goc').index(t) * NHO; moi.paste(van.crop((i, THAN, i + NHO, THAN + NHO)), (i, THAN))   # đúng từng điểm ảnh của bản cũ, không nén lại
    o = io.BytesIO(); moi.save(o, 'JPEG', qtables=bang, subsampling=0); manh[v] = o.getvalue(); e2.pop('long', None)
    if 'long' in ex: e2['long'] = ex['long']
    buf = b''
    for w, d in zip(bv, manh): w['byteOffset'], w['byteLength'] = len(buf), len(d); buf += d + b'\0' * (-len(d) % 4)
    j2['buffers'][0]['byteLength'] = len(buf); j = json.dumps(j2, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(f, 'wb') as o: o.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(buf)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(buf), b'BIN\0') + buf)
    print('giữ hai đầu cũ', f, ten, 'lòng ống' if 'long' in ex else 'chưa có lòng ống')

if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); ap.add_argument('so', type=int); ap.add_argument('--ra', default='assets/360')
    ap.add_argument('--mieng', default=''); ap.add_argument('--goc', default=''); ap.add_argument('--xem', default='', help='ghi ảnh viền đã dò và mặt cắt đã nắn để xem lại'); ap.add_argument('--sang', type=float, default=2.4)
    ap.add_argument('--can', default='', help='mieng, goc hoặc mieng,goc: san đều vệt sáng rộng trên mặt cắt'); ap.add_argument('--dom', action='append', default=[], help='mieng:x,y,r: chỉ tay một đốm loá, theo phần của cạnh ảnh đã nắn')
    ap.add_argument('--deu', action='append', default=[], help='mieng:0.8: san đều sáng tối quanh vành, 0..1'); ap.add_argument('--do-sang', action='append', default=[], help='mieng:0.7: nhân độ sáng mặt cắt')
    ap.add_argument('--vong', action='append', default=[], help='đi với --long, goc:x,y,r: chỉ tay vòng lòng ống khi ảnh quá tối, theo phần của cạnh ảnh')
    ap.add_argument('--long', action='store_true', help='chỉ thêm viền lòng ống (nhìn suốt) vào mô hình đã có')
    ap.add_argument('--giu', default='', help='tệp mo-hinh.glb cũ: chỉ dựng lại thân thì chép nguyên hai mặt cắt đã căn tay từ đó sang')
    ap.add_argument('--am', action='store_true', help='thân bị ánh xanh tím hắt vào: đưa về màu ấm'); a = ap.parse_args()
    if a.giu: giu(a.giu, f'{a.ra}/{a.so:03d}/mo-hinh.glb', a.so); raise SystemExit
    if a.long: ghi_long(f'{a.ra}/{a.so:03d}/mo-hinh.glb', {v.split(':')[0]: tuple(map(float, v.split(':')[1].split(','))) for v in a.vong}); raise SystemExit
    dom = {t: [tuple(map(float, d.split(':')[1].split(','))) for d in a.dom if d.startswith(t)] for t in ('mieng', 'goc')}
    so = lambda ds, t, m: next((float(d.split(':')[1]) for d in ds if d.startswith(t)), m)
    nan_ = {t: nan(v) for t, v in (('mieng', a.mieng), ('goc', a.goc)) if v}
    for t, z in nan_.items():
        if cham(z[0]): print('CHỤP LẠI', {'mieng': 'miệng', 'goc': 'đáy'}[t], cham(z[0]))   # tu-dong.py đưa câu này vào bảng tính
    kq = {t: (lambda z: (khu_bong(z[0], t in a.can, dom[t], so(a.deu, t, 0), so(a.do_sang, t, 1)), z[1]))(z) for t, z in nan_.items()}
    if a.xem and kq:
        W = Image.new('RGB', (800, 400 * len(kq)))
        for i, (ra, vien) in enumerate(kq.values()): W.paste(vien.resize((400, 400)), (0, 400 * i)); W.paste(ra.resize((400, 400)), (400, 400 * i))
        W.save(a.xem)
    if kq: ghi(f'{a.ra}/{a.so:03d}/mo-hinh.glb', a.so, {t: v[0] for t, v in kq.items()}, a.sang, am=a.am)
    if kq: ghi_long(f'{a.ra}/{a.so:03d}/mo-hinh.glb')   # cây dựng sau này cũng nhìn được suốt ống
