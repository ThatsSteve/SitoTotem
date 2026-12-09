// The cabin dressed part by part, on the picture: the Studio render's engine (assets/js/studio/engine.js,
// WebGL2) put to work on the configurator's own cabin picture; which part lies under a touch; the brief light
// that shows where a part is. The rules (which part follows which, what each wears) are in store.js.
import { Engine } from './studio/engine.js';
import * as S from './store.js';

// ------------------------------------------------------------------ the engine
let engine = null;
let off = false; // no WebGL2 in this browser: the cabin stays in one leather
let queue = Promise.resolve();

/** Whether the parts can be drawn here. */
export const partsDrawn = () => !off && Boolean(S.cabinParts);

/**
 * Draws the parts over the cabin picture held by a 2D canvas (already in the cabin's leather), in place.
 * parts: { w, h, passes } from S.cabinPasses. Resolves to true when drawn. One picture at a time: the engine
 * keeps a single set of buffers.
 */
export function paintParts(canvas, parts) {
  const job = async () => {
    if (off) return false;
    try {
      // a context the browser took back (memory, on phones) draws nothing: the engine is made again (9 Dec 2026)
      if (engine?.gl.isContextLost()) engine = null;
      engine ??= new Engine(document.createElement('canvas'));
    } catch (e) {
      off = true;
      console.warn('The parts of the cabin cannot be drawn in this browser:', e.message);
      return false;
    }
    try {
      const gl = engine.gl;
      const old = engine.tex.get('mem:base');
      if (old) { gl.deleteTexture(old); engine.tex.delete('mem:base'); }
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
      engine.tex.set('mem:base', t);
      const ok = await engine.render({ w: parts.w, h: parts.h }, [{ mode: 'copia', src: 'mem:base' }, ...parts.passes]);
      if (!ok || gl.isContextLost()) return false;
      canvas.getContext('2d').drawImage(engine.canvas, 0, 0, canvas.width, canvas.height);
      return true;
    } catch (e) {
      // a browser without what the engine needs (OffscreenCanvas on older phones): the cabin stays in one leather
      if (e instanceof ReferenceError || e instanceof TypeError) off = true;
      console.warn('A part of the cabin could not be drawn:', e.message);
      return false;
    }
  };
  const run = queue.then(job, job);
  queue = run.catch(() => {});
  return run;
}

// ------------------------------------------------------------------ which part is where
const viewOf = (state, cam) => S.cabinParts?.views[S.model(state).render?.model]?.[cam] ?? null;
const HIT_W = 320;
const HIT_H = 180;
const hits = new Map(); // "car/cam" -> { ready: Promise, zones: [{ part, a: Uint8Array }] | null }

const imageOf = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

/** The masks of a view, small, to tell which part lies under a point. Loaded once per view. */
function hitMap(state, cam) {
  const view = viewOf(state, cam);
  if (!view) return null;
  const key = view.dir;
  if (!hits.has(key)) {
    const entry = { zones: null };
    entry.ready = (async () => {
      const c = document.createElement('canvas');
      c.width = HIT_W;
      c.height = HIT_H;
      const x = c.getContext('2d', { willReadFrequently: true });
      const zones = [];
      // other things to touch, under the parts (the interior carbon: the pillars, the fascia, the tunnel)
      for (const h of view.hits ?? []) {
        const im = await imageOf(view.dir + h.mask);
        x.clearRect(0, 0, HIT_W, HIT_H);
        x.drawImage(im, 0, 0, HIT_W, HIT_H);
        const d = x.getImageData(0, 0, HIT_W, HIT_H).data;
        const a = new Uint8Array(HIT_W * HIT_H);
        for (let i = 0; i < a.length; i++) a[i] = d[i * 4];
        zones.push({ part: h.id, a });
      }
      for (const z of view.zones) {
        const part = S.partByZone[z.zone];
        if (!part) continue;
        const im = await imageOf(view.dir + z.mask);
        x.clearRect(0, 0, HIT_W, HIT_H);
        x.drawImage(im, 0, 0, HIT_W, HIT_H);
        const d = x.getImageData(0, 0, HIT_W, HIT_H).data;
        const a = new Uint8Array(HIT_W * HIT_H);
        for (let i = 0; i < a.length; i++) a[i] = d[i * 4];
        zones.push({ part: part.id, a });
      }
      entry.zones = zones;
    })().catch(() => { hits.delete(key); });
    hits.set(key, entry);
  }
  return hits.get(key);
}
/** Gets the masks of a view ready (for the hover and the touch). */
export const prepareHits = (state, cam) => hitMap(state, cam)?.ready ?? Promise.resolve();

/** The part under a point of the picture (u, v in 0..1), or null. The part drawn last wins: the seat centers
 *  over the seats. Answers only once the masks are in (prepareHits). */
export function partAt(state, cam, u, v) {
  const zones = hitMap(state, cam)?.zones;
  if (!zones || u < 0 || u > 1 || v < 0 || v > 1) return null;
  const i = Math.min(HIT_H - 1, Math.floor(v * HIT_H)) * HIT_W + Math.min(HIT_W - 1, Math.floor(u * HIT_W));
  for (let k = zones.length - 1; k >= 0; k--) if (zones[k].a[i] > 110) return zones[k].part;
  return null;
}

/** The parts a view shows. */
export function partsIn(state, cam) {
  const view = viewOf(state, cam);
  return new Set((view?.zones ?? []).map((z) => S.partByZone[z.zone]?.id).filter(Boolean));
}

/** The view that shows a part: the one in hand if it does, else the part's own. */
export function camFor(state, partId, cam) {
  if (partsIn(state, cam).has(partId)) return cam;
  const own = S.partById[partId]?.cam;
  return own && partsIn(state, own).has(partId) ? own : cam;
}

const glows = new Map();
/** A part as light on a transparent picture, to lay over the rendering for a moment. Resolves to a canvas. */
export function glowOf(state, cam, partId) {
  const view = viewOf(state, cam);
  const z = view?.zones.find((x) => S.partByZone[x.zone]?.id === partId);
  if (!z) return Promise.resolve(null);
  // a part may have a light of its own, finer than the area that is touched (the jewelry: its metal only)
  const key = view.dir + (z.glow ?? z.mask);
  if (!glows.has(key)) {
    glows.set(key, imageOf(key).then((im) => {
      const c = document.createElement('canvas');
      c.width = 800;
      c.height = 450;
      const x = c.getContext('2d');
      x.drawImage(im, 0, 0, c.width, c.height);
      const img = x.getImageData(0, 0, c.width, c.height);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) { d[i + 3] = d[i]; d[i] = d[i + 1] = d[i + 2] = 255; }
      x.putImageData(img, 0, 0);
      return c;
    }).catch(() => { glows.delete(key); return null; }));
  }
  return glows.get(key);
}
