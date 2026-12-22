/**
 * La Quán Tiêu · Video và âm thanh — Google Apps Script gắn với bảng tính "Tiêu Sách".
 * Độc lập với script Ảnh 360 (tools/anh360-apps-script.gs): thư mục riêng, menu riêng, trình kích hoạt riêng.
 *
 * Mỗi cây tiêu có một tư liệu nghe, tuỳ cây có kệ (cột E của Sheet1) hay không:
 *   - cây có kệ        → video Thầy đọc kệ (đã có tiếng tiêu thổi theo bài kệ) → cột K;
 *   - cây không có kệ  → âm thanh tiêu                                       → cột Q.
 *
 * Việc script làm:
 *   1. Với mỗi cây ở Sheet1 (tên ở cột C, số hiệu ở cột P), bảo đảm có thư mục "Số hiệu – Tên"
 *      trong thư mục Drive "video - âm thanh". Chưa có thì tạo; đổi tên ở Sheet1 thì đổi tên thư mục theo.
 *   2. Tệp video hoặc âm thanh trong thư mục của cây được ghi link vào cột K hoặc Q như trên,
 *      thêm xuống dòng sau link đã có, và được bật "Bất kỳ ai có đường liên kết đều xem được".
 *      Tệp đã có link ở K hoặc Q thì bỏ qua (kể cả khi đã chuyển tay sang cột kia).
 *   Script không xoá thư mục, không xoá hay sửa link đã có.
 *   Chạy mỗi khi bảng tính thay đổi (tạo thư mục), 5 phút một lần (thư mục và tệp mới), và từ menu "Video – Âm thanh".
 *
 * Cài đặt (một lần, trên máy tính):
 *   1. Mở bảng tính "Tiêu Sách" → Tiện ích mở rộng → Apps Script.
 *   2. Bấm dấu + cạnh "Tệp" → Tập lệnh → đặt tên "Video". Xoá nội dung mẫu, dán toàn bộ tệp này vào, bấm Lưu.
 *   3. Cài đặt dự án (bánh răng) → bật "Hiển thị tệp kê khai appsscript.json"; trong tệp appsscript.json bảo đảm
 *      danh sách oauthScopes có đủ các dòng trong tools/appsscript.json (nhất là script.external_request). Lưu.
 *   4. Chọn hàm "videoCaiDat" → Chạy → cấp quyền khi Google hỏi.
 *
 * Mọi tên hàm đều bắt đầu bằng "video" để không trùng với script khác trong bảng tính.
 */

var VIDEO = {
  ROOT_FOLDER_ID: '1RojoWk2Ebs6jyS827fbdxUmrTlR262jJ', // thư mục "video - âm thanh" trong Drive dùng chung của công ty
  MAIN_SHEET: 'Sheet1',
  COL_NAME: 3,     // C: tên tiêu
  COL_KE: 5,       // E: kệ
  COL_VIDEO: 11,   // K: video Thầy đọc kệ (cây có kệ)
  COL_NUMBER: 16,  // P: số hiệu (Shaku Hachi = 0)
  COL_AUDIO: 17,   // Q: âm thanh tiêu (cây không có kệ)
  AUDIO_TITLE: 'Âm thanh tiêu (link)'
};

/** Chạy một lần: tạo các trình kích hoạt rồi đồng bộ lần đầu. */
function videoCaiDat() {
  var ss = SpreadsheetApp.getActive();
  if (!ss) throw new Error('Hãy mở Apps Script từ trong bảng tính "Tiêu Sách" (Tiện ích mở rộng → Apps Script).');
  videoKiemTraQuyen_();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (/^video/.test(t.getHandlerFunction())) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('videoKhiThayDoi').forSpreadsheet(ss).onChange().create();
  ScriptApp.newTrigger('videoKhiMo').forSpreadsheet(ss).onOpen().create();
  ScriptApp.newTrigger('videoDongBo').timeBased().everyMinutes(5).create();
  var kq = videoDongBo();
  Logger.log('Đã cài đặt. ' + kq);
  videoThongBao_('Đã cài đặt. ' + kq);
}

/** Menu "Video – Âm thanh" khi mở bảng tính. */
function videoKhiMo() {
  SpreadsheetApp.getUi().createMenu('Video – Âm thanh')
    .addItem('Cập nhật video, âm thanh ngay', 'videoDongBoTay')
    .addItem('Mở thư mục video, âm thanh trên Drive', 'videoMoThuMuc')
    .addToUi();
}

function videoKhiThayDoi(e) {
  if (e && e.changeType === 'FORMAT') return;
  videoDongBo();
}

function videoDongBoTay() { videoThongBao_(videoDongBo()); }

function videoMoThuMuc() {
  var url = 'https://drive.google.com/drive/folders/' + VIDEO.ROOT_FOLDER_ID;
  var html = HtmlService.createHtmlOutput('<p style="font-family:Arial"><a href="' + url + '" target="_blank">Mở thư mục video - âm thanh</a></p>').setWidth(320).setHeight(70);
  SpreadsheetApp.getUi().showModelessDialog(html, 'Video – Âm thanh');
}

/** Tạo/đổi tên thư mục từng cây, rồi ghi link video/âm thanh vào Sheet1. Trả về một câu tóm tắt. */
function videoDongBo() {
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(20000)) return 'Đang có một lần đồng bộ khác chạy.';
  try {
    var sh = SpreadsheetApp.getActive().getSheetByName(VIDEO.MAIN_SHEET);
    videoTieuDe_(sh);
    var rows = videoDocSheet1_(sh);
    if (!rows.length) return 'Sheet1 chưa có cây tiêu nào.';

    // 1. Thư mục từng cây: đọc một lần qua Drive API; thiếu thì tạo, sai tên thì đổi.
    var folderOf = {}, numberOf = {}, nameOf = {};
    videoDsDrive_("'" + VIDEO.ROOT_FOLDER_ID + "' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false")
      .forEach(function (f) {
        var m = f.name.match(/^(\d{1,4})\s*[–-]/);
        if (!m || folderOf[+m[1]]) return;
        folderOf[+m[1]] = f.id; numberOf[f.id] = +m[1]; nameOf[f.id] = f.name;
      });
    var created = 0, renamed = 0;
    rows.forEach(function (r) {
      var want = videoTenThuMuc_(r), id = folderOf[r.n];
      if (!id) {
        id = videoApi_('post', 'files', { name: want, mimeType: 'application/vnd.google-apps.folder', parents: [VIDEO.ROOT_FOLDER_ID] }, 'tạo thư mục "' + want + '"').id;
        folderOf[r.n] = id; numberOf[id] = r.n; created++;
      } else if (nameOf[id] !== want) {
        videoApi_('patch', 'files/' + id, { name: want }, 'đổi tên thư mục thành "' + want + '"'); renamed++;
      }
    });

    // 2. Tệp video/âm thanh trong thư mục từng cây.
    var byNumber = {};
    rows.forEach(function (r) { byNumber[r.n] = r; });
    var found = {};   // số hiệu → [tệp]
    videoDsTheoCha_(Object.keys(numberOf), "(mimeType contains 'video/' or mimeType contains 'audio/')").forEach(function (f) {
      var n = numberOf[f.parent];
      if (byNumber[n]) (found[n] = found[n] || []).push(f);
    });

    // 3. Ghi link: cây có kệ → K, không có kệ → Q. Thêm vào sau link đã có, không xoá gì.
    var added = 0, unshared = 0;
    Object.keys(found).forEach(function (n) {
      var r = byNumber[n], has = videoDriveIds_(r.video + ' ' + r.audio), more = [];
      found[n].sort(function (a, b) { return a.createdTime < b.createdTime ? -1 : a.createdTime > b.createdTime ? 1 : 0; })
        .forEach(function (f) {
          if (has[f.id]) return;
          has[f.id] = true;
          more.push('https://drive.google.com/file/d/' + f.id + '/view');
          if (!videoChiaSe_(f.id)) unshared++;
        });
      if (!more.length) return;
      var col = r.ke ? VIDEO.COL_VIDEO : VIDEO.COL_AUDIO, cur = r.ke ? r.video : r.audio;
      sh.getRange(r.row, col).setValue((cur.trim() ? cur.replace(/\s+$/, '') + '\n' : '') + more.join('\n'));
      added += more.length;
    });

    var msg = 'Thư mục: tạo mới ' + created + ', đổi tên ' + renamed + '. Thêm ' + added + ' link video, âm thanh.';
    if (unshared) msg += ' ' + unshared + ' tệp chưa bật chia sẻ "Bất kỳ ai có đường liên kết": hãy bật tay trên Drive, nếu không website không phát được.';
    return msg;
  } finally {
    lock.releaseLock();
  }
}

/* ---------- Sheet1 ---------- */

// Các dòng có tên và số hiệu: { row, n, name, ke, video, audio }.
function videoDocSheet1_(sh) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  var v = sh.getRange(2, 1, last - 1, VIDEO.COL_AUDIO).getValues();
  var seen = {}, out = [];
  v.forEach(function (r, i) {
    var name = videoTenGon_(r[VIDEO.COL_NAME - 1]), raw = r[VIDEO.COL_NUMBER - 1];
    if (!name || raw === '' || raw === null) return;
    var n = Number(raw);
    if (!isFinite(n) || n < 0 || Math.floor(n) !== n || seen[n]) return;
    seen[n] = true;
    out.push({ row: i + 2, n: n, name: name, ke: String(r[VIDEO.COL_KE - 1] || '').trim() !== '',
               video: String(r[VIDEO.COL_VIDEO - 1] || ''), audio: String(r[VIDEO.COL_AUDIO - 1] || '') });
  });
  return out;
}

function videoTieuDe_(sh) {
  var c = sh.getRange(1, VIDEO.COL_AUDIO);
  if (String(c.getValue()).trim() === '') c.setValue(VIDEO.AUDIO_TITLE);
}

// Tên gọn, cùng cách với website và script Ảnh 360.
function videoTenGon_(s) {
  s = String(s || '').replace(/\s+/g, ' ').trim().replace(/^\.\s*/, '');
  s = s.replace(/\(\s*số\s*[\d.]+\.?\s*(?=[^)]*shaku\s*hachi)/i, '(').replace(/shaku\s*hachi/ig, 'Shaku Hachi');
  return s.trim();
}
function videoTenThuMuc_(r) { return ('00' + r.n).slice(-3) + ' – ' + r.name; }

/* ---------- Drive ---------- */

function videoDriveIds_(s) {
  var out = {}, re = /(?:\/d\/|[?&]id=)([\w-]{20,})/g, m;
  while ((m = re.exec(String(s || '')))) out[m[1]] = true;
  return out;
}

function videoChiaSe_(id) {
  try { videoApi_('post', 'files/' + id + '/permissions', { type: 'anyone', role: 'reader' }, 'bật chia sẻ tệp'); return true; }
  catch (e) { Logger.log(e.message); return false; }
}

// Kiểm tra tài khoản đang chạy script có quyền thêm thư mục vào "video - âm thanh"; không có thì báo rõ.
function videoKiemTraQuyen_() {
  var f = videoApi_('get', 'files/' + VIDEO.ROOT_FOLDER_ID + '?fields=' + encodeURIComponent('name,capabilities(canAddChildren,canRename)'), null, 'mở thư mục "video - âm thanh"');
  if (!f.capabilities || !f.capabilities.canAddChildren)
    throw new Error('Tài khoản đang chạy script (ảnh đại diện góc trên bên phải) chỉ được xem thư mục "' + f.name + '", không được thêm thư mục con. ' +
      'Hãy nhờ người quản lý Drive dùng chung cấp quyền "Người đóng góp" (Contributor) trở lên cho tài khoản này, rồi chạy lại videoCaiDat.');
}

// Gọi Drive API v3 (có Drive dùng chung). Lỗi thì báo kèm lý do của Google.
function videoApi_(method, path, body, viec) {
  var url = 'https://www.googleapis.com/drive/v3/' + path + (path.indexOf('?') < 0 ? '?' : '&') + 'supportsAllDrives=true';
  var opt = { method: method, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true };
  if (body) { opt.contentType = 'application/json'; opt.payload = JSON.stringify(body); }
  var res = UrlFetchApp.fetch(url, opt), code = res.getResponseCode(), txt = res.getContentText();
  if (code >= 200 && code < 300) return txt ? JSON.parse(txt) : {};
  var why = txt;
  try { var e = JSON.parse(txt).error; why = e.message + (e.errors && e.errors[0] ? ' (' + e.errors[0].reason + ')' : ''); } catch (x) {}
  throw new Error('Không ' + viec + ' được: Drive API trả về ' + code + ': ' + why);
}

// Tìm trong nhiều thư mục cha một lúc (mỗi lần 30 thư mục), trả về [{ id, name, parent, createdTime }].
function videoDsTheoCha_(parents, cond) {
  var out = [], set = {};
  parents.forEach(function (p) { set[p] = true; });
  for (var i = 0; i < parents.length; i += 30) {
    var q = '(' + parents.slice(i, i + 30).map(function (p) { return "'" + p + "' in parents"; }).join(' or ') + ') and ' + cond + ' and trashed = false';
    videoDsDrive_(q).forEach(function (f) {
      var p = (f.parents || []).filter(function (x) { return set[x]; })[0];
      if (p) out.push({ id: f.id, name: f.name, parent: p, createdTime: f.createdTime || '' });
    });
  }
  return out;
}

// Drive API v3 files.list (có Drive dùng chung), lấy hết các trang.
function videoDsDrive_(q) {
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

function videoThongBao_(msg) {
  try { SpreadsheetApp.getActive().toast(msg, 'Video – Âm thanh', 8); } catch (e) { Logger.log(msg); }
}
