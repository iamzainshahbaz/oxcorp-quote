/* PDF generator (pdfmake). Layout follows the sample Oxcorp quotation: A4, cover page, quotation pages, notes page. */

const C = {
  navy: '#0b1b33', gold: '#f2b134', blue: '#1d4373', gray: '#52627a', light: '#e9eef5', line: '#c9d3e2', white: '#ffffff',
};
const PAGE_W = 595.28, PAGE_H = 841.89, ML = 56, MR = 57.28;
const CW = PAGE_W - ML - MR; // content width ≈ 482

const PdfAssets = { ready: null, logoWhite: null, logoDark: null, measureCtx: null };

async function toBase64(url) {
  const buf = await (await fetch(url)).arrayBuffer();
  let s = '';
  const b = new Uint8Array(buf);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}

function b64ToBuf(b64) {
  const bin = atob(b64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}

/* Fonts and logos come from js/assets.js (embedded). This works on a web server and from file://.
   If assets.js is missing, the files are fetched (web server only). */
async function assetB64(name, url) {
  if (window.EMBED && window.EMBED[name]) return window.EMBED[name];
  return toBase64(url);
}

function loadPdfAssets() {
  if (PdfAssets.ready) return PdfAssets.ready;
  PdfAssets.ready = (async () => {
    const files = ['Carlito-Regular.ttf', 'Carlito-Bold.ttf', 'Carlito-Italic.ttf', 'Carlito-BoldItalic.ttf'];
    const vfs = {};
    for (const f of files) vfs[f] = await assetB64(f, 'fonts/' + f);
    pdfMake.vfs = vfs;
    pdfMake.fonts = {
      Carlito: { normal: files[0], bold: files[1], italics: files[2], bolditalics: files[3] },
    };
    PdfAssets.logoWhite = 'data:image/png;base64,' + (await assetB64('logo-white.png', 'img/logo-white.png'));
    PdfAssets.logoDark = 'data:image/png;base64,' + (await assetB64('logo-dark.png', 'img/logo-dark.png'));
    try {
      const ff = new FontFace('CarlitoMeasure', b64ToBuf(vfs[files[0]]));
      await ff.load();
      document.fonts.add(ff);
      const ffb = new FontFace('CarlitoMeasure', b64ToBuf(vfs[files[1]]), { weight: 'bold' });
      await ffb.load();
      document.fonts.add(ffb);
    } catch { /* measuring falls back to a default font */ }
    PdfAssets.measureCtx = document.createElement('canvas').getContext('2d');
  })();
  PdfAssets.ready.catch(() => { PdfAssets.ready = null; });
  return PdfAssets.ready;
}

/* Count wrapped lines of a text in a column (used to centre short cells beside long descriptions). */
function countLines(text, width, size, bold) {
  const ctx = PdfAssets.measureCtx;
  if (!ctx || !text) return 1;
  ctx.font = `${bold ? 'bold ' : ''}${size}px CarlitoMeasure, Carlito, Calibri, sans-serif`;
  let lines = 0;
  String(text).split('\n').forEach((para) => {
    const words = para.split(/\s+/).filter(Boolean);
    let cur = '';
    lines += 1;
    words.forEach((w) => {
      const t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width > width && cur) { lines += 1; cur = w; } else cur = t;
    });
  });
  return Math.max(1, lines);
}

function spaced(text, size, color, extra = {}) {
  return { text, fontSize: size, bold: true, color, characterSpacing: size * 0.22, ...extra };
}

function buildDocDefinition(state, settings, R) {
  const cust = state.customer;
  const fullName = [cust.salutation, cust.name].filter(Boolean).join(' ').trim();
  const headerTitle = `PROPOSAL   |   ${R.kwLabel}kW ${R.typeLabel.toUpperCase()} SOLAR POWER SYSTEM`;
  const company = settings.company || 'Oxcorp Solar';
  const wa = settings.whatsapp || '';

  /* ---------- Cover page ---------- */
  const coverRows = [
    ['PREPARED FOR', fullName],
    ['SITE ADDRESS', cust.site],
    ...(cust.phone ? [['CONTACT NO.', cust.phone]] : []),
    ['QUOTATION NO.', state.quote.no],
    ['DATE', R.dateShort],
    ['VALID UNTIL', R.validLong],
    ['SYSTEM SIZE', `${R.kwLabel}kW ${R.typeLabel} Solar Powered System`],
    ['PREPARED BY', state.quote.preparedBy],
  ];
  const cover = [
    { image: PdfAssets.logoWhite, width: 204, absolutePosition: { x: ML, y: 58 } },
    { ...spaced('TECHNICAL & COMMERCIAL PROPOSAL', 9.5, C.blue), absolutePosition: { x: ML, y: 251 } },
    {
      text: `${R.kwLabel}kW ${R.typeLabel}\nSolar Power System`, fontSize: 40, bold: true, color: C.navy, lineHeight: 0.98,
      absolutePosition: { x: ML - 1, y: 275 },
    },
    { canvas: [{ type: 'rect', x: 0, y: 0, w: 130, h: 3.2, color: C.gold }], absolutePosition: { x: ML, y: 396 } },
    { text: settings.coverSubtitle || '', fontSize: 12, color: C.gray, absolutePosition: { x: ML, y: 415 } },
    {
      absolutePosition: { x: ML, y: 466 },
      table: {
        widths: [120, CW - 120],
        body: coverRows.map(([k, v]) => [
          { ...spaced(k, 7.2, C.blue), margin: [0, 2.5, 0, 0] },
          { text: v || ' ', fontSize: 11.5, color: C.navy },
        ]),
      },
      layout: {
        hLineWidth: (i) => (i === 0 ? 0 : 0.75), vLineWidth: () => 0, hLineColor: () => C.line,
        paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 9, paddingBottom: () => 9,
      },
    },
    { text: '', pageBreak: 'after' },
  ];

  /* ---------- Quotation page ---------- */
  const sectionHead = (t, top = 18) => [
    { ...spaced(t, 10.5, C.navy), margin: [0, top, 0, 6] },
    { canvas: [{ type: 'line', x1: 0, y1: 0, x2: CW, y2: 0, lineWidth: 0.75, lineColor: C.line }], margin: [0, 0, 0, 10] },
  ];

  const spec = {
    table: {
      widths: [115, '*'],
      body: R.specRows.map(([k, v]) => [
        { text: k, bold: true, fontSize: 11.5, color: C.navy, fillColor: C.light, margin: [4, 0, 0, 0] },
        { text: v || ' ', fontSize: 11.5, color: C.navy, margin: [4, 0, 0, 0] },
      ]),
    },
    layout: {
      hLineWidth: () => 2, vLineWidth: () => 0, hLineColor: () => C.white,
      paddingLeft: () => 4, paddingRight: () => 4, paddingTop: () => 5, paddingBottom: () => 5,
    },
  };

  const TS = 10.5, LH = 1.08, PITCH = TS * 1.22 * LH;
  // pdfmake widths exclude cell padding (6 + 6 per column)
  const widths = [79, 247, 42, '*'];
  const descW = 247;
  const head = ['COMPONENT', 'DESCRIPTION', 'QTY', 'PRICE (Rs)'].map((h, i) => ({
    ...spaced(h, 10, C.white), alignment: i === 2 ? 'center' : i === 3 ? 'right' : 'left', fillColor: C.navy,
    margin: [0, 2, 0, 2],
  }));
  const rows = [head];
  R.items.filter((it) => it.included).forEach((it) => {
    const descLines = countLines(it.descText, descW, TS, false) + (it.warranty ? countLines(`(${it.warranty})`, descW, TS) : 0);
    const shownLines = countLines(it.shown, 66, TS, true);
    const labelLines = countLines(it.label, 79, TS, true);
    const off = (n) => Math.max(0, ((descLines - n) * PITCH) / 2);
    const isSpecial = it.display !== 'price';
    rows.push([
      { text: it.label, bold: true, fontSize: TS, color: C.navy, lineHeight: LH, margin: [0, off(labelLines), 0, 0] },
      {
        stack: [
          { text: it.descText, fontSize: TS, color: C.navy, lineHeight: LH },
          ...(it.warranty ? [{ text: `(${it.warranty})`, fontSize: TS, italics: true, color: C.gray, lineHeight: LH }] : []),
        ],
      },
      { text: `${trimNum(it.qtyShown)} ${it.unit}`, fontSize: TS, color: C.navy, alignment: 'center', margin: [0, off(1), 0, 0] },
      {
        text: it.shown, fontSize: TS, alignment: 'right', lineHeight: LH, bold: isSpecial, color: isSpecial ? C.blue : C.navy,
        margin: [0, off(shownLines), 0, 0],
      },
    ]);
  });
  const nItemRows = rows.length;
  const totalRow = (label, value, opts = {}) => [
    { ...spaced(label, opts.size || 10.5, opts.dark ? C.white : C.navy), colSpan: 3, alignment: 'right', fillColor: opts.dark ? C.navy : C.light, margin: [0, 3, 6, 3] },
    {}, {},
    { text: value, bold: true, fontSize: 11, alignment: 'right', color: opts.dark ? C.gold : C.navy, fillColor: opts.dark ? C.navy : C.light, margin: [0, 3, 0, 3] },
  ];
  if (R.discount) {
    rows.push(totalRow('SUB TOTAL', `${fmt(R.sellTotal)}/-`));
    rows.push(totalRow(R.discountLabel, `- ${fmt(R.discount)}/-`));
  }
  rows.push(totalRow('TOTAL AMOUNT (EXCLUSIVE OF ALL TAXES)', `${fmt(R.net)}/-`, { dark: true }));
  rows.push([
    { ...spaced(R.words, 10.5, C.blue, { characterSpacing: 1.1 }), colSpan: 4, fillColor: C.light, margin: [0, 3, 0, 3] },
    {}, {}, {},
  ]);

  const components = {
    margin: [0, 26, 0, 0],
    table: { headerRows: 1, dontBreakRows: true, keepWithHeaderRows: 1, widths, body: rows },
    layout: {
      hLineWidth: (i, node) => (i > 1 && i < nItemRows ? 0.75 : 0),
      vLineWidth: () => 0,
      hLineColor: () => C.line,
      paddingLeft: () => 6, paddingRight: () => 6,
      paddingTop: (i) => (i === 0 ? 5 : 6), paddingBottom: (i) => (i === 0 ? 5 : 6),
    },
  };

  const payHead = ['NO.', 'DESCRIPTION', 'PERCENTAGE', 'AMOUNT (Rs)'].map((h, i) => ({
    ...spaced(h, 10, C.white), alignment: i === 2 ? 'center' : i === 3 ? 'right' : 'left', fillColor: C.navy, margin: [0, 4, 0, 4],
  }));
  const payRows = [payHead, ...R.payments.map((p, i) => [
    { text: String(i + 1), bold: true, fontSize: 11, color: C.navy },
    { text: p.desc, fontSize: 11, color: C.navy },
    { text: `${trimNum(p.pct)}%`, fontSize: 11, color: C.navy, alignment: 'center' },
    { text: fmt(p.amount), fontSize: 11, color: C.navy, alignment: 'right' },
  ])];
  const nPay = payRows.length;
  payRows.push([
    { ...spaced('TOTAL AMOUNT (EXCLUSIVE OF ALL TAXES)', 10.5, C.white), colSpan: 3, alignment: 'center', fillColor: C.navy, margin: [0, 5, 0, 5] },
    {}, {},
    { text: fmt(R.net), bold: true, fontSize: 11, color: C.gold, alignment: 'right', fillColor: C.navy, margin: [0, 5, 0, 5] },
  ]);
  const payment = {
    unbreakable: true,
    stack: [
      ...sectionHead('PAYMENT SCHEDULE', 26),
      {
        margin: [0, -4, 0, 0],
        table: { widths: [40, '*', 78, 88], body: payRows },
        layout: {
          hLineWidth: (i) => (i > 1 && i < nPay ? 0.75 : 0), vLineWidth: () => 0, hLineColor: () => C.line,
          paddingLeft: () => 6, paddingRight: () => 6, paddingTop: () => 7, paddingBottom: () => 7,
        },
      },
    ],
  };

  const site = cust.site ? ` at ${cust.site}` : '';
  const quotation = [
    { text: 'Quotation', bold: true, fontSize: 11.5, color: C.navy, margin: [0, 0, 0, 9] },
    { text: `Dear ${fullName || 'Sir/Madam'},`, bold: true, fontSize: 12, color: C.navy, margin: [0, 0, 0, 4] },
    {
      text: `Thank you for considering ${company}. This quotation covers the supply and installation of a ${R.kwLabel}kW solar power system${site}. All prices are in Pakistani Rupees (Rs).`,
      fontSize: 12, color: C.navy, lineHeight: 1.12,
    },
    ...sectionHead('SYSTEM SPECIFICATION', 20),
    { ...spec, margin: [0, -4, 0, 0] },
    components,
    payment,
  ];

  /* ---------- Notes page ---------- */
  const noteLines = String(state.notes || '').split('\n').map((s) => s.trim()).filter(Boolean);
  const validity = String(num(state.quote.validityDays));
  const notes = noteLines.length
    ? [
      { text: 'NOTE:', bold: true, fontSize: 11.5, decoration: 'underline', color: C.navy, pageBreak: 'before', margin: [0, 0, 0, 4] },
      {
        ol: noteLines.map((line) => {
          const parts = line.split('{validity}');
          const text = [];
          parts.forEach((p, i) => { text.push(p); if (i < parts.length - 1) text.push({ text: validity, bold: true }); });
          return { text, fontSize: 11, color: C.navy, lineHeight: 1.08, margin: [0, 0, 0, 1.5] };
        }),
        margin: [36, 0, 18, 0],
        markerColor: C.navy,
      },
    ]
    : [];

  const fileTitle = `Quotation ${state.quote.no} ${fullName}`.trim();

  return {
    pageSize: 'A4',
    pageMargins: [ML, 88, MR, 64],
    info: { title: fileTitle, author: company, subject: `${R.kwLabel}kW ${R.typeLabel} Solar Power System` },
    defaultStyle: { font: 'Carlito', fontSize: 11, color: C.navy },
    background: (page) => {
      if (page === 1) {
        return { canvas: [
          { type: 'rect', x: 0, y: 0, w: PAGE_W, h: 171.5, color: C.navy },
          { type: 'rect', x: 0, y: 171.5, w: PAGE_W, h: 8.8, color: C.gold },
          { type: 'rect', x: 0, y: 778.3, w: PAGE_W, h: PAGE_H - 778.3, color: C.navy },
        ] };
      }
      return { canvas: [
        { type: 'line', x1: ML, y1: 71.5, x2: PAGE_W - MR, y2: 71.5, lineWidth: 1.5, lineColor: C.gold },
        { type: 'line', x1: ML, y1: 799, x2: PAGE_W - MR, y2: 799, lineWidth: 0.75, lineColor: C.navy },
      ] };
    },
    header: (page) => (page === 1 ? null : {
      margin: [ML, 31, MR, 0],
      columns: [
        { image: PdfAssets.logoDark, width: 99 },
        { ...spaced(headerTitle, 7.4, C.gray, { characterSpacing: 1.9 }), alignment: 'right', margin: [0, 18, 0, 0] },
      ],
    }),
    footer: (page, count) => (page === 1 ? {
      margin: [ML, 25, MR, 0],
      columns: [
        { text: settings.tagline || '', fontSize: 10.5, bold: true, color: C.white },
        { text: wa ? `WhatsApp  ${wa}` : '', fontSize: 10.5, bold: true, color: C.white, alignment: 'right' },
      ],
    } : {
      margin: [ML, 23, MR, 0],
      columns: [
        { text: `${company}   |   WhatsApp ${wa}`, fontSize: 8, color: C.gray },
        { text: [{ text: `Page ${page}`, bold: true }, ` of ${count}`], fontSize: 8, color: C.navy, alignment: 'right' },
      ],
    }),
    content: [...cover, ...quotation, ...notes],
  };
}

function pdfFileName(state, R) {
  const name = [state.customer.salutation, state.customer.name].filter(Boolean).join(' ');
  const raw = `Quotation ${state.quote.no} ${name} ${R.kwLabel}kW`;
  return raw.replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim() + '.pdf';
}

async function makePdf(state, settings, R, action, win) {
  await loadPdfAssets();
  const doc = pdfMake.createPdf(buildDocDefinition(state, settings, R));
  if (action === 'open') doc.open({}, win || null);
  else if (action === 'blob') return new Promise((res) => doc.getBlob(res));
  else doc.download(pdfFileName(state, R));
}
