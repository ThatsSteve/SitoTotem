// Catalogue, selection rules, prices and the link that carries a configuration.
// No DOM in this file.
import { CONFIG } from './config.js';
import { quadToUnit } from './studio/engine.js';
import { CATALOGO, materialeTessuto } from './studio/textures.js';

export let catalogue = null;
export let photoSizes = {};
let cabinColors = {}; // catalog color -> the rendering to start from ("cc", or "L1-cc")
/** The cabin tints (made by _tools/make_cabin_tints.py): effective colors of the renderings, swatch colors, map scale. */
export let cabinTints = { eff: {}, tgt: {}, bScale: 2 };
/** The parts of the cabin on each view (made by the Studio render, copied by _tools/sync-studio.mjs). */
export let cabinParts = null;
/** The GT Super SP's views and their parts (made by the Studio render, copied by _tools/sync-sp.mjs). */
export let spViews = null;

export async function load() {
  const [cat, sizes, cabin, parts, sp] = await Promise.all([
    fetch('data/catalogue.json').then((r) => r.json()),
    fetch('data/photos.json').then((r) => r.json()),
    fetch('data/cabin.json').then((r) => r.json()),
    // without it the cabin is dressed in one leather, as before
    fetch('data/cabin-parts.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch('data/sp-views.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  cabinParts = parts;
  spViews = sp;
  catalogue = cat;
  photoSizes = sizes;
  cabinColors = cabin.map;
  cabinTints = cabin;
  for (const g of cat.groups) g.byId = Object.fromEntries(g.options.map((o) => [o.id, o]));
  cat.groupById = Object.fromEntries(cat.groups.map((g) => [g.id, g]));
  cat.modelById = Object.fromEntries(cat.models.map((m) => [m.id, m]));
  return cat;
}

export const model = (state) => catalogue.modelById[state.model];
/** The views of a model's car: outside and in the cabin. */
const CAMS = { out: ['C1', 'C2', 'C3', 'C0', 'C4', 'C5'], in: ['C6', 'C7'] };
export const camsOf = (state) => model(state).render?.cams ?? CAMS;
/** A view the model has: the one asked for, else the nearest of its own (inside or out). */
export function fitCam(state, cam) {
  const c = camsOf(state);
  if (c.out.includes(cam) || c.in.includes(cam)) return cam;
  if (CAMS.in.includes(cam) || cam === 'C8') return c.in[0]; // C8: the SP's cabin from the door
  return ['C3', 'C4', 'C5'].includes(cam) && c.out.includes('C3') ? 'C3' : c.out[0];
}
export const group = (id) => catalogue.groupById[id];
export const finishCard = (id) => catalogue.finishes[id];

// ------------------------------------------------------------------ state
export function defaultState(modelId) {
  const m = catalogue.modelById[modelId];
  const state = { model: modelId, sel: {}, fin: {}, notes: {}, parts: {} };
  for (const g of catalogue.groups) {
    if (!g.models.includes(modelId)) continue;
    if (g.multi) state.sel[g.id] = [];
    else state.sel[g.id] = m.defaults[g.id] ?? g.options.find((o) => o.price.type === 'standard').id;
    const f = m.defaults[`${g.id}@finish`];
    if (f) state.fin[g.id] = f;
  }
  return state;
}

/** The car already tailored to one way of driving: the starting specification with the setup's options. */
export function setupState(modelId, setup) {
  const state = defaultState(modelId);
  for (const [gid, v] of Object.entries(setup.sel)) {
    const g = group(gid);
    if (!g || !g.models.includes(modelId)) continue;
    if (g.multi) state.sel[gid] = v.filter((id) => g.byId[id]);
    else if (g.byId[v]) state.sel[gid] = v;
  }
  for (const [gid, v] of Object.entries(setup.fin ?? {})) if (group(gid)?.models.includes(modelId)) state.fin[gid] = v;
  settle(state);
  return state;
}

/** The group that holds the catalogue shades of the model. */
export const paintGroup = (state) => groupsOf(state).find((g) => g.options.some((o) => o.finishes === 'paint'));

/** Groups offered on the model, whether or not their own condition is met. */
export const groupsOf = (state) => catalogue.groups.filter((g) => g.models.includes(state.model));

function ruleMet(state, rule) {
  if (!rule) return true;
  const sel = state.sel[rule.group];
  const picked = Array.isArray(sel) ? sel : [sel];
  if (rule.is) return picked.some((id) => rule.is.includes(id));
  if (rule.not) return picked.length > 0 && !picked.some((id) => rule.not.includes(id));
  return true;
}

/** Groups to show now: on the model and with their condition met. */
export const visibleGroups = (state) => groupsOf(state).filter((g) => ruleMet(state, g.requires));

/** The guided path: the visible groups gathered into steps, in catalogue order. */
export function steps(state) {
  const out = [];
  for (const g of visibleGroups(state)) {
    let s = out.find((x) => x.id === g.step.id);
    if (!s) out.push((s = { id: g.step.id, title: g.step.title, chapter: g.chapter, order: g.step.order ?? 0, atelier: Boolean(g.step.atelier), lead: g.step.lead, groups: [] }));
    s.groups.push(g);
  }
  // first what the renderings show, then the atelier (_tools/build-data.mjs, STEPS)
  for (const s of out) s.groups.sort((a, b) => (a.step.at ?? 0) - (b.step.at ?? 0));
  return out.sort((a, b) => a.order - b.order);
}

export const chaptersOf = (state) =>
  catalogue.chapters.filter((c) => visibleGroups(state).some((g) => g.chapter === c.id));

export function selected(state, g) {
  const sel = state.sel[g.id];
  return (Array.isArray(sel) ? sel : [sel]).map((id) => g.byId[id]).filter(Boolean);
}

/** Why an option cannot be chosen now, or null. */
export function blocked(state, g, o) {
  if (o.requires && !ruleMet(state, o.requires)) return o.requires.reason ?? 'Not available with the current choices';
  return null;
}

/** Whether an option is already part of another choice (shown ticked, at no charge). */
export function includedBy(state, o) {
  const r = o.includedBy;
  if (!r) return null;
  const sel = state.sel[r.group];
  return (Array.isArray(sel) ? sel : [sel]).includes(r.option) ? r.reason : null;
}

export function choose(state, groupId, optionId) {
  const g = group(groupId);
  const o = g.byId[optionId];
  if (!o || blocked(state, g, o)) return false;
  if (g.multi) {
    const list = state.sel[groupId];
    const i = list.indexOf(optionId);
    if (i >= 0) list.splice(i, 1);
    else list.push(optionId);
  } else {
    const before = g.byId[state.sel[groupId]];
    state.sel[groupId] = optionId;
    // A color belongs to its card: moving to an option of another card clears it. Moving to an option
    // without a card, or back from one, keeps it (owner, 26 Nov 2026: the leather chosen for a steering
    // wheel stays when another wheel is tried, and comes back with the first).
    if (o.finishes && before?.finishes && before.finishes !== o.finishes) delete state.fin[groupId];
  }
  settle(state);
  return true;
}

export function chooseFinish(state, groupId, finishId) {
  state.fin[groupId] = finishId;
}

/** Drops choices whose conditions are no longer met. */
function settle(state) {
  for (const g of groupsOf(state)) {
    if (!g.multi) continue;
    state.sel[g.id] = state.sel[g.id].filter((id) => !blocked(state, g, g.byId[id]));
  }
}

export function finishOf(state, g, o) {
  if (!o?.finishes) return null;
  const card = finishCard(o.finishes);
  return card.items.find((i) => i.id === state.fin[g.id]) ?? null;
}

export const noteKey = (g, o) => `${g.id}/${o.id}`;

// ------------------------------------------------------------------ the cabin, part by part
// The cabin is dressed in one leather (Leather and upholstery); each part can then take a color of its own,
// and the seat centers and door panels the cloth of Fabric inserts. A part with no choice of its own follows
// the part it belongs to: the seat centers follow the seats, the seats follow the cabin (owner, 26 Nov 2026:
// as detailed as the Studio render). The material is the cabin's everywhere: only the seat centers and the
// armrests ("free") may take another collection, and the steering wheel its own leather (owner, 26 Nov 2026,
// evening). The jewelry (vents, gauge bezels, gate, knob, handles) is the metal finish of the car.
// "zone" is the name of the part in the Studio's masks; "cam" the view that shows it best.
export const PARTS = [
  { id: 'seats', zone: 'sedili', name: 'Seats', set: 'Seats', cam: 'C7' },
  { id: 'seat-centers', zone: 'sedili_centro', name: 'Seat centers', set: 'Seats', from: 'seats', cloth: true, free: true, cam: 'C7' },
  { id: 'seat-bands', zone: 'sedili_fasce', name: 'Seat side bands', set: 'Seats', from: 'seats', cam: 'C7' },
  { id: 'seat-edges', zone: 'sedili_profili', name: 'Seat edges', set: 'Seats', from: 'seats', cam: 'C7' },
  // the rear bench follows the cabin, not the seats (owner, 2 Dec 2026, in the Studio); its quilted cushion
  // follows the bench until chosen apart (owner, 4 Dec 2026)
  { id: 'rear-bench', zone: 'panchetta', name: 'Rear bench', set: 'Seats', cam: 'C7' },
  { id: 'rear-bench-seat', zone: 'panchetta_seduta', name: 'Rear bench cushion', set: 'Seats', from: 'rear-bench', cam: 'C7' },
  { id: 'dash-top', zone: 'plancia_alta', name: 'Upper dashboard', set: 'Dashboard', cam: 'C6' },
  { id: 'dash-low', zone: 'plancia_bassa', name: 'Lower dashboard', set: 'Dashboard', cam: 'C6' },
  { id: 'dash-stripe', zone: 'plancia_profili', name: 'Dashboard stripe', set: 'Dashboard', from: 'dash-top', cam: 'C6' },
  { id: 'doors', zone: 'porte', name: 'Door panels', set: 'Doors', cloth: true, cam: 'C7' },
  { id: 'armrests', zone: 'bracciolo', name: 'Armrests', set: 'Doors', from: 'doors', free: true, cam: 'C7' },
  // the pocket of the door panel (from the client-configuration files, 30 Nov 2026): a patch, colored after it
  { id: 'pockets', zone: 'tasche', name: 'Door pockets', set: 'Doors', from: 'doors', cam: 'C7' },
  { id: 'side-panels', zone: 'fianchi_bassi', name: 'Lower side panels', set: 'Doors', from: 'doors', cam: 'C6' },
  { id: 'tunnel', zone: 'tunnel', name: 'Tunnel', set: 'Floor and roof', cam: 'C6' },
  { id: 'carpets', zone: 'tappeti', name: 'Carpets', set: 'Floor and roof', cam: 'C6' },
  { id: 'mats', zone: 'tappetini', name: 'Floor mats', set: 'Floor and roof', from: 'carpets', cam: 'C6' },
  { id: 'headliner', zone: 'cielo', name: 'Headliner', set: 'Floor and roof', cam: 'C7' },
  { id: 'jewelry', zone: 'jewelry', name: 'Jewelry', set: 'Jewelry', metal: true, cam: 'C6' },
];
/** The leather parts (the jewelry is a metal, chosen with the metal finish of the car). */
export const LEATHER_PARTS = PARTS.filter((p) => !p.metal);
export const partById = Object.fromEntries(PARTS.map((p) => [p.id, p]));
export const partByZone = Object.fromEntries(PARTS.map((p) => [p.zone, p]));

/** The leather collections a part may take: those of Leather and upholstery, with the rendering each starts from. */
export function leatherCards() {
  const g = group('upholstery');
  return g ? g.options.filter((o) => o.finishes).map((o) => ({ card: o.finishes, name: o.name, leather: o.render?.leather ?? 'L1', option: o })) : [];
}
/** A leather by its reference "card/color": { key, card, item, rgb (0..1), leather (L1..L4), name }, or null. */
export function leatherRef(ref) {
  if (typeof ref !== 'string' || !ref.includes('/')) return null;
  const [card, id] = ref.split('/');
  const c = leatherCards().find((x) => x.card === card);
  const item = c && finishCard(card)?.items.find((i) => i.id === id);
  if (!item) return null;
  return { kind: 'leather', key: ref, card, item, rgb: cabinTints.tgt[ref] ?? null, leather: c.leather, name: c.name };
}
/** The leather of the cabin (Leather and upholstery with its color), or null until a color is chosen. */
export function cabinLeather(state) {
  const g = group('upholstery');
  const o = g && selected(state, g)[0];
  return o?.finishes && state.fin[g.id] ? leatherRef(`${o.finishes}/${state.fin[g.id]}`) : null;
}

// the cloths of Fabric inserts as the Studio weaves them: the Totem pied-de-poule, and for each kind of bespoke
// cloth the colorways of its catalogue
const TOTEM_PDP = 'tessuto:pdp3|7a3a2a,e9dccb,2f3a33|medio:Totem pied-de-poule';
const CLOTH_MOTIF = { velvet: 'velluto', twill: 'saia', tartan: 'tartan', flannel: 'finestra', melange: 'melange' };
const CLOTH_NAMES = {
  'Velluto a coste tabacco': 'Tobacco', 'Velluto a coste verde inglese': 'English green', 'Velluto a coste blu notte': 'Midnight blue', 'Velluto a coste bordeaux': 'Bordeaux',
  'Twill grigio antracite': 'Anthracite', 'Twill blu notte': 'Midnight blue', 'Twill cammello': 'Camel', 'Twill verde inglese': 'English green', 'Twill bordeaux': 'Bordeaux', 'Twill avorio': 'Ivory',
  'Tartan blu notte e verde': 'Midnight blue and green', 'Tartan rosso reale': 'Royal red', 'Tartan grigio e rosso': 'Grey and red', 'Tartan cammello': 'Camel', 'Tartan verde, marrone e bordeaux': 'Green, brown and bordeaux',
  'Flanella grigia, riga rossa': 'Grey, red line', 'Flanella blu, riga cammello': 'Blue, camel line', 'Flanella cammello, riga blu': 'Camel, blue line',
  'Mélange grigio': 'Grey', 'Mélange blu': 'Blue', 'Mélange cammello': 'Camel', 'Mélange verde': 'Green',
};
/** The colorways the Studio weaves for a kind of bespoke cloth: [{ id, name }]. */
export function clothWays(kindId) {
  const motif = CLOTH_MOTIF[kindId];
  return motif ? CATALOGO.filter((m) => m.motivo === motif).map((m) => ({ id: m.id, name: CLOTH_NAMES[m.nome] ?? m.nome })) : [];
}
/** The cloth of the cabin (Fabric inserts): { kind: 'cloth', id (the woven cloth), name, option } or null. */
export function cabinCloth(state) {
  const g = group('fabric');
  const o = g && g.models.includes(state.model) ? selected(state, g)[0] : null;
  if (!o || o.price.type === 'standard') return null;
  if (!o.kinds) return { kind: 'cloth', key: TOTEM_PDP, id: TOTEM_PDP, name: o.name, option: o };
  const k = o.kinds.find((x) => x.id === state.notes[`${noteKey(g, o)}#kind`]);
  const ways = k ? clothWays(k.id) : [];
  if (!ways.length) return null; // a cloth still to be chosen: nothing to show yet
  const way = ways.find((w) => w.id === state.notes[`${noteKey(g, o)}#way`]) ?? ways[0];
  return { kind: 'cloth', key: way.id, id: way.id, name: `${k.name}, ${way.name.toLowerCase()}`, option: o, way: way.id };
}

/** The collection of the cabin's leather (camelia, lux, alcantara...), chosen or not its color. */
export function cabinCard(state) {
  return selected(state, group('upholstery'))[0]?.finishes ?? leatherCards()[0]?.card;
}
/** Whether a part may take a leather of this collection: the cabin's own, or any for the free parts. */
export const cardAllowed = (state, id, card) => Boolean(partById[id]?.free) || card === cabinCard(state);
/** What a part was given: a leather, the cabin's cloth, leather in place of the cloth ("follow"), or null.
 *  A color of another collection on a part bound to the cabin's (the cabin moved to another) is set aside. */
export function partChoice(state, id) {
  const ref = state.parts?.[id];
  if (ref === 'cloth') return partById[id]?.cloth ? { kind: 'cloth' } : null;
  if (ref === 'leather') return partById[id]?.cloth ? { kind: 'follow' } : null;
  const c = leatherRef(ref);
  return c && cardAllowed(state, id, c.card) ? c : null;
}
/**
 * What a part is dressed in: its own choice, the cabin's cloth where it goes by default (seat centers and door
 * panels, once a cloth is chosen), or what the part it belongs to wears. own: decided on this very part.
 */
export function partMaterial(state, id, depth = 0) {
  const p = partById[id];
  if (!p || depth > 4) return null;
  const c = partChoice(state, id);
  const cloth = p.cloth ? cabinCloth(state) : null;
  if (c?.kind === 'leather') return { ...c, own: true };
  if (cloth && c?.kind !== 'follow') return { ...cloth, own: true, byDefault: !c };
  const up = p.from ? partLeather(state, p.from, depth + 1) : cabinLeather(state);
  return up ? { ...up, own: false, byDefault: false } : null;
}
/** The leather a part wears, or would wear under its cloth: what the parts that follow it take (a cloth stays
 *  on the part it was laid on: the armrests follow the leather of the door panels, not their cloth). */
export function partLeather(state, id, depth = 0) {
  const p = partById[id];
  if (!p || depth > 4) return null;
  const c = partChoice(state, id);
  if (c?.kind === 'leather') return c;
  return p.from ? partLeather(state, p.from, depth + 1) : cabinLeather(state);
}
/** Gives a part a leather ("card/color"), the cloth ('cloth'), leather in place of the cloth ('leather'), or nothing (null). */
export function setPart(state, id, ref) {
  state.parts = state.parts ?? {};
  const p = partById[id];
  if (!p) return;
  if (ref === null || ref === '' || ref === undefined) delete state.parts[id];
  else if (((ref === 'cloth' || ref === 'leather') && p.cloth) || (leatherRef(ref) && cardAllowed(state, id, leatherRef(ref).card))) state.parts[id] = ref;
}
/** The color of the cabin as rendered while no leather color is chosen yet (the model's starting interior), as css. */
export function cabinStartColor(state) {
  const m = model(state);
  const [L, cc] = (m.render?.interior ?? '').split('-');
  const c = cabinTints.eff[m.render?.model]?.[L]?.[cc];
  return c ? `rgb(${c.map((v) => Math.round(v * 255)).join(',')})` : '';
}
/** Whether any part is dressed apart. */
export const partsCount = (state) => LEATHER_PARTS.filter((p) => partChoice(state, p.id)).length;

// ------------------------------------------------------------------ colors in families
// A card of a hundred colors is read by families: light, brown, red, green, blue, grey and black, and the rest.
export const FAMILIES = [['light', 'Light'], ['brown', 'Brown'], ['red', 'Red'], ['green', 'Green'], ['blue', 'Blue'], ['grey', 'Grey'], ['other', 'Other']];
const familyCache = new Map();
/** The family of a color of a card, from its measured color (cabinTints) or the color of its swatch. */
export function familyOf(card, item) {
  const key = `${card}/${item.id}`;
  if (familyCache.has(key)) return familyCache.get(key);
  let rgb = cabinTints.tgt[key];
  if (!rgb && card === 'stitching' && cabinParts?.threads?.[item.id]) rgb = cabinParts.threads[item.id].map((v) => v / 255);
  if (!rgb && item.rgb) rgb = item.rgb.match(/\d+/g)?.slice(0, 3).map((v) => Number(v) / 255);
  let fam = 'other';
  if (rgb) {
    const [L, a, b] = labOf(rgb);
    const c = Math.hypot(a, b);
    const h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
    if (L > 78 && c < 22) fam = 'light';
    else if (c < 9 || L < 18) fam = 'grey';
    else if (h >= 20 && h < 80 && L < 78) fam = L > 62 && c < 30 ? 'light' : 'brown';
    else if (h < 20 || h >= 345) fam = 'red';
    else if (h >= 80 && h < 105) fam = L > 70 ? 'light' : 'brown';
    else if (h >= 105 && h < 200) fam = 'green';
    else if (h >= 200 && h < 290) fam = 'blue';
  }
  familyCache.set(key, fam);
  return fam;
}

/** The parts dressed apart, as lines of the configuration. A leather of the cabin's own collection, or its
 *  cloth, is part of what is already chosen; a leather of another collection is quoted by the atelier. */
function partLines(state, g) {
  const out = [];
  const cabin = cabinLeather(state);
  const home = selected(state, group('upholstery'))[0]?.finishes;
  // "Seats, leather": told apart from the lines of the seats themselves and of the headliner
  const line = (p, name, finish, type, what = 'leather') => ({ group: { ...g, title: `${p.name}, ${what}` }, option: { id: p.id, name }, finish, needsFinish: false, note: '', price: { type }, covered: null, part: p.id });
  for (const p of LEATHER_PARTS) {
    const c = partChoice(state, p.id);
    if (!c) continue;
    if (c.kind === 'leather') {
      if (cabin && c.key === cabin.key && !p.from) continue; // the same as the cabin: nothing apart
      out.push(line(p, c.name, c.item, c.card === home ? 'included' : 'request'));
    } else if (cabinCloth(state)) {
      if (c.kind === 'cloth') out.push(line(p, cabinCloth(state).name, null, 'included', 'cloth'));
      else {
        const up = p.from ? partLeather(state, p.from) : cabin;
        out.push(line(p, up ? up.name : 'Leather', up ? up.item : null, 'included'));
      }
    }
  }
  return out;
}

const labOf = ([r, g, b]) => {
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};
function nearest(table, rgb) {
  const t = labOf(rgb);
  let best = null;
  let bd = Infinity;
  for (const [k, c] of Object.entries(table)) {
    const l = labOf(c);
    const d = Math.hypot(l[0] - t[0], l[1] - t[1], l[2] - t[2]);
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}

/**
 * The steps that dress a cabin view part by part, for the Studio's engine (assets/js/cabin.js), after the
 * cabin's own leather and before the steering wheel: { key, w, h, passes } or null when nothing is apart.
 *   a leather   the rendering nearest to its color, moved to it, inside the mask of the part ("delta")
 *   a cloth     woven by the Studio, laid on each piece of the part on its plane in perspective, at its real
 *               size, with the folds and light of the picture ("tinta")
 *   the paint   the painted undersides of the armrests take the color of the body
 *   the thread  the seams of the pleats in the color of the stitching card
 */
export function cabinPasses(state, cam) {
  const m = model(state);
  const view = cabinParts?.views[m.render?.model]?.[cam];
  if (!view || !group('parts')?.models.includes(state.model)) return null;
  const car = m.render.model;
  const eff = cabinTints.eff[car];
  const dir = view.dir;
  const shade = `assets/img/renders/${car}/int/${view.shade}_${cam}.webp`;
  const cabin = cabinLeather(state);
  const passes = [];
  const pick = (mat) => {
    let L = mat.leather;
    let cc = nearest(eff[L], mat.rgb);
    // the darker Alcantara and Dinamica were rendered lighter than the leather: start from the leather picture
    if (L === 'L4' && cabinParts.onLeather.includes(cc)) { L = 'L1'; cc = nearest(eff.L1, mat.rgb); }
    return { src: `assets/img/renders/${car}/int/${L}-${cc}_${cam}.webp`, map: `assets/img/cabin-tint/${car}/${L}_${cam}.webp`, from: eff[L][cc] };
  };
  for (const z of view.zones) {
    const mask = dir + z.mask;
    if (z.after) continue; // colored after the patches, below
    if (z.zone === 'vernice') {
      const pg = paintGroup(state);
      const shadeOf = finishCard('paint').items.find((i) => i.id === state.fin[pg.id]);
      const rgb = shadeOf?.rgb?.match(/\d+/g)?.map((v) => Number(v) / 255);
      // the armrests' painted undersides: left as rendered in the model's own starting paint
      if (rgb && shadeOf.id !== m.defaults['paint@finish']) passes.push({ id: `paint:${shadeOf.id}`, mode: 'tinta', src: shade, yrefFrom: shade, yrefMask: mask, mask, color: rgb });
      continue;
    }
    if (z.zone === 'cuciture') {
      const sg = group('stitching');
      const so = sg && sg.models.includes(state.model) ? selected(state, sg)[0] : null;
      const thread = so?.finishes === 'stitching' ? cabinParts.threads[state.fin[sg.id]] : null;
      if (thread) passes.push({ id: `thread:${state.fin[sg.id]}`, mode: 'tinta', src: shade, yrefFrom: shade, yrefMask: mask, mask, color: thread.map((v) => v / 255) });
      continue;
    }
    if (z.zone === 'jewelry') {
      // the metal finish of the car: its pieces taken from the renderings, their leather edge in the cabin's
      const metal = selected(state, group('metal'))[0]?.render?.trimMetal ?? '02';
      const finish = selected(state, group('metal-finish'))[0]?.render?.trimFinish ?? 'GL';
      const t = view.trim?.[`FR${metal}-${finish}`];
      if (t && `FR${metal}-${finish}` !== view.trimStd) {
        const from = eff[t.L]?.[t.cc];
        const to = cabin?.rgb ?? eff[m.render.interior.split('-')[0]]?.[m.render.interior.split('-')[1]];
        passes.push({ id: `trim:${metal}-${finish}`, mode: 'scambio', src: dir + t.src, ...(from && to ? { map: `assets/img/cabin-tint/${car}/${t.L}_${cam}.webp`, scale: cabinTints.bScale, from, to } : {}) });
      }
      continue;
    }
    if (z.zone === 'volante') {
      // the rim of the rendering's own wheel, last over the parts, in its leather, as the Studio paints it: the
      // dashboard, door and floor masks reach a few pixels onto it, and those pixels came from the rendering
      // of their own leather (a light outline around the rim, owner 7 Dec 2026). The Totem Design and the Bespoke
      // are laid over the dashboard view afterwards (app.js), so there the rim is left to them.
      if (!passes.length) continue;
      const swg = group('steering-wheel');
      const swo = swg && swg.models.includes(state.model) ? selected(state, swg)[0] : null;
      if (cam === 'C6' && swo && swo.id !== 'indy') continue;
      const swf = swo ? finishOf(state, swg, swo) : null;
      const [L, cc] = m.render.interior.split('-');
      const rim = (swf && leatherRef(`${swo.finishes}/${swf.id}`)) || cabin || { key: 'rendered', leather: L, rgb: eff?.[L]?.[cc] };
      if (rim.rgb) passes.push({ id: `rim:${rim.key}`, mode: 'delta', ...pick(rim), scale: cabinTints.bScale, to: rim.rgb, mask });
      continue;
    }
    const p = partByZone[z.zone];
    if (!p || p.metal) continue; // the steering wheel has its own way (app.js, tinted)
    const mat = partMaterial(state, p.id);
    if (!mat) continue;
    // a part drawn inside another one (the seat centers inside the seats) is painted only when decided apart
    if (z.inside && !mat.own) continue;
    // what is already there: the part it lies in (the seats under their centers), else the cabin's leather
    const under = z.inside && p.from ? partMaterial(state, p.from) : cabin;
    if (mat.key === under?.key) continue;
    if (mat.kind === 'leather') {
      if (!mat.rgb) continue;
      passes.push({ id: `${p.id}:${mat.key}`, mode: 'delta', ...pick(mat), scale: cabinTints.bScale, to: mat.rgb, mask });
      continue;
    }
    const cloth = materialeTessuto(mat.id);
    if (!cloth) continue;
    const base = { mode: 'tinta', src: shade, yrefFrom: shade, yrefMask: mask, color: cloth.rgb.map((v) => v / 255), esposizione: z.exposure, gamma: 0.95, cap: 1.4, spec: 0.2, tile: { url: cloth.trama.file, specchio: false } };
    if (!z.planes?.length) { passes.push({ id: `${p.id}:${mat.key}`, ...base, tile: undefined, mask }); continue; }
    z.planes.forEach((pl, i) => {
      const q = pl.quad;
      const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
      const cmW = Array.isArray(pl.cm) ? pl.cm[0] : pl.cm ?? 40;
      const cmH = Array.isArray(pl.cm) ? pl.cm[1] : cmW * (len(q[0], q[3]) + len(q[1], q[2])) / (len(q[0], q[1]) + len(q[3], q[2]));
      passes.push({ id: `${p.id}:${mat.key}:${i}`, ...base, mask: dir + pl.mask, box: pl.box, H: quadToUnit(q), rep: [cmW / cloth.trama.cm, cmH / cloth.trama.cm] });
    });
  }
  // the chrome gear knob mirrors the seat around it: taken from the rendering in that seat's leather (a cloth
  // gives no sharp reflection: then the seat's leather), so it no longer keeps the starting brown on its edge
  if (view.knob && passes.length) {
    const kp = partByZone[view.knob.zone];
    const km = kp ? partLeather(state, kp.id) : null;
    if (km?.kind === 'leather' && km.rgb && km.key !== cabin?.key) passes.push({ id: `knob:${km.key}`, mode: 'delta', ...pick(km), scale: cabinTints.bScale, to: km.rgb, mask: dir + view.knob.mask });
  }
  // the patches of the client files over everything (the tunnel without the lever, the door pocket); then what
  // lies on them takes its color: the pocket, in the material of its part (the door panels unless chosen apart)
  const last = view.patches?.at(-1);
  for (const pt of view.patches ?? []) passes.push({ id: `patch:${pt.src}`, mode: 'scambio', src: dir + pt.src });
  for (const z of view.zones.filter((x) => x.after)) {
    const p = partByZone[z.zone];
    const mat = p ? partMaterial(state, p.id) : null;
    const rendered = m.render.interior.split('-');
    const rgb = mat?.kind === 'leather' ? mat.rgb : mat ? materialeTessuto(mat.id)?.rgb.map((v) => v / 255) : (cabin?.rgb ?? eff[rendered[0]]?.[rendered[1]]);
    if (!rgb) continue;
    const mask = dir + z.mask;
    passes.push({ id: `${p?.id ?? z.zone}:${mat?.key ?? 'cabin'}`, mode: 'tinta', shadePrev: true, yrefFrom: last ? dir + last.src : mask, yrefMask: mask, mask, color: rgb, esposizione: 1.5 });
  }
  if (!passes.length) return null;
  return { key: passes.map((x) => x.id).join('+'), w: view.w, h: view.h, passes };
}

// ------------------------------------------------------------------ prices
const money = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
export const euro = (n) => `€ ${money.format(n)}`;

export function priceLabel(price) {
  switch (price.type) {
    case 'fixed': return euro(price.amount);
    case 'from': return `from ${euro(price.amount)}`;
    case 'request': return 'On request';
    case 'included': return 'Included';
    case 'nosurcharge': return 'No surcharge';
    default: return 'Standard';
  }
}

/** Every choice of the configuration in catalogue order, with its price. */
export function lines(state) {
  const out = [];
  for (const g of visibleGroups(state)) {
    if (g.virtual) { out.push(...partLines(state, g)); continue; }
    for (const o of selected(state, g)) {
      const covered = includedBy(state, o);
      out.push({
        group: g,
        option: o,
        finish: finishOf(state, g, o),
        needsFinish: Boolean(o.finishes) && !o.finishesOptional && !finishOf(state, g, o),
        note: [o.kinds?.find((k) => k.id === state.notes[`${noteKey(g, o)}#kind`])?.name, state.notes[noteKey(g, o)]?.trim()].filter(Boolean).join(': '),
        price: covered ? { type: 'included' } : o.price,
        covered,
      });
    }
  }
  return out;
}

export function totals(state) {
  const m = model(state);
  let options = 0;
  let hasFrom = false;
  let requests = 0;
  for (const l of lines(state)) {
    if (l.price.type === 'fixed') options += l.price.amount;
    else if (l.price.type === 'from') { options += l.price.amount; hasFrom = true; }
    else if (l.price.type === 'request') requests += 1;
  }
  return { base: m.basePrice, options, total: m.basePrice + options, hasFrom, requests };
}

export function totalLabel(t) {
  return `${t.hasFrom ? 'from ' : ''}${euro(t.total)}`;
}

// ------------------------------------------------------------------ renderings
/** Merged rendering codes of the current choices, or null when the model has no renderings. */
export function renderSpec(state) {
  const m = model(state);
  if (!m.render) return null;
  if (m.render.studio) return studioSpec(state, m);
  const [leather0, colour0] = m.render.interior.split('-');
  const r = { trimMetal: '02', trimFinish: 'GL', cfe: '0', cfeFinish: '3', cfi: '0', cfiFinish: '3', rims: 'R1', tyres: 'T1', badge: 'Q4', brakes: 'gtm', caliper: 'BR1-1', leather: leather0 };
  const notes = [];
  let colour = colour0;
  let tintKey = null; // the catalogue color the cabin is painted in
  for (const g of visibleGroups(state)) {
    for (const o of selected(state, g)) {
      Object.assign(r, o.render);
      if (o.renderNote) notes.push(o.renderNote);
      // the cabin takes the rendered color nearest to the chosen one
      // (or, for the darker Alcantara and Dinamica, the leather picture of that color: "L1-23")
      if (o.render?.leather && state.fin[g.id]) {
        const key = `${o.finishes}/${state.fin[g.id]}`;
        const c = cabinColors[key] ?? colour0;
        if (c.includes('-')) [r.leather, colour] = c.split('-');
        else colour = c;
        if (cabinTints.tgt[key]) tintKey = key;
      }
    }
  }
  // The body keeps the last catalogue shade even while a bespoke paint is selected.
  const pg = paintGroup(state);
  const shade = finishCard('paint').items.find((i) => i.id === state.fin[pg.id]) ?? finishCard('paint').items[0];
  if (!selected(state, pg)[0]?.finishes) notes.push(`Shown in ${shade.name}.`);

  const cfe = r.cfe === '0' ? 'CFE0-0' : `CFE${r.cfe}-${r.cfeFinish}`;
  const cfi = r.cfi === '0' ? 'CFI0-0' : `CFI${r.cfi}-${r.cfiFinish}`;
  const brakes = r.brakes === 'gtm' ? r.caliper : r.brakes;
  const interior = `${r.leather}-${colour}`;
  const trimDefault = r.trimMetal === '02' && r.trimFinish === 'GL';
  const outsideDefault = trimDefault && cfe === 'CFE0-0' && r.rims === 'R1' && r.tyres === 'T1' && r.badge === 'Q4' && brakes === 'BR1-1';
  const insideDefault = interior === m.render.interior && cfi === 'CFI0-0';
  const code = [m.render.model, shade.render.paint, r.badge, `FR${r.trimMetal}-${r.trimFinish}`, cfe, r.rims, r.tyres, brakes, interior, 'FX', cfi].join('_');
  const dir = `assets/img/renders/${m.render.model}`;
  // the windows: the renderings all show the same smoked glass (the service has no code for the tint), so the
  // other tints are laid on them through a mask of the windows (_tools/make_glass_masks.py)
  const tg = group('tint');
  const glassKind = tg && tg.models.includes(state.model) ? selected(state, tg)[0]?.id ?? null : null;
  // mirrored pictures: the outside by paint; the cabin by leather and color
  const cabinKey = interior; // both models have every leather mirrored locally
  return {
    notes,
    /** Address of one view, and the mirrored picture to fall back on. */
    view(cam) {
      const inside = cam === 'C6' || cam === 'C7';
      const fallback = inside ? `${dir}/int/${cabinKey}_${cam}.webp` : `${dir}/${shade.render.paint}_${cam}.webp`;
      // the parts dressed apart, and the cloths (cabinPasses); the metal finish and the paint of the cabin are
      // among them, laid on the mirrored picture, so the cabin is composed here, at once, and asks the rendering
      // service only for the interior carbon (owner, 7 Dec 2026: a choice took a second or more to show)
      const parts = inside ? cabinPasses(state, cam) : null;
      const exact = inside
        ? cfi === 'CFI0-0' && (Boolean(parts) || (trimDefault && cabinKey === interior && shade.id === m.defaults['paint@finish']))
        : outsideDefault && insideDefault;
      const remote = CONFIG.remoteRenders && !exact ? `${CONFIG.renderBase}${code}_${cam}.webp` : null;
      // the cabin moved from the rendered color to the one chosen: out = render + B * (target - rendered)
      const eff = cabinTints.eff[m.render.model]?.[r.leather]?.[colour];
      // the steering wheel chosen, on the dashboard view: the Indy is the rendering's own (its rim in the
      // leather chosen for it), the Totem Design and the Bespoke are laid over it (_tools/make_cabin_wheels.py)
      const swg = group('steering-wheel');
      const swo = swg && swg.models.includes(state.model) ? selected(state, swg)[0] : null;
      const swf = swo ? finishOf(state, swg, swo) : null;
      // its leather follows the interior until a color of its own is chosen (owner, 25 Nov 2026)
      const to = tintKey ? cabinTints.tgt[tintKey] : null;
      const rimTo = (swf ? cabinTints.tgt[`${swo.finishes}/${swf.id}`] ?? null : null) ?? to ?? eff ?? null;
      const wheel = cam === 'C6' && swo && (swo.id !== 'indy' || rimTo)
        ? { kind: swo.id, rimTo, extras: m.render.model === 'ME', susp: m.render.model === 'ME' && selected(state, group('suspension'))[0]?.id === 'electronic' }
        : null;
      const tint = inside && eff && (to || wheel || parts)
        ? { map: `assets/img/cabin-tint/${m.render.model}/${r.leather}_${cam}.webp`, from: eff, to, scale: cabinTints.bScale, wheel, parts,
            key: [tintKey, wheel?.kind, swf?.id, wheel?.extras ? 'x' : '', wheel?.susp ? 's' : '', parts?.key ?? ''].join('|') }
        : null;
      const glass = !inside && glassKind && glassKind !== 'fume'
        ? { glass: { map: `assets/img/glass/${m.render.model}/${cam}.png`, kind: glassKind }, key: `glass|${glassKind}` }
        : null;
      return { cam, src: remote ?? fallback, fallback, inside, tint: tint ?? glass };
    },
  };
}

/** "#927d63" or "rgb(146,125,99)" as 0..1 */
function rgbOf(c) {
  if (!c) return null;
  if (c.startsWith('#')) { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255); }
  const v = c.match(/[\d.]+/g);
  return v ? v.slice(0, 3).map((x) => Number(x) / 255) : null;
}

/**
 * The GT Super SP, on the views of the Studio render (owner, 30 Nov 2026): each view is its picture and the
 * masks of its parts; the paint, the metal finish and the leather chosen are laid on them by the Studio's
 * engine in the browser (cabin.js), as the Studio does for its own SP. Parts without a choice keep the picture.
 */
function studioSpec(state, m) {
  const notes = [];
  const cams = m.render.cams;
  const paints = finishCard('paint').items;
  const pg = group('sp-paint');
  const picked = paints.find((i) => i.id === state.fin[pg.id]);
  const shade = picked ?? paints.find((i) => i.id === m.defaults['sp-paint@finish']) ?? paints[0];
  if (!picked) notes.push(`Shown in ${shade.name}.`);
  const metal = rgbOf(selected(state, group('sp-metal'))[0]?.swatch?.rgb);
  const ug = group('sp-upholstery');
  const uo = selected(state, ug)[0];
  const leather = uo?.finishes && state.fin[ug.id] ? cabinTints.tgt[`${uo.finishes}/${state.fin[ug.id]}`] ?? null : null;
  const insideNotes = selected(state, group('sp-seats'))[0]?.id === 'dolcevita' ? ['Shown with the Corsa seat.'] : [];
  // the dashboard and the rim of the wheel follow the leather, as one piece with it (the Studio's views of 7 Dec 2026
  // part them as plancia_alta, plancia_bassa and volante; before, they were in pelle)
  const color = { vernice: rgbOf(shade.rgb), metalli_esterni: metal, metalli: metal, sedili: leather, panchetta: leather, pelle: leather, porte: leather, plancia_alta: leather, plancia_bassa: leather, volante: leather };
  // the carbon, inside and out, in the weave chosen (tiles drawn by _tools/make_sp_weaves.py) under its lacquer:
  // glossy keeps the highlights of the render, satin softens them. A bespoke carbon is shown in the classic twill.
  const weaveOf = (gid) => {
    const id = selected(state, group(gid))[0]?.id;
    return ['gt', 'wave'].includes(id) ? id : 'twill';
  };
  const satin = selected(state, group('sp-carbon-lacquer'))[0]?.id === 'satin';
  const lacquer = satin ? { gamma: 0.95, cap: 1.35, spec: 0.25 } : { gamma: 1, cap: 1.8, spec: 1 };
  const weave = { carbonio_interno: weaveOf('sp-carbon-int'), minigonne: weaveOf('sp-carbon-ext'), estrattore: weaveOf('sp-carbon-ext') };
  const TILE_CM = 9; // a tile of the weave, 24 tows across, on the car
  return {
    notes,
    insideNotes,
    view(asked) {
      const cam = fitCam(state, asked);
      const v = spViews?.views[cam];
      const inside = cams.in.includes(cam);
      if (!v) return { cam, src: '', fallback: '', inside, tint: null };
      const base = v.dir + 'base.webp';
      const passes = [];
      for (const z of v.zones) {
        const mask = v.dir + z.mask;
        if (weave[z.part] && !z.inside) {
          const k = 1 / ((z.pxcm ?? v.pxcm ?? 10) * TILE_CM), a = ((z.axis ?? 0) * Math.PI) / 180;
          const c = Math.cos(a) * k, s = Math.sin(a) * k;
          passes.push({ mode: 'tinta', src: base, yrefFrom: base, yrefMask: mask, mask, color: [0.17, 0.17, 0.18], ...lacquer,
            tile: { url: `assets/img/sp/weave/${weave[z.part]}.png`, specchio: false }, H: [c, s, 0, -s, c, 0, 0, 0, 1], rep: [1, 1] });
          continue;
        }
        const c = color[z.part];
        if (!c || z.inside) continue;
        if (z.mode === 'lucida') passes.push({ mode: 'lucida', src: base, map: v.dir + z.light, scale: z.scale ?? 1, color: c, mask });
        else passes.push({ mode: 'tinta', src: base, yrefFrom: base, yrefMask: mask, mask, color: c, esposizione: z.exposure, ...(z.grey ? { gamma: 1.05, cap: 1.45, spec: 1 } : {}) });
      }
      const key = `sp|${cam}|${passes.map((x) => `${x.tile?.url ?? ''}${x.spec ?? ''}${x.color.map((n) => n.toFixed(3)).join(',')}`).join('|')}`;
      return { cam, src: base, fallback: base, inside, tint: passes.length ? { sp: true, parts: { w: v.w, h: v.h, passes }, key } : null };
    },
  };
}

// ------------------------------------------------------------------ link
const b64 = {
  to: (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  from: (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))),
};

/** Only what differs from the model's starting specification goes in the link. */
export function encode(state) {
  const base = defaultState(state.model);
  const d = { s: {}, f: {}, n: {}, p: {} };
  for (const [k, v] of Object.entries(state.sel)) if (JSON.stringify(v) !== JSON.stringify(base.sel[k])) d.s[k] = v;
  for (const [k, v] of Object.entries(state.fin)) if (v !== base.fin[k]) d.f[k] = v;
  for (const [k, v] of Object.entries(state.notes)) if (v?.trim()) d.n[k] = v.trim();
  d.p = { ...(state.parts ?? {}) };
  for (const k of ['s', 'f', 'n', 'p']) if (!Object.keys(d[k]).length) delete d[k];
  return Object.keys(d).length ? b64.to(JSON.stringify(d)) : '';
}

export function decode(modelId, token) {
  const state = defaultState(modelId);
  if (!token) return state;
  try {
    const d = JSON.parse(b64.from(token));
    for (const [gid, v] of Object.entries(d.s ?? {})) {
      const g = group(gid);
      if (!g || !g.models.includes(modelId)) continue;
      if (g.multi) state.sel[gid] = (Array.isArray(v) ? v : []).filter((id) => g.byId[id]);
      else if (g.byId[v]) state.sel[gid] = v;
    }
    for (const [gid, v] of Object.entries(d.f ?? {})) {
      const g = group(gid);
      if (g && typeof v === 'string') state.fin[gid] = v;
    }
    for (const [k, v] of Object.entries(d.n ?? {})) if (typeof v === 'string') state.notes[k] = v.slice(0, 600);
    if (group('parts')?.models.includes(modelId)) for (const [k, v] of Object.entries(d.p ?? {})) setPart(state, k, v);
    settle(state);
  } catch {
    /* a damaged link opens the starting specification */
  }
  return state;
}

export function linkFor(state) {
  const url = new URL(location.href);
  url.search = `?model=${state.model}`;
  const token = encode(state);
  url.hash = `c=${token}`;
  return url.toString();
}

/** Reads a pasted link (or bare token) back into { model, token }. */
export function parseLink(text) {
  try {
    const url = new URL(text.trim(), location.href);
    const modelId = url.searchParams.get('model');
    const token = (url.hash.match(/c=([\w-]+)/) || [])[1] || '';
    if (catalogue.modelById[modelId]) return { model: modelId, token };
  } catch {
    /* not a link */
  }
  return null;
}

// ------------------------------------------------------------------ configurations kept
// The configuration in progress, its code and its saving live in saved.js.
// earlier versions kept the last configuration without asking: that is cleared once
try { localStorage.removeItem('totem-configurator'); } catch { /* storage unavailable */ }
