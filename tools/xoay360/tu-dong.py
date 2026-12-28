"""Chạy trên GitHub Actions: đọc trang HangCho360 của bảng tính, dựng ảnh 360 cho các cây đang chờ.

  python3 tools/xoay360/tu-dong.py liet-ke    in số hiệu các cây cần dựng (nhanh, không cần thư viện)
  python3 tools/xoay360/tu-dong.py dung       tải ảnh từ Drive, dựng, ghi vào assets/360/<số>/ kèm xong.json

Không cần khoá hay mật khẩu: bảng tính và thư mục ảnh đều chia sẻ "bất kỳ ai có đường liên kết".
"""
import csv, io, json, os, re, shutil, subprocess, sys, tempfile, time, urllib.request
SHEET = '1Xfsw0LqgUq0vCm39x6cqBqfrjhUxZgziYQbAaBGJQ4I'
CSV = os.environ.get('HANG_CHO', f'https://docs.google.com/spreadsheets/d/{SHEET}/gviz/tq?tqx=out:csv&headers=1&sheet=HangCho360')
TAI = os.environ.get('TAI_ANH', 'https://drive.usercontent.google.com/download?id={}&export=download&confirm=t')
RA, MOI_LAN, SO_ANH = 'assets/360', 2, 12
D = os.path.dirname(os.path.abspath(__file__))

def tai(url, lan=4):
    for i in range(lan):
        try:
            with urllib.request.urlopen(url, timeout=180) as r: return r.read(), r.headers.get('Content-Type', '')
        except Exception:
            if i == lan - 1: raise
            time.sleep(5 * 2 ** i)

def cho():
    dong = list(csv.reader(io.StringIO(tai(CSV)[0].decode('utf-8-sig'))))
    if not dong or dong[0][:3] != ['Số hiệu', 'Tên pháp khí', 'Mã bộ ảnh']: return []   # chưa có trang HangCho360: Google trả về trang khác
    ra = []
    for d in dong[1:]:
        if len(d) < 5 or d[3] != 'Đang dựng' or not re.fullmatch(r'\d{1,4}', d[0]) or not re.fullmatch(r'b[0-9a-f]{10}', d[2]): continue
        ids = d[4].split()
        if len(ids) not in (SO_ANH, SO_ANH + 2) or not all(re.fullmatch(r'[\w-]{10,80}', i) for i in ids): continue
        try: cu = json.load(open(f'{RA}/{int(d[0]):03d}/xong.json'))
        except (OSError, ValueError): cu = {}
        if cu.get('ma') != d[2] or cu.get('lan', 9) < 3: ra.append((int(d[0]), d[2], ids))   # hỏng thì thử lại tối đa 3 lần
    return ra

def dung(n, ma, ids):
    out = f'{RA}/{n:03d}'; tam = tempfile.mkdtemp(); than = tam + '/than'; os.makedirs(than); kq = dict(ma=ma)
    try: cu = json.load(open(out + '/xong.json')); lan = cu.get('lan', 0) + 1 if cu.get('ma') == ma else 1
    except (OSError, ValueError): lan = 1
    try:
        tep = []
        for i, d in enumerate(ids):
            b, kieu = tai(TAI.format(d))
            if kieu.startswith('text/html'): raise RuntimeError(f'không tải được ảnh thứ {i + 1}, kiểm tra quyền chia sẻ thư mục')
            duoi = '.heic' if b[4:8] == b'ftyp' else '.png' if b[:4] == b'\x89PNG' else '.jpg'
            tep.append(f'{than if i < SO_ANH else tam}/{i + 1:02d}{duoi}'); open(tep[-1], 'wb').write(b)
        moi = tam + '/ra'; hai_dau = ['--mieng', tep[SO_ANH], '--goc', tep[SO_ANH + 1]] if len(ids) > SO_ANH else []
        p = subprocess.run([sys.executable, D + '/lam-anh.py', than, str(n), '--ra', moi, *hai_dau], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, timeout=1500)
        print(p.stdout, flush=True)
        if p.returncode: raise RuntimeError(next((x for x in reversed(p.stdout.splitlines()) if re.match(r'(Cần|Không|Các ảnh)', x)), 'máy không dựng được bộ ảnh này, xem nhật ký trên GitHub'))
        nguon = f'{moi}/{n:03d}'
        if len(os.listdir(nguon)) < 38: raise RuntimeError('thiếu tệp kết quả')
        if 'CẢNH BÁO' in p.stdout and os.path.exists(out + '/01.webp'):   # đừng thay bộ ảnh đang tốt bằng bộ kém hơn; thử lại cũng vậy nên thôi luôn
            lan = 3; raise RuntimeError('các ảnh mới khớp nhau chưa tốt nên giữ bộ ảnh cũ trên website. Hãy chụp lại: tiêu đứng thẳng, máy cố định')
        shutil.copytree(nguon, out, dirs_exist_ok=True)
        gc = []
        if 'CẢNH BÁO' in p.stdout: gc.append('Nên xem lại: các ảnh khớp nhau chưa tốt, có thể thiếu ảnh hoặc sai thứ tự')
        if '(không rõ, bỏ qua)' in p.stdout: gc.append('Không nhận ra vòng tròn trong ảnh miệng hoặc gốc nên dựng phỏng chừng đầu đó')
        xau = re.findall(r'^CHỤP LẠI (miệng|đáy) (.+)$', p.stdout, re.M)   # trang CanChupLai của bảng tính đọc đúng mẫu câu này
        if xau: gc.append(f"Nên chụp lại {' và '.join(x[0] for x in xau)}: {'; '.join(' '.join(x) for x in xau)}")
        if gc: kq['ghi_chu'] = '. '.join(gc)
    except Exception as e: kq['loi'] = str(e)[:200] if isinstance(e, RuntimeError) else 'máy không dựng được bộ ảnh này, xem nhật ký trên GitHub'; kq['lan'] = lan; print('LỖI', n, repr(e), flush=True)
    finally: shutil.rmtree(tam, ignore_errors=True)
    os.makedirs(out, exist_ok=True); json.dump(kq, open(out + '/xong.json', 'w'), ensure_ascii=False); print(n, kq, flush=True)

ds = cho()
if sys.argv[1:] == ['dung']:
    for x in ds[:MOI_LAN]: dung(*x)
else: print(' '.join(str(x[0]) for x in ds))
