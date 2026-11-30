// Walk-through test, to paste in the browser console on a configurator page
// (or run through an automation tool). It waits for the opening, then visits every step,
// opens every group, looks at every photograph the left shows, turns the car through every
// view, chooses every option and a few colors of every card, dresses the cabin part by part, and reports what
// went wrong:
// (the photographs of a group stand side by side on the left: each must be whole, inside its place and
// apart from the others; on the atelier pages every photograph must be whole and inside the page)
// script errors, pictures that did not load, sideways overflow, a picture that changed size,
// totals that are not numbers.
// Usage:  await walkthrough()            every option
//         await walkthrough({ light: true })   steps, groups and pictures only
window.walkthrough = async function walkthrough({ light = false } = {}) {
  const q = (s, r = document) => r.querySelector(s);
  const qq = (s, r = document) => [...r.querySelectorAll(s)];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const settle = () => document.getAnimations().forEach((a) => { try { a.finish(); } catch { /* infinite */ } });
  const main = q('#main');
  const problems = [];
  const errors = [];
  const onError = (e) => errors.push(e.message || String(e.reason));
  addEventListener('error', onError);
  addEventListener('unhandledrejection', onError);

  for (let i = 0; i < 80 && q('#gate'); i++) await wait(100);
  if (q('#gate')) problems.push('the opening photograph never left');
  q('#rail-in button').click(); await wait(150);
  scrollTo(0, 0); await wait(50);

  // the place of the picture: it must not change size, whatever is chosen
  const place = () => { const r = q('#mid').getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; };
  const size0 = place();

  const check = (where) => {
    settle();
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth + 1) problems.push(`${where}: sideways overflow ${doc.scrollWidth - doc.clientWidth}px`);
    const atelier = main.dataset.place === 'atelier';
    if (atelier) {
      // the atelier: every photograph whole and inside the page
      const page = q('#atelier').getBoundingClientRect();
      for (const img of qq('#atelier .at-pic img, #atelier .at-band-pic img')) {
        const r = img.getBoundingClientRect();
        if (!r.width) continue;
        if (r.left < page.left - 1 || r.right > page.right + 1) { problems.push(`${where}: an atelier photograph leaves the page`); break; }
        // the examples are whole; the tiles of a group share one shape, close to that of their photographs
        if (img.closest('.at-band-pic') && img.naturalWidth && Math.abs(r.width / r.height - img.naturalWidth / img.naturalHeight) > 0.03) { problems.push(`${where}: an atelier photograph is cropped`); break; }
      }
    } else if (main.dataset.mode === 'photos') {
      // the spread: every photograph whole and inside the place of the spread, the captions too
      const items = qq('.spread-it');
      const box = q('#shot').getBoundingClientRect();
      if (!items.length) problems.push(`${where}: no photograph on the left`);
      for (const [i, it] of items.entries()) {
        const img = q('img', it);
        const r = q('.spread-pic', it).getBoundingClientRect();
        const all = it.getBoundingClientRect();
        if (r.width < 40 || all.left < box.left - 1 || all.right > box.right + 1 || all.top < box.top - 1 || all.bottom > box.bottom + 1) { problems.push(`${where}: photograph ${i + 1} does not fit its place (${[all.left, all.top, all.right, all.bottom].map(Math.round)} in ${[box.left, box.top, box.right, box.bottom].map(Math.round)})`); break; }
        if (img.naturalWidth && Math.abs(r.width / r.height - img.naturalWidth / img.naturalHeight) > 0.03) { problems.push(`${where}: photograph ${i + 1} is cropped`); break; }
      }
      for (let i = 1; i < items.length; i++) {
        const a = items[i - 1].getBoundingClientRect();
        const b = items[i].getBoundingClientRect();
        if (a.right > b.left + 1 && a.bottom > b.top + 1 && b.right > a.left + 1 && b.bottom > a.top + 1) { problems.push(`${where}: photographs ${i} and ${i + 1} overlap`); break; }
      }
    } else if (!q('.plate-img.is-on')) problems.push(`${where}: no rendering on the left`);
    // the points on the cabin: on the picture, and the name of the one in hand readable in full
    if (main.dataset.mode === 'render') {
      const mid = q('#mid').getBoundingClientRect();
      for (const sp of qq('.spot')) {
        const r = sp.getBoundingClientRect();
        if (r.left < mid.left - 1 || r.right > mid.right + 1 || r.top < mid.top - 1 || r.bottom > mid.bottom + 1) { problems.push(`${where}: point ${sp.dataset.spot} off the picture`); break; }
      }
      const label = q('.spot.is-on .spot-label');
      if (label) {
        const r = label.getBoundingClientRect();
        if (r.left < mid.left - 1 || r.right > mid.right + 1) problems.push(`${where}: the name on the point ${q('.spot.is-on').dataset.spot} is cut off`);
      }
    }
    if (!atelier && place() !== size0) problems.push(`${where}: the place of the picture changed from ${size0} to ${place()}`);
    if (!atelier && !q('#now-name').textContent.trim()) problems.push(`${where}: the choice in hand is not named`);
    const total = q('#bar-figure').textContent;
    if (!/€ [\d,]+$/.test(total)) problems.push(`${where}: total reads "${total}"`);
    const body = q('#body');
    const b = body.getBoundingClientRect();
    for (const el of qq('.opt, .chip, .g-head button', body)) {
      const r = el.getBoundingClientRect();
      if (r.width && (r.right > b.right + 1 || r.left < b.left - 1)) { problems.push(`${where}: ${el.className.split(' ')[0]} leaves the panel`); break; }
    }
  };

  let photos = 0;
  const viewer = q('#viewer');
  // every photograph of the group in hand, then the one chosen full screen
  const lookAtPhotos = async (where) => {
    if (main.dataset.mode !== 'photos') return;
    for (const [i, img] of qq('.spread-it img').entries()) {
      await img.decode().catch(() => problems.push(`${where}: photograph ${i + 1} did not load`));
      photos++;
    }
    check(`${where} / photographs`);
    const lit = q('.spread-it.is-on') ?? q('.spread[data-plain] .spread-it');
    if (!lit) return; // nothing chosen yet: a touch would choose, not open
    lit.click(); await wait(60);
    if (!viewer.open) problems.push(`${where}: the photograph did not open full screen`);
    else {
      if (viewer.scrollWidth > viewer.clientWidth + 1) problems.push(`${where}: full-screen photograph overflows`);
      q('[data-close]', viewer).click(); await wait(30);
      if (viewer.open) problems.push(`${where}: the full-screen photograph did not close`);
    }
  };

  let steps = 0;
  let groups = 0;
  let choices = 0;
  for (let guard = 0; guard < 40; guard++) {
    const title = q('#step-title').textContent;
    steps++;
    check(title);
    const ids = qq('.sgroup').map((s) => s.dataset.group);
    for (const id of ids) {
      const sec = q(`.sgroup[data-group="${id}"]`);
      if (!sec) continue; // the group left with an earlier choice
      const head = q('[data-toggle]', sec);
      if (head && !sec.classList.contains('is-open')) { head.click(); await wait(60); }
      groups++;
      check(`${title} / ${id}`);
      await lookAtPhotos(`${title} / ${id}`);
      const hadPhotos = main.dataset.mode === 'photos';
      const inAtelier = main.dataset.place === 'atelier';
      // the car by hand: the cabin, every view outside, then back to what the group shows
      for (const side of inAtelier ? [] : ['in', 'out']) {
        q(`[data-side="${side}"]`).click(); await wait(30);
        for (let i = 0; i < (side === 'in' ? 2 : 6); i++) { q('[data-cam-step="1"]').click(); await wait(20); check(`${title} / ${id} / ${q('#view-name').textContent}`); }
      }
      // a touch on the title of the group brings its photographs back
      // (the title of the group in hand, or the step in hand on the rail when the step has one group)
      if (hadPhotos) { (q('.sgroup.is-current [data-toggle]') ?? q('#rail-in [aria-current]')).click(); await wait(30); if (main.dataset.mode !== 'photos') problems.push(`${title} / ${id}: photographs did not come back`); }
      if (light) continue;
      const values = qq(`[data-opt="${id}"]`).filter((i) => !i.disabled).map((i) => i.value);
      for (const v of values) {
        const input = q(`[data-opt="${id}"][value="${v}"]`);
        if (!input || input.disabled) continue;
        input.click(); await wait(40);
        choices++;
        check(`${title} / ${id} / ${v}`);
        // choosing an option with a card of colours opens its colours (owner, 26 Nov 2026); if a visitor had
        // closed it, its head opens it again
        for (const d of qq(`#opts-${id} details.card`)) { if (!d.open) { q('summary', d).click(); await wait(20); } if (!d.open) problems.push(`${title} / ${id}: color card did not open`); }
        for (const fin of qq(`[data-fin="${id}"]`).slice(0, 3)) { fin.click(); await wait(30); choices++; }
        const note = q(`#opts-${id} textarea`);
        if (note) { note.value = 'Test note'; note.dispatchEvent(new Event('input', { bubbles: true })); }
        check(`${title} / ${id} / ${v} / colors`);
        // a multiple choice is switched off again, so later groups are judged on their own
        const again = q(`[data-opt="${id}"][value="${v}"]`);
        if (again && again.type === 'checkbox' && again.checked) { again.click(); await wait(30); }
      }
    }
    const next = q('#nav-next');
    if (next.textContent === 'Review') break;
    next.click(); await wait(120);
  }

  // the cabin part by part: every part opened, given a leather (a second collection for one of them), the
  // picture redrawn each time; a touch on the picture opens a part; a cloth dresses the seat centers and
  // comes off again; at the end every part follows the cabin once more
  let parts = 0;
  const cabinStep = q('[data-step="cabin"]');
  if (cabinStep && !light) {
    cabinStep.click(); await wait(400);
    const shown = () => q('.plate-img.is-on')?.getAttribute('src') ?? '';
    const redrawn = async (before, what) => {
      for (let i = 0; i < 80 && shown() === before; i++) await wait(100);
      if (shown() === before) problems.push(`parts: the picture did not change for ${what}`);
    };
    for (const row of qq('[data-part]').map((b) => b.dataset.part)) {
      q(`[data-part="${row}"]`).click(); await wait(120);
      const more = q(`#part-${row}`);
      if (!more) { problems.push(`parts: ${row} did not open`); continue; }
      const metal = row === 'jewelry';
      const chips = qq('.chips input', more);
      if (chips.length < (metal ? 7 : 10)) problems.push(`parts: ${row} offers ${chips.length} colors`);
      // only the seat centers and the armrests offer other collections than the cabin's
      const tabs = qq('[data-part-tab]', more).length;
      if (!metal && (tabs > 1) !== ['seat-centers', 'armrests'].includes(row)) problems.push(`parts: ${row} offers ${tabs} collections`);
      const before = shown();
      const pick = chips[metal ? (chips.findIndex((c) => c.checked) + 1) % chips.length : (parts * 7 + 3) % chips.length];
      pick.click(); await wait(60);
      if (!metal && !q(`[data-part-row="${row}"]`).classList.contains('is-own')) problems.push(`parts: ${row} did not take its leather`);
      // only the parts the view in hand shows redraw it; each part turns the picture to a view that shows it
      await redrawn(before, row);
      check(`parts/${row}`);
      parts += 1;
    }
    // a leather of another collection is quoted, and says so
    const first = 'seat-centers';
    if (!q(`#part-${first}`)) { q(`[data-part="${first}"]`).click(); await wait(120); }
    const tabs = qq(`#part-${first} [data-part-tab]`);
    if (tabs.length > 1) {
      tabs[tabs.length - 1].click(); await wait(120);
      qq(`#part-${first} .chips input`)[0].click(); await wait(120);
      if (!/request/i.test(q('[data-sum-price="parts"]')?.textContent ?? '')) problems.push('parts: a leather of another collection is not shown as quoted');
    }
    // a touch on the middle of the picture opens the part that lies there
    const pic = q('#pic').getBoundingClientRect();
    const hit = document.elementFromPoint(pic.left + pic.width * 0.5, pic.top + pic.height * 0.62);
    hit?.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: pic.left + pic.width * 0.5, clientY: pic.top + pic.height * 0.62 }));
    await wait(200);
    if (!q('.part.is-open')) problems.push('parts: a touch on the picture opened no part');
    // back to the cabin's leather
    q('[data-parts-reset]')?.click(); await wait(200);
    if (qq('.part.is-own').length) problems.push('parts: some parts kept their leather after the return to the cabin');
    // a choice of the exterior made while looking at the cabin leaves the view where it is
    const camBefore = main.dataset.cam;
    const ext = q('[data-step="exterior"]');
    if (ext && ['C6', 'C7'].includes(camBefore)) {
      ext.click(); await wait(300);
      q('[data-side="in"]')?.click(); await wait(300);
      const camIn = main.dataset.cam;
      const wheel = qq('input[data-opt="wheels"]').find((i) => !i.checked);
      wheel?.closest('label').click(); await wait(300);
      if (main.dataset.cam !== camIn) problems.push(`view: a wheel moved the view from ${camIn} to ${main.dataset.cam}`);
      if (q('#stage-hint').hidden) problems.push('view: no nudge after a choice of the exterior seen from the cabin');
    }
    check('parts/reset');
    if (size0 !== place()) problems.push(`parts: the picture changed size, ${size0} -> ${place()}`);
  }

  // the summary
  const nx = q('#nav-next');
  if (nx.textContent !== 'Review') { const last = qq('#rail-in button').pop(); last.click(); await wait(300); }
  q('#nav-next').click(); await wait(200);
  const sheet = q('#summary');
  if (!sheet.open) problems.push('summary did not open');
  else {
    if (!qq('.sum-row', sheet).length) problems.push('summary has no rows');
    if (sheet.scrollWidth > sheet.clientWidth + 1) problems.push('summary: sideways overflow');
    q('[data-close]', sheet).click();
  }
  await wait(1500); // let the last pictures arrive or fail
  const broken = qq('img').filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute('src')).map((i) => i.getAttribute('src').split('/').slice(-2).join('/'));
  removeEventListener('error', onError);
  removeEventListener('unhandledrejection', onError);
  return { steps, groups, choices, parts, photos, place: size0, problems: [...new Set(problems)], errors: [...new Set(errors)], broken: [...new Set(broken)], total: q('#bar-figure').textContent };
};
