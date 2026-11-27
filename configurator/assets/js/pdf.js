// The configuration as a PDF, made in the browser and saved straight away (no print dialog).
// Each A4 page is drawn on a canvas in Fraunces (the page's own font), then written into a small PDF file,
// with the link of the configuration clickable on the first page. Nothing leaves the browser.

const PT_W = 595.28; // A4 in points
const PT_H = 841.89;
const DPI = 200;
const K = DPI / 72; // canvas pixels per point
const M = 46; // margin
const INK = '#111111';
const GREY = '#6a6a6a';
const SOFT = '#f2f2f2';
const FONT = 'Fraunces, Georgia, serif';

const f = (size, { weight = 400, italic = false } = {}) => `${italic ? 'italic ' : ''}${weight} ${size}px ${FONT}`;

function page() {
  const c = document.createElement('canvas');
  c.width = Math.round(PT_W * K);
  c.height = Math.round(PT_H * K);
  const x = c.getContext('2d');
  x.scale(K, K);
  x.fillStyle = '#ffffff';
  x.fillRect(0, 0, PT_W, PT_H);
  x.textBaseline = 'alphabetic';
  return { c, x, links: [] };
}

function text(x, s, left, y, { size = 9.5, color = INK, weight, italic, align = 'left', spacing = 0 } = {}) {
  x.font = f(size, { weight, italic });
  x.fillStyle = color;
  x.textAlign = align;
  if ('letterSpacing' in x) x.letterSpacing = `${spacing}px`;
  x.fillText(s, left, y);
  if ('letterSpacing' in x) x.letterSpacing = '0px';
}

/** Lines of a text within a width, at the font set. */
function wrap(x, s, width, font) {
  x.font = font;
  const out = [];
  for (const para of String(s).split('\n')) {
    let line = '';
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const t = line ? `${line} ${w}` : w;
      if (x.measureText(t).width <= width || !line) line = t;
      else { out.push(line); line = w; }
    }
    out.push(line);
  }
  return out;
}

/** A picture filling a box, centered, cut evenly where its proportions differ. */
function cover(x, img, left, top, w, h) {
  if (!img) { x.fillStyle = SOFT; x.fillRect(left, top, w, h); return; }
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const s = Math.max(w / iw, h / ih);
  const sw = w / s;
  const sh = h / s;
  x.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, left, top, w, h);
}

function foot(x, legal, n, of) {
  const lines = wrap(x, legal, PT_W - 2 * M - 60, f(6.5));
  lines.forEach((l, i) => text(x, l, M, PT_H - 30 - (lines.length - 1 - i) * 8.5, { size: 6.5, color: GREY }));
  text(x, `${n} of ${of}`, PT_W - M, PT_H - 30, { size: 6.5, color: GREY, align: 'right' });
}

/**
 * d: { title, lead, motto, date, wordmark (image), pictures: [exterior, tail, cabin] (images or null),
 *      choices: [{ img, name, price }] (the photographs of what was chosen), link (or '' when there is none to give),
 *      totals: [[label, value]], priceNote, code, link, chapters: [{ title, rows: [{ what, choice, code, price, note, std }] }],
 *      legal, fileTitle }
 * Resolves to a Blob (application/pdf).
 */
export async function configurationPdf(d) {
  await Promise.all([f(12), f(12, { weight: 600 }), f(12, { italic: true })].map((font) => document.fonts.load(font).catch(() => null)));
  const pages = [];

  // ---- page 1: the car across the page, its tail and its cabin, the total and the code
  {
    const p = page();
    const { x } = p;
    if (d.wordmark) x.drawImage(d.wordmark, M, M - 6, 104, (104 * 58) / 703);
    text(x, d.date, PT_W - M, M + 2, { size: 8.5, color: GREY, align: 'right' });
    const W = PT_W - 2 * M;
    // the car from edge to edge of the sheet
    const H = (PT_W * 9) / 16;
    cover(x, d.pictures[0], 0, 76, PT_W, H);
    let y = 76 + H + 44;
    text(x, d.title.toUpperCase(), M, y, { size: 27, weight: 500, spacing: 1.3 });
    if (d.lead) {
      y += 20;
      for (const l of wrap(x, d.lead, W, f(11, { italic: true }))) { text(x, l, M, y, { size: 11, italic: true, color: GREY }); y += 14; }
      y -= 14;
    }
    y += 22;
    const cw = (W - 10) / 2;
    const ch = (cw * 9) / 16;
    const small = d.pictures.slice(1).filter(Boolean);
    small.slice(0, 2).forEach((img, k) => cover(x, img, M + k * (cw + 10), y, small.length === 1 ? W : cw, small.length === 1 ? (W * 9) / 16 * 0.6 : ch));
    if (small.length) y += (small.length === 1 ? (W * 9) / 16 * 0.6 : ch);
    y += 34;
    // the code and the way back on the left, the price on the right
    const tx = M + cw + 10;
    let ty = y;
    for (const [label, value] of d.totals) {
      const total = label === 'Total';
      if (total) ty += 8;
      text(x, label, tx, ty, { size: total ? 12 : 9, color: total ? INK : GREY, weight: total ? 600 : 400 });
      text(x, value, PT_W - M, ty, { size: total ? 15 : 9, weight: total ? 600 : 400, align: 'right' });
      ty += total ? 18 : 15;
    }
    for (const l of wrap(x, d.priceNote, cw, f(7.5, { italic: true }))) { text(x, l, tx, ty, { size: 7.5, color: GREY, italic: true }); ty += 10; }
    let ly = y;
    if (d.code) {
      text(x, 'Configuration code', M, ly, { size: 9, color: GREY });
      ly += 22;
      text(x, d.code, M, ly, { size: 19, weight: 600, spacing: 2.2 });
      ly += 18;
    }
    if (d.link) {
      const linkLines = wrap(x, d.link.replace(/^https?:\/\//, ''), cw - 10, f(8.5));
      const shown = linkLines.slice(0, 2);
      if (linkLines.length > 2) shown[1] = `${shown[1].slice(0, -1)}…`;
      shown.forEach((l, k) => text(x, l, M, ly + k * 11, { size: 8.5, color: INK }));
      p.links.push({ left: M, top: ly - 9, w: cw - 10, h: shown.length * 11 + 2, url: d.link });
      ly += shown.length * 11 + 4;
    }
    const tip = d.link
      ? (d.code ? 'Open the link, or enter the code in the configurator, to return to this configuration.' : 'Open the link to return to this configuration.')
      : 'Enter this code in the Totem configurator to return to this configuration.';
    if (d.link || d.code) for (const l of wrap(x, tip, cw - 10, f(8, { italic: true }))) { text(x, l, M, ly, { size: 8, color: GREY, italic: true }); ly += 10.5; }
    if (d.motto) text(x, d.motto, M, PT_H - 62, { size: 10.5, italic: true });
    pages.push(p);
  }

  // ---- page 2: what was chosen beyond the starting specification, in photographs
  if (d.choices?.length) {
    const p = page();
    const { x } = p;
    if (d.wordmark) x.drawImage(d.wordmark, M, M, 70, (70 * 58) / 703);
    text(x, d.title, PT_W - M, M + 6, { size: 8, color: GREY, align: 'right' });
    const W = PT_W - 2 * M;
    text(x, 'YOUR CHOICES', M, M + 44, { size: 11.5, weight: 500, spacing: 1 });
    const n = d.choices.length;
    const cols = n <= 4 ? 2 : 3;
    const gap = 12;
    const tw = (W - (cols - 1) * gap) / cols;
    const th = (tw * 3) / 4;
    const rowH = th + 42;
    d.choices.slice(0, cols * Math.floor((PT_H - 64 - (M + 62)) / rowH)).forEach((c, k) => {
      const left = M + (k % cols) * (tw + gap);
      const top = M + 62 + Math.floor(k / cols) * rowH;
      cover(x, c.img, left, top, tw, th);
      const lines = wrap(x, c.name, tw, f(9)).slice(0, 2);
      lines.forEach((l, q) => text(x, l, left, top + th + 13 + q * 11, { size: 9 }));
      text(x, c.price, left, top + th + 13 + lines.length * 11, { size: 8, color: GREY });
    });
    pages.push(p);
  }

  // ---- the specification, chapter by chapter
  const COL = { what: M, choice: M + 132, code: PT_W - M - 112, price: PT_W - M };
  const choiceW = COL.code - COL.choice - 12;
  let p = null;
  let y = 0;
  const top = M + 30;
  const bottom = PT_H - 64;
  const fresh = () => {
    p = page();
    pages.push(p);
    if (d.wordmark) p.x.drawImage(d.wordmark, M, M, 70, (70 * 58) / 703);
    text(p.x, d.title, PT_W - M, M + 6, { size: 8, color: GREY, align: 'right' });
    y = top;
  };
  fresh();
  for (const c of d.chapters) {
    if (y + 60 > bottom) fresh();
    y += y === top ? 14 : 26;
    text(p.x, c.title.toUpperCase(), M, y, { size: 11.5, weight: 500, spacing: 1 });
    y += 16;
    for (const r of c.rows) {
      const lines = wrap(p.x, r.choice, choiceW, f(9));
      const notes = r.note ? wrap(p.x, r.note, choiceW, f(8, { italic: true })) : [];
      const h = lines.length * 12 + notes.length * 10.5 + 6;
      if (y + h > bottom) {
        fresh();
        y += 14;
        text(p.x, c.title.toUpperCase(), M, y, { size: 11.5, weight: 500, spacing: 1 });
        y += 16;
      }
      text(p.x, r.what, COL.what, y, { size: 8.5, color: GREY });
      lines.forEach((l, i) => text(p.x, l, COL.choice, y + i * 12, { size: 9 }));
      notes.forEach((l, i) => text(p.x, l, COL.choice, y + lines.length * 12 + i * 10.5 - 1, { size: 8, color: GREY, italic: true }));
      if (r.code) text(p.x, r.code, COL.code, y, { size: 8, color: GREY });
      text(p.x, r.price, COL.price, y, { size: 9, color: r.std ? GREY : INK, align: 'right' });
      y += h;
    }
  }
  // the totals again, at the end of the list
  if (y + 90 > bottom) fresh();
  y += 30;
  for (const [label, value] of d.totals) {
    const total = label === 'Total';
    text(p.x, label, COL.choice, y, { size: total ? 11 : 9, color: total ? INK : GREY, weight: total ? 600 : 400 });
    text(p.x, value, COL.price, y, { size: total ? 11 : 9, weight: total ? 600 : 400, align: 'right' });
    y += total ? 18 : 14;
  }

  pages.forEach((pg, i) => foot(pg.x, d.legal, i + 1, pages.length));
  const jpegs = await Promise.all(pages.map((pg) => new Promise((res, rej) => pg.c.toBlob((b) => (b ? b.arrayBuffer().then((a) => res(new Uint8Array(a)), rej) : rej(new Error('canvas'))), 'image/jpeg', 0.9))));
  return writePdf(pages.map((pg, i) => ({ jpeg: jpegs[i], w: pg.c.width, h: pg.c.height, links: pg.links })), d.fileTitle);
}

// ------------------------------------------------------------------ a minimal PDF: one JPEG per page, links
function pdfString(s) {
  // UTF-16BE in hex, so any character of a title is kept
  let hex = 'FEFF';
  for (const ch of String(s)) {
    const cp = ch.codePointAt(0);
    const units = cp > 0xffff ? [0xd800 + ((cp - 0x10000) >> 10), 0xdc00 + ((cp - 0x10000) & 0x3ff)] : [cp];
    for (const u of units) hex += u.toString(16).padStart(4, '0').toUpperCase();
  }
  return `<${hex}>`;
}
const ascii = (s) => String(s).replace(/[^\x20-\x7e]/g, '').replace(/([\\()])/g, '\\$1');

function writePdf(pages, title) {
  const enc = new TextEncoder();
  const parts = [];
  let size = 0;
  const offsets = [];
  const put = (chunk) => { const b = typeof chunk === 'string' ? enc.encode(chunk) : chunk; parts.push(b); size += b.length; };
  const obj = (n, body) => { offsets[n] = size; put(`${n} 0 obj\n`); for (const b of [].concat(body)) put(b); put('\nendobj\n'); };

  put('%PDF-1.4\n');
  put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  // 1 catalog, 2 pages, 3 info, then per page: page, contents, image, links
  let n = 4;
  const plan = pages.map((pg) => {
    const ids = { page: n++, contents: n++, image: n++, links: pg.links.map(() => n++) };
    return { pg, ids };
  });
  const now = new Date();
  const stamp = `D:${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(now.getUTCDate()).padStart(2, '0')}${String(now.getUTCHours()).padStart(2, '0')}${String(now.getUTCMinutes()).padStart(2, '0')}00Z`;
  obj(1, '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true >> >>');
  obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${plan.map((p) => `${p.ids.page} 0 R`).join(' ')}] >>`);
  obj(3, `<< /Title ${pdfString(title)} /Author ${pdfString('Totem Automobili')} /Producer (Totem configurator) /CreationDate (${stamp}) >>`);
  for (const { pg, ids } of plan) {
    const annots = ids.links.length ? ` /Annots [${ids.links.map((id) => `${id} 0 R`).join(' ')}]` : '';
    obj(ids.page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PT_W} ${PT_H}] /Resources << /XObject << /Im0 ${ids.image} 0 R >> >> /Contents ${ids.contents} 0 R${annots} >>`);
    const draw = `q ${PT_W} 0 0 ${PT_H} 0 0 cm /Im0 Do Q`;
    obj(ids.contents, [`<< /Length ${draw.length} >>\nstream\n`, draw, '\nendstream']);
    obj(ids.image, [`<< /Type /XObject /Subtype /Image /Width ${pg.w} /Height ${pg.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.jpeg.length} >>\nstream\n`, pg.jpeg, '\nendstream']);
    pg.links.forEach((l, i) => {
      const x1 = l.left.toFixed(2);
      const y1 = (PT_H - l.top - l.h).toFixed(2);
      const x2 = (l.left + l.w).toFixed(2);
      const y2 = (PT_H - l.top).toFixed(2);
      obj(ids.links[i], `<< /Type /Annot /Subtype /Link /Rect [${x1} ${y1} ${x2} ${y2}] /Border [0 0 0] /A << /S /URI /URI (${ascii(l.url)}) >> >>`);
    });
  }
  const xref = size;
  put(`xref\n0 ${n}\n0000000000 65535 f \n`);
  for (let i = 1; i < n; i++) put(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  put(`trailer\n<< /Size ${n} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

/** Hands the file to the browser to save, under its name. */
export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
