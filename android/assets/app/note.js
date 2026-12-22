{
const Q = window.QalamiApp, K = window.QalamiKit, $ = id => document.getElementById(id);
const id = new URLSearchParams(location.search).get('id');
const U = 1000;                 // a page is 1000 units wide; all ink is stored in these units
const ar = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const LS = { get(k, d) { try { const v = localStorage.getItem('qalami:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('qalami:' + k, JSON.stringify(v)); } catch (e) {} } };
let meta = null;
try { meta = JSON.parse(Q.meta(id)); } catch (e) {}
let ink = {};
try { ink = JSON.parse(Q.loadInk(id)) || {}; } catch (e) {}

// ---------- pens ----------
const KINDS = {
  pen: { n: 'قلم حبر', w: 3, icon: 'M4 20l4-1L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4z' },
  fountain: { n: 'قلم ريشة', w: 4, icon: 'M12 3l5 7-5 11-5-11zM12 10v5' },
  pencil: { n: 'قلم رصاص', w: 2.5, icon: 'M5 19l2.5-.7L18 7.8 16.2 6 5.7 16.5zM14.5 7.7l1.8 1.8M5 19l.7-2.5' },
  marker: { n: 'ماركر', w: 9, icon: 'M7 21h4M9 17v4M6 13h6v4H6zM7 13l1-9h2l1 9' },
  brush: { n: 'خط عربي', w: 8, icon: 'M5 19c2.5 0 4-1.5 4-3.5L18.5 5 20 6.5 10.5 16c0 2.5-2.5 4-5.5 3z' }
};
const DEF_SLOTS = [{ k: 'pen', c: '#111111', w: 3 }, { k: 'fountain', c: '#1d4ed8', w: 4 }, { k: 'pen', c: '#dc2626', w: 3 }];
let slots = LS.get('slots', DEF_SLOTS);
if (!Array.isArray(slots) || slots.length !== 3) slots = DEF_SLOTS;
let hlPen = LS.get('hl', { c: '#fcd34d', w: 28 });
let shapePen = LS.get('shape', { c: '#111111', w: 3, s: 'line' });
let textPen = LS.get('textpen', { c: '#111111', w: 24 });
const S = { eye: true, tool: 'slot', slot: 0, penSeen: false, undo: [], redo: [], cur: null, curPage: -1, pid: null, er: null, sel: null, temp: [] };
function active() {
  if (S.tool === 'slot') return slots[S.slot];
  if (S.tool === 'hl') return hlPen;
  if (S.tool === 'shape') return shapePen;
  if (S.tool === 'text') return textPen;
  return slots[S.slot];
}
function savePens() { LS.set('slots', slots); LS.set('hl', hlPen); LS.set('shape', shapePen); LS.set('textpen', textPen); }

// Highlighter: on screen the ink layer is multiplied onto the page, so text under a highlight stays black (like real marker).
let HL_A = 0.85;
let hlStraight = LS.get('hlline', false);
let pdf = null, ratio = 1.4142, N = 1, baseW = 0, Z = 1, W = 0, H = 0, GAP = 18, PAD = 18, pages = [], COLS = 1;
// zoom range: far out shows many pages side by side, far in goes to 800%
const MINZ = 0.2, MAXZ = 8;
// how sharp the quick base picture is: smaller when zoomed far out, so many pages fit in memory
const tierOf = z => z < 0.45 ? 0.35 : z < 0.8 ? 0.6 : 1;

// ---------- small helpers ----------
let tt = 0;
function say(t) { const e = $('toast'); e.textContent = t; e.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('show'), 1500); }
const NS = 'http://www.w3.org/2000/svg';
function svg(d, cls) { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); if (cls) s.setAttribute('class', cls); const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.appendChild(p); s.p = p; return s; }
function mk(tag, cls, par, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (par) par.appendChild(e); return e; }
function ib(par, label, icon, fn, cls) { const b = mk('button', cls || 'ib', par); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); if (icon) { const s = svg(icon); b.appendChild(s); b.path = s.p; } b.addEventListener('click', fn); return b; }
const ICON = {
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', pages: 'M4 5h16v14H4zM9 5v14', plus: 'M12 5v14M5 12h14',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  look: 'M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.6 0-1.2-1-1.4-1-2.4 0-.9.8-1.5 1.7-1.5H17a4 4 0 0 0 4-4c0-4.4-4-8.5-9-8.5zM7.5 11.5h.01M10 7.5h.01M15 7.5h.01',
  share: 'M12 3v12M7 8l5-5 5 5M5 14v6h14v-6',
  eyeO: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6z',
  eyeC: 'M3 10c2.5 3.5 5.5 5 9 5s6.5-1.5 9-5M6 13.5l-2 2.5M12 15v3M18 13.5l2 2.5',
  hl: 'M9 14l-4 6h6l1.5-2.5M9 14l3.5 3.5 8.5-8.5-3.5-3.5L9 14z',
  eraser: 'M7 20h13M5.6 15.4l9-9a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8L12 19H8.2l-2.6-2.6a1 1 0 0 1 0-1z',
  lasso: 'M12 4c4.7 0 8 2.4 8 5.5S16.7 15 12 15c-1.2 0-2.3-.2-3.3-.5M5.5 12.6C4.6 11.7 4 10.6 4 9.5 4 6.4 7.3 4 12 4M8 14c-1.5 1.5-1 4 1 5',
  temp: 'M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1',
  line: 'M5 19L19 5', rect: 'M4 6h16v12H4z', ellipse: 'M12 5c4.4 0 8 3.1 8 7s-3.6 7-8 7-8-3.1-8-7 3.6-7 8-7z', arrow: 'M5 19L19 5M10 5h9v9',
  text: 'M5 6V4h14v2M12 4v16M9 20h6', mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21', split: 'M3 5h18v14H3zM12 5v14', image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 8.5h.01', ruler: 'M3 15.5L15.5 3 21 8.5 8.5 21zM7 12l2 2M10 9l2 2M13 6l2 2', clock: 'M12 4a8.5 8.5 0 1 0 0 17 8.5 8.5 0 1 0 0-17zM12 8.5v4.5l3 2M9.5 2h5', toc: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', speak: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11', star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z', tpl: 'M4 4h16v16H4zM4 9h16M10 9v11', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 1 0 0-14zM20 20l-4-4', grip: 'M8 9h.01M12 9h.01M16 9h.01M8 15h.01M12 15h.01M16 15h.01'
};

// ---------- saving ----------
let st = 0;
function saveNow() { clearTimeout(st); st = 0; try { Q.saveInk(id, JSON.stringify(ink)); } catch (e) {} }
function save() { clearTimeout(st); st = setTimeout(saveNow, 700); }
window.qalamiFlush = saveNow;
window.addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });

// ---------- tabs (open documents) ----------
const tabsEl = $('tabs');
ib(tabsEl, 'ملاحظاتي', ICON.grid, () => { saveNow(); Q.home(); });
const pagesBtn = ib(tabsEl, 'الصفحات', ICON.pages, () => toggleStrip());
ib(tabsEl, 'جديد', ICON.plus, () => { saveNow(); location.href = 'home.html#new'; });
mk('span', 'sep-v', tabsEl);
const tablist = mk('div', 'tablist', tabsEl);
mk('span', 'sep-v', tabsEl);
ib(tabsEl, 'تراجع', ICON.undo, () => undo());
ib(tabsEl, 'إعادة', ICON.redo, () => redo());
const embed = new URLSearchParams(location.search).has('embed');
if (embed) document.body.classList.add('embed');
const findBtn = ib(tabsEl, 'ابحث في الملف', ICON.search, () => openFind());
const tocBtn = ib(tabsEl, 'فهرس الكتاب', ICON.toc, () => openToc());
const readBtn = ib(tabsEl, 'اقرأ لي الصفحة', ICON.speak, () => readPage(readBtn));
const splitBtn = ib(tabsEl, 'شاشتين', ICON.split, () => toggleSplit(splitBtn));
const micBtn = ib(tabsEl, 'تسجيل الشرح', ICON.mic, () => openRecMenu(micBtn));
const timerBtn = ib(tabsEl, 'مؤقت المذاكرة', ICON.clock, () => openTimerMenu(timerBtn));
const lookBtn = ib(tabsEl, 'المظهر', ICON.look, e => openLook(lookBtn));
const shareBtn = ib(tabsEl, 'تصدير ومشاركة', ICON.share, () => {
  closeMenus(); menu.textContent = '';
  mk('h5', '', menu, 'تصدير ومشاركة');
  menuItem('شارك هذي الصفحة كصورة', ICON.image, false, () => { closeMenus(); sharePageImage(); });
  menuItem('صدّر الملف كامل PDF', ICON.share, false, () => { closeMenus(); exportPdf(); });
  if (Q.castStart) menuItem(castOnNow() ? 'العرض على الكمبيوتر شغّال' : 'اعرض على الكمبيوتر', 'M3 5h18v11H3zM8 20h8M12 16v4', castOnNow(), () => { closeMenus(); castOpen(); });
  showMenu(shareBtn);
});
function renderTabs() {
  let open = LS.get('tabs', []).filter(t => t !== id);
  open.unshift(id); open = open.slice(0, 8); LS.set('tabs', open);
  let lib = []; try { lib = JSON.parse(Q.list()); } catch (e) {}
  const byId = {}; lib.forEach(x => byId[x.id] = x);
  const live = open.filter(t => byId[t]); if (live.length !== open.length) LS.set('tabs', live);
  tablist.textContent = '';
  live.forEach(t => {
    const b = mk('button', 'tab' + (t === id ? ' cur' : ''), tablist); b.type = 'button';
    mk('span', '', b, byId[t].title);
    const x = mk('i', '', b, '×'); x.setAttribute('aria-label', 'إغلاق');
    b.addEventListener('click', e => {
      if (e.target === x) { LS.set('tabs', LS.get('tabs', []).filter(o => o !== t)); if (t === id) { saveNow(); const rest = LS.get('tabs', []); if (rest.length) location.replace('note.html?id=' + rest[0]); else Q.home(); } else renderTabs(); return; }
      if (t !== id) { saveNow(); location.replace('note.html?id=' + t); }
    });
  });
}

// ---------- toolbar (dockable on any edge) ----------
const bar = $('bar');
const grip = ib(bar, 'اسحبني لأي مكان', ICON.grip, () => {}, 'grip');
const eyeB = ib(bar, 'العين: تصفح أو كتابة', ICON.eyeO, () => setEye(!S.eye, true), 'eye');
// undo / redo right in the pen bar, next to your hand
ib(bar, 'تراجع', ICON.undo, () => undo());
ib(bar, 'إعادة', ICON.redo, () => redo());
mk('hr', '', bar);
const slotBtns = slots.map((_, i) => {
  const b = ib(bar, 'قلم ' + ar(i + 1), null, () => { if (S.tool === 'slot' && S.slot === i && !S.eye) openPenMenu(b, i); else { S.slot = i; setTool('slot'); } }, 'pen-slot');
  return b;
});
const hlB = ib(bar, 'هايلايتر', ICON.hl, () => { if (S.tool === 'hl' && !S.eye) openHlMenu(hlB); else setTool('hl'); });
const erB = ib(bar, 'ممحاة', ICON.eraser, () => { if (S.tool === 'eraser' && !S.eye) openEraserMenu(erB); else setTool('eraser'); });
const lassoB = ib(bar, 'تحديد ونقل الكتابة', ICON.lasso, () => setTool('lasso'));
const tempB = ib(bar, 'قلم مؤقت', ICON.temp, () => { if (S.tool === 'temp' && !S.eye) openTempMenu(tempB); else setTool('temp'); });
const shapeB = ib(bar, 'أشكال', ICON.line, () => { if (S.tool === 'shape' && !S.eye) openShapeMenu(shapeB); else setTool('shape'); });
const textB = ib(bar, 'نص بالكيبورد', ICON.text, () => { if (S.tool === 'text' && !S.eye) openColor(textB); else setTool('text'); });
const imgB = ib(bar, 'صورة', ICON.image, () => openImgMenu(imgB));
const ruleB = ib(bar, 'مسطرة', ICON.ruler, () => toggleRuler());
const stkB = ib(bar, 'ستيكرات', ICON.star, () => openStickers(stkB));
const tplB = ib(bar, 'قوالب الصفحة', ICON.tpl, () => openTemplates(tplB));
mk('hr', '', bar);
// ready thicknesses (thin / medium / thick) and quick colours, like Huawei Notes
const WIDTHS = { pen: [2, 4, 6], hl: [16, 28, 40], shape: [2, 4, 6], text: [18, 24, 32] };
const widthKind = () => S.tool === 'hl' ? 'hl' : S.tool === 'text' ? 'text' : S.tool === 'shape' ? 'shape' : 'pen';
const usesPen = () => !['eraser', 'lasso', 'temp'].includes(S.tool);
const widthBtns = [0, 1, 2].map(i => {
  const b = ib(bar, ['رفيع', 'وسط', 'عريض'][i], null, () => {
    if (!usesPen()) { S.tool = 'slot'; }
    active().w = WIDTHS[widthKind()][i]; savePens(); if (S.eye) setEye(false, true); ui();
  }, 'wbtn');
  mk('i', '', b).style.height = [2, 4, 7][i] + 'px';
  return b;
});
const dotBtns = [0, 1, 2, 3].map(i => {
  const b = ib(bar, 'لون', null, () => {
    if (!usesPen()) { S.tool = 'slot'; }
    active().c = b.dataset.c; savePens(); if (S.eye) setEye(false, true); ui();
  }, 'qdot');
  mk('span', '', b);
  return b;
});
const colorB = ib(bar, 'ألوان أكثر', null, () => openColor(colorB));
const colorDot = mk('span', 'cdot more', colorB);
const toolBtns = { hl: hlB, eraser: erB, lasso: lassoB, temp: tempB, shape: shapeB, text: textB };

function stroke(b, pen) {
  b.textContent = '';
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 30 30'); s.setAttribute('class', 'stroke');
  const p = document.createElementNS(NS, 'path'); p.setAttribute('d', 'M5 20c4-9 7-9 9-4s5 5 11-6');
  p.setAttribute('stroke', pen.c); p.setAttribute('stroke-width', Math.max(1.6, Math.min(6, pen.w * 0.7)));
  p.setAttribute('fill', 'none'); p.setAttribute('stroke-linecap', 'round');
  if (pen.k === 'pencil') p.setAttribute('stroke-dasharray', '1.5 1.2');
  s.appendChild(p); b.appendChild(s);
}
function ui() {
  slotBtns.forEach((b, i) => { stroke(b, slots[i]); b.classList.toggle('on', S.tool === 'slot' && S.slot === i); b.title = KINDS[slots[i].k].n; });
  for (const k in toolBtns) toolBtns[k].classList.toggle('on', S.tool === k);
  shapeB.path.setAttribute('d', ICON[shapePen.s]);
  colorDot.style.background = S.tool === 'temp' ? '#ff3b30' : active().c;
  const pen = active(), ws = WIDTHS[widthKind()], on = usesPen();
  widthBtns.forEach((b, i) => { b.classList.toggle('on', on && pen.w === ws[i]); b.firstChild.style.background = on ? pen.c : 'currentColor'; if (S.tool === 'hl') b.firstChild.style.opacity = .7; else b.firstChild.style.opacity = 1; });
  let rec = []; try { rec = K.loadPrefs().recent; } catch (e) {}
  const cols = [...new Set(rec.concat(['#111111', '#dc2626', '#1d4ed8', '#facc15']))].slice(0, 4);
  dotBtns.forEach((b, i) => { b.dataset.c = cols[i]; b.firstChild.style.background = cols[i]; b.classList.toggle('on', on && pen.c === cols[i]); });
}
function setEye(open, tell) {
  S.eye = open; document.body.classList.toggle('write', !open);
  eyeB.path.setAttribute('d', open ? ICON.eyeO : ICON.eyeC); eyeB.classList.toggle('w', !open);
  if (open) clearSel();
  if (tell) say(open ? 'وضع التصفح' : 'وضع الكتابة');
}
function setTool(t) {
  commitText(); closeMenus();
  if (t !== 'lasso') clearSel();
  S.tool = t;
  if (S.eye) setEye(false, true);
  ui();
}

// dock: drag the grip; let go near an edge to snap there
let dock = LS.get('dock', { side: 'right', pos: 0.1 });
function placeBar() {
  $('pg').style.bottom = $('zoom').style.bottom = dock.side === 'bottom' ? '84px' : '';
  const h = dock.side === 'top' || dock.side === 'bottom';
  bar.style.cssText = '';
  bar.style.flexDirection = h ? 'row' : 'column';
  bar.style.width = h ? 'auto' : '58px';
  bar.style.height = h ? '58px' : 'auto';
  bar.style.padding = h ? '0 6px' : '6px 0';
  bar.style.overflowX = h ? 'auto' : 'hidden';
  bar.style.overflowY = h ? 'hidden' : 'auto';
  bar.style.maxWidth = 'calc(100vw - 20px)';
  bar.style.maxHeight = 'calc(100vh - 76px)';
  bar.querySelectorAll('hr').forEach(r => { r.style.width = h ? '1px' : '30px'; r.style.height = h ? '30px' : '1px'; r.style.margin = h ? '0 3px' : '3px 0'; });
  const r = bar.getBoundingClientRect(), vh = innerHeight, ro = document.body.classList.contains('ai-on') && innerWidth > 900 ? 390 : 0, vw = innerWidth - ro;
  if (h) {
    const lo = strip.classList.contains('on') ? 262 : 10;
    bar.style.left = Math.max(lo, Math.min(vw - r.width - 10, lo + dock.pos * (vw - r.width - lo))) + 'px';
    if (dock.side === 'top') bar.style.top = '60px'; else { bar.style.top = 'auto'; bar.style.bottom = '10px'; }
    bar.style.right = 'auto';
  } else {
    bar.style.top = Math.max(60, Math.min(vh - r.height - 10, 60 + dock.pos * (vh - 70 - r.height))) + 'px';
    if (dock.side === 'left') { bar.style.left = (strip.classList.contains('on') ? 262 : 10) + 'px'; bar.style.right = 'auto'; } else bar.style.right = (10 + ro) + 'px';
  }
}
(function () {
  let st0 = null;
  grip.addEventListener('pointerdown', e => {
    e.preventDefault(); closeMenus();
    const r = bar.getBoundingClientRect();
    st0 = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    try { grip.setPointerCapture(e.pointerId); } catch (x) {}
    bar.style.transition = 'none';
  });
  grip.addEventListener('pointermove', e => {
    if (!st0) return;
    bar.style.left = (e.clientX - st0.dx) + 'px'; bar.style.top = (e.clientY - st0.dy) + 'px';
    bar.style.right = bar.style.bottom = 'auto';
  });
  grip.addEventListener('pointerup', e => {
    if (!st0) return; st0 = null;
    const x = e.clientX, y = e.clientY, vw = innerWidth, vh = innerHeight;
    const d = { left: x, right: vw - x, top: y - 50, bottom: vh - y };
    const side = Object.keys(d).reduce((a, b) => d[a] < d[b] ? a : b);
    const r = bar.getBoundingClientRect();
    dock = { side, pos: side === 'top' || side === 'bottom' ? Math.max(0, Math.min(1, (x - 100) / Math.max(1, vw - 200))) : Math.max(0, Math.min(1, (y - 120) / Math.max(1, vh - 240))) };
    LS.set('dock', dock); placeBar();
  });
})();

// ---------- menus and the colour panel ----------
const menu = $('menu');
function closeMenus() { menu.classList.remove('on'); if (panel.isOpen()) panel.close(); }
function showMenu(anchor) {
  menu.classList.add('on');
  const a = anchor.getBoundingClientRect(), m = menu.getBoundingClientRect(), vw = innerWidth, vh = innerHeight;
  let x = a.left - m.width - 8, y = a.top;
  if (x < 8) x = a.right + 8;
  if (dock.side === 'bottom' && anchor.closest('.bar')) { x = Math.min(vw - m.width - 8, Math.max(8, a.left)); y = a.top - m.height - 8; }
  if (dock.side === 'top' && anchor.closest('.bar')) { x = Math.min(vw - m.width - 8, Math.max(8, a.left)); y = a.bottom + 8; }
  if (anchor.closest('.tabs')) { x = Math.min(vw - m.width - 8, Math.max(8, a.left)); y = a.bottom + 6; }
  menu.style.left = Math.max(8, Math.min(vw - m.width - 8, x)) + 'px';
  menu.style.top = Math.max(8, Math.min(vh - m.height - 8, y)) + 'px';
}
function menuItem(label, icon, on, fn) {
  const b = mk('button', on ? 'on' : '', menu); b.type = 'button';
  if (icon) b.appendChild(svg(icon));
  mk('span', '', b, label);
  b.addEventListener('click', fn); return b;
}
function openPenMenu(anchor, i) {
  closeMenus(); menu.textContent = '';
  mk('h5', '', menu, 'نوع القلم');
  for (const k in KINDS) menuItem(KINDS[k].n, KINDS[k].icon, slots[i].k === k, () => { slots[i].k = k; savePens(); ui(); closeMenus(); say(KINDS[k].n); });
  mk('h5', '', menu, 'اللون والسمك');
  menuItem('غيّر اللون والسمك', ICON.look, false, () => openColor(anchor));
  showMenu(anchor);
}
function openHlMenu(anchor) {
  closeMenus(); menu.textContent = '';
  mk('h5', '', menu, 'الهايلايتر');
  menuItem('خط مستقيم تلقائي', ICON.line, hlStraight, () => { hlStraight = true; LS.set('hlline', true); closeMenus(); say('الهايلايتر يمشي مستقيم'); });
  menuItem('حر بيدك', ICON.hl, !hlStraight, () => { hlStraight = false; LS.set('hlline', false); closeMenus(); say('الهايلايتر حر'); });
  menuItem('اللون والسمك', ICON.look, false, () => openColor(anchor));
  showMenu(anchor);
}
function openTempMenu(anchor) {
  closeMenus(); menu.textContent = '';
  mk('h5', '', menu, 'الكتابة تختفي بعد');
  [[2000, 'ثانيتين (ليزر)'], [5000, '٥ ثواني'], [10000, '١٠ ثواني']].forEach(([ms, n]) =>
    menuItem(n, ICON.temp, tempHold === ms, () => { tempHold = ms; LS.set('temphold', ms); closeMenus(); say('تختفي بعد ' + n); }));
  showMenu(anchor);
}
function openShapeMenu(anchor) {
  closeMenus(); menu.textContent = '';
  mk('h5', '', menu, 'الشكل');
  [['line', 'خط مستقيم'], ['arrow', 'سهم'], ['rect', 'مستطيل'], ['ellipse', 'دائرة']].forEach(([k, n]) =>
    menuItem(n, ICON[k], shapePen.s === k, () => { shapePen.s = k; savePens(); ui(); closeMenus(); }));
  menuItem('اللون والسمك', ICON.look, false, () => openColor(anchor));
  showMenu(anchor);
}
{ const st = document.createElement('style'); st.textContent = K.css; document.head.appendChild(st); }
const panel = K.panel(document.body, {
  get: () => { const p = active(); return { color: p.c, width: p.w, tool: S.tool === 'hl' ? 'hl' : 'pen' }; },
  setColor: c => { active().c = c; savePens(); if (S.eye) setEye(false, true); ui(); },
  setWidth: w => { active().w = w; savePens(); ui(); }
});
function openColor(anchor) {
  menu.classList.remove('on');
  if (S.tool === 'eraser' || S.tool === 'lasso' || S.tool === 'temp') { S.tool = 'slot'; ui(); }
  panel.open(false);
  const p = panel.el, a = anchor.getBoundingClientRect();
  p.style.transform = 'none';
  const m = p.getBoundingClientRect(), vw = innerWidth, vh = innerHeight;
  let x = a.left - m.width - 10, y = a.top - 40;
  if (x < 8) x = a.right + 10;
  if (dock.side === 'bottom') { x = a.left - m.width / 2; y = a.top - m.height - 10; }
  if (dock.side === 'top') { x = a.left - m.width / 2; y = a.bottom + 10; }
  p.style.left = Math.max(8, Math.min(vw - m.width - 8, x)) + 'px'; p.style.right = 'auto';
  p.style.top = Math.max(8, Math.min(vh - m.height - 8, y)) + 'px';
}
document.addEventListener('pointerdown', e => {
  const inBar = bar.contains(e.target) || tabsEl.contains(e.target);
  if ((menu.classList.contains('on') && !menu.contains(e.target) && !inBar) || (panel.isOpen() && !panel.el.contains(e.target) && !inBar)) {
    closeMenus(); e.stopPropagation(); e.preventDefault();
  }
}, true);

// ---------- look: theme, night reading, paper ----------
const PAPERS = { white: ['#ffffff', '#c9d7f0', '#dbe4f5', '#b3c2e0'], cream: ['#fbf5e6', '#e0d3b4', '#eadfc4', '#cdbd97'], gray: ['#eceef2', '#c9ced9', '#d7dbe4', '#aeb5c4'], dark: ['#1f2330', '#3a4262', '#323a56', '#4c5578'] };
function openLook(anchor) {
  closeMenus(); menu.textContent = '';
  const html = document.documentElement;
  mk('h5', '', menu, 'المظهر');
  const seg = mk('div', 'seg', menu);
  [['light', 'فاتح'], ['dark', 'داكن']].forEach(([k, n]) => {
    const b = mk('button', html.classList.contains('dark') === (k === 'dark') ? 'on' : '', seg, n); b.type = 'button';
    b.onclick = () => { html.classList.toggle('dark', k === 'dark'); LS.set('theme', k); localStorage.setItem('qalami:theme', k); openLook(anchor); };
  });
  if (meta.type === 'pdf') {
    mk('h5', '', menu, 'قراءة ليلية للكتاب');
    const s2 = mk('div', 'seg', menu);
    [['0', 'عادي'], ['1', 'ليلي']].forEach(([k, n]) => {
      const b = mk('button', (html.classList.contains('night') ? '1' : '0') === k ? 'on' : '', s2, n); b.type = 'button';
      b.onclick = () => { html.classList.toggle('night', k === '1'); localStorage.setItem('qalami:night', k); pages.forEach(p => p.snap = null); redrawAll(); openLook(anchor); };
    });
  } else {
    mk('h5', '', menu, 'نوع الورق');
    const s3 = mk('div', 'seg', menu);
    [['lined', 'مسطّر'], ['grid', 'مربعات'], ['math', 'رياضيات'], ['dots', 'نقاط'], ['blank', 'سادة']].forEach(([k, n]) => {
      const b = mk('button', (meta.paper || 'lined') === k ? 'on' : '', s3, n); b.type = 'button';
      b.onclick = () => { meta.paper = k; Q.setProp(id, 'paper', k); redrawAll(); openLook(anchor); };
    });
    mk('h5', '', menu, 'لون الورق');
    const s4 = mk('div', 'seg', menu);
    [['white', 'أبيض'], ['cream', 'كريمي'], ['gray', 'رمادي'], ['dark', 'غامق']].forEach(([k, n]) => {
      const b = mk('button', (meta.bg || 'white') === k ? 'on' : '', s4, n); b.type = 'button';
      b.onclick = () => { meta.bg = k; Q.setProp(id, 'bg', k); redrawAll(); openLook(anchor); };
    });
  }
  showMenu(anchor);
}

// ---------- pages ----------
const sc = $('sc'), pagesEl = $('pages');
function drawPaper(ctx, w, h) {
  const k = w / U, paper = meta.paper || 'lined', col = PAPERS[meta.bg] || PAPERS.white;
  ctx.fillStyle = col[0]; ctx.fillRect(0, 0, w, h);
  if (paper === 'lined') {
    ctx.strokeStyle = col[1]; ctx.lineWidth = Math.max(1, 1.2 * k);
    for (let y = 110; y < h / k - 30; y += 34) { ctx.beginPath(); ctx.moveTo(0, y * k); ctx.lineTo(w, y * k); ctx.stroke(); }
    ctx.strokeStyle = '#f0a0a6'; ctx.beginPath(); ctx.moveTo((U - 90) * k, 0); ctx.lineTo((U - 90) * k, h); ctx.stroke();
  } else if (paper === 'grid') {
    ctx.strokeStyle = col[2]; ctx.lineWidth = Math.max(1, k);
    for (let x = 25; x < U; x += 25) { ctx.beginPath(); ctx.moveTo(x * k, 0); ctx.lineTo(x * k, h); ctx.stroke(); }
    for (let y = 25; y < h / k; y += 25) { ctx.beginPath(); ctx.moveTo(0, y * k); ctx.lineTo(w, y * k); ctx.stroke(); }
  } else if (paper === 'math') {
    // squared paper for maths: small squares, a bolder line every 5
    for (let x = 20, n = 1; x < U; x += 20, n++) { ctx.strokeStyle = n % 5 ? col[2] : col[3]; ctx.lineWidth = Math.max(1, (n % 5 ? 0.8 : 1.5) * k); ctx.beginPath(); ctx.moveTo(x * k, 0); ctx.lineTo(x * k, h); ctx.stroke(); }
    for (let y = 20, n = 1; y < h / k; y += 20, n++) { ctx.strokeStyle = n % 5 ? col[2] : col[3]; ctx.lineWidth = Math.max(1, (n % 5 ? 0.8 : 1.5) * k); ctx.beginPath(); ctx.moveTo(0, y * k); ctx.lineTo(w, y * k); ctx.stroke(); }
  } else if (paper === 'dots') {
    ctx.fillStyle = col[3];
    for (let x = 25; x < U; x += 25) for (let y = 25; y < h / k; y += 25) { ctx.beginPath(); ctx.arc(x * k, y * k, Math.max(1, 1.7 * k), 0, 7); ctx.fill(); }
  }
}
function sizes() {
  baseW = Math.min(sc.clientWidth - 36, 1100);
  W = Math.round(baseW * Z); H = Math.round(W * ratio); GAP = Math.round(18 * Math.max(Z, 0.6)); PAD = Math.round(18 * Math.max(Z, 0.6));
  // zoomed out: as many pages per row as fit
  COLS = Z < 0.99 ? Math.max(1, Math.min(N, Math.floor((sc.clientWidth - 2 * PAD - 70 + GAP) / (W + GAP)))) : 1;
  const g = COLS > 1;
  pagesEl.classList.toggle('grid', g);
  pagesEl.style.gridTemplateColumns = g ? 'repeat(' + COLS + ',' + W + 'px)' : '';
  pagesEl.style.gap = g ? GAP + 'px' : '';
  pagesEl.style.padding = PAD + 'px';
  pagesEl.style.paddingBottom = (PAD + 80) + 'px';
}
// Each page has a quick "base" picture of the whole page that is drawn once and never thrown away
// while zooming (it just stretches), plus a sharp "hd" layer for only the part on screen, drawn at
// full screen resolution after zooming or scrolling stops. So zooming never blanks the page and
// text always ends up sharp.
const DPR = () => window.devicePixelRatio || 1;
let tier = 1;
function baseScale() { return Math.min(DPR(), Math.sqrt(3.2e6 / (baseW * baseW * ratio))) * tier; }
function layout(resized) {
  const oldW = baseW, oldPW = W, nt = tierOf(Z);
  sizes();
  const remount = (resized && baseW !== oldW) || nt !== tier, g = oldPW ? W / oldPW : 1;
  tier = nt;
  for (const p of pages) {
    p.el.style.width = W + 'px'; p.el.style.height = H + 'px'; p.el.style.marginBottom = COLS > 1 ? '0' : GAP + 'px';
    // after a zoom, keep the sharp picture we already have (stretched to the new size) until the new
    // sharp one is ready, so the page never goes blurry in between
    if (!remount && p.hd && p.hdR && Math.abs(g - 1) > 0.001) keepHd(p, g); else dropHd(p);
    if (remount && p.mounted) { unmount(p); }
  }
  observeAll();
  pages.forEach(p => { if (p.mounted) drawInk(p.i); });
  placeSel();
  $('zoom').classList.toggle('on', Math.abs(Z - 1) > 0.01);
  $('zoom').textContent = ar(Math.round(Z * 100)) + '٪';
  scheduleHd();
}
function makePage(i) {
  const el = mk('div', 'page', pagesEl);
  el.dataset.i = i;
  el.style.width = W + 'px'; el.style.height = H + 'px'; el.style.marginBottom = COLS > 1 ? '0' : GAP + 'px';
  const p = { i, el, mounted: false, bg: null, ink: null, task: null, hd: null, inkHd: null, hdR: null, hdTask: null };
  pages[i] = p;
  if (io) io.observe(el);
  return p;
}
function rebuildPages() {
  pages.forEach(p => unmount(p));
  pagesEl.textContent = ''; pages = [];
  for (let i = 0; i < N; i++) makePage(i);
  observeAll();
}
let io = null;
function observeAll() {
  if (io) io.disconnect();
  io = new IntersectionObserver(es => {
    for (const e of es) { const p = pages[+e.target.dataset.i]; if (!p) continue; if (e.isIntersecting) mount(p); else unmount(p); }
  }, { root: sc, rootMargin: Math.round(Math.max(600, sc.clientHeight * 1.2)) + 'px 0px' });
  pages.forEach(p => io.observe(p.el));
}
function mount(p) {
  if (p.mounted) return;
  p.mounted = true;
  const k = baseScale(), cw = Math.round(baseW * k), ch = Math.round(baseW * ratio * k);
  p.bg = mk('canvas', 'bg'); p.bg.width = cw; p.bg.height = ch;
  p.ink = mk('canvas', 'ink'); p.ink.width = cw; p.ink.height = ch; p.ink.dataset.i = p.i;
  p.hl = mk('canvas', 'hlc'); p.hl.width = cw; p.hl.height = ch;
  p.el.insertBefore(p.ink, p.el.firstChild); p.el.insertBefore(p.hl, p.ink); p.el.insertBefore(p.bg, p.hl);
  const ctx = p.bg.getContext('2d');
  if (pdf) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch); const pv = PREV.get(p.i); if (pv) ctx.drawImage(pv, 0, 0, cw, ch); } else drawPaper(ctx, cw, ch);
  paintBg(p);
  drawInk(p.i);
  scheduleHd();
}
// draw a PDF page (or paper) into ctx so that the whole page is fullW x fullH pixels, shifted by -ox,-oy
function renderPage(p, ctx, fullW, fullH, ox, oy) {
  if (!pdf) {
    ctx.save(); ctx.translate(-ox, -oy); drawPaper(ctx, fullW, fullH); ctx.restore();
    return { promise: Promise.resolve(), cancel() {} };
  }
  let task = null, dead = false;
  const promise = pdf.getPage(p.i + 1).then(pg => {
    if (dead) throw new Error('cancelled');
    const v1 = pg.getViewport({ scale: 1 }), s = Math.min(fullW / v1.width, fullH / v1.height);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    task = pg.render({ canvasContext: ctx, viewport: pg.getViewport({ scale: s, offsetX: (fullW - v1.width * s) / 2 - ox, offsetY: (fullH - v1.height * s) / 2 - oy }) });
    return task.promise;
  });
  return { promise, cancel() { dead = true; if (task) try { task.cancel(); } catch (e) {} } };
}
function paintBg(p) {
  if (!pdf) { drawPaper(p.bg.getContext('2d'), p.bg.width, p.bg.height); return; }
  // render off-screen, then copy in, so the old picture stays visible until the new one is ready
  const off = document.createElement('canvas'); off.width = p.bg.width; off.height = p.bg.height;
  if (p.task) p.task.cancel();
  const t = p.task = renderPage(p, off.getContext('2d'), off.width, off.height, 0, 0);
  t.promise.then(() => {
    if (p.task === t && p.bg) { p.bg.getContext('2d').drawImage(off, 0, 0); p.task = null; }
    keepPreview(p.i, off);
  }).catch(() => {});
}
// big books: keep a small copy of recently seen pages, so scrolling back shows them at once
// (the sharp version is drawn right after)
const PREV = new Map();
function keepPreview(i, c) {
  if (!pdf || !window.createImageBitmap) return;
  createImageBitmap(c, { resizeWidth: Math.max(1, Math.round(c.width / 2)), resizeHeight: Math.max(1, Math.round(c.height / 2)), resizeQuality: 'medium' }).then(b => {
    const old = PREV.get(i); if (old) old.close();
    PREV.delete(i); PREV.set(i, b);
    while (PREV.size > 16) { const [k, v] = PREV.entries().next().value; v.close(); PREV.delete(k); }
  }).catch(() => {});
}
const nightOn = () => !!pdf && document.documentElement.classList.contains('night');
function MUL() { return pdf ? !nightOn() : meta.bg !== 'dark'; }
// on a night page, black/dark ink is shown light so you can still read it (export keeps the real colours)
function nc(ctx, c) {
  if (!nightOn() || !ctx.canvas.isConnected || typeof c !== 'string' || c[0] !== '#' || c.length < 7) return c;
  const v = parseInt(c.slice(1, 7), 16), l = (0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255;
  return l < 0.3 ? '#e6e8ef' : c;
}
function applyMul() { document.body.classList.toggle('mul', MUL()); HL_A = MUL() ? 0.85 : nightOn() ? 0.5 : 0.38; }
function redrawAll() { applyMul(); pages.forEach(p => { if (p.mounted) { paintBg(p); dropHd(p); drawInk(p.i); } }); scheduleHd(); }
function unmount(p) {
  if (!p.mounted) return;
  p.mounted = false;
  if (p.task) { p.task.cancel(); p.task = null; }
  dropHd(p);
  for (const c of [p.bg, p.hl, p.ink]) if (c) { c.width = c.height = 0; c.remove(); }
  p.bg = p.hl = p.ink = null;
}
let hdT = 0, hdGen = 0;
// The sharp layer is drawn only once the page is still: while a finger is on the screen or the
// page is still moving, nothing heavy runs, so scrolling and zooming stay smooth.
let fingers = 0;
function scheduleHd() { clearTimeout(hdT); hdT = setTimeout(renderHd, 120); }
function stopHd() { for (const p of pages) if (p.hdTask) { p.hdTask.cancel(); p.hdTask = null; } }
function dropHd(p) {
  if (p.hdTask) { p.hdTask.cancel(); p.hdTask = null; }
  if (p.hd) { p.hd.width = 0; p.hd.remove(); p.hd = null; }
  if (p.inkHd) { p.inkHd.width = 0; p.inkHd.remove(); p.inkHd = null; }
  if (p.hlHd) { p.hlHd.width = 0; p.hlHd.remove(); p.hlHd = null; }
  p.hdR = null;
}
function keepHd(p, g) {
  if (p.hdTask) { p.hdTask.cancel(); p.hdTask = null; }
  const o = p.hdR, R = { x: o.x * g, y: o.y * g, w: o.w * g, h: o.h * g, d: o.d / g, stale: true };
  for (const c of [p.hd, p.inkHd, p.hlHd]) if (c) { c.style.left = R.x + 'px'; c.style.top = R.y + 'px'; c.style.width = R.w + 'px'; c.style.height = R.h + 'px'; }
  p.hdR = R; p.snap = null;
}
function renderHd() {
  if (fingers === 0) { pan = null; pinch = null; }   // nothing touches the screen: never stay stuck waiting
  if (pinch || pan || fingers > 0 || S.pid !== null) { scheduleHd(); return; }
  const gen = ++hdGen, d = DPR(), box = sc.getBoundingClientRect();
  for (const p of pages) {
    if (!p.mounted) continue;
    const r = p.el.getBoundingClientRect();
    const x1 = Math.max(r.left, box.left), y1 = Math.max(r.top, box.top), x2 = Math.min(r.right, box.right), y2 = Math.min(r.bottom, box.bottom);
    if (x2 <= x1 || y2 <= y1 || W * d <= p.bg.width * 1.04) { dropHd(p); continue; }
    const m = 120;
    const R = { x: Math.floor(Math.max(0, x1 - r.left - m)), y: Math.floor(Math.max(0, y1 - r.top - m)) };
    R.w = Math.ceil(Math.min(W, x2 - r.left + m)) - R.x; R.h = Math.ceil(Math.min(H, y2 - r.top + m)) - R.y;
    const o = p.hdR;
    if (o && !o.stale && o.x <= x1 - r.left && o.y <= y1 - r.top && o.x + o.w >= x2 - r.left && o.y + o.h >= y2 - r.top) continue;
    hdPage(p, R, Math.min(d, Math.sqrt(6.5e6 / (R.w * R.h))), gen);
  }
}
function hdPage(p, R, d, gen) {
  const off = document.createElement('canvas'); off.width = Math.round(R.w * d); off.height = Math.round(R.h * d);
  if (p.hdTask) p.hdTask.cancel();
  const t = p.hdTask = renderPage(p, off.getContext('2d'), W * d, H * d, R.x * d, R.y * d);
  t.promise.then(() => {
    if (gen !== hdGen && p.hdTask !== t) return;
    if (!p.mounted || p.hdTask !== t) return;
    p.hdTask = null;
    dropHd(p);
    const pos = 'position:absolute;left:' + R.x + 'px;top:' + R.y + 'px;width:' + R.w + 'px;height:' + R.h + 'px;pointer-events:none';
    off.className = 'bg hd'; off.style.cssText = pos;
    const ik = document.createElement('canvas'); ik.width = off.width; ik.height = off.height; ik.className = 'inkhd'; ik.style.cssText = pos;
    const hk = document.createElement('canvas'); hk.width = off.width; hk.height = off.height; hk.className = 'hlhd'; hk.style.cssText = pos;
    p.el.insertBefore(off, p.ink); p.el.insertBefore(hk, p.ink); p.el.insertBefore(ik, p.ink.nextSibling);
    p.hd = off; p.inkHd = ik; p.hlHd = hk; p.hdR = Object.assign({ d }, R);
    drawInk(p.i);
  }).catch(err => {
    if (p.hdTask === t) p.hdTask = null;
    if (err && err.name === 'RenderingCancelledException') return;
    if (String(err && err.message) === 'cancelled') return;
    if (d > 1.05 && p.mounted && gen === hdGen) hdPage(p, R, d * 0.7, gen);   // tablet ran out of room: try a bit smaller
  });
}

// ---------- drawing ----------
const kindOf = s => s.k || (s.hl ? 'hl' : s.sh ? 'shape' : 'pen');
const isRtl = s => /[֐-ࣿ]/.test(s);
function seg(ctx, x1, y1, x2, y2, w) { ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
// pictures in the notebook (from the gallery or the camera)
const IMGS = {};
function imgOf(src) {
  let im = IMGS[src];
  if (!im) {
    im = IMGS[src] = new Image();
    im.onload = () => pages.forEach(p => { if (p.mounted && (ink[p.i] || []).some(x => x.src === src)) { p.snap = null; drawInk(p.i); } });
    im.src = src;
  }
  return im;
}
function preloadImgs() {
  const all = []; for (const k in ink) for (const s of ink[k] || []) if (s.t === 'img') all.push(imgOf(s.src).decode().catch(() => {}));
  return Promise.all(all);
}
function drawItem(ctx, s, k, fade) {
  ctx.globalCompositeOperation = 'source-over';
  const a0 = fade == null ? 1 : fade;
  if (s.t === 'img') {
    const im = imgOf(s.src); ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    if (im.complete && im.naturalWidth) ctx.drawImage(im, s.x * k, s.y * k, s.w * k, s.h * k);
    else { ctx.fillStyle = 'rgba(120,130,150,.15)'; ctx.fillRect(s.x * k, s.y * k, s.w * k, s.h * k); }
    return;
  }
  if (s.t === 'cover') { drawCover(ctx, s, k); return; }
  if (s.t === 'text') {
    ctx.globalAlpha = a0; ctx.fillStyle = nc(ctx, s.c); ctx.shadowBlur = 0;
    ctx.font = (s.s * k) + 'px Plex, system-ui, sans-serif'; ctx.textBaseline = 'top';
    ctx.direction = s.rtl ? 'rtl' : 'ltr'; ctx.textAlign = 'start';
    s.v.split('\n').forEach((ln, i) => ctx.fillText(ln, s.x * k, (s.y + i * s.s * 1.3) * k));
    return;
  }
  const kind = kindOf(s), pt = s.p, n = pt.length;
  ctx.globalAlpha = a0 * (kind === 'hl' ? HL_A : kind === 'pencil' ? 0.82 : kind === 'marker' ? 0.94 : 1);
  ctx.globalCompositeOperation = kind === 'hl' && HL_A > 0.5 ? 'multiply' : 'source-over';
  ctx.strokeStyle = ctx.fillStyle = nc(ctx, s.c); ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.shadowBlur = kind === 'temp' ? 10 * k : 0; ctx.shadowColor = s.c;
  if (n <= 2) { ctx.beginPath(); ctx.arc(pt[0] * k, pt[1] * k, s.w * k / 2, 0, 7); ctx.fill(); ctx.shadowBlur = 0; return; }
  if (kind === 'fountain' || kind === 'brush' || s.pr) {
    for (let i = 0; i < n - 2; i += 2) {
      const dx = pt[i + 2] - pt[i], dy = pt[i + 3] - pt[i + 1];
      let f = 1;
      if (s.pr) f *= 0.35 + 1.1 * (s.pr[i / 2] + s.pr[i / 2 + 1]) / 2;
      if (kind === 'fountain') f *= Math.max(0.45, 1.2 - Math.hypot(dx, dy) / (s.w * 3));
      if (kind === 'brush') f *= 0.16 + 0.95 * Math.abs(Math.sin(Math.atan2(dy, dx) - Math.PI / 4));
      seg(ctx, pt[i] * k, pt[i + 1] * k, pt[i + 2] * k, pt[i + 3] * k, Math.max(0.6, s.w * k * f));
    }
    ctx.shadowBlur = 0; return;
  }
  const path = () => {
    ctx.beginPath(); ctx.moveTo(pt[0] * k, pt[1] * k);
    if (kind === 'shape') for (let i = 2; i < n; i += 2) ctx.lineTo(pt[i] * k, pt[i + 1] * k);
    else { for (let i = 2; i < n - 2; i += 2) ctx.quadraticCurveTo(pt[i] * k, pt[i + 1] * k, (pt[i] + pt[i + 2]) / 2 * k, (pt[i + 1] + pt[i + 3]) / 2 * k); ctx.lineTo(pt[n - 2] * k, pt[n - 1] * k); }
  };
  ctx.lineWidth = s.w * k; path(); ctx.stroke();
  if (kind === 'pencil') {
    ctx.globalAlpha = a0 * 0.35; ctx.save(); ctx.translate(s.w * k * 0.3, s.w * k * 0.2); ctx.lineWidth = s.w * k * 0.6; path(); ctx.stroke(); ctx.restore();
  }
  ctx.shadowBlur = 0;
}
// highlighter goes on its own layer that is multiplied onto the page (text stays black under it);
// pens go on the layer above, solid, like real ink
function hlFirst(list) { list = list || []; const im = s => s.t === 'img', h = s => !s.t && kindOf(s) === 'hl', cv = s => s.t === 'cover'; return list.filter(im).concat(list.filter(h), list.filter(s => !im(s) && !h(s) && !cv(s)), list.filter(cv)); }
function paintInk(i, ctx, hctx, k) {
  const now = performance.now(), isHl = s => !s.t && kindOf(s) === 'hl';
  const put = (s, f) => drawItem(isHl(s) ? hctx : ctx, s, k, f);
  for (const s of hlFirst(ink[i])) put(s, PLAY && s.ar === PLAY.rec && s.at > PLAY.t ? 0.22 : undefined);
  const fade = tempAlpha(now);
  for (const t of S.temp) if (t.page === i) put(t.s, fade);
  if (S.cur && S.curPage === i && S.cur.k !== 'lasso') put(S.cur);
  if (S.cur && S.curPage === i && S.cur.k === 'lasso') {
    const pt = S.cur.p; ctx.globalAlpha = 1; ctx.setLineDash([6, 6]); ctx.strokeStyle = '#2f4fd8'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(pt[0] * k, pt[1] * k); for (let j = 2; j < pt.length; j += 2) ctx.lineTo(pt[j] * k, pt[j + 1] * k); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.globalAlpha = 1; hctx.globalAlpha = 1; ctx.globalCompositeOperation = hctx.globalCompositeOperation = 'source-over';
}
// While a stroke is being drawn, the finished ink is kept as a picture and only the new stroke
// is drawn on top each frame, so writing stays fast even on a page full of notes.
function copyCanvas(c) { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; if (c.width && c.height) o.getContext('2d').drawImage(c, 0, 0); return o; }
function makeSnap(i) {
  const p = pages[i]; if (!p || !p.mounted) return;
  const cur = S.cur; S.cur = null; drawInk(i); S.cur = cur;
  p.snap = { ink: p.ink, hd: p.inkHd, R: p.hdR, a: copyCanvas(p.ink), b: copyCanvas(p.hl), c: p.inkHd ? copyCanvas(p.inkHd) : null, d: p.inkHd ? copyCanvas(p.hlHd) : null };
}
function drawLive(i) {
  const p = pages[i], sn = p && p.snap;
  if (!sn || !p.mounted || sn.ink !== p.ink || sn.hd !== p.inkHd || sn.R !== p.hdR || !S.cur || S.curPage !== i || S.cur.k === 'lasso') return false;
  const isHl = kindOf(S.cur) === 'hl';
  const put = (c, h, src, srcH, k, R) => {
    const x = c.getContext('2d'), y = h.getContext('2d');
    for (const [z, im] of [[x, src], [y, srcH]]) { z.setTransform(1, 0, 0, 1, 0, 0); z.globalAlpha = 1; z.globalCompositeOperation = 'copy'; z.drawImage(im, 0, 0); z.globalCompositeOperation = 'source-over'; if (R) z.setTransform(1, 0, 0, 1, -R.x * R.d, -R.y * R.d); }
    drawItem(isHl ? y : x, S.cur, k);
    x.setTransform(1, 0, 0, 1, 0, 0); y.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = y.globalAlpha = 1; x.globalCompositeOperation = y.globalCompositeOperation = 'source-over';
  };
  const k0 = p.ink.width / U;
  put(p.ink, p.hl, sn.a, sn.b, k0, null);
  if (p.hdR && p.inkHd && sn.c) {
    const R = p.hdR, kk = p.ink.width / W, xc = p.ink.getContext('2d'), hc = p.hl.getContext('2d');
    xc.clearRect(R.x * kk + 1, R.y * kk + 1, R.w * kk - 2, R.h * kk - 2); hc.clearRect(R.x * kk + 1, R.y * kk + 1, R.w * kk - 2, R.h * kk - 2);
    put(p.inkHd, p.hlHd, sn.c, sn.d, W * R.d / U, R);
  }
  return true;
}
function drawInk(i) {
  castDirty = true;
  const p = pages[i]; if (!p || !p.mounted) return;
  const c = p.ink, ctx = c.getContext('2d'), hx0 = p.hl.getContext('2d');
  ctx.globalAlpha = hx0.globalAlpha = 1; ctx.clearRect(0, 0, c.width, c.height); hx0.clearRect(0, 0, c.width, c.height);
  paintInk(i, ctx, hx0, c.width / U);
  const R = p.hdR;
  if (R && p.inkHd) {
    const k0 = c.width / W;   // the sharp layers cover this part, so leave it empty here
    ctx.clearRect(R.x * k0 + 1, R.y * k0 + 1, R.w * k0 - 2, R.h * k0 - 2);
    hx0.clearRect(R.x * k0 + 1, R.y * k0 + 1, R.w * k0 - 2, R.h * k0 - 2);
    const h = p.inkHd, hx = h.getContext('2d'), gx = p.hlHd.getContext('2d');
    for (const x of [hx, gx]) { x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.clearRect(0, 0, h.width, h.height); x.setTransform(1, 0, 0, 1, -R.x * R.d, -R.y * R.d); }
    paintInk(i, hx, gx, W * R.d / U);
    hx.setTransform(1, 0, 0, 1, 0, 0); gx.setTransform(1, 0, 0, 1, 0, 0);
  }
}
let rq = 0, rqPages = new Set();
function req(i) { rqPages.add(i); if (!rq) rq = requestAnimationFrame(() => { rq = 0; const ps = [...rqPages]; rqPages.clear(); ps.forEach(j => { if (!drawLive(j)) { drawInk(j); if (S.cur && S.curPage === j && S.cur.k !== 'lasso' && S.pid !== null) { makeSnap(j); drawLive(j); } } }); }); }
let tempHold = LS.get('temphold', 10000), tempLast = 0, fading = false;
function tempAlpha(now) {
  if (S.cur && S.cur.k === 'temp') return 1;
  const t = now - tempLast - tempHold;
  return t <= 0 ? 1 : Math.max(0, 1 - t / 600);
}
function fadeLoop() {
  if (!S.temp.length) { fading = false; return; }
  fading = true;
  const now = performance.now();
  if (now - tempLast > tempHold) {
    const hit = new Set(S.temp.map(t => t.page));
    if (tempAlpha(now) <= 0) S.temp = [];
    hit.forEach(drawInk);
  }
  if (S.temp.length) requestAnimationFrame(fadeLoop); else fading = false;
}

// ---------- undo / redo ----------
function record(p) { S.undo.push({ p, before: (ink[p] || []).slice() }); if (S.undo.length > 150) S.undo.shift(); S.redo = []; }
function undo() {
  const u = S.undo.pop(); if (!u) { say('ما فيه شي ترجعه'); return; }
  clearSel(); S.redo.push({ p: u.p, before: (ink[u.p] || []).slice() }); ink[u.p] = u.before; drawInk(u.p); save();
}
function redo() {
  const r = S.redo.pop(); if (!r) { say('ما فيه شي تعيده'); return; }
  clearSel(); S.undo.push({ p: r.p, before: (ink[r.p] || []).slice() }); ink[r.p] = r.before; drawInk(r.p); save();
}

// ---------- geometry ----------
function boxOf(s) { return s.t === 'img' || s.t === 'cover' ? [s.x, s.y, s.x + s.w, s.y + s.h] : textBox(s); }
function textBox(s) { const x1 = s.rtl ? s.x - s.bw : s.x; return [x1, s.y, x1 + s.bw, s.y + s.bh]; }
function hit(s, x, y, r) {
  if (s.t === 'img' || s.t === 'cover') return false;   // the eraser leaves pictures and covers alone; delete them with the lasso
  if (s.t === 'text') { const b = textBox(s); return x >= b[0] - r && x <= b[2] + r && y >= b[1] - r && y <= b[3] + r; }
  const m = r + s.w / 2, p = s.p;
  if (p.length <= 2) return Math.hypot(p[0] - x, p[1] - y) < m;
  for (let i = 0; i < p.length - 2; i += 2) {
    const ax = p[i], ay = p[i + 1], dx = p[i + 2] - ax, dy = p[i + 3] - ay, l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
    if (Math.hypot(ax + t * dx - x, ay + t * dy - y) < m) return true;
  }
  return false;
}
function inPoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const xi = poly[i], yi = poly[i + 1], xj = poly[j], yj = poly[j + 1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function bounds(items) {
  let a = [1e9, 1e9, -1e9, -1e9];
  for (const s of items) {
    if (s.t) { const b = boxOf(s); a = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]; continue; }
    for (let i = 0; i < s.p.length; i += 2) { a[0] = Math.min(a[0], s.p[i] - s.w / 2); a[2] = Math.max(a[2], s.p[i] + s.w / 2); a[1] = Math.min(a[1], s.p[i + 1] - s.w / 2); a[3] = Math.max(a[3], s.p[i + 1] + s.w / 2); }
  }
  return a;
}
const r1 = v => Math.round(v * 10) / 10;
function unitsAt(cx, cy, c) { const r = c.getBoundingClientRect(); return [(cx - r.left) / r.width * U, (cy - r.top) / r.width * U]; }
function units(e, c) { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * U, (e.clientY - r.top) / r.width * U, U / r.width]; }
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

// ---------- selection (lasso): move, copy, recolour, delete your own writing ----------
let selEl = null, selBar = null;
function clearSel() { S.sel = null; if (selEl) { selEl.remove(); selBar.remove(); selEl = selBar = null; } }
function placeSel() {
  if (!S.sel || !selEl) return;
  const p = pages[S.sel.page]; if (!p) return;
  if (selEl.parentNode !== p.el) { p.el.appendChild(selEl); p.el.appendChild(selBar); }
  const b = bounds(S.sel.items), k = W / U, pad = 8;
  selEl.style.left = (b[0] * k - pad) + 'px'; selEl.style.top = (b[1] * k - pad) + 'px';
  selEl.style.width = ((b[2] - b[0]) * k + pad * 2) + 'px'; selEl.style.height = ((b[3] - b[1]) * k + pad * 2) + 'px';
  selBar.style.left = Math.max(4, b[0] * k - pad) + 'px';
  selBar.style.top = (b[1] * k - pad - 50 > 4 ? b[1] * k - pad - 50 : b[3] * k + pad + 8) + 'px';
}
function makeSel(page, items) {
  clearSel();
  if (!items.length) { say('ما تحدد شي. لف حول الكتابة'); return; }
  S.sel = { page, items };
  selEl = mk('div', 'sel'); selBar = mk('div', 'selbar');
  const act = (n, fn) => { const b = mk('button', '', selBar, n); b.type = 'button'; b.onclick = fn; };
  act('حذف', () => { record(page); ink[page] = ink[page].filter(s => !S.sel.items.includes(s)); clearSel(); drawInk(page); save(); });
  act('نسخ', () => {
    record(page);
    const copies = S.sel.items.map(s => { const c = JSON.parse(JSON.stringify(s)); move(c, 30, 30); return c; });
    ink[page] = ink[page].concat(copies); drawInk(page); save(); makeSel(page, copies);
  });
  const grow = f => { record(page); const b = bounds(S.sel.items), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; S.sel.items.forEach(s => scaleItem(s, f, cx, cy)); placeSel(); drawInk(page); save(); };
  act('كبّر', () => grow(1.2));
  act('صغّر', () => grow(1 / 1.2));
  act('لوّن', () => { record(page); const c = slots[S.slot].c; S.sel.items.forEach(s => s.c = c); drawInk(page); save(); say('تلوّن'); });
  act('صورة', () => { const b = bounds(S.sel.items); cropClip(page, b[0] - 6, b[1] - 6, b[2] + 6, b[3] + 6); });
  if (S.sel.items.some(x => x.t !== 'cover')) act('غطّها', () => { const b = bounds(S.sel.items); addCover(page, b[0] - 6, b[1] - 6, b[2] + 6, b[3] + 6); });
  if (S.sel.items.some(x => !x.t)) { act('حل ✨', () => solveInk(page, S.sel.items)); act('حوّل لكتابة', () => toText(page, S.sel.items)); }
  act('تم', () => clearSel());
  let drag = null;
  selEl.addEventListener('pointerdown', e => {
    e.stopPropagation(); e.preventDefault();
    try { selEl.setPointerCapture(e.pointerId); } catch (x) {}
    record(page); drag = { x: e.clientX, y: e.clientY };
  });
  selEl.addEventListener('pointermove', e => {
    if (!drag) return;
    const k = U / W, dx = (e.clientX - drag.x) * k, dy = (e.clientY - drag.y) * k;
    drag = { x: e.clientX, y: e.clientY };
    S.sel.items.forEach(s => move(s, dx, dy)); placeSel(); req(page);
  });
  selEl.addEventListener('pointerup', () => { if (drag) { drag = null; S.sel.items.forEach(s => { if (s.p) s.p = s.p.map(r1); }); save(); } });
  placeSel();
}
function scaleItem(s, f, cx, cy) {
  const X = v => cx + (v - cx) * f, Y = v => cy + (v - cy) * f;
  if (s.t === 'img' || s.t === 'cover') { s.x = r1(X(s.x)); s.y = r1(Y(s.y)); s.w = r1(s.w * f); s.h = r1(s.h * f); return; }
  if (s.t === 'text') { s.x = r1(X(s.x)); s.y = r1(Y(s.y)); s.s = r1(s.s * f); s.bw = r1(s.bw * f); s.bh = r1(s.bh * f); return; }
  for (let i = 0; i < s.p.length; i += 2) { s.p[i] = r1(X(s.p[i])); s.p[i + 1] = r1(Y(s.p[i + 1])); }
  s.w = r1(s.w * f);
}
function move(s, dx, dy) {
  if (s.t) { s.x += dx; s.y += dy; return; }
  for (let i = 0; i < s.p.length; i += 2) { s.p[i] += dx; s.p[i + 1] += dy; }
}

// ---------- text ----------
let ta = null, taInfo = null;
function openText(page, c, x, y, existing) {
  commitText();
  const r = c.getBoundingClientRect(), k = r.width / U;
  ta = mk('textarea', '', document.body); ta.dir = 'auto';
  const size = existing ? existing.s : textPen.w, color = existing ? existing.c : textPen.c;
  ta.style.cssText = 'position:fixed;z-index:8;min-width:200px;min-height:' + (size * k * 1.7) + 'px;resize:both;border:1.5px dashed var(--accent);border-radius:8px;background:rgba(255,255,255,.94);padding:4px 6px;outline:0;' +
    'font:' + (size * k) + 'px/1.3 Plex,system-ui,sans-serif;color:' + color + ';top:' + (r.top + y * k - 6) + 'px;right:' + Math.max(8, innerWidth - (r.left + x * k) - 8) + 'px';
  if (existing) ta.value = existing.v;
  taInfo = { page, x, y, size, color, old: existing || null };
  setTimeout(() => ta && ta.focus(), 30);
  ta.addEventListener('blur', () => setTimeout(commitText, 0));
}
function commitText() {
  if (!ta) return;
  const v = ta.value.replace(/\s+$/, ''), info = taInfo, box = ta;
  ta = null; taInfo = null; box.remove();
  if (!v && !info.old) return;
  record(info.page);
  const list = ink[info.page] || [];
  const next = info.old ? list.filter(s => s !== info.old) : list.slice();
  if (v) {
    const m = document.createElement('canvas').getContext('2d'); m.font = info.size + 'px Plex, system-ui, sans-serif';
    const lines = v.split('\n'), rtl = isRtl(v);
    const bw = Math.max(...lines.map(l => m.measureText(l).width));
    next.push({ t: 'text', c: info.color, s: info.size, x: r1(info.x), y: r1(info.y), rtl, v, bw: r1(bw), bh: r1(lines.length * info.size * 1.3) });
  }
  ink[info.page] = next; drawInk(info.page); save();
}

// ---------- pen hover circle ----------
const hover = mk('div', '', document.body);
hover.style.cssText = 'position:fixed;z-index:5;pointer-events:none;border-radius:50%;border:1.5px solid rgba(20,24,43,.55);box-shadow:0 0 0 1px rgba(255,255,255,.8);display:none;transform:translate(-50%,-50%)';
pagesEl.addEventListener('pointermove', e => {
  if (e.pointerType !== 'pen' || e.buttons || S.eye) { hover.style.display = 'none'; return; }
  const c = e.target.closest && e.target.closest('canvas.ink'); if (!c) { hover.style.display = 'none'; return; }
  const k = c.getBoundingClientRect().width / U;
  const w = S.tool === 'eraser' ? 34 : S.tool === 'temp' ? 8 : Math.max(6, (active().w || 3) * (S.tool === 'slot' ? 1 : 1) + 4);
  hover.style.display = 'block'; hover.style.width = hover.style.height = w + 'px';
  hover.style.left = e.clientX + 'px'; hover.style.top = e.clientY + 'px';
  hover.style.background = S.tool === 'eraser' ? 'rgba(255,255,255,.4)' : 'transparent';
}, true);
pagesEl.addEventListener('pointerleave', () => hover.style.display = 'none');

// ---------- pen and finger input on the pages ----------
pagesEl.addEventListener('pointerdown', e => {
  const c = e.target.closest && e.target.closest('canvas.ink'); if (!c || S.eye || COLS > 1) return;
  if (e.pointerType === 'pen') S.penSeen = true;
  if ((S.penSeen && e.pointerType === 'touch') || S.pid !== null || pinch) return;
  e.preventDefault(); hover.style.display = 'none';
  const [x, y, perPx] = units(e, c), i = +c.dataset.i;
  if (S.tool !== 'lasso' && S.tool !== 'eraser' && coverTap(i, x, y)) { coverDone = true; return; }
  if (S.tool === 'text') {
    const old = (ink[i] || []).slice().reverse().find(s => s.t === 'text' && hit(s, x, y, 6));
    openText(i, c, old ? old.x : x, old ? old.y : y, old); return;
  }
  commitText();
  if (S.tool === 'lasso' && S.sel) clearSel();
  try { c.setPointerCapture(e.pointerId); } catch (x2) {}
  S.pid = e.pointerId; S.curPage = i; S.canvas = c;
  if (S.tool === 'eraser') { S.er = { before: (ink[i] || []).slice(), hit: false, r: 12 * 1.4 * perPx }; hover.style.display = 'none'; eraserRing(e); erase(i, x, y); return; }
  if (S.tool === 'lasso') { S.cur = { k: 'lasso', p: [x, y] }; req(i); return; }
  if (S.tool === 'temp') { S.cur = { k: 'temp', c: '#ff3b30', w: r1(4 * perPx), p: [r1(x), r1(y)] }; req(i); return; }
  const pen = active();
  const w = pen.w * perPx * Z;
  if (S.tool === 'shape') { S.cur = { k: 'shape', c: pen.c, w: r1(w), p: [r1(x), r1(y), r1(x), r1(y)], a: [x, y] }; req(i); return; }
  if (S.tool === 'hl') { S.cur = { k: 'hl', c: pen.c, w: r1(Math.max(w, 6 * perPx * Z)), p: [r1(x), r1(y)] }; if (ruleStart(e, c)) { req(i); return; } if (hlStraight) { S.cur.line = [x, y]; S.cur.p.push(r1(x), r1(y)); } holdArm(); req(i); return; }
  S.cur = { k: pen.k, c: pen.c, w: r1(w), p: [r1(x), r1(y)] };
  if (e.pointerType === 'pen' && e.pressure > 0 && pen.k !== 'marker') S.cur.pr = [Math.round(e.pressure * 100) / 100];
  if (ruleStart(e, c)) { req(i); return; }
  holdArm();
  req(i);
});
// Hold the pen still at the end of a stroke and it becomes a clean line (or circle / rectangle),
// like Huawei Notes and iPad. Keep holding and move: the line follows the pen.
let holdT = 0, holdAt = null;
function holdArm(x, y) { clearTimeout(holdT); holdAt = x == null ? null : [x, y]; holdT = setTimeout(snapShape, 1000); }
function snapLine(x1, y1, x2, y2) {
  const a = Math.atan2(y2 - y1, x2 - x1), L = Math.hypot(x2 - x1, y2 - y1), st = Math.PI / 4;
  const near = Math.round(a / st) * st;
  if (Math.abs(a - near) < 0.07) return [x1, y1, x1 + L * Math.cos(near), y1 + L * Math.sin(near)];
  return [x1, y1, x2, y2];
}
function snapShape() {
  const c = S.cur; if (!c || S.pid === null || c.line || c.snapped || !c.p || c.p.length < 8) return;
  if (!['pen', 'fountain', 'pencil', 'marker', 'brush', 'hl'].includes(c.k)) return;
  const p = c.p, n = p.length / 2;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, len = 0;
  for (let j = 0; j < p.length; j += 2) { x0 = Math.min(x0, p[j]); x1 = Math.max(x1, p[j]); y0 = Math.min(y0, p[j + 1]); y1 = Math.max(y1, p[j + 1]); if (j) len += Math.hypot(p[j] - p[j - 2], p[j + 1] - p[j - 1]); }
  const diag = Math.hypot(x1 - x0, y1 - y0); if (diag < 8) return;
  const sx = p[0], sy = p[1], ex = p[p.length - 2], ey = p[p.length - 1];
  const closed = Math.hypot(ex - sx, ey - sy) < diag * 0.22 && len > diag * 1.8 && c.k !== 'hl';
  c.snapped = true; delete c.pr;
  if (c.k !== 'hl') c.k = 'shape';
  if (!closed) { c.line = [sx, sy]; c.p = snapLine(sx, sy, ex, ey).map(r1); }
  else {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.max(1, (x1 - x0) / 2), ry = Math.max(1, (y1 - y0) / 2);
    let eErr = 0, rErr = 0;
    for (let j = 0; j < p.length; j += 2) {
      const u = (p[j] - cx) / rx, v = (p[j + 1] - cy) / ry;
      eErr += Math.abs(Math.hypot(u, v) - 1);
      rErr += Math.min(Math.abs(Math.abs(u) - 1), Math.abs(Math.abs(v) - 1));
    }
    let kind = eErr <= rErr ? 'ellipse' : 'rect';
    let bx0 = x0, by0 = y0, bx1 = x1, by1 = y1;
    if (Math.abs(rx - ry) / Math.max(rx, ry) < 0.18) { const r = (rx + ry) / 2; bx0 = cx - r; bx1 = cx + r; by0 = cy - r; by1 = cy + r; }
    c.p = shapePoints(kind, bx0, by0, bx1, by1).map(r1);
  }
  if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) {}
  req(S.curPage);
}

// a soft see-through circle that shows where the eraser is rubbing
const ring = mk('div', '', document.body);
ring.style.cssText = 'position:fixed;z-index:5;pointer-events:none;border-radius:50%;display:none;transform:translate(-50%,-50%);background:radial-gradient(circle,rgba(140,150,170,.28) 0,rgba(140,150,170,.22) 60%,rgba(140,150,170,.06) 100%);border:1.5px solid rgba(90,100,120,.45);box-shadow:0 0 10px 2px rgba(120,130,150,.35);backdrop-filter:blur(1.5px);-webkit-backdrop-filter:blur(1.5px)';
function eraserRing(e) {
  if (!e) { ring.style.display = 'none'; return; }
  const d = Math.round(2 * 12 * 1.4); ring.style.width = ring.style.height = d + 'px';
  ring.style.left = e.clientX + 'px'; ring.style.top = e.clientY + 'px'; ring.style.display = 'block';
}
// the eraser rubs out only the part of a line it touches (like a real eraser); or whole lines, if you choose
let erWhole = LS.get('erwhole', false);
function erase(i, x, y) {
  const list = ink[i] || [], r = S.er.r, out = []; let changed = false;
  for (const s of list) {
    if (!hit(s, x, y, r)) { out.push(s); continue; }
    changed = true;
    if (erWhole || s.t || kindOf(s) === 'shape' || s.p.length <= 4) continue;
    // cut the line where the eraser passed, keep the pieces on both sides
    const p = s.p, m = r + s.w * 0.35; let run = [], pr = [];
    const flush = () => { if (run.length >= 4) { const n = Object.assign({}, s, { p: run }); if (s.pr) n.pr = pr; else delete n.pr; out.push(n); } run = []; pr = []; };
    for (let j = 0; j < p.length; j += 2) {
      if (Math.hypot(p[j] - x, p[j + 1] - y) < m) { flush(); continue; }
      run.push(p[j], p[j + 1]); if (s.pr) pr.push(s.pr[j / 2]);
    }
    flush();
  }
  if (changed) { ink[i] = out; S.er.hit = true; drawInk(i); }
}
function openEraserMenu(anchor) {
  closeMenus(); menu.textContent = '';
  mk('h5', '', menu, 'الممحاة');
  menuItem('ممحاة جزئية: تمسح اللي تمر عليه بس', ICON.eraser, !erWhole, () => { erWhole = false; LS.set('erwhole', false); closeMenus(); });
  menuItem('تمسح الخط كامل', ICON.eraser, erWhole, () => { erWhole = true; LS.set('erwhole', true); closeMenus(); });
  showMenu(anchor);
}
pagesEl.addEventListener('pointermove', e => {
  if (e.pointerId !== S.pid) return;
  e.preventDefault();
  if (S.er) eraserRing(e);
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  for (const v of (evs.length ? evs : [e])) {
    const [x, y] = units(v, S.canvas);
    if (S.er) { erase(S.curPage, x, y); continue; }
    if (!S.cur) continue;
    if (S.cur.rule) { const q = ruleProject(v.clientX, v.clientY, S.cur.rule), [ux, uy] = unitsAt(q[0], q[1], S.canvas); S.cur.p = [S.cur.p[0], S.cur.p[1], r1(ux), r1(uy)]; continue; }
    if (S.cur.a) { S.cur.p = shapePoints(shapePen.s, S.cur.a[0], S.cur.a[1], x, y).map(r1); continue; }
    if (S.cur.line) { S.cur.p = snapLine(S.cur.line[0], S.cur.line[1], x, y).map(r1); continue; }
    if (S.cur.snapped) continue;
    const p = S.cur.p, lx = p[p.length - 2], ly = p[p.length - 1];
    if (Math.abs(x - lx) + Math.abs(y - ly) > 0.8) { p.push(r1(x), r1(y)); if (S.cur.pr) S.cur.pr.push(Math.round((v.pressure || 0.5) * 100) / 100); }
    if (!holdAt || Math.hypot(x - holdAt[0], y - holdAt[1]) > 3) holdArm(x, y);
  }
  if (S.cur) req(S.curPage);
});
function end(e) {
  if (e.pointerId !== S.pid) return;
  S.pid = null;
  const i = S.curPage;
  if (pages[i]) pages[i].snap = null;
  eraserRing(null);
  if (S.er) { if (S.er.hit) { S.undo.push({ p: i, before: S.er.before }); S.redo = []; save(); } S.er = null; return; }
  clearTimeout(holdT);
  const s = S.cur; S.cur = null;
  if (!s) return;
  delete s.line; delete s.snapped; delete s.rule;
  if (s.k === 'lasso') {
    const poly = s.p;
    const picked = (ink[i] || []).filter(it => {
      if (it.t) { const b = boxOf(it); return inPoly((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, poly); }
      let inside = 0; const n = it.p.length / 2;
      for (let j = 0; j < it.p.length; j += 2) if (inPoly(it.p[j], it.p[j + 1], poly)) inside++;
      return inside / n >= 0.5;
    });
    drawInk(i); if (picked.length) makeSel(i, picked); else regionSel(i, poly); return;
  }
  if (s.k === 'temp') { S.temp.push({ page: i, s }); tempLast = performance.now(); if (!fading) requestAnimationFrame(fadeLoop); return; }
  delete s.a;
  if (REC) { s.ar = REC.rec; s.at = Math.max(0, Math.round(performance.now() - REC.t0 - 800)); }
  record(i);
  (ink[i] = ink[i] || []).push(s); drawInk(i); save();
  autoPage(i, s);
}
pagesEl.addEventListener('pointerup', end);
pagesEl.addEventListener('pointercancel', e => { eraserRing(null); if (e.pointerId === S.pid && S.cur && S.cur.k !== 'temp') { S.cur = null; S.pid = null; drawInk(S.curPage); } else end(e); });

// ---------- pan and pinch-zoom: only the pages move, the tools stay put ----------
let pinch = null, pan = null, fling = 0;
function touchesFor(e) {
  const all = [...e.touches];
  return S.eye ? all : all.filter(t => t.touchType !== 'stylus');
}
// tap with two fingers = undo, three fingers = redo (like Huawei Notes and GoodNotes)
let tap = null;
function tapTrack(e) {
  const fingers = [...e.touches].filter(t => t.touchType !== 'stylus');
  if (e.type === 'touchstart') {
    if (!tap || !e.touches.length) tap = { t: performance.now(), n: 0, moved: false, at: {} };
    if (fingers.length !== e.touches.length) { tap.moved = true; return; }
    tap.n = Math.max(tap.n, fingers.length);
    for (const f of e.changedTouches) tap.at[f.identifier] = [f.clientX, f.clientY];
  } else if (e.type === 'touchmove' && tap) {
    for (const f of e.changedTouches) { const a = tap.at[f.identifier]; if (a && Math.hypot(f.clientX - a[0], f.clientY - a[1]) > 14) tap.moved = true; }
  } else if (e.type === 'touchcancel') tap = null;
  else if (tap && !e.touches.length) {
    const t = tap; tap = null;
    if (!t.moved && performance.now() - t.t < 350 && t.n >= 2) {
      if (t.n === 2) { undo(); say('تراجع'); } else { redo(); say('إعادة'); }
    }
  }
}
for (const ev of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) sc.addEventListener(ev, tapTrack, { passive: true, capture: true });
sc.addEventListener('touchstart', e => {
  if (e.target.closest && (e.target.closest('.sel') || e.target.closest('.selbar'))) return;
  cancelAnimationFrame(fling);
  const ts = touchesFor(e);
  if (ts.length >= 2) {
    if (S.pid !== null) { if (S.er) { ink[S.curPage] = S.er.before; S.er = null; } if (S.cur && S.cur.k === 'temp') S.cur = null; S.cur = null; S.pid = null; if (pages[S.curPage]) pages[S.curPage].snap = null; eraserRing(null); drawInk(S.curPage); }
    const [a, b] = ts, r = sc.getBoundingClientRect();
    const mx = (a.clientX + b.clientX) / 2 - r.left, my = (a.clientY + b.clientY) / 2 - r.top;
    pinch = { d0: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z0: Z, m0: [mx, my], m: [mx, my], f: 1, c: [sc.scrollLeft + mx, sc.scrollTop + my] };
    pagesEl.style.transformOrigin = pinch.c[0] + 'px ' + pinch.c[1] + 'px';
    pan = null; e.preventDefault(); return;
  }
  if (ts.length === 1 && (S.eye || COLS > 1 || (S.penSeen && ts[0].touchType !== 'stylus'))) {
    pan = { x: ts[0].clientX, y: ts[0].clientY, t: performance.now(), vx: 0, vy: 0 };
  }
}, { passive: false });
sc.addEventListener('touchmove', e => {
  if (pgDrag) { e.preventDefault(); return; }
  const ts = touchesFor(e);
  if (pinch && ts.length >= 2) {
    e.preventDefault();
    const [a, b] = ts, r = sc.getBoundingClientRect();
    const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    const m = [(a.clientX + b.clientX) / 2 - r.left, (a.clientY + b.clientY) / 2 - r.top];
    // two fingers moving together = scroll the page (no zoom) until the fingers clearly spread or pinch
    if (!pinch.zoom && Math.abs(d / pinch.d0 - 1) < 0.12) {
      const now = performance.now(), dt = Math.max(1, now - (pinch.t || now - 16)), dx = m[0] - pinch.m[0], dy = m[1] - pinch.m[1];
      sc.scrollLeft -= dx; sc.scrollTop -= dy;
      pinch.vx = 0.7 * (dx / dt) + 0.3 * (pinch.vx || 0); pinch.vy = 0.7 * (dy / dt) + 0.3 * (pinch.vy || 0); pinch.t = now;
      pinch.m = m; pinch.m0 = m; pinch.f = 1; pinch.c = [sc.scrollLeft + m[0], sc.scrollTop + m[1]];
      return;
    }
    if (!pinch.zoom) { pinch.zoom = true; pinch.d0 = d; pinch.m0 = m; pinch.c = [sc.scrollLeft + m[0], sc.scrollTop + m[1]]; pagesEl.style.transformOrigin = pinch.c[0] + 'px ' + pinch.c[1] + 'px'; }
    const z2 = Math.max(MINZ, Math.min(MAXZ, pinch.z0 * d / pinch.d0));
    pinch.f = z2 / pinch.z0;
    pinch.m = m;
    pagesEl.style.transform = 'translate(' + (pinch.m[0] - pinch.m0[0]) + 'px,' + (pinch.m[1] - pinch.m0[1]) + 'px) scale(' + pinch.f + ')';
    return;
  }
  if (pan && ts.length === 1) {
    e.preventDefault();
    const t = ts[0], now = performance.now(), dt = Math.max(1, now - pan.t);
    const dx = t.clientX - pan.x, dy = t.clientY - pan.y;
    sc.scrollLeft -= dx; sc.scrollTop -= dy;
    pan.vx = 0.8 * (dx / dt) + 0.2 * pan.vx; pan.vy = 0.8 * (dy / dt) + 0.2 * pan.vy;
    pan.x = t.clientX; pan.y = t.clientY; pan.t = now;
  }
}, { passive: false });
function endTouch(e) {
  if (pinch && touchesFor(e).length < 2) {
    const c = pinch.c, f = pinch.f, m = pinch.m, P = pinch;
    pinch = null;
    pagesEl.style.transform = '';
    if (!P.zoom || Math.abs(f - 1) <= 0.01) {
      if (P.zoom) { sc.scrollLeft = c[0] - m[0]; sc.scrollTop = c[1] - m[1]; }
      const stale = performance.now() - (P.t || 0) > 90;
      if (!P.zoom && !stale) glide(P.vx || 0, P.vy || 0); else scheduleHd();
    } else {
      zoomAt(Z * f, c, m);
    }
    return;
  }
  if (pan && touchesFor(e).length === 0) {
    const stale = performance.now() - pan.t > 90;
    const vx = pan.vx, vy = pan.vy; pan = null;
    if (!stale) glide(vx, vy);
  }
}
// keep sliding after a quick swipe and slow down gently, like a phone list
function glide(vx, vy) {
  cancelAnimationFrame(fling);
  if (Math.abs(vx) < 0.12 && Math.abs(vy) < 0.12) { scheduleHd(); return; }
  const cap = 8; vx = Math.max(-cap, Math.min(cap, vx * 1.15)); vy = Math.max(-cap, Math.min(cap, vy * 1.15));
  let last = performance.now();
  const step = now => {
    const dt = Math.min(40, now - last); last = now;
    const l = sc.scrollLeft, t = sc.scrollTop;
    sc.scrollLeft -= vx * dt; sc.scrollTop -= vy * dt;
    const k = Math.pow(0.9975, dt); vx *= k; vy *= k;
    const stuck = sc.scrollLeft === l && sc.scrollTop === t;
    if (!stuck && (Math.abs(vx) > 0.03 || Math.abs(vy) > 0.03)) fling = requestAnimationFrame(step);
    else { fling = 0; scheduleHd(); }
  };
  fling = requestAnimationFrame(step);
}
sc.addEventListener('touchend', endTouch);
sc.addEventListener('touchcancel', endTouch);
// zoom to z keeping one spot of the page in place: c = that spot in scroll coordinates (before),
// m = where it must end up on the screen (relative to the scroller)
function zoomAt(z, c, m) {
  m = m || [sc.clientWidth / 2, sc.clientHeight / 2];
  c = c || [sc.scrollLeft + m[0], sc.scrollTop + m[1]];
  const sr = sc.getBoundingClientRect(), i = pageNear(c[0], c[1]);
  const pr = pages[i].el.getBoundingClientRect();
  const fx = (c[0] - (pr.left - sr.left + sc.scrollLeft)) / W, fy = (c[1] - (pr.top - sr.top + sc.scrollTop)) / H;
  Z = Math.max(MINZ, Math.min(MAXZ, z));
  layout();
  const nr = pages[i].el.getBoundingClientRect();
  sc.scrollLeft = nr.left - sr.left + sc.scrollLeft + fx * W - m[0];
  sc.scrollTop = nr.top - sr.top + sc.scrollTop + fy * H - m[1];
}
$('zoom').onclick = () => zoomAt(1);
sc.addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); const r = sc.getBoundingClientRect(); zoomAt(Z * (e.deltaY < 0 ? 1.1 : 0.9), null, [e.clientX - r.left, e.clientY - r.top]); } }, { passive: false });

// ---------- page number, jumping ----------
function currentPage() { const mid = sc.scrollTop + sc.clientHeight / 2 - PAD; return Math.max(0, Math.min(N - 1, Math.floor(mid / (H + GAP)) * COLS)); }
function scrollToPage(i) { sc.scrollTop = PAD + Math.floor(i / COLS) * (H + GAP) - 8; }
// the page closest to a spot given in scroll coordinates
function pageNear(x, y) {
  const row = Math.max(0, Math.floor((y - PAD) / (H + GAP))), a = Math.min(N - 1, row * COLS);
  let best = a, bd = Infinity;
  for (let j = a; j < Math.min(N, a + COLS); j++) {
    const el = pages[j].el, cx = el.offsetLeft + W / 2;
    const d = Math.abs(x - cx); if (d < bd) { bd = d; best = j; }
  }
  return best;
}
// zoomed out to many pages: a tap opens that page at normal size
pagesEl.addEventListener('click', e => {
  if (pgHold.skip) { pgHold.skip = false; return; }
  if (COLS < 2) {
    if (coverDone) { coverDone = false; return; }
    const c = e.target.closest && e.target.closest('canvas.ink'); if (!c || !downAt) return;
    if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 10 || performance.now() - downAt.t > 450) return;
    const [x, y] = units(e, c); coverTap(+c.dataset.i, x, y);
    return;
  }
  const el = e.target.closest && e.target.closest('.page'); if (!el) return;
  const i = +el.dataset.i; Z = 1; layout(); scrollToPage(i);
});
// double tap (when the finger isn't writing) = zoom in there, double tap again = back to normal
let dtap = null;
sc.addEventListener('touchend', e => {
  if (e.touches.length || e.changedTouches.length !== 1) return;
  const t = e.changedTouches[0];
  if (t.touchType === 'stylus' || !(S.eye || S.penSeen) || COLS > 1) { dtap = null; return; }
  const now = performance.now();
  if (dtap && now - dtap.t < 320 && Math.hypot(t.clientX - dtap.x, t.clientY - dtap.y) < 30 && !dtap.moved) {
    dtap = null;
    const r = sc.getBoundingClientRect();
    zoomAt(Z > 1.3 ? 1 : 2.5, null, [t.clientX - r.left, t.clientY - r.top]);
    return;
  }
  dtap = { t: now, x: t.clientX, y: t.clientY };
}, { passive: true });
let ps = 0, lastShown = -1;
function onScroll() {
  const c = currentPage();
  if (c !== lastShown) { lastShown = c; $('pg').textContent = ar(c + 1) + ' / ' + ar(N); markThumb(c); }
  clearTimeout(ps); ps = setTimeout(() => { try { Q.setPage(id, c); } catch (e) {} }, 800);
}
sc.addEventListener('scroll', () => { onScroll(); stopHd(); scheduleHd(); }, { passive: true });
for (const ev of ['touchstart', 'touchend', 'touchcancel']) sc.addEventListener(ev, e => { fingers = e.touches.length; if (fingers) stopHd(); else scheduleHd(); }, { passive: true, capture: true });
$('pg').onclick = () => { $('jumpN').value = currentPage() + 1; $('jump').classList.add('on'); };
$('jumpX').onclick = () => $('jump').classList.remove('on');
$('jumpGo').onclick = () => { const n = parseInt($('jumpN').value, 10); $('jump').classList.remove('on'); if (n >= 1 && n <= N) scrollToPage(n - 1); };
let rt = 0;
window.addEventListener('resize', () => { if (ta) return; clearTimeout(rt); rt = setTimeout(() => { const c = currentPage(); layout(true); scrollToPage(c); placeBar(); }, 200); });

// ---------- pages panel at the side: thumbnails, saved pages, page tools ----------
const strip = $('strip'), thumbsEl = $('thumbs'), opsEl = $('ops');
let tio = null, onlyMarked = false;
const marksKey = 'marks:' + id;
let marks = LS.get(marksKey, []);
function setMarks(m) { marks = [...new Set(m)].filter(n => n >= 0 && n < N).sort((x, y) => x - y); LS.set(marksKey, marks); }
function toggleStrip(force) {
  const on = force != null ? force : !strip.classList.contains('on');
  strip.classList.toggle('on', on); sc.classList.toggle('strip-on', on); pagesBtn.classList.toggle('on', on);
  if (on) buildStrip();
  placeBar();
  setTimeout(() => { const c = currentPage(); if (Z === 1) { layout(); scrollToPage(c); } }, 230);
}
const MARK = 'M7 4h10v16l-5-4-5 4z';
function buildStrip() {
  strip.querySelector('.head') || (() => {
    const h = mk('div', 'head'); strip.insertBefore(h, thumbsEl);
    mk('h3', '', h, 'جميع الصفحات');
    const x = ib(h, 'إغلاق', 'M6 6l12 12M18 6L6 18', () => toggleStrip(false));
    const seg = mk('div', 'pseg'); strip.insertBefore(seg, thumbsEl);
    [[false, 'كل الصفحات', ICON.grid], [true, 'المحفوظة', MARK]].forEach(([v, n, ic]) => {
      const b = mk('button', '', seg); b.type = 'button'; b.appendChild(svg(ic)); mk('span', '', b, n);
      b.onclick = () => { onlyMarked = v; buildStrip(); };
      b.dataset.v = v;
    });
  })();
  strip.querySelectorAll('.pseg button').forEach(b => b.classList.toggle('on', (b.dataset.v === 'true') === onlyMarked));
  thumbsEl.textContent = ''; opsEl.textContent = '';
  if (tio) tio.disconnect();
  tio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { renderThumb(e.target); tio.unobserve(e.target); } }), { root: thumbsEl, rootMargin: '400px 0px' });
  const tw = 150, th = Math.round(tw * ratio);
  const list = onlyMarked ? marks.filter(n => n < N) : [...Array(N).keys()];
  if (!list.length) mk('p', 'empty', thumbsEl, onlyMarked ? 'ما حفظت ولا صفحة. اضغط علامة الحفظ فوق أي صفحة.' : '');
  for (const i of list) {
    const b = mk('div', 'thumb', thumbsEl); b.dataset.i = i;
    const box = mk('div', 'tbox', b);
    const c = mk('canvas', '', box); c.width = tw * 2; c.height = th * 2; c.style.width = tw + 'px'; c.style.height = th + 'px';
    const m = mk('button', 'mark' + (marks.includes(i) ? ' on' : ''), box); m.type = 'button'; m.setAttribute('aria-label', 'احفظ الصفحة'); m.appendChild(svg(MARK));
    m.onclick = e => { e.stopPropagation(); setMarks(marks.includes(i) ? marks.filter(n => n !== i) : marks.concat(i)); m.classList.toggle('on', marks.includes(i)); if (onlyMarked) buildStrip(); };
    mk('span', '', b, ar(i + 1));
    b.onclick = () => scrollToPage(i);
    tio.observe(b);
  }
  const op = (n, icon, fn) => { const b = ib(opsEl, n, icon, () => fn(b), 'op'); mk('span', '', b, n); return b; };
  if (meta.type === 'notebook') {
    op('أضف صفحة', ICON.plus, () => insertPage(currentPage() + 1));
    op('كرر', 'M8 8h11v11H8zM5 16V5h11', () => insertPage(currentPage() + 1, true));
    let arm = 0;
    op('احذف', 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', b => {
      if (N <= 1) { say('هذي آخر صفحة'); return; }
      if (Date.now() - arm < 2500) { deletePage(currentPage()); return; }
      arm = Date.now(); b.classList.add('danger'); b.lastChild.textContent = 'متأكد؟';
      setTimeout(() => { b.classList.remove('danger'); b.lastChild.textContent = 'احذف'; }, 2500);
    });
  } else {
    mk('span', 'count', opsEl, ar(N) + ' صفحة · ' + ar(marks.length) + ' محفوظة');
  }
  lastShown = -1; onScroll();
}
function renderThumb(b) {
  const i = +b.dataset.i, c = b.querySelector('canvas'), ctx = c.getContext('2d'), cw = c.width, ch = c.height;
  const inkLayer = () => { const k = cw / U; for (const s of hlFirst(ink[i])) drawItem(ctx, s, k); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; };
  if (pdf) {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch);
    pdf.getPage(i + 1).then(pg => {
      const v1 = pg.getViewport({ scale: 1 }), s = Math.min(cw / v1.width, ch / v1.height);
      return pg.render({ canvasContext: ctx, viewport: pg.getViewport({ scale: s, offsetX: (cw - v1.width * s) / 2, offsetY: (ch - v1.height * s) / 2 }) }).promise;
    }).then(inkLayer).catch(() => {});
  } else { drawPaper(ctx, cw, ch); inkLayer(); }
}
function markThumb(i) {
  if (!strip.classList.contains('on')) return;
  thumbsEl.querySelectorAll('.thumb').forEach(t => t.classList.toggle('cur', +t.dataset.i === i));
  const t = thumbsEl.querySelector('.thumb.cur');
  if (t) { const top = t.offsetTop - thumbsEl.offsetTop; if (top < thumbsEl.scrollTop || top + t.offsetHeight > thumbsEl.scrollTop + thumbsEl.clientHeight) thumbsEl.scrollTo({ top: top - thumbsEl.clientHeight / 2 + t.offsetHeight / 2, behavior: 'smooth' }); }
}
function insertPage(at, copy) {
  saveNow(); clearSel();
  const next = {};
  for (const k in ink) { const n = +k; next[n >= at ? n + 1 : n] = ink[k]; }
  if (copy && ink[at - 1]) next[at] = JSON.parse(JSON.stringify(ink[at - 1]));
  ink = next; N++; Q.setPages(id, N); setMarks(marks.map(n => n >= at ? n + 1 : n)); S.undo = []; S.redo = [];
  rebuildPages(); buildStrip(); scrollToPage(at); onScroll(); save();
  say(copy ? 'تكررت الصفحة' : 'صفحة جديدة');
}
function deletePage(at) {
  clearSel();
  const next = {};
  for (const k in ink) { const n = +k; if (n === at) continue; next[n > at ? n - 1 : n] = ink[k]; }
  ink = next; N--; setMarks(marks.filter(n => n !== at).map(n => n > at ? n - 1 : n)); Q.setPages(id, N); S.undo = []; S.redo = [];
  rebuildPages(); buildStrip(); scrollToPage(Math.min(at, N - 1)); onScroll(); saveNow();
  say('انحذفت الصفحة');
}

// ---------- export the document with the writing on it ----------
function loadScript(src) { return new Promise((ok, no) => { const s = mk('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
function inkImage(i, w, h, withPaper) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  if (withPaper) drawPaper(ctx, w, h);
  const k = w / U; for (const s of hlFirst(ink[i])) drawItem(ctx, s, k); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  return c;
}
function canvasBytes(c, type, q) { return new Promise(ok => c.toBlob(b => b.arrayBuffer().then(a => ok(new Uint8Array(a))), type, q)); }
async function exportPdf() {
  closeMenus(); commitText(); saveNow();
  try {
    say('جاري تجهيز الملف…');
    await preloadImgs();
    if (!window.PDFLib) await loadScript('pdf-lib.min.js');
    const { PDFDocument } = window.PDFLib;
    let doc;
    if (meta.type === 'pdf') {
      const bytes = await (await fetch('/doc/' + id + '/doc.pdf')).arrayBuffer();
      doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const list = doc.getPages();
      for (let i = 0; i < list.length; i++) {
        if (!(ink[i] || []).length) continue;
        say('جاري التصدير ' + ar(i + 1) + ' / ' + ar(list.length));
        const pg = list[i], { width: pw, height: ph } = pg.getSize();
        const boxH = U * ratio, s = Math.min(U / pw, boxH / ph), ox = (U - pw * s) / 2, oy = (boxH - ph * s) / 2;
        HL_A = 0.4; let png; try { png = await canvasBytes(inkImage(i, 1600, Math.round(1600 * ratio), false), 'image/png'); } finally { HL_A = MUL() ? 0.85 : 0.38; }
        const img = await doc.embedPng(png);
        pg.drawImage(img, { x: -ox / s, y: ph + oy / s - boxH / s, width: U / s, height: boxH / s });
      }
    } else {
      doc = await PDFDocument.create();
      for (let i = 0; i < N; i++) {
        say('جاري التصدير ' + ar(i + 1) + ' / ' + ar(N));
        const img = await doc.embedJpg(await canvasBytes(inkImage(i, 1240, Math.round(1240 * ratio), true), 'image/jpeg', 0.9));
        const pg = doc.addPage([595.28, 595.28 * ratio]);
        pg.drawImage(img, { x: 0, y: 0, width: 595.28, height: 595.28 * ratio });
      }
    }
    const out = await doc.save();
    const C = 393216;
    for (let i = 0; i < out.length; i += C) {
      let s = ''; const part = out.subarray(i, i + C);
      for (let j = 0; j < part.length; j += 8192) s += String.fromCharCode.apply(null, part.subarray(j, j + 8192));
      Q.exportPart(meta.title, btoa(s), i === 0, false);
    }
    Q.exportPart(meta.title, '', false, true);
  } catch (e) {
    say('ما قدرت أصدّر الملف');
  }
}

// ---------- start ----------
function build() {
  applyMul();
  $('loading').remove();
  sizes();
  for (let i = 0; i < N; i++) makePage(i);
  observeAll();
  if (meta.page > 0 && meta.page < N) scrollToPage(meta.page);
  onScroll();
}
// ---------- pictures: from the gallery or the camera ----------
function openImgMenu(anchor) {
  closeMenus(); menu.textContent = '';
  mk('h5', '', menu, 'حط صورة في الصفحة');
  menuItem('من الصور', ICON.image, false, () => { closeMenus(); pickImageFile(); });
  menuItem('صوّر بالكاميرا', ICON.image, false, () => { closeMenus(); openCamera(); });
  showMenu(anchor);
}
function pickImageFile() {
  const inp = mk('input', '', document.body); inp.type = 'file'; inp.accept = 'image/*'; inp.style.display = 'none';
  inp.onchange = () => { const f = inp.files && inp.files[0]; inp.remove(); if (!f) return; const u = URL.createObjectURL(f), im = new Image(); im.onload = () => { addImage(im); URL.revokeObjectURL(u); }; im.onerror = () => say('ما قدرت أفتح الصورة'); im.src = u; };
  inp.click();
}
function addImage(src) {
  const sw = src.videoWidth || src.naturalWidth || src.width, sh = src.videoHeight || src.naturalHeight || src.height;
  if (!sw || !sh) return;
  const f = Math.min(1, 1400 / Math.max(sw, sh)), c = document.createElement('canvas');
  c.width = Math.round(sw * f); c.height = Math.round(sh * f);
  const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height); cx.drawImage(src, 0, 0, c.width, c.height);
  const data = c.toDataURL('image/jpeg', 0.85);
  const i = currentPage(), p = pages[i], pr = p.el.getBoundingClientRect(), box = sc.getBoundingClientRect();
  const PH = U * ratio, maxW = 640, maxH = PH * 0.6;
  let w = maxW, h = w * c.height / c.width; if (h > maxH) { h = maxH; w = h * c.width / c.height; }
  // put it in the middle of what you are looking at
  const mx = ((Math.max(pr.left, box.left) + Math.min(pr.right, box.right)) / 2 - pr.left) / pr.width * U;
  const my = ((Math.max(pr.top, box.top) + Math.min(pr.bottom, box.bottom)) / 2 - pr.top) / pr.width * U;
  const it = { t: 'img', src: data, x: r1(Math.max(0, Math.min(U - w, mx - w / 2))), y: r1(Math.max(0, Math.min(PH - h, my - h / 2))), w: r1(w), h: r1(h) };
  record(i); (ink[i] = ink[i] || []).push(it);
  imgOf(data); drawInk(i); save();
  setTool('lasso'); makeSel(i, [it]);
  say('حرّكها بإصبعك، وكبّرها أو صغّرها من الأزرار');
}
let camStream = null;
async function openCamera() {
  const dlg = mk('div', 'cam', document.body);
  const v = mk('video', '', dlg); v.playsInline = true; v.muted = true; v.autoplay = true;
  const row = mk('div', 'camrow', dlg);
  const no = mk('button', 'camb', row, 'إلغاء'), shot = mk('button', 'camshot', row), flip = mk('button', 'camb', row, 'قلب');
  shot.setAttribute('aria-label', 'صوّر');
  let facing = 'environment';
  const close = () => { if (camStream) camStream.getTracks().forEach(t => t.stop()); camStream = null; dlg.remove(); };
  const start = async () => {
    if (camStream) camStream.getTracks().forEach(t => t.stop());
    try {
      camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
      v.srcObject = camStream;
      v.play().catch(() => { const t = mk('button', 'camb', dlg, 'اضغط هنا لتشغيل الكاميرا'); t.style.cssText = 'position:absolute;top:40%;left:50%;transform:translateX(-50%);background:#2f4fd8;border-radius:12px'; t.onclick = () => { v.play(); t.remove(); }; });
    } catch (e) { close(); say('ما قدرت أفتح الكاميرا. اسمح للتطبيق يستخدمها'); }
  };
  no.onclick = close; flip.onclick = () => { facing = facing === 'environment' ? 'user' : 'environment'; start(); };
  shot.onclick = () => { if (!v.videoWidth) return; addImage(v); close(); };
  await start();
}

// ---------- ruler: lay it on the page and draw along its edge ----------
let RU = LS.get('ruler', null), ruler = null, ruleL = 0;
const RH = 72;
function toggleRuler() {
  if (ruler) { ruler.remove(); ruler = null; ruleB.classList.remove('on'); RU = Object.assign(RU || {}, { on: false }); LS.set('ruler', RU); return; }
  const box = sc.getBoundingClientRect();
  if (!RU || !RU.on) RU = { on: true, x: box.left + box.width / 2, y: box.top + box.height / 2, a: RU ? RU.a || 0 : 0 };
  RU.on = true; LS.set('ruler', RU); buildRuler(); ruleB.classList.add('on');
  say('اكتب جنب حافة المسطرة ويطلع الخط مستقيم');
}
function buildRuler() {
  ruler = mk('div', 'ruler', document.body);
  ruleL = Math.min(innerWidth * 0.8, 760);
  ruler.style.width = ruleL + 'px'; ruler.style.height = RH + 'px';
  const lab = mk('div', 'rlab', ruler);
  const rot = mk('div', 'rrot', ruler, '⟳');
  const place = () => {
    RU.a = ((RU.a % 360) + 360) % 360;
    ruler.style.transform = 'translate(' + (RU.x - ruleL / 2) + 'px,' + (RU.y - RH / 2) + 'px) rotate(' + RU.a + 'deg)';
    const d = Math.round(RU.a > 180 ? 360 - RU.a : RU.a);
    lab.textContent = ar(d) + '°';
  };
  ruler.place = place; place();
  const pts = new Map(); let g = null;
  const snapA = a => { for (let t = 0; t <= 360; t += 45) if (Math.abs(a - t) < 2.5) return t % 360; return a; };
  ruler.addEventListener('pointerdown', e => {
    if (e.pointerType === 'pen') return;
    e.preventDefault(); e.stopPropagation(); try { ruler.setPointerCapture(e.pointerId); } catch (x) {}
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    g = { rot: e.target === rot, x: RU.x, y: RU.y, a: RU.a, p: [...pts.values()].map(v => v.slice()) };
  });
  ruler.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId) || !g) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    const now = [...pts.values()];
    if (g.rot) { RU.a = snapA(Math.atan2(e.clientY - RU.y, e.clientX - RU.x) * 180 / Math.PI); }
    else if (now.length >= 2 && g.p.length >= 2) {
      const a0 = Math.atan2(g.p[1][1] - g.p[0][1], g.p[1][0] - g.p[0][0]), a1 = Math.atan2(now[1][1] - now[0][1], now[1][0] - now[0][0]);
      RU.a = snapA(((g.a + (a1 - a0) * 180 / Math.PI) % 360 + 360) % 360);
      RU.x = g.x + (now[0][0] + now[1][0] - g.p[0][0] - g.p[1][0]) / 2; RU.y = g.y + (now[0][1] + now[1][1] - g.p[0][1] - g.p[1][1]) / 2;
    } else { RU.x = g.x + now[0][0] - g.p[0][0]; RU.y = g.y + now[0][1] - g.p[0][1]; }
    place();
  });
  const up = e => { pts.delete(e.pointerId); g = pts.size ? { rot: false, x: RU.x, y: RU.y, a: RU.a, p: [...pts.values()].map(v => v.slice()) } : null; LS.set('ruler', RU); };
  ruler.addEventListener('pointerup', up); ruler.addEventListener('pointercancel', up);
}
if (RU && RU.on && !embed) setTimeout(() => { buildRuler(); ruleB.classList.add('on'); }, 0);
// which long edge of the ruler is the pen next to? returns that edge's line
function ruleEdge(cx, cy) {
  if (!ruler || !RU) return null;
  const a = RU.a * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
  const dx = cx - RU.x, dy = cy - RU.y, along = dx * ux + dy * uy, across = dx * nx + dy * ny;
  if (Math.abs(along) > ruleL / 2 + 30) return null;
  for (const side of [-1, 1]) { const off = side * RH / 2; if (Math.abs(across - off) < 26) return { ox: RU.x + nx * off, oy: RU.y + ny * off, ux, uy }; }
  return null;
}
function ruleProject(cx, cy, L) { const t = (cx - L.ox) * L.ux + (cy - L.oy) * L.uy; return [L.ox + L.ux * t, L.oy + L.uy * t]; }
function ruleStart(e, c) {
  const L = ruleEdge(e.clientX, e.clientY); if (!L) return false;
  const q = ruleProject(e.clientX, e.clientY, L), [ux, uy] = unitsAt(q[0], q[1], c);
  S.cur.rule = L; S.cur.p = [r1(ux), r1(uy), r1(ux), r1(uy)]; delete S.cur.pr;
  return true;
}

// ---------- study timer: study, then a short break, again and again ----------
let TM = LS.get('timer', null), tmEl = null, tmTick = 0;
function beep(n) {
  try {
    const A = new (window.AudioContext || window.webkitAudioContext)();
    for (let j = 0; j < n; j++) { const o = A.createOscillator(), g = A.createGain(); o.frequency.value = 880; o.connect(g); g.connect(A.destination); const t = A.currentTime + j * 0.35; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28); o.start(t); o.stop(t + 0.3); }
    setTimeout(() => A.close(), n * 400 + 200);
  } catch (e) {}
  if (navigator.vibrate) try { navigator.vibrate([200, 120, 200]); } catch (e) {}
}
function startTimer(study, rest) {
  if (TM && TM.focus) try { QalamiApp.focusOff(); } catch (e) {}
  const focus = !!LS.get('focusmode', false);
  TM = { mode: 'study', study, rest, end: Date.now() + study * 60000, round: 1, focus, focusN: 3 }; LS.set('timer', TM); runTimer();
  if (focus) focusStart(); else say('بدأت المذاكرة 📚 ' + ar(study) + ' دقيقة');
}
function stopTimer() {
  if (TM && TM.focus) try { QalamiApp.focusOff(); } catch (e) {}
  TM = null; LS.set('timer', null); clearInterval(tmTick); if (tmEl) { tmEl.remove(); tmEl = null; } if (fvEl) { fvEl.remove(); fvEl = null; } timerBtn.classList.remove('on');
}
function runTimer() {
  if (!TM) return;
  if (!tmEl) { tmEl = mk('button', 'timer', document.body); tmEl.type = 'button'; tmEl.onclick = () => { if (TM && TM.focus) showFocus(); else openTimerMenu(tmEl); }; }
  timerBtn.classList.add('on');
  const tick = () => {
    if (!TM) return;
    let left = TM.end - Date.now();
    if (left <= 0) {
      beep(3);
      if (TM.mode === 'study' && TM.focus && TM.round >= (TM.focusN || 3)) { const n = TM.round; stopTimer(); big('خلّصت ' + ar(n) + ' جلسات تركيز 🎉 أحسنت!'); return; }
      if (TM.mode === 'study') { TM.mode = 'rest'; TM.end = Date.now() + TM.rest * 60000; big('خلّصت جولة ' + ar(TM.round) + ' 👏 خذ راحة ' + ar(TM.rest) + ' دقايق ☕'); }
      else { TM.mode = 'study'; TM.round++; TM.end = Date.now() + TM.study * 60000; big('يلا نرجع نذاكر 💪 جولة ' + ar(TM.round)); }
      LS.set('timer', TM); left = TM.end - Date.now();
    }
    const m = Math.floor(left / 60000), sc2 = Math.floor(left / 1000) % 60;
    tmEl.textContent = (TM.mode === 'study' ? '📚 مذاكرة ' : '☕ راحة ') + ar(m) + ':' + ar(String(sc2).padStart(2, '0'));
    tmEl.classList.toggle('rest', TM.mode === 'rest');
    if (TM.focus) { tmEl.textContent = '🔕 ' + tmEl.textContent; paintFocus(); }
  };
  clearInterval(tmTick); tmTick = setInterval(tick, 1000); tick();
}
function big(t) { const b = mk('div', 'bigmsg', document.body, t); setTimeout(() => b.classList.add('show'), 10); setTimeout(() => { b.classList.remove('show'); setTimeout(() => b.remove(), 400); }, 4500); }
function openTimerMenu(anchor) {
  closeMenus(); menu.textContent = '';
  mk('h5', '', menu, 'مؤقت المذاكرة');
  menuItem('٢٥ دقيقة مذاكرة + ٥ راحة', ICON.clock, TM && TM.study === 25, () => { closeMenus(); startTimer(25, 5); });
  menuItem('٤٥ دقيقة مذاكرة + ١٠ راحة', ICON.clock, TM && TM.study === 45, () => { closeMenus(); startTimer(45, 10); });
  menuItem('١٥ دقيقة مذاكرة + ٣ راحة', ICON.clock, TM && TM.study === 15, () => { closeMenus(); startTimer(15, 3); });
  const fm = !!LS.get('focusmode', false);
  menuItem('🔕 وضع التركيز: ' + (fm ? 'شغّال' : 'طافي'), null, fm, () => { LS.set('focusmode', !fm); openTimerMenu(anchor); if (!fm) say('المرة الجاية: قلمي يتثبّت على الشاشة ويسكّت الإشعارات'); });
  if (TM && TM.focus) menuItem('افتح شاشة التركيز', null, false, () => { closeMenus(); showFocus(); });
  if (TM) menuItem('وقّف المؤقت', null, false, () => { closeMenus(); stopTimer(); say('وقف المؤقت'); });
  showMenu(anchor.closest && anchor.closest('.tabs') ? anchor : timerBtn);
}
if (TM && !embed) runTimer();


// ---------- record the lesson's voice; tap your writing later to hear that moment ----------
let REC = null, PLAY = null, recEl = null;
const recsKey = 'recs:' + id;
function openRecMenu(anchor) {
  closeMenus(); menu.textContent = '';
  mk('h5', '', menu, 'تسجيل الشرح');
  if (REC) menuItem('وقّف التسجيل', ICON.mic, true, () => { closeMenus(); stopRec(); });
  else menuItem('ابدأ التسجيل', ICON.mic, false, () => { closeMenus(); startRec(); });
  const list = LS.get(recsKey, []);
  if (list.length) mk('h5', '', menu, 'تسجيلاتي — اختر واحد واضغط على كتابتك');
  list.slice().reverse().forEach((r, j) => menuItem('▶ تسجيل ' + ar(list.length - j) + ' · ' + ar(Math.max(1, Math.round(r.dur / 60000))) + ' د · ' + new Date(r.rec).toLocaleDateString('ar-SA', { day: 'numeric', month: 'short' }), null, PLAY && PLAY.rec === r.rec, () => { closeMenus(); openPlayer(r); }));
  showMenu(anchor);
}
const b64of = blob => new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1] || ''); fr.readAsDataURL(blob); });
async function startRec() {
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch (e) { say('ما قدرت أفتح المايك. اسمح للتطبيق يستخدمه'); return; }
  const mt = ['audio/webm;codecs=opus', 'audio/webm'].find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
  const mr = new MediaRecorder(stream, mt ? { mimeType: mt, audioBitsPerSecond: 32000 } : undefined);
  const rec = Date.now();
  REC = { rec, t0: performance.now(), mr, stream, first: true, queue: Promise.resolve() };
  // every few seconds the sound is written to the tablet, so nothing is lost if the app closes
  mr.ondataavailable = ev => {
    const r = REC || mr._r; if (!ev.data || !ev.data.size) return;
    const first = r.first; r.first = false;
    r.queue = r.queue.then(async () => { const b = await b64of(ev.data); try { Q.audioPart(id, String(rec), b, first, false); } catch (x) {} });
  };
  mr._r = REC;
  mr.onstop = () => {
    const r = mr._r; r.queue = r.queue.then(() => { try { Q.audioPart(id, String(rec), '', r.first, true); } catch (x) {} });
    stream.getTracks().forEach(t => t.stop());
  };
  mr.start(4000);
  recEl = mk('button', 'recpill', document.body); recEl.type = 'button'; recEl.onclick = () => stopRec();
  const tick = () => { if (!REC) return; const t = Math.floor((performance.now() - REC.t0) / 1000); recEl.textContent = '● تسجيل ' + ar(Math.floor(t / 60)) + ':' + ar(String(t % 60).padStart(2, '0')) + '  ■'; };
  REC.tick = setInterval(tick, 1000); tick(); micBtn.classList.add('on');
  say('يسجّل الحين. اكتب عادي، وبعدين اضغط على كتابتك وتسمع اللحظة');
}
function stopRec() {
  if (!REC) return;
  const r = REC; REC = null;
  clearInterval(r.tick); if (recEl) { recEl.remove(); recEl = null; } micBtn.classList.remove('on');
  try { r.mr.stop(); } catch (e) {}
  const list = LS.get(recsKey, []); list.push({ rec: r.rec, dur: Math.round(performance.now() - r.t0) }); LS.set(recsKey, list);
  say('انحفظ التسجيل 🎙️');
}
window.addEventListener('pagehide', () => stopRec());
let player = null;
async function openPlayer(r) {
  closePlayer();
  const bar2 = mk('div', 'player', document.body);
  const pp = mk('button', 'pbtn', bar2, '▶'), tm = mk('span', 'ptime', bar2, '…'), rng = mk('input', '', bar2), del = mk('button', 'pbtn s', bar2, '🗑'), x = mk('button', 'pbtn s', bar2, '✕');
  rng.type = 'range'; rng.min = 0; rng.max = r.dur; rng.value = 0; rng.step = 100;
  const au = new Audio();
  player = { bar: bar2, au, r };
  PLAY = { rec: r.rec, t: 1e12 };
  try { const b = await (await fetch('/doc/' + id + '/rec-' + r.rec + '.webm')).blob(); if (!b.size) throw 0; au.src = URL.createObjectURL(b); }
  catch (e) { tm.textContent = 'التسجيل مو موجود'; return; }
  const fmt = ms => { const t = Math.floor(ms / 1000); return ar(Math.floor(t / 60)) + ':' + ar(String(t % 60).padStart(2, '0')); };
  let last = 0;
  const upd = () => {
    if (!PLAY || !player || player.au !== au) return;
    const ms = au.currentTime * 1000; tm.textContent = fmt(ms) + ' / ' + fmt(r.dur); rng.value = ms;
    PLAY.t = au.paused && ms === 0 ? 1e12 : ms;
    const now = performance.now(); if (now - last > 250) { last = now; pages.forEach(p => { if (p.mounted && (ink[p.i] || []).some(s => s.ar === r.rec)) { p.snap = null; drawInk(p.i); } }); }
  };
  au.ontimeupdate = upd; au.onplay = () => { pp.textContent = '❚❚'; upd(); }; au.onpause = () => pp.textContent = '▶';
  au.onended = () => { if (PLAY) PLAY.t = 1e12; upd(); };
  pp.onclick = () => au.paused ? au.play() : au.pause();
  rng.oninput = () => { au.currentTime = rng.value / 1000; upd(); };
  x.onclick = closePlayer;
  del.onclick = () => {
    if (del.dataset.sure !== '1') { del.dataset.sure = '1'; del.textContent = 'متأكد؟'; return; }
    try { Q.audioDelete(id, String(r.rec)); } catch (e) {}
    LS.set(recsKey, LS.get(recsKey, []).filter(o => o.rec !== r.rec)); closePlayer(); say('انحذف التسجيل');
  };
  upd(); say('اضغط على أي شي كتبته وقت التسجيل وتسمعه');
}
function closePlayer() {
  if (!player) return;
  try { player.au.pause(); URL.revokeObjectURL(player.au.src); } catch (e) {}
  player.bar.remove(); player = null; PLAY = null; redrawAll();
}
// while a recording is open, tapping your writing jumps the sound to when you wrote it
pagesEl.addEventListener('pointerdown', e => {
  if (!player || !player.au.src) return;
  const c = e.target.closest && e.target.closest('canvas.ink'); if (!c) return;
  const [x, y] = units(e, c), i = +c.dataset.i;
  const s = (ink[i] || []).find(o => o.ar === player.r.rec && hit(o, x, y, 14));
  if (!s) return;
  e.stopImmediatePropagation(); e.preventDefault();
  player.au.currentTime = Math.max(0, s.at / 1000 - 1.5); player.au.play();
}, true);

// ---------- two screens: another book or notebook next to this one ----------
let splitEl = null;
function toggleSplit(anchor) {
  if (splitEl) { splitEl.remove(); splitEl = null; splitBtn.classList.remove('on'); sc.style.left = ''; $('pg').style.left = ''; setTimeout(() => { const c = currentPage(); if (Z === 1) layout(); scrollToPage(c); placeBar(); }, 60); return; }
  closeMenus(); menu.textContent = '';
  mk('h5', '', menu, 'افتح جنبه');
  let lib = []; try { lib = JSON.parse(Q.list()); } catch (e) {}
  lib.filter(x => x.id !== id).sort((a, b) => (b.opened || 0) - (a.opened || 0)).slice(0, 12)
    .forEach(x => menuItem(x.title, x.type === 'pdf' ? ICON.pages : ICON.text, false, () => { closeMenus(); openSplit(x.id); }));
  if (lib.length < 2) mk('h5', '', menu, 'ما عندك ملف ثاني');
  showMenu(anchor);
}
function openSplit(other) {
  splitEl = mk('iframe', 'splitf', document.body);
  splitEl.src = 'note.html?id=' + other + '&embed=1';
  sc.style.left = '50%'; splitBtn.classList.add('on'); $('pg').style.left = '75%';
  setTimeout(() => { const c = currentPage(); if (Z === 1) layout(); scrollToPage(c); placeBar(); }, 60);
}

// ---------- your handwriting becomes typed text ----------
async function toText(page, items) {
  const strokes = items.filter(x => !x.t); if (!strokes.length) return;
  if (!window.QAI || !window.QAI.transcribe) { say('افتح المساعد مرة وحدة وفعّل Gemini'); return; }
  const b = bounds(strokes), pad = 12, w = b[2] - b[0] + pad * 2, h = b[3] - b[1] + pad * 2;
  const k = Math.min(4, 1400 / w), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
  cx.translate((pad - b[0]) * k, (pad - b[1]) * k); for (const s of strokes) drawItem(cx, s, k); cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
  say('أقرأ خطك…');
  let txt = '';
  try { txt = (await window.QAI.transcribe(c.toDataURL('image/jpeg', 0.9).split(',')[1])).trim(); }
  catch (e) { say(e.message || 'ما قدرت أقرأ الخط'); return; }
  if (!txt) { say('ما قدرت أقرأ الخط'); return; }
  const lines = txt.split('\n'), size = Math.max(14, Math.min(64, Math.round((b[3] - b[1]) / lines.length * 0.62)));
  const m = document.createElement('canvas').getContext('2d'); m.font = size + 'px Plex, system-ui, sans-serif';
  const rtl = isRtl(txt), bw = Math.max(...lines.map(l => m.measureText(l).width));
  const it = { t: 'text', c: strokes[0].k === 'hl' ? '#111111' : strokes[0].c, s: size, x: r1(rtl ? b[2] : b[0]), y: r1(b[1]), rtl, v: txt, bw: r1(bw), bh: r1(lines.length * size * 1.3) };
  record(page);
  ink[page] = (ink[page] || []).filter(s => !strokes.includes(s)); ink[page].push(it);
  clearSel(); drawInk(page); save(); say('صار كتابة ✓ (تراجع لو تبي خطك)');
}

// ---------- share one page as a picture ----------
async function sharePageImage() {
  commitText(); saveNow();
  const i = currentPage(); say('أجهّز الصورة…');
  try {
    await preloadImgs();
    const b64 = await pageImage(i, 1600);
    const name = (meta.title || 'قلمي') + ' - صفحة ' + (i + 1), CH = 400000;
    for (let o = 0; o < b64.length || o === 0; o += CH) Q.filePart(name, 'jpg', b64.slice(o, o + CH), o === 0, o + CH >= b64.length);
  } catch (e) { say('ما قدرت أجهّز الصورة'); }
}

// ---------- stickers: ready marks you drop on the page ----------
// stickers are clean drawn icons (not emoji): each is a small picture you can move and resize
const W_ = 'stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"';
const STICKERS = [
  ['صح', '<circle cx="12" cy="12" r="10.5" fill="#16a34a"/><path d="M7 12.5l3.2 3.2L17 9" ' + W_ + '/>'],
  ['خطأ', '<circle cx="12" cy="12" r="10.5" fill="#dc2626"/><path d="M8 8l8 8M16 8l-8 8" ' + W_ + '/>'],
  ['نجمة', '<path d="M12 2.2l2.95 6 6.6.95-4.78 4.65 1.13 6.57L12 17.27l-5.9 3.1 1.13-6.57L2.45 9.15l6.6-.95z" fill="#f59e0b" stroke="#d97706" stroke-width="1" stroke-linejoin="round"/>'],
  ['مهم', '<circle cx="12" cy="12" r="10.5" fill="#ea580c"/><path d="M12 6.5v7M12 17.3v.2" ' + W_ + '/>'],
  ['سؤال', '<circle cx="12" cy="12" r="10.5" fill="#2f4fd8"/><path d="M9.2 9.3a2.9 2.9 0 1 1 4.2 2.6c-.9.5-1.4 1.1-1.4 2.1M12 17.3v.2" ' + W_ + '/>'],
  ['فكرة', '<path d="M12 2.5a6.5 6.5 0 0 0-3.8 11.8c.6.5.9 1.1.9 1.9V17h5.8v-.8c0-.8.3-1.4.9-1.9A6.5 6.5 0 0 0 12 2.5z" fill="#facc15" stroke="#ca8a04" stroke-width="1.2"/><path d="M9.3 19.3h5.4M10.2 21.5h3.6" stroke="#64748b" stroke-width="1.8" stroke-linecap="round"/>'],
  ['دبوس', '<path d="M12 22s7-6.6 7-12.2A7 7 0 0 0 5 9.8C5 15.4 12 22 12 22z" fill="#dc2626"/><circle cx="12" cy="9.8" r="2.7" fill="#fff"/>'],
  ['قلب', '<path d="M12 20.5S3 15 3 8.9A4.6 4.6 0 0 1 12 6.8a4.6 4.6 0 0 1 9 2.1C21 15 12 20.5 12 20.5z" fill="#e11d48"/>'],
  ['هدف', '<circle cx="12" cy="12" r="10" fill="#fff" stroke="#dc2626" stroke-width="2.2"/><circle cx="12" cy="12" r="6" fill="none" stroke="#dc2626" stroke-width="2.2"/><circle cx="12" cy="12" r="2.2" fill="#dc2626"/>'],
  ['تنبيه', '<path d="M12 2.8L1.8 20.5h20.4z" fill="#f59e0b" stroke="#d97706" stroke-width="1" stroke-linejoin="round"/><path d="M12 9v5.5M12 17.3v.2" ' + W_ + '/>'],
  ['ممتاز', '<path d="M7 21V10.5L11 3c1.6 0 2.6 1.3 2.2 2.9L12.5 9H19a2 2 0 0 1 2 2.3l-1.3 7.5a2.6 2.6 0 0 1-2.5 2.2z" fill="#2f4fd8"/><rect x="2.5" y="10.5" width="3.3" height="10.5" rx="1" fill="#2f4fd8"/>'],
  ['نار', '<path d="M12 22c4.4 0 7-2.9 7-6.8 0-4.2-3.3-6.7-4.3-11.2C12.4 6 11 8.1 11 10.4 9.8 9.6 9.3 8.4 9.2 7 6.6 9 5 12 5 15.2 5 19.1 7.6 22 12 22z" fill="#f97316"/><path d="M12 22c-1.9 0-3.1-1.3-3.1-3.1 0-2.2 1.9-3.3 2.6-5.6 1.6 1.4 3.6 3 3.6 5.6 0 1.8-1.2 3.1-3.1 3.1z" fill="#fde047"/>'],
  ['يمين', '<path d="M3.5 12h16M13.5 5.5L20 12l-6.5 6.5" stroke="#2f4fd8" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'],
  ['يسار', '<path d="M20.5 12h-16M10.5 5.5L4 12l6.5 6.5" stroke="#2f4fd8" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'],
  ['فوق', '<path d="M12 20.5v-16M5.5 10.5L12 4l6.5 6.5" stroke="#2f4fd8" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'],
  ['تحت', '<path d="M12 3.5v16M5.5 13.5L12 20l6.5-6.5" stroke="#2f4fd8" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'],
  ['قلم', '<path d="M4 20l1-4.2L16.2 4.6a2.1 2.1 0 0 1 3 3L8 18.8z" fill="#facc15" stroke="#a16207" stroke-width="1.3" stroke-linejoin="round"/><path d="M4 20l1-4.2 3 3z" fill="#334155"/>'],
  ['ملاحظة', '<path d="M4 3.5h12l4 4V20.5H4z" fill="#fef3c7" stroke="#d97706" stroke-width="1.4" stroke-linejoin="round"/><path d="M7.5 10h9M7.5 13.5h9M7.5 17h6" stroke="#d97706" stroke-width="1.6" stroke-linecap="round"/>'],
  ['كتاب', '<path d="M3 5.5c3-1.4 6-1.4 9 .5 3-1.9 6-1.9 9-.5V19c-3-1.4-6-1.4-9 .5-3-1.9-6-1.9-9-.5z" fill="#dbeafe" stroke="#2f4fd8" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 6v13.5" stroke="#2f4fd8" stroke-width="1.6"/>'],
  ['ساعة', '<circle cx="12" cy="12" r="10" fill="#fff" stroke="#7c3aed" stroke-width="2.2"/><path d="M12 6.5V12l3.5 2.2" stroke="#7c3aed" stroke-width="2.2" stroke-linecap="round" fill="none"/>']
];
const stkUrl = body => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="192" height="192">' + body + '</svg>');
const STAMPS = [['ممتاز', '#16a34a'], ['مهم', '#dc2626'], ['راجع', '#ea580c'], ['احفظ', '#7c3aed'], ['سؤال اختبار', '#2f4fd8'], ['فهمت ✓', '#0f766e']];
function measure(v, s) { const m = document.createElement('canvas').getContext('2d'); m.font = s + 'px Plex, system-ui, sans-serif'; return Math.max(...v.split('\n').map(l => m.measureText(l).width)); }
function textItem(v, x, y, s, c, how) {
  // how: 'center' (x is the middle), 'right' (x is the right edge), 'left'
  const rtl = isRtl(v), bw = measure(v, s), lines = v.split('\n').length;
  let rx = how === 'center' ? x + bw / 2 : how === 'left' ? x + bw : x;   // right edge
  return { t: 'text', c, s, x: r1(rtl ? rx : rx - bw), y: r1(y), rtl, v, bw: r1(bw), bh: r1(lines * s * 1.3) };
}
function visibleMid(i) {
  const pr = pages[i].el.getBoundingClientRect(), box = sc.getBoundingClientRect();
  return [((Math.max(pr.left, box.left) + Math.min(pr.right, box.right)) / 2 - pr.left) / pr.width * U,
          ((Math.max(pr.top, box.top) + Math.min(pr.bottom, box.bottom)) / 2 - pr.top) / pr.width * U];
}
function dropSticker(v, s, c) {
  const i = currentPage(), [mx, my] = visibleMid(i), it = textItem(v, mx, my - s * 0.65, s, c, 'center');
  record(i); (ink[i] = ink[i] || []).push(it); drawInk(i); save();
  setTool('lasso'); makeSel(i, [it]);
  say('حرّكه لمكانه، وكبّره أو صغّره من الأزرار');
}
function dropIcon(src) {
  const i = currentPage(), [mx, my] = visibleMid(i), w = 70;
  const it = { t: 'img', src, x: r1(Math.max(0, Math.min(U - w, mx - w / 2))), y: r1(Math.max(0, my - w / 2)), w, h: w };
  record(i); (ink[i] = ink[i] || []).push(it); imgOf(src); drawInk(i); save();
  setTool('lasso'); makeSel(i, [it]);
  say('حرّكه لمكانه، وكبّره أو صغّره من الأزرار');
}
function openStickers(anchor) {
  closeMenus(); menu.textContent = '';
  mk('h5', '', menu, 'ستيكرات');
  const g = mk('div', 'stk', menu);
  for (const [n, body] of STICKERS) { const b = mk('button', '', g); b.type = 'button'; b.title = n; const im = mk('img', '', b); im.src = stkUrl(body); im.alt = n; b.onclick = () => { closeMenus(); dropIcon(stkUrl(body)); }; }
  mk('h5', '', menu, 'أختام');
  const g2 = mk('div', 'stk stamps', menu);
  for (const [t, c] of STAMPS) { const b = mk('button', '', g2, t); b.type = 'button'; b.style.color = c; b.style.borderColor = c; b.onclick = () => { closeMenus(); dropSticker(t, 40, c); }; }
  showMenu(anchor);
}

// ---------- page templates: Cornell notes, table, mind map, exam review ----------
function line(x1, y1, x2, y2, w, c) { return { k: 'shape', c: c || '#94a3b8', w: w || 2.5, p: [x1, y1, x2, y2].map(r1) }; }
function boxShape(kind, x0, y0, x1, y1, w, c) { return { k: 'shape', c: c || '#94a3b8', w: w || 2.5, p: shapePoints(kind, x0, y0, x1, y1).map(r1) }; }
const TEMPLATES = {
  cornell: { n: 'ملاحظات كورنيل', d: 'أسئلة على اليمين، شرح، وملخص تحت', make(PH) {
    const g = '#64748b', a = '#2f4fd8', yb = Math.round(PH * 0.78);
    return [textItem('الموضوع: ..............................', 950, 36, 26, g, 'right'), textItem('التاريخ: ............', 50, 36, 26, g, 'left'),
      line(40, 92, 960, 92, 3, a), line(700, 92, 700, yb, 3, a), line(40, yb, 960, yb, 3, a),
      textItem('الكلمات المهمة والأسئلة', 950, 104, 20, a, 'right'), textItem('الملاحظات والشرح', 685, 104, 20, a, 'right'),
      textItem('الملخص (بكلماتي)', 950, yb + 12, 20, a, 'right')];
  } },
  table: { n: 'جدول', d: '٤ أعمدة و١٢ صف', make(PH) {
    const out = [textItem('العنوان: ..............................', 950, 36, 26, '#64748b', 'right')];
    const x0 = 50, x1 = 950, y0 = 100, rows = 12, rh = Math.floor((PH - 160) / rows), cols = 4;
    for (let r = 0; r <= rows; r++) out.push(line(x0, y0 + r * rh, x1, y0 + r * rh, r <= 1 || r === rows ? 3 : 2));
    for (let c = 0; c <= cols; c++) out.push(line(x0 + c * (x1 - x0) / cols, y0, x0 + c * (x1 - x0) / cols, y0 + rows * rh, c === 0 || c === cols ? 3 : 2));
    return out;
  } },
  mind: { n: 'خريطة ذهنية', d: 'فكرة في النص وحولها ٦ أفكار', make(PH) {
    const cx = 500, cy = Math.round(PH / 2), a = '#2f4fd8', out = [boxShape('ellipse', cx - 160, cy - 80, cx + 160, cy + 80, 4, a), textItem('الفكرة الرئيسية', cx, cy - 17, 28, a, 'center')];
    const cols = ['#16a34a', '#ea580c', '#7c3aed', '#db2777', '#0f766e', '#ca8a04'];
    for (let j = 0; j < 6; j++) {
      const ang = -Math.PI / 2 + j * Math.PI / 3, ex = cx + Math.cos(ang) * 340, ey = cy + Math.sin(ang) * 440;
      const sx = cx + Math.cos(ang) * 165, sy = cy + Math.sin(ang) * 85, tx = ex - Math.cos(ang) * 118, ty = ey - Math.sin(ang) * 58;
      out.push(line(sx, sy, tx, ty, 3, cols[j]), boxShape('ellipse', ex - 120, ey - 55, ex + 120, ey + 55, 3, cols[j]), textItem('فكرة ' + ar(j + 1), ex, ey - 13, 22, cols[j], 'center'));
    }
    return out;
  } },
  review: { n: 'ورقة مراجعة', d: 'تعاريف، قوانين، أسئلة متوقعة، أخطائي', make(PH) {
    const out = [textItem('مراجعة: ..............................', 950, 36, 26, '#64748b', 'right')];
    const parts = [['📌 أهم التعاريف', '#2f4fd8'], ['🧮 القوانين والقواعد', '#16a34a'], ['❓ أسئلة متوقعة في الاختبار', '#ea580c'], ['⚠️ أخطائي اللي ما أبي أكررها', '#dc2626']];
    const top = 100, h = Math.floor((PH - top - 40) / 4);
    parts.forEach(([t, c], j) => { const y = top + j * h; out.push(boxShape('rect', 40, y, 960, y + h - 20, 3, c), textItem(t, 940, y + 14, 24, c, 'right')); });
    return out;
  } }
};
function openTemplates(anchor) {
  closeMenus(); menu.textContent = '';
  mk('h5', '', menu, 'قوالب الصفحة');
  for (const k in TEMPLATES) menuItem(TEMPLATES[k].n + ' · ' + TEMPLATES[k].d, ICON.tpl, false, () => { closeMenus(); useTemplate(k); });
  showMenu(anchor);
}
function useTemplate(k) {
  let i = currentPage();
  // a page that already has writing keeps it: the template goes on a new page after it
  if ((ink[i] || []).length) { if (meta.type !== 'notebook') { say('القوالب تنحط على صفحة فاضية'); return; } insertPage(i + 1); i = i + 1; }
  const items = TEMPLATES[k].make(U * ratio);
  record(i); ink[i] = (ink[i] || []).concat(items); drawInk(i); save();
  say(TEMPLATES[k].n + ' ✓');
}

// ---------- search inside this file: printed words, typed text and your handwriting ----------
const norm = s => String(s || '').normalize('NFKC').replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).toLowerCase();
const HWX = 'hwx:' + id;
const sigOf = list => { let n = 0, p = 0; for (const s of list || []) if (!s.t && s.p && kindOf(s) !== 'shape' && kindOf(s) !== 'hl') { n++; p += s.p.length; } return n ? n + ':' + p : ''; };
const textCache = {};
async function textOf(i) {
  if (textCache[i] == null) textCache[i] = pdf ? await pageText(i) : (ink[i] || []).filter(s => s.t === 'text').map(s => s.v).join('\n');
  const hw = (LS.get(HWX, {})[i] || {}).t || '';
  return [textCache[i], hw];
}
let findEl = null;
function openFind() {
  if (findEl) { findEl.querySelector('input').focus(); return; }
  closeMenus();
  findEl = mk('div', 'find', document.body);
  const row = mk('div', 'findrow', findEl);
  const inp = mk('input', '', row); inp.placeholder = 'ابحث في هذا الملف…'; inp.type = 'search';
  ib(row, 'إغلاق', 'M6 6l12 12M18 6L6 18', () => { findEl.remove(); findEl = null; }, 'ib');
  const info = mk('div', 'findinfo', findEl), list = mk('div', 'findlist', findEl);
  const hwBtn = mk('button', 'findhw', findEl, '✍️ خلّه يقرأ خط يدي عشان يلقاه');
  hwBtn.type = 'button';
  hwBtn.onclick = async () => { hwBtn.disabled = true; const ok = await indexHandwriting(true, (a, b) => hwBtn.textContent = 'أقرأ خطك… ' + ar(a) + ' / ' + ar(b)); hwBtn.disabled = false; hwBtn.textContent = ok ? '✍️ قريت خطك ✓' : '✍️ خلّه يقرأ خط يدي عشان يلقاه'; if (ok) run(); };
  let job = 0;
  const run = async () => {
    const q = norm(inp.value.trim()), my = ++job; list.textContent = '';
    if (q.length < 2) { info.textContent = 'اكتب كلمة من الكتاب أو من خطك'; return; }
    let found = 0;
    for (let i = 0; i < N; i++) {
      if (my !== job || !findEl) return;
      if (pdf && i % 10 === 0) info.textContent = 'أدوّر… صفحة ' + ar(i + 1) + ' من ' + ar(N);
      const [t, hw] = await textOf(i);
      for (const [src, mine] of [[t, false], [hw, true]]) {
        const n = norm(src), at = n.indexOf(q);
        if (at < 0) continue;
        found++;
        const r = mk('button', 'findres', list); r.type = 'button';
        mk('b', '', r, 'صفحة ' + ar(i + 1) + (mine ? ' · بخطك ✍️' : ''));
        const flat = src.replace(/\s+/g, ' '), s0 = Math.max(0, at - 30);
        mk('span', '', r, (s0 ? '…' : '') + flat.slice(s0, at + q.length + 40) + '…');
        r.onclick = () => { scrollToPage(i); flashPage(i); };
        break;
      }
    }
    if (my === job) info.textContent = found ? 'لقيتها في ' + ar(found) + ' صفحة' : 'ما لقيتها' + (sigCount() ? '' : '');
  };
  const sigCount = () => 0;
  let t0 = 0; inp.addEventListener('input', () => { clearTimeout(t0); t0 = setTimeout(run, 300); });
  info.textContent = 'اكتب كلمة من الكتاب أو من خطك';
  setTimeout(() => inp.focus(), 50);
}
function flashPage(i) { const el = pages[i] && pages[i].el; if (!el) return; el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
// read the handwriting of changed pages (Gemini), so search and the home page can find it
let hwBusy = false;
async function indexHandwriting(all, prog) {
  if (hwBusy || !window.QAI || !window.QAI.transcribe) return false;
  let key = ''; try { key = Q.aiKey(); } catch (e) {}
  if (!key) { say('قراءة الخط تحتاج Gemini. حط المفتاح من المساعد ✨'); return false; }
  if (!navigator.onLine) { say('قراءة الخط تحتاج نت'); return false; }
  hwBusy = true;
  const idx = LS.get(HWX, {}), todo = [];
  for (let i = 0; i < N; i++) { const s = sigOf(ink[i]); if (s && (!idx[i] || idx[i].s !== s)) todo.push(i); else if (!s && idx[i]) delete idx[i]; }
  const list = all ? todo : todo.slice(0, 1);
  let n = 0;
  for (const i of list) {
    if (prog) prog(++n, list.length);
    const strokes = (ink[i] || []).filter(x => !x.t && x.p && kindOf(x) !== 'hl' && kindOf(x) !== 'shape');
    if (!strokes.length) { idx[i] = { s: sigOf(ink[i]), t: '' }; continue; }
    const b = bounds(strokes), pad = 12, w = b[2] - b[0] + pad * 2, h = b[3] - b[1] + pad * 2;
    const k = Math.min(2, 1200 / w), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
    cx.translate((pad - b[0]) * k, (pad - b[1]) * k); for (const s of strokes) drawItem(cx, s, k);
    try { idx[i] = { s: sigOf(ink[i]), t: (await window.QAI.transcribe(c.toDataURL('image/jpeg', 0.85).split(',')[1])).trim().slice(0, 4000) }; }
    catch (e) { if (all) say(e.message || 'ما قدرت أقرأ الخط'); LS.set(HWX, idx); hwBusy = false; return false; }
    LS.set(HWX, idx);
  }
  LS.set(HWX, idx); hwBusy = false; return true;
}
// quietly keep it up to date: one changed page a while after you stop writing (only with Gemini and internet)
let hwT = 0;
function hwSoon() { clearTimeout(hwT); hwT = setTimeout(() => { let k = ''; try { k = Q.aiKey(); } catch (e) {} if (k && navigator.onLine && document.visibilityState === 'visible') indexHandwriting(false); }, 45000); }
const _save = save; save = function () { _save(); hwSoon(); studyTick(); };

// ---------- study stats: every minute you write, read or run the study timer counts, per subject ----------
let lastMin = 0;
function studyTick() {
  if (document.hidden || !meta) return;
  const m = Math.floor(Date.now() / 60000); if (m === lastMin) return; lastMin = m;
  const d = new Date(), day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const st = LS.get('stats', {}), f = meta.folder || '_';
  (st[day] = st[day] || {})[f] = (st[day][f] || 0) + 1;
  const keys = Object.keys(st).sort(); while (keys.length > 120) delete st[keys.shift()];
  LS.set('stats', st);
}
setInterval(() => { if (TM && TM.mode === 'study') studyTick(); }, 20000);
sc.addEventListener('scroll', () => studyTick(), { passive: true });

// wrap text to a width (page units) for text items
function wrapText(v, s, maxW) {
  const m = document.createElement('canvas').getContext('2d'); m.font = s + 'px Plex, system-ui, sans-serif';
  const out = [];
  for (const para of String(v).split('\n')) {
    let line = '';
    for (const w of para.split(/\s+/)) { const t = line ? line + ' ' + w : w; if (line && m.measureText(t).width > maxW) { out.push(line); line = w; } else line = t; }
    out.push(line);
  }
  return out.join('\n');
}

// ---------- solve the maths you wrote by hand, and write the steps under it ----------
async function solveInk(page, items) {
  const strokes = items.filter(x => !x.t); if (!strokes.length) return;
  if (!window.QAI || !window.QAI.solve) { say('افتح المساعد مرة وحدة وفعّل Gemini'); return; }
  const b = bounds(items), pad = 14, w = b[2] - b[0] + pad * 2, h = b[3] - b[1] + pad * 2;
  const k = Math.min(4, 1400 / w), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
  cx.translate((pad - b[0]) * k, (pad - b[1]) * k); for (const s of items) drawItem(cx, s, k); cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1;
  say('أحل المسألة… ✨');
  let txt = '';
  try { txt = (await window.QAI.solve(c.toDataURL('image/jpeg', 0.9).split(',')[1])).trim(); }
  catch (e) { say(e.message || 'ما قدرت أحلها'); return; }
  if (!txt) { say('ما قدرت أقرأ المسألة'); return; }
  const lined = meta.type !== 'pdf' && (meta.paper || 'lined') === 'lined';   // keep clear of the red margin line
  const size = 22, PH = U * ratio, v = wrapText(txt, size, lined ? 830 : 880), lines = v.split('\n').length;
  const it = textItem(v, lined ? 895 : 960, Math.min(PH - lines * size * 1.3 - 10, b[3] + 16), size, '#2f4fd8', 'right');
  record(page); (ink[page] = ink[page] || []).push(it);
  clearSel(); drawInk(page); save(); say('هذا الحل ✓ (تراجع لو ما تبيه)');
}

// ---------- read the page out loud ----------
let reading = false;
async function readPage(btn) {
  if (reading) { window.QAI && QAI.stopRead(); return; }
  if (!window.QAI || !window.QAI.read) { say('افتح المساعد مرة وحدة'); return; }
  const i = currentPage(); let t = await pageText(i);
  if (t.replace(/\s/g, '').length < 25) {
    // a scanned page (a picture, no text): let Gemini read it first
    say('أقرأ الصفحة… 👀');
    try { t = await QAI.pageToText(await pageImage(i, 1500)); } catch (e) { say(e.message || 'هذي الصفحة صورة وما فيها نص أقدر أقراه'); return; }
  }
  if (!t.trim()) { say('ما لقيت كلام في هذي الصفحة'); return; }
  reading = true; btn.classList.add('on'); say('🔊 أقرأ صفحة ' + ar(i + 1) + ' — اضغط مرة ثانية عشان توقف');
  QAI.read(t, st => { if (st === 'done') { reading = false; btn.classList.remove('on'); } });
}

// ---------- the book's contents: lessons and chapters, tap to go ----------
let tocCache = null;
async function buildToc() {
  if (tocCache) return tocCache;
  const out = [];
  try {
    const ol = await pdf.getOutline();
    const walk = async (list, lvl) => { for (const o of list || []) {
      let pg = -1;
      try { const dest = typeof o.dest === 'string' ? await pdf.getDestination(o.dest) : o.dest; if (dest && dest[0]) pg = await pdf.getPageIndex(dest[0]); } catch (e) {}
      if (pg >= 0) out.push({ t: o.title, p: pg, l: lvl });
      if (o.items && o.items.length && lvl < 2) await walk(o.items, lvl + 1);
    } };
    await walk(ol, 0);
  } catch (e) {}
  if (!out.length) {
    // no contents saved in the file: find lesson and chapter titles on the pages
    // book PDFs often keep Arabic letters out of order, so match the key word by its letters, not their order
    const KEYS = ['الدرس', 'الوحدة', 'الفصل', 'درس', 'وحدة', 'فصل', 'lesson', 'unit', 'chapter'], srt = w => [...w.toLowerCase()].sort().join('');
    const KS = KEYS.map(srt), TOP = new Set(['الوحدة', 'الفصل', 'وحدة', 'فصل', 'unit', 'chapter']);
    const head = l => {
      if (l.length > 80) return null;
      const w = l.trim().split(/\s+/); if (w.length < 2) return null;
      for (const k of [0, w.length - 1]) {
        const j = KS.indexOf(srt(w[k])); if (j < 0) continue;
        const rest = w.filter((_, n) => n !== k);
        if (!rest.some(x => /[\d٠-٩]/.test(x)) && rest.length > 6) continue;   // a key word inside a normal sentence
        return { t: (KEYS[j][0] === 'l' || KEYS[j][0] === 'u' || KEYS[j][0] === 'c' ? w[k] : KEYS[j]) + ' ' + rest.join(' '), top: TOP.has(KEYS[j]) };
      }
      return null;
    };
    for (let i = 0; i < N; i++) {
      const lines = (await pageText(i)).split('\n').slice(0, 8);
      let h = null; for (const l of lines) if ((h = head(l))) break;
      if (h) out.push({ t: h.t, p: i, l: h.top ? 0 : 1 });
      if (tocEl && i % 10 === 0) tocEl.querySelector('.findinfo').textContent = 'أدوّر على الدروس… ' + ar(i + 1) + ' / ' + ar(N);
    }
  }
  return tocCache = out;
}
let tocEl = null;
async function openToc() {
  if (tocEl) { tocEl.remove(); tocEl = null; return; }
  if (findEl) { findEl.remove(); findEl = null; }
  closeMenus();
  tocEl = mk('div', 'find', document.body);
  const row = mk('div', 'findrow', tocEl); mk('b', 'toch', row, 'فهرس الكتاب');
  ib(row, 'إغلاق', 'M6 6l12 12M18 6L6 18', () => { tocEl.remove(); tocEl = null; }, 'ib');
  const info = mk('div', 'findinfo', tocEl, 'أجهّز الفهرس…'), list = mk('div', 'findlist', tocEl);
  const toc = await buildToc(); if (!tocEl) return;
  info.textContent = toc.length ? ar(toc.length) + ' عنوان' : 'ما لقيت دروس واضحة في هذا الكتاب';
  const cur = currentPage();
  for (const x of toc) {
    const r = mk('button', 'findres' + (x.l ? ' sub' : ''), list); r.type = 'button';
    mk('b', '', r, x.t); mk('span', '', r, 'صفحة ' + ar(x.p + 1));
    r.onclick = () => { scrollToPage(x.p); flashPage(x.p); if (innerWidth < 700) { tocEl.remove(); tocEl = null; } };
    if (x.p <= cur) r.dataset.here = 1;
  }
  const here = [...list.querySelectorAll('[data-here]')].pop(); if (here) { here.classList.add('cur'); here.scrollIntoView({ block: 'center' }); }
}

// ---------- locked notebooks open only with the fingerprint ----------
function lockScreen() {
  const d = mk('div', 'lockv', document.body);
  mk('div', 'lockic', d, '🔒');
  mk('h3', '', d, meta.title);
  mk('p', '', d, 'هذا الدفتر مقفل. افتحه ببصمتك.');
  const b = mk('button', 'lockb', d, 'افتح بالبصمة'); b.type = 'button';
  const back = mk('button', 'lockb s', d, 'رجوع'); back.type = 'button'; back.onclick = () => Q.home();
  window.qUnlocked = (x, ok) => { if (x !== id) return; if (ok) location.reload(); else d.querySelector('p').textContent = 'ما انفتح. جرب مرة ثانية.'; };
  b.onclick = () => Q.unlock(id);
  setTimeout(() => b.click(), 150);
}

// ---------- focus mode: the study timer pins Qalami and silences notifications until you finish ----------
let fvEl = null;
function focusSubject() { const f = (LS.get('folders', []) || []).find(x => x.id === meta.folder); return (f ? f.n + ' · ' : '') + (meta.title || ''); }
function todayMins() { const d = new Date(), k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); return Object.values((LS.get('stats', {}) || {})[k] || {}).reduce((a, b) => a + b, 0); }
function focusStart() {
  let r = ''; try { r = QalamiApp.focusOn(); } catch (e) {}
  TM.dnd = r === 'ok'; LS.set('timer', TM); showFocus();
}
function showFocus() {
  if (!TM || !TM.focus) return;
  if (!fvEl) {
    fvEl = mk('div', 'focusv', document.body);
    fvEl.innerHTML = '<div class="fvinfo"></div><div class="ring"><div><b></b><small></small></div></div><h3></h3><div class="fvchips"></div><div class="fvbtns"><button class="go" type="button">اكتب في الدفتر ✍️</button><button class="stop" type="button"><i></i><span>وقّف (اضغط مطوّل)</span></button></div>';
    fvEl.querySelector('.go').onclick = () => { fvEl.remove(); fvEl = null; };
    const st = fvEl.querySelector('.stop'); let hold = 0;
    const up = () => { clearTimeout(hold); st.classList.remove('hold'); };
    st.addEventListener('pointerdown', () => { st.classList.add('hold'); hold = setTimeout(() => { up(); stopTimer(); say('وقف وضع التركيز'); }, 2000); });
    st.addEventListener('pointerup', up); st.addEventListener('pointerleave', up); st.addEventListener('pointercancel', up);
  }
  paintFocus();
}
function paintFocus() {
  if (!fvEl || !TM) return;
  const left = Math.max(0, TM.end - Date.now()), tot = (TM.mode === 'study' ? TM.study : TM.rest) * 60000;
  const m = Math.floor(left / 60000), s = Math.floor(left / 1000) % 60;
  fvEl.classList.toggle('rest', TM.mode === 'rest');
  fvEl.querySelector('.ring').style.background = 'conic-gradient(' + (TM.mode === 'rest' ? '#10b981' : '#7c3aed') + ' 0 ' + (100 - left / tot * 100).toFixed(1) + '%,#1e293b 0)';
  fvEl.querySelector('.ring b').textContent = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  fvEl.querySelector('.ring small').textContent = TM.mode === 'study' ? 'باقي من ' + ar(TM.study) + ' دقيقة' : 'راحة ☕ قم تحرّك شوي';
  fvEl.querySelector('h3').textContent = focusSubject();
  fvEl.querySelector('.fvchips').innerHTML = '<span>جلسة ' + ar(TM.round) + ' من ' + ar(TM.focusN || 3) + '</span><span>' + (TM.mode === 'study' ? 'بعدها راحة ' + ar(TM.rest) + ' دقايق ☕' : 'بعدها نرجع نذاكر 💪') + '</span><span>اليوم: ' + ar(todayMins()) + ' د</span>';
  const info = fvEl.querySelector('.fvinfo');
  if (TM.dnd) info.innerHTML = '<b>🔕 الإشعارات ساكتة</b><br>قلمي مثبّت على الشاشة لين تخلص. المكالمات المهمة توصلك عادي.';
  else if (!info.dataset.p) {
    info.dataset.p = 1; info.innerHTML = '<b>📌 قلمي مثبّت على الشاشة</b><br>عشان أسكّت الإشعارات بعد، اسمح لي مرة وحدة:<br>';
    const b = mk('button', '', info, 'اسمح بإسكات الإشعارات'); b.type = 'button';
    b.onclick = () => { try { QalamiApp.focusPerm(); } catch (e) {} };
  }
}
document.addEventListener('visibilitychange', () => {
  // back from the settings page: try silencing again
  if (!document.hidden && TM && TM.focus && !TM.dnd) { let r = ''; try { r = QalamiApp.focusOn(); } catch (e) {} if (r === 'ok') { TM.dnd = true; LS.set('timer', TM); if (fvEl) { fvEl.remove(); fvEl = null; showFocus(); } } }
});

// ---------- long-press a word in the book: its meaning, how to say it, add it to your cards ----------
let wpop = null, wmark = null, lp = null, lastLook = 0;
function closeWord() { if (wpop) wpop.remove(); if (wmark) wmark.remove(); wpop = wmark = null; }
async function wordAt(cx, cy) {
  for (const p of pages) {
    const r = p.el.getBoundingClientRect(); if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) continue;
    const pg = await pdf.getPage(p.i + 1), v = pg.getViewport({ scale: 1 }), tc = await pg.getTextContent();
    const px = (cx - r.left) / r.width * v.width, py = (cy - r.top) / r.width * v.width;   // pdf points from the top-left
    const box = it => { const h = Math.abs(it.height || it.transform[3] || 10), x0 = it.transform[4]; return { it, h, x0, x1: x0 + (it.width || 0), base: v.height - it.transform[5] }; };
    const all = tc.items.filter(it => it.str && it.str.trim()).map(box);
    const hit = all.find(b => px >= b.x0 - 2 && px <= b.x1 + 2 && py >= b.base - b.h * 1.05 && py <= b.base + b.h * 0.3);
    if (!hit) return null;
    // the whole line, letter by letter, left to right as it is drawn (some books keep every letter apart)
    const line = all.filter(b => Math.abs(b.base - hit.base) < hit.h * 0.4).sort((a, b) => a.x0 - b.x0), ch = [];
    line.forEach((b, j) => {
      if (j && b.x0 - line[j - 1].x1 > hit.h * 0.2) ch.push({ c: ' ', x0: line[j - 1].x1, x1: b.x0 });
      const n = [...b.it.str].length, w = (b.x1 - b.x0) / Math.max(1, n), rtl = /[֐-ࣿﭐ-﻿]/.test(b.it.str);
      [...b.it.str].forEach((c, k) => { const kk = rtl && n > 1 ? n - 1 - k : k; ch.push({ c, x0: b.x0 + kk * w, x1: b.x0 + (kk + 1) * w }); });
    });
    ch.sort((a, b) => a.x0 - b.x0);
    let at = ch.findIndex(c => px >= c.x0 - 1 && px <= c.x1 + 1); if (at < 0) return null;
    const isW = c => /[\p{L}\p{N}\p{M}'’\-]/u.test(c);
    if (!isW(ch[at].c)) { if (at > 0 && isW(ch[at - 1].c)) at--; else if (at < ch.length - 1 && isW(ch[at + 1].c)) at++; else return null; }
    let a = at, b = at; while (a > 0 && isW(ch[a - 1].c)) a--; while (b < ch.length - 1 && isW(ch[b + 1].c)) b++;
    const vis = ch.slice(a, b + 1).map(c => c.c).join(''), rtl = /[֐-ࣿﭐ-﻿]/.test(vis);
    const logical = t => (rtl ? [...t].reverse().join('') : t).normalize('NFKC');
    const word = logical(vis).replace(/^['’\-]+|['’\-]+$/g, ''); if (!word) return null;
    const k = r.width / v.width;
    return { word, sentence: logical(ch.map(c => c.c).join('')).replace(/\s+/g, ' ').trim(), rect: [r.left + ch[a].x0 * k, r.top + (hit.base - hit.h) * k, (ch[b].x1 - ch[a].x0) * k, hit.h * 1.25 * k] };
  }
  return null;
}
async function lookupAt(cx, cy) {
  if (!pdf || Date.now() - lastLook < 900) return; lastLook = Date.now();
  closeWord();
  const hit = await wordAt(cx, cy).catch(() => null); if (!hit) return;
  wmark = mk('div', 'wmark', document.body); Object.assign(wmark.style, { left: hit.rect[0] - 3 + 'px', top: hit.rect[1] - 2 + 'px', width: hit.rect[2] + 6 + 'px', height: hit.rect[3] + 4 + 'px' });
  wpop = mk('div', 'wpop', document.body);
  const place = () => { if (!wpop) return; const pw = wpop.offsetWidth, ph = wpop.offsetHeight; let top = hit.rect[1] + hit.rect[3] + 12; if (top + ph > innerHeight - 10) top = Math.max(10, hit.rect[1] - ph - 12);
    wpop.style.left = Math.max(10, Math.min(innerWidth - pw - 10, hit.rect[0] + hit.rect[2] / 2 - pw / 2)) + 'px'; wpop.style.top = top + 'px'; };
  const head = mk('div', 'ww', wpop); mk('b', '', head, hit.word); const sayEl = mk('span', '', head);
  const spk = mk('button', 'wspk', head); spk.type = 'button'; spk.setAttribute('aria-label', 'انطقها'); spk.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + ICON.speak + '"/></svg>';
  spk.onclick = () => { const en = !/[؀-ۿ]/.test(hit.word); try { if (QalamiApp.speakLang) QalamiApp.speakLang(hit.word, en ? 'en' : 'ar'); else QalamiApp.speak(hit.word); } catch (e) { try { const u = new SpeechSynthesisUtterance(hit.word); u.lang = en ? 'en-US' : 'ar-SA'; speechSynthesis.speak(u); } catch (x) {} } };
  const m = mk('div', 'wm', wpop, '…'), ex = mk('div', 'wex', wpop);
  const row = mk('div', 'wrow', wpop);
  const add = mk('button', '', row, '＋ أضفها لبطاقاتي'), more = mk('button', '', row, 'اشرح أكثر ✨'); add.type = more.type = 'button';
  place();
  let res = null;
  more.onclick = () => { closeWord(); if (window.QAI) { QAI.toggle(true); QAI.ask('اشرح لي كلمة «' + hit.word + '» في هذي الجملة من الكتاب: «' + hit.sentence + '». وش معناها هنا، ونطقها، ومثالين قصيرين.', { show: 'اشرح كلمة «' + hit.word + '»', fresh: true, vision: false }); } };
  add.onclick = () => {
    if (!res) return;
    const d = LS.get('ai:deck:words', null) || { title: 'كلماتي', cards: [] }, q = res.w + (res.say ? '  /' + res.say + '/' : '');
    if (!d.cards.some(c => c.q.split('  /')[0].toLowerCase() === String(res.w).toLowerCase())) d.cards.push({ q, a: res.m + (res.ex ? '\n«' + res.ex + '»' : '') });
    LS.set('ai:deck:words', d); add.textContent = '✓ صارت في بطاقاتك'; add.disabled = true;
  };
  try {
    if (!window.QAI || !QAI.word) throw new Error('المساعد ما اشتغل');
    res = await QAI.word(hit.word, hit.sentence); if (!wpop) return;
    sayEl.textContent = res.say ? '/ ' + res.say + ' /' : ''; res.ex = String(res.ex || '').replace(/^[«"\s]+|[»"\s]+$/g, ''); m.textContent = res.m || ''; ex.textContent = res.ex ? '«' + res.ex + '»' : '';
  } catch (e) { if (!wpop) return; m.textContent = ''; ex.textContent = '⚠️ ' + (e.message || 'ما قدرت أجيب المعنى'); add.disabled = true; }
  place();
}
sc.addEventListener('touchstart', e => {
  if (lp) { clearTimeout(lp.t); lp = null; }
  if (!pdf || e.touches.length !== 1) return;
  const t = e.touches[0]; if (t.touchType === 'stylus') return;
  if (!S.penSeen && !S.eye) return;   // the finger is writing here, so a long press is part of a stroke
  lp = { x: t.clientX, y: t.clientY, t: setTimeout(() => { const p = lp; lp = null; if (p) lookupAt(p.x, p.y); }, 600) };
}, { passive: true });
sc.addEventListener('touchmove', e => { if (lp && Math.hypot(e.touches[0].clientX - lp.x, e.touches[0].clientY - lp.y) > 10) { clearTimeout(lp.t); lp = null; } }, { passive: true });
for (const ev of ['touchend', 'touchcancel']) sc.addEventListener(ev, () => { if (lp) { clearTimeout(lp.t); lp = null; } }, { passive: true });
sc.addEventListener('contextmenu', e => { if (!pdf) return; e.preventDefault(); if (e.pointerType === 'touch' || (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents)) return; lookupAt(e.clientX, e.clientY); });
document.addEventListener('pointerdown', e => { if (wpop && !wpop.contains(e.target)) closeWord(); }, true);
sc.addEventListener('scroll', () => { if (wpop) closeWord(); }, { passive: true });


// ---------- hide answers: a coloured cover you tap to peek under ----------
const OPEN = new Set();   // covers opened right now (they close again when the page is reopened)
let coverDone = false, downAt = null;
pagesEl.addEventListener('pointerdown', e => { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; }, true);
function drawCover(ctx, s, k) {
  const x = s.x * k, y = s.y * k, w = s.w * k, h = s.h * k, r = Math.min(10 * k, w / 4, h / 4);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.shadowBlur = 0;
  const rr = () => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
  if (OPEN.has(s)) {
    ctx.setLineDash([8 * k, 6 * k]); ctx.strokeStyle = s.c || '#f5b400'; ctx.lineWidth = 2.5 * k; rr(); ctx.stroke(); ctx.setLineDash([]);
    // small tab in the corner: tap it to cover again
    const t = Math.min(44, s.w, s.h) * k; ctx.fillStyle = s.c || '#f5b400'; ctx.beginPath(); ctx.moveTo(x + w - t, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + t); ctx.closePath(); ctx.fill();
    return;
  }
  ctx.fillStyle = s.c || '#ffcf3f'; rr(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.lineWidth = 1.5 * k; rr(); ctx.stroke();
  const fs = Math.min(26, s.h * 0.4, s.w / 6) * k;
  if (fs > 7) { ctx.fillStyle = 'rgba(60,40,0,.72)'; ctx.font = '600 ' + fs + 'px Plex, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl'; ctx.fillText('اضغط وشوف الجواب', x + w / 2, y + h / 2); ctx.textAlign = 'start'; }
}
function addCover(page, x1, y1, x2, y2) {
  const PH = U * ratio;
  x1 = Math.max(0, x1); y1 = Math.max(0, y1); x2 = Math.min(U, x2); y2 = Math.min(PH, y2);
  if (x2 - x1 < 12 || y2 - y1 < 12) { say('حدد مكان أكبر'); return; }
  record(page);
  const it = { t: 'cover', x: r1(x1), y: r1(y1), w: r1(x2 - x1), h: r1(y2 - y1) };
  (ink[page] = ink[page] || []).push(it); clearSel(); drawInk(page); save();
  say('تغطّى. اضغط عليه وتشوف اللي تحته');
}
// tap on a cover: open it; tap the corner of an open one: close it. Returns true if a cover took the tap.
function coverTap(i, x, y) {
  const list = ink[i] || [];
  for (let j = list.length - 1; j >= 0; j--) {
    const s = list[j]; if (s.t !== 'cover') continue;
    if (x < s.x || x > s.x + s.w || y < s.y || y > s.y + s.h) continue;
    if (!OPEN.has(s)) { OPEN.add(s); drawInk(i); return true; }
    const t = Math.min(44, s.w, s.h) + 14;
    if (x > s.x + s.w - t && y < s.y + t) { OPEN.delete(s); drawInk(i); return true; }
    return false;
  }
  return false;
}

// ---------- empty lasso = a piece of the page: copy it as a picture, or cover it ----------
function regionSel(page, poly) {
  clearSel();
  let a = [1e9, 1e9, -1e9, -1e9];
  for (let j = 0; j < poly.length; j += 2) { a[0] = Math.min(a[0], poly[j]); a[1] = Math.min(a[1], poly[j + 1]); a[2] = Math.max(a[2], poly[j]); a[3] = Math.max(a[3], poly[j + 1]); }
  if (a[2] - a[0] < 25 || a[3] - a[1] < 25) { say('ما تحدد شي. لف حول الكتابة أو حول جزء من الصفحة'); return; }
  const b = a.slice(), p = pages[page]; if (!p) return;
  selEl = mk('div', 'sel', p.el); selBar = mk('div', 'selbar', p.el);
  S.sel = { page, items: [{ t: 'img', x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] }], region: true };
  const act = (n, fn) => { const bt = mk('button', '', selBar, n); bt.type = 'button'; bt.onclick = fn; };
  act('انسخها صورة', () => cropClip(page, b[0], b[1], b[2], b[3]));
  act('غطّها', () => addCover(page, b[0], b[1], b[2], b[3]));
  act('إلغاء', () => clearSel());
  selEl.style.cursor = 'default';
  placeSel();
}
// draw part of a page (book page or paper, plus the writing) into a picture and keep it to paste anywhere
async function cropClip(page, x1, y1, x2, y2) {
  const PH = U * ratio;
  x1 = Math.max(0, x1); y1 = Math.max(0, y1); x2 = Math.min(U, x2); y2 = Math.min(PH, y2);
  const rw = x2 - x1, rh = y2 - y1; if (rw < 10 || rh < 10) return;
  const d = Math.min(3, 1400 / rw, 1400 / rh);   // pixels per unit
  const c = document.createElement('canvas'); c.width = Math.round(rw * d); c.height = Math.round(rh * d);
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  say('لحظة...');
  try { await renderPage(pages[page], ctx, U * d, PH * d, x1 * d, y1 * d).promise; } catch (e) {}
  ctx.save(); ctx.translate(-x1 * d, -y1 * d);
  for (const s of hlFirst(ink[page])) if (s.t !== 'cover') drawItem(ctx, s, d);
  ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  const clip = { src: c.toDataURL('image/jpeg', 0.88), w: r1(rw), h: r1(rh), at: Date.now(), from: id };
  try { localStorage.setItem('qalami:clip', JSON.stringify(clip)); } catch (e) { say('الصورة كبيرة، حدد جزء أصغر'); return; }
  clearSel(); clipUi();
  say('انحفظت. افتح دفترك واضغط «الصق»');
}
const clipBox = mk('div', 'clipbox', document.body);
function clipUi() {
  let c = null; try { c = JSON.parse(localStorage.getItem('qalami:clip')); } catch (e) {}
  clipBox.textContent = '';
  if (!c || Date.now() - c.at > 6 * 3600e3 || document.body.classList.contains('locked')) { clipBox.classList.remove('on'); return; }
  const im = mk('img', '', clipBox); im.src = c.src; im.alt = '';
  const go = mk('button', 'go', clipBox, 'الصق'); go.type = 'button';
  const x = mk('button', 'x', clipBox, '×'); x.type = 'button'; x.setAttribute('aria-label', 'تجاهل');
  go.onclick = () => pasteClip(c);
  x.onclick = () => { localStorage.removeItem('qalami:clip'); clipUi(); };
  clipBox.classList.add('on');
}
function pasteClip(c) {
  const i = currentPage(), p = pages[i]; if (!p) return;
  const pr = p.el.getBoundingClientRect(), box = sc.getBoundingClientRect(), PH = U * ratio;
  let w = Math.min(c.w, U * 0.9), h = w * c.h / c.w; if (h > PH * 0.7) { h = PH * 0.7; w = h * c.w / c.h; }
  // top of what you are looking at, in the middle, so there is room under it to answer
  const mx = ((Math.max(pr.left, box.left) + Math.min(pr.right, box.right)) / 2 - pr.left) / pr.width * U;
  const top = (Math.max(pr.top, box.top) - pr.top) / pr.width * U + 30;
  const it = { t: 'img', src: c.src, x: r1(Math.max(0, Math.min(U - w, mx - w / 2))), y: r1(Math.max(0, Math.min(PH - h, top))), w: r1(w), h: r1(h) };
  record(i); (ink[i] = ink[i] || []).push(it); imgOf(c.src); drawInk(i); save();
  localStorage.removeItem('qalami:clip'); clipUi();
  setTool('lasso'); makeSel(i, [it]);
  say('حطيتها. حرّكها وحل تحتها');
}
addEventListener('storage', e => { if (e.key === 'qalami:clip') clipUi(); });
setTimeout(clipUi, 300);
addEventListener('focus', clipUi);
document.addEventListener('visibilitychange', () => { if (!document.hidden) clipUi(); });

// ---------- a new page by itself when you write near the bottom of the last one ----------
function autoPage(i, s) {
  if (meta.type !== 'notebook' || i !== N - 1 || !s.p) return;
  const b = bounds([s]); if (b[3] < U * ratio * 0.82) return;
  N++; Q.setPages(id, N);
  makePage(N - 1); observeAll(); buildStrip(); onScroll();
  say('انضافت صفحة جديدة تحت');
}

// ---------- zoomed out: hold a page to move it, or for its menu ----------
let pgDrag = null;
const pgHold = { t: 0, skip: false, at: null };
pagesEl.addEventListener('pointerdown', e => {
  if (COLS < 2 || meta.type !== 'notebook') return;
  const el = e.target.closest && e.target.closest('.page'); if (!el) return;
  clearTimeout(pgHold.t);
  pgHold.at = { x: e.clientX, y: e.clientY, id: e.pointerId };
  pgHold.t = setTimeout(() => {
    pan = null; cancelAnimationFrame(fling);
    pgDrag = { from: +el.dataset.i, el, x0: pgHold.at.x, y0: pgHold.at.y, moved: false, to: +el.dataset.i };
    el.classList.add('lift');
    if (navigator.vibrate) try { navigator.vibrate(15); } catch (x) {}
  }, 420);
}, true);
addEventListener('pointermove', e => {
  if (pgHold.at && !pgDrag && Math.hypot(e.clientX - pgHold.at.x, e.clientY - pgHold.at.y) > 10) { clearTimeout(pgHold.t); pgHold.at = null; }
  if (!pgDrag) return;
  const dx = e.clientX - pgDrag.x0, dy = e.clientY - pgDrag.y0;
  if (Math.hypot(dx, dy) > 12) pgDrag.moved = true;
  pgDrag.el.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(1.04)';
  const r = sc.getBoundingClientRect();
  if (e.clientY > r.bottom - 60) sc.scrollTop += 14; else if (e.clientY < r.top + 60) sc.scrollTop -= 14;
  let to = pageNear(e.clientX - r.left + sc.scrollLeft, e.clientY - r.top + sc.scrollTop);
  if (to !== pgDrag.to) { pages.forEach(p => p.el.classList.remove('dropb', 'dropa')); pgDrag.to = to; }
  if (to !== pgDrag.from) pages[to].el.classList.add(to < pgDrag.from ? 'dropb' : 'dropa');
});
function pgUp() {
  clearTimeout(pgHold.t); pgHold.at = null;
  if (!pgDrag) return;
  const d = pgDrag; pgDrag = null; pgHold.skip = true; setTimeout(() => { pgHold.skip = false; }, 400);
  d.el.classList.remove('lift'); d.el.style.transform = ''; pages.forEach(p => p.el.classList.remove('dropb', 'dropa'));
  if (d.moved) { if (d.to !== d.from) movePage(d.from, d.to); return; }
  pageMenu(d.from, d.el);
}
addEventListener('pointerup', pgUp); addEventListener('pointercancel', pgUp);
function movePage(from, to) {
  saveNow(); clearSel();
  const order = [...Array(N).keys()]; order.splice(to, 0, order.splice(from, 1)[0]);
  const next = {}, where = {};
  order.forEach((old, n) => { where[old] = n; if (ink[old]) next[n] = ink[old]; });
  ink = next; setMarks(marks.map(n => where[n])); S.undo = []; S.redo = [];
  rebuildPages(); buildStrip(); onScroll(); saveNow();
  say('انتقلت الصفحة');
}
function pageMenu(i, el) {
  closeMenus(); menu.textContent = '';
  mk('h5', '', menu, 'صفحة ' + ar(i + 1));
  menuItem('افتحها', ICON.eyeO, false, () => { closeMenus(); Z = 1; layout(); scrollToPage(i); });
  menuItem('صفحة جديدة بعدها', ICON.plus, false, () => { closeMenus(); const z = Z; insertPage(i + 1); if (z !== Z) layout(); });
  menuItem('كرّرها', 'M8 8h11v11H8zM5 16V5h11', false, () => { closeMenus(); insertPage(i + 1, true); });
  let arm = 0;
  const del = menuItem('احذفها', 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', false, () => {
    if (N <= 1) { say('هذي آخر صفحة'); return; }
    if (Date.now() - arm < 2500) { closeMenus(); deletePage(i); return; }
    arm = Date.now(); del.lastChild.textContent = 'متأكد؟ اضغط مرة ثانية'; del.classList.add('danger');
  });
  showMenu(el);
}

// ---------- show on the computer: the computer's browser shows what is on screen here, live ----------
var castDirty = true, castT = 0, castLast = 0, castWatchT = 0;
const castOnNow = () => { try { return !!(Q.castOn && Q.castOn()); } catch (e) { return false; } };
const castPill = mk('button', 'castpill', document.body); castPill.type = 'button';
mk('i', '', castPill); mk('span', '', castPill, 'يعرض على الكمبيوتر');
castPill.onclick = () => castOpen();
sc.addEventListener('scroll', () => { castDirty = true; }, { passive: true });
pagesEl.addEventListener('pointermove', () => { castDirty = true; }, { passive: true });
function castFrameNow() {
  const sr = sc.getBoundingClientRect(); if (!sr.width || !sr.height) return;
  const f = Math.min(2, 1600 / sr.width, DPR());
  const c = document.createElement('canvas'); c.width = Math.round(sr.width * f); c.height = Math.round(sr.height * f);
  const ctx = c.getContext('2d');
  ctx.fillStyle = getComputedStyle(document.body).backgroundColor || '#eef0f5'; ctx.fillRect(0, 0, c.width, c.height);
  for (const p of pages) {
    if (!p.mounted) continue;
    const r = p.el.getBoundingClientRect();
    if (r.right < sr.left || r.left > sr.right || r.bottom < sr.top || r.top > sr.bottom) continue;
    const x = (r.left - sr.left) * f, y = (r.top - sr.top) * f, w = r.width * f, h = r.height * f, k = w / W, R = p.hdR;
    ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#fff'; ctx.fillRect(x, y, w, h);
    const put = (base, hd, mode) => {
      ctx.globalCompositeOperation = mode;
      if (base && base.width) ctx.drawImage(base, x, y, w, h);
      if (hd && hd.width && R) ctx.drawImage(hd, x + R.x * k, y + R.y * k, R.w * k, R.h * k);
    };
    put(p.bg, p.hd, 'source-over');
    put(p.hl, p.hlHd, document.body.classList.contains('mul') ? 'multiply' : 'source-over');
    put(p.ink, p.inkHd, 'source-over');
  }
  ctx.globalCompositeOperation = 'source-over';
  try { Q.castFrame(c.toDataURL('image/jpeg', 0.8).slice(23)); } catch (e) {}
}
function castLoop() {
  clearInterval(castT);
  castT = setInterval(() => {
    if (!castOnNow()) { castStopUi(); return; }
    const now = performance.now();
    if (castDirty || now - castLast > 2000) { castDirty = false; castLast = now; castFrameNow(); }
  }, 120);
  castPill.classList.add('on');
}
function castStopUi() { clearInterval(castT); castT = 0; castPill.classList.remove('on'); }
function castOpen() {
  let url = castOnNow() ? Q.castStart() : null;
  if (!url) url = Q.castStart();
  if (!url) { say('شغّل الواي فاي في التابلت أول'); return; }
  castDirty = true; castLoop();
  const dlg = mk('div', 'castdlg', document.body), box = mk('div', 'box', dlg);
  mk('h3', '', box, 'اعرض على الكمبيوتر');
  mk('p', '', box, '١. خلّ الكمبيوتر على نفس الواي فاي اللي عليه التابلت');
  mk('p', '', box, '٢. افتح كروم أو إيدج في الكمبيوتر، واكتب فوق:');
  const u = mk('div', 'url', box, url.replace('http://', '')); u.dir = 'ltr';
  mk('p', '', box, '٣. في تيمز اضغط «مشاركة» واختر نافذة المتصفح');
  const st = mk('div', 'st', box);
  const row = mk('div', 'row', box);
  const ok = mk('button', 'go', row, 'تمام'); ok.type = 'button';
  const off = mk('button', 'off', row, 'أوقف العرض'); off.type = 'button';
  const tick = () => { const w = Q.castWatched && Q.castWatched(); st.textContent = w ? 'الكمبيوتر متصل ويشوف صفحتك' : 'ينتظر الكمبيوتر...'; st.classList.toggle('ok', !!w); };
  tick(); clearInterval(castWatchT); castWatchT = setInterval(tick, 1000);
  const close = () => { clearInterval(castWatchT); dlg.remove(); };
  ok.onclick = close;
  dlg.onclick = e => { if (e.target === dlg) close(); };
  off.onclick = () => { Q.castStop(); castStopUi(); close(); say('وقف العرض'); };
}
if (castOnNow()) castLoop();

if (!meta) {
  $('loading').textContent = 'ما لقيت هذا الملف.';
} else if (meta.locked && !(Q.isUnlocked && Q.isUnlocked(id))) {
  $('loading').textContent = ''; document.body.classList.add('locked'); lockScreen();
} else {
  document.title = meta.title;
  if (!embed) renderTabs(); placeBar(); setEye(true); ui();
  if (meta.type !== 'pdf') tocBtn.style.display = 'none';
  if (meta.type === 'notebook') {
    N = Math.max(1, meta.pages || 1);
    build();
  } else {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdfjs/pdf.worker.min.js';
    $('loading').textContent = 'جاري فتح الكتاب…';
    pdfjsLib.getDocument({ url: '/doc/' + id + '/doc.pdf', disableRange: true, disableStream: true, isEvalSupported: false }).promise
      .then(d => { pdf = d; N = d.numPages; return d.getPage(1); })
      .then(pg => { const v = pg.getViewport({ scale: 1 }); ratio = v.height / v.width; build(); })
      .catch(() => { $('loading').textContent = 'ما قدرت أفتح الكتاب. ممكن الملف خربان.'; });
  }
}


// ---------- what the AI helper (ai.js) can see ----------
async function pageImage(i, w, crop) {
  // the page as a JPEG, with your writing on it. crop = [x0,y0,x1,y1] as fractions of the page
  w = w || 1100;
  const fullW = crop ? Math.min(3200, w / Math.max(0.05, crop[2] - crop[0])) : w, fullH = fullW * ratio;
  const c = document.createElement('canvas');
  const ox = crop ? crop[0] * fullW : 0, oy = crop ? crop[1] * fullH : 0;
  c.width = Math.round(crop ? (crop[2] - crop[0]) * fullW : fullW); c.height = Math.round(crop ? (crop[3] - crop[1]) * fullH : fullH);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await renderPage({ i }, ctx, fullW, fullH, ox, oy).promise.catch(() => {});
  ctx.save(); ctx.translate(-ox, -oy);
  const k = fullW / U; for (const s of hlFirst(ink[i])) drawItem(ctx, s, k);
  ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  return c.toDataURL('image/jpeg', 0.82).split(',')[1];
}
async function pageText(i, crop) {
  // the printed words of a book page (and anything typed with the text tool)
  let out = '';
  if (pdf) {
    try {
      const pg = await pdf.getPage(i + 1), tc = await pg.getTextContent(), v = pg.getViewport({ scale: 1 });
      for (const it of tc.items) {
        if (crop) {
          // keep the words whose letters mostly sit inside the box
          const hgt = Math.abs(it.height || it.transform[3] || 10) / v.height, base = 1 - it.transform[5] / v.height, top = base - hgt * 0.8;
          const x0 = it.transform[4] / v.width, x1 = x0 + (it.width || 0) / v.width, xm = (x0 + x1) / 2;
          const ov = Math.min(base + hgt * 0.2, crop[3]) - Math.max(top, crop[1]);
          if (ov < hgt * 0.45 || xm < crop[0] - 0.01 || xm > crop[2] + 0.01) continue;
        }
        out += it.str + (it.hasEOL ? '\n' : ' ');
      }
    } catch (e) {}
  }
  const typed = (ink[i] || []).filter(s => s.t === 'text').map(s => s.v).join('\n');
  if (typed) out += '\n' + typed;
  return fixArabic(out).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
}
// Many school PDFs store Arabic as display shapes, letter by letter, sometimes backwards. Make it plain text again.
function fixArabic(t) {
  return t.normalize('NFKC').split('\n').map(l => {
    const w = l.trim().split(/\s+/);
    if (w.length > 3 && w.filter(x => x.length === 1 && /[\u0600-\u06ff]/.test(x)).length > w.length * 0.4)
      l = l.replace(/(?<=[\u0600-\u06ff]) (?=[\u0600-\u06ff])/g, '');
    const words = l.split(/\s+/), fw = words.filter(x => /^(ال|و|ب|ل)/.test(x)).length, bw = words.filter(x => /(لا|و|ب|ل)$/.test(x) && !/^ال/.test(x)).length;
    if (bw > fw + 1 || (/لا$/.test(words[words.length - 1] || '') && words.filter(x => /لا$/.test(x)).length > words.filter(x => /^ال/.test(x)).length))
      l = [...l].reverse().join('').replace(/[0-9٠-٩.,]+/g, d => [...d].reverse().join(''));
    return l;
  }).join('\n');
}
// let the person drag a box around a question on the page
function pickArea() {
  return new Promise(done => {
    const ov = mk('div', '', document.body);
    ov.style.cssText = 'position:fixed;inset:50px 0 0 0;z-index:9;cursor:crosshair;touch-action:none;background:rgba(15,20,40,.12)';
    const tip = mk('div', 'toast show', document.body, 'اسحب مربع حول السؤال');
    const box = mk('div', '', ov); box.style.cssText = 'position:fixed;border:2px solid var(--accent);background:rgba(47,79,216,.08);border-radius:6px;display:none';
    let a = null;
    const finish = r => { ov.remove(); tip.remove(); done(r); };
    ov.addEventListener('pointerdown', e => { a = [e.clientX, e.clientY]; try { ov.setPointerCapture(e.pointerId); } catch (x) {} });
    ov.addEventListener('pointermove', e => {
      if (!a) return; box.style.display = 'block';
      box.style.left = Math.min(a[0], e.clientX) + 'px'; box.style.top = Math.min(a[1], e.clientY) + 'px';
      box.style.width = Math.abs(e.clientX - a[0]) + 'px'; box.style.height = Math.abs(e.clientY - a[1]) + 'px';
    });
    ov.addEventListener('pointerup', e => {
      if (!a) return finish(null);
      const x0 = Math.min(a[0], e.clientX), x1 = Math.max(a[0], e.clientX), y0 = Math.min(a[1], e.clientY), y1 = Math.max(a[1], e.clientY);
      if (x1 - x0 < 12 || y1 - y0 < 12) return finish(null);
      const p = pages.find(pp => { const r = pp.el.getBoundingClientRect(); return (y0 + y1) / 2 >= r.top && (y0 + y1) / 2 <= r.bottom; });
      if (!p) return finish(null);
      const r = p.el.getBoundingClientRect(), cl = v => Math.max(0, Math.min(1, v));
      finish({ page: p.i, crop: [cl((x0 - r.left) / r.width), cl((y0 - r.top) / r.height), cl((x1 - r.left) / r.width), cl((y1 - r.top) / r.height)] });
    });
  });
}
// every highlighted spot in the document, as boxes (fractions of the page), joined line by line
function highlights(max) {
  const out = [];
  for (let i = 0; i < N; i++) {
    const boxes = [];
    for (const st of ink[i] || []) {
      if (st.t === 'text' || kindOf(st) !== 'hl' || !st.p || st.p.length < 2) continue;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const h = st.w / 2;
      for (let j = 0; j < st.p.length; j += 2) { x0 = Math.min(x0, st.p[j] - h); x1 = Math.max(x1, st.p[j] + h); y0 = Math.min(y0, st.p[j + 1] - h); y1 = Math.max(y1, st.p[j + 1] + h); }
      boxes.push([x0, y0, x1, y1]);
    }
    boxes.sort((a, b) => a[1] - b[1]);
    const merged = [];
    for (const b of boxes) {
      const m = merged.find(m => b[1] < m[3] + 6 && b[3] > m[1] - 6);   // same line(s)
      if (m) { m[0] = Math.min(m[0], b[0]); m[1] = Math.min(m[1], b[1]); m[2] = Math.max(m[2], b[2]); m[3] = Math.max(m[3], b[3]); } else merged.push(b.slice());
    }
    const H = U * ratio, cl = v => Math.max(0, Math.min(1, v));
    for (const b of merged) out.push({ page: i, crop: [cl(b[0] / U - 0.01), cl(b[1] / H - 0.004), cl(b[2] / U + 0.01), cl(b[3] / H + 0.004)] });
  }
  return max ? out.slice(0, max) : out;
}
window.QNote = {
  get meta() { return meta; }, get pages() { return N; }, get strokes() { return (ink[currentPage()] || []).length; }, get isPdf() { return !!pdf; },
  current: () => currentPage(), go: i => scrollToPage(i), pageImage, pageText, pickArea, say, highlights,
  onLayout: () => { placeBar(); setTimeout(() => { const c = currentPage(); if (Z === 1) { layout(); scrollToPage(c); } placeBar(); }, 60); }
};
}
