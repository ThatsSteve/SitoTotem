// temporary: the check at one screen size (30 Nov 2026), deleted before the commit
window.cropScan = function cropScan(where) {
  const out = [];
  const doc = document.documentElement;
  if (doc.scrollWidth > doc.clientWidth + 1) out.push(`${where}: page wider by ${doc.scrollWidth - doc.clientWidth}px`);
  for (const img of document.querySelectorAll('img')) {
    const r = img.getBoundingClientRect();
    if (r.width < 160 || r.height < 160 || !img.naturalWidth) continue;
    if (r.bottom < 0 || r.top > innerHeight * 3) continue;
    if (img.closest('.ox-thumb, .cw-tile, .plate, .stage, #mid, .swatch, .chip, dialog:not([open])')) continue;
    const cs = getComputedStyle(img);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    if (cs.objectFit !== 'cover' && cs.objectFit !== 'fill') continue;
    const box = r.width / r.height;
    const nat = img.naturalWidth / img.naturalHeight;
    const kept = Math.min(box, nat) / Math.max(box, nat);
    if (kept < 0.8) out.push(`${where}: ${(img.closest('[class]')?.className || img.className).split(' ')[0]} ${img.getAttribute('src')?.split('/').slice(-2).join('/')} shows ${Math.round(kept * 100)}% (${Math.round(r.width)}x${Math.round(r.height)})`);
  }
  for (const f of document.querySelectorAll('.ox-fig-pic')) {
    const r = f.getBoundingClientRect();
    if (!r.width) continue;
    if (r.height > innerHeight * 0.92) out.push(`${where}: figure ${f.dataset.name} taller than the screen`);
  }
  return out;
};
window.resCheck = async function resCheck(from = 0, to = 99) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = [];
  const ids = [...document.querySelectorAll('#rail [data-step]')].map((b) => b.dataset.step).slice(from, to);
  for (const id of ids) {
    document.querySelector(`#rail [data-step="${id}"]`)?.click();
    await wait(900);
    document.getAnimations().forEach((a) => { try { a.finish(); } catch { /* */ } });
    const c = await collisions();
    for (const f of c.found.slice(0, 4)) out.push(`${id}: ${f.a} / ${f.b} (${f.area})`);
    // the whole step, scrolled through
    const H = document.documentElement.scrollHeight;
    for (let y = 0; y < H; y += innerHeight * 0.8) { scrollTo(0, y); await wait(60); out.push(...cropScan(`${id}@${Math.round(y)}`)); }
    scrollTo(0, 0);
  }
  return { w: innerWidth, h: innerHeight, out: [...new Set(out)] };
};
