"""12 ảnh quanh cây tiêu -> 36 góc xoay + mô hình Phòng 3D, chạy một lệnh.

  pip install rembg onnxruntime pillow pillow-heif numpy opencv-python-headless
  python3 tools/xoay360/lam-anh.py THU_MUC_ANH SO_HIEU [--mieng ...] [--goc ...]

Cách chụp
  - Bàn xoay chia 12 vạch, mỗi vạch một ảnh, xoay một chiều. Máy và đèn đứng yên cả vòng.
  - Ảnh số 1: hàng lỗ bấm quay thẳng vào máy. Các ảnh xếp theo tên tệp.
  - Cây tiêu đứng dọc, cao gần kín khung hình. Dùng ảnh gốc (lấy từ Drive), không dùng ảnh gửi qua chat.
  - Thư mục chỉ có 12 ảnh này; ảnh hai đầu để riêng và truyền qua --mieng, --goc: chỉ ghi tên tệp
    thì tự tìm vòng (hàng lỗ bấm hướng lên trên ảnh), hoặc ghi rõ toạ độ như trong mo-hinh.py.

Kết quả ở assets/360/<số>/: 01.webp … 36.webp, anh-1.webp (chính diện), mo-hinh.glb.
"""
import argparse, json, os, re, shutil, subprocess, sys, tempfile
ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument('--lo', action='append', default=[], help='chỉ tay một lỗ bấm: hàng,độ,bán kính[,độ dẹt], xem sach-bong.py'); ap.add_argument('anh'); ap.add_argument('so', type=int); ap.add_argument('--ra', default='assets/360')
ap.add_argument('--khung', default='', help='X0,Y0,X1,Y1 quanh cây tiêu và đế; bỏ trống thì tự tìm')
ap.add_argument('--giu-de', action='store_true', help='không xoá đế'); ap.add_argument('--mau', default='', help='ảnh tách nền để lấy màu; thường không cần')
ap.add_argument('--mat', default='0', help='xem mo-hinh.py; 0 khi ảnh số 1 chụp chính diện hàng lỗ bấm')
ap.add_argument('--got-de', action='store_true', help='xem xoay.py')
ap.add_argument('--cao', default='2400'); ap.add_argument('--mieng', default=''); ap.add_argument('--goc', default='')
ap.add_argument('--dau', nargs='+', default=[], help='mọi ảnh trong thư mục "Hai đầu" theo thứ tự chụp, kể cả ảnh nhìn suốt ống: tự chọn 2 ảnh nét làm miệng và gốc')
ap.add_argument('--lon', default='', help='thư mục 12 hình đã tách nền sẵn (xoay.py --lon): bỏ qua bước tách nền')
ap.add_argument('--dau-cu', default='', help='mô hình .glb cũ của cây: giữ nguyên hai mặt cắt đã chỉnh, chỉ dựng lại thân'); a = ap.parse_args()
# Cây cần tuỳ chọn riêng thì ghi ở rieng.json, để lần dựng lại nào cũng như nhau
try: RIENG = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'rieng.json'))).get(str(a.so), {})
except OSError: RIENG = {}
a.got_de = a.got_de or RIENG.get('got_de', False)
RO = {}   # độ rõ của viền ngoài tìm được ở mỗi ảnh
def tim_vong(f):
    """Ảnh chụp thẳng một đầu tiêu -> 'ảnh,tâm và bán kính ngoài,tâm và bán kính lòng ống,90'; không chắc thì trả về rỗng."""
    import cv2, numpy as np
    from PIL import Image, ImageOps
    try: import pillow_heif; pillow_heif.register_heif_opener()
    except ImportError: pass
    im = ImageOps.exif_transpose(Image.open(f)).convert('RGB'); k = 1400 / max(im.size); z = np.asarray(im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)).astype(np.float32)
    g = cv2.GaussianBlur(z.mean(2), (0, 0), 1.5); am = cv2.GaussianBlur((z[..., 0] - z[..., 2]) / (z.max(2) + 25), (0, 0), 1.5); H, W = g.shape; t = np.linspace(0, 2 * np.pi, 120, endpoint=False); sn, cs = np.sin(t), np.cos(t)
    def vong(A, x, y, r): return A[(y + r * cs).round().astype(int).clip(0, H - 1), (x + r * sn).round().astype(int).clip(0, W - 1)]
    # lòng ống: vòng tối, viền ngay ngoài sáng và ấm màu tre ở mọi phía
    tot = (0, None)
    c0 = cv2.HoughCircles(g.clip(0, 255).astype(np.uint8), cv2.HOUGH_GRADIENT, 1.5, 12, param1=90, param2=28, minRadius=16, maxRadius=260)
    for x, y, r in ([] if c0 is None else c0[0][:200]):
        for q in np.geomspace(16, max(r * 1.1, 17), 30):   # mỗi tâm thử mọi bán kính
            ngoai, trong = vong(g, x, y, q * 1.13), vong(g, x, y, q * .82)
            d = np.percentile(ngoai - trong, 15); w = np.percentile(vong(am, x, y, q * 1.15), 15)
            if w > .16 and np.median(trong) < 75 and d * np.sqrt(q) > tot[0]: tot = (d * np.sqrt(q), (x, y, q))
    if not tot[1]: return ''
    def tinh(x, y, r, lo, hi, buoc, dau):   # chỉnh tâm, bán kính để viền nét nhất
        best = (-1e9, None)
        for R in np.arange(lo, hi, buoc):
            for ox in np.arange(-.12, .121, .03) * r:
                for oy in np.arange(-.12, .121, .03) * r:
                    d = np.abs(np.stack([vong(z[..., c], x + ox, y + oy, R * 1.03) - vong(z[..., c], x + ox, y + oy, R * .97) for c in range(3)])).sum(0) if not dau else vong(g, x + ox, y + oy, R * 1.05) - vong(g, x + ox, y + oy, R * .95)
                    v = np.percentile(d, 35)
                    if v > best[0]: best = (v, (x + ox, y + oy, R))
        return best
    x, y, r = tot[1]; _, (x, y, r) = tinh(x, y, r, r * .9, r * 1.12, max(1, r * .02), True); v, (X, Y, R) = tinh(x, y, r, r * 1.4, r * 3.7, max(1, r * .03), False)
    RO[f] = float(v)
    return ','.join([f, *(f'{q / k:.0f}' for q in (X, Y, R, x, y, r)), '90']) if v > 25 and X - R > 0 and Y - R > 0 and X + R < W and Y + R < H else ''
def chon_dau(fs):
    """Ảnh trong "Hai đầu" lẫn cả ảnh nhìn suốt ống -> 2 ảnh lấy nét vào mặt cắt, giữ thứ tự chụp; không chắc thì trả về rỗng."""
    import cv2, numpy as np
    from PIL import Image, ImageOps
    try: import pillow_heif; pillow_heif.register_heif_opener()
    except ImportError: pass
    if len(fs) <= 2: return fs if len(fs) == 2 else []
    def phong(f):   # nét vào mặt cắt thì phông phía sau nhoè hẳn; nét vào đầu kia của ống thì phông rõ
        im = ImageOps.exif_transpose(Image.open(f)).convert('L'); k = 1400 / max(im.size); g = np.asarray(im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)).astype(np.float32)
        return np.percentile(np.abs(cv2.GaussianBlur(g, (0, 0), 2) - cv2.GaussianBlur(g, (0, 0), 5))[:len(g) // 4], 90)
    xs = [f for f in fs if phong(f) < 2]
    if len(xs) > 2:   # ảnh lấy nét vào giữa lòng ống: phông cũng nhoè, nhưng viền ngoài của mặt cắt không rõ
        for f in xs: tim_vong(f)
        r = sorted(xs, key=lambda f: -RO.get(f, 0)); xs = [f for f in xs if f in r[:2]] if RO.get(r[2], 0) < RO.get(r[1], 0) / 2 else []
    return xs if len(xs) == 2 else []
if a.dau and not a.mieng and not a.goc:
    d_ = chon_dau(a.dau); print('ảnh hai đầu:', *(os.path.basename(x) for x in d_ or ['(không chọn được 2 ảnh nét)']))
    if d_: a.mieng, a.goc = d_
for t_ in ('mieng', 'goc'):
    v_ = getattr(a, t_)
    if v_ and not re.search(r',[\d.]+,(\?|-?[\d.]+)$', v_): v_ = tim_vong(v_); print('vòng tìm được ở', t_, v_.split(',')[1:] or '(không rõ, bỏ qua)'); setattr(a, t_, v_)
if a.mieng and a.goc and ',' in a.mieng and ',' in a.goc:   # gốc tiêu dày thành hơn miệng: đưa nhầm thứ tự thì đổi lại; hai đầu dày gần bằng nhau (cây 25) thì tin thứ tự chụp
    day = lambda v: float(v.split(',')[-2]) / float(v.split(',')[-5])
    if day(a.mieng) < day(a.goc) - .04: a.mieng, a.goc = a.goc, a.mieng; print('đổi lại miệng và gốc')
def giu_mieng(cu, moi, ds, cao):
    """Miệng đã sửa tay ở vài góc: lấy lại phần đó từ bộ ảnh cũ. Chỉ làm khi hai bộ trùng khít (cùng cỡ, cùng viền)."""
    import cv2, numpy as np; xong = []
    for k in ds:
        p, q = (cv2.imread(f'{x}/{k:02d}.webp', cv2.IMREAD_UNCHANGED) for x in (cu, moi))
        if p is None or p.shape != q.shape: continue
        m = q[..., 3] > 128; t = int(m.any(1).argmax()); r = int(np.median(m[t + 60:t + 200].sum(1))); v = slice(max(0, t - 6), t + int(r * cao))
        if ((p[v][..., 3] > 128) != m[v]).sum() > .02 * m[v].sum(): continue
        w = np.clip((t + r * cao - np.arange(len(q))) / (r * .08), 0, 1)[:, None, None]; cv2.imwrite(f'{moi}/{k:02d}.webp', (q * (1 - w) + p * w).round().astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 90]); xong.append(k)
    print('giữ phần miệng đã sửa tay ở góc', xong, '' if len(xong) == len(ds) else 'CÒN LẠI KHÔNG KHỚP, xem lại miệng')
D = os.path.dirname(os.path.abspath(__file__)); tam = tempfile.mkdtemp(prefix='tieu-')
def chay(ten, *v): print('==', ten, flush=True); subprocess.run([sys.executable, '-W', 'ignore', os.path.join(D, ten), *v], check=True)
them = lambda **k: [x for n, v in k.items() if v for x in ('--' + n, v)]
try:
    if RIENG.get('anh_dau', 1) > 1 and not a.lon:   # ảnh số 1 không chính diện: bắt đầu vòng từ ảnh khác, vẫn giữ chiều xoay
        import glob; f_ = sorted(f for f in glob.glob(os.path.join(a.anh, '*')) if os.path.isfile(f)); n_ = RIENG['anh_dau'] - 1; doi = os.path.join(tam, 'xep'); os.mkdir(doi)
        for i, f in enumerate(f_[n_:] + f_[:n_]): shutil.copy(f, os.path.join(doi, f'{i + 1:02d}{os.path.splitext(f)[1]}'))
        a.anh = doi; print('bắt đầu vòng từ ảnh thứ', n_ + 1)
    if a.lon: shutil.copytree(a.lon, tam, dirs_exist_ok=True)
    else: chay('xoay.py', a.anh, str(a.so), '--lon', tam, '--ra', a.ra, *them(khung=a.khung), *([] if a.giu_de else ['--bo-de']), *(['--got-de'] if a.got_de else []), *([f"--vung-goc={RIENG['vung_goc']}"] if RIENG.get('vung_goc') else []))
    chay('sach-bong.py', tam, str(a.so), '--ra', a.ra, '--cao', a.cao, '--van', f'{tam}/van.npz', *them(mau=a.mau), *[f'--lo={v}' for v in a.lo or RIENG.get('lo', [])], *[f'--khong-lo={v}' for v in RIENG.get('khong_lo', [])], *(['--got-canh'] if RIENG.get('got_canh') else []))
    d = os.path.join(a.ra, f'{a.so:03d}')
    if a.dau_cu and 'giu_mieng' in RIENG: giu_mieng(os.path.dirname(a.dau_cu), d, RIENG['giu_mieng'], RIENG.get('cao_mieng', .5))
    shutil.copy(f'{d}/01.webp', f'{d}/anh-1.webp')
    chay('mo-hinh.py', str(a.so), '--ra', a.ra, '--mat', a.mat, '--van', f'{tam}/van.npz', *them(mieng=a.mieng, goc=a.goc))
    # hai mặt cắt nét cho khung xem ở trang hồ sơ; hỏng thì vẫn còn mặt cắt mo-hinh.py vừa dựng
    dau = {}
    for t_ in ('mieng', 'goc'):
        if ',' in getattr(a, t_): f_, X_, Y_, R_, *_, do_ = getattr(a, t_).rsplit(',', 7); dau[t_] = ','.join([f_, X_, Y_, R_, R_, '90' if do_ == '?' else do_])
    if dau:
        try: chay('hai-dau.py', str(a.so), '--ra', a.ra, *them(**dau))
        except subprocess.CalledProcessError: print('không làm được mặt cắt nét, giữ mặt cắt thường')
    if a.dau_cu: chay('hai-dau.py', str(a.so), '--ra', a.ra, '--giu', a.dau_cu)
finally: shutil.rmtree(tam, ignore_errors=True)
