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

/** A picture whole inside a box, centered (nothing of it cut). */
function contain(x, img, left, top, w, h) {
  if (!img) return;
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const s = Math.min(w / iw, h / ih);
  x.drawImage(img, left + (w - iw * s) / 2, top + (h - ih * s) / 2, iw * s, ih * s);
}

/** The text at a size that fits the width, never above the size asked. */
function fitSize(x, s, width, size, opts) {
  x.font = f(size, opts);
  const w = x.measureText(s).width + (opts.spacing ?? 0) * s.length;
  return w > width ? Math.floor((size * width) / w * 10) / 10 : size;
}

/**
 * The sheet (owner, 8 Dec 2026: "decisamente migliore anche a livello di estetica"), laid out as a page of the
 * brochure, in Fraunces only, with its three voices: capitals for the name of the car and of the chapters, italic
 * for what is told (the lead, the notes, the motto), roman for the facts. Nothing is cut: the renderings run
 * across the sheet in their own proportions and the photographs of the choices stand whole, side by side in rows
 * of one height, as in the configurator's gallery.
 *   1  the car across the sheet, its name, what it is painted and trimmed in, the code and the price
 *   2  its tail and its cabin, each across the sheet
 *   3… what was chosen beyond the starting specification, in photographs, then the specification chapter by
 *      chapter and the price again, in one flow (before, a page of choices stood nearly empty)
 *
 * d: { title, lead, motto, date, wordmark (image), wordmarkLight (image), specs: [[label, value]],
 *      pictures: [exterior, tail, cabin] (images or null), choices: [{ img, name, price }], totals: [[label, value]],
 *      priceNote, code, link (or '' when there is none to give), chapters: [{ title, rows: [{ what, choice, code,
 *      price, note, std }] }], legal, fileTitle }
 * Resolves to a Blob (application/pdf).
 */
export async function configurationPdf(d) {
  await Promise.all([f(12), f(12, { weight: 500 }), f(12, { weight: 600 }), f(12, { italic: true })].map((font) => document.fonts.load(font).catch(() => null)));
  const pages = [];
  const W = PT_W - 2 * M;
  const head = (p) => {
    if (d.wordmark) p.x.drawImage(d.wordmark, M, M - 4, 72, (72 * 58) / 703);
    text(p.x, d.title, PT_W - M, M + 3, { size: 8, color: GREY, align: 'right' });
  };
  // the renderings: 16:9 across the sheet, the car whole
  const RH = (PT_W * 9) / 16;
  const ratio = (img) => (img.naturalWidth || img.width) / (img.naturalHeight || img.height);

  // ---- 1: the car in its three pictures, edge to edge, and its name (9 Dec 2026, owner: "the pictures laid out
  //         beautifully, a little artistic, no space wasted"): the car across the sheet, under it the tail and the
  //         cabin side by side in one row, each whole in its own proportions (an upright cabin stands narrow and
  //         tall beside a wide tail), then the name, what it wears and its three facts
  {
    const p = page();
    const { x } = p;
    if (d.wordmark) x.drawImage(d.wordmark, M, 30, 104, (104 * 58) / 703);
    text(x, d.date, PT_W - M, 37, { size: 8.5, color: GREY, align: 'right' });
    const top = 58;
    cover(x, d.pictures[0], 0, top, PT_W, RH);
    let y = top + RH;
    const row = d.pictures.slice(1).filter(Boolean);
    if (row.length) {
      const gap = 3;
      const sum = row.reduce((n, im) => n + ratio(im), 0);
      const h = Math.min(250, (PT_W - gap * (row.length - 1)) / sum);
      const full = sum * h + gap * (row.length - 1);
      let left = (PT_W - full) / 2;
      y += gap;
      for (const im of row) { const w = ratio(im) * h; cover(x, im, left, y, w, h); left += w + gap; }
      y += h;
    }
    y += 44;
    const name = d.title.toUpperCase();
    const size = fitSize(x, name, W, 30, { weight: 500, spacing: 2 });
    text(x, name, M - 1, y, { size, weight: 500, spacing: 2 });
    // the three facts of the catalogue, on the line of the name when there is room beside it, under it otherwise
    x.font = f(size, { weight: 500 });
    const nameW = x.measureText(name).width + 2 * name.length;
    const facts = (d.specs ?? []).slice(0, 3);
    const beside = facts.length && nameW + 40 + facts.length * 86 <= W;
    if (beside) {
      facts.forEach(([k, v], i) => {
        const fx = PT_W - M - (facts.length - 1 - i) * 92;
        text(x, v, fx, y - 12, { size: 12.5, align: 'right' });
        text(x, k, fx, y, { size: 7.5, color: GREY, align: 'right' });
      });
    }
    if (d.lead) {
      y += 22;
      for (const l of wrap(x, d.lead, W * 0.8, f(12, { italic: true }))) { text(x, l, M, y, { size: 12, italic: true, color: '#3a3a3a' }); y += 16; }
      y -= 16;
    }
    if (facts.length && !beside) {
      y += 30;
      const cw = W / 3;
      facts.forEach(([k, v], i) => {
        text(x, v, M + i * cw, y, { size: 13 });
        text(x, k, M + i * cw, y + 13, { size: 7.5, color: GREY });
      });
    }
    pages.push(p);
  }

  // ---- 2…: the way back and the price, then the choices in photographs and the specification, in one flow
  let p = null;
  let y = 0;
  const top = M + 34;
  const bottom = PT_H - 68;
  const fresh = () => { p = page(); pages.push(p); head(p); y = top; };
  const chapterTitle = (t) => { text(p.x, t.toUpperCase(), M, y, { size: 11.5, weight: 500, spacing: 1.4 }); y += 22; };
  fresh();
  {
    const { x } = p;
    const half = (W - 24) / 2;
    const tx = M + half + 24;
    const y0 = y + 16;
    let ty = y0;
    for (const [label, value] of d.totals) {
      const total = label === 'Total';
      if (total) ty += 12;
      text(x, label, tx, ty, { size: total ? 11 : 8.5, color: total ? INK : GREY, weight: total ? 500 : 400 });
      text(x, value, PT_W - M, ty, { size: total ? 18 : 9, weight: total ? 500 : 400, align: 'right' });
      ty += 16;
    }
    ty += 2;
    for (const l of wrap(x, d.priceNote, half, f(7.5, { italic: true }))) { text(x, l, tx, ty, { size: 7.5, color: GREY, italic: true }); ty += 10; }
    let ly = y0;
    if (d.code) {
      text(x, 'Configuration code', M, ly, { size: 8.5, color: GREY });
      ly += 26;
      text(x, d.code, M, ly, { size: 22, weight: 500, spacing: 3 });
      ly += 18;
    }
    if (d.link) {
      const linkLines = wrap(x, d.link.replace(/^https?:\/\//, ''), half, f(8.5));
      const shown = linkLines.slice(0, 2);
      if (linkLines.length > 2) shown[1] = `${shown[1].slice(0, -1)}…`;
      shown.forEach((l, k) => text(x, l, M, ly + k * 11, { size: 8.5 }));
      p.links.push({ left: M, top: ly - 9, w: half, h: shown.length * 11 + 2, url: d.link });
      ly += shown.length * 11 + 3;
    }
    const tip = d.link
      ? (d.code ? 'Open the link, or enter the code in the configurator, to return to this configuration.' : 'Open the link to return to this configuration.')
      : 'Enter this code in the Totem configurator to return to this configuration.';
    if (d.link || d.code) for (const l of wrap(x, tip, half, f(8, { italic: true }))) { text(x, l, M, ly, { size: 8, color: GREY, italic: true }); ly += 10.5; }
    y = Math.max(ty, ly) + 26;
  }

  const shots = (d.choices ?? []).filter((c) => c.img);
  if (shots.length) {
    chapterTitle('Your choices');
    // rows of one height filling the measure; a short last row keeps the height of the others
    const gap = 4;
    const capH = 34;
    const ar = (c) => (c.img.naturalWidth || c.img.width) / (c.img.naturalHeight || c.img.height);
    const want = 165;
    const rowsOf = [];
    let row = [];
    for (const c of shots) {
      row.push(c);
      const sum = row.reduce((a, r) => a + ar(r), 0);
      if (sum * want + gap * (row.length - 1) >= W) { rowsOf.push(row); row = []; }
    }
    if (row.length) rowsOf.push(row);
    for (const r of rowsOf) {
      const sum = r.reduce((a, c) => a + ar(c), 0);
      const h = Math.min(200, (W - gap * (r.length - 1)) / sum);
      if (y + h + capH > bottom) { fresh(); y += 14; }
      let left = M;
      for (const c of r) {
        const w = ar(c) * h;
        contain(p.x, c.img, left, y, w, h);
        const names = wrap(p.x, c.name, Math.max(w, 90), f(9)).slice(0, 2);
        names.forEach((l, q) => text(p.x, l, left, y + h + 13 + q * 11, { size: 9 }));
        text(p.x, c.price, left, y + h + 13 + names.length * 11, { size: 8, color: GREY });
        left += w + gap;
      }
      y += h + capH + 14;
    }
    y += 22;
  }

  const COL = { what: M, choice: M + 138, code: PT_W - M - 104, price: PT_W - M };
  const choiceW = COL.code - COL.choice - 14;
  for (const c of d.chapters) {
    if (y + 58 > bottom) fresh();
    y += y === top ? 14 : 26;
    chapterTitle(c.title);
    for (const r of c.rows) {
      const lines = wrap(p.x, r.choice, choiceW, f(9.5));
      const notes = r.note ? wrap(p.x, r.note, choiceW, f(8, { italic: true })) : [];
      const h = lines.length * 12.5 + notes.length * 10.5 + 6.5;
      if (y + h > bottom) { fresh(); y += 14; chapterTitle(c.title); }
      text(p.x, r.what, COL.what, y, { size: 8.5, color: GREY });
      lines.forEach((l, i) => text(p.x, l, COL.choice, y + i * 12.5, { size: 9.5, color: r.std ? '#2a2a2a' : INK, weight: r.std ? 400 : 500 }));
      notes.forEach((l, i) => text(p.x, l, COL.choice, y + lines.length * 12.5 + i * 10.5 - 1, { size: 8, color: GREY, italic: true }));
      if (r.code) text(p.x, r.code, COL.code, y, { size: 8, color: GREY });
      text(p.x, r.price, COL.price, y, { size: 9, color: r.std ? GREY : INK, weight: r.std ? 400 : 500, align: 'right' });
      y += h;
    }
  }
  // the motto closes the list (the price and the code are at the head of this flow, said once)
  if (d.motto && y + 44 <= bottom) text(p.x, d.motto, M, y + 40, { size: 10.5, italic: true });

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
