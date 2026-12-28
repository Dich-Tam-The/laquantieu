/**
 * La Quán Tiêu · Ảnh xoay 360° — Google Apps Script gắn với bảng tính "Tiêu Sách".
 *
 * Việc script làm, mỗi khi bảng tính thay đổi (và 10 phút một lần để phòng sót):
 *   1. Với mỗi cây tiêu ở Sheet1 (có tên ở cột C và số hiệu ở cột P), bảo đảm có một thư mục
 *      "Số hiệu – Tên" trong thư mục Drive "La Quán Tiêu – Ảnh 360". Chưa có thì tạo; đổi tên ở Sheet1
 *      thì đổi tên thư mục theo. Ảnh đã có trong thư mục không bị đụng tới.
 *   2. Bảo đảm trang "Anh360" (bảng ảnh xoay 360° mà website đọc) có một dòng cho cây tiêu đó,
 *      tên ở cột B là đường dẫn tới thư mục của nó. Chưa có trang "Anh360" thì tự tạo.
 *   3. Tự điền link ảnh xoay: thả ảnh vào thư mục của cây, KHÔNG cần đặt tên. Thứ tự lấy theo số máy ảnh tự đặt
 *      (IMG_5648, IMG_5649…); tên lộn xộn thì theo thứ tự tải lên. Nhiều hơn 36 ảnh thì lấy 36 ảnh cách đều.
 *      Đã có từ 8 ảnh dựng sẵn ("01", "Xoay 01"…) thì chỉ dùng các ảnh đó. Thư mục có video một vòng xoay: ảnh xoay sẽ
 *      dựng từ video, ảnh máy ảnh để cạnh chỉ là ảnh tham chiếu nên không được điền; cột AP ghi "Có video".
 *      Mỗi 10 phút script xem một phần các thư mục; muốn có ngay thì dùng menu "Ảnh 360".
 *   4. Ảnh chụp thẳng hai đầu tiêu: thả vào thư mục con "Hai đầu" (script tự tạo trong thư mục của mỗi cây), không cần
 *      đặt tên. Script thêm link vào cuối cột J của Sheet1 để hồ sơ trên website hiện ảnh; cột AQ ghi đã đủ hay còn thiếu.
 *      Mỗi ảnh chỉ thêm một lần: bạn xoá link khỏi cột J thì script không thêm lại.
 *      Ảnh nhìn suốt lòng ống (đầu kia hướng về chỗ sáng) thả vào thư mục con "Suốt ống", ảnh từ miệng trước, từ đáy sau;
 *      cột AR ghi đã đủ hay còn thiếu. Ảnh này không vào cột J và không làm máy dựng lại cây.
 *   5. TỰ ĐỘNG DỰNG ẢNH 360: thư mục có đúng 12 ảnh quanh thân (mỗi vạch bàn xoay một ảnh, ảnh đầu có hàng lỗ bấm quay
 *      thẳng vào máy) thì script ghi cây đó vào trang "HangCho360". Máy của GitHub đọc trang này, tách nền, khử bóng, dựng
 *      36 góc xoay và mô hình Phòng 3D; ảnh trong "Hai đầu" dùng làm mặt cắt miệng và gốc. Xong thì script điền link vào
 *      trang Anh360 và cột J, L của Sheet1. Muốn làm lại: xoá ảnh cũ trong thư mục, thả bộ mới vào.
 *   Script không xoá thư mục, không xoá dòng, không sửa link ảnh đã điền tay (chỉ cập nhật link do chính nó điền).
 *
 * Cài đặt (một lần, trên máy tính):
 *   1. Mở bảng tính "Tiêu Sách" → Tiện ích mở rộng → Apps Script.
 *   2. Bấm dấu + cạnh "Tệp" → Tập lệnh → đặt tên "Anh360". Xoá nội dung mẫu, dán toàn bộ tệp này vào, bấm Lưu.
 *      Thay cả tệp appsscript.json (xem docs/04-huong-dan-sheet.md), vì bản này cần thêm quyền đọc website.
 *   3. Ở thanh trên, chọn hàm "anh360CaiDat" → bấm Chạy → cấp quyền (Drive và Trang tính) khi Google hỏi.
 *   Xong. Mở lại bảng tính sẽ có menu "Ảnh 360" để đồng bộ ngay khi cần.
 *
 * Mọi tên hàm đều bắt đầu bằng "anh360" để không trùng với script khác có sẵn trong bảng tính.
 */

var ANH360 = {
  // Tạm dùng thư mục "La Quán Tiêu – Ảnh 360" trên Drive cá nhân vì Drive dùng chung của công ty hết dung lượng (25/12/2026).
  // Muốn quay lại thư mục "Ảnh 360" trong Drive dùng chung: đổi thành '1G2JaQ-_G3LjcSGqs3K32gmksesgmyIF3'.
  ROOT_FOLDER_ID: '1STMs-DsxaUyY2n5lQc9NRW2z217cuEGO',
  MAIN_SHEET: 'Sheet1',
  TAB: 'Anh360',
  COL_NAME: 3,     // C: tên tiêu
  COL_NUMBER: 16,  // P: số hiệu (Shaku Hachi = 0)
  PHOTOS: 36,      // Ảnh 1 … Ảnh 36 ở cột F … AO
  FIRST_PHOTO: 6,
  MIN_PHOTOS: 8,
  COL_VIDEO: 42,   // AP: "Có video" (script tự ghi, không phải link nên website bỏ qua)
  COL_ENDS: 43,    // AQ: ảnh hai đầu tiêu đã đủ chưa (chỉ ghi chữ, không ghi link)
  COL_IMAGES: 10,  // Sheet1 cột J: link ảnh, ảnh đầu tiên là ảnh chính
  COL_MODEL: 12,   // Sheet1 cột L: link mô hình .glb/.gltf
  ENDS_FOLDER: 'Hai đầu',
  THROUGH_FOLDER: 'Suốt ống',   // ảnh nhìn suốt lòng ống: 1 từ miệng, 1 từ đáy
  COL_THROUGH: 44,      // AR: đã có mấy ảnh suốt ống (chỉ ghi chữ)
  SO_ANH: 12,           // số ảnh quanh thân để máy tự dựng = số vạch trên bàn xoay
  QUEUE: 'HangCho360',
  SITE: 'https://dich-tam-the.github.io/laquantieu/assets/360/',
  MAX_MS: 240000,       // dừng sau 4 phút (Google cho tối đa 6), lần sau làm tiếp từ chỗ dừng
  FOLDERS_PER_RUN: 25   // số thư mục xem mỗi 10 phút, để không vượt hạn mức chạy mỗi ngày của Google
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
  ScriptApp.newTrigger('anh360TheoGio').timeBased().everyMinutes(10).create();
  var kq = anh360DongBo(ANH360.FOLDERS_PER_RUN);
  Logger.log('Đã cài đặt. ' + kq);
  anh360ThongBao_('Đã cài đặt. ' + kq);
}

/** Menu "Ảnh 360" khi mở bảng tính. */
function anh360KhiMo() {
  SpreadsheetApp.getUi().createMenu('Ảnh 360')
    .addItem('Đồng bộ thư mục và trang Anh360 ngay', 'anh360DongBoTay')
    .addItem('Mở thư mục ảnh trên Drive', 'anh360MoThuMuc')
    .addToUi();
}

function anh360KhiThayDoi(e) {
  // Bỏ qua thay đổi định dạng; mọi thay đổi khác (gõ, dán, chèn dòng…) đều đồng bộ.
  if (e && e.changeType === 'FORMAT') return;
  anh360DongBo();
}

function anh360TheoGio() { anh360DongBo(ANH360.FOLDERS_PER_RUN); }
function anh360DongBoTay() { anh360ThongBao_(anh360DongBo(Infinity)); }

function anh360MoThuMuc() {
  var url = 'https://drive.google.com/drive/folders/' + ANH360.ROOT_FOLDER_ID;
  var html = HtmlService.createHtmlOutput('<p style="font-family:Arial"><a href="' + url + '" target="_blank">Mở thư mục La Quán Tiêu – Ảnh 360</a></p>').setWidth(320).setHeight(70);
  SpreadsheetApp.getUi().showModelessDialog(html, 'Thư mục ảnh 360');
}

/** Đồng bộ thư mục Drive và trang Anh360 với Sheet1. soThuMuc: số thư mục cần xem ảnh trong lần này. Trả về một câu tóm tắt. */
function anh360DongBo(soThuMuc) {
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(20000)) return 'Đang có một lần đồng bộ khác chạy.';
  try {
    var ss = SpreadsheetApp.getActive();
    var flutes = anh360DocSheet1_(ss);
    var folders = anh360ThuMuc_(flutes);
    var rows = anh360TrangAnh360_(ss, flutes, folders.byNumber);
    var photos = soThuMuc > 0 ? anh360DienAnh_(ss, folders.byNumber, soThuMuc) : { filled: 0, left: 0 };
    return 'Thư mục: tạo mới ' + folders.created + ', đổi tên ' + folders.renamed +
           '. Trang Anh360: thêm ' + rows.added + ' dòng, cập nhật ' + rows.updated + ' tên. Điền ảnh xoay cho ' + photos.filled + ' cây. Ảnh 360: ' + (photos.hang || 0) + ' cây mới vào hàng chờ, ' + (photos.xong || 0) + ' cây vừa dựng xong.' +
           (photos.left ? ' Còn ' + photos.left + ' thư mục chưa xem, chọn menu lần nữa để làm tiếp.' : '');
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

/* ---------- Trang Anh360 ---------- */

function anh360TrangAnh360_(ss, flutes, folderByNumber) {
  var sh = ss.getSheetByName(ANH360.TAB) || anh360TaoTrang_(ss);
  var last = sh.getLastRow();
  var existing = {}, lastUsed = 1;
  if (last >= 2) {
    var ab = sh.getRange(2, 1, last - 1, 2).getValues();
    var rich = sh.getRange(2, 2, last - 1, 1).getRichTextValues();
    var bForm = sh.getRange(2, 2, last - 1, 1).getFormulas();
    var formulas = sh.getRange(2, 3, last - 1, 2).getFormulas();
    ab.forEach(function (r, i) {
      if (r[0] !== '' && r[0] !== null && existing[+r[0]] === undefined)
        existing[+r[0]] = { row: i + 2, name: String(r[1]), link: anh360LinkCuaO_(bForm[i][0], rich[i][0]), formula: formulas[i][0] && /có video/.test(formulas[i][1]) };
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
  var vid = anh360Cot_(ANH360.COL_VIDEO);
  var cot = function (c) { return ANH360.MAIN_SHEET + '!' + anh360Cot_(c) + ':' + anh360Cot_(c); };
  // Phòng 3D chỉ dựng được tệp .glb/.gltf; link Sketchfab, Polycam… không tính là mô hình
  var model = 'IFERROR(REGEXMATCH(TO_TEXT(INDEX(' + cot(ANH360.COL_MODEL) + ',MATCH(A' + r + ',' + cot(ANH360.COL_NUMBER) + ',0))),"(?i)\\.(glb|gltf)(\\?|#|\\s|$)"),FALSE)';
  sh.getRange(r, 3, 1, 2).setFormulas([[
    '=COUNTA(' + lf + r + ':' + ll + r + ')',
    '=IF(B' + r + '="","",IF(C' + r + '=0,"Chưa có ảnh",IF(C' + r + '<' + min + ',"Cần thêm "&(' + min + '-C' + r + ')&" ảnh","Xoay được 360°"))&IF(AND(' + vid + r + '<>"",C' + r + '<' + ANH360.PHOTOS + '),", có video chờ dựng","")&IF(' + model + ',", có mô hình 3D",", chưa có mô hình 3D"))'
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
  sh.setColumnWidth(1, 70); sh.setColumnWidth(2, 240); sh.setColumnWidth(3, 60); sh.setColumnWidth(4, 230); sh.setColumnWidth(5, 85);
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

/* ---------- Điền link ảnh xoay từ thư mục Drive ---------- */

// So tên tệp theo số trong tên: 2.jpg đứng trước 10.jpg
function anh360SoTen_(a, b) {
  var x = a.match(/\d+|\D+/g) || [], y = b.match(/\d+|\D+/g) || [];
  for (var i = 0; i < Math.min(x.length, y.length); i++) {
    if (x[i] === y[i]) continue;
    if (/^\d/.test(x[i]) && /^\d/.test(y[i]) && +x[i] !== +y[i]) return x[i] - y[i];
    return x[i] < y[i] ? -1 : 1;
  }
  return x.length - y.length;
}

// Tên ảnh xoay đã dựng: 01, 02… hoặc "Xoay 01", "Xoay 02"…
var ANH360_DA_DUNG = /^(xoay[\s_-]*)?\d+$/i;

// Theo số trong tên nếu mọi tên cùng một kiểu (IMG_1, IMG_2…); tên lộn xộn thì theo giờ tải lên.
function anh360Xep_(xs) {
  var kieu = {};
  xs.forEach(function (x) { kieu[x.name.replace(/\s*\(\d+\)$/, '').replace(/\d+/g, '#')] = true; });
  var cung = Object.keys(kieu).length <= 1;
  return xs.sort(function (a, b) { return (cung ? 0 : a.luc - b.luc) || anh360SoTen_(a.name, b.name); });
}

function anh360DocAnh_(folder) {
  var it = folder.getFiles(), xs = [], video = false;
  while (it.hasNext()) {
    var f = it.next(), mime = f.getMimeType();
    if (/^video\//.test(mime)) video = true;
    if (/^image\//.test(mime)) xs.push({ name: f.getName().replace(/\.[a-z0-9]{2,5}$/i, ''), id: f.getId(), luc: +f.getDateCreated() });
  }
  return { anh: xs, video: video };
}

// Ảnh của một cây: links = dãy xoay đúng thứ tự (quá số cột thì lấy các ảnh cách đều quanh vòng), dau = ảnh hai đầu.
function anh360AnhTrongThuMuc_(folder) {
  var doc = anh360DocAnh_(folder), con = folder.getFoldersByName(ANH360.ENDS_FOLDER), dau = [];
  if (con.hasNext()) dau = anh360Xep_(anh360DocAnh_(con.next()).anh);
  else folder.createFolder(ANH360.ENDS_FOLDER);
  var ts = folder.getFoldersByName(ANH360.THROUGH_FOLDER), suot = 0;
  if (ts.hasNext()) suot = anh360DocAnh_(ts.next()).anh.length;
  else folder.createFolder(ANH360.THROUGH_FOLDER);
  // Ảnh nằm ngoài nhưng tên ghi rõ "đầu thổi", "đầu gốc" vẫn được nhận
  dau = doc.anh.filter(function (x) { return anh360Dau2_(x.name); }).concat(dau);
  var xs = doc.anh.filter(function (x) { return !anh360Dau2_(x.name); });
  var dung = xs.filter(function (x) { return ANH360_DA_DUNG.test(x.name); });
  var tho = dung.length >= ANH360.MIN_PHOTOS ? [] : anh360Xep_(xs.slice());   // ảnh chụp quanh thân, chưa dựng
  if (doc.video || dung.length >= ANH360.MIN_PHOTOS) xs = dung;
  anh360Xep_(xs);
  var n = xs.length, max = ANH360.PHOTOS;
  if (n > max) xs = Array.from({ length: max }, function (_, i) { return xs[Math.floor(i * n / max)]; });
  return { links: xs.map(function (x) { return 'https://drive.google.com/file/d/' + x.id + '/view'; }), video: doc.video, dau: dau, tho: tho, suot: suot };
}

// Tên có ghi là ảnh đầu tiêu không. "góc" là góc xoay, không phải "gốc".
function anh360Dau2_(name) {
  return /đầu[\s_-]*thổi|dau[\s_-]*thoi|miệng|gốc|dau[\s_-]*goc/.test(String(name).normalize('NFC').toLowerCase());
}

// Thêm ảnh hai đầu vào cuối cột J của Sheet1. Ô J trống thì đặt ảnh xoay đầu tiên lên trước để ảnh chính vẫn là cả cây;
// chưa có ảnh xoay thì chờ. Ô là công thức thì để yên.
function anh360ThemHaiDau_(ss, n, dau, anhDau, props) {
  var xs = dau.map(function (x) { return x.id; });
  var key = 'anh360_dau_' + n, done = (props.getProperty(key) || '').split(' ');
  xs = xs.filter(function (id) { return done.indexOf(id) < 0; });
  if (!xs.length) return 0;
  var sh = ss.getSheetByName(ANH360.MAIN_SHEET), so = sh.getRange(2, ANH360.COL_NUMBER, sh.getLastRow() - 1, 1).getValues(), r = -1;
  for (var i = 0; i < so.length && r < 0; i++) if (so[i][0] !== '' && +so[i][0] === n) r = i + 2;
  if (r < 0) return 0;
  var o = sh.getRange(r, ANH360.COL_IMAGES), cu = String(o.getValue()).trim();
  if (o.getFormula()) return 0;
  if (!cu) { if (!anhDau) return 0; cu = anhDau; }
  var moi = xs.filter(function (id) { return cu.indexOf(id) < 0; });
  if (moi.length) o.setValue([cu].concat(moi.map(function (id) { return 'https://drive.google.com/file/d/' + id + '/view'; })).join(' '));
  props.setProperty(key, done.concat(xs).join(' ').trim());
  return moi.length;
}

// Chỉ ghi vào dòng còn trống, hoặc dòng vẫn đúng như lần script điền trước đó. Dòng có người sửa tay thì để yên.
function anh360DienAnh_(ss, folderByNumber, limit) {
  var sh = ss.getSheetByName(ANH360.TAB), last = sh.getLastRow(), props = PropertiesService.getDocumentProperties();
  if (last < 2) return { filled: 0, left: 0 };
  if (sh.getMaxColumns() < ANH360.COL_THROUGH) sh.insertColumnsAfter(sh.getMaxColumns(), ANH360.COL_THROUGH - sh.getMaxColumns());
  if (sh.getRange(1, ANH360.COL_VIDEO).getValue() !== 'Video') sh.getRange(1, ANH360.COL_VIDEO).setValue('Video');
  if (sh.getRange(1, ANH360.COL_ENDS).getValue() !== 'Hai đầu') sh.getRange(1, ANH360.COL_ENDS).setValue('Hai đầu');
  if (sh.getRange(1, ANH360.COL_THROUGH).getValue() !== 'Suốt ống') sh.getRange(1, ANH360.COL_THROUGH).setValue('Suốt ống');
  var total = last - 1, start = (+props.getProperty('anh360_viTri') || 0) % total, t0 = Date.now(), k = 0;
  var values = sh.getRange(2, 1, total, ANH360.COL_THROUGH).getValues(), filled = 0;
  var hang = anh360DocHangCho_(ss), dem = { hang: 0, xong: 0 }, uuTien = [], daXem = {}, moi = Date.now() - 24 * 3600 * 1000;
  if (limit !== Infinity) values.forEach(function (v, i) {   // xem trước: cây đang chờ, thư mục vừa thay đổi
    var f = v[0] === '' ? null : folderByNumber[+v[0]], q = hang.rows[+v[0]];
    if (f && ((q && !/^(Xong|Lỗi)/.test(q.tt)) || f.getLastUpdated().getTime() > moi)) uuTien.push(i);
  });
  uuTien = uuTien.slice(0, 25);
  for (var p = 0; (p < uuTien.length || k < Math.min(limit, total)) && Date.now() - t0 < ANH360.MAX_MS; p++) {
    var i = p < uuTien.length ? uuTien[p] : (start + k++) % total, v = values[i], folder = v[0] === '' ? null : folderByNumber[+v[0]];
    if (!folder || daXem[i]) continue;
    daXem[i] = true;
    var key = 'anh360_anh_' + (+v[0]), now = v.slice(ANH360.FIRST_PHOTO - 1, ANH360.FIRST_PHOTO + ANH360.PHOTOS - 1).map(String), sig = anh360Dau_(now);
    var tm = anh360AnhTrongThuMuc_(folder), want = tm.links, co = tm.video ? 'Có video' : '';
    if (String(v[ANH360.COL_VIDEO - 1]) !== co) sh.getRange(i + 2, ANH360.COL_VIDEO).setValue(co);
    var hai = tm.dau.length > 1 ? 'Đủ hai đầu' : tm.dau.length ? 'Thiếu một đầu' : '';
    if (String(v[ANH360.COL_ENDS - 1]) !== hai) sh.getRange(i + 2, ANH360.COL_ENDS).setValue(hai);
    var so = tm.suot > 1 ? 'Đủ ảnh suốt ống' : tm.suot ? 'Thiếu một ảnh' : '';
    if (String(v[ANH360.COL_THROUGH - 1]) !== so) sh.getRange(i + 2, ANH360.COL_THROUGH).setValue(so);
    var ten = String(v[1]), tuDung = anh360XepHang_(ss, hang, { n: +v[0], name: ten }, tm, i + 2, now, sig === props.getProperty(key), dem);
    anh360ThemHaiDau_(ss, +v[0], tm.dau, tuDung ? '' : now.join('') ? now.filter(String)[0].split(/\s+/)[0] : want[0], props);
    if (tuDung) continue;   // máy sẽ dựng: không điền ảnh chụp thô vào dãy xoay
    if (now.join('') && sig !== props.getProperty(key)) continue;
    if (!want.length) continue;   // thư mục trống: không xoá gì
    while (want.length < ANH360.PHOTOS) want.push('');
    if (want.join('\n') === now.join('\n')) continue;
    sh.getRange(i + 2, ANH360.FIRST_PHOTO, 1, ANH360.PHOTOS).setValues([want]);
    props.setProperty(key, anh360Dau_(want));
    filled++;
  }
  props.setProperty('anh360_viTri', String((start + k) % total));
  return { filled: filled, hang: dem.hang, xong: dem.xong, left: Math.min(limit, total) === total ? total - k : 0 };
}

/* ---------- Tự động dựng ảnh 360 (trang HangCho360) ---------- */

// Cột: A số hiệu | B tên | C mã bộ ảnh | D trạng thái | E mã các ảnh trên Drive | F mã đã điền link
function anh360DocHangCho_(ss) {
  var sh = ss.getSheetByName(ANH360.QUEUE) || anh360TaoHangCho_(ss), last = sh.getLastRow(), rows = {};
  if (last >= 2) sh.getRange(2, 1, last - 1, 6).getValues().forEach(function (r, i) {
    if (r[0] !== '' && !rows[+r[0]]) rows[+r[0]] = { row: i + 2, name: String(r[1]), ma: String(r[2]), tt: String(r[3]), ids: String(r[4]), da: String(r[5]) };
  });
  return { sh: sh, rows: rows, next: Math.max(last, 1) + 1 };
}

// Trả về true khi cây này do máy dựng (đủ 12 ảnh quanh thân), để phần điền ảnh thô bỏ qua.
function anh360XepHang_(ss, hang, x, tm, dong, now, mayDien, dem) {
  var S = ANH360.SO_ANH, xs = tm.tho, q = hang.rows[x.n], dau = tm.dau;
  if (xs.length === S + 2 && !dau.length) { dau = xs.slice(S); xs = xs.slice(0, S); }   // 14 ảnh để chung: hai ảnh cuối là hai đầu
  var du = xs.length === S;
  if (!du) {   // chưa đủ thì chỉ báo; bộ ảnh nhiều hơn vẫn điền thẳng như trước
    var bao = xs.length >= (tm.video ? 2 : 1) && xs.length < S + 2 ? 'Có ' + xs.length + ' ảnh quanh thân, cần đúng ' + S : '';
    if (q && q.tt !== bao && (bao || !/^Xong/.test(q.tt))) hang.sh.getRange(q.row, 3, 1, 3).setValues([['', bao, '']]);
    else if (!q && bao) hang.sh.getRange(hang.next++, 1, 1, 5).setValues([[x.n, x.name, '', bao, '']]);
    return false;
  }
  var all = xs.concat(dau.length === 2 ? dau : []), ids = all.map(function (y) { return y.id; }), ma = anh360MaBo_(ids);
  if (!q) q = hang.rows[x.n] = { row: hang.next++, name: '', ma: '', tt: '', ids: '', da: '' };
  var tt = q.tt, gan = Math.max.apply(null, all.map(function (y) { return y.luc; }));
  if (q.da === ma && /^Xong/.test(tt)) return true;
  if (q.ma !== ma || Date.now() - gan < 5 * 60 * 1000) tt = 'Đã đủ ảnh, đang đợi tải lên xong';   // chờ thêm ít nhất 5 phút, phòng khi ảnh còn đang tải lên
  else if (!/^Lỗi/.test(tt)) { if (tt !== 'Đang dựng') dem.hang++; tt = 'Đang dựng'; }
  if ([q.name, q.ma, q.tt, q.ids].join('|') !== [x.name, ma, tt, ids.join(' ')].join('|'))
    hang.sh.getRange(q.row, 1, 1, 5).setValues([[x.n, x.name, ma, tt, ids.join(' ')]]);
  q.name = x.name; q.ma = ma; q.tt = tt; q.ids = ids.join(' ');
  if (tt === 'Đang dựng' && anh360NhanKetQua_(ss, hang.sh, x, q, dong, now, mayDien)) dem.xong++;
  return true;
}

function anh360MaBo_(ids) {
  return 'b' + Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, ids.join(' ')).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('').slice(0, 10);
}

// Hỏi website xem bộ ảnh này dựng xong chưa; xong thì điền link.
function anh360NhanKetQua_(ss, sh, x, q, dong, now, mayDien) {
  var goc = ANH360.SITE + anh360Pad_(x.n) + '/', kq;
  try {
    var res = UrlFetchApp.fetch(goc + 'xong.json?t=' + Date.now(), { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) return false;
    kq = JSON.parse(res.getContentText());
  } catch (e) { return false; }
  if (kq.ma !== q.ma) return false;                       // còn là kết quả của bộ ảnh cũ
  if (kq.loi && kq.lan < 3) return false;                 // máy sẽ tự thử lại
  if (kq.loi) { sh.getRange(q.row, 4).setValue('Lỗi: ' + kq.loi); return false; }
  var v = '?v=' + q.ma, giu = [], cuaMay = function (o) { return /\/laquantieu\/\S*assets\/360\//i.test(o); };   // link do máy dựng ra
  var t = ss.getSheetByName(ANH360.TAB), links = [];
  for (var i = 1; i <= ANH360.PHOTOS; i++) links.push(goc + ('0' + i).slice(-2) + '.webp' + v);
  if (mayDien || now.every(function (o) { return !o || cuaMay(o); })) { t.getRange(dong, ANH360.FIRST_PHOTO, 1, ANH360.PHOTOS).setValues([links]); t.getRange(dong, 5).setValue(''); }
  else giu.push('Anh360');
  var m = ss.getSheetByName(ANH360.MAIN_SHEET), last = m.getLastRow(), so = m.getRange(2, ANH360.COL_NUMBER, last - 1, 1).getValues(), d = 0;
  for (var k = 0; k < so.length && !d; k++) if (so[k][0] !== '' && +so[k][0] === x.n) d = k + 2;
  if (d) [[ANH360.COL_IMAGES, 'anh-1.webp', 'cột J'], [ANH360.COL_MODEL, 'mo-hinh.glb', 'cột L']].forEach(function (c) {
    // Chỉ thay link đầu tiên khi ô trống hoặc link đó do máy dựng; các link sau (vd ảnh hai đầu) giữ nguyên
    var o = m.getRange(d, c[0]), cu = String(o.getValue()).trim().split(/\s+/).filter(String);
    if (o.getFormula() || (cu.length && !cuaMay(cu[0]))) { giu.push(c[2]); return; }
    o.setValue([goc + c[1] + v].concat(cu.slice(1)).join(' '));
  });
  sh.getRange(q.row, 4).setValue('Xong' + (kq.ghi_chu ? '. ' + kq.ghi_chu : '') + (giu.length ? '. Giữ nguyên link đã có ở ' + giu.join(', ') : ''));
  sh.getRange(q.row, 6).setValue(q.ma);
  return true;
}

function anh360TaoHangCho_(ss) {
  var sh = ss.insertSheet(ANH360.QUEUE);
  sh.getRange(1, 1, 1, 6).setValues([['Số hiệu', 'Tên pháp khí', 'Mã bộ ảnh', 'Trạng thái', 'Mã ảnh trên Drive', 'Đã điền']])
    .setFontWeight('bold').setFontColor('#ffffff').setBackground('#3b2f26');
  sh.setFrozenRows(1); sh.setColumnWidth(2, 240); sh.setColumnWidth(4, 320);
  sh.getRange(1, 4).setNote('Trang này do script và máy dựng ảnh dùng, chỉ xem, không gõ vào. Muốn làm lại một cây: thay ảnh trong thư mục của cây đó.');
  return sh;
}

// Dấu nhận dạng ngắn của một dãy link (thuộc tính tài liệu có giới hạn dung lượng)
function anh360Dau_(links) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, links.join('\n')));
}

function anh360ThongBao_(msg) {
  try { SpreadsheetApp.getActive().toast(msg, 'Ảnh 360', 8); } catch (e) { Logger.log(msg); }
}
