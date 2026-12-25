"""12 ảnh quanh cây tiêu -> 36 góc xoay + mô hình Phòng 3D, chạy một lệnh.

  pip install rembg onnxruntime pillow pillow-heif numpy opencv-python-headless
  python3 tools/xoay360/lam-anh.py THU_MUC_ANH SO_HIEU [--mieng ...] [--goc ...]

Cách chụp
  - Bàn xoay chia 12 vạch, mỗi vạch một ảnh, xoay một chiều. Máy và đèn đứng yên cả vòng.
  - Ảnh số 1: hàng lỗ bấm quay thẳng vào máy. Các ảnh xếp theo tên tệp.
  - Cây tiêu đứng dọc, cao gần kín khung hình. Dùng ảnh gốc (lấy từ Drive), không dùng ảnh gửi qua chat.
  - Thư mục chỉ có 12 ảnh này; ảnh hai đầu để riêng và truyền qua --mieng, --goc (xem mo-hinh.py).

Kết quả ở assets/360/<số>/: 01.webp … 36.webp, anh-1.webp (chính diện), mo-hinh.glb.
"""
import argparse, os, shutil, subprocess, sys, tempfile
ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument('anh'); ap.add_argument('so', type=int); ap.add_argument('--ra', default='assets/360')
ap.add_argument('--khung', default='', help='X0,Y0,X1,Y1 quanh cây tiêu và đế; bỏ trống thì tự tìm')
ap.add_argument('--giu-de', action='store_true', help='không xoá đế'); ap.add_argument('--mau', default='', help='ảnh tách nền để lấy màu; thường không cần')
ap.add_argument('--mat', default='0', help='xem mo-hinh.py; 0 khi ảnh số 1 chụp chính diện hàng lỗ bấm')
ap.add_argument('--cao', default='2400'); ap.add_argument('--mieng', default=''); ap.add_argument('--goc', default='')
a = ap.parse_args(); D = os.path.dirname(os.path.abspath(__file__)); tam = tempfile.mkdtemp(prefix='tieu-')
def chay(ten, *v): print('==', ten, flush=True); subprocess.run([sys.executable, '-W', 'ignore', os.path.join(D, ten), *v], check=True)
them = lambda **k: [x for n, v in k.items() if v for x in ('--' + n, v)]
try:
    chay('xoay.py', a.anh, str(a.so), '--lon', tam, '--ra', a.ra, *them(khung=a.khung), *([] if a.giu_de else ['--bo-de']))
    chay('sach-bong.py', tam, str(a.so), '--ra', a.ra, '--cao', a.cao, *them(mau=a.mau))
    d = os.path.join(a.ra, f'{a.so:03d}'); shutil.copy(f'{d}/01.webp', f'{d}/anh-1.webp')
    chay('mo-hinh.py', str(a.so), '--ra', a.ra, '--mat', a.mat, *them(mieng=a.mieng, goc=a.goc))
finally: shutil.rmtree(tam, ignore_errors=True)
