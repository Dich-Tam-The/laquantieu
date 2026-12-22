/**
 * La Quán Tiêu · Ảnh xoay 360° — Google Apps Script gắn với bảng tính "Tiêu Sách".
 *
 * Việc script làm, mỗi khi bảng tính thay đổi (và 10 phút một lần để phòng sót):
 *   1. Với mỗi cây tiêu ở Sheet1 (có tên ở cột C và số hiệu ở cột P), bảo đảm có một thư mục
 *      "Số hiệu – Tên" trong thư mục Drive "La Quán Tiêu – Ảnh 360". Chưa có thì tạo; đổi tên ở Sheet1
 *      thì đổi tên thư mục theo. Ảnh đã có trong thư mục không bị đụng tới.
 *   2. Bảo đảm trang "Anh360" (bảng ảnh xoay 360° mà website đọc) có một dòng cho cây tiêu đó,
 *      tên ở cột B là đường dẫn tới thư mục của nó. Chưa có trang "Anh360" thì tự tạo.
 *   3. Video và âm thanh (5 phút một lần, hoặc menu "Ảnh 360 → Cập nhật video, âm thanh ngay"):
 *      trong thư mục của mỗi cây có hai thư mục con, script tự tạo:
 *        - "Video đọc kệ"  : chỉ tạo cho cây tiêu đã có kệ (cột E). Tệp ở đây → cột K của Sheet1.
 *        - "Âm thanh tiêu" : tạo cho mọi cây. Tệp ở đây → cột Q của Sheet1.
 *      Tệp video/âm thanh thả thẳng vào thư mục của cây (không vào thư mục con) thì xếp theo kệ:
 *      cây có kệ → cột K, cây chưa có kệ → cột Q.
 *      Link mới được thêm vào sau link đã có trong ô; tệp mới được bật "Bất kỳ ai có đường liên kết đều xem được".
 *   Script không xoá thư mục, không xoá dòng, không sửa hay xoá link đã điền.
 *
 * Cài đặt (một lần, trên máy tính):
 *   1. Mở bảng tính "Tiêu Sách" → Tiện ích mở rộng → Apps Script.
 *   2. Bấm dấu + cạnh "Tệp" → Tập lệnh → đặt tên "Anh360". Xoá nội dung mẫu, dán toàn bộ tệp này vào, bấm Lưu.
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
  COL_KE: 5,       // E: kệ
  COL_VIDEO: 11,   // K: video Thầy đọc kệ
  COL_AUDIO: 17,   // Q: âm thanh tiêu
  SUB_VIDEO: 'Video đọc kệ',
  SUB_AUDIO: 'Âm thanh tiêu',
  PHOTOS: 36,      // Ảnh 1 … Ảnh 36 ở cột F … AO
  FIRST_PHOTO: 6,
  MIN_PHOTOS: 8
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
  ScriptApp.newTrigger('anh360QuetVideo').timeBased().everyMinutes(5).create();
  var kq = anh360DongBo() + ' ' + anh360QuetVideo();
  Logger.log('Đã cài đặt. ' + kq);
  anh360ThongBao_('Đã cài đặt. ' + kq);
}

/** Menu "Ảnh 360" khi mở bảng tính. */
function anh360KhiMo() {
  SpreadsheetApp.getUi().createMenu('Ảnh 360')
    .addItem('Đồng bộ thư mục và trang Anh360 ngay', 'anh360DongBoTay')
    .addItem('Cập nhật video, âm thanh ngay', 'anh360QuetVideoTay')
    .addItem('Mở thư mục ảnh trên Drive', 'anh360MoThuMuc')
    .addToUi();
}

function anh360KhiThayDoi(e) {
  // Bỏ qua thay đổi định dạng; mọi thay đổi khác (gõ, dán, chèn dòng…) đều đồng bộ.
  if (e && e.changeType === 'FORMAT') return;
  anh360DongBo();
}

function anh360DongBoTay() { anh360ThongBao_(anh360DongBo()); }
function anh360QuetVideoTay() { anh360ThongBao_(anh360QuetVideo()); }

function anh360MoThuMuc() {
  var url = 'https://drive.google.com/drive/folders/' + ANH360.ROOT_FOLDER_ID;
  var html = HtmlService.createHtmlOutput('<p style="font-family:Arial"><a href="' + url + '" target="_blank">Mở thư mục La Quán Tiêu – Ảnh 360</a></p>').setWidth(320).setHeight(70);
  SpreadsheetApp.getUi().showModelessDialog(html, 'Thư mục ảnh 360');
}

/** Đồng bộ thư mục Drive và trang Anh360 với Sheet1. Trả về một câu tóm tắt. */
function anh360DongBo() {
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(20000)) return 'Đang có một lần đồng bộ khác chạy.';
  try {
    var ss = SpreadsheetApp.getActive();
    var flutes = anh360DocSheet1_(ss);
    var folders = anh360ThuMuc_(flutes);
    var rows = anh360TrangAnh360_(ss, flutes, folders.byNumber);
    return 'Thư mục: tạo mới ' + folders.created + ', đổi tên ' + folders.renamed +
           '. Trang Anh360: thêm ' + rows.added + ' dòng, cập nhật ' + rows.updated + ' tên.';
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

/* ---------- Video và âm thanh → Sheet1 cột K, Q ---------- */

/** Quét video/âm thanh trong thư mục từng cây, ghi link vào Sheet1. Trả về một câu tóm tắt. */
function anh360QuetVideo() {
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(20000)) return 'Đang có một lần đồng bộ khác chạy.';
  try {
    var ss = SpreadsheetApp.getActive();
    var sh = ss.getSheetByName(ANH360.MAIN_SHEET);
    anh360TieuDeAmThanh_(sh);
    var rows = anh360DongSheet1_(sh);
    if (!rows.length) return 'Sheet1 chưa có cây tiêu nào.';

    // 1. Thư mục từng cây (đọc một lần qua Drive API, có kèm thư mục cha).
    var flute = {};   // id thư mục cây → số hiệu
    anh360DsDrive_("'" + ANH360.ROOT_FOLDER_ID + "' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false")
      .forEach(function (f) { var m = f.name.match(/^(\d{1,4})\s*[–-]/); if (m) flute[f.id] = +m[1]; });
    var folderOf = {};  // số hiệu → id thư mục cây
    Object.keys(flute).forEach(function (id) { if (folderOf[flute[id]] === undefined) folderOf[flute[id]] = id; });

    // 2. Thư mục con "Video đọc kệ", "Âm thanh tiêu"; thiếu thì tạo.
    var sub = {};       // id thư mục con → { n, kind: 'v' | 'a' }
    var have = {};      // số hiệu → { v: true, a: true }
    anh360DsTheoCha_(Object.keys(flute), "mimeType = 'application/vnd.google-apps.folder'").forEach(function (f) {
      var n = flute[f.parent], kind = f.name.trim() === ANH360.SUB_VIDEO ? 'v' : f.name.trim() === ANH360.SUB_AUDIO ? 'a' : '';
      if (n === undefined || !kind) return;
      sub[f.id] = { n: n, kind: kind }; (have[n] = have[n] || {})[kind] = true;
    });
    var made = 0;
    rows.forEach(function (r) {
      var id = folderOf[r.n]; if (!id) return;
      var h = have[r.n] || {}, parent = null;
      if (!h.a) { parent = DriveApp.getFolderById(id); sub[parent.createFolder(ANH360.SUB_AUDIO).getId()] = { n: r.n, kind: 'a' }; made++; }
      if (r.ke && !h.v) { parent = parent || DriveApp.getFolderById(id); sub[parent.createFolder(ANH360.SUB_VIDEO).getId()] = { n: r.n, kind: 'v' }; made++; }
    });

    // 3. Tệp video/âm thanh trong thư mục cây và thư mục con.
    var byRow = {};
    rows.forEach(function (r) { byRow[r.n] = r; });
    var found = {};   // số hiệu → { v: [tệp], a: [tệp] }
    anh360DsTheoCha_(Object.keys(flute).concat(Object.keys(sub)), "(mimeType contains 'video/' or mimeType contains 'audio/')").forEach(function (f) {
      var s = sub[f.parent], n = s ? s.n : flute[f.parent], r = byRow[n];
      if (!r) return;
      var kind = s ? s.kind : (r.ke ? 'v' : 'a');
      var g = found[n] = found[n] || { v: [], a: [] };
      if (!g[kind].some(function (x) { return x.id === f.id; })) g[kind].push(f);
    });

    // 4. Ghi vào ô: thêm link mới vào sau link đã có, không xoá gì.
    var added = 0, unshared = 0;
    Object.keys(found).forEach(function (n) {
      var r = byRow[n], g = found[n];
      [['v', ANH360.COL_VIDEO, 'video'], ['a', ANH360.COL_AUDIO, 'audio']].forEach(function (k) {
        var files = g[k[0]].sort(function (a, b) { return a.createdTime < b.createdTime ? -1 : a.createdTime > b.createdTime ? 1 : 0; });
        var cur = r[k[2]], ids = anh360DriveIds_(cur), more = [];
        files.forEach(function (f) {
          if (ids[f.id]) return;
          more.push('https://drive.google.com/file/d/' + f.id + '/view');
          if (!anh360ChiaSe_(f.id)) unshared++;
        });
        if (!more.length) return;
        sh.getRange(r.row, k[1]).setValue((cur ? cur.replace(/\s+$/, '') + '\n' : '') + more.join('\n'));
        added += more.length;
      });
    });
    var msg = 'Video, âm thanh: thêm ' + added + ' link' + (made ? ', tạo ' + made + ' thư mục con' : '') + '.';
    if (unshared) msg += ' ' + unshared + ' tệp chưa bật chia sẻ "Bất kỳ ai có đường liên kết": hãy bật tay trên Drive, nếu không website không phát được.';
    return msg;
  } finally {
    lock.releaseLock();
  }
}

// Các dòng của Sheet1 có tên và số hiệu: { row, n, ke, video, audio }.
function anh360DongSheet1_(sh) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  var v = sh.getRange(2, 1, last - 1, ANH360.COL_AUDIO).getValues();
  var seen = {}, out = [];
  v.forEach(function (r, i) {
    var name = String(r[ANH360.COL_NAME - 1] || '').trim(), raw = r[ANH360.COL_NUMBER - 1];
    if (!name || raw === '' || raw === null) return;
    var n = Number(raw);
    if (!isFinite(n) || n < 0 || Math.floor(n) !== n || seen[n]) return;
    seen[n] = true;
    out.push({ row: i + 2, n: n, ke: String(r[ANH360.COL_KE - 1] || '').trim() !== '',
               video: String(r[ANH360.COL_VIDEO - 1] || ''), audio: String(r[ANH360.COL_AUDIO - 1] || '') });
  });
  return out;
}

// Cột Q chưa có tiêu đề thì đặt tiêu đề.
function anh360TieuDeAmThanh_(sh) {
  var c = sh.getRange(1, ANH360.COL_AUDIO);
  if (String(c.getValue()).trim() === '') c.setValue('Âm thanh tiêu (link)');
}

function anh360DriveIds_(s) {
  var out = {}, re = /(?:\/d\/|[?&]id=)([\w-]{20,})/g, m;
  while ((m = re.exec(String(s || '')))) out[m[1]] = true;
  return out;
}

function anh360ChiaSe_(id) {
  try { DriveApp.getFileById(id).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); return true; }
  catch (e) { Logger.log('Không bật chia sẻ được tệp ' + id + ': ' + e.message); return false; }
}

// Tìm trong nhiều thư mục cha một lúc (mỗi lần 30 thư mục), trả về [{ id, name, parent, createdTime }].
function anh360DsTheoCha_(parents, cond) {
  var out = [], set = {};
  parents.forEach(function (p) { set[p] = true; });
  for (var i = 0; i < parents.length; i += 30) {
    var q = '(' + parents.slice(i, i + 30).map(function (p) { return "'" + p + "' in parents"; }).join(' or ') + ') and ' + cond + ' and trashed = false';
    anh360DsDrive_(q).forEach(function (f) {
      var p = (f.parents || []).filter(function (x) { return set[x]; })[0];
      if (p) out.push({ id: f.id, name: f.name, parent: p, createdTime: f.createdTime || '' });
    });
  }
  return out;
}

// Drive API v3 files.list (có Drive dùng chung), lấy hết các trang.
function anh360DsDrive_(q) {
  var out = [], token = '';
  do {
    var url = 'https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&includeItemsFromAllDrives=true&corpora=allDrives' +
      '&pageSize=1000&fields=' + encodeURIComponent('nextPageToken,files(id,name,parents,createdTime)') +
      '&q=' + encodeURIComponent(q) + (token ? '&pageToken=' + encodeURIComponent(token) : '');
    var res = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw new Error('Drive API trả về ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 300));
    var j = JSON.parse(res.getContentText());
    out = out.concat(j.files || []);
    token = j.nextPageToken || '';
  } while (token);
  return out;
}

function anh360ThongBao_(msg) {
  try { SpreadsheetApp.getActive().toast(msg, 'Ảnh 360', 8); } catch (e) { Logger.log(msg); }
}
