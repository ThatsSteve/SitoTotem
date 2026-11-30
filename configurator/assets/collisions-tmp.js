/*
 * Overlap check for the configurator (owner, 26 Nov 2026: "some buttons overlap"): finds the visible pieces of
 * the interface that cover one another at the width the page is shown at. Pieces are the things a visitor
 * reads or touches: buttons, links, form fields, labels, headings, paragraphs, prices and the emblems (img
 * inside headings or links). Two pieces collide when their boxes intersect by more than a few pixels and
 * neither holds the other. Photographs under words are expected (the words are laid over them on purpose),
 * so plain images are not pieces.
 *
 * Use, in the browser console of the configurator (or via the Browser pane), at each width to check:
 *     await collisions()            -> { width, found: [ { a, b, area } ] }
 * Copy to assets/ to load it from the page (the server does not serve _tools/), and delete the copy after.
 */
window.collisions = async function collisions({ root = document, min = 6 } = {}) {
  const PIECES = 'button, a, input, select, textarea, label, h1, h2, h3, h4, p, dt, dd, .ox-price, .st3-price, .bar-step, .total, h2 img, a img';
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return null;
    // hidden for screen readers only, or clipped away
    if (cs.clip === 'rect(0px, 0px, 0px, 0px)' || (r.width <= 1 && r.height <= 1)) return null;
    // what is drawn of it: its box cut by every ancestor that clips (a scrolling panel shows only its window)
    let box = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.display === 'none' || s.visibility === 'hidden') return null;
      if (p.matches?.('dialog:not([open])')) return null;
      // inside a closed disclosure only its summary is drawn
      if (p.parentElement?.matches('details:not([open])') && !p.matches('summary')) return null;
      if (p !== el && (s.overflowX !== 'visible' || s.overflowY !== 'visible')) {
        const c = p.getBoundingClientRect();
        box = { left: Math.max(box.left, c.left), top: Math.max(box.top, c.top), right: Math.min(box.right, c.right), bottom: Math.min(box.bottom, c.bottom) };
        if (box.right - box.left < 2 || box.bottom - box.top < 2) return null;
      }
    }
    return box;
  };
  // the pieces at the top of their own stack: a label holding an input is one piece, not two
  const all = [...root.querySelectorAll(PIECES)].filter((el) => !el.closest('[aria-hidden="true"]'));
  // the layer a piece lives on: a fixed or sticky bar floats over the page by design, so its pieces are only
  // compared with one another, and the page's with the page's
  const layer = (el) => {
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      const pos = getComputedStyle(p).position;
      if (pos === 'fixed' || pos === 'sticky') return p;
    }
    return document.body;
  };
  const pieces = all.filter((el) => !all.some((o) => o !== el && o.contains(el) && o.matches('button, a, label')))
    .map((el) => ({ el, r: visible(el) })).filter((x) => x.r).map((x) => ({ ...x, layer: layer(x.el) }));
  const name = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.className && typeof el.className === 'string' ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : ''} "${(el.textContent || el.alt || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 28)}"`;
  const found = [];
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      const a = pieces[i];
      const b = pieces[j];
      if (a.el.contains(b.el) || b.el.contains(a.el) || a.layer !== b.layer) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > min && h > min) found.push({ a: name(a.el), b: name(b.el), area: Math.round(w * h) });
    }
  }
  // and the page itself: never wider than the screen (a phone would zoom it out)
  const wider = document.documentElement.scrollWidth - innerWidth;
  if (wider > 0) found.push({ a: 'page', b: `wider than the screen by ${wider}px`, area: wider });
  return { width: innerWidth, found: found.sort((x, y) => y.area - x.area) };
};

/*
 * The whole path at the width shown: every step from the rail, then the review. Run it from inside the
 * configurator (after "Begin"):  await scanConfigurator()  -> { width, out: [ { where, found } ] }
 */
window.scanConfigurator = async function scanConfigurator() {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = [];
  const add = async (where) => { const r = await collisions(); if (r.found.length) out.push({ where, found: r.found.slice(0, 6) }); };
  // the rail is drawn again at every step: each button is looked up afresh
  const ids = [...document.querySelectorAll('#rail [data-step]')].map((b) => b.dataset.step);
  for (const id of ids) { document.querySelector(`#rail [data-step="${id}"]`)?.click(); await wait(1700); await add(id); }
  document.querySelector('[data-act="summary"]')?.click();
  await wait(2200);
  await add('review');
  document.querySelector('#summary [data-close]')?.click();
  return { width: innerWidth, out };
};
