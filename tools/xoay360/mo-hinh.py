"""36 góc xoay đã tách nền, bỏ đế (xoay.py) -> mô hình 3D .glb cho Phòng 3D.

  python3 -I tools/xoay360/mo-hinh.py SO_HIEU [--ra assets/360] [--mat 0.45] [--sang 2.4]

Mỗi góc chụp góp một dải dọc ở giữa thân; các dải ghép thành vân trải phẳng quanh thân. Bán kính và độ cong
của thân đo theo từng hàng từ viền của cả 36 góc. Kết quả: assets/360/<số>/mo-hinh.glb, trục y hướng lên.
"""
import argparse, io, json, os, struct
import numpy as np
from PIL import Image, ImageFilter, ImageOps
try: import pillow_heif; pillow_heif.register_heif_opener()   # ảnh iPhone
except ImportError: pass

ap = argparse.ArgumentParser(); ap.add_argument('so', type=int); ap.add_argument('--ra', default='assets/360')
ap.add_argument('--sang', type=float, default=2.4, help='nâng sáng vân (phòng rất tối)')
ap.add_argument('--mat', type=float, default=0, help='chỗ của hàng lỗ bấm trên vân trải (0–1, xem ảnh VAN=...): mặt này quay ra phía người xem')
ap.add_argument('--huong', type=float, help='hướng nhìn ra của chỗ đứng, độ; bỏ trống thì tính theo số hiệu (1–150)'); 
ap.add_argument('--chi-van', action='store_true', help='chỉ thay vân thân trong mo-hinh.glb có sẵn, giữ nguyên hình khối và hai mặt cắt')
MT = 'ẢNH,cx,cy,R,ix,iy,r,độ: tâm và bán kính vòng ngoài, tâm và bán kính lòng ống (điểm ảnh), hướng trên ảnh (0 = phải, 90 = trên) nằm thẳng hàng lỗ bấm'
ap.add_argument('--mieng', help='ảnh chụp thẳng miệng ống. ' + MT); ap.add_argument('--goc', help='ảnh chụp thẳng gốc tiêu, như --mieng; độ = ? thì tự dò theo viền')
ap.add_argument('--van', default='', help='tệp .npz do sach-bong.py --van ghi ra'); a = ap.parse_args()
d = os.path.join(a.ra, f'{a.so:03d}')
N, TW, TH, SEG, ROW = 36, 1024, 2048, 48, 160
LO_BAM = []   # lỗ bấm: [chỗ 0–1 từ miệng xuống, độ quanh thân, bán kính so với chiều dài]; khung xem dùng để cho ánh sáng lọt vào lòng ống
def ghi_glb(f, manh, anh):
    """manh: [(vị trí, pháp tuyến, chỉ số, uv hoặc None, số ảnh hoặc màu tuyến tính)]; anh: các ảnh vân.
    Mọi mảnh dùng chung một ảnh vân nên phòng 3D chỉ tốn một lượt vẽ cho mỗi cây."""
    mau_ = [m for *_, m in manh if not isinstance(m, int)]; W_ = max(x.width for x in anh); O = 64
    tam = Image.new('RGB', (W_, sum(x.height for x in anh) + O)); y = 0; cho = []
    for x in anh: tam.paste(x, (0, y)); cho.append((y, x.width, x.height)); y += x.height
    for i, c in enumerate(mau_): tam.paste(tuple(round(min(1, v) ** (1 / 2.2) * 255) for v in c[:3]), (i * O, y, i * O + O, y + O))
    P, NO, UV, IX, n, i = [], [], [], [], 0, 0
    for p, no, ix, u, m in manh:
        if isinstance(m, int):
            y0_, w_, h_ = cho[m]; u = np.clip(np.asarray(u, float), 0, 1); u = np.c_[(.5 + u[:, 0] * (w_ - 1)) / W_, (y0_ + 1 + u[:, 1] * (h_ - 2)) / tam.height]
        else: u = np.tile([(i * O + O / 2) / W_, (y + O / 2) / tam.height], (len(p), 1)); i += 1
        P.append(p); NO.append(no); UV.append(u); IX.append(np.asarray(ix, int) + n); n += len(p)
    b = io.BytesIO(); tam.save(b, 'JPEG', quality=92, subsampling=0); buf, views, acs = b'', [], []
    for x, t, kind, target in ((np.concatenate(P), '<f4', 'VEC3', 34962), (np.concatenate(NO), '<f4', 'VEC3', 34962), (np.concatenate(UV), '<f4', 'VEC2', 34962), (np.concatenate(IX), '<u2', 'SCALAR', 34963)):
        x = np.ascontiguousarray(x, t); raw = x.tobytes(); buf += b'\0' * (-len(buf) % 4); views.append(dict(buffer=0, byteOffset=len(buf), byteLength=len(raw), target=target)); buf += raw
        e = dict(bufferView=len(views) - 1, componentType={'<f4': 5126, '<u2': 5123}[t], count=len(x), type=kind)
        if not acs: e.update(min=x.min(0).tolist(), max=x.max(0).tolist())
        acs.append(e)
    assert n < 65536; buf += b'\0' * (-len(buf) % 4); views.append(dict(buffer=0, byteOffset=len(buf), byteLength=b.tell())); buf += b.getvalue(); buf += b'\0' * (-len(buf) % 4)
    js = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0)],
              meshes=[dict(primitives=[dict(attributes=dict(POSITION=0, NORMAL=1, TEXCOORD_0=2), indices=3, material=0)])],
              materials=[dict(pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=1, baseColorTexture=dict(index=0)))],
              textures=[dict(source=0, sampler=0)], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)],
              images=[dict(bufferView=4, mimeType='image/jpeg')], accessors=acs, bufferViews=views, buffers=[dict(byteLength=len(buf))])
    if LO_BAM: js['extras'] = dict(haiDau=dict(lo=LO_BAM))
    j = json.dumps(js, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(f, 'wb') as o: o.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(buf)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(buf), b'BIN\0') + buf)
    print('xong', f, (28 + len(j) + len(buf)) // 1024, 'KB')
def doc_glb(f):
    """Đọc lại mô hình do script này tạo ra: (mảnh, ảnh)."""
    g = open(f, 'rb').read(); n = struct.unpack('<I', g[12:16])[0]; js = json.loads(g[20:20 + n]); B = g[28 + n:]
    raw = lambda i: (lambda v: B[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])(js['bufferViews'][i])
    def ac(i): x = js['accessors'][i]; v = np.frombuffer(raw(x['bufferView']), {5126: '<f4', 5123: '<u2'}[x['componentType']]); return v.reshape(-1, {'VEC3': 3, 'VEC2': 2, 'SCALAR': 1}[x['type']]).squeeze()
    anh = [Image.open(io.BytesIO(raw(i['bufferView']))).convert('RGB') for i in js['images']]; manh = []
    for p in js['meshes'][0]['primitives']:
        t, m = p['attributes'], js['materials'][p['material']]['pbrMetallicRoughness']
        manh.append((ac(t['POSITION']), ac(t['NORMAL']), ac(p['indices']), ac(t['TEXCOORD_0']) if 'TEXCOORD_0' in t else None, m['baseColorTexture']['index'] if 'baseColorTexture' in m else m['baseColorFactor']))
    return manh, anh
TAU = 2 * np.pi; y0t = GV = None; kx = kz = chan = 0.   # độ nghiêng lúc chụp, trả lại ở cuối
def muot(v, k): return np.convolve(np.pad(v, k, 'edge'), np.ones(2 * k + 1) / (2 * k + 1), 'valid')
if a.van:   # vân sạch và hình học đo từ ảnh gốc (sach-bong.py --van): không ghép lại lần nữa từ 36 góc, khỏi nhòe chữ
    v_ = np.load(a.van); y0, y1, phi, G = int(v_['y0']), int(v_['y1']), v_['phi'], v_['G']; rad = muot(G, 1)
    M = np.c_[np.cos(phi), -np.sin(phi), np.ones(len(phi))]; bx, bz = (muot(v, 12) for v in np.linalg.lstsq(M, v_['C'][:, y0:y1 + 1], rcond=None)[0][:2])
    if 'K' in v_: kx, kz = np.linalg.lstsq(M, v_['K'], rcond=None)[0][:2]; chan = float(v_['chan'])
    GV = v_['GV'] if 'GV' in v_ else None
    if 'LM' in v_: LO_BAM = [[round(float((y - y0) / (y1 - y0)), 4), round(float(d_ - a.mat * 360) % 360, 1), round(float(r_ / (y1 - y0)), 5)] for y, d_, r_ in sorted(v_['LM'].tolist())]
    y0t = max(0, int(y0 - 2.2 * rad[y0] * min(.5, np.hypot(kx, kz) + .06))) if kx or kz else y0   # vân lấy lên quá hàng y0 một chút: miệng cắt vuông góc với thân nên phía cao nằm trên hàng này
    t_ = v_['T']; n_ = t_.shape[1]; k_ = t_.shape[0] / len(G)
    t_ = np.concatenate([t_[:, -8:], t_, t_[:, :8]], 1)[round(y0t * k_):round((y1 + 1) * k_)]; q_ = TW / n_
    lin = np.asarray(Image.fromarray(t_).resize((round(t_.shape[1] * q_), TH), Image.LANCZOS, box=(0, 0, t_.shape[1], t_.shape[0])))[:, round(8 * q_):round(8 * q_) + TW]; lin = (lin / 255.) ** 2.2
    print('dùng vân sạch', t_.shape, 'thân cong tối đa', np.hypot(bx - bx.mean(), bz - bz.mean()).max().round(1), 'bán kính', rad[y0].round(1), '→', rad[y1].round(1))
else:
    Z = np.stack([np.asarray(Image.open(f'{d}/{i:02d}.webp').convert('RGBA')) for i in range(1, N + 1)]).astype(np.float32)
    A = Z[..., 3] > 128; H, W = A.shape[1:]; TAU = 2 * np.pi

    # 1. Viền từng hàng: tâm thân và bán kính
    L = np.where(A.any(2), A.argmax(2), -1).astype(float); R = np.where(A.any(2), W - 1 - A[:, :, ::-1].argmax(2), -1).astype(float)
    C, G = (L + R) / 2, (R - L + 1) / 2
    mid = W // 2; col = A[:, :, mid - 3:mid + 4].all(2)
    y0 = int(max(np.where(c)[0][0] for c in col)) + 2; y1 = int(min(np.where(c)[0][-1] for c in col)) - 2
    rad = np.median(G, 0)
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

    # 4. Vân trải phẳng, khử vệt đèn. Đèn đứng yên còn cây xoay, nên vệt bóng luôn nằm ở một góc cố định so với máy ảnh,
    # trong khi mỗi góc nhìn đều lần lượt thấy trọn một vòng thân cây. Nhờ vậy, so trung bình và độ tương phản giữa các góc nhìn
    # là tách được phần do đèn (nền sáng cộng thêm, sáng tối) ra khỏi màu thật của tre.
    beta = (np.arange(TW) + .5) / TW * TAU; yt = np.linspace(y0, y1, TH)
    DEG = np.arange(-48, 49, 1.); TA = np.radians(DEG); full = np.arange(H)
    def hop(v, k):   # trung bình trượt theo chiều dọc
        c = np.cumsum(np.concatenate([np.repeat(v[:1], k + 1, 0), v, np.repeat(v[-1:], k, 0)]), 0); return (c[2 * k + 1:] - c[:-2 * k - 1]) / (2 * k + 1)
    # 4a. Máy ảnh nhìn hơi chúc nên các mắt tre nhấp nhô khi cây xoay: đo độ lệch dọc từng góc (ở đúng dải sẽ lấy vân) rồi nắn về một hàng
    moc = np.linspace(y0 + 90, y1 - 90, 9).astype(int); M_ = 28
    def nan_doc(goc0):
        row = np.stack([np.nan_to_num(trai(k, np.radians(goc0 + np.arange(-9, 10, 2.)), full)[..., :3].mean((1, 2))) for k in range(N)])
        hp = np.clip([r - np.convolve(np.pad(r, 20, 'edge'), np.ones(41) / 41, 'valid') for r in row], -25, 25); lech = np.zeros((N, H))
        for _ in range(3):
            ref = np.median([np.interp(full + lech[k], full, hp[k]) for k in range(N)], 0); do_ = np.full((N, len(moc)), np.nan)
            for k in range(N):
                for i, m in enumerate(moc):
                    w = ref[m - 80:m + 80]; x = hp[k][np.clip(np.arange(m - 80, m + 80)[None] + np.arange(-M_, M_ + 1)[:, None], 0, H - 1)]
                    c = x @ w / (np.linalg.norm(x, axis=1) * np.linalg.norm(w) + 1e-6)
                    if c.max() > .5: do_[k, i] = c.argmax() - M_
            # cây nghiêng cố định trên bàn xoay nên độ lệch đi theo hình sin của góc xoay, đổi đều từ gốc lên ngọn
            P_, I_ = np.repeat(phi, len(moc)), np.tile(moc / H, N); v = do_.ravel(); g_ = np.isfinite(v)
            song = lambda p, y: np.stack([u * t for u in (np.ones_like(p), np.cos(p), np.sin(p), np.cos(2 * p), np.sin(2 * p)) for t in (np.ones_like(y), y)], 1)
            for _ in range(4):
                q = np.linalg.lstsq(song(P_[g_], I_[g_]), v[g_], rcond=None)[0]; du = np.abs(song(P_, I_) @ q - v); g_ = np.isfinite(v) & (du < 4)
            lech = np.stack([song(np.full(H, phi[k]), full / H) @ q for k in range(N)]); lech -= lech.mean(0)
        print(f'nắn dọc ở {goc0:.0f}°: tối đa', np.abs(lech[:, y0:y1]).max().round(1), 'điểm ảnh, còn lệch', np.median(du[g_]).round(1)); return lech
    def mau(k, th, y, lech):   # như trai() nhưng nắn dọc và nội suy cả hai chiều; màu tuyến tính
        y = np.clip(y + np.interp(y, full, lech[k]), 0, H - 1.001); i = y.astype(int); f = (y - i)[:, None, None]
        q = trai(k, th, i) * (1 - f) + trai(k, th, np.minimum(i + 1, H - 1)) * f
        c, al = (np.clip(q[..., :3], 0, 255) / 255) ** 2.2, q[..., 3:] / 255
        trong_ = ((y > y0 + 12) & (y < y1 - 30))[:, None, None]   # giữa thân mà trong suốt là nhìn xuyên qua lỗ bấm: coi như lòng ống tối
        return np.where(trong_, c * al + .006 * (1 - al), c), np.where(trong_, 1, al)
    # 4b. Trung bình và tương phản theo góc nhìn; chọn góc ít bóng nhất trong ±26° (xiên quá thì vân bị ép)
    yy = np.arange(y0, y1 + 1.); KB = 12
    def muon(v, k=3): return np.apply_along_axis(lambda z: np.convolve(np.pad(z, k, 'edge'), np.ones(2 * k + 1) / (2 * k + 1), 'valid'), 1, v)
    def thong_ke(lech):
        V = np.stack([mau(k, TA, yy, lech)[0] for k in range(N)]).astype(np.float32); tb = hop(V.mean(0), KB)
        return muon(tb), muon(np.sqrt(np.maximum(hop((V ** 2).mean(0), KB) - tb ** 2, 1e-7)))
    tb = thong_ke(np.zeros((N, H)))[0]; sang_ = tb.mean((0, 2)); print('độ sáng theo góc nhìn', dict(zip(DEG[::8].astype(int).tolist(), (sang_[::8] / sang_.min()).round(2).tolist())))
    do = np.convolve(np.pad(sang_, 9, 'edge'), np.ones(19) / 19, 'valid'); trong = np.abs(DEG) <= 26; g0 = DEG[trong][do[trong].argmin()]; print('lấy vân ở góc', g0)
    RONG = np.radians(9); iy = np.clip(np.round(yt - y0).astype(int), 0, len(yy) - 1)
    def ghep(goc0, khu=True):   # ghép vân từ dải quanh góc goc0 của mọi hình
        lech = nan_doc(goc0); acc = np.zeros((TH, TW, 3), np.float32); wt = np.zeros((TH, TW, 1), np.float32)
        if khu:
            tb, lc = thong_ke(lech); gan = np.abs(DEG - goc0) <= 10; tb0, lc0 = tb[:, gan].mean(1, keepdims=True), lc[:, gan].mean(1, keepdims=True)
        for k in range(N):
            th = (beta - phi[k] - np.radians(goc0) + np.pi) % TAU - np.pi; c = np.where(np.abs(th) < RONG)[0]; t = th[c] + np.radians(goc0)
            q, al = mau(k, t, yt, lech)
            if khu:
                it = np.clip(np.round(np.degrees(t) - DEG[0]).astype(int), 0, len(DEG) - 1)
                q = (q - tb[iy][:, it]) * np.clip(lc0[iy] / lc[iy][:, it], .5, 2) + tb0[iy]
            w = (np.cos(th[c] / RONG * np.pi / 2) ** 2)[None, :, None] * np.where(al > .97, 1, 1e-4 * al ** 4 + 1e-9)
            acc[:, c] += q * w; wt[:, c] += w
        thieu = wt[..., 0] < 1e-2; o = np.clip(acc / np.maximum(wt, 1e-12), 0, 1)
        for y in range(TH // 2, TH): o[y][thieu[y]] = o[y - 1][thieu[y]]   # mép dưới: chỗ không hình nào thấy thì lấy hàng ngay trên
        return o
    lin = ghep(g0)
    # Lỗ bấm phải nhìn thẳng mới tròn và tối: chỗ nào ở chính diện đen hẳn (vệt đèn không làm sáng được lỗ) thì lấy từ dải chính diện
    giua = ghep(0, khu=False); den = giua.max(2) < .035; cot = np.stack([den[:, x0:x0 + 16].any(1) for x0 in range(0, TW, 16)], 1).mean(1) > .4; den[cot] = False   # hàng đen gần trọn vòng là mắt tre
    loc = lambda im, *ks: loc(im.filter(ks[0]), *ks[1:]) if ks else im
    MAX, MIN = ImageFilter.MaxFilter, ImageFilter.MinFilter
    mk = loc(Image.fromarray((np.concatenate([den, den, den], 1) * 255).astype('uint8')), MIN(5), MAX(5), *[MAX(9)] * 3, *[MIN(9)] * 3, MAX(9), MAX(5), ImageFilter.GaussianBlur(2.5))
    mk = (np.asarray(mk)[:, TW:2 * TW] / 255.)[..., None]; print('phần lấy từ chính diện (lỗ bấm)', (mk > .5).mean().round(4))
    nen = np.asarray(Image.fromarray((lin * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(24))) / 255.
    lin = lin * (1 - mk) + np.minimum(giua, nen) * mk
# Tre không bao giờ ngả xanh: chỗ tối bị lệch màu sau khi khử đèn thì trả về nâu, giữ nguyên độ sáng
xam = np.clip((lin[..., 2:] / np.maximum(lin[..., :1], 1e-4) - .5) / .3, 0, 1) * np.clip((.12 - lin.mean(2, keepdims=True)) / .06, 0, 1)
lin = lin * (1 - xam) + lin.mean(2, keepdims=True) * [1.45, .95, .6] * xam
# Nâng sáng theo độ sáng chung, giữ nguyên sắc độ (nâng riêng từng kênh làm bạc màu)
Y_ = lin @ np.array([.2126, .7152, .0722]); lin = np.clip(lin * (a.sang / (1 + Y_ * (a.sang - 1)))[..., None], 0, 1)
T = (lin ** (1 / 2.2) * 255).round().astype('uint8'); tex = Image.fromarray(T).filter(ImageFilter.UnsharpMask(1.6, 60, 2)); b = io.BytesIO(); tex.save(b, 'JPEG', quality=92, subsampling=0); tex.save(os.environ.get('VAN', '/dev/null'), 'PNG')
if a.chi_van:
    f = f'{d}/mo-hinh.glb'; manh, anh = doc_glb(f)
    if len(manh) == 1: anh = [anh[0].copy()]; anh[0].paste(tex, (0, 0))   # mô hình đã gộp: thân nằm trên cùng của ảnh vân
    else: anh[0] = tex
    if len(manh) > 1: ghi_glb(f, manh, anh)
    else:   # giữ nguyên uv đã gộp
        p, no, ix, u, m = manh[0]; W_, H_ = anh[0].size; O = 64; goc_ = anh[0].crop((0, 0, W_, H_ - O)); o_ = anh[0].crop((0, H_ - O, W_, H_))
        nguyen = Image.new('RGB', (W_, H_)); nguyen.paste(goc_, (0, 0)); nguyen.paste(o_, (0, H_ - O))
        ghi_glb(f, [(p, no, ix, np.c_[(u[:, 0] * W_ - .5) / (W_ - 1), (u[:, 1] * (H_) - 1) / (H_ - 2)], 0)], [nguyen])
    raise SystemExit
# 5. Lưới: thân, vành miệng, lòng ống
sc = 1 / (y1 - y0); yr = np.linspace(y0, y1, ROW).round().astype(int); th = np.linspace(0, TAU, SEG + 1)
# Phòng 3D đặt mô hình không xoay; cây số n đứng ở góc (n-1)%50 * 7,2° và người xem đứng phía ngoài vòng
huong = a.huong if a.huong is not None else ((a.so - 1) % 50) * 7.2 if 1 <= a.so <= 150 else 0
rot = np.radians(huong) - a.mat * TAU; bx, bz = bx * np.cos(rot) + bz * np.sin(rot), bz * np.cos(rot) - bx * np.sin(rot)
cx, cz, r = (bx[yr - y0] - bx.mean()) * sc, (bz[yr - y0] - bz.mean()) * sc, rad[yr] * sc; Y = (y1 - yr) * sc
sn, cs = np.sin(th + rot), np.cos(th + rot)
y0t = y0 if y0t is None else y0t; YL = np.repeat(Y[:, None], SEG + 1, 1); sx = sz = 0.
if kx or kz:   # miệng ống cắt vuông góc với trục thân ở ngọn: hướng trục trong tư thế lúc chụp = độ nghiêng cộng độ cong
    m_ = ROW // 12; kx, kz = kx * np.cos(rot) + kz * np.sin(rot), kz * np.cos(rot) - kx * np.sin(rot); sx, sz = np.polyfit(Y[:m_], cx[:m_], 1)[0] - kx, np.polyfit(Y[:m_], cz[:m_], 1)[0] - kz
def vat(q): return np.minimum(r[0] * np.hypot(sx, sz) - q * (sx * sn + sz * cs), (y0 - y0t) * sc)   # vành bán kính q nằm cao hơn hàng y0 bao nhiêu
YL = YL + vat(r[0])[None] * np.clip(1 - np.arange(ROW) / (ROW / 12), 0, 1)[:, None]
dcx, dcz = ((lambda g: np.where(YL > Y[0], (YL - Y[0]) * g, 0))(np.polyfit(Y[:ROW // 12], v[:ROW // 12], 1)[0]) for v in (cx, cz)); tam_ = lambda v, d: np.interp(YL, Y[::-1], v[::-1]) + d
RV = np.repeat(r[:, None], SEG + 1, 1)
if GV is not None:   # gờ đốt đi theo mặt phẳng vuông góc với thân, trùng với vân vòng đốt; hai đầu ống thì về lại đều nhau để khớp với vành
    cn = (yr < chan) * 1.; gx, gz = (np.gradient(muot(v, 100))[yr - y0] for v in (bx, bz)); gan = np.clip(np.minimum(yr - y0, y1 - yr) / (1.5 * rad[yr]), 0, 1); gan = gan * gan * (3 - 2 * gan)
    d_ = rad[yr][:, None] * ((kx * cn + gx)[:, None] * sn + (kz * cn + gz)[:, None] * cs) * gan[:, None]; rv = GV * 1.; RV = (np.interp(yr[:, None] + d_, np.arange(len(rv)), rv) * gan[:, None] + rad[yr][:, None] * (1 - gan[:, None])) * sc
pos = np.stack([tam_(cx, dcx) + RV * sn, YL, tam_(cz, dcz) + RV * cs], 2)
dr = -np.gradient(RV, Y, axis=0); nor = np.stack([np.tile(sn, (ROW, 1)), dr, np.tile(cs, (ROW, 1))], 2)
nor /= np.linalg.norm(nor, axis=2, keepdims=True)
uv = np.stack([np.tile(th / TAU, (ROW, 1)), (y1 - YL / sc - y0t) / (y1 - y0t)], 2)
def luoi(n, m, dao=False):
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m - 1), indexing='ij'); p = (i * m + j).ravel(); q = p + m
    f = np.stack([p, q, p + 1, p + 1, q, q + 1], 1); return (f[:, ::-1] if dao else f).ravel()
def vanh(i, ri, ro, y, up, y2=None):   # vành phẳng từ bán kính ri tới ro
    p = np.concatenate([np.stack([cx[i] + q * sn, yy + (vat(q) if up > 0 else np.zeros(SEG + 1)), cz[i] + q * cs], 1) for q, yy in ((ri, y if y2 is None else y2), (ro, y))])
    return p, np.tile([0, up, 0], (len(p), 1)), luoi(2, SEG + 1, dao=up < 0)
prims = [(pos.reshape(-1, 3), nor.reshape(-1, 3), luoi(ROW, SEG + 1), 0, uv.reshape(-1, 2))]
# Hai mặt cắt: ảnh thật nếu có, nằm cạnh nhau trong một ảnh vân 1024x512
MC = np.zeros((512, 1024, 3), np.uint8); co = False
for i, y, up, arg in ((0, Y[0], 1, a.mieng), (ROW - 1, Y[-1], -1, a.goc)):
    tl, u, m = .6 if up > 0 else .34, None, 1
    if arg:
        f, *v, goc = arg.split(','); X0, Y0, Ro, X1, Y1, Ri = map(float, v); tl = Ri / Ro; Ro *= .965; h = Ro * 1.06; co = True; m = 3
        anh = ImageOps.exif_transpose(Image.open(f)).convert('RGB'); o = 0 if up > 0 else 512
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

# Vân và trục thân đo trên hình đã xê dịch từng hàng cho đứng: trả lại độ nghiêng thật rồi xoay cả khối cho đứng thẳng, để độ cong, vòng đốt và hai đầu đúng như cây ngoài
if kx or kz:
    yc = (y1 - chan) * sc; u_ = np.array([-kx, 1, -kz]) / np.sqrt(1 + kx * kx + kz * kz)
    v_x = np.cross(u_, [0, 1, 0]); S_ = np.array([[0, -v_x[2], v_x[1]], [v_x[2], 0, -v_x[0]], [-v_x[1], v_x[0], 0]]); Rq = np.eye(3) + S_ + S_ @ S_ / (1 + u_[1]); Sh = np.array([[1, -kx, 0], [0, 1, 0], [0, -kz, 1.]])
    def dung_(p, n):
        t = np.maximum(p[:, 1] - yc, 0); m = Rq @ np.linalg.inv(Sh).T; n = np.where((p[:, 1] > yc)[:, None], n @ m.T, n @ Rq.T); return (p + np.stack([-kx * t, 0 * t, -kz * t], 1)) @ Rq.T, n / np.linalg.norm(n, axis=1, keepdims=True)
    prims = [(*dung_(p, n), *x) for p, n, *x in prims]; p = prims[0][0]; g_ = p.reshape(ROW, SEG + 1, 3)[:, :-1].mean(1); lo_, cao_ = p[:, 1].min(), np.ptp(p[:, 1]); goc_ = np.array([g_[:, 0].mean(), lo_, g_[:, 2].mean()])
    prims = [((p - goc_) / cao_, *x) for p, *x in prims]; print('trả độ nghiêng', np.degrees(np.arctan(np.hypot(kx, kz))).round(1), 'độ rồi xoay đứng')
rim = (np.median(T[4 + round((y0 - y0t) / (y1 - y0t) * TH):][:16], (0, 1)) / 255) ** 2.2
mau_ = [None, [*map(float, rim)], [.012, .008, .005], None]
ghi_glb(f'{d}/mo-hinh.glb', [(p, n, ix, u, {0: 0, 3: 1}.get(m, mau_[m])) for p, n, ix, m, u in prims], [tex] + [Image.fromarray(MC)] * co)
