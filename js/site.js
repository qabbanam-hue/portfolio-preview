/* Abdulelah Alqabbani, portfolio site behaviour.
   Charts are drawn from the JSON in #site-data. Nothing moves on its own except the opening chart once;
   the box and wall drawings follow the scroll; everything else answers a click. Reduced motion is respected. */
(function () {
  'use strict';
  var D = JSON.parse(document.getElementById('site-data').textContent);
  var RM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MINUS = '−';

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }
  function signed(v, d) {
    var s = Math.abs(v).toFixed(d);
    return (v > 0 ? '+' : v < 0 ? MINUS : '') + s;
  }
  function plain(v, d) { return (v < 0 ? MINUS : '') + Math.abs(v).toFixed(d); }
  function thousands(v) { return Number(v).toLocaleString('en-GB'); }
  function safe(name, fn) { try { fn(); } catch (err) { if (window.console) console.error(name, err); } }
  function onResize(node, fn) {
    if ('ResizeObserver' in window) { var w = 0; new ResizeObserver(function () { if (node.clientWidth !== w) { w = node.clientWidth; fn(); } }).observe(node); }
    else window.addEventListener('resize', fn);
  }

  /* button groups: aria-pressed, a callback, and a 'pick' event others can listen to */
  function group(node, onPick) {
    if (!node) return;
    var btns = Array.prototype.slice.call(node.querySelectorAll('button'));
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        btns.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        if (onPick) onPick(b.getAttribute('data-v'));
        node.dispatchEvent(new CustomEvent('pick', { detail: b.getAttribute('data-v') }));
      });
    });
  }

  /* shared tick row under bar and dot charts, laid out on the same grid as the rows */
  function axisRow(ticks, pct, fmt) {
    var wrap = el('div', 'bars axis-wrap');
    var row = el('div', 'bar-row axis', '<div class="nm"></div><div class="tr"></div><div class="vl">0.000</div>');
    ticks.forEach(function (t) { var s = el('span', '', fmt(t)); s.style.left = pct(t) + '%'; row.children[1].appendChild(s); });
    wrap.appendChild(row);
    return wrap;
  }

  /* ---------------------------------------------------------------- diverging range chart */
  function diverging(box, cfg) {
    var d0 = cfg.domain[0], d1 = cfg.domain[1];
    function pct(v) { return (v - d0) / (d1 - d0) * 100; }
    var z = pct(0);
    var rowsEl = el('div', 'dv-rows');
    var zero = el('div', 'dv-zero');
    zero.style.left = 'calc(var(--l) + (100% - var(--l)) * ' + (z / 100) + ')';
    var zl = el('span', '', cfg.zero);
    zero.appendChild(zl);
    var R = cfg.rows.map(function (r) {
      var row = el('div', 'dv-row' + (r.key ? ' key' : ''), '<div class="dv-name">' + r.n + ' <small>' + r.z + '</small><span class="dv-nv"></span></div><div class="dv-track"></div>');
      var tr = row.querySelector('.dv-track');
      cfg.ticks.forEach(function (t) { if (t !== 0) { var g = el('i', 'dv-grid'); g.style.left = pct(t) + '%'; tr.appendChild(g); } });
      var bar = el('div', 'dv-bar' + (r.key ? ' key' : ''));
      var rng = el('div', 'dv-rng' + (r.key ? ' key' : ''));
      var val = el('span', 'dv-val' + (r.key ? ' key' : ''));
      tr.appendChild(bar); tr.appendChild(rng); tr.appendChild(val);
      rowsEl.appendChild(row);
      return { tr: tr, bar: bar, rng: rng, val: val, nv: row.querySelector('.dv-nv'), key: !!r.key };
    });
    rowsEl.appendChild(zero);
    var axis = el('div', 'dv-axis');
    var ticks = el('div', 'dv-ticks');
    axis.appendChild(el('span')); axis.appendChild(ticks);
    cfg.ticks.forEach(function (t) { var s = el('span', '', signed(t, 0) + (t === cfg.ticks[cfg.ticks.length - 1] ? '%' : '')); s.style.left = pct(t) + '%'; ticks.appendChild(s); });
    box.appendChild(rowsEl); box.appendChild(axis);
    if (cfg.legend) {
      box.appendChild(el('div', 'dv-legend', '<span><i></i>All three walls reach at least this</span><span><i class="h"></i>Spread between PTF, EPS and XPS</span>'));
    }
    var cur = null;

    function place() {
      if (!cur) return;
      // on narrow screens the values move under the row names, so no label crosses the datum
      box.classList.toggle('compact', R[0].tr.clientWidth < 330);
      R.forEach(function (o, i) {
        var near = cur[i][0], far = cur[i][1];
        var W = o.tr.clientWidth;
        var fx = pct(far) / 100 * W;
        o.val.classList.remove('ra', 'above');
        var lw = o.val.offsetWidth;
        if (far >= 0) {
          if (fx + 10 + lw <= W) o.val.style.left = (fx + 10) + 'px';
          else { o.val.style.left = fx + 'px'; o.val.classList.add('above', 'ra'); }
        } else {
          if (fx - 10 - lw >= 0) { o.val.style.left = (fx - 10) + 'px'; o.val.classList.add('ra'); }
          else { o.val.style.left = fx + 'px'; o.val.classList.add('above'); }
        }
      });
      // the datum label: to the right of the zero line if it fits, else to the left, else the short text
      var W0 = rowsEl.clientWidth, x0 = zero.offsetLeft;
      var tries = [[cfg.zero, ''], [cfg.zero, 'ra'], [cfg.zs || cfg.zero, ''], [cfg.zs || cfg.zero, 'ra']];
      for (var k = 0; k < tries.length; k++) {
        zl.textContent = tries[k][0];
        zl.className = tries[k][1];
        var w = zl.offsetWidth;
        if (tries[k][1] === '' ? x0 + 8 + w <= W0 : x0 - 8 - w >= -2) return;
      }
      zl.className = 'wrap';
    }

    function set(vals) {
      cur = vals.map(function (p) {
        var a = p[0], b = p[1];
        var near = Math.abs(a) <= Math.abs(b) ? a : b;
        var far = near === a ? b : a;
        return [near, far];
      });
      R.forEach(function (o, i) {
        var near = cur[i][0], far = cur[i][1];
        var pn = pct(near), pf = pct(far);
        o.bar.style.left = Math.min(z, pn) + '%';
        o.bar.style.width = Math.abs(pn - z) + '%';
        o.rng.style.left = Math.min(pn, pf) + '%';
        o.rng.style.width = Math.abs(pf - pn) + '%';
        o.val.textContent = near === far ? signed(far, 1) + '%' : signed(near, 1) + '% to ' + signed(far, 1) + '%';
        o.nv.textContent = o.val.textContent;
      });
      place();
    }

    function intro(vals) {
      if (RM) { set(vals); return; }
      R.forEach(function (o) {
        [o.bar, o.rng].forEach(function (b) { b.style.transition = 'none'; b.style.left = z + '%'; b.style.width = '0%'; });
        o.val.style.transition = 'none'; o.val.style.opacity = '0';
      });
      void rowsEl.offsetWidth;
      var delays = R.map(function (o, i) { return 250 + i * 220 + (o.key ? 420 : 0); });
      R.forEach(function (o, i) {
        [o.bar, o.rng].forEach(function (b) { b.style.transition = ''; b.style.transitionDelay = delays[i] + 'ms'; });
      });
      set(vals);
      void rowsEl.offsetWidth;
      R.forEach(function (o, i) {
        o.val.style.transition = 'opacity 500ms ease ' + (delays[i] + 700) + 'ms';
        o.val.style.opacity = '1';
      });
      setTimeout(function () {
        R.forEach(function (o) { o.bar.style.transitionDelay = ''; o.rng.style.transitionDelay = ''; o.val.style.transition = ''; });
      }, 3200);
    }

    onResize(rowsEl, place);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
    return { set: set, intro: intro };
  }

  /* ---------------------------------------------------------------- dot plot */
  function dots(box, cfg) {
    var d0 = cfg.domain[0], d1 = cfg.domain[1];
    function pct(v) { return (v - d0) / (d1 - d0) * 100; }
    var bars = el('div', 'bars');
    cfg.rows.forEach(function (r) {
      var row = el('div', 'bar-row' + (r.key ? ' key' : ''), '<div class="nm">' + r.n + '</div><div class="tr"></div><div class="vl">' + r.v + '</div>');
      var tr = row.children[1];
      cfg.ticks.forEach(function (t) { var g = el('i', 'gl'); g.style.left = pct(t) + '%'; tr.appendChild(g); });
      r.pts.forEach(function (p) { var d = el('span', 'dot' + (r.key ? ' key' : '') + (r.hollow ? ' hollow' : '')); d.style.left = pct(p) + '%'; tr.appendChild(d); });
      bars.appendChild(row);
    });
    box.appendChild(bars);
    box.appendChild(axisRow(cfg.ticks, pct, function (t) { return t.toFixed(2); }));
  }

  /* ---------------------------------------------------------------- reference lines over bar rows */
  function refLines(bars, refs, pct) {
    var ov = el('div', 'refs');
    bars.appendChild(ov);
    var L = refs.map(function (r) {
      var line = el('i', 'ref'), lab = el('span', 'ref-lab', r[1]);
      ov.appendChild(line); ov.appendChild(lab);
      return { v: r[0], line: line, lab: lab };
    }).sort(function (a, b) { return a.v - b.v; });
    function layout() {
      var tr = bars.querySelector('.bar-row .tr');
      if (!tr) return;
      var left = tr.offsetLeft, W = tr.offsetWidth, LH = 18;
      ov.style.left = left + 'px'; ov.style.width = W + 'px';
      // labels end at their line; levels rise left to right so no line crosses a label
      var level = 0, lastRight = -1e9;
      L.forEach(function (o) {
        var x = pct(o.v) / 100 * W, w = o.lab.offsetWidth;
        var x0 = x - w;
        if (x0 < lastRight + 10) level += 1;
        o.level = level; o.x = x; o.x0 = x0;
        lastRight = x;
      });
      var n = level + 1;
      bars.style.paddingTop = (n * LH + 8) + 'px';
      L.forEach(function (o) {
        var top = (n - 1 - o.level) * LH;
        o.lab.style.left = o.x0 + 'px'; o.lab.style.top = top + 'px';
        o.line.style.left = o.x + 'px'; o.line.style.top = (top + 16) + 'px'; o.line.style.bottom = '0';
      });
    }
    layout();
    onResize(bars, layout);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  }

  /* ---------------------------------------------------------------- horizontal bars */
  function barChart(box, cfg) {
    function pct(v) { return v / cfg.max * 100; }
    var bars = el('div', 'bars');
    cfg.rows.forEach(function (r) {
      var role = r[2] || '';
      var row = el('div', 'bar-row' + (role === 'key' ? ' key' : ''),
        '<div class="nm">' + r[0] + '</div><div class="tr"></div><div class="vl">' + r[3] + (r[4] ? ' <small>' + r[4] + '</small>' : '') + '</div>');
      var tr = row.children[1];
      cfg.ticks.forEach(function (t) { if (t > 0) { var g = el('i', 'gl'); g.style.left = pct(t) + '%'; tr.appendChild(g); } });
      var b = el('i', 'b' + (role ? ' ' + role : ''));
      b.style.width = pct(r[1]) + '%';
      tr.appendChild(b);
      bars.appendChild(row);
    });
    box.appendChild(bars);
    box.appendChild(axisRow(cfg.ticks, pct, function (t) { return t === 0 ? '0' : t.toFixed(cfg.dec || 0); }));
    if (cfg.refs) refLines(bars, cfg.refs, pct);
  }

  /* ---------------------------------------------------------------- targets: band and reading */
  function targets(box, rows) {
    var bars = el('div', 'bars');
    rows.forEach(function (r) {
      function pct(v) { return (v - r.min) / (r.max - r.min) * 100; }
      var sep = r.u === '%' ? '' : ' ';
      var row = el('div', 'bar-row',
        '<div class="nm">' + r.n + ' <small>target ' + thousands(r.lo) + '–' + thousands(r.hi) + sep + r.u + '</small></div><div class="tr"></div><div class="vl">' + thousands(r.v) + sep + r.u + '</div>');
      var tr = row.children[1];
      var band = el('i', 'tg-band'); band.style.left = pct(r.lo) + '%'; band.style.width = (pct(r.hi) - pct(r.lo)) + '%';
      var dot = el('i', 'tg-dot'); dot.style.left = pct(r.v) + '%';
      var mn = el('span', 'tg-mm', thousands(r.min)); mn.style.left = '0';
      var mx = el('span', 'tg-mm', thousands(r.max)); mx.style.right = '0';
      tr.appendChild(band); tr.appendChild(dot); tr.appendChild(mn); tr.appendChild(mx);
      bars.appendChild(row);
    });
    box.appendChild(bars);
  }

  /* ---------------------------------------------------------------- monthly bills, SVG */
  function bills(box, cfg) {
    var host = box.querySelector('.fig-svg');
    function draw() {
      var W = host.clientWidth;
      if (!W) return;
      var narrow = W < 560;
      var H = narrow ? 270 : 320;
      var P = { l: 46, r: narrow ? 48 : 60, t: 30, b: 34 };
      var iw = W - P.l - P.r, ih = H - P.t - P.b;
      function X(i) { return P.l + i * iw / 11; }
      function Y(v) { return P.t + ih - v / 40000 * ih; }
      function path(a) { return a.map(function (v, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(v).toFixed(1); }).join(''); }
      var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="Monthly electricity in 2022 and 2023: 2023 above 2022 from April to December, peaking at 35,626 kWh in July 2023">';
      [0, 10000, 20000, 30000, 40000].forEach(function (v) {
        s += '<line x1="' + P.l + '" x2="' + (W - P.r) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="' + (v ? '#CFCBC0' : '#171C23') + '" stroke-width="' + (v ? 1 : 1.5) + '"/>';
        s += '<text x="' + (P.l - 8) + '" y="' + (Y(v) + 4) + '" text-anchor="end" class="ax">' + (v ? (v / 1000) + 'k' : '0') + '</text>';
      });
      cfg.m.forEach(function (m, i) { if (narrow && i % 2) return; s += '<text x="' + X(i) + '" y="' + (H - 10) + '" text-anchor="middle" class="ax">' + m + '</text>'; });
      // the gap from April, where 2023 crosses above 2022, to December
      var a2 = cfg.y2022, a3 = cfg.y2023;
      var d2 = a3[2] - a2[2], d3 = a3[3] - a2[3];
      var t = -d2 / (d3 - d2), xc = 2 + t, yc = a2[2] + (a2[3] - a2[2]) * t;
      var area = 'M' + (P.l + xc * iw / 11).toFixed(1) + ',' + Y(yc).toFixed(1);
      for (var i = 3; i < 12; i++) area += 'L' + X(i).toFixed(1) + ',' + Y(a3[i]).toFixed(1);
      for (i = 11; i >= 3; i--) area += 'L' + X(i).toFixed(1) + ',' + Y(a2[i]).toFixed(1);
      s += '<path d="' + area + 'Z" fill="#D96B43" fill-opacity=".14"/>';
      s += '<path d="' + path(a2) + '" fill="none" stroke="#87919A" stroke-width="2.5" stroke-linejoin="round"/>';
      s += '<path d="' + path(a3) + '" fill="none" stroke="#D96B43" stroke-width="3" stroke-linejoin="round"/>';
      s += '<text x="' + (X(11) + 10) + '" y="' + (Y(a3[11]) - 3) + '" class="lb" fill="#A94A27">2023</text>';
      s += '<text x="' + (X(11) + 10) + '" y="' + (Y(a2[11]) + 15) + '" class="lb" fill="#5B646D">2022</text>';
      s += '<circle cx="' + X(6) + '" cy="' + Y(a3[6]) + '" r="5" fill="#D96B43"/>';
      s += '<text x="' + X(6) + '" y="' + (Y(a3[6]) - 12) + '" text-anchor="middle" class="an">' + thousands(a3[6]) + ' kWh</text>';
      s += '</svg>';
      host.innerHTML = s;
    }
    draw();
    onResize(host, draw);
  }

  /* ---------------------------------------------------------------- build the charts */
  var open = null, abha = null;
  // charts that start from the datum grow the first time they come into view
  function whenSeen(el, fn) {
    if (!('IntersectionObserver' in window)) { fn(); return; }
    var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); fn(); } }, { threshold: 0.35 });
    io.observe(el);
  }
  safe('open', function () {
    var b = document.getElementById('chart-open');
    if (!b) return;
    open = diverging(b, D.open);
    var vals = D.open.rows.map(function (r) { return r.v; });
    if (RM) open.set(vals); else whenSeen(b, function () { open.intro(vals); });
  });
  safe('abha', function () {
    var b = document.getElementById('chart-abha');
    if (!b) return;
    abha = diverging(b, D.abha);
    if (RM) abha.set(D.abha.modes.cap); else whenSeen(b, function () { abha.intro(D.abha.modes.cap); });
    var title = document.getElementById('abha-title');
    group(document.getElementById('abha-toggle'), function (m) { abha.set(D.abha.modes[m]); title.textContent = D.abha.titles[m]; });
  });
  safe('check', function () {
    var b = document.getElementById('chart-check');
    if (!b) return;
    var c = diverging(b, D.check), vals = D.check.rows.map(function (r) { return r.v; });
    if (RM) c.set(vals); else whenSeen(b, function () { c.intro(vals); });
  });
  safe('lambda', function () { var b = document.getElementById('chart-lambda'); if (b) dots(b, D.lambda); });
  [['chart-u', 'u'], ['chart-heroeui', 'heroEui'], ['chart-sti', 'sti'], ['chart-masar', 'masarEui']].forEach(function (p) {
    safe(p[1], function () { var b = document.getElementById(p[0]); if (b) barChart(b, D[p[1]]); });
  });
  safe('targets', function () { var b = document.getElementById('chart-targets'); if (b) targets(b, D.targets); });
  safe('bills', function () { var b = document.getElementById('chart-bills'); if (b) bills(b, D.bills); });

  /* ---------------------------------------------------------------- patent: clean, cloud, dust */
  safe('patent', function () {
    function g(id) { return document.getElementById(id); }
    var sa = g('pt-sa');
    if (!sa) return;
    var sb = g('pt-sb'), va = g('pt-va'), vb = g('pt-vb'), ptr = g('pt-ptr'), sun = g('pt-sun'), cloud = g('pt-cloud'), da = g('pt-dust-a'), db = g('pt-dust-b'), read = g('pt-read');
    function show(k) {
      var s = D.patent[k];
      sa.style.transform = 'scaleX(' + (s.a / 100) + ')';
      sb.style.transform = 'scaleX(' + (s.b / 100) + ')';
      va.textContent = s.a; vb.textContent = s.b;
      ptr.style.transform = 'translateX(' + ((s.a / s.b - 1) * 1000).toFixed(1) + 'px)';
      sun.style.opacity = s.sun; cloud.style.opacity = s.cloud; da.style.opacity = s.dust; db.style.opacity = s.dust;
      read.innerHTML = s.t;
    }
    group(g('pt-toggle'), show);
  });

  /* ---------------------------------------------------------------- H.E.R.O. discipline layers */
  safe('layers', function () {
    var box = document.getElementById('layers');
    if (!box) return;
    var imgs = Array.prototype.slice.call(box.querySelectorAll('img'));
    var keys = ['arch', 'struct', 'hvac', 'light'];
    var caps = { arch: 'Architecture, sheet A4.', struct: 'Structure, framing plan, sheet A33.', hvac: 'HVAC, sheet A42.', light: 'Lighting, sheet A44.' };
    imgs[0].classList.add('on');
    box.classList.add('ready');
    group(document.getElementById('layer-toggle'), function (k) {
      imgs.forEach(function (im, i) { im.classList.toggle('on', keys[i] === k); });
      document.getElementById('layer-cap').textContent = caps[k];
    });
  });

  /* ---------------------------------------------------------------- museum list and MASAR readout (the 3D listens too) */
  safe('museum', function () {
    var m = document.getElementById('mus-toggle');
    group(m, function (v) { m.classList.toggle('picked', v !== 'all'); });
  });
  safe('heroView', function () { group(document.getElementById('hero-view')); });
  safe('masar', function () {
    var r = document.getElementById('masar-range'), n = document.getElementById('masar-n');
    if (r && n) r.addEventListener('input', function () { n.textContent = r.value; });
  });

  /* ---------------------------------------------------------------- header: progress, current chapter, menu */
  safe('header', function () {
    var prog = document.getElementById('progress'), ticking = false;
    function upd() {
      ticking = false;
      var h = document.documentElement, max = h.scrollHeight - h.clientHeight;
      prog.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, (window.scrollY || h.scrollTop) / max) : 0) + ')';
    }
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(upd); } }, { passive: true });
    upd();

    var links = {};
    Array.prototype.forEach.call(document.querySelectorAll('.nav a'), function (a) { links[a.getAttribute('href').slice(1)] = a; });
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting) return;
          var id = e.target.id.split('-')[0];
          Object.keys(links).forEach(function (k) { if (k === id) links[k].setAttribute('aria-current', 'true'); else links[k].removeAttribute('aria-current'); });
        });
      }, { rootMargin: '-45% 0px -50% 0px' });
      Array.prototype.forEach.call(document.querySelectorAll('main section[id]'), function (s) { io.observe(s); });
    }

    var sheet = document.getElementById('sheet'), mb = document.getElementById('menuBtn'), mc = document.getElementById('menuClose');
    function setSheet(o, focus) {
      sheet.hidden = !o;
      mb.setAttribute('aria-expanded', String(o));
      document.documentElement.style.overflow = o ? 'hidden' : '';
      if (focus) (o ? mc : mb).focus();
    }
    mb.addEventListener('click', function () { setSheet(true, true); });
    mc.addEventListener('click', function () { setSheet(false, true); });
    Array.prototype.forEach.call(sheet.querySelectorAll('a'), function (a) { a.addEventListener('click', function () { setSheet(false, false); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheet.hidden) setSheet(false, true); });
  });
})();
