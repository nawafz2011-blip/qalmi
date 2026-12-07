{
const Q = window.QalamiApp, $ = id => document.getElementById(id);
const id = new URLSearchParams(location.search).get('id');
const U = 1000;                       // a page is 1000 units wide; ink is stored in these units
const GAP = 18;
const COLORS = ['#111111', '#1d4ed8', '#dc2626', '#16a34a', '#facc15'], SIZES = [2, 4, 8];
const ar = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
let meta = null;
try { meta = JSON.parse(Q.meta(id)); } catch (e) {}
let ink = {};
try { ink = JSON.parse(Q.loadInk(id)) || {}; } catch (e) {}

const S = { eye: true, tool: 'pen', color: COLORS[0], size: 0, pen: false, undo: [], cur: null, curPage: -1, pid: null, er: null };
let pdf = null, ratio = 1.4142, N = 1, W = 0, H = 0, pages = [];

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
const bar = $('bar'), NS = 'http://www.w3.org/2000/svg';
const ICON = {
  back: 'M15 6l-6 6 6 6',
  eyeO: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6z',
  eyeC: 'M3 10c2.5 3.5 5.5 5 9 5s6.5-1.5 9-5M6 13.5l-2 2.5M12 15v3M18 13.5l2 2.5',
  pen: 'M4 20l4-1L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4z',
  hl: 'M9 14l-4 6h6l1.5-2.5M9 14l3.5 3.5 8.5-8.5-3.5-3.5L9 14z',
  eraser: 'M7 20h13M5.6 15.4l9-9a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8L12 19H8.2l-2.6-2.6a1 1 0 0 1 0-1z',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  add: 'M6 3h9l4 4v14H6zM12 10v7M8.5 13.5h7',
  swap: 'M7 7h13l-3-3M17 17H4l3 3'
};
function btn(label, icon, fn) {
  const b = document.createElement('button');
  b.type = 'button'; b.title = label; b.setAttribute('aria-label', label);
  if (icon) {
    const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24');
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', icon); s.appendChild(p); b.appendChild(s); b.path = p;
  }
  b.addEventListener('click', fn); bar.appendChild(b); return b;
}
const sep = () => bar.appendChild(document.createElement('hr'));
btn('رجوع لملاحظاتي', ICON.back, () => { saveNow(); Q.home(); });
const eyeB = btn('العين: تصفح أو كتابة', ICON.eyeO, () => setEye(!S.eye, true)); eyeB.classList.add('eye');
sep();
const tools = { pen: btn('قلم', ICON.pen, () => setTool('pen')), hl: btn('هايلايتر', ICON.hl, () => setTool('hl')), eraser: btn('ممحاة', ICON.eraser, () => setTool('eraser')) };
sep();
const sws = COLORS.map(c => { const b = btn('لون', null, () => { S.color = c; if (S.tool === 'eraser') setTool('pen'); else setEye(false); ui(); }); const d = document.createElement('span'); d.className = 'sw'; d.style.background = c; b.appendChild(d); b.c = c; return b; });
const sizeB = btn('سمك الخط', null, () => { S.size = (S.size + 1) % SIZES.length; ui(); }); const dot = document.createElement('span'); dot.className = 'dot'; sizeB.appendChild(dot);
sep();
btn('تراجع', ICON.undo, undo);
let clrT = 0;
const clrB = btn('مسح الصفحة', ICON.trash, () => {
  if (clrT) { clearTimeout(clrT); clrT = 0; clrB.classList.remove('danger'); const p = currentPage(); if ((ink[p] || []).length) { S.undo.push({ p, before: ink[p].slice() }); ink[p] = []; drawInk(p); save(); } say('انمسحت الصفحة ' + ar(p + 1)); return; }
  clrB.classList.add('danger'); say('اضغط مرة ثانية عشان تمسح هذي الصفحة'); clrT = setTimeout(() => { clrT = 0; clrB.classList.remove('danger'); }, 2500);
});
let addB = null;
btn('نقل الشريط للجهة الثانية', ICON.swap, () => bar.classList.toggle('r'));

function setEye(open, tell) {
  S.eye = open; document.body.classList.toggle('write', !open);
  eyeB.path.setAttribute('d', open ? ICON.eyeO : ICON.eyeC); eyeB.classList.toggle('w', !open);
  if (tell) say(open ? 'وضع التصفح' : 'وضع الكتابة');
}
function setTool(t) {
  S.tool = t;
  if (t === 'hl' && S.color === COLORS[0]) S.color = COLORS[4];
  if (t === 'pen' && S.color === COLORS[4]) S.color = COLORS[0];
  if (S.eye) setEye(false, true);
  ui();
}
function ui() {
  for (const k in tools) tools[k].classList.toggle('on', S.tool === k);
  sws.forEach(b => b.classList.toggle('sel', b.c === S.color));
  const z = [6, 10, 16][S.size]; dot.style.width = dot.style.height = z + 'px'; dot.style.background = S.color;
}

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
  for (const p of pages) { p.el.style.width = W + 'px'; p.el.style.height = H + 'px'; if (p.mounted) { unmount(p); } }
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
  io && io.observe(el);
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

// ---------- ink ----------
function path(ctx, s, k) {
  const pt = s.p;
  ctx.globalAlpha = s.hl ? 0.38 : 1; ctx.strokeStyle = s.c; ctx.fillStyle = s.c;
  ctx.lineWidth = s.w * k; ctx.lineCap = s.hl ? 'butt' : 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(pt[0] * k, pt[1] * k);
  if (pt.length <= 2) { ctx.arc(pt[0] * k, pt[1] * k, s.w * k / 2, 0, 7); ctx.fill(); return; }
  for (let i = 2; i < pt.length - 2; i += 2) ctx.quadraticCurveTo(pt[i] * k, pt[i + 1] * k, (pt[i] + pt[i + 2]) / 2 * k, (pt[i + 1] + pt[i + 3]) / 2 * k);
  ctx.lineTo(pt[pt.length - 2] * k, pt[pt.length - 1] * k); ctx.stroke();
}
function drawInk(i) {
  const p = pages[i]; if (!p || !p.mounted) return;
  const c = p.ink, ctx = c.getContext('2d'), k = c.width / U;
  ctx.globalAlpha = 1; ctx.clearRect(0, 0, c.width, c.height);
  for (const s of ink[i] || []) path(ctx, s, k);
  if (S.cur && S.curPage === i) path(ctx, S.cur, k);
}
let rq = 0;
function req(i) { if (!rq) rq = requestAnimationFrame(() => { rq = 0; drawInk(i); }); }

function undo() {
  const u = S.undo.pop();
  if (!u) { say('ما فيه شي ترجعه'); return; }
  ink[u.p] = u.before; drawInk(u.p); save();
}
function hit(s, x, y, r) {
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

const pagesEl = $('pages');
pagesEl.addEventListener('pointerdown', e => {
  const c = e.target.closest && e.target.closest('canvas.ink'); if (!c || S.eye) return;
  if (e.pointerType === 'pen') S.pen = true;
  if ((S.pen && e.pointerType === 'touch') || S.pid !== null) return;
  e.preventDefault();
  try { c.setPointerCapture(e.pointerId); } catch (x) {}
  S.pid = e.pointerId; S.curPage = +c.dataset.i; S.canvas = c;
  const [x, y, perPx] = units(e, c), i = S.curPage;
  if (S.tool === 'eraser') { S.er = { before: (ink[i] || []).slice(), hit: false, r: 14 * perPx }; erase(i, x, y); return; }
  const px = SIZES[S.size];
  S.cur = { c: S.color, w: r1((S.tool === 'hl' ? px * 3 + 10 : px) * perPx), hl: S.tool === 'hl', p: [r1(x), r1(y)] };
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
    const p = S.cur.p, lx = p[p.length - 2], ly = p[p.length - 1];
    if (Math.abs(x - lx) + Math.abs(y - ly) > 0.8) p.push(r1(x), r1(y));
  }
  if (S.cur) req(S.curPage);
});
function end(e) {
  if (e.pointerId !== S.pid) return;
  S.pid = null;
  const i = S.curPage;
  if (S.er) { if (S.er.hit) { S.undo.push({ p: i, before: S.er.before }); save(); } S.er = null; return; }
  if (S.cur) {
    S.undo.push({ p: i, before: (ink[i] || []).slice() });
    if (S.undo.length > 80) S.undo.shift();
    (ink[i] = ink[i] || []).push(S.cur); S.cur = null; drawInk(i); save();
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
window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { const c = currentPage(); layout(); scrollToPage(c); }, 200); });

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
    addB = btn('صفحة جديدة', ICON.add, () => {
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
