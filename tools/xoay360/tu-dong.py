"""Chạy trên GitHub Actions: đọc trang HangCho360 của bảng tính, dựng ảnh 360 cho các cây đang chờ.

  python3 tools/xoay360/tu-dong.py liet-ke    in số hiệu các cây cần dựng (nhanh, không cần thư viện)
  python3 tools/xoay360/tu-dong.py dung       tải ảnh từ Drive, dựng, ghi vào assets/360/<số>/ kèm xong.json
  python3 tools/xoay360/tu-dong.py cu         in các cây dựng bằng bản công cụ cũ hơn BAN
  python3 tools/xoay360/tu-dong.py lai 3 165  dựng lại các cây này bằng công cụ hiện tại; giữ mặt cắt cũ, kém hơn thì giữ bộ cũ

Không cần khoá hay mật khẩu: bảng tính và thư mục ảnh đều chia sẻ "bất kỳ ai có đường liên kết".
"""
import csv, html, io, json, os, re, shutil, subprocess, sys, tempfile, time, urllib.request
SHEET = '1Xfsw0LqgUq0vCm39x6cqBqfrjhUxZgziYQbAaBGJQ4I'
CSV = os.environ.get('HANG_CHO', f'https://docs.google.com/spreadsheets/d/{SHEET}/gviz/tq?tqx=out:csv&headers=1&sheet=HangCho360')
TAI = os.environ.get('TAI_ANH', 'https://drive.usercontent.google.com/download?id={}&export=download&confirm=t')
THU_MUC, GOC_ANH = 'https://drive.google.com/embeddedfolderview?id={}', '1STMs-DsxaUyY2n5lQc9NRW2z217cuEGO'   # như ROOT_FOLDER_ID trong anh360-apps-script.gs
RA, MOI_LAN, SO_ANH = 'assets/360', 2, 12
BAN = 3   # tăng 1 mỗi khi sửa công cụ làm hình ra khác đi, để biết cây nào còn dựng bằng cách cũ (docs/06-anh-360.md)
D = os.path.dirname(os.path.abspath(__file__))

def cham():   # nạp khi cần: lệnh liet-ke chạy trên máy chưa cài thư viện
    import importlib.util; s = importlib.util.spec_from_file_location('cham_diem', D + '/cham-diem.py'); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m
def dong_hang(): return list(csv.reader(io.StringIO(tai(CSV)[0].decode('utf-8-sig'))))
def doc(n):
    try: return json.load(open(f'{RA}/{n:03d}/xong.json'))
    except (OSError, ValueError): return {}

def tai(url, lan=4):
    for i in range(lan):
        try:
            with urllib.request.urlopen(url, timeout=180) as r: return r.read(), r.headers.get('Content-Type', '')
        except Exception:
            if i == lan - 1: raise
            time.sleep(5 * 2 ** i)

def trong_thu_muc(i): return [(d, html.unescape(t)) for d, t in re.findall(r'id="entry-([\w-]{10,80})".*?flip-entry-title">([^<]*)', tai(THU_MUC.format(i))[0].decode(), re.S)]
def anh_hai_dau(n):
    """Bảng tính chỉ gửi ảnh hai đầu khi thư mục có đúng 2 ảnh. Có thêm ảnh nhìn suốt ống thì đọc thẳng thư mục, theo thứ tự chụp; lam-anh.py tự chọn 2 ảnh nét."""
    try:
        cay = next(i for i, t in trong_thu_muc(GOC_ANH) if re.match(rf'0*{n}\s*[–-]', t)); con = next((i for i, t in trong_thu_muc(cay) if t == 'Hai đầu'), None)
        return [i for i, t in sorted(trong_thu_muc(con) if con else [], key=lambda x: [int(s) if s.isdigit() else s for s in re.split(r'(\d+)', x[1])]) if re.search(r'\.(jpe?g|png|heic|webp)$', t, re.I)]
    except Exception as e: print('không đọc được thư mục Hai đầu của cây', n, repr(e)[:200], flush=True); return []

def cho():
    dong = dong_hang()
    if not dong or dong[0][:3] != ['Số hiệu', 'Tên pháp khí', 'Mã bộ ảnh']: return []   # chưa có trang HangCho360: Google trả về trang khác
    ra = []
    for d in dong[1:]:
        if len(d) < 5 or d[3] != 'Đang dựng' or not re.fullmatch(r'\d{1,4}', d[0]) or not re.fullmatch(r'b[0-9a-f]{10}', d[2]): continue
        ids = d[4].split()
        if len(ids) not in (SO_ANH, SO_ANH + 2) or not all(re.fullmatch(r'[\w-]{10,80}', i) for i in ids): continue
        cu = doc(int(d[0]))
        if cu.get('ma') != d[2] or cu.get('lan', 9) < 3: ra.append((int(d[0]), d[2], ids))   # hỏng thì thử lại tối đa 3 lần
    return ra

def dung(n, ma, ids, lai=False):
    out = f'{RA}/{n:03d}'; tam = tempfile.mkdtemp(); than = tam + '/than'; os.makedirs(than); kq = dict(ma=ma)
    truoc = doc(n); lan = truoc.get('lan', 0) + 1 if truoc.get('ma') == ma else 1
    try:
        tep = []; them = anh_hai_dau(n) if len(ids) == SO_ANH else []
        if len(them) < 2: them = []
        for i, d in enumerate([*ids, *them]):
            b, kieu = tai(TAI.format(d))
            if kieu.startswith('text/html'): raise RuntimeError(f'không tải được ảnh thứ {i + 1}, kiểm tra quyền chia sẻ thư mục')
            duoi = '.heic' if b[4:8] == b'ftyp' else '.png' if b[:4] == b'\x89PNG' else '.jpg'
            tep.append(f'{than if i < SO_ANH else tam}/{i + 1:02d}{duoi}'); open(tep[-1], 'wb').write(b)
        moi = tam + '/ra'; hai_dau = ['--mieng', tep[SO_ANH], '--goc', tep[SO_ANH + 1]] if len(ids) > SO_ANH else ['--dau', *tep[SO_ANH:]] if them else []
        dau_cu = ['--dau-cu', out + '/mo-hinh.glb'] if lai and os.path.exists(out + '/mo-hinh.glb') else []   # cùng bộ ảnh nên mặt cắt đã chỉnh tay vẫn đúng
        p = subprocess.run([sys.executable, D + '/lam-anh.py', than, str(n), '--ra', moi, *([] if dau_cu else hai_dau), *dau_cu], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, timeout=1500)
        print(p.stdout, flush=True)
        if p.returncode: raise RuntimeError(next((x for x in reversed(p.stdout.splitlines()) if re.match(r'(Cần|Không|Các ảnh)', x)), 'máy không dựng được bộ ảnh này, xem nhật ký trên GitHub'))
        nguon = f'{moi}/{n:03d}'
        if len(os.listdir(nguon)) < 38: raise RuntimeError('thiếu tệp kết quả')
        if 'CẢNH BÁO' in p.stdout and not lai and os.path.exists(out + '/01.webp'):   # đừng thay bộ ảnh đang tốt bằng bộ kém hơn; thử lại cũng vậy nên thôi luôn
            lan = 3; raise RuntimeError('các ảnh mới khớp nhau chưa tốt nên giữ bộ ảnh cũ trên website. Hãy chụp lại: tiêu đứng thẳng, máy cố định')
        c = cham(); do, sai = c.cham(nguon); print('chấm điểm', do, sai, flush=True)
        if os.path.exists(out + '/01.webp'):
            kem = c.kem_di(do, c.cham(out)[0])
            if lai and (k_ := c.khac_dang(nguon, out)) > .02: print('GIỮ BỘ CŨ', n, f'vì dáng khác {k_:.1%}: phải xem bằng mắt rồi mới thay', flush=True); return
            if kem and lai: print('GIỮ BỘ CŨ', n, 'vì bản mới kém đi:', ghi_nhan(c, kem), flush=True); return
        shutil.copytree(nguon, out, dirs_exist_ok=True); kq.update(ban=BAN, diem=do)
        gc = [truoc['ghi_chu']] if lai and truoc.get('ghi_chu') else []
        xem = [c.PHEP[k][0].split(',')[0].split(':')[0] for k in do if c.muc(k, do[k]) == 2]   # chỉ báo lỗi chắc chắn; mức "xem lại" nằm trong nhật ký và cham-diem.py
        if xem and not lai: gc.append('Máy chấm thấy: ' + '; '.join(xem))
        if 'CẢNH BÁO' in p.stdout and not lai: gc.append('Nên xem lại: các ảnh khớp nhau chưa tốt, có thể thiếu ảnh hoặc sai thứ tự')
        if '(không rõ, bỏ qua)' in p.stdout: gc.append('Không nhận ra vòng tròn trong ảnh miệng hoặc gốc nên dựng phỏng chừng đầu đó')
        if '(không chọn được 2 ảnh nét)' in p.stdout: gc.append('Thư mục Hai đầu có nhiều ảnh mà máy không chọn được 2 ảnh nét; hãy chuyển ảnh nhìn suốt sang thư mục Suốt ống')
        xau = re.findall(r'^CHỤP LẠI (miệng|đáy) (.+)$', p.stdout, re.M)   # trang CanChupLai của bảng tính đọc đúng mẫu câu này
        if xau: gc.append(f"Nên chụp lại {' và '.join(x[0] for x in xau)}: {'; '.join(' '.join(x) for x in xau)}")
        if gc: kq['ghi_chu'] = '. '.join(gc)
    except Exception as e:
        if lai: print('GIỮ BỘ CŨ', n, repr(e)[:300], flush=True); return   # dựng lại hỏng thì website không đổi gì
        kq['loi'] = str(e)[:200] if isinstance(e, RuntimeError) else 'máy không dựng được bộ ảnh này, xem nhật ký trên GitHub'; kq['lan'] = lan; print('LỖI', n, repr(e), flush=True)
    finally: shutil.rmtree(tam, ignore_errors=True)
    os.makedirs(out, exist_ok=True); json.dump(kq, open(out + '/xong.json', 'w'), ensure_ascii=False); print(n, kq, flush=True)

def ghi_nhan(c, ks): return ', '.join(c.PHEP[k][0].split(',')[0] for k in ks)

lenh = sys.argv[1:2]
if lenh == ['cu']: print(' '.join(str(int(d)) for d in sorted(os.listdir(RA)) if d.isdigit() and doc(int(d)).get('ban', 1) < BAN and not json.load(open(D + '/rieng.json')).get(str(int(d)), {}).get('giu'))); raise SystemExit
if lenh == ['lai']:
    muon = {int(x) for x in sys.argv[2:]}; rieng = json.load(open(D + '/rieng.json'))
    for d in dong_hang()[1:]:
        if not d[0].isdigit() or int(d[0]) not in muon: continue
        n, ids = int(d[0]), d[4].split()
        if rieng.get(str(n), {}).get('giu') or doc(n).get('ma') != d[2] or len(ids) < SO_ANH: print('bỏ qua', n, rieng.get(str(n), {}).get('giu', 'bộ ảnh trên Drive không phải bộ đang dùng')); continue
        dung(n, d[2], ids, lai=True)
    raise SystemExit
ds = cho()
if sys.argv[1:] == ['dung']:
    for x in ds[:MOI_LAN]: dung(*x)
else: print(' '.join(str(x[0]) for x in ds))
