// «المساعد» — explains the lesson, solves a question, draws, quizzes.
// Two brains: Gemini (the student's own free Google key, sees the pages as pictures)
// and a small model that lives on the tablet (works offline, reads the book's text).
const Q = window.QalamiApp || {}, N = () => window.QNote;
const LS = { get: (k, d) => { try { const v = localStorage.getItem('qalami:ai:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set: (k, v) => { try { localStorage.setItem('qalami:ai:' + k, JSON.stringify(v)); } catch (e) {} } };
const MODEL_URL = 'https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf';
const GEMINI = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
const el = (tag, cls, par, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (par) par.appendChild(e); return e; };
const key = () => { try { return (Q.aiKey && Q.aiKey()) || LS.get('key', ''); } catch (e) { return ''; } };
const setKey = k => { try { if (Q.setAiKey) return Q.setAiKey(k); } catch (e) {} LS.set('key', k); };

// ---------- how it should teach ----------
const RULES = `أنت «المساعد» داخل تطبيق قلمي، معلّم سعودي صبور يشرح لطالب بالعربي الفصيح البسيط.
قواعد لازم تلتزم فيها في كل المواد (رياضيات، علوم، لغتي، اجتماعيات، دراسات إسلامية، إنجليزي...):
1. صفحات الكتاب المرفقة هي المرجع الأول. اقرأ الدرس منها قبل أي جواب، وخلّ شرحك وحلّك على نفس طريقة الدرس ومصطلحاته وأمثلته وقوانينه.
2. اذكر رقم الصفحة اللي أخذت منها، مثل (ص ١٢).
3. إذا الشي مو موجود في الدرس قل بوضوح: «هذا مو في الدرس، لكن...». لا تخترع معلومة ولا رقم.
4. تأكد من كل خطوة قبل ما تكتبها، وفي الرياضيات والعلوم راجع الحساب والوحدات مرة ثانية.
5. الحل خطوات مرقّمة قصيرة، والجواب النهائي بالخط العريض. لا تستخدم LaTeX؛ اكتب الكسور مثل ٣/٤ والأس مثل س².
6. اختصر وخلّك واضح، واستخدم عناوين ## ونقاط - عند الحاجة.
طريقة تفكيرك قبل الجواب (لا تكتبها، طبّقها):
- صور الصفحات هي الأصل. النص المستخرج تحتها ممكن يكون حروفه مقلوبة أو ناقصة، فاقرأ الصورة بعناية: العنوان، الأهداف، المفردات، الأمثلة المحلولة، الجداول والرسوم.
- حدّد وش اسم الدرس، وش فكرته الرئيسية، وش الطريقة اللي يستخدمها الكتاب في أمثلته (مثلاً خطة «إنشاء جدول» أو خطوات معيّنة)، وامشِ عليها نفسها.
- إذا سؤال الطالب ناقص أو مو واضح، افهمه من الصفحة اللي هو فاتحها.
- بعد ما تحل: تحقّق من الجواب بطريقة ثانية (عوّض، أو قارن بمثال الكتاب، أو راجع الوحدات). إذا لقيت غلط صحّحه قبل ما تكتب.
- قرّب الفكرة بمثال من حياة الطالب اليومية في السعودية إذا ساعد.
- اختم الشرح بسؤال قصير واحد تتأكد فيه إن الطالب فهم.`;
const RULES_LOCAL = `أنت معلّم سعودي. اكتب بالعربي فقط، باختصار ووضوح.
- اعتمد على نص صفحات الكتاب المرفق، وامشِ على طريقة الدرس، واذكر رقم الصفحة.
- إذا الشي مو في الكتاب قل ذلك، ولا تخترع.
- في الحساب: فكّر خطوة خطوة وتأكد من كل عملية قبل ما تكتب الجواب.
- الجواب النهائي بالخط العريض.`;
const DRAW = `\nإذا احتاج الشرح رسمة، ارسمها كود SVG داخل كتلة \`\`\`svg (عرض 600 تقريبًا، خلفية بيضاء، خطوط واضحة، نصوص عربية direction="rtl" بخط 18 أو أكبر، ألوان قليلة). لا تضع روابط خارجية.`;

// ---------- the lesson around the page you are on ----------
const HEAD = /(^|\n)\s*(الدرس|درس|الفصل|الوحدة|Lesson|Unit|Chapter)\s*[\d٠-٩:\-–]/i;
async function lesson(cur, max = 6) {
  const q = N(); if (!q.isPdf) return [cur];
  const txt = {}; const T = async i => txt[i] != null ? txt[i] : (txt[i] = await q.pageText(i));
  const isHead = async i => { const t = (await T(i)).slice(0, 260); return HEAD.test(t) || HEAD.test([...t].reverse().join('')) || /(^|\n)[^\n]{0,12}(درس|دسر|سرد|سرد)[^\n]{0,3}\s*[\d٠-٩]/.test(t); };
  let a = cur;
  for (let i = cur; i >= Math.max(0, cur - max + 1); i--) { if (await isHead(i)) { a = i; break; } if (i === Math.max(0, cur - max + 1)) a = Math.max(0, cur - 1); }
  let b = cur;
  for (let i = cur + 1; i < Math.min(q.pages, a + max); i++) { if (await isHead(i)) break; b = i; }
  const out = []; for (let i = a; i <= b; i++) out.push(i);
  return out;
}

// ---------- engines ----------
let wl = null, wlLoading = null, ctl = null;
const localReady = () => LS.get('localReady', false);
function engine() {
  const pref = LS.get('engine', 'auto');
  if (pref === 'gemini') return key() ? 'gemini' : 'none';
  if (pref === 'local') return localReady() ? 'local' : 'none';
  if (key() && navigator.onLine) return 'gemini';
  if (localReady()) return 'local';
  return key() ? 'gemini' : 'none';
}

async function gemini(contents, sys, onText, signal) {
  let last = '', busy = 0;
  const order = (LS.get('smart', false) ? ['gemini-pro-latest', 'gemini-2.5-pro'] : []).concat(GEMINI); const good = LS.get('gm', ''); if (good && order.includes(good) && (!LS.get('smart', false) || /pro/.test(good))) order.splice(order.indexOf(good), 1), order.unshift(good);
  for (let round = 0; round < 2; round++) for (const m of order) {
    if (signal.aborted) throw new DOMException('stop', 'AbortError');
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:streamGenerateContent?alt=sse`, {
      method: 'POST', signal, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key() },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents, generationConfig: { temperature: 0.2 } })
    });
    if (r.status === 404) { last = 'model'; continue; }
    if ((r.status === 429 || r.status === 403) && /pro/.test(m)) continue;   // Pro's free limit is small: fall back to Flash
    if (r.status >= 500 || (r.status === 429 && /high demand|overload|unavailable/i.test(await r.clone().text()))) { busy++; onText('⏳ Gemini مشغول، أجرب نموذج ثاني…'); await new Promise(z => setTimeout(z, 700 * (round + 1))); continue; }
    if (!r.ok) {
      let msg = ''; try { msg = (await r.json()).error.message; } catch (e) {}
      if (r.status === 400 && /key/i.test(msg)) throw new Error('المفتاح غلط. افتح الإعدادات وحطه من جديد.');
      if (r.status === 403) throw new Error('المفتاح مو مسموح له. تأكد إنه من Google AI Studio.');
      if (r.status === 429) throw new Error('خلص الحد المجاني لهذي الدقيقة. انتظر شوي وجرب.');
      throw new Error('Gemini: ' + (msg || r.status));
    }
    const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', all = '';
    for (;;) {
      const { value, done } = await rd.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let n; while ((n = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, n).trim(); buf = buf.slice(n + 1);
        if (!line.startsWith('data:')) continue;
        try { const j = JSON.parse(line.slice(5)); const p = j.candidates?.[0]?.content?.parts || []; for (const x of p) if (x.text && !x.thought) { all += x.text; onText(all); } } catch (e) {}
      }
    }
    LS.set('gm', m);
    return all;
  }
  if (busy) throw new Error('BUSY');
  throw new Error('ما لقيت نموذج Gemini شغال.');
}

async function loadLocal(onProg) {
  if (wl && wl.isModelLoaded()) return wl;
  if (wlLoading) return wlLoading;
  wlLoading = (async () => {
    const { Wllama } = await import('./wllama/index.js');
    const w = new Wllama({ default: new URL('wllama/wllama.wasm', location.href).href }, { suppressNativeLog: true });
    await w.loadModelFromUrl(MODEL_URL, { n_ctx: 6144, n_gpu_layers: 0, progressCallback: ({ loaded, total }) => onProg && onProg(loaded, total) });
    wl = w; LS.set('localReady', true); return w;
  })();
  try { return await wlLoading; } finally { wlLoading = null; }
}
async function local(messages, onText, signal) {
  const w = await loadLocal(p => onText('⏳ أجهّز العقل… ' + Math.round(100 * p) + '٪'));
  let all = '';
  const clean = s => s.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trimStart();
  await w.createChatCompletion({ messages, stream: true, max_tokens: 700, temperature: 0.15, top_k: 20, top_p: 0.8, abortSignal: signal,
    chat_template_kwargs: { enable_thinking: false },
    onData: c => { const t = c.choices?.[0]?.delta?.content; if (t) { all += t; onText(clean(all)); } } });
  return clean(all);
}

// ---------- the panel ----------
const css = `
.aiB{color:#7c3aed !important}
.aip{position:fixed;top:50px;right:0;bottom:0;width:390px;max-width:100vw;background:var(--surface);border-left:1px solid var(--line);z-index:8;display:none;flex-direction:column;font-family:var(--font);color:var(--ink);box-shadow:-6px 0 24px rgba(16,24,64,.12);direction:rtl}
.aip.on{display:flex}
.aip header{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--line)}
.aip header b{font-size:17px;flex:1;display:flex;gap:8px;align-items:center}
.aip .eng{font-size:12px;font-weight:600;padding:3px 9px;border-radius:20px;background:var(--chip);color:var(--soft)}
.aip .eng.g{background:#e8f0fe;color:#1a56db}.aip .eng.l{background:#e7f8ee;color:#0f7a3e}
.aip button.x{all:unset;cursor:pointer;width:34px;height:34px;border-radius:9px;display:grid;place-items:center;font-size:18px;color:var(--soft)}
.aip button.x:active{background:var(--chip)}
.aip .chips{display:flex;flex-wrap:wrap;gap:6px;padding:10px 12px;border-bottom:1px solid var(--line)}
.aip .chips button{all:unset;cursor:pointer;font-size:13.5px;font-weight:600;padding:7px 11px;border-radius:10px;background:var(--chip);color:var(--ink)}
.aip .chips button:active{filter:brightness(.92)}
.aip .chips button.pri{background:#7c3aed;color:#fff}
.aip .log{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:10px;user-select:text;-webkit-user-select:text}
.aip .m{max-width:94%;padding:9px 12px;border-radius:14px;font-size:15px;line-height:1.75;word-wrap:break-word}
.aip .m.u{align-self:flex-start;max-width:80%;background:#7c3aed;color:#fff;border-bottom-right-radius:4px}
.aip .memh{align-self:center;font-size:12px;color:var(--soft);padding:4px 10px;background:var(--chip);border-radius:99px;margin:4px 0}
.aip .spk{all:unset;cursor:pointer;display:inline-block;margin-top:8px;padding:6px 14px;border-radius:99px;background:var(--surface);font-size:14px;font-weight:600;color:var(--accent)}
.aip .m.a{align-self:flex-end;background:var(--chip);border-bottom-left-radius:4px;width:94%;box-sizing:border-box}
.aip .m.e{background:#fde8e8;color:#9b1c1c}
.aip .m img.shot{width:100%;border-radius:8px;display:block;margin-top:6px}
.aip .m h2,.aip .m h3{font-size:16px;margin:8px 0 4px}.aip .m p{margin:4px 0}.aip .m ul,.aip .m ol{margin:4px 0;padding-right:20px}
.aip .m table{border-collapse:collapse;margin:6px 0;font-size:14px}.aip .m td,.aip .m th{border:1px solid var(--line);padding:4px 7px}
.aip .m .fig{background:#fff;border-radius:10px;padding:6px;margin:6px 0;text-align:center}.aip .m .fig img{max-width:100%}
.aip .m code{background:rgba(0,0,0,.06);padding:0 4px;border-radius:4px}
.aip .src{font-size:12px;color:var(--soft);margin-top:6px}
.aip footer{display:flex;gap:6px;padding:10px;border-top:1px solid var(--line);align-items:flex-end}
.aip textarea{flex:1;resize:none;border:1px solid var(--line);border-radius:12px;padding:9px 11px;font:15px var(--font);background:var(--surface);color:var(--ink);max-height:120px;min-height:22px;outline:none}
.aip footer button{all:unset;cursor:pointer;height:40px;padding:0 14px;border-radius:12px;background:#7c3aed;color:#fff;font-weight:700;font-size:14px}
.aip footer button.stop{background:#dc2626}
.aip .set{padding:12px;display:none;flex-direction:column;gap:10px;border-bottom:1px solid var(--line);font-size:14px;overflow-y:auto;max-height:60%}
.aip .set.on{display:flex}
.aip .set h4{margin:4px 0 0;font-size:14.5px}
.aip .set input{border:1px solid var(--line);border-radius:10px;padding:9px;font:14px var(--font);direction:ltr;background:var(--surface);color:var(--ink)}
.aip .set .row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.aip .set button{all:unset;cursor:pointer;padding:8px 12px;border-radius:10px;background:var(--chip);font-weight:600;font-size:13.5px}
.aip .set button.on{background:#7c3aed;color:#fff}
.aip .set small{color:var(--soft);line-height:1.6}
.aip .bar2{height:8px;background:var(--chip);border-radius:6px;overflow:hidden}.aip .bar2 i{display:block;height:100%;width:0;background:#7c3aed;transition:width .3s}
.aip .crow{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}
.aip .cbtn{all:unset;cursor:pointer;padding:8px 14px;border-radius:10px;background:#7c3aed;color:#fff;font-weight:700;font-size:14px}
.aip .cbtn.s{background:var(--surface);color:var(--ink);box-shadow:inset 0 0 0 1px var(--line)}
.aip .m.deck{width:94%}
.aip .dhead{font-size:13px;color:var(--soft);margin-bottom:6px}
.aip .fcard{position:relative;height:200px;perspective:900px;cursor:pointer}
.aip .fcard .face{position:absolute;inset:0;border-radius:14px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:14px;box-sizing:border-box;backface-visibility:hidden;-webkit-backface-visibility:hidden;transition:transform .45s;font-size:17px;overflow:auto}
.aip .fcard .f{background:var(--surface);box-shadow:0 2px 10px rgba(16,24,64,.12),inset 0 0 0 2px #ddd6fe}
.aip .fcard .b{background:#7c3aed;color:#fff;transform:rotateY(180deg)}
.aip .fcard.flip .f{transform:rotateY(-180deg)}.aip .fcard.flip .b{transform:rotateY(0)}
.aip .fcard small{color:var(--soft);font-size:12px;margin-top:10px}
.aip .fcard.end{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:var(--surface);border-radius:14px;height:150px;font-size:16px}
.aip footer button.mic{background:var(--chip);color:var(--ink);width:44px;padding:0;display:grid;place-items:center}
.aip footer button.mic svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
.aip footer button.mic.on{background:#dc2626;color:#fff;animation:micp 1.2s infinite}
@keyframes micp{50%{box-shadow:0 0 0 6px rgba(220,38,38,.25)}}
@media (max-width:700px){.aip{width:100vw;top:50px}}
`;
const st = el('style', '', document.head); st.textContent = css;
const SPARK = 'M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8zM5 15l.6 1.4L7 17l-1.4.6L5 19l-.6-1.4L3 17l1.4-.6z';
const tabs = document.getElementById('tabs');
const btn = el('button', 'ib aiB'); btn.type = 'button'; btn.title = 'المساعد'; btn.setAttribute('aria-label', 'المساعد');
btn.innerHTML = `<svg viewBox="0 0 24 24"><path d="${SPARK}"/></svg>`;
tabs.insertBefore(btn, tabs.lastElementChild);

const P = el('div', 'aip', document.body);
const hd = el('header', '', P); const title = el('b', '', hd, 'المساعد'); const engTag = el('span', 'eng', title);
const gear = el('button', 'x', hd, '⚙'); gear.title = 'الإعدادات';
const clr = el('button', 'x', hd, '🗑'); clr.title = 'محادثة جديدة';
const xb = el('button', 'x', hd, '✕');
const S = el('div', 'set', P);
const chips = el('div', 'chips', P);
const log = el('div', 'log', P);
const ft = el('footer', '', P);
const ta = el('textarea', '', ft); ta.rows = 1; ta.placeholder = 'اسأل عن الدرس…';
const micB = el('button', 'mic', ft); micB.title = 'اسأل بصوتك'; micB.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>';
const send = el('button', '', ft, 'أرسل');

let open = false;
function toggle(v) {
  open = v == null ? !open : v; P.classList.toggle('on', open); btn.classList.toggle('on', open);
  const sc = document.getElementById('sc'), wide = innerWidth > 900;
  document.body.classList.toggle('ai-on', open);
  if (sc) { sc.style.right = open && wide ? '390px' : ''; try { N().onLayout(); } catch (e) {} }
  if (open) { paintEng(); if (engine() === 'none') showSet(true); } else stopSpeech();
}
btn.onclick = () => toggle(); xb.onclick = () => toggle(false);
gear.onclick = () => showSet(!S.classList.contains('on'));
clr.onclick = () => { stop(); hist = []; log.textContent = ''; memClear(); hello(); };

function paintEng() {
  const e = engine();
  engTag.className = 'eng ' + (e === 'gemini' ? 'g' : e === 'local' ? 'l' : '');
  engTag.textContent = e === 'gemini' ? 'Gemini' : e === 'local' ? 'بدون نت' : 'غير مفعّل';
}

// settings
function showSet(v) {
  S.classList.toggle('on', v); if (!v) return; S.textContent = '';
  el('h4', '', S, '١) Gemini — الأذكى، يشوف صفحات الكتاب وخطك (يحتاج نت)');
  el('small', '', S, 'مجاني من قوقل: افتح الرابط، سجّل بحساب قوقل، اضغط Create API key، انسخه وحطه هنا. المفتاح يبقى في جهازك بس.');
  const r1 = el('div', 'row', S);
  const go = el('button', '', r1, 'جيب مفتاح مجاني ↗');
  go.onclick = () => { const u = 'https://aistudio.google.com/apikey'; try { if (Q.openExternal) Q.openExternal(u); else window.open(u); } catch (e) { window.open(u); } };
  const inp = el('input', '', S); inp.placeholder = 'AIza…'; inp.value = key() ? key().slice(0, 6) + '••••••' : '';
  inp.onfocus = () => { if (inp.value.includes('•')) inp.value = ''; };
  const r2 = el('div', 'row', S);
  const sv = el('button', 'on', r2, 'احفظ المفتاح');
  sv.onclick = () => { const v = inp.value.trim(); if (v.includes('•')) return; setKey(v); paintEng(); showSet(true); N().say(v ? 'انحفظ المفتاح' : 'انحذف المفتاح'); };

  el('h4', '', S, '٢) بدون نت — عقل صغير داخل الجهاز');
  el('small', '', S, 'يشتغل بدون إنترنت ويقرأ كلام الكتاب (ما يشوف الصور ولا خط اليد). تحميل مرة وحدة ~١.١ جيجا، الأفضل على واي فاي.');
  const r3 = el('div', 'row', S);
  const pb = el('div', 'bar2', S); const pi = el('i', '', pb); pb.style.display = 'none';
  if (localReady()) {
    el('span', '', r3, '✓ جاهز');
    const del = el('button', '', r3, 'احذفه من الجهاز');
    del.onclick = async () => { try { const { Wllama } = await import('./wllama/index.js'); const w = wl || new Wllama({ default: new URL('wllama/wllama.wasm', location.href).href }); await w.cacheManager.clear(); } catch (e) {} wl = null; LS.set('localReady', false); paintEng(); showSet(true); };
  } else {
    const dl = el('button', 'on', r3, 'حمّل العقل (١.١ جيجا)');
    dl.onclick = async () => {
      if (dl.dataset.sure !== '1') { dl.dataset.sure = '1'; dl.textContent = 'متأكد؟ اضغط مرة ثانية'; return; }
      dl.style.display = 'none'; pb.style.display = 'block';
      const lbl = el('small', '', S, 'يحمّل…');
      try {
        await loadLocal((l, t) => { const p = t ? l / t : 0; pi.style.width = (p * 100).toFixed(1) + '%'; lbl.textContent = `يحمّل… ${(l / 1048576).toFixed(0)} / ${(t / 1048576).toFixed(0)} م.ب`; });
        paintEng(); showSet(true); N().say('العقل جاهز');
      } catch (e) { lbl.textContent = 'ما كمل التحميل: ' + (e.message || e) + ' — جرب مرة ثانية.'; dl.style.display = ''; dl.dataset.sure = ''; dl.textContent = 'حاول مرة ثانية'; }
    };
  }
  el('h4', '', S, 'Gemini: سريع ولا أذكى؟');
  const r5 = el('div', 'row', S);
  for (const [v, t] of [[false, 'سريع'], [true, 'أذكى (أبطأ شوي)']]) {
    const b = el('button', LS.get('smart', false) === v ? 'on' : '', r5, t);
    b.onclick = () => { LS.set('smart', v); LS.set('gm', ''); showSet(true); };
  }
  el('small', '', S, 'أذكى: يستخدم Gemini Pro، يفكّر أكثر في المسائل الصعبة. حده المجاني أقل، وإذا خلص يرجع للسريع تلقائي.');
  el('h4', '', S, 'أي واحد أستخدم؟');
  const r4 = el('div', 'row', S);
  for (const [v, t] of [['auto', 'تلقائي'], ['gemini', 'Gemini'], ['local', 'بدون نت']]) {
    const b = el('button', LS.get('engine', 'auto') === v ? 'on' : '', r4, t);
    b.onclick = () => { LS.set('engine', v); paintEng(); showSet(true); };
  }
  el('small', '', S, 'تلقائي: Gemini إذا فيه نت ومفتاح، وإلا العقل اللي في الجهاز.');
}

// ---------- messages ----------
function esc(s) { return s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]); }
function inline(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>'); }
function svgSafe(s) {
  if (!/^\s*<svg[\s>]/i.test(s)) return null;
  if (/<script|on\w+\s*=|href\s*=\s*["']?\s*(?!#)|<foreignObject/i.test(s)) s = s.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '').replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '').replace(/(xlink:)?href\s*=\s*("[^#"][^"]*"|'[^#'][^']*')/gi, '');
  if (!/xmlns=/.test(s)) s = s.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
}
function md(t) {
  const out = []; const parts = t.split(/```(\w*)\n?([\s\S]*?)(?:```|$)/);
  for (let k = 0; k < parts.length; k += 3) {
    out.push(mdText(parts[k]));
    if (k + 2 < parts.length) {
      const lang = parts[k + 1], body = parts[k + 2];
      const u = (lang === 'svg' || lang === 'xml' || lang === 'html') && svgSafe(body);
      if (u) out.push(`<div class="fig"><img src="${u}"></div>`);
      else if (lang === 'svg') out.push('<div class="fig">✏️ يرسم…</div>');
      else out.push('<pre><code>' + esc(body) + '</code></pre>');
    }
  }
  return out.join('');
}
function mdText(t) {
  const L = t.split('\n'); let h = '', list = null, tbl = null;
  const close = () => { if (list) { h += `</${list}>`; list = null; } if (tbl) { h += '</table>'; tbl = null; } };
  for (const raw of L) {
    const l = raw.trimEnd(); let m;
    if (/^\s*\|/.test(l)) { if (/^\s*\|[\s:\-|]+\|\s*$/.test(l)) continue; if (!tbl) { close(); h += '<table>'; tbl = 1; } h += '<tr>' + l.trim().replace(/^\||\|$/g, '').split('|').map(c => `<td>${inline(c.trim())}</td>`).join('') + '</tr>'; continue; }
    if ((m = l.match(/^#{1,4}\s+(.*)/))) { close(); h += `<h3>${inline(m[1])}</h3>`; continue; }
    if ((m = l.match(/^\s*[-*•]\s+(.*)/))) { if (list !== 'ul') { close(); h += '<ul>'; list = 'ul'; } h += `<li>${inline(m[1])}</li>`; continue; }
    if ((m = l.match(/^\s*[\d٠-٩]+[.)-]\s+(.*)/))) { if (list !== 'ol') { close(); h += '<ol>'; list = 'ol'; } h += `<li>${inline(m[1])}</li>`; continue; }
    close(); if (l.trim()) h += `<p>${inline(l)}</p>`;
  }
  close(); return h;
}
function bubble(cls, text, img) {
  const b = el('div', 'm ' + cls, log);
  if (cls === 'a' || cls === 'a e') b.innerHTML = md(text); else b.textContent = text;
  if (img) { const i = el('img', 'shot', b); i.src = 'data:image/jpeg;base64,' + img; }
  log.scrollTop = log.scrollHeight; return b;
}
function hello() {
  const e = engine();
  bubble('a', e === 'none'
    ? 'هلا! عشان أشتغل فعّل واحد من الاثنين في ⚙ الإعدادات:\n- **Gemini** مجاني بمفتاح قوقل\n- أو **العقل بدون نت** داخل الجهاز'
    : 'هلا! أنا أقرأ **درسك من الكتاب** أول وأشرح على طريقته.\nاختر من الأزرار فوق أو اسألني.');
}

// ---------- memory: the conversation about each book is kept, and comes back next time ----------
const memKey = () => { try { return 'chat:' + N().meta.id; } catch (e) { return ''; } };
const memLoad = () => memKey() ? LS.get(memKey(), []) : [];
function memAdd(u, a) { const k = memKey(); if (!k || !u || !a) return; const m = memLoad(); m.push({ u: String(u).slice(0, 600), a: String(a).slice(0, 6000), t: Date.now() }); LS.set(k, m.slice(-30)); }
function memClear() { const k = memKey(); if (k) localStorage.removeItem('qalami:ai:' + k); }
function memShow() {
  const m = memLoad(); if (!m.length) return false;
  el('div', 'memh', log, '🕘 محادثتك السابقة عن هذا الكتاب');
  for (const x of m.slice(-10)) { bubble('u', x.u); speakBtn(bubble('a', x.a), x.a); }
  el('div', 'memh', log, 'كمّل من حيث وقفت، أو اضغط 🗑 عشان تبدأ من جديد');
  return true;
}
// what we talked about before, so a new question can build on it
function memText() {
  const m = memLoad().slice(-4); if (!m.length) return '';
  return '\n\n(للتذكير، هذي آخر محادثتنا السابقة عن هذا الكتاب، استفد منها إذا السؤال يكمّل عليها:\n' + m.map(x => 'الطالب: ' + x.u + '\nأنت: ' + x.a.replace(/```[\s\S]*?```/g, '[رسمة]').slice(0, 700)).join('\n---\n') + ')';
}

// ---------- asking ----------
let hist = [];   // [{role:'user'|'model', text, imgs:[b64], ctx:string}]
let busy = false;
function stop() { if (ctl) ctl.abort(); }
function setBusy(v) { busy = v; send.textContent = v ? 'وقف' : 'أرسل'; send.classList.toggle('stop', v); }
// ---------- ask with your voice: tap the mic, talk, tap again ----------
let vrec = null;
micB.onclick = () => vrec ? voiceStop() : voiceStart();
async function voiceStart() {
  if (busy) return;
  if (!key()) { bubble('a e', 'السؤال بالصوت يحتاج **Gemini**. حط المفتاح من ⚙.'); showSet(true); return; }
  if (!navigator.onLine) { bubble('a e', 'السؤال بالصوت يحتاج نت.'); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } }); }
  catch (e) { bubble('a e', 'ما قدرت أفتح المايك. اسمح للتطبيق يستخدمه.'); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  let ac; try { ac = new AC({ sampleRate: 16000 }); } catch (e) { ac = new AC(); }
  const src = ac.createMediaStreamSource(stream), proc = ac.createScriptProcessor(4096, 1, 1), bufs = [];
  proc.onaudioprocess = e => { bufs.push(new Float32Array(e.inputBuffer.getChannelData(0))); };
  src.connect(proc); proc.connect(ac.destination);
  vrec = { stream, ac, src, proc, bufs, t0: Date.now() };
  micB.classList.add('on'); ta.value = ''; ta.placeholder = '🎤 أسمعك… اضغط المايك لما تخلص';
  vrec.tick = setInterval(() => { const t = Math.floor((Date.now() - vrec.t0) / 1000); ta.placeholder = '🎤 أسمعك… ' + ar(t) + ' ث — اضغط المايك لما تخلص'; if (t >= 60) voiceStop(); }, 500);
}
function wav(bufs, rate) {
  let n = 0; for (const b of bufs) n += b.length;
  const out = new DataView(new ArrayBuffer(44 + n * 2)), str = (o, t) => { for (let i = 0; i < t.length; i++) out.setUint8(o + i, t.charCodeAt(i)); };
  str(0, 'RIFF'); out.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); str(36, 'data'); out.setUint32(40, n * 2, true);
  let o = 44; for (const b of bufs) for (let i = 0; i < b.length; i++, o += 2) { const v = Math.max(-1, Math.min(1, b[i])); out.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); }
  let bin = ''; const u = new Uint8Array(out.buffer); for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(bin);
}
async function voiceStop() {
  const v = vrec; if (!v) return; vrec = null;
  clearInterval(v.tick); micB.classList.remove('on'); ta.placeholder = 'اسأل عن الدرس…';
  try { v.proc.disconnect(); v.src.disconnect(); } catch (e) {}
  v.stream.getTracks().forEach(t => t.stop());
  const rate = v.ac.sampleRate; try { v.ac.close(); } catch (e) {}
  if (Date.now() - v.t0 < 700 || !v.bufs.length) return;
  ta.placeholder = '⏳ أكتب اللي قلته…'; micB.disabled = true;
  let text = '';
  try {
    const sys = 'You transcribe a student\'s spoken question exactly as said. Output only the words, in the language spoken (usually Arabic, Saudi dialect). No answer, no quotes, no notes. If nothing clear was said, output nothing.';
    text = (await gemini([{ role: 'user', parts: [{ inline_data: { mime_type: 'audio/wav', data: wav(v.bufs, rate) } }, { text: 'اكتب اللي قاله الطالب بالضبط.' }] }], sys, () => {}, new AbortController().signal)).trim();
  } catch (e) { bubble('a e', e.message === 'BUSY' ? 'Gemini مزحوم الحين، جرب بعد شوي.' : (e.message || 'ما قدرت أسمعك')); }
  micB.disabled = false; ta.placeholder = 'اسأل عن الدرس…';
  if (!text) { if (!log.lastChild || !log.lastChild.classList.contains('e')) bubble('a', 'ما سمعتك زين 🎤 جرب مرة ثانية وقرّب الجهاز.'); return; }
  ask(text, { show: '🎤 ' + text });
}
send.onclick = () => { if (busy) return stop(); const t = ta.value.trim(); if (!t) return; ta.value = ''; ask(t, { show: t }); };
ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send.onclick(); } });
ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; });

const ar = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
// Collect the lesson: picture + text of each page (Gemini) or just text (offline)
async function gather(eng, extra) {
  const q = N(), cur = q.current(), pages = await lesson(cur, eng === 'local' ? 4 : 6);
  const imgs = [], texts = [];
  for (const i of pages) {
    const t = await q.pageText(i);
    if (t) texts.push(`--- صفحة ${ar(i + 1)} ---\n${t}`);
    if (eng === 'gemini') imgs.push({ page: i, b64: await q.pageImage(i, i === cur ? 1600 : 1100) });
  }
  let ctx = `اسم الملف: ${q.meta?.title || ''}\nالطالب الآن في صفحة ${ar(cur + 1)}. صفحات الدرس المرفقة: ${pages.map(i => ar(i + 1)).join('، ')}.\n`;
  let body = texts.join('\n\n');
  if (eng === 'local' && body.length > 7000) body = body.slice(0, 7000) + '…';
  if (body) ctx += '\nنص صفحات الكتاب:\n' + body;
  return { ctx, imgs, pages, noText: !body };
}

async function ask(prompt, o = {}) {
  if (busy) return;
  const eng = engine();
  if (o.show) bubble('u', o.show, o.shot);
  if (eng === 'none') { bubble('a', 'فعّل Gemini أو حمّل العقل من ⚙ أول.'); showSet(true); return; }
  if (eng === 'local' && o.vision) { bubble('a e', 'هذا يحتاج يشوف الصورة/خطك، والعقل اللي بدون نت ما يشوف الصور. فعّل **Gemini** من ⚙.'); return; }
  setBusy(true); ctl = new AbortController();
  const a = bubble('a', '…');
  try {
    let turn = { role: 'user', text: prompt, imgs: [] };
    if (!hist.length && !o.fresh && !o.onDone) turn.text += memText();
    if (!hist.length || o.fresh) {
      hist = [];
      a.innerHTML = md(o.custom ? '📖 أجمع اللي ظلّلته…' : '📖 أقرأ الدرس من الكتاب…');
      const g = o.custom ? await o.custom(eng) : await gather(eng);
      if (eng === 'local' && g.noText) throw new Error('صفحات هذا الكتاب صور بدون نص، والعقل اللي بدون نت ما يقرأ الصور. استخدم Gemini.');
      turn.ctx = g.ctx; turn.imgs = g.imgs.map(x => x.b64); turn.pages = g.pages;
    }
    if (o.shot) turn.imgs.push(o.shot);
    if (o.extraText) turn.text += '\n\nنص الجزء المحدد من الكتاب:\n' + o.extraText;
    hist.push(turn);
    const paint = t => { a.innerHTML = md(o.quiet && !/^⏳/.test(t) ? o.quiet : t); log.scrollTop = log.scrollHeight; };
    let reply;
    if (eng === 'gemini') {
      const contents = hist.map(h => ({ role: h.role, parts: [
        ...(h.imgs || []).map(b => ({ inline_data: { mime_type: 'image/jpeg', data: b } })),
        { text: (h.ctx ? h.ctx + '\n\n' : '') + h.text }] }));
      try { reply = await gemini(contents, RULES + DRAW, paint, ctl.signal); }
      catch (e) {
        if (e.message !== 'BUSY') throw e;
        if (!localReady() || o.vision) throw new Error('Gemini مزحوم الحين من جهة قوقل (مو منك). جرب بعد دقيقة.' + (localReady() ? '' : ' أو حمّل العقل اللي بدون نت من ⚙ عشان يشتغل بداله.'));
        paint('⏳ Gemini مزحوم، أكمل بالعقل اللي في الجهاز…');
        const g = hist[0].ctx ? hist : hist;
        const msgs = [{ role: 'system', content: RULES_LOCAL }].concat(g.map(h => ({ role: h.role === 'model' ? 'assistant' : 'user', content: (h.ctx ? h.ctx + '\n\n' : '') + h.text })));
        reply = await local(msgs, paint, ctl.signal);
      }
    } else {
      const msgs = [{ role: 'system', content: RULES_LOCAL }].concat(hist.map(h => ({ role: h.role === 'model' ? 'assistant' : 'user', content: (h.ctx ? h.ctx + '\n\n' : '') + h.text })));
      reply = await local(msgs, paint, ctl.signal);
    }
    if (!reply.trim()) reply = 'ما طلع جواب. جرب تسأل بطريقة ثانية.';
    if (o.onDone) { hist.push({ role: 'model', text: reply }); o.onDone(reply, a); return; }
    paint(reply);
    hist.push({ role: 'model', text: reply });
    memAdd(o.show || prompt, reply);
    speakBtn(a, reply);
    const pg = hist[0].pages; if (pg && pg.length) el('div', 'src', a, (eng === 'gemini' ? 'Gemini' : 'بدون نت') + ' · من صفحات الكتاب ' + pg.map(i => ar(i + 1)).join('، '));
  } catch (e) {
    if (e.name === 'AbortError' || ctl.signal.aborted) { a.innerHTML += '<p><i>— وقفت —</i></p>'; hist.pop(); }
    else { a.classList.add('e'); a.textContent = !navigator.onLine && eng === 'gemini' ? 'ما فيه نت. حمّل العقل اللي بدون نت من ⚙.' : (e.message || String(e)); hist.pop(); }
  } finally { setBusy(false); ctl = null; paintEng(); }
}

// ---------- the assistant reads its answer out loud (Android voice, or Gemini's voice if the tablet has no Arabic) ----------
function plainForSpeech(t) {
  return t.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/^\s*\|[\s:\-|]+\|\s*$/gm, '').replace(/\|/g, '، ')
    .replace(/[#*_`>]+/g, '').replace(/^\s*[-•]\s+/gm, '').replace(/\$+/g, '').replace(/\n{2,}/g, '\n').trim();
}
let spk = null;   // { btn, ctx, src }
function spkReset() { if (spk && spk.cb) try { spk.cb('done'); } catch (e) {} if (spk && spk.btn) spk.btn.textContent = '🔊 اسمع'; if (spk && spk.src) try { spk.src.stop(); } catch (e) {} spk = null; }
function stopSpeech() { try { Q.stopSpeak && Q.stopSpeak(); } catch (e) {} try { speechSynthesis.cancel(); } catch (e) {} spkReset(); }
window.qTts = st => {
  if (!spk) return;
  if (st === 'start') spk.btn.textContent = '⏹ وقّف';
  else if (st === 'done') { if (!spk.gem) spkReset(); }
  else if (st === 'nolang') geminiVoice(spk.text);
};
async function geminiVoice(text) {
  const s = spk; if (!s) return;
  if (!key() || !navigator.onLine) { spkReset(); bubble('a e', 'التابلت ما فيه صوت عربي. نزّل «محرك تحويل النص إلى كلام» من متجر التطبيقات، أو فعّل Gemini عشان يقرأ لك بصوته.'); return; }
  s.gem = true; s.btn.textContent = '⏳ يجهّز الصوت…';
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key() },
      body: JSON.stringify({ contents: [{ parts: [{ text: 'اقرأ بصوت معلّم هادي وواضح: ' + text.slice(0, 2500) }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } } } })
    });
    if (!r.ok) throw new Error(r.status);
    const j = await r.json(), part = j.candidates[0].content.parts.find(p => p.inlineData || p.inline_data), d = (part.inlineData || part.inline_data).data;
    if (spk !== s) return;
    const bin = atob(d), n = bin.length >> 1, ctx = new AudioContext({ sampleRate: 24000 }), buf = ctx.createBuffer(1, n, 24000), ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) { const v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8); ch[i] = (v > 32767 ? v - 65536 : v) / 32768; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination); src.onended = () => { if (spk === s) spkReset(); ctx.close(); };
    s.src = src; src.start(); s.btn.textContent = '⏹ وقّف';
  } catch (e) { if (spk === s) { spkReset(); bubble('a e', 'ما قدرت أقرأها بصوت الحين. جرب بعد شوي.'); } }
}
function speakBtn(a, reply) {
  const b = el('button', 'spk', a, '🔊 اسمع'); b.type = 'button';
  b.onclick = () => {
    const mine = spk && spk.btn === b; stopSpeech(); if (mine) return;
    const text = plainForSpeech(reply); if (!text) return;
    spk = { btn: b, text }; b.textContent = '⏳';
    if (Q.speak) Q.speak(text);
    else if (window.speechSynthesis) { const u = new SpeechSynthesisUtterance(text); u.lang = 'ar-SA'; u.onstart = () => qTts('start'); u.onend = () => qTts('done'); speechSynthesis.speak(u); }
    else geminiVoice(text);
  };
}

// ---------- read any text out loud (used by «اقرأ لي الصفحة») ----------
function readAloud(text, cb) {
  stopSpeech();
  const b = document.createElement('button');
  spk = { btn: b, text: plainForSpeech(text), cb };
  if (Q.speak) Q.speak(spk.text);
  else if (window.speechSynthesis) { const u = new SpeechSynthesisUtterance(spk.text); u.lang = 'ar-SA'; u.onstart = () => qTts('start'); u.onend = () => qTts('done'); speechSynthesis.speak(u); }
  else geminiVoice(spk.text);
}
async function pageToText(b64) {
  if (!key()) throw new Error('هذي الصفحة صورة، وقراءتها تحتاج Gemini. حط المفتاح من المساعد ✨ ← ⚙');
  if (!navigator.onLine) throw new Error('قراءة الصفحة تحتاج نت');
  const sys = 'You copy the text of a school book page exactly, in reading order. Output only the text (Arabic or English), no comments. Skip page numbers and headers/footers. Write math in words a reader can say aloud.';
  return await gemini([{ role: 'user', parts: [{ inline_data: { mime_type: 'image/jpeg', data: b64 } }, { text: 'اكتب نص هذي الصفحة.' }] }], sys, () => {}, new AbortController().signal);
}

// ---------- solve a maths problem written by hand ----------
async function solve(b64) {
  if (!key()) throw new Error('الحل يحتاج Gemini. حط المفتاح من المساعد ✨ ← ⚙');
  if (!navigator.onLine) throw new Error('الحل يحتاج نت');
  const sys = 'You are a patient maths teacher for a Saudi school student. The image is a problem the student wrote by hand. Solve it step by step in Arabic, the way Saudi school books do. Very short: one step per line, at most 8 lines, then the final answer on its own line starting with «الجواب:». Use plain text math with × ÷ = + − / √ ² ³ (no LaTeX, no markdown, no bold). If it is not a maths problem, say in one line what you read.';
  return (await gemini([{ role: 'user', parts: [{ inline_data: { mime_type: 'image/jpeg', data: b64 } }, { text: 'حل هذي المسألة خطوة بخطوة.' }] }], sys, () => {}, new AbortController().signal)).replace(/\*\*|\$|`/g, '');
}

// ---------- a practice test made into a notebook: solve it with the pen, or export it as PDF and print ----------
function wrapAr(v, s, maxW) {
  const m = document.createElement('canvas').getContext('2d'); m.font = s + 'px Plex, system-ui, sans-serif';
  const out = [];
  for (const para of String(v).split('\n')) { let line = ''; for (const w of para.split(/\s+/)) { const t = line ? line + ' ' + w : w; if (line && m.measureText(t).width > maxW) { out.push(line); line = w; } else line = t; } out.push(line); }
  return { v: out.join('\n'), n: out.length, w: Math.max(...out.map(l => m.measureText(l).width)) };
}
function examSheet() {
  ask('سوّ لي ورقة اختبار تجريبي من هذا الدرس فقط (من صفحات الكتاب المرفقة)، مثل اختبارات المدرسة: ١٠ أسئلة متنوعة (٤ اختيار من متعدد بأربع خيارات، ٣ صح أو خطأ، ٣ أسئلة قصيرة أو مسائل). رد بـ JSON فقط بهذا الشكل بدون أي كلام ثاني:\n{"title":"اختبار …","questions":[{"type":"mcq","q":"…","options":["…","…","…","…"],"a":"…"},{"type":"tf","q":"…","a":"صح"},{"type":"short","q":"…","a":"…"}]}',
    { show: 'سوّ لي ورقة اختبار للطباعة 📝', fresh: true, quiet: '📝 أجهّز ورقة الاختبار…', onDone: (reply, a) => {
      let j = null; try { j = JSON.parse(reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1)); } catch (e) {}
      if (!j || !Array.isArray(j.questions) || !j.questions.length) { a.classList.add('e'); a.innerHTML = md('ما طلعت الورقة صح. جرب مرة ثانية.'); return; }
      let meta0 = {}; try { meta0 = N().meta || {}; } catch (e) {}
      const title = (j.title || 'اختبار تجريبي').slice(0, 50);
      let id = ''; try { id = Q.createNotebook(title, 'lined'); } catch (e) {}
      if (!id) { a.classList.add('e'); a.innerHTML = md('ما قدرت أسوي الدفتر.'); return; }
      const PH = 1414, X = 895, MAXW = 830, ink = {}; let pg = 0, y = 40;
      const put = (v, s, c, gap) => {
        const t = wrapAr(v, s, MAXW), h = t.n * s * 1.3;
        if (y + h > PH - 50) { pg++; y = 50; }
        (ink[pg] = ink[pg] || []).push({ t: 'text', c, s, x: X, y, rtl: true, v: t.v, bw: Math.round(t.w), bh: Math.round(h) });
        y += h + (gap || 10);
      };
      put(title, 32, '#2f4fd8', 6);
      put('الاسم: ..............................     الدرجة: ......... / ' + ar(j.questions.length), 22, '#64748b', 30);
      const L = ['أ', 'ب', 'ج', 'د'];
      j.questions.forEach((q, i) => {
        put(ar(i + 1) + ') ' + q.q, 24, '#111111', 8);
        if (q.type === 'mcq' && q.options) q.options.slice(0, 4).forEach((o, k) => put('     ' + L[k] + ') ' + o, 22, '#334155', 4));
        else if (q.type === 'tf') put('     صح (   )        خطأ (   )', 22, '#334155', 4);
        else y += 110;
        y += 22;
      });
      pg++; y = 50;
      put('الإجابات (لا تشوفها قبل ما تحل 🙈)', 28, '#16a34a', 20);
      j.questions.forEach((q, i) => put(ar(i + 1) + ') ' + q.a, 22, '#111111', 8));
      try { Q.saveInk(id, JSON.stringify(ink)); Q.setPages(id, pg + 1); if (meta0.folder) Q.setProp(id, 'folder', meta0.folder); } catch (e) {}
      a.innerHTML = md('✓ سوّيت **' + title + '**: ' + ar(j.questions.length) + ' أسئلة في دفتر جديد، والإجابات في آخر صفحة.\nحلّها بالقلم، أو صدّرها PDF واطبعها.');
      const b = el('button', 'spk', a, '📝 افتح الورقة'); b.type = 'button'; b.onclick = () => { try { location.href = 'note.html?id=' + id; } catch (e) {} };
    } });
}

// ---------- a mind map of the lesson, drawn into a new notebook page you can write on ----------
function mindMap() {
  ask('ارسم لي خريطة ذهنية لهذا الدرس من صفحات الكتاب المرفقة: الفكرة الرئيسية في الوسط، ومن ٤ إلى ٦ فروع (التعريف، الأجزاء، الأنواع، القوانين، الأمثلة… حسب الدرس). كل فرع: عنوان من كلمة أو كلمتين، وتحته تفصيل قصير جداً (أقل من ٨ كلمات). رد بـ JSON فقط بدون أي كلام ثاني:\n{"center":"…","branches":[{"t":"…","d":"…"}]}',
    { show: 'سوّ لي خريطة ذهنية للدرس 🧠', fresh: true, quiet: '🧠 أرسم الخريطة…', onDone: (reply, a) => {
      let j = null; try { const t = reply.replace(/```(json)?/g, ''); j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch (e) {}
      if (!j || !j.center || !Array.isArray(j.branches) || !j.branches.length) { a.classList.add('e'); a.innerHTML = md('ما طلعت الخريطة صح. جرب مرة ثانية.'); return; }
      let meta0 = {}; try { meta0 = N().meta || {}; } catch (e) {}
      const title = ('خريطة: ' + j.center).slice(0, 50);
      let id = ''; try { id = Q.createNotebook(title, 'blank'); } catch (e) {}
      if (!id) { a.classList.add('e'); a.innerHTML = md('ما قدرت أسوي الدفتر.'); return; }
      try { Q.saveInk(id, JSON.stringify({ 0: mindInk(j) })); Q.setPages(id, 1); if (meta0.folder) Q.setProp(id, 'folder', meta0.folder); } catch (e) {}
      a.innerHTML = md('✓ رسمت الخريطة في دفتر جديد **' + title + '**. كل شي فيها تقدر تحرّكه بأداة التحديد، وتكتب عليها بالقلم.');
      const b = el('button', 'spk', a, '🧠 افتح الخريطة'); b.type = 'button'; b.onclick = () => { location.href = 'note.html?id=' + id; };
    } });
}
function mindInk(j) {
  const COL = ['#2563eb', '#16a34a', '#db2777', '#f59e0b', '#7c3aed', '#0d9488'], out = [], r1 = v => Math.round(v * 10) / 10;
  const box = (x0, y0, x1, y1, c, w) => out.push({ k: 'shape', c, w, p: [x0, y0, x1, y0, x1, y1, x0, y1, x0, y0].map(r1) });
  const text = (v, cx, y, s, c, maxW) => { const t = wrapAr(v, s, maxW), rtl = /[؀-ۿ]/.test(v); out.push({ t: 'text', c, s, x: r1(rtl ? cx + t.w / 2 : cx - t.w / 2), y: r1(y), rtl, v: t.v, bw: r1(t.w), bh: r1(t.n * s * 1.3) }); return t; };
  const CX = 500, CY = 700, br = j.branches.slice(0, 6), n = br.length;
  // the main idea
  const ct = wrapAr(j.center, 34, 300), cw = ct.w + 50, ch = ct.n * 34 * 1.3 + 36;
  const cbox = [CX - cw / 2, CY - ch / 2, CX + cw / 2, CY + ch / 2];
  br.forEach((b, i) => {
    const ang = -Math.PI / 2 + (i + 0.5) / n * Math.PI * 2, c = COL[i % COL.length];
    const nx = CX + Math.cos(ang) * 330, ny = CY + Math.sin(ang) * 470;
    const tt = wrapAr(b.t || '', 26, 260), dt = wrapAr(b.d || '', 19, 260);
    const w = Math.max(tt.w, dt.w) + 36, h = tt.n * 26 * 1.3 + (b.d ? dt.n * 19 * 1.3 + 8 : 0) + 28;
    const x0 = Math.max(20, Math.min(980 - w, nx - w / 2)), y0 = Math.max(30, Math.min(1380 - h, ny - h / 2)), mx = x0 + w / 2, my = y0 + h / 2;
    // a soft curve from the middle to the branch, stopping at both boxes
    const pts = [], clipC = (x, y) => x > cbox[0] - 4 && x < cbox[2] + 4 && y > cbox[1] - 4 && y < cbox[3] + 4, clipB = (x, y) => x > x0 - 4 && x < x0 + w + 4 && y > y0 - 4 && y < y0 + h + 4;
    const qx = (CX + mx) / 2 + (my - CY) * 0.15, qy = (CY + my) / 2 - (mx - CX) * 0.15;
    for (let k = 0; k <= 24; k++) { const t = k / 24, x = (1 - t) * (1 - t) * CX + 2 * (1 - t) * t * qx + t * t * mx, y = (1 - t) * (1 - t) * CY + 2 * (1 - t) * t * qy + t * t * my; if (!clipC(x, y) && !clipB(x, y)) pts.push(r1(x), r1(y)); }
    if (pts.length >= 4) out.push({ k: 'shape', c, w: 4, p: pts });
    box(x0, y0, x0 + w, y0 + h, c, 4);
    text(b.t || '', mx, y0 + 14, 26, '#111111', 260);
    if (b.d) text(b.d, mx, y0 + 14 + tt.n * 26 * 1.3 + 8, 19, '#475569', 260);
  });
  box(cbox[0], cbox[1], cbox[2], cbox[3], '#2f4fd8', 7);
  text(j.center, CX, cbox[1] + 18, 34, '#2f4fd8', 300);
  return out;
}

// ---------- the meaning of one word from the book ----------
async function word(w, sentence) {
  if (!key()) throw new Error('معنى الكلمة يحتاج Gemini. حط المفتاح من المساعد ✨ ← ⚙');
  if (!navigator.onLine) throw new Error('معنى الكلمة يحتاج نت');
  const sys = 'You help a Saudi school student understand one word from their school book. Reply with JSON only: {"w":"the word in its dictionary form","say":"how to pronounce it, written in Arabic letters with harakat (only for English words, else empty)","m":"the meaning in simple Arabic, 2-6 words","ex":"the given sentence (or a short part of it) translated or rephrased in simple Saudi-friendly Arabic, with the word\'s meaning in it"}. If the word is Arabic, explain it in simpler Arabic and leave say empty.';
  const t = await gemini([{ role: 'user', parts: [{ text: 'الكلمة: ' + w + '\nالجملة: ' + (sentence || '') }] }], sys, () => {}, new AbortController().signal);
  return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
}

// ---------- quick buttons ----------
const ACT = [
  ['اشرح الدرس', 'pri', () => ask('اشرح لي هذا الدرس كامل من صفحات الكتاب المرفقة: الفكرة الرئيسية، المفاهيم والقوانين، ومثال محلول على طريقة الكتاب. اذكر أرقام الصفحات.', { show: 'اشرح الدرس', fresh: true })],
  ['اشرح الصفحة', '', () => ask('اشرح لي الصفحة اللي أنا فيها الآن بالتفصيل، مستعينًا بباقي صفحات الدرس.', { show: 'اشرح الصفحة', fresh: true })],
  ['حل سؤال', '', () => pick('حل', 'حل السؤال اللي في الصورة خطوة بخطوة على طريقة الدرس نفسه وقوانينه، ووضّح ليش كل خطوة. إذا السؤال مو من هذا الدرس قل لي.')],
  ['صحّح حلي', '', () => pick('صحح', 'هذا حلي بخط يدي على السؤال. صححه: وش الصح ووش الغلط، ووين الغلط بالضبط، وصحّحه على طريقة الدرس. لا تعطيني الحل الكامل إذا كان حلي صح.', true)],
  ['ارسم توضيح', '', () => ask('ارسم رسمة توضيحية (SVG) تشرح أهم فكرة في هذا الدرس، مع شرح قصير تحتها. خل الرسمة مطابقة لما في الكتاب.', { show: 'ارسم توضيح للدرس', fresh: true, vision: false })],
  ['راجع تظليلي 🖍️', 'pri', () => reviewHl()],
  ['لخّص', '', () => ask('لخّص لي الدرس في نقاط قصيرة للمراجعة قبل الاختبار، مع أهم القوانين/التعريفات.', { show: 'لخّص الدرس', fresh: true })],
  ['بطاقات حفظ 🗂️', '', () => cardsMenu()],
  ['ورقة اختبار 📝', '', () => examSheet()],
  ['خريطة ذهنية 🧠', '', () => mindMap()],
  ['ترجم 🔤', '', () => pick('ترجم', 'ترجم النص اللي في الجزء المحدد للعربي ترجمة واضحة. بعدها اكتب أهم الكلمات الصعبة فيه: الكلمة بالإنجليزي، نطقها بالحروف العربية، ومعناها. إذا النص عربي، اشرح معناه بكلمات أسهل.', false, 'ترجم هذا')],
  ['اختبرني', '', () => ask('اختبرني في هذا الدرس من الكتاب: اسألني ٥ أسئلة متنوعة (اختيار من متعدد، صح وخطأ، مسألة قصيرة) سؤال واحد كل مرة فقط. انتظر جوابي، صححه مع تعليل قصير من الدرس، ثم السؤال اللي بعده. في النهاية أعطني درجتي من ٥ ونصيحة. ابدأ بالسؤال الأول الآن.', { show: 'اختبرني', fresh: true })]
];
for (const [t, c, f] of ACT) { const b = el('button', c, chips, t); b.onclick = f; }

// everything the student highlighted, gathered from the whole book
async function highlighted(eng) {
  const q = N(), hs = q.highlights(eng === 'gemini' ? 40 : 80), imgs = [], texts = [], pages = [];
  let n = 0;
  for (const h of hs) {
    const t = await q.pageText(h.page, h.crop);
    if (!pages.includes(h.page)) pages.push(h.page);
    n++; texts.push(`[${ar(n)}] صفحة ${ar(h.page + 1)}: ${t || '(صورة)'}`);
    if (eng === 'gemini' && imgs.length < 24) imgs.push({ b64: await q.pageImage(h.page, 700, h.crop) });
  }
  let body = texts.join('\n'); if (eng === 'local' && body.length > 7000) body = body.slice(0, 7000) + '…';
  const ctx = `اسم الملف: ${q.meta?.title || ''}\nهذي الأجزاء اللي ظلّلها الطالب بالهايلايتر (${ar(n)} جزء). ${eng === 'gemini' ? 'الصور المرفقة بنفس الترتيب.' : ''}\n${body}`;
  return { ctx, imgs, pages, noText: !texts.some(t => !t.endsWith('(صورة)')) };
}
async function reviewHl() {
  const hs = N().highlights();
  if (!hs.length) { bubble('u', 'راجع تظليلي'); bubble('a', 'ما لقيت شي مظلّل في هذا الملف. ظلّل الأشياء المهمة بالهايلايتر 🖍️ وبعدين اضغط هنا.'); return; }
  ask('هذي الأجزاء اللي ظلّلتها لأنها مهمة. سو لي **ملخص مراجعة** منها بس: رتّبه حسب الصفحات، ووضّح كل جزء بجملة بسيطة على طريقة الكتاب، واذكر رقم الصفحة. لا تضيف شي مو في اللي ظلّلته. وفي النهاية قل: «إذا تبي أختبرك فيها اكتب: اختبرني».', { show: 'راجع تظليلي (' + ar(hs.length) + ')', fresh: true, custom: highlighted });
}
// ---------- flashcards: question on the front, answer on the back ----------
const deckKey = () => 'deck:' + (new URLSearchParams(location.search).get('id') || '');
function cardsMenu() {
  const old = LS.get(deckKey(), null);
  if (!old || !old.cards || !old.cards.length) return makeCards();
  bubble('u', 'بطاقات حفظ');
  const b = bubble('a', 'عندك بطاقات من قبل (' + ar(old.cards.length) + ' بطاقة' + (old.title ? ' — ' + old.title : '') + ').');
  const row = el('div', 'crow', b);
  el('button', 'cbtn', row, 'افتح بطاقاتي').onclick = () => showDeck(old);
  el('button', 'cbtn s', row, 'سوّ بطاقات جديدة من الدرس').onclick = () => makeCards();
}
function makeCards() {
  ask('سوّ لي من ٨ إلى ١٢ بطاقة حفظ من هذا الدرس في الكتاب: التعريفات، القوانين، المفاهيم المهمة، وأسئلة قصيرة. كل بطاقة: سؤال قصير في الوجه، وجواب قصير واضح في الظهر على طريقة الكتاب. اكتب **فقط** JSON بهذا الشكل بدون أي كلام ثاني:\n{"title":"اسم الدرس","cards":[{"q":"...","a":"..."}]}',
    { show: 'سوّ لي بطاقات حفظ', fresh: true, quiet: '🗂️ أسوي بطاقاتك من الدرس…', onDone: (reply, a) => {
      let deck = null;
      try { const t = reply.replace(/```(json)?/g, ''); deck = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch (e) {}
      if (!deck || !Array.isArray(deck.cards) || !deck.cards.length) { a.classList.add('e'); a.textContent = 'ما ضبطت البطاقات هالمرة. جرب مرة ثانية.'; return; }
      deck.cards = deck.cards.filter(c => c && c.q && c.a).slice(0, 15);
      LS.set(deckKey(), deck); a.remove(); showDeck(deck);
    } });
}
function showDeck(deck) {
  const b = bubble('a', ''); b.classList.add('deck');
  let queue = deck.cards.map((c, i) => i), first = new Set(), seen = new Set(), done = 0;
  const head = el('div', 'dhead', b), card = el('div', 'fcard', b), row = el('div', 'crow', b);
  const no = el('button', 'cbtn s', row, 'ما عرفتها ↺'), yes = el('button', 'cbtn', row, 'عرفتها ✓');
  // remember each answer so «مراجعة البطاقات» in the home page brings the card back at the right time
  const mark = (k, knew) => {
    const D = [1, 3, 7, 14, 30, 60], c = deck.cards[k], d = new Date();
    if (knew) c.box = Math.min(5, c.box == null ? 2 : c.box + 1); else c.box = 0;
    d.setDate(d.getDate() + D[c.box]); c.due = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const key = deckKey(), cur = LS.get(key, null); if (cur && cur.cards && cur.cards.length === deck.cards.length) LS.set(key, deck);
    try { const L = JSON.parse(localStorage.getItem('qalami:cardlog')) || {}, t = new Date(), ts = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); L[ts] = L[ts] || { n: 0, k: 0 }; L[ts].n++; if (knew) L[ts].k++; localStorage.setItem('qalami:cardlog', JSON.stringify(L)); } catch (e) {}
  };
  const show = () => {
    if (!queue.length) {
      card.className = 'fcard end'; card.innerHTML = '';
      el('b', '', card, 'خلصت البطاقات 🎉');
      el('div', '', card, 'عرفت ' + ar(first.size) + ' من ' + ar(deck.cards.length) + ' من أول مرة.');
      row.textContent = ''; el('button', 'cbtn', row, 'عيدها').onclick = () => { b.remove(); showDeck(deck); };
      head.textContent = deck.title || ''; return;
    }
    const c = deck.cards[queue[0]];
    head.textContent = (deck.title ? deck.title + ' · ' : '') + ar(done + 1) + ' / ' + ar(deck.cards.length);
    card.className = 'fcard'; card.innerHTML = '';
    const fr = el('div', 'face f', card), bk = el('div', 'face b', card);
    fr.innerHTML = md(c.q); el('small', '', fr, 'اضغط عشان تشوف الجواب'); bk.innerHTML = md(c.a);
  };
  card.onclick = () => card.classList.toggle('flip');
  yes.onclick = () => { const k = queue.shift(); if (!seen.has(k)) { first.add(k); mark(k, true); } seen.add(k); done++; show(); };
  no.onclick = () => { const k = queue.shift(); if (!seen.has(k)) mark(k, false); seen.add(k); queue.push(k); show(); };
  show(); log.scrollTop = log.scrollHeight;
}
async function pick(kind, prompt, vision, label) {
  const narrow = innerWidth <= 900; if (narrow) P.classList.remove('on');
  const r = await N().pickArea(); if (narrow) P.classList.add('on');
  if (!r) return;
  const eng = engine();
  const shot = await N().pageImage(r.page, 1200, r.crop);
  const txt = await N().pageText(r.page, r.crop);
  if (eng === 'local' && !txt) { bubble('u', kind === 'حل' ? 'حل هذا السؤال' : 'صحح حلي', shot); bubble('a e', 'ما قدرت أقرأ نص السؤال (صورة). العقل اللي بدون نت ما يشوف الصور، فعّل **Gemini** من ⚙.'); return; }
  ask(prompt, { show: label || (kind === 'حل' ? 'حل هذا السؤال' : 'صحح حلي'), shot: eng === 'gemini' ? shot : null, extraText: txt, fresh: !hist.length, vision });
}

if (!memShow()) hello(); paintEng();
// read handwriting from a picture (used by «حوّل لكتابة» in the notes)
async function transcribe(b64) {
  if (!key()) throw new Error('تحويل الخط يحتاج Gemini. حط المفتاح من المساعد ✨ ← ⚙');
  if (!navigator.onLine) throw new Error('تحويل الخط يحتاج نت');
  const sys = 'You transcribe handwriting exactly. Output only the text written in the image, nothing else: no quotes, no explanations. Keep the original language (Arabic or English), line breaks, numbers and math symbols (use × ÷ = + − / and ² ³). If a word is unclear, write your best guess.';
  return await gemini([{ role: 'user', parts: [{ inline_data: { mime_type: 'image/jpeg', data: b64 } }, { text: 'اكتب النص المكتوب بخط اليد في الصورة بالضبط.' }] }], sys, () => {}, new AbortController().signal);
}
window.QAI = { toggle, ask, engine, lesson, transcribe, solve, pageToText, read: readAloud, stopRead: stopSpeech, word };
