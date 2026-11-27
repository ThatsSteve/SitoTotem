// Copied from studio/assets/js/textures.js by _tools/sync-studio.mjs: change it there, then copy again.
// Trame dello Studio render, generate filo per filo come su un telaio: nessuna fotografia.
// Un'armatura dice quale filo sta sopra a ogni incrocio (tela, saia 2/2, spina, intreccio a strisce);
// ogni filo ha il colore dell'orditura (il "sett" del tartan, i 4 + 4 del pied-de-poule), un rilievo tondo,
// un incavo dove passa sotto l'altro e piccole variazioni di tono delle fibre.
// Le tessiture si ripetono senza giunte: la tela contiene un numero intero di ripetizioni.

const hex = (h) => { const s = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) / 255); };
const toHex = (c) => c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
const scurisci = (c, k) => c.map((v) => v * k);
function hash(x, y) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Ordito o trama da un sett: [[indice colore, fili], ...], ripetuto speculare come nel tartan se richiesto. */
function filiDaSett(sett, colori, speculare) {
  const seq = [];
  for (const [k, n] of sett) for (let i = 0; i < n; i++) seq.push(colori[k] ?? colori[0]);
  if (speculare) { const rit = seq.slice(1, -1).reverse(); seq.push(...rit); }
  return seq;
}

/**
 * Tesse una tela di T x T fili, p pixel per filo (lato N = T * p).
 * sopra(i, j): true se il filo d'ordito i passa sopra la trama j.
 */
function tessi({ T, p, ordito, trama, sopra, rilievo = 0.24, incavo = 0.2, rumore = 0.06, varFilo = 0.05, peluria = 0, fibre = null }) {
  const N = T * p, out = new Float32Array(N * N * 3);
  const prof = new Float32Array(p);
  for (let k = 0; k < p; k++) prof[k] = (1 - rilievo) + rilievo * Math.sin(Math.PI * (k + 0.5) / p);
  const bordo = Math.max(1, Math.round(p * 0.18));
  const tonoO = Array.from({ length: T }, (_, i) => 1 + (hash(i, 17) - 0.5) * 2 * varFilo);
  const tonoT = Array.from({ length: T }, (_, j) => 1 + (hash(29, j) - 0.5) * 2 * varFilo);
  for (let y = 0; y < N; y++) {
    const j = (y / p) | 0, fy = y - j * p;
    for (let x = 0; x < N; x++) {
      const i = (x / p) | 0, fx = x - i * p;
      const o = sopra(i, j);
      let c, s;
      if (o) {
        c = ordito[i]; s = prof[fx] * tonoO[i];
        // incavo dove l'ordito scende sotto la trama vicina
        if (fy < bordo && !sopra(i, (j - 1 + T) % T)) s *= 1 - incavo * (1 - fy / bordo);
        else if (fy >= p - bordo && !sopra(i, (j + 1) % T)) s *= 1 - incavo * (1 - (p - 1 - fy) / bordo);
      } else {
        c = trama[j]; s = prof[fy] * tonoT[j];
        if (fx < bordo && sopra((i - 1 + T) % T, j)) s *= 1 - incavo * (1 - fx / bordo);
        else if (fx >= p - bordo && sopra((i + 1) % T, j)) s *= 1 - incavo * (1 - (p - 1 - fx) / bordo);
      }
      if (fibre) {                             // mélange: fibre di colori diversi nello stesso filo, a striature
        const r = o ? hash(x, (y / 3) | 0) : hash((x / 3) | 0, y + 7);
        let acc = 0, scelto = fibre[0][0];
        for (const [col, w] of fibre) { acc += w; if (r < acc) { scelto = col; break; } }
        c = scelto;
      }
      const n = 1 + (o ? hash(x, (y / 2) | 0) - 0.5 : hash((x / 2) | 0, y) - 0.5) * 2 * rumore;
      const q = (y * N + x) * 3;
      out[q] = c[0] * s * n; out[q + 1] = c[1] * s * n; out[q + 2] = c[2] * s * n;
    }
  }
  if (peluria > 0) sfuma(out, N, peluria);
  return { N, px: out };
}

/** Peluria della lana: una sfocatura leggera, con i bordi che si richiudono (la tela resta ripetibile). */
function sfuma(px, N, k) {
  const tmp = new Float32Array(px.length);
  for (let pass = 0; pass < 2; pass++) {
    const src = pass ? tmp : px, dst = pass ? px : tmp;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      for (let ch = 0; ch < 3; ch++) {
        const a = pass ? src[(((y - 1 + N) % N) * N + x) * 3 + ch] : src[(y * N + (x - 1 + N) % N) * 3 + ch];
        const b = pass ? src[(((y + 1) % N) * N + x) * 3 + ch] : src[(y * N + (x + 1) % N) * 3 + ch];
        const c = src[(y * N + x) * 3 + ch];
        dst[(y * N + x) * 3 + ch] = c * (1 - k) + (a + b) * 0.5 * k;
      }
    }
  }
}

const saia = (i, j) => ((i + j) & 3) < 2;
const piana = (i, j) => ((i + j) & 1) === 0;
const spina = (h) => (i, j) => { const giro = ((i / h) | 0) & 1; return (((giro ? i - j : i + j) % 4) + 4) % 4 < 2; };

/** I motivi: colori richiesti, scale (cm di una tela) e il modo di tesserli. */
export const MOTIVI = {
  pdp: { nome: 'Pied-de-poule', colori: ['Scuro', 'Chiaro'], scale: { piccolo: 11, medio: 19, grande: 32 }, famiglia: 'tessuto',
    fai: (c, fine) => { const T = 128, s = filiDaSett([[0, 4], [1, 4]], c), f = Array.from({ length: T }, (_, k) => s[k % 8]); return tessi({ T, p: fine ? 2 : 8, ordito: f, trama: f, sopra: saia, peluria: 0.25 }); } },
  // il pied-de-poule Totem: i denti scuri si alternano in due colori (ruggine e verde) sul fondo chiaro
  pdp3: { nome: 'Pied-de-poule a tre colori', colori: ['Primo scuro', 'Chiaro', 'Secondo scuro'], scale: { piccolo: 11, medio: 19, grande: 32 }, famiglia: 'tessuto',
    fai: (c, fine) => { const T = 128, s = filiDaSett([[0, 4], [1, 4], [2, 4], [1, 4]], [c[0], c[1], c[2] ?? c[0]]), f = Array.from({ length: T }, (_, k) => s[k % 16]); return tessi({ T, p: fine ? 2 : 8, ordito: f, trama: f, sopra: saia, peluria: 0.25 }); } },
  galles: { nome: 'Principe di Galles', colori: ['Scuro', 'Chiaro', 'Filo di colore'], scale: { piccolo: 10, medio: 16, grande: 24 }, famiglia: 'tessuto',
    fai: (c, fine) => {
      const sett = [[0, 4], [1, 4], [0, 4], [1, 4], [0, 4], [1, 4], [0, 2], [1, 2], [0, 2], [1, 2], [0, 2], [1, 2], [0, 2], [1, 2], [0, 2], [1, 1], [2, 1]];
      const s = filiDaSett(sett, c), T = s.length * 2, f = Array.from({ length: T }, (_, k) => s[k % s.length]);
      return tessi({ T, p: fine ? 2 : 10, ordito: f, trama: f, sopra: saia, peluria: 0.3 });
    } },
  tartan: { nome: 'Tartan', colori: ['Fondo', 'Secondo colore', 'Riga'], scale: { piccolo: 9, medio: 15, grande: 24 }, famiglia: 'tessuto',
    fai: (c, fine, sett) => {
      const f = filiDaSett(sett ?? [[0, 24], [1, 4], [0, 4], [1, 4], [0, 4], [1, 18], [2, 3], [1, 18], [0, 8]], c, true);
      return tessi({ T: f.length, p: fine ? 2 : Math.max(3, Math.round(1024 / f.length)), ordito: f, trama: f, sopra: saia, peluria: 0.3, varFilo: 0.03 });
    } },
  saia: { nome: 'Twill di lana', colori: ['Colore'], scale: { piccolo: 3, medio: 5, grande: 8 }, famiglia: 'tessuto',
    fai: (c, fine) => { const T = 256, o = Array(T).fill(c[0]), t = Array(T).fill(scurisci(c[0], 0.8)); return tessi({ T, p: fine ? 1 : 4, ordito: o, trama: t, sopra: saia, rilievo: 0.3, peluria: 0.15 }); } },
  spina: { nome: 'Spina di pesce', colori: ['Ordito', 'Trama'], scale: { piccolo: 6, medio: 10, grande: 16 }, famiglia: 'tessuto',
    fai: (c, fine) => { const T = 128, o = Array(T).fill(c[0]), t = Array(T).fill(c[1] ?? scurisci(c[0], 0.7)); return tessi({ T, p: fine ? 2 : 8, ordito: o, trama: t, sopra: spina(8), rilievo: 0.28, peluria: 0.2 }); } },
  finestra: { nome: 'Flanella finestrata', colori: ['Fondo', 'Riga'], scale: { piccolo: 10, medio: 16, grande: 26 }, famiglia: 'tessuto',
    fai: (c, fine) => { const T = 128, f = Array.from({ length: T }, (_, k) => (k % 64 < 2 ? c[1] : c[0])); return tessi({ T, p: fine ? 2 : 8, ordito: f, trama: f, sopra: saia, rilievo: 0.12, peluria: 0.75, rumore: 0.08 }); } },
  gessato: { nome: 'Gessato', colori: ['Fondo', 'Riga'], scale: { piccolo: 4, medio: 6, grande: 9 }, famiglia: 'tessuto',
    fai: (c, fine) => { const T = 128, o = Array.from({ length: T }, (_, k) => (k % 32 < 2 ? c[1] : c[0])), t = Array(T).fill(c[0]); return tessi({ T, p: fine ? 2 : 8, ordito: o, trama: t, sopra: saia, peluria: 0.2 }); } },
  melange: { nome: 'Mélange', colori: ['Fibra principale', 'Seconda fibra', 'Terza fibra'], scale: { piccolo: 3, medio: 4, grande: 6 }, famiglia: 'tessuto',
    fai: (c, fine) => { const T = 256; return tessi({ T, p: fine ? 1 : 4, ordito: Array(T).fill(c[0]), trama: Array(T).fill(c[0]), sopra: saia, rilievo: 0.2, peluria: 0.45, rumore: 0.03,
      fibre: [[c[0], 0.6], [c[1] ?? c[0], 0.3], [c[2] ?? c[1] ?? c[0], 0.1]] }); } },
  velluto: { nome: 'Velluto a coste', colori: ['Colore'], scale: { piccolo: 16, medio: 26, grande: 38 }, famiglia: 'tessuto',
    fai: (c, fine) => {
      const N = fine ? 256 : 1024, cw = N / 64, px = new Float32Array(N * N * 3);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const f = ((x % cw) + 0.5) / cw, s = 0.45 + 0.55 * Math.pow(Math.sin(Math.PI * f), 0.6);
        const n = 1 + (hash(x, (y / 4) | 0) - 0.5) * 0.12 + (hash((x / cw) | 0, 3) - 0.5) * 0.06;
        const q = (y * N + x) * 3;
        for (let k = 0; k < 3; k++) px[q + k] = c[0][k] * s * n;
      }
      return { N, px };
    } },
  intrecciata: { nome: 'Pelle intrecciata', colori: ['Strisce verticali', 'Strisce orizzontali'], scale: { piccolo: 13, medio: 19, grande: 29 }, famiglia: 'pelle',
    fai: (c, fine) => {
      const T = 16, p = fine ? 16 : 64, N = T * p, gap = Math.max(1, Math.round(p * 0.05)), px = new Float32Array(N * N * 3);
      const c2 = c[1] ?? c[0];
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const i = (x / p) | 0, j = (y / p) | 0, fx = x - i * p, fy = y - j * p, o = piana(i, j);
        const cross = o ? fx : fy, along = o ? fy : fx;
        let s = 0.62 + 0.38 * Math.pow(Math.sin(Math.PI * Math.min(Math.max((cross - gap) / (p - 2 * gap), 0), 1)), 0.35);
        if (cross < gap || cross >= p - gap) s = 0.18;
        s *= 1 - 0.22 * Math.max(0, 1 - Math.min(along, p - 1 - along) / (p * 0.12));   // la striscia scende sotto l'altra
        const g = 1 + (hash(x, y) - 0.5) * 0.07 + (hash((x / 3) | 0, (y / 3) | 0) - 0.5) * 0.05;
        const col = o ? c[0] : c2, q = (y * N + x) * 3;
        for (let k = 0; k < 3; k++) px[q + k] = col[k] * s * g;
      }
      return { N, px };
    } },
  scamosciato: { nome: 'Scamosciato', colori: ['Colore'], scale: { piccolo: 8, medio: 12, grande: 18 }, famiglia: 'pelle',
    fai: (c, fine) => {
      const N = fine ? 256 : 1024, px = new Float32Array(N * N * 3), m = N / 16;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const gx = x / m, gy = y / m, ix = Math.floor(gx), iy = Math.floor(gy), tx = gx - ix, ty = gy - iy;
        const v = (a, b) => hash(((ix + a) % 16 + 16) % 16, ((iy + b) % 16 + 16) % 16);
        const sm = (t) => t * t * (3 - 2 * t);
        const macchia = (v(0, 0) * (1 - sm(tx)) + v(1, 0) * sm(tx)) * (1 - sm(ty)) + (v(0, 1) * (1 - sm(tx)) + v(1, 1) * sm(tx)) * sm(ty);
        const s = 0.9 + (macchia - 0.5) * 0.16 + (hash(x, y) - 0.5) * 0.1;
        const q = (y * N + x) * 3;
        for (let k = 0; k < 3; k++) px[q + k] = c[0][k] * s;
      }
      return { N, px };
    } },
  carbonio: { nome: 'Carbonio twill', colori: ['Fibra', 'Riflesso'], scale: { piccolo: 9, medio: 14, grande: 22 }, famiglia: 'carbonio',
    fai: (c, fine) => {
      const T = 32, p = fine ? 8 : 32, N = T * p, px = new Float32Array(N * N * 3), luce = c[1] ?? scurisci([1, 1, 1], 0.32);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const i = (x / p) | 0, j = (y / p) | 0, fx = (x - i * p + 0.5) / p, fy = (y - j * p + 0.5) / p, o = saia(i, j);
        const across = o ? fx : fy, sheen = (o ? 0.85 : 0.35) * Math.pow(Math.sin(Math.PI * across), 1.5);
        const fibra = 1 + (o ? hash(x, (y / 6) | 0) : hash((x / 6) | 0, y)) * 0.08 - 0.04;
        const q = (y * N + x) * 3;
        for (let k = 0; k < 3; k++) px[q + k] = (c[0][k] + (luce[k] - c[0][k]) * sheen) * fibra;
      }
      return { N, px };
    } },
};

/** Sett dei tartan del catalogo (meta' del motivo: il resto e' speculare). */
const SETT = {
  notte: [[0, 22], [2, 2], [0, 2], [2, 2], [0, 2], [2, 16], [1, 22], [2, 4], [1, 4]],
  reale: [[0, 28], [1, 8], [5, 2], [1, 2], [0, 4], [3, 2], [0, 4], [2, 12], [0, 4], [4, 2]],
  dress: [[0, 26], [1, 4], [2, 2], [1, 4], [0, 8], [2, 2]],
};

/** Specifica di una trama: motivo|colori esadecimali|scala|sett (facoltativo). */
export const spec = (motivo, colori, scala = 'medio', sett = '') => `${motivo}|${colori.map((c) => c.replace('#', '')).join(',')}|${scala}${sett ? `|${sett}` : ''}`;
function leggi(s) {
  const [motivo, cols, scala = 'medio', sett = ''] = s.split('|');
  return { motivo, colori: cols.split(',').filter(Boolean).map(hex), scala, sett };
}

const cacheTele = new Map();
function canvasDa({ N, px }) {
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(N, N) : Object.assign(document.createElement('canvas'), { width: N, height: N });
  const cx = cv.getContext('2d'), img = cx.createImageData(N, N);
  for (let i = 0, q = 0; i < N * N; i++, q += 3) {
    img.data[i * 4] = px[q] * 255; img.data[i * 4 + 1] = px[q + 1] * 255; img.data[i * 4 + 2] = px[q + 2] * 255; img.data[i * 4 + 3] = 255;
  }
  cx.putImageData(img, 0, 0);
  return cv;
}
/** La tela intera, ripetibile, come ImageBitmap (per il motore). */
export async function tela(s) {
  if (!cacheTele.has(s)) {
    const { motivo, colori, sett } = leggi(s);
    const m = MOTIVI[motivo] ?? MOTIVI.saia;
    cacheTele.set(s, createImageBitmap(canvasDa(m.fai(colori, false, SETT[sett]))));
  }
  return cacheTele.get(s);
}

const cacheMini = new Map();
/** Un tassello da mostrare nel campionario: la stessa tessitura, piu' fine e ritagliata. */
export function miniatura(s, lato = 112) {
  if (cacheMini.has(s)) return cacheMini.get(s);
  const { motivo, colori, sett } = leggi(s);
  const m = MOTIVI[motivo] ?? MOTIVI.saia;
  const t = m.fai(colori, true, SETT[sett]);
  const src = canvasDa(t), cv = document.createElement('canvas');
  cv.width = cv.height = lato;
  const cx = cv.getContext('2d'), k = motivo === 'tartan' ? t.N : Math.min(t.N, Math.round(t.N * 0.5));
  cx.drawImage(src, 0, 0, k, k, 0, 0, lato, lato);
  const d = cx.getImageData(0, 0, lato, lato).data;
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
  const n = d.length / 4, out = { url: cv.toDataURL('image/webp', 0.85), rgb: [r / n, g / n, b / n].map(Math.round) };
  cacheMini.set(s, out);
  return out;
}

/** Il materiale di un tessuto: id "tessuto:<specifica>:<nome>". */
export function materialeTessuto(id) {
  const resto = id.slice('tessuto:'.length), k = resto.indexOf(':');
  const s = k >= 0 ? resto.slice(0, k) : resto, nome = k >= 0 ? resto.slice(k + 1) : '';
  const { motivo, colori, scala } = leggi(s);
  const m = MOTIVI[motivo];
  if (!m) return null;
  const media = colori[0].map((_, i) => colori.reduce((a, c) => a + c[i], 0) / colori.length);
  const coll = m.famiglia === 'pelle' ? 'Pelli lavorate' : m.famiglia === 'carbonio' ? 'Carbonio' : 'Tessuti';
  const mat = {
    id, nome: nome || `${m.nome}, ${colori.map((c) => `#${toHex(c)}`).join(' ')}`, codice: '', famiglia: m.famiglia, collezione: coll, gruppo: m.nome,
    rgb: media.map((v) => Math.round(v * 255)), affidabilita: 'C', motivo, scala, colori: colori.map((c) => `#${toHex(c)}`),
    trama: { file: `tex:${s}`, cm: m.scale[scala] ?? m.scale.medio, specchio: false }, procedurale: true,
  };
  Object.defineProperty(mat, 'sw', { enumerable: true, get() { return miniatura(s).url; } });
  return mat;
}
export const idTessuto = (motivo, colori, scala, nome, sett) => `tessuto:${spec(motivo, colori, scala, sett)}:${nome}`;

/** Il catalogo: ogni motivo in colori scelti tra i toni Totem (cuoio, testa di moro, verde inglese, blu notte, avorio). */
export const CATALOGO = [
  ['pdp', 'Pied-de-poule nero e avorio', ['1b1b1d', 'e6e0d2']], ['pdp', 'Pied-de-poule marrone e crema', ['4a3022', 'e0d2b8']],
  ['pdp', 'Pied-de-poule blu e avorio', ['1a2640', 'e6e0d2']], ['pdp', 'Pied-de-poule verde e avorio', ['23402c', 'e2dccb']],
  ['pdp', 'Pied-de-poule bordeaux e crema', ['5a1a22', 'e3d6bd']], ['pdp', 'Pied-de-poule grigio e nero', ['161618', '8a8a8c']],
  ['galles', 'Principe di Galles grigio', ['2a2a2c', 'c9c7c2', '8a2a2a']], ['galles', 'Principe di Galles marrone', ['3e2a1e', 'cbb89a', '2a4a6a']],
  ['galles', 'Principe di Galles blu', ['1b2742', 'b9bfca', 'a0522d']],
  ['tartan', 'Tartan blu notte e verde', ['1b2a4a', '1f4d33', '101012'], 'medio', 'notte'],
  ['tartan', 'Tartan rosso reale', ['9b1c1f', '1c2a52', '1e4a33', 'c9a227', 'e8e4d8', '121212'], 'medio', 'reale'],
  ['tartan', 'Tartan grigio e rosso', ['8c8c8a', '3c3c3e', 'a02a2a'], 'medio', 'dress'],
  ['tartan', 'Tartan cammello', ['a8875e', '4a3426', '2a3e66'], 'medio', 'dress'],
  ['tartan', 'Tartan verde, marrone e bordeaux', ['3e4a2e', '5a3a26', '6a1e26']],
  ['saia', 'Twill grigio antracite', ['3a3a3c']], ['saia', 'Twill blu notte', ['1c2438']], ['saia', 'Twill cammello', ['a3835c']],
  ['saia', 'Twill verde inglese', ['26402e']], ['saia', 'Twill bordeaux', ['5c1e24']], ['saia', 'Twill avorio', ['d9d0bd']],
  ['spina', 'Spina di pesce grigia', ['5a5a5a', '9a9894']], ['spina', 'Spina di pesce marrone', ['4a3426', '8a6a4c']],
  ['spina', 'Spina di pesce blu', ['1e2a44', '5a6a86']], ['spina', 'Spina di pesce verde', ['2c3e2c', '6e7a5a']],
  ['finestra', 'Flanella grigia, riga rossa', ['6e6e70', '9a2a2a']], ['finestra', 'Flanella blu, riga cammello', ['1e2a44', 'b08a5a']],
  ['finestra', 'Flanella cammello, riga blu', ['a8875e', '24324e']],
  ['gessato', 'Gessato blu notte', ['18203a', 'c8c4bc']], ['gessato', 'Gessato antracite', ['2a2a2c', 'b8b4ac']],
  ['melange', 'Mélange grigio', ['6e6e70', 'a8a8a6', '2a2a2c']], ['melange', 'Mélange blu', ['2a3a5e', '6a7a9a', '1a1e2a']],
  ['melange', 'Mélange cammello', ['a3835c', 'cbb390', '5a4030']], ['melange', 'Mélange verde', ['3e4e3a', '7a8a6a', '22301e']],
  ['velluto', 'Velluto a coste tabacco', ['6a4628']], ['velluto', 'Velluto a coste verde inglese', ['23402c']],
  ['velluto', 'Velluto a coste blu notte', ['1a2238']], ['velluto', 'Velluto a coste bordeaux', ['561a22']],
  ['intrecciata', 'Pelle intrecciata cuoio', ['8a5a32', '8a5a32']], ['intrecciata', 'Pelle intrecciata testa di moro', ['3e2a1e', '3e2a1e']],
  ['intrecciata', 'Pelle intrecciata nera', ['1c1c1e', '1c1c1e']], ['intrecciata', 'Pelle intrecciata cuoio e avorio', ['8a5a32', 'd8ccb4']],
  ['scamosciato', 'Scamosciato tabacco', ['6e4a2c']], ['scamosciato', 'Scamosciato grigio', ['6a6866']], ['scamosciato', 'Scamosciato blu', ['26324e']],
  ['carbonio', 'Carbonio twill naturale', ['1e1f21', '5a5c60']], ['carbonio', 'Carbonio twill blu', ['121a2c', '3a5a8a']],
  ['carbonio', 'Carbonio twill bordeaux', ['221012', '7a2a32']],
].map(([motivo, nome, colori, scala = 'medio', sett = '']) => materialeTessuto(idTessuto(motivo, colori, scala, nome, sett)));

/** I vecchi identificativi (foto dei campioni) puntano alle trame nuove: le configurazioni salvate restano valide. */
export const ALIAS = {
  'tessuti/pdp-nero-avorio': CATALOGO[0].id, 'tessuti/pdp-marrone-crema': CATALOGO[1].id, 'tessuti/pdp-blu-avorio': CATALOGO[2].id,
  'tessuti/pdp-verde-avorio': CATALOGO[3].id, 'tessuti/pdp-grigio-nero': CATALOGO[5].id, 'tessuti/tartan': CATALOGO[13].id,
  'tessuti/twill': CATALOGO[14].id, 'tessuti/melange': CATALOGO[29].id, 'tessuti/flannel': CATALOGO[24].id, 'tessuti/velvet': CATALOGO[33].id,
  'carbonio/carbonio-twill': CATALOGO[44].id,
};

/** La tessitura grezza (lato e pixel 0..1), senza disegnarla: per i controlli fuori dal browser. */
export function genera(s, fine = false) {
  const { motivo, colori, sett } = leggi(s);
  return (MOTIVI[motivo] ?? MOTIVI.saia).fai(colori, fine, SETT[sett]);
}
