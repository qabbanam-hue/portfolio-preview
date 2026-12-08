// Three 3D models drawn from my traced sheets: the H.E.R.O. hospital structure, the museum's five
// long-span systems, and the MASAR tower level by level. three.js loads only when a model nears the
// screen; frames are drawn on demand, and nothing moves unless the reader asks.

const stages = Array.from(document.querySelectorAll('.stage[data-scene]'));
const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const COARSE = window.matchMedia('(pointer: coarse)').matches;
let T = null;
let Orbit = null;

async function lib() {
  if (!T) {
    T = await import('../vendor/three.module.min.js');
    Orbit = (await import('../vendor/OrbitControls.js')).OrbitControls;
  }
}

async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return r.json();
}

function tween(obj, to, dur, onUpdate) {
  if (RM || !window.gsap) { Object.assign(obj, to); onUpdate(); return; }
  window.gsap.to(obj, { ...to, duration: dur, ease: 'power2.inOut', overwrite: true, onUpdate });
}

function fail(stage, text) {
  let m = stage.querySelector('.msg');
  if (!m) { m = document.createElement('div'); m.className = 'msg'; stage.appendChild(m); }
  m.textContent = text || 'The 3D view could not start in this browser. The drawings on this page show the same structure.';
}

// a flat outline [[x, z], ...] extruded downwards: top face at y = 0, bottom at y = -t
function slabGeo(outer, holes, t) {
  const sh = new T.Shape(outer.map(([x, z]) => new T.Vector2(x, z)));
  (holes || []).forEach((h) => sh.holes.push(new T.Path(h.map(([x, z]) => new T.Vector2(x, z)))));
  const g = new T.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false, curveSegments: 4 });
  g.rotateX(Math.PI / 2);
  return g;
}

function segMatrix(a, b, r, m4) {
  const A = new T.Vector3(a[0], a[1], a[2]);
  const B = new T.Vector3(b[0], b[1], b[2]);
  const d = new T.Vector3().subVectors(B, A);
  const L = d.length() || 0.001;
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
  m4.compose(A.add(B).multiplyScalar(0.5), q, new T.Vector3(r, L, r));
}

// ------------------------------------------------------------------ one stage: renderer, camera, controls
function setup(stage, opts) {
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  } catch (e) {
    fail(stage);
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x11161c, 1);
  const cv = renderer.domElement;
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', opts.label);
  const msg = stage.querySelector('.msg');
  if (msg) msg.remove();
  stage.prepend(cv);

  const scene = new T.Scene();
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, -5000, 5000);
  scene.add(new T.HemisphereLight(0xffffff, 0x2a313b, 2.0));
  const sun = new T.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-0.55, 1, 0.75);
  scene.add(sun);

  const controls = new Orbit(cam, cv);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = false;
  controls.rotateSpeed = 0.65;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;

  let S = 50;
  let raf = 0;
  let shown = false;
  const render = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      renderer.render(scene, cam);
      if (!shown) { shown = true; cv.classList.add('ready'); }
    });
  };
  controls.addEventListener('change', render);

  function frame() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const a = w / h;
    cam.left = -S * a; cam.right = S * a; cam.top = S; cam.bottom = -S;
    cam.updateProjectionMatrix();
    render();
  }

  const home = { az: opts.az, el: opts.el, target: new T.Vector3() };
  function aim(target) {
    const dir = new T.Vector3(Math.cos(home.el) * Math.sin(home.az), Math.sin(home.el), Math.cos(home.el) * Math.cos(home.az));
    controls.target.copy(target);
    cam.position.copy(target).addScaledVector(dir, 1000);
    cam.lookAt(target);
    controls.update();
  }
  // fit the half-height so the box fills the frame from the home direction
  function fit(box3, margin) {
    const c = box3.getCenter(new T.Vector3());
    home.target.copy(c);
    aim(c);
    cam.updateMatrixWorld();
    const right = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    const up = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    let mx = 0, my = 0;
    for (const x of [box3.min.x, box3.max.x]) for (const y of [box3.min.y, box3.max.y]) for (const z of [box3.min.z, box3.max.z]) {
      const v = new T.Vector3(x, y, z).sub(c);
      mx = Math.max(mx, Math.abs(v.dot(right)));
      my = Math.max(my, Math.abs(v.dot(up)));
    }
    const a = (stage.clientWidth || 16) / (stage.clientHeight || 10);
    S = Math.max(my, mx / a) * (margin || 1.08);
    frame();
  }
  function setTarget(x, y, z) {
    const d = new T.Vector3(x, y, z).sub(controls.target);
    controls.target.add(d);
    cam.position.add(d);
    controls.update();
  }
  function setZoom(z) { cam.zoom = z; cam.updateProjectionMatrix(); }

  // controls: a mouse drags straight away; on touch screens the page keeps scrolling until "Rotate model"
  const hint = document.createElement('div');
  hint.className = 'hint';
  const mkBtn = (text, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.addEventListener('click', fn); hint.appendChild(b); return b; };
  if (COARSE) {
    controls.enabled = false;
    cv.style.touchAction = 'pan-y';
    const rot = mkBtn('Rotate model', () => {
      const on = !controls.enabled;
      controls.enabled = on;
      stage.classList.toggle('live', on);
      cv.style.touchAction = on ? 'none' : 'pan-y';
      rot.textContent = on ? 'Done' : 'Rotate model';
      rot.setAttribute('aria-pressed', String(on));
    });
    rot.setAttribute('aria-pressed', 'false');
  }
  const api = { T, scene, cam, controls, renderer, render, frame, fit, setTarget, setZoom, home, onReset: null };
  mkBtn('Reset view', () => {
    const t = controls.target.clone();
    aim(t);
    if (api.onReset) api.onReset();
    render();
  });
  stage.appendChild(hint);

  if ('ResizeObserver' in window) new ResizeObserver(frame).observe(stage);
  else window.addEventListener('resize', frame);
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail(stage, 'The 3D view was paused by the browser. Reload the page to see it again.'); });
  return api;
}

// ------------------------------------------------------------------ H.E.R.O.: four storeys and the dome
async function hero(stage) {
  const data = await getJSON('data/hero.json');
  const V = setup(stage, { az: -0.62, el: 0.56, label: 'Schematic 3D model of the H.E.R.O. hospital structure: four flat slabs with drop panels on their columns, and the dome of 18 ribs' });
  if (!V) return;
  const [x0, x1, z0, z1] = data.bounds;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const root = new T.Group();
  root.position.set(-cx, 0, -cz);
  V.scene.add(root);

  const M = {
    slab: new T.MeshLambertMaterial({ color: 0xe9e6de, side: T.DoubleSide, transparent: true }),
    col: new T.MeshLambertMaterial({ color: 0x8a939d, transparent: true }),
    drop: new T.MeshLambertMaterial({ color: 0x7d9be6, transparent: true }),
    mark: new T.MeshBasicMaterial({ color: 0x7d9be6, transparent: true, opacity: 0.8, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    edge: new T.LineBasicMaterial({ color: 0x11161c, transparent: true, opacity: 0.6 }),
    rib: new T.MeshLambertMaterial({ color: 0xd96b43, transparent: true }),
  };
  const box = new T.BoxGeometry(1, 1, 1);
  const plane = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const m4 = new T.Matrix4(), q0 = new T.Quaternion(), P = new T.Vector3(), Sc = new T.Vector3();

  const storeys = data.storeys.map((s) => {
    const g = new T.Group();
    s.outlines.forEach((o, k) => {
      const geo = slabGeo(o, k === 0 ? s.holes : [], s.t);
      geo.translate(0, s.level, 0);
      g.add(new T.Mesh(geo, M.slab));
      g.add(new T.LineSegments(new T.EdgesGeometry(geo, 30), M.edge));
    });
    const hcol = s.to - s.t - s.from;
    const ic = new T.InstancedMesh(box, M.col, s.columns.length);
    s.columns.forEach(([x, z, w, d], j) => { m4.compose(P.set(x, s.from + hcol / 2, z), q0, Sc.set(w, hcol, d)); ic.setMatrixAt(j, m4); });
    g.add(ic);
    const dr = s.drops.filter((d) => d[4] > s.t + 0.004);
    if (dr.length) {
      const below = new T.InstancedMesh(box, M.drop, dr.length);
      const marks = new T.InstancedMesh(plane, M.mark, dr.length);
      dr.forEach(([a, b, c, e, td], j) => {
        const hh = td - s.t;
        m4.compose(P.set((a + c) / 2, s.level - s.t - hh / 2, (b + e) / 2), q0, Sc.set(c - a, hh, e - b));
        below.setMatrixAt(j, m4);
        m4.compose(P.set((a + c) / 2, s.level + 0.02, (b + e) / 2), q0, Sc.set(c - a, 1, e - b));
        marks.setMatrixAt(j, m4);
      });
      marks.renderOrder = 5;
      g.add(below, marks);
    }
    root.add(g);
    return g;
  });

  // the dome: 18 radial ribs, 200 mm wide and 1600 mm deep, legs to the hall floor, arched over the 14.4 m span
  const dm = data.dome;
  const ro = dm.R + dm.d / 2, ri = dm.R - dm.d / 2, N = 28;
  const pts = [new T.Vector2(ri, dm.base), new T.Vector2(ro, dm.base), new T.Vector2(ro, dm.spring)];
  for (let k = 1; k <= N; k++) { const a = (k / N) * Math.PI / 2; pts.push(new T.Vector2(ro * Math.cos(a), dm.spring + ro * Math.sin(a))); }
  for (let k = N; k >= 0; k--) { const a = (k / N) * Math.PI / 2; pts.push(new T.Vector2(Math.max(ri * Math.cos(a), 0), dm.spring + ri * Math.sin(a))); }
  const ribGeo = new T.ExtrudeGeometry(new T.Shape(pts), { depth: dm.w, bevelEnabled: false });
  ribGeo.translate(0, 0, -dm.w / 2);
  const dome = new T.Group();
  dome.position.set(dm.cx, 0, dm.cz);
  for (let k = 0; k < dm.ribs; k++) { const m = new T.Mesh(ribGeo, M.rib); m.rotation.y = (k * 2 * Math.PI) / dm.ribs; dome.add(m); }
  root.add(dome);

  const bb = new T.Box3().setFromObject(root);
  V.fit(bb, 1.02);
  const c0 = V.home.target.clone();
  const GAP = 8;
  const st = { gap: 0, ghost: 1, dome: 1, zoom: 1, tx: c0.x, ty: c0.y, tz: c0.z };
  const domeC = new T.Vector3(dm.cx - cx, (dm.base + dm.spring + dm.R) / 2 + 1, dm.cz - cz);
  const views = {
    whole: { gap: 0, ghost: 1, dome: 1, zoom: 1, tx: c0.x, ty: c0.y, tz: c0.z },
    apart: { gap: GAP, ghost: 1, dome: 0, zoom: 0.74, tx: c0.x, ty: c0.y + 1.5 * GAP, tz: c0.z },
    dome: { gap: 0, ghost: 0.1, dome: 1, zoom: 2.5, tx: domeC.x, ty: domeC.y, tz: domeC.z },
  };
  function apply() {
    storeys.forEach((g, i) => { g.position.y = i * st.gap; });
    ['slab', 'col', 'drop'].forEach((k) => { M[k].opacity = st.ghost; M[k].depthWrite = st.ghost > 0.6; });
    M.mark.opacity = 0.8 * st.ghost;
    M.edge.opacity = 0.6 * st.ghost;
    M.rib.opacity = st.dome;
    dome.visible = st.dome > 0.02;
    V.setZoom(st.zoom);
    V.setTarget(st.tx, st.ty, st.tz);
    V.render();
  }
  let current = 'whole';
  const ctl = document.getElementById('hero-view');
  if (ctl) ctl.addEventListener('pick', (e) => { current = e.detail; tween(st, views[current], 0.8, apply); });
  // on desktop the scroll plays the sequence: assembled, floors apart, then the dome
  const mix = (a, b, t) => { const o = {}; Object.keys(a).forEach((k) => { o[k] = a[k] + (b[k] - a[k]) * t; }); return o; };
  const ease = (t) => t * t * (3 - 2 * t);
  function setProgress(p) {
    let s;
    if (p < 0.4) s = mix(views.whole, views.apart, ease(p / 0.4));
    else if (p < 0.58) s = views.apart;
    else if (p < 0.95) s = mix(views.apart, views.dome, ease((p - 0.58) / 0.37));
    else s = views.dome;
    current = p < 0.28 ? 'whole' : p < 0.76 ? 'apart' : 'dome';
    if (window.gsap) window.gsap.killTweensOf(st);
    Object.assign(st, s);
    apply();
  }
  window.addEventListener('scene:progress', (e) => { if (e.detail && e.detail.scene === 'hero') setProgress(e.detail.p); });
  V.onReset = () => { Object.assign(st, views[current]); apply(); };
  if (window.__seqP && typeof window.__seqP.hero === 'number') setProgress(window.__seqP.hero);
  else apply();
}

// ------------------------------------------------------------------ Museum: five systems
async function museum(stage) {
  const d = await getJSON('data/museum.json');
  const V = setup(stage, { az: 2.55, el: 0.62, label: 'Schematic 3D model of the museum structure: space frames, Pratt trusses, the rigid steel frame, tension cables and concrete cores' });
  if (!V) return;
  const xs = [], zs = [];
  d.floors.forEach((f) => f.outline.forEach(([x, z]) => { xs.push(x); zs.push(z); }));
  d.cores.forEach((c) => c.outline.forEach(([x, z]) => { xs.push(x); zs.push(z); }));
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const root = new T.Group();
  root.position.set(-cx, 0, -cz);
  V.scene.add(root);

  const sys = {};
  const mk = (key, mat, base, noDepth) => {
    mat.transparent = true;
    mat.opacity = base;
    mat.userData = { base, noDepth: !!noDepth };
    if (noDepth) mat.depthWrite = false;
    (sys[key] = sys[key] || []).push(mat);
    return mat;
  };
  const m4 = new T.Matrix4();
  const cyl = new T.CylinderGeometry(1, 1, 1, 10);
  const inst = (segs, r, mat) => {
    const im = new T.InstancedMesh(cyl, mat, segs.length);
    segs.forEach((s, j) => { segMatrix(s.slice(0, 3), s.slice(3, 6), r, m4); im.setMatrixAt(j, m4); });
    root.add(im);
    return im;
  };
  const edgeMat = (key, base) => mk(key, new T.LineBasicMaterial({ color: 0x0b0f14 }), base);

  // context: floors, rafts and the columns no sheet assigns to one system
  const mFloor = mk('neutral', new T.MeshLambertMaterial({ color: 0x46515e, side: T.DoubleSide }), 1);
  const mRaft = mk('neutral', new T.MeshLambertMaterial({ color: 0x5a6572 }), 1);
  const mCol = mk('neutral', new T.MeshLambertMaterial({ color: 0x7c8794 }), 1);
  const eN = edgeMat('neutral', 0.55);
  d.floors.forEach((f) => { const g = slabGeo(f.outline, [], 0.2); g.translate(0, f.y, 0); root.add(new T.Mesh(g, mFloor)); root.add(new T.LineSegments(new T.EdgesGeometry(g, 30), eN)); });
  d.foundations.forEach((f) => { const g = slabGeo(f.outline, [], f.t); g.translate(0, f.y, 0); root.add(new T.Mesh(g, mRaft)); });
  inst(d.columns, 0.25, mCol);

  // concrete cores
  const mCore = mk('core', new T.MeshLambertMaterial({ color: 0xa3acb6 }), 1);
  const eC = edgeMat('core', 0.5);
  d.cores.forEach((c) => { const g = slabGeo(c.outline, [], c.y1 - c.y0); g.translate(0, c.y1, 0); root.add(new T.Mesh(g, mCore)); root.add(new T.LineSegments(new T.EdgesGeometry(g, 30), eC)); });

  // rigid steel frame: beams and the columns that stand in it
  const mFrame = mk('frame', new T.MeshLambertMaterial({ color: 0xf2f0e9 }), 1);
  inst(d.steel, 0.32, mFrame);
  inst(d.frame_columns, 0.32, mFrame);

  // tension cables
  const mCable = mk('cable', new T.MeshBasicMaterial({ color: 0xe8c46a }), 1);
  inst(d.cables, 0.16, mCable);

  // flat Pratt trusses: the 3 m band under each top chord, and the two chords
  const tp = [];
  const quad = (a, b, c, e) => { tp.push(...a, ...b, ...c, ...a, ...c, ...e); };
  const chords = [];
  d.trusses.forEach((t) => {
    const [ax, ay, az, bx, by, bz, dep] = t;
    quad([ax, ay, az], [bx, by, bz], [bx, by - dep, bz], [ax, ay - dep, az]);
    chords.push([ax, ay, az, bx, by, bz], [ax, ay - dep, az, bx, by - dep, bz]);
  });
  const tg = new T.BufferGeometry();
  tg.setAttribute('position', new T.Float32BufferAttribute(tp, 3));
  root.add(new T.Mesh(tg, mk('truss', new T.MeshBasicMaterial({ color: 0xd96b43, side: T.DoubleSide }), 0.42, true)));
  inst(chords, 0.16, mk('truss', new T.MeshLambertMaterial({ color: 0xd96b43 }), 1));

  // space frames: the roof patches with their 4 m depth hanging below
  const sp = [], sl = [];
  d.spaceframes.forEach((poly) => {
    const contour = poly.map(([x, , z]) => new T.Vector2(x, z));
    const tris = T.ShapeUtils.triangulateShape(contour, []);
    const top = poly.map(([x, y, z]) => [x, y, z]);
    const bot = poly.map(([x, y, z]) => [x, y - 4.0, z]);
    tris.forEach(([a, b, c]) => { sp.push(...top[a], ...top[b], ...top[c], ...bot[a], ...bot[b], ...bot[c]); });
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      sp.push(...top[i], ...top[j], ...bot[j], ...top[i], ...bot[j], ...bot[i]);
      sl.push(...top[i], ...top[j], ...bot[i], ...bot[j], ...top[i], ...bot[i]);
    }
  });
  const sg = new T.BufferGeometry();
  sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3));
  root.add(new T.Mesh(sg, mk('space', new T.MeshBasicMaterial({ color: 0x7d9be6, side: T.DoubleSide }), 0.3, true)));
  const lg = new T.BufferGeometry();
  lg.setAttribute('position', new T.Float32BufferAttribute(sl, 3));
  root.add(new T.LineSegments(lg, mk('space', new T.LineBasicMaterial({ color: 0x9db4ee }), 1)));

  const bb = new T.Box3().setFromObject(root);
  V.fit(bb, 1.0);

  let current = 'all';
  function show(k, animate) {
    Object.keys(sys).forEach((key) => {
      const f = k === 'all' ? 1 : key === k ? 1 : key === 'neutral' ? 0.3 : 0.07;
      sys[key].forEach((m) => {
        const to = m.userData.base * f;
        if (!m.userData.noDepth) m.depthWrite = f > 0.5;
        if (animate && !RM && window.gsap) window.gsap.to(m, { opacity: to, duration: 0.6, ease: 'power2.out', overwrite: true, onUpdate: V.render });
        else m.opacity = to;
      });
    });
    V.render();
  }
  const ctl = document.getElementById('mus-toggle');
  if (ctl) ctl.addEventListener('pick', (e) => { current = e.detail; show(current, true); });
  show('all', false);
}

// ------------------------------------------------------------------ MASAR: the tower, level by level
async function masar(stage) {
  const d = await getJSON('data/masar.json');
  const V = setup(stage, { az: -0.72, el: 0.36, label: 'Schematic 3D model of the MASAR tower: 20 flat-plate levels, the cores and blade walls, and the columns coloured by size' });
  if (!V) return;
  const xs = d.outline.map((p) => p[0]), zs = d.outline.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const root = new T.Group();
  root.position.set(-cx, 0, -cz);
  V.scene.add(root);

  const mSlab = new T.MeshLambertMaterial({ color: 0xe9e6de, side: T.DoubleSide });
  const mEdge = new T.LineBasicMaterial({ color: 0x11161c, transparent: true, opacity: 0.6 });
  const mCore = new T.MeshLambertMaterial({ color: 0xc9c7bf });
  const sgeo = slabGeo(d.outline, [], d.t);
  const sedge = new T.EdgesGeometry(sgeo, 30);
  const slabs = d.levels.map((y) => { const g = new T.Group(); g.add(new T.Mesh(sgeo, mSlab), new T.LineSegments(sedge, mEdge)); g.position.y = y; root.add(g); return g; });

  // cores and blade walls are drawn one unit tall and stretched to the level shown
  const coreG = new T.Group();
  d.cores.forEach((c) => { const g = slabGeo(c.outer, c.holes, 1); g.translate(0, 1, 0); coreG.add(new T.Mesh(g, mCore), new T.LineSegments(new T.EdgesGeometry(g, 30), mEdge)); });
  root.add(coreG);
  const wallG = new T.Group();
  d.walls.forEach(([a, b, c, e]) => { const g = new T.BoxGeometry(c - a, 1, e - b); g.translate((a + c) / 2, 0.5, (b + e) / 2); wallG.add(new T.Mesh(g, mCore), new T.LineSegments(new T.EdgesGeometry(g), mEdge)); });
  root.add(wallG);

  // columns storey by storey, at the size the schedule gives each type on that floor
  const CLS = { '1200 × 1200': 0x315ccb, '1200 × 900': 0x7d9be6, '1200 × 750': 0xb9c8ee };
  const OTHER = 0x8a939d;
  const ranges = {};
  Object.entries(d.types).forEach(([ty, list]) => {
    ranges[ty] = list.map(([fl, size]) => {
      const m = String(fl).match(/(\d+)\s*-\s*(\d+)/);
      return m ? { lo: +m[1], hi: +m[2], size } : { lo: +fl, hi: +fl + 1, size };
    });
  });
  const sizeAt = (ty, k) => { const r = (ranges[ty] || []).find((q) => k >= q.lo && k < q.hi); return r ? r.size : null; };
  const foot = (col, size) => {
    const [ty, x, z, w, dd] = col;
    const [A, B] = size.split('×').map((s) => parseFloat(s) / 1000);
    if (ty === 'C1') { const zf = z - dd / 2; return [x, zf + B / 2, w, B]; } // keeps its x range and its face towards grid 1
    const big = Math.max(A, B), small = Math.min(A, B);
    return w >= dd ? [x, z, big, small] : [x, z, small, big];
  };
  const box = new T.BoxGeometry(1, 1, 1);
  const mats = {};
  const matFor = (c) => (mats[c] = mats[c] || new T.MeshLambertMaterial({ color: c }));
  const m4 = new T.Matrix4(), q0 = new T.Quaternion(), P = new T.Vector3(), Sc = new T.Vector3();
  const storeys = [];
  for (let k = 1; k < d.levels.length; k++) {
    const yb = d.levels[k - 1], yt = d.levels[k] - d.t, h = yt - yb;
    const byCol = new Map();
    d.columns.forEach((col) => {
      const size = sizeAt(col[0], k);
      if (!size) return;
      const c = CLS[size] !== undefined ? CLS[size] : OTHER;
      if (!byCol.has(c)) byCol.set(c, []);
      byCol.get(c).push(foot(col, size));
    });
    const g = new T.Group();
    byCol.forEach((list, c) => {
      const im = new T.InstancedMesh(box, matFor(c), list.length);
      list.forEach(([x, z, w, dd], j) => { m4.compose(P.set(x, yb + h / 2, z), q0, Sc.set(w, h, dd)); im.setMatrixAt(j, m4); });
      g.add(im);
    });
    root.add(g);
    storeys.push(g);
  }

  let shownN = d.levels.length;
  function show(n) {
    // a newly added level settles onto its columns
    if (n > shownN && window.gsap && !RM) {
      for (let i = shownN; i < n; i++) {
        const g = slabs[i];
        g.position.y = d.levels[i] + 2.2;
        window.gsap.to(g.position, { y: d.levels[i], duration: 0.45, ease: 'power3.out', overwrite: true, onUpdate: V.render });
      }
    } else if (n < shownN) {
      for (let i = n; i < shownN; i++) slabs[i].position.y = d.levels[i];
    }
    shownN = n;
    slabs.forEach((g, i) => { g.visible = i < n; });
    storeys.forEach((g, i) => { g.visible = i < n - 1; });
    const top = n >= d.levels.length ? d.core_top : d.levels[n - 1];
    coreG.scale.y = Math.max(top, 0.01);
    coreG.visible = top > 0.05;
    wallG.scale.y = Math.max(d.levels[n - 1], 0.01);
    wallG.visible = d.levels[n - 1] > 0.05;
    V.render();
  }
  show(d.levels.length);
  const bb = new T.Box3().setFromObject(root);
  V.fit(bb, 1.04);
  const range = document.getElementById('masar-range');
  if (range) {
    range.max = String(d.levels.length);
    range.addEventListener('input', () => show(+range.value));
    show(+range.value);
  }
}

const SCENES = { hero, museum, masar };

async function start(stage) {
  try {
    await lib();
    await SCENES[stage.dataset.scene](stage);
  } catch (err) {
    if (window.console) console.error(err);
    fail(stage);
  }
}

if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((es) => {
    es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); start(e.target); } });
  }, { rootMargin: '700px 0px' });
  stages.forEach((s) => io.observe(s));
} else {
  stages.forEach(start);
}
