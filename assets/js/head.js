/* Runs before the first paint: marks script support and motion preference on <html> */
document.documentElement.classList.add('js');
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) document.documentElement.classList.add('mo');
/* The opening wordmark shows when the visitor arrives from outside the site, never with reduced motion. It is read from
   the referrer, so nothing is stored on the device */
try {
  var r = document.referrer;
  if (document.documentElement.classList.contains('mo') && !(r && new URL(r).origin === location.origin)) document.documentElement.classList.add('ld-on');
  /* 18 Dec 2026: arriving from another page of the site, the page stays under a black veil until its first pictures are
     ready (site.js lifts it), so it is never seen half drawn */
  else if (r && new URL(r).origin === location.origin) document.documentElement.classList.add('pv-on');
} catch (e) {}
