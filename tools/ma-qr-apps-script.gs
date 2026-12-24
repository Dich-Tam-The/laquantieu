/**
 * La Quán Tiêu · Mã QR — Google Apps Script gắn với bảng tính "Tiêu Sách".
 *
 * Việc script làm, khi Sheet1 có tiêu mới (và mỗi giờ một lần để phòng sót):
 *   Với mỗi cây tiêu ở Sheet1 (có tên ở cột C và số hiệu ở cột P), bảo đảm trong thư mục Drive
 *   "Mã QR – La Quán Tiêu (làm sách)" có tệp "SVG không nền/NNN.svg" và "PNG không nền/NNN.png".
 *   Thiếu tệp nào thì tạo tệp đó. Script không xoá, không ghi đè tệp đã có.
 *   Tên tệp chỉ có số hiệu, để đổi tên tiêu không làm hỏng liên kết ảnh trong bản dàn trang sách.
 *
 * Cài đặt (một lần, trên máy tính):
 *   1. Mở bảng tính "Tiêu Sách" → Tiện ích mở rộng → Apps Script.
 *   2. Bấm dấu + cạnh "Tệp" → Tập lệnh → đặt tên "MaQR". Xoá nội dung mẫu, dán toàn bộ tệp này vào, bấm Lưu.
 *   3. Ở thanh trên, chọn hàm "maQRCaiDat" → bấm Chạy → cấp quyền khi Google hỏi.
 *   Lần đầu có khoảng 390 tệp nên script tự chia làm vài lượt, xong trong khoảng 10–15 phút.
 *
 * Mọi tên đều bắt đầu bằng "maQR" (hoặc MAQR) để không trùng với script khác trong bảng tính.
 */

var MAQR = {
  FOLDER_ID: '1-QKBlfuIltNo5cuFskCoXvKL9_oRJDrK',
  // Địa chỉ đã in trên giấy: không đổi. Phải giống SITE trong tools/build-pages.mjs.
  LINK: 'https://dich-tam-the.github.io/laquantieu/phap-khi/',
  MAIN_SHEET: 'Sheet1',
  COL_NAME: 3,     // C: tên tiêu
  COL_NUMBER: 16,  // P: số hiệu
  QUIET: 4,        // viền trống quanh mã, tính bằng ô
  PX: 24,          // số điểm ảnh mỗi ô trong PNG
  MAX_MS: 270000   // Google dừng script sau 6 phút: nghỉ trước đó rồi chạy tiếp lượt sau
};

/** Chạy một lần: tạo các trình kích hoạt rồi tạo mã lần đầu. */
function maQRCaiDat() {
  var ss = SpreadsheetApp.getActive();
  if (!ss) throw new Error('Hãy mở Apps Script từ trong bảng tính "Tiêu Sách" (Tiện ích mở rộng → Apps Script).');
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (/^maQR/.test(t.getHandlerFunction())) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('maQRKhiThayDoi').forSpreadsheet(ss).onChange().create();
  ScriptApp.newTrigger('maQRKhiMo').forSpreadsheet(ss).onOpen().create();
  ScriptApp.newTrigger('maQRMoiGio').timeBased().everyHours(1).create();
  maQRThongBao_('Đã cài đặt. ' + maQRTao_(true));
}

/** Menu "Mã QR" khi mở bảng tính. */
function maQRKhiMo() {
  SpreadsheetApp.getUi().createMenu('Mã QR').addItem('Kiểm tra và tạo mã còn thiếu', 'maQRTaoTay').addToUi();
}
function maQRKhiThayDoi(e) { if (!e || e.changeType !== 'FORMAT') maQRTao_(false); }
function maQRMoiGio() { maQRTao_(false); }
function maQRTaoTay() { maQRThongBao_(maQRTao_(true)); }
function maQRTiepTuc() { maQRTao_(true); }

/** Tạo các tệp còn thiếu. kiemTraHet = false: bỏ qua ngay nếu danh sách số hiệu không đổi từ lần trước. */
function maQRTao_(kiemTraHet) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return 'Đang có một lượt tạo mã khác chạy.';
  try {
    var start = Date.now(), props = PropertiesService.getScriptProperties();
    var codes = maQRSoHieu_(), sign = codes.join(',');
    if (!codes.length) return 'Chưa đọc được số hiệu nào ở Sheet1.';
    if (!kiemTraHet && props.getProperty('maQRDaXong') === sign) return 'Không có tiêu mới.';
    var root = DriveApp.getFolderById(MAQR.FOLDER_ID), made = 0, left = 0;
    var kinds = [['svg', 'SVG không nền', maQRTepSvg_], ['png', 'PNG không nền', maQRTepPng_]].map(function (k) {
      var folder = maQRThuMuc_(root, k[1]);
      return { ext: k[0], folder: folder, have: maQRTepDaCo_(folder), make: k[2] };
    });
    codes.forEach(function (code) {
      kinds.forEach(function (k) {
        var name = code + '.' + k.ext;
        if (k.have[name]) return;
        if (Date.now() - start > MAQR.MAX_MS) { left++; return; }
        k.folder.createFile(k.make(maQRLuoi_(MAQR.LINK + code + '/'), name));
        made++;
      });
    });
    maQRHenTiep_(left > 0);
    if (left) return 'Đã tạo ' + made + ' tệp, còn ' + left + ' tệp sẽ tự tạo tiếp sau ít phút.';
    props.setProperty('maQRDaXong', sign);
    return 'Đã tạo ' + made + ' tệp. Đủ mã cho ' + codes.length + ' pháp khí.';
  } finally {
    lock.releaseLock();
  }
}

function maQRHenTiep_(can) {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'maQRTiepTuc') ScriptApp.deleteTrigger(t);
  });
  if (can) ScriptApp.newTrigger('maQRTiepTuc').timeBased().after(60000).create();
}

// Các số hiệu dạng "042", theo thứ tự tăng dần, không trùng.
function maQRSoHieu_() {
  var sh = SpreadsheetApp.getActive().getSheetByName(MAQR.MAIN_SHEET), last = sh.getLastRow(), seen = {};
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, MAQR.COL_NUMBER).getValues().map(function (r) {
    var raw = r[MAQR.COL_NUMBER - 1], n = Number(raw);
    if (!String(r[MAQR.COL_NAME - 1]).trim() || raw === '' || raw === null || !(n >= 0) || n % 1 || seen[n]) return -1;
    seen[n] = true;
    return n;
  }).filter(function (n) { return n >= 0; }).sort(function (a, b) { return a - b; })
    .map(function (n) { return n < 1000 ? ('00' + n).slice(-3) : String(n); });
}

function maQRThuMuc_(root, name) {
  var it = root.searchFolders("title = '" + name + "' and trashed = false");
  return it.hasNext() ? it.next() : root.createFolder(name);
}

function maQRTepDaCo_(folder) {
  var have = {}, it = folder.searchFiles('trashed = false');
  while (it.hasNext()) have[it.next().getName()] = true;
  return have;
}

/* ---------- Vẽ mã ---------- */

// Mức sửa lỗi Q: vẫn đọc được khi khoảng 25% mã bị mờ, xước.
function maQRLuoi_(link) {
  var q = maQRThuVien_(0, 'Q'); q.addData(link, 'Byte'); q.make();
  var n = q.getModuleCount(), m = MAQR.QUIET;
  return { size: n + m * 2, dark: function (x, y) { x -= m; y -= m; return x >= 0 && y >= 0 && x < n && y < n && q.isDark(y, x); } };
}

function maQRTepSvg_(g, name) {
  var p = '';
  for (var y = 0; y < g.size; y++) for (var x = 0; x < g.size; x++) if (g.dark(x, y)) {
    var from = x; while (g.dark(x + 1, y)) x++;
    p += 'M' + from + ' ' + y + 'h' + (x - from + 1) + 'v1H' + from + 'z';
  }
  return Utilities.newBlob('<svg xmlns="http://www.w3.org/2000/svg" width="' + g.size + 'mm" height="' + g.size + 'mm" viewBox="0 0 ' + g.size + ' ' + g.size +
    '" shape-rendering="crispEdges"><path fill="#000" d="' + p + '"/></svg>\n', 'image/svg+xml', name);
}

// PNG bảng màu 1 bit: màu 0 = đen, màu 1 = trong suốt. 300 điểm/inch.
function maQRTepPng_(g, name) {
  var w = g.size * MAQR.PX, stride = Math.ceil(w / 8), raw = [];
  for (var y = 0; y < g.size; y++) {
    var row = [0];
    for (var b = 0; b < stride; b++) {
      var v = 0;
      for (var i = 0; i < 8; i++) if (!g.dark(Math.floor((b * 8 + i) / MAQR.PX), y)) v |= 128 >> i;
      row.push(v);
    }
    for (var k = 0; k < MAQR.PX; k++) for (var j = 0; j < row.length; j++) raw.push(row[j]);
  }
  var out = [137, 80, 78, 71, 13, 10, 26, 10].concat(
    maQRKhoi_('IHDR', maQR32_(w).concat(maQR32_(w), [1, 3, 0, 0, 0])),
    maQRKhoi_('PLTE', [0, 0, 0, 255, 255, 255]),
    maQRKhoi_('tRNS', [255, 0]),
    maQRKhoi_('pHYs', maQR32_(11811).concat(maQR32_(11811), [1])),
    maQRKhoi_('IDAT', maQRNen_(raw)),
    maQRKhoi_('IEND', []));
  return Utilities.newBlob(out.map(maQRCoDau_), 'image/png', name);
}

function maQR32_(n) { return [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255]; }
function maQRCoDau_(b) { return b > 127 ? b - 256 : b; }   // Apps Script dùng byte có dấu

// Apps Script chỉ có gzip: bỏ phần đầu, cuối của gzip để lấy dữ liệu nén, rồi bọc lại theo dạng zlib mà PNG cần.
function maQRNen_(raw) {
  var z = Utilities.gzip(Utilities.newBlob(raw.map(maQRCoDau_), 'application/octet-stream', 'x')).getBytes().map(function (b) { return b & 255; });
  var flag = z[3], p = 10;
  if (flag & 4) p += 2 + z[p] + z[p + 1] * 256;
  if (flag & 8) { while (z[p]) p++; p++; }
  if (flag & 16) { while (z[p]) p++; p++; }
  if (flag & 2) p += 2;
  var a = 1, c = 0;
  raw.forEach(function (b) { a = (a + b) % 65521; c = (c + a) % 65521; });
  return [120, 156].concat(z.slice(p, z.length - 8), [c >> 8, c & 255, a >> 8, a & 255]);
}

function maQRKhoi_(type, data) {
  var body = type.split('').map(function (ch) { return ch.charCodeAt(0); }).concat(data), crc = -1;
  body.forEach(function (b) { crc ^= b; for (var i = 0; i < 8; i++) crc = crc & 1 ? crc >>> 1 ^ 0xEDB88320 : crc >>> 1; });
  return maQR32_(data.length).concat(body, maQR32_(~crc));
}

function maQRThongBao_(msg) {
  Logger.log(msg);
  try { SpreadsheetApp.getActive().toast(msg, 'Mã QR', 8); } catch (e) { /* chạy ngầm thì không có màn hình */ }
}

/* ---------- Thư viện tạo mã QR (rút gọn, không sửa) ----------
 * QR Code Generator for JavaScript 2.0.4 · Copyright (c) 2009 Kazuhiko Arase · Giấy phép MIT
 * http://www.opensource.org/licenses/mit-license.php · Bản đầy đủ: tools/vendor/qrcode-generator.mjs
 */
var maQRThuVien_=function(typeNumber,errorCorrectionLevel){let _typeNumber=typeNumber;const _errorCorrectionLevel=QRErrorCorrectionLevel[errorCorrectionLevel];let _modules=null,_moduleCount=0,
_dataCache=null;const _dataList=[],_this={},makeImpl=function(test,maskPattern){_moduleCount=_typeNumber*4+17,_modules=(function(moduleCount){const modules=new Array(moduleCount);for(let row=0;row<
moduleCount;row+=1){modules[row]=new Array(moduleCount);for(let col=0;col<moduleCount;col+=1)modules[row][col]=null}return modules})(_moduleCount),setupPositionProbePattern(0,0),setupPositionProbePattern(
_moduleCount-7,0),setupPositionProbePattern(0,_moduleCount-7),setupPositionAdjustPattern(),setupTimingPattern(),setupTypeInfo(test,maskPattern),_typeNumber>=7&&setupTypeNumber(test),
_dataCache==null&&(_dataCache=createData(_typeNumber,_errorCorrectionLevel,_dataList)),mapData(_dataCache,maskPattern)},setupPositionProbePattern=function(row,col){for(let r=-1;r<=
7;r+=1)if(!(row+r<=-1||_moduleCount<=row+r))for(let c=-1;c<=7;c+=1)col+c<=-1||_moduleCount<=col+c||(0<=r&&r<=6&&(c==0||c==6)||0<=c&&c<=6&&(r==0||r==6)||2<=r&&r<=4&&2<=c&&c<=4?_modules[row+
r][col+c]=!0:_modules[row+r][col+c]=!1)},getBestMaskPattern=function(){let minLostPoint=0,pattern=0;for(let i=0;i<8;i+=1){makeImpl(!0,i);const lostPoint=QRUtil.getLostPoint(_this);
(i==0||minLostPoint>lostPoint)&&(minLostPoint=lostPoint,pattern=i)}return pattern},setupTimingPattern=function(){for(let r=8;r<_moduleCount-8;r+=1)_modules[r][6]==null&&(_modules[r][6]=
r%2==0);for(let c=8;c<_moduleCount-8;c+=1)_modules[6][c]==null&&(_modules[6][c]=c%2==0)},setupPositionAdjustPattern=function(){const pos=QRUtil.getPatternPosition(_typeNumber);for(let i=0;i<
pos.length;i+=1)for(let j=0;j<pos.length;j+=1){const row=pos[i],col=pos[j];if(_modules[row][col]==null)for(let r=-2;r<=2;r+=1)for(let c=-2;c<=2;c+=1)r==-2||r==2||c==-2||c==2||r==0&&
c==0?_modules[row+r][col+c]=!0:_modules[row+r][col+c]=!1}},setupTypeNumber=function(test){const bits=QRUtil.getBCHTypeNumber(_typeNumber);for(let i=0;i<18;i+=1){const mod=!test&&(bits>>
i&1)==1;_modules[Math.floor(i/3)][i%3+_moduleCount-8-3]=mod}for(let i=0;i<18;i+=1){const mod=!test&&(bits>>i&1)==1;_modules[i%3+_moduleCount-8-3][Math.floor(i/3)]=mod}},setupTypeInfo=function(test,maskPattern){
const data=_errorCorrectionLevel<<3|maskPattern,bits=QRUtil.getBCHTypeInfo(data);for(let i=0;i<15;i+=1){const mod=!test&&(bits>>i&1)==1;i<6?_modules[i][8]=mod:i<8?_modules[i+1][8]=
mod:_modules[_moduleCount-15+i][8]=mod}for(let i=0;i<15;i+=1){const mod=!test&&(bits>>i&1)==1;i<8?_modules[8][_moduleCount-i-1]=mod:i<9?_modules[8][15-i-1+1]=mod:_modules[8][15-i-1]=
mod}_modules[_moduleCount-8][8]=!test},mapData=function(data,maskPattern){let inc=-1,row=_moduleCount-1,bitIndex=7,byteIndex=0;const maskFunc=QRUtil.getMaskFunction(maskPattern);for(let col=_moduleCount-
1;col>0;col-=2)for(col==6&&(col-=1);;){for(let c=0;c<2;c+=1)if(_modules[row][col-c]==null){let dark=!1;byteIndex<data.length&&(dark=(data[byteIndex]>>>bitIndex&1)==1),maskFunc(row,
col-c)&&(dark=!dark),_modules[row][col-c]=dark,bitIndex-=1,bitIndex==-1&&(byteIndex+=1,bitIndex=7)}if(row+=inc,row<0||_moduleCount<=row){row-=inc,inc=-inc;break}}},createBytes=function(buffer,rsBlocks){
let offset=0,maxDcCount=0,maxEcCount=0;const dcdata=new Array(rsBlocks.length),ecdata=new Array(rsBlocks.length);for(let r=0;r<rsBlocks.length;r+=1){const dcCount=rsBlocks[r].dataCount,
ecCount=rsBlocks[r].totalCount-dcCount;maxDcCount=Math.max(maxDcCount,dcCount),maxEcCount=Math.max(maxEcCount,ecCount),dcdata[r]=new Array(dcCount);for(let i=0;i<dcdata[r].length;i+=
1)dcdata[r][i]=255&buffer.getBuffer()[i+offset];offset+=dcCount;const rsPoly=QRUtil.getErrorCorrectPolynomial(ecCount),modPoly=qrPolynomial(dcdata[r],rsPoly.getLength()-1).mod(rsPoly);
ecdata[r]=new Array(rsPoly.getLength()-1);for(let i=0;i<ecdata[r].length;i+=1){const modIndex=i+modPoly.getLength()-ecdata[r].length;ecdata[r][i]=modIndex>=0?modPoly.getAt(modIndex):
0}}let totalCodeCount=0;for(let i=0;i<rsBlocks.length;i+=1)totalCodeCount+=rsBlocks[i].totalCount;const data=new Array(totalCodeCount);let index=0;for(let i=0;i<maxDcCount;i+=1)for(let r=0;r<
rsBlocks.length;r+=1)i<dcdata[r].length&&(data[index]=dcdata[r][i],index+=1);for(let i=0;i<maxEcCount;i+=1)for(let r=0;r<rsBlocks.length;r+=1)i<ecdata[r].length&&(data[index]=ecdata[r][i],
index+=1);return data},createData=function(typeNumber2,errorCorrectionLevel2,dataList){const rsBlocks=QRRSBlock.getRSBlocks(typeNumber2,errorCorrectionLevel2),buffer=qrBitBuffer();
for(let i=0;i<dataList.length;i+=1){const data=dataList[i];buffer.put(data.getMode(),4),buffer.put(data.getLength(),QRUtil.getLengthInBits(data.getMode(),typeNumber2)),data.write(buffer)}
let totalDataCount=0;for(let i=0;i<rsBlocks.length;i+=1)totalDataCount+=rsBlocks[i].dataCount;if(buffer.getLengthInBits()>totalDataCount*8)throw"code length overflow. ("+buffer.getLengthInBits()+
">"+totalDataCount*8+")";for(buffer.getLengthInBits()+4<=totalDataCount*8&&buffer.put(0,4);buffer.getLengthInBits()%8!=0;)buffer.putBit(!1);for(;!(buffer.getLengthInBits()>=totalDataCount*
8||(buffer.put(236,8),buffer.getLengthInBits()>=totalDataCount*8));)buffer.put(17,8);return createBytes(buffer,rsBlocks)};_this.addData=function(data,mode){mode=mode||"Byte";let newData=null;
switch(mode){case"Numeric":newData=qrNumber(data);break;case"Alphanumeric":newData=qrAlphaNum(data);break;case"Byte":newData=qr8BitByte(data);break;case"Kanji":newData=qrKanji(data);
break;default:throw"mode:"+mode}_dataList.push(newData),_dataCache=null},_this.isDark=function(row,col){if(row<0||_moduleCount<=row||col<0||_moduleCount<=col)throw row+","+col;return _modules[row][col]},
_this.getModuleCount=function(){return _moduleCount},_this.make=function(){if(_typeNumber<1){let typeNumber2=1;for(;typeNumber2<40;typeNumber2++){const rsBlocks=QRRSBlock.getRSBlocks(
typeNumber2,_errorCorrectionLevel),buffer=qrBitBuffer();for(let i=0;i<_dataList.length;i++){const data=_dataList[i];buffer.put(data.getMode(),4),buffer.put(data.getLength(),QRUtil.
getLengthInBits(data.getMode(),typeNumber2)),data.write(buffer)}let totalDataCount=0;for(let i=0;i<rsBlocks.length;i++)totalDataCount+=rsBlocks[i].dataCount;if(buffer.getLengthInBits()<=
totalDataCount*8)break}_typeNumber=typeNumber2}makeImpl(!1,getBestMaskPattern())},_this.createTableTag=function(cellSize,margin){cellSize=cellSize||2,margin=typeof margin>"u"?cellSize*
4:margin;let qrHtml="";qrHtml+='<table style="',qrHtml+=" border-width: 0px; border-style: none;",qrHtml+=" border-collapse: collapse;",qrHtml+=" padding: 0px; margin: "+margin+"px\
;",qrHtml+='">',qrHtml+="<tbody>";for(let r=0;r<_this.getModuleCount();r+=1){qrHtml+="<tr>";for(let c=0;c<_this.getModuleCount();c+=1)qrHtml+='<td style="',qrHtml+=" border-width: \
0px; border-style: none;",qrHtml+=" border-collapse: collapse;",qrHtml+=" padding: 0px; margin: 0px;",qrHtml+=" width: "+cellSize+"px;",qrHtml+=" height: "+cellSize+"px;",qrHtml+="\
 background-color: ",qrHtml+=_this.isDark(r,c)?"#000000":"#ffffff",qrHtml+=";",qrHtml+='"/>';qrHtml+="</tr>"}return qrHtml+="</tbody>",qrHtml+="</table>",qrHtml},_this.createSvgTag=
function(cellSize,margin,alt,title){let opts={};typeof arguments[0]=="object"&&(opts=arguments[0],cellSize=opts.cellSize,margin=opts.margin,alt=opts.alt,title=opts.title),cellSize=
cellSize||2,margin=typeof margin>"u"?cellSize*4:margin,alt=typeof alt=="string"?{text:alt}:alt||{},alt.text=alt.text||null,alt.id=alt.text?alt.id||"qrcode-description":null,title=typeof title==
"string"?{text:title}:title||{},title.text=title.text||null,title.id=title.text?title.id||"qrcode-title":null;const size=_this.getModuleCount()*cellSize+margin*2;let c,mc,r,mr,qrSvg="",
rect;for(rect="l"+cellSize+",0 0,"+cellSize+" -"+cellSize+",0 0,-"+cellSize+"z ",qrSvg+='<svg version="1.1" xmlns="http://www.w3.org/2000/svg"',qrSvg+=opts.scalable?"":' width="'+size+
'px" height="'+size+'px"',qrSvg+=' viewBox="0 0 '+size+" "+size+'" ',qrSvg+=' preserveAspectRatio="xMinYMin meet"',qrSvg+=title.text||alt.text?' role="img" aria-labelledby="'+escapeXml(
[title.id,alt.id].join(" ").trim())+'"':"",qrSvg+=">",qrSvg+=title.text?'<title id="'+escapeXml(title.id)+'">'+escapeXml(title.text)+"</title>":"",qrSvg+=alt.text?'<description id=\
"'+escapeXml(alt.id)+'">'+escapeXml(alt.text)+"</description>":"",qrSvg+='<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>',qrSvg+='<path d="',r=0;r<_this.getModuleCount();r+=
1)for(mr=r*cellSize+margin,c=0;c<_this.getModuleCount();c+=1)_this.isDark(r,c)&&(mc=c*cellSize+margin,qrSvg+="M"+mc+","+mr+rect);return qrSvg+='" stroke="transparent" fill="black"/\
>',qrSvg+="</svg>",qrSvg},_this.createDataURL=function(cellSize,margin){cellSize=cellSize||2,margin=typeof margin>"u"?cellSize*4:margin;const size=_this.getModuleCount()*cellSize+margin*
2,min=margin,max=size-margin;return createDataURL(size,size,function(x,y){if(min<=x&&x<max&&min<=y&&y<max){const c=Math.floor((x-min)/cellSize),r=Math.floor((y-min)/cellSize);return _this.
isDark(r,c)?0:1}else return 1})},_this.createImgTag=function(cellSize,margin,alt){cellSize=cellSize||2,margin=typeof margin>"u"?cellSize*4:margin;const size=_this.getModuleCount()*
cellSize+margin*2;let img="";return img+="<img",img+=' src="',img+=_this.createDataURL(cellSize,margin),img+='"',img+=' width="',img+=size,img+='"',img+=' height="',img+=size,img+=
'"',alt&&(img+=' alt="',img+=escapeXml(alt),img+='"'),img+="/>",img};const escapeXml=function(s){let escaped="";for(let i=0;i<s.length;i+=1){const c=s.charAt(i);switch(c){case"<":escaped+=
"&lt;";break;case">":escaped+="&gt;";break;case"&":escaped+="&amp;";break;case'"':escaped+="&quot;";break;default:escaped+=c;break}}return escaped},_createHalfASCII=function(margin){
margin=typeof margin>"u"?2:margin;const size=_this.getModuleCount()*1+margin*2,min=margin,max=size-margin;let y,x,r1,r2,p;const blocks={"██":"█","█ ":"▀"," █":"▄","  ":"\
 "},blocksLastLineNoMargin={"██":"▀","█ ":"▀"," █":" ","  ":" "};let ascii="";for(y=0;y<size;y+=2){for(r1=Math.floor((y-min)/1),r2=Math.floor((y+1-min)/1),x=0;x<size;x+=
1)p="█",min<=x&&x<max&&min<=y&&y<max&&_this.isDark(r1,Math.floor((x-min)/1))&&(p=" "),min<=x&&x<max&&min<=y+1&&y+1<max&&_this.isDark(r2,Math.floor((x-min)/1))?p+=" ":p+="█",ascii+=
margin<1&&y+1>=max?blocksLastLineNoMargin[p]:blocks[p];ascii+=`
`}return size%2&&margin>0?ascii.substring(0,ascii.length-size-1)+Array(size+1).join("▀"):ascii.substring(0,ascii.length-1)};return _this.createASCII=function(cellSize,margin){if(cellSize=
cellSize||1,cellSize<2)return _createHalfASCII(margin);cellSize-=1,margin=typeof margin>"u"?cellSize*2:margin;const size=_this.getModuleCount()*cellSize+margin*2,min=margin,max=size-
margin;let y,x,r,p;const white=Array(cellSize+1).join("██"),black=Array(cellSize+1).join("  ");let ascii="",line="";for(y=0;y<size;y+=1){for(r=Math.floor((y-min)/cellSize),line=
"",x=0;x<size;x+=1)p=1,min<=x&&x<max&&min<=y&&y<max&&_this.isDark(r,Math.floor((x-min)/cellSize))&&(p=0),line+=p?white:black;for(r=0;r<cellSize;r+=1)ascii+=line+`
`}return ascii.substring(0,ascii.length-1)},_this.renderTo2dContext=function(context,cellSize){cellSize=cellSize||2;const length=_this.getModuleCount();for(let row=0;row<length;row++)
for(let col=0;col<length;col++)context.fillStyle=_this.isDark(row,col)?"black":"white",context.fillRect(col*cellSize,row*cellSize,cellSize,cellSize)},_this};maQRThuVien_.stringToBytes=
function(s){const bytes=[];for(let i=0;i<s.length;i+=1){const c=s.charCodeAt(i);bytes.push(c&255)}return bytes},maQRThuVien_.createStringToBytes=function(unicodeData,numChars){const unicodeMap=(function(){
const bin=base64DecodeInputStream(unicodeData),read=function(){const b=bin.read();if(b==-1)throw"eof";return b};let count=0;const unicodeMap2={};for(;;){const b0=bin.read();if(b0==
-1)break;const b1=read(),b2=read(),b3=read(),k=String.fromCharCode(b0<<8|b1),v=b2<<8|b3;unicodeMap2[k]=v,count+=1}if(count!=numChars)throw count+" != "+numChars;return unicodeMap2})(),
unknownChar=63;return function(s){const bytes=[];for(let i=0;i<s.length;i+=1){const c=s.charCodeAt(i);if(c<128)bytes.push(c);else{const b=unicodeMap[s.charAt(i)];typeof b=="number"?
(b&255)==b?bytes.push(b):(bytes.push(b>>>8),bytes.push(b&255)):bytes.push(unknownChar)}}return bytes}};const QRMode={MODE_NUMBER:1,MODE_ALPHA_NUM:2,MODE_8BIT_BYTE:4,MODE_KANJI:8},QRErrorCorrectionLevel={
L:1,M:0,Q:3,H:2},QRMaskPattern={PATTERN000:0,PATTERN001:1,PATTERN010:2,PATTERN011:3,PATTERN100:4,PATTERN101:5,PATTERN110:6,PATTERN111:7},QRUtil=(function(){const PATTERN_POSITION_TABLE=[
[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,
86],[6,34,62,90],[6,28,50,72,94],[6,26,50,74,98],[6,30,54,78,102],[6,28,54,80,106],[6,32,58,84,110],[6,30,58,86,114],[6,34,62,90,118],[6,26,50,74,98,122],[6,30,54,78,102,126],[6,26,
52,78,104,130],[6,30,56,82,108,134],[6,34,60,86,112,138],[6,30,58,86,114,142],[6,34,62,90,118,146],[6,30,54,78,102,126,150],[6,24,50,76,102,128,154],[6,28,54,80,106,132,158],[6,32,
58,84,110,136,162],[6,26,54,82,110,138,166],[6,30,58,86,114,142,170]],G15=1335,G18=7973,G15_MASK=21522,_this={},getBCHDigit=function(data){let digit=0;for(;data!=0;)digit+=1,data>>>=
1;return digit};return _this.getBCHTypeInfo=function(data){let d=data<<10;for(;getBCHDigit(d)-getBCHDigit(G15)>=0;)d^=G15<<getBCHDigit(d)-getBCHDigit(G15);return(data<<10|d)^G15_MASK},
_this.getBCHTypeNumber=function(data){let d=data<<12;for(;getBCHDigit(d)-getBCHDigit(G18)>=0;)d^=G18<<getBCHDigit(d)-getBCHDigit(G18);return data<<12|d},_this.getPatternPosition=function(typeNumber){
return PATTERN_POSITION_TABLE[typeNumber-1]},_this.getMaskFunction=function(maskPattern){switch(maskPattern){case QRMaskPattern.PATTERN000:return function(i,j){return(i+j)%2==0};case QRMaskPattern.
PATTERN001:return function(i,j){return i%2==0};case QRMaskPattern.PATTERN010:return function(i,j){return j%3==0};case QRMaskPattern.PATTERN011:return function(i,j){return(i+j)%3==0};case QRMaskPattern.
PATTERN100:return function(i,j){return(Math.floor(i/2)+Math.floor(j/3))%2==0};case QRMaskPattern.PATTERN101:return function(i,j){return i*j%2+i*j%3==0};case QRMaskPattern.PATTERN110:
return function(i,j){return(i*j%2+i*j%3)%2==0};case QRMaskPattern.PATTERN111:return function(i,j){return(i*j%3+(i+j)%2)%2==0};default:throw"bad maskPattern:"+maskPattern}},_this.getErrorCorrectPolynomial=
function(errorCorrectLength){let a=qrPolynomial([1],0);for(let i=0;i<errorCorrectLength;i+=1)a=a.multiply(qrPolynomial([1,QRMath.gexp(i)],0));return a},_this.getLengthInBits=function(mode,type){
if(1<=type&&type<10)switch(mode){case QRMode.MODE_NUMBER:return 10;case QRMode.MODE_ALPHA_NUM:return 9;case QRMode.MODE_8BIT_BYTE:return 8;case QRMode.MODE_KANJI:return 8;default:throw"\
mode:"+mode}else if(type<27)switch(mode){case QRMode.MODE_NUMBER:return 12;case QRMode.MODE_ALPHA_NUM:return 11;case QRMode.MODE_8BIT_BYTE:return 16;case QRMode.MODE_KANJI:return 10;default:
throw"mode:"+mode}else if(type<41)switch(mode){case QRMode.MODE_NUMBER:return 14;case QRMode.MODE_ALPHA_NUM:return 13;case QRMode.MODE_8BIT_BYTE:return 16;case QRMode.MODE_KANJI:return 12;default:
throw"mode:"+mode}else throw"type:"+type},_this.getLostPoint=function(qrcode){const moduleCount=qrcode.getModuleCount();let lostPoint=0;for(let row=0;row<moduleCount;row+=1)for(let col=0;col<
moduleCount;col+=1){let sameCount=0;const dark=qrcode.isDark(row,col);for(let r=-1;r<=1;r+=1)if(!(row+r<0||moduleCount<=row+r))for(let c=-1;c<=1;c+=1)col+c<0||moduleCount<=col+c||r==
0&&c==0||dark==qrcode.isDark(row+r,col+c)&&(sameCount+=1);sameCount>5&&(lostPoint+=3+sameCount-5)}for(let row=0;row<moduleCount-1;row+=1)for(let col=0;col<moduleCount-1;col+=1){let count=0;
qrcode.isDark(row,col)&&(count+=1),qrcode.isDark(row+1,col)&&(count+=1),qrcode.isDark(row,col+1)&&(count+=1),qrcode.isDark(row+1,col+1)&&(count+=1),(count==0||count==4)&&(lostPoint+=
3)}for(let row=0;row<moduleCount;row+=1)for(let col=0;col<moduleCount-6;col+=1)qrcode.isDark(row,col)&&!qrcode.isDark(row,col+1)&&qrcode.isDark(row,col+2)&&qrcode.isDark(row,col+3)&&
qrcode.isDark(row,col+4)&&!qrcode.isDark(row,col+5)&&qrcode.isDark(row,col+6)&&(lostPoint+=40);for(let col=0;col<moduleCount;col+=1)for(let row=0;row<moduleCount-6;row+=1)qrcode.isDark(
row,col)&&!qrcode.isDark(row+1,col)&&qrcode.isDark(row+2,col)&&qrcode.isDark(row+3,col)&&qrcode.isDark(row+4,col)&&!qrcode.isDark(row+5,col)&&qrcode.isDark(row+6,col)&&(lostPoint+=
40);let darkCount=0;for(let col=0;col<moduleCount;col+=1)for(let row=0;row<moduleCount;row+=1)qrcode.isDark(row,col)&&(darkCount+=1);const ratio=Math.abs(100*darkCount/moduleCount/
moduleCount-50)/5;return lostPoint+=ratio*10,lostPoint},_this})(),QRMath=(function(){const EXP_TABLE=new Array(256),LOG_TABLE=new Array(256);for(let i=0;i<8;i+=1)EXP_TABLE[i]=1<<i;
for(let i=8;i<256;i+=1)EXP_TABLE[i]=EXP_TABLE[i-4]^EXP_TABLE[i-5]^EXP_TABLE[i-6]^EXP_TABLE[i-8];for(let i=0;i<255;i+=1)LOG_TABLE[EXP_TABLE[i]]=i;const _this={};return _this.glog=function(n){
if(n<1)throw"glog("+n+")";return LOG_TABLE[n]},_this.gexp=function(n){for(;n<0;)n+=255;for(;n>=256;)n-=255;return EXP_TABLE[n]},_this})(),qrPolynomial=function(num,shift){if(typeof num.
length>"u")throw num.length+"/"+shift;const _num=(function(){let offset=0;for(;offset<num.length&&num[offset]==0;)offset+=1;const _num2=new Array(num.length-offset+shift);for(let i=0;i<
num.length-offset;i+=1)_num2[i]=num[i+offset];return _num2})(),_this={};return _this.getAt=function(index){return _num[index]},_this.getLength=function(){return _num.length},_this.
multiply=function(e){const num2=new Array(_this.getLength()+e.getLength()-1);for(let i=0;i<_this.getLength();i+=1)for(let j=0;j<e.getLength();j+=1)num2[i+j]^=QRMath.gexp(QRMath.glog(
_this.getAt(i))+QRMath.glog(e.getAt(j)));return qrPolynomial(num2,0)},_this.mod=function(e){if(_this.getLength()-e.getLength()<0)return _this;const ratio=QRMath.glog(_this.getAt(0))-
QRMath.glog(e.getAt(0)),num2=new Array(_this.getLength());for(let i=0;i<_this.getLength();i+=1)num2[i]=_this.getAt(i);for(let i=0;i<e.getLength();i+=1)num2[i]^=QRMath.gexp(QRMath.glog(
e.getAt(i))+ratio);return qrPolynomial(num2,0).mod(e)},_this},QRRSBlock=(function(){const RS_BLOCK_TABLE=[[1,26,19],[1,26,16],[1,26,13],[1,26,9],[1,44,34],[1,44,28],[1,44,22],[1,44,
16],[1,70,55],[1,70,44],[2,35,17],[2,35,13],[1,100,80],[2,50,32],[2,50,24],[4,25,9],[1,134,108],[2,67,43],[2,33,15,2,34,16],[2,33,11,2,34,12],[2,86,68],[4,43,27],[4,43,19],[4,43,15],
[2,98,78],[4,49,31],[2,32,14,4,33,15],[4,39,13,1,40,14],[2,121,97],[2,60,38,2,61,39],[4,40,18,2,41,19],[4,40,14,2,41,15],[2,146,116],[3,58,36,2,59,37],[4,36,16,4,37,17],[4,36,12,4,
37,13],[2,86,68,2,87,69],[4,69,43,1,70,44],[6,43,19,2,44,20],[6,43,15,2,44,16],[4,101,81],[1,80,50,4,81,51],[4,50,22,4,51,23],[3,36,12,8,37,13],[2,116,92,2,117,93],[6,58,36,2,59,37],
[4,46,20,6,47,21],[7,42,14,4,43,15],[4,133,107],[8,59,37,1,60,38],[8,44,20,4,45,21],[12,33,11,4,34,12],[3,145,115,1,146,116],[4,64,40,5,65,41],[11,36,16,5,37,17],[11,36,12,5,37,13],
[5,109,87,1,110,88],[5,65,41,5,66,42],[5,54,24,7,55,25],[11,36,12,7,37,13],[5,122,98,1,123,99],[7,73,45,3,74,46],[15,43,19,2,44,20],[3,45,15,13,46,16],[1,135,107,5,136,108],[10,74,
46,1,75,47],[1,50,22,15,51,23],[2,42,14,17,43,15],[5,150,120,1,151,121],[9,69,43,4,70,44],[17,50,22,1,51,23],[2,42,14,19,43,15],[3,141,113,4,142,114],[3,70,44,11,71,45],[17,47,21,4,
48,22],[9,39,13,16,40,14],[3,135,107,5,136,108],[3,67,41,13,68,42],[15,54,24,5,55,25],[15,43,15,10,44,16],[4,144,116,4,145,117],[17,68,42],[17,50,22,6,51,23],[19,46,16,6,47,17],[2,
139,111,7,140,112],[17,74,46],[7,54,24,16,55,25],[34,37,13],[4,151,121,5,152,122],[4,75,47,14,76,48],[11,54,24,14,55,25],[16,45,15,14,46,16],[6,147,117,4,148,118],[6,73,45,14,74,46],
[11,54,24,16,55,25],[30,46,16,2,47,17],[8,132,106,4,133,107],[8,75,47,13,76,48],[7,54,24,22,55,25],[22,45,15,13,46,16],[10,142,114,2,143,115],[19,74,46,4,75,47],[28,50,22,6,51,23],
[33,46,16,4,47,17],[8,152,122,4,153,123],[22,73,45,3,74,46],[8,53,23,26,54,24],[12,45,15,28,46,16],[3,147,117,10,148,118],[3,73,45,23,74,46],[4,54,24,31,55,25],[11,45,15,31,46,16],
[7,146,116,7,147,117],[21,73,45,7,74,46],[1,53,23,37,54,24],[19,45,15,26,46,16],[5,145,115,10,146,116],[19,75,47,10,76,48],[15,54,24,25,55,25],[23,45,15,25,46,16],[13,145,115,3,146,
116],[2,74,46,29,75,47],[42,54,24,1,55,25],[23,45,15,28,46,16],[17,145,115],[10,74,46,23,75,47],[10,54,24,35,55,25],[19,45,15,35,46,16],[17,145,115,1,146,116],[14,74,46,21,75,47],[
29,54,24,19,55,25],[11,45,15,46,46,16],[13,145,115,6,146,116],[14,74,46,23,75,47],[44,54,24,7,55,25],[59,46,16,1,47,17],[12,151,121,7,152,122],[12,75,47,26,76,48],[39,54,24,14,55,25],
[22,45,15,41,46,16],[6,151,121,14,152,122],[6,75,47,34,76,48],[46,54,24,10,55,25],[2,45,15,64,46,16],[17,152,122,4,153,123],[29,74,46,14,75,47],[49,54,24,10,55,25],[24,45,15,46,46,
16],[4,152,122,18,153,123],[13,74,46,32,75,47],[48,54,24,14,55,25],[42,45,15,32,46,16],[20,147,117,4,148,118],[40,75,47,7,76,48],[43,54,24,22,55,25],[10,45,15,67,46,16],[19,148,118,
6,149,119],[18,75,47,31,76,48],[34,54,24,34,55,25],[20,45,15,61,46,16]],qrRSBlock=function(totalCount,dataCount){const _this2={};return _this2.totalCount=totalCount,_this2.dataCount=
dataCount,_this2},_this={},getRsBlockTable=function(typeNumber,errorCorrectionLevel){switch(errorCorrectionLevel){case QRErrorCorrectionLevel.L:return RS_BLOCK_TABLE[(typeNumber-1)*
4+0];case QRErrorCorrectionLevel.M:return RS_BLOCK_TABLE[(typeNumber-1)*4+1];case QRErrorCorrectionLevel.Q:return RS_BLOCK_TABLE[(typeNumber-1)*4+2];case QRErrorCorrectionLevel.H:return RS_BLOCK_TABLE[(typeNumber-
1)*4+3];default:return}};return _this.getRSBlocks=function(typeNumber,errorCorrectionLevel){const rsBlock=getRsBlockTable(typeNumber,errorCorrectionLevel);if(typeof rsBlock>"u")throw"\
bad rs block @ typeNumber:"+typeNumber+"/errorCorrectionLevel:"+errorCorrectionLevel;const length=rsBlock.length/3,list=[];for(let i=0;i<length;i+=1){const count=rsBlock[i*3+0],totalCount=rsBlock[i*
3+1],dataCount=rsBlock[i*3+2];for(let j=0;j<count;j+=1)list.push(qrRSBlock(totalCount,dataCount))}return list},_this})(),qrBitBuffer=function(){const _buffer=[];let _length=0;const _this={};
return _this.getBuffer=function(){return _buffer},_this.getAt=function(index){const bufIndex=Math.floor(index/8);return(_buffer[bufIndex]>>>7-index%8&1)==1},_this.put=function(num,length){
for(let i=0;i<length;i+=1)_this.putBit((num>>>length-i-1&1)==1)},_this.getLengthInBits=function(){return _length},_this.putBit=function(bit){const bufIndex=Math.floor(_length/8);_buffer.
length<=bufIndex&&_buffer.push(0),bit&&(_buffer[bufIndex]|=128>>>_length%8),_length+=1},_this},qrNumber=function(data){const _mode=QRMode.MODE_NUMBER,_data=data,_this={};_this.getMode=
function(){return _mode},_this.getLength=function(buffer){return _data.length},_this.write=function(buffer){const data2=_data;let i=0;for(;i+2<data2.length;)buffer.put(strToNum(data2.
substring(i,i+3)),10),i+=3;i<data2.length&&(data2.length-i==1?buffer.put(strToNum(data2.substring(i,i+1)),4):data2.length-i==2&&buffer.put(strToNum(data2.substring(i,i+2)),7))};const strToNum=function(s){
let num=0;for(let i=0;i<s.length;i+=1)num=num*10+chatToNum(s.charAt(i));return num},chatToNum=function(c){if("0"<=c&&c<="9")return c.charCodeAt(0)-48;throw"illegal char :"+c};return _this},
qrAlphaNum=function(data){const _mode=QRMode.MODE_ALPHA_NUM,_data=data,_this={};_this.getMode=function(){return _mode},_this.getLength=function(buffer){return _data.length},_this.write=
function(buffer){const s=_data;let i=0;for(;i+1<s.length;)buffer.put(getCode(s.charAt(i))*45+getCode(s.charAt(i+1)),11),i+=2;i<s.length&&buffer.put(getCode(s.charAt(i)),6)};const getCode=function(c){
if("0"<=c&&c<="9")return c.charCodeAt(0)-48;if("A"<=c&&c<="Z")return c.charCodeAt(0)-65+10;switch(c){case" ":return 36;case"$":return 37;case"%":return 38;case"*":return 39;case"+":
return 40;case"-":return 41;case".":return 42;case"/":return 43;case":":return 44;default:throw"illegal char :"+c}};return _this},qr8BitByte=function(data){const _mode=QRMode.MODE_8BIT_BYTE,
_data=data,_bytes=maQRThuVien_.stringToBytes(data),_this={};return _this.getMode=function(){return _mode},_this.getLength=function(buffer){return _bytes.length},_this.write=function(buffer){
for(let i=0;i<_bytes.length;i+=1)buffer.put(_bytes[i],8)},_this},qrKanji=function(data){const _mode=QRMode.MODE_KANJI,_data=data,stringToBytes=maQRThuVien_.stringToBytes;(function(c,code){
const test=stringToBytes(c);if(test.length!=2||(test[0]<<8|test[1])!=code)throw"sjis not supported."})("友",38726);const _bytes=stringToBytes(data),_this={};return _this.getMode=function(){
return _mode},_this.getLength=function(buffer){return~~(_bytes.length/2)},_this.write=function(buffer){const data2=_bytes;let i=0;for(;i+1<data2.length;){let c=(255&data2[i])<<8|255&
data2[i+1];if(33088<=c&&c<=40956)c-=33088;else if(57408<=c&&c<=60351)c-=49472;else throw"illegal char at "+(i+1)+"/"+c;c=(c>>>8&255)*192+(c&255),buffer.put(c,13),i+=2}if(i<data2.length)
throw"illegal char at "+(i+1)},_this},byteArrayOutputStream=function(){const _bytes=[],_this={};return _this.writeByte=function(b){_bytes.push(b&255)},_this.writeShort=function(i){
_this.writeByte(i),_this.writeByte(i>>>8)},_this.writeBytes=function(b,off,len){off=off||0,len=len||b.length;for(let i=0;i<len;i+=1)_this.writeByte(b[i+off])},_this.writeString=function(s){
for(let i=0;i<s.length;i+=1)_this.writeByte(s.charCodeAt(i))},_this.toByteArray=function(){return _bytes},_this.toString=function(){let s="";s+="[";for(let i=0;i<_bytes.length;i+=1)
i>0&&(s+=","),s+=_bytes[i];return s+="]",s},_this},base64EncodeOutputStream=function(){let _buffer=0,_buflen=0,_length=0,_base64="";const _this={},writeEncoded=function(b){_base64+=
String.fromCharCode(encode(b&63))},encode=function(n){if(n<0)throw"n:"+n;if(n<26)return 65+n;if(n<52)return 97+(n-26);if(n<62)return 48+(n-52);if(n==62)return 43;if(n==63)return 47;
throw"n:"+n};return _this.writeByte=function(n){for(_buffer=_buffer<<8|n&255,_buflen+=8,_length+=1;_buflen>=6;)writeEncoded(_buffer>>>_buflen-6),_buflen-=6},_this.flush=function(){
if(_buflen>0&&(writeEncoded(_buffer<<6-_buflen),_buffer=0,_buflen=0),_length%3!=0){const padlen=3-_length%3;for(let i=0;i<padlen;i+=1)_base64+="="}},_this.toString=function(){return _base64},
_this},base64DecodeInputStream=function(str){const _str=str;let _pos=0,_buffer=0,_buflen=0;const _this={};_this.read=function(){for(;_buflen<8;){if(_pos>=_str.length){if(_buflen==0)
return-1;throw"unexpected end of file./"+_buflen}const c=_str.charAt(_pos);if(_pos+=1,c=="=")return _buflen=0,-1;if(c.match(/^\s$/))continue;_buffer=_buffer<<6|decode(c.charCodeAt(
0)),_buflen+=6}const n=_buffer>>>_buflen-8&255;return _buflen-=8,n};const decode=function(c){if(65<=c&&c<=90)return c-65;if(97<=c&&c<=122)return c-97+26;if(48<=c&&c<=57)return c-48+
52;if(c==43)return 62;if(c==47)return 63;throw"c:"+c};return _this},gifImage=function(width,height){const _width=width,_height=height,_data=new Array(width*height),_this={};_this.setPixel=
function(x,y,pixel){_data[y*_width+x]=pixel},_this.write=function(out){out.writeString("GIF87a"),out.writeShort(_width),out.writeShort(_height),out.writeByte(128),out.writeByte(0),
out.writeByte(0),out.writeByte(0),out.writeByte(0),out.writeByte(0),out.writeByte(255),out.writeByte(255),out.writeByte(255),out.writeString(","),out.writeShort(0),out.writeShort(0),
out.writeShort(_width),out.writeShort(_height),out.writeByte(0);const lzwMinCodeSize=2,raster=getLZWRaster(lzwMinCodeSize);out.writeByte(lzwMinCodeSize);let offset=0;for(;raster.length-
offset>255;)out.writeByte(255),out.writeBytes(raster,offset,255),offset+=255;out.writeByte(raster.length-offset),out.writeBytes(raster,offset,raster.length-offset),out.writeByte(0),
out.writeString(";")};const bitOutputStream=function(out){const _out=out;let _bitLength=0,_bitBuffer=0;const _this2={};return _this2.write=function(data,length){if(data>>>length)throw"\
length over";for(;_bitLength+length>=8;)_out.writeByte(255&(data<<_bitLength|_bitBuffer)),length-=8-_bitLength,data>>>=8-_bitLength,_bitBuffer=0,_bitLength=0;_bitBuffer=data<<_bitLength|
_bitBuffer,_bitLength=_bitLength+length},_this2.flush=function(){_bitLength>0&&_out.writeByte(_bitBuffer)},_this2},getLZWRaster=function(lzwMinCodeSize){const clearCode=1<<lzwMinCodeSize,
endCode=(1<<lzwMinCodeSize)+1;let bitLength=lzwMinCodeSize+1;const table=lzwTable();for(let i=0;i<clearCode;i+=1)table.add(String.fromCharCode(i));table.add(String.fromCharCode(clearCode)),
table.add(String.fromCharCode(endCode));const byteOut=byteArrayOutputStream(),bitOut=bitOutputStream(byteOut);bitOut.write(clearCode,bitLength);let dataIndex=0,s=String.fromCharCode(
_data[dataIndex]);for(dataIndex+=1;dataIndex<_data.length;){const c=String.fromCharCode(_data[dataIndex]);dataIndex+=1,table.contains(s+c)?s=s+c:(bitOut.write(table.indexOf(s),bitLength),
table.size()<4095&&(table.size()==1<<bitLength&&(bitLength+=1),table.add(s+c)),s=c)}return bitOut.write(table.indexOf(s),bitLength),bitOut.write(endCode,bitLength),bitOut.flush(),byteOut.
toByteArray()},lzwTable=function(){const _map={};let _size=0;const _this2={};return _this2.add=function(key){if(_this2.contains(key))throw"dup key:"+key;_map[key]=_size,_size+=1},_this2.
size=function(){return _size},_this2.indexOf=function(key){return _map[key]},_this2.contains=function(key){return typeof _map[key]<"u"},_this2};return _this},createDataURL=function(width,height,getPixel){
const gif=gifImage(width,height);for(let y=0;y<height;y+=1)for(let x=0;x<width;x+=1)gif.setPixel(x,y,getPixel(x,y));const b=byteArrayOutputStream();gif.write(b);const base64=base64EncodeOutputStream(),
bytes=b.toByteArray();for(let i=0;i<bytes.length;i+=1)base64.writeByte(bytes[i]);return base64.flush(),"data:image/gif;base64,"+base64};
