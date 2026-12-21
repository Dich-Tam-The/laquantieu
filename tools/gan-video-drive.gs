/**
 * Tự gắn video "Thầy đọc kệ" từ Google Drive vào cột K của bảng tính "Tiêu Sách".
 *
 * Cách dùng: dán toàn bộ tệp này vào Tiện ích mở rộng → Apps Script của bảng tính,
 * rồi chạy "Video đọc kệ → Cài đặt lần đầu" trên thanh menu của bảng tính.
 * Hướng dẫn đầy đủ: docs/05-video-drive.md
 *
 * Mỗi 10 phút script:
 *   1. Xem các tệp trong thư mục chờ (CAU_HINH.thuMucCho, hoặc "Chờ gắn" do script tạo).
 *   2. Lấy số hiệu ở đầu tên tệp ("4.mp4", "004 Shaku.mov" → số 4; "0.mp4" → Shaku Hachi).
 *   3. Tìm dòng của Sheet1 có cột P (số hiệu) bằng số đó.
 *   4. Mở chia sẻ "Bất kỳ ai có đường liên kết đều có thể xem" cho video,
 *      ghi link vào cột K, chuyển video sang thư mục "Đã gắn".
 *   5. Tệp không gắn được (sai tên, không có số hiệu, cột K đã có link…) được chuyển sang
 *      "Cần xem lại". Mọi việc đều ghi vào trang "NhatKyVideo".
 */

const CAU_HINH = {
  // Thư mục Drive có sẵn để thả video (dán link hoặc mã thư mục). Để trống '' thì script tự tạo
  // thư mục "Video đọc kệ (La Quán Tiêu)/Chờ gắn" trong Drive của người cài.
  thuMucCho: 'https://drive.google.com/drive/folders/1qBoSUZjcFFv6YF5fNgAPrBEND5lT7TDg',
  thuMucGoc: 'Video đọc kệ (La Quán Tiêu)',
  tenThuMucCho: 'Chờ gắn',
  thuMucXong: 'Đã gắn',
  thuMucLoi: 'Cần xem lại',
  trang: 'Sheet1',
  trangNhatKy: 'NhatKyVideo',
  dongDau: 2,      // dòng 1 là tiêu đề
  cotTen: 3,       // C: tên pháp khí
  cotVideo: 11,    // K: link video Thầy đọc kệ
  cotSoHieu: 16,   // P: số hiệu trên website
  soPhut: 10,      // chu kỳ chạy tự động: 1, 5, 10, 15 hoặc 30
};

const DUOI_VIDEO = /\.(mp4|mov|m4v|webm|avi|mkv|3gp|mpe?g|wmv)$/i;

/* ---------- Menu ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Video đọc kệ')
    .addItem('Gắn video ngay', 'ganVideoNgay')
    .addItem('Mở thư mục video', 'moThuMucCho')
    .addSeparator()
    .addItem('Cài đặt lần đầu', 'caiDat')
    .addItem('Tắt chạy tự động', 'tatTuDong')
    .addToUi();
}

/** Tạo thư mục, trang nhật ký và lịch chạy tự động. Chạy lại nhiều lần cũng không sao. */
function caiDat() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const p = PropertiesService.getScriptProperties();
  p.setProperty('bangTinh', ss.getId());

  let goc;
  const ma = String(CAU_HINH.thuMucCho || '').trim();
  if (ma) {
    // Thư mục có sẵn: video thả thẳng vào đây; "Đã gắn" và "Cần xem lại" là thư mục con của nó.
    const id = (ma.match(/folders\/([\w-]+)/) || ma.match(/[?&]id=([\w-]+)/) || [, ma])[1];
    try { goc = DriveApp.getFolderById(id); goc.getName(); } catch (e) {
      SpreadsheetApp.getUi().alert('Không mở được thư mục ' + ma + '.\n\nTài khoản đang cài script phải là chủ ' +
        'hoặc có quyền chỉnh sửa thư mục này.');
      return;
    }
    if (p.getProperty('cho') !== goc.getId()) { p.deleteProperty('xong'); p.deleteProperty('loi'); }
    p.setProperty('cho', goc.getId());
  } else {
    goc = layThuMuc_(p, 'goc', () => DriveApp.getRootFolder(), CAU_HINH.thuMucGoc);
    if (p.getProperty('cho') === p.getProperty('goc')) { p.deleteProperty('cho'); p.deleteProperty('xong'); p.deleteProperty('loi'); }
    layThuMuc_(p, 'cho', () => goc, CAU_HINH.tenThuMucCho);
  }
  layThuMuc_(p, 'xong', () => goc, CAU_HINH.thuMucXong);
  layThuMuc_(p, 'loi', () => goc, CAU_HINH.thuMucLoi);
  trangNhatKy_(ss);

  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'ganVideo')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('ganVideo').timeBased().everyMinutes(CAU_HINH.soPhut).create();

  SpreadsheetApp.getUi().alert(
    'Đã cài đặt xong.\n\n' + noiLuu_(goc) +
    'Thả video vào thư mục "' + DriveApp.getFolderById(p.getProperty('cho')).getName() +
    '", đặt tên tệp bắt đầu bằng số hiệu ' +
    '(ví dụ 4.mp4). Cứ ' + CAU_HINH.soPhut + ' phút, script sẽ tự ghi link vào cột K.\n\n' +
    'Link thư mục: ' + DriveApp.getFolderById(p.getProperty('cho')).getUrl());
}

/**
 * Cho biết video thả vào thư mục sẽ tính dung lượng của ai.
 * Tệp trong Drive dùng chung (Shared drive) thuộc về công ty, không có chủ là cá nhân;
 * tệp trong "Drive của tôi" luôn tính vào dung lượng của người tải lên, kể cả khi thư mục là của người khác.
 */
function noiLuu_(thuMuc) {
  let chu = null;
  try { chu = thuMuc.getOwner(); } catch (_) { /* Drive dùng chung không có chủ cá nhân */ }
  if (!chu) return 'Thư mục nằm trong Drive dùng chung của công ty: video tải lên tính vào dung lượng của công ty, ' +
    'không tính vào Drive cá nhân.\n\n';
  return 'LƯU Ý: thư mục này nằm trong "Drive của tôi" của ' + chu.getEmail() + ', không phải Drive dùng chung. ' +
    'Video ai tải lên thì người đó là chủ, nên vẫn tính vào dung lượng Drive của người tải lên. ' +
    'Muốn không tốn dung lượng cá nhân, hãy dùng một thư mục trong Drive dùng chung (Shared drive) của công ty.\n\n';
}

function tatTuDong() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'ganVideo')
    .forEach(t => ScriptApp.deleteTrigger(t));
  SpreadsheetApp.getUi().alert('Đã tắt chạy tự động. Chạy "Cài đặt lần đầu" để bật lại.');
}

function moThuMucCho() {
  const id = PropertiesService.getScriptProperties().getProperty('cho');
  if (!id) return SpreadsheetApp.getUi().alert('Chưa cài đặt. Chọn "Video đọc kệ → Cài đặt lần đầu".');
  const url = DriveApp.getFolderById(id).getUrl();
  SpreadsheetApp.getUi().showModelessDialog(
    HtmlService.createHtmlOutput('<p style="font-family:sans-serif">Thả video vào thư mục:<br><a href="' + url +
      '" target="_blank">' + url + '</a></p>').setWidth(460).setHeight(110), 'Video đọc kệ');
}

function ganVideoNgay() {
  const kq = ganVideo();
  SpreadsheetApp.getUi().alert(kq ? 'Đã gắn ' + kq.xong + ' video, ' + kq.loi +
    ' tệp cần xem lại. Chi tiết ở trang "' + CAU_HINH.trangNhatKy + '".' : 'Script đang chạy ở nơi khác, thử lại sau ít phút.');
}

/* ---------- Việc chính ---------- */

/** Gắn các video trong thư mục chờ. Trả về { xong, loi }, hoặc null nếu đang có lần chạy khác. */
function ganVideo() {
  const khoa = LockService.getScriptLock();
  if (!khoa.tryLock(1000)) return null;
  try {
    const p = PropertiesService.getScriptProperties();
    if (!p.getProperty('cho')) throw new Error('Chưa cài đặt: chọn "Video đọc kệ → Cài đặt lần đầu".');
    const ss = SpreadsheetApp.openById(p.getProperty('bangTinh'));
    const sh = ss.getSheetByName(CAU_HINH.trang);
    const cho = DriveApp.getFolderById(p.getProperty('cho'));
    const xong = DriveApp.getFolderById(p.getProperty('xong'));
    const loi = DriveApp.getFolderById(p.getProperty('loi'));
    const nk = trangNhatKy_(ss);

    const soDong = sh.getLastRow() - CAU_HINH.dongDau + 1;
    const duLieu = soDong > 0 ? sh.getRange(CAU_HINH.dongDau, 1, soDong, CAU_HINH.cotSoHieu).getValues() : [];
    const kq = { xong: 0, loi: 0 };

    const tep = cho.getFiles();
    while (tep.hasNext()) {
      const f = tep.next();
      const ten = f.getName();
      let soHieu = '';
      try {
        const viec = xuLyTep_(f, duLieu);
        soHieu = viec.soHieu;
        if (viec.loi) throw new Error(viec.loi);

        try {
          f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        } catch (e) {
          throw new Error('không mở được chia sẻ "Bất kỳ ai có đường liên kết" (' + e.message + '). ' +
            'Drive của công ty có thể đang chặn chia sẻ ra ngoài: nhờ quản trị viên cho phép, ' +
            'hoặc người cài script cần quyền Quản lý nội dung trở lên');
        }
        const url = 'https://drive.google.com/file/d/' + f.getId() + '/view';
        sh.getRange(CAU_HINH.dongDau + viec.chiSo, CAU_HINH.cotVideo).setValue(url);
        duLieu[viec.chiSo][CAU_HINH.cotVideo - 1] = url;   // để tệp sau cùng số hiệu bị chặn
        f.moveTo(xong);
        nk.appendRow([new Date(), ten, soHieu, viec.tenPhapKhi, 'Đã gắn vào cột K', url]);
        kq.xong++;
      } catch (e) {
        try { f.moveTo(loi); } catch (_) { /* không chuyển được thì để nguyên */ }
        nk.appendRow([new Date(), ten, soHieu, '', 'Cần xem lại: ' + e.message, f.getUrl()]);
        kq.loi++;
      }
    }
    if (kq.xong) SpreadsheetApp.flush();
    return kq;
  } finally {
    khoa.releaseLock();
  }
}

/**
 * Kiểm tra một tệp và tìm dòng cần ghi. Không thay đổi gì.
 * Trả về { chiSo, soHieu, tenPhapKhi } hoặc { loi, soHieu }.
 */
function xuLyTep_(f, duLieu) {
  const ten = f.getName();
  const laVideo = String(f.getMimeType()).indexOf('video/') === 0 || DUOI_VIDEO.test(ten);
  if (!laVideo) return { loi: 'không phải tệp video', soHieu: '' };

  const m = ten.match(/^\s*(\d+)/);
  if (!m) return { loi: 'tên tệp phải bắt đầu bằng số hiệu, ví dụ "4.mp4"', soHieu: '' };
  const soHieu = Number(m[1]);

  const khop = [];
  duLieu.forEach((dong, i) => {
    const p = dong[CAU_HINH.cotSoHieu - 1];
    if (p === '' || p === null) return;
    if (String(dong[CAU_HINH.cotTen - 1]).trim() === '') return;
    if (Number(p) === soHieu) khop.push(i);
  });
  if (!khop.length) return { loi: 'không có pháp khí số ' + soHieu + ' (cột P)', soHieu };
  if (khop.length > 1) return { loi: 'có ' + khop.length + ' dòng cùng số hiệu ' + soHieu, soHieu };

  const i = khop[0];
  const cu = String(duLieu[i][CAU_HINH.cotVideo - 1]).trim();
  if (cu) return { loi: 'cột K của số ' + soHieu + ' đã có link (' + cu + '). Xoá ô K rồi chuyển video về thư mục video nếu muốn thay', soHieu };

  return { chiSo: i, soHieu, tenPhapKhi: String(duLieu[i][CAU_HINH.cotTen - 1]).trim() };
}

/* ---------- Tiện ích ---------- */

function layThuMuc_(p, khoa, layCha, ten) {
  const id = p.getProperty(khoa);
  if (id) {
    try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (_) { /* tạo lại */ }
  }
  const cha = layCha();
  const co = cha.getFoldersByName(ten);
  const f = co.hasNext() ? co.next() : cha.createFolder(ten);
  p.setProperty(khoa, f.getId());
  return f;
}

function trangNhatKy_(ss) {
  let sh = ss.getSheetByName(CAU_HINH.trangNhatKy);
  if (!sh) {
    sh = ss.insertSheet(CAU_HINH.trangNhatKy);
    sh.appendRow(['Thời gian', 'Tệp video', 'Số hiệu', 'Tên pháp khí', 'Kết quả', 'Link']);
    sh.setFrozenRows(1);
    sh.getRange('A:A').setNumberFormat('dd/MM/yyyy HH:mm');
  }
  return sh;
}
