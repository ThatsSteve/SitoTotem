/* Totem Automobili: behaviour of the site.
   GSAP 3.13 with ScrollTrigger. The page always scrolls natively. With reduced motion, or without GSAP, the class "mo"
   is absent from <html> and every section is plain layout.
   Elements are found through data attributes (data-safe, data-strip, data-zm...), described where they are used. */
(function () {
  'use strict';
  var d = document, root = d.documentElement;
  var $ = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
  var mo = root.classList.contains('mo') && !!window.gsap && !!window.ScrollTrigger;
  if (!mo) root.classList.remove('mo');
  var conn = navigator.connection || {};
  /* films: the light cut only with data saver on or a 2G line; a slow 4G still gets 1080p, a fast line on a large screen the best cut */
  var saver = !!conn.saveData, slow = /(^|-)2g$/.test(conn.effectiveType || ''), dl = conn.downlink || 10;
  var portrait = matchMedia('(orientation: portrait)');
  if (mo) {
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true });
  }
  function scrollToY(y) { window.scrollTo({ top: y, behavior: mo ? 'smooth' : 'auto' }); }

  /* 18 Dec 2026 (owner: "the loading between pages is not professional"). One gesture for the whole site: leaving, the
     page closes in black; arriving, it stays under the black veil until the pictures of its first screen are decoded
     (2.5 s at most; a page prepared ahead by the browser is ready at once), then opens in one fade. The choreography
     of the opening waits for it (window.pvReady). */
  window.pvReady = new Promise(function (done) {
    if (!root.classList.contains('pv-on')) return done();
    function firstPics() {
      return $('img').filter(function (i) { var r = i.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight; })
        .map(function (i) {
          return new Promise(function (ok) {
            function dec() { (i.decode ? i.decode() : Promise.resolve()).then(ok, ok); }
            if (i.complete) dec(); else { i.addEventListener('load', dec, { once: true }); i.addEventListener('error', ok, { once: true }); }
          });
        });
    }
    function lift() { root.classList.remove('pv-on', 'pv-long'); if (performance.mark) performance.mark('pv-lift'); done(); }
    function go() {
      var t = setTimeout(function () { root.classList.add('pv-long'); }, 700);
      Promise.race([Promise.all(firstPics()), new Promise(function (ok) { setTimeout(ok, 2500); })])
        .then(function () { clearTimeout(t); requestAnimationFrame(lift); });
    }
    if (d.prerendering) { firstPics(); d.addEventListener('prerenderingchange', function () { requestAnimationFrame(lift); }, { once: true }); }
    else go();
  });
  d.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download')) return;
    var u = new URL(a.href, location.href);
    if (u.origin !== location.origin || (u.pathname === location.pathname && u.hash) || !/(\/|\.html)$/.test(u.pathname)) return;
    e.preventDefault();
    root.classList.add('pv-leave');
    setTimeout(function () { location.href = u.href; }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260);
  });
  addEventListener('pageshow', function (e) { if (e.persisted) root.classList.remove('pv-leave', 'pv-on', 'pv-long'); });

  /* 18 Dec 2026, evening (owner, phone video: "it is ugly if the visitor has to wait for things to load"). The first screen
     is composed at once, under the veil: title, words, buttons and figures are in place when the page opens, and the
     opening of the veil is its only movement. The home keeps its curtain, shortened (parts.css, same date). */
  /* ends at once the movements (CSS animations and transitions) that would bring a block in; endless ones and those tied to the scroll keep going */
  window.tmFinish = function (el) {
    if (!el.getAnimations) return;
    el.getAnimations({ subtree: true }).forEach(function (a) {
      var t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null;
      if (!t || t.iterations === Infinity || a.timeline !== d.timeline) return;
      try { a.finish(); } catch (e) {}
    });
  };
  var first0 = d.querySelector('main > *');
  if (NOWAIT && mo && first0 && !first0.matches('.op45')) {
    first0.classList.add('rv-now');
    [first0].concat($('.tv, .op, .lay, [data-in]', first0)).forEach(function (e) { e.classList.add('in'); });
    $('[data-rv]', first0).forEach(function (e) { e.classList.add('on'); });
    if (first0.matches('[data-op39]')) first0.classList.add('is-go');
    window.tmFinish(first0);
    window.pvReady.then(function () { window.tmFinish(first0); setTimeout(function () { first0.classList.remove('rv-now'); window.tmFinish(first0); }, 120); });
  }

  /* Figures count up to their value when they arrive.
     18 Dec 2026, evening (owner: "it is ugly if the visitor has to wait for things to load"): a figure that starts at zero
     reads as a page still loading, so every figure is simply there with its value.
     Later the same evening (owner: "keep the animations, free them from the bugs"): the movements are back, started as
     soon as a block comes on the screen and shorter, never waiting for half a screen. NOWAIT true would turn them all off. */
  var NOWAIT = false;
  window.tmNoWait = NOWAIT;   /* read by the blocks further down */
  function count(el) {
    if (NOWAIT) return;
    var node = el.firstChild;
    if (!mo || !node || node.nodeType !== 3 || el.dataset.c) return;
    var txt = node.nodeValue.trim();
    if (!/^[\d.,]+$/.test(txt)) return;
    el.dataset.c = 1;
    /* keeps the width of the final value while counting, so nothing around it moves */
    el.style.minWidth = Math.ceil(el.getBoundingClientRect().width) + 'px'; el.style.display = 'inline-block';
    var dec = (txt.split('.')[1] || '').length, comma = /,/.test(txt), end = parseFloat(txt.replace(/,/g, '')), o = { v: 0 };
    function put() { var s = o.v.toFixed(dec); node.nodeValue = comma ? s.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : s; }
    /* starts from zero before it becomes visible, otherwise the final value flashes first */
    put();
    gsap.to(o, { v: end, duration: 1, delay: 0, ease: 'power3.out', onUpdate: put, onComplete: function () { node.nodeValue = txt; } });
  }
  window.tmCount = count;   /* used by the arrivals further down */
  function arrive(el) {
    if (el.classList.contains('in')) return;
    el.classList.add('in');
    $('.fig__v, .lu29__f b', el).forEach(count);
  }

  /* Figures inside a block of words wait for the block itself to be in view */
  if ('IntersectionObserver' in window) {
    var cu = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { $('.fig__v', e.target).forEach(count); cu.unobserve(e.target); } });
    }, { threshold: 0.15 });
    $('.cu31').forEach(function (el) { cu.observe(el); });
  }

  /* Menu, full screen */
  var mb = d.querySelector('.hd__menu'), mn = d.getElementById('menu'), main = d.querySelector('main'), ft = d.querySelector('.ft'), menuOpen = false;
  $('.mn__in a', mn).forEach(function (a, i) { a.style.setProperty('--i', i); });
  /* while closing, the entries stay still and the page keeps its scrollbar hidden until the fade ends: nothing shifts behind it */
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

  /* Films: the cut depends on frame, screen and connection; they play only while on screen */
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
    var tier = (saver || slow || px < 760) && /lite/.test(tiers) ? 'lite' : (px > 1100 && dl >= 3 && /hq/.test(tiers) ? 'hq' : 'std');   /* small frames take the light cut */
    if (up) v.poster = base + '.webp';
    return base + (tier === 'std' ? '' : '-' + tier) + (av1 && a.split(' ').indexOf(tier) > -1 ? '.av1.mp4' : '.mp4');
  }
  function play(v) {
    if (v.dataset.user === 'off' || v.dataset.done) return;
    if (!v.src) v.src = source(v);
    var p = v.play(); if (p && p.catch) p.catch(function () {});
  }
  var films = $('video[data-v]');
  /* data-start: where the film begins, so the same film can show another scene further down */
  films.forEach(function (v) { if (v.dataset.start) v.addEventListener('loadedmetadata', function () { v.currentTime = +v.dataset.start; }, { once: true }); });
  /* data-end: the second at which a looping film starts again */
  films.forEach(function (v) {
    if (!v.dataset.end) return;
    var end = +v.dataset.end;
    /* the last second fades to black and slows down, so the loop has no visible cut (CSS: video[data-end]) */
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
    /* the file is opened when the film is most of a screen away; only its beginning is fetched */
    if (!saver && !slow) {
      var fo = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting) return;
          var v = e.target; fo.unobserve(v);
          if (!v.src && v.dataset.user !== 'off') { v.preload = 'metadata'; v.src = source(v); }
        });
      }, { rootMargin: '80% 0px' });
      films.forEach(function (v) { fo.observe(v); });
    }
  }

  /* Scenes: a section receives .in once, when it is reached */
  var arriving = $('.tv, .op').concat($('.stk').map(function (s) { return s.querySelector('.lay'); }));
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { arrive(e.target); io.unobserve(e.target); } });
    }, { threshold: 0.04 });
    arriving.forEach(function (p) { io.observe(p); });
  } else arriving.forEach(arrive);

  /* Models: the words stand at the foot of a full-screen scene, so they wait for half of it to be in view */
  if ('IntersectionObserver' in window) {
    var io49 = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in2'); io49.unobserve(e.target); } });
    }, { threshold: 0.12 });
    $('.lu44').forEach(function (el) { io49.observe(el); });
    /* the steps of the work arrive one by one */
    var io49b = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('on'); io49b.unobserve(e.target); } });
    }, { threshold: 0.08 });
    $('.jr49__i, .ck49__f').forEach(function (el) { io49b.observe(el); });
  } else $('.lu44').forEach(function (el) { el.classList.add('in2'); });

  /* the engine starts slightly before its section is reached */
  if ('IntersectionObserver' in window) {
    var early = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); early.unobserve(e.target); } });
    }, { threshold: 0, rootMargin: '0px 0px 15% 0px' });
    /* the motto starts with its photograph */
    $('.gl32, .gl32__b, .gl40, .mt45').forEach(function (el) { early.observe(el); });
  }

  var rvs = $('[data-rv]');
  if ('IntersectionObserver' in window) {
    var ro = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('on'); ro.unobserve(e.target); } });
    }, { threshold: 0.04 });
    rvs.forEach(function (el) { ro.observe(el); });
  } else rvs.forEach(function (el) { el.classList.add('on'); });

  /* Pictures that fill their frame without cutting the car.
     data-safe holds the box of the car inside the picture (left, top, right, bottom, 0 to 1), data-safem the one of the
     upright picture. The picture is moved so that the box stays in the frame, or is centred when the frame is narrower. */
  /* where a band of words stands without the movement tied to the scroll (17 Dec 2026: measured while moved, the
     opening of the home grew by 220 px when the bar of the browser came and went, and the page jumped) */
  /* 19 Dec 2026: an entrance animation moves the words too (Commissions: the half title arrives 22 px lower while the
     picture is fitted), and an inline style cannot stop an animation; so the movement in force is read and taken off */
  function still0(el) { var r = el.getBoundingClientRect(), ty = 0;
    try { var m = getComputedStyle(el).transform; if (m && m !== 'none') ty = new DOMMatrixReadOnly(m).m42; } catch (e) {}
    return { top: r.top - ty, bottom: r.bottom - ty, left: r.left, right: r.right, width: r.width, height: r.height }; }
  function fit(bg, lifting, grow) {
    lifting = lifting === true; grow = grow || 0;
    var img = bg.querySelector('img'), box = bg; if (!img) return;   /* the <picture> is the frame */
    /* data-over: the words lie on the picture; the height is measured again at every size */
    var ov = bg.closest('[data-over]'); if (ov && !grow) ov.style.minHeight = '';
    if (!lifting && bg.dataset.lift) { delete bg.dataset.lift; bg.style.top = ''; bg.style.bottom = ''; }
    var up = portrait.matches && bg.dataset.safem;
    if (portrait.matches && !up && bg.hasAttribute('data-up')) return;      /* upright picture without a box */
    var sf = (up ? bg.dataset.safem : bg.dataset.safe).split(' ').map(Number), a = +(up ? bg.dataset.arm : bg.dataset.ar);
    var W = box.clientWidth, H = box.clientHeight; if (!W || !H) return;
    img.style.objectPosition = '';
    ['position', 'left', 'top', 'width', 'height', 'maxWidth', 'objectFit'].forEach(function (k) { img.style[k] = ''; });
    /* a drifting picture (.mv) is 10 % taller than its frame: only the part that is always visible counts */
    var mv = bg.classList.contains('mv'), Hb = mv ? img.offsetHeight || H * 1.1 : H, vlo = mv ? Hb * 0.091 : 0, vhi = mv ? Hb * 0.909 : H;
    var dw = Math.max(W, Hb * a), dh = dw / a;
    var pos = getComputedStyle(img).objectPosition.split(' '), px = parseFloat(pos[0]), py = parseFloat(pos[1]);
    if (isNaN(px)) px = 50; if (isNaN(py)) py = 50;
    function place(full, shown, lo, hi, p, wlo, whi) {   /* offset along one axis; [wlo, whi] is the part always visible */
      if (full <= shown + 1) return 0;
      var o = (shown - full) * p / 100, win = whi - wlo;
      if ((hi - lo) * full > win) o = (wlo + whi) / 2 - (lo + hi) / 2 * full;   /* larger than the frame: centred */
      else o = Math.max(wlo - lo * full, Math.min(whi - hi * full, o));       /* otherwise kept whole, as close as possible to its focal point */
      return Math.max(shown - full, Math.min(0, o));
    }
    /* if the drift would cut the car, the picture stays still */
    function still() { bg.classList.remove('mv'); bg.classList.add('mv-off'); return fit(bg); }
    if (mv && ((sf[2] - sf[0]) * dw > W - 2 || (sf[3] - sf[1]) * dh > vhi - vlo - 2)) return still();
    /* data-band: the area of the words (data-band-t) is kept clear of the car, at the foot unless data-band="top" */
    /* 19 Dec 2026: the first band of words that is drawn (Commissions: on upright screens the half title at the foot,
       on wide screens the paragraph; the other one is not displayed) */
    var shown = function (s) { return op && [].filter.call(op.querySelectorAll(s), function (e) { return e.getClientRects().length; })[0]; };
    var lo0 = vlo, hi0 = vhi, op = bg.closest('[data-band]'), tb = shown('[data-band-t]');
    /* measured where it is drawn, because the band may be lifted from the foot */
    /* data-bandm: position of the words on upright screens */
    var btop = op && ((portrait.matches && op.dataset.bandm) || op.dataset.band) === 'top';
    /* data-band-gap: room between the words and the car, 12 px unless the words are very large (19 Dec 2026) */
    var gap = op && +op.dataset.bandGap || 12;
    if (tb) {
      var fr = bg.getBoundingClientRect(), tr = still0(tb);
      if (btop) lo0 = Math.max(vlo, Math.min(H, tr.bottom - fr.top + gap));
      else hi0 = Math.min(vhi, Math.max(0, tr.top - fr.top - gap));
    }
    /* data-band-top: a second band at the top (the wordmark of the home) */
    var tt = shown('[data-band-top]');
    if (tt) { var fr2 = bg.getBoundingClientRect(), r2 = still0(tt); lo0 = Math.max(lo0, Math.min(H, r2.bottom - fr2.top + gap)); }
    /* data-zoomm: share of the width the car should take on upright screens, as long as it stays whole */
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
    /* data-mid: on upright screens the cars stand half way between the wordmark and the title */
    if (up && op && op.hasAttribute('data-mid')) oy = Math.max(H - dh, Math.min(0, (lo0 + hi0) / 2 - (sf[1] + sf[3]) / 2 * dh));
    if (mv && (oy + sf[1] * dh < vlo - 1 || oy + sf[3] * dh > vhi + 1)) return still();
    /* when the picture cannot move far enough, it ends above the band with a soft edge */
    if (tb && !lifting && !op.hasAttribute('data-over') && getComputedStyle(bg).position === 'absolute') {
      var top = btop, clash = top ? oy + sf[1] * dh < lo0 - 2 : oy + sf[3] * dh > hi0 + 2;
      /* only if the car is then whole */
      var H2 = top ? H - lo0 : hi0, dh2 = Math.max(W, H2 * a) / a;
      if (clash && (sf[3] - sf[1]) * dh2 <= H2 - 36) {   /* room for the soft edge */
        bg.dataset.lift = top ? 't' : 'b';
        if (top) bg.style.top = Math.round(lo0) + 'px'; else bg.style.bottom = Math.round(H - hi0) + 'px';
        return fit(bg, true);
      }
    }
    /* data-over: the frame grows taller until the car is clear of the words */
    if (tb && ov && grow < 4 && !(portrait.matches && ov.hasAttribute('data-nogrowm'))) {   /* data-nogrowm: upright, the frame stays one screen */
      var lack = btop ? lo0 - (oy + sf[1] * dh) : (oy + sf[3] * dh) - hi0;
      if (tt) lack = Math.max(lo0 - (oy + sf[1] * dh), (oy + sf[3] * dh) - hi0);
      if (lack > 2) {
        var gH = Math.ceil(H + lack / Math.max(0.2, tt ? 1 - (sf[3] - sf[1]) : btop ? sf[1] : 1 - sf[3]) + 6);
        /* but never so tall that the car would be cut at the sides */
        if (gH < innerHeight * 1.9 && (sf[2] - sf[0]) * Math.max(W, gH * a) <= W - 4) { ov.style.minHeight = gH + 'px'; return fit(bg, false, grow + 1); }
      }
    }
    img.style.objectPosition = (dw > W + 1 ? (ox / (W - dw) * 100).toFixed(2) : 50) + '% ' + (dh > Hb + 1 ? (oy / (Hb - dh) * 100).toFixed(2) : 50) + '%';
  }
  var safes = $('.bg[data-safe]'), fitT;

  /* Header: transparent over an opening picture, black once the page moves */
  var hd = d.querySelector('.hd'), firstSec = d.querySelector('main > section');
  var opensOnPicture = !!(firstSec && (firstSec.classList.contains('stk') || firstSec.classList.contains('op') || firstSec.classList.contains('mch61') || firstSec.hasAttribute('data-band')));
  var lastY = scrollY, hdHidden = false, phoneHd = matchMedia('(max-width: 799px)'), opH = d.querySelector('.op44');
  var hdHide = window.hdHide = function (h) { if (h === hdHidden) return; hdHidden = h; hd.classList.toggle('is-hidden', h); root.classList.toggle('hd-off', h); };
  /* home: hidden while scrolling down, back when scrolling up */
  var homeTop = !!d.querySelector('.op44'), hdUp = false;
  function hdState() {
    var y = scrollY, down = y > lastY + 6, up = y < lastY - 6;
    hd.classList.toggle('is-solid', !opensOnPicture || y > 40);
    /* 17 Dec 2026: the small wordmark comes in as soon as the large one has left (was: after 60 % of a screen, which
       left the top of the screen without the name while it faded) */
    var gone = homeTop && opH ? opH.offsetHeight * 0.14 : 0;
    root.classList.toggle('hd-home0', homeTop && y < gone);
    if (homeTop && up) hdUp = true;
    if (homeTop && down) hdUp = false;
    /* the header stays for someone moving through it with the keyboard; a tap on the menu button leaves the focus
       there too, and that must not hold the header on a phone, so only a focus the browser shows counts */
    var ae = d.activeElement, kb = false; if (ae && ae !== d.body && hd.contains(ae)) { try { kb = ae.matches(':focus-visible'); } catch (e) { kb = true; } }
    if (menuOpen || root.classList.contains('ix-open') || kb) hdHide(false);
    /* on the first screen of the home only the menu button shows: the large wordmark is in the picture */
    /* 19 Dec 2026 (owner): on phones too the header goes away while scrolling down, to leave the whole screen to the
       page, and comes back when scrolling up (on 17 Dec it had been asked to stay) */
    else if (homeTop && y < innerHeight * 0.6) hdHide(false);
    else if (homeTop) hdHide(!hdUp);
    else if (y < 140) hdHide(false);
    else if (down) hdHide(true);
    else if (up) hdHide(false);
    if (down || up) lastY = y;
  }
  addEventListener('scroll', hdState, { passive: true }); hdState();
  hd.addEventListener('focusin', function () { hdHide(false); });
  /* data-fill: on upright phones each line of the title is set as wide as its column, like the lines of a poster */
  var fills = $('[data-fill]'), upright = matchMedia('(max-width: 799px) and (orientation: portrait)');
  function fill(k0) {
    fills.forEach(function (h) {
      var ls = $('.ln', h); ls.forEach(function (l) { l.style.fontSize = ''; });
      if (!upright.matches) return;
      var W = h.clientWidth, r = d.createRange(); if (!W) return;
      var fs = ls.map(function (l) {
        r.selectNodeContents(l.firstElementChild); var w = r.getBoundingClientRect().width;
        return w ? parseFloat(getComputedStyle(l).fontSize) * W / w * 0.985 : 0;
      });
      /* on short screens the lines stay within 22 % of the height, so that the cars and the button keep their room */
      var tall = fs.reduce(function (a, b) { return a + b; }, 0), k = Math.min(1, svh() * 0.19 / (tall || 1)) * (k0 || 1);
      ls.forEach(function (l, i) { if (fs[i]) l.style.fontSize = (fs[i] * k).toFixed(2) + 'px'; });
    });
  }
  /* the height of the screen with the bar of the browser shown (100svh), the one the opening must fit */
  var probe = d.createElement('i');
  probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100svh;visibility:hidden;pointer-events:none';
  d.body.appendChild(probe);
  function svh() { return probe.offsetHeight || innerHeight; }
  /* 17 Dec 2026, evening (owner: on his phone the button of the opening fell below the screen): whatever the cause
     (the type arriving late, a taller car band), if the opening is taller than the screen the title is set smaller
     and everything is measured again, until title, cars and button are all on the first screen */
  function fitAll() {
    var k = 1;
    for (var i = 0; i < 7; i++) {
      fill(k);
      safes.forEach(function (b) { fit(b); });
      var o = fills.length && upright.matches && fills[0].closest('[data-over]');
      if (!o || o.offsetHeight <= svh() + 1) break;
      k *= 0.9;
    }
  }
  fitAll();
  addEventListener('load', fitAll);   /* frames sized by their own picture settle after loading */
  if (fills.length && d.fonts) {
    if (d.fonts.ready) d.fonts.ready.then(fitAll);
    if (d.fonts.addEventListener) d.fonts.addEventListener('loadingdone', function () { setTimeout(fitAll, 30); });
    addEventListener('load', function () { setTimeout(fitAll, 1200); });
  }

  /* on phones the bar of the browser comes and goes while scrolling: the frames are in svh and do not change, so a
     change of height alone is not measured again (it moved the page under the finger) */
  var lastW = innerWidth, touch = matchMedia('(pointer: coarse)');
  addEventListener('resize', function () {
    if (touch.matches && innerWidth === lastW) return;
    lastW = innerWidth; clearTimeout(fitT); fitT = setTimeout(fitAll, 120);
  });
  portrait.addEventListener && portrait.addEventListener('change', function () { setTimeout(fitAll, 60); });

  /* Stacks: full-screen layers, one for each screen of scroll; each fades in over the one before */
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
    /* keyboard focus inside a layer brings that layer on screen */
    stk.addEventListener('focusin', function (e) {
      var l = e.target.closest('.lay'), i = lays.indexOf(l);
      if (i > -1 && i !== cur) window.scrollTo(0, stk.getBoundingClientRect().top + scrollY + l._f * (stk.offsetHeight - innerHeight) + 2);
    });
  });

  var wideStage = matchMedia('(min-width: 900px) and (orientation: landscape)');

  /* Chapters of the page: in the right margin on wide screens, a sheet from the foot on phones */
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
  /* chapter mark: when the chapter changes, the letters of its name roll over */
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
  /* a plain label on wide screens, a button on phones */
  var deskMq = matchMedia('(min-width: 1000px)');
  function labelMode() {
    if (!chb) return;
    if (deskMq.matches) { chb.tabIndex = -1; chb.setAttribute('aria-hidden', 'true'); chapterSheet(false); }
    else { chb.removeAttribute('tabindex'); chb.removeAttribute('aria-hidden'); }
  }
  /* phones: the name of the chapter on screen */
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

  /* Fallback for browsers without cross-document view transitions: the page fades before leaving */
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

  /* Gallery: arrows, count, mouse drag and keys; touch scrolls natively */
  $('[data-gal]').forEach(function (g) {
    var t = g.querySelector('.au7__tr'), items = $('.au7__gi', t), prev = g.querySelector('.ar--p'), next = g.querySelector('.ar--n'), nb = g.querySelector('.au7__n b');
    if (!t || !items.length) return;
    function x0(i) { return items[i].offsetLeft - items[0].offsetLeft; }
    function idx() {
      if (t.scrollLeft > t.scrollWidth - t.clientWidth - 4) return items.length - 1;
      var k = 0; items.forEach(function (it, i) { if (x0(i) <= t.scrollLeft + 6) k = i; }); return k;
    }
    function sync() {
      g.classList.toggle('is-static', t.scrollWidth <= t.clientWidth + 4);   /* everything already in view: no controls */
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

  /* Strips: arrows, drag and keys */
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

  /* Switches: a name changes the stage */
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

  /* Galvanic tray: choosing a metal turns the pieces over one after another */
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
  /* Galvanic pieces: a touch moves a piece to the next metal */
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
  /* Technical details: all groups open on wide screens, one at a time on phones */
  (function () {
    var wide = matchMedia('(min-width: 900px)'), ds = $('.specs details');
    function set() { ds.forEach(function (d, i) { d.open = wide.matches || i === 0; }); }
    if (ds.length) { set(); if (wide.addEventListener) wide.addEventListener('change', set); }
  })();

  /* Commissions: filter and gallery. On wide screens the cars read in rows, left then right, in alphabetical order; each
     card takes as many one-pixel rows as it is tall, so no gap opens under the shorter ones */
  var regs = $('.cm47 .reg, .reg.cm47');
  function rows() {
    regs.forEach(function (r) {
      var two = matchMedia('(min-width: 800px)').matches, n = 0;
      r.classList.toggle('reg--rows', two);
      $('li.cm47__c', r).forEach(function (li) { li.style.gridColumn = li.style.gridRowEnd = ''; });
      if (!two) return;
      var h = $('li.cm47__c', r).map(function (li) { return li.hidden ? 0 : Math.ceil(li.getBoundingClientRect().height + parseFloat(getComputedStyle(li).marginBottom)); });
      $('li.cm47__c', r).forEach(function (li, i) { if (li.hidden) return; li.style.gridColumn = n++ % 2 + 1; li.style.gridRowEnd = 'span ' + h[i]; });
    });
  }
  if (regs.length) { var rw = 0; rows(); addEventListener('resize', function () { if (innerWidth !== rw) { rw = innerWidth; rows(); } }); addEventListener('load', rows); }
  var chips = $('.chip');
  chips.forEach(function (c) {
    c.addEventListener('click', function () {
      chips.forEach(function (x) { x.setAttribute('aria-pressed', x === c); });
      var f = c.dataset.filter, n = 0;
      $('.reg > li').forEach(function (li) { var on = f === 'all' || li.dataset.model === f; li.hidden = !on; if (on) n++; });
      var s = d.getElementById('filter-status'); if (s) s.textContent = n + ' cars shown';
      rows();
      if (mo) ScrollTrigger.refresh();
      /* phones (19 Dec 2026, owner): the filter stands under the film; after a choice the page brings the filter to the
         top, so the first cars it leaves are in view at once */
      var band = c.closest('.cm47f__c');
      if (band && innerWidth < 800) {
        var y = band.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(root).getPropertyValue('--hd')) || 64);
        if (Math.abs(y - scrollY) > 24) scrollTo({ top: y, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }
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

  /* Enquiry form: model and topic come from the link that led here; errors beside their fields */
  var form = d.getElementById('enquiry');
  if (form) {
    var q = new URLSearchParams(location.search);
    ['model', 'topic'].forEach(function (k) {
      var v = q.get(k), el = form.elements[k]; if (!v || !el) return;
      if (!el.options) { Array.prototype.forEach.call(el, function (o) { if (o.value === v) o.checked = true; }); return; }
      Array.prototype.forEach.call(el.options, function (o) { if (o.text === v) el.value = o.value || o.text; });
    });
    form.addEventListener('submit', function (e) {
      var bad = null;
      $('[required]', form).forEach(function (el) {
        var ok = el.type === 'checkbox' ? el.checked : el.checkValidity();
        var f = el.closest('.field') || el.closest('.check'), err = f && f.querySelector('.err');
        el.setAttribute('aria-invalid', !ok);
        if (!ok && f && !err) { err = d.createElement('p'); err.className = 'err'; err.setAttribute('role', 'alert'); f.appendChild(err); }
        if (err) err.textContent = ok ? '' : (el.type === 'email' && el.value ? 'Please enter a valid e-mail address.' : el.value && el.validity && el.validity.tooShort ? 'Please write a little more.' : 'This is required.');
        if (!ok && !bad) bad = el;
      });
      if (bad) { e.preventDefault(); bad.focus(); return; }
      if (form.elements.website.value) { e.preventDefault(); return; }
      e.preventDefault();
      /* the message is prepared for the visitor's mail program, and can be copied where none opens */
      var L = { name: 'Name', email: 'E-mail', phone: 'Telephone', country: 'Country', model: 'Model', topic: 'Topic',
                collection: 'Cars today', source: 'Came to know Totem through', config: 'Configuration', message: 'Message' };
      var body = Object.keys(L).map(function (k) { return L[k] + ': ' + (form.elements[k].value.trim() || '-'); }).join('\n');
      var subject = 'Enquiry: ' + [form.elements.model.value, form.elements.country.value.trim()].join(', ');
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

  /* Commissions: each car opens its own photographs, with arrows, keys and swipe */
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

  /* data-zm: the photograph opens as large as the screen; click, Escape or Close shuts it. One dialog for the whole page */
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

  /* Slides of an opening */
  $('[data-hs28]').forEach(function (h) {
    var sl = $('.hs28__s', h), cur = 0, t = null;
    if (sl.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    function next() { sl[cur].classList.remove('is-on'); cur = (cur + 1) % sl.length; sl[cur].classList.add('is-on'); }
    function run(on) { if (on && !t) t = setInterval(next, +h.dataset.ms || 5200); else if (!on && t) { clearInterval(t); t = null; } }
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { run(es[0].isIntersecting && !d.hidden); }, { threshold: 0.2 }).observe(h);
    else run(true);
    d.addEventListener('visibilitychange', function () { if (d.hidden) run(false); });
  });

  /* Individual: the title comes in word by word once the typeface is ready */
  $('.oo9h').forEach(function (h) {
    function go() { h.classList.add('is-go'); }
    if (d.fonts && d.fonts.ready) { d.fonts.ready.then(function () { requestAnimationFrame(go); }); setTimeout(go, 1500); } else go();
  });
  /* moves on by itself; after a touch it waits before going on */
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

  /* Home, opening: the choreography starts after the wordmark of the first visit */
  $('[data-op39]').forEach(function (h) {
    var v = h.querySelector('video');
    if (v) v.addEventListener('playing', function () { h.classList.add('is-film'); }, { once: true });
    if (!mo || NOWAIT && !h.matches('.op45')) { h.classList.add('is-go'); return; }
    var nums = $('[data-to]', h);
    nums.forEach(function (b) { b.textContent = '0'; });
    /* how much the letters must grow to cover the screen (wordmark 703 by 58, 92vw wide) */
    var cv = h.querySelector('.op45__c');
    if (cv) cv.style.setProperty('--sy', (innerHeight / (innerWidth * 0.92 * 58 / 703) * 1.15).toFixed(2));
    var wait = root.classList.contains('ld-on') && !cv ? 1050 : 60;   /* starts as the wordmark fades */
    window.pvReady.then(function () { setTimeout(function () {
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
    }, wait); });
  });

  /* The line under a chapter title is written in from left to right, unless its section has a movement of its own */
  if (mo && !NOWAIT && 'IntersectionObserver' in window) {
    /* its .lead, or the first paragraph beside the title */
    var cand = $('main .tv .lead');
    $('main .tv h2').forEach(function (h) { var p = h.parentElement.querySelector(':scope > p, :scope > div > p'); if (p && cand.indexOf(p) < 0) cand.push(p); });
    var inks = cand.filter(function (el) {
      var cs = getComputedStyle(el);
      return !el.closest('.op44, .lu28, [data-op39], .mn, figure, .sr-only') && cs.opacity === '1' && cs.transform === 'none' && el.getBoundingClientRect().top > innerHeight;
    });
    /* a fully clipped element never intersects: its parent is observed instead */
    var ink = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        (e.target.__ink || []).forEach(function (el) { el.classList.add('ink-on'); });
        ink.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -3% 0px', threshold: 0 });
    inks.forEach(function (el) {
      var box = el.parentElement; el.classList.add('ink');
      if (!box.__ink) { box.__ink = []; ink.observe(box); }
      box.__ink.push(el);
    });
  }
  /* data-in: receives .in when reached */
  if ('IntersectionObserver' in window) {
    var io36 = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io36.unobserve(e.target); } }); }, { threshold: 0.22 });
    $('[data-in]').forEach(function (el) { io36.observe(el); });
  } else $('[data-in]').forEach(function (el) { el.classList.add('in'); });
  /* data-strip: two buttons, mouse drag and swipe; the buttons are disabled at the ends */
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
  /* data-sync: the plate in view lights its name or dot, and a name brings its plate */
  $('[data-sync]').forEach(function (s) {
    var v = $('[data-strip-v]', s)[0], items = $('[data-sync-i]', s), bs = $('[data-sync-to]', s), cur = -1, q = 0;
    if (!v || !items.length) return;
    function pad() { return parseFloat(getComputedStyle(v).scrollPaddingLeft) || 0; }
    function x(f) { return f.getBoundingClientRect().left - v.getBoundingClientRect().left + v.scrollLeft; }
    function set(k) {
      if (k === cur) return; cur = k;
      items.forEach(function (f, i) { f.classList.toggle('is-on', i === k); });
      bs.forEach(function (b, i) { b.classList.toggle('is-on', i === k); b.setAttribute('aria-pressed', i === k ? 'true' : 'false'); });
      /* phones: the lit name scrolls into view inside the list */
      var b = bs[k], l = b && b.closest('ol,ul');
      if (l && l.scrollWidth > l.clientWidth + 2) l.scrollTo({ left: b.getBoundingClientRect().left - l.getBoundingClientRect().left + l.scrollLeft - (parseFloat(getComputedStyle(l).paddingLeft) || 0), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    /* a name chosen by touch stays lit until the row is moved by hand */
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
    /* data-auto: the plates move on by themselves; any interaction pauses them for twelve seconds */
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

  /* shown once decoded, never half drawn */
  $('.dm29__bg img').forEach(function (im) {
    function ok() { (im.decode ? im.decode() : Promise.resolve()).catch(function () {}).then(function () { im.parentNode.classList.add('is-ok'); }); }
    if (im.complete && im.naturalWidth) ok(); else im.addEventListener('load', ok);
  });
  /* data-ease with data-hold: the film slows down and rests on its last frame */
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

  /* T12: each card fades as the next one covers it */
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

  /* Phones: in long stacked sections each picture arrives on its own */
  if (!NOWAIT && matchMedia('(max-width: 799px)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
    var rvs = $('.pl21__c, .g22__i, .gv29 figure, .dm29__film, .co28__m li, .cf28__w li, .g24__i, .v23__two li, .figs17 li');
    var rvio = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('rv29-in'); rvio.unobserve(e.target); } }); }, { rootMargin: '0px 0px 4% 0px', threshold: 0 });
    rvs.forEach(function (el) { if (el.getBoundingClientRect().top > innerHeight) { el.classList.add('rv29'); rvio.observe(el); } });
  }

  if (mo) {
    addEventListener('load', function () { ScrollTrigger.refresh(); });
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(function () { ScrollTrigger.refresh(); });
  }
})();

/* Titles never break inside a word: if the longest word is wider than its column, the title is set smaller */
(function () {
  function fit() {
    document.querySelectorAll('main :is(h1,h2,h3)').forEach(function (h) {
      h.style.fontSize = '';
      var w = h.clientWidth; if (!w) return;
      h.style.overflowWrap = 'normal';
      var r = Range.prototype.getBoundingClientRect ? document.createRange() : null, widest = 0;
      if (!r) return;
      var tw = document.createTreeWalker(h, NodeFilter.SHOW_TEXT), n;
      while ((n = tw.nextNode())) {
        var re = /\S+/g, m;
        while ((m = re.exec(n.data))) { r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); widest = Math.max(widest, r.getBoundingClientRect().width); }
      }
      var cs = getComputedStyle(h), avail = w - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      if (cs.whiteSpace === 'nowrap' && h.scrollWidth > w + 1) { widest = Math.max(widest, h.scrollWidth); avail = w; }   /* layout width, unaffected by transforms */
      h.style.overflowWrap = '';
      if (widest > avail + 0.5) h.style.fontSize = (parseFloat(cs.fontSize) * avail / widest * 0.98).toFixed(2) + 'px';
    });
  }
  /* 19 Dec 2026 (owner: on the phone the words sometimes re-laid themselves while scrolling): the bar of the browser
     coming and going changes only the height, which no title depends on; on touch screens only a new width measures again */
  var t, lw = innerWidth, coarse = matchMedia('(pointer: coarse)');
  function later() { if (coarse.matches && innerWidth === lw) return; lw = innerWidth; clearTimeout(t); t = setTimeout(fit, 120); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit); else window.addEventListener('load', fit);
  window.addEventListener('resize', later);
})();

/* Home: movements tied to the scroll. The opening drifts slower than the page, the pictures of the last chapters settle as they are reached */
(function () {
  var d = document, root = d.documentElement;
  if (!d.body.classList.contains('p-index') || !root.classList.contains('mo') || !window.gsap || !window.ScrollTrigger) return;
  var $ = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
  var done = function () { gsap.set(this.targets(), { clearProps: 'clipPath,transform,opacity' }); };

  /* 18 Dec 2026 (owner: "the title and the text of the home sometimes jump"). Moved by script, these three follow the
     scroll one frame late on a phone, so they shudder under the finger. On upright touch phones that read scroll-driven
     animations, the same three movements are drawn by the browser with the scroll itself (parts.css, .sdt); the
     ranges are in svh, which the toolbar never changes. */
  var sdt = matchMedia('(max-width: 799px) and (orientation: portrait) and (pointer: coarse)').matches && window.CSS && CSS.supports('animation-timeline: scroll()');
  if (sdt) root.classList.add('sdt');
  var op = d.querySelector('.op44');
  if (op && !sdt) {
    /* 19 Dec 2026 (owner: the opening felt bouncy while scrolling down): the picture no longer drifts slower than the
       page and the wordmark and title no longer rise faster than it; they go with the page and only fade as they leave */
    gsap.fromTo('.op44__logo', { opacity: 1 }, { opacity: 0, ease: 'none', immediateRender: false, scrollTrigger: { trigger: op, start: 'top top', end: '40% top', scrub: true } });
    gsap.fromTo('.op44__t', { opacity: 1 }, { opacity: 0, ease: 'none', immediateRender: false, scrollTrigger: { trigger: op, start: '8% top', end: '55% top', scrub: true } });
  }

  /* 17 Dec 2026, evening (owner: "less static, above all at the start"): on phones the motto follows the finger, its
     two lines drawing together from the two sides while the road comes closer; the words of the house rise a little
     slower than the page. The cars stay whole: the road is drawn 8 % larger at most, the car is in the middle. */
  if (matchMedia('(max-width: 799px)').matches) {
    /* 18 Dec 2026 (owner): the motto moves by itself when it arrives, never with the scroll (parts.css mt45) */
    var hw = d.querySelector('.h66 .h52__w');
    /* 19 Dec 2026 (owner: the words must never cover the copper car): the words of the house no longer move with the
       scroll, so the distance measured between them and the car (data-band, fit) holds at every moment */
  }

  var mb = d.querySelector('.mb .mb__f');
  if (mb) gsap.fromTo(mb, { scale: 1.2 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: '.mb', start: 'top bottom', end: 'center center', scrub: 0.3 } });

  var depth = [[14, -14], [30, -30], [6, -6]];
  $('.h32i__f').forEach(function (f, i) {
    var dp = depth[i % 3];
    gsap.fromTo(f, { yPercent: dp[0] }, { yPercent: dp[1], ease: 'none', scrollTrigger: { trigger: '.h32i', start: 'top bottom', end: 'bottom top', scrub: true } });
  });

  var nf = $('.h38n__f');
  if (nf.length && !window.tmNoWait) gsap.fromTo(nf, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.7, ease: 'power2.out', stagger: 0.07,
    scrollTrigger: { trigger: '.h38n__v', start: 'top 97%', once: true }, onComplete: function () { gsap.set(nf, { clearProps: 'clipPath,transform,opacity' }); } });

  var yi = d.querySelector('.h32y__f img');
  if (yi) gsap.fromTo(yi, { scale: 1.16 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: '.h32y__f', start: 'top bottom', end: 'top 15%', scrub: 0.3 } });
})();

(function () {
  var d = document, root = d.documentElement;
  if (window.tmNoWait || !d.body.classList.contains('p-gt-super') || !root.classList.contains('mo') || !window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);
  var $ = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
  var done = function () { gsap.set(this.targets(), { clearProps: 'clipPath,transform,opacity' }); };
  /* GT Super: the pictures of the design chapter rise one after the other, once */
    $('.rs32 .g22__i').forEach(function (f, i) {
      gsap.fromTo(f, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.8, ease: 'power2.out', delay: i * 0.12,
        scrollTrigger: { trigger: f, start: 'top 98%', once: true }, onComplete: done });
    });
    $('.g25 .g22__i').forEach(function (f, i) {
      gsap.fromTo(f, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.7, ease: 'power2.out', delay: i * 0.09,
        scrollTrigger: { trigger: f.parentElement, start: 'top 98%', once: true }, onComplete: done });
    });
})();

/* Models: a scene starts once, in its own time, when it is a quarter into the screen and its picture is decoded */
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
    if (window.tmNoWait) return;   /* 18 Dec 2026, evening: the plate is simply there, its picture fetched ahead */
    s.classList.add('rv');
    /* 18 Dec 2026, evening: opens as it enters (was at 74 % of the screen) and stays open: closing it again under the screen
       made it black and empty every time the visitor scrolled back */
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es, o) { if (es[0].isIntersecting) { s.classList.add('rv-on'); o.disconnect(); } }, { rootMargin: '0px 0px -4% 0px' }).observe(s);
    else s.classList.add('rv-on');   /* an observer answers within a frame; ScrollTrigger waited up to 0.9 s after a fast fling */
  });
})();

/* Home: the motto starts when 55 % of its photograph is in view; the duplicate names of the running row behave like the originals */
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

/* Arrivals and loading, for every page.
   1. After the first screen, each block of words arrives when it is reached: titles line by line, then text and buttons.
      Classes: .u62 waiting, .u62-on arriving, .u62t title; .p64 pictures that settle (parts.css).
   2. Pictures are fetched before they are needed, nearest first, four at a time. */
(function () {
  var d = document, root = d.documentElement, all = function (s, c) { return [].slice.call((c || d).querySelectorAll(s)); };
  /* scenes with a movement of their own: only their words are handled here */
  var KEEP = window.tmNoWait ? '.mt45' : '.mt45,.lu44,[data-h50],.h52,.gl28,.gl40,.gl46,.gl54';
  if (root.classList.contains('mo') && 'IntersectionObserver' in window) {
    var first = d.querySelector('main > *'), seen = [];
    var below = function (e) { return e.getBoundingClientRect().top >= innerHeight * 0.9; };
    var word = function (e) {
      if (window.tmNoWait) return;   /* 18 Dec 2026, evening: words are in place before they are reached */
      if (!below(e) || e.parentElement.closest('.u62')) return;
      e.classList.add('u62'); if (e.querySelector('.ln > span')) e.classList.add('u62t');
      seen.push(e);
    };
    all('.lu29__w > *, .h52__w > *').forEach(word);
    if (!window.tmNoWait) all('.lu29__h > .bg img, .h52__m img, .rec64__s img, .rec64__m img').forEach(function (e) { if (below(e)) { e.classList.add('p64'); seen.push(e); } });
    all('main > *').forEach(function (s) {
      if (s === first || s.matches(KEEP) || s.querySelector(KEEP)) return;
      s.classList.add('rv-now', 'q62');
      [s].concat(all('.tv, .op, .lay, [data-in]', s)).forEach(function (e) { e.classList.add('in'); });
      all('[data-rv], .jr49__i, .ck49__f', s).concat(s.matches('[data-rv]') ? [s] : []).forEach(function (e) { e.classList.add('on'); });
      all('.lu44', s).concat(s.matches('.lu44') ? [s] : []).forEach(function (e) { e.classList.add('in2'); });
      if (window.tmNoWait) window.tmFinish(s);
      all('.rv29', s).forEach(function (e) { e.classList.remove('rv29'); });
      all('.ink', s).forEach(function (e) { e.classList.remove('ink'); });
      all('h2, h3, p, .btns, .figs, dl, table, blockquote, .mk, li', s).forEach(function (e) {
        if (e.closest('[aria-hidden="true"], .sr-only, button, form, nav, [data-strip], [inert]')) return;
        if (e.tagName === 'LI' && e.querySelector('img, video, h2, h3, p')) return;
        word(e);
      });
      /* without rv-now the delays come back and a finished movement would start again from its middle: it is ended again */
      setTimeout(function () { s.classList.remove('rv-now'); if (window.tmNoWait) window.tmFinish(s); }, 200);
    });
    var arrive = function (es, io) {
      var n = 0;
      es.forEach(function (e) {
        if (!e.isIntersecting && e.boundingClientRect.top > 0) return;
        var el = e.target, pic = el.classList.contains('p64'); io.unobserve(el);
        if (e.boundingClientRect.bottom < 0) { el.classList.remove('u62', 'u62t', 'p64'); return; }   /* passed by a fast scroll: simply there */
        if (pic) { el.classList.add('p64-on'); setTimeout(function () { el.classList.remove('p64', 'p64-on'); }, 2000); return; }
        el.style.setProperty('--ud', Math.min(n++, 4) * 110 + 'ms');
        el.classList.add('u62-on');
        if (window.tmCount) all('.fig__v', el).forEach(window.tmCount);
        setTimeout(function () { el.classList.remove('u62', 'u62t', 'u62-on'); el.style.removeProperty('--ud'); }, 1800);
      });
    };
    /* buttons often stand at the foot of a full screen: they arrive as soon as they are in view */
    var words = new IntersectionObserver(arrive, { rootMargin: '0px 0px -2% 0px' }), foot = new IntersectionObserver(arrive, { rootMargin: '0px 0px 3% 0px' });
    seen.forEach(function (e) { (e.classList.contains('btns') ? foot : words).observe(e); });
  }

  var c = navigator.connection || {};
  if (c.saveData || /(^|-)2g$/.test(c.effectiveType || '')) return;
  var phone = matchMedia('(max-width: 799px)').matches, busy = 0, list = [];
  function next() {
    while (busy < 4) {
      var best = -1, bd = 1e9, ahead = innerHeight * (phone ? 8 : 12);
      for (var i = 0; i < list.length; i++) {
        var r = list[i].getBoundingClientRect();
        if (!r.width || r.left > innerWidth * 2 || r.bottom < -innerHeight) continue;   /* hidden, or far along a strip */
        var dist = Math.max(0, r.top - innerHeight);
        if (dist < bd && dist < ahead) { bd = dist; best = i; }
      }
      if (best < 0) return;
      take(list.splice(best, 1)[0]);
    }
  }
  function take(im) {
    if (im.complete && im.currentSrc) return;
    busy++;
    var done = false, end = function () { if (done) return; done = true; busy--; next(); };
    /* decoded ahead too, so a fast fling finds it ready to paint (18 Dec 2026, evening) */
    im.addEventListener('load', function () { if (im.decode) im.decode().catch(function () {}); }, { once: true });
    im.addEventListener('load', end, { once: true }); im.addEventListener('error', end, { once: true });
    setTimeout(end, 8000);
    im.loading = 'eager';
  }
  var went = false;
  function go() {
    if (went) return; went = true;
    list = all('main img[loading="lazy"]'); next();
    var t; addEventListener('scroll', function () { if (!t) t = setTimeout(function () { t = 0; next(); }, 150); }, { passive: true });
  }
  /* 18 Dec 2026, evening: the fetching starts as soon as the first screen is shown, not at the end of the whole load (on a phone
     a fast fling reached plates whose pictures had not been asked for yet) */
  if (d.readyState === 'complete') go(); else { addEventListener('load', go); window.pvReady.then(function () { setTimeout(go, 300); }); setTimeout(go, 2500); }
})();

/* Safety net for the older reveals: whatever is still waiting is shown as soon as its top passes 86 % of the screen; a block
   already above the screen takes its final state at once. */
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
  /* model scenes return to the list when they go back under the screen */
  setInterval(function () {
    [].forEach.call(d.querySelectorAll('.lu44.rv:not(.rv-on)'), function (el) {
      for (var i = 0; i < wait.length; i++) if (wait[i][0] === el && wait[i][1] === 'rv-on') return;
      wait.push([el, 'rv-on']);
    });
  }, 800);
})();

/* Start the engine: the sound starts and stops with the button; the graph advances with it and the red light follows its loudness. */
(function () {
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  [].forEach.call(document.querySelectorAll('[data-engine]'), function (sec) {
    var b = sec.querySelector('button'), a = sec.querySelector('audio'), word = sec.querySelector('.en66__s');
    var peaks = sec.dataset.peaks.split(',').map(Number), on = false, raf = 0, fade = 0;
    function draw() {
      var t = a.duration ? Math.min(1, a.currentTime / a.duration) : 0;
      sec.style.setProperty('--pl', t.toFixed(4));
      if (!still) sec.style.setProperty('--lv', (peaks[Math.min(peaks.length - 1, Math.floor(t * peaks.length))] / 99).toFixed(2));
      if (on) raf = requestAnimationFrame(draw);
    }
    function show(v) {
      on = v;
      sec.classList.toggle('is-on', v);
      b.setAttribute('aria-pressed', v);
      b.setAttribute('aria-label', v ? 'Stop the engine' : 'Start the engine');
      word.textContent = v ? 'Stop' : 'Start';
      /* 19 Dec 2026 (owner): a physical answer to the press, the dial goes down and comes back, the new word rises */
      if (!still) { b.classList.remove('is-press'); void b.offsetWidth; b.classList.add('is-press'); }
      cancelAnimationFrame(raf);
      if (v) draw();
    }
    function rest() { a.pause(); a.currentTime = 0; sec.style.setProperty('--pl', 0); }
    function start() {
      clearInterval(fade);
      if (a.readyState) a.currentTime = 0;
      a.volume = 0.85;
      show(true);
      var p = a.play();
      if (p) p.catch(function () { if (on) { show(false); rest(); } });
    }
    function stop() {
      show(false);
      clearInterval(fade);
      fade = setInterval(function () {
        if (a.volume > 0.08) a.volume = Math.max(0, a.volume - 0.07);
        else { clearInterval(fade); rest(); }
      }, 25);
    }
    b.addEventListener('click', function () { if (on) stop(); else start(); });
    a.addEventListener('ended', function () { show(false); rest(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden && on) stop(); });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { if (!e[0].isIntersecting && on) stop(); }).observe(sec);
  });
})();

/* 19 Dec 2026 (owner: micro-stutters while scrolling on a phone). The animations that never end (the slow zoom of a
   photograph, the running band, the cross-fades of a title) kept the phone drawing at every frame even far from the
   screen. Each section pauses its own endless animations while it is away and starts them again as it comes back. */
(function () {
  if (!('IntersectionObserver' in window) || !Element.prototype.getAnimations) return;
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      var an; try { an = e.target.getAnimations({ subtree: true }); } catch (x) { return; }
      an.forEach(function (a) {
        var t = a.effect && a.effect.getComputedTiming && a.effect.getComputedTiming();
        if (!t || t.iterations !== Infinity) return;
        try { if (e.isIntersecting) { if (a.playState === 'paused') a.play(); } else if (a.playState === 'running') a.pause(); } catch (x) {}
      });
    });
  }, { rootMargin: '30% 0px 30% 0px' });
  function start() { [].forEach.call(document.querySelectorAll('main > section, main > div, main > article, footer'), function (s) { io.observe(s); }); }
  if (document.readyState === 'complete') start(); else addEventListener('load', start);
})();
