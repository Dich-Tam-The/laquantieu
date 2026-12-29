"""Video một vòng bàn xoay -> 36 hình cách đều góc, đã tách nền, cho trang Anh360.

  pip install rembg onnxruntime pillow numpy opencv-python-headless     (cần ffmpeg có zscale)
  python3 -I tools/xoay360/xoay.py VIDEO SO_HIEU --khung X0,Y0,X1,Y1 --ngon Y0,Y1 --vong A,B \
          --anh anh1.jpg,anh2.jpg --khunganh X0,Y0,X1,Y1 --giu 1,2

--khung  vùng cắt quanh cây tiêu và đế, theo điểm ảnh của video
--ngon   dải hàng ngang ngay dưới ngọn tiêu, để đo ngọn đảo qua đảo lại
--vong   khung hình đầu và cuối, bao trọn một vòng (khung cuối giống khung đầu)
--khunganh  vùng cắt tương ứng trên ảnh chụp
--anh    ảnh chụp cùng cây: lấy màu thật và làm ảnh rời (tách nền, giữ nguyên độ nét)

Thay VIDEO bằng một THƯ MỤC ẢNH (12 ảnh, xoay đều một chiều): không cần --ngon, --vong; --khung bỏ trống thì tự tìm.
Chỉ lưu hình tách nền vào --lon, bước sau là sach-bong.py. Dùng lam-anh.py để chạy trọn các bước.

Góc tính từ ngọn tiêu: cây hơi nghiêng nên khi bàn xoay đều, ngọn đi theo hình sin.
Cây dựng thẳng tuyệt đối thì không đo được cách này, script sẽ dừng và báo.
"""
import argparse, glob, hashlib, json, os, subprocess, sys, tempfile
import cv2, numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageFilter

N = 36
ap = argparse.ArgumentParser()
ap.add_argument('video'); ap.add_argument('so', type=int)
for k in ('khung', 'ngon', 'vong'): ap.add_argument('--' + k, default='')
ap.add_argument('--anh', default=''); ap.add_argument('--khunganh', default=''); ap.add_argument('--giu', default='', help='số thứ tự ảnh chụp cần lưu làm ảnh rời, vd 3,7')
ap.add_argument('--nguoc', action='store_true', help='dùng khi nét chữ, lỗ bấm đi từ trái sang phải trong video')
ap.add_argument('--bo-de', action='store_true', help='xoá đế, chỉ giữ cây tiêu (đế phải xám hơn tiêu)')
ap.add_argument('--got-de', action='store_true', help='củ rễ lồi lõm còn dính đế ở đáy: gọt phần xám lạnh; xem lại hình sau khi gọt')
ap.add_argument('--vung-goc', help='hàng đầu,hàng cuối: chỉ tìm đường gốc trong khoảng này (hàng như dòng "đường gốc: rõ … hàng" in ra), khi máy bắt nhầm đáy cục đá kê')
ap.add_argument('--nguong', type=float, default=.38, help='độ ấm (đỏ trừ xanh, chia độ sáng) tối thiểu của tiêu khi bỏ đế')
ap.add_argument('--ra', default='assets/360')
ap.add_argument('--lon', default='', help='thư mục lưu thêm 36 hình cỡ gốc, không nén, cho sach-bong.py')
a = ap.parse_args()
ints = lambda s: [int(x) for x in s.split(',') if x]
ANH = os.path.isdir(a.video); box = ints(a.khung)
if ANH:
    if not a.lon: ap.error('với thư mục ảnh cần --lon')
    try: import pillow_heif; pillow_heif.register_heif_opener()
    except ImportError: pass
    from PIL import ImageOps
    ds = sorted(f for f in glob.glob(a.video + '/*') if f.lower().endswith(('.jpg', '.jpeg', '.png', '.heic', '.webp'))); N = len(ds)
    print(N, 'ảnh:', [os.path.basename(f) for f in ds])
    if N < 8: raise SystemExit('Cần ít nhất 8 ảnh quanh cây tiêu.')
    mo = lambda f: ImageOps.exif_transpose(Image.open(f)).convert('RGB')
    if len({mo(f).size for f in ds}) > 1: raise SystemExit('Các ảnh không cùng cỡ: phải chụp cùng một máy, cùng chiều.')
elif not (box and a.ngon and a.vong): ap.error('với video cần --khung, --ngon, --vong')
else: (ty0, ty1), (f0, f1) = ints(a.ngon), ints(a.vong)
out = os.path.join(a.ra, f'{a.so:03d}'); os.makedirs(out, exist_ok=True)

if not ANH:
    tmp = tempfile.mkdtemp()
    info = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=color_transfer', '-of', 'csv=p=0', a.video],
                          capture_output=True, text=True, check=True).stdout
    hdr = 'arib-std-b67' in info or 'smpte2084' in info
    vf = ('zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=mobius:desat=0,zscale=t=bt709:m=bt709:r=pc,format=yuvj420p'
          if hdr else 'format=yuvj420p')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', a.video, '-frames:v', '1', tmp + '/k.jpg'], check=True)
    SC = 720 / Image.open(tmp + '/k.jpg').width   # đo góc trên bản thu nhỏ cho nhanh, chỉ lấy hình lớn của 36 khung được chọn
    def lay(select, name, pre=''):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', a.video, '-vf', f"select='{select}',{pre}{vf}", '-fps_mode', 'passthrough', '-q:v', '2', f'{tmp}/{name}%05d.jpg'], check=True)
        return sorted(glob.glob(f'{tmp}/{name}[0-9]*.jpg'))
    small = lay(f'between(n,{f0},{f1 + 5})', 's', 'scale=720:-2,')

    # 1. Góc của từng khung hình
    def tip(i):
        b = np.asarray(Image.open(small[i - f0]).convert('RGB').crop([round(v * SC) for v in (box[0], ty0, box[2], ty1)]), float)
        m = np.clip((b[..., 0] - b[..., 2]).mean(0) - 25, 0, None)
        return (m * np.arange(m.size)).sum() / max(m.sum(), 1)
    t = np.arange(f0, f0 + len(small))
    x = np.array([tip(i) for i in t])
    c, amp = (x.max() + x.min()) / 2, (x.max() - x.min()) / 2
    if amp < 6: raise SystemExit(f'Ngọn tiêu chỉ đảo {amp:.1f} điểm ảnh, không đủ để đo góc.')
    u = np.arccos(np.clip((x - c) / amp, -1, 1))          # 0 ở phía phải, pi ở phía trái
    hi, lo = t[x.argmax()], t[x.argmin()]
    if hi < lo: ph = np.where(t <= hi, -u, np.where(t <= lo, u, 2 * np.pi - u))
    else: ph = np.where(t <= lo, u, np.where(t <= hi, 2 * np.pi - u, 2 * np.pi + u))
    goc = np.polynomial.Polynomial.fit(t, ph, 8, w=np.abs(np.sin(ph)) + .03)
    g = np.linspace(t[0], t[-1], 20 * len(t)); q = np.maximum.accumulate(goc(g))
    print('lệch khớp góc', np.degrees(np.abs(goc(t) - ph) * np.abs(np.sin(ph))).max().round(1), 'độ')
    print(f'vòng đo được: {np.degrees(goc(f1) - goc(f0)):.0f}° (cần gần 360)')
    idx = [int(round(np.interp(goc(f0) + 2 * np.pi * k / N, q, g))) for k in range(N)]
    print('khung hình:', idx)
    if a.nguoc: idx = idx[:1] + idx[:0:-1]
    u36 = sorted(set(idx)); big = dict(zip(u36, lay('+'.join(f'eq(n,{i})' for i in u36), 'b')))

# 2. Tách nền
# Mỗi ảnh tách trong một tiến trình riêng: chạy nhiều ảnh trong cùng tiến trình thì bộ nhớ dồn lên hơn 12 GB, máy GitHub (16 GB) bị tắt giữa chừng
TACH = """import sys, onnxruntime as ort
from PIL import Image
from rembg import new_session, remove
o = ort.SessionOptions(); o.enable_cpu_mem_arena = False
remove(Image.open(sys.argv[1]), session=new_session('birefnet-general-lite', sess_options=o)).save(sys.argv[2])"""
def cut(im):   # nhớ kết quả trong thư mục tạm, để chạy lại phần chỉnh màu không phải tách nền lại
    f = os.path.join(tempfile.gettempdir(), 'xoay360-' + hashlib.sha1(im.tobytes()).hexdigest() + '.png')
    if not os.path.exists(f):
        im.save(f + '.vao.png', compress_level=1); subprocess.run([sys.executable, '-W', 'ignore', '-c', TACH, f + '.vao.png', f + '.ra.png'], check=True)
        os.remove(f + '.vao.png'); os.replace(f + '.ra.png', f)
    return Image.open(f).convert('RGBA')
def min_vien(im):   # ảnh lớn: viền tách nền bị thô, bám lại theo mép thật của ảnh (guided filter)
    z = np.array(im); g = z_goc[id(im)]; g = np.asarray(g.convert('L'), np.float32) / 255; m = z[..., 3].astype(np.float32) / 255; k = max(3, z.shape[0] // 350) * 2 + 1
    b = lambda x: cv2.blur(x, (k, k)); mg, mm = b(g), b(m); A_ = (b(g * m) - mg * mm) / (b(g * g) - mg * mg + 4e-4)
    q = (b(A_) * g + b(mm - A_ * mg)).clip(0, 1); q = ((q - .5) * 2 + .5).clip(0, 1); q = np.where(cv2.erode(m, np.ones((k, k))) > .9, 1, np.where(cv2.dilate(m, np.ones((k, k))) < .1, 0, q))
    z[..., :3] = np.asarray(z_goc[id(im)]); z[..., 3] = (q * 255).round(); return Image.fromarray(z)
THIEU = []
def va_thung(ims, goc):
    """Gốc tiêu sẫm màu đứng trước nền đen hay bị tách mất từng mảng. Thân tròn xoay nên bề ngang mỗi hàng gần bằng nhau
    ở mọi góc: hàng nào hẹp hơn hẳn các góc khác, hoặc thủng ở giữa, thì lấp lại theo bề ngang chung và trục của thân."""
    A = np.stack([np.asarray(im.getchannel('A')) for im in ims]).copy(); M = A > 128; h, w = A.shape[1:]; co = M.any(2); X = np.arange(w)
    l = np.where(co, M.argmax(2), 0); r = np.where(co, w - M[:, :, ::-1].argmax(2), 0); W = np.where(co, r - l, 0)
    rong = np.percentile(W, 65, axis=0); than = np.median(rong[rong > 0]); y0 = int(np.where(co.all(0))[0][0]) + h // 100
    de = np.where(rong[h // 2:] > 1.6 * than)[0]; y1 = h // 2 + int(de[0]) + 4 if de.size else int(np.where(rong > 0)[0][-1]) - h // 100
    cuoi = int(np.where(rong > 0)[0][-1]); ra = []; bao = cv2.dilate(rong.astype(np.float32)[:, None], np.ones((h // 25 * 2 + 1, 1)))[:, 0]   # bề ngang lớn nhất quanh đó
    chung, chung_b = rong, bao; THIEU[:] = []
    for i, im in enumerate(ims):
        ys = np.arange(y0, y1); tl = W[i, ys] / np.maximum(chung[ys], 1); giu = tl > .6   # ngọn ngả về phía máy thì to ra, ngả ra xa thì nhỏ lại: tỉ lệ đổi đều theo chiều cao
        for _ in range(6):
            if giu.sum() < 50: break
            p_ = np.polyfit(ys[giu], tl[giu], 1); d = np.abs(np.polyval(p_, ys) - tl); giu = d < max(.03, 2 * np.median(d))
        tl = np.ones(h) if giu.sum() < 50 else np.polyval(p_, np.clip(np.arange(h), y0, y1)).clip(.6, 1.4); rong, bao = chung * tl, chung_b * tl
        to = W[i, ys] > 1.1 * bao[ys]; tot = (W[i, ys] > .9 * rong[ys]) & ~to; n = 0; g = (l[i, ys] + r[i, ys]) / 2
        tam = np.interp(ys, ys[tot], np.convolve(np.pad(g[tot], 7, 'edge'), np.ones(15) / 15, 'valid'))   # trục thân, chỗ hỏng thì nối từ hai phía
        for y in ys[to]:   # rộng hẳn ra so với các góc khác: dính mảnh nền (bàn tay, vải), cắt bỏ
            t_ = tam[y - y0]; b_ = rong[y] * .53; A[i, y, (X < t_ - b_) | (X > t_ + b_)] = 0; M[i, y] = A[i, y] > 128; l[i, y], r[i, y] = int(t_ - b_), int(t_ + b_) + 1
        if to.sum() > h // 200: print('đã cắt mảnh nền dính ở hình', i + 1, int(to.sum()), 'hàng')
        for y in range(y0, cuoi):
            a0, a1 = (l[i, y], r[i, y]) if y >= y1 or tot[y - y0] else (min(tam[y - y0] - rong[y] / 2, l[i, y] or w), max(tam[y - y0] + rong[y] / 2, r[i, y]))
            v = (X >= a0 + 1) & (X < a1 - 1) & (A[i, y] < 250) & (~M[i, y] | ((X >= a0 + 4) & (X < a1 - 4))); A[i, y, v] = 255; n += v.sum()
        THIEU.append(n / (than * (y1 - y0)))
        if n > .004 * than * h: print('đã lấp chỗ tách nền bị thủng ở hình', i + 1, f'{n / (than * (y1 - y0)):.1%} thân')
        z = np.array(im); v = A[i] != z[..., 3]; z[v, :3] = np.asarray(goc[i])[v]; z[..., 3] = A[i]; ra.append(Image.fromarray(z))
    return ra
def axis(im):
    m = np.asarray(im.getchannel('A')) > 128; n = m.sum(1); rows = np.where(n)[0]
    wide = np.where(n > 1.6 * np.median(n[rows]))[0]; wide = wide[wide > rows[0] + len(rows) * .6]
    foot = wide[0] if wide.size else rows[-1]                     # chỗ thân gặp đế
    ys = np.arange(rows[0] + 6, foot - 5); ys = ys[n[ys] > 0]; xs = np.array([np.where(m[y])[0][[0, -1]].mean() for y in ys])
    k, c = np.polyfit(ys, xs, 1); return k, k * foot + c, foot    # độ nghiêng, vị trí chân thân
def upright(im, k, foot, dx=0):
    z = np.asarray(im).astype(float); z[..., :3] *= z[..., 3:] / 255; o = np.zeros_like(z); X = np.arange(z.shape[1])
    for y in range(z.shape[0]):
        d = k * min(y - foot, 0) - dx
        for ch in range(4): o[y, :, ch] = np.interp(X + d, X, z[y, :, ch], 0, 0)
    al = o[..., 3:]; o[..., :3] = np.where(al > 0, o[..., :3] * 255 / np.maximum(al, 1e-6), 0)
    return Image.fromarray(np.clip(o, 0, 255).round().astype('uint8'))
from multiprocessing import get_context
def chia(f, *v):   # chia việc cho các nhân máy
    with ProcessPoolExecutor(min(4, os.cpu_count()), mp_context=get_context('fork')) as p: return list(p.map(f, *v))
def khe(im, vung=None, kieu=0, het=False, nghs=None):
    """Đường bóng tối ở chỗ gốc tiêu đặt lên đế: cung hơi võng xuống, có thể nghiêng, tối hơn cả phía trên lẫn phía dưới. im đã dựng thẳng.
    vung: chỉ tìm giữa hai hàng này. kieu 1: củ rễ dài, gốc nằm sâu hơn thường lệ. kieu 2: tiêu đen trên đế sáng hơn, tìm chỗ tối chuyển sang sáng. Trả về độ rõ, hàng ở giữa, độ võng, độ nghiêng, tâm, nửa bề ngang.
    het: trả về mọi hàng có đường bóng rõ, từ gốc xuống sâu, vì rãnh giữa củ rễ có khi đậm hơn cả đường bóng dưới gốc.
    nghs: chỉ thử các độ nghiêng này."""
    z = np.asarray(im).astype(np.float32); h = len(z); al = z[..., 3] > 128; n = al.sum(1); L = cv2.GaussianBlur(z[..., :3].mean(2), (0, 0), h / 1500)
    r = np.where(n)[0]; y0 = int(r[0] + len(r) * .4); w = np.where(n[y0:] > 1.6 * np.median(n[r[0]:y0]))[0]
    if not (w.size or vung): return [] if het else (0, 0, 0, 0, 0, 0)
    foot = vung[0] if vung else y0 + int(w[0]);   # ảnh tách nền bỏ mất đế thì tin vùng được chỉ
    c = np.where(al[foot - h // 40:foot - h // 80].mean(0) > .5)[0]
    if c.size < 20: return [] if het else (0, 0, 0, 0, 0, 0)
    mid, half = (c[0] + c[-1]) / 2, (c[-1] - c[0]) / 2; e = h // 160; D = np.log(L + 8); v = np.full_like(L, -99); v[e:-e] = D[2 * e:] - D[:-2 * e] if kieu == 2 else np.minimum(D[:-2 * e], D[2 * e:]) - D[e:-e]
    xs = np.arange(int(mid - half * .85), int(mid + half * .85), 2); t = (xs - mid) / half; best = (-9, 0, 0, 0); ys = np.arange(*(vung or ((foot + h // 30, min(h, foot + h // 10)) if kieu == 1 else (foot - h // 80, min(h, foot + h // (10 if het else 16))))))[:, None]; B_ = np.full(len(ys), -9.)
    for ngh in np.linspace(-.24, .24, 9) if nghs is None else nghs:
        for vong in np.linspace(.05, .5, 7):
            o = vong * half * (1 - np.sqrt(1 - t ** 2)) - ngh * half * t
            q = np.percentile(v[np.clip((ys - o[None]).round().astype(int), 0, h - 1), xs[None]], 25, axis=1); b_ = int(q.argmax()); B_ = np.maximum(B_, q)
            if q[b_] > best[0]: best = (float(q[b_]), int(ys[b_, 0]), vong, ngh)
    if het: g = h // 180; return [int(ys[i, 0]) for i in range(1, len(B_) - 1) if B_[i] > .3 and B_[i] == B_[max(0, i - g):i + g + 1].max()]
    return (*best, mid, half)
def lech_may():   # máy xê dịch lên xuống bao nhiêu so với ảnh đầu, đo trên phông nền
    # So từng ô nhỏ ở nửa trên ảnh rồi lấy trung vị: so cả mảng một lần thì cây tiêu xoay, đèn đổi làm phép so nhảy sai hàng chục điểm (cây 052, 130, 165), vòng đốt gãy
    g = []
    for f in ds:
        i = mo(f).convert('L'); g.append(np.log(np.asarray(i.resize((i.width // 4, i.height // 4), Image.BOX)).astype(np.float32) + 8))
    h, w = g[0].shape; b = min(w // 5, h // 8) // 2 * 2; W_ = cv2.createHanningWindow((b, b), cv2.CV_32F); ra = []
    O = [(y, x) for y in range(0, h // 2 - b + 1, b // 2) for x in range(0, w - b + 1, b // 2) if g[0][y:y + b, x:x + b].std() > .12]   # ô trơn không có gì để so
    for q in g:
        v = []
        for y, x in O:
            if q.shape != g[0].shape: break
            (dx, dy), r = cv2.phaseCorrelate(g[0][y:y + b, x:x + b], q[y:y + b, x:x + b], W_)
            if r > .3 and max(abs(dx), abs(dy)) < b / 4: v.append(dy * 4)
        ra.append(np.median(v) if len(v) >= 5 else np.nan)
    ra = np.array(ra); o = np.isfinite(ra); print('máy xê dịch', ra.round(1).tolist())
    if not o.all(): print('CẢNH BÁO: không đo được máy xê dịch ở ảnh', (np.where(~o)[0] + 1).tolist()); ra = np.interp(np.arange(len(ra)), np.where(o)[0], ra[o]) if o.any() else np.zeros(len(ra))
    return ra
SAI_SO = [0]   # dung sai mà theo_vong đã dùng
def theo_vong(y, d, h):
    """Bàn xoay đều nên gốc tiêu đi theo đường tròn: hàng = a + b.cos + c.sin + độ xê dịch của máy. Trả về hàng dự đoán và ảnh nào dò đúng."""
    t = np.arange(N) * 2 * np.pi / N; M = np.stack([np.ones(N), np.cos(t), np.sin(t)], 1); z = np.array(y) - d
    from itertools import combinations
    # dung sai chặt trước: dung sai rộng để lọt ảnh dò lệch vài chục điểm (cây 001, ảnh 10 và 11), vòng đốt các ảnh so le nhau
    for ss, du in ((h / 500, .6 * N), (h / 150, 0)):
        tot = (0, 0, None)
        for c in combinations(range(N), 3):
            A_ = M[list(c)]
            if abs(np.linalg.det(A_)) < .5: continue
            q = np.linalg.solve(A_, z[list(c)])
            if np.hypot(q[1], q[2]) > h / 40: continue
            r_ = np.abs(M @ q - z); ok = r_ < ss
            if (ok.sum(), -r_[ok].sum()) > tot[:2]: tot = (ok.sum(), -r_[ok].sum(), ok)
        if tot[2] is not None and tot[0] >= du: SAI_SO[:] = [ss]; break
    if tot[2] is None: return None, np.zeros(N, bool)
    ok = tot[2]; return M @ np.linalg.lstsq(M[ok], z[ok], rcond=None)[0] + d, ok
def theo_vong_het(uv, d, h):   # như theo_vong, nhưng mỗi ảnh có nhiều hàng ứng viên: chọn đường tròn đi qua đúng một ứng viên ở nhiều ảnh nhất, rồi khít nhất
    from itertools import combinations, product
    t = np.arange(N) * 2 * np.pi / N; M = np.stack([np.ones(N), np.cos(t), np.sin(t)], 1); uv = [np.array(u, float) - e for u, e in zip(uv, d)]; tot = (0, 0, None)
    gan = lambda q: np.array([u[np.abs(u - p).argmin()] if len(u) else 1e9 for u, p in zip(uv, M @ q)])
    for c in combinations(range(N), 3):
        A_ = M[list(c)]
        if abs(np.linalg.det(A_)) < .5: continue
        for z in product(*(uv[i] for i in c)):
            q = np.linalg.solve(A_, z)
            if np.hypot(q[1], q[2]) > h / 40: continue
            g = gan(q); r_ = np.abs(M @ q - g); ok = r_ < h / 400
            if (ok.sum(), -r_[ok].sum()) > tot[:2]: tot = (ok.sum(), -r_[ok].sum(), ok, g)
    if tot[2] is None: return None, None, np.zeros(N, bool)
    ok, g = tot[2:]; q = np.linalg.lstsq(M[ok], g[ok], rcond=None)[0]; return M @ q + d, g + d, ok
LOE = [1.15]   # gốc được phép loe ra bao nhiêu ngay trên đường bóng
def cat_khe(im, y, vong, ngh, mid, half):   # bỏ mọi thứ dưới đường bóng; hai bên theo viền thật, tới chỗ đế lộ ra (bề ngang tăng vọt) thì kéo thẳng xuống
    z = np.array(im); h, w = z.shape[:2]; m = z[..., 3] > 128; y1 = int(y - (vong + abs(ngh)) * half - h / 25); X = np.arange(w, dtype=float); Y = np.arange(h, dtype=float)[:, None]
    be = lambda q: (int(m[q].argmax()), int(w - 1 - m[q, ::-1].argmax())); l, r = be(y1); xl, xr = np.zeros(h), np.full(h, w - 1.); r0 = r - l
    for q in range(y1, min(h, y + h // 40)):
        a_, b_ = be(q)
        if m[q].any() and b_ - a_ < LOE[0] * r0 and a_ > l - h / 500 and b_ < r + h / 500: l, r = min(a_, l + h // 900), max(b_, r - h // 900)
        xl[q], xr[q] = l, r
    k0, g0 = ngh * half, (l + r) / 2; b0 = (r - l) / 2; t = np.clip((X - g0) / b0, -1, 1)
    day = y - h / 900 + k0 * (g0 - mid) / half - vong * half * (1 - np.sqrt(1 - t ** 2)) + ngh * b0 * t
    k = np.clip(day[None] - Y + .5, 0, 1); k[y1:] *= np.clip(np.minimum(X[None] - xl[y1:, None], xr[y1:, None] - X[None]) + 1, 0, 1); z[..., 3] = (z[..., 3] * k).round(); return Image.fromarray(z)
def got_de(ims):
    """Củ rễ lồi lõm: giữa các rễ và ở hai góc đáy còn hở ra mặt đế, màu xám lạnh trong khi rễ màu ấm. Gọt phần lạnh nối liền với mép đáy.
    Chỉ bật (--got-de) sau khi xem hình thấy còn dính đế, và xem lại kết quả: gốc tiêu nhẵn hoặc sẫm màu thì hàm này gọt lẹm vào tiêu."""
    ra, dem = [], []
    for im in ims:
        z = np.array(im); h = len(z); al = z[..., 3]; d = np.where((al > 128).any(1))[0][-1]; y0 = d - h // 22; v = z[y0:d + 1].astype(np.float32); o = v[..., 3] > 128
        c = np.stack([cv2.GaussianBlur(v[..., i] * o, (0, 0), h / 1000) for i in range(3)], 2) / np.maximum(cv2.GaussianBlur(o.astype(np.float32), (0, 0), h / 1000), 1e-3)[..., None]; m = (c[..., 0] - c[..., 2]) / (c.max(2) + 25)
        lanh = (o & (m < .59 * np.median(m[:h // 60][o[:h // 60]]))).astype(np.uint8); n, lb = cv2.connectedComponents(lanh)
        cot = np.where(o.any(0))[0]; day = len(o) - 1 - o[::-1, cot].argmax(0); hat = {int(q) for e in range(h // 500 + 1) for q in lb[np.maximum(day - e, 0), cot]} - {0}; bo = np.isin(lb, list(hat)) if hat else np.zeros_like(o)
        for x in cot:   # chỉ gọt đoạn liền từ đáy lên, không khoét vào khe tối giữa các rễ
            q = np.where(o[:, x] & ~bo[:, x])[0]; bo[:q[-1] + 1 if q.size else 0, x] = False
        r = 2 * (h // 1400) + 1; giu = cv2.morphologyEx((o & ~bo).astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (r, r)))
        k = np.clip(cv2.GaussianBlur(giu.astype(np.float32), (0, 0), 1.2) * 2 - .6, 0, 1); k[:h // 200] = 1; dem.append(bo.sum() / max(1, o.sum())); z[y0:d + 1, :, 3] = (v[..., 3] * k).round(); ra.append(Image.fromarray(z))
    print('gọt đế còn hở dưới gốc', [f'{q:.0%}' for q in dem]); return ra
def la_de(ims, ks, ro):   # dưới đường bóng có đúng là đế không: đế rộng gần gấp đôi gốc tiêu. Củ rễ phình ra thì không rộng tới vậy, và đường thắt trên củ rễ không rõ bằng
    h = ims[0].height; v = []
    for im, k in zip(ims, ks):
        n = (np.asarray(im.getchannel('A'))[k[1] + h // 60:k[1] + h // 25] > 128).sum(1)
        if n.min() > k[5]: v.append(np.median(n) / (2 * k[5]))
    print('bề ngang dưới đường gốc so với gốc', np.round(v, 2).tolist()); return len(v) >= N // 2 and np.median(v) > (1.15 if ro > .85 else 1.7)
KHE, MO_NHAT = None, False
if ANH:
    if not box:   # tự tìm: vật cao và hẹp nhất, tính cả đế. Xem 4 ảnh quanh vòng vì cây nghiêng thì ngọn đảo qua lại
        v4 = []
        for q in range(4):
            t = mo(ds[q * N // 4]); f = 1600 / t.height; m = np.asarray(cut(t.resize((round(t.width * f), 1600))).getchannel('A')) > 128
            _, lb, st, _ = cv2.connectedComponentsWithStats(m.astype('uint8')); co = []
            for i, (x, y, w, h, _) in enumerate(st):   # chỉ đo bề ngang phần trên, bỏ hàng rộng bất thường, vì hình tách có khi dính cả mặt bàn xoay hay mảnh nền
                if i and h > 480: q_ = lb[y:y + h * 3 // 4] == i; n_ = q_.sum(1); c = np.where(q_[n_ < 1.6 * np.median(n_)].any(0))[0]; co.append((h, int(c[0]), int(y), int(c[-1]) + 1, int(y + h)))
            co = [v for v in co if v[3] - v[1] < v[0] * .3]
            if co: v4.append(max(co)[1:])
        print('khung ở 4 ảnh', v4)
        if len(v4) < 2: raise SystemExit('Không tự tìm được cây tiêu trong ảnh: ảnh quá tối hoặc cây lẫn vào nền. Hãy chụp lại sáng hơn, trước phông đen.')
        v4 = np.array(v4); x0, y0 = v4[:, :2].min(0); x1, y1 = v4[:, 2:].max(0); h = y1 - y0; mx, my = h * .08, h * .035   # chừa chỗ cho góc nằm giữa và máy xê dịch
        box = [int(max(0, x0 - mx) / f), int(max(0, y0 - my) / f), int(min(t.width, (x1 + mx) / f)), int(min(t.height, (y1 + my) / f))]; print('khung tự tìm', box)
    goc_ = [mo(f).crop(box) for f in ds]; k_ = min(1, 4600 / goc_[0].height)
    if k_ < 1: goc_ = [g.resize((round(g.width * k_), round(g.height * k_)), Image.LANCZOS) for g in goc_]
    spin = [cut(g) for g in goc_]; z_goc = {id(q): g for q, g in zip(spin, goc_)}; spin = [min_vien(q) for q in spin]
    for i, q in enumerate(spin):   # ngọn chạm mép khung là bị cắt cụt: thà dừng còn hơn đưa hình hỏng lên trang
        m = np.asarray(q.getchannel('A')) > 128; m = m[:len(m) // 2]
        if box[1] and m[:3].any() or m[:, :3].any() or m[:, -3:].any(): print('ngọn chạm mép khung ở hình', i + 1)
    tho, spin = spin, va_thung(spin, goc_); cu = list(THIEU)
    for i in [i for i in range(N) if cu[i] > .05]:   # tách nền làm khuyết nhiều (thân đen trước phông đen): tách lại ảnh đó với khung sát hơn và sáng hơn, đỡ khuyết thì dùng
        m = np.asarray(tho[i].getchannel('A')) > 128; hang = np.where(m.any(1))[0]; xs = np.where(m[:hang[0] + len(hang) * 3 // 4].any(0))[0]; le = len(m) // 10
        cot = (max(0, int(xs[0]) - le), 0, min(m.shape[1], int(xs[-1]) + le), len(m)); g = goc_[i].crop(cot)
        q = cut(Image.fromarray((255 * (np.asarray(g) / 255.) ** .6).round().astype('uint8'))); z_goc[id(q)] = g; q = min_vien(q)
        z = np.array(goc_[i].convert('RGBA')); z[..., 3] = 0; z[:, cot[0]:cot[2]] = np.asarray(q); thu = list(tho); thu[i] = Image.fromarray(z); ra_ = va_thung(thu, goc_)
        print('tách lại hình', i + 1, f'khuyết {cu[i]:.1%} -> {THIEU[i]:.1%}')
        if THIEU[i] < cu[i] * .7: tho, spin = thu, ra_
    if a.bo_de:   # máy hơi xê dịch giữa các lần bấm: đường bóng dưới gốc cho biết phải dời mỗi ảnh lên xuống bao nhiêu
        ax = [axis(im) for im in spin]; thang = chia(upright, spin, [v[0] for v in ax], [v[2] for v in ax]); h_ = goc_[0].height; lech = lech_may() * k_
        d2 = mo_ = long_ = None
        VUNG = tuple(int(v) for v in a.vung_goc.split(',')) if a.vung_goc else None
        for kieu in (0, 1, 2):
            KHE = chia(khe, thang, [VUNG] * N, [kieu] * N); print('đường gốc: rõ', [round(v[0], 2) for v in KHE], 'hàng', [v[1] for v in KHE]); doan, ok = theo_vong([v[1] for v in KHE], lech, h_)
            if kieu == 0 and ok.sum() < N - 2 and not VUNG:   # đường đậm nhất ở các ảnh không cùng một vòng: có thể lẫn rãnh củ rễ với đường gốc, xét mọi đường bóng rồi chọn vòng gần như ảnh nào cũng có
                d2, g2, ok2 = theo_vong_het(chia(khe, thang, [None] * N, [0] * N, [True] * N), lech, h_)
                if ok2.sum() >= N - 1 and ok2.sum() > ok.sum(): print('xét mọi đường bóng: vòng qua', int(ok2.sum()), 'ảnh'); doan = d2; ok = np.array([o and abs(v[1] - g) < h_ / 400 for v, o, g in zip(KHE, ok2, g2)])
            if ok.sum() < max(6, N // 2) + 2 * (kieu > 0) and not (kieu == 0 and d2 is not None and doan is d2): KHE = None; continue
            chat = SAI_SO[0] < h_ / 400 or d2 is not None and doan is d2; q_ = h_ / (500 if chat else 150); KHE = [v if o else khe(im, (int(p - q_), int(p + q_)), kieu) for v, o, im, p in zip(KHE, ok, thang, doan)]; tv = [np.median([v[c] for v in KHE if v[1]]) for c in (2, 4, 5)]
            KHE = [v if v[1] else (0, int(p), tv[0], 0, *tv[1:]) for v, p in zip(KHE, doan)]; ro_ = np.median([v[0] for v in KHE])
            print('theo vòng xoay: đúng', int(ok.sum()), 'ảnh, dò lại', [i + 1 for i in range(N) if not ok[i]], '->', [v[1] for v in KHE])
            if ro_ > (.4, .85, .4)[kieu] and la_de(thang, KHE, 9 if kieu == 2 else ro_):
                if chat: break
                long_ = long_ if kieu else KHE; KHE = None; continue   # chỉ vừa vòng xoay khi nới dung sai: có thể là hai rãnh củ rễ khác nhau (cây 130), xem các cách dò khác đã
            if kieu == 0 and ro_ > .25 and chat and la_de(thang, KHE, ro_): mo_ = KHE   # đường mờ nhưng gần như ảnh nào cũng nằm đúng vòng xoay: để dành
            KHE = None
        KHE = KHE or long_
        if mo_ and (not KHE or np.median([v[1] for v in KHE]) > np.median([v[1] for v in mo_]) + h_ / 60):   # cách dò khác ra một đường nằm sâu hơn hẳn: đó là đáy cục đế đen chứ không phải gốc tiêu (cây 001)
            KHE = mo_; print('lấy đường gốc mờ ở phía trên, bỏ cục đế đen', [v[1] for v in KHE])
        if KHE:
            MO_NHAT = KHE is mo_
            if KHE is mo_: LOE[0] = 1.04   # đế đen ôm sát gốc, không có khe rõ: không cho mép ăn sang đế
            Y_ = int(np.median([v[1] for v in KHE]))
            def doi(im, d):
                z = np.array(im); o_ = np.empty_like(z); o_[:] = z[np.clip(np.arange(len(z)) - d, 0, len(z) - 1)]; return Image.fromarray(o_)
            dd = [Y_ - v[1] for v in KHE]; goc_ = [doi(g, d) for g, d in zip(goc_, dd)]; spin = va_thung([doi(q, d) for q, d in zip(tho, dd)], goc_); q_ = h_ // (800 if KHE is mo_ else 200); KHE = (Y_ - q_, Y_ + q_)   # đường mờ thì đừng dò rộng, sẽ trượt xuống đế
else: spin = [cut(Image.open(big[i]).convert('RGB').crop(box)) for i in idx]
abox = ints(a.khunganh)
def kin(im):   # ảnh chụp: tách nền đôi khi thủng ở đốt tre sẫm màu, lấp mọi chỗ nằm giữa hai mép thân
    z = np.array(cut(im)); m = z[..., 3] > 128; X = np.arange(m.shape[1]); l = np.where(m.any(1), m.argmax(1), 0); r = np.where(m.any(1), m.shape[1] - m[:, ::-1].argmax(1), 0)
    f = (X[None] >= l[:, None]) & (X[None] < r[:, None]) & ~m; z[f, :3] = np.asarray(im)[f]; z[f, 3] = 255; return Image.fromarray(z)
still = [kin(Image.open(p).convert('RGB').crop(abox or None)) for p in a.anh.split(',') if p]

# Đế gần như đứng yên khi xoay: viền đế lấy trung vị 5 hình liền kề, để một hình tách lỗi không làm mất đế
A = np.stack([np.asarray(im.getchannel('A')) for im in spin])
w = np.median((A > 128).sum(2), 0); base = np.where(w > 1.6 * np.median(w[w > 0]))[0]
if base.size:
    y = base[0]; M = np.stack([np.median(A[[(i + d) % N for d in range(-2, 3)], y:], 0) for i in range(N)])
    fixed = [i + 1 for i in range(N) if (np.abs(M[i] - A[i, y:]) > 128).sum() > 300]
    A = A.copy(); A[:, y:] = M
    if fixed: print('đã vá viền đế ở hình', fixed)
    for i in range(N):
        im = goc_[i] if ANH else Image.open(big[idx[i]]).convert('RGB').crop(box); z = np.array(spin[i])
        z[y:, :, :3] = np.asarray(im)[y:]; z[..., 3] = A[i]; spin[i] = Image.fromarray(z)

# 3. Màu: độ sáng theo phân bố của ảnh chụp, sắc độ nhân một hệ số mỗi trục (không chỉnh riêng từng kênh, sẽ ám màu)
def px(ims): return np.concatenate([(lambda z: z[z[..., 3] > 250][:, :3])(np.asarray(im)) for im in ims]).astype(float)
YCC = np.array([[.299, .587, .114], [-.1687, -.3313, .5], [.5, -.4187, -.0813]]); INV = np.linalg.inv(YCC)
if still:
    p, s, r = np.linspace(0, 100, 33), px(spin) @ YCC.T, px(still) @ YCC.T
    curve = np.interp(np.arange(256), np.percentile(s[:, 0], p) + np.arange(33) * 1e-6, np.percentile(r[:, 0], p))
    curve = np.convolve(np.pad(curve, 12, 'edge'), np.ones(25) / 25, 'valid')
    gain = np.clip(r[:, 1:].mean(0) / s[:, 1:].mean(0), .4, 1.4); print('hệ số sắc độ', gain.round(2))
    def tone(im):
        z = np.array(im); c3 = z[..., :3].astype(float) @ YCC.T
        c3[..., 0] = np.interp(c3[..., 0], np.arange(256), curve); c3[..., 1:] *= gain
        z[..., :3] = np.clip(c3 @ INV.T, 0, 255).round(); return Image.fromarray(z)
    spin = [tone(im) for im in spin]

# 4. Dựng thẳng: đế giữ nguyên, thân tiêu xê dịch từng hàng theo độ nghiêng. Xê dịch hàng không phải là xoay: vòng đốt, miệng và gốc còn xiên
# đúng bằng độ nghiêng, cây cong đứng nghiêng tới 15° nên thấy rõ. Vì vậy ghi lại độ nghiêng (nghieng.json) để sach-bong.py, mo-hinh.py xoay về dáng thật
ax = np.array([axis(im) for im in spin]); sm = (lambda v: v) if ANH else lambda v: (np.roll(v, 1) + v + np.roll(v, -1)) / 3
print('nghiêng', np.degrees(np.arctan(ax[:, 0])).round(1).tolist(), 'chân thân lệch', np.ptp(ax[:, 1]).round(1))
K, C, F = sm(ax[:, 0]), sm(ax[:, 1]), np.median(ax[:, 2])
spin = chia(upright, spin, K, [F] * N, C.mean() - C)
print('còn nghiêng nhiều nhất', max(abs(np.degrees(np.arctan(axis(im)[0]))) for im in spin).round(2), 'độ')
still = [upright(im, *axis(im)[::2]) for im in still]

# 5. Bỏ đế: ở chỗ gốc tiêu cắm lên đế, tiêu màu ấm còn đế màu xám
def fit(t, v, deg):   # khớp đa thức, bỏ dần điểm lệch
    ok = np.ones(len(t), bool)
    for _ in range(6):
        p = np.polyfit(t[ok], v[ok], deg); d = np.abs(np.polyval(p, t) - v); ok = d <= max(1.5, 2 * np.median(d))
    return p
def no_base(im, foot=0):
    chi_mat_na = foot; foot = foot or int(axis(im)[2]); z = np.array(im); h, w = z.shape[:2]; al = z[..., 3]
    rgb = np.asarray(im.convert('RGB').filter(ImageFilter.GaussianBlur(h / 700))).astype(float)
    m = (rgb[..., 0] - rgb[..., 2]) / (rgb.max(2) + 25) * (al / 255.)   # độ ấm, chia độ sáng nên đèn mạnh yếu đều như nhau
    e = max(3, h // 280)
    def step(v):   # chênh lệch trung bình e điểm trước và e điểm sau
        c = np.cumsum(np.r_[0, v]); i = np.arange(e, len(v) - e); o = np.zeros(len(v)); o[i] = (c[i] - c[i - e] - c[i + e] + c[i]) / e; return o
    r = np.where(al[foot - h // 50] > 128)[0]; l0, r0 = r[0], r[-1]; mid, half = (l0 + r0) // 2, (r0 - l0) // 2
    # đáy: ở mỗi cột, chỗ độ ấm tụt mạnh nhất; đoán trước bằng các cột giữa
    lo, hi = foot, min(h, foot + h // 14)
    core = np.array([lo + np.where(m[lo:hi, c] > a.nguong)[0].max(initial=0) for c in range(mid - half // 3, mid + half // 3)])
    yb = int(np.median(core)); g = h // 60; cols = np.arange(mid - int(half * .85), mid + int(half * .85))
    bot = np.array([yb - g + step(m[yb - g - e:yb + g + e, c])[e:-e].argmax() for c in cols]); P = fit(cols, bot, 2)
    if P[0] > 0: P = np.array([0, 0, np.median(bot)])
    P[2] -= h / 350   # lùi vào một chút cho khỏi dính vệt đế
    # hai cạnh: ở mỗi hàng, chỗ độ ấm đổi mạnh nhất quanh bề ngang ngay trên đế
    rows = np.arange(foot - h // 50, yb - e); g = h // 80
    left = np.array([l0 - g + step(-m[y, max(0, l0 - g - e):l0 + g + e])[e:-e].argmax() for y in rows])
    right = np.array([r0 - g + step(m[y, r0 - g - e:r0 + g + e])[e:-e].argmax() for y in rows])
    LP, RP = fit(rows, left, 1), fit(rows, right, 1)
    Y, X = np.mgrid[0:h, 0:w].astype(float)
    xl, xr = np.polyval(LP, Y), np.polyval(RP, Y)
    rr = half * .22; c = np.clip(np.maximum(xl + rr - X, X - xr + rr), 0, rr)   # bo tròn hai góc đáy
    inside = np.minimum(np.minimum(X - xl, xr - X), np.polyval(P, X) - (rr - np.sqrt(rr**2 - c**2)) * .7 - Y)
    # gọt nốt vệt đế ở hai góc: ngưỡng riêng từng cột, giữa màu mắt tre và màu đế ngay bên dưới; rồi lấp khe tối
    bead = np.median(m[foot:yb - e, mid - half // 2:mid + half // 2]); under = np.median(m[yb + g // 2:yb + 2 * g], 0)
    under = np.convolve(np.pad(under, 7, 'edge'), np.ones(15) / 15, 'valid')
    warm = m > np.minimum(under + .45 * (bead - under), bead * .9)
    n = 2 * (h // 130) + 1
    W = Image.fromarray((warm * 255).astype('uint8')).filter(ImageFilter.MedianFilter(5)); o_ = np.ones((n, n), np.uint8)
    W = Image.fromarray(cv2.erode(cv2.dilate(np.asarray(W), o_), o_))   # bộ lọc của PIL rất chậm khi n lớn
    W = np.asarray(W.filter(ImageFilter.GaussianBlur(h / 500))) / 255.
    core_in = np.minimum(np.minimum(X - xl, xr - X) - half * .3, np.polyval(P, X) - h / 200 - Y)   # phần lõi luôn giữ
    y0 = foot - h // 50; k = np.clip(inside + .5, 0, 1) * np.maximum(np.clip(W * 2 - .5, 0, 1), np.clip(core_in, 0, 1)); k[:y0] = 1
    if chi_mat_na: return k.astype(np.float32)
    z[..., 3] = (al * k).round(); return Image.fromarray(z)
if a.bo_de:
    ks = chia(khe, spin, [KHE] * N, [kieu] * N) if KHE else []
    if KHE:
        if MO_NHAT:   # đế đen, đường bóng mờ: độ nghiêng đo riêng từng ảnh bị góc tối kéo xiên mãi về một bên, đáy lẹm một góc và lọt một mẩu đế (cây 006, 022). Đáy cưa vuông góc với thân nên lấy theo độ nghiêng của thân, vốn đo rất chắc
            gn = -np.array(K); print('đường gốc mờ, đáy lấy vuông góc với thân: độ nghiêng', [round(float(v[3]), 2) for v in ks], '->', gn.round(2).tolist())
            ks = chia(khe, spin, [KHE] * N, [kieu] * N, [False] * N, [[g] for g in gn])
        print('đường gốc sau khi căn', [v[1] for v in ks]); vg = float(np.median([v[2] for v in ks]))
        spin = [cat_khe(im, v[1], vg, *v[3:]) for im, v in zip(spin, ks)]
        if a.got_de: spin = got_de(spin)
    elif ANH:   # máy và đế đứng yên nên chỗ cắt đáy giống nhau ở mọi góc: lấy ý kiến chung, một góc đoán sai (gốc sẫm như đế) không hỏng hình
        ft = int(np.median([axis(im)[2] for im in spin])); z_ = [np.array(im) for im in spin]; h = len(z_[0]); d_ = []
        for z in z_:   # gốc hơi cong nên đảo qua lại khi xoay: xếp các góc trùng tâm trước khi so
            m = z[ft - h // 30:ft - h // 100, :, 3] > 128; d_.append(np.median(m.argmax(1) + m.shape[1] - m[:, ::-1].argmax(1)) / 2)
        d_ = np.round(np.array(d_) - np.mean(d_)).astype(int)
        ks = chia(no_base, spin, [ft] * N)
        day_ = np.median([np.where((q > .5).any(1))[0][-1] for q in ks]); print('đáy', int(day_), 'giới hạn', ft + h // 14)
        if day_ > ft + h // 14 - h // 200: raise SystemExit('Không tách được gốc tiêu khỏi đế: hai thứ quá giống màu. Đổi đế màu khác rồi chụp lại.')   # dò tới hết vùng tìm mà vẫn chưa thấy đế
        kc = np.median([np.roll(q, -d, 1) for q, d in zip(ks, d_)], 0); print('gốc đảo', d_.tolist())
        for z, d in zip(z_, d_): z[..., 3] = (z[..., 3] * np.roll(kc, d, 1)).round()
        spin = [Image.fromarray(z) for z in z_]
    else: spin = chia(no_base, spin)
    still = [no_base(im) for im in still]

# 6. Cắt sát, cùng một khung cho mọi góc
def lien(im):   # bỏ mảnh vụn rời khỏi thân, để khung không bị rộng ra
    z = np.array(im); n, lb, st, _ = cv2.connectedComponentsWithStats((z[..., 3] > 40).astype('uint8'))
    if n > 2: z[(lb > 0) & (lb != 1 + st[1:, 4].argmax()), 3] = 0
    return Image.fromarray(z)
if ANH: spin = [lien(im) for im in spin]
bb = np.array([im.getchannel('A').point(lambda v: 255 * (v > 40)).getbbox() for im in spin])
b = (max(0, bb[:, 0].min() - 8), max(0, bb[:, 1].min() - 8), min(spin[0].width, bb[:, 2].max() + 8), min(spin[0].height, bb[:, 3].max() + 8))
k = min(1.5, 1600 / (b[3] - b[1]))
if ANH and a.nguoc: spin = spin[:1] + spin[:0:-1]; K = np.r_[K[:1], K[:0:-1]]
if a.lon:
    os.makedirs(a.lon, exist_ok=True); json.dump(dict(k=[float(v) for v in K], chan=float(F - b[1]), x=float(C.mean() - b[0])), open(a.lon + '/nghieng.json', 'w'))   # độ nghiêng từng hình, hàng chân thân, tâm chân thân
    for i, im in enumerate(spin, 1): im.crop([int(v) for v in b]).save(f'{a.lon}/{i:02d}.png')
for i, im in enumerate([] if ANH else spin, 1):
    im = im.crop([int(v) for v in b]); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    im.save(f'{out}/{i:02d}.webp', quality=86, method=6)
for i in ints(a.giu):
    im = still[i - 1]; b2 = im.getchannel('A').point(lambda v: 255 * (v > 40)).getbbox()
    im.crop((b2[0] - 8, b2[1] - 8, b2[2] + 8, b2[3] + 8)).save(f'{out}/anh-{i}.webp', quality=90, method=6)
print('xong', out, [int(v) for v in bb[:, 3]])
