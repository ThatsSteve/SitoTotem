/* Totem Automobili · redesign v5 "Il palco". GSAP 3.13 + ScrollTrigger. The page always scrolls natively, at the speed of
   the visitor's own wheel or finger: no smooth-scroll library, no section held still (fourteenth round).
   Without GSAP, or when the visitor asks for reduced motion, the class "mo" is absent and every scene is plain layout. */
(function () {
  'use strict';
  var d = document, root = d.documentElement;
  var $ = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
  var mo = root.classList.contains('mo') && !!window.gsap && !!window.ScrollTrigger;
  if (!mo) root.classList.remove('mo');
  var conn = navigator.connection || {};
  /* films: the light cut only when the visitor asks to save data or the line is truly poor (2G); a 3G or a weaker
     4G line still gets the full 1080p cut, a good line on a large screen the highest one */
  var saver = !!conn.saveData, slow = /(^|-)2g$/.test(conn.effectiveType || ''), dl = conn.downlink || 10;
  var portrait = matchMedia('(orientation: portrait)');
  if (mo) {
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true });
  }
  function scrollToY(y) { window.scrollTo({ top: y, behavior: mo ? 'smooth' : 'auto' }); }

  /* ---- figures count up to their value when their scene arrives */
  function count(el) {
    var node = el.firstChild;
    if (!mo || !node || node.nodeType !== 3 || el.dataset.c) return;
    var txt = node.nodeValue.trim();
    if (!/^[\d.,]+$/.test(txt)) return;
    el.dataset.c = 1;
    /* the figure keeps the width of its final value while it counts, so nothing around it moves */
    el.style.minWidth = Math.ceil(el.getBoundingClientRect().width) + 'px'; el.style.display = 'inline-block';
    var dec = (txt.split('.')[1] || '').length, comma = /,/.test(txt), end = parseFloat(txt.replace(/,/g, '')), o = { v: 0 };
    function put() { var s = o.v.toFixed(dec); node.nodeValue = comma ? s.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : s; }
    /* 8 Dec 2026 (owner: "the figures that appear are buggy"): the figure stood at its final value while it faded in,
       then fell back to a low one and climbed again. Now it is at zero before it shows and climbs while it fades in */
    put();
    gsap.to(o, { v: end, duration: 1.5, delay: 0.25, ease: 'power3.out', onUpdate: put, onComplete: function () { node.nodeValue = txt; } });
  }
  function arrive(el) {
    if (el.classList.contains('in')) return;
    el.classList.add('in');
    $('.fig__v, .lu29__f b', el).forEach(count);   /* 4 Dec 2026: the figures of Our Automobili count up too */
  }

  /* ---- thirtieth round: a block of words whose figures count up only when the block itself is in view */
  if ('IntersectionObserver' in window) {
    var cu = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { $('.fig__v', e.target).forEach(count); cu.unobserve(e.target); } });
    }, { threshold: 0.5 });
    $('.cu31').forEach(function (el) { cu.observe(el); });
  }

  /* ---- menu: the whole screen */
  var mb = d.querySelector('.hd__menu'), mn = d.getElementById('menu'), main = d.querySelector('main'), ft = d.querySelector('.ft'), menuOpen = false;
  $('.mn__in a', mn).forEach(function (a, i) { a.style.setProperty('--i', i); });
  /* 4 Dec 2026, night (owner: closing with the X stuttered): closing, the entries stay where they are while the whole
     menu fades as one, and the page keeps its scrollbar hidden until the fade is over, so nothing behind it shifts */
  var mnT;
  function menu(open) {
    menuOpen = open; clearTimeout(mnT);
    mn.classList.toggle('is-closing', !open && mn.classList.contains('is-open'));
    mn.classList.toggle('is-open', open); mn.inert = !open;
    main.inert = open; if (ft) ft.inert = open;
    if (open) root.classList.add('menu-open');
    else mnT = setTimeout(function () { mn.classList.remove('is-closing'); root.classList.remove('menu-open'); }, 700);
    if (open && window.hdHide) window.hdHide(false);
    mb.setAttribute('aria-expanded', open); mb.setAttribute('aria-label', open ? 'Close the menu' : 'Menu');
    if (open) { var a = mn.querySelector('a'); a && a.focus({ preventScroll: true }); } else mb.focus({ preventScroll: true });
  }
  mb.addEventListener('click', function () { menu(!menuOpen); });
  addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (menuOpen) menu(false); chapterSheet(false); } });

  /* ---- films: the cut is chosen by the frame, the screen and the line; they play only while on screen */
  var av1 = false;
  try {
    navigator.mediaCapabilities.decodingInfo({ type: 'file', video: { contentType: 'video/mp4; codecs="av01.0.08M.08"', width: 1920, height: 1080, bitrate: 4e6, framerate: 30 } })
      .then(function (r) { av1 = r.supported && r.powerEfficient; });
  } catch (e) {}
  function source(v) {
    var up = v.dataset.vp && portrait.matches;
    var base = up ? v.dataset.vp : v.dataset.v;
    var tiers = (up ? v.dataset.tp : v.dataset.t) || '', a = (up ? v.dataset.ap : v.dataset.a) || '';
    var px = v.getBoundingClientRect().width * (devicePixelRatio || 1);
    var tier = (saver || slow || px < 760) && /lite/.test(tiers) ? 'lite' : (px > 1100 && dl >= 3 && /hq/.test(tiers) ? 'hq' : 'std');   /* 30 Nov 2026: a film in a small frame takes its light cut */
    if (up) v.poster = base + '.webp';
    return base + (tier === 'std' ? '' : '-' + tier) + (av1 && a.split(' ').indexOf(tier) > -1 ? '.av1.mp4' : '.mp4');
  }
  function play(v) {
    if (v.dataset.user === 'off' || v.dataset.done) return;
    if (!v.src) v.src = source(v);
    var p = v.play(); if (p && p.catch) p.catch(function () {});
  }
  var films = $('video[data-v]');
  /* a film shown again on the same page starts from another moment (data-start), so each copy shows another scene */
  films.forEach(function (v) { if (v.dataset.start) v.addEventListener('loadedmetadata', function () { v.currentTime = +v.dataset.start; }, { once: true }); });
  /* 30 Nov 2026: a looping film with data-end starts again from its beginning at that second, before its own end */
  films.forEach(function (v) {
    if (!v.dataset.end) return;
    var end = +v.dataset.end;
    /* 2 Dec 2026 (owner: a better ending): the last second fades to black and slows a little, the film starts again
       from black and comes back up, instead of a hard cut (parts.css, video[data-end]) */
    var FADE = 0.9;
    function back() { v.currentTime = +(v.dataset.start || 0); }
    function check() {
      var t = v.currentTime;
      if (t >= end - FADE && !v.classList.contains('fo')) { v.classList.add('fo'); v.playbackRate = 0.8; }
      if (t >= end) back(); else if (!v.paused) requestAnimationFrame(check);
    }
    v.addEventListener('playing', function () { requestAnimationFrame(check); });
    v.addEventListener('seeked', function () {
      if (v.currentTime < end - FADE) { v.playbackRate = 1; requestAnimationFrame(function () { v.classList.remove('fo'); }); }
      if (!v.paused) requestAnimationFrame(check);
    });
    v.addEventListener('timeupdate', function () { if (v.currentTime >= end) back(); });
  });
  films.forEach(function (v) {
    var b = v.parentNode.querySelector('.fc');
    if (v.dataset.vp && portrait.matches) v.poster = v.dataset.vp + '.webp';
    if (!mo && matchMedia('(prefers-reduced-motion: reduce)').matches || saver) { v.dataset.user = 'off'; b && b.setAttribute('aria-pressed', 'true'); }
    b && b.addEventListener('click', function () {
      if (v.paused) { delete v.dataset.user; delete v.dataset.done; play(v); b.setAttribute('aria-pressed', 'false'); }
      else { v.dataset.user = 'off'; v.pause(); b.setAttribute('aria-pressed', 'true'); }
    });
    if (v.dataset.hold) v.addEventListener('timeupdate', function () {
      if (v.currentTime >= +v.dataset.hold && !v.dataset.done) { v.pause(); v.dataset.done = 1; b && b.setAttribute('aria-pressed', 'true'); }
    });
  });
  if ('IntersectionObserver' in window) {
    var vo = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting && e.intersectionRatio > 0.3) play(e.target); else e.target.pause(); });
    }, { threshold: [0, 0.3, 0.6] });
    films.forEach(function (v) { vo.observe(v); });
  }

  /* ---- scenes arrive: the picture settles and its words rise, once */
  var arriving = $('.tv, .op').concat($('.stk').map(function (s) { return s.querySelector('.lay'); }));
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { arrive(e.target); io.unobserve(e.target); } });
    }, { threshold: 0.18 });
    arriving.forEach(function (p) { io.observe(p); });
  } else arriving.forEach(arrive);

  /* 9 Dec 2026, evening (owner: "entering Models everything is already there, too still"): the words of each car of the
     Models page stand at the foot of a scene one screen high, and had finished arriving before they could be seen.
     They now wait until more than half of their scene is on the screen (in2), then come one after the other */
  if ('IntersectionObserver' in window) {
    var io49 = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in2'); io49.unobserve(e.target); } });
    }, { threshold: 0.55 });
    $('.lu44').forEach(function (el) { io49.observe(el); });
    /* the steps of the work on the Atelier page arrive one by one as the row brings them in */
    var io49b = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('on'); io49b.unobserve(e.target); } });
    }, { threshold: 0.25 });
    $('.jr49__i, .ck49__f').forEach(function (el) { io49b.observe(el); });
  } else $('.lu44').forEach(function (el) { el.classList.add('in2'); });

  /* 30 Nov 2026 (owner): Gloria and its engine start as soon as they begin to come into view, a little before the
     section reaches the screen, never after the visitor has been waiting on a black page */
  if ('IntersectionObserver' in window) {
    var early = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); early.unobserve(e.target); } });
    }, { threshold: 0, rootMargin: '0px 0px 15% 0px' });
    /* 9 Dec 2026, night (owner): the motto starts as soon as its photograph comes on the screen */
    $('.gl32, .gl32__b, .gl40, .mt45').forEach(function (el) { early.observe(el); });
  }

  var rvs = $('[data-rv]');
  if ('IntersectionObserver' in window) {
    var ro = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('on'); ro.unobserve(e.target); } });
    }, { threshold: 0.2, rootMargin: '0px 0px -6% 0px' });
    rvs.forEach(function (el) { ro.observe(el); });
  } else rvs.forEach(function (el) { el.classList.add('on'); });

  /* ---- the picture always fills its frame; inside it, the car (data-safe) is kept in view: the picture is moved so
          that the box of the car lies inside the frame, or is centred in it when the frame is narrower than the car */
  function fit(bg, lifting, grow) {
    lifting = lifting === true; grow = grow || 0;
    var img = bg.querySelector('img'), box = bg; if (!img) return;   /* the picture element is the frame: it fills its parent, or is sized itself */
    /* 4 Dec 2026: a frame with its words on the photograph (data-over) is measured afresh at every size */
    var ov = bg.closest('[data-over]'); if (ov && !grow) ov.style.minHeight = '';
    if (!lifting && bg.dataset.lift) { delete bg.dataset.lift; bg.style.top = ''; bg.style.bottom = ''; }   /* measured afresh at every size */
    var up = portrait.matches && bg.dataset.safem;
    if (portrait.matches && !up && bg.hasAttribute('data-up')) return;      /* an upright frame with no box of its own */
    var sf = (up ? bg.dataset.safem : bg.dataset.safe).split(' ').map(Number), a = +(up ? bg.dataset.arm : bg.dataset.ar);
    var W = box.clientWidth, H = box.clientHeight; if (!W || !H) return;
    img.style.objectPosition = '';
    ['position', 'left', 'top', 'width', 'height', 'maxWidth', 'objectFit'].forEach(function (k) { img.style[k] = ''; });
    /* a moving picture (mv) is 10 % taller than its frame and drifts by up to 4 % of its height: only the band that
       stays visible at every moment counts as visible */
    var mv = bg.classList.contains('mv'), Hb = mv ? img.offsetHeight || H * 1.1 : H, vlo = mv ? Hb * 0.091 : 0, vhi = mv ? Hb * 0.909 : H;
    var dw = Math.max(W, Hb * a), dh = dw / a;
    var pos = getComputedStyle(img).objectPosition.split(' '), px = parseFloat(pos[0]), py = parseFloat(pos[1]);
    if (isNaN(px)) px = 50; if (isNaN(py)) py = 50;
    function place(full, shown, lo, hi, p, wlo, whi) {   /* offset of the picture along one axis; [wlo, whi] is what is always seen */
      if (full <= shown + 1) return 0;
      var o = (shown - full) * p / 100, win = whi - wlo;
      if ((hi - lo) * full > win) o = (wlo + whi) / 2 - (lo + hi) / 2 * full;   /* the car is larger than the frame: centre it */
      else o = Math.max(wlo - lo * full, Math.min(whi - hi * full, o));       /* otherwise keep the whole car inside, where its focal point puts it (21st round: the bounds were swapped) */
      return Math.max(shown - full, Math.min(0, o));
    }
    /* a car that would not stay whole while the picture drifts: that picture stays still, filling its frame */
    function still() { bg.classList.remove('mv'); bg.classList.add('mv-off'); return fit(bg); }
    if (mv && ((sf[2] - sf[0]) * dw > W - 2 || (sf[3] - sf[1]) * dh > vhi - vlo - 2)) return still();
    /* sixteenth round: the first screen of a model keeps its name clear of the car (above it on wide screens, under it on
       upright ones): the band of the words does not count as room for the car */
    /* nineteenth round: any frame marked data-band keeps the band of its words (data-band-t) clear of the car, at the
       foot of the frame unless data-band="top" */
    var lo0 = vlo, hi0 = vhi, op = bg.closest('[data-band]'), tb = op && op.querySelector('[data-band-t]');
    /* (26 Nov 2026, overlap check) the band is measured where it is drawn, not only by its height: a band lifted from
       the foot of its frame (au7, lu29) used to leave its lift out, and the car slid under the emblem */
    /* 4 Dec 2026: a frame may place its words elsewhere on upright screens (data-bandm) */
    var btop = op && ((portrait.matches && op.dataset.bandm) || op.dataset.band) === 'top';
    if (tb) {
      var fr = bg.getBoundingClientRect(), tr = tb.getBoundingClientRect();
      if (btop) lo0 = Math.max(vlo, Math.min(H, tr.bottom - fr.top + 12));
      else hi0 = Math.min(vhi, Math.max(0, tr.top - fr.top - 12));
    }
    /* 4 Dec 2026: a frame may also hold a band at its top (data-band-top, the wordmark of the home) besides its words */
    var tt = op && op.querySelector('[data-band-top]');
    if (tt) { var fr2 = bg.getBoundingClientRect(), r2 = tt.getBoundingClientRect(); lo0 = Math.max(lo0, Math.min(H, r2.bottom - fr2.top + 12)); }
    /* thirtieth round: on upright screens a first screen may bring the car closer (data-zoomm: the share of the width it
       should take), as long as it stays whole in the room left by the words; it is then centred across */
    var zt = up && !mv && +bg.dataset.zoomm;
    if (zt) {
      var z = Math.min(1.7, zt * W / ((sf[2] - sf[0]) * dw), 0.94 * (hi0 - lo0) / ((sf[3] - sf[1]) * dh));
      if (z > 1.01) {
        dw *= z; dh *= z;
        var zx = Math.max(W - dw, Math.min(0, W / 2 - (sf[0] + sf[2]) / 2 * dw)), zy = place(dh, Hb, sf[1], sf[3], py, lo0, hi0);
        img.style.position = 'absolute'; img.style.maxWidth = 'none'; img.style.objectFit = 'fill';
        img.style.width = dw + 'px'; img.style.height = dh + 'px'; img.style.left = zx + 'px'; img.style.top = zy + 'px';
        return;
      }
    }
    var ox = place(dw, W, sf[0], sf[2], px, 0, W), oy = place(dh, Hb, sf[1], sf[3], py, lo0, hi0);
    if (mv && (oy + sf[1] * dh < vlo - 1 || oy + sf[3] * dh > vhi + 1)) return still();
    /* (26 Nov 2026, overlap check) when the picture cannot slide far enough to keep the car out of the band of the words
       (the car too large for the room left), the picture stops short of the band instead: its frame ends where the
       band begins, with a soft edge, and the words stand on the dark ground of the section, never on the car */
    /* 4 Dec 2026 (owner: the words on the photograph, never on a black band): a frame marked data-over keeps its picture whole */
    if (tb && !lifting && !op.hasAttribute('data-over') && getComputedStyle(bg).position === 'absolute') {
      var top = btop, clash = top ? oy + sf[1] * dh < lo0 - 2 : oy + sf[3] * dh > hi0 + 2;
      /* only where the car will then be whole: the frame left is H minus the band, the picture still fills it */
      var H2 = top ? H - lo0 : hi0, dh2 = Math.max(W, H2 * a) / a;
      if (clash && (sf[3] - sf[1]) * dh2 <= H2 - 36) {   /* 32 px of soft edge, never over the car */
        bg.dataset.lift = top ? 't' : 'b';
        if (top) bg.style.top = Math.round(lo0) + 'px'; else bg.style.bottom = Math.round(H - hi0) + 'px';
        return fit(bg, true);
      }
    }
    /* 4 Dec 2026 (owner: the words on the photograph, with room for them at every size): when the picture cannot slide
       far enough to keep the whole car clear of the words, the frame grows taller (the picture with it) until it can */
    if (tb && ov && grow < 4) {
      var lack = btop ? lo0 - (oy + sf[1] * dh) : (oy + sf[3] * dh) - hi0;
      if (tt) lack = Math.max(lo0 - (oy + sf[1] * dh), (oy + sf[3] * dh) - hi0);
      if (lack > 2) {
        var gH = Math.ceil(H + lack / Math.max(0.2, tt ? 1 - (sf[3] - sf[1]) : btop ? sf[1] : 1 - sf[3]) + 6);
        /* never so tall that the picture, widening with it, would cut the car at the sides */
        if (gH < innerHeight * 1.9 && (sf[2] - sf[0]) * Math.max(W, gH * a) <= W - 4) { ov.style.minHeight = gH + 'px'; return fit(bg, false, grow + 1); }
      }
    }
    img.style.objectPosition = (dw > W + 1 ? (ox / (W - dw) * 100).toFixed(2) : 50) + '% ' + (dh > Hb + 1 ? (oy / (Hb - dh) * 100).toFixed(2) : 50) + '%';
  }
  var safes = $('.bg[data-safe]'), fitT;

  /* ---- header: clear only at the top of a page that opens on a full-screen picture or film, black once the page moves */
  var hd = d.querySelector('.hd'), firstSec = d.querySelector('main > section');
  var opensOnPicture = !!(firstSec && (firstSec.classList.contains('stk') || firstSec.classList.contains('op') || firstSec.classList.contains('mch61') || firstSec.hasAttribute('data-band')));
  var lastY = scrollY, hdHidden = false;
  var hdHide = window.hdHide = function (h) { if (h === hdHidden) return; hdHidden = h; hd.classList.toggle('is-hidden', h); root.classList.toggle('hd-off', h); };
  /* 4 Dec 2026 (owner): the home opens on its wordmark alone; the header comes only when the visitor scrolls back up */
  var homeTop = !!d.querySelector('.op44'), hdUp = false;
  function hdState() {
    var y = scrollY, down = y > lastY + 6, up = y < lastY - 6;
    hd.classList.toggle('is-solid', !opensOnPicture || y > 40);
    root.classList.toggle('hd-home0', homeTop && y < innerHeight * 0.6);
    if (homeTop && up) hdUp = true;
    if (homeTop && down) hdUp = false;
    if (menuOpen || root.classList.contains('ix-open') || hd.contains(d.activeElement)) hdHide(false);
    /* 8 Dec 2026 (owner: the menu button from the very start): on the first screen of the home the header stays, its
       wordmark hidden (the large one of the photograph is there); further down it comes back when scrolling up */
    else if (homeTop && y < innerHeight * 0.6) hdHide(false);
    else if (homeTop) hdHide(!hdUp);
    else if (y < 140) hdHide(false);
    else if (down) hdHide(true);
    else if (up) hdHide(false);
    if (down || up) lastY = y;
  }
  addEventListener('scroll', hdState, { passive: true }); hdState();
  hd.addEventListener('focusin', function () { hdHide(false); });
  function fitAll() {
    safes.forEach(function (b) { fit(b); });
    /* the home film (review, 27 Nov 2026): when one car must stop short of the words, every frame takes the same
       height, so that the picture never changes size from one car to the next */
    $('[data-op36]').forEach(function (h) {
      var bs = $('.op36__s .bg', h), lo = 0;
      bs.forEach(function (b) { if (b.dataset.lift === 'b') lo = Math.max(lo, parseFloat(b.style.bottom) || 0); });
      if (lo) bs.forEach(function (b) { b.dataset.lift = 'b'; b.style.bottom = lo + 'px'; fit(b, true); });
    });
  }
  fitAll();
  addEventListener('load', fitAll);   /* frames sized by their pictures settle once everything has loaded */

  addEventListener('resize', function () { clearTimeout(fitT); fitT = setTimeout(fitAll, 120); });
  portrait.addEventListener && portrait.addEventListener('change', function () { setTimeout(fitAll, 60); });

  /* ---- stacks: full-screen layers. The page scrolls one screen for each; the next layer fades in over the last
          and settles, in its own time (not tied to the finger), so nothing trembles on phones */
  if (mo) $('.stk').forEach(function (stk) {
    var lays = $('.lay', stk), n = lays.length, cur = 0;
    if (n < 2) return;
    lays.forEach(function (l, i) { l._f = i / (n - 1); l._f0 = (i - 0.5) / (n - 1); l._stk = stk; if (i) l.classList.add('is-off'); });
    function show(k) {
      cur = k;
      lays.forEach(function (l, i) {
        if (!i) return;
        var on = i <= k;
        if (on === !l.classList.contains('is-off')) return;
        l.classList.toggle('is-off', !on);
        gsap.to(l, { opacity: on ? 1 : 0, duration: on ? 1.4 : 0.8, ease: 'power2.out', overwrite: true });
        if (on) arrive(l);
      });
    }
    gsap.set(lays.slice(1), { opacity: 0 });
    ScrollTrigger.create({ trigger: stk, start: 'top top', end: 'bottom bottom', onUpdate: function (self) {
      var k = Math.min(n - 1, Math.floor(self.progress * (n - 1) + 0.5));
      if (k !== cur) show(k);
    } });
    /* a link inside a layer still to come can take the keyboard focus: bring its layer on screen */
    stk.addEventListener('focusin', function (e) {
      var l = e.target.closest('.lay'), i = lays.indexOf(l);
      if (i > -1 && i !== cur) window.scrollTo(0, stk.getBoundingClientRect().top + scrollY + l._f * (stk.offsetHeight - innerHeight) + 2);
    });
  });

  /* ---- the chassis: the page scrolls, the camera moves to the part being described */
  /* on phones and upright screens there is no pinned scene: each step shows its own view, one under the other */
  var wideStage = matchMedia('(min-width: 900px) and (orientation: landscape)');
  if (false) $('.an').forEach(function (an) {
    an.classList.add('is-pinned');
    var img = an.querySelector('.an__img'), alt = an.querySelector('.an__alt'), steps = $('.an__steps li', an), n = steps.length, marks = [0];
    var up = 1;
    var tl = gsap.timeline({ defaults: { ease: 'power2.inOut' }, scrollTrigger: { trigger: an, start: 'top top', end: 'bottom bottom', scrub: 0.6 }, onUpdate: function () {
      var t = tl.time(), k = 0;
      marks.forEach(function (m, i) { if (t >= m) k = i; });
      steps.forEach(function (s, i) { s.classList.toggle('is-on', i === k); });
    } });
    steps.forEach(function (s, i) {
      if (!i) return;
      var at = (i - 1) * 1.3 + 0.3, x = +s.dataset.x, y = +s.dataset.y, sc = +s.dataset.s * up;
      marks.push(at + 0.45);
      if (i < n - 1) tl.to(img, { xPercent: (0.5 - x) * 100 * sc, yPercent: (0.5 - y) * 100 * sc, scale: sc, duration: 1 }, at);
      else tl.to(alt, { opacity: 1, duration: 1, ease: 'power2.out' }, at);
    });
    tl.to({}, { duration: 0.5 });
    gsap.fromTo(img, { opacity: 0 }, { opacity: 1, duration: 1.4, ease: 'power2.out', scrollTrigger: { trigger: an, start: 'top 55%' } });
  });

  /* ---- chapters of the page, in the right margin (a sheet from the foot of the screen on phones) */
  var ix = d.getElementById('ix'), chb = d.querySelector('.sp__ch'), chapters = [];
  $('[data-ch]').forEach(function (el) { chapters.push({ el: el, label: el.dataset.ch }); });
  function startY(c, to) {
    var el = c.el, stk = el._stk;
    if (stk) { var r = stk.getBoundingClientRect(); return r.top + scrollY + (to ? el._f : el._f0) * (stk.offsetHeight - innerHeight) + (to ? 2 : 0); }
    return el.getBoundingClientRect().top + scrollY - (to ? 0 : innerHeight * 0.45);
  }
  function chapterSheet(open) {
    if (!ix || !chb) return;
    ix.classList.toggle('is-open', open); chb.setAttribute('aria-expanded', open);
    root.classList.toggle('ix-open', open);
  }
  d.addEventListener('click', function (e) {
    if (ix && ix.classList.contains('is-open') && !e.target.closest('#ix') && !e.target.closest('.sp__ch')) chapterSheet(false);
  });
  /* the chapter mark: on the left edge, the number and the name of the chapter on screen, written over any picture
     (difference blend). At each change the letters of the old name roll away one after another and the new ones roll in */
  var chm = d.getElementById('chm');
  function chapterMark(k, from) {
    if (!chm) return;
    var line = d.createElement('span'), num = d.createElement('b'), name = d.createElement('span');
    line.className = 'chm__l'; name.className = 'chm__t';
    num.textContent = (k < 9 ? '0' : '') + (k + 1);
    chapters[k].label.split('').forEach(function (c) { var s = d.createElement('i'); s.textContent = c === ' ' ? '\u00a0' : c; name.appendChild(s); });
    line.appendChild(num); line.appendChild(name);
    var olds = $('.chm__l', chm);
    chm.appendChild(line); chm.classList.add('is-on');
    if (!mo || from < 0 || !olds.length) { olds.forEach(function (o) { o.remove(); }); return; }
    var dir = k > from ? 1 : -1;
    olds.forEach(function (o) {
      gsap.killTweensOf($('b, i', o));
      gsap.to($('b, i', o), { yPercent: -120 * dir, opacity: 0, duration: 0.32, stagger: 0.012, ease: 'power2.in', onComplete: function () { o.remove(); } });
    });
    gsap.from($('b, i', line), { yPercent: 120 * dir, opacity: 0, duration: 0.6, stagger: 0.024, delay: 0.18, ease: 'power3.out' });
  }
  /* the label in the header is only a label on wide screens (the right margin has the chapters), a button on phones */
  var deskMq = matchMedia('(min-width: 1000px)');
  function labelMode() {
    if (!chb) return;
    if (deskMq.matches) { chb.tabIndex = -1; chb.setAttribute('aria-hidden', 'true'); chapterSheet(false); }
    else { chb.removeAttribute('tabindex'); chb.removeAttribute('aria-hidden'); }
  }
  /* the bookmark (phones): the name of the chapter on screen; the one leaving goes up and fades, the next comes from below */
  function bookmark(k, from) {
    var box = chb.querySelector('.sp__n'), pg = chb.querySelector('.sp__pg'), old = box.lastElementChild, nu = d.createElement('span');
    nu.textContent = chapters[k].label;
    if (pg) pg.textContent = (k + 1) + ' / ' + chapters.length;
    if (!mo || from < 0 || !old) { box.innerHTML = ''; box.appendChild(nu); return; }
    var dir = k > from ? 1 : -1;
    box.appendChild(nu);
    gsap.fromTo(nu, { y: 16 * dir, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, ease: 'power2.out' });
    gsap.to(old, { y: -16 * dir, opacity: 0, duration: 0.35, ease: 'power2.in', onComplete: function () { old.parentNode && old.parentNode.removeChild(old); } });
  }
  if (ix && chapters.length > 1) {
    var ol = ix.querySelector('ol');
    chapters.forEach(function (c) {
      var li = d.createElement('li'), b = d.createElement('button'), s = d.createElement('span');
      b.type = 'button'; s.textContent = c.label; b.appendChild(s); li.appendChild(b); ol.appendChild(li); c.b = b;
      b.addEventListener('click', function () { chapterSheet(false); scrollToY(startY(c, true)); });
    });
    ix.hidden = false; chb.hidden = false; labelMode(); deskMq.addEventListener && deskMq.addEventListener('change', labelMode);
    chb.addEventListener('click', function () { chapterSheet(!ix.classList.contains('is-open')); });
    var cur = -1, tick = false;
    var sync = function () {
      tick = false;
      var k = 0, y = scrollY;
      chapters.forEach(function (c, i) { if (y >= startY(c) - 1) k = i; });
      if (k === cur) return;
      var was = cur;
      cur = k;
      chapters.forEach(function (c, i) { if (i === k) c.b.setAttribute('aria-current', 'true'); else c.b.removeAttribute('aria-current'); });
      bookmark(k, was); chapterMark(k, was);
    };
    addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(sync); } }, { passive: true });
    addEventListener('resize', sync); sync();
  }

  /* ---- the cabinet of prizes: the prize pointed at brings its picture on the stage; one pass on arrival, then it is the visitor's */
  $('[data-rc]').forEach(function (box) {
    var bs = $('.rc__b', box), ps = $('.rc__pic', box), pb = $('.rc__pause', box)[0], cur = 0, timer = null, user = false, paused = false;
    function show(i) {
      cur = i;
      bs.forEach(function (b, j) { b.setAttribute('aria-pressed', j === i ? 'true' : 'false'); });
      ps.forEach(function (p, j) { p.classList.toggle('is-on', j === i); });
    }
    function stop() { clearInterval(timer); timer = null; }
    function pass() {
      stop(); var n = cur;
      timer = setInterval(function () { n++; if (n >= bs.length) { stop(); show(0); return; } show(n); }, 2800);
    }
    function mine(i) { user = true; stop(); show(i); if (pb) pb.setAttribute('aria-pressed', 'true'); }
    bs.forEach(function (b, i) {
      b.addEventListener('click', function () { mine(i); });
      b.addEventListener('focus', function () { if (!matchMedia('(hover: none)').matches) mine(i); });
      b.addEventListener('mouseenter', function () { if (matchMedia('(hover: hover)').matches) mine(i); });
    });
    if (pb) pb.addEventListener('click', function () {
      paused = !paused; pb.setAttribute('aria-pressed', paused ? 'true' : 'false'); pb.setAttribute('aria-label', paused ? 'Play the awards' : 'Pause the awards');
      if (paused) stop(); else pass();
    });
    if (mo && 'IntersectionObserver' in window) {
      var o = new IntersectionObserver(function (es) {
        if (es[0].isIntersecting && !user && !paused && !timer) { setTimeout(function () { if (!user && !paused) pass(); }, 1500); o.disconnect(); }
      }, { threshold: 0.45 });
      o.observe(box);
    }
  });

  /* ---- One of one: the slice pointed at opens wide, its caption stands under the row */
  $('[data-oo]').forEach(function (box) {
    var is = $('.oo6__i', box), cs = $('.oo6__c span', box);
    function show(i) {
      is.forEach(function (li, j) { var on = j === i; li.classList.toggle('is-on', on); $('.oo6__b', li)[0].setAttribute('aria-pressed', on ? 'true' : 'false'); });
      cs.forEach(function (c, j) { c.hidden = j !== i; });
    }
    is.forEach(function (li, i) {
      var b = $('.oo6__b', li)[0];
      b.addEventListener('click', function () { show(i); });
      b.addEventListener('focus', function () { show(i); });
      li.addEventListener('mouseenter', function () { if (matchMedia('(hover: hover)').matches) show(i); });
    });
  });

  /* ---- a row of photographs that drifts sideways by itself while the page goes down (GT Super SP, the body) */
  if (mo) $('[data-drift]').forEach(function (sec) {   /* sixteenth round: also any .dr16__v, the carousels moved by the scroll */
    var v = sec.classList.contains('dr16__v') ? sec : sec.querySelector('.s8-bd__v'), tr = v && v.querySelector('.s8-bd__tr, .dr16__tr'); if (!tr || !v) return;
    gsap.fromTo(tr, { x: 0 }, { x: function () { return -Math.max(0, tr.scrollWidth - v.clientWidth); }, ease: 'none',
      scrollTrigger: { trigger: v, start: 'top 90%', end: 'bottom 10%', scrub: 0.6, invalidateOnRefresh: true } });
  });
  /* ---- twentieth round: Recognised, the passage from one prize to the next drawn by the scroll, never a jump */
  $('[data-rw20]').forEach(function (box) {
    /* twenty-fifth round: the scroll only chooses the prize; the change itself plays on its own, at its own pace */
    var figs = $('.rw20__f', box); if (figs.length < 2 || !mo) return;
    var cur = 0;
    figs.forEach(function (f, i) { var t = f.querySelector('.rw20__t'); gsap.set(f, { opacity: i ? 0 : 1 }); if (t) gsap.set(t, { opacity: i ? 0 : 1, y: i ? 22 : 0 }); });
    function show(i) {
      if (i === cur) return;
      var from = figs[cur], to = figs[i], ft = from.querySelector('.rw20__t'), tt = to.querySelector('.rw20__t');
      gsap.killTweensOf([from, to, ft, tt]);
      if (ft) gsap.to(ft, { opacity: 0, y: -18, duration: .45, ease: 'power2.out' });
      gsap.to(to, { opacity: 1, duration: 1.1, ease: 'power2.inOut', delay: .15 });
      gsap.to(from, { opacity: 0, duration: 1.1, ease: 'power2.inOut', delay: .15 });
      if (tt) gsap.fromTo(tt, { opacity: 0, y: 22 }, { opacity: 1, y: 0, duration: .8, ease: 'power3.out', delay: .7 });
      cur = i;
    }
    ScrollTrigger.create({ trigger: box, start: 'top top', end: 'bottom bottom', invalidateOnRefresh: true,
      onUpdate: function (self) { show(Math.min(figs.length - 1, Math.floor(self.progress * figs.length * .999 + .12))); } });
  });
  /* ---- twentieth round: where the browser cannot animate between pages, the page leaves softly before the next */
  if (mo && !('CSSViewTransitionRule' in window)) {
    d.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]'); if (!a) return;
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download')) return;
      var u = new URL(a.href, location.href);
      if (u.origin !== location.origin || /\.pdf$/i.test(u.pathname) || (u.pathname === location.pathname && u.search === location.search)) return;
      e.preventDefault(); root.classList.add('is-leaving'); setTimeout(function () { location.href = u.href; }, 380);
    });
    addEventListener('pageshow', function () { root.classList.remove('is-leaving'); });
  }
  /* ==== seventh round, the home ==== */
  /* ---- the first screen: as the page leaves it, the film draws slowly closer and the words rise away */
  if (mo) $('.hero').forEach(function (h) {
    var m = h.querySelector('.lay__m'), t = h.querySelector('.lay__t');
    var st = { trigger: h, start: 'top top', end: 'bottom top', scrub: true };
    if (t) gsap.to(t, { yPercent: -18, opacity: 0, ease: 'none', scrollTrigger: { trigger: h, start: 'top top', end: '70% top', scrub: true } });
  });
  /* ---- the index of Our Automobili leads to each car */
  $('[data-jump]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var t = d.querySelector(a.getAttribute('href')); if (!t) return;
      e.preventDefault(); scrollToY(t.getBoundingClientRect().top + scrollY);
    });
  });

  /* ---- the gallery under each car: arrows, a count, drag with the mouse, keys; touch slides by itself */
  $('[data-gal]').forEach(function (g) {
    var t = g.querySelector('.au7__tr'), items = $('.au7__gi', t), prev = g.querySelector('.ar--p'), next = g.querySelector('.ar--n'), nb = g.querySelector('.au7__n b');
    if (!t || !items.length) return;
    function x0(i) { return items[i].offsetLeft - items[0].offsetLeft; }
    function idx() {
      if (t.scrollLeft > t.scrollWidth - t.clientWidth - 4) return items.length - 1;
      var k = 0; items.forEach(function (it, i) { if (x0(i) <= t.scrollLeft + 6) k = i; }); return k;
    }
    function sync() {
      g.classList.toggle('is-static', t.scrollWidth <= t.clientWidth + 4);   /* everything in view: no arrows, no count */
      g.style.setProperty('--p', Math.min(1, t.scrollLeft / Math.max(1, t.scrollWidth - t.clientWidth)).toFixed(3));
      var k = idx(); if (nb) nb.textContent = (k < 9 ? '0' : '') + (k + 1);
      if (prev) prev.disabled = t.scrollLeft < 4;
      if (next) next.disabled = t.scrollLeft > t.scrollWidth - t.clientWidth - 4;
    }
    function go(dir) { var k = Math.max(0, Math.min(items.length - 1, idx() + dir)); t.scrollTo({ left: x0(k), behavior: mo ? 'smooth' : 'auto' }); }
    prev && prev.addEventListener('click', function () { go(-1); });
    next && next.addEventListener('click', function () { go(1); });
    t.addEventListener('scroll', sync, { passive: true }); addEventListener('resize', sync); sync();
    t.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') { go(1); e.preventDefault(); } if (e.key === 'ArrowLeft') { go(-1); e.preventDefault(); } });
    var down = false, sx = 0, sl = 0, moved = false;
    t.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse' || e.button) return; down = true; moved = false; sx = e.clientX; sl = t.scrollLeft; });
    addEventListener('pointermove', function (e) { if (!down) return; var dx = e.clientX - sx; if (Math.abs(dx) > 5) { moved = true; t.classList.add('is-drag'); } t.scrollLeft = sl - dx; });
    addEventListener('pointerup', function () { if (!down) return; down = false; t.classList.remove('is-drag'); if (moved) go(0); });
    t.addEventListener('click', function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true);
    t.addEventListener('dragstart', function (e) { e.preventDefault(); });
  });

  /* ---- Recognised: wide screens hold the section still while the prizes come one over the other; elsewhere a sideways deck */
  $('[data-rw]').forEach(function (sec) {
    var pin = sec.querySelector('.rw7__pin'), deck = sec.querySelector('.rw7__deck'), ss = $('.rw7__s', sec), dots = $('.rw7__dots i', sec), n = ss.length, on = 0;
    function dot(k) { if (k === on) return; on = k; dots.forEach(function (x, i) { x.classList.toggle('is-on', i === k); }); ss.forEach(function (s, i) { s.classList.toggle('is-on', i === k); }); }
    if (mo && n > 1 && matchMedia('(min-width: 1000px) and (min-height: 600px)').matches) {
      sec.classList.add('is-pinned');
      var cars = ss.map(function (s) { return s.querySelector('.rw7__car'); }), texts = ss.map(function (s) { return s.querySelector('.rw7__t'); });
      gsap.set(cars.slice(1), { clipPath: 'inset(0% 0% 0% 100%)' });
      gsap.set(texts.slice(1), { autoAlpha: 0, y: 60 });
      var tl = gsap.timeline({ scrollTrigger: { trigger: pin, start: 'top top', end: '+=' + (n - 1) * 90 + '%', pin: true, scrub: 0.8, anticipatePin: 1,
        onUpdate: function (st) { dot(Math.min(n - 1, Math.round(st.progress * (n - 1) + 0.2))); } } });
      ss.forEach(function (sl, i) { if (i && sl.hasAttribute('data-same')) gsap.set(cars[i], { clipPath: 'inset(0% 0% 0% 0%)', autoAlpha: 0 }); });
      for (var i = 1; i < n; i++) {
        var t0 = i - 1, im = cars[i].querySelector('img');
        if (ss[i].hasAttribute('data-same')) {
          /* the same photograph as the prize before, seen close there: here it opens out to the whole picture */
          tl.to(cars[i], { autoAlpha: 1, duration: 0.45, ease: 'none' }, t0)
            .fromTo(im, { scale: 1.45 }, { scale: 1, duration: 1.1, ease: 'power2.inOut' }, t0)
            .to(cars[i - 1], { autoAlpha: 0, duration: 0.3 }, t0 + 0.45);
        } else {
          var z = ss[i].hasAttribute('data-zoom') ? 1.45 : 1;
          tl.to(cars[i - 1], { scale: 0.9, autoAlpha: 0, duration: 0.9, ease: 'power1.in' }, t0 + 0.1)
            .to(cars[i], { clipPath: 'inset(0% 0% 0% 0%)', duration: 1, ease: 'power2.inOut' }, t0)
            .fromTo(im, { scale: z * 1.18 }, { scale: z, duration: 1.2, ease: 'power2.out' }, t0);
        }
        tl.to(texts[i - 1], { autoAlpha: 0, y: -60, duration: 0.45, ease: 'power1.in' }, t0)
          .to(texts[i], { autoAlpha: 1, y: 0, duration: 0.55, ease: 'power2.out' }, t0 + 0.45);
      }
      tl.to({}, { duration: 0.35 });   /* a breath on the last prize before the page moves on */
    } else if (deck) {
      deck.addEventListener('scroll', function () {
        var k = 0, x = deck.scrollLeft + 8; ss.forEach(function (s, i) { if (s.offsetLeft - ss[0].offsetLeft <= x) k = i; });
        if (deck.scrollLeft > deck.scrollWidth - deck.clientWidth - 4) k = n - 1;
        dot(k);
      }, { passive: true });
    }
  });

  /* ---- One of one: the plaque darkens as the wishes come over it */
  if (mo) $('.oo7').forEach(function (sec) {
    var veil = sec.querySelector('.oo7__veil'), img = sec.querySelector('.oo7__bg img');
    if (veil) gsap.fromTo(veil, { opacity: 0.05 }, { opacity: 0.6, ease: 'none', scrollTrigger: { trigger: sec, start: 'top top', end: 'bottom bottom', scrub: true } });
    if (img) gsap.fromTo(img, { scale: 1.12 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: sec, start: 'top bottom', end: 'bottom bottom', scrub: true } });
  });

  /* ---- Every name: the name pointed at (or, without a pointer, the one passing the line) brings its car on stage */
  $('[data-nm]').forEach(function (sec) {
    var bs = $('.nm7__b', sec), ps = $('.nm7__p', sec), cur = 0, hovering = false, list = sec.querySelector('.nm7__l');
    function show(i) {
      if (i === cur || !ps[i]) return;
      var old = ps[cur]; cur = i;
      bs.forEach(function (b, j) { b.setAttribute('aria-pressed', j === i ? 'true' : 'false'); });
      ps.forEach(function (p) { p.classList.remove('was'); });
      if (old) old.classList.add('was');
      ps.forEach(function (p, j) { p.classList.toggle('is-on', j === i); });
      if (mo) {
        gsap.killTweensOf([ps[i], ps[i].querySelector('img')]);
        gsap.fromTo(ps[i], { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.9, ease: 'power3.inOut', onComplete: function () { if (old) old.classList.remove('was'); } });
        gsap.fromTo(ps[i].querySelector('img'), { scale: 1.16, yPercent: 5 }, { scale: 1, yPercent: 0, duration: 1.3, ease: 'power3.out' });
      } else if (old) old.classList.remove('was');
    }
    var fine = matchMedia('(hover: hover) and (pointer: fine)');
    bs.forEach(function (b, i) {
      b.addEventListener('mouseenter', function () { if (fine.matches) { hovering = true; show(i); } });
      b.addEventListener('focus', function () { show(i); });
      b.addEventListener('click', function () { show(i); });
    });
    list && list.addEventListener('mouseleave', function () { hovering = false; });
    var tick = false;
    function spy() {
      tick = false; if (hovering) return;
      var r0 = sec.getBoundingClientRect(); if (r0.bottom < 0 || r0.top > innerHeight) return;
      var line = innerHeight * (fine.matches ? 0.55 : 0.72), k = 0;
      bs.forEach(function (b, i) { if (b.getBoundingClientRect().top < line) k = i; });
      show(k);
    }
    addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(spy); } }, { passive: true });
  });

  /* ---- Yours: the side of the car is drawn from its first line as the page arrives */
  if (mo) $('[data-line]').forEach(function (sec) {
    var side = sec.querySelector('.yo7__side'), ln = sec.querySelector('.yo7__ln'); if (!side) return;
    var o = { x: 0 };
    function paint() { side.style.setProperty('--x', o.x.toFixed(2) + '%'); if (ln) ln.style.opacity = o.x > 0.5 && o.x < 99.5 ? 1 : 0; }
    paint();
    gsap.to(o, { x: 100, ease: 'none', onUpdate: paint, scrollTrigger: { trigger: side, start: 'top 88%', end: 'top 22%', scrub: 0.6 } });
  });

  /* ---- strips: arrows, drag and keys on wide screens (touch slides by itself) */
  function frieze(rowEl) {
    var t = rowEl.querySelector('.row__t'), scope = rowEl.closest('.strip, .gl') || rowEl, prev = scope.querySelector('.ar--p'), next = scope.querySelector('.ar--n');
    function sync() { if (!prev) return; prev.disabled = t.scrollLeft < 4; next.disabled = t.scrollLeft > t.scrollWidth - t.clientWidth - 4; }
    function go(dir) {
      var items = $('.m', t).filter(function (m) { return m.offsetWidth; }), pad = parseFloat(getComputedStyle(t).paddingLeft) || 0, x = t.scrollLeft + pad, target = null;
      if (dir > 0) items.some(function (m) { if (m.offsetLeft > x + 8) { target = m.offsetLeft; return true; } });
      else items.slice().reverse().some(function (m) { if (m.offsetLeft < x - 8) { target = m.offsetLeft; return true; } });
      if (target !== null) t.scrollTo({ left: target - pad, behavior: mo ? 'smooth' : 'auto' });
    }
    if (prev) { prev.addEventListener('click', function () { go(-1); }); next.addEventListener('click', function () { go(1); }); }
    t.addEventListener('scroll', sync, { passive: true }); addEventListener('resize', sync); sync();
    t.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') { go(1); e.preventDefault(); } if (e.key === 'ArrowLeft') { go(-1); e.preventDefault(); } });
    var down = false, sx = 0, sl = 0, moved = false;
    t.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse' || e.button) return; down = true; moved = false; sx = e.clientX; sl = t.scrollLeft; });
    addEventListener('pointermove', function (e) { if (!down) return; var dx = e.clientX - sx; if (Math.abs(dx) > 5) { moved = true; t.classList.add('is-drag'); } t.scrollLeft = sl - dx; });
    addEventListener('pointerup', function () { if (down) { down = false; t.classList.remove('is-drag'); } });
    t.addEventListener('click', function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true);
    t.addEventListener('dragstart', function (e) { e.preventDefault(); });
  }
  $('.row--frieze').forEach(frieze);

  /* ---- switch: a name, and the stage answers */
  $('[data-sw]').forEach(function (sw) {
    var ks = $('[data-k]', sw), ps = $('[data-p]', sw), timer, cur = 0;
    function show(i) {
      cur = i;
      ks.forEach(function (k) { var on = +k.dataset.k === i; k.classList.toggle('is-on', on); if (k.tagName === 'BUTTON') k.setAttribute('aria-pressed', on); });
      ps.forEach(function (p) {
        var on = +p.dataset.p === i; p.classList.toggle('is-on', on);
        if (on) { var im = p.querySelector('img[data-src]'); if (im) { im.srcset = im.dataset.srcset; im.src = im.dataset.src; im.removeAttribute('data-src'); } }
      });
    }
    function stop() { clearInterval(timer); }
    ks.forEach(function (k) {
      var i = +k.dataset.k;
      k.addEventListener('mouseenter', function () { stop(); show(i); });
      k.addEventListener('focus', function () { stop(); show(i); });
      if (k.tagName === 'BUTTON') k.addEventListener('click', function () { stop(); show(i); });
    });
    if (sw.dataset.sw === 'auto' && mo) timer = setInterval(function () { show((cur + 1) % ks.length); }, 2600);
  });

  /* ---- galvanic tray: a metal turns every piece over to it, one after another; a piece touched comes closer */
  $('[data-gv]').forEach(function (sec) {
    var ps = $('.gv9__p', sec), fs = $('.gv9__f', sec), now = sec.querySelector('.gv9__now'), cur = 'gold';
    fs.forEach(function (b) {
      b.addEventListener('click', function () {
        var o = b.dataset.f; if (o === cur) return; cur = o;
        fs.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        if (now) now.textContent = b.textContent;
        ps.forEach(function (p, i) {
          if (!mo) { p.dataset.f = o; return; }
          setTimeout(function () { p.classList.add('is-turn'); setTimeout(function () { p.dataset.f = o; p.classList.remove('is-turn'); }, 230); }, i * 70);
        });
      });
    });
    ps.forEach(function (p) {
      var b = p.querySelector('.gv9__b');
      b.addEventListener('click', function () {
        var on = !p.classList.contains('is-big');
        ps.forEach(function (x) { x.classList.remove('is-big'); x.querySelector('.gv9__b').setAttribute('aria-pressed', 'false'); });
        p.classList.toggle('is-big', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); sec.classList.toggle('has-big', on);
      });
    });
  });
  /* ---- galvanic pieces on white (fifteenth round): a touch moves a piece to the next metal, a light runs across it */
  $('[data-gv15]').forEach(function (sec) {
    var order = ['gold', 'bronze', 'nickel', 'aluminium', 'gunmetal', 'noir'];
    var names = { gold: 'Gold', bronze: 'Bronze', nickel: 'Nickel', aluminium: 'Aluminium', gunmetal: 'Gunmetal', noir: 'Noir' };
    $('.gv15__p', sec).forEach(function (p) {
      var b = p.querySelector('.gv15__b'), lab = p.querySelector('.gv15__n span'), n = p.dataset.n || p.querySelector('.gv15__n').firstChild.textContent;
      b.addEventListener('click', function () {
        var o = order[(order.indexOf(p.dataset.f) + 1) % order.length];
        p.dataset.f = o; if (lab) lab.textContent = names[o]; b.setAttribute('aria-label', n + ' in ' + names[o] + ': change its metal');
        p.classList.remove('is-glint'); void p.offsetWidth; p.classList.add('is-glint');
      });
    });
  });
  /* ---- seventeenth round: the prizes pass while the picture beside them changes with the one being read */
  $('[data-rw17]').forEach(function (box) {
    var figs = $('.rw17__f', box), steps = $('.rw17__s', box);
    function show(k) { figs.forEach(function (f) { f.classList.toggle('is-on', f.dataset.k === k); }); steps.forEach(function (s) { s.classList.toggle('is-on', s.dataset.k === k); }); }
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) show(e.target.dataset.k); }); }, { rootMargin: '-45% 0px -45% 0px' });   /* the step at the middle of the screen */
    steps.forEach(function (s) { io.observe(s); });
    show('0');
  });
  /* ---- eighteenth round: carbon, the weaves behind a switch, one set of pictures at a time in the same place */
  $('[data-cf18]').forEach(function (sl) {
    var bs = $('button[data-w]', sl);
    bs.forEach(function (b) { b.addEventListener('click', function () { sl.dataset.w = b.dataset.w; bs.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); }); });
  });
  /* ---- the technical details: every group open on wide screens, one at a time on phones */
  (function () {
    var wide = matchMedia('(min-width: 900px)'), ds = $('.specs details');
    function set() { ds.forEach(function (d, i) { d.open = wide.matches || i === 0; }); }
    if (ds.length) { set(); if (wide.addEventListener) wide.addEventListener('change', set); }
  })();
  /* ---- the words of the home on phones: the first lines, the rest on request */
  $('.mt15__more').forEach(function (b) {
    var box = b.parentNode;
    b.addEventListener('click', function () { var on = !box.classList.contains('is-open'); box.classList.toggle('is-open', on); b.setAttribute('aria-expanded', on ? 'true' : 'false'); b.textContent = on ? 'Read less' : 'Read more'; });
  });
  /* ---- carbon: a weave and a finish */
  $('[data-cf]').forEach(function (sec) {
    function set(k, v) { sec.dataset[k] = v; $('button[data-' + k + ']', sec).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset[k] === v ? 'true' : 'false'); }); }
    $('button[data-w]', sec).forEach(function (b) { b.addEventListener('click', function () { set('w', b.dataset.w); }); });
    $('button[data-f]', sec).forEach(function (b) { b.addEventListener('click', function () { set('f', b.dataset.f); }); });
  });

  /* ---- registry: filter and gallery */
  var chips = $('.chip');
  chips.forEach(function (c) {
    c.addEventListener('click', function () {
      chips.forEach(function (x) { x.setAttribute('aria-pressed', x === c); });
      var f = c.dataset.filter, n = 0;
      $('.reg > li').forEach(function (li) { var on = f === 'all' || li.dataset.model === f; li.hidden = !on; if (on) n++; });
      var s = d.getElementById('filter-status'); if (s) s.textContent = n + ' cars shown';
      if (mo) ScrollTrigger.refresh();
    });
  });
  var gl = d.getElementById('gal'), gd = d.getElementById('gal-data');
  if (gl && gd) {
    var data = JSON.parse(gd.textContent), opener = null, track = gl.querySelector('.row__t');
    $('[data-gallery]').forEach(function (b) {
      b.addEventListener('click', function () {
        var g = data[b.dataset.gallery]; if (!g) return;
        opener = b;
        gl.querySelector('.gl__t').textContent = g.t; gl.querySelector('.gl__m').textContent = g.m;
        track.innerHTML = g.p.map(function (p, i) {
          var ss = p.ws.map(function (w) { return p.s + '-' + w + '.webp ' + w + 'w'; }).join(', ');
          return '<figure class="m" style="--ar:' + (p.w / p.h).toFixed(4) + '"><div class="m__f" style="background-color:' + p.c + '"><img src="' + p.s + '-' + p.ws[Math.min(1, p.ws.length - 1)] + '.webp" srcset="' + ss +
            '" sizes="(max-width: 799px) 84vw, ' + Math.round(p.w / p.h * 80) + 'vh" width="' + p.w + '" height="' + p.h + '" alt="' + g.a + ', photograph ' + (i + 1) + '" loading="' + (i < 3 ? 'eager' : 'lazy') + '"></div></figure>';
        }).join('');
        track.scrollLeft = 0; gl.showModal();
      });
    });
    gl.querySelector('.gl__close').addEventListener('click', function () { gl.close(); });
    gl.addEventListener('close', function () { track.innerHTML = ''; opener && opener.focus(); });
  }

  /* ---- enquiry form: the model and topic of the link that led here; errors beside their fields */
  var form = d.getElementById('enquiry');
  if (form) {
    var q = new URLSearchParams(location.search);
    ['model', 'topic'].forEach(function (k) {
      var v = q.get(k), el = form.elements[k]; if (!v || !el) return;
      Array.prototype.forEach.call(el.options, function (o) { if (o.text === v) el.value = o.value || o.text; });
    });
    form.addEventListener('submit', function (e) {
      var bad = null;
      $('[required]', form).forEach(function (el) {
        var ok = el.type === 'checkbox' ? el.checked : el.checkValidity();
        var f = el.closest('.field') || el.closest('.check'), err = f && f.querySelector('.err');
        el.setAttribute('aria-invalid', !ok);
        if (!ok && f && !err) { err = d.createElement('p'); err.className = 'err'; err.setAttribute('role', 'alert'); f.appendChild(err); }
        if (err) err.textContent = ok ? '' : (el.type === 'email' && el.value ? 'Please enter a valid e-mail address.' : 'This is required.');
        if (!ok && !bad) bad = el;
      });
      if (bad) { e.preventDefault(); bad.focus(); return; }
      if (form.elements.website.value) { e.preventDefault(); return; }
      e.preventDefault();
      /* 16 Dec 2026, night: every answer under its own label; the subject tells the atelier at a glance which car, where
         and when; the same text can be copied where no mail program opens */
      var L = { name: 'Name', email: 'E-mail', phone: 'Telephone', country: 'Country', model: 'Model', timing: 'Delivery', topic: 'Topic',
                collection: 'Cars today', source: 'Came to know Totem through', config: 'Configuration', message: 'Message' };
      var body = Object.keys(L).map(function (k) { return L[k] + ': ' + (form.elements[k].value.trim() || '-'); }).join('\n') +
        '\nNews and invitations: ' + (form.elements.marketing.checked ? 'yes' : 'no');
      var subject = 'Enquiry: ' + [form.elements.model.value, form.elements.country.value.trim(), form.elements.timing.value].join(', ');
      form.dataset.text = 'To: info@totemautomobili.com\nSubject: ' + subject + '\n\n' + body;
      var cp = d.getElementById('form-copy'); if (cp) cp.hidden = false;
      location.href = 'mailto:info@totemautomobili.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    });
  }

  if (form) {
    var cb = form.querySelector('[data-copy]');
    cb && cb.addEventListener('click', function () {
      var t = form.dataset.text || '', st = d.getElementById('form-status');
      function done() { cb.textContent = 'Enquiry copied'; if (st) st.textContent = 'The enquiry is copied: paste it into a new e-mail to info@totemautomobili.com.'; }
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(done, function () { prompt('Copy the enquiry', t); });
      else prompt('Copy the enquiry', t);
    });
  }

  /* ---- twenty-third round: the path through Tiziano, narrated: the render stays, the words pass by and change it */
  $('[data-ex]').forEach(function (ex) {
    var figs = $('.ex22__f', ex), steps = $('.ex22__s', ex);
    function go(i) {
      figs.forEach(function (f, k) { f.classList.toggle('is-on', k === i); });
      steps.forEach(function (t, k) { t.classList.toggle('is-on', k === i); });
    }
    if (!('IntersectionObserver' in window)) return;
    var so = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) go(+e.target.dataset.i); });
    }, { rootMargin: innerWidth < 900 ? '-66% 0px -22% 0px' : '-42% 0px -42% 0px' });   /* on phones the render covers the top half */
    steps.forEach(function (t) { so.observe(t); });
  });

  /* ---- twenty-third round: the gallery of renders, each opened as large as the screen */
  $('[data-lb]').forEach(function (g) {
    var items = $('.g22__i, .g28__i', g), dlg = g.querySelector('.lb22'), im = dlg.querySelector('img'), cap = dlg.querySelector('.lb22__a'), cur = 0, opener = null;
    function show(i) {
      cur = (i + items.length) % items.length; var b = items[cur];
      im.src = b.dataset.src; im.alt = b.dataset.alt; cap.textContent = b.dataset.alt;
    }
    items.forEach(function (b, k) {
      b.addEventListener('click', function () { opener = b; show(k); if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', ''); });
    });
    dlg.querySelector('.lb22__p').addEventListener('click', function () { show(cur - 1); });
    dlg.querySelector('.lb22__n').addEventListener('click', function () { show(cur + 1); });
    dlg.querySelector('.lb22__x').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') show(cur + 1); if (e.key === 'ArrowLeft') show(cur - 1); });
    dlg.addEventListener('close', function () { if (opener) opener.focus(); });
  });

  /* ---- 7 Dec 2026, evening (owner): Commissions. Each car opens its own photographs, in order (front, rear, cabin,
     the rest): the arrows, the keyboard arrows and a swipe move among them; the caption tells which of how many */
  $('[data-gal47]').forEach(function (g) {
    var data = {}; try { data = JSON.parse(d.getElementById('gal47-data').textContent); } catch (e) {}
    var dlg = g.querySelector('.lb47'), im = dlg.querySelector('img'), cap = dlg.querySelector('.lb22__a'), list = [], cur = 0, opener = null, x0 = null;
    function show(i) {
      if (!list.length) return;
      cur = (i + list.length) % list.length; im.src = list[cur][0]; im.alt = list[cur][1];
      cap.textContent = list[cur][1] + (list.length > 1 ? ' (' + (cur + 1) + ' of ' + list.length + ')' : '');
      if (list.length > 1) { new Image().src = list[(cur + 1) % list.length][0]; }
    }
    $('.cm47__b', g).forEach(function (b) {
      b.addEventListener('click', function () {
        list = data[b.dataset.k] || []; opener = b; dlg.classList.toggle('lb47--one', list.length < 2);
        show(+b.dataset.i || 0); if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
      });
    });
    dlg.querySelector('.lb22__p').addEventListener('click', function () { show(cur - 1); });
    dlg.querySelector('.lb22__n').addEventListener('click', function () { show(cur + 1); });
    dlg.querySelector('.lb22__x').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') show(cur + 1); if (e.key === 'ArrowLeft') show(cur - 1); });
    dlg.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    dlg.addEventListener('touchend', function (e) { if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 48) show(cur + (dx < 0 ? 1 : -1)); }, { passive: true });
    dlg.addEventListener('close', function () { if (opener) opener.focus(); });
  });

  /* ---- 7 Dec 2026, evening (owner: "if I click on those photographs they are enlarged"): any figure marked data-zm
     opens its photograph as large as the screen, whole; a click, Escape or the Close button shuts it. One dialog for
     the page, made here; the figure is a button for the keyboard too */
  (function () {
    var figs = $('[data-zm]'); if (!figs.length) return;
    var dlg = d.createElement('dialog'); dlg.className = 'zm46'; dlg.setAttribute('aria-label', 'Photograph, enlarged');
    dlg.innerHTML = '<img alt=""><button type="button" class="btn btn--o zm46__x">Close</button>';
    d.body.appendChild(dlg);
    var big = dlg.querySelector('img'), opener = null;
    function open(f) {
      var im = f.querySelector('img'); if (!im) return;
      var set = (im.getAttribute('srcset') || '').split(',').map(function (x) { return x.trim().split(' '); }).filter(function (x) { return x[0]; });
      set.sort(function (a, b) { return parseInt(b[1], 10) - parseInt(a[1], 10); });
      big.src = set.length ? set[0][0] : (im.currentSrc || im.src); big.alt = im.alt; opener = f;
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    }
    figs.forEach(function (f) {
      if (!f.hasAttribute('tabindex')) f.tabIndex = 0;
      f.setAttribute('role', 'button');
      var im = f.querySelector('img'); f.setAttribute('aria-label', 'Enlarge: ' + (im && im.alt || 'photograph'));
      f.addEventListener('click', function () { open(f); });
      f.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(f); } });
    });
    dlg.addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('close', function () { big.removeAttribute('src'); if (opener) opener.focus(); });
  })();

  /* ---- twenty-eighth round: the first screen of the home, the best photographs one after another */
  $('[data-hs28]').forEach(function (h) {
    var sl = $('.hs28__s', h), cur = 0, t = null;
    if (sl.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    function next() { sl[cur].classList.remove('is-on'); cur = (cur + 1) % sl.length; sl[cur].classList.add('is-on'); }
    function run(on) { if (on && !t) t = setInterval(next, +h.dataset.ms || 5200); else if (!on && t) { clearInterval(t); t = null; } }
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { run(es[0].isIntersecting && !d.hidden); }, { threshold: 0.2 }).observe(h);
    else run(true);
    d.addEventListener('visibilitychange', function () { if (d.hidden) run(false); });
  });

  /* ---- twenty-eighth round: Recognised. The stage holds; which prize is shown depends only on which half of the
          passage is under the middle of the screen, and the change itself is a plain CSS fade (no timeline to break) */
  $('[data-rw28]').forEach(function (box) {
    var figs = $('.rw28__f', box), steps = $('.rw28__steps i', box);
    if (!('IntersectionObserver' in window) || figs.length < 2) return;
    var io28 = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { var k = +e.target.dataset.k; figs.forEach(function (f, i) { f.classList.toggle('is-on', i === k); }); } });
    }, { rootMargin: '-50% 0px -50% 0px' });
    steps.forEach(function (s) { io28.observe(s); });
  });

  /* ---- Individual (26 Nov 2026): One of one comes in once the type is ready, word by word from below a mask */
  $('.oo9h').forEach(function (h) {
    function go() { h.classList.add('is-go'); }
    if (d.fonts && d.fonts.ready) { d.fonts.ready.then(function () { requestAnimationFrame(go); }); setTimeout(go, 1500); } else go();
  });
  /* the colour carousel: it passes by itself, a picture at a time, and the hand (trackpad, finger, keys) can move it;
     after a touch it waits before going on */
  $('[data-swipe]').forEach(function (v) {
    var hold = 0, seen = false, items = $('li', v);
    function stop() { hold = Date.now() + 9000; }
    ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach(function (e) { v.addEventListener(e, stop, { passive: true }); });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { seen = es[0].isIntersecting; }, { threshold: 0.4 }).observe(v); else seen = true;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setInterval(function () {
      if (!seen || d.hidden || Date.now() < hold) return;
      var x = v.scrollLeft, next = items.filter(function (li) { return li.offsetLeft - v.offsetLeft > x + 8; })[0];
      v.scrollTo({ left: next && v.scrollLeft + v.clientWidth < v.scrollWidth - 4 ? next.offsetLeft - parseFloat(getComputedStyle(v.firstElementChild).paddingLeft || 0) : 0, behavior: 'smooth' });
    }, 3400);
  });
  /* From a sketch to a signature: each journey shows its steps one after another; choosing a step shows it and waits */
  $('[data-sk33]').forEach(function (p) {
    var figs = $('.sk33__f', p), bs = $('.sk33__b', p), cur = 0, hold = 0, seen = false;
    function set(k) {
      cur = k;
      figs.forEach(function (f, i) { f.classList.toggle('is-on', i === k); var v = f.querySelector('video'); if (v) { if (i === k) { if (!v.src) v.src = v.dataset.v + '-lite.mp4'; var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); } else v.pause(); } });
      bs.forEach(function (b, i) { b.classList.toggle('is-on', i === k); b.setAttribute('aria-pressed', i === k ? 'true' : 'false'); });
    }
    bs.forEach(function (b, i) { b.addEventListener('click', function () { hold = Date.now() + 10000; set(i); }); });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { seen = es[0].isIntersecting; }, { threshold: 0.35 }).observe(p); else seen = true;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setInterval(function () { if (seen && !d.hidden && Date.now() > hold) set((cur + 1) % figs.length); }, 2800);
  });

  /* ---- the home, 27 Nov 2026: the opening plays by itself, one car after another; the others are fetched once the
     page has loaded; it rests while out of view or with reduced motion */
  $('[data-op36]').forEach(function (h) {
    var sl = $('.op36__s', h), mk = $('.op36__k', h), cur = 0, t = null;
    function fetchRest() {
      $('[data-srcset]', h).forEach(function (e) { e.setAttribute('srcset', e.dataset.srcset); e.removeAttribute('data-srcset'); });
      $('img[data-src]', h).forEach(function (e) { e.src = e.dataset.src; e.removeAttribute('data-src'); });
      dispatchEvent(new Event('resize'));
    }
    /* 27 Nov 2026, night (owner): on phones one photograph only, standing still; the others are not even fetched */
    var one = matchMedia('(max-width: 799px)').matches;
    if (!one) { if (d.readyState === 'complete') fetchRest(); else addEventListener('load', fetchRest); }
    if (one || sl.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    function show(k) {
      sl[cur].classList.remove('is-on'); if (mk[cur]) { mk[cur].classList.remove('is-on'); mk[cur].setAttribute('tabindex', '-1'); }
      cur = k;
      sl[cur].classList.add('is-on'); if (mk[cur]) { mk[cur].classList.add('is-on'); mk[cur].removeAttribute('tabindex'); }
    }
    function run(on) { if (on && !t) t = setInterval(function () { show((cur + 1) % sl.length); }, 6200); else if (!on && t) { clearInterval(t); t = null; } }
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { run(es[0].isIntersecting && !d.hidden); }, { threshold: 0.3 }).observe(h);
    else run(true);
    d.addEventListener('visibilitychange', function () { run(!d.hidden); });
  });
  /* ---- the home, 30 Nov 2026 (owner): the opening film with its technical title (home32.opening39). The film shows
     over its first frame once it really plays; the choreography starts once, after the wordmark of the first visit
     when it shows; the figures of the range count up once, from nothing to their value */
  $('[data-op39]').forEach(function (h) {
    var v = h.querySelector('video');
    if (v) v.addEventListener('playing', function () { h.classList.add('is-film'); }, { once: true });
    if (!mo) { h.classList.add('is-go'); return; }
    var nums = $('[data-to]', h);
    nums.forEach(function (b) { b.textContent = '0'; });
    /* 7 Dec 2026, "Sipario Totem": how tall the letters of the wordmark must grow to be the whole screen (the cover is
       92vw wide, the wordmark 703 by 58); the home shows no wordmark of the first visit, the curtain is that moment */
    var cv = h.querySelector('.op45__c');
    if (cv) cv.style.setProperty('--sy', (innerHeight / (innerWidth * 0.92 * 58 / 703) * 1.15).toFixed(2));
    var wait = root.classList.contains('ld-on') && !cv ? 1050 : 60;   /* 8 Dec 2026: starts as the wordmark of the first visit fades */
    setTimeout(function () {
      h.classList.add('is-go');
      nums.forEach(function (b, i) {
        var to = +b.dataset.to, t0 = 0;
        setTimeout(function () {
          requestAnimationFrame(function step(t) {
            if (!t0) t0 = t;
            var k = Math.min(1, (t - t0) / 1500); k = 1 - Math.pow(1 - k, 3);
            b.textContent = Math.round(to * k);
            if (k < 1) requestAnimationFrame(step);
          });
        }, 700 + i * 100);
      });
    }, wait);
  });
  /* 8 Dec 2026 (owner): the atelier of the home, five photographs that follow one another slowly while it is in view */
  $('[data-mb48]').forEach(function (h) {
    var sl = $('.mb48__i', h), cur = 0, t = null;
    if (sl.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    function show(k) {
      sl[cur].classList.remove('is-on'); sl[cur].setAttribute('aria-hidden', 'true');
      cur = k; sl[cur].classList.add('is-on'); sl[cur].setAttribute('aria-hidden', 'false');
      var nx = sl[(cur + 1) % sl.length].querySelector('img'); if (nx && nx.loading === 'lazy') nx.loading = 'eager';
    }
    function run(on) { if (on && !t) t = setInterval(function () { show((cur + 1) % sl.length); }, 5200); else if (!on && t) { clearInterval(t); t = null; } }
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { run(es[0].isIntersecting && !d.hidden); }, { threshold: 0.3 }).observe(h);
    else run(true);
    d.addEventListener('visibilitychange', function () { if (d.hidden) run(false); });
  });
  /* Recognised, 27 Nov 2026: the prizes follow one another by themselves, slowly, while the stage is in view; a dot
     chooses one and the run waits a while */
  $('[data-h36r]').forEach(function (run) {
    var figs = $('.h32r__f', run), dots = $('.h32r__dots i', run), cur = 0, t = null, hold = 0;
    if (figs.length < 2) return;
    function show(k) {
      figs[cur].classList.remove('is-on'); dots[cur] && dots[cur].classList.remove('is-on');
      cur = k; figs[cur].classList.add('is-on'); dots[cur] && dots[cur].classList.add('is-on');
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    function go(on) { if (on && !t) t = setInterval(function () { if (Date.now() > hold) show((cur + 1) % figs.length); }, 6000); else if (!on && t) { clearInterval(t); t = null; } }
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { go(es[0].isIntersecting && !d.hidden); }, { threshold: 0.45 }).observe(run);
    else go(true);
  });

  /* ---- 4 Dec 2026 (owner: "more elegant appearances, a far more dynamic site"; only the words move, the photographs
     stay still, his rule of 1 Dec). The line under a chapter title is written in from left to right as it comes
     into view, after its title has risen: one movement for one voice, not the same fade on every block. Lines that
     already have a choreography of their own (hidden until their scene arrives) are left alone */
  if (mo && 'IntersectionObserver' in window) {
    /* the line under each chapter title: its .lead, or else the first paragraph beside the title */
    var cand = $('main .tv .lead');
    $('main .tv h2').forEach(function (h) { var p = h.parentElement.querySelector(':scope > p, :scope > div > p'); if (p && cand.indexOf(p) < 0) cand.push(p); });
    var inks = cand.filter(function (el) {
      var cs = getComputedStyle(el);
      return !el.closest('.op44, .lu28, [data-op39], .mn, figure, .sr-only') && cs.opacity === '1' && cs.transform === 'none' && el.getBoundingClientRect().top > innerHeight;
    });
    /* 7 Dec 2026: the line itself is clipped away until it is written, and a browser counts a fully clipped element
       as out of view: so its parent is watched (the block that holds the title and the line), never the line */
    var ink = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        (e.target.__ink || []).forEach(function (el) { el.classList.add('ink-on'); });
        ink.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -18% 0px', threshold: 0 });
    inks.forEach(function (el) {
      var box = el.parentElement; el.classList.add('ink');
      if (!box.__ink) { box.__ink = []; ink.observe(box); }
      box.__ink.push(el);
    });
  }
  /* ---- 27 Nov 2026: a block marked data-in gets .in when it is reached, so its movement starts by itself there */
  if ('IntersectionObserver' in window) {
    var io36 = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io36.unobserve(e.target); } }); }, { threshold: 0.22 });
    $('[data-in]').forEach(function (el) { io36.observe(el); });
  } else $('[data-in]').forEach(function (el) { el.classList.add('in'); });
  /* strips moved by hand: the two buttons step by one picture, a mouse can drag, a finger swipes; the buttons say when
     an end is reached */
  $('[data-strip]').forEach(function (s) {
    var v = $('[data-strip-v]', s)[0], p = $('[data-strip-p]', s)[0], n = $('[data-strip-n]', s)[0];
    if (!v) return;
    function step(dir) { var it = v.querySelector('li,figure'); var w = it ? it.getBoundingClientRect().width + 16 : v.clientWidth * 0.8; v.scrollBy({ left: dir * w, behavior: 'smooth' }); }
    function ends() { var max = v.scrollWidth - v.clientWidth - 2; if (p) p.disabled = v.scrollLeft <= 2; if (n) n.disabled = v.scrollLeft >= max; s.classList.toggle('is-end', v.scrollLeft >= max); }
    p && p.addEventListener('click', function () { step(-1); });
    n && n.addEventListener('click', function () { step(1); });
    v.addEventListener('scroll', function () { ends(); }, { passive: true });
    addEventListener('resize', ends); ends(); setTimeout(ends, 800);
    var down = false, x0 = 0, l0 = 0, moved = false;
    v.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse') return; down = true; moved = false; x0 = e.clientX; l0 = v.scrollLeft; v.classList.add('is-drag'); });
    addEventListener('pointermove', function (e) { if (!down) return; var dx = e.clientX - x0; if (Math.abs(dx) > 4) moved = true; v.scrollLeft = l0 - dx; });
    addEventListener('pointerup', function () { if (!down) return; down = false; v.classList.remove('is-drag'); });
    v.addEventListener('click', function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  });
  /* rows moved by hand whose plate in view lights its name or dot (home, Recognised and Every Totem has a name, 27 Nov
     2026): a touch on a name or dot brings its plate */
  $('[data-sync]').forEach(function (s) {
    var v = $('[data-strip-v]', s)[0], items = $('[data-sync-i]', s), bs = $('[data-sync-to]', s), cur = -1, q = 0;
    if (!v || !items.length) return;
    function pad() { return parseFloat(getComputedStyle(v).scrollPaddingLeft) || 0; }
    function x(f) { return f.getBoundingClientRect().left - v.getBoundingClientRect().left + v.scrollLeft; }
    function set(k) {
      if (k === cur) return; cur = k;
      items.forEach(function (f, i) { f.classList.toggle('is-on', i === k); });
      bs.forEach(function (b, i) { b.classList.toggle('is-on', i === k); b.setAttribute('aria-pressed', i === k ? 'true' : 'false'); });
      /* 15 Dec 2026: with every name in the list, on phones the list runs sideways: the lit name is brought into view
         (the list alone moves, never the page) */
      var b = bs[k], l = b && b.closest('ol,ul');
      if (l && l.scrollWidth > l.clientWidth + 2) l.scrollTo({ left: b.getBoundingClientRect().left - l.getBoundingClientRect().left + l.scrollLeft - (parseFloat(getComputedStyle(l).paddingLeft) || 0), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    /* a name chosen by touch stays lit while its plate is in view, also when the row cannot bring it to the left edge
       (the last plates of a long row); moving the row by hand gives the choice back to the row */
    var hold = -1;
    ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach(function (ev) { v.addEventListener(ev, function () { hold = -1; }, { passive: true }); });
    $('[data-strip-p],[data-strip-n]', s).forEach(function (a) { a.addEventListener('click', function () { hold = -1; }); });
    function near() {
      q = 0;
      if (hold >= 0) { set(hold); return; }
      var at = v.scrollLeft + pad(), best = 0, bd = Infinity;
      items.forEach(function (f, i) { var dd = Math.abs(x(f) - at); if (dd < bd) { bd = dd; best = i; } });
      if (v.scrollLeft >= v.scrollWidth - v.clientWidth - 2) best = items.length - 1;
      set(best);
    }
    v.addEventListener('scroll', function () { if (!q) { q = 1; requestAnimationFrame(near); } }, { passive: true });
    if ('onscrollend' in v) v.addEventListener('scrollend', near);
    bs.forEach(function (b, i) {
      b.addEventListener('click', function () { hold = i; set(i); v.scrollTo({ left: x(items[i]) - pad(), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
    });
    near();
    /* 30 Nov 2026 (owner): data-auto, the plates move on by themselves while in view; a touch, a drag, the wheel or the
       pointer over them holds them for twelve seconds; never with reduced motion or with the page hidden */
    var every = +s.dataset.auto;
    if (!every || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var seen = false, hold = 0, tm = null;
    s.style.setProperty('--auto', every + 'ms');
    function tick() {
      clearTimeout(tm); s.classList.remove('is-auto');
      if (!seen || d.hidden) return;
      var wait = Math.max(0, hold - Date.now());
      void s.offsetWidth; if (!wait) s.classList.add('is-auto');
      tm = setTimeout(function () {
        if (!wait && seen && !d.hidden) {
          var k = (cur + 1) % items.length;
          set(k); v.scrollTo({ left: x(items[k]) - pad(), behavior: 'smooth' });
        }
        tick();
      }, wait || every);
    }
    function stop() { hold = Date.now() + 12000; tick(); }
    ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach(function (e) { v.addEventListener(e, stop, { passive: true }); });
    s.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') stop(); });
    $('button', s).forEach(function (b) { b.addEventListener('click', stop); });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { seen = es[0].isIntersecting; tick(); }, { threshold: 0.45 }).observe(v);
    d.addEventListener('visibilitychange', tick);
  });

  /* the drawing behind Driving matters: shown in one piece once decoded, never drawn in strips while it loads */
  $('.dm29__bg img').forEach(function (im) {
    function ok() { (im.decode ? im.decode() : Promise.resolve()).catch(function () {}).then(function () { im.parentNode.classList.add('is-ok'); }); }
    if (im.complete && im.naturalWidth) ok(); else im.addEventListener('load', ok);
  });
  /* a film that comes to rest on its last frame, slowing down as it gets there (data-ease with data-hold) */
  $('video[data-ease][data-hold]').forEach(function (v) {
    var hold = +v.dataset.hold;
    function tick() {
      if (v.paused) return;
      var r = hold - v.currentTime;
      if (r < 1.8) v.playbackRate = Math.max(0.08, Math.pow(r / 1.8, 1.4));
      if (r <= 0.03) { v.pause(); v.dataset.done = 1; return; }
      requestAnimationFrame(tick);
    }
    v.addEventListener('play', function () { if (!v.dataset.done) { v.playbackRate = 1; requestAnimationFrame(tick); } });
  });

  /* ---- T12, Discover Tiziano (review, 27 Nov 2026): each card of glass fades as the next one covers it, measured on
     the cards themselves, so that through the glass the words beneath never read as a double image */
  (function () {
    var cs = $('.tz34g');
    if (cs.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var q = 0;
    function upd() {
      q = 0;
      for (var i = 0; i < cs.length - 1; i++) {
        var a = cs[i].getBoundingClientRect(), b = cs[i + 1].getBoundingClientRect();
        cs[i].style.setProperty('--cov', Math.max(0, Math.min(1, (a.bottom - b.top) / a.height)).toFixed(3));
      }
    }
    addEventListener('scroll', function () { if (!q) { q = 1; requestAnimationFrame(upd); } }, { passive: true });
    addEventListener('resize', upd);
    upd();
  })();

  /* ---- GT Electric, Powertrain: a touch fills the twelve modules again */
  $('[data-pw33]').forEach(function (b) {
    b.addEventListener('click', function () { b.classList.remove('is-run'); void b.offsetWidth; b.classList.add('is-run'); });
  });

  /* ---- the home, thirty-second form (home32.py) */
  /* the opening: the photographs one after another; the name of the model in view changes with them */
  $('[data-h32o]').forEach(function (h) {
    var sl = $('.hs28__s', h), who = $('.h32o__who a', h), cur = 0, t = null;
    if (sl.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    /* the photographs after the first are fetched once the page has loaded, so they never delay the first one */
    function fetchRest() {
      $('[data-srcset]', h).forEach(function (e) { e.setAttribute('srcset', e.dataset.srcset); e.removeAttribute('data-srcset'); });
      $('img[data-src]', h).forEach(function (e) { e.src = e.dataset.src; e.removeAttribute('data-src'); });
      dispatchEvent(new Event('resize'));   /* site.js places each car again */
    }
    if (d.readyState === 'complete') fetchRest(); else addEventListener('load', fetchRest);
    function next() {
      sl[cur].classList.remove('is-on'); who[cur] && who[cur].classList.remove('is-on');
      cur = (cur + 1) % sl.length;
      sl[cur].classList.add('is-on'); who[cur] && who[cur].classList.add('is-on');
    }
    function run(on) { if (on && !t) t = setInterval(next, 5200); else if (!on && t) { clearInterval(t); t = null; } }
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { run(es[0].isIntersecting && !d.hidden); }, { threshold: 0.2 }).observe(h);
    else run(true);
    d.addEventListener('visibilitychange', function () { if (d.hidden) run(false); });
  });
  /* Recognised: the stage is held by position: sticky; the prize on show is the share of the run already scrolled,
     read once a frame, the same going down and coming back up; the change itself is a plain fade */
  $('[data-h32r]').forEach(function (run) {
    var figs = $('.h32r__f', run), dots = $('.h32r__dots i', run), tick = false;
    if (figs.length < 2) return;
    run.classList.add('h32r--x');
    /* 26 Nov 2026 (owner: the change was mechanical): the two prizes dissolve into each other continuously as the page
       scrolls, over the middle of the run, instead of switching at one point */
    function ease(x) { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }
    function sync() {
      tick = false;
      var r = run.getBoundingClientRect(), span = r.height - innerHeight; if (span <= 0) return;
      var pos = Math.min(1, Math.max(0, -r.top / span)) * (figs.length - 1);
      figs.forEach(function (f, i) {
        var o = ease(1 - Math.abs(pos - i) / 0.7 + 0.15);
        f.style.opacity = o.toFixed(3); f.style.visibility = o > 0.01 ? 'visible' : 'hidden';
        var t = f.querySelector('.h32r__t'); if (t) t.style.transform = 'translateY(' + ((i - pos) * 40).toFixed(1) + 'px)';
      });
      var k = Math.round(pos);
      dots.forEach(function (o, i) { o.classList.toggle('is-on', i === k); });
    }
    addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(sync); } }, { passive: true });
    addEventListener('resize', sync); sync();
  });
  /* Every Totem has a name: a name chosen (pointer, keyboard or touch) brings its car; left alone they pass by themselves */
  $('[data-h32n]').forEach(function (s) {
    var figs = $('.h32n__f', s), bs = $('.h32n__b', s), cur = 0, hold = 0, seen = false;
    function set(k) {
      cur = k;
      figs.forEach(function (f, i) { f.classList.toggle('is-on', i === k); });
      bs.forEach(function (b, i) { b.classList.toggle('is-on', i === k); b.setAttribute('aria-pressed', i === k ? 'true' : 'false'); });
    }
    bs.forEach(function (b, i) {
      b.addEventListener('click', function () { hold = Date.now() + 12000; set(i); });
      b.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') { hold = Date.now() + 6000; set(i); } });
      b.addEventListener('focus', function () { hold = Date.now() + 12000; set(i); });
    });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { seen = es[0].isIntersecting; }, { threshold: 0.3 }).observe(s); else seen = true;
    setInterval(function () { if (seen && !d.hidden && Date.now() > hold) set((cur + 1) % figs.length); }, 3200);
  });

  /* ---- Personalisation, first screen: (26 Nov 2026, owner) no longer sampled from the film. The colours and reflections
          that followed every cut of the film made the left side change all the time and the seam read as a seam; the left
          is now a still, dark ground and the film dissolves into it over a long run (parts.css, pz33). The sampler of the
          thirty-second form is kept in the history of this file (git) */

  /* ---- twenty-ninth round: on phones the sections are long and stacked, so each picture arrives on its own when it comes
          into view (a section-wide reveal would have played before most of its pictures were seen) */
  if (matchMedia('(max-width: 799px)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
    var rvs = $('.pl21__c, .g22__i, .gv29 figure, .dm29__film, .co28__m li, .cf28__w li, .g24__i, .v23__two li, .figs17 li');
    var rvio = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('rv29-in'); rvio.unobserve(e.target); } }); }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });
    rvs.forEach(function (el) { if (el.getBoundingClientRect().top > innerHeight) { el.classList.add('rv29'); rvio.observe(el); } });
  }

  /* ---- twenty-ninth round: Discover Tiziano, a journey over the chassis (model22.explore29). Each part is a box on the
          render; the render is scaled and moved so that box fills the free part of the screen (beside the words on wide
          screens, above them on upright ones), never leaving the screen uncovered; a new render arrives framed, by a dissolve */
  $('[data-tz29]').forEach(function (sec) {
    var pics = $('.tz29__p', sec), ambs = $('.tz29__a', sec), steps = $('.tz29__s', sec), navb = $('.tz29__nav button', sec), marks = $('.tz29__marks i', sec);
    var pin = sec.querySelector('.tz29__pin'), words = sec.querySelector('.tz29__t'), cur = -1, shown = -1;
    function upright() { return matchMedia('(max-width: 799px), (orientation: portrait)').matches; }
    function frame(i, still) {
      var st = steps[i], img = pics[+st.dataset.k].querySelector('img');
      var nw = img.offsetWidth, nh = img.offsetHeight; if (!nw || !img.naturalWidth) return;   /* the laid-out size: naturalWidth follows sizes */
      var W = pin.clientWidth, H = pin.clientHeight, up = upright(), pr = pin.getBoundingClientRect(), t = words.getBoundingClientRect();
      var b = (up ? st.dataset.fp : st.dataset.fl).split(' ').map(Number), pad = Math.max(16, W * 0.03), hd = 64;
      var A = up ? { x0: pad, y0: hd + 8, x1: W - pad, y1: Math.max(hd + 120, t.top - pr.top - 12) }
                 : { x0: t.right - pr.left + W * 0.08, y0: hd + 16, x1: W - pad - 44, y1: H - pad };
      var bw = (b[2] - b[0]) * nw, bh = (b[3] - b[1]) * nh;
      var s = Math.min((A.x1 - A.x0) / bw, (A.y1 - A.y0) / bh);   /* the part always whole; where the render no longer covers
                                                                        the screen, its blurred copy behind fills the rest */
      var tx = (A.x0 + A.x1) / 2 - (b[0] + b[2]) / 2 * nw * s, ty = (A.y0 + A.y1) / 2 - (b[1] + b[3]) / 2 * nh * s;
      if (nw * s >= W) tx = Math.min(0, Math.max(W - nw * s, tx));
      if (nh * s >= H) ty = Math.min(0, Math.max(H - nh * s, ty));
      if (still) img.style.transition = 'none';
      img.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + s.toFixed(4) + ')';
      if (still) { void img.offsetWidth; img.style.transition = ''; }
    }
    function frameAll() { steps.forEach(function (x, n) { frame(n, true); }); }   /* each render framed once, whole: no zoom */
    function go(i, still) {
      if (i === cur && !still) return;
      var k = +steps[i].dataset.k;
      cur = i; shown = k;
      pics.concat(ambs).forEach(function (p) { p.classList.toggle('is-on', +p.dataset.k === k); });
      steps.forEach(function (x, n) { x.classList.toggle('is-on', n === i); });
      navb.forEach(function (x, n) { if (n === i) x.setAttribute('aria-current', 'step'); else x.removeAttribute('aria-current'); });
    }
    pics.forEach(function (p) { var im = p.querySelector('img'); im.addEventListener('load', frameAll); });
    var ticking = false;
    function stepNow() {   /* which part: the share of the section already scrolled past, cut into equal parts */
      var r = sec.getBoundingClientRect(), run = r.height - pin.clientHeight;
      var p = Math.min(0.9999, Math.max(0, -r.top / Math.max(1, run)));
      return Math.floor(p * steps.length);
    }
    function onScroll() { if (ticking) return; ticking = true; requestAnimationFrame(function () { ticking = false; go(stepNow()); }); }
    addEventListener('scroll', onScroll, { passive: true });
    navb.forEach(function (x, n) { x.addEventListener('click', function () {
      var run = sec.offsetHeight - pin.clientHeight; scrollTo({ top: sec.getBoundingClientRect().top + scrollY + run * (n + 0.5) / steps.length, behavior: 'smooth' }); }); });
    var rt, lastW = innerWidth; addEventListener('resize', function () {
      if (innerWidth === lastW && matchMedia('(pointer: coarse)').matches) return;   /* the address bar, not a new screen */
      lastW = innerWidth; clearTimeout(rt); rt = setTimeout(frameAll, 120); });
    frameAll(); go(stepNow(), true);
  });

  /* ---- twenty-eighth round: Discover Tiziano. Every part is written out; pointing at one, or waiting, shows its render */
  $('[data-ex28]').forEach(function (ex) {
    var figs = $('.ex28__f', ex), items = $('.ex28__s', ex), cur = 0, t = null, touched = false;
    function go(i) {
      cur = (i + items.length) % items.length;
      figs.forEach(function (f, k) { f.classList.toggle('is-on', k === cur); });
      items.forEach(function (li, k) { li.classList.toggle('is-on', k === cur); li.querySelector('button').setAttribute('aria-pressed', k === cur ? 'true' : 'false'); });
    }
    function run(on) { if (on && !t && !touched) t = setInterval(function () { go(cur + 1); }, 4200); else if (!on && t) { clearInterval(t); t = null; } }
    items.forEach(function (li, k) {
      var b = li.querySelector('button');
      function pick() { touched = true; run(false); go(k); }
      b.addEventListener('click', pick); b.addEventListener('focus', pick); li.addEventListener('mouseenter', pick);
    });
    if (!('IntersectionObserver' in window)) return;
    if (matchMedia('(max-width: 899px)').matches) {
      /* phones: the render holds at the top and follows the part being read just under it */
      var band = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) go(items.indexOf(e.target)); });
      }, { rootMargin: '-56% 0px -40% 0px' });
      items.forEach(function (li) { band.observe(li); });
      return;
    }
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      new IntersectionObserver(function (es) { run(es[0].isIntersecting); }, { threshold: 0.35 }).observe(ex);
  });

  if (mo) {
    addEventListener('load', function () { ScrollTrigger.refresh(); });
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(function () { ScrollTrigger.refresh(); });
  }
})();

/* 2 Dec 2026 (owner: "RECOGNISED" broke inside the word on some screens): a title never breaks a word. When its
   longest word is wider than its column, the title is set just small enough to hold it */
(function () {
  function fit() {
    document.querySelectorAll('main :is(h1,h2,h3)').forEach(function (h) {
      h.style.fontSize = '';
      var w = h.clientWidth; if (!w) return;
      h.style.overflowWrap = 'normal';   /* measured whole, then left to the stylesheet again */
      var r = Range.prototype.getBoundingClientRect ? document.createRange() : null, widest = 0;
      if (!r) return;
      var tw = document.createTreeWalker(h, NodeFilter.SHOW_TEXT), n;
      while ((n = tw.nextNode())) {
        var re = /\S+/g, m;
        while ((m = re.exec(n.data))) { r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); widest = Math.max(widest, r.getBoundingClientRect().width); }
      }
      var cs = getComputedStyle(h), avail = w - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      if (cs.whiteSpace === 'nowrap' && h.scrollWidth > w + 1) { widest = Math.max(widest, h.scrollWidth); avail = w; }   /* layout width, so a title sliding in (transform) is not measured mid-way */
      h.style.overflowWrap = '';
      if (widest > avail + 0.5) h.style.fontSize = (parseFloat(cs.fontSize) * avail / widest * 0.98).toFixed(2) + 'px';
    });
  }
  var t; function later() { clearTimeout(t); t = setTimeout(fit, 120); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit); else window.addEventListener('load', fit);
  window.addEventListener('resize', later);
})();

/* ---- 4 Dec 2026, later (owner: "the home is too plain, astonish me"; on the home only the photographs may move too).
   The home becomes a sequence of scenes, each with its own gesture, never the same fade twice: the opening lights up and
   settles, then its photograph drifts slower than the page while the wordmark and the words leave; the motto opens like
   a cinema screen as it is reached; the pictures of the house rise behind their masks one after another; the cars of the
   range are uncovered sideways, from alternate sides; the film of the hands draws back; the details of One of one float
   at three depths; the named cars arrive in a cascade; the closing car draws back as it is reached. Every movement ends
   with the car whole. Owner, 4 Dec, later: all of it about 40 % quicker. Reduced motion, or no GSAP: none of it, every picture simply there */
(function () {
  var d = document, root = d.documentElement;
  if (!d.body.classList.contains('p-index') || !root.classList.contains('mo') || !window.gsap || !window.ScrollTrigger) return;
  var $ = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
  var done = function () { gsap.set(this.targets(), { clearProps: 'clipPath,transform,opacity' }); };

  var op = d.querySelector('.op44');
  if (op) {
    gsap.to('.op44__p', { yPercent: 16, ease: 'none', scrollTrigger: { trigger: op, start: 'top top', end: 'bottom top', scrub: true } });
    gsap.fromTo('.op44__logo', { yPercent: 0, opacity: 1 }, { yPercent: -90, opacity: 0, ease: 'none', immediateRender: false, scrollTrigger: { trigger: op, start: 'top top', end: '40% top', scrub: true } });
    gsap.fromTo('.op44__t', { y: 0, opacity: 1 }, { y: -80, opacity: 0, ease: 'none', immediateRender: false, scrollTrigger: { trigger: op, start: '8% top', end: '55% top', scrub: true } });
  }

  /* 4 Dec 2026, night (owner: the motto's opening more scenic): the scene arrives as a narrow slit on the road and the
     yellow lines; there the page holds a moment while the slit opens to the whole screen, the picture settling from
     close, and the motto rises as it opens. It ends with the whole photograph, the car whole */
  var mt = d.querySelector('.mt44');
  if (mt) {
    var mtl = gsap.timeline({ scrollTrigger: { trigger: mt, start: 'top top', end: '+=70%', pin: true, scrub: 0.4, anticipatePin: 1 } });
    mtl.fromTo(mt.querySelector('.mt44__z'), { clipPath: 'inset(8% 40% 8% 40%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'power2.inOut', duration: 1 }, 0)
       .fromTo(mt.querySelector('.mt44__m'), { scale: 1.32 }, { scale: 1, ease: 'power2.out', duration: 1 }, 0)
       .fromTo($('.mt44__l>span', mt), { yPercent: 115 }, { yPercent: 0, ease: 'power3.out', duration: 0.4, stagger: 0.12 }, 0.5);
  }

  $('.h32b__f').forEach(function (f, i) {
    var im = f.querySelector('img'), st = { trigger: f, start: 'top 92%', once: true };
    /* 7 Dec 2026, evening (owner: no more photographs opening like a window or a slide, across or down: not elegant).
       Every photograph of the site now arrives the same quiet way: by light, settling from a little closer */
    gsap.fromTo(f, { opacity: 0 }, { opacity: 1, duration: 0.8, ease: 'power1.out', delay: i * 0.1, scrollTrigger: st, onComplete: done });
    if (im) gsap.fromTo(im, { scale: 1.05 }, { scale: 1, duration: 1.2, ease: 'power2.out', delay: i * 0.1, scrollTrigger: st, onComplete: done });
  });

  $('.h44c').forEach(function (s, i) {
    var m = s.querySelector('.h44c__m'); if (!m) return;
    gsap.fromTo(m, { opacity: 0 }, { opacity: 1, duration: 0.9, ease: 'power1.out',
      scrollTrigger: { trigger: s, start: 'top 85%', once: true }, onComplete: done });
  });

  var mb = d.querySelector('.mb .mb__f');
  if (mb) gsap.fromTo(mb, { scale: 1.2 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: '.mb', start: 'top bottom', end: 'center center', scrub: 0.3 } });

  var depth = [[14, -14], [30, -30], [6, -6]];
  $('.h32i__f').forEach(function (f, i) {
    var dp = depth[i % 3];
    gsap.fromTo(f, { yPercent: dp[0] }, { yPercent: dp[1], ease: 'none', scrollTrigger: { trigger: '.h32i', start: 'top bottom', end: 'bottom top', scrub: true } });
  });

  var nf = $('.h38n__f');
  if (nf.length) gsap.fromTo(nf, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.7, ease: 'power2.out', stagger: 0.07,
    scrollTrigger: { trigger: '.h38n__v', start: 'top 82%', once: true }, onComplete: function () { gsap.set(nf, { clearProps: 'clipPath,transform,opacity' }); } });

  var yi = d.querySelector('.h32y__f img');
  if (yi) gsap.fromTo(yi, { scale: 1.16 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: '.h32y__f', start: 'top bottom', end: 'top 15%', scrub: 0.3 } });
  /* 9 Dec 2026 (owner): the models of the home as one stage. The four scenes share the screen; the page going down
     through the stage changes the car (the photograph settles, the emblem is uncovered, the words follow) and, when the
     hand stops, the page comes to rest exactly on a car, in the direction it was going. Leaving is free: past the last
     car going down, above the first going up. Never with reduced motion (the scenes then stand one under the other). */
  (function () {
    var w = d.querySelector('[data-md49]');
    if (!w || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var st = w.querySelector('.md49__st'), sl = $('.h44c', w), n = sl.length, cur = -1;
    if (!st || n < 2) return;
    w.style.setProperty('--n', n);
    w.classList.add('is-live');
    /* 9 Dec 2026, evening (owner: "not only a dissolve: slower, elegant, the words a little at a time; locked only
       going down, free going up"): the next car is uncovered over the one before it, from the foot going down and
       from the top going up, while both photographs travel a little; the emblem, the line and the way in follow.
       The page comes to rest on a car only while it goes down. */
    var offT = null;
    /* 9 Dec 2026, night (owner: "no blinds: the picture must come from nothing, already loaded, not uncovered over the
       one before; surprise me"): every picture of the stage is fetched and decoded as soon as the stage is near, and
       a car only enters once its picture is decoded (never drawn while it arrives). The car on the screen goes out into
       the black; the next one is born from a line of light across the middle of the screen that opens into the picture
       (parts.css, md50). */
    var pics = sl.map(function (s) { return s.querySelector('img'); });
    function ready(i) { var im = pics[i]; return !im || (im.complete && im.naturalWidth > 0); }
    function load() { pics.forEach(function (im) { if (!im) return; im.loading = 'eager'; if (im.decode) im.decode().catch(function () {}); }); }
    if ('IntersectionObserver' in window) {
      var near = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { load(); near.disconnect(); } }, { rootMargin: '150% 0px' });
      near.observe(w);
    } else load();
    var want = -1;
    function show(k) {
      want = k;
      if (k !== cur && !ready(k)) {   /* wait for the picture (at most 900 ms), then enter if it is still the one wanted */
        var im = pics[k], go = function () { if (want === k) show2(k); };
        if (im.decode) im.decode().then(go, go); else im.addEventListener('load', go, { once: true });
        setTimeout(go, 900);
        return;
      }
      show2(k);
    }
    function show2(k) {
      if (k === cur) return;
      var prev = cur; cur = k;
      w.classList.toggle('is-up', prev > k);
      clearTimeout(offT);
      sl.forEach(function (s, i) {
        var on = i === k;
        s.classList.toggle('was-on', i === prev);
        s.classList.toggle('is-on', on); s.inert = !on;
        if (on) { s.classList.remove('in'); void s.offsetWidth; s.classList.add('in'); }
      });
      offT = setTimeout(function () { sl.forEach(function (s, i) { s.classList.remove('was-on'); if (i !== cur) s.classList.remove('in'); }); }, 1500);
    }
    show(0);
    function vh() { return st.offsetHeight || innerHeight; }
    ScrollTrigger.create({
      trigger: w, start: 'top bottom', end: 'bottom top',
      onUpdate: function (self) { var rel = self.scroll() - self.start - vh(); show(Math.max(0, Math.min(n - 1, Math.round(rel / vh())))); },
      snap: {
        snapTo: function (v, self) {
          if (self.direction < 0) return v;                       /* going up the page is free */
          var total = self.end - self.start, h = vh(), rel = v * total - h;
          if (rel < -0.6 * h || rel > (n - 1) * h + 0.04 * h) return v;   /* past the last car the page goes on */
          var k = Math.ceil(rel / h - 0.06);
          if (k < 0 || k > n - 1) return v;
          return (k * h + h) / total;
        },
        duration: { min: 0.35, max: 0.9 }, delay: 0.06, ease: 'power2.inOut'
      }
    });
    window.dispatchEvent(new Event('resize'));
  })();

  /* 9 Dec 2026 (owner: "going down, Recognised first takes me sideways to the other prize, or one could miss that it
     slides"): the chapter is held on the screen while the page goes down and the prizes pass, one for each stretch of
     the way; then the page goes on. Never with reduced motion (the prizes are then moved by hand, as before). */
  (function () {
    var s = d.querySelector('[data-pin49]');
    if (!s || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    /* 9 Dec 2026, evening (owner: "the more I scroll the more it slides, seamless, and as soon as it has finished I can
       go on down"): the row follows the page point for point (no steps, no buttons pressed for the visitor); the
       chapter is released at the very point where the last prize has arrived. While it is held the row does not snap. */
    var v = s.querySelector('[data-strip-v]');
    if (!v) return;
    function max() { return Math.max(0, v.scrollWidth - v.clientWidth); }
    if (max() < 8) return;
    ScrollTrigger.create({
      trigger: s, pin: true, anticipatePin: 1, invalidateOnRefresh: true,
      start: function () {   /* clear of the header when there is room, its foot on the foot of the screen otherwise */
        var hd = (parseFloat(getComputedStyle(root).getPropertyValue('--hd')) || 64) + 12, h = s.offsetHeight;
        return h + hd > innerHeight ? 'bottom bottom' : 'top ' + Math.round(Math.max(hd, (innerHeight - h) / 2)) + 'px';
      },
      end: function () { return '+=' + Math.round(Math.max(innerHeight * 0.55, Math.min(max(), innerHeight * 0.9))); },
      onToggle: function (self) { v.style.scrollSnapType = self.isActive ? 'none' : ''; },
      onUpdate: function (self) { if (v.style.scrollSnapType !== 'none') v.style.scrollSnapType = 'none'; v.scrollLeft = self.progress * max(); },
      /* 9 Dec 2026, night (owner: "going back up it must not take me back to the first prize, it must go to the screen
         above, that's all"): once the last prize has arrived the hold is undone for good; the page is moved by the
         same length at the same instant, so nothing on the screen jumps. Going up, Recognised is an ordinary screen
         that shows the prize it reached, and the row can still be moved by hand. */
      onLeave: function (self) {
        var len = self.end - self.start;
        v.style.scrollSnapType = '';
        self.kill(true);
        window.scrollTo(0, Math.max(0, (window.scrollY || pageYOffset) - len));
        v.scrollLeft = max();
        requestAnimationFrame(function () { v.scrollLeft = max(); ScrollTrigger.refresh(); });
      },
      onLeaveBack: function () { v.scrollLeft = 0; v.style.scrollSnapType = ''; }
    });
  })();
})();

(function () {
  var d = document, root = d.documentElement;
  if (!d.body.classList.contains('p-gt-super') || !root.classList.contains('mo') || !window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);
  var $ = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
  var done = function () { gsap.set(this.targets(), { clearProps: 'clipPath,transform,opacity' }); };
  /* 7 Dec 2026 (owner: the GT Super more engaging as the page goes down; movement of photographs now allowed on this
     page too). Two gestures, each for one kind of picture, never the same on every block: the pair that opens the
     design is drawn open from its two outer edges; the four details under it rise one after the other. Once each */
    $('.rs32 .g22__i').forEach(function (f, i) {
      gsap.fromTo(f, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.8, ease: 'power2.out', delay: i * 0.12,
        scrollTrigger: { trigger: f, start: 'top 85%', once: true }, onComplete: done });
    });
    $('.g25 .g22__i').forEach(function (f, i) {
      gsap.fromTo(f, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.7, ease: 'power2.out', delay: i * 0.09,
        scrollTrigger: { trigger: f.parentElement, start: 'top 88%', once: true }, onComplete: done });
    });
})();

/* 9 Dec 2026, evening (owner: "a guided scroll now and then, to give life"): the steps of the work on the Atelier page
   are one row; on wide screens the chapter is held and the page, going down, carries the row sideways point for point,
   then goes on. On upright screens, with reduced motion or without GSAP the row is moved by hand. */
(function () {
  var d = document, s = d.querySelector('[data-jr49]');
  if (!s || !window.gsap || !window.ScrollTrigger || !d.documentElement.classList.contains('mo')) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var pin = s.querySelector('.jr49__pin'), v = s.querySelector('[data-jr49-v]'), row = s.querySelector('.jr49__r'), bar = s.querySelector('.jr49__bar i');
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.matchMedia({
    '(orientation: landscape) and (min-width: 800px)': function () {
      s.classList.add('is-live');
      function max() { return Math.max(0, row.scrollWidth - v.clientWidth); }
      var st = ScrollTrigger.create({
        trigger: pin, pin: true, anticipatePin: 1, invalidateOnRefresh: true,
        start: 'top top', end: function () { return '+=' + Math.round(max()); },
        onUpdate: function (self) {
          row.style.transform = 'translate3d(' + (-self.progress * max()).toFixed(1) + 'px,0,0)';
          if (bar) bar.style.transform = 'scaleX(' + self.progress.toFixed(4) + ')';
        }
      });
      return function () { st.kill(); s.classList.remove('is-live'); row.style.transform = ''; };
    }
  });
})();

/* 9 Dec 2026, night (owner: "the arrivals of Models must be scenic, the picture already loaded, surprise me"): on the
   Models page each car opens like a window that widens to the edges of the screen while the page goes down into it
   (tied to the gesture, so it never plays on its own and never twice the same way); its picture is shown only once
   decoded. The words follow when the scene is more than half on the screen (in2). Not with reduced motion. */
(function () {
  var d = document, ss = [].slice.call(d.querySelectorAll('.lu44'));
  if (!ss.length || !window.gsap || !window.ScrollTrigger || !d.documentElement.classList.contains('mo')) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  gsap.registerPlugin(ScrollTrigger);
  ss.forEach(function (s) {
    var im = s.querySelector('.lu29__h img');
    function ld() { s.classList.add('is-dec'); }
    if (!im || (im.complete && im.naturalWidth)) ld();
    else if (im.decode) im.decode().then(ld, ld); else im.addEventListener('load', ld, { once: true });
    if ('IntersectionObserver' in window && im) new IntersectionObserver(function (es, o) { if (es[0].isIntersecting) { im.loading = 'eager'; o.disconnect(); } }, { rootMargin: '120% 0px' }).observe(s);
    s.classList.add('rv');
    // 14 Dec 2026 (owner: "the animation should play by itself when I reach the car, not advance only while I
    // scroll"): the window opens once, in its own time, when the scene has come a quarter into the screen; it is set
    // again only when the scene has gone back under the screen
    ScrollTrigger.create({ trigger: s, start: 'top 74%', onEnter: function () { s.classList.add('rv-on'); } });
    ScrollTrigger.create({ trigger: s, start: 'top bottom', onLeaveBack: function () { s.classList.remove('rv-on'); } });
  });
})();

/* 9 Dec 2026, night · the house on the home (home32.house50): the GT Super in the hills opens from a window to the
   whole screen. On wide screens the picture is held while the page goes down 70 % of a screen; on upright screens it
   opens as it rises, unheld. The cabin at the end settles from closer as it comes up. Not with reduced motion. */
(function () {
  var d = document, b = d.querySelector('[data-h50]');
  if (!b || !window.gsap || !window.ScrollTrigger || !d.documentElement.classList.contains('mo')) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  gsap.registerPlugin(ScrollTrigger);
  var w = b.querySelector('.h50__bw'), pic = w.querySelector('.bg'), cab = d.querySelector('.h50__dm .bg');
  ScrollTrigger.matchMedia({
    '(orientation: landscape) and (min-width: 800px)': function () {
      var tl = gsap.timeline({ scrollTrigger: { trigger: b, start: 'top top', end: '+=70%', pin: true, scrub: 0.5, anticipatePin: 1, invalidateOnRefresh: true } });
      tl.fromTo(w, { clipPath: 'inset(24% 31% 24% 31%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'power2.inOut' }, 0)
        .fromTo(pic, { scale: 1.32 }, { scale: 1, ease: 'power2.out' }, 0);
      var t2 = cab && gsap.fromTo(cab, { scale: 1.16 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: cab.parentNode, start: 'top bottom', end: 'top top', scrub: 0.4 } });
      return function () { tl.scrollTrigger && tl.scrollTrigger.kill(); tl.kill(); t2 && t2.scrollTrigger && t2.scrollTrigger.kill(); t2 && t2.kill(); gsap.set([w, pic, cab], { clearProps: 'all' }); };
    },
    '(orientation: portrait), (max-width: 799px)': function () {
      var t = gsap.timeline({ scrollTrigger: { trigger: b, start: 'top bottom', end: 'center 55%', scrub: 0.4 } });
      t.fromTo(w, { clipPath: 'inset(14% 18% 14% 18%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'power2.out' }, 0)
       .fromTo(pic, { scale: 1.25 }, { scale: 1, ease: 'power2.out' }, 0);
      return function () { t.scrollTrigger && t.scrollTrigger.kill(); t.kill(); gsap.set([w, pic], { clearProps: 'all' }); };
    }
  });
})();


/* 15 Dec 2026, third round · the motto of the home is written when it is really on the screen (55 % of it in view),
   not when its top edge shows; and the copy of the names in the running row answers like the first */
(function () {
  var d = document, m = d.querySelector('.mt45');
  if (m && 'IntersectionObserver' in window) {
    d.documentElement.classList.add('js-mt');
    new IntersectionObserver(function (es, o) { if (es[0].intersectionRatio >= 0.55) { m.classList.add('mt-go'); o.disconnect(); } }, { threshold: [0.55] }).observe(m);
  }
  var q = d.querySelector('.h38n__mq');
  if (q) {
    var t;
    q.addEventListener('touchstart', function () { q.classList.add('is-held'); clearTimeout(t); }, { passive: true });
    q.addEventListener('touchend', function () { clearTimeout(t); t = setTimeout(function () { q.classList.remove('is-held'); }, 2600); }, { passive: true });
    q.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-sync-dup]'); if (!b) return;
      var all = [].slice.call(q.querySelectorAll('[data-sync-dup]')), first = q.querySelectorAll('[data-sync-to]')[all.indexOf(b)];
      if (first) first.click();
    });
  }
})();


/* 15 Dec 2026, fourth round · one rule for every reveal of the site (owner: "I scroll fast and find the words below
   already there and those above still to start"). The reveals had their own thresholds (18 %, 22 %, 55 % of a
   section in view...), so a tall block above could still be waiting while a short one below had arrived. Now, at every
   scroll, each block still waiting is revealed as soon as its top passes 86 % of the screen height; a block already
   above the top of the screen (a fast scroll) takes its final state at once, without its transition. The scenes of
   the models (.lu44) arrive by the same rule. */
(function () {
  var d = document, root = d.documentElement;
  var jobs = [
    ['.tv, .op', 'in'], ['[data-in]', 'in'], ['[data-rv]', 'on'], ['.lu44', 'in2'], ['.lu44.rv', 'rv-on'],
    ['.mt45', 'mt-go'], ['.jr49__i, .ck49__f', 'on'], ['.rv29', 'rv29-in'], ['.ink', 'ink-on']
  ];
  var wait = [];
  function collect() {
    wait = [];
    jobs.forEach(function (j) {
      [].forEach.call(d.querySelectorAll(j[0]), function (el) { if (!el.classList.contains(j[1])) wait.push([el, j[1]]); });
    });
  }
  var busy = false;
  function sweep() {
    busy = false;
    if (!wait.length) return;
    var lim = innerHeight * 0.86, left = [], now = [];
    for (var i = 0; i < wait.length; i++) {
      var el = wait[i][0], c = wait[i][1];
      if (el.classList.contains(c)) continue;
      var r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) { left.push(wait[i]); continue; }
      if (r.top < lim) {
        if (r.top < 0 && root.classList.contains('mo')) { el.classList.add('rv-now'); now.push(el); }
        el.classList.add(c);
      } else left.push(wait[i]);
    }
    wait = left;
    if (now.length) setTimeout(function () { now.forEach(function (el) { el.classList.remove('rv-now'); }); }, 120);
  }
  function ask() { if (!busy) { busy = true; requestAnimationFrame(sweep); } }
  function start() { collect(); ask(); addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
  /* the scenes of the models are set again when they go back under the screen (site.js, lu44 ScrollTrigger): they
     return to the waiting list then */
  setInterval(function () {
    [].forEach.call(d.querySelectorAll('.lu44.rv:not(.rv-on)'), function (el) {
      for (var i = 0; i < wait.length; i++) if (wait[i][0] === el && wait[i][1] === 'rv-on') return;
      wait.push([el, 'rv-on']);
    });
  }, 800);
})();
