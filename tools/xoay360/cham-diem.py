"""Chấm chất lượng ảnh 360 và mô hình đã dựng. Mỗi phép đo ứng với một kiểu lỗi đã từng phải sửa bằng tay (docs/06-anh-360.md).

  python3 tools/xoay360/cham-diem.py [SỐ HIỆU ...] [--ra assets/360] [--so THƯ_MỤC_CŨ] [--json tệp.json]

Bỏ trống số hiệu: chấm mọi cây. --so: đặt cạnh bản khác, chỉ ra chỗ tốt lên và kém đi. Máy chỉ thấy lỗi đo được;
chữ tên, vân, lỗ bấm và mặt cắt vẫn phải nhìn bằng mắt.
"""
import argparse, io, json, os, struct, sys
from concurrent.futures import ProcessPoolExecutor
import cv2
import numpy as np
from PIL import Image

LUM = np.array([.2126, .7152, .0722]); CAO = 1200   # đo trên bản cao 1200 cho nhanh
# tên: (giải thích, ngưỡng xem lại, ngưỡng hỏng). Đặt theo 25 cây đã xem bằng mắt ngày 28/12/2026
PHEP = {
    'soc':    ('vệt sáng dọc thân, sáng hơn hai bên %; tre có vết trầy sáng thật cũng bị tính', 8, 1e9),
    'loa':    ('loá trắng xanh ở miệng, % vùng miệng ở góc nặng nhất', 12, 45),
    'day':    ('mẩu đế hay nền dính ở đáy, % vùng đáy ở góc nặng nhất so với phần ngay trên', 8, 1e9),
    'thuon': ('đáy thu tròn lại như hòn đá kê, đế có thể còn dính, % bề ngang mất đi', 40, 1e9),
    'truc':   ('thân lắc khi xoay, điểm ảnh trên 2400', 4, 12),
    'cao':    ('ngọn hoặc đáy nhảy khi xoay, điểm ảnh trên 2400', 8, 24),
    'nhay':   ('sáng tối nhấp nháy giữa hai góc liền nhau, %', 3, 9),
    'vun':    ('mảnh vụn rời quanh thân, điểm ảnh', 40, 800),
    'toi':    ('ảnh thiếu sáng: độ sáng phần sáng của thân (thấp là tối)', -.30, -.12),
}

def lin(a): return (a / 255.) ** 2.2
def dieu_hoa(v, n=2):   # vật cứng xoay đều thì mọi số đo đi theo hình sin của góc; phần dư là lỗi dựng
    t = np.arange(len(v)) / len(v) * 2 * np.pi; A = np.stack([np.ones(len(v))] + [f(k * t) for k in range(1, n + 1) for f in (np.cos, np.sin)], 1)
    return v - A @ np.linalg.lstsq(A, v, rcond=None)[0]

def glb(f):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; js = json.loads(b[20:20 + n]); B = b[28 + n:]; v = js['bufferViews'][js['images'][0]['bufferView']]
    return js, Image.open(io.BytesIO(B[v.get('byteOffset', 0):][:v['byteLength']])).convert('RGB'), len(b)

def mo_doc(a, k):   # trung bình trượt theo chiều dọc
    c = np.cumsum(np.concatenate([np.repeat(a[:1], k + 1, 0), a, np.repeat(a[-1:], k, 0)]), 0); return (c[2 * k + 1:] - c[:-2 * k - 1]) / (2 * k + 1)

def do_soc(im):
    """Vân trải 1024 x 2048: gờ sáng hẹp (dưới 9 độ), liền một mạch dọc thân, sáng hơn hai bên bao nhiêu phần trăm ở chỗ nặng nhất.
    Vân tre có cả gờ sáng lẫn rãnh sẫm, bóng đèn chỉ có gờ sáng, nên lấy phần sáng trừ phần sẫm."""
    a = lin(np.asarray(im.crop((0, 0, 1024, 2048)).resize((512, 1024), Image.BOX)).astype(float))[40:860]; y = mo_doc(np.log(a @ LUM + .004), 5); w = 6
    sw = lambda x, k, f, ax: f(np.lib.stride_tricks.sliding_window_view(x, k, ax), -1)
    def go(y):
        p = np.concatenate([y[:, -2 * w:], y, y[:, :2 * w]], 1); g = np.exp(y - sw(sw(p, 2 * w + 1, np.min, 1), 2 * w + 1, np.max, 1)) - 1
        g = np.maximum(np.maximum(g, np.roll(g, 1, 1)), np.roll(g, -1, 1)); return np.percentile(sw(g, 70, lambda x, ax: np.percentile(x, 15, axis=ax), 0), 99.9) * 100   # vệt được lệch một cột
    return float(max(0, go(y) - go(-y)))

def cham(d):
    """-> (số đo, lỗi thiếu tệp)"""
    thieu = [f for f in [f'{i:02d}.webp' for i in range(1, 37)] + ['anh-1.webp', 'mo-hinh.glb'] if not os.path.exists(f'{d}/{f}')]
    if thieu: return {}, ['thiếu ' + ', '.join(thieu[:4])]
    loi, do = [], {}; ims = []; co = set()
    for i in range(1, 37):
        im = Image.open(f'{d}/{i:02d}.webp').convert('RGBA'); co.add(im.size); ims.append(np.asarray(im.resize((round(im.width * CAO / im.height), CAO), Image.BOX)))
    if len(co) > 1: loi.append(f'các góc không cùng cỡ {sorted(co)}'); return do, loi
    Z = np.stack(ims); A = Z[..., 3] > 128; H, W = A.shape[1:]; k2 = 2400 / CAO; co_hang = A.any(2)
    if not co_hang.any(1).all(): return do, ['có góc trống']
    tren, duoi = co_hang.argmax(1), H - 1 - co_hang[:, ::-1].argmax(1); do['cao'] = float(max(np.abs(dieu_hoa(tren.astype(float), 4)).max(), np.abs(dieu_hoa(duoi.astype(float), 4)).max()) * k2)
    if A[:, :, 0].any() or A[:, :, -1].any(): loi.append('thân chạm mép khung, có thể bị cụt')
    y_ = np.linspace(tren.max() + 40, duoi.min() - 120, 9).astype(int); L, R = A[:, y_].argmax(2), W - 1 - A[:, y_, ::-1].argmax(2)
    do['truc'] = float(np.max([np.abs(dieu_hoa((L + R)[:, i] / 2.)).max() for i in range(9)]) * k2)
    vun = 0
    for a in A[::3]:   # phần không nối với thân: hàng nào cũng chỉ được có một khúc liền
        bat = (np.diff(np.pad(a, ((0, 0), (1, 0))).astype(int), axis=1) == 1).sum(1); x = np.flatnonzero(bat > 1); x = x[(x > tren.max() + 60) & (x < duoi.min() - 150)]
        for r in x: e = np.flatnonzero(np.diff(np.r_[0, a[r].astype(int), 0])); d_ = e[1::2] - e[::2]; vun += int(d_.sum() - d_.max())
    do['vun'] = float(vun * k2 * k2 / 12)
    X = lin(Z[..., :3].astype(float)); Y = X @ LUM; than = A & (np.arange(H)[None, :, None] > H * .08) & (np.arange(H)[None, :, None] < H * .85)
    am = (X[..., 0] - X[..., 2]) / (X[..., 0] + .004); m = np.array([np.log(Y[k][than[k]] + .003).mean() for k in range(36)]); do['nhay'] = float(np.abs(m - (np.roll(m, 1) + np.roll(m, -1)) / 2).max() * 100)
    do['toi'] = -float(np.percentile(Y[than], 95) ** (1 / 2.2)); g = np.median((R - L)) / 2; md = np.array([[np.median(Y[k][than[k]]), np.median(am[k][than[k]])] for k in range(36)])
    loa, day = [], []
    for k in range(36):
        v = slice(tren[k] + 2, tren[k] + 2 + int(1.1 * g)); q = A[k, v]; loa.append(((Y[k, v] > md[k, 0] * 1.35) & (am[k, v] < md[k, 1] - .28) & q).sum() / max(q.sum(), 1))
        v = slice(duoi[k] - int(.25 * g), duoi[k]); q = A[k, v]; u = slice(duoi[k] - int(g), v.start); day.append(((Y[k, v] > np.percentile(Y[k, u][A[k, u]], 90) * 1.8 + .008) & q).sum() / max(q.sum(), 1))
    do['loa'] = float((max(loa) - np.median(loa) * .5) * 100); do['day'] = float(max(day) * 100)
    ngang = lambda k, r: float(np.median(A[k, max(0, duoi[k] - int(r * g) - 2):duoi[k] - int(r * g) + 3].sum(1)))
    do['thuon'] = float(np.median([1 - ngang(k, .22) / max(1, ngang(k, 1.6)) for k in range(36)]) * 100)
    js, van, nang = glb(f'{d}/mo-hinh.glb'); do['soc'] = do_soc(van); hd = js.get('extras', {}).get('haiDau', {})
    if nang > 5e6: loi.append('mô hình nặng quá 5 MB')
    if 'mieng' not in hd or 'goc' not in hd: loi.append('chưa có mặt cắt miệng, đáy')
    elif 'long' not in hd: loi.append('chưa nhìn suốt được lòng ống')
    return {k: round(v, 3) for k, v in do.items()}, loi

def muc(k, v): return 2 if v >= PHEP[k][2] else 1 if v >= PHEP[k][1] else 0
def ghi_chu(do, loi=()):   # câu ngắn để đưa vào bảng tính; rỗng nếu ổn
    return '; '.join(list(loi) + [PHEP[k][0].split(',')[0].split(':')[0] for k in do if muc(k, do[k])])
def kem_di(moi, cu):
    """Các mặt bản mới kém bản cũ rõ rệt: sang mức nặng hơn và tệ hơn ít nhất một phần tư ngưỡng."""
    return [k for k in moi if k in cu and muc(k, moi[k]) > muc(k, cu[k]) and moi[k] - cu[k] > .25 * abs(PHEP[k][1])]
def khac_dang(moi, cu):
    """Dáng hai bộ khác nhau bao nhiêu phần (bề ngang theo chiều cao, 4 góc). Cùng bộ ảnh mà quá 0.02 là đường gốc bị nhận khác đi:
    có thể là sửa đúng (001 bỏ được đế đá, 0.048), cũng có thể cắt mất củ rễ mà các phép đo khác lại báo tốt hơn (135). Phải nhìn bằng mắt."""
    def bong(d):
        r = []
        for k in (1, 10, 19, 28):
            m = cv2.imread(f'{d}/{k:02d}.webp', cv2.IMREAD_UNCHANGED)[..., 3] > 128; y = np.where(m.any(1))[0]; w = m[y[0]:y[-1] + 1].sum(1) / len(y); r.append(np.interp(np.linspace(0, 1, 400), np.linspace(0, 1, len(w)), w))
        return np.array(r)
    a, b = bong(moi), bong(cu); return float(np.abs(a - b).mean() / b.mean())

if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); ap.add_argument('so', nargs='*', type=int); ap.add_argument('--ra', default='assets/360'); ap.add_argument('--so', dest='cu', default=''); ap.add_argument('--json', default=''); a = ap.parse_args()
    ds = [f'{n:03d}' for n in a.so] or sorted(x for x in os.listdir(a.ra) if x.isdigit() and os.path.exists(f'{a.ra}/{x}/01.webp'))
    with ProcessPoolExecutor(min(4, os.cpu_count() or 1)) as p:
        kq = list(p.map(cham, [f'{a.ra}/{d}' for d in ds])); cu = list(p.map(cham, [f'{a.cu}/{d}' for d in ds])) if a.cu else [None] * len(ds)
    print('cây  ' + ' '.join(f'{k:>8}' for k in PHEP) + '   (* xem lại, ! hỏng)')
    for d, (v, l), c in zip(ds, kq, cu):
        print(d, ' ' + ' '.join(f"{v[k]:7.2f}{' *!'[muc(k, v[k])]}" if k in v else '       -' for k in PHEP), ' ', '; '.join(l))
        if c and c[0]: print('  cũ ' + ' '.join(f"{c[0][k]:7.2f}{' *!'[muc(k, c[0][k])]}" for k in PHEP), '  kém đi: ' + ', '.join(kem_di(v, c[0])) if kem_di(v, c[0]) else '', f'  DÁNG KHÁC {k_:.1%}, phải xem bằng mắt' if (k_ := khac_dang(f'{a.ra}/{d}', f'{a.cu}/{d}')) > .02 else '')
    if a.json: json.dump({d: dict(do=v, loi=l) for d, (v, l) in zip(ds, kq)}, open(a.json, 'w'), ensure_ascii=False, indent=1)
    sys.exit(1 if any(muc(k, x) == 2 for v, _ in kq for k, x in v.items()) else 0)
