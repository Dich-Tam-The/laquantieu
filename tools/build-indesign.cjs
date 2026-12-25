// Tạo tệp InDesign (IDML) cho sổ tay, theo mẫu G "Tối giản" đã chọn. InDesign CS5.5 trở lên mở trực tiếp và sửa được.
// Cần ba thư viện, không lưu trong kho mã:   npm i --no-save qrcode opentype.js jszip
// Chạy:   node tools/build-indesign.cjs
//
// Kết quả trong so-tay/indesign/:
//   so-tay-ruot.idml      96 trang A6, trang đối nhau, tràn lề 3 mm
//   so-tay-bia.idml       bìa sau + gáy + bìa trước, chỉ có lớp ép nhũ (lớp vải là mô phỏng, không in)
//   Document fonts/       phông EB Garamond (giấy phép OFL)
//
// Khung tệp trong tools/indesign-khung/ lấy từ một tệp IDML do InDesign xuất ra (bộ mẫu của SimpleIDML).

const fs = require('fs'), path = require('path');
const QR = require('qrcode'), opentype = require('opentype.js'), JSZip = require('jszip');
const { items, intro } = require('./so-tay-du-lieu.cjs');

const KHUNG = path.join(__dirname, 'indesign-khung');
const OUT = process.env.OUT || path.join(__dirname, '..', 'so-tay', 'indesign');
const SITE = 'https://dich-tam-the.github.io/laquantieu/';
const XEM = process.env.XEM === '1';    // bản để kiểm bằng Scribus: số trang đặt thẳng trên trang, vì Scribus bỏ sót chữ ở trang chủ bên phải và khoảng cách dòng của kiểu đoạn
const GAY = 10;                       // mm, bề dày gáy: sửa theo giấy thật của nhà in
const mm = 72 / 25.4, W = 105 * mm, H = 148 * mm;
const px = v => v / 5 * mm;           // mẫu trên khung thiết kế vẽ 5 px = 1 mm
const NO = d => d.n === 0 ? '0' : String(d.n).padStart(3, '0');
const esc = s => String(s).normalize('NFC').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tpl = f => fs.readFileSync(path.join(KHUNG, f), 'utf8');
const f = v => +v.toFixed(4);

/* ---------- Đo chữ ---------- */
const load = n => { const b = fs.readFileSync(path.join(KHUNG, 'fonts', n)); return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const FONT = { Regular: load('EBGaramond-Regular.ttf'), Italic: load('EBGaramond-Italic.ttf') };
const wide = (s, size, st = 'Regular') => { const o = FONT[st]; let w = 0; for (const c of s.normalize('NFC')) { const g = o.charToGlyph(c); if (!g.index && c.trim()) throw new Error('Phông thiếu chữ ' + c); w += g.advanceWidth; } return w / o.unitsPerEm * size; };
const lines = (s, size, w, st) => { let n = 1, cur = ''; for (const t of s.split(' ')) { const k = cur ? cur + ' ' + t : t; if (wide(k, size, st) > w && cur) { n++; cur = t; } else cur = k; } return n; };

/* ---------- Kiểu chữ ---------- */
const INK = 'Color/Black', GOLD = 'Color/Vàng trầm', FOIL = 'Color/Nhũ vàng';
const STY = {   // cỡ, dòng, kiểu, căn, màu, cách trước
  'Tên sách': [25, 30, 'Regular', 'CenterAlign', INK],
  'Dòng phụ': [11, 16, 'Italic', 'CenterAlign', INK],
  'Tiêu đề': [18.7, 23, 'Regular', 'LeftAlign', INK, 0, 7],
  'Tiêu đề giữa': [18.7, 23, 'Regular', 'CenterAlign', INK],
  'Nội dung': [10.4, 16, 'Regular', 'LeftAlign', INK, 7],
  'Lời giới thiệu': [10.4, 15, 'Regular', 'LeftAlign', INK, 8],
  'Thể tánh': [10.8, 14, 'Italic', 'CenterAlign', INK, 2],
  'Bài kệ': [11.9, 22, 'Regular', 'LeftAlign', INK, 11],
  'Bài kệ vừa': [10.6, 16, 'Regular', 'LeftAlign', INK, 9],
  'Bài kệ dài': [9.7, 12, 'Regular', 'LeftAlign', INK, 8],
  'Số hiệu': [8.2, 10, 'Regular', 'CenterAlign', GOLD],
  'Số trang': [8, 10, 'Regular', 'CenterAlign', INK],
  'Mục lục': [11.4, 19, 'Regular', 'LeftAlign', INK],
  'Danh sách tên': [13.6, 16, 'Regular', 'LeftAlign', INK],
  'Danh sách thể tánh': [9.6, 12, 'Italic', 'LeftAlign', INK, 1.5],
  'Danh sách ghi chú': [8.6, 11, 'Regular', 'LeftAlign', INK, 3],
  'Tra tên': [8.8, 14, 'Regular', 'LeftAlign', INK],
  'Nhũ tên sách': [15.3, 20, 'Regular', 'CenterAlign', FOIL],
  'Nhũ gáy': [9.5, 12, 'Regular', 'CenterAlign', FOIL],
};
const COLW = (W - 2 * px(68) - 16) / 2;
const TABS = { 'Mục lục': [['LeftAlign', 30], ['RightAlign', f(W - 2 * px(68) - 2)]], 'Tra tên': [['RightAlign', f(COLW - 2)]] };
const styleXML = Object.entries(STY).map(([n, [size, lead, st, just, col, sb = 0, sa = 0]]) => `
		<ParagraphStyle Self="ParagraphStyle/${n}" Name="${n}" Imported="false" NextStyle="ParagraphStyle/${n}" KeyboardShortcut="0 0" FillColor="${col}" FontStyle="${st}" PointSize="${size}" Justification="${just}" SpaceBefore="${sb}" SpaceAfter="${sa}" Hyphenation="false" OTFFigureStyle="ProportionalLining" AppliedLanguage="$ID/[No Language]"${/Nhũ|Tên sách/.test(n) ? ' Tracking="10"' : ''}>
			<Properties>
				<BasedOn type="string">$ID/[No paragraph style]</BasedOn>
				<PreviewColor type="enumeration">Nothing</PreviewColor>
				<Leading type="unit">${lead}</Leading>
				<AppliedFont type="string">EB Garamond</AppliedFont>${TABS[n] ? `
				<TabList type="list">${TABS[n].map(([a, p]) => `
					<ListItem type="record">
						<Alignment type="enumeration">${a}</Alignment>
						<AlignmentCharacter type="string">.</AlignmentCharacter>
						<Leader type="string"></Leader>
						<Position type="unit">${p}</Position>
					</ListItem>`).join('')}
				</TabList>` : ''}
			</Properties>
		</ParagraphStyle>`).join('');

/* ---------- Một tài liệu ---------- */
const NS = 'xmlns:idPkg="http://ns.adobe.com/AdobeInDesign/idml/1.0/packaging" DOMVersion="7.5"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
class Doc {
  constructor(layers) { this.k = 0; this.stories = []; this.layers = layers.map(([name, print, color]) => ({ id: this.id(), name, print, color })); }
  id() { return 'u' + (0x1000 + this.k++).toString(16); }
  lay(n) { return this.layers.find(l => l.name === n).id; }
  // para: [kiểu, nội dung]; nội dung là chuỗi hoặc [[chữ, kiểu ký tự]]. "\u2028" là xuống dòng trong cùng đoạn.
  story(paras) {
    const id = this.id(), last = paras.length - 1;
    const body = paras.map(([s, t], i) => `
		<ParagraphStyleRange AppliedParagraphStyle="ParagraphStyle/${s}">${(Array.isArray(t) ? t : [[t]]).map(([x, c], j, a) => `
			<CharacterStyleRange AppliedCharacterStyle="CharacterStyle/${c || '$ID/[No character style]'}">${XEM ? `<Leading type="unit">${STY[s][1]}</Leading>` : ''}
				<Content>${x === '#' ? '<?ACE 18?>' : esc(x)}</Content>${j === a.length - 1 && i < last ? '<Br/>' : ''}
			</CharacterStyleRange>`).join('')}
		</ParagraphStyleRange>`).join('');
    this.stories.push([id, `${HEAD}<idPkg:Story ${NS}>
	<Story Self="${id}" AppliedTOCStyle="n" TrackChanges="false" StoryTitle="$ID/" AppliedNamedGrid="n">
		<StoryPreference OpticalMarginAlignment="false" OpticalMarginSize="12" FrameType="TextFrameType" StoryOrientation="Horizontal" StoryDirection="LeftToRightDirection"/>
		<InCopyExportOption IncludeGraphicProxies="true" IncludeAllResources="false"/>${body}
	</Story>
</idPkg:Story>`]);
    return id;
  }
}
const pt = (x, y, l, r) => { const a = `${f(x)} ${f(y)}`; return `<PathPointType Anchor="${a}" LeftDirection="${l || a}" RightDirection="${r || a}"/>`; };
const geo = paths => `<Properties><PathGeometry>${paths.map(p => `<GeometryPathType PathOpen="false"><PathPointArray>${p.join('')}</PathPointArray></GeometryPathType>`).join('')}</PathGeometry></Properties>`;
const rect = (x, y, w, h) => [pt(x, y), pt(x, y + h), pt(x + w, y + h), pt(x + w, y)];
const WRAP = '<TextWrapPreference Inverse="false" ApplyToMasterPageOnly="false" TextWrapSide="BothSides" TextWrapMode="None"><Properties><TextWrapOffset Top="0" Left="0" Bottom="0" Right="0"/></Properties></TextWrapPreference>';
const item = (d, layer, name, m = '1 0 0 1 0 0') => `Self="${d.id()}" ItemLayer="${d.lay(layer)}" Locked="false" LocalDisplaySetting="Default" AppliedObjectStyle="ObjectStyle/$ID/[None]" Visible="true" Name="${esc(name || '$ID/')}" ItemTransform="${m}"`;
const shape = (d, tag, layer, paths, fill, name) => `<${tag} ${item(d, layer, name)} ContentType="Unassigned" StoryTitle="$ID/" FillColor="${fill}" StrokeColor="Swatch/None" StrokeWeight="0">${geo(paths)}${WRAP}</${tag}>`;
// Khung chữ. o: { va: căn dọc, cols, gut, self, prev, next, story, m }
function text(d, x, y, w, h, paras, o = {}) {
  if (paras) {   // tính chiều cao cần có, báo lỗi nếu chữ không vừa khung
    let need = 0;
    paras.forEach(([s, t], i) => {
      const [size, lead, st, , , sb = 0, sa = 0] = STY[s], str = Array.isArray(t) ? t.map(k => k[0]).join('') : t, rows = str.includes('\t') ? str.split('\n') : str.split('\u2028');
      const n = rows.reduce((a, l) => a + (l.includes('\t') ? 1 : lines(l, size, w, st)), 0);
      need += n * lead + (i ? sb : size * 1.05 - lead) + (i < paras.length - 1 ? sa : size * .3);
    });
    if (need > h) throw new Error(`Chữ tràn khung (${need.toFixed(1)} > ${h.toFixed(1)}): ${JSON.stringify(paras).slice(0, 80)}`);
  }
  const st = o.story || d.story(paras), cols = o.cols || 1, gut = o.gut || 0;
  let a = item(d, o.layer || 'Chữ', o.name, o.m); if (o.self) a = a.replace(/Self="[^"]*"/, `Self="${o.self}"`);
  return `<TextFrame ${a} ParentStory="${st}" PreviousTextFrame="${o.prev || 'n'}" NextTextFrame="${o.next || 'n'}" ContentType="TextType">${geo([rect(x, y, w, h)])}<TextFramePreference TextColumnCount="${cols}" TextColumnGutter="${gut}" TextColumnFixedWidth="${f((w - gut * (cols - 1)) / cols)}" VerticalJustification="${o.va || 'TopAlign'}"><Properties><InsetSpacing type="list"><ListItem type="unit">0</ListItem><ListItem type="unit">0</ListItem><ListItem type="unit">0</ListItem><ListItem type="unit">0</ListItem></InsetSpacing></Properties></TextFramePreference>${WRAP}</TextFrame>`;
}
// Dấu "thân tiêu": một chấm, một nét
function net(d, cx, y, h, fill, k = 1) {
  const r = px(2.2) * k, w = px(1.2) * k, cy = y + r, q = r * .5523;
  const c = [pt(cx, cy - r, `${f(cx + q)} ${f(cy - r)}`, `${f(cx - q)} ${f(cy - r)}`), pt(cx - r, cy, `${f(cx - r)} ${f(cy - q)}`, `${f(cx - r)} ${f(cy + q)}`), pt(cx, cy + r, `${f(cx - q)} ${f(cy + r)}`, `${f(cx + q)} ${f(cy + r)}`), pt(cx + r, cy, `${f(cx + r)} ${f(cy + q)}`, `${f(cx + r)} ${f(cy - q)}`)];
  const L = 'Nét vàng';
  return shape(d, 'Oval', L, [c], fill, 'Chấm') + shape(d, 'Rectangle', L, [rect(cx - w / 2, y + px(10) * k, w, h)], fill, 'Nét');
}
// Mã QR là một hình véc tơ duy nhất: chỉ vẽ đường viền các mảng đen, lỗ trắng chạy ngược chiều.
function qr(d, url, x, y, s, name) {
  const m = QR.create(url, { errorCorrectionLevel: 'L' }).modules, N = m.size, u = s / N, on = (a, b) => a >= 0 && b >= 0 && a < N && b < N && !!m.get(b, a);
  const E = new Map(), put = (a, b, c, e) => { const k = a + ',' + b; if (!E.has(k)) E.set(k, []); E.get(k).push([c, e]); };
  for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) if (on(a, b)) {
    if (!on(a, b - 1)) put(a, b, a + 1, b); if (!on(a + 1, b)) put(a + 1, b, a + 1, b + 1);
    if (!on(a, b + 1)) put(a + 1, b + 1, a, b + 1); if (!on(a - 1, b)) put(a, b + 1, a, b);
  }
  const paths = [];
  for (const [k0] of E) while (E.get(k0).length) {
    const st = k0.split(',').map(Number); let cur = st, dir = null; const pts = [];
    do {
      const o = E.get(cur.join(',')); let i = 0;
      if (o.length > 1 && dir) i = o.findIndex(([c, e]) => { const v = [c - cur[0], e - cur[1]]; return dir[0] * v[1] - dir[1] * v[0] > 0; });   // hai ô chạm góc: rẽ phải để tách hình
      const n = o.splice(i < 0 ? 0 : i, 1)[0], v = [n[0] - cur[0], n[1] - cur[1]];
      if (!dir || v[0] !== dir[0] || v[1] !== dir[1]) pts.push(cur);
      dir = v; cur = n;
    } while (cur[0] !== st[0] || cur[1] !== st[1]);
    paths.push(pts.map(([a, b]) => pt(x + a * u, y + b * u)));
  }
  return shape(d, 'Polygon', 'Mã QR', paths, INK, name);
}

const pageXML = (d, x, n, master, w = W, h = H) => { const id = d.id(); return [id, `<Page Self="${id}" GeometricBounds="0 0 ${f(h)} ${f(w)}" ItemTransform="1 0 0 1 ${f(x)} ${f(-h / 2)}" Name="${n}" AppliedTrapPreset="TrapPreset/$ID/kDefaultTrapStyleName" OverrideList="" AppliedMaster="${master}" MasterPageTransform="1 0 0 1 0 0" TabOrder="" GridStartingPoint="TopOutside" UseMasterGrid="true"><Properties><PageColor type="enumeration">UseMasterColor</PageColor></Properties><MarginPreference ColumnCount="1" ColumnGutter="12" Top="${f(px(68))}" Bottom="${f(px(68))}" Left="${f(px(68))}" Right="${f(px(68))}" ColumnDirection="Horizontal" ColumnsPositions="0 ${f(w - 2 * px(68))}"/></Page>`]; };

// Tự kiểm: mọi tệp con có mặt, mã không trùng, mọi tham chiếu đều có đích.
async function kiem(z, file) {
  const map = await z.file('designmap.xml').async('string'), src = [...map.matchAll(/src="([^"]+)"/g)].map(m => m[1]), all = [map];
  for (const s of src) { if (!z.file(s)) throw new Error(`${file}: thiếu ${s}`); all.push(await z.file(s).async('string')); }
  const co = Object.keys(z.files).filter(n => /\.xml$/.test(n) && !/^META|designmap/.test(n)); if (co.length !== src.length) throw new Error(`${file}: có tệp con không được kê`);
  const text = all.join('\n'), self = new Set();
  for (const [, a] of text.matchAll(/ Self="([^"]*)"/g)) { if (self.has(a)) throw new Error(`${file}: trùng mã ${a}`); self.add(a); }
  for (const [, k, v] of text.matchAll(/ (ParentStory|NextTextFrame|PreviousTextFrame|ItemLayer|AppliedMaster|AppliedParagraphStyle|AppliedCharacterStyle|FillColor|StrokeColor|PageStart|ActiveLayer|AppliedObjectStyle)="([^"]*)"/g))
    if (v !== 'n' && !self.has(v)) throw new Error(`${file}: ${k} trỏ tới ${v} không có`);
}
async function write(d, file, { masters, spreads, pages, w, h, facing, firstPage }) {
  const z = new JSZip();
  z.file('mimetype', 'application/vnd.adobe.indesign-idml-package', { compression: 'STORE' });
  z.file('META-INF/container.xml', HEAD + '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="designmap.xml" media-type="text/xml"></rootfile></rootfiles></container>');
  const font = s => s.replace(/Minion Pro/g, 'EB Garamond');
  const spot = (n, v) => `	<Color Self="Color/${n}" Model="Spot" Space="CMYK" ColorValue="${v}" ColorOverride="Normal" AlternateSpace="NoAlternateColor" AlternateColorValue="" Name="${n}" ColorEditable="true" ColorRemovable="true" Visible="true" SwatchCreatorID="7937"/>\n`;
  z.file('Resources/Graphic.xml', tpl('Graphic.xml')
    .replace(/(Self="Color\/Paper"[^>]*ColorValue=")[^"]*/, '$13 4 10 0')      // màu giấy ngà: chỉ để xem trên màn hình, không in ra mực
    .replace('	<Swatch Self="Swatch/None"', spot('Vàng trầm', '25 42 80 15') + spot('Nhũ vàng', '15 28 62 8') + `	<Color Self="Color/Vải rêu" Model="Process" Space="CMYK" ColorValue="72 58 68 62" ColorOverride="Normal" AlternateSpace="NoAlternateColor" AlternateColorValue="" Name="Vải rêu" ColorEditable="true" ColorRemovable="true" Visible="true" SwatchCreatorID="7937"/>\n	<Swatch Self="Swatch/None"`));
  z.file('Resources/Fonts.xml', `${HEAD}<idPkg:Fonts ${NS}>\n	<FontFamily Self="di3e" Name="EB Garamond">${['Regular', 'Italic'].map(s => `\n		<Font Self="di3eFontnEB Garamond ${s}" FontFamily="EB Garamond" Name="EB Garamond ${s}" PostScriptName="EBGaramond-${s}" Status="Installed" FontStyleName="${s}" FontType="TrueType" WritingScript="0" FullName="EB Garamond ${s}" FullNameNative="EB Garamond ${s}" FontStyleNameNative="${s}" PlatformName="$ID/" Version="Version 1.003"/>`).join('')}\n	</FontFamily>\n</idPkg:Fonts>`);
  z.file('Resources/Styles.xml', font(tpl('Styles.xml'))
    .replace('</RootCharacterStyleGroup>', `	<CharacterStyle Self="CharacterStyle/Số vàng" Imported="false" Name="Số vàng" KeyboardShortcut="0 0" FillColor="${GOLD}" PointSize="8.2" FontStyle="Regular"><Properties><BasedOn type="string">$ID/[No character style]</BasedOn><PreviewColor type="enumeration">Nothing</PreviewColor><AppliedFont type="string">EB Garamond</AppliedFont></Properties></CharacterStyle>\n		<CharacterStyle Self="CharacterStyle/Số trang mục lục" Imported="false" Name="Số trang mục lục" KeyboardShortcut="0 0" PointSize="8.4" FontStyle="Regular"><Properties><BasedOn type="string">$ID/[No character style]</BasedOn><PreviewColor type="enumeration">Nothing</PreviewColor><AppliedFont type="string">EB Garamond</AppliedFont></Properties></CharacterStyle>\n	</RootCharacterStyleGroup>`)
    .replace('	</RootParagraphStyleGroup>', styleXML.slice(1) + '\n	</RootParagraphStyleGroup>'));
  const set = (s, a, v) => { const r = new RegExp(`(<DocumentPreference [^>]*?\\b${a}=")[^"]*`); if (!r.test(s)) throw new Error('Khung thiếu ' + a); return s.replace(r, '$1' + v); };
  let pref = font(tpl('Preferences.xml'));
  for (const [a, v] of Object.entries({ PageHeight: f(h), PageWidth: f(w), PagesPerDocument: 1 /* luôn là 1: InDesign tạo sẵn chừng này trang trống rồi mới nạp các trang thật */, FacingPages: facing, DocumentBleedTopOffset: f(3 * mm), DocumentBleedBottomOffset: f(3 * mm), DocumentBleedInsideOrLeftOffset: f(3 * mm), DocumentBleedOutsideOrRightOffset: f(3 * mm) })) pref = set(pref, a, v);
  z.file('Resources/Preferences.xml', pref);
  z.file('XML/Tags.xml', `${HEAD}<idPkg:Tags ${NS}>\n	<XMLTag Self="XMLTag/Root" Name="Root"><Properties><TagColor type="enumeration">LightBlue</TagColor></Properties></XMLTag>\n</idPkg:Tags>`);
  z.file('XML/BackingStory.xml', `${HEAD}<idPkg:BackingStory ${NS}>\n	<XmlStory Self="u9c" AppliedTOCStyle="n" TrackChanges="false" StoryTitle="$ID/" AppliedNamedGrid="n"><ParagraphStyleRange AppliedParagraphStyle="ParagraphStyle/$ID/NormalParagraphStyle"><CharacterStyleRange AppliedCharacterStyle="CharacterStyle/$ID/[No character style]"><XMLElement Self="di2" MarkupTag="XMLTag/Root"/><Content>\uFEFF</Content></CharacterStyleRange></ParagraphStyleRange></XmlStory>\n</idPkg:BackingStory>`);
  for (const [id, x] of masters) z.file(`MasterSpreads/MasterSpread_${id}.xml`, `${HEAD}<idPkg:MasterSpread ${NS}>${x}</idPkg:MasterSpread>`);
  for (const [id, x] of spreads) z.file(`Spreads/Spread_${id}.xml`, `${HEAD}<idPkg:Spread ${NS}>${x}</idPkg:Spread>`);
  for (const [id, x] of d.stories) z.file(`Stories/Story_${id}.xml`, x);
  const src = (t, dir, a) => a.map(([id]) => `	<idPkg:${t} src="${dir}/${t}_${id}.xml"/>`).join('\n');
  const layers = d.layers.map(l => `	<Layer Self="${l.id}" Name="${l.name}" Visible="true" Locked="false" IgnoreWrap="false" ShowGuides="true" LockGuides="false" UI="true" Expendable="true" Printable="${l.print}"><Properties><LayerColor type="enumeration">${l.color}</LayerColor></Properties></Layer>`).join('\n');
  let map = font(tpl('designmap.xml')).replace(/StoryList="[^"]*"/, `StoryList="${d.stories.map(s => s[0]).join(' ')} u9c"`).replace(/ActiveLayer="[^"]*"/, `ActiveLayer="${d.layers[0].id}"`)
    .replace(/\t<Layer [\s\S]*?<\/Layer>/, () => layers).replace(/\t<idPkg:MasterSpread [^>]*>/, () => src('MasterSpread', 'MasterSpreads', masters))
    .replace(/(\s*<idPkg:Spread [^>]*>)+/, () => '\n' + src('Spread', 'Spreads', spreads)).replace(/(\s*<idPkg:Story [^>]*>)+/, () => '\n' + src('Story', 'Stories', d.stories))
    .replace(/(<Section [^>]*Length=")[^"]*/, `$1${pages}`).replace(/(<Section [^>]*PageStart=")[^"]*/, `$1${firstPage}`)
    .replace(/\t<ABullet Self="dABullet[34]"[\s\S]*?<\/ABullet>\n/g, '');
  z.file('designmap.xml', map);
  await kiem(z, file);
  fs.writeFileSync(path.join(OUT, file), await z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 9 } }));
}
const spreadXML = (d, y, pagesX, items, bind) => { const id = d.id(); return [id, `<Spread Self="${id}" FlattenerOverride="Default" AllowPageShuffle="true" ItemTransform="1 0 0 1 0 ${f(y)}" ShowMasterItems="true" PageCount="${pagesX.length}" BindingLocation="${bind}" PageTransitionType="None" PageTransitionDirection="NotApplicable" PageTransitionDuration="Medium">${pagesX.join('')}${items}</Spread>`]; };
const masterXML = (d, id, pre, name, pagesX, items) => [id, `<MasterSpread Self="${id}" ItemTransform="1 0 0 1 0 0" OverriddenPageItemProps="" Name="${pre}-${name}" NamePrefix="${pre}" BaseName="${name}" ShowMasterItems="true" PageCount="${pagesX.length}"><Properties><PageColor type="enumeration">UseMasterColor</PageColor></Properties>${pagesX.join('')}${items}</MasterSpread>`];

/* ---------- Ruột sách ---------- */
async function ruot() {
  const d = new Doc([['Chữ', true, 'LightBlue'], ['Nét vàng', true, 'Gold'], ['Mã QR', true, 'Gray']]);
  const T = -H / 2, L = px(68), CW = W - 2 * L;
  const mA = d.id(), mB = d.id(), mC = d.id(), folio = x => XEM ? '' : text(d, x, T + px(696), W, 14, [['Số trang', '#']], { name: 'Số trang' });
  const two = p => [pageXML(d, -W, p, 'n')[1], pageXML(d, 0, p, 'n')[1]];
  const ke_ = [-W, 0].map(x => Array.from({ length: 13 }, (_, i) => shape(d, 'Rectangle', 'Nét vàng', [rect(x + L, T + px(130) + i * 8 * mm, CW, .3)], GOLD, 'Dòng kẻ')).join('')).join('');
  const masters = [masterXML(d, mA, 'A', 'Có số trang', two('A'), folio(-W) + folio(0)), masterXML(d, mB, 'B', 'Để trống', two('B'), ''), masterXML(d, mC, 'C', 'Ghi chép', two('C'), folio(-W) + folio(0) + ke_)];

  const ke = items.filter(i => i.ke), rest = items.filter(i => !i.ke);
  const KE0 = 6, OPEN = KE0 + 2 * ke.length + 1, LIST0 = OPEN + 1, TOTAL = 96;
  ke.forEach((i, k) => { i.page = KE0 + 2 * k; }); rest.forEach((i, k) => { i.page = LIST0 + (k >> 2); });
  const P = new Map();      // số trang → [trang chủ, hàm(x) → các khung]
  const cen = (x, y, h, paras, o) => text(d, x + px(20), T + y, W - px(40), h, paras, o);
  P.set(1, [mB, x => net(d, x + W / 2, T + px(190), px(54), GOLD) + cen(x, px(276), 34, [['Tên sách', 'La Quán Tiêu']]) + cen(x, px(610), 40, [['Dòng phụ', 'Bộ sưu tập pháp khí\u2028của TS.\u00A0Trịnh\u00A0Thắng']])]);
  P.set(2, [mB, () => '']);
  P.set(3, [mA, x => text(d, x + L, T + px(78), CW, px(600), [['Tiêu đề', 'Hơi Thở Tiêu\u2028Trúc Thanh Bình'], ...intro.map(k => ['Lời giới thiệu', k.join('\u2028')])], { name: 'Lời giới thiệu của Thầy' })]);
  P.set(4, [mA, x => text(d, x + L, T + px(78), CW, px(500), [['Tiêu đề', 'Cách dùng sổ'], ['Nội dung', 'Mỗi pháp khí có một số hiệu và một mã QR. Mở máy ảnh điện thoại, đưa vào mã, rồi chạm đường dẫn hiện ra để mở hồ sơ của cây tiêu ấy.'], ['Nội dung', 'Phần đầu là những cây có kệ, in trọn bài. Phần sau là các cây còn lại, xếp theo số hiệu. Cuối sổ có bảng tra theo tên và vài trang để ghi chép.'], ['Nội dung', 'Hồ sơ trên mạng được bổ sung dần. Mã trong sổ vẫn dẫn tới bản mới nhất.']])]);
  P.set(5, [mA, x => text(d, x + L, T + px(78), CW, 26, [['Tiêu đề', 'Những cây có kệ']]) + text(d, x + L, T + px(78) + 40, CW, 325, ke.map(i => ['Mục lục', [[NO(i), 'Số vàng'], [`\t${i.name}\t`], [String(i.page + 1), 'Số trang mục lục']]]))]);
  for (const i of ke) {
    P.set(i.page, [mB, x => net(d, x + W / 2, T + px(176), px(54), GOLD) + cen(x, px(266), 64, [['Tiêu đề giữa', i.name], ...(i.shaku ? [['Thể tánh', 'Shaku Hachi']] : []), ...(i.the ? [['Thể tánh', i.the]] : [])], { name: 'Tên ' + NO(i) }) + qr(d, SITE + 'c/' + i.ma, x + W / 2 - px(38.5), T + px(574), px(77), 'QR ' + NO(i)) + cen(x, px(662), 14, [['Số hiệu', NO(i)]])]);
    const kho = i.ke.split(/\n\s*\n/).map(k => k.split('\n').map(l => l.trim()).filter(Boolean)), all = kho.flat(), rows = all.length + (kho.length - 1) * .6;
    const st = rows <= 15 ? 'Bài kệ' : rows <= 21.5 ? 'Bài kệ vừa' : 'Bài kệ dài', w = Math.max(...all.map(l => wide(l, STY[st][0]))) + 4;
    const kh = all.length * STY[st][1] + (kho.length - 1) * STY[st][5] + 6;
    if (kh > px(616) || w > CW + 20) throw new Error('Bài kệ quá dài: ' + i.name);
    P.set(i.page + 1, [mA, x => text(d, x + (W - w) / 2, -kh / 2 - 4, w, kh, kho.map(k => [st, k.join('\u2028')]), { va: 'CenterAlign', name: 'Kệ ' + NO(i) })]);
  }
  P.set(OPEN, [mB, x => net(d, x + W / 2, T + px(176), px(54), GOLD) + cen(x, px(266), 30, [['Tiêu đề giữa', 'Các cây tiêu']])]);
  P.set(OPEN - 1, [mB, () => '']);
  const QS = px(77), TW = CW - QS - px(26);
  for (let k = 0; k < rest.length; k += 4) P.set(LIST0 + k / 4, [mA, x => rest.slice(k, k + 4).map((i, j) => {
    const y = T + px(78) + j * px(152), note = (i.ung || i.giai).replace(/\s*\n\s*/g, '. ').replace(/\.\. /g, '. ').replace(/ +([,.;:])/g, '$1').replace(/Shakuhachi/g, 'Shaku Hachi'), the = [i.shaku && 'Shaku Hachi', i.the].filter(Boolean);
    const paras = [['Danh sách tên', i.name], ...the.map(t => ['Danh sách thể tánh', t]), ...(note ? [['Danh sách ghi chú', note]] : [])];
    const h = paras.reduce((a, [s, t]) => a + lines(t, STY[s][0], TW - 1, STY[s][2]) * STY[s][1] + (STY[s][5] || 0), 0);
    if (h > px(146)) throw new Error(`Ô quá dài: ${i.name} ${h}`);
    return text(d, x + L, y - 3, TW, px(149), paras, { name: 'Cây ' + NO(i) }) + qr(d, SITE + 'c/' + i.ma, x + W - L - QS, y, QS, 'QR ' + NO(i)) + text(d, x + W - L - QS, y + QS + 4, QS, 14, [['Số hiệu', NO(i)]]);
  }).join('')]);
  const IDX = LIST0 + Math.ceil(rest.length / 4), nIdx = Math.ceil(items.length / 44);
  const byName = [...items].sort((a, b) => a.name.localeCompare(b.name, 'vi') || a.n - b.n);
  const idxStory = d.story(byName.map(i => ['Tra tên', `${i.name}\t${i.ke ? i.page + 1 : i.page}`])), fr = Array.from({ length: nIdx }, () => d.id());
  for (const i of byName) if (wide(i.name + '  00', STY['Tra tên'][0]) > COLW) throw new Error('Tên quá dài ở bảng tra: ' + i.name);
  for (let k = 0; k < nIdx; k++) P.set(IDX + k, [mA, x => (k ? '' : text(d, x + L, T + px(78), CW, 26, [['Tiêu đề', 'Tra theo tên']])) + text(d, x + L, T + px(78) + 38, CW, 22 * 14 + 6, null, { story: idxStory, self: fr[k], prev: fr[k - 1], next: fr[k + 1], cols: 2, gut: 16, name: 'Bảng tra tên' })]);
  for (let n = IDX + nIdx; n < TOTAL; n++) P.set(n, [mC, x => text(d, x + L, T + px(78), CW, 26, [['Danh sách tên', 'Ghi chép']])]);
  P.set(TOTAL, [mB, x => qr(d, SITE, x + W / 2 - px(38.5), T + px(300), px(77), 'QR trang chủ') + cen(x, px(396), 20, [['Dòng phụ', 'Vào phòng trưng bày La Quán Tiêu']])]);
  if (P.size !== TOTAL) throw new Error('Sai số trang: ' + P.size);

  const spreads = []; let first;
  for (let n = 1, s = 0; n <= TOTAL; s++) {
    const grp = n === 1 ? [[1, 0]] : [[n, -W], [n + 1, 0]].filter(([p]) => p <= TOTAL), pg = [], it = [];
    for (const [p, x] of grp) { const [m, fn] = P.get(p), [id, xml] = pageXML(d, x, p, m); first = first || id; pg.push(xml); it.push(fn(x)); if (XEM && m !== mB) it.push(text(d, x, T + px(696), W, 14, [['Số trang', String(p)]])); }
    spreads.push(spreadXML(d, s * (H + 180), pg, it.join(''), n === 1 ? 0 : 1)); n += grp.length;
  }
  await write(d, 'so-tay-ruot.idml', { masters, spreads, pages: TOTAL, w: W, h: H, facing: true, firstPage: first });
  console.log(`Ruột: ${TOTAL} trang, ${items.length} pháp khí, ${ke.length} bài kệ`);
}

/* ---------- Bìa ---------- */
async function bia() {
  const d = new Doc([['Chữ', true, 'LightBlue'], ['Nét vàng', true, 'Gold'], ['Vải (mô phỏng, không in)', false, 'Green']]);
  const g = GAY * mm, BW = 2 * W + g, T = -H / 2, B = 3 * mm, X = -BW / 2, front = X + W + g, m = d.id();
  const [pid, pxml] = pageXML(d, X, 1, m, BW);
  const guide = x => `<Guide Self="${d.id()}" Orientation="Vertical" Location="${f(x)}" FitToPage="true" ViewThreshold="5" Locked="true" ItemLayer="${d.lay('Chữ')}" PageIndex="0"><Properties><GuideColor type="enumeration">Cyan</GuideColor></Properties></Guide>`;
  const its = shape(d, 'Rectangle', 'Vải (mô phỏng, không in)', [rect(X - B, T - B, BW + 2 * B, H + 2 * B)], 'Color/Vải rêu', 'Nền vải')
    + net(d, front + W / 2, T + px(206), px(130), FOIL, 1.6) + text(d, front, T + px(390), W, 24, [['Nhũ tên sách', 'La Quán Tiêu']], { name: 'Tên sách' })
    + text(d, -50, -8, 100, 16, [['Nhũ gáy', 'La Quán Tiêu']], { m: `0 1 -1 0 0 0`, va: 'CenterAlign', name: 'Gáy' });
  await write(d, 'so-tay-bia.idml', { masters: [masterXML(d, m, 'A', 'Bìa', [pageXML(d, X, 'A', 'n', BW)[1]], '')], spreads: [spreadXML(d, 0, [pxml.replace('</Page>', guide(W) + guide(W + g) + '</Page>')], its, 0)], pages: 1, w: BW, h: H, facing: false, firstPage: pid });
  console.log('Bìa: gáy ' + GAY + ' mm');
}
(async () => {
  fs.mkdirSync(path.join(OUT, 'Document fonts'), { recursive: true });
  for (const n of fs.readdirSync(path.join(KHUNG, 'fonts'))) fs.copyFileSync(path.join(KHUNG, 'fonts', n), path.join(OUT, 'Document fonts', n));
  await ruot(); await bia();
})().catch(e => { console.error(e); process.exit(1); });
