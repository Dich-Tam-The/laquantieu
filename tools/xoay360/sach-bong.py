"""Khử vết bóng đèn và làm nét 36 góc xoay.

  pip install opencv-python-headless
  python3 tools/xoay360/xoay.py ... --lon THU_MUC      (36 hình cỡ gốc, hoặc 12 ảnh chụp)
  python3 tools/xoay360/sach-bong.py THU_MUC SO_HIEU [--ra assets/360] [--cao 2400]

Đèn và máy đứng yên còn tiêu xoay, nên vết bóng nằm cố định trên khung hình, vân tre thì di chuyển. Ở mỗi chỗ của
khung hình, màu chụp = độ sáng đèn x màu tre + bóng; so nhiều góc với nhau thì tách được bóng ra.
Mỗi điểm trên thân sau đó gộp từ nhiều góc nhìn nên nét và ít nhiễu hơn một khung hình.
"""
import argparse, glob, json, os
from concurrent.futures import ThreadPoolExecutor
import cv2, numpy as np
ap = argparse.ArgumentParser(); ap.add_argument('vao'); ap.add_argument('so', type=int); ap.add_argument('--ra', default='assets/360')
ap.add_argument('--lo', action='append', default=[], help='hàng,độ,bán kính[,độ dẹt]: chỉ tay một lỗ bị đèn rọi gần kín mà máy không tự nhận chắc được; hàng, độ như dòng "nhận miệng" in ra'); ap.add_argument('--khong-lo', action='append', default=[], help='hàng,độ: chỗ máy nhận nhầm là lỗ (đốm da nâu, vết cháy), bỏ đi'); ap.add_argument('--got-canh', action='store_true', help='mảnh đá kê còn dính nhô ra một bên gốc: cắt theo mép bên kia của ảnh chụp đối diện'); ap.add_argument('--cao', type=int, default=2400); ap.add_argument('--net', type=float, default=1.0); ap.add_argument('--ne', type=float, default=3, help='né chỗ dính bóng mạnh cỡ nào'); ap.add_argument('--thu', default=''); ap.add_argument('--mau', default='', help='ảnh tách nền không bóng (anh-1.webp) để lấy màu'); ap.add_argument('--van', default='', help='ghi vân sạch và hình học ra tệp .npz cho mo-hinh.py'); a = ap.parse_args()
ds = sorted(glob.glob(a.vao + '/[0-9]*.png')); N, TAU = len(ds), 2 * np.pi; RA = 36; cv2.setNumThreads(1); pool = ThreadPoolExecutor(os.cpu_count()); moi = lambda f: list(pool.map(f, range(N)))
try: NG = json.load(open(a.vao + '/nghieng.json')); KN_, CHAN, TAMX = np.array(NG['k']), NG['chan'], NG['x']   # độ nghiêng lúc chụp mà xoay.py đã xê dịch hàng đi (hình cũ không có tệp này: coi như đứng thẳng)
except OSError: KN_, CHAN, TAMX = np.zeros(N), 0., None
raw = [cv2.imread(f, cv2.IMREAD_UNCHANGED) for f in ds]; assert N >= 8, 'cần ít nhất 8 hình'
Z = np.stack(raw).astype(np.float32) / 255; AL = Z[..., 3]; I = Z[..., :3] ** 2.2; H, W = AL.shape[1:]
def got_canh():
    """Hai ảnh chụp đối diện (cách nhau nửa vòng) thấy cùng một mép thân, lật trái phải. Ở sát gốc, mép nào nhô hơn mép ấy của ảnh đối diện là đá kê còn sót: cắt đi."""
    b = AL > .5; day = np.array([np.where(x.any(1))[0][-1] for x in b]); cao = int(.05 * H); e = np.zeros((N, 2, cao)); tr = np.zeros((N, cao)); x_ = np.arange(W); tong = 0
    for k in range(N):
        y = np.arange(day[k] - 4 * cao, day[k] + 1); l, r = b[k][y].argmax(1), W - 1 - b[k][y][:, ::-1].argmax(1); d = slice(0, len(y) - cao - 1); q = np.polyfit(y[d], (l + r)[d] / 2, 1); g = day[k] - np.arange(cao)
        tr[k] = np.polyval(q, g); e[k] = tr[k] - l[::-1][:cao], r[::-1][:cao] - tr[k]
    for k in range(N):
        doi = np.stack([cv2.dilate(v[:, None].astype(np.float32), np.ones((9, 1)))[:, 0] for v in e[(k + N // 2) % N][::-1]]) * 1.03 + 1; g = day[k] - np.arange(cao)
        ngoai = (x_[None] < (tr[k] - doi[0])[:, None]) | (x_[None] > (tr[k] + doi[1])[:, None]); cu = b[k][g] & ngoai; tong += cu.sum(); Z[k][g] = np.where(ngoai[..., None], 0, Z[k][g])
    print('gọt cạnh gốc theo ảnh đối diện:', int(tong), 'điểm ảnh')
if a.got_canh and N % 2 == 0: got_canh()
B = AL > .5; UP = 2 if H < 3000 else 1; q_ = 2 // UP                                       # vân trải gấp đôi độ mịn theo chiều dọc

# Hình học: tâm và bán kính từng hàng, làm mượt theo hàng
L = np.where(B.any(2), B.argmax(2), np.nan); R = np.where(B.any(2), W - 1 - B[:, :, ::-1].argmax(2), np.nan)
full = np.isfinite(L).all(0); ya, yb = np.where(full)[0][[0, -1]]
for k in range(N):   # sát miệng hay dính sợi thừa của bước tách nền: mép ở đó lấy theo đường thẳng của đoạn ngay dưới
    t_ = int(np.where(np.isfinite(L[k]))[0][0]); g_ = int(np.nanmedian((R - L)[k]) / 2); y_ = np.arange(t_ + g_ // 2, min(H, t_ + 4 * g_)); tr_ = np.arange(t_, t_ + g_ // 2)
    for e in (L, R):
        v = e[k][y_]; o = np.isfinite(v)
        for _ in range(4): q = np.polyfit(y_[o], v[o], 1); d = np.abs(np.polyval(q, y_) - v); o = d <= max(1.5, 2 * np.nanmedian(d))
        e[k][tr_] = np.polyval(q, tr_)
C = (L + R) / 2; G = np.nanmedian((R - L + 1) / 2, 0)
C = np.stack([np.interp(np.arange(H), np.where(np.isfinite(c))[0], c[np.isfinite(c)]) for c in C]).astype(np.float32)
C = np.stack([cv2.GaussianBlur(c[:, None], (1, 31), 6)[:, 0] for c in C])
G = np.interp(np.arange(H), np.where(np.isfinite(G))[0], G[np.isfinite(G)]).astype(np.float32); G = cv2.GaussianBlur(cv2.medianBlur(G[:, None], 5), (1, 5), 1)[:, 0]

# Trải từng hình ra theo góc: cột = góc so với chính diện
TM = 72; PD = 2; nt = 2 * TM * PD + 1; th = np.radians(np.linspace(-TM, TM, nt)); Yt = np.arange(H * UP, dtype=np.float32) / UP
HA = np.arange(H, dtype=np.float32); DY = np.zeros((N, H), np.float32); GK = np.repeat(G[None], N, 0)   # DY: mỗi ảnh nằm lệch bao nhiêu hàng so với thân thật; GK: bán kính riêng từng ảnh
VA, VB = np.zeros((2, H), np.float32)   # máy nhìn chếch: vòng đốt trong ảnh võng VA (điểm ảnh) ở giữa so với hai mép, và nghiêng ngang VB
def trai(im, k, flow=None, inter=cv2.INTER_CUBIC):
    va, vb = (np.interp(Yt, HA, v)[:, None] for v in (VA, VB)); Y = (Yt + np.interp(Yt, HA, DY[k]))[:, None] + va * (np.cos(th) - 1)[None] + vb * np.sin(th)[None]
    X = np.interp(Y, HA, C[k]) + (np.interp(Y, HA, GK[k]) - .7) * np.sin(th)[None]; Y = Y.astype(np.float32)
    return cv2.remap(im, X.astype(np.float32), Y.astype(np.float32), inter, borderMode=cv2.BORDER_REPLICATE)
P = np.stack(moi(lambda k: trai(I[k], k))).clip(0, 1); V = np.stack(moi(lambda k: trai(AL[k], k, inter=cv2.INTER_LINEAR)))

# Bước góc giữa hai hình, đo từ vân
# (trừ trung bình 36 hình: phần đứng yên chính là bóng đèn, để lại sẽ kéo lệch phép đo)
def van():
    lum = np.log(P.mean(3) + .03); lum -= lum.mean(0); return lum - np.stack(moi(lambda k: cv2.blur(lum[k], (61, 61))))
hp = van()
def do_buoc(thu):   # độ khớp và bước góc giữa các hình liền nhau, theo thứ tự cho trước
    ra, diem = [], []; tb = 360 / N; os_ = range(max(2, round(tb * .45 * PD)), round(min(tb * 1.7, 2 * TM - 50) * PD)); y_ = slice(50 * UP * q_, -150 * UP * q_, 2)
    for k in range(N):
        p, q = hp[thu[k]][y_], hp[thu[(k + 1) % N]][y_]; s = []
        for o in os_:
            u, v = p[:, o + 20:-10], q[:, 20:nt - o - 10]; s.append((u * v).sum() / np.sqrt((u * u).sum() * (v * v).sum()))
        j = int(np.argmax(s)); ra.append((j + os_[0]) / PD); diem.append(s[j])
    return np.array(ra), np.mean(diem)
xuoi, nguoc = list(range(N)), [0] + list(range(N - 1, 0, -1)); (step, d1), (s2, d2) = do_buoc(xuoi), do_buoc(nguoc)
print('độ khớp theo thứ tự ảnh', d1.round(2), ', theo thứ tự ngược', d2.round(2))
if d2 > d1 + .03:   # bàn xoay chiều ngược lại: đảo thứ tự hình. Hơn nhau chút ít chỉ là nhiễu (thân sẫm, ít vân): giữ thứ tự chụp
    print('-> đảo thứ tự hình'); step = s2; P, V, AL, I, C, L, R, hp, KN_ = (x[nguoc] for x in (P, V, AL, I, C, L, R, hp, KN_))

# Thân cong hoặc hơi nghiêng thì mỗi góc xoay một lúc gần, một lúc xa máy: cùng một mắt tre nằm cao thấp khác nhau giữa các ảnh, ghép thẳng
# hàng ngang thì chữ chồng đôi. Độ lệch ở mỗi độ cao đi theo vòng xoay (a cos + b sin), a và b tìm sao cho vân các ảnh liền nhau trùng nhất
def goc_do(st): return np.radians(np.r_[0, np.cumsum(st * 360 / st.sum())[:-1]])
def do_cao(pg):
    kd = 4; hh = H // kd; dm = 45
    z = np.stack(moi(lambda k: cv2.resize(np.log(P[k].mean(2) + .03), (nt // 2, hh), interpolation=cv2.INTER_AREA))); vz = np.stack(moi(lambda k: cv2.resize(V[k], (nt // 2, hh), interpolation=cv2.INTER_AREA))) > .9
    z = np.stack(moi(lambda k: z[k] - cv2.blur(z[k], (1, 41)))).clip(-.5, .5) * vz; o0 = 360 / N                       # 1 cột = 1 độ
    w = 60; cua = np.arange(w // 2, hh - w // 2, 20); os_ = range(round(o0 * .5), round(o0 * 1.5) + 1, 2); ds_ = np.arange(-dm, dm + 1)
    def cap(k):   # điểm khớp của ảnh k với ảnh k+1 theo độ cao và độ lệch dọc
        q = z[(k + 1) % N]; ra = np.full((len(os_), len(cua), len(ds_)), -1, np.float32); tr = lambda x: (lambda c: c[cua + w // 2 - 1] - c[np.maximum(cua - w // 2 - 1, 0)])(np.cumsum(x.sum(1)))
        for i, o in enumerate(os_):
            for j, d in enumerate(ds_):   # điểm ở (y + dk, cột t + o) của ảnh k nằm ở (y + dk + d, cột t) của ảnh k+1
                u = z[k][:, o + 8:-8]; v = np.zeros_like(u); n_ = nt // 2 - o - 16; s_ = q[:, 8:8 + n_]
                if d >= 0: v[:hh - d] = s_[d:]
                else: v[-d:] = s_[:d]
                ra[i, :, j] = tr(u * v) / np.sqrt(tr(u * u) * tr(v * v) + 1e-3)
        return ra.max(0)
    S = np.stack(moi(cap)); kn = np.arange(N); dinh = np.array([np.where(np.isfinite(c))[0][0] for c in L]) / kd
    A = np.c_[np.ones(N), np.cos(pg), np.sin(pg)]; p0 = np.linalg.lstsq(A, dinh, rcond=None)[0]; am = max(12, np.hypot(*p0[1:]) * 1.3); print('đỉnh cao thấp', (dinh * kd).round().astype(int).tolist())
    # tìm (a, b) từng độ cao, đi từ trên xuống, không cho nhảy bậc (quy hoạch động)
    b_ = max(1., am / 24); g_ = np.arange(-np.ceil(am / b_), np.ceil(am / b_) + 1) * b_; ab = np.stack(np.meshgrid(g_, g_, indexing='ij'), -1).reshape(-1, 2); dk = ab @ A[:, 1:].T; dd = dk[:, (kn + 1) % N] - dk; ok = np.abs(dd).max(1) < dm - 1
    diem = np.stack([sum(np.interp(dd[:, k], ds_, S[k, i]) for k in kn) for i in range(len(cua))]) / N; diem[:, ~ok] = -9
    t_ = (cua / hh)[:, None]; e0 = ((ab - p0[1:]) ** 2).sum(1)[None]; diem = diem - (.002 + .01 * t_ ** 2) * ((ab[None] - p0[None, None, 1:] * ((1 - t_) ** 2)[:, None]) ** 2).sum(2) ** .5 / b_   # ít vân thì theo đường cong dự đoán từ đỉnh, về 0 ở gốc (chân tiêu đã căn trùng)
    diem[0] -= .02 * e0[0] ** .5 / b_; n = len(g_); buoc = [(i, j) for i in range(-2, 3) for j in range(-2, 3)]; F = diem[0].reshape(n, n); lui = []
    for i in range(1, len(cua)):
        Z_ = np.full((len(buoc), n, n), -1e9)
        for m, (u, v) in enumerate(buoc): Z_[m, max(0, u):n + min(0, u), max(0, v):n + min(0, v)] = F[max(0, -u):n - max(0, u), max(0, -v):n - max(0, v)] - .015 * (u * u + v * v)
        lui.append(Z_.argmax(0)); F = Z_.max(0) + diem[i].reshape(n, n)
    i, j = np.unravel_index(F.argmax(), F.shape); duong = [(g_[i], g_[j])]
    for l in lui[::-1]: u, v = buoc[l[i, j]]; i, j = i - u, j - v; duong.append((g_[i], g_[j]))
    duong = np.array(duong[::-1]); X_ = duong @ A[:, 1:].T; d_ = dinh - A @ p0; sau_ = lambda: np.mean([[np.interp(X_[i, (k + 1) % N] - X_[i, k], ds_, S[k, i]) for k in kn] for i in range(len(cua))]).round(2)
    # bàn xoay hay tay đặt không đều: chỉnh thêm từng ảnh một, dựa vào hai ảnh hai bên
    X_ = X_ + d_[None] * (1 - t_) ** 2; goc_ = X_.copy(); m1 = sau_(); gr = np.arange(-24, 25)
    for _ in range(4):
        for k in kn:
            a_, b2 = X_[:, (k - 1) % N], X_[:, (k + 1) % N]; U = np.stack([np.interp(goc_[i, k] + gr - a_[i], ds_, S[(k - 1) % N, i]) + np.interp(b2[i] - goc_[i, k] - gr, ds_, S[k, i]) for i in range(len(cua))]) - .012 * np.abs(gr) * (1 + t_)
            F = U[0]; lui = []; pt = -.02 * (gr[:, None] - gr[None]) ** 2
            for i in range(1, len(cua)): q = F[None] + pt; lui.append(q.argmax(1)); F = q.max(1) + U[i]
            i = int(F.argmax()); dg = [i]
            for l in lui[::-1]: i = int(l[i]); dg.append(i)
            X_[:, k] = goc_[:, k] + gr[np.array(dg[::-1])]
    print('độ lệch cao thấp (đỉnh -> gốc)', (np.ptp(X_, 1) * kd).round().astype(int)[::4].tolist(), 'độ khớp', np.mean(S[..., dm]).round(2), '->', m1, '->', sau_())
    return np.stack([cv2.GaussianBlur(np.interp(HA, (cua + .5) * kd, X_[:, k] * kd).astype(np.float32)[:, None], (1, 241), 60)[:, 0] for k in kn])
pg0 = goc_do(step if abs(step.sum() - 360) < 20 else np.full(N, 360 / N)); DY = do_cao(pg0); pg_ = np.c_[np.ones(N), np.cos(pg0), np.sin(pg0)]
# gần máy thì thân cũng to hơn: bán kính từng ảnh = bán kính chung x hệ số đi theo vòng xoay
r_ = (R - L + 1) / 2; dau_, cuoi_ = (np.array([np.where(np.isfinite(c))[0][e] for c in L]) for e in (0, -1))
rk = np.stack([np.where((HA + DY[k] >= dau_[k]) & (HA + DY[k] <= cuoi_[k]), np.interp(HA + DY[k], np.where(np.isfinite(L[k]))[0], r_[k][np.isfinite(L[k])]), np.nan) for k in range(N)]); co = np.where(np.isfinite(rk).any(0))[0]
G = np.interp(HA, co, np.nanmedian(rk[:, co], 0)).astype(np.float32); G = cv2.GaussianBlur(cv2.medianBlur(G[:, None], 5), (1, 5), 1)[:, 0]
v0, v1 = np.where(np.isfinite(rk).all(0))[0][[0, -1]]; v0 += 40 * q_; v1 -= 40 * q_; hs_ = np.stack([cv2.blur(cv2.medianBlur((rk[k, v0:v1] / G[v0:v1]).astype(np.float32)[:, None], 5), (1, 301))[:, 0] for k in range(N)])
hs_ = (pg_ @ np.linalg.lstsq(pg_, hs_, rcond=None)[0]).clip(.8, 1.25); hs_ = np.stack([np.interp(HA, np.arange(v0, v1), h) for h in hs_])
def vi_tri():   # hàng thân -> hàng ảnh, ngược lại, và bán kính theo hàng ảnh
    ya = HA + DY; yo = np.stack([np.interp(np.arange(-H, 2 * H), np.r_[-H + ya[k, 0], ya[k], H + ya[k, -1]], np.r_[-H, HA, 2 * H - 1])[H:2 * H] for k in range(N)])
    return ya, yo, np.stack([np.interp(yo[k], HA, G * hs_[k]) for k in range(N)]).astype(np.float32)
YA, YO, GK = vi_tri(); print('to nhỏ theo góc xoay', hs_.min().round(3), hs_.max().round(3))
P = np.stack(moi(lambda k: trai(I[k], k))).clip(0, 1); V = np.stack(moi(lambda k: trai(AL[k], k, inter=cv2.INTER_LINEAR))); hp = van(); step, d3 = do_buoc(xuoi); print('độ khớp sau khi căn cao thấp', d3.round(2)); d1, d2 = d3, 0
YEU = N != RA and max(d1, d2) < .3 and np.abs(step - 360 / N).max() < 360 / N * .6   # thân ít vân: số đo góc lệch tới 5 độ (cây 003), vòng đốt gãy khúc; vạch chia trên bàn xoay đáng tin hơn
DEU = YEU and np.median(np.abs(step - 360 / N)) < 4 and abs(step.sum() - 360) < 30   # ít vân nhưng góc đo được vẫn quanh vạch bàn xoay: ảnh đủ và đúng thứ tự, không phải báo
if max(d1, d2) < .25 and not DEU: print('CẢNH BÁO: các hình khớp nhau yếu, xem lại ảnh có đủ, đúng thứ tự không')
print('bước góc', step.round(1).tolist(), 'tổng', step.sum().round(1))
if not 290 < step.sum() < 430: print('CẢNH BÁO: tổng góc xa 360, có thể thiếu ảnh hoặc xoay không đều'); 
if N != RA:   # ảnh chụp theo vạch chia đều: thân ít vân thì phép đo có lúc lệch hẳn, khi đó tin vạch bàn xoay
    sai = np.abs(step - 360 / N) > 72 / N
    if abs(step.sum() - 360) < 12 and sai.sum() <= 3 and max(d1, d2) > .3 and step.min() > 180 / N: print('tổng góc khớp một vòng -> tin số đo')
    elif sai.any(): print('đo bước góc không chắc ở hình', (np.where(sai)[0] + 1).tolist(), '-> lấy theo vạch'); step[sai] = 360 / N
if YEU: step[:] = 360 / N; print('thân ít vân -> bước góc theo vạch bàn xoay')
step *= 360 / step.sum()
phi = np.r_[0, np.cumsum(step)[:-1]]                                        # độ

# Máy đặt ngang giữa thân nên nhìn đỉnh tiêu từ dưới lên, gốc từ trên xuống: vòng đốt phẳng hiện thành cung võng. Không tính đến thì mỗi ảnh góp một
# cung, ghép lại vòng đốt gãy khúc, lượn sóng. Độ võng = bán kính x (g0 + g1 x độ cao), tìm cùng độ lệch dọc từng ảnh từ các điểm vân trùng nhau
def goc_nhin():
    nen_ = np.log(P.mean(3) + .03).mean(0); KN = 10; tt = np.degrees(th); dis = lambda x, y: cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM).calc(x, y, None)
    def xam(k): x = np.log(P[k].mean(2) + .03) - nen_; m = cv2.blur(x, (45, 45)); return ((x - m) / (np.sqrt(cv2.blur((x - m) ** 2, (91, 91))) + .05) * 40 + 128).clip(0, 255).astype(np.uint8)
    z = moi(xam); gy_, gx_ = (v.ravel() for v in np.mgrid[60 * UP:(H - 150) * UP:12, 20:2 * nt - 20:8])
    def cap(k):
        o = int(round(step[k] * PD)); x, y = (cv2.resize(v, (v.shape[1] * 2, v.shape[0])) for v in (z[k][:, o:], z[(k + 1) % N][:, :nt - o])); f, l = dis(x, y), dis(y, x)
        i = gx_ < x.shape[1] - 20; a_, b_ = gy_[i], gx_[i]; d = f[a_, b_]; Y, X = (a_ + d[:, 1]).astype(int), (b_ + d[:, 0]).astype(int); i = (X >= 0) & (X < x.shape[1]) & (Y >= 0) & (Y < x.shape[0]); a_, b_, d, X, Y = a_[i], b_[i], d[i], X[i], Y[i]
        i = np.hypot(*(l[Y, X] + d).T) < 1; return np.c_[np.full(i.sum(), k), a_[i] / UP, tt[o] + b_[i] / 2 / PD, tt[0] + X[i] / 2 / PD, d[i, 1] / UP]   # đi và về trùng nhau mới tính
    r = np.concatenate(moi(cap)); k_ = r[:, 0].astype(int); t1, t2 = np.radians(r[:, 2]), np.radians(r[:, 3]); g = np.interp(r[:, 1], HA, G); d = r[:, 4]; hs = r[:, 1] / H * (KN - 1); j = hs.astype(int).clip(0, KN - 2); w = hs - j
    M = np.zeros((len(d), 3 + N * KN)); n_ = np.arange(len(d)); M[:, 0] = g * (np.cos(t2) - np.cos(t1)); M[:, 1] = M[:, 0] * (r[:, 1] / H - .5); M[:, 2] = g * (np.sin(t2) - np.sin(t1))
    for q, u in (((k_ + 1) % N, 1), (k_, -1)): M[n_, 3 + q * KN + j] += u * (1 - w); M[n_, 4 + q * KN + j] += u * w
    e = np.zeros(len(d))
    for _ in range(12): W_ = M / (1 + (e / 1.5) ** 2)[:, None]; x = np.linalg.solve(W_.T @ M + np.diag([1.] * 3 + [30.] * (N * KN)), W_.T @ d); e = d - M @ x
    print('điểm vân trùng', len(d), 'lệch dọc', np.median(np.abs(d)).round(2), '->', np.median(np.abs(e)).round(2)); return x[:3], x[3:].reshape(N, KN), np.array([np.median((r[k_ == k, 2] - r[k_ == k, 3])) if (k_ == k).sum() > 500 else step[k] for k in range(N)])
for _ in range(2):
    (g0, g1, g2), dy, st_ = goc_nhin(); step = np.full(N, 360. / N) if YEU else st_ * 360 / st_.sum() if np.abs(st_ * 360 / st_.sum() - step).max() < 6 else step; VA += (G * (g0 + g1 * (HA / H - .5))).astype(np.float32); VB += (G * g2).astype(np.float32)
    DY += np.stack([cv2.GaussianBlur(np.interp(HA, np.linspace(0, H, dy.shape[1]), v).astype(np.float32)[:, None], (1, 241), 60)[:, 0] for v in dy]); YA, YO, GK = vi_tri()
    P = np.stack(moi(lambda k: trai(I[k], k))).clip(0, 1); V = np.stack(moi(lambda k: trai(AL[k], k, inter=cv2.INTER_LINEAR)))
phi = np.r_[0, np.cumsum(step)[:-1]]; print('bước góc theo điểm vân', step.round(1).tolist()); print('vòng đốt võng (điểm ảnh) đỉnh, giữa, gốc', VA[[H // 20, H // 2, -H // 20]].round(1))
NB = 360 * PD
def cot(k): return (np.round((np.degrees(th) + phi[k]) * PD).astype(int)) % NB   # cột trên vân trải
gw = (np.cos(np.radians(90) * np.degrees(th) / TM).clip(0) ** 1.5 + 1e-4).astype(np.float32)

# Khớp nhỏ từng vùng cho các hình trùng khít nhau
FL = [np.zeros((H * UP, nt, 2), np.float32) for _ in range(N)]
gx, gy = np.meshgrid(np.arange(nt, dtype=np.float32), np.arange(H * UP, dtype=np.float32))
def doi(im, f, inter=cv2.INTER_CUBIC): return cv2.remap(im, gx + f[..., 0], gy + f[..., 1], inter, borderMode=cv2.BORDER_REPLICATE)
def gop(Q, wt):   # gộp có trọng số lên vân trải
    acc = np.zeros((H * UP, NB, Q[0].shape[2]), np.float32); w = np.zeros((H * UP, NB, 1), np.float32)
    for k in range(N): c = cot(k); acc[:, c] += Q[k] * wt[k][..., None]; w[:, c] += wt[k][..., None]
    return acc / np.maximum(w, 1e-6)
nen = np.log(P.mean(3) + .03).mean(0); nen -= cv2.blur(nen, (1, 45))   # phần đứng yên (bóng), bỏ khi so vân
def g8(x, n=0):   # ảnh xám đã cân sáng, để so vân
    x = np.log(x.mean(2).clip(0) + .03) - n; m = cv2.blur(x, (45, 45)); s = np.sqrt(cv2.blur((x - m) ** 2, (91, 91))) + .05; return ((x - m) / s * 40 + 128).clip(0, 255).astype(np.uint8)
nen = np.log(P.mean(3) + .03).mean(0); nen -= nen.mean(1, keepdims=True)
den = lambda k: cv2.remap(nen, gx + FL[k][..., 0], gy + FL[k][..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
lay = lambda: (np.stack(moi(lambda k: doi(P[k], FL[k]))).clip(0, 1), np.stack(moi(lambda k: gw[None] * doi(V[k], FL[k], cv2.INTER_LINEAR) ** 4)))
for vong in range(4):
    Q, WV = lay(); DN = moi(den); T = gop([q / np.exp(n)[..., None] for q, n in zip(Q, DN)], WV)
    def khop(k):
        f = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM).calc(g8(T[:, cot(k)]), g8(Q[k], DN[k]), None); m = (np.abs(f).max(2) < 12)[..., None].astype(np.float32) * gw[None, :, None]
        lo = lambda x: cv2.resize(cv2.GaussianBlur(cv2.resize(x, (nt // 4, H * UP // 4), interpolation=cv2.INTER_AREA), (0, 0), 6, sigmaY=12), (nt, H * UP), interpolation=cv2.INTER_LINEAR)
        f = lo(f * m) / np.maximum(lo(m)[..., None], 1e-3); FL[k] += f; return np.abs(f).mean()
    print('khớp vòng', vong, 'dịch trung bình', np.mean(moi(khop)).round(3), flush=True)
Q, WV = lay()

# Tách bóng: hồi quy theo từng chỗ của khung hình (hàng, góc nhìn), từng màu
nho = lambda x: cv2.resize(x, (nt // 2, H * UP // 4), interpolation=cv2.INTER_AREA); to = lambda x: cv2.resize(x, (nt, H * UP), interpolation=cv2.INTER_LINEAR)
bw = lambda x: cv2.GaussianBlur(x, (0, 0), 1.5, sigmaY=5); QN = moi(lambda k: nho(Q[k])); wn = moi(lambda k: nho(doi(V[k], FL[k], cv2.INTER_LINEAR) ** 8)[..., None])
thn = np.degrees(np.interp((np.arange(nt // 2) + .5) * 2 - .5, np.arange(nt), th)); mid = np.abs(thn) < 55
s0 = bw(sum(wn))[..., None] + 1e-4; sy = bw(sum(q * u for q, u in zip(QN, wn))) / s0
def tin(E, T0, W): return lambda k, c: W[k] * np.exp(-((E[k] - T0[:, c[k]]).mean(2) / (.10 * T0[:, c[k]].mean(2) + .004)).clip(0) ** 2)
# Vết bóng = chỗ sáng hơn mức thường của mỗi hàng ở mọi góc xoay. Chia cho độ sáng thừa ấy (không trừ, trừ quá tay thành dải sẫm), và chỗ dính
# bóng thì nhường cho ảnh khác không dính. Lớp sáng dịu phủ khắp thân là màu tự nhiên của nước tre, nước sơn nên giữ nguyên
muc = cv2.GaussianBlur(np.percentile(sy[:, mid], 40, axis=1).astype(np.float32), (1, 0 + 9), 2)[:, None] + 1e-5; D = (sy / muc).clip(.2, 6).astype(np.float32)   # tính riêng từng màu và liền mạch: đổi cách tính giữa chừng thì mỗi ảnh để lại một sọc dọc trên thân
to_v = lambda x: cv2.resize(x, (NB, H * UP), interpolation=cv2.INTER_LINEAR); cc = [cot(k) for k in range(N)]; D = to(D); ne = np.maximum(D.mean(2), 1) ** -a.ne; E = moi(lambda k: (Q[k] / D).clip(0, 1)); WV = moi(lambda k: WV[k] * ne);
# Cây cong nên đèn chiếu mỗi ảnh một khác: phần sáng tối rộng còn lệch của từng ảnh thì san theo bản gộp, để chỗ nối hai ảnh không thành sọc
to4 = lambda x: cv2.resize(x, (nt // 4, H * UP // 8), interpolation=cv2.INTER_AREA); diu = lambda x: cv2.GaussianBlur(x, (0, 0), 5, sigmaY=16)
for _ in range(3):
    TG = gop(E, WV)
    def san(k):
        w = to4(WV[k]) + 1e-7; d = np.log(to4(TG[:, cc[k]]) + .004) - np.log(to4(E[k]) + .004); g = diu(d * w[..., None]) / diu(w)[..., None]
        return (E[k] * np.exp(cv2.resize(g, (nt, H * UP), interpolation=cv2.INTER_LINEAR)).clip(.5, 2)).clip(0, 1)
    E = moi(san)
T0 = gop(E, WV); f = tin(E, T0, WV); WT = WF = moi(lambda k: f(k, cc)); T = gop(E, WF)

# Lỗ bấm: mỗi ảnh nhìn vào lòng lỗ một hướng, ảnh chếch thấy thành lỗ sáng ở chỗ ảnh thẳng thấy tối đen. Chỗ nối hai ảnh rơi vào giữa lỗ thì thành lỗ
# của hai ảnh chồng lên nhau thành một vạch dọc. Nên dò từng lỗ rồi lấy trọn lỗ từ một ảnh duy nhất, ảnh nhìn thẳng vào lỗ nhất mà vành lỗ không dính bóng đèn
def do_lo(k):   # vết tối gọn, tròn, rộng 14-50 độ quanh thân: [(điểm xấu: góc lệch so với máy + độ dính bóng, hàng, cột, nửa rộng, nửa cao)]
    g = cv2.GaussianBlur(E[k].mean(2), (0, 0), 1.5 * PD, sigmaY=2 * UP)[::UP]; x = np.log(g + .0008); mm = float(np.median(G)); cao1 = mm * np.pi / 180 / PD; ra = []   # cao1: một cột rộng bấy nhiêu hàng
    for muc_ in np.arange(np.percentile(x, 1), np.percentile(x, 60), .12):
        n, lb, st, tam_ = cv2.connectedComponentsWithStats((x < muc_).astype(np.uint8))
        for i in np.where((st[1:, 2] > 14 * PD) & (st[1:, 2] < 50 * PD))[0] + 1:
            x0, y0_, w_, h_, dt = st[i]; tl = h_ / (w_ * cao1); cx, cy = x0 + w_ / 2, y0_ + h_ / 2; gl = abs(cx - TM * PD) / PD
            if not .7 < tl < 1.45 or dt < .68 * w_ * h_ or gl > 40: continue
            yy_, xx_ = np.ogrid[max(0, int(cy - h_)):int(cy + h_), max(0, int(cx - w_)):int(cx + w_)]; r2 = ((xx_ - cx) / (w_ / 2)) ** 2 + ((yy_ - cy) / (h_ / 2)) ** 2; v = g[yy_[0, 0]:yy_[-1, 0] + 1, xx_[0, 0]:xx_[0, -1] + 1]; r2 = r2[:v.shape[0], :v.shape[1]]
            t_ = np.median(v[r2 < .5]); q = np.percentile(v[(r2 > 1.4) & (r2 < 2.2)], 20)
            if q > 1.35 * t_ + .0004: v = ne[yy_[0, 0] * UP:(yy_[-1, 0] + 1) * UP:UP, xx_[0, 0]:xx_[0, -1] + 1]; ra.append((gl + 12 * (1 - np.percentile(v[r2 < 1.9], 10)), cy, cx, w_ / 2, h_ / 2))   # vành lỗ dính bóng đèn thì nhường ảnh khác
    return ra
LO = []   # mỗi lỗ: [ảnh được chọn, hàng, cột trên vân trải, nửa cao, nửa rộng]
for gl, k, cy, cx, w_, h_ in sorted((v[0], k, v[1] * UP, *v[2:4], v[4] * UP) for k, r in enumerate(moi(do_lo)) for v in r):
    c = (cx + cc[k][0]) % NB; cu = next((v for v in LO if abs((c - v[2] + NB / 2) % NB - NB / 2) < max(w_, v[4]) and abs(cy - v[1]) < max(h_, v[3])), None)
    if cu is None: LO.append([k, cy, c, h_, w_])
    elif cu[0] == k: cu[3:] = max(cu[3], h_), max(cu[4], w_)
def lo_sang():   # lỗ bị đèn rọi vào thành thì không còn là vết tối tròn. Các lỗ bấm thẳng một cột, cỡ gần bằng nhau: dò tiếp dọc cột ấy, chỗ nào có vết tối cao cỡ một lỗ
    lech_ = lambda c, o: (c - o + NB / 2) % NB - NB / 2; nhom = max(([v for v in LO if .15 < v[1] / (H * UP) < .8 and abs(lech_(v[2], u[2])) < 9 * PD] for u in LO), key=len, default=[])
    if len(nhom) < 3: return
    k = max({v[0] for v in nhom}, key=[v[0] for v in nhom].count); hv, wv = np.median([v[3] for v in nhom]), np.median([v[4] for v in nhom]); c0 = nhom[0][2]; y_, x_ = np.array([v[1] for v in nhom]), np.array([lech_(v[2], c0) for v in nhom])
    q = np.polyfit(y_, x_, 1) if np.ptp(y_) > 8 * hv else np.array([0, np.median(x_)]); g = cv2.GaussianBlur(E[k].mean(2), (0, 0), 1.5 * PD, sigmaY=2 * UP); Y = np.arange(H * UP)
    X = lech_(c0 + np.polyval(q, Y)[:, None] + np.linspace(-.8, .8, 25)[None] * wv, cc[k][0]) % NB; d = cv2.remap(g, X.astype(np.float32), np.repeat(Y[:, None], 25, 1).astype(np.float32), cv2.INTER_LINEAR)
    v = np.log(np.sort(d, 1)[:, 3] + .0008); sd = np.sort(np.log(d + .0008), 1); r = int(3 * hv); nen_ = np.array([np.median(v[max(0, i - r):i + r + 1]) for i in range(0, len(v), 8)]); toi = v < np.interp(Y, np.arange(0, len(v), 8), nen_) - .35
    xa = np.diff(np.sort(y_)).max() * 1.2; e = np.flatnonzero(np.diff(np.r_[0, toi.astype(int), 0]))
    for a0, a1 in zip(e[::2], e[1::2]):
        cy = (a0 + a1) / 2
        if np.median((sd[:, 21] - sd[:, 3])[a0:a1]) < 1.6: continue   # đốt tre, vệt nước tre thì sẫm đều; lỗ bị rọi thì trong lòng có mảng sáng rõ cạnh mảng tối
        if .5 * hv < a1 - a0 < 2.4 * hv and max(y_.min() - xa, .12 * H * UP) < cy < min(y_.max() + xa, .8 * H * UP) and all(abs(cy - v_[1]) > 1.5 * hv or abs(lech_(v_[2], c0 + np.polyval(q, cy))) > wv for v_ in LO): LO.append([k, cy, (c0 + np.polyval(q, cy)) % NB, hv * 1.1, wv * 1.1]); print('thêm lỗ bị rọi sáng ở hàng', int(cy / UP))
lo_sang()
# Đèn rọi vào thành trong của lỗ: có ảnh nửa lòng lỗ sáng gần bằng màu tre, trông như lỗ bị lấp (cây 001). Chỗ sáng ấy đổi theo góc chụp còn miệng lỗ đứng yên, nên lấy
# mức tối nhất qua các ảnh rồi dò hình bầu dục có viền tương phản rõ nhất: đó là miệng lỗ. Vết mực, vết đốt không tối bằng lòng lỗ nên bị loại
RONG = float(np.median(G)) * np.pi / 180 / PD   # một cột rộng bấy nhiêu hàng
def mieng_lo(cy, cx, h_, w_, RC=None, sang=.3):   # -> dict tâm, bán kính (hàng), độ dẹt, góc xoay, độ tối đáy lỗ, ảnh nhìn thẳng nhất; None nếu không phải lỗ thật
    a0, a1 = max(0, int(cy - 2.2 * h_)), min(H * UP, int(cy + 2.2 * h_)); ww = int(2.2 * w_); xs = (int(cx) + np.arange(-ww, ww + 1)) % NB; M = np.full((a1 - a0, len(xs)), 9, np.float32); y_, x_ = np.ogrid[a0 - cy:a1 - cy, -ww:ww + 1]; nhin = []
    for k in range(N):
        inv = np.full(NB, -1); inv[cc[k]] = np.arange(nt); g = inv[xs]; o = (g >= 0) & (np.abs(g - TM * PD) < 48 * PD)
        if not o[ww]: continue
        r1 = slice(max(0, int(cy - h_)), int(cy + h_)), slice(max(0, int(g[ww] - w_)), int(g[ww] + w_)); nhin.append((abs(g[ww] - TM * PD) / PD + 12 * (1 - np.percentile(ne[r1], 10)), k))
        v = cv2.GaussianBlur(E[k][a0:a1].mean(2), (0, 0), .5 * PD, sigmaY=UP); M[:, o] = np.minimum(M[:, o], v[:, g[o]])
    r2 = (y_ / h_) ** 2 + (x_ / w_) ** 2; n_ = M[(r2 > 2.6) & (M < 9)]
    if not nhin or len(n_) < 50: return None
    nen_, day_ = float(np.median(n_)), float(np.percentile(M[r2 < .5], 25))
    if day_ > sang * nen_: return None
    lM = np.log(np.where(M < 9, M, nen_) + .15 * nen_).astype(np.float32); u = np.arange(48) * np.pi / 24; tr = np.array([.7, .8, .9, 1.1, 1.2, 1.3])[:, None]; R0 = np.sqrt(h_ / UP * w_ * RONG); rg = np.random.default_rng(1)
    def diem(p):   # p: tâm (hàng, cột), bán kính, độ dẹt, góc xoay. Điểm = độ sáng ngoài viền hơn trong viền
        y, x, r, e, go = p.T; c, s = np.cos(go)[:, None, None], np.sin(go)[:, None, None]; ex = (r * np.sqrt(e))[:, None, None] * np.cos(u) * tr; ey = (r / np.sqrt(e))[:, None, None] * np.sin(u) * tr; n = len(p)
        X = ww + (x[:, None, None] + ex * c - ey * s) / RONG; Y = cy - a0 + (y[:, None, None] + ex * s + ey * c) * UP
        v = cv2.remap(lM, X.reshape(n, -1).astype(np.float32), Y.reshape(n, -1).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).reshape(n, 6, -1); q = np.log(r / RC) if RC else 0 * r
        return np.clip(v[:, 3:].mean(1) - v[:, :3].mean(1), -.4, .8).mean(1) + .15 * np.clip(v[:, 3] - v[:, 2], -.4, .4).mean(1) - .6 * np.log(e) ** 2 - 2.5 * q.clip(0) ** 2 - q.clip(None, 0) ** 2
    P_ = np.c_[rg.uniform(-.8, .8, 3000) * R0, rg.uniform(-.8, .8, 3000) * R0, rg.uniform(.7, 1.5, 3000) * R0, rg.uniform(.75, 1.35, 3000), rg.uniform(0, np.pi, 3000)]
    for i in range(8):
        P_ = P_[np.argsort(-diem(P_))[:60]]; b = .6 ** i; tot = P_[0].copy()
        P_ = np.r_[P_, np.clip(np.repeat(P_, 20, 0) + rg.normal(size=(1200, 5)) * [.15 * R0 * b, .15 * R0 * b, .1 * R0 * b, .08 * b, .4 * b], [-R0, -R0, .65 * R0, .75, -9], [R0, R0, 1.6 * R0, 1.35, 9])]
    y, x, r_, e, go = tot; c, s_ = np.cos(go), np.sin(go); yy, xx = y_ / UP - y, x_ * RONG - x; b = np.hypot((xx * c + yy * s_) / np.sqrt(e), (yy * c - xx * s_) * np.sqrt(e)) / r_; v = np.where(M < 9, M, nen_)[b < .8]; cy_ = cy + y * UP
    return dict(cy=cy_, cx=(int(cx) + x / RONG) % NB, r=r_, e=e, go=go, day=day_, nen=nen_, k=min(nhin)[1], t=day_ / nen_, toi=(v < .3 * nen_).mean(), p90=np.percentile(v, 90) / nen_, vien=np.percentile(M[(b > 1.15) & (b < 1.45)], 20) / nen_, diem=float(diem(tot[None])[0]), giua=.27 < cy_ / (H * UP) < .96)
def lo_that(ms):   # lỗ thật: lòng tối đều, viền sắc quanh cả vòng, cỡ như các lỗ khác. Lỗ bị rọi sáng thì phải thẳng hàng với các lỗ chắc chắn. Nét chữ, đốm trúc, vết cháy không qua được
    lech = lambda a, b: abs((a['cx'] - b['cx'] + NB / 2) % NB - NB / 2) / PD; q = [m['r'] for m in ms if m and m['t'] < .03 and m['toi'] > .95]
    if len(q) < 1: return [False] * len(ms), None
    RC = float(np.median(q)); n = len(ms); ok = [bool(m) and m['giua'] and .6 < m['r'] / RC < 1.5 for m in ms]; cung = lambda i, tap, g: sum(tap[j] and j != i and lech(ms[i], ms[j]) < g for j in range(n))
    toi_ = lambda m, t, d: m['t'] < t and m['toi'] > .87 and m['diem'] > (.67 if m['p90'] < .2 else d)
    A = [ok[i] and (toi_(m, .03, .8) or (m['t'] < .002 and m['p90'] < .002 and m['diem'] > .55)) for i, m in enumerate(ms)]; T_ = [ok[i] and m['diem'] > .77 and .9 < m['r'] / RC < 1.1 for i, m in enumerate(ms)]
    B = [ok[i] and (A[i] or (m['t'] < .1 and m['toi'] > .7 and m['diem'] > .68 and cung(i, A, 10) >= 3) or (T_[i] and cung(i, T_, 7) >= 3)) for i, m in enumerate(ms)]
    ng = float(max(.03, min(.1, 3 * np.median([m['t'] for m, v in zip(ms, B) if v] or [0])))); D = [ok[i] and (B[i] or toi_(m, ng, .77)) for i, m in enumerate(ms)]   # ảnh chụp tối thì lòng lỗ và thân gần nhau hơn: ngưỡng theo từng cây
    return [ok[i] and (D[i] or (m['t'] < max(.06, ng) and m['toi'] > .75 and m['diem'] > .7 and .85 < m['r'] / RC < 1.15 and cung(i, D, 16) >= 2) or (ng > .05 and m['t'] < .12 and m['toi'] > .8 and m['diem'] > .74 and m['vien'] > .6 and .9 < m['r'] / RC < 1.1)) for i, m in enumerate(ms)], RC
def do_mieng():
    if len(LO) < 3: return []
    hm, wm = np.median([v[3] for v in LO]), np.median([v[4] for v in LO]); bo = [(v[1], v[2], max(v[3], hm), max(v[4], wm)) for v in LO]; RC = lo_that(list(pool.map(lambda b: mieng_lo(*b), bo)))[1]
    if RC is None: return []
    ms = list(pool.map(lambda b: mieng_lo(*b, RC), bo)); ra = []
    for v, m, that in zip(LO, ms, lo_that(ms)[0]):
        if that: v[:] = [m['k'], m['cy'], m['cx'], m['r'] * UP / np.sqrt(min(m['e'], 1)), m['r'] / RONG * np.sqrt(max(m['e'], 1))]; ra.append(m)
    # lỗ bị rọi sáng gần hết thì chưa có trong LO: dò dọc theo hàng lỗ (từ ba lỗ thẳng hàng trở lên), chỉ nhận vòng cùng cỡ, viền sắc
    lech = lambda a, b: (a - b + NB / 2) % NB - NB / 2; nhom = max(([m for m in ra if abs(lech(m['cx'], u['cx'])) < 7 * PD] for u in ra), key=len, default=[])
    roi = np.median([m['t'] for m in ra] or [0]) > .017   # cả bộ ảnh bị đèn rọi vào lòng lỗ thì mới nới điều kiện; thân đen chụp rõ thì đốm nào cũng giống vòng lỗ
    if len(nhom) >= 3:
        c0 = nhom[0]['cx']; cx = (c0 + np.median([lech(m['cx'], c0) for m in nhom])) % NB; h_, w_ = RC * UP, RC / RONG; y = np.sort([m['cy'] for m in nhom]); xa = np.diff(y).max() * 1.1
        for m in sorted((m for m in pool.map(lambda cy: mieng_lo(cy, cx, h_, w_, RC, .6), np.arange(max(y[0] - xa, .27 * H * UP), min(y[-1] + xa, .9 * H * UP), h_)) if m), key=lambda m: -m['diem']):
            if ((roi and m['diem'] > .55 and m['vien'] > .6 and .9 < m['r'] / RC < 1.12) or (m['diem'] > .8 and m['t'] < .1 and .92 < m['r'] / RC < 1.08)) and abs(lech(m['cx'], cx)) < 7 * PD and all(abs(m['cy'] - q['cy']) > 1.8 * h_ or abs(lech(m['cx'], q['cx'])) > 1.8 * w_ for q in ra):
                ra.append(m); LO.append([m['k'], m['cy'], m['cx'], m['r'] * UP / np.sqrt(min(m['e'], 1)), m['r'] / RONG * np.sqrt(max(m['e'], 1))]); print('thêm lỗ bị rọi sáng', int(m['cy'] / UP), int(m['cx'] / PD), {k: round(float(m[k]), 2) for k in ('t', 'toi', 'diem', 'vien', 'r')})
    print('nhận miệng', len(ra), 'lỗ, bán kính chung', round(RC, 1), 'hàng:', sorted((int(m['cy'] / UP), int(m['cx'] / PD)) for m in ra)); return ra
ML = do_mieng()
for lo_ in a.khong_lo:
    y_, d_ = map(float, lo_.split(',')); gan_ = lambda y, x: abs(y / UP - y_) < 25 and abs((x / PD - d_ + 180) % 360 - 180) < 8; n_ = len(ML)
    ML = [m for m in ML if not gan_(m['cy'], m['cx'])]; LO = [v for v in LO if not gan_(v[1], v[2])]; print('không phải lỗ', lo_, 'đã bỏ', n_ - len(ML))
for lo_ in a.lo:   # lỗ chỉ tay: thay lỗ máy tự nhận ở cùng chỗ, lấy trọn từ ảnh nhìn thẳng nhất
    y_, d_, r_, e_ = (*map(float, lo_.split(',')), 1.)[:4]; cy_, cx_ = y_ * UP, d_ * PD % NB; h_, w_ = r_ * UP / np.sqrt(e_), r_ / RONG * np.sqrt(e_)
    lech_ = lambda x: np.abs((x - cx_ + NB / 2) % NB - NB / 2); xa_ = lambda y, x: abs(y - cy_) > 1.5 * h_ or lech_(x) > 1.5 * w_
    ML = [m for m in ML if xa_(m['cy'], m['cx'])]; LO = [v for v in LO if xa_(v[1], v[2])]; k_ = int(np.argmin(lech_(phi * PD)))
    vung = T0[max(0, int(cy_ - 2.5 * h_)):int(cy_ + 2.5 * h_)][:, (int(cx_) + np.arange(int(-2.5 * w_), int(2.5 * w_))) % NB]; nen_ = float(np.median(vung.mean(2)))
    ML.append(dict(cy=cy_, cx=cx_, r=r_, e=e_, go=0., day=.03 * nen_, nen=nen_, k=k_)); LO.append([k_, cy_, cx_, h_, w_]); print('lỗ chỉ tay', lo_, 'ảnh', k_ + 1)
def long_lo(T):   # lòng lỗ tối đều, chỉ hạ phần thành lỗ bị rọi sáng; mép lỗ và phần vát giữ nguyên
    T = T.copy()
    for m in ML:
        n = int(1.5 * m['r'] * UP); a0, a1 = max(0, int(m['cy']) - n), min(H * UP, int(m['cy']) + n); ww = int(1.5 * m['r'] / RONG); xs = (int(m['cx']) + np.arange(-ww, ww + 1)) % NB
        y = (np.arange(a0, a1)[:, None] - m['cy']) / UP; x = (np.arange(-ww, ww + 1)[None] - m['cx'] % 1) * RONG; c, s = np.cos(m['go']), np.sin(m['go']); b = np.hypot((x * c + y * s) / np.sqrt(m['e']), (y * c - x * s) * np.sqrt(m['e'])) / m['r']
        w = np.clip((1.02 - b) / .14, 0, 1)[..., None]; v = T[a0:a1][:, xs]; l = v.mean(2, keepdims=True) + 1e-6; tran = np.clip(1.1 * m['day'], .03 * m['nen'], .06 * m['nen']); T[a0:a1, xs] = v * (1 - w + w * np.minimum(1, tran * (1 + .15 * np.minimum(l / tran, 4)) / l))
    return T
print('lỗ lấy trọn từ một ảnh (ảnh, hàng, độ)', [(v[0] + 1, int(v[1] / UP), int(v[2] / PD)) for v in LO])
def mot_anh(W, k):   # trong vùng lỗ chỉ ảnh được chọn có trọng số, ra ngoài vành lỗ thì chuyển dần về như cũ
    W = W.copy()
    for k0, cy, cx, h_, w_ in LO:
        a0, a1 = max(0, int(cy - 1.8 * h_)), int(cy + 1.8 * h_); y_ = np.arange(H * UP)[a0:a1, None]; dx = (cc[k][None] - cx + NB / 2) % NB - NB / 2
        b = np.sqrt(((y_ - cy) / h_) ** 2 + (dx / w_) ** 2); q = np.full((len(y_), NB), 9, np.float32); q[:, cc[k0]] = cv2.GaussianBlur(E[k0][a0:a1].mean(2), (0, 0), 2) / (cv2.GaussianBlur(T0[a0:a1, cc[k0]].mean(2), (0, 0), 2) + 1e-4)
        q = cv2.GaussianBlur(cv2.dilate(q, np.ones((5, 5))), (0, 0), 1.5)[:, cc[k]]; m = (np.clip((1.4 - b) / .22, 0, 1) * np.maximum(np.clip((1.06 - b) / .1, 0, 1), np.clip((1.45 - q) / .25, 0, 1))).astype(np.float32)   # ngoài mép lỗ mà sáng hơn hẳn bản gộp là vệt bóng đèn: bỏ
        W[a0:a1] = W[a0:a1] * (1 - m) + m * (k == k0)
    return W

# Nét chữ, vân nhỏ: mỗi chỗ lấy từ một ảnh rõ nhất (gần chính diện, không dính bóng) thay vì trộn nhiều ảnh; mảng màu lớn vẫn theo bản gộp nên không lộ chỗ nối
WF = moi(lambda k: cv2.GaussianBlur(WF[k], (0, 0), 5 * PD, sigmaY=20 * UP) * (WV[k] > 1e-6)); nhat = np.full((H * UP, NB), 1e-6, np.float32)
for k in range(N): nhat[:, cc[k]] = np.maximum(nhat[:, cc[k]], WF[k])
WF = moi(lambda k: mot_anh(WF[k] / nhat[:, cc[k]], k)); T = gop(E, moi(lambda k: mot_anh(WT[k], k))) if LO else T
TR = gop(E, moi(lambda k: WF[k] ** 4)); rong = lambda x: (lambda g: g[:, 60:-60])(cv2.GaussianBlur(np.concatenate([x[:, -60:], x, x[:, :60]], 1), (0, 0), 4 * PD, sigmaY=16 * UP))
sg = lambda x: x.mean(2, keepdims=True); lg = lambda x: np.log(sg(x) + .004); vua = lambda x: (lambda g: g[:, 60:-60])(cv2.GaussianBlur(np.concatenate([x[:, -60:], x, x[:, :60]], 1), (0, 0), 2 * PD, sigmaY=6 * UP))
ds_ = (np.exp(lg(TR) + (rong(lg(T)) - rong(lg(TR)))[..., None]) - .004).clip(0); m_ = vua(T); T = (ds_ * m_ / (sg(m_) + 1e-4)).clip(0, 1)   # sắc màu theo bản gộp, độ sáng tối theo ảnh rõ nhất: hết lấm tấm màu

# Tre bóng có gờ dọc: vệt đèn bám theo gờ chứ không đứng yên một chỗ trên khung hình nên phép chia ở trên còn sót những dải sáng hẹp chạy dọc thân. Hạ dải ấy
# xuống bằng hai bên, riêng từng màu; chỉ hạ khi có ảnh khác cho thấy chỗ đó vốn tối hơn (vân sáng thật thì ảnh nào cũng sáng). Phần gốc phình có rễ thì để yên
def bo_soc(T):
    vong_ = lambda f, x, n=60 * PD: f(np.concatenate([x[:, -n:], x, x[:, :n]], 1))[:, n:-n]; tong = np.ones_like(T)
    it = np.full((H * UP, NB), 9, np.float32)
    for k in range(N):
        ro = (np.abs(np.degrees(th)) < 62)[None] & (cv2.erode(doi(V[k], FL[k], cv2.INTER_LINEAR), np.ones((9, 5))) > .95)
        it[:, cc[k]] = np.minimum(it[:, cc[k]], np.where(ro, cv2.GaussianBlur(E[k].mean(2), (0, 0), .5 * PD, sigmaY=10 * UP) + .002, 9))
    g_ = np.interp(Yt, HA, G); than = cv2.GaussianBlur((g_ < 1.12 * np.median(g_)).astype(np.float32)[:, None], (1, 0 + 81), 20)[..., None]
    for rong_, doc in ((14, 30), (8, 12)):   # vệt dài và rộng trước, vệt ngắn và mảnh sau
        B_ = vong_(lambda x: cv2.GaussianBlur(x, (0, 0), .35 * PD, sigmaY=doc * UP), T) + .002
        n_ = vong_(lambda x: cv2.GaussianBlur(cv2.morphologyEx(x, cv2.MORPH_OPEN, np.ones((1, rong_ * PD + 1))), (0, 0), 1.2 * PD, sigmaY=doc * UP), B_)
        du = np.log(B_.mean(2) / it)[..., None]; q = np.minimum(np.log(np.maximum(B_ / n_, 1)), du.clip(0) * 1.15); co = ((du - .04) / .08).clip(0, 1) * than;   # không hạ quá mức tối nhất ảnh chụp thấy được
        g = np.exp(-vong_(lambda x: cv2.GaussianBlur(x, (0, 0), .3 * PD, sigmaY=4 * UP), q * co)); T = T * g; tong *= g
        # hạ sáng bị chặn ở mức tối nhất thấy được nên sắc trắng xanh của đèn còn sót: đưa sắc về bằng hai bên, độ sáng giữ nguyên
        sac = lambda x: x / x.mean(2, keepdims=True); w = (co * ((1 - g.mean(2, keepdims=True)) / .06).clip(0, 1)); w = vong_(lambda x: cv2.GaussianBlur(x, (0, 0), .4 * PD, sigmaY=6 * UP), w.astype(np.float32))[..., None]
        s0_ = T.mean(2, keepdims=True); T = T * (sac(n_) / sac(B_ * g)).clip(.6, 1.6) ** w; T = T * s0_ / (T.mean(2, keepdims=True) + 1e-6)
    print('hạ vệt sáng dọc: chỗ nhiều nhất còn', np.percentile(tong, .5).round(2), 'lần, phần thân bị đụng tới', (tong.mean(2) < .93).mean().round(3)); return T
T = long_lo(bo_soc(T))

# Màu chung theo ảnh chụp không bóng: độ sáng và độ đậm trung bình
if a.mau:
    r = cv2.imread(a.mau, cv2.IMREAD_UNCHANGED); r = r[int(r.shape[0] * .05):int(r.shape[0] * .9)]; r = r[r[..., 3] > 250][:, :3] / 255.
    t = T[int(.05 * len(T)):int(.9 * len(T)), ::2].reshape(-1, 3).clip(0, 1) ** (1 / 2.2); yr, yt = r.mean(1), t.mean(1)
    pp = np.linspace(2, 98, 25); ga = np.clip(yr.std() / yt.std(), .9, 1.15); dr, dt = (r - yr[:, None]).mean(0) / yr.mean(), (t - yt[:, None]).mean(0) / yt.mean(); sat = np.clip(np.sqrt((dr ** 2).sum() / (dt ** 2).sum()), .7, 1.4) * yr.mean() / yt.mean(); print('màu ảnh / màu vân', (r.mean(0) / yr.mean()).round(2), (t.mean(0) / yt.mean()).round(2))
    print('chỉnh theo ảnh: tương phản', ga.round(2), 'độ đậm', sat.round(2), 'độ sáng', yt.mean().round(3), '->', yr.mean().round(3))
    def chinh(g): y = g.mean(-1, keepdims=True); return ((y - yt.mean()) * ga + yr.mean() + (g - y) * sat).clip(0, 1)
else:
    chinh = lambda g: g
    # Ảnh chụp thiếu sáng: nhân đều cả ba màu như mở thêm khẩu độ, sắc màu giữ nguyên; có giới hạn để tiêu nước sẫm vẫn sẫm. Bộ ảnh đủ sáng không đổi
    p95 = np.percentile(T[int(.05 * len(T)):int(.9 * len(T)), ::2].mean(2), 95) ** (1 / 2.2); nang = float(np.clip(.33 / p95, 1, 1.55))
    if nang > 1.02: T = (T * nang ** 2.2).clip(0, 1); print('ảnh thiếu sáng, nâng', round(nang, 2), 'lần')

print('bóng: sáng hơn mức thường', np.percentile(D.mean(2)[100 * UP:-200 * UP, np.abs(np.degrees(th)) < 55], [50, 90, 99.5]).round(2))

# Làm nét: vân trải có nhiều hình gộp lại nên chịu được
def net(x, s, k): return x + k * (x - cv2.GaussianBlur(x, (0, 0), s * PD * 180 / np.pi / G.mean(), sigmaY=s * UP))
wrap = lambda x: np.concatenate([x[:, -60:], x, x[:, :60]], 1)
g = wrap(T.clip(0, 1) ** (1 / 2.2)); y = g.mean(2, keepdims=True); y2 = net(y[..., 0], 1., .8 * a.net)[..., None]
lo, hi = cv2.erode(y[..., 0], np.ones((7, 9)))[..., None], cv2.dilate(y[..., 0], np.ones((7, 9)))[..., None]
g = (g + (y2.clip(lo - .03, hi + .03) - y) * ((y - .12) / .15).clip(0, 1)).clip(0, 1); TT = chinh(g[:, 60:-60])

# Dựng lại 36 hình từ vân sạch, giữ nguyên viền và vị trí thật của từng hình
k_ = a.cao / H; w2, h2 = round(W * k_), a.cao; xx, yy = np.meshgrid((np.arange(w2) + .5) / k_ - .5, (np.arange(h2) + .5) / k_ - .5); out = f'{a.ra}/{a.so:03d}'; os.makedirs(out, exist_ok=True)
rows = yy[:, 0]; TW = np.concatenate([TT, TT[:, :8]], 1).astype(np.float32)
def mep(k, y, d):   # hàng thân đầu tiên (cuối cùng) mà ảnh k phủ kín bề ngang
    c, g = int(C[k][y]), int(G[y] * .8); q = np.where(AL[k][:, c - g:c + g].min(1) > .5)[0][d]; return YO[k][q]
y0 = int(np.max([mep(k, min(H - 1, int(np.where(np.isfinite(L[k]))[0][0]) + 20 * q_), 0) for k in range(N)])) + 2 * q_; y1 = int(np.min([mep(k, yb - 30 * q_, -1) for k in range(N)])) - 2 * q_
# Dáng thật: lúc chụp cây cong đứng nghiêng, ngọn lúc ngả về phía máy (to, dài ra) lúc ngả ra xa (nhỏ, ngắn lại). Mọi góc ra dùng chung một chiều cao và bề ngang G;
# trục thân trả lại độ nghiêng thật, chia hệ số to nhỏ, rồi cả hình được XOAY cho đứng thẳng (hàm xoay), nên độ cong, vòng đốt, miệng và gốc đúng như cây ngoài
CS = np.stack([np.interp(YA[k], HA, C[k]) for k in range(N)]).astype(np.float64); TAMX = float(np.median(CS)) if TAMX is None else TAMX
tn = HA / H; HM = np.stack([np.polyval(np.polyfit(tn[v0:v1], h[v0:v1], 2), tn) for h in hs_])   # xa gần đổi đều theo chiều cao; số đo từng hàng gợn lên xuống sẽ làm thân lượn sóng
CS = (CS - TAMX + KN_[:, None] * np.minimum(YA - CHAN, 0)) / HM; tr_ = np.arange(y0, max(y0 + 50, min(y1, int(CHAN) or y1)))
KX = np.zeros(N)
if KN_.any():
    for k in range(N): KX[k], c_ = np.polyfit(tr_ - CHAN, CS[k][tr_], 1); CS[k] -= KX[k] * np.minimum(HA - CHAN, 0) + c_
CS += TAMX; print('nghiêng lúc chụp', np.degrees(np.arctan(KN_)).round(1).tolist())
# Bán kính cho mô hình 3D, đo theo mặt phẳng của từng vòng đốt. Vòng vuông góc với thân, thân nghiêng và máy nhìn chếch nên hai đầu của một vòng nằm ở hai hàng ảnh khác nhau;
# đo cùng một hàng thì gờ đốt bị bè ra và lệch khỏi vân vòng đốt vài chục điểm (cây 001, 003, 052)
def ban_kinh_vong():
    rp = np.radians(phi); M = np.c_[np.cos(rp), -np.sin(rp), np.ones(N)]; q = np.linalg.lstsq(M, KX, rcond=None)[0][:2]; bc = np.linalg.lstsq(M, CS, rcond=None)[0][:2]
    dx, dz = (q[i] * (HA < CHAN) + np.gradient(cv2.GaussianBlur(bc[i].astype(np.float32)[:, None], (1, 0 + 401), 100)[:, 0]) for i in (0, 1)); ra = []
    for k in range(N):
        o = np.isfinite(L[k]); mep_ = []
        for dau, E in ((1, R[k]), (-1, L[k])):
            b = rp[k] + dau * np.pi / 2; y = np.interp(HA - G * (dx * np.sin(b) + dz * np.cos(b)), HA, YA[k]) - VA + dau * VB
            mep_.append(np.where((y >= dau_[k] + 5) & (y <= cuoi_[k] - 5), np.interp(y, HA[o], E[o]), np.nan))
        ra.append((mep_[0] - mep_[1] + 1) / 2 / hs_[k])
    ra = np.stack(ra); co_ = np.isfinite(ra).sum(0) >= N * .7; g = G.copy(); g[co_] = np.nanmedian(ra[:, co_], 0); w = cv2.GaussianBlur(co_.astype(np.float32)[:, None], (1, 81), 25)[:, 0]
    w = np.where(co_, np.clip(w * 2 - 1, 0, 1), 0); g = g * w + G * (1 - w); return cv2.GaussianBlur(cv2.medianBlur(g.astype(np.float32)[:, None], 5), (1, 5), 1)[:, 0]
if a.van: np.savez(a.van, K=KX, chan=CHAN, T=(TT[..., ::-1] * 255).clip(0, 255).round().astype(np.uint8), G=G, GV=ban_kinh_vong(), LM=np.array([[m['cy'] / UP, m['cx'] / PD, m['r']] for m in ML]).reshape(-1, 3), C=CS, phi=np.radians(phi), y0=y0, y1=y1)
print('dùng vân gộp từ hàng', y0, 'đến', y1, 'trên', H)
# 36 góc ra; góc nằm giữa hai hình chụp thì lấy hình học trung gian của hai hình đó
goc_ra = phi if N == RA else np.arange(RA) * 360 / RA; E_ = L, R
def muot(v):   # mép thân trơn, chính xác dưới một điểm ảnh
    o = np.isfinite(v); v = np.interp(np.arange(H), np.where(o)[0], v[o]).astype(np.float32); return cv2.GaussianBlur(np.median(np.lib.stride_tricks.sliding_window_view(np.pad(v, KM, 'edge'), 2 * KM + 1), 1).astype(np.float32)[:, None], (1, 0 + 9), 2)[:, 0]   # bỏ răng cưa do tách nền
KM = H // 160
EL, ER = (np.stack([muot(v) for v in e]) for e in E_)
# Đường viền miệng của từng ảnh, theo vị trí ngang u: góc trung gian lấy trung bình hai đường, không chồng hai miệng lên nhau
UM = np.linspace(-1, 1, 81)
def vien(k):
    r0 = np.arange(0, int(YO[k][dau_[k]] + 2.2 * G[v0])); X = np.interp(YA[k][r0], HA, C[k])[:, None] + UM[None] * np.interp(YA[k][r0], HA, GK[k])[:, None]; Y = np.repeat(YA[k][r0][:, None], 81, 1)
    ho = cv2.remap(AL[k], X.astype(np.float32), Y.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT) < .5; v = np.where(ho.any(0), len(r0) - ho[::-1].argmax(0), 0).astype(float); v[:3] = v[3:6].min(); v[-3:] = v[-6:-3].min()
    return np.median(np.lib.stride_tricks.sliding_window_view(np.pad(v, 3, 'edge'), 7), 1)
MIENG = moi(vien)
def ra_ngoai(y, k): return np.interp(y, HA, YA[k]) + np.minimum(y, 0) + np.maximum(y - (H - 1), 0)   # hàng thân -> hàng ảnh, quá mép ảnh thì đi tiếp ra ngoài, không lặp lại hàng cuối
def vien_day(k):   # đường viền đáy, cũng theo u: hàng thân cuối cùng còn tiêu
    r0 = np.arange(int(H - 3 * G[v1]), int(H + G[v1])); yk = ra_ngoai(r0, k); X = np.interp(yk, HA, C[k])[:, None] + UM[None] * np.interp(yk, HA, GK[k])[:, None]; Y = np.repeat(yk[:, None], 81, 1)
    co_ = cv2.remap(AL[k], X.astype(np.float32), Y.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT) > .5; v = np.where(co_.any(0), r0[0] + len(r0) - co_[::-1].argmax(0), r0[0]).astype(float); v[:3] = v[3:6].min(); v[-3:] = v[-6:-3].min()
    return np.median(np.lib.stride_tricks.sliding_window_view(np.pad(v, 3, 'edge'), 7), 1)
DAY = moi(vien_day)
GR, CR = np.interp(rows, HA, G)[:, None], np.stack([np.interp(rows, HA, v) for v in CS]); HR = [ra_ngoai(rows, k) for k in range(N)]; HINH = [None] * RA; KR = np.zeros(RA)
def dung(n):
    j = int(np.searchsorted(phi, goc_ra[n] + 1e-6, 'right') - 1); j2 = (j + 1) % N; kc = (phi[j2] - phi[j]) % 360 or 360; w = (goc_ra[n] - phi[j]) / kc; cap = [(j, 1 - w)] + ([(j2, w)] if w > 1e-3 else [])
    Gy = GR; yo = rows[:, None]; Ck = sum(CR[k] * v for k, v in cap)[:, None]; KR[n] = sum(KX[k] * v for k, v in cap)
    noi = lambda A: Ck + sum((np.interp(HR[k], HA, A[k]) - np.interp(HR[k], HA, C[k])) / np.interp(HR[k], HA, GK[k]) * v for k, v in cap)[:, None] * Gy   # mép đo trên ảnh k -> cùng bề ngang chung
    u = ((xx - Ck) / Gy).clip(-.995, .995); t = np.degrees(np.arcsin(u)); YY = np.repeat(yo, w2, 1)   # hàng thân ứng với mỗi điểm của hình ra: vòng ngang quanh thân hiện thành cung, đúng như mắt nhìn
    for _ in range(3): YY = np.interp(yy - np.interp(YY, HA, VA) * (np.sqrt(1 - u ** 2) - 1) - np.interp(YY, HA, VB) * u, rows, yo[:, 0])
    cy = (YY * UP).astype(np.float32)
    cx = ((t + TM) * PD).astype(np.float32).clip(0, nt - 1); f = sum(cv2.remap(FL[k], cx, cy, cv2.INTER_LINEAR) * v for k, v in cap); bx = ((t + goc_ra[n]) * PD - f[..., 0]) % NB
    im = cv2.remap(TW, bx.astype(np.float32), (cy - f[..., 1]).astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    im = im * (.80 + .20 * np.sqrt(1 - u ** 2))[..., None]          # sáng đều, mép hơi trầm cho ra khối tròn
    # miệng ống và viền đáy không nằm trên thân: lấy từ hình chụp gần nhất, xoay về đúng góc, chỉnh sáng cho khớp với thân ngay cạnh
    src, al, ws = 0, 0, 0
    for k, v in cap:
        lech = np.radians(((goc_ra[n] - phi[k] + 180) % 360) - 180); un = np.where(np.abs(lech) < 1e-4, (xx - Ck) / Gy, np.sin((np.arcsin(u) + lech).clip(-1.5, 1.5)))
        yk = HR[k]; X = (np.interp(yk, HA, C[k])[:, None] + un * np.interp(yk, HA, GK[k])[:, None]).astype(np.float32); Y = np.repeat(yk[:, None], w2, 1).astype(np.float32)
        a_ = cv2.remap(AL[k], X, Y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT).clip(0, 1); wa = (v * (a_ ** 2 + 1e-4))[..., None]; al = al + v * a_   # màu chỉ lấy từ hình có tiêu ở chỗ đó
        src = src + wa * cv2.remap(I[k], X, Y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).clip(0, 1); ws = ws + wa
    src = (src / ws) ** (1 / 2.2); g_ = np.abs(u) < .8
    def hs(h0, h1): n_ = (YY > h0) & (YY < h1) & g_; return np.median(im[n_]) / np.median(src[n_])
    # đoạn sát miệng: vệt bóng chạy dọc thân nên từng cột chỉnh theo vân sạch ngay bên dưới; mất luôn vệt loá lẫn đường ranh ngang
    def cot_mieng():
        n_ = ((YY > y0 + 4 * q_) & (YY < y0 + 34 * q_) & (np.abs(u) < .97) & (al > .9)).astype(np.float32)[..., None]; lam = lambda x: cv2.GaussianBlur((x * n_).sum(0)[None], (0, 0), max(1., .02 * float(GR[0, 0]) * k_))[0]
        t_, d_ = lam(np.repeat(n_[..., :1], 3, 2) * im), lam(np.repeat(n_[..., :1], 3, 2) * src); co = np.where(n_.sum((0, 2)) > 0)[0]
        if len(co) < 8: return hs(y0 + 3 * q_, y0 + 20 * q_), 9, 0
        g = (t_ + 1e-6) / (d_ + 1e-6); x_ = np.arange(w2); keo = lambda v: np.stack([np.interp(x_, co, v[co, c]) for c in range(3)], 1)[None].astype(np.float32); g3 = keo(g).clip(.15, 2); gs = g3.mean(2, keepdims=True)
        return g3, keo((t_ + 1e-6) / (lam(np.repeat(n_, 3, 2)) + 1e-6)), ((.8 - gs / np.median(gs[0, co])) / .2).clip(0, 1)   # hệ số, màu thân ngay dưới, cột dính bóng tới đâu
    g3, mau_t, dinh_ = cot_mieng()
    # cột ở rìa được nâng sáng nhiều; lòng ống hở ra ở khe miệng vốn đã sáng hơn thân thì chỉ nâng như giữa thân, không thì cháy vàng (chỉ ở rìa: mặt vát sáng giữa thân thì giữ)
    if np.ndim(g3): sg = src.mean(2, keepdims=True) * g3.mean(2, keepdims=True); w_ = ((sg / (mau_t.mean(-1, keepdims=True) + 1e-3) - 1.1) / .3).clip(0, 1) * ((np.abs(u) - .45) / .2).clip(0, 1)[..., None]; g3 = g3 * (1 - w_) + np.minimum(g3, np.median(g3, 1, keepdims=True)) * w_
    old = np.where(yy[..., None] < H / 2, src * g3, src * hs(y1 - 25 * q_, y1 - 3 * q_)); old = np.where(old > .75, .75 + (old - .75) * .4, old)
    old = np.where(yy[..., None] < H / 2, old * (1 - dinh_) + np.minimum(old, mau_t * 1.1) * dinh_, old)   # cột dính bóng: mép còn loá thì không cho sáng hơn thân
    # mặt vát miệng hắt đèn thành mảng trắng xanh, xanh tím. Tre, sơn, sừng không ngả xanh sáng như vậy: lấp bằng màu ngay quanh đó
    v_ = int(np.clip((YY < y0 + 8 * q_).any(1).nonzero()[0].max(initial=0) + 1, 1, h2)); o_ = old[:v_]; ar = al[:v_] > .5; xr = o_[..., 0] / (o_[..., 2] + 1e-3)
    lanh = ((xr - .86) / .08).clip(0, 1) * ((o_.mean(2) - .22) / .08).clip(0, 1) * ar; bk = float(GR[0, 0]) * k_
    if (lanh > .5).sum() > .0008 * bk * bk:
        lan = cv2.GaussianBlur(cv2.dilate(lanh.astype(np.float32), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * int(.05 * bk) + 1,) * 2)), (0, 0), max(1., .02 * bk))
        sach_ = (ar & (lan < .05)).astype(np.float32)[..., None]; tu, mau_ = 0, 0
        for sg_ in (.08, .25): b_ = lambda x: cv2.GaussianBlur(x.astype(np.float32), (0, 0), sg_ * bk); w_ = b_(sach_)[..., None]; tu = tu + b_(o_ * sach_) * (1 if sg_ < .1 else .02); mau_ = mau_ + w_ * (1 if sg_ < .1 else .02)
        old = old.copy(); old[:v_] = o_ * (1 - lan[..., None]) + np.where(mau_ > 1e-5, tu / (mau_ + 1e-6), o_) * lan[..., None]
    m = np.clip(np.minimum(YY - y0, y1 - YY) / (3 * q_), 0, 1)[..., None]; im = im * m + old * (1 - m)
    al = ((al - .5) * (1.5 if len(cap) == 1 else 6) + .45).clip(0, 1)   # góc trung gian: cắt dứt khoát, không để bóng mờ của hai hình chồng nhau
    if N != RA:   # góc trung gian: viền thân tính từ mép đo được, cho sắc
        l, r_ = noi(EL), noi(ER); th_ = (np.minimum(xx - l, r_ - xx) * k_ + .5).clip(0, 1); al = np.where((YY - y0 > Gy) & (y1 - YY > Gy), th_, np.where(YY < H / 2, np.minimum(th_, ((YY - sum(np.interp(u, UM, MIENG[k]) * v for k, v in cap)) * k_ + .5).clip(0, 1)), np.minimum(th_, ((sum(np.interp(u, UM, DAY[k]) * v for k, v in cap) - yo) * k_ + .5).clip(0, 1))))
    HINH[n] = np.dstack([im.clip(0, 1), al]).astype(np.float32)
list(pool.map(dung, range(RA)))
# Trả độ nghiêng rồi xoay quanh chân thân; mọi góc cùng một khung, cao đúng --cao
px_, py_ = TAMX * k_, CHAN * k_
def bien(n):
    y, x = np.where(HINH[n][..., 3] > .16); q = np.hypot(1, KR[n]); c, s_ = 1 / q, KR[n] / q; y = y - py_; x = x - px_ + KR[n] * np.minimum(y, 0); X, Y = x * c - y * s_, x * s_ + y * c; return X.min(), Y.min(), X.max(), Y.max()
bb = np.array(list(pool.map(bien, range(RA)))); le = a.cao / 200; bx0, by0, bx1, by1 = bb[:, 0].min() - le, bb[:, 1].min() - le, bb[:, 2].max() + le, bb[:, 3].max() + le; tl = a.cao / (by1 - by0)
def xoay(n):
    X, Y = np.meshgrid(np.arange(round((bx1 - bx0) * tl)) / tl + bx0, np.arange(a.cao) / tl + by0); q = np.hypot(1, KR[n]); c, s_ = 1 / q, KR[n] / q; y = Y * c - X * s_; x = (X * c + Y * s_ - KR[n] * np.minimum(y, 0) + px_).astype(np.float32); y = (y + py_).astype(np.float32)
    im = cv2.remap(HINH[n][..., :3], x, y, cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE).clip(0, 1); al = cv2.remap(HINH[n][..., 3], x, y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)
    HINH[n] = None; cv2.imwrite(f'{out}/{n + 1:02d}.webp', (np.dstack([im, al]) * 255).round().astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88])
list(pool.map(xoay, range(RA)))
if a.thu: cv2.imwrite(a.thu, (TT[::2] * 255).clip(0, 255).astype(np.uint8))
print('xong', out)
