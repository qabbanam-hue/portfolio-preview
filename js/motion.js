/* Motion for the portfolio: one calm language across the site.
   - Cover: the render opens from the seam, the name rises line by line, the rest follows.
   - Every heading rises from behind a mask; words, figures and charts arrive once, in reading order.
   - Chapter openers: the picture settles as it arrives, the outlined numeral drifts slower than the page.
   - Desktop only: wheel scrolling is smoothed, and five engineering sequences pin while the scroll plays them
     (the test box, the wall, the hospital floors and dome, the museum's systems, the tower level by level).
   Without JavaScript, or with reduced motion, everything is simply there. */
(function () {
  'use strict';
  var g = window.gsap, ST = window.ScrollTrigger;
  var RM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!g || !ST || RM) return;
  g.registerPlugin(ST);
  if (window.SplitText) g.registerPlugin(window.SplitText);

  var EASE = 'power4.out';            // close to cubic-bezier(.22, 1, .36, 1)
  var DESK = window.matchMedia('(min-width: 1024px) and (pointer: fine)').matches;
  var root = document.documentElement;
  root.classList.add('motion');
  if (!document.getElementById('cover')) root.classList.remove('pre-motion');
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function safe(name, fn) { try { fn(); } catch (e) { if (window.console) console.error('motion:' + name, e); } }

  /* one-time arrivals. A trigger fires when its element reaches the fold line; a sweep after every
     scroll stop and refresh catches anything a jump carried past without entering. */
  var sweeps = [], pending = [];
  function onceIn(el, fn, at) {
    var line = at || 0.84, done = false;
    function run() { if (!done) { done = true; fn(); } }
    pending.push({ el: el, run: run, line: line, done: function () { return done; } });
    ST.create({ trigger: el, start: 'top ' + Math.round(line * 100) + '%', once: true, onEnter: run });
  }
  sweeps.push(function () {
    var vh = window.innerHeight;
    pending = pending.filter(function (p) {
      if (p.done()) return false;
      if (p.el.getBoundingClientRect().top < vh * p.line) { p.run(); return false; }
      return true;
    });
  });
  function sweep() { sweeps.forEach(function (f) { safe('sweep', f); }); }
  ST.addEventListener('scrollEnd', sweep);
  ST.addEventListener('refresh', sweep);

  /* ------------------------------------------------------------ smooth wheel scrolling and anchor jumps */
  var lenis = null;
  safe('lenis', function () {
    if (!DESK || !window.Lenis) return;
    lenis = new window.Lenis({ lerp: 0.085, wheelMultiplier: 0.9, smoothWheel: true });
    lenis.on('scroll', ST.update);
    g.ticker.add(function (t) { lenis.raf(t * 1000); });
    g.ticker.lagSmoothing(0);
  });
  function scrollToY(y) {
    if (lenis) lenis.scrollTo(y, { duration: 1.4 });
    else window.scrollTo({ top: y, behavior: 'smooth' });
  }
  safe('anchors', function () {
    document.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
      if (!a) return;
      var id = a.getAttribute('href');
      if (id.length < 2) return;
      var t = document.getElementById(id.slice(1));
      if (!t) return;
      e.preventDefault();
      var y = t.getBoundingClientRect().top + window.scrollY - 8;
      if (lenis) lenis.scrollTo(y, { duration: 1.6 }); else window.scrollTo({ top: y, behavior: 'smooth' });
      if (history.replaceState) history.replaceState(null, '', id);
    });
  });

  /* ------------------------------------------------------------ header steps aside while reading down */
  safe('header', function () {
    var h = $('#header');
    if (!h) return;
    ST.create({ start: 0, end: 'max', onUpdate: function (self) {
      var y = self.scroll();
      if (y > 480 && self.direction === 1) h.classList.add('hide');
      else if (self.direction === -1 || y < 480) h.classList.remove('hide');
    } });
  });

  /* ------------------------------------------------------------ cover */
  safe('cover', function () {
    var cover = $('#cover');
    if (!cover) return;
    root.classList.remove('pre-motion');
    var tl = g.timeline({ defaults: { ease: EASE }, delay: 0.1 });
    tl.fromTo('.cover-media .pi', { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.5, ease: 'power3.inOut' }, 0.15)
      .fromTo('.cover-media img', { scale: 1.1 }, { scale: 1, duration: 2.4, ease: 'power2.out' }, 0.15)
      .from('.cover-kicker', { opacity: 0, y: 14, duration: 0.7 }, 0.3)
      .from('.cover-name .ln > span', { yPercent: 135, duration: 1.1, stagger: 0.12 }, 0.42)
      .from('.cover-role, .cover-line', { opacity: 0, y: 18, duration: 0.8, stagger: 0.1 }, 0.85)
      .from('.cover-index li', { opacity: 0, y: 12, duration: 0.6, stagger: 0.05 }, 1.05)
      .from('.cover-scroll', { opacity: 0, duration: 0.6 }, 1.45)
      .from('.cover-scroll i', { scaleX: 0, duration: 0.9, ease: 'power3.inOut' }, 1.45)
      .from('.cover-credit', { opacity: 0, duration: 0.8 }, 1.6);
    // leaving: the render drifts slower than the page, the words lift and dim
    g.to('.cover-media .pi', { yPercent: 10, ease: 'none', scrollTrigger: { trigger: cover, start: 'top top', end: 'bottom top', scrub: true } });
    g.to('.cover-text', { y: -60, opacity: 0.2, ease: 'none', scrollTrigger: { trigger: cover, start: '30% top', end: 'bottom top', scrub: true } });
  });

  /* ------------------------------------------------------------ headings rise line by line from behind a mask */
  safe('headings', function () {
    $$('main .display, main .h2, main .h3, main .ch-title, main .statement').forEach(function (el) {
      if (window.SplitText) {
        // the split is redone when fonts arrive or the width changes; the newest tween is the one that plays
        var cur = null, played = false;
        window.SplitText.create(el, {
          type: 'lines', mask: 'lines', linesClass: 'sl', autoSplit: true,
          onSplit: function (self) {
            cur = g.from(self.lines, { yPercent: 140, duration: 1.0, ease: EASE, stagger: 0.09, paused: true });
            if (played) cur.progress(1);
            return cur;
          }
        });
        onceIn(el, function () { played = true; if (cur) cur.play(); }, 0.86);
      } else {
        var tw = g.from(el, { opacity: 0, y: 24, duration: 0.7, ease: EASE, paused: true });
        onceIn(el, function () { tw.play(); }, 0.86);
      }
    });
  });

  /* ------------------------------------------------------------ words and small parts arrive once, in reading order */
  safe('batch', function () {
    var sel = ['main .who', 'main .lede', 'main .body > p', 'main .cap', 'main .label', 'main .datum', 'main .facts li', 'main .ch-kicker',
      'main .ch-lede', 'main .ch-facts li', 'main .ch-credit', 'main .callouts li', 'main .list-clean li', 'main .tbl-wrap', 'main .toggle',
      'main .legend', 'main .dv-legend', 'main .controls', 'main .sys button', 'main .open-foot', 'main .note', 'main .w-meta', 'main .work h3',
      'main .work p', 'main .inst-read', 'main .foot', 'main .dv-title', 'main .drawing', 'main .layers', 'main .stage', 'main .inst figure', 'main .map'].join(',');
    var els = $$(sel), shown = new WeakSet();
    function reveal(list, fast) {
      list = list.filter(function (el) { return !shown.has(el); });
      if (!list.length) return;
      var gone = [], here = [];
      list.forEach(function (el) { shown.add(el); (el.getBoundingClientRect().bottom < 0 ? gone : here).push(el); });
      if (gone.length) g.set(gone, { opacity: 1, y: 0, overwrite: true });   // already scrolled past: set, do not animate
      if (here.length) g.to(here, { opacity: 1, y: 0, duration: fast ? 0.5 : 0.8, ease: EASE,
        stagger: Math.min(fast ? 0.04 : 0.07, 0.6 / here.length), overwrite: true });
    }
    g.set(els, { opacity: 0, y: 22 });
    ST.batch(els, {
      start: 'top 90%', once: true,
      onEnter: function (b) { reveal(b); },
      onEnterBack: function (b) { reveal(b, true); }
    });
    // a jump (reload mid-page, End key, a link) can pass a trigger without entering it: show whatever is already above the fold line
    sweeps.push(function () {
      var line = window.innerHeight * 0.9;
      reveal(els.filter(function (el) { return !shown.has(el) && el.getBoundingClientRect().top < line; }), true);
    });
  });

  /* ------------------------------------------------------------ pictures: a mask opens upward, the image settles */
  safe('figures', function () {
    $$('main .fig-img').forEach(function (el) {
      if (el.closest('.ch-media')) return;
      var img = el.querySelector('img, svg');
      var tl = g.timeline({ paused: true });
      tl.fromTo(el, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.1, ease: 'power3.inOut' });
      if (img) tl.fromTo(img, { scale: 1.14 }, { scale: 1, duration: 1.6, ease: 'power2.out', clearProps: 'transform' }, 0);
      onceIn(el, function () { tl.play(); }, 0.9);
    });
  });

  /* ------------------------------------------------------------ datum lines draw across */
  safe('datum', function () {
    $$('main .datum').forEach(function (el) {
      el.style.setProperty('--dx', '0');
      onceIn(el, function () { el.style.setProperty('--dx', '1'); }, 0.88);
    });
  });

  /* ------------------------------------------------------------ charts: values grow from their baselines, once */
  safe('bars', function () {
    $$('.bars-chart').forEach(function (box) {
      var bars = $$('.bar-row .b', box), bands = $$('.tg-band', box), dots = $$('.tg-dot', box), refs = $$('.refs', box), vals = $$('.bar-row:not(.axis) .vl', box);
      if (bars.length) g.set(bars, { scaleX: 0, transformOrigin: '0% 50%' });
      if (bands.length) g.set(bands, { scaleX: 0, transformOrigin: '0% 50%' });
      if (dots.length) g.set(dots, { opacity: 0, x: -24 });
      if (refs.length) g.set(refs, { opacity: 0 });
      if (vals.length) g.set(vals, { opacity: 0 });
      onceIn(box, function () {
        var tl = g.timeline();
        if (bars.length) tl.to(bars, { scaleX: 1, duration: 1.0, ease: EASE, stagger: 0.1 }, 0);
        if (bands.length) tl.to(bands, { scaleX: 1, duration: 1.0, ease: EASE, stagger: 0.1 }, 0);
        if (dots.length) tl.to(dots, { opacity: 1, x: 0, duration: 0.7, ease: EASE, stagger: 0.1 }, 0.5);
        if (vals.length) tl.to(vals, { opacity: 1, duration: 0.35, stagger: 0.08 }, 0.6);
        if (refs.length) tl.to(refs, { opacity: 1, duration: 0.5 }, 0.8);
      });
    });
    $$('.dots').forEach(function (box) {
      var d = $$('.bar-row .dot', box), vals = $$('.bar-row:not(.axis) .vl', box);
      g.set(d, { opacity: 0, x: -36 });
      g.set(vals, { opacity: 0 });
      onceIn(box, function () {
        g.to(d, { opacity: 1, x: 0, duration: 0.9, ease: EASE, stagger: 0.06 });
        g.to(vals, { opacity: 1, duration: 0.35, stagger: 0.08, delay: 0.5 });
      });
    });
  });
  safe('bills', function () {
    var box = $('#chart-bills');
    if (!box) return;
    function prep() {
      var lines = $$('svg path[stroke]', box), area = $('svg path[fill-opacity]', box), marks = $$('svg circle, svg text.an, svg text.lb', box);
      lines.forEach(function (p) { var L = p.getTotalLength(); p.style.strokeDasharray = L; p.style.strokeDashoffset = L; });
      if (area) area.style.opacity = 0;
      marks.forEach(function (m) { m.style.opacity = 0; });
      return { lines: lines, area: area, marks: marks };
    }
    var parts = prep();
    onceIn(box, function () {
      if (!parts.lines.length || !parts.lines[0].isConnected) parts = prep();
      g.to(parts.lines, { strokeDashoffset: 0, duration: 1.8, ease: 'power2.inOut', stagger: 0.35 });
      if (parts.area) g.to(parts.area, { opacity: 1, duration: 0.8, delay: 1.4 });
      g.to(parts.marks, { opacity: 1, duration: 0.5, delay: 1.7, stagger: 0.08 });
    });
  });

  /* ------------------------------------------------------------ chapter openers */
  safe('chapters', function () {
    $$('.chapter').forEach(function (ch) {
      var media = $('.ch-media', ch), img = media ? $('img', media) : null, num = $('.ch-num', ch), draw = media ? $('.ch-draw', media) : null;
      if (img && ch.classList.contains('ch-full')) {
        g.fromTo(img, { scale: 1.16 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: ch, start: 'top bottom', end: 'bottom top', scrub: true } });
      } else if (img) {
        g.fromTo(media, { clipPath: 'inset(9% 7% 9% 7%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'none', scrollTrigger: { trigger: ch, start: 'top 90%', end: 'top 10%', scrub: true } });
        g.fromTo(img, { scale: 1.14 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: ch, start: 'top bottom', end: 'bottom top', scrub: true } });
      }
      if (draw) {
        var dw = g.fromTo(draw, { opacity: 0, y: 50 }, { opacity: 1, y: 0, duration: 1.3, ease: EASE, paused: true });
        onceIn(ch, function () { dw.play(); }, 0.72);
      }
      if (num) g.fromTo(num, { yPercent: 22 }, { yPercent: -22, ease: 'none', scrollTrigger: { trigger: ch, start: 'top bottom', end: 'bottom top', scrub: true } });
    });
  });

  /* ------------------------------------------------------------ the engineering sequences */
  function pinRow(row, lenVh, tl, onUpdate) {
    var tall = row.offsetHeight > window.innerHeight - 60;
    return ST.create({
      trigger: row, start: tall ? 'top top+=16' : 'center center', end: '+=' + Math.round(window.innerHeight * lenVh),
      pin: true, pinSpacing: true, scrub: 0.8, animation: tl || null, onUpdate: onUpdate || null, anticipatePin: 1,
      refreshPriority: 1 // pins are measured first, so every trigger below them includes their scroll length
    });
  }
  function seqRow(name) { return $('.pin-row[data-seq="' + name + '"]'); }

  safe('box', function () {
    var row = seqRow('box');
    if (!row || !$('#bx-cap')) return;
    var tl = g.timeline({ defaults: { ease: 'none' } })
      .fromTo('#bx-cap', { y: 0 }, { y: -150, duration: 1 }, 0)
      .fromTo('#bx-up', { y: 0 }, { y: -78, duration: 1 }, 0)
      .fromTo('#bx-sensor', { x: 69.8, y: -40.3 }, { x: 0, y: 0, duration: 0.8 }, 0.55)
      .fromTo('#bx-sensor-co', { opacity: 0 }, { opacity: 1, duration: 0.2 }, 1.2);
    if (DESK) pinRow(row, 1.4, tl);
    else ST.create({ trigger: '#box-fig', start: 'top 85%', end: 'bottom 40%', scrub: 0.6, animation: tl });
  });
  safe('wall', function () {
    var row = seqRow('wall');
    if (!row || !$('#wl-1')) return;
    var tl = g.timeline({ defaults: { ease: 'none' } })
      .fromTo('#wl-1', { x: 0, y: 0 }, { x: -50, y: -14.3 }, 0)
      .fromTo('#wl-3', { x: 0, y: 0 }, { x: 50, y: 14.3 }, 0);
    if (DESK) pinRow(row, 1.2, tl);
    else ST.create({ trigger: '#wall-fig', start: 'top 85%', end: 'center 40%', scrub: 0.6, animation: tl });
  });

  /* ------------------------------------------------------------ keep trigger positions true as images and fonts arrive */
  safe('refresh', function () {
    function again() { ST.sort(); ST.refresh(); }
    window.addEventListener('load', again);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(again);
  });

  if (!DESK) return; // the 3D sequences pin on desktop only; phones keep their buttons and slider

  window.__seqP = window.__seqP || {};
  var auto = false;
  function press(group, v) {
    var b = group ? group.querySelector('button[data-v="' + v + '"]') : null;
    if (!b || b.getAttribute('aria-pressed') === 'true') return;
    auto = true; b.click(); auto = false;
  }
  function jumpTo(st, p) { scrollToY(st.start + (st.end - st.start) * p); }

  safe('hero3d', function () {
    var row = seqRow('hero'), group = $('#hero-view');
    if (!row) return;
    var st = pinRow(row, 2.4, null, function (self) {
      var p = self.progress;
      window.__seqP.hero = p;
      window.dispatchEvent(new CustomEvent('scene:progress', { detail: { scene: 'hero', p: p } }));
      var v = p < 0.28 ? 'whole' : p < 0.76 ? 'apart' : 'dome';
      if (group) $$('button', group).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === v)); });
    });
    window.__seqP.hero = 0;
    if (group) group.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      e.stopPropagation();
      jumpTo(st, { whole: 0.0, apart: 0.48, dome: 1.0 }[b.getAttribute('data-v')]);
    }, true);
  });

  safe('museum3d', function () {
    var row = seqRow('museum'), group = $('#mus-toggle');
    if (!row) return;
    var steps = ['all', 'space', 'truss', 'frame', 'cable', 'core', 'all'];
    var st = pinRow(row, 2.6, null, function (self) {
      var i = Math.min(steps.length - 1, Math.floor(self.progress * steps.length));
      press(group, steps[i]);
    });
    if (group) group.addEventListener('click', function (e) {
      if (auto) return;
      var b = e.target.closest('button');
      if (!b) return;
      e.stopPropagation();
      var i = steps.indexOf(b.getAttribute('data-v'));
      jumpTo(st, b.getAttribute('data-v') === 'all' ? 0 : (i + 0.5) / steps.length);
    }, true);
  });

  safe('masar3d', function () {
    var row = seqRow('masar'), range = $('#masar-range');
    if (!row || !range) return;
    function setN(n) {
      if (+range.value === n) return;
      range.value = String(n);
      range.dispatchEvent(new Event('input', { bubbles: true }));
    }
    setN(1);
    pinRow(row, 2.4, null, function (self) { setN(Math.max(1, Math.min(20, 1 + Math.floor(self.progress * 20)))); });
  });

})();
