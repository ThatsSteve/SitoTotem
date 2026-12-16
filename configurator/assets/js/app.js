// Interface of the configurator: the choice of the car, then a guided path of
// steps over a full-page stage, the summary and the enquiry.
// Rules and prices live in store.js.
import { CONFIG } from './config.js';
import * as S from './store.js';
import * as SV from './saved.js';
import { configurationPdf, download } from './pdf.js';
import { paintParts, partsDrawn, partAt, prepareHits, camFor, glowOf } from './cabin.js';
import { miniatura } from './studio/textures.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const main = $('#main');
const live = $('#live');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const say = (text) => { live.textContent = ''; requestAnimationFrame(() => { live.textContent = text; }); };
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
// the side-by-side layout; the same condition is written in app.css
const wide = matchMedia('(min-width: 1000px), (orientation: landscape) and (min-width: 640px) and (max-height: 540px)');
const smooth = () => (reducedMotion.matches ? 'auto' : 'smooth');

const DISCLAIMER = 'Totem Automobili Srl is not sponsored, associated, approved, endorsed nor, in any way, affiliated with Alfa Romeo & Stellantis SPA.';
const VIEWS = [
  ['C1', 'Front three-quarter'],
  ['C2', 'Side'],
  ['C3', 'Rear three-quarter'],
  ['C0', 'Front'],
  ['C4', 'Rear'],
  ['C5', 'From above'],
  ['C6', 'Dashboard'],
  ['C7', 'Seats'],
  ['C8', 'Cockpit'], // the GT Super SP only: its cabin from the open door (_tools/sp_crop.py)
];
const INSIDE = ['C6', 'C7', 'C8'];
// 16 Dec 2026 (owner: "in some views the control widens and moves the arrow"): every name of the car's views stands,
// unseen, in the same cell as the one shown, so the control is always as wide as the longest and the arrows stay still
const viewNamesHtml = (m) => `<span class="vn-all" aria-hidden="true">${VIEWS.map(([c, n]) => `<i>${m.render?.names?.[c] ?? n}</i>`).join('')}</span>`;
// the four corners opening out, and closing in
const ICON_EXPAND = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_COLLAPSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10h-6V4M14 10l7-7M4 14h6v6M10 14l-7 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// photographs whose leather can be painted in the color chosen (masks made by _tools/make_masks.py)
const TINTED = new Set(['cat/r5-sw-indy', 'cat/r5-sw-design']);
const OUTSIDE = ['C1', 'C2', 'C3', 'C0', 'C4', 'C5'];
// the views of the car in hand (the GT Super SP has three: store.js camsOf)
const outs = () => (state ? S.camsOf(state).out : OUTSIDE);
const ins = () => (state ? S.camsOf(state).in : INSIDE);
// the names of the steps on the rail
const SHORT = { paint: 'Paint', exterior: 'Exterior', carbon: 'Carbon', leather: 'Leather', seats: 'Seats', cockpit: 'Cockpit', chassis: 'Chassis', engine: 'Engine', sound: 'Sound', extras: 'Extras', individual: 'Individual' };

// Said while the left changes from the car to the photographs and back.
const LINES = [
  'You are giving shape to an Italian icon.',
  'Coach-built elegance, drawn around one owner.',
  'Stitched by hand, machined from billet, made once.',
  'An icon reborn, one decision at a time.',
];

let state = null; // the configuration
// look: 'car' or 'photos' when the visitor asked for one of them, else what suits the group; shot: the photograph shown;
// last: the option chosen last in the open group, whose photographs the left shows
const ui = { step: null, open: null, cam: 'C1', intro: false, look: null, shot: null, last: null };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const loaded = (src) => new Promise((r) => { const i = new Image(); i.onload = i.onerror = () => r(); i.src = src; });

// ================================================================== pictures
function photo(id, { sizes, cls = '', alt = '', eager = false }) {
  const p = S.photoSizes[id];
  const base = `assets/img/photo/${id}`;
  const width = (long) => (p.w >= p.h ? long : Math.round((long * p.w) / p.h));
  const [a, b] = p.s;
  return `<img class="${cls}" src="${base}-${a}.webp" srcset="${base}-${a}.webp ${width(a)}w, ${base}-${b}.webp ${width(b)}w" sizes="${sizes}" width="${p.w}" height="${p.h}" alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
}
const photoSmall = (id) => `assets/img/photo/${id}-${S.photoSizes[id].s[0]}.webp`;
const chapterOf = (id) => S.catalogue.chapters.find((c) => c.id === id);

// ================================================================== routing
function route() {
  const params = new URLSearchParams(location.search);
  const code = SV.asCode(params.get('c'));
  if (code) return openCode(code);
  const m = S.catalogue.modelById[params.get('model')];
  if (m && !m.enquiryOnly && !m.noSetups && !location.hash.startsWith('#c=')) {
    // a new configuration starts from the setups
    state = null;
    renderSetups(m);
  } else if (m && !m.enquiryOnly) {
    const token = (location.hash.match(/c=([\w-]+)/) || [])[1] || '';
    state = S.decode(m.id, token);
    const first = S.steps(state)[0];
    Object.assign(ui, { step: first.id, open: first.groups[0].id, cam: m.render?.start ?? first.groups[0].camera ?? 'C1', intro: true, look: null, shot: null, last: null });
    renderConfigurator(Boolean(token));
  } else {
    state = null;
    renderHome();
  }
}

/** A configuration code: asked of the server, then opened as its long link would open it. */
async function openCode(code) {
  const r = await SV.open(code);
  const m = r && S.catalogue.modelById[r.model];
  if (!m || m.enquiryOnly) {
    history.replaceState(null, '', './');
    route();
    const box = $('.resume');
    if (box) {
      box.open = true;
      $('#resume-link').value = code;
      const err = $('#resume-error');
      err.textContent = 'This code is unknown, or its draft has expired after 30 days without changes.';
      err.hidden = false;
    }
    return;
  }
  const mine = SV.draftOf(m.id);
  SV.remember(m.id, r.token, { code, kind: r.kind, codeToken: r.token, expiresAt: r.expiresAt, editKey: mine?.code === code ? mine.editKey : undefined });
  history.replaceState(null, '', `?model=${m.id}#c=${r.token}`);
  route();
}

function go(url) {
  // 15 Dec 2026 (owner: "the back arrow of the browser must take me back to the site I came from, not one step back
  // inside the configurator"): the screens of the configurator take the place of one another in the history, they do
  // not pile up in it; going back inside the configurator is done with its own controls
  const run = () => { history.replaceState(null, '', url); route(); scrollTo(0, 0); };
  // the transition waits for the photograph of the car to be ready in its new place
  if (document.startViewTransition && !reducedMotion.matches) document.startViewTransition(run);
  else run();
  main.focus({ preventScroll: true });
}

function sync() {
  history.replaceState(null, '', S.linkFor(state));
  // the configuration in progress stays in this browser for 30 days (saved.js)
  SV.remember(state.model, S.encode(state));
}
/** The link to give: the short one when this configuration has a code, the long one otherwise. */
function linkNow() {
  const d = SV.draftOf(state.model);
  return d?.code && d.codeToken === S.encode(state) ? SV.shortLink(d.code) : S.linkFor(state);
}

addEventListener('popstate', route);

/**
 * "Back to the website": the page of the site the visitor came from (a model page, say), kept for the visit; else the
 * home of the site. Works with the configurator in a folder of the site or on a domain of its own (CONFIG.back, CONFIG.site).
 */
(function backLink() {
  const link = $('#head-back');
  if (!link) return;
  const here = new URL('./', location.href);
  const inFolder = here.pathname.replace(/\/$/, '').split('/').filter(Boolean).length > 0;
  const home = CONFIG.back || (inFolder ? new URL('../', here).href : CONFIG.site);
  let from = '';
  try { from = sessionStorage.getItem('totem-from') || ''; } catch { /* private mode */ }
  try {
    const ref = document.referrer ? new URL(document.referrer) : null;
    const siteHost = new URL(CONFIG.site).host.replace(/^www\./, '');
    const ofSite = ref && (ref.origin === location.origin || ref.host.replace(/^www\./, '') === siteHost);
    if (ofSite && !ref.href.startsWith(here.href)) { from = ref.href; try { sessionStorage.setItem('totem-from', from); } catch { /* private mode */ } }
  } catch { /* no referrer */ }
  link.href = from || home;
})();
document.addEventListener('click', (e) => {
  if (e.metaKey || e.ctrlKey) return;
  const home = e.target.closest('[data-home]');
  if (home) { e.preventDefault(); return go('./'); }
  const car = e.target.closest('a[data-model]');
  if (car) { e.preventDefault(); return go(car.getAttribute('href')); }
  // the choice of the car: a name in the header, or an arrow
  const named = e.target.closest('[data-pick]');
  if (named && $('.pick')) { e.preventDefault(); return pickCar(Number(named.dataset.pick)); }
  const step = e.target.closest('[data-pick-step]');
  if (step && $('.pick')) return pickCar(pick + Number(step.dataset.pickStep), Number(step.dataset.pickStep));
  const to = e.target.closest('[data-goto]');
  if (to) {
    e.preventDefault();
    return $(`#${to.dataset.goto}`)?.scrollIntoView({ behavior: smooth(), block: 'start' });
  }
  const shot = e.target.closest('[data-film-at]');
  if (shot) return openPhotos(film, Number(shot.dataset.filmAt));
  const contact = e.target.closest('[data-contact]');
  if (contact) openContact(contact.dataset.contact);
});

// ================================================================== home
const heroSet = (id) => `assets/img/hero/${id}-800.webp 800w, assets/img/hero/${id}-1600.webp 1600w`;


const pairs = (list) => list.reduce((rows, x, i) => (i % 2 ? rows[rows.length - 1].push(x) : rows.push([x]), rows), []);
const heroPath = (id, w) => `assets/img/hero/${id}-${w}.webp`;
const homeCars = () => [...S.catalogue.models.filter((m) => !m.enquiryOnly), ...S.catalogue.models.filter((m) => m.enquiryOnly)];
/** The photographs of a car where it is chosen: the car first, then its cabin and details. */
const homeShots = (id) => {
  const m = S.catalogue.modelById[id];
  return [{ id: m.hero.wide, w: m.hero.size[0], h: m.hero.size[1] }, ...m.gallery].map((p) => ({ ...p, name: m.name, small: heroPath(p.id, 800), large: heroPath(p.id, 1600) }));
};

// ------------------------------------------------------------------ the choice of the car
/**
 * The first page is a selection screen, as in a driving game held to the brand's sobriety (owner, 7 Dec 2026):
 * one car at a time on a dark stage, its picture whole (select_cutouts.py), its emblem written large and in
 * perspective behind it (the backdrop mask, select_assets.py, lets the car stand in front of the letters), its
 * figures with bars measured on the range, the price and the way in. The arrows, a swipe, the keys left and right
 * and the names in the header move from car to car: the car leaves on one side and the next drives in from the other.
 */
let select = {}; // where the car lies in each picture (assets/img/select/select.json)
const loadSelect = () => fetch('assets/img/select/select.json').then((r) => r.json()).then((j) => { select = j; }).catch(() => {});
const shortName = (m) => m.name.replace(/^Totem\s+/, '');
const wordOf = (id) => (id === 't12' ? 'assets/img/brand/t12.svg' : `assets/img/select/name-${id}.webp`);
/** A figure as a number, to count up to: "740 hp" gives 740, "7,800 rpm" 7800; words and times give none. */
const figure = (v) => { const n = /^(?:over\s+)?([\d,]+)\s*(?:hp|nm|rpm)$/i.exec(String(v).trim()); return n ? Number(n[1].replace(/,/g, '')) : null; };
const chevron = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="${d < 0 ? 'M15 4.5 7.5 12l7.5 7.5' : 'M9 4.5l7.5 7.5L9 19.5'}" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>`;
let pick = 0; // the car on the stage
let pickAt = 0; // when it last changed, so one swipe moves one car

// under the car only its figures move, counting up as it arrives: no bars (owner, 8 Dec 2026, evening)
function pickInfo(m) {
  const spec = ([k, v]) => {
    const n = figure(v);
    return `<div><dt>${esc(k)}</dt><dd${n ? ` data-count="${n}"` : ''}>${esc(v).replace(/(\d) (hp|Nm|rpm)$/, '$1\u00a0$2')}</dd></div>`;
  };
  return `
    <h2 class="pick-name"><img src="${m.logo}" alt="${esc(m.name)}"></h2>
    <dl class="pick-specs">${(m.specs ?? []).map(spec).join('')}</dl>
    <div class="pick-buy">
      <p class="pick-price">${m.basePrice ? `From ${S.euro(m.basePrice)}<span>Excluding VAT</span>` : 'Price on request'}</p>
      ${m.enquiryOnly
        ? `<button type="button" class="btn btn-solid pick-go" data-contact="${m.id}">Enquire</button>`
        : `<a class="btn btn-solid pick-go" href="?model=${m.id}" data-model="${m.id}">Configure</a>`}
    </div>`;
}

/**
 * More of the car on the stage, under it: its photographs side by side in rows as wide as the page, each whole at its
 * own proportions, one thin line of 4 px between them (owner, 8 Dec 2026: "non lasciare spazi tra un'immagine e
 * l'altra, mettile a fianco ben impaginate in base alla risoluzione dello schermo", "risparmiare spazio verticale").
 * The rows are chosen for the width of the screen: of every way of cutting the photographs into rows, in their order,
 * the one whose rows come nearest to the heights wanted (the first row taller, as an opening), none taller than the
 * window. A touch opens them full screen. The picture already on the stage is left out (the T12's rendering).
 */
let film = [];
const ON_STAGE = { t12: 'src-t12r-front-wide' }; // the same render as the T12's on the stage
const FOLIO_GAP = 4; // the line between the photographs (--s1)
function folioRows(shots, width, screen) {
  const phone = width < 700;
  const want = (i) => screen * (i === 0 ? (phone ? 0.34 : 0.72) : (phone ? 0.3 : 0.5)); // the height wanted for row i
  const most = screen * 0.86;
  const n = shots.length;
  let best = null;
  for (let cuts = 0; cuts < 1 << (n - 1); cuts++) { // every way of cutting n photographs into rows, in order
    const rows = [[shots[0]]];
    for (let k = 1; k < n; k++) (cuts >> (k - 1)) & 1 ? rows.push([shots[k]]) : rows.at(-1).push(shots[k]);
    let cost = 0;
    rows.forEach((r, i) => {
      const h = (width - FOLIO_GAP * (r.length - 1)) / r.reduce((sum, p) => sum + p.w / p.h, 0);
      cost += ((h - want(i)) / want(i)) ** 2 + (h > most ? 100 : 0);
    });
    if (!best || cost < best.cost) best = { cost, rows };
  }
  return best.rows;
}
function pickMore(m) {
  const box = $('.pick-more');
  if (!box) return;
  film = homeShots(m.id).filter((p) => p.id !== ON_STAGE[m.id]);
  box.setAttribute('aria-label', `Photographs of the ${m.name}`);
  layFolio(true);
}
/** Lays the photographs out for the width of the page; again when the width changes. */
let folioWidth = 0;
function layFolio(force) {
  const box = $('.pick-more');
  if (!box || !film.length) return;
  const cs = getComputedStyle(box);
  const width = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  if (!force && Math.abs(width - folioWidth) < 2) return;
  folioWidth = width;
  const rows = folioRows(film, width, window.innerHeight);
  box.innerHTML = `<div class="folio">${rows.map((r) => {
    const h = (width - FOLIO_GAP * (r.length - 1)) / r.reduce((sum, p) => sum + p.w / p.h, 0);
    return `
    <div class="folio-row">${r.map((p) => {
      const i = film.indexOf(p);
      return `<button type="button" class="folio-shot" data-film-at="${i}" style="--ar:${(p.w / p.h).toFixed(4)}" aria-label="Open photograph ${i + 1} of ${film.length}">
        <img src="${p.small}" srcset="${heroSet(p.id)}" sizes="${Math.round(h * p.w / p.h)}px" width="${p.w}" height="${p.h}" alt="" loading="lazy" decoding="async">
      </button>`;
    }).join('')}</div>`;
  }).join('')}
  </div>`;
}
addEventListener('resize', () => { clearTimeout(layFolio.t); layFolio.t = setTimeout(() => layFolio(false), 150); });

/** The figures count up as the car arrives, the only movement of the strip under it. */
function countUp(box) {
  if (reducedMotion.matches || document.hidden) return;
  for (const dd of box.querySelectorAll('[data-count]')) {
    const end = Number(dd.dataset.count);
    const text = dd.textContent;
    const t0 = performance.now() + 180;
    const step = (t) => {
      const k = Math.max(0, Math.min(1, (t - t0) / 900));
      dd.textContent = k < 1 ? text.replace(/[\d,.]+/, Math.round(end * (1 - (1 - k) ** 3)).toLocaleString('en')) : text;
      if (k < 1 && dd.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

function pickCar(to, dir) {
  const cars = homeCars();
  to = ((to % cars.length) + cars.length) % cars.length;
  if (to === pick || !$('.pick')) return;
  dir = dir || (to > pick ? 1 : -1);
  const els = $$('.pick-car');
  const [out, inn] = [els[pick], els[to]];
  pick = to;
  pickAt = Date.now();
  for (const el of [out, inn]) el.style.setProperty('--dir', dir);
  out.dataset.state = 'out';
  out.setAttribute('aria-hidden', 'true');
  inn.dataset.state = 'in';
  inn.removeAttribute('aria-hidden');
  void inn.offsetWidth; // the car waits off stage, then drives in
  inn.dataset.state = 'on';
  clearTimeout(out.offTimer);
  out.offTimer = setTimeout(() => { if (out.dataset.state === 'out') out.dataset.state = 'off'; }, 1200);
  for (const a of $$('[data-pick]')) {
    if (Number(a.dataset.pick) === to) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
  }
  const m = cars[to];
  const info = $('.pick-info');
  info.innerHTML = pickInfo(m);
  countUp(info);
  pickMore(m);
  history.replaceState(null, '', `#car-${m.id}`);
}

function renderHome() {
  document.title = 'Configurator | Totem Automobili';
  document.body.dataset.view = 'home';
  delete document.body.dataset.tone;
  const cars = homeCars();
  const asked = cars.findIndex((m) => `#car-${m.id}` === location.hash);
  pick = asked >= 0 ? asked : Math.min(pick, cars.length - 1);
  // every car in the header by its own emblem, on phones too (owner, 7 Dec 2026)
  // 9 Dec 2026, night (owner: "the logos at the top are not right"): the cars by name, in the type of the house, upper
  // case as the names of the models are everywhere; on phones the T12 Series reads "T12"
  const label = (m) => m.name.replace(/^Totem /, '');
  $('#head-model').innerHTML = `<nav class="picks picks--names" aria-label="Cars">${cars.map((m, i) => `<a href="#car-${m.id}" data-pick="${i}" data-car="${m.id}"${i === pick ? ' aria-current="true"' : ''}><span class="pk-l">${esc(label(m))}</span>${m.id === 't12' ? '<span class="pk-s" aria-hidden="true">T12</span>' : ''}</a>`).join('')}</nav>`;
  const stageCar = (m, i) => {
    const s = select[m.id] ?? { w: 1600, h: 900, car: [0.1, 0.2, 0.9, 0.9] };
    const [x0, y0, x1, y1] = s.car;
    const base = `assets/img/select/${m.id}`;
    // 16 Dec 2026: the car taken out of the studio wall and the floor carried on beyond the picture
    // (tools/select_stage.py): the picture is wider and lower than its frame, app.css .pick-photo; the same outline
    // hides the foot of the emblem behind the roof. The SP and the T12 keep their own pictures
    const pic = s.full ? base : `${base}-s`;
    const url = (w) => `url('${new URL(`${base}-${s.full ? 'mask' : 'roof'}-${w}.png`, location.href).href}')`;
    return `
      <div class="pick-car${s.full ? ' is-full' : ''}" data-state="${i === pick ? 'on' : 'off'}" data-car="${m.id}"${i === pick ? '' : ' aria-hidden="true"'}
        style="--ar:${(s.w / s.h).toFixed(4)}; --cx:${((x0 + x1) / 2).toFixed(4)}; --cw:${(x1 - x0).toFixed(4)}; --top:${y0}; --bottom:${y1}; --mask-s:${url(800)}; --mask-l:${url(1600)}">
        <div class="pick-frame">
          <img class="pick-photo" src="${pic}-1600.webp" srcset="${pic}-800.webp 800w, ${pic}-1600.webp 1600w" sizes="(max-width: 699px) 130vw, 100vw" width="${s.w}" height="${s.h}" alt="${esc(m.name)}" decoding="async"${i === pick ? ' fetchpriority="high"' : ''}>
          <div class="pick-back"><img class="pick-word" src="${wordOf(m.id)}" alt=""></div>
        </div>
      </div>`;
  };

  main.className = 'home';
  main.innerHTML = `
    <h1 class="sr">Configure your Totem</h1>
    <section class="pick" aria-roledescription="carousel" aria-label="Choose your Totem">
      <div class="pick-stage">${cars.map(stageCar).join('')}</div>
      <button type="button" class="pick-arrow is-prev" data-pick-step="-1" aria-label="Previous car">${chevron(-1)}</button>
      <button type="button" class="pick-arrow is-next" data-pick-step="1" aria-label="Next car">${chevron(1)}</button>
      <div class="pick-info" aria-live="polite">${pickInfo(cars[pick])}</div>
    </section>
    <section class="pick-more"></section>
    <div class="home-foot">
      ${resumeHtml()}
      ${legal()}
    </div>`;
  pickMore(cars[pick]);
  countUp($('.pick-info'));

  // a swipe on the stage moves one car
  const stage = $('.pick-stage');
  let from = null;
  stage.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY }; });
  stage.addEventListener('pointerup', (e) => {
    if (!from) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    from = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) pickCar(pick + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
  });
  stage.addEventListener('pointercancel', () => { from = null; });

  resumeForm();
}
/** The form that opens a saved configuration by its code or link (the choice of the car, and the setups). */
const resumeHtml = (label = 'Open a saved configuration') => `
      <details class="resume">
        <summary>${label}</summary>
        <form id="resume-form" novalidate>
          <label for="resume-link">Enter its code, or paste its link</label>
          <div class="field-row">
            <input id="resume-link" name="link" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="resume-error">
            <button class="btn" type="submit">Open</button>
          </div>
          <p class="field-error" id="resume-error" hidden>Enter the code of twelve letters and digits written on the PDF, or the link of the configuration.</p>
        </form>
      </details>`;
function resumeForm() {
  $('#resume-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('#resume-link').value;
    let code = SV.asCode(text);
    try { code ??= SV.asCode(new URL(text.trim(), location.href).searchParams.get('c')); } catch { /* not a link */ }
    const found = code ? null : S.parseLink(text);
    const ok = Boolean(code) || (Boolean(found) && !S.catalogue.modelById[found.model].enquiryOnly);
    const err = $('#resume-error');
    err.textContent = 'Enter the code of twelve letters and digits written on the PDF, or the link of the configuration.';
    err.hidden = ok;
    $('#resume-link').setAttribute('aria-invalid', String(!ok));
    if (code) go(`?c=${code}`);
    else if (ok) go(`?model=${found.model}${found.token ? `#c=${found.token}` : ''}`);
  });
}
// the keys left and right move from car to car, when no field is being written in
document.addEventListener('keydown', (e) => {
  if (document.body.dataset.view !== 'home' || e.altKey || e.metaKey || e.ctrlKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
  if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
  e.preventDefault();
  const d = e.key === 'ArrowRight' ? 1 : -1;
  pickCar(pick + d, d);
});

/** The privacy notice of the site: beside the configurator while it lives in a folder of the site, else on the site. */
const privacyUrl = () => {
  const here = new URL('./', location.href);
  const inFolder = here.pathname.replace(/\/$/, '').split('/').filter(Boolean).length > 0;
  return inFolder ? new URL('../privacy.html', here).href : `${CONFIG.site.replace(/\/$/, '')}/privacy.html`;
};
// 15 Dec 2026, third round (owner: "the notes at the foot, such as the configuration kept in this browser, must go:
// they mean nothing to a client and may raise unfounded doubts; keep only what viewing the site strictly asks, very
// little text"). Three things stay: what the prices and the pictures are (price indication, pictures that do not
// bind), the non-affiliation notice (mandatory, brand rules) and the way to the privacy notice of the site, which is
// where anything about data belongs.
function legal() {
  return `
    <footer class="legal">
      <p>Prices in euro, excluding VAT. Renderings and colors are indicative.</p>
      <p>${DISCLAIMER}</p>
      <p><a href="${privacyUrl()}">Privacy</a></p>
    </footer>`;
}

// ================================================================== setups
/**
 * Before the studio: how the car will be driven. A photograph of the car fills the screen; over it the
 * question, and four panes of glass, each with its own button in view: first the starting specification,
 * with no options, then the three setups.
 */
function renderSetups(m) {
  document.title = `${m.name} | Totem configurator`;
  document.body.dataset.view = 'setup';
  delete document.body.dataset.tone;
  $('#head-model').innerHTML = `<img class="head-car" src="${m.logo}" alt="${esc(m.name)}"><a href="./" data-home>All models</a>`;
  const base = S.defaultState(m.id);
  const changed = (st) => S.visibleGroups(st).filter((g) => JSON.stringify(st.sel[g.id]) !== JSON.stringify(base.sel[g.id]));
  const ways = [{ p: S.catalogue.setupOwn, st: base, own: true }, ...S.catalogue.setups.map((p) => ({ p, st: S.setupState(m.id, p) }))];
  const card = ({ p, st, own }, i) => {
    const groups = changed(st).sort((a, b) => ((p.keys ?? []).indexOf(a.id) + 1 || 99) - ((p.keys ?? []).indexOf(b.id) + 1 || 99));
    const named = groups.slice(0, 3).map((g) => [g.title, S.selected(st, g).map((o) => o.name).join(', ')]);
    return `
      <article class="sx-card${own ? ' sx-own' : ''}" style="--n:${i}">
        <h2 class="sx-name">${esc(p.name)}</h2>
        <p class="sx-line">${esc(p.line)}</p>
        ${named.length ? `<dl class="sx-keys">${named.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
        <div class="sx-foot">
          <p class="sx-price">${esc(S.totalLabel(S.totals(st)))}<span>${groups.length ? `${groups.length} choices made for you` : 'No options yet'}</span></p>
          <a class="btn btn-solid sx-go" href="?model=${m.id}#c=${S.encode(st)}" data-model="${m.id}" aria-label="Begin: ${esc(p.name)}">Begin</a>
        </div>
      </article>`;
  };
  const kept = SV.draftOf(m.id)?.token;
  // 14 Dec 2026 (owner: "no photograph behind the GT Super and the Electric: the emblem, then the title How will you
  // drive, under it Begin from the starting specification, centred, with the way to start from a configuration
  // already made; the section on carbon")
  // 15 Dec 2026 (owner: the title speaks of the character of the car, not of how it is driven; under it one single
  // sentence, to begin here or from a saved configuration)
  main.className = 'setups setups--c';
  main.innerHTML = `
    <div class="sx-head">
      <img class="sx-emb" src="${m.logo}" alt="${esc(m.name)}">
      <h1 class="sx-title rise-words" aria-label="Choose its character"><span aria-hidden="true">${risingWords('Choose its character')}</span></h1>
      <p class="sx-lead">Begin from one of these four${kept ? `, <a class="sx-in" href="?model=${m.id}#c=${kept}" data-model="${m.id}"><span>continue where you left off</span></a>` : ''}, or <button type="button" class="sx-in" data-resume-open aria-expanded="false"><span>open a saved configuration</span></button></p>
      <div class="sx-ways">
        ${resumeHtml('Open a saved configuration')}
      </div>
    </div>
    </div>
    <div class="sx-list">
      ${card(ways[0], 0)}
      ${ways.slice(1).map((w, i) => card(w, i + 1)).join('')}
    </div>`;
  resumeForm();
  // the sentence under the title opens the field for the code or link
  $('[data-resume-open]').addEventListener('click', (e) => {
    const box = $('.setups .resume');
    box.open = !box.open;
    e.currentTarget.setAttribute('aria-expanded', String(box.open));
    if (box.open) $('#resume-link').focus();
  });
}

// ================================================================== configurator
const stepList = () => S.steps(state);
const curStep = () => stepList().find((s) => s.id === ui.step) ?? stepList()[0];

function renderConfigurator(quick = false) {
  const m = S.model(state);
  document.title = `${m.name} | Totem configurator`;
  document.body.dataset.view = 'configurator';
  $('#head-model').innerHTML = `<img class="head-car" src="${m.logo}" alt="${esc(m.name)}"><a href="./" data-home>All models</a>`;
  main.className = 'conf';
  main.removeAttribute('data-immersive');
  main.innerHTML = `
    <h1 class="sr">${esc(m.name)}, configurator</h1>
    <div class="read" id="read"></div>
    <section class="stage" id="stage" aria-label="The car">
      <div class="stage-mid" id="mid">
        <div class="stage-pic" id="pic"><div class="plate"><img class="plate-img" alt="" width="1600" height="900" decoding="async"><img class="plate-emb" alt="" aria-hidden="true" width="1600" height="900"><img class="plate-img" alt="" width="1600" height="900" decoding="async"><img class="plate-emb" alt="" aria-hidden="true" width="1600" height="900"></div><canvas class="part-glow" id="part-glow" width="800" height="450" aria-hidden="true"></canvas><p class="part-tip" id="part-tip" hidden></p></div>
        <div class="shot" id="shot"></div>
        <button type="button" class="stage-grow" data-act="grow" aria-label="Show the car larger" title="Show the car larger">${ICON_EXPAND}</button>
      </div>
      <div class="veil carbon" id="veil" aria-hidden="true">
        <img src="assets/img/brand/totem-wordmark-white.svg" width="703" height="58" alt="">
        <p id="veil-line"></p>
        <span class="load-track"><i></i></span>
      </div>
      <p class="stage-note" id="stage-note"></p>
      <button type="button" class="stage-hint" id="stage-hint" hidden></button>
      <p class="stage-tip" id="stage-tip" hidden></p>
      <div class="now" id="now">
        <span class="now-sw" id="now-sw" aria-hidden="true"></span>
        <p class="now-text"><span class="now-side" id="now-side"></span><strong id="now-name"></strong></p>
        <span class="now-price" id="now-price"></span>
      </div>
      <div class="viewbar" id="viewbar">
        <img class="bar-car" src="${m.logo}" alt="${esc(m.name)}">
        <div class="seg" role="group" aria-label="What is shown">
          <button type="button" data-side="out" data-l="Exterior">Exterior</button>
          <button type="button" data-side="in" data-l="Cabin">Cabin</button>
        </div>
        <div class="stepper" role="group" aria-label="Views">
          <button type="button" data-cam-step="-1" aria-label="Previous view"><span aria-hidden="true">‹</span></button>
          <p class="view-name"><span id="view-name" aria-live="polite"></span>${viewNamesHtml(m)}<i class="busy" aria-hidden="true"></i></p>
          <button type="button" data-cam-step="1" aria-label="Next view"><span aria-hidden="true">›</span></button>
        </div>
        <button type="button" class="immerse" data-act="immerse" aria-pressed="false" aria-label="Full view" title="Full view">${ICON_EXPAND}</button>
      </div>
    </section>
    <aside class="panel" id="panel" aria-label="Your configuration">
      <nav class="rail" id="rail" aria-label="Steps of the configuration"><div class="rail-in" id="rail-in"></div></nav>
      <div class="atelier" id="atelier"></div>
      <div class="panel-scroll" id="body"></div>
      <div class="bar" id="bar">
        <button type="button" class="total" data-act="summary">
          <span class="bar-label">Total, excl. VAT</span>
          <strong id="bar-figure"></strong>
          <span class="bar-req" id="bar-req"></span>
        </button>
        <p class="bar-step" id="bar-step"></p>
        <button type="button" class="round" data-act="back" id="nav-back" aria-label="Previous step"><span aria-hidden="true">‹</span></button>
        <button type="button" class="btn btn-solid" data-act="next" id="nav-next">Next</button>
      </div>
    </aside>

    <div class="gate carbon" id="gate" role="status">
      <img class="gate-logo" src="${m.logo}" alt="${esc(m.name)}">
      <p>${LINES[0]}</p>
      <span class="load-track" aria-hidden="true"><i></i></span>
    </div>`;
  veilSeen = false;
  shownTotal = S.totals(state).total;
  stageWatch.disconnect();
  stageWatch.observe($('#stage'));
  spreadWatch.disconnect();
  spreadWatch.observe($('#shot'));
  // the rail fades only on the side where more steps wait, so the first and the last are never veiled
  const rail = $('#rail-in');
  rail.addEventListener('scroll', () => railEdges(rail), { passive: true });
  picHand = null;
  dock();
  renderPanel(0);
  renderBar();
  renderStage(true);
  openStudio(quick);
}

// stacked layout: the rail stays just under the picture, whatever the picture's height
const stageWatch = new ResizeObserver(([entry]) => main.style.setProperty('--stage-h', `${Math.round(entry.contentRect.height)}px`));

/**
 * Phones held upright, for one hand (owner, 15 Dec 2026): what is only read goes to the top, what is operated to the
 * foot. The same controls change place, they are not written twice: the total and the step number move from the bar
 * at the foot to a strip at the top (#read); the controls of the view (Exterior / Cabin, the arrows with the name of
 * the view, the button that enlarges the car) move from the stage into the bar at the foot, above "Next". On wide
 * screens and on phones held sideways everything is where renderConfigurator() wrote it.
 */
function dock() {
  const read = $('#read');
  const bar = $('#bar');
  const viewbar = $('#viewbar');
  const stage = $('#stage');
  if (!read || !bar || !viewbar || !stage) return;
  const total = $('.total', main);
  const step = $('#bar-step');
  if (wide.matches) {
    if (viewbar.parentElement !== stage) stage.append(viewbar);
    if (total.parentElement !== bar) bar.prepend(total, step);
    main.classList.remove('is-compact');
  } else {
    if (total.parentElement !== read) read.append(total, step);
    if (viewbar.parentElement !== bar) bar.prepend(viewbar);
    main.removeAttribute('data-immersive');
  }
  growLabel();
}
/** The button that enlarges the car says what it will do: on phones it makes the picture larger or smaller, on wide
 *  screens it shows the car alone or brings the options back. */
function growLabel() {
  const b = $('.immerse');
  if (!b) return;
  const phone = !wide.matches;
  const on = !phone && main.hasAttribute('data-immersive');
  const small = phone && main.classList.contains('is-compact');
  const name = phone ? (small ? 'Show the car larger' : 'Show the car smaller') : (on ? 'Show the options' : 'Full view');
  b.setAttribute('aria-pressed', String(on));
  b.setAttribute('aria-label', name);
  b.title = name;
  b.innerHTML = (phone ? !small : on) ? ICON_COLLAPSE : ICON_EXPAND;
}

/** A short loading stands between the page of the cars and the studio; it lifts when the first rendering is ready. */
function openStudio(quick) {
  const gate = $('#gate');
  const view = S.renderSpec(state).view(ui.cam);
  const least = reducedMotion.matches || quick ? 0 : 350;
  const pictures = Promise.race([loaded(view.fallback), wait(1200)]);
  Promise.all([pictures, wait(least)]).then(() => {
    if (!gate.isConnected) return; // the visitor went back meanwhile
    ui.intro = false;
    gate.classList.add('is-gone');
    main.classList.add('is-arriving');
    renderStage();
    $('#step-title')?.focus({ preventScroll: true });
    say(`${S.model(state).name}. ${curStep().title}.`);
    setTimeout(() => { gate.remove(); main.classList.remove('is-arriving'); }, reducedMotion.matches ? 0 : 700);
  });
}

/** The side of the car a group is seen on: 'in' (the cabin) or 'out'. */
const sideOf = (g) => (g.camera ? (INSIDE.includes(g.camera) ? 'in' : 'out') : g.chapter === 'interior' ? 'in' : 'out');
/** Whether a group changes the rendering (and not only photographs). */
const rendered = (g) => Boolean(g.camera) || g.virtual || g.options.some((o) => o.render || o.finishes === 'paint');
let nudgeTimer = 0;
const NUDGE = false;
/** After a choice seen on the other side of the car: a button on the stage to go and look, for a few seconds. */
function nudge(g) {
  const b = $('#stage-hint');
  if (!b) return;
  clearTimeout(nudgeTimer);
  // no button any more (owner, 30 Nov 2026, night): whoever chooses an option of the cabin while looking at the
  // outside knows where it is and goes to see it when they want
  if (!NUDGE) { b.hidden = true; return; }
  const side = sideOf(g);
  const here = INSIDE.includes(ui.cam) ? 'in' : 'out';
  if (!rendered(g) || side === here || curStep().atelier || main.dataset.mode !== 'render') { b.hidden = true; return; }
  b.dataset.nudge = side;
  b.innerHTML = `<span>${esc(g.title)}, ${side === 'in' ? 'in the cabin' : 'on the exterior'}</span><strong>See it</strong>`;
  b.hidden = false;
  nudgeTimer = setTimeout(() => { b.hidden = true; }, 6000);
}
/** Where the car is looked at from, for a group of options. */
function aim(g) {
  if (g.camera) ui.cam = g.camera;
  else if (g.chapter === 'interior') { if (!INSIDE.includes(ui.cam)) ui.cam = ins()[0]; } else if (INSIDE.includes(ui.cam) && g.chapter !== 'carbon' && g.chapter !== 'individual') ui.cam = outs()[0];
}

/** The option whose photographs the left shows: the one chosen last in the group, else the one selected. */
function lookedAt(g) {
  const picked = S.selected(state, g);
  return picked.find((o) => o.id === ui.last) ?? picked[picked.length - 1] ?? null;
}

/**
 * The spread of a group: one photograph per alternative (options sharing a picture share its place), each
 * with its name, its price and whether it is chosen; the group's own photographs when no option has one;
 * nothing for groups the rendering shows.
 */
function spreadOf(g) {
  if (g.camera) return [];
  const picked = S.selected(state, g).map((o) => o.id);
  const byPhoto = new Map();
  for (const o of g.options) {
    if (!o.photo) continue;
    if (!byPhoto.has(o.photo)) byPhoto.set(o.photo, []);
    byPhoto.get(o.photo).push(o);
  }
  const items = [...byPhoto].map(([id, opts]) => {
    const on = opts.find((o) => picked.includes(o.id) || S.includedBy(state, o));
    const o = on ?? opts[0];
    const covered = S.includedBy(state, o);
    return { id, name: o.name, opt: o, on: Boolean(on), off: !on && Boolean(S.blocked(state, g, o)), price: covered ? 'Included' : S.priceLabel(o.price) };
  });
  if (items.length) return items;
  return (g.photos ?? []).map((id) => ({ id, name: g.title, opt: null, on: false, off: false, price: '' }));
}

// ------------------------------------------------------------------ the panel: one step, or the contents
function groupSummary(g) {
  if (g.virtual) { const n = S.partsCount(state); return n ? `${n} ${n === 1 ? 'part' : 'parts'} dressed apart` : 'As the cabin'; }
  const picked = S.selected(state, g);
  if (!picked.length) return '';
  return picked.map((o) => {
    const f = S.finishOf(state, g, o);
    return f ? `${o.name}, ${f.name}` : o.name;
  }).join(', ');
}

function stepExtras(step) {
  let sum = 0;
  let from = false;
  let req = false;
  for (const g of step.groups) {
    // the parts dressed apart cost nothing by themselves; a leather of another collection is quoted
    if (g.virtual) { if (S.lines(state).some((l) => l.part && l.price.type === 'request')) req = true; continue; }
    for (const o of S.selected(state, g)) {
      if (S.includedBy(state, o)) continue;
      if (o.price.type === 'fixed') sum += o.price.amount;
      else if (o.price.type === 'from') { sum += o.price.amount; from = true; } else if (o.price.type === 'request') req = true;
    }
  }
  if (sum) return `${from ? 'from ' : ''}${S.euro(sum)}${req ? ' + on request' : ''}`;
  return req ? 'On request' : '';
}

function renderRail() {
  const list = stepList();
  const cur = curStep().id;
  const i = list.findIndex((x) => x.id === cur);
  // where the configuration stands, always in sight at the foot of the screen
  const where = $('#bar-step');
  if (where) { where.textContent = `${i + 1} / ${list.length}`; where.setAttribute('aria-label', `Step ${i + 1} of ${list.length}`); }
  // phones: the line under the total fills as the steps go by (app.css, .read)
  main.style.setProperty('--at', ((i + 1) / list.length).toFixed(4));
  const box = $('#rail-in');
  box.innerHTML = list.map((x) => `<button type="button" data-step="${x.id}"${x.id === cur ? ' aria-current="step"' : ''} title="${esc(x.title)}">${esc(SHORT[x.id] ?? x.title)}</button>`).join('');
  const on = $('[aria-current]', box);
  // the step in hand in the middle of the rail, whole, never under the fading edges
  const left = on.getBoundingClientRect().left - box.getBoundingClientRect().left + box.scrollLeft;
  box.scrollTo({ left: left - (box.clientWidth - on.offsetWidth) / 2, behavior: smooth() });
  railEdges(box);
  $('#nav-back').disabled = i === 0;
  $('#nav-next').textContent = i === list.length - 1 ? 'Review' : 'Next';
}

function railEdges(box) {
  box.toggleAttribute('data-start', box.scrollLeft < 4);
  box.toggleAttribute('data-end', box.scrollLeft + box.clientWidth > box.scrollWidth - 4);
}

/** dir: 1 forward, -1 back, 0 in place (no entrance). */
function renderPanel(dir = 0) {
  const step = curStep();
  const body = $('#body');
  const page = $('#atelier');
  // the steps of the atelier have pages of their own: the car steps aside, the panel takes the screen
  main.dataset.place = step.atelier ? 'atelier' : 'studio';
  if (step.atelier) {
    const keep = dir === 0 ? page.scrollTop : 0;
    body.innerHTML = '';
    page.innerHTML = atelierHtml(step, dir);
    page.dataset.step = step.id;
    page.style.removeProperty('--bg');
    page.scrollTop = keep;
  } else {
    page.innerHTML = '';
    const keep = dir === 0 ? body.scrollTop : 0;
    body.innerHTML = stepHtml(dir);
    body.scrollTop = keep;
  }
  renderRail();
}

// ================================================================== the atelier
/** The opening photographs of an atelier page. */
const stepPicsOf = (step) => (S.catalogue.stepPicsModel?.[S.model(state).id]?.[step.id] ?? S.catalogue.stepPics?.[step.id] ?? []).filter((id) => S.photoSizes[id]);

/** A second photograph under the opening one, whole and across the page (the extras: every car under its cover). */
function belowHtml(step) {
  const id = S.catalogue.stepBelow?.[step.id];
  const p = id && S.photoSizes[id];
  return p ? `<figure class="at-below" style="--ar:${(p.w / p.h).toFixed(4)}"><button type="button" class="at-below-pic" data-atfig="${id}" data-name="${esc(step.title)}" aria-label="Every Totem under its own cover, full screen">${photo(id, { sizes: '100vw', alt: 'Totem cars under their Goodwool covers in a garden courtyard' })}</button></figure>` : '';
}

/**
 * A reel of photographs, large and whole, side by side at one height: it runs past the edge of the page
 * and slides (touch, trackpad or the two arrows); each opens full screen. from: the index of the first
 * in its list (the first photograph of a page already stands behind it, so it is left out of the reel).
 * key says where they come from when one is opened: "step", or the id of a group.
 */
function bandHtml(ids, key, cls = '', from = 0) {
  const items = ids.slice(from).filter((id) => S.photoSizes[id]).map((id, i) => ({ id, k: i + from, n: i, ar: S.photoSizes[id].w / S.photoSizes[id].h }));
  if (!items.length) return '';
  return `
    <div class="at-reel-wrap ${cls}">
      <div class="at-reel" tabindex="0" aria-label="Photographs">${items.map((x) => `<button type="button" class="at-reel-pic" data-atpic="${key}:${x.k}" style="--ar:${x.ar.toFixed(4)}; --n:${x.n}" aria-label="Photograph ${x.n + 1}, full screen">${photo(x.id, { sizes: '(min-width: 1000px) 46vw, 80vw', alt: '', eager: x.n < 2 })}</button>`).join('')}</div>
      ${items.length > 1 ? `<div class="at-reel-go"><button type="button" class="round" data-reel="-1" aria-label="Previous photographs"><span aria-hidden="true">‹</span></button><button type="button" class="round" data-reel="1" aria-label="Next photographs"><span aria-hidden="true">›</span></button></div>` : ''}
    </div>`;
}

/** The title of an atelier page, word by word, so each word can rise into place. */
const risingWords = (text) => esc(text).split(' ').map((w, i) => `<span class="w" style="--i:${i}"><span>${w}</span></span>`).join(' ');

/** The address of a photograph at its larger size, absolute (it is used in style sheets). */
const photoUrl = (id) => new URL(`assets/img/photo/${id}-${S.photoSizes[id].s[1]}.webp`, location.href).href;

/** The photograph behind an atelier page: the first of its opening photographs, else of its options. */
function atelierBg(step) {
  const id = stepPicsOf(step)[0] ?? step.groups.flatMap((g) => [...g.options.map((o) => o.photo), ...(g.photos ?? [])]).find((x) => x && S.photoSizes[x]);
  return id ? `assets/img/photo/${id}-${S.photoSizes[id].s[1]}.webp` : '';
}

/** The srcset of a photograph, its two sizes. */
function srcsetOf(id) {
  const p = S.photoSizes[id];
  const width = (long) => (p.w >= p.h ? long : Math.round((long * p.w) / p.h));
  return p.s.map((w) => `assets/img/photo/${id}-${w}.webp ${width(w)}w`).join(', ');
}

/**
 * The opening of an atelier page (owner, 25 Nov 2026: no dimmed photograph behind the page): its photograph
 * whole and in full light, a wide one across the screen with the title on its foot, an upright one beside
 * the title; on phones the photograph first (an upright one where there is), then the title.
 */
const HERO_TRIO = 3;
function heroHtml(step, at, total) {
  const id = stepPicsOf(step)[0];
  const tall = S.catalogue.stepTall?.[step.id];
  const p = id && S.photoSizes[id];
  const wideOne = Boolean(p) && (p.w / p.h >= 1.2 || step.id === 'individual');
  // Individual opens on three photographs side by side across the screen, each whole: its first one alone is
  // upright and was cut and blurred to fill the width (owner, 30 Nov 2026, evening)
  const trio = step.id === 'individual' ? stepPicsOf(step).slice(0, HERO_TRIO) : [];
  if (trio.length === HERO_TRIO) {
    const ar = (x) => S.photoSizes[x].w / S.photoSizes[x].h;
    return `
    <header class="at-hero is-wide is-trio" style="--ar:${ar(trio[0]).toFixed(4)}">
      <div class="at-hero-pic at-trio">${trio.map((x) => `<span style="--ar:${ar(x).toFixed(4)}">${photo(x, { sizes: '(min-width: 900px) 40vw, 100vw', alt: '', eager: true })}</span>`).join('')}</div>
      <div class="at-intro">
        <h2 class="step-title at-title rise-words" id="step-title" tabindex="-1" aria-label="${esc(step.title)}"><span aria-hidden="true">${risingWords(step.title)}</span></h2>
      </div>
    </header>`;
  }
  const pic = p ? `
      <picture class="at-hero-pic"${wideOne ? ` style="--bg:url('${new URL(`assets/img/photo/${id}-${p.s[0]}.webp`, location.href).href}')"` : ''}>
        ${tall && S.photoSizes[tall] ? `<source media="(max-width: 699px)" srcset="${srcsetOf(tall)}" sizes="100vw">` : ''}
        ${photo(id, { sizes: wideOne ? '100vw' : '(min-width: 900px) 46vw, 100vw', alt: '', eager: true })}
      </picture>` : '';
  return `
    <header class="at-hero${wideOne ? ' is-wide' : ' is-side'}${tall ? ' has-tall' : ''}"${p ? ` style="--ar:${(p.w / p.h).toFixed(4)}"` : ''}>
      ${pic}
      <div class="at-intro">
        <h2 class="step-title at-title rise-words" id="step-title" tabindex="-1" aria-label="${esc(step.title)}"><span aria-hidden="true">${risingWords(step.title)}</span></h2>
      </div>
    </header>`;
}

/** Pages of the atelier that open straight on their choices, without the large opening photograph. */
const PLAIN_OPENING = new Set(['seats']);
function atelierHtml(step, dir) {
  const list = stepList();
  const at = list.findIndex((x) => x.id === step.id);
  const engine = step.groups.find((g) => g.id === 'engine');
  const plain = PLAIN_OPENING.has(step.id);
  return `
    <article class="at-page atp-${step.id}${dir ? ' is-entering' : ''}${plain ? ' is-plain' : ''}" style="--dir:${dir}">
      ${plain ? `<header class="at-hero is-plain"><div class="at-intro"><h2 class="step-title at-title" id="step-title" tabindex="-1">${esc(step.title)}</h2></div></header>` : heroHtml(step, at, list.length)}
      ${plain ? '' : belowHtml(step)}
      ${engine ? `<section class="sgroup at-group at-group-wide is-open" data-group="engine"><div id="opts-engine">${engineHtml(engine)}</div></section>` : ''}
      ${step.groups.filter((g) => g !== engine && !(SEAT_PARTS.has(g.id) && step.groups.some((x) => x.id === 'seats'))).map((g, i) => `
        <section class="sgroup at-group is-open${g.id === 'seats' ? ' at-group-stage' : ''}${g.feature ? ' at-feature' : ''}${i % 2 ? ' is-flip' : ''}" data-group="${g.id}"${g.feature ? ` style="--fbg:url('${photoUrl(g.feature.bg)}')"` : ''}>
          <div class="at-gbody" id="opts-${g.id}">${atelierBody(g)}</div>
        </section>`).join('')}
      ${at === list.length - 1 ? legal() : ''}
    </article>`;
}

/** The name of a group, its words, how many may be chosen and what it adds to the price. */
function groupHead(g) {
  const std = g.standardNote?.[S.model(state).id];
  // a group with alternatives that cost: the line of what it adds keeps its place before anything is chosen, so
  // choosing does not push the list down and scroll the photograph beside it (owner, 8 Dec 2026)
  const priced = g.options.some((o) => ['fixed', 'from', 'request'].includes(o.price?.type));
  return `
    <header class="at-ghead">
      <h3 class="at-gtitle">${esc(g.title)}</h3>
      ${g.intro ? `<p class="at-gintro">${esc(g.intro)}</p>` : ''}${std ? `<p class="at-gintro">${esc(std)}</p>` : ''}
      <p class="at-gmeta${priced ? ' is-priced' : ''}"><span class="at-gsum">Added <b data-sum-price="${g.id}">${esc(stepExtras({ groups: [g] }))}</b></span></p>
    </header>`;
}

/** The photograph a group shows: of the alternative just chosen, else of one chosen, else of the first that
 *  has one; a group told only by examples shows its single photograph, or none. */
function figureOf(g) {
  const has = (id) => Boolean(id && S.photoSizes[id]);
  if (ui.open === g.id && has(ui.shot) && g.options.some((o) => o.photo === ui.shot)) return ui.shot;
  const chosen = S.selected(state, g).find((o) => has(o.photo));
  if (chosen) return chosen.photo;
  const any = g.options.find((o) => has(o.photo));
  if (any) return any.photo;
  const own = (g.photos ?? []).filter(has);
  return own.length === 1 ? own[0] : null;
}

const figShown = {};
/** The photograph of a group, large, square cut and in full light, its name under it; a new one opens as
 *  the pictures of the site do (a reveal from the foot, the picture settling). */
function figureHtml(g, id) {
  const o = g.options.find((x) => x.photo === id);
  const name = o?.name ?? g.title;
  const fresh = Boolean(figShown[g.id]) && figShown[g.id] !== id;
  figShown[g.id] = id;
  const ps = S.photoSizes[id];
  const ar = ps ? (ps.w / ps.h).toFixed(4) : '0.8';
  return `
    <figure class="ox-fig${fresh ? ' is-new' : ''}">
      <button type="button" class="ox-fig-pic" style="--ar:${ar}" data-atfig="${id}" data-name="${esc(name)}" aria-label="${esc(name)}, full screen">${photo(id, { sizes: '(min-width: 1100px) 50vw, 100vw', alt: name })}</button>
    </figure>`;
}

/** Apple CarPlay, an addition to the vintage-look infotainment: a switch under it, not a third choice. */
function carplayHtml(g, on) {
  const cp = g.options.find((o) => o.id === 'carplay');
  const sc = g.options.find((o) => o.id === 'screen');
  const extra = cp.price.amount - sc.price.amount;
  return `
    <label class="ox ox-add${on ? ' is-on' : ''}">
      <input type="checkbox" data-carplay${on ? ' checked' : ''}>
      <span class="ox-text"><span class="ox-name">Apple CarPlay</span><span class="ox-desc">Added to the vintage-look infotainment.</span></span>
      <span class="ox-price">+ ${esc(S.euro(extra))}</span>
      <span class="ox-mark is-box" aria-hidden="true"></span>
    </label>`;
}

/**
 * The alternatives of a group, one under the other (owner, 25 Nov 2026), each a row to touch: its picture,
 * or for materials the material itself behind its name, what it is, its price, its mark; under a chosen
 * one its samples, colors and note.
 */
const PLAIN = new Set(['carbon-tint', 'exhaust-options', 'seat-shell']);
/**
 * Phones (owner, 15 Dec 2026): a group keeps no room for a photograph. The photograph of an option opens inside the
 * list, under the option just touched, and closes when another is touched; before any touch the step is only its
 * choices. ui.tapped says, group by group, which option is open; goStep() empties it. Wider screens keep the
 * photograph beside the list (figureHtml, sceneHtml).
 */
const narrow = matchMedia('(max-width: 999px)');
function inPicHtml(g, o) {
  const p = S.photoSizes[o.photo];
  return `
        <div class="ox-inpic"><div class="ox-inpic-in">
          <button type="button" class="ox-inpic-pic" style="--ar:${(p.w / p.h).toFixed(4)}" data-atfig="${o.photo}" data-name="${esc(o.name)}" aria-label="${esc(o.name)}, full screen">${photo(o.photo, { sizes: '100vw', alt: o.name, eager: true })}</button>
        </div></div>`;
}
function listHtml(g, { tex = false, thumbs = true, inpic = false } = {}) {
  const open = inpic && narrow.matches ? ui.tapped?.[g.id] : null;
  const type = g.multi ? 'checkbox' : 'radio';
  const picked = S.selected(state, g).map((o) => o.id);
  const carplay = g.id === 'infotainment' && picked.includes('carplay');
  // the option just chosen: what opens under it unfolds once (owner, 30 Nov 2026, night), then never again
  const fresh = ui.fresh?.startsWith(`${g.id}:`) ? ui.fresh : null;
  if (fresh) ui.fresh = null;
  const rows = g.options.filter((o) => !(g.id === 'infotainment' && o.id === 'carplay')).map((o) => {
    const on = picked.includes(o.id) || (carplay && o.id === 'screen');
    const covered = S.includedBy(state, o);
    const why = S.blocked(state, g, o);
    const texId = tex ? (o.tex ?? o.photo) : null;
    const t = texId && S.photoSizes[texId] ? ` style="--tex:url('${photoUrl(texId)}')"` : '';
    const thumb = thumbs && !t && o.photo && S.photoSizes[o.photo] ? `<span class="ox-thumb"><img src="${photoSmall(o.photo)}" alt="" loading="lazy" decoding="async"${o.thumbAt ? ` style="object-position:${o.thumbAt}"` : ''}></span>` : '';
    const sw = o.swatch ? `<span class="ox-sw${o.swatch.sheen ? ' chip-paint' : ''}" style="--c:${o.swatch.rgb}"></span>` : '';
    return `
      <div class="ox-item${on || covered ? ' is-on' : ''}${on && fresh === `${g.id}:${o.id}` ? ' is-fresh' : ''}">
        <label class="ox${t ? ' ox-tex' : ''}${on || covered ? ' is-on' : ''}${why ? ' is-off' : ''}"${t}>
          <input type="${type}" name="g-${g.id}" value="${o.id}" data-opt="${g.id}"${on || covered ? ' checked' : ''}${why || covered ? ' disabled' : ''}>
          ${thumb}${sw}
          <span class="ox-text"><span class="ox-name">${esc(o.name)}</span>${o.desc && !t ? `<span class="ox-desc">${esc(o.desc)}</span>` : ''}${why || covered ? `<span class="ox-why">${esc(why || covered)}</span>` : ''}</span>
          <span class="ox-price">${esc(covered ? 'Included' : S.priceLabel(o.price))}</span>
          ${on && o.finishes ? `<span class="ox-chev${ui.cardOpen?.[g.id] !== false ? ' is-open' : ''}" aria-hidden="true"></span>` : ''}
          <span class="ox-mark${g.multi ? ' is-box' : ''}" aria-hidden="true"></span>
        </label>
        ${open === o.id && o.photo && S.photoSizes[o.photo] ? inPicHtml(g, o) : ''}
        ${on && t && o.desc ? `<p class="ox-more-desc">${esc(o.desc)}</p>` : ''}
        ${on && g.id === 'fabric' && o.kinds ? clothWall(g) : ''}
        ${on && g.id === 'infotainment' && o.id === 'screen' ? carplayHtml(g, carplay) : ''}
        ${on ? optionMore(g, o) : ''}
      </div>`;
  }).join('');
  return `<div class="ox-list"${inpic ? ' data-inpic' : ''} role="${g.multi ? 'group' : 'radiogroup'}" aria-label="${esc(g.title)}">${rows}</div>`;
}

/** A group of the atelier: its photograph beside its alternatives, listed one under the other. */
/** Groups whose rows carry no thumbnail: the photograph beside them already shows the option chosen, and the
 *  small square cut it badly (owner, 26 Nov 2026: gear gate, linkage, air vents, footrests). */
const NO_THUMBS = new Set(['gate', 'linkage', 'comfort', 'seat-shell']);
function atelierBody(g) {
  if (g.id === 'engine') return engineHtml(g);
  if (g.id === 'seats') return seatsHtml(g);
  if (g.id === 'individual') return individualHtml(g);
  if (g.feature) return `${groupHead(g)}${featureHtml(g)}`;
  if (g.textured || g.id === 'fabric') return `<div class="ox-lay is-bare is-tex"><div class="ox-side">${groupHead(g)}${listHtml(g, { tex: true })}</div></div>`;
  if (g.scene) return sceneHtml(g);
  // a few plain choices stand one under the other at one width, as in the other groups (Carbon weave: two
  // columns of cards of different heights, owner 8 Dec 2026)
  if (PLAIN.has(g.id)) return `<div class="ox-lay is-bare is-plain${g.options.length <= 3 ? ' is-few' : ''}"><div class="ox-side">${groupHead(g)}${listHtml(g, { thumbs: false })}</div></div>`;
  const fig = figureOf(g);
  const examples = !fig && (g.photos ?? []).filter((id) => S.photoSizes[id]).length > 1 ? bandHtml(g.photos, g.id, 'at-examples') : '';
  return `
    <div class="ox-lay${fig ? '' : ' is-bare'}${g.options.length <= 3 ? ' is-few' : ''}">
      ${fig ? figureHtml(g, fig) : ''}
      <div class="ox-side">${groupHead(g)}${examples}${listHtml(g, { thumbs: !NO_THUMBS.has(g.id), inpic: Boolean(fig) })}${g.gallery ? bandHtml(g.gallery, `${g.id}~gallery`, 'at-examples') : ''}</div>
    </div>`;
}

/** The bespoke cloths of Fabric inserts, each with its colors: inside the option Bespoke fabric, once it is
 *  chosen (owner, 30 Nov 2026: it read as a section of its own and pushed Tailored materials far down). */
function clothWall(g) {
  const bes = g.options.find((o) => o.kinds);
  if (!bes) return '';
  const on = S.selected(state, g).some((o) => o === bes);
  const kind = on ? state.notes[`${S.noteKey(g, bes)}#kind`] : null;
  const way = on ? state.notes[`${S.noteKey(g, bes)}#way`] : null;
  const rows = bes.kinds.filter((k) => S.photoSizes[k.photo]).map((k) => {
    const ways = S.clothWays(k.id);
    const tiles = ways.length
      ? ways.map((w) => ({ v: `${k.id}|${w.id}`, name: w.name, tex: clothSwatch(w.id), on: kind === k.id && way === w.id }))
      : [{ v: `${k.id}|`, name: k.name, tex: photoUrl(k.photo), on: kind === k.id }];
    return `
      <div class="cw-row">
        <p class="cw-name">${esc(k.name)}</p>
        <div class="cw-tiles">${tiles.map((t) => `
          <label class="kind cw-tile${t.on ? ' is-on' : ''}" style="--tex:url('${t.tex}')">
            <input type="radio" name="cw-${g.id}" value="${esc(t.v)}" data-cloth="${g.id}"${t.on ? ' checked' : ''}>
            <span class="kind-name">${esc(t.name)}</span>
          </label>`).join('')}</div>
      </div>`;
  }).join('');
  return `<fieldset class="cw"><legend>Choose the cloth and its color</legend>${rows}</fieldset>`;
}

/** The engines, cut out of their pictures, side by side on a dark floor; the one chosen in full light. */
function engineHtml(g) {
  const picked = S.selected(state, g)[0]?.id;
  return `<div class="at-engine" role="radiogroup" aria-label="${esc(g.title)}">${g.options.map((o) => {
    const on = picked === o.id;
    const cuts = o.cutout ?? [];
    return `
      <label class="at-eng${on ? ' is-on' : ''}">
        <input type="radio" name="g-engine" value="${o.id}" data-opt="engine"${on ? ' checked' : ''}>
        <span class="at-eng-pic">${cuts.map((c) => `<img src="${c.src}" width="${c.w}" height="${c.h}" alt="${esc(o.name)}" decoding="async">`).join('')}</span>
        <span class="at-eng-cap">
          <strong>${esc(o.name)}</strong>
          <span class="at-eng-price">${esc(S.priceLabel(o.price))}</span>
          ${o.data ? `<span class="at-eng-data">${o.data.map(([k, v]) => `<span><b>${esc(v)}</b>${esc(k)}</span>`).join('')}</span>` : ''}
          <span class="at-eng-state">${on ? 'Chosen' : 'Choose'}</span>
        </span>
      </label>`;
  }).join('')}</div>`;
}

/** The seat pages' groups told inside the three seats, not apart. */
const SEAT_PARTS = new Set(['seat-trim', 'seat-back', 'seat-shell']);
/** Which of the three seats the configuration has: the Corsa, the Dolcevita, or the Dolcevita trimmed bespoke. */
function seatKind() {
  const seat = S.selected(state, S.group('seats'))[0]?.id;
  const trim = S.selected(state, S.group('seat-trim'))[0]?.id;
  return seat === 'dolcevita' && trim === 'bespoke' ? 'bespoke' : seat;
}

/**
 * The seats in three (owner, 25 Nov 2026): the Dolcevita, the Corsa and the bespoke seat, three photographs of
 * one size side by side to choose from; under them the seat chosen opens on a scene of its own: the Dolcevita
 * with the Sabelt photographs and its seat backs, the Corsa with its own, the bespoke seat with more seats
 * made for one car and its price written large. Bespoke = the Dolcevita with the bespoke inner trim (IN 17).
 */
function seatsHtml(g) {
  const gt = S.group('seat-trim');
  const gb = S.group('seat-back');
  const dolce = g.byId.dolcevita;
  const corsa = g.byId.corsa;
  const bes = gt.byId.bespoke;
  const kind = seatKind();
  const open = ui.seatOpen ?? kind;
  const cards = [
    { id: 'dolcevita', name: dolce.name, price: S.priceLabel(dolce.price), pic: dolce.gallery?.[0] ?? dolce.photo },
    { id: 'corsa', name: corsa.name, price: S.priceLabel(corsa.price), pic: corsa.gallery?.[0] ?? corsa.photo },
    { id: 'bespoke', name: 'Bespoke', price: S.priceLabel(bes.price), pic: bes.gallery?.[0] ?? bes.photo, pair: bes.card },
  ];
  // the Dolcevita has a seat back to choose; the Corsa, a carbon shell, the weave of its shell (owner, 26 Nov 2026)
  const shown = new Set(S.visibleGroups(state).map((x) => x.id));
  const gs = S.group('seat-shell');
  const backs = gb && shown.has(gb.id) ? `<div class="st-backs" id="opts-seat-back">${atelierBody(gb)}</div>` : '';
  const shell = gs && shown.has(gs.id) ? `<div class="st-backs" id="opts-seat-shell">${atelierBody(gs)}</div>` : '';
  const scene = (all, cls = '') => { const ids = all.filter((id) => id && S.photoSizes[id]); return ids.length ? `<div class="st-scene ${cls}">${ids.map((id) => `<button type="button" class="st-scene-pic" data-atfig="${id}" data-name="" aria-label="Photograph, full screen" style="--ar:${(S.photoSizes[id].w / S.photoSizes[id].h).toFixed(4)}">${photo(id, { sizes: '(min-width: 900px) 34vw, 100vw', alt: '' })}</button>`).join('')}</div>` : ''; };
  const data = (o) => (o.data ? `<dl class="st-data">${o.data.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : '');
  const sections = {
    dolcevita: `
      ${scene((dolce.gallery ?? []).slice(1))}
      <div class="st-text">
        <h4 class="st-title">${esc(dolce.name)}</h4>
        ${dolce.maker ? `<p class="st-maker"><img src="assets/img/brand/sabelt.png" width="1400" height="320" alt="Sabelt"><span>for Totem</span></p>` : ''}
        <p class="st-desc">${esc(dolce.desc)}</p>
        ${data(dolce)}
      </div>
      ${backs}`,
    corsa: `
      <div class="st-text">
        <h4 class="st-title">${esc(corsa.name)}</h4>
        <p class="st-desc">${esc(corsa.desc)}</p>
        ${data(corsa)}
      </div>
      ${shell}`,
    bespoke: `
      ${scene((bes.gallery ?? []).slice(1), 'is-bespoke')}
      <div class="st-text st-bespoke${kind === 'bespoke' ? ' is-on' : ''}">
        <h4 class="st-title">${esc(bes.name)}</h4>
        <p class="st-desc">${esc(bes.desc)} On the Dolcevita, drawn with the atelier for this car alone.</p>
        <p class="st-big">${esc(S.priceLabel(bes.price))}<span>${kind === 'bespoke' ? 'Added to your Dolcevita' : 'Touch Bespoke above to add it'}</span></p>
        ${kind === 'bespoke' ? optionMore(gt, bes) : ''}
      </div>
      ${backs}`,
  };
  return `
    <div class="st3" role="radiogroup" aria-label="${esc(g.title)}">${cards.map((c) => `
      <button type="button" class="st3-card${c.id === kind ? ' is-on' : ''}${c.id === open ? ' is-open' : ''}" role="radio" aria-checked="${c.id === kind}" data-seat="${c.id}">
        <span class="st3-pic${c.pair ? ' is-pair' : ''}">${(c.pair ?? [c.pic]).filter((id) => id && S.photoSizes[id]).map((id) => photo(id, { sizes: c.pair ? '(min-width: 900px) 15vw, 40vw' : '(min-width: 900px) 30vw, 80vw', alt: c.name })).join('')}</span>
        <span class="st3-name">${esc(c.name)}</span>
        <span class="st3-foot"><span class="st3-price">${esc(c.price)}</span><span class="st3-state">${c.id === kind ? 'Chosen' : 'Choose'}</span></span>
      </button>`).join('')}</div>
    <div class="st-open st-open-${open}${ui.seatOpen ? ' is-tapped' : ''}" data-open="${open}">${sections[open] ?? ''}</div>`;
}

/**
 * The Totem Individual Program (owner, 25 Nov 2026: "much more scenic, a wow effect"): a wall of the one-off
 * pieces made so far, whole and side by side across the screen, then the commission itself as the way in:
 * a solid button and, once pressed, the page to write on.
 */
function individualHtml(g) {
  const o = g.options[0];
  const on = S.selected(state, g).some((x) => x.id === o.id);
  const pics = [...new Set([...stepPicsOf(curStep()).slice(HERO_TRIO), ...(g.photos ?? []), ...(g.gallery ?? [])])].filter((id) => S.photoSizes[id]);
  return `
    <div class="ix">
      <div class="ix-wall">${pics.map((id, i) => `<button type="button" class="ix-pic" data-atfig="${id}" data-name="${esc(g.title)}" aria-label="Photograph ${i + 1}, full screen">${photo(id, { sizes: '(min-width: 900px) 34vw, 50vw', alt: '' })}</button>`).join('')}</div>
      <div class="ix-act">
        ${groupHead(g)}
        <label class="at-feat-add ix-add${on ? ' is-on' : ''}">
          <input type="checkbox" name="g-${g.id}" value="${o.id}" data-opt="${g.id}"${on ? ' checked' : ''}>
          <span class="at-feat-mark" aria-hidden="true"></span>
          <span>${on ? 'Commission requested' : 'Begin an Individual commission'}</span>
        </label>
        ${on ? optionMore(g, o) : ''}
      </div>
    </div>`;
}

/** A group told on a scene of its own: a photograph out of focus across the screen, three sharp ones in front,
 *  the list beside them, without thumbnails (owner, 25 Nov 2026: Stitching). */
function sceneHtml(g) {
  const pics = g.scene.pics.filter((id) => S.photoSizes[id]);
  if (!pics.length) return `<div class="sc is-bare" style="--sbg:url('${photoUrl(g.scene.bg)}')"><div class="ox-side">${groupHead(g)}${listHtml(g, { thumbs: false })}</div></div>`;
  return `
    <div class="sc${g.scene.sharp ? ' is-sharp' : ''}" style="--sbg:url('${photoUrl(g.scene.bg)}')">
      <div class="sc-pics">${pics.map((id, i) => `<button type="button" class="sc-pic sc-pic-${i}${S.photoSizes[id].w / S.photoSizes[id].h > 1.7 ? ' is-wide' : ''}" style="--ar:${(S.photoSizes[id].w / S.photoSizes[id].h).toFixed(4)}" data-atfig="${id}" data-name="${esc(g.title)}" aria-label="Photograph ${i + 1}, full screen">${photo(id, { sizes: '(min-width: 1000px) 24vw, 46vw', alt: '' })}</button>`).join('')}</div>
      <div class="ox-side">${groupHead(g)}${listHtml(g, { thumbs: false, inpic: true })}</div>
    </div>`;
}

/** A group told as a feature: its own photograph behind it, its pictures beside it, one choice to add. */
function featureHtml(g) {
  const o = g.options[0];
  const on = S.selected(state, g).some((x) => x.id === o.id);
  const parts = g.feature.parts ?? [];
  return `
    <div class="at-feat">
      <div class="at-feat-act">
        ${parts.length ? `<dl class="at-feat-parts">${parts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : (o.desc ? `<p class="at-desc">${esc(o.desc)}</p>` : '')}
        <p class="at-feat-price">${esc(o.name)}<b>${esc(S.priceLabel(o.price))}</b></p>
        <label class="at-feat-add${on ? ' is-on' : ''}" aria-label="${esc(o.name)}, ${esc(S.priceLabel(o.price))}${on ? ', added' : ''}">
          <input type="checkbox" name="g-${g.id}" value="${o.id}" data-opt="${g.id}"${on ? ' checked' : ''}>
          <span class="at-feat-mark" aria-hidden="true"></span>
          <span class="at-feat-txt">${on ? 'In your configuration' : 'Add to your configuration'}</span>
        </label>
      </div>
      <div class="at-feat-grid">${g.feature.pics.filter((id) => S.photoSizes[id]).slice(0, 3).map((id, i) => `<button type="button" class="at-feat-pic" style="--n:${i}" data-atfig="${id}" data-name="${esc(g.title)}" aria-label="Photograph ${i + 1}, full screen">${photo(id, { sizes: '(min-width: 1000px) 14vw, 30vw', alt: '' })}</button>`).join('')}</div>
    </div>`;
}

/** A photograph of an atelier page, full screen with the others of its band. */
function openBand(ref) {
  const [key, k] = ref.split(':');
  const step = curStep();
  const [gid, oid] = key.split('~');
  const og = oid ? S.group(gid) : null;
  const oo = og && oid !== 'feature' && oid !== 'gallery' ? og.options.find((x) => x.id === oid) : null;
  const ids = (key === 'step' ? stepPicsOf(step) : oid === 'feature' ? og.feature.pics : oid === 'gallery' ? og.gallery : oo ? (oo.gallery ?? [oo.photo]) : S.group(key)?.photos ?? []).filter((id) => S.photoSizes[id]);
  const name = key === 'step' ? step.title : oo ? oo.name : S.group(gid).title;
  openPhotos(ids.map((id) => { const p = S.photoSizes[id]; return { id, name, w: p.w, h: p.h, small: photoSmall(id), large: `assets/img/photo/${id}-${p.s[1]}.webp` }; }), Number(k));
}

function stepHtml(dir) {
  const step = curStep();
  const list = stepList();
  const single = step.groups.length === 1;
  const at = list.findIndex((x) => x.id === step.id);
  return `
    <div class="step${dir ? ' is-entering' : ''}" style="--dir:${dir}">
      <div class="step-head">
        <h2 class="step-title" id="step-title" tabindex="-1">${esc(step.title)}</h2>
      </div>
      <div class="sgroups">${step.groups.filter((g) => !g.hosted).map((g) => sectionHtml(g, single)).join('')}</div>
      ${at === list.length - 1 ? legal() : ''}
    </div>`;
}

/** A group of the step: always open, its options on screen (owner, 24 Nov 2026: no needless clicks).
 *  Its heading brings it to the stage; the group in hand is marked. */
/** A group with the groups chosen inside it (the trim finish inside Metal finishes). */
const withHosted = (g) => [g, ...curStep().groups.filter((x) => x.hosted === g.id)];
function sectionHtml(g, single) {
  const current = g.id === ui.open;
  const std = g.standardNote?.[S.model(state).id];
  const lead = `${g.intro && g.id !== 'steering-wheel' ? `<p class="lead">${esc(g.intro)}</p>` : ''}${std ? `<p class="lead lead-std">${esc(std)}</p>` : ''}`;
  return `
    <section class="sgroup is-open${current ? ' is-current' : ''}${single ? ' is-single' : ''}" data-group="${g.id}">
      ${single ? '' : `<h3 class="g-head">
        <span class="g-title">${esc(g.title)}</span>
        <span class="g-price" data-sum-price="${g.id}">${esc(stepExtras({ groups: withHosted(g) }))}</span>
      </h3>`}
      <div class="g-body"><div class="g-body-in">${lead}<div id="opts-${g.id}">${groupBody(g)}</div></div></div>
    </section>`;
}

function refreshSummaries() {
  for (const g of curStep().groups) {
    const a = $(`[data-sum="${g.id}"]`);
    const b = $(`[data-sum-price="${g.id}"]`);
    if (a) a.textContent = groupSummary(g) || 'None selected';
    if (b) b.textContent = stepExtras({ groups: withHosted(g) });
  }
}

/** Marks the group in hand, the one the stage shows. */
function markCurrent() {
  for (const s of $$('.sgroup')) {
    const on = s.dataset.group === ui.open;
    s.classList.toggle('is-current', on);
  }
}

/** Brings a group to the stage (its options are already open in the panel). */
function toggleGroup(id) {
  const sec = $(`.sgroup[data-group="${id}"]`);
  if (!sec) return;
  // the group already in hand: its photographs come back if the car was being looked at
  if (ui.open === id) { if (ui.look) { ui.look = null; renderStage(); } return; }
  Object.assign(ui, { open: id, look: null, shot: null, last: null });
  aim(S.group(id));
  markCurrent();
  renderStage();
  sec.scrollIntoView({ block: wide.matches ? 'nearest' : 'start', behavior: smooth() });
}

/** The steering wheels: chosen from their pictures; under them, what the chosen one is and its leather. */
function wheelBody(g) {
  const picked = S.selected(state, g)[0];
  const tiles = g.options.map((o) => {
    const on = picked?.id === o.id;
    const price = S.includedBy(state, o) ? 'Included' : S.priceLabel(o.price);
    return `
      <label class="wheel${on ? ' is-on' : ''}">
        <input type="radio" name="g-${g.id}" value="${o.id}" data-opt="${g.id}"${on ? ' checked' : ''}>
        <span class="wheel-pic">${o.photo ? `<img src="${photoSmall(o.photo)}" data-photo="${o.photo}" alt="" width="606" height="640" loading="lazy" decoding="async">` : ''}</span>
        <span class="wheel-name">${esc(o.name)}</span>
        <span class="wheel-price">${esc(price)}</span>
      </label>`;
  }).join('');
  return `
    <div class="opts" role="radiogroup" aria-label="${esc(g.title)}">
      <div class="wheels">${tiles}</div>
      ${picked ? `<div class="wheel-more">${picked.desc ? `<p class="wheel-desc">${esc(picked.desc)}</p>` : ''}${optionMore(g, picked)}</div>` : ''}
    </div>`;
}

function groupBody(g) {
  const step = curStep();
  if (step.atelier && step.groups.includes(g)) return atelierBody(g);
  return panelBody(g);
}

function panelBody(g) {
  if (g.id === 'steering-wheel') return wheelBody(g);
  if (g.virtual) return partsBody(g);
  const type = g.multi ? 'checkbox' : 'radio';
  const picked = S.selected(state, g).map((o) => o.id);
  // small sets of colors (metals, badge, calipers) are chips; everything else is a row
  const chips = g.options.filter((o) => o.swatch);
  const rows = g.options.filter((o) => !o.swatch);

  const chipsHtml = chips.length ? `<div class="chips chips-wide">${chips.map((o) => `
      <label class="chip">
        <input type="${type}" name="g-${g.id}" value="${o.id}" data-opt="${g.id}"${picked.includes(o.id) ? ' checked' : ''}>
        <span class="chip-sw${o.swatch.sheen ? ' chip-paint' : ''}" style="--c:${o.swatch.rgb}"></span>
        <span class="chip-name">${esc(o.name)}</span>
      </label>`).join('')}</div>` : '';

  const rowsHtml = rows.map((o) => {
    const on = picked.includes(o.id);
    const why = S.blocked(state, g, o);
    const covered = S.includedBy(state, o);
    const price = covered ? 'Included' : S.priceLabel(o.price);
    return `
      <div class="opt-wrap">
        <label class="opt${on || covered ? ' is-on' : ''}${why ? ' is-off' : ''}">
          <input type="${type}" name="g-${g.id}" value="${o.id}" data-opt="${g.id}"${on || covered ? ' checked' : ''}${why || covered ? ' disabled' : ''}>
          <span class="mark${g.multi ? ' mark-tick' : ''}" aria-hidden="true"></span>
          <span class="opt-text">
            <span class="opt-name">${esc(o.name)}</span>
            ${o.desc ? `<span class="opt-desc">${esc(o.desc)}</span>` : ''}
            ${why || covered ? `<span class="opt-why">${esc(why || covered)}</span>` : ''}
          </span>
          <span class="opt-side">
            <span class="opt-price">${esc(price)}</span>
            ${on && o.finishes && g.id !== 'steering-wheel' ? `<span class="opt-chev${ui.cardOpen?.[g.id] !== false ? ' is-open' : ''}" aria-hidden="true"></span>` : ''}
          </span>
          ${o.data && on ? `<span class="opt-data">${o.data.map(([k, v]) => `<span class="opt-datum"><span class="opt-key">${esc(k)}</span><span class="opt-val">${esc(v)}</span></span>`).join('')}</span>` : ''}
        </label>
        ${on ? optionMore(g, o) : ''}
        ${on ? withHosted(g).slice(1).filter((h) => h.under === o.id).map((h) => `<div class="opt-host" id="opts-${h.id}"><p class="opt-host-title">${esc(h.title)}</p>${panelBody(h)}</div>`).join('') : ''}
      </div>`;
  }).join('');

  const chipNote = chips.map((o) => (picked.includes(o.id) ? optionMore(g, o) : '')).join('');
  // the groups chosen inside this one, first: two or three choices side by side (glossy or satin, above the metals)
  const hostedHtml = withHosted(g).slice(1).filter((h) => !h.under).map((h) => {
    const on = S.selected(state, h)[0]?.id;
    return `<div class="part-quick part-quick-row" role="radiogroup" aria-label="${esc(h.title)}">${h.options.map((o) => `
        <label class="part-q${o.id === on ? ' is-on' : ''}">
          <input type="radio" name="g-${h.id}" value="${o.id}" data-opt="${h.id}"${o.id === on ? ' checked' : ''}>
          <span>${esc(o.name)}</span><span class="part-q-price">${esc(S.priceLabel(o.price))}</span>
        </label>`).join('')}</div>`;
  }).join('');
  return `<div class="opts" role="${g.multi ? 'group' : 'radiogroup'}" aria-label="${esc(g.title)}">${hostedHtml}${chipsHtml}${chipNote}${rowsHtml}</div>`;
}

function paintCardHtml(g) {
  const card = S.finishCard('paint');
  const current = state.fin[g.id];
  const chosen = card.items.find((i) => i.id === current);
  const families = [...new Set(card.items.map((i) => i.family))];
  return `
    <fieldset class="card card-paint${ui.cardOpen?.[g.id] === false ? ' is-closed' : ''}" data-card="${g.id}">
      <legend>${esc(card.title)}</legend>
      ${chosen ? '' : `<p class="card-chosen" data-chosen="${g.id}">${chosenHtml(chosen, {})}</p>`}
      ${families.map((fam) => `<div class="paint-family"><h4>${esc(fam)}</h4><div class="chips">${card.items.filter((i) => i.family === fam).map((i) => chipHtml(g.id, i, current, false)).join('')}</div></div>`).join('')}
      <p class="card-note">${esc(card.note)}</p>
    </fieldset>`;
}

/** What opens under a chosen option: its color card and its note. */
function optionMore(g, o, { kinds = true } = {}) {
  // a fact appears only when it adds something; words only, so a comma more or less does not count
  const plain = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const said = plain(`${g.intro ?? ''} ${o.desc ?? ''}`);
  let html = o.fact && !said.includes(plain(o.fact)) ?`<p class="opt-fact">${esc(o.fact)}</p>` : '';
  if (o.finishes === 'paint') html += paintCardHtml(g);
  else if (o.finishes) html += finishCardHtml(g, o);
  const kk = `${S.noteKey(g, o)}#kind`;
  const kindOn = o.kinds?.find((k) => k.id === state.notes[kk]);
  // the samples the atelier keeps, each a swatch of the real material with its name written on it
  if (o.kinds?.length && kinds && g.id !== 'fabric') {
    html += `
      <fieldset class="kinds">
        <legend>${esc(o.kindsLabel ?? 'Samples in the atelier')}</legend>
        <div class="kinds-row">${o.kinds.filter((k) => S.photoSizes[k.photo]).map((k) => `
          <label class="kind${k === kindOn ? ' is-on' : ''}" style="--tex:url('${photoUrl(k.photo)}')">
            <input type="radio" name="k-${g.id}-${o.id}" value="${k.id}" data-kind="${kk}" data-kind-group="${g.id}"${k === kindOn ? ' checked' : ''}>
            <span class="kind-name">${esc(k.name)}</span>
          </label>`).join('')}</div>
      </fieldset>`;
  }
  if (g.id === 'fabric' && S.cabinParts) {
    const cloth = S.cabinCloth(state);
    const ways = kindOn ? S.clothWays(kindOn.id) : [];
    const wk = `${S.noteKey(g, o)}#way`;
    if (ways.length && kinds && false) {
      html += `
        <fieldset class="kinds">
          <legend>Its colors</legend>
          <div class="kinds-row">${ways.map((w) => `
            <label class="kind${cloth?.way === w.id ? ' is-on' : ''}" style="--tex:url('${clothSwatch(w.id)}')">
              <input type="radio" name="w-${g.id}-${o.id}" value="${esc(w.id)}" data-way="${wk}"${cloth?.way === w.id ? ' checked' : ''}>
              <span class="kind-name">${esc(w.name)}</span>
            </label>`).join('')}</div>
        </fieldset>`;
    }
  }
  if (o.note && SHOW_NOTES) {
    const key = S.noteKey(g, o);
    html += `
      <div class="note">
        <label for="note-${g.id}-${o.id}">${esc(o.note)}</label>
        <textarea id="note-${g.id}-${o.id}" rows="2" maxlength="600" data-note="${key}">${esc(state.notes[key] ?? '')}</textarea>
      </div>`;
  }
  return html ? `<div class="opt-more">${html}</div>` : '';
}

/** The fields "describe what you have in mind" under bespoke options. Off (owner, 26 Nov 2026): choosing a
 *  bespoke option says it is wanted; what it will be is settled later with the atelier. */
const SHOW_NOTES = false;

const chipHtml = (gid, i, current, showCode, n = 0) => `
  <label class="chip" style="--n:${n}">
    <input type="radio" name="f-${gid}" value="${i.id}" data-fin="${gid}"${i.id === current ? ' checked' : ''}>
    <span class="chip-sw${i.rgb ? ' chip-paint' : ''}"${i.rgb ? ` style="--c:${i.rgb}"` : ''}>${i.img ? `<img src="${i.img}" width="180" height="180" alt="" loading="lazy" decoding="async">` : ''}</span>
    <span class="chip-name" lang="it">${esc(i.name)}</span>
  </label>`;

function finishCardHtml(g, o) {
  const card = S.finishCard(o.finishes);
  const current = state.fin[g.id];
  const chosen = card.items.find((i) => i.id === current);
  const kind = o.finishes === 'wood' ? 'species' : 'colors';
  // until one is chosen, four shades of the card stand in its swatch, so it reads as a card of colors
  const fan = [0, 1, 2, 3].map((k) => card.items[Math.floor((k * card.items.length) / 4)]);
  const fanHtml = fan.map((i) => `<i style="${i.img ? `background-image:url(${i.img})` : `background-color:${i.rgb}`}"></i>`).join('');
  const sw = chosen ? ` style="${chosen.img ? `background-image:url(${chosen.img})` : `background-color:${chosen.rgb}`}"` : '';
  // the card says what is being chosen; its name (the collection) goes under it
  const WHAT = { camelia: 'Leather color', primofiore: 'Leather color', lux: 'Leather color', lord: 'Leather color', alcantara: 'Alcantara color', dinamica: 'Dinamica color', stitching: 'Stitching color', wood: 'Wood species' };
  const title = g.id === 'steering-wheel' ? 'Rim leather' : WHAT[o.finishes] ?? card.title;
  // the colors of the chosen option open at once under it, families first (owner, 27 Nov 2026); the rim of the
  // steering wheel keeps its card to open, as it is optional
  if (g.id !== 'steering-wheel') return `
    <div class="card card-flat${ui.cardOpen?.[g.id] === false ? ' is-closed' : ''}" data-card="${g.id}" data-of="${o.finishes}">
      <p class="card-head"><span data-card-sum="${g.id}">${chosen ? esc(chosen.name) : `${card.items.length} ${kind}`}</span></p>
      ${familiesHtml(`card-${g.id}`, o.finishes, card.items)}
      <div class="chips" data-show="${chipsShow(`card-${g.id}`)}" data-scope="card-${g.id}">${card.items.map((i) => chipHtml(g.id, i, current, o.finishes !== 'wood').replace('<label class="chip"', `<label class="chip" title="${esc(i.name)}" data-f="${S.familyOf(o.finishes, i)}"`)).join('')}</div>
      <p class="card-note">${esc(card.note)}</p>
    </div>`;
  return `
    <details class="card" data-card="${g.id}"${ui.cardOpen?.[g.id] ? ' open' : ''}>
      <summary>
        <span class="card-sw${chosen ? '' : ' is-fan'}"${sw} data-card-sw="${g.id}">${chosen ? '' : fanHtml}</span>
        <span class="card-title">${esc(title)}<span data-card-sum="${g.id}">${chosen ? esc(chosen.name) : g.id === 'steering-wheel' ? `As the interior, or one of ${card.items.length} colors` : `${card.items.length} ${kind}, ${esc(card.title)}`}</span></span>
        <span class="card-cta" data-card-cta="${g.id}">${chosen ? 'Change' : 'Choose'}</span>
      </summary>
      <div class="card-sample${chosen ? ' is-set' : ''}" data-card-big="${g.id}"${chosen ? ` style="${chosen.img ? `background-image:url(${chosen.img})` : `background-color:${chosen.rgb}`}"` : ''}><span>${chosen ? esc(chosen.name) : ''}</span></div>
      ${familiesHtml(`card-${g.id}`, o.finishes, card.items)}
      <div class="chips" data-show="${chipsShow(`card-${g.id}`)}" data-scope="card-${g.id}">${card.items.map((i) => chipHtml(g.id, i, current, o.finishes !== 'wood').replace('<label class="chip"', `<label class="chip" data-f="${S.familyOf(o.finishes, i)}"`)).join('')}</div>
      <p class="card-note">${esc(card.note)}</p>
    </details>`;
}

function chosenHtml(chosen, o) {
  if (!chosen) return o.finishesOptional ? 'Optional: choose a species, or leave it to the atelier.' : 'Choose a color, or leave it to be chosen with the atelier.';
  const big = chosen.img ? `<img src="${chosen.img}" width="180" height="180" alt="">` : '';
  return `${big}<span><strong>${esc(chosen.name)}</strong>${chosen.code ? ` <span class="chip-code">${esc(chosen.code)}</span>` : ''}</span>`;
}

// ------------------------------------------------------------------ total, counted up
let shownTotal = 0;
function renderBar() {
  const t = S.totals(state);
  $('#bar-req').textContent = t.requests ? `+ ${t.requests} on request` : '';
  const figure = $('#bar-figure');
  const prefix = t.hasFrom ? 'from ' : '';
  const from = shownTotal;
  const to = t.total;
  shownTotal = to;
  if (from === to || reducedMotion.matches) { figure.textContent = prefix + S.euro(to); return; }
  const start = performance.now();
  const tick = (now) => {
    if (shownTotal !== to) return; // a newer change took over
    const k = Math.min(1, (now - start) / 520);
    figure.textContent = prefix + S.euro(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// ------------------------------------------------------------------ moving along the path
function goStep(id, dir) {
  const list = stepList();
  const step = list.find((x) => x.id === id);
  if (!step) return;
  const by = dir ?? (Math.sign(list.indexOf(step) - list.findIndex((x) => x.id === ui.step)) || 1);
  const first = step.groups[0];
  const was = main.dataset.mode;
  if (Boolean(step.atelier) !== Boolean(curStep().atelier) && !reducedMotion.matches) {
    const m = S.model(state);
    main.insertAdjacentHTML('beforeend', `<div class="gate carbon is-gone" role="status"><img class="gate-logo" src="${m.logo}" alt=""><p>${step.atelier ? 'From the car to the hands that make it.' : LINES[0]}</p><span class="load-track" aria-hidden="true"><i></i></span></div>`);
    const cross = main.lastElementChild;
    requestAnimationFrame(() => cross.classList.remove('is-gone'));
    setTimeout(() => { cross.classList.add('is-gone'); setTimeout(() => cross.remove(), 600); }, 1100);
  }
  // between two pages of the atelier a dark curtain lifts off the new one, as the chapters of the site change
  if (curStep().atelier && step.atelier && step.id !== curStep().id && !reducedMotion.matches) {
    const top = $('#atelier').getBoundingClientRect().top;
    main.insertAdjacentHTML('beforeend', `<div class="curtain" aria-hidden="true" style="top:${Math.max(0, Math.round(top))}px"></div>`);
    const c = main.lastElementChild;
    setTimeout(() => c.remove(), 1000);
  }
  Object.assign(ui, { step: id, open: first.id, look: null, shot: null, last: null, seatOpen: null, partOpen: null, partCard: null, tapped: {} });
  aim(first);
  renderPanel(by);
  renderStage();
  if (!veilSeen && was === 'render' && main.dataset.mode === 'photos') { veilSeen = true; veil(); }
  picHand = null;
  if (!wide.matches) scrollTo({ top: 0, behavior: smooth() });
  $('#step-title').focus({ preventScroll: true });
  say(`${step.title}.`);
}

function move(by) {
  const list = stepList();
  const i = list.findIndex((x) => x.id === curStep().id);
  if (by > 0 && i === list.length - 1) return openSummary(false);
  const next = list[i + by];
  if (next) goStep(next.id, by);
}

/** Phones and upright tablets: while the visitor scrolls down the choices the car gets smaller, so the list has
 *  the room (owner, 30 Nov 2026); back at the top, or with the button on the picture, it is large again. */
let compactFrom = 0;
// the scrolls made by the page itself (keepPlace holding a choice still) leave the car's size alone: otherwise the
// car grew or shrank under the finger and took the option just touched 60 px away (7 Dec 2026)
let quietScroll = 0;
// 15 Dec 2026 (owner: "I tap to enlarge the view, scroll down, the view shrinks back and the button to enlarge it no
// longer appears"). Two causes. The button stood on the picture and only while the picture was small and showed a
// rendering; it is now always in the bar at the foot (dock()) and makes the picture larger or smaller at any moment.
// And the height of the page changed with the picture, so the browser moved the scroll to hold the list still: near
// the top that fell back under the 40 px of "back at the top" and the picture grew and shrank by itself. The stage now
// takes the same room in the page at both sizes (app.css, the margin under the small picture), so the scroll position
// no longer depends on the size of the picture.
// picHand: 'large' once the visitor has enlarged the picture with the button; it then stays large while the list
// scrolls, until the button makes it small, the page is back at the top, or another step opens.
let picHand = null;
function compact(on, byHand = false) {
  if (!main.classList.contains('conf')) return;
  if (byHand) { compactFrom = scrollY; picHand = on ? null : 'large'; }
  main.classList.toggle('is-compact', on);
  growLabel();
  // made small by hand near the top of the page: the page moves up by what the picture gave back, so the steps and
  // their choices come to stand right under it (further down they already do: the rail sticks under the picture)
  if (byHand && on && !wide.matches) {
    const stage = $('#stage');
    const need = ($('.head')?.offsetHeight ?? 0) + (parseFloat(getComputedStyle(stage).scrollMarginBottom) || 0);
    if (scrollY < need) {
      quietScroll = performance.now() + 700;
      scrollTo({ top: need, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }
}
addEventListener('scroll', () => {
  if (!main.classList.contains('conf') || wide.matches) return;
  const y = scrollY;
  if (performance.now() < quietScroll) return;
  // back at the top the car is large again
  if (y < 40) { compactFrom = 0; picHand = null; return compact(false); }
  if (!main.classList.contains('is-compact') && picHand !== 'large' && y > compactFrom + 140) compact(true);
}, { passive: true });

function immerse() {
  // phones held upright: the same button makes the picture larger or smaller (the options stay under it)
  if (!wide.matches) return compact(!main.classList.contains('is-compact'), true);
  main.toggleAttribute('data-immersive');
  growLabel();
}

// ------------------------------------------------------------------ events
main.addEventListener('click', (e) => {
  if (!state) return;
  const lab = e.target.closest('label');
  if (lab && e.target.tagName !== 'INPUT') {
    const inp = lab.querySelector('input[data-opt]');
    if (inp && inp.type === 'radio' && inp.checked) {
      const og = S.group(inp.dataset.opt);
      const oo = og?.byId[inp.value];
      const card = oo?.finishes ? $(`[data-card="${og.id}"]`) : null;
      if (card) {
        e.preventDefault();
        const open = card.tagName === 'DETAILS' ? (card.open = !card.open) : !card.classList.toggle('is-closed');
        ui.cardOpen = ui.cardOpen ?? {};
        ui.cardOpen[og.id] = open;
        $('.opt-chev, .ox-chev', lab)?.classList.toggle('is-open', open);
        return;
      }
      // phones: the option already chosen, touched again, opens its photograph under it, or closes it
      if (narrow.matches && oo?.photo && S.photoSizes[oo.photo] && lab.closest('.ox-list[data-inpic]')) {
        ui.tapped = ui.tapped ?? {};
        if (ui.tapped[og.id] === oo.id) delete ui.tapped[og.id];
        else { ui.tapped[og.id] = oo.id; ui.fresh = `${og.id}:${oo.id}`; }
        const sel = `[data-opt="${og.id}"][value="${CSS.escape(oo.id)}"]`;
        keepPlace(sel, () => { $(`#opts-${og.id}`).innerHTML = groupBody(og); });
        $(sel)?.focus({ preventScroll: true });
        return;
      }
    }
  }
  const t = e.target.closest('[data-step],[data-toggle],[data-act],[data-cam-step],[data-side],[data-spread],[data-atpic],[data-reel],[data-atfig],[data-seat],[data-part],[data-part-tab],[data-parts-reset],[data-goto-group],[data-see-cabin],[data-fam],[data-nudge]');
  // a touch on a part of the cabin, on the picture, opens it (not at the end of a drag that turned the view)
  if (!t && e.target.closest('#pic') && lastDrag < 10) {
    const id = partUnder(e);
    if (id) openHit(id);
    return;
  }
  if (!t || !main.contains(t)) return;
  if (t.dataset.fam) {
    const [scope, fam] = t.dataset.fam.split('|');
    ui.fam = { ...(ui.fam ?? {}), [scope]: fam };
    const box = $(`.chips[data-scope="${scope}"]`);
    if (box) box.dataset.show = fam;
    for (const b of $$(`[data-fam^="${scope}|"]`)) b.setAttribute('aria-pressed', String(b === t));
    return;
  }
  if (t.dataset.part) return openPart(t.dataset.part);
  if (t.dataset.partTab) { ui.partCard = t.dataset.partTab; return refreshParts(`[data-part-tab="${t.dataset.partTab}"]`); }
  if ('partsReset' in t.dataset) {
    state.parts = {};
    Object.assign(ui, { partOpen: null, partCard: null });
    refreshParts('[data-part]');
    renderBar();
    renderStage();
    sync();
    return say('Every part follows the leather of the cabin again.');
  }
  if (t.dataset.gotoGroup) {
    const id = t.dataset.gotoGroup;
    goStep(S.group(id).step.id);
    return setTimeout(() => $(`#opts-${id}`)?.scrollIntoView({ block: 'center', behavior: smooth() }), reducedMotion.matches ? 0 : 900);
  }
  if ('seeCabin' in t.dataset) {
    goStep('cabin');
    return openPart('seat-centers', { toggle: false });
  }
  if (t.dataset.seat) {
    const v = t.dataset.seat;
    S.choose(state, 'seats', v === 'bespoke' ? 'dolcevita' : v);
    if (S.group('seat-trim')) S.choose(state, 'seat-trim', v === 'bespoke' ? 'bespoke' : 'pleats');
    Object.assign(ui, { seatOpen: v, open: 'seats' });
    $('#opts-seats').innerHTML = groupBody(S.group('seats'));
    refreshSummaries();
    renderBar();
    sync();
    $(`[data-seat="${v}"]`)?.focus({ preventScroll: true });
    // its details come into view, the three seats still in sight above them
    $('.st-open')?.scrollIntoView({ block: 'start', behavior: smooth() });
    say(`${v === 'bespoke' ? 'Bespoke seat' : S.group('seats').byId[v].name}. Total ${S.totalLabel(S.totals(state))}.`);
    return;
  }
  if (t.dataset.atfig) {
    const id = t.dataset.atfig;
    const p = S.photoSizes[id];
    return openPhotos([{ id, name: t.dataset.name, w: p.w, h: p.h, small: photoSmall(id), large: `assets/img/photo/${id}-${p.s[1]}.webp` }], 0);
  }
  if (t.dataset.reel) {
    const reel = $('.at-reel', t.closest('.at-reel-wrap'));
    return reel.scrollBy({ left: Number(t.dataset.reel) * reel.clientWidth * 0.8, behavior: smooth() });
  }
  if (t.dataset.toggle) return toggleGroup(t.dataset.toggle);
  if (t.dataset.camStep) return stepCamera(Number(t.dataset.camStep));
  if (t.dataset.nudge) {
    // the nudge: the view that shows the group in hand, else that side of the car
    t.hidden = true;
    const g = S.group(ui.open);
    if (g?.camera) { ui.cam = g.camera; ui.look = 'car'; return renderStage(); }
    return setSide(t.dataset.nudge);
  }
  if (t.dataset.side) {
    $('#stage-hint').hidden = true;
    return setSide(t.dataset.side);
  }
  if (t.dataset.spread !== undefined) return spreadPick(Number(t.dataset.spread));
  if (t.dataset.atpic) return openBand(t.dataset.atpic);
  // the step in hand, touched again on the rail: its pictures come back if the car was being looked at
  if (t.dataset.step) return t.dataset.step === ui.step ? toggleGroup(ui.open) : goStep(t.dataset.step);
  switch (t.dataset.act) {
    case 'immerse': return immerse();
    case 'grow': return compact(false, true);
    case 'next': return move(1);
    case 'back': return move(-1);
    case 'summary': return openSummary(false);
    default:
  }
});
main.addEventListener('change', (e) => { if (state) onChange(e); });
// the car is also turned by dragging it sideways
let dragX = null;
let lastDrag = 0; // how far the last touch on the picture travelled: a touch that stayed put may open a part
main.addEventListener('pointerdown', (e) => { dragX = state && e.target.closest('#mid') ? e.clientX : null; lastDrag = 0; });
main.addEventListener('pointerup', (e) => {
  if (dragX === null) return;
  const dx = e.clientX - dragX;
  dragX = null;
  lastDrag = Math.abs(dx);
  if (Math.abs(dx) > 48) stepCamera(dx < 0 ? 1 : -1);
});
main.addEventListener('pointercancel', () => { dragX = null; });
let noteTimer = 0;
main.addEventListener('input', (e) => {
  const key = e.target.dataset?.note;
  if (!state || key === undefined) return;
  state.notes[key] = e.target.value;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(sync, 400);
});

function onChange(e) {
  const el = e.target;
  // a part of the cabin: its own leather, the cloth, or back to what it follows
  if (el.dataset.partFin) {
    const p = S.partById[el.dataset.partFin];
    S.setPart(state, p.id, el.value || null);
    ui.open = 'parts';
    refreshParts(`[data-part-fin="${p.id}"][value="${CSS.escape(el.value)}"]`);
    renderBar();
    renderStage();
    sync();
    say(`${p.name}: ${partLook(p).text}. Total ${S.totalLabel(S.totals(state))}.`);
    return;
  }
  // the metal of the jewelry, and its finish: the metal finish of the car
  if (el.dataset.jewel) {
    S.choose(state, el.dataset.jewel, el.value);
    ui.open = 'parts';
    refreshParts(`[data-jewel="${el.dataset.jewel}"][value="${el.value}"]`);
    renderBar();
    renderStage();
    sync();
    say(`Jewelry: ${jewelLook().text}. Total ${S.totalLabel(S.totals(state))}.`);
    return;
  }
  // a cloth of the wall: the bespoke fabric, that cloth and that color in one touch
  if (el.dataset.cloth) {
    const g = S.group(el.dataset.cloth);
    const bes = g.options.find((o) => o.kinds);
    // the woven cloths' ids carry "|" of their own: only the first one separates the cloth from its color
    const cut = el.value.indexOf('|');
    const kind = el.value.slice(0, cut);
    const way = el.value.slice(cut + 1);
    if (!S.selected(state, g).includes(bes)) S.choose(state, g.id, bes.id);
    state.notes[`${S.noteKey(g, bes)}#kind`] = kind;
    if (way) state.notes[`${S.noteKey(g, bes)}#way`] = way;
    else delete state.notes[`${S.noteKey(g, bes)}#way`];
    ui.open = g.id;
    keepPlace(`[data-cloth="${g.id}"][value="${CSS.escape(el.value)}"]`, () => { $(`#opts-${g.id}`).innerHTML = groupBody(g); refreshSummaries(); });
    $(`[data-cloth="${g.id}"][value="${CSS.escape(el.value)}"]`)?.focus({ preventScroll: true });
    say(`${bes.name}: ${el.closest('label')?.textContent.trim() ?? ''}. Total ${S.totalLabel(S.totals(state))}.`);
    renderBar();
    renderStage();
    sync();
    return;
  }
  // the colorway of a bespoke cloth
  if (el.dataset.way) {
    state.notes[el.dataset.way] = el.value;
    const g = S.group('fabric');
    $(`#opts-${g.id}`).innerHTML = groupBody(g);
    $(`[data-way][value="${CSS.escape(el.value)}"]`)?.focus({ preventScroll: true });
    sync();
    return;
  }
  // a cloth of the bespoke fabric: the bespoke fabric chosen, with that cloth
  if (el.dataset.bespoke) {
    const g = S.group(el.dataset.bespoke);
    const bes = g.options.find((o) => o.kinds);
    if (!S.selected(state, g).some((o) => o.id === bes.id)) S.choose(state, g.id, bes.id);
    state.notes[`${S.noteKey(g, bes)}#kind`] = el.value;
    delete state.notes[`${S.noteKey(g, bes)}#way`]; // another cloth: its own colorways
    ui.open = g.id;
    $(`#opts-${g.id}`).innerHTML = groupBody(g);
    refreshSummaries();
    $(`[data-bespoke="${g.id}"][value="${el.value}"]`)?.focus({ preventScroll: true });
    say(`${bes.name}: ${bes.kinds.find((k) => k.id === el.value).name}. Total ${S.totalLabel(S.totals(state))}.`);
    renderBar();
    sync();
    return;
  }
  // Apple CarPlay on the vintage-look infotainment
  if (el.dataset.carplay !== undefined) {
    const g = S.group('infotainment');
    S.choose(state, g.id, el.checked ? 'carplay' : 'screen');
    $(`#opts-${g.id}`).innerHTML = groupBody(g);
    refreshSummaries();
    $('[data-carplay]')?.focus({ preventScroll: true });
    say(`${S.selected(state, g)[0].name}. Total ${S.totalLabel(S.totals(state))}.`);
    renderBar();
    sync();
    return;
  }
  if (el.dataset.kind) {
    state.notes[el.dataset.kind] = el.value;
    delete state.notes[el.dataset.kind.replace('#kind', '#way')];
    const g = S.group(el.dataset.kindGroup);
    $(`#opts-${g.id}`).innerHTML = groupBody(g);
    $(`[data-kind="${el.dataset.kind}"][value="${el.value}"]`)?.focus({ preventScroll: true });
    sync();
    return;
  }
  if (el.dataset.opt) {
    const gid = el.dataset.opt;
    const before = S.visibleGroups(state).map((g) => g.id).join();
    S.choose(state, gid, el.value);
    const g = S.group(gid);
    const after = S.visibleGroups(state).map((x) => x.id).join();
    const picked = g.options.find((x) => x.id === el.value);
    const now = el.checked !== false && S.selected(state, g).some((x) => x.id === el.value);
    const host = g.hosted ?? gid; // a group chosen inside another: its host is redrawn
    Object.assign(ui, { open: host, last: now ? el.value : null, shot: now && picked?.photo ? picked.photo : ui.shot, fresh: now ? `${gid}:${el.value}` : null });
    // choosing an option with a card of colours opens its colours (owner, 26 Nov 2026)
    ui.cardOpen = ui.cardOpen ?? {};
    if (now && picked?.finishes) ui.cardOpen[gid] = true;
    if (now && picked?.photo) ui.look = null;
    // phones: the photograph of the option just touched opens under it (listHtml); taking an option away closes it
    ui.tapped = ui.tapped ?? {};
    if (now && picked?.photo && S.photoSizes[picked.photo]) ui.tapped[gid] = el.value; else delete ui.tapped[gid];
    // the view stays where the visitor put it; if the choice shows on the other side, a nudge offers to go there
    nudge(g);
    // a choice can add or remove a neighbouring group (caliper colors, carbon lacquer): redraw the step in place;
    // the option touched stays where it is on screen (a list closing above it moved the view, owner 27 Nov 2026)
    keepPlace(`[data-opt="${gid}"][value="${CSS.escape(el.value)}"]`, () => {
      if (before !== after) renderPanel(0);
      else { $(`#opts-${host}`).innerHTML = groupBody(S.group(host)); refreshSummaries(); markCurrent(); }
    });
    $(`[data-opt="${gid}"][value="${el.value}"]`)?.focus({ preventScroll: true });
    say(`${g.title}: ${S.selected(state, g).map((x) => x.name).join(', ') || 'none'}. Total ${S.totalLabel(S.totals(state))}.`);
  } else if (el.dataset.fin) {
    const gid = el.dataset.fin;
    S.chooseFinish(state, gid, el.value);
    const g = S.group(gid);
    const o = S.selected(state, g)[0];
    const card = S.finishCard(o.finishes);
    const chosen = card.items.find((i) => i.id === el.value);
    $(`[data-chosen="${gid}"]`)?.remove();
    const sum = $(`[data-card-sum="${gid}"]`);
    if (sum) sum.textContent = chosen.name;
    const look = chosen.img ? `background-image:url(${chosen.img})` : `background-color:${chosen.rgb}`;
    const sw = $(`[data-card-sw="${gid}"]`);
    if (sw) { sw.classList.remove('is-fan'); sw.innerHTML = ''; sw.style.cssText = look; }
    const big = $(`[data-card-big="${gid}"]`);
    if (big) { big.classList.add('is-set'); big.style.cssText = look; $('span', big).textContent = chosen.name; }
    const cta = $(`[data-card-cta="${gid}"]`);
    if (cta) cta.textContent = 'Change';
    refreshSummaries();
    say(`${card.title}: ${chosen.name}.`);
  } else return;
  renderBar();
  renderStage();
  sync();
}

/** The box that scrolls around a node: the panel on large screens, the page otherwise. */
function scrollerOf(n) {
  for (let p = n?.parentElement; p && p !== document.body; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement;
}
/** Runs a redraw and keeps the element of the selector at the same height on screen. */
function keepPlace(sel, redraw) {
  const at = (x) => x?.closest('label') ?? x;
  const a = at($(sel));
  const top = a?.getBoundingClientRect().top;
  const box = a ? scrollerOf(a) : null;
  redraw();
  const b = at($(sel));
  if (top === undefined || !b || !box) return;
  const d = b.getBoundingClientRect().top - top;
  if (Math.abs(d) > 1) { quietScroll = performance.now() + 400; box.scrollTop += d; }
  // where the list has become too short to hold it there (a card of colours closed above it), the list glides up
  // to its place instead of jumping under the pointer (the SP's paint: 178 px, 7 Dec 2026)
  const left = b.getBoundingClientRect().top - top;
  if (Math.abs(left) > 8 && !reducedMotion.matches) {
    (b.closest('[id^="opts-"]') ?? b).animate([{ transform: `translateY(${-left}px)` }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
  }
}

// ================================================================== stage
let plateToken = 0;

/** What the left shows: the car, or the photographs of the option in hand when no rendering can show it. */
function scene() {
  const step = curStep();
  const g = step.groups.find((x) => x.id === ui.open) ?? step.groups[0];
  const shots = spreadOf(g);
  return { g, shots, photos: shots.length > 0 && !ui.intro && ui.look !== 'car' };
}

function renderStage(first = false) {
  if (curStep().atelier) { main.dataset.mode = 'atelier'; setTone(); return; }
  const { g, shots, photos } = scene();
  const spec = S.renderSpec(state);
  ui.cam = S.fitCam(state, ui.cam);
  main.toggleAttribute('data-photo-car', Boolean(S.model(state).render?.studio));
  const view = spec.view(ui.cam);
  main.dataset.mode = photos ? 'photos' : 'render';
  main.dataset.cam = photos ? '' : ui.cam;
  // the hub of the Indy in the rendering carries an Alfa Romeo relief: a soft shade keeps it out of sight
  const sw = S.group('steering-wheel');
  main.toggleAttribute('data-hub', !photos && ui.cam === 'C6' && Boolean(sw) && (S.selected(state, sw)[0]?.id ?? 'indy') === 'indy');
  setTone();
  const side = photos ? 'photos' : view.inside ? 'in' : 'out';
  for (const b of $$('[data-side]', main)) {
    b.setAttribute('aria-pressed', String(b.dataset.side === side));
    if (b.dataset.side === 'photos') b.disabled = !shots.length;
  }
  renderNow(g);
  // 30 Nov 2026 (owner): the leather chosen shows on the render only; the steering wheels in the options keep their
  // own photographs (painting them on every change made the panel jump). paintWheelTiles() is kept, no longer called.
  main.toggleAttribute('data-single', photos);
  const shot = $('#shot');
  if (photos) {
    const key = `${g.id}|${shots.map((x) => x.id).join()}`;
    if (shot.dataset.key !== key) {
      shot.dataset.key = key;
      const plain = shots.every((x) => !x.opt);
      shot.innerHTML = `<div class="spread"${plain ? ' data-plain' : ''}>${shots.map((x, i) => {
        const p = S.photoSizes[x.id];
        return `<button type="button" class="spread-it" data-spread="${i}" data-id="${x.id}" data-ar="${(p.w / p.h).toFixed(4)}" style="--i:${i}">
          <span class="spread-pic">${photo(x.id, { sizes: '(min-width: 1000px) 45vw, 70vw', alt: '', eager: true })}</span>
          <span class="spread-cap"><span class="spread-name"></span><span class="spread-price"></span><span class="spread-act">${g.multi ? 'Add' : 'Choose'}</span></span>
        </button>`;
      }).join('')}</div>`;
      layoutSpread();
    }
    $$('.spread-it', shot).forEach((el, i) => {
      const x = shots[i];
      el.classList.toggle('is-on', x.on);
      el.disabled = x.off;
      $('.spread-name', el).textContent = x.name;
      $('.spread-price', el).textContent = x.price;
      el.setAttribute('aria-label', x.on || !x.opt ? `${x.name}, full screen` : `${g.multi ? 'Add' : 'Choose'} ${x.name}, ${x.price}`);
      el.title = x.name;
      paintLeather(el, x.id, x.on && x.opt ? S.finishOf(state, g, x.opt) : null);
    });
    $('#view-name').textContent = '';
    $('#stage-note').textContent = '';
    main.dataset.busy = 'false';
    return;
  }
  if (shot.dataset.key) { shot.dataset.key = ''; shot.innerHTML = ''; }
  const label = S.model(state).render?.names?.[ui.cam] ?? VIEWS.find(([c]) => c === ui.cam)[1];
  $('#view-name').textContent = label;
  $('#stage-note').textContent = S.model(state).render?.studio
    ? (view.inside ? spec.insideNotes : ['Indicative rendering.', ...spec.notes]).join(' ') // the cabin: only what it shows in place of the choice
    : view.inside
    ? '' // the cabin carries no note over the picture (owner, 7 Dec 2026); the summary still says it is indicative
    : ['Indicative rendering.', ...spec.notes].join(' ');
  if (view.inside && hasParts()) {
    prepareHits(state, ui.cam);
    // (how to touch the parts is said once by the tip on the stage)
  }
  if (glowAt && !glowAt.startsWith(`${ui.cam}/`)) glow(null);
  tip(view.inside);
  showPlate($('.plate', main), view, `${S.model(state).name}, ${label.toLowerCase()}, rendering`, first);
  prepareCabin();
  prepareOutside();
}

/** Lays the photographs of the spread in rows that fill the stage, every picture whole. */
function layoutSpread() {
  const sp = $('#shot .spread');
  if (!sp) return;
  const items = $$('.spread-it', sp);
  const cs = getComputedStyle(sp);
  const pl = parseFloat(cs.paddingLeft);
  const pt = parseFloat(cs.paddingTop);
  const W = sp.clientWidth - pl - parseFloat(cs.paddingRight);
  const H = sp.clientHeight - pt - parseFloat(cs.paddingBottom);
  if (W <= 0 || H <= 0 || !items.length) return;
  const cap = parseFloat(cs.getPropertyValue('--cap')) || 0;
  const gap = parseFloat(cs.getPropertyValue('--sg')) || 0;
  const ar = items.map((el) => Number(el.dataset.ar));
  const n = ar.length;
  let best = null;
  // every way of cutting the sequence into rows (a few photographs at most: at most 128 ways)
  for (let mask = 0; mask < 1 << (n - 1); mask++) {
    const rows = [];
    let row = [0];
    for (let i = 1; i < n; i++) {
      if (mask & (1 << (i - 1))) { rows.push(row); row = [i]; } else row.push(i);
    }
    rows.push(row);
    const sumAr = rows.map((r) => r.reduce((t, i) => t + ar[i], 0));
    const hs = rows.map((r, j) => (W - gap * (r.length - 1)) / sumAr[j]);
    const free = H - rows.length * cap - (rows.length - 1) * gap;
    const k = Math.min(1, free / hs.reduce((t, h) => t + h, 0));
    if (k <= 0) continue;
    const area = hs.reduce((t, h, j) => t + (h * k) ** 2 * sumAr[j], 0);
    const score = area * Math.sqrt(Math.min(...hs) / Math.max(...hs));
    if (!best || score > best.score) best = { score, rows, hs: hs.map((h) => h * k) };
  }
  if (!best) return;
  const total = best.hs.reduce((t, h) => t + h, 0) + best.rows.length * cap + (best.rows.length - 1) * gap;
  let y = pt + Math.max(0, (H - total) / 2);
  best.rows.forEach((r, j) => {
    const h = best.hs[j];
    const widths = r.map((i) => h * ar[i]);
    let x = pl + (W - widths.reduce((t, w) => t + w, 0) - gap * (r.length - 1)) / 2;
    r.forEach((i, c) => {
      const st = items[i].style;
      st.left = `${Math.round(x)}px`;
      st.top = `${Math.round(y)}px`;
      st.width = `${Math.round(widths[c])}px`;
      st.setProperty('--ph', `${Math.round(h)}px`);
      x += widths[c] + gap;
    });
    y += h + cap + gap;
  });
}
const spreadWatch = new ResizeObserver(() => layoutSpread());

/** A touch on the spread: an alternative is chosen as in the panel; the one chosen opens full screen. */
function spreadPick(i) {
  const { g, shots, photos } = scene();
  const x = photos && shots[i];
  if (!x || x.off) return;
  if (x.on || !x.opt) return openViewer(g.id, x.id);
  const input = $(`[data-opt="${g.id}"][value="${x.opt.id}"]`);
  if (input && !input.disabled) return input.click();
  S.choose(state, g.id, x.opt.id);
  Object.assign(ui, { last: x.opt.id, look: null });
  renderPanel(0);
  renderBar();
  renderStage();
  sync();
}

// ------------------------------------------------------------------ the leather painted into a photograph
const imageOf = (src, cors = false) => new Promise((res, rej) => { const i = new Image(); if (cors && /^https?:/.test(src)) i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = src; });
const swatchColors = new Map();
/** The color of a leather: its own value, or the average of its swatch. */
function leatherRgb(f) {
  if (f.rgb) return Promise.resolve([1, 3, 5].map((i) => parseInt(f.rgb.slice(i, i + 2), 16)));
  if (!swatchColors.has(f.img)) {
    swatchColors.set(f.img, imageOf(f.img).then((i) => {
      const c = document.createElement('canvas');
      c.width = c.height = 16;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(i, 0, 0, 16, 16);
      const d = x.getImageData(0, 0, 16, 16).data;
      const sum = [0, 0, 0];
      for (let k = 0; k < d.length; k += 4) { sum[0] += d[k]; sum[1] += d[k + 1]; sum[2] += d[k + 2]; }
      return sum.map((v) => v / (d.length / 4));
    }));
  }
  return swatchColors.get(f.img);
}
const leatherPhotos = new Map();
/**
 * The photograph with its leather in another color: inside the mask each pixel takes the new color,
 * kept as light or as dark as it was against the average of the leather, so folds, stitching and
 * reflections stay where they were. Returns the address of the new picture.
 */
function leatherPhoto(id, f) {
  const key = `${id}|${f.id}`;
  if (!leatherPhotos.has(key)) {
    leatherPhotos.set(key, (async () => {
      const p = S.photoSizes[id];
      const [photo, mask, rgb] = await Promise.all([imageOf(`assets/img/photo/${id}-${p.s[1]}.webp`), imageOf(`assets/img/mask/${id}.png`), leatherRgb(f)]);
      const w = photo.naturalWidth;
      const h = photo.naturalHeight;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(mask, 0, 0, w, h);
      const m = x.getImageData(0, 0, w, h).data;
      x.drawImage(photo, 0, 0, w, h);
      const pic = x.getImageData(0, 0, w, h);
      const d = pic.data;
      const lum = (k) => 0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2];
      let sum = 0;
      let n = 0;
      for (let k = 0; k < d.length; k += 4) if (m[k] > 200) { sum += lum(k); n++; }
      const mean = sum / Math.max(1, n);
      // the mask (made by _tools/make_masks.py): red, how much of the pixel takes the new color;
      // green, how much it loses its own color first (on the edges, where leather and wall mix);
      // blue, on the edges, the brightness of the leather just inside (0: the pixel's own)
      for (let k = 0; k < d.length; k += 4) {
        const a = m[k] / 255;
        const g = m[k + 1] / 255;
        if (!a && !g) continue;
        const own = lum(k);
        if (g) for (let j = 0; j < 3; j++) d[k + j] = d[k + j] * (1 - g) + own * g;
        if (!a) continue;
        const shade = Math.min(1.45, Math.max(0.25, (m[k + 2] || own) / mean));
        for (let j = 0; j < 3; j++) d[k + j] = d[k + j] * (1 - a) + Math.min(255, rgb[j] * shade) * a;
      }
      x.putImageData(pic, 0, 0);
      const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.92));
      return URL.createObjectURL(blob);
    })());
  }
  return leatherPhotos.get(key);
}
/** The pictures of the steering wheels in the panel, in the leather chosen. */
function paintWheelTiles() {
  const g = S.group('steering-wheel');
  const own = g && S.finishCard('camelia').items.find((i) => i.id === state.fin[g.id]);
  // no color of its own: the leather of the interior
  const rim = !own && g ? S.renderSpec(state)?.view('C6').tint?.wheel?.rimTo : null;
  const hex = rim && rim.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('');
  const f = own ?? (hex ? { id: `int-${hex}`, rgb: `#${hex}` } : null);
  for (const img of $$('.wheel img[data-photo]')) {
    const id = img.dataset.photo;
    const want = f && TINTED.has(id) ? `${id}|${f.id}` : '';
    if (img.dataset.leather === want) continue;
    img.dataset.leather = want;
    if (!want) { img.src = photoSmall(id); continue; }
    leatherPhoto(id, f).then((url) => { if (img.dataset.leather === want) img.src = url; }).catch(() => {});
  }
}

/** Shows the photograph of the stage in the leather chosen, or as it was. */
function paintLeather(pic, id, f) {
  const img = pic && $('img', pic);
  if (!img) return;
  if (img.dataset.srcset === undefined) img.dataset.srcset = img.getAttribute('srcset') ?? '';
  const want = f && TINTED.has(id) ? `${id}|${f.id}` : '';
  if (pic.dataset.leather === want) return;
  pic.dataset.leather = want;
  if (!want) {
    if (img.dataset.tinted) { img.setAttribute('srcset', img.dataset.srcset); delete img.dataset.tinted; }
    return;
  }
  leatherPhoto(id, f).then((url) => {
    if (pic.dataset.leather !== want) return; // another color was chosen meanwhile
    img.removeAttribute('srcset');
    img.src = url;
    img.dataset.tinted = '1';
  }).catch(() => {});
}

/** On the stage, the choice in hand: what is chosen in the open group, its swatch, its price. */
function renderNow(g) {
  const sideTag = $('#now-side');
  if (sideTag) sideTag.textContent = curStep().atelier ? '' : sideOf(g) === 'in' ? 'Cabin' : 'Exterior';
  if (g.virtual) {
    const p = S.partById[ui.partOpen];
    const look = p ? partLook(p) : null;
    const sw = $('#now-sw');
    sw.innerHTML = '';
    sw.classList.remove('is-color');
    sw.style.cssText = look?.sw ? `${look.sw};background-size:cover` : '';
    sw.hidden = !look?.sw;
    $('#now-name').textContent = p ? `${p.name}: ${look.text.replace(/^As /, 'as ')}` : groupSummary(g);
    $('#now-price').textContent = stepExtras({ groups: [g] });
    return;
  }
  $('#now-sw').style.cssText = '';
  const picked = S.selected(state, g);
  const o = lookedAt(g) ?? picked[0];
  const f = o && picked.length === 1 ? S.finishOf(state, g, o) : null;
  const sw = $('#now-sw');
  const img = f?.img;
  const rgb = f?.rgb ?? o?.swatch?.rgb;
  sw.innerHTML = img ? `<img src="${img}" width="180" height="180" alt="">` : '';
  sw.style.setProperty('--c', rgb ?? 'transparent');
  sw.classList.toggle('is-color', Boolean(rgb && !img));
  sw.hidden = !img && !rgb;
  const name = f ? f.name : picked.length ? picked.map((x) => x.name).join(', ') : 'Nothing yet';
  $('#now-name').textContent = name;
  const extra = stepExtras({ groups: [g] });
  $('#now-price').textContent = extra || (picked.length ? (S.includedBy(state, picked[0]) ? 'Included' : S.priceLabel(picked[0].price)) : '');
}

/** Light on the studio wall; dark in the cabin, from above and over photographs. */
function setTone() {
  // the GT Super SP's views are photographs with their own setting: dark around them
  const dark = ui.intro || main.dataset.mode === 'photos' || main.dataset.mode === 'atelier' || INSIDE.includes(ui.cam) || ui.cam === 'C5' || Boolean(state && S.model(state).render?.studio);
  main.dataset.tone = dark ? 'dark' : 'light';
  document.body.dataset.tone = main.dataset.tone;
}

/** Between the car and the photographs: the stage is covered for a moment, the mark and a line over carbon. */
let veilSeen = false;
let veilTimer = 0;
let lineAt = 0;
function veil() {
  const v = $('#veil');
  if (!v || reducedMotion.matches) return;
  $('#veil-line').textContent = LINES[lineAt++ % LINES.length];
  v.classList.add('is-on');
  clearTimeout(veilTimer);
  veilTimer = setTimeout(() => v.classList.remove('is-on'), 650);
}

/** The arrows go round the views outside, or those of the cabin. */
function stepCamera(by) {
  if (scene().photos) return;
  const set = INSIDE.includes(ui.cam) ? ins() : outs();
  ui.cam = set[(set.indexOf(ui.cam) + by + set.length) % set.length];
  renderStage();
}

function setSide(side) {
  if (side === 'photos') ui.look = 'photos';
  else {
    const inside = INSIDE.includes(ui.cam);
    ui.look = 'car';
    if (side === 'in' && !inside) ui.cam = ins()[0];
    else if (side === 'out' && inside) ui.cam = outs()[0];
  }
  renderStage();
}

/**
 * Shows a view of the car. The mirrored picture comes first (same origin, at once: the stage
 * is never empty and a new paint or cabin color answers immediately); the exact combination,
 * asked of the rendering service, cross-fades in when it arrives.
 */
/** The emblem layer of an exterior view, or null (the cabin, the view from above). */
const EMBLEM_VIEWS = new Set(['C0', 'C1', 'C3', 'C4']);

function emblemOf(view) {
  const m = S.model(state);
  return !view.inside && m.render?.model && EMBLEM_VIEWS.has(view.cam) ? `assets/img/emblem/${m.render.model}/${view.cam}.png` : null;
}
function showPlate(plate, view, alt, first) {
  const token = ++plateToken;
  const swap = (src) => {
    if (token !== plateToken) return;
    const [a, b] = $$('.plate-img', plate);
    const front = a.classList.contains('is-on') ? a : b.classList.contains('is-on') ? b : null;
    if (front && front.getAttribute('src') === src) { front.alt = alt; return; }
    const back = front === a ? b : a;
    back.src = src;
    back.alt = alt;
    back.classList.add('is-on');
    // the Totem emblem over the Alfa Romeo badges of the rendering, on the same picture (make_emblems.py)
    const emb = back.nextElementSibling;
    const embSrc = emblemOf(view);
    if (emb?.classList.contains('plate-emb')) { if (embSrc) emb.src = embSrc; emb.classList.toggle('is-on', Boolean(embSrc)); }
    if (front) { front.classList.remove('is-on'); front.alt = ''; front.nextElementSibling?.classList.remove('is-on'); }
  };
  // a picture is shown once it is ready, in the color chosen when the cabin is tinted, the glass in its tint
  const ready = (src) => (view.tint ? tinted(src, view.tint) : imageOf(src).then(() => src));
  const empty = !$('.plate-img.is-on', plate);
  if (first) $('.plate-img', plate).fetchPriority = 'high';
  const stage = main;
  if (view.src === view.fallback) {
    stage.dataset.busy = 'false';
    if (empty && !view.tint) swap(view.fallback);
    else ready(view.fallback).then(swap, () => swap(view.fallback));
    return;
  }
  // The exact picture comes from the rendering service. Meanwhile the picture on stage stays: the mirrored
  // one (finishes of the starting specification) shows only when the stage is empty or the service fails,
  // so the finishes chosen never flicker back and forth.
  if (empty) ready(view.fallback).then((src) => { if ($('.plate-img.is-on', plate) === null) swap(src); }, () => {});
  stage.dataset.busy = 'true';
  const done = () => { if (token === plateToken) stage.dataset.busy = 'false'; };
  ready(view.src).then((src) => { swap(src); done(); }, () => { ready(view.fallback).then(swap, () => swap(view.fallback)); done(); });
}

// ------------------------------------------------------------------ the GT Super SP, composed
/** A view of the SP in the paint, metal and leather chosen: its picture, then the Studio's engine (cabin.js). */
function composed(src, t) {
  const key = `${src}|${t.key}`;
  if (!tintedPics.has(key)) {
    tintedPics.set(key, (async () => {
      const pic = await imageOf(src, true);
      const c = document.createElement('canvas');
      c.width = pic.naturalWidth;
      c.height = pic.naturalHeight;
      c.getContext('2d', { willReadFrequently: true }).drawImage(pic, 0, 0);
      // a picture that could not be painted is never kept as if it were: the next request tries again (9 Dec 2026)
      if (!(await paintParts(c, t.parts))) { tintedPics.delete(key); return src; }
      const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.92));
      return URL.createObjectURL(blob);
    })());
  }
  return tintedPics.get(key);
}
/** The same view painted now, on a canvas, for the PDF: nothing kept from before, and null when the paint could
 *  not be laid (the PDF then says so instead of showing the car in the color of the photograph). */
async function composedNow(src, t) {
  const pic = await imageOf(src, true);
  const c = document.createElement('canvas');
  c.width = pic.naturalWidth;
  c.height = pic.naturalHeight;
  c.getContext('2d', { willReadFrequently: true }).drawImage(pic, 0, 0);
  return (await paintParts(c, t.parts)) || (await paintParts(c, t.parts)) ? c : null;
}

// ------------------------------------------------------------------ the cabin in the exact color of the leather
const tintedPics = new Map();
const WHEEL = 'assets/img/cabin-wheel/';
/**
 * A cabin rendering as the configuration makes it:
 *  1. moved from the color it was rendered in to the color chosen (the tint map says, for each pixel, how
 *     much it follows the upholstery, so stitching, folds and reflections stay where the renderer put them);
 *     the rim of the Totem Indy takes the leather chosen for the wheel;
 *  2. with a Totem Design or a Bespoke wheel: the rendering's own rim filled with the dashboard around it,
 *     the GT Electric's instruments and dials, and the wheel laid over, the Totem Design's leather in the
 *     color chosen for it.
 * Returns the address of the picture.
 */
function tinted(src, t) {
  if (t.glass) return glazed(src, t);
  if (t.sp) return composed(src, t);
  const key = `${src}|${t.key}`;
  if (!tintedPics.has(key)) {
    tintedPics.set(key, (async () => {
      const W = t.wheel;
      const over = W && W.kind !== 'indy';
      const [pic, map, rim, fill, wheel, leather, extras, susp, shade, spokes] = await Promise.all([
        imageOf(src, true),
        imageOf(t.map),
        W ? imageOf(`${WHEEL}rim_C6.png`) : null,
        over ? imageOf(`${WHEEL}fill_C6.png`) : null,
        over ? imageOf(`${WHEEL}${W.kind}_C6.png`) : null,
        over && W.rimTo ? imageOf(`${WHEEL}${W.kind}_C6_leather.png`) : null,
        over && W.extras ? imageOf(`${WHEEL}ME_C6_extras.png`) : null,
        // the two knobs of the electronic suspension, only with it
        over && W.susp ? imageOf(`${WHEEL}ME_C6_susp.png`) : null,
        // the shadow the wheel throws on the dashboard
        over ? imageOf(`${WHEEL}${W.kind}_C6_shadow.png`) : null,
        // where the spokes and hub of the rendering's own wheel were, and what lies behind them: leather, the
        // dark recess of the column or metal, each rebuilt from pixels of its own kind (_tools/make_clean_plate.py)
        over ? imageOf(`${WHEEL}clean_C6.png`) : null,
      ]);
      const w = pic.naturalWidth;
      const h = pic.naturalHeight;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true });
      const read = (im) => { if (!im) return null; x.clearRect(0, 0, w, h); x.drawImage(im, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; };
      const m = read(map);
      const r = read(rim);
      const f = read(fill);
      const ov = read(wheel);
      const lw = read(leather);
      const ex = read(extras);
      const kn = read(susp);
      const sh = read(shade);
      const sp = read(spokes);
      x.clearRect(0, 0, w, h);
      x.drawImage(pic, 0, 0, w, h);
      let img = x.getImageData(0, 0, w, h);
      let d = img.data;
      // 1. the leather: the upholstery, and the Indy's rim in the leather of the wheel
      const up = [0, 1, 2].map((j) => (t.to ? (t.to[j] - t.from[j]) * t.scale : 0));
      const rimTo = W && W.kind === 'indy' ? W.rimTo : null;
      const rs = rimTo ? [0, 1, 2].map((j) => (rimTo[j] - t.from[j]) * t.scale) : up;
      for (let k = 0; k < d.length; k += 4) {
        const b = m[k];
        if (b < 4) continue;
        const q = r ? r[k] / 255 : 0;
        d[k] += b * (up[0] * (1 - q) + rs[0] * q);
        d[k + 1] += b * (up[1] * (1 - q) + rs[1] * q);
        d[k + 2] += b * (up[2] * (1 - q) + rs[2] * q);
      }
      // 1b. the parts dressed apart and the cloths, drawn by the Studio's engine on the picture so far (cabin.js)
      if (t.parts) {
        x.putImageData(img, 0, 0);
        if (await paintParts(c, t.parts)) { img = x.getImageData(0, 0, w, h); d = img.data; }
      }
      if (over) {
        // 2. the old rim under the new wheel: the nearest pixels of the dashboard around it
        const before = new Uint8ClampedArray(d);
        for (let k = 0; k < d.length; k += 4) {
          if (!f[k + 2]) continue;
          const p = k / 4;
          const s2 = ((((p / w) | 0) + f[k + 1] - 128) * w + (p % w) + f[k] - 128) * 4;
          d[k] = before[s2];
          d[k + 1] = before[s2 + 1];
          d[k + 2] = before[s2 + 2];
        }
        if (sp) rebuild(d, w, h, sp);
        if (sh) {
          for (let k = 0; k < d.length; k += 4) {
            const o = 1 - sh[k] / 255;
            if (o < 1) { d[k] *= o; d[k + 1] *= o; d[k + 2] *= o; }
          }
        }
        // the Totem Design's leather in the color chosen, kept as light or dark as it was
        if (lw) {
          let sum = 0;
          let n = 0;
          const lum = (a, k) => 0.299 * a[k] + 0.587 * a[k + 1] + 0.114 * a[k + 2];
          for (let k = 0; k < ov.length; k += 4) if (lw[k] > 200) { sum += lum(ov, k); n++; }
          const mean = sum / Math.max(1, n);
          for (let k = 0; k < ov.length; k += 4) {
            const a = lw[k] / 255;
            if (!a) continue;
            const shade = Math.min(1.45, Math.max(0.25, lum(ov, k) / mean));
            for (let j = 0; j < 3; j++) ov[k + j] = ov[k + j] * (1 - a) + Math.min(255, W.rimTo[j] * 255 * shade) * a;
          }
        }
        for (const lay of [ex, kn, ov]) {
          if (!lay) continue;
          for (let k = 0; k < d.length; k += 4) {
            const a = lay[k + 3] / 255;
            if (!a) continue;
            d[k] = d[k] * (1 - a) + lay[k] * a;
            d[k + 1] = d[k + 1] * (1 - a) + lay[k + 1] * a;
            d[k + 2] = d[k + 2] * (1 - a) + lay[k + 2] * a;
          }
        }
      }
      x.putImageData(img, 0, 0);
      // JPEG: encoded several times faster than WebP, at no visible cost on a rendering
      const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.92));
      return URL.createObjectURL(blob);
    })());
    tintedPics.get(key).catch(() => tintedPics.delete(key));
  }
  return tintedPics.get(key);
}

/**
 * The dashboard behind the rendering's own wheel (owner, 26 Nov 2026: hide its spokes for good). map: RGB of
 * clean_C6.png. In the hole the three channels say, out of 200, how much of the pixel is leather, the dark
 * recess of the column, or metal; elsewhere a channel at 255 says the kind of a pixel that may be read. Each
 * kind is spread into the hole from pixels of that kind only (push-pull), so the light dashboard and the dark
 * recess keep their edge instead of blending into a smudge.
 */
function rebuild(d, w, h, map) {
  const inHole = (k) => { const s = map[k] + map[k + 1] + map[k + 2]; return s > 150 && s < 230; };
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inHole((y * w + x) * 4)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return;
  x0 = Math.max(0, x0 - 40); y0 = Math.max(0, y0 - 40); x1 = Math.min(w - 1, x1 + 40); y1 = Math.min(h - 1, y1 + 40);
  const box = { x0, y0, W0: x1 - x0 + 1, H0: y1 - y0 + 1 };
  const cols = [0, 1, 2].map((kind) => pushPull(d, w, box, (k) => (!inHole(k) && map[k + kind] === 255 ? 1 : 0)));
  for (let y = 0; y < box.H0; y++) for (let x = 0; x < box.W0; x++) {
    const k = ((y + y0) * w + x + x0) * 4;
    if (!inHole(k)) continue;
    const i = (y * box.W0 + x) * 3;
    for (let j = 0; j < 3; j++) d[k + j] = (cols[0][i + j] * map[k] + cols[1][i + j] * map[k + 1] + cols[2][i + j] * map[k + 2]) / 200;
  }
}

/**
 * Spreads the pixels of a picture that count (weight 1) over a box of it: averaged down a pyramid, then brought
 * back up with bilinear steps, so the colours blend smoothly. Returns the RGB of the box.
 */
function pushPull(d, w, { x0, y0, W0, H0 }, weight) {
  let c = new Float32Array(W0 * H0 * 3);
  let wt = new Float32Array(W0 * H0);
  for (let y = 0; y < H0; y++) for (let x = 0; x < W0; x++) {
    const k = ((y + y0) * w + x + x0) * 4;
    const i = y * W0 + x;
    const v = weight(k);
    wt[i] = v;
    c[i * 3] = d[k] * v; c[i * 3 + 1] = d[k + 1] * v; c[i * 3 + 2] = d[k + 2] * v;
  }
  const levels = [];
  let lw = W0;
  let lh = H0;
  while (lw > 1 || lh > 1) {
    levels.push({ c, wt, lw, lh });
    const nw = Math.ceil(lw / 2);
    const nh = Math.ceil(lh / 2);
    const nc = new Float32Array(nw * nh * 3);
    const nwt = new Float32Array(nw * nh);
    for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
      const i = y * lw + x;
      const j = (y >> 1) * nw + (x >> 1);
      nwt[j] += wt[i];
      nc[j * 3] += c[i * 3]; nc[j * 3 + 1] += c[i * 3 + 1]; nc[j * 3 + 2] += c[i * 3 + 2];
    }
    for (let j = 0; j < nw * nh; j++) {
      const sw = nwt[j];
      const f = sw > 0 ? Math.min(1, sw) / sw : 0;
      nc[j * 3] *= f; nc[j * 3 + 1] *= f; nc[j * 3 + 2] *= f;
      nwt[j] = Math.min(1, sw);
    }
    c = nc; wt = nwt; lw = nw; lh = nh;
  }
  // colours of the coarsest level, then each finer level takes what it lacks from the one above (bilinear)
  let col = new Float32Array(3);
  for (let j = 0; j < 3; j++) col[j] = wt[0] > 0 ? c[j] / wt[0] : 0;
  let cw = 1;
  let ch = 1;
  for (let l = levels.length - 1; l >= 0; l--) {
    const { c: fc, wt: fw, lw: fwid, lh: fhei } = levels[l];
    const out = new Float32Array(fwid * fhei * 3);
    for (let y = 0; y < fhei; y++) {
      const sy = Math.min(ch - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
      const ya = Math.floor(sy); const yb = Math.min(ch - 1, ya + 1); const ty = sy - ya;
      for (let x = 0; x < fwid; x++) {
        const sx = Math.min(cw - 1, Math.max(0, (x + 0.5) / 2 - 0.5));
        const xa = Math.floor(sx); const xb = Math.min(cw - 1, xa + 1); const tx = sx - xa;
        const i = y * fwid + x;
        const lack = 1 - fw[i];
        for (let j = 0; j < 3; j++) {
          const up = (col[(ya * cw + xa) * 3 + j] * (1 - tx) + col[(ya * cw + xb) * 3 + j] * tx) * (1 - ty)
            + (col[(yb * cw + xa) * 3 + j] * (1 - tx) + col[(yb * cw + xb) * 3 + j] * tx) * ty;
          out[i * 3 + j] = fc[i * 3 + j] + lack * up;
        }
      }
    }
    col = out; cw = fwid; ch = fhei;
  }
  return col;
}

/**
 * An exterior rendering with its windows in the tint chosen. The renderings show smoked glass: clear glass
 * lets more of the cabin through; privacy darkens the side and rear windows, the windscreen stays as it is;
 * green gives the period cast. The bright reflections on the glass stay as the renderer made them.
 * The mask (_tools/make_glass_masks.py): red, how much of the pixel is glass; green, how much is windscreen.
 */
function glazed(src, t) {
  const key = `${src}|${t.key}`;
  if (!tintedPics.has(key)) {
    tintedPics.set(key, (async () => {
      const [pic, map] = await Promise.all([imageOf(src, true), imageOf(t.glass.map)]);
      const w = pic.naturalWidth;
      const h = pic.naturalHeight;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(map, 0, 0, w, h);
      const m = x.getImageData(0, 0, w, h).data;
      x.drawImage(pic, 0, 0, w, h);
      const img = x.getImageData(0, 0, w, h);
      const d = img.data;
      const kind = t.glass.kind;
      for (let k = 0; k < d.length; k += 4) {
        const a = m[k] / 255;
        if (!a) continue;
        const r = d[k];
        const g = d[k + 1];
        const b = d[k + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const u = Math.min(1, Math.max(0, (lum - 150) / 85));
        const keep = 1 - u * u * (3 - 2 * u);
        let q = a;
        let to;
        if (kind === 'clear') to = [r * 1.7 + 10, g * 1.7 + 10, b * 1.7 + 10];
        else if (kind === 'privacy') { q = a * (1 - m[k + 1] / 255) * keep; to = [r * 0.38, g * 0.38, b * 0.38]; }
        else if (kind === 'green') { q = a * keep; to = [r * 0.88, g * 1.12 + 9, b * 0.97 + 5]; }
        else continue;
        d[k] = r + (Math.min(255, to[0]) - r) * q;
        d[k + 1] = g + (Math.min(255, to[1]) - g) * q;
        d[k + 2] = b + (Math.min(255, to[2]) - b) * q;
      }
      x.putImageData(img, 0, 0);
      const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.92));
      return URL.createObjectURL(blob);
    })());
    tintedPics.get(key).catch(() => tintedPics.delete(key));
  }
  return tintedPics.get(key);
}

/** The other views of the car, asked of the rendering service ahead of the visitor: turning the car waited
 *  for each view the first time (owner, 27 Nov 2026). The two neighbours first, then the rest; on a
 *  connection that saves data, the neighbours only. */
let outTimer = 0;
function prepareOutside() {
  clearTimeout(outTimer);
  if (INSIDE.includes(ui.cam) || main.dataset.mode !== 'render') return;
  outTimer = setTimeout(() => {
    // the picture on stage first: the other views wait until it has arrived, so they never slow it down
    if (main.dataset.busy === 'true') { prepareOutside(); return; }
    const spec = S.renderSpec(state);
    if (!spec) return;
    const all = outs();
    const at = all.indexOf(ui.cam);
    const n = all.length;
    const near = [...new Set([all[(at + 1) % n], all[(at + n - 1) % n]])].filter((c) => c !== ui.cam);
    const lean = navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType ?? '');
    const cams = lean ? near : [...near, ...all.filter((c) => c !== ui.cam && !near.includes(c))];
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 200));
    cams.forEach((cam, i) => setTimeout(() => idle(() => {
      const v = spec.view(cam);
      (v.tint ? tinted(v.src, v.tint) : imageOf(v.src)).catch(() => {});
      const emb = emblemOf(v);
      if (emb) imageOf(emb).catch(() => {});
    }), i < 2 ? 0 : 600));
  }, 350);
}

/** The picture a choice will bring, asked for as soon as the pointer rests on it or the finger touches it, so
 *  the rendering service is already answering when the click comes (owner, 7 Dec 2026: choices felt slow). */
let intentKey = '';
let intentTimer = 0;
function prefetchChoice(input) {
  if (!state || !input || input.disabled || input.checked || !main.classList.contains('conf')) return;
  const key = `${input.dataset.opt ?? ''}|${input.dataset.fin ?? ''}|${input.value}|${ui.cam}`;
  if (key === intentKey) return;
  intentKey = key;
  const next = structuredClone(state);
  if (input.dataset.opt) S.choose(next, input.dataset.opt, input.value);
  else if (input.dataset.fin) S.chooseFinish(next, input.dataset.fin, input.value);
  else return;
  const v = S.renderSpec(next)?.view(ui.cam);
  if (v && v.src !== v.fallback) imageOf(v.src).catch(() => {});
}
const choiceOf = (e) => e.target.closest?.('label')?.querySelector('input[data-opt], input[data-fin]');
document.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  clearTimeout(intentTimer);
  const input = choiceOf(e);
  if (input) intentTimer = setTimeout(() => prefetchChoice(input), 90);
});
document.addEventListener('pointerdown', (e) => prefetchChoice(choiceOf(e)));

/** The cabin pictures the visitor may ask for next, prepared while the browser is idle. */
let prepTimer = 0;
function prepareCabin() {
  clearTimeout(prepTimer);
  prepTimer = setTimeout(() => {
    const spec = S.renderSpec(state);
    if (!spec) return;
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 200));
    for (const cam of ins()) {
      idle(() => {
        const v = spec.view(cam);
        if (v.tint) tinted(v.src, v.tint).catch(() => tinted(v.fallback, v.tint).catch(() => {}));
        else imageOf(v.src, true).catch(() => {});
      });
    }
  }, 500);
}

// the phone is turned, or the window crosses the width of the side-by-side layout: the controls change place
wide.addEventListener('change', () => { if (state) { dock(); renderStage(); } });
// the photographs of the atelier's options stand beside the list or open inside it, by the width of the screen
narrow.addEventListener('change', () => { if (state && curStep().atelier) renderPanel(0); });



// ================================================================== summary, enquiry, contact
const sheet = $('#summary');

function specText() {
  const m = S.model(state);
  const t = S.totals(state);
  const rows = [];
  let chapter = '';
  for (const l of S.lines(state)) {
    const c = chapterOf(l.group.chapter);
    if (c.id !== chapter) { chapter = c.id; rows.push('', `${c.numeral}. ${c.title.toUpperCase()}`); }
    const what = [l.option.name, l.finish && `${l.finish.name}${l.finish.code ? ` (${l.finish.code})` : ''}`].filter(Boolean).join(', ');
    rows.push(`${l.group.title}: ${what}${l.option.code ? ` [${l.option.code}]` : ''}  ${S.priceLabel(l.price)}${l.note ? `\n   Note: ${l.note}` : ''}`);
  }
  return [
    m.name,
    linkNow(),
    ...rows,
    '',
    `Base price: ${S.euro(t.base)}`,
    `Options: ${S.euro(t.options)}`,
    `Total, excluding VAT: ${S.totalLabel(t)}${t.requests ? ` + ${t.requests} on request` : ''}`,
  ].join('\n');
}

function summaryRows(editable) {
  const all = S.lines(state);
  return S.chaptersOf(state).map((c) => {
    const rows = all.filter((l) => l.group.chapter === c.id);
    if (!rows.length) return '';
    return `
      <section class="sum-chapter">
        <h3><span>${c.numeral}</span> ${esc(c.title)}</h3>
        <ul class="sum-rows">
          ${rows.map((l) => `
            <li class="sum-row${l.price.type === 'standard' ? ' is-std' : ''}">
              <span class="sum-what">${esc(l.group.title)}</span>
              <span class="sum-choice">${esc(l.option.name)}${l.finish ? `, ${esc(l.finish.name)}${l.finish.code ? ` <span class="chip-code">${esc(l.finish.code)}</span>` : ''}` : ''}${l.needsFinish ? '<span class="sum-note">Color to be chosen with the atelier</span>' : ''}${l.note ? `<span class="sum-note">${esc(l.note)}</span>` : ''}</span>
              <span class="sum-code">${esc(l.option.code ?? '')}</span>
              <span class="sum-price">${esc(S.priceLabel(l.price))}</span>
              ${editable ? `<button type="button" class="link" data-edit="${l.group.id}" aria-label="Edit ${esc(l.group.title)}">Edit</button>` : ''}
            </li>`).join('')}
        </ul>
      </section>`;
  }).join('');
}

function summaryPicture() {
  const m = S.model(state);
  const v = S.renderSpec(state).view('C1');
  const emb = emblemOf({ ...v, cam: 'C1' });
  return `<img src="${v.src}" data-fallback="${v.fallback}" width="1600" height="900" alt="${esc(m.name)}, rendering of the configuration">${emb ? `<img class="sum-emb" src="${emb}" width="1600" height="900" alt="" aria-hidden="true">` : ''}`;
}

function totalsHtml() {
  const m = S.model(state);
  const t = S.totals(state);
  return `
    <dl class="sum-totals">
      <div><dt>Base price</dt><dd>${S.euro(t.base)}</dd></div>
      <div><dt>Options</dt><dd>${t.hasFrom ? 'from ' : ''}${S.euro(t.options)}</dd></div>
      ${t.requests ? `<div><dt>Quoted individually</dt><dd>${t.requests} on request</dd></div>` : ''}
      <div class="sum-total"><dt>Total</dt><dd>${S.totalLabel(t)}</dd></div>
    </dl>
    <p class="sum-vat">${esc(m.priceNote)}</p>`;
}

const formHtml = (modelId, button) => `
  <form id="enquiry-form" novalidate data-model="${modelId}">
    <div class="field"><label for="eq-name">Name</label><input id="eq-name" name="name" type="text" autocomplete="name" required aria-describedby="eq-name-err"><p class="field-error" id="eq-name-err" hidden>Enter your name.</p></div>
    <div class="field"><label for="eq-email">E-mail</label><input id="eq-email" name="email" type="email" autocomplete="email" required aria-describedby="eq-email-err"><p class="field-error" id="eq-email-err" hidden>Enter an e-mail address the atelier can answer.</p></div>
    <div class="field"><label for="eq-country">Country</label><input id="eq-country" name="country" type="text" autocomplete="country-name"></div>
    <div class="field"><label for="eq-phone">Telephone, optional</label><input id="eq-phone" name="telephone" type="tel" autocomplete="tel"></div>
    <div class="field field-wide"><label for="eq-message">Message, optional</label><textarea id="eq-message" name="message" rows="3" maxlength="2000"></textarea></div>
    <p class="field-wide enquiry-foot">
      <button type="submit" class="btn btn-solid">${button}</button>
      <span class="enquiry-status" id="enquiry-status" role="status"></span>
    </p>
  </form>`;

function showSheet() {
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}

function openSummary(toEnquiry) {
  const m = S.model(state);
  sheet.innerHTML = `
    <div class="sheet-in sum-in">
      <header class="sheet-head sum-head">
        <h2 id="summary-title" class="sum-logo"><img src="${m.logo}" alt="Your ${esc(m.short)}"></h2>
        <button type="button" class="link" data-close>Close</button>
      </header>
      <div class="sum-layout">
        <div class="sum-picture sum-ext">${summaryPicture()}</div>
        <aside class="sum-side" aria-label="Total and next steps">
          ${totalsHtml()}
          <div class="sum-actions">
            <button type="button" class="btn btn-solid" data-goto-enquiry>Enquire</button>
            <button type="button" class="sum-act" data-save hidden>Save configuration</button>
            <button type="button" class="sum-act" data-pdf>Save PDF</button>
            <button type="button" class="sum-act" data-copy>Copy link</button>
          </div>
          <p class="sum-hint" id="sum-hint">The link holds the whole configuration, to return to it on any device or share it.</p>
        </aside>
        <div class="sum-strip">
          <div class="sum-picture sum-cabin"><img id="sum-cabin" alt="${esc(m.name)}, the cabin" width="1600" height="900" decoding="async"></div>
          ${summaryGallery()}
        </div>
        <div class="sum-list">${summaryRows(true)}</div>
        <section class="enquiry" id="enquiry" aria-labelledby="enquiry-title">
          <h3 id="enquiry-title">Send it to the atelier</h3>
          <p>The atelier receives this configuration with its link and replies by e-mail. Nothing is ordered here: every specification is reviewed and confirmed with you before a proposal.</p>
          ${formHtml(m.id, 'Send the enquiry')}
        </section>
      </div>
      <p class="sheet-legal">${DISCLAIMER}</p>
    </div>`;
  const img = $('.sum-picture img[data-fallback]', sheet);
  img.addEventListener('error', () => { if (img.src !== new URL(img.dataset.fallback, location.href).href) img.src = img.dataset.fallback; }, { once: true });
  // the cabin as configured, beside the car
  {
    const v = S.renderSpec(state)?.view('C6');
    const cabin = $('#sum-cabin', sheet);
    if (v && cabin) (v.tint ? tinted(v.src, v.tint).catch(() => tinted(v.fallback, v.tint)) : Promise.resolve(v.src)).then((src) => { cabin.src = src; }).catch(() => { cabin.src = v.fallback; });
  }
  showSheet();
  codeLine();
  if (toEnquiry) requestAnimationFrame(() => { $('#enquiry', sheet).scrollIntoView({ block: 'start' }); $('#eq-name', sheet).focus({ preventScroll: true }); });
}

/**
 * The code of the configuration under review, from the server: written in the review with what it means,
 * and the button that saves it. Without the server the review keeps the long link.
 */
async function codeLine() {
  const model = state.model;
  const token = S.encode(state);
  const rec = await SV.codeFor(model, token).catch(() => null);
  if (!rec || !sheet.open || !state || state.model !== model || S.encode(state) !== token) return rec;
  const hint = $('#sum-hint', sheet);
  const btn = $('[data-save]', sheet);
  if (!hint || !btn) return rec;
  const saved = rec.kind === 'saved';
  btn.hidden = false;
  btn.textContent = saved ? 'Saved' : 'Save configuration';
  btn.setAttribute('aria-pressed', String(saved));
  hint.innerHTML = `Configuration <strong class="sum-codeword">${esc(rec.code)}</strong>. ${saved
    ? 'Saved with the atelier: the code and the link open it on any device.'
    : `The code and the link open it on any device for ${SV.DAYS} days. Saved, it stays with the atelier.`}`;
  return rec;
}

/** The configuration as a PDF, saved at once: the car, its cabin, the code, the link and every choice. */
async function savePdf(btn) {
  const m = S.model(state);
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Preparing…';
  try {
    const rec = await SV.codeFor(state.model, S.encode(state)).catch(() => null);
    // the link written in the document: never a local address (owner, 27 Nov 2026)
    const here = rec ? SV.shortLink(rec.code) : S.linkFor(state);
    const local = /^(localhost|127\.|\[::1\]|.*\.(localhost|test)$)/.test(location.hostname);
    const link = CONFIG.publicBase ? here.replace(/^[^?#]*/, CONFIG.publicBase) : local ? '' : here;
    const spec = S.renderSpec(state);
    // a rendering the canvas may read: the remote one when its server allows it, the local one otherwise
    // (9 Dec 2026) the views of the SP are painted anew for the document, one after the other, and a view whose
    // paint could not be laid is left out rather than shown in the color of its photograph
    const pic = (v) => (!v ? Promise.resolve(null)
      : v.tint?.sp ? composedNow(v.src, v.tint).catch(() => null)
      : (v.tint ? tinted(v.src, v.tint).catch(() => tinted(v.fallback, v.tint)) : Promise.resolve(v.src))
        .then((src) => imageOf(src, true))
        .catch(() => imageOf(v.fallback).catch(() => null)));
    const embC1 = emblemOf({ ...spec.view('C1'), cam: 'C1' });
    const embC3 = emblemOf({ ...spec.view('C3'), cam: 'C3' });
    // the photographs of what was chosen beyond the starting specification
    const chosen = [];
    for (const g of S.visibleGroups(state)) for (const o of S.selected(state, g)) {
      if (o.photo && S.photoSizes[o.photo] && o.price?.type !== 'standard' && !chosen.some((c) => c.o.photo === o.photo)) chosen.push({ g, o });
    }
    const ext0 = await pic(spec?.view('C1'));
    const rear0 = await pic(spec?.view('C3'));
    const cabin0 = await pic(spec?.view('C6'));
    const [wordmark, emb, emb3, ...shots] = await Promise.all([
      imageOf('assets/img/brand/totem-wordmark-black.svg').catch(() => null),
      embC1 ? imageOf(embC1).catch(() => null) : null,
      embC3 ? imageOf(embC3).catch(() => null) : null,
      ...chosen.slice(0, 12).map(({ o }) => imageOf(`assets/img/photo/${o.photo}-${S.photoSizes[o.photo].s[1]}.webp`).catch(() => null)),
    ]);
    // a picture with something drawn over it, as on the stage
    const over = (img, draw) => {
      if (!img) return img;
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || img.width || 1600;
      c.height = img.naturalHeight || img.height || 900;
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0, c.width, c.height);
      draw(x, c.width, c.height);
      return c;
    };
    // the Totem emblem over the badges of the renderings; the soft shade on the hub of the Indy
    const ext = emb ? over(ext0, (x, w, h) => x.drawImage(emb, 0, 0, w, h)) : ext0;
    const rear = emb3 ? over(rear0, (x, w, h) => x.drawImage(emb3, 0, 0, w, h)) : rear0;
    const swg = S.group('steering-wheel');
    const indy = Boolean(swg) && (S.selected(state, swg)[0]?.id ?? 'indy') === 'indy';
    const cabin = indy ? over(cabin0, (x, w, h) => {
      const cx = 0.35156 * w, cy = 0.41306 * h, r = 0.0175 * w;
      const gr = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      gr.addColorStop(0, 'rgba(9,9,10,0.62)'); gr.addColorStop(0.62, 'rgba(9,9,10,0.62)'); gr.addColorStop(1, 'rgba(9,9,10,0)');
      x.fillStyle = gr; x.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    }) : cabin0;
    const paint = S.finishOf(state, S.group('paint'), S.selected(state, S.group('paint'))[0] ?? {});
    const leather = S.cabinLeather(state);
    const lead = [paint?.name && `Painted in ${paint.name}`, leather?.item?.name && `the cabin in ${leather.item.name}`].filter(Boolean).join(', ');
    const t = S.totals(state);
    const totals = [
      ['Base price', S.euro(t.base)],
      ['Options', `${t.hasFrom ? 'from ' : ''}${S.euro(t.options)}`],
      ...(t.requests ? [['Quoted individually', `${t.requests} on request`]] : []),
      ['Total', S.totalLabel(t)],
    ];
    const all = S.lines(state);
    const chapters = S.chaptersOf(state).map((c) => ({
      title: `${c.numeral}  ${c.title}`,
      rows: all.filter((l) => l.group.chapter === c.id).map((l) => ({
        what: l.group.title,
        choice: [l.option.name, l.finish && `${l.finish.name}${l.finish.code ? ` (${l.finish.code})` : ''}`].filter(Boolean).join(', '),
        code: l.option.code ?? '',
        price: S.priceLabel(l.price),
        note: [l.needsFinish ? 'Color to be chosen with the atelier' : '', l.note ?? ''].filter(Boolean).join('. '),
        std: l.price.type === 'standard',
      })),
    })).filter((c) => c.rows.length);
    const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const blob = await configurationPdf({
      title: m.name,
      date: `Configuration of ${date}`,
      wordmark,
      lead: lead ? `${lead}.` : '',
      specs: m.specs ?? [],
      motto: 'Coach-built elegance screaming pure Italian.',
      pictures: [ext, rear, cabin],
      choices: chosen.slice(0, 12).map(({ g, o }, k) => ({ img: shots[k], name: o.name, price: `${g.title}, ${S.priceLabel(o.price)}` })).filter((c) => c.img),
      totals,
      priceNote: m.priceNote,
      code: rec?.code ?? '',
      link,
      chapters,
      legal: `Renderings and colors are indicative; every configuration is confirmed with the atelier before an order. ${DISCLAIMER}`,
      fileTitle: `${m.name}, configuration${rec ? ` ${rec.code}` : ''}`,
    });
    download(blob, `${`Totem ${m.short} ${rec?.code ?? new Date().toISOString().slice(0, 10)}`.replace(/[^\w-]+/g, '-')}.pdf`);
    say('The PDF is saved in your downloads.');
  } catch (e) {
    console.error(e);
    say('The PDF could not be made now: copy the link instead.');
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}

/** The photographs of what was chosen beyond the starting specification, in a row, each with its name. */
function summaryGallery() {
  const seen = new Set();
  const items = [];
  for (const g of S.visibleGroups(state)) {
    for (const o of S.selected(state, g)) {
      if (!o.photo || !S.photoSizes[o.photo] || seen.has(o.photo) || o.price?.type === 'standard') continue;
      seen.add(o.photo);
      items.push(o);
    }
  }
  if (!items.length) return '';
  // tiles in the mosaic beside the cabin, each name written on its photograph
  return items.slice(0, 14).map((o) => `<figure class="sum-tile">${photo(o.photo, { sizes: '(min-width: 1000px) 150px, 33vw', alt: o.name })}<figcaption>${esc(o.name)}</figcaption></figure>`).join('');
}

/** The cars that are not configured here: a word to the atelier. */
function openContact(modelId) {
  const m = S.catalogue.modelById[modelId];
  // a scene (owner, 7 Dec 2026): the car across the whole width, arriving from the right; under it the emblem,
  // the words and the form side by side, so no part of the sheet is left empty
  const [w, h] = m.hero.size;
  const [tw, th] = m.hero.tallSize;
  sheet.innerHTML = `
    <div class="sheet-contact" style="--ar:${(w / h).toFixed(4)}; --art:${(tw / th).toFixed(4)}">
      <picture class="ct-stage">
        <source media="(max-width: 699px)" srcset="${heroSet(m.hero.tall)}" sizes="100vw" width="${tw}" height="${th}">
        <img src="${heroPath(m.hero.wide, 1600)}" srcset="${heroSet(m.hero.wide)}" sizes="100vw" width="${w}" height="${h}" alt="${esc(m.name)}" fetchpriority="high" decoding="async">
      </picture>
      <button type="button" class="btn ct-close" data-close>Close</button>
      <section class="enquiry ct-body" id="enquiry" aria-labelledby="summary-title">
        <div class="ct-intro">
          <h2 id="summary-title" class="ct-name"><img src="${m.logo}" alt="${esc(m.name)}"></h2>
          <h3 id="enquiry-title">Contact the atelier</h3>
          <p>The ${esc(m.short)} is specified in conversation with the atelier, not online. Leave your details and the atelier replies by e-mail.</p>
        </div>
        ${formHtml(m.id, 'Send')}
      </section>
      <p class="sheet-legal ct-legal">${DISCLAIMER}</p>
    </div>`;
  showSheet();
  // 15 Dec 2026 (owner: "Enquire on the T12: the animation is buggy, above all on phones"): on a touch screen, writing
  // in the first field at once called the keyboard while the photograph was still rising, and the sheet was pushed
  // about under it. The field is taken at once only where there is a keyboard already (a mouse or trackpad).
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) requestAnimationFrame(() => $('#eq-name', sheet).focus({ preventScroll: true }));
}

sheet.addEventListener('click', async (e) => {
  if (e.target === sheet) return sheet.close(); // click on the backdrop
  const t = e.target.closest('[data-close],[data-copy],[data-pdf],[data-edit],[data-goto-enquiry],[data-save]');
  if (!t) return;
  if ('close' in t.dataset) return sheet.close();
  if ('gotoEnquiry' in t.dataset) { $('#enquiry', sheet).scrollIntoView({ block: 'start', behavior: smooth() }); return $('#eq-name', sheet).focus({ preventScroll: true }); }
  if ('edit' in t.dataset) {
    const g = S.group(t.dataset.edit);
    sheet.close();
    return goStep(g.step.id, 1);
  }
  if ('pdf' in t.dataset) return savePdf(t);
  if ('save' in t.dataset) {
    if (SV.isSaved(state.model, S.encode(state))) return say('This configuration is saved.');
    t.disabled = true;
    t.textContent = 'Saving…';
    const rec = await SV.save(state.model, S.encode(state));
    t.disabled = false;
    if (rec) { await codeLine(); return say(`Saved as ${rec.code}.`); }
    t.textContent = 'Save configuration';
    return say('It could not be saved now: copy the link instead.');
  }
  if ('copy' in t.dataset) {
    // the code is usually there already, asked when the review opened
    let link = linkNow();
    if (link === S.linkFor(state)) link = await codeLine().then((r) => (r ? SV.shortLink(r.code) : link)).catch(() => link);
    try {
      await navigator.clipboard.writeText(link);
      t.textContent = 'Link copied';
      say('Link copied.');
    } catch {
      prompt('Copy the link of this configuration', link);
    }
    setTimeout(() => { t.textContent = 'Copy link'; }, 2400);
  }
});

sheet.addEventListener('submit', async (e) => {
  if (e.target.id !== 'enquiry-form') return;
  e.preventDefault();
  const form = e.target;
  let firstBad = null;
  for (const id of ['eq-name', 'eq-email']) {
    const input = $(`#${id}`, form);
    const ok = input.checkValidity();
    $(`#${id}-err`, form).hidden = ok;
    input.setAttribute('aria-invalid', String(!ok));
    if (!ok && !firstBad) firstBad = input;
  }
  if (firstBad) return firstBad.focus();

  const data = Object.fromEntries(new FormData(form));
  const status = $('#enquiry-status', form);
  const button = $('button[type="submit"]', form);
  const m = S.catalogue.modelById[form.dataset.model];
  // a configuration travels with the enquiry only when one is open for this model
  const configured = Boolean(state) && state.model === m.id;
  if (configured) await SV.save(state.model, S.encode(state)).catch(() => null);
  const subject = configured ? `Configuration enquiry, ${m.name}` : `Enquiry, ${m.name}`;
  const who = `${data.name}\n${data.email}${data.country ? `\n${data.country}` : ''}${data.telephone ? `\n${data.telephone}` : ''}`;
  const body = `${data.message ? `${data.message}\n\n` : ''}${who}\n\n${configured ? specText() : m.name}`;
  const mailto = `mailto:${CONFIG.enquiryEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  if (CONFIG.enquiryEndpoint) {
    button.disabled = true;
    status.textContent = 'Sending…';
    try {
      const res = await fetch(CONFIG.enquiryEndpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...data, subject, model: m.id, ...(configured ? { link: linkNow(), totals: S.totals(state), specification: specText() } : {}) }),
      });
      if (!res.ok) throw new Error(String(res.status));
      form.reset();
      status.textContent = 'Sent. The atelier will reply by e-mail.';
    } catch {
      status.innerHTML = `It could not be sent. Write to <a href="${mailto}">${CONFIG.enquiryEmail}</a> instead: the message is already written.`;
    } finally {
      button.disabled = false;
    }
  } else {
    location.href = mailto;
    status.innerHTML = `Your mail program opens with the message written out. If nothing opens, write to <a href="mailto:${CONFIG.enquiryEmail}">${CONFIG.enquiryEmail}</a>.`;
  }
});

// printing from the browser (Ctrl+P) during the review still gives the specification on paper
addEventListener('beforeprint', () => { if (state && sheet.open) fillPrint(); });
function fillPrint() {
  const m = S.model(state);
  $('#print').innerHTML = `
    <header class="print-head">
      <img src="assets/img/brand/totem-wordmark-black.svg" width="703" height="58" alt="Totem">
      <p>${esc(m.name)}<br>Configuration of ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
    </header>
    <div class="print-picture">${summaryPicture()}</div>
    ${summaryRows(false)}
    ${totalsHtml()}
    <p class="print-link">${esc(linkNow())}</p>
    <p class="print-legal">Renderings and colors are indicative. ${DISCLAIMER}</p>`;
}

// ================================================================== the gallery
// Photographs of the options full screen, whole, with the others of their group.
const viewer = $('#viewer');
let shots = [];
let shotAt = 0;

function openViewer(groupId, photoId) {
  const g = S.group(groupId);
  const items = spreadOf(g);
  const ids = new Set(items.map((x) => x.id));
  const extra = (g.photos ?? []).filter((id) => !ids.has(id)).map((id) => ({ id, name: g.title }));
  const set = [...items, ...extra].map((x) => {
    const p = S.photoSizes[x.id];
    const shown = $(`.spread-it[data-id="${x.id}"] img`);
    const painted = shown?.dataset.tinted ? shown.src : '';
    return { id: x.id, name: x.name, sub: x.price || '', w: p.w, h: p.h, small: painted || photoSmall(x.id), large: painted || `assets/img/photo/${x.id}-${p.s[1]}.webp` };
  });
  openPhotos(set, Math.max(0, set.findIndex((x) => x.id === photoId)));
}

/** Photographs full screen: each has a name, a small and a large file, a width and a height. */
function openPhotos(set, at = 0) {
  shots = set;
  if (!shots.length) return;
  shotAt = at;
  viewer.toggleAttribute('data-single', shots.length === 1);
  $('#viewer-thumbs').innerHTML = shots.map((x, i) => `<button type="button" data-shot="${i}" aria-label="${esc(x.name)}"><img src="${x.small}" alt="" decoding="async"></button>`).join('');
  if (!viewer.open) viewer.showModal();
  showShot(shotAt);
}

function showShot(i) {
  const n = shots.length;
  shotAt = ((i % n) + n) % n;
  const x = shots[shotAt];
  const p = x;
  const large = x.large;
  $('#viewer-name').textContent = x.name;
  $('#viewer-sub').textContent = [x.sub, n > 1 ? `${shotAt + 1} of ${n}` : ''].filter(Boolean).join(', ');
  // the small picture at once, the large one over it when it has arrived
  const box = $('#viewer-stage');
  box.innerHTML = `<img class="is-soft" src="${x.small}" alt="${esc(x.name)}" width="${p.w}" height="${p.h}">`;
  const at = shotAt;
  const big = new Image();
  big.onload = () => {
    if (at !== shotAt || !viewer.open) return;
    const img = $('img', box);
    img.src = large;
    img.classList.remove('is-soft');
  };
  big.src = large;
  for (const b of $$('#viewer-thumbs button')) {
    const on = Number(b.dataset.shot) === shotAt;
    b.setAttribute('aria-current', String(on));
    if (on) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: smooth() });
  }
  if (n > 1) loaded(shots[(shotAt + 1) % n].large);
}

viewer.addEventListener('click', (e) => {
  const t = e.target.closest('[data-close],[data-go],[data-shot]');
  if (!t) return;
  if ('close' in t.dataset) return viewer.close();
  if (t.dataset.go) return showShot(shotAt + Number(t.dataset.go));
  showShot(Number(t.dataset.shot));
});
viewer.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') showShot(shotAt + 1);
  else if (e.key === 'ArrowLeft') showShot(shotAt - 1);
});
let swipeX = null;
viewer.addEventListener('pointerdown', (e) => { swipeX = e.target.closest('#viewer-stage') ? e.clientX : null; });
viewer.addEventListener('pointerup', (e) => {
  if (swipeX === null) return;
  const dx = e.clientX - swipeX;
  swipeX = null;
  if (Math.abs(dx) > 48 && shots.length > 1) showShot(shotAt + (dx < 0 ? 1 : -1));
});

// ================================================================== start
const boot = $('#boot');
const bootDone = () => { boot?.classList.add('is-done'); setTimeout(() => boot?.remove(), 900); };
// hosted with its server, the exterior renderings come through its cache (server/server.mjs, /renders/)
if (CONFIG.renderCache) SV.online().then((ok) => { if (ok) CONFIG.renderBase = CONFIG.renderCache; }).catch(() => {});
Promise.all([S.load(), loadSelect()]).then(route).then(bootDone).catch(() => {
  bootDone();
  main.innerHTML = `<p class="noscript">The configurator could not load its catalog. Reload the page, or write to ${CONFIG.enquiryEmail}.</p>`;
});

// a colour card opened or closed from its own head: the option's arrow follows, and the state is kept
main.addEventListener('toggle', (e) => {
  const d = e.target;
  if (!d.matches?.('details.card') || !state) return;
  ui.cardOpen = ui.cardOpen ?? {};
  ui.cardOpen[d.dataset.card] = d.open;
  d.closest('.opt-wrap, .opts')?.querySelector('.opt.is-on .opt-chev, .opt-chev')?.classList.toggle('is-open', d.open);
}, true);

// ================================================================== the cabin, part by part
// Each part of the cabin can take a leather of its own (owner, 26 Nov 2026: as detailed as the Studio render).
// The list says, part by part, what it wears; a part opens on the spot with its choices. On the picture a part
// lights up under the pointer and a touch opens it. The rules are in store.js, the drawing in cabin.js.
const shortCard = (name) => name.replace(' Collection', '').replace('Extracampionario ', '');
const clothSwatch = (id) => miniatura(id.slice('tessuto:'.length).split(':')[0]).url;
const hasParts = () => Boolean(S.cabinParts) && curStep().groups.some((g) => g.virtual);

/** The metal of the jewelry, in words and as a swatch. */
function jewelLook() {
  const metal = S.selected(state, S.group('metal'))[0];
  const finish = S.selected(state, S.group('metal-finish'))[0];
  return { text: metal ? `${metal.name}, ${(finish?.name ?? 'Glossy').toLowerCase()}` : 'Nickel, glossy', sw: metal?.swatch ? `background-color:${metal.swatch.rgb};background-image:var(--lacquer)` : '', own: false };
}

/** What a part wears, in words and as a swatch. */
function partLook(p) {
  if (p.metal) return jewelLook();
  const mat = S.partMaterial(state, p.id);
  const follows = p.from ? `As the ${S.partById[p.from].name.toLowerCase()}` : 'As the cabin';
  const home = S.selected(state, S.group('upholstery'))[0]?.finishes;
  // no leather color chosen yet: the part shows the starting interior of the rendering
  if (!mat) { const c = S.cabinStartColor(state); return { text: follows, sw: c ? `background-color:${c}` : '', own: false }; }
  const sw = mat.kind === 'cloth' ? `background-image:url(${clothSwatch(mat.id)})` : mat.item.img ? `background-image:url(${mat.item.img})` : `background-color:${mat.item.rgb}`;
  if (!mat.own) return { text: follows, sw, own: false };
  if (mat.kind === 'cloth') return { text: mat.name, sw, own: !mat.byDefault };
  return { text: `${mat.item.name}${mat.card !== home ? `, ${shortCard(mat.name)}` : ''}`, sw, own: true };
}

function partsBody(g) {
  const sets = [...new Set(S.PARTS.map((p) => p.set))];
  const row = (p) => {
    const look = partLook(p);
    const open = ui.partOpen === p.id;
    return `
      <div class="part${open ? ' is-open' : ''}${look.own ? ' is-own' : ''}" data-part-row="${p.id}">
        <button type="button" class="part-head" data-part="${p.id}" aria-expanded="${open}" aria-controls="part-${p.id}">
          <span class="part-sw${look.sw ? '' : ' is-none'}"${look.sw ? ` style="${look.sw}"` : ''} aria-hidden="true"></span>
          <span class="part-text"><span class="part-name">${esc(p.name)}</span><span class="part-val">${esc(look.text)}</span></span>
        </button>
        ${open ? partMore(p) : ''}
      </div>`;
  };
  return `
    <div class="parts" role="group" aria-label="${esc(g.title)}">
      ${sets.map((set) => S.PARTS.filter((p) => p.set === set).map(row).join('')).join('')}
      ${S.partsCount(state) ? '<button type="button" class="link parts-reset" data-parts-reset>Return every part to the leather of the cabin</button>' : ''}
      ${partsDrawn() ? '' : '<p class="card-note">This browser cannot draw the parts on the picture. Your choices are kept and appear in the summary.</p>'}
    </div>`;
}

/** The jewelry: the seven metals and their finish, the same as on the outside of the car. */
function jewelMore(p) {
  const gm = S.group('metal');
  const gf = S.group('metal-finish');
  const metal = S.selected(state, gm)[0]?.id;
  const finish = S.selected(state, gf)[0]?.id;
  return `
    <div class="part-more" id="part-${p.id}">
      <p class="part-note">Vents, gauge bezels, gate, knob and handles, in the metal of the car, inside and out.</p>
      <div class="chips chips-metal" role="radiogroup" aria-label="${esc(gm.title)}">${gm.options.map((o) => `
        <label class="chip">
          <input type="radio" name="pj-metal" value="${o.id}" data-jewel="metal"${o.id === metal ? ' checked' : ''}>
          <span class="chip-sw chip-paint" style="--c:${o.swatch.rgb}"></span>
          <span class="chip-name">${esc(o.name)}</span>
        </label>`).join('')}</div>
      <div class="part-quick part-quick-row" role="radiogroup" aria-label="${esc(gf.title)}">${gf.options.map((o) => `
        <label class="part-q${o.id === finish ? ' is-on' : ''}">
          <input type="radio" name="pj-finish" value="${o.id}" data-jewel="metal-finish"${o.id === finish ? ' checked' : ''}>
          <span>${esc(o.name)}</span><span class="part-q-price">${esc(S.priceLabel(o.price))}</span>
        </label>`).join('')}</div>
    </div>`;
}

/** The pills that show one family of colors of a card at a time. scope: where the choice is kept. */
function familiesHtml(scope, card, items) {
  const have = new Set(items.map((i) => S.familyOf(card, i)));
  const fams = S.FAMILIES.filter(([id]) => have.has(id));
  if (items.length < 16 || fams.length < 3) return '';
  const on = ui.fam?.[scope] ?? 'all';
  return `<div class="fams" role="group" aria-label="Families of colors">${[['all', 'All'], ...fams].map(([id, name]) => `<button type="button" class="fam" data-fam="${scope}|${id}" aria-pressed="${id === on}">${esc(name)}</button>`).join('')}</div>`;
}
const chipsShow = (scope) => ui.fam?.[scope] ?? 'all';

/** The choices of the part in hand: what it follows, the cloth where it can go, the leather collections. */
function partMore(p) {
  if (p.metal) return jewelMore(p);
  const home = S.cabinCard(state);
  // the cabin's collection, unless the part is free to take another (seat centers, armrests)
  const cards = S.leatherCards().filter((x) => p.free || x.card === home);
  const c = S.partChoice(state, p.id);
  const cloth = p.cloth ? S.cabinCloth(state) : null;
  const cur = cards.find((x) => x.card === ui.partCard) ? ui.partCard : (c?.kind === 'leather' ? c.card : home);
  const card = S.finishCard(cur);
  const upName = p.from ? S.partById[p.from].name.toLowerCase() : 'cabin';
  const up = p.from ? S.partLeather(state, p.from) : S.cabinLeather(state);
  const start = S.cabinStartColor(state);
  const upSw = up ? (up.item.img ? `background-image:url(${up.item.img})` : `background-color:${up.item.rgb}`) : start ? `background-color:${start}` : '';
  const quick = (value, label, sw, on) => `
    <label class="part-q${on ? ' is-on' : ''}">
      <input type="radio" name="pf-${p.id}" value="${value}" data-part-fin="${p.id}"${on ? ' checked' : ''}>
      <span class="part-q-sw${sw ? '' : ' is-none'}"${sw ? ` style="${sw}"` : ''} aria-hidden="true"></span>
      <span>${esc(label)}</span>
    </label>`;
  const quicks = cloth
    ? quick('', cloth.name, `background-image:url(${clothSwatch(cloth.id)})`, !c) + quick('leather', `Leather, as the ${upName}`, upSw, c?.kind === 'follow')
    : quick('', `As the ${upName}`, upSw, !c);
  const order = [...cards.filter((x) => x.card === home), ...cards.filter((x) => x.card !== home)];
  const scope = `part-${cur}`;
  return `
    <div class="part-more" id="part-${p.id}">
      <div class="part-quick" role="radiogroup" aria-label="${esc(p.name)}">${quicks}</div>
      ${order.length > 1 ? `<div class="part-tabs" role="tablist" aria-label="Leather collections">${order.map((x) => `<button type="button" role="tab" class="part-tab" aria-selected="${x.card === cur}" data-part-tab="${x.card}">${esc(shortCard(x.name))}</button>`).join('')}</div>` : `<p class="part-note">In the ${esc(shortCard(card.title))} of the cabin.</p>`}
      ${cur !== home ? '<p class="part-note">A leather of another collection than the cabin’s is quoted by the atelier.</p>' : ''}
      ${familiesHtml(scope, cur, card.items)}
      <div class="chips" data-show="${chipsShow(scope)}" data-scope="${scope}" role="radiogroup" aria-label="${esc(card.title)}">${card.items.map((i) => `
        <label class="chip" data-f="${S.familyOf(cur, i)}">
          <input type="radio" name="pf-${p.id}" value="${cur}/${i.id}" data-part-fin="${p.id}"${c?.key === `${cur}/${i.id}` ? ' checked' : ''}>
          <span class="chip-sw${i.rgb ? ' chip-paint' : ''}"${i.rgb ? ` style="--c:${i.rgb}"` : ''}>${i.img ? `<img src="${i.img}" width="180" height="180" alt="" loading="lazy" decoding="async">` : ''}</span>
          <span class="chip-name" lang="it">${esc(i.name)}</span>
        </label>`).join('')}</div>
      ${p.cloth && !cloth ? '<p class="part-note">A cloth can dress this part too: <button type="button" class="link" data-goto-group="fabric">choose it in Fabric inserts</button>.</p>' : ''}
    </div>`;
}

/** Redraws the list of the parts where it stands. */
function refreshParts(focus) {
  const box = $('#opts-parts');
  if (!box) return;
  box.innerHTML = partsBody(S.group('parts'));
  refreshSummaries();
  if (focus) $(focus, box)?.focus({ preventScroll: true });
}

/** Opens a part (or closes the one open): the picture turns to the view that shows it and the part lights up. */
function openPart(id, { toggle = true, scroll = true } = {}) {
  const p = S.partById[id];
  if (!p) return;
  const closing = toggle && ui.partOpen === id;
  Object.assign(ui, { partOpen: closing ? null : id, partCard: null, open: 'parts', look: null });
  if (!closing) ui.cam = camFor(state, id, INSIDE.includes(ui.cam) ? ui.cam : p.cam);
  markCurrent();
  refreshParts(`[data-part="${id}"]`);
  renderStage();
  if (closing) return;
  glow(id, true);
  if (scroll) $(`[data-part-row="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: smooth() });
  say(`${p.name}: ${partLook(p).text}.`);
}

const tipsSeen = new Set();
/** A short line on the stage, the first time: how to turn the car, how to dress a part of the cabin. */
function tip(inside) {
  const el = $('#stage-tip');
  if (!el || ui.intro) return;
  // on phones the car is turned without a line telling how (owner, 27 Nov 2026: no "swipe" popup)
  const key = inside && hasParts() ? 'parts' : inside ? '' : fine.matches ? 'turn' : '';
  if (!key || tipsSeen.has(key)) return;
  tipsSeen.add(key);
  el.textContent = key === 'parts'
    ? (fine.matches ? 'Point at a part of the cabin to see its name; click it to dress it.' : 'Touch a part of the cabin to dress it.')
    : (fine.matches ? 'Drag the car to turn it, or use the arrows below.' : 'Swipe the car to turn it.');
  el.hidden = false;
  el.classList.remove('is-out');
  // short, so it does not stand over the car (owner, 30 Nov 2026, night: they were too long)
  setTimeout(() => el.classList.add('is-out'), 2200);
  setTimeout(() => { el.hidden = true; }, 3000);
}
const fine = matchMedia('(hover: hover) and (pointer: fine)');

let glowAt = '';
const LIGHT = false;
/** Lights a part on the picture: for a moment (pulse), or while the pointer is on it. */
async function glow(id, pulse) {
  const cv = $('#part-glow');
  if (!cv) return;
  // the part is no longer lit on the picture (owner, 30 Nov 2026): the label alone says what is under the pointer
  if (!LIGHT) { cv.className = 'part-glow'; glowAt = ''; return; }
  const key = id ? `${ui.cam}/${id}` : '';
  if (!id) { glowAt = ''; cv.className = 'part-glow'; return; }
  if (key !== glowAt) {
    glowAt = key;
    const src = await glowOf(state, ui.cam, id);
    if (glowAt !== key || !cv.isConnected) return;
    const x = cv.getContext('2d');
    x.clearRect(0, 0, cv.width, cv.height);
    if (src) x.drawImage(src, 0, 0, cv.width, cv.height);
  }
  cv.className = 'part-glow';
  if (pulse) { void cv.offsetWidth; cv.classList.add('is-pulse'); } else cv.classList.add('is-hover');
}

/** What the label on the picture says for what is under the pointer: a part and what it wears, or the carbon. */
function hitLabel(id) {
  if (id === 'carbon') {
    const g = S.group('carbon-int');
    const o = g ? S.selected(state, g)[0] : null;
    return `Interior carbon: ${o && o.price.type !== 'standard' ? o.name : 'none, choose a weave'}`;
  }
  const p = S.partById[id];
  return p ? `${p.name}: ${partLook(p).text.replace(/^As /, 'as ')}` : '';
}
/** A touch on the picture: the part opens in Part by part (going to The cabin if needed), the carbon opens the
 *  interior carbon pack; the view stays where it is. */
function openHit(id) {
  const cam = ui.cam;
  if (id === 'carbon') {
    const g = S.group('carbon-int');
    if (!g || !curStep()) return;
    if (!curStep().groups.includes(g)) goStep(g.step.id);
    toggleGroup(g.id);
    ui.cam = cam;
    ui.look = 'car';
    renderStage();
    say(hitLabel(id));
    return;
  }
  if (!hasParts()) {
    goStep(S.group('parts').step.id);
    ui.cam = cam;
  }
  openPart(id, { toggle: false });
}

/** The part under a point of the screen, when the cabin is on stage and its parts are in this step. */
function partUnder(e) {
  if (!state || main.dataset.mode !== 'render' || !INSIDE.includes(ui.cam) || !S.cabinParts || curStep().atelier) return null;
  const pic = $('#pic');
  if (!pic) return null;
  const r = pic.getBoundingClientRect();
  return partAt(state, ui.cam, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
}

// the pointer (or the keyboard) on a row of the parts: the part lights up on the picture, when the cabin is on stage
let rowGlow = '';
const rowLight = (e) => {
  if (!state || main.dataset.mode !== 'render' || !INSIDE.includes(ui.cam)) return;
  const id = e.target.closest?.('.part-head[data-part]')?.dataset.part ?? '';
  if (id === rowGlow) return;
  rowGlow = id;
  glow(id || null, false);
};
main.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse' && (rowGlow || e.target.closest?.('.parts'))) rowLight(e); });
main.addEventListener('focusin', (e) => { if (rowGlow || e.target.closest?.('.parts')) rowLight(e); });

// the pointer over the cabin: the part under it lights up and says its name
main.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || !state) return;
  const tip = $('#part-tip');
  if (!tip) return;
  const id = e.target.closest?.('#pic') ? partUnder(e) : null;
  const pic = $('#pic');
  pic?.classList.toggle('has-part', Boolean(id));
  if (!id) { if (!tip.hidden) { tip.hidden = true; glow(null); } return; }
  const r = pic.getBoundingClientRect();
  tip.hidden = false;
  tip.textContent = hitLabel(id);
  tip.style.left = `${Math.min(r.width - 12, Math.max(12, e.clientX - r.left))}px`;
  tip.style.top = `${Math.max(28, e.clientY - r.top - 14)}px`;
  if (glowAt !== `${ui.cam}/${id}` || !$('#part-glow').classList.contains('is-hover')) glow(id, false);
});
main.addEventListener('pointerleave', () => { const tip = $('#part-tip'); if (tip && !tip.hidden) { tip.hidden = true; glow(null); } });
