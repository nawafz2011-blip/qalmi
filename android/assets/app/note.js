{
const Q = window.QalamiApp, K = window.QalamiKit, $ = id => document.getElementById(id);
const id = new URLSearchParams(location.search).get('id');
const U = 1000;                       // a page is 1000 units wide; ink is stored in these units
const GAP = 18;
const ar = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
let meta = null;
try { meta = JSON.parse(Q.meta(id)); } catch (e) {}
let ink = {};
try { ink = JSON.parse(Q.loadInk(id)) || {}; } catch (e) {}

let prefs = K.loadPrefs();
const S = { eye: true, tool: 'pen', shape: 'line', color: prefs.recent[0] || '#111111', hlColor: '#facc15',
  pen: false, undo: [], redo: [], cur: null, curPage: -1, pid: null, er: null };
let pdf = null, ratio = 1.4142, N = 1, W = 0, H = 0, pages = [];
const widthOf = t => prefs.w[t === 'shape' ? 'shape' : t] || 3;
const colorOf = () => S.tool === 'hl' ? S.hlColor : S.color;

// ---------- toast ----------
let tt = 0;
function say(t) { const e = $('toast'); e.textContent = t; e.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('show'), 1400); }

// ---------- saving ----------
let st = 0;
function saveNow() { clearTimeout(st); st = 0; try { Q.saveInk(id, JSON.stringify(ink)); } catch (e) {} }
function save() { clearTimeout(st); st = setTimeout(saveNow, 700); }
window.qalamiFlush = saveNow;
window.addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });

// ---------- toolbar ----------
const style = document.createElement('style'); style.textContent = K.css; document.head.appendChild(style);
const bar = $('bar'), NS = 'http://www.w3.org/2000/svg';
const ICON = {
  back: 'M15 6l-6 6 6 6',
  eyeO: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6z',
  eyeC: 'M3 10c2.5 3.5 5.5 5 9 5s6.5-1.5 9-5M6 13.5l-2 2.5M12 15v3M18 13.5l2 2.5',
  pen: 'M4 20l4-1L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4z',
  hl: 'M9 14l-4 6h6l1.5-2.5M9 14l3.5 3.5 8.5-8.5-3.5-3.5L9 14z',
  eraser: 'M7 20h13M5.6 15.4l9-9a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8L12 19H8.2l-2.6-2.6a1 1 0 0 1 0-1z',
  line: 'M5 19L19 5', rect: 'M4 6h16v12H4z', ellipse: 'M12 5c4.4 0 8 3.1 8 7s-3.6 7-8 7-8-3.1-8-7 3.6-7 8-7z', arrow: 'M5 19L19 5M10 5h9v9',
  text: 'M5 6V4h14v2M12 4v16M9 20h6',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  add: 'M6 3h9l4 4v14H6zM12 10v7M8.5 13.5h7',
  swap: 'M7 7h13l-3-3M17 17H4l3 3'
};
function btn(label, icon, fn, par) {
  const b = document.createElement('button');
  b.type = 'button'; b.title = label; b.setAttribute('aria-label', label);
  if (icon) {
    const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24');
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', icon); s.appendChild(p); b.appendChild(s); b.path = p;
  }
  b.addEventListener('click', fn); (par || bar).appendChild(b); return b;
}
const sep = () => bar.appendChild(document.createElement('hr'));
btn('رجوع لملاحظاتي', ICON.back, () => { saveNow(); Q.home(); });
const eyeB = btn('العين: تصفح أو كتابة', ICON.eyeO, () => setEye(!S.eye, true)); eyeB.classList.add('eye');
sep();
const tools = {
  pen: btn('قلم', ICON.pen, () => setTool('pen')),
  hl: btn('هايلايتر', ICON.hl, () => setTool('hl')),
  eraser: btn('ممحاة', ICON.eraser, () => setTool('eraser')),
  shape: btn('أشكال: اضغط مرة ثانية تغيّر الشكل', ICON.line, () => {
    if (S.tool === 'shape') { const o = ['line', 'arrow', 'rect', 'ellipse']; S.shape = o[(o.indexOf(S.shape) + 1) % o.length]; say({ line: 'خط مستقيم', arrow: 'سهم', rect: 'مستطيل', ellipse: 'دائرة' }[S.shape]); }
    setTool('shape');
  }),
  text: btn('نص بالكيبورد', ICON.text, () => setTool('text'))
};
sep();
const colorB = btn('اللون والسمك', null, () => panel.toggle(bar.classList.contains('r')));
const colorDot = document.createElement('span'); colorDot.className = 'sw'; colorB.appendChild(colorDot);
const quick = document.createElement('div'); quick.style.cssText = 'display:flex;flex-direction:column;gap:3px'; bar.appendChild(quick);
sep();
btn('تراجع', ICON.undo, undo);
btn('إعادة', ICON.redo, redo);
let clrT = 0;
const clrB = btn('مسح الصفحة', ICON.trash, () => {
  if (clrT) { clearTimeout(clrT); clrT = 0; clrB.classList.remove('danger'); const p = currentPage(); if ((ink[p] || []).length) { record(p); ink[p] = []; drawInk(p); save(); } say('انمسحت الصفحة ' + ar(p + 1)); return; }
  clrB.classList.add('danger'); say('اضغط مرة ثانية عشان تمسح هذي الصفحة'); clrT = setTimeout(() => { clrT = 0; clrB.classList.remove('danger'); }, 2500);
});
btn('نقل الشريط للجهة الثانية', ICON.swap, () => { bar.classList.toggle('r'); if (panel.isOpen()) panel.open(bar.classList.contains('r')); });

const panel = K.panel(document.body, {
  get: () => ({ color: colorOf(), width: widthOf(S.tool === 'eraser' ? 'pen' : S.tool), tool: S.tool }),
  setColor: c => { if (S.tool === 'hl') S.hlColor = c; else { S.color = c; if (S.tool === 'eraser') S.tool = 'pen'; } if (S.eye) setEye(false, true); ui(); },
  setWidth: w => { prefs.w[S.tool === 'eraser' ? 'pen' : S.tool] = w; ui(); }
});
document.addEventListener('pointerdown', e => { if (panel.isOpen() && !bar.contains(e.target) && !panel.el.contains(e.target)) { panel.close(); e.stopPropagation(); e.preventDefault(); } }, true);

function setEye(open, tell) {
  S.eye = open; document.body.classList.toggle('write', !open);
  eyeB.path.setAttribute('d', open ? ICON.eyeO : ICON.eyeC); eyeB.classList.toggle('w', !open);
  if (tell) say(open ? 'وضع التصفح' : 'وضع الكتابة');
}
function setTool(t) {
  commitText();
  S.tool = t;
  if (S.eye) setEye(false, true);
  ui();
}
function ui() {
  prefs = panel.prefs();
  for (const k in tools) tools[k].classList.toggle('on', S.tool === k);
  tools.shape.path.setAttribute('d', ICON[S.shape]);
  colorDot.style.background = colorOf();
  quick.textContent = '';
  prefs.recent.slice(0, 4).forEach(c => {
    const b = btn('لون', null, () => { panel.setColorFromQuick(c); }, quick);
    const d = document.createElement('span'); d.className = 'sw'; d.style.background = c; b.appendChild(d);
    b.classList.toggle('sel', c === colorOf());
  });
}
panel.setColorFromQuick = c => { if (S.tool === 'hl') S.hlColor = c; else { S.color = c; if (S.tool === 'eraser') S.tool = 'pen'; } if (S.eye) setEye(false, true); ui(); };

// ---------- paper and pages ----------
function drawPaper(ctx, w, h) {
  const k = w / U, paper = meta.paper || 'lined';
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  if (paper === 'lined') {
    ctx.strokeStyle = '#c9d7f0'; ctx.lineWidth = Math.max(1, 1.2 * k);
    for (let y = 110; y < h / k - 30; y += 34) { ctx.beginPath(); ctx.moveTo(0, y * k); ctx.lineTo(w, y * k); ctx.stroke(); }
    ctx.strokeStyle = '#f0a0a6'; ctx.beginPath(); ctx.moveTo((U - 90) * k, 0); ctx.lineTo((U - 90) * k, h); ctx.stroke();
  } else if (paper === 'grid') {
    ctx.strokeStyle = '#dbe4f5'; ctx.lineWidth = Math.max(1, k);
    for (let x = 25; x < U; x += 25) { ctx.beginPath(); ctx.moveTo(x * k, 0); ctx.lineTo(x * k, h); ctx.stroke(); }
    for (let y = 25; y < h / k; y += 25) { ctx.beginPath(); ctx.moveTo(0, y * k); ctx.lineTo(w, y * k); ctx.stroke(); }
  } else if (paper === 'dots') {
    ctx.fillStyle = '#b3c2e0';
    for (let x = 25; x < U; x += 25) for (let y = 25; y < h / k; y += 25) { ctx.beginPath(); ctx.arc(x * k, y * k, Math.max(1, 1.7 * k), 0, 7); ctx.fill(); }
  }
}

function layout() {
  W = Math.min(window.innerWidth - 24, 1100);
  H = Math.round(W * ratio);
  for (const p of pages) { p.el.style.width = W + 'px'; p.el.style.height = H + 'px'; if (p.mounted) unmount(p); }
  observeAll();
}

function makePage(i) {
  const el = document.createElement('div');
  el.className = 'page'; el.dataset.i = i;
  el.style.width = W + 'px'; el.style.height = H + 'px';
  const n = document.createElement('span'); n.className = 'num'; n.textContent = ar(i + 1); el.appendChild(n);
  const p = { i, el, mounted: false, bg: null, ink: null, task: null };
  pages.push(p);
  $('pages').appendChild(el);
  if (io) io.observe(el);
  return p;
}

let io = null;
function observeAll() {
  if (io) io.disconnect();
  io = new IntersectionObserver(es => {
    for (const e of es) { const p = pages[+e.target.dataset.i]; if (!p) continue; if (e.isIntersecting) mount(p); else unmount(p); }
  }, { rootMargin: '120% 0px' });
  pages.forEach(p => io.observe(p.el));
}

function canvasScale() { return Math.min(window.devicePixelRatio || 1, 1800 / W); }

function mount(p) {
  if (p.mounted) return;
  p.mounted = true;
  const k = canvasScale(), cw = Math.round(W * k), ch = Math.round(H * k);
  p.bg = document.createElement('canvas'); p.bg.width = cw; p.bg.height = ch;
  p.ink = document.createElement('canvas'); p.ink.width = cw; p.ink.height = ch; p.ink.className = 'ink'; p.ink.dataset.i = p.i;
  p.el.insertBefore(p.ink, p.el.firstChild); p.el.insertBefore(p.bg, p.ink);
  const ctx = p.bg.getContext('2d');
  if (pdf) {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch);
    pdf.getPage(p.i + 1).then(pg => {
      if (!p.mounted) return;
      const vp1 = pg.getViewport({ scale: 1 });
      const s = Math.min(cw / vp1.width, ch / vp1.height);
      const vp = pg.getViewport({ scale: s, offsetX: (cw - vp1.width * s) / 2, offsetY: (ch - vp1.height * s) / 2 });
      p.task = pg.render({ canvasContext: ctx, viewport: vp });
      p.task.promise.catch(() => {});
    }).catch(() => {});
  } else drawPaper(ctx, cw, ch);
  drawInk(p.i);
}

function unmount(p) {
  if (!p.mounted) return;
  p.mounted = false;
  if (p.task) { try { p.task.cancel(); } catch (e) {} p.task = null; }
  for (const c of [p.bg, p.ink]) if (c) { c.width = c.height = 0; c.remove(); }
  p.bg = p.ink = null;
}

// ---------- drawing ink ----------
// stroke: {c, w, hl?, sh? (straight segments), pr? (pressure per point), p:[x,y,...]}
// text:   {t: 'text', c, s (size), x, y (anchor), rtl, v, bw, bh}
const isRtl = s => /[֐-ࣿ]/.test(s);
function drawItem(ctx, s, k) {
  if (s.t === 'text') {
    ctx.globalAlpha = 1; ctx.fillStyle = s.c;
    ctx.font = (s.s * k) + 'px system-ui, sans-serif'; ctx.textBaseline = 'top';
    ctx.direction = s.rtl ? 'rtl' : 'ltr'; ctx.textAlign = 'start';
    s.v.split('\n').forEach((ln, i) => ctx.fillText(ln, s.x * k, (s.y + i * s.s * 1.3) * k));
    return;
  }
  const pt = s.p;
  ctx.globalAlpha = s.hl ? 0.38 : 1; ctx.strokeStyle = s.c; ctx.fillStyle = s.c;
  ctx.lineCap = s.hl ? 'butt' : 'round'; ctx.lineJoin = 'round';
  if (pt.length <= 2) { ctx.beginPath(); ctx.arc(pt[0] * k, pt[1] * k, s.w * k / 2, 0, 7); ctx.fill(); return; }
  if (s.pr) {
    for (let i = 0; i < pt.length - 2; i += 2) {
      ctx.lineWidth = s.w * k * (0.35 + 1.1 * (s.pr[i / 2] + s.pr[i / 2 + 1]) / 2);
      ctx.beginPath(); ctx.moveTo(pt[i] * k, pt[i + 1] * k); ctx.lineTo(pt[i + 2] * k, pt[i + 3] * k); ctx.stroke();
    }
    return;
  }
  ctx.lineWidth = s.w * k;
  ctx.beginPath(); ctx.moveTo(pt[0] * k, pt[1] * k);
  if (s.sh) for (let i = 2; i < pt.length; i += 2) ctx.lineTo(pt[i] * k, pt[i + 1] * k);
  else {
    for (let i = 2; i < pt.length - 2; i += 2) ctx.quadraticCurveTo(pt[i] * k, pt[i + 1] * k, (pt[i] + pt[i + 2]) / 2 * k, (pt[i + 1] + pt[i + 3]) / 2 * k);
    ctx.lineTo(pt[pt.length - 2] * k, pt[pt.length - 1] * k);
  }
  ctx.stroke();
}
function drawInk(i) {
  const p = pages[i]; if (!p || !p.mounted) return;
  const c = p.ink, ctx = c.getContext('2d'), k = c.width / U;
  ctx.globalAlpha = 1; ctx.clearRect(0, 0, c.width, c.height);
  for (const s of ink[i] || []) drawItem(ctx, s, k);
  if (S.cur && S.curPage === i) drawItem(ctx, S.cur, k);
}
let rq = 0;
function req(i) { if (!rq) rq = requestAnimationFrame(() => { rq = 0; drawInk(i); }); }

// ---------- undo / redo ----------
function record(p) { S.undo.push({ p, before: (ink[p] || []).slice() }); if (S.undo.length > 100) S.undo.shift(); S.redo = []; }
function undo() {
  const u = S.undo.pop(); if (!u) { say('ما فيه شي ترجعه'); return; }
  S.redo.push({ p: u.p, before: (ink[u.p] || []).slice() }); ink[u.p] = u.before; drawInk(u.p); save();
}
function redo() {
  const r = S.redo.pop(); if (!r) { say('ما فيه شي تعيده'); return; }
  S.undo.push({ p: r.p, before: (ink[r.p] || []).slice() }); ink[r.p] = r.before; drawInk(r.p); save();
}

// ---------- hit testing ----------
function hit(s, x, y, r) {
  if (s.t === 'text') return x >= Math.min(s.x, s.x + (s.rtl ? -s.bw : s.bw)) - r && x <= Math.max(s.x, s.x + (s.rtl ? -s.bw : s.bw)) + r && y >= s.y - r && y <= s.y + s.bh + r;
  const m = r + s.w / 2, p = s.p;
  if (p.length <= 2) return Math.hypot(p[0] - x, p[1] - y) < m;
  for (let i = 0; i < p.length - 2; i += 2) {
    const ax = p[i], ay = p[i + 1], dx = p[i + 2] - ax, dy = p[i + 3] - ay, l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
    if (Math.hypot(ax + t * dx - x, ay + t * dy - y) < m) return true;
  }
  return false;
}
const r1 = v => Math.round(v * 10) / 10;
function units(e, c) { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * U, (e.clientY - r.top) / r.width * U, U / r.width]; }

// ---------- shapes ----------
function shapePoints(kind, x1, y1, x2, y2) {
  if (kind === 'line') return [x1, y1, x2, y2];
  if (kind === 'rect') return [x1, y1, x2, y1, x2, y2, x1, y2, x1, y1];
  if (kind === 'ellipse') {
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, rx = Math.abs(x2 - x1) / 2, ry = Math.abs(y2 - y1) / 2, out = [];
    for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2; out.push(cx + rx * Math.cos(a), cy + ry * Math.sin(a)); }
    return out;
  }
  const a = Math.atan2(y2 - y1, x2 - x1), L = Math.min(40, Math.hypot(x2 - x1, y2 - y1) * 0.35);
  return [x1, y1, x2, y2, x2 - L * Math.cos(a - 0.45), y2 - L * Math.sin(a - 0.45), x2, y2, x2 - L * Math.cos(a + 0.45), y2 - L * Math.sin(a + 0.45)];
}

// ---------- text ----------
let ta = null, taInfo = null;
function openText(page, c, x, y, existing) {
  commitText();
  const r = c.getBoundingClientRect(), k = r.width / U;
  ta = document.createElement('textarea');
  ta.dir = 'auto';
  const size = existing ? existing.s : widthOf('text');
  ta.style.cssText = 'position:fixed;z-index:4;min-width:180px;min-height:' + (size * k * 1.6) + 'px;resize:both;border:2px dashed #1d3fbf;border-radius:6px;background:rgba(255,255,255,.92);padding:4px;outline:0;' +
    'font:' + (size * k) + 'px/1.3 system-ui,sans-serif;color:' + (existing ? existing.c : S.color) + ';top:' + (r.top + y * k - 6) + 'px;' +
    'right:' + Math.max(8, window.innerWidth - (r.left + x * k) - 6) + 'px';
  if (existing) ta.value = existing.v;
  document.body.appendChild(ta);
  taInfo = { page, x, y, size, color: existing ? existing.c : S.color, old: existing || null };
  setTimeout(() => ta && ta.focus(), 30);
  ta.addEventListener('blur', () => setTimeout(commitText, 0));
}
function commitText() {
  if (!ta) return;
  const v = ta.value.replace(/\s+$/, ''), info = taInfo, box = ta;
  ta = null; taInfo = null; box.remove();
  const list = ink[info.page] || [];
  if (!v && !info.old) return;
  record(info.page);
  let next = info.old ? list.filter(s => s !== info.old) : list.slice();
  if (v) {
    const m = document.createElement('canvas').getContext('2d'); m.font = info.size + 'px system-ui, sans-serif';
    const lines = v.split('\n'), rtl = isRtl(v);
    const bw = Math.max(...lines.map(l => m.measureText(l).width));
    next.push({ t: 'text', c: info.color, s: info.size, x: r1(info.old ? info.old.x : info.x + (rtl ? 0 : 0)), y: r1(info.y), rtl, v, bw: r1(bw), bh: r1(lines.length * info.size * 1.3) });
  }
  ink[info.page] = next; drawInk(info.page); save();
}

// ---------- pointer input ----------
const pagesEl = $('pages');
pagesEl.addEventListener('pointerdown', e => {
  const c = e.target.closest && e.target.closest('canvas.ink'); if (!c || S.eye) return;
  if (e.pointerType === 'pen') S.pen = true;
  if ((S.pen && e.pointerType === 'touch') || S.pid !== null) return;
  e.preventDefault();
  const [x, y, perPx] = units(e, c), i = +c.dataset.i;
  if (S.tool === 'text') {
    const old = (ink[i] || []).slice().reverse().find(s => s.t === 'text' && hit(s, x, y, 6));
    openText(i, c, old ? old.x : x, old ? old.y : y, old);
    return;
  }
  commitText();
  try { c.setPointerCapture(e.pointerId); } catch (x2) {}
  S.pid = e.pointerId; S.curPage = i; S.canvas = c;
  if (S.tool === 'eraser') { S.er = { before: (ink[i] || []).slice(), hit: false, r: 14 * perPx }; erase(i, x, y); return; }
  const w = widthOf(S.tool) * perPx;
  if (S.tool === 'shape') { S.cur = { c: S.color, w: r1(w), sh: 1, p: [r1(x), r1(y), r1(x), r1(y)], a: [x, y] }; req(i); return; }
  S.cur = { c: colorOf(), w: r1(S.tool === 'hl' ? Math.max(w, 6 * perPx) : w), p: [r1(x), r1(y)] };
  if (S.tool === 'hl') S.cur.hl = 1;
  else if (e.pointerType === 'pen' && e.pressure > 0) S.cur.pr = [Math.round(e.pressure * 100) / 100];
  req(i);
});
function erase(i, x, y) {
  const list = ink[i] || [], keep = list.filter(s => !hit(s, x, y, S.er.r));
  if (keep.length !== list.length) { ink[i] = keep; S.er.hit = true; drawInk(i); }
}
pagesEl.addEventListener('pointermove', e => {
  if (e.pointerId !== S.pid) return;
  e.preventDefault();
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  for (const v of (evs.length ? evs : [e])) {
    const [x, y] = units(v, S.canvas);
    if (S.er) { erase(S.curPage, x, y); continue; }
    if (S.cur.a) { S.cur.p = shapePoints(S.shape, S.cur.a[0], S.cur.a[1], x, y).map(r1); continue; }
    const p = S.cur.p, lx = p[p.length - 2], ly = p[p.length - 1];
    if (Math.abs(x - lx) + Math.abs(y - ly) > 0.8) { p.push(r1(x), r1(y)); if (S.cur.pr) S.cur.pr.push(Math.round((v.pressure || 0.5) * 100) / 100); }
  }
  if (S.cur) req(S.curPage);
});
function end(e) {
  if (e.pointerId !== S.pid) return;
  S.pid = null;
  const i = S.curPage;
  if (S.er) {
    if (S.er.hit) { S.undo.push({ p: i, before: S.er.before }); S.redo = []; save(); }
    S.er = null; return;
  }
  if (S.cur) {
    const s = S.cur; S.cur = null; delete s.a;
    record(i);
    (ink[i] = ink[i] || []).push(s); drawInk(i); save();
  }
}
pagesEl.addEventListener('pointerup', end);
pagesEl.addEventListener('pointercancel', end);

// ---------- page number, jumping, remembering the page ----------
function currentPage() {
  const top = pagesEl.offsetTop + 18, mid = window.scrollY + window.innerHeight / 2 - top;
  return Math.max(0, Math.min(N - 1, Math.floor(mid / (H + GAP))));
}
function scrollToPage(i) { window.scrollTo(0, pagesEl.offsetTop + 18 + i * (H + GAP) - 8); }
let ps = 0, lastShown = -1;
function onScroll() {
  const c = currentPage();
  if (c !== lastShown) { lastShown = c; $('pg').textContent = ar(c + 1) + ' / ' + ar(N); }
  clearTimeout(ps); ps = setTimeout(() => { try { Q.setPage(id, c); } catch (e) {} }, 800);
}
window.addEventListener('scroll', onScroll, { passive: true });
$('pg').onclick = () => { $('jumpN').value = currentPage() + 1; $('jump').classList.add('on'); };
$('jumpX').onclick = () => $('jump').classList.remove('on');
$('jumpGo').onclick = () => { const n = parseInt($('jumpN').value, 10); $('jump').classList.remove('on'); if (n >= 1 && n <= N) scrollToPage(n - 1); };
let rt = 0;
window.addEventListener('resize', () => { if (ta) return; clearTimeout(rt); rt = setTimeout(() => { const c = currentPage(); layout(); scrollToPage(c); }, 200); });

// ---------- start ----------
function build() {
  $('loading').remove();
  W = Math.min(window.innerWidth - 24, 1100); H = Math.round(W * ratio);
  for (let i = 0; i < N; i++) makePage(i);
  observeAll();
  if (meta.page > 0 && meta.page < N) scrollToPage(meta.page);
  onScroll();
}

if (!meta) {
  $('loading').textContent = 'ما لقيت هذا الملف.';
} else {
  document.title = meta.title;
  setEye(true); ui();
  if (meta.type === 'notebook') {
    N = Math.max(1, meta.pages || 1);
    const addB = btn('صفحة جديدة', ICON.add, () => {
      N++; Q.setPages(id, N); makePage(N - 1); scrollToPage(N - 1); onScroll(); say('صفحة جديدة');
    });
    bar.insertBefore(addB, clrB.nextSibling);
    build();
  } else {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdfjs/pdf.worker.min.js';
    $('loading').textContent = 'جاري فتح الكتاب…';
    pdfjsLib.getDocument({ url: '/doc/' + id + '/doc.pdf', disableRange: true, disableStream: true, isEvalSupported: false }).promise
      .then(d => { pdf = d; N = d.numPages; return d.getPage(1); })
      .then(pg => { const v = pg.getViewport({ scale: 1 }); ratio = v.height / v.width; build(); })
      .catch(e => { $('loading').textContent = 'ما قدرت أفتح الكتاب. ممكن الملف خربان.'; });
  }
}
}
