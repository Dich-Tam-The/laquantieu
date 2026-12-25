/**
 * La Quán Tiêu · Ảnh xoay 360° — Google Apps Script gắn với bảng tính "Tiêu Sách".
 *
 * Việc script làm, mỗi khi bảng tính thay đổi (và 10 phút một lần để phòng sót):
 *   1. Với mỗi cây tiêu ở Sheet1 (có tên ở cột C và số hiệu ở cột P), bảo đảm có một thư mục
 *      "Số hiệu – Tên" trong thư mục Drive "La Quán Tiêu – Ảnh 360". Chưa có thì tạo; đổi tên ở Sheet1
 *      thì đổi tên thư mục theo. Ảnh đã có trong thư mục không bị đụng tới.
 *   2. Bảo đảm trang "Anh360" (bảng ảnh xoay 360° mà website đọc) có một dòng cho cây tiêu đó,
 *      tên ở cột B là đường dẫn tới thư mục của nó. Chưa có trang "Anh360" thì tự tạo.
 *   3. TỰ ĐỘNG DỰNG ẢNH 360: thư mục của cây nào có đủ 12 ảnh thì ghi vào trang "HangCho360". Máy của GitHub
 *      đọc trang đó, tách nền, khử bóng, dựng 36 góc xoay và mô hình Phòng 3D. Xong thì script tự điền link
 *      vào trang Anh360 và cột J, L của Sheet1.
 *   Script không xoá thư mục, dòng hay ảnh nào; không đè lên link do người điền tay.
 *
 * Ảnh trong mỗi thư mục, chụp đúng thứ tự này (script xếp theo tên tệp, vd IMG_5701, IMG_5702…):
 *   ảnh 1–12  quanh thân, mỗi vạch bàn xoay một ảnh; ảnh 1 có hàng lỗ bấm quay thẳng vào máy
 *   ảnh 13    miệng ống, ảnh 14 gốc tiêu (hàng lỗ bấm hướng lên trên). Không có thì chỉ để đúng 12 ảnh.
 *   Chụp lại thì xoá ảnh cũ trong thư mục, bỏ bộ ảnh mới vào: script tự làm lại.
 *
 * Cài đặt (một lần, trên máy tính):
 *   1. Mở bảng tính "Tiêu Sách" → Tiện ích mở rộng → Apps Script.
 *      Đã cài bản cũ thì mở tệp "Anh360" có sẵn, xoá hết, dán bản này vào rồi làm tiếp từ bước 3.
 *   2. Bấm dấu + cạnh "Tệp" → Tập lệnh → đặt tên "Anh360". Xoá nội dung mẫu, dán toàn bộ tệp này vào, bấm Lưu.
 *      Thay cả tệp appsscript.json (xem docs/04-huong-dan-sheet.md), vì bản này cần thêm quyền đọc website.
 *   3. Ở thanh trên, chọn hàm "anh360CaiDat" → bấm Chạy → cấp quyền (Drive và Trang tính) khi Google hỏi.
 *   Xong. Mở lại bảng tính sẽ có menu "Ảnh 360" để đồng bộ ngay khi cần.
 *
 * Mọi tên hàm đều bắt đầu bằng "anh360" để không trùng với script khác có sẵn trong bảng tính.
 */

var ANH360 = {
  ROOT_FOLDER_ID: '1G2JaQ-_G3LjcSGqs3K32gmksesgmyIF3', // thư mục "Ảnh 360" trong Drive dùng chung của công ty
  MAIN_SHEET: 'Sheet1',
  TAB: 'Anh360',
  COL_NAME: 3,     // C: tên tiêu
  COL_NUMBER: 16,  // P: số hiệu (Shaku Hachi = 0)
  PHOTOS: 36,      // Ảnh 1 … Ảnh 36 ở cột F … AO
  FIRST_PHOTO: 6,
  MIN_PHOTOS: 8,
  // Tự động dựng ảnh 360
  SO_ANH: 12,              // số ảnh quanh thân của mỗi cây = số vạch trên bàn xoay
  QUEUE: 'HangCho360',
  SITE: 'https://dich-tam-the.github.io/laquantieu/assets/360/',
  COL_IMAGE: 10,           // J: link ảnh
  COL_MODEL: 12            // L: link 360° / mô hình
};

/** Chạy một lần: tạo các trình kích hoạt rồi đồng bộ lần đầu. */
function anh360CaiDat() {
  var ss = SpreadsheetApp.getActive();
  if (!ss) throw new Error('Hãy mở Apps Script từ trong bảng tính "Tiêu Sách" (Tiện ích mở rộng → Apps Script), không tạo dự án riêng ở script.google.com.');
  try { DriveApp.getFolderById(ANH360.ROOT_FOLDER_ID).getName(); }
  catch (e) { throw new Error('Không mở được thư mục "La Quán Tiêu – Ảnh 360" trên Drive. Hãy chạy bằng đúng tài khoản sở hữu thư mục và bảng tính, và kiểm tra tệp appsscript.json có quyền https://www.googleapis.com/auth/drive. Lỗi gốc: ' + e.message); }
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (/^anh360/.test(t.getHandlerFunction())) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('anh360KhiThayDoi').forSpreadsheet(ss).onChange().create();
  ScriptApp.newTrigger('anh360KhiMo').forSpreadsheet(ss).onOpen().create();
  ScriptApp.newTrigger('anh360DongBo').timeBased().everyMinutes(10).create();
  var kq = anh360DongBo();
  Logger.log('Đã cài đặt. ' + kq);
  anh360ThongBao_('Đã cài đặt. ' + kq);
}

/** Menu "Ảnh 360" khi mở bảng tính. */
function anh360KhiMo() {
  SpreadsheetApp.getUi().createMenu('Ảnh 360')
    .addItem('Đồng bộ thư mục và trang Anh360 ngay', 'anh360DongBoTay')
    .addItem('Tìm ảnh mới trong mọi thư mục ngay', 'anh360TimAnhTay')
    .addItem('Mở thư mục ảnh trên Drive', 'anh360MoThuMuc')
    .addToUi();
}

function anh360KhiThayDoi(e) {
  // Bỏ qua thay đổi định dạng; mọi thay đổi khác (gõ, dán, chèn dòng…) đều đồng bộ.
  if (e && e.changeType === 'FORMAT') return;
  anh360DongBo();
}

function anh360DongBoTay() { anh360ThongBao_(anh360DongBo()); }

function anh360MoThuMuc() {
  var url = 'https://drive.google.com/drive/folders/' + ANH360.ROOT_FOLDER_ID;
  var html = HtmlService.createHtmlOutput('<p style="font-family:Arial"><a href="' + url + '" target="_blank">Mở thư mục La Quán Tiêu – Ảnh 360</a></p>').setWidth(320).setHeight(70);
  SpreadsheetApp.getUi().showModelessDialog(html, 'Thư mục ảnh 360');
}

/** Đồng bộ thư mục Drive và trang Anh360 với Sheet1. Trả về một câu tóm tắt. */
function anh360DongBo() {
  return anh360ChayKhoa_(false);
}

function anh360TimAnhTay() { anh360ThongBao_(anh360ChayKhoa_(true)); }

function anh360ChayKhoa_(tatCa) {
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(20000)) return 'Đang có một lần đồng bộ khác chạy.';
  try {
    var ss = SpreadsheetApp.getActive();
    var flutes = anh360DocSheet1_(ss);
    var folders = anh360ThuMuc_(flutes);
    var rows = anh360TrangAnh360_(ss, flutes, folders.byNumber);
    return 'Thư mục: tạo mới ' + folders.created + ', đổi tên ' + folders.renamed +
           '. Trang Anh360: thêm ' + rows.added + ' dòng, cập nhật ' + rows.updated + ' tên. ' +
           anh360HangCho_(ss, flutes, folders.byNumber, tatCa);
  } finally {
    lock.releaseLock();
  }
}

/* ---------- Đọc Sheet1 ---------- */

function anh360DocSheet1_(ss) {
  var sh = ss.getSheetByName(ANH360.MAIN_SHEET);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var width = Math.max(ANH360.COL_NAME, ANH360.COL_NUMBER);
  var values = sh.getRange(2, 1, last - 1, width).getValues();
  var seen = {}, out = [];
  values.forEach(function (r) {
    var name = anh360TenGon_(r[ANH360.COL_NAME - 1]);
    var raw = r[ANH360.COL_NUMBER - 1];
    if (!name || raw === '' || raw === null) return;
    var n = Number(raw);
    if (!isFinite(n) || n < 0 || Math.floor(n) !== n || seen[n]) return;
    seen[n] = true;
    out.push({ n: n, name: name });
  });
  out.sort(function (a, b) { return a.n - b.n; });
  return out;
}

// Tên hiển thị gọn, cùng cách với website: bỏ dấu chấm đầu, khoảng trắng thừa; "Shakuhachi" → "Shaku Hachi".
function anh360TenGon_(s) {
  s = String(s || '').replace(/\s+/g, ' ').trim().replace(/^\.\s*/, '');
  s = s.replace(/\(\s*số\s*[\d.]+\.?\s*(?=[^)]*shaku\s*hachi)/i, '(').replace(/shaku\s*hachi/ig, 'Shaku Hachi');
  return s.trim();
}

function anh360Pad_(n) { return ('00' + n).slice(-3); }
function anh360TenThuMuc_(f) { return anh360Pad_(f.n) + ' – ' + f.name; }

/* ---------- Thư mục Drive ---------- */

function anh360ThuMuc_(flutes) {
  var root = DriveApp.getFolderById(ANH360.ROOT_FOLDER_ID);
  var byNumber = {}, it = root.getFolders();
  while (it.hasNext()) {
    var f = it.next(), m = f.getName().match(/^(\d{1,4})\s*[–-]/);
    if (m && !byNumber[+m[1]]) byNumber[+m[1]] = f;
  }
  var created = 0, renamed = 0;
  flutes.forEach(function (x) {
    var want = anh360TenThuMuc_(x), f = byNumber[x.n];
    if (!f) { byNumber[x.n] = root.createFolder(want); created++; }
    else if (f.getName() !== want) { f.setName(want); renamed++; }
  });
  return { byNumber: byNumber, created: created, renamed: renamed };
}

/* ---------- Tự động dựng ảnh 360 (trang HangCho360) ---------- */

// Cột: A số hiệu | B tên | C mã bộ ảnh | D trạng thái | E mã các ảnh trên Drive | F mã đã điền link
function anh360HangCho_(ss, flutes, folderByNumber, tatCa) {
  var sh = ss.getSheetByName(ANH360.QUEUE) || anh360TaoHangCho_(ss);
  var last = sh.getLastRow(), rows = {}, next = Math.max(last, 1) + 1;
  if (last >= 2) sh.getRange(2, 1, last - 1, 6).getValues().forEach(function (r, i) {
    if (r[0] !== '' && !rows[+r[0]]) rows[+r[0]] = { row: i + 2, name: String(r[1]), ma: String(r[2]), tt: String(r[3]), ids: String(r[4]), da: String(r[5]) };
  });
  // Đọc hết 190 thư mục mỗi 10 phút sẽ quá hạn mức của Google: chỉ đọc thư mục vừa đổi, cây chưa xong, và lần lượt vài thư mục còn lại
  var props = PropertiesService.getDocumentProperties(), start = Number(props.getProperty('anh360Vong') || 0) % Math.max(flutes.length, 1), LUOT = 12;
  var moi = Date.now() - 2 * 24 * 3600 * 1000, het = Date.now() + 200 * 1000, xepHang = 0, xong = 0;
  flutes.forEach(function (x, i) {
    var f = folderByNumber[x.n], q = rows[x.n];
    if (!f || Date.now() > het) return;
    var luot = (i - start + flutes.length) % flutes.length < LUOT;
    var dangCho = q && !/^(Xong|Lỗi)/.test(q.tt);
    if (!tatCa && !luot && !dangCho && f.getLastUpdated().getTime() < moi) return;
    var b = anh360BoAnh_(f);
    if (!b.so) return;
    if (!q) { q = rows[x.n] = { row: next++, name: '', ma: '', tt: '', ids: '', da: '' }; }
    var tt = q.tt, ids = b.ids.join(' ');
    if (b.loi) { tt = b.loi; ids = ''; }
    else if (q.ma !== b.ma || Date.now() - b.moi < 5 * 60 * 1000) tt = 'Đã đủ ảnh, đang đợi tải lên xong';            // chờ thêm ít nhất 5 phút, phòng khi ảnh còn đang tải lên
    else if (q.da !== b.ma && !/^Lỗi/.test(tt)) { if (tt !== 'Đang dựng') xepHang++; tt = 'Đang dựng'; }
    var cu = [q.name, q.ma, q.tt, q.ids].join('|'), ma = b.loi ? '' : b.ma;
    if (cu !== [x.name, ma, tt, ids].join('|')) sh.getRange(q.row, 1, 1, 5).setValues([[x.n, x.name, ma, tt, ids]]);
    q.ma = ma; q.tt = tt;
    if (tt === 'Đang dựng' && anh360NhanKetQua_(ss, sh, x, q)) xong++;
  });
  props.setProperty('anh360Vong', String(start + LUOT));
  return 'Ảnh 360: ' + xepHang + ' cây mới vào hàng chờ, ' + xong + ' cây vừa xong.';
}

// Ảnh trong thư mục, xếp theo tên tệp (IMG_9 trước IMG_10).
function anh360BoAnh_(folder) {
  var it = folder.getFiles(), a = [], moi = 0, S = ANH360.SO_ANH;
  while (it.hasNext()) {
    var f = it.next();
    if (/^image\//.test(f.getMimeType()) || /\.(heic|heif|jpe?g|png)$/i.test(f.getName())) {
      a.push({ id: f.getId(), ten: f.getName() });
      moi = Math.max(moi, f.getDateCreated().getTime());
    }
  }
  var khoa = function (t) { return t.toLowerCase().replace(/\d+/g, function (d) { return ('000000000000' + d).slice(-12); }); };
  a.sort(function (x, y) { var p = khoa(x.ten), q = khoa(y.ten); return p < q ? -1 : p > q ? 1 : 0; });
  var ids = a.map(function (x) { return x.id; }), loi = '';
  if (a.length < S) loi = 'Mới có ' + a.length + '/' + S + ' ảnh';
  else if (a.length !== S && a.length !== S + 2) loi = 'Có ' + a.length + ' ảnh, cần đúng ' + S + ' (quanh thân) hoặc ' + (S + 2) + ' (thêm 2 đầu)';
  var h = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, ids.join(' ')).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
  return { so: a.length, moi: moi, ids: ids, loi: loi, ma: 'b' + h.slice(0, 10) };
}

// Hỏi website xem bộ ảnh này dựng xong chưa; xong thì điền link.
function anh360NhanKetQua_(ss, sh, x, q) {
  var goc = ANH360.SITE + anh360Pad_(x.n) + '/', kq;
  try {
    var res = UrlFetchApp.fetch(goc + 'xong.json?t=' + Date.now(), { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) return false;
    kq = JSON.parse(res.getContentText());
  } catch (e) { return false; }
  if (kq.ma !== q.ma) return false;                       // còn là kết quả của bộ ảnh cũ
  if (kq.loi && kq.lan < 3) return false;                 // máy sẽ tự thử lại
  if (kq.loi) { sh.getRange(q.row, 4).setValue('Lỗi: ' + kq.loi); return false; }
  var v = '?v=' + q.ma, giu = [];
  var cuaMay = function (o) { return o === '' || /\/laquantieu\/\S*assets\/360\//i.test(String(o)); };   // ô trống, hoặc link do máy điền
  var t = ss.getSheetByName(ANH360.TAB), r = anh360DongCua_(t, 1, x.n);
  if (r) {
    var o = t.getRange(r, ANH360.FIRST_PHOTO, 1, ANH360.PHOTOS), links = [];
    for (var i = 1; i <= ANH360.PHOTOS; i++) links.push(goc + ('0' + i).slice(-2) + '.webp' + v);
    if (o.getValues()[0].every(cuaMay)) { o.setValues([links]); t.getRange(r, 5).setValue(''); } else giu.push('Anh360');
  }
  var m = ss.getSheetByName(ANH360.MAIN_SHEET), d = anh360DongCua_(m, ANH360.COL_NUMBER, x.n);
  if (d) [[ANH360.COL_IMAGE, 'anh-1.webp', 'cột J'], [ANH360.COL_MODEL, 'mo-hinh.glb', 'cột L']].forEach(function (c) {
    var cell = m.getRange(d, c[0]);
    if (cuaMay(cell.getValue())) cell.setValue(goc + c[1] + v); else giu.push(c[2]);
  });
  sh.getRange(q.row, 4).setValue('Xong' + (kq.ghi_chu ? '. ' + kq.ghi_chu : '') + (giu.length ? '. Giữ nguyên link đã có ở ' + giu.join(', ') : ''));
  sh.getRange(q.row, 6).setValue(q.ma);
  return true;
}

function anh360DongCua_(sh, col, n) {
  var last = sh.getLastRow(); if (last < 2) return 0;
  var v = sh.getRange(2, col, last - 1, 1).getValues();
  for (var i = 0; i < v.length; i++) if (v[i][0] !== '' && Number(v[i][0]) === n) return i + 2;
  return 0;
}

function anh360TaoHangCho_(ss) {
  var sh = ss.insertSheet(ANH360.QUEUE);
  sh.getRange(1, 1, 1, 6).setValues([['Số hiệu', 'Tên pháp khí', 'Mã bộ ảnh', 'Trạng thái', 'Mã ảnh trên Drive', 'Đã điền']])
    .setFontWeight('bold').setFontColor('#ffffff').setBackground('#3b2f26');
  sh.setFrozenRows(1); sh.setColumnWidth(2, 240); sh.setColumnWidth(4, 320);
  sh.getRange(1, 4).setNote('Trang này do script và máy dựng ảnh dùng, chỉ xem, không gõ vào. Muốn làm lại một cây: thay ảnh trong thư mục của cây đó.');
  return sh;
}

/* ---------- Trang Anh360 ---------- */

function anh360TrangAnh360_(ss, flutes, folderByNumber) {
  var sh = ss.getSheetByName(ANH360.TAB) || anh360TaoTrang_(ss);
  var last = sh.getLastRow();
  var existing = {}, lastUsed = 1;
  if (last >= 2) {
    var ab = sh.getRange(2, 1, last - 1, 2).getValues();
    var rich = sh.getRange(2, 2, last - 1, 1).getRichTextValues();
    var bForm = sh.getRange(2, 2, last - 1, 1).getFormulas();
    var formulas = sh.getRange(2, 3, last - 1, 1).getFormulas();
    ab.forEach(function (r, i) {
      if (r[0] !== '' && r[0] !== null && existing[+r[0]] === undefined)
        existing[+r[0]] = { row: i + 2, name: String(r[1]), link: anh360LinkCuaO_(bForm[i][0], rich[i][0]), formula: formulas[i][0] };
      if (r[0] !== '' || r[1] !== '') lastUsed = i + 2;
    });
  }
  var added = 0, updated = 0, next = lastUsed + 1;
  flutes.forEach(function (x) {
    var url = folderByNumber[x.n] ? 'https://drive.google.com/drive/folders/' + folderByNumber[x.n].getId() : '';
    var e = existing[x.n];
    if (!e) {
      var r = next++;
      sh.getRange(r, 1).setValue(x.n);
      anh360DatTen_(sh.getRange(r, 2), x.name, url);
      anh360DatCongThuc_(sh, r);
      added++;
    } else {
      if (e.name !== x.name || (url && e.link !== url)) { anh360DatTen_(sh.getRange(e.row, 2), x.name, url); updated++; }
      if (!e.formula) anh360DatCongThuc_(sh, e.row);
    }
  });
  return { added: added, updated: updated };
}

// Tên ở cột B là công thức HYPERLINK (giống các dòng đã tạo sẵn), để website đọc được chữ và người xem bấm được.
function anh360DatTen_(range, name, url) {
  if (!url) { range.setValue(name); return; }
  range.setFormula('=HYPERLINK("' + url + '","' + String(name).replace(/"/g, '""') + '")');
}

function anh360LinkCuaO_(formula, rich) {
  var m = String(formula || '').match(/HYPERLINK\(\s*"([^"]+)"/i);
  if (m) return m[1];
  return rich ? rich.getLinkUrl() : null;
}

function anh360DatCongThuc_(sh, r) {
  var lf = anh360Cot_(ANH360.FIRST_PHOTO), ll = anh360Cot_(ANH360.FIRST_PHOTO + ANH360.PHOTOS - 1), min = ANH360.MIN_PHOTOS;
  sh.getRange(r, 3, 1, 2).setFormulas([[
    '=COUNTA(' + lf + r + ':' + ll + r + ')',
    '=IF(B' + r + '="","",IF(C' + r + '=0,"Chưa có ảnh",IF(C' + r + '<' + min + ',"Cần thêm "&(' + min + '-C' + r + ')&" ảnh","Xoay được 360°")))'
  ]]);
}

function anh360Cot_(c) { var s = ''; while (c > 0) { var m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); } return s; }

// Tạo trang Anh360 cùng cấu trúc với docs/bang-anh-360.xlsx (website kiểm tra tiêu đề "Tên…" ở B1 và "Ảnh 1" ở F1).
function anh360TaoTrang_(ss) {
  var sh = ss.insertSheet(ANH360.TAB);
  var heads = ['Số hiệu', 'Tên pháp khí', 'Số ảnh', 'Trạng thái', 'Chiều xoay'];
  for (var i = 1; i <= ANH360.PHOTOS; i++) heads.push('Ảnh ' + i);
  var cols = heads.length;
  if (sh.getMaxColumns() < cols) sh.insertColumnsAfter(sh.getMaxColumns(), cols - sh.getMaxColumns());
  sh.getRange(1, 1, 1, cols).setValues([heads]).setFontWeight('bold').setFontColor('#ffffff')
    .setBackground('#3b2f26').setHorizontalAlignment('center');
  sh.setFrozenRows(1);
  sh.setFrozenColumns(5);
  sh.setColumnWidth(1, 70); sh.setColumnWidth(2, 240); sh.setColumnWidth(3, 60); sh.setColumnWidth(4, 130); sh.setColumnWidth(5, 85);
  sh.setColumnWidths(ANH360.FIRST_PHOTO, ANH360.PHOTOS, 120);
  var rows = sh.getMaxRows() - 1;
  sh.getRange(2, 3, rows, 2).setBackground('#edeae4');
  sh.getRange(2, 5, rows, cols - 4).setBackground('#fff7d6');
  sh.getRange(2, 5, rows, 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList(['Phải', 'Trái'], true).setAllowInvalid(false)
    .setHelpText('Phải (mặc định): ảnh chụp theo chiều kim đồng hồ nhìn từ trên xuống. Trái: ngược lại.').build());
  sh.getRange(1, 3, 1, 2).setNote('Tự tính, không gõ vào.');
  return sh;
}

function anh360ThongBao_(msg) {
  try { SpreadsheetApp.getActive().toast(msg, 'Ảnh 360', 8); } catch (e) { Logger.log(msg); }
}
