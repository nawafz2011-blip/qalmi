(function () {
if (window.QalamiKit) return;
var D = document;
var PRESETS = ['#111111', '#4b5563', '#9ca3af', '#ffffff', '#7c2d12', '#dc2626', '#f97316', '#facc15',
  '#84cc16', '#16a34a', '#14b8a6', '#0ea5e9', '#1d4ed8', '#6d28d9', '#c026d3', '#ec4899'];
var DEF = { recent: ['#111111', '#1d4ed8', '#dc2626', '#facc15'], w: { pen: 3, hl: 18, shape: 3, text: 22 } };

function loadPrefs() {
  var p = null;
  try { if (window.QalamiApp && QalamiApp.toolPrefs) p = JSON.parse(QalamiApp.toolPrefs() || 'null'); } catch (e) {}
  if (!p) { try { p = JSON.parse(localStorage.getItem('qalami:prefs')); } catch (e) {} }
  p = p || {};
  return { recent: Array.isArray(p.recent) && p.recent.length ? p.recent.slice(0, 8) : DEF.recent.slice(),
    w: Object.assign({}, DEF.w, p.w || {}) };
}
function savePrefs(p) {
  var s = JSON.stringify(p);
  try { if (window.QalamiApp && QalamiApp.setToolPrefs) { QalamiApp.setToolPrefs(s); return; } } catch (e) {}
  try { localStorage.setItem('qalami:prefs', s); } catch (e) {}
}
function pushRecent(p, c) {
  p.recent = [c].concat(p.recent.filter(function (x) { return x !== c; })).slice(0, 8);
  savePrefs(p);
}
function hsl(h, s, l) {
  s /= 100; l /= 100;
  var k = function (n) { return (n + h / 30) % 12; }, a = s * Math.min(l, 1 - l);
  var f = function (n) { var v = l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return ('0' + Math.round(v * 255).toString(16)).slice(-2); };
  return '#' + f(0) + f(8) + f(4);
}

var CSS = '.qk-pop{position:fixed;z-index:2147483647;top:50%;transform:translateY(-50%);left:72px;width:288px;max-width:calc(100vw - 90px);max-height:calc(100vh - 24px);overflow-y:auto;' +
  'background:#fff;color:#14182b;border-radius:16px;box-shadow:0 10px 34px rgba(0,0,0,.28),0 0 0 1px rgba(0,0,0,.06);padding:14px;font:14px/1.4 system-ui,sans-serif;direction:rtl;display:none;pointer-events:auto}' +
  '.qk-pop.on{display:block}.qk-pop.r{left:auto;right:72px}' +
  '.qk-pop h4{margin:4px 0 8px;font-size:13px;font-weight:600;color:#4a5270}' +
  '.qk-row{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:6px}' +
  '.qk-sw{all:unset;box-sizing:border-box;aspect-ratio:1;border-radius:50%;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(0,0,0,.2)}' +
  '.qk-sw.sel{box-shadow:0 0 0 2px #fff,0 0 0 4px #1d3fbf}' +
  '.qk-range{width:100%;height:28px;margin:4px 0;-webkit-appearance:none;appearance:none;background:transparent}' +
  '.qk-range::-webkit-slider-runnable-track{height:12px;border-radius:6px;background:var(--bg,#e3e6ee)}' +
  '.qk-range::-webkit-slider-thumb{-webkit-appearance:none;width:26px;height:26px;margin-top:-7px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.4)}' +
  '.qk-prev{height:44px;display:flex;align-items:center;justify-content:center;background:#f3f6fc;border-radius:10px;margin-bottom:4px}' +
  '.qk-prev i{display:block;width:70%;border-radius:99px}' +
  '.qk-custom{display:flex;gap:8px;align-items:center;margin-top:6px}' +
  '.qk-custom button{all:unset;box-sizing:border-box;height:40px;padding:0 14px;border-radius:10px;background:#1d3fbf;color:#fff;font-weight:700;cursor:pointer}' +
  '.qk-custom span{width:40px;height:40px;border-radius:10px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.2);flex:none}';

function el(t, cls, par) { var e = D.createElement(t); if (cls) e.className = cls; if (par) par.appendChild(e); return e; }

/* Colour and thickness panel. root: where to put it (document.body or a shadow root).
   opts: get() -> {color, width, tool}, setColor(c), setWidth(w) */
function panel(root, opts) {
  var prefs = loadPrefs();
  var pop = el('div', 'qk-pop', root);
  pop.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  el('h4', '', pop).textContent = 'السمك';
  var prev = el('div', 'qk-prev', pop), line = el('i', '', prev);
  var wr = el('input', 'qk-range', pop); wr.type = 'range'; wr.min = 1; wr.max = 40; wr.step = 1;
  el('h4', '', pop).textContent = 'آخر الألوان';
  var rec = el('div', 'qk-row', pop);
  el('h4', '', pop).textContent = 'ألوان';
  var pre = el('div', 'qk-row', pop);
  el('h4', '', pop).textContent = 'لون مخصص';
  var hue = el('input', 'qk-range', pop); hue.type = 'range'; hue.min = 0; hue.max = 359; hue.value = 210;
  hue.style.setProperty('--bg', 'linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)');
  var lig = el('input', 'qk-range', pop); lig.type = 'range'; lig.min = 8; lig.max = 92; lig.value = 45;
  var cus = el('div', 'qk-custom', pop), cusSw = el('span', '', cus), use = el('button', '', cus); use.type = 'button'; use.textContent = 'استخدم اللون';

  function cur() { return opts.get(); }
  function swatch(par, c) {
    var b = el('button', 'qk-sw', par); b.type = 'button'; b.style.background = c; b.setAttribute('aria-label', 'لون ' + c);
    b.addEventListener('click', function () { pick(c); });
    return b;
  }
  function custom() {
    var c = hsl(+hue.value, 85, +lig.value);
    lig.style.setProperty('--bg', 'linear-gradient(90deg,#000,' + hsl(+hue.value, 85, 50) + ',#fff)');
    cusSw.style.background = c;
    return c;
  }
  function pick(c) { pushRecent(prefs, c); opts.setColor(c); render(); }
  function render() {
    var s = cur();
    rec.textContent = ''; prefs.recent.forEach(function (c) { swatch(rec, c).classList.toggle('sel', c === s.color); });
    Array.prototype.forEach.call(pre.children, function (b) { b.classList.toggle('sel', b.dataset.c === s.color); });
    wr.value = s.width;
    line.style.height = Math.max(1, Math.min(40, s.width)) + 'px';
    line.style.background = s.color;
    line.style.opacity = s.tool === 'hl' ? 0.4 : 1;
    custom();
  }
  PRESETS.forEach(function (c) { swatch(pre, c).dataset.c = c; });
  wr.addEventListener('input', function () { opts.setWidth(+wr.value); render(); });
  wr.addEventListener('change', function () { var t = cur().tool; prefs.w[t] = +wr.value; savePrefs(prefs); });
  hue.addEventListener('input', custom); lig.addEventListener('input', custom);
  use.addEventListener('click', function () { pick(custom()); });
  var api = {
    open: function (right) { prefs = loadPrefs(); pop.classList.toggle('r', !!right); pop.classList.add('on'); render(); },
    close: function () { pop.classList.remove('on'); },
    isOpen: function () { return pop.classList.contains('on'); },
    toggle: function (right) { if (api.isOpen()) api.close(); else api.open(right); },
    prefs: function () { return prefs; },
    reload: function () { prefs = loadPrefs(); return prefs; },
    use: function (c) { pushRecent(prefs, c); },
    el: pop
  };
  return api;
}

window.QalamiKit = { css: CSS, panel: panel, loadPrefs: loadPrefs, savePrefs: savePrefs, pushRecent: pushRecent };
})();
