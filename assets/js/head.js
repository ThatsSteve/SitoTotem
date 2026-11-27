document.documentElement.classList.add('js');
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) document.documentElement.classList.add('mo');
/* the opening curtain with the wordmark: once per visit, never with reduced motion */
try { if (document.documentElement.classList.contains('mo') && !sessionStorage.getItem('ld')) { document.documentElement.classList.add('ld-on'); sessionStorage.setItem('ld', '1'); } } catch (e) {}
