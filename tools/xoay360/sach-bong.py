"""Khử vết bóng đèn và làm nét 36 góc xoay.

  pip install opencv-python-headless
  python3 tools/xoay360/xoay.py ... --lon THU_MUC      (36 hình cỡ gốc, hoặc 12 ảnh chụp)
  python3 tools/xoay360/sach-bong.py THU_MUC SO_HIEU [--ra assets/360] [--cao 2400]

Đèn và máy đứng yên còn tiêu xoay, nên vết bóng nằm cố định trên khung hình, vân tre thì di chuyển. Ở mỗi chỗ của
khung hình, màu chụp = độ sáng đèn x màu tre + bóng; so nhiều góc với nhau thì tách được bóng ra.
Mỗi điểm trên thân sau đó gộp từ nhiều góc nhìn nên nét và ít nhiễu hơn một khung hình.
"""
import argparse, glob, os
from concurrent.futures import ThreadPoolExecutor
import cv2, numpy as np
ap = argparse.ArgumentParser(); ap.add_argument('vao'); ap.add_argument('so', type=int); ap.add_argument('--ra', default='assets/360')
ap.add_argument('--cao', type=int, default=2400); ap.add_argument('--net', type=float, default=1.0); ap.add_argument('--thu', default=''); ap.add_argument('--mau', default='', help='ảnh tách nền không bóng (anh-1.webp) để lấy màu'); a = ap.parse_args()
ds = sorted(glob.glob(a.vao + '/[0-9]*.png')); N, TAU = len(ds), 2 * np.pi; RA = 36; cv2.setNumThreads(1); pool = ThreadPoolExecutor(os.cpu_count()); moi = lambda f: list(pool.map(f, range(N)))
raw = [cv2.imread(f, cv2.IMREAD_UNCHANGED) for f in ds]; assert N >= 8, 'cần ít nhất 8 hình'
Z = np.stack(raw).astype(np.float32) / 255; AL = Z[..., 3]; I = Z[..., :3] ** 2.2; H, W = AL.shape[1:]
B = AL > .5; UP = 2 if H < 3000 else 1; q_ = 2 // UP                                       # vân trải gấp đôi độ mịn theo chiều dọc

# Hình học: tâm và bán kính từng hàng, làm mượt theo hàng
L = np.where(B.any(2), B.argmax(2), np.nan); R = np.where(B.any(2), W - 1 - B[:, :, ::-1].argmax(2), np.nan)
full = np.isfinite(L).all(0); ya, yb = np.where(full)[0][[0, -1]]
C = (L + R) / 2; G = np.nanmedian((R - L + 1) / 2, 0)
C = np.stack([np.interp(np.arange(H), np.where(np.isfinite(c))[0], c[np.isfinite(c)]) for c in C]).astype(np.float32)
C = np.stack([cv2.GaussianBlur(c[:, None], (1, 31), 6)[:, 0] for c in C])
G = np.interp(np.arange(H), np.where(np.isfinite(G))[0], G[np.isfinite(G)]).astype(np.float32); G = cv2.GaussianBlur(cv2.medianBlur(G[:, None], 5), (1, 5), 1)[:, 0]

# Trải từng hình ra theo góc: cột = góc so với chính diện
TM = 72; PD = 2; nt = 2 * TM * PD + 1; th = np.radians(np.linspace(-TM, TM, nt)); Yt = np.arange(H * UP, dtype=np.float32) / UP
def trai(im, k, flow=None, inter=cv2.INTER_CUBIC):
    X = np.interp(Yt, np.arange(H), C[k])[:, None] + (np.interp(Yt, np.arange(H), G) - .7)[:, None] * np.sin(th)[None]; Y = np.repeat(Yt[:, None], nt, 1)
    return cv2.remap(im, X.astype(np.float32), Y.astype(np.float32), inter, borderMode=cv2.BORDER_REPLICATE)
P = np.stack(moi(lambda k: trai(I[k], k))).clip(0, 1); V = np.stack(moi(lambda k: trai(AL[k], k, inter=cv2.INTER_LINEAR)))

# Bước góc giữa hai hình, đo từ vân
# (trừ trung bình 36 hình: phần đứng yên chính là bóng đèn, để lại sẽ kéo lệch phép đo)
lum = np.log(P.mean(3) + .03); lum -= lum.mean(0); hp = lum - np.stack(moi(lambda k: cv2.blur(lum[k], (61, 61)))); step = []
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
if d2 > d1:   # bàn xoay chiều ngược lại: đảo thứ tự hình
    print('-> đảo thứ tự hình'); step = s2; P, V, AL, I, C, hp = (x[nguoc] for x in (P, V, AL, I, C, hp))
if max(d1, d2) < .25: print('CẢNH BÁO: các hình khớp nhau yếu, xem lại ảnh có đủ, đúng thứ tự không')
print('bước góc', step.round(1).tolist(), 'tổng', step.sum().round(1))
if not 290 < step.sum() < 430: print('CẢNH BÁO: tổng góc xa 360, có thể thiếu ảnh hoặc xoay không đều'); 
if N != RA:   # ảnh chụp theo vạch chia đều: thân ít vân thì phép đo có lúc lệch hẳn, khi đó tin vạch bàn xoay
    sai = np.abs(step - 360 / N) > 72 / N
    if sai.any(): print('đo bước góc không chắc ở hình', (np.where(sai)[0] + 1).tolist(), '-> lấy theo vạch'); step[sai] = 360 / N
step *= 360 / step.sum()
phi = np.r_[0, np.cumsum(step)[:-1]]                                        # độ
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
        lo = lambda x: cv2.resize(cv2.GaussianBlur(cv2.resize(x, (nt // 4, H * UP // 4), interpolation=cv2.INTER_AREA), (0, 0), 3, sigmaY=6), (nt, H * UP), interpolation=cv2.INTER_LINEAR)
        f = lo(f * m) / np.maximum(lo(m)[..., None], 1e-3); FL[k] += f; return np.abs(f).mean()
    print('khớp vòng', vong, 'dịch trung bình', np.mean(moi(khop)).round(3), flush=True)
Q, WV = lay()

# Tách bóng: hồi quy theo từng chỗ của khung hình (hàng, góc nhìn), từng màu
nho = lambda x: cv2.resize(x, (nt // 2, H * UP // 4), interpolation=cv2.INTER_AREA); to = lambda x: cv2.resize(x, (nt, H * UP), interpolation=cv2.INTER_LINEAR)
bw = lambda x: cv2.GaussianBlur(x, (0, 0), 1.5, sigmaY=5); QN = moi(lambda k: nho(Q[k])); wn = moi(lambda k: nho(doi(V[k], FL[k], cv2.INTER_LINEAR) ** 8)[..., None])
thn = np.degrees(np.interp((np.arange(nt // 2) + .5) * 2 - .5, np.arange(nt), th)); mid = np.abs(thn) < 55
s0 = bw(sum(wn))[..., None]; sy = bw(sum(q * u for q, u in zip(QN, wn))) / s0
nb, hn = NB // 2, H * UP // 4; cn = [(cot(k)[::2][:nt // 2] // 2) % nb for k in range(N)]; gn = nho(np.repeat(gw[None], H * UP, 0)); WN = [gn * u[..., 0] for u in wn]
def gopn(q, w):
    acc = np.zeros((hn, nb, 3), np.float32); t = np.zeros((hn, nb, 1), np.float32)
    for k in range(N): acc[:, cn[k]] += q[k] * w[k][..., None]; t[:, cn[k]] += w[k][..., None]
    return acc / np.maximum(t, 1e-6)
def tin(E, T0, W): return lambda k, c: W[k] * np.exp(-((E[k] - T0[:, c[k]]).mean(2) / (.10 * T0[:, c[k]].mean(2) + .004)).clip(0) ** 2)
def nenmau(T, tl):   # màu tre quanh mỗi điểm trên vân, trung bình rộng khoảng 60 độ
    n = T.shape[1]; e = n // 6; g = cv2.blur(np.concatenate([T[:, -e:], T, T[:, :e]], 1), (e | 1, int(max(3, H * tl // 60)) | 1)); return g[:, e:-e]
def tru(q, Sp, D, nm):   # trừ bóng nhưng không để tối hơn màu tre quanh đó (tiêu bóng loáng: trừ quá tay sẽ thành sọc đen); chỗ vốn tối như chữ, lỗ bấm thì giữ
    e = (q - Sp) / D; ye, yn = e.mean(-1, keepdims=True), nm.mean(-1, keepdims=True); yq = (q / D).mean(-1, keepdims=True); m = .15 * yn + 1e-5
    y = np.minimum(yq, SAN * yn); t = ((y - ye) / m + .5).clip(0, 1)            # chuyển dần, không để lại đường viền
    return (e * (1 - t) + nm * (y / np.maximum(yn, 1e-5)) * t).clip(0, 1)
SAN = .92
T = gopn(QN, WN); mau = np.ones(3, np.float32)
for vong in range(25):
    M = [T[:, c] for c in cn]; sx = bw(sum(m * u for m, u in zip(M, wn))) / s0
    vx = bw(sum(m * m * u for m, u in zip(M, wn))) / s0 - sx ** 2; vxy = bw(sum(m * q * u for m, q, u in zip(M, QN, wn))) / s0 - sx * sy
    D = ((vxy.sum(2) + 1e-3) / (vx.sum(2) + 1e-3)).clip(.4, 1.6)[..., None]; D /= D[:, mid].mean(1)[:, None]      # độ sáng đèn, chung cho ba màu
    Sp = sy - D * sx; Sp = (Sp - np.percentile(Sp[:, mid], 15, axis=1)[:, None]).clip(0)
    # bóng là ánh đèn phản chiếu nên cả cây chỉ có một màu bóng
    big = Sp[60:-120, mid].reshape(-1, 3); big = big[big.mean(1) > np.percentile(big.mean(1), 85)]; mau = big.mean(0) / big.mean(); Sp = (Sp @ mau / (mau @ mau))[..., None] * mau
    nm = nenmau(T, UP / 4); E = [tru(q, Sp, D, nm[:, c]) for q, c in zip(QN, cn)]; T0 = gopn(E, WN); f = tin(E, T0, WN); T = gopn(E, [f(k, cn) for k in range(N)])
print('màu bóng (xanh, lục, đỏ)', mau.round(2))
to_v = lambda x: cv2.resize(x, (NB, H * UP), interpolation=cv2.INTER_LINEAR); cc = [cot(k) for k in range(N)]; TN = T; D, Sp = to(D)[..., None], to(Sp); nm = to_v(nenmau(TN, UP / 4)); E = moi(lambda k: tru(Q[k], Sp, D, nm[:, cc[k]])); T0 = gop(E, WV); f = tin(E, T0, WV); T = gop(E, moi(lambda k: f(k, cc))); mid = np.abs(np.degrees(th)) < 55

# Màu chung theo ảnh chụp không bóng: độ sáng và độ đậm trung bình
if a.mau:
    r = cv2.imread(a.mau, cv2.IMREAD_UNCHANGED); r = r[int(r.shape[0] * .05):int(r.shape[0] * .9)]; r = r[r[..., 3] > 250][:, :3] / 255.
    t = T[int(.05 * len(T)):int(.9 * len(T)), ::2].reshape(-1, 3).clip(0, 1) ** (1 / 2.2); yr, yt = r.mean(1), t.mean(1)
    pp = np.linspace(2, 98, 25); ga = np.clip(yr.std() / yt.std(), .9, 1.15); dr, dt = (r - yr[:, None]).mean(0) / yr.mean(), (t - yt[:, None]).mean(0) / yt.mean(); sat = np.clip(np.sqrt((dr ** 2).sum() / (dt ** 2).sum()), .7, 1.4) * yr.mean() / yt.mean(); print('màu ảnh / màu vân', (r.mean(0) / yr.mean()).round(2), (t.mean(0) / yt.mean()).round(2))
    print('chỉnh theo ảnh: tương phản', ga.round(2), 'độ đậm', sat.round(2), 'độ sáng', yt.mean().round(3), '->', yr.mean().round(3))
    def chinh(g): y = g.mean(-1, keepdims=True); return ((y - yt.mean()) * ga + yr.mean() + (g - y) * sat).clip(0, 1)
else: chinh = lambda g: g

print('bóng lớn nhất / màu tre', np.percentile((Sp.mean(2) / T.mean((1, 2))[:, None])[100 * UP:-200 * UP, mid], [50, 90, 99.5]).round(2))

# Làm nét: vân trải có nhiều hình gộp lại nên chịu được
def net(x, s, k): return x + k * (x - cv2.GaussianBlur(x, (0, 0), s * PD * 180 / np.pi / G.mean(), sigmaY=s * UP))
wrap = lambda x: np.concatenate([x[:, -60:], x, x[:, :60]], 1)
g = wrap(T.clip(0, 1) ** (1 / 2.2)); y = g.mean(2, keepdims=True); y2 = net(net(y[..., 0], 1.6, .9 * a.net), .8, .9 * a.net)[..., None]
lo, hi = cv2.erode(y[..., 0], np.ones((7, 9)))[..., None], cv2.dilate(y[..., 0], np.ones((7, 9)))[..., None]
g = (g + (y2.clip(lo - .03, hi + .03) - y) * ((y - .12) / .15).clip(0, 1)).clip(0, 1); TT = chinh(g[:, 60:-60])

# Dựng lại 36 hình từ vân sạch, giữ nguyên viền và vị trí thật của từng hình
k_ = a.cao / H; w2, h2 = round(W * k_), a.cao; xx, yy = np.meshgrid((np.arange(w2) + .5) / k_ - .5, (np.arange(h2) + .5) / k_ - .5); out = f'{a.ra}/{a.so:03d}'; os.makedirs(out, exist_ok=True)
rows = yy[:, 0]; Gy = np.interp(rows, np.arange(H), G)[:, None]; TW = np.concatenate([TT, TT[:, :8]], 1).astype(np.float32)
y0 = int(np.max([np.where(AL[k][:, int(C[k][ya + 20 * q_]) - int(G[ya + 20 * q_] * .8):int(C[k][ya + 20 * q_]) + int(G[ya + 20 * q_] * .8)].min(1) > .5)[0][0] for k in range(N)])) + 2 * q_
y1 = int(np.min([np.where(AL[k][:, int(C[k][yb - 30 * q_]) - int(G[yb - 30 * q_] * .8):int(C[k][yb - 30 * q_]) + int(G[yb - 30 * q_] * .8)].min(1) > .5)[0][-1] for k in range(N)])) - 2 * q_
print('dùng vân gộp từ hàng', y0, 'đến', y1, 'trên', H)
# 36 góc ra; góc nằm giữa hai hình chụp thì lấy hình học trung gian của hai hình đó
goc_ra = phi if N == RA else np.arange(RA) * 360 / RA; E_ = np.stack([np.where(B_.any(1), B_.argmax(1), np.nan) for B_ in AL > .5]), np.stack([np.where(B_.any(1), W - 1 - B_[:, ::-1].argmax(1), np.nan) for B_ in AL > .5])
def muot(v):   # mép thân trơn, chính xác dưới một điểm ảnh
    o = np.isfinite(v); v = np.interp(np.arange(H), np.where(o)[0], v[o]).astype(np.float32); return cv2.GaussianBlur(cv2.medianBlur(v[:, None], 5), (1, 0 + 5), 1.2)[:, 0]
EL, ER = (np.stack([muot(v) for v in e]) for e in E_)
def dung(n):
    j = int(np.searchsorted(phi, goc_ra[n] + 1e-6, 'right') - 1); j2 = (j + 1) % N; kc = (phi[j2] - phi[j]) % 360 or 360; w = (goc_ra[n] - phi[j]) / kc; cap = [(j, 1 - w)] + ([(j2, w)] if w > 1e-3 else [])
    tron = lambda A: sum(A[k] * v for k, v in cap); Ck = np.interp(rows, np.arange(H), tron(C))[:, None]
    u = ((xx - Ck) / Gy).clip(-.995, .995); t = np.degrees(np.arcsin(u))
    cx = ((t + TM) * PD).astype(np.float32).clip(0, nt - 1); cy = (yy * UP).astype(np.float32)
    f = sum(cv2.remap(FL[k], cx, cy, cv2.INTER_LINEAR) * v for k, v in cap); bx = ((t + goc_ra[n]) * PD - f[..., 0]) % NB
    im = cv2.remap(TW, bx.astype(np.float32), (cy - f[..., 1]).astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    im = im * (.80 + .20 * np.sqrt(1 - u ** 2))[..., None]          # sáng đều, mép hơi trầm cho ra khối tròn
    # miệng ống và viền đáy không nằm trên thân: lấy từ hình chụp gần nhất, xoay về đúng góc, chỉnh sáng cho khớp với thân ngay cạnh
    src, al = 0, 0
    for k, v in cap:
        lech = np.radians(((goc_ra[n] - phi[k] + 180) % 360) - 180); un = np.where(np.abs(lech) < 1e-4, (xx - Ck) / Gy, np.sin((np.arcsin(u) + lech).clip(-1.5, 1.5)))
        X = (np.interp(rows, np.arange(H), C[k])[:, None] + un * Gy).astype(np.float32); Y = yy.astype(np.float32)
        src = src + v * cv2.remap(I[k], X, Y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).clip(0, 1); al = al + v * cv2.remap(AL[k], X, Y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT).clip(0, 1)
    src = src ** (1 / 2.2); g_ = np.abs(u) < .8
    def hs(h0, h1): n_ = (yy > h0) & (yy < h1) & g_; return np.median(im[n_]) / np.median(src[n_])
    old = np.where(yy[..., None] < H / 2, src * hs(y0 + 3 * q_, y0 + 20 * q_), src * hs(y1 - 25 * q_, y1 - 3 * q_)); old = np.where(old > .75, .75 + (old - .75) * .4, old)
    m = np.clip(np.minimum(yy - y0, y1 - yy) / (3 * q_), 0, 1)[..., None]; im = im * m + old * (1 - m)
    al = ((al - .5) * (1.5 if len(cap) == 1 else 6) + .45).clip(0, 1)   # góc trung gian: cắt dứt khoát, không để bóng mờ của hai hình chồng nhau
    if N != RA:   # góc trung gian: viền thân tính từ mép đo được, cho sắc
        l, r_ = (np.interp(rows, np.arange(H), tron(e))[:, None] for e in (EL, ER)); th_ = (np.minimum(xx - l, r_ - xx) * k_ + .5).clip(0, 1); al = np.where(m[..., 0] >= 1, th_, np.minimum(al, th_))
    cv2.imwrite(f'{out}/{n + 1:02d}.webp', (np.dstack([im.clip(0, 1), al]) * 255).round().astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88])
list(pool.map(dung, range(RA)))
if a.thu: cv2.imwrite(a.thu, (TT[::2] * 255).clip(0, 255).astype(np.uint8))
print('xong', out)
