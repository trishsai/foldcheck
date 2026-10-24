import { missingSheets, transform as prepare, inspect, audit, breakpoints, suggestFixes, fixCss, aiPrompt, scenarios, scenarioInfo, playwrightSpec } from './core.js';

const $ = id => document.getElementById(id);
// Every preview of a page uses the stylesheets that were opened with it.
const transform = (html, scenario, notes) => prepare(html, scenario, notes, state.sheets);
/** Stylesheets the page needs and doesn't have. While any are missing there is no verdict, because the layout isn't the real one. */
const missing = () => state.missing;
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const MIN = 280, MAX = 1600, PRESETS = [320, 390, 768, 1280];
const DEFAULT_BP = [320, 390, 480, 640, 768, 1024, 1280, 1440];
let BREAKPOINTS = DEFAULT_BP;

const sample = `<!doctype html><html lang="en"><head><style>
*{box-sizing:border-box}body{font-family:system-ui,sans-serif;margin:0;background:#fff;color:#19243a}nav{display:flex;justify-content:space-between;align-items:center;padding:20px 24px;border-bottom:1px solid #e2e6ef}b{font-size:20px}button{border:0;border-radius:8px;background:#2448e5;color:white;padding:12px 18px;font-weight:700}main{padding:30px 24px}h1{font-size:clamp(28px,7vw,52px);letter-spacing:-.06em;line-height:1.05;margin:14px 0}p{color:#526175;line-height:1.5}.card{margin-top:24px;padding:18px;background:#eff3ff;border-radius:14px}.row{display:flex;gap:12px;align-items:center}.dot{background:#bce86b;width:32px;height:32px;flex:none;border-radius:50%}img.art{display:block;width:100%;height:auto;margin-bottom:16px}small{color:#2448e5;font-weight:700}
</style></head><body><nav><b>Northstar</b><button>Get started</button></nav><main><img class="art" alt="Project illustration" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='160'%3E%3Crect width='600' height='160' fill='%23dbe4ff'/%3E%3Ccircle cx='80' cy='80' r='40' fill='%232448e5'/%3E%3C/svg%3E"><small>WORKSPACE</small><h1>A clearer view of your work.</h1><p>Bring projects, notes and ideas together in one place.</p><button>Explore workspace</button><div class="card"><div class="row"><i class="dot"></i><b>Project overview</b></div><p>Review your latest activity and upcoming milestones.</p></div></main></body></html>`;

const frame = $('frame'), screen = $('screen'), device = $('device'), sizer = $('sizer'), canvas = $('canvas'), stage = $('stage');
const overlay = $('overlay'), probe = $('probe'), probe2 = $('probe2'), dock = $('dock'), presets = $('presets');
const studio = $('studio'), prog = $('progress');
const STEP = 16, LAND = { 320: 568, 390: 844, 768: 1024, 1280: 800 };

const state = { sheets: {}, missing: [], html: sample, fileName: 'Northstar sample', scenario: 'default', findings: [], advice: [], bps: [], patched: false, before: 0, notes: [], sweep: {}, open: -1, hover: -1, showAll: false, map: [], rotFrom: null, rotTo: null };
const view = { w: 390, tw: 390, s: 1, ts: 1, vw: 0, h: 800, dragging: false };

/* ---------- helpers ---------- */
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const kindOf = w => w < 600 ? 'phone' : w < 1000 ? 'tablet' : 'desktop';
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
let toastT = 0;
function toast(msg, error = false) {
  const t = $('toast'); t.textContent = msg; t.className = 'toast glass' + (error ? ' error' : ''); t.hidden = false;
  t.setAttribute('role', error ? 'alert' : 'status');
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, error ? 5200 : 2200);
}
function placeThumb(group, activeBtn, animate = true) {
  const th = group.querySelector('.thumb');
  if (!activeBtn) { th.classList.add('hidden'); return; }
  th.classList.remove('hidden');
  if (!animate) th.style.transition = 'none';
  th.style.width = activeBtn.offsetWidth + 'px';
  th.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
  if (!animate) { th.getBoundingClientRect(); th.style.transition = ''; }
}
function roving(group, onPick) {
  group.addEventListener('keydown', e => {
    const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!(e.key in keys)) return;
    const btns = [...group.querySelectorAll('[role=radio]')];
    const cur = Math.max(0, btns.findIndex(b => b === document.activeElement));
    const next = btns[(cur + keys[e.key] + btns.length) % btns.length];
    e.preventDefault(); next.focus(); onPick(next);
  });
}

/* ---------- viewport: spring-driven width + fit scale ---------- */
let raf = 0, last = 0;
const vel = { w: 0, s: 0 };
function spring(x, v, target, dt, response) {
  const k = (2 * Math.PI / response) ** 2, c = 2 * Math.sqrt(k);
  for (let i = 0; i < 3; i++) { const a = k * (target - x) - c * v; v += a * dt / 3; x += v * dt / 3; }
  return [x, v];
}
function padX() { const cs = getComputedStyle(canvas); return parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight); }
function fitScale(w) {
  const avail = canvas.clientWidth - padX();
  const sidePad = w < 600 ? 20 : w < 1000 ? 28 : 16;
  return clamp(avail / (w + sidePad), .22, 1);
}
function setWidth(w, { instant = false } = {}) {
  view.tw = clamp(Math.round(w), MIN, MAX);
  view.ts = view.dragging ? view.ts : fitScale(view.tw);
  syncControls();
  if (instant || RM.matches) { view.w = view.tw; view.s = view.ts; layout(); settle(); } else kick();
}
function kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
function tick(now) {
  const dt = Math.min((now - last) / 1000, 1 / 30); last = now;
  if (!view.dragging) [view.w, vel.w] = spring(view.w, vel.w, view.tw, dt, .34);
  [view.s, vel.s] = spring(view.s, vel.s, view.ts, dt, .3);
  const done = (view.dragging || (Math.abs(view.w - view.tw) < .3 && Math.abs(vel.w) < 2)) && Math.abs(view.s - view.ts) < .002 && Math.abs(vel.s) < .02;
  if (done) { if (!view.dragging) view.w = view.tw; view.s = view.ts; vel.w = vel.s = 0; }
  layout(); overlay.classList.add('busy'); scheduleInspect(160);
  if (done && !view.dragging) { raf = 0; settle(); } else raf = requestAnimationFrame(tick);
  if (done && view.dragging) raf = requestAnimationFrame(tick);
}
function fitHeight() {
  const d = frame.contentDocument; if (!d || !d.documentElement) return view.h;
  frame.style.height = '0px';
  const h = clamp(d.documentElement.scrollHeight, 1, 3200);
  frame.style.height = h + 'px';
  return h;
}
function layout() {
  const w = Math.round(view.w), s = view.s;
  frame.style.width = w + 'px';
  const kind = kindOf(w); if (device.dataset.kind !== kind) device.dataset.kind = kind;
  view.h = fitHeight();
  device.style.transform = `scale(${s})`; device.style.setProperty('--s', s);
  overlay.style.setProperty('--inv', (1 / s).toFixed(3)); $('bleed').style.setProperty('--inv', (1 / s).toFixed(3));
  const dw = device.offsetWidth, dh = device.offsetHeight;
  sizer.style.width = dw * s + 'px'; sizer.style.height = dh * s + 'px';
  $('caption').innerHTML = `<b>${w} × ${Math.round(view.h)}</b> px · ${Math.round(s * 100)}% · ${scenarioInfo[state.scenario].blurb}`;
  drawRulers();
}
function syncControls() {
  const w = view.tw;
  const input = $('widthInput'); if (document.activeElement !== input) input.value = w;
  const match = [...presets.querySelectorAll('button')].find(b => +b.dataset.w === w);
  presets.querySelectorAll('button').forEach(b => { const on = b === match; b.setAttribute('aria-checked', on); b.tabIndex = on || (!match && b.dataset.w == 390) ? 0 : -1; });
  placeThumb(presets, match, !document.documentElement.classList.contains('no-anim'));
  const g = $('grip'); g.setAttribute('aria-valuenow', w); g.setAttribute('aria-valuetext', w + ' pixels');
  $('chromeLabel').textContent = state.fileName;
  if (state.rotFrom && w !== state.rotTo) { state.rotFrom = null; $('rotate').setAttribute('aria-pressed', 'false'); }
  placeMarker(); if (typeof markBps === 'function') markBps();
}

/* grip drag: right edge follows the pointer 1:1 (device is centred, so width changes by 2×) */
const grip = $('grip');
let drag = null;
grip.addEventListener('pointerdown', e => {
  grip.setPointerCapture(e.pointerId); grip.classList.add('dragging');
  view.dragging = true; view.ts = view.s;
  drag = { x: e.clientX, w: view.w, s: view.s };
  document.body.style.cursor = 'ew-resize'; kick();
});
grip.addEventListener('pointermove', e => {
  if (!drag) return;
  const w = clamp(drag.w + 2 * (e.clientX - drag.x) / drag.s, MIN, MAX);
  view.w = view.tw = w; vel.w = 0; syncControls();
});
const endDrag = () => {
  if (!drag) return; drag = null; view.dragging = false; grip.classList.remove('dragging'); document.body.style.cursor = '';
  view.tw = Math.round(view.w); view.ts = fitScale(view.tw); syncControls(); kick();
};
grip.addEventListener('pointerup', endDrag); grip.addEventListener('pointercancel', endDrag);
grip.addEventListener('keydown', e => {
  const step = e.shiftKey ? 40 : 8;
  const map = { ArrowRight: view.tw + step, ArrowUp: view.tw + step, ArrowLeft: view.tw - step, ArrowDown: view.tw - step, Home: MIN, End: MAX };
  if (e.key in map) { e.preventDefault(); setWidth(map[e.key]); }
});
presets.addEventListener('click', e => { const b = e.target.closest('button'); if (b) setWidth(+b.dataset.w); });
roving(presets, b => setWidth(+b.dataset.w));
$('widthInput').addEventListener('input', e => { const v = +e.target.value; if (v >= MIN && v <= MAX) setWidth(v, { instant: true }); });
$('widthInput').addEventListener('change', e => { e.target.value = view.tw; });
new ResizeObserver(() => { if (!view.dragging) { view.ts = fitScale(view.tw); kick(); } placeThumb(dock, dock.querySelector('[aria-checked=true]'), false); syncControls(); drawRulers(); }).observe(canvas);

/* ---------- rulers ---------- */
const cssVar = (name) => getComputedStyle(stage).getPropertyValue(name).trim();
function prep(c, w, h) {
  const dpr = devicePixelRatio || 1;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); return g;
}
function drawRulers() {
  const sr = screen.getBoundingClientRect(), st = stage.getBoundingClientRect();
  const s = view.s, ox = sr.left - st.left, oy = sr.top - st.top, W = Math.round(view.w), H = view.h;
  const ink = cssVar('--ink-2'), faint = cssVar('--ink-3'), blue = cssVar('--blue'), soft = cssVar('--blue-soft'), flag = cssVar('--flag');
  const font = '600 10px ui-monospace, "SF Mono", Menlo, monospace';
  const step = v => { let m = 10; while (m * s < 6) m *= 5; return m; };
  const minor = step(), major = (() => { let m = 100; while (m * s < 54) m *= 2; return m; })();
  const bg = cssVar('--glass');

  // top
  const tw = st.width, tg = prep($('rulerTop'), tw, 28);
  tg.fillStyle = bg; tg.fillRect(0, 0, tw, 28);
  tg.fillStyle = soft; tg.fillRect(ox, 0, W * s, 28);
  tg.font = font; tg.textBaseline = 'top'; tg.lineWidth = 1;
  for (let v = Math.floor((28 - ox) / s / minor) * minor; ox + v * s < tw; v += minor) {
    const x = Math.round(ox + v * s) + .5; if (x < 28) continue;
    const isMajor = v % major === 0, inside = v >= 0 && v <= W;
    tg.strokeStyle = inside ? ink : faint; tg.globalAlpha = inside ? 1 : .45;
    tg.beginPath(); tg.moveTo(x, 28); tg.lineTo(x, 28 - (isMajor ? 12 : v % (minor * 5) === 0 ? 8 : 4)); tg.stroke();
    if (isMajor && x > 40) { tg.fillStyle = inside ? ink : faint; tg.fillText(String(v), x + 4, 4); }
  }
  tg.globalAlpha = 1;
  for (const b of BREAKPOINTS) { const x = Math.round(ox + b * s) + .5; if (x < 34 || x > tw - 4) continue; tg.fillStyle = PRESETS.includes(b) ? blue : faint; tg.beginPath(); tg.moveTo(x - 3.5, 28); tg.lineTo(x + 3.5, 28); tg.lineTo(x, 22); tg.fill(); }
  const ex = Math.round(ox + W * s) + .5;
  if (ex > 30 && ex < tw) {
    tg.strokeStyle = blue; tg.lineWidth = 2; tg.beginPath(); tg.moveTo(ex, 0); tg.lineTo(ex, 28); tg.stroke();
    const label = W + ' px'; tg.font = '700 11px ui-monospace, "SF Mono", Menlo, monospace'; const lw = tg.measureText(label).width + 14;
    const lx = Math.min(ex - lw - 6, tw - lw - 6);
    tg.fillStyle = blue; tg.beginPath(); tg.roundRect(Math.max(34, lx), 4, lw, 19, 7); tg.fill();
    tg.fillStyle = cssVar('--on-blue'); tg.textBaseline = 'middle'; tg.fillText(label, Math.max(34, lx) + 7, 14);
  }
  tg.lineWidth = 1; tg.strokeStyle = cssVar('--hair'); tg.beginPath(); tg.moveTo(0, 27.5); tg.lineTo(tw, 27.5); tg.stroke();

  // left
  if (getComputedStyle($('rulerLeft')).display === 'none') return;
  const lh = st.height, lg = prep($('rulerLeft'), 28, lh);
  lg.fillStyle = bg; lg.fillRect(0, 0, 28, lh);
  lg.fillStyle = soft; lg.fillRect(0, oy, 28, H * s + 0);
  lg.font = font; lg.lineWidth = 1;
  for (let v = Math.floor((28 - oy) / s / minor) * minor; oy + v * s < lh; v += minor) {
    const y = Math.round(oy + v * s) + .5; if (y < 28) continue;
    const isMajor = v % major === 0, inside = v >= 0 && v <= H;
    lg.strokeStyle = inside ? ink : faint; lg.globalAlpha = inside ? 1 : .45;
    lg.beginPath(); lg.moveTo(28, y); lg.lineTo(28 - (isMajor ? 12 : v % (minor * 5) === 0 ? 8 : 4), y); lg.stroke();
    if (isMajor && y > 40) { lg.save(); lg.globalAlpha = 1; lg.fillStyle = inside ? ink : faint; lg.translate(4, y - 4); lg.rotate(-Math.PI / 2); lg.textBaseline = 'top'; lg.fillText(String(v), 0, 0); lg.restore(); }
  }
  lg.globalAlpha = 1; lg.strokeStyle = cssVar('--hair'); lg.beginPath(); lg.moveTo(27.5, 0); lg.lineTo(27.5, lh); lg.stroke();
  const ey = Math.round(oy + H * s) + .5;
  if (ey > 30 && ey < lh) { lg.strokeStyle = blue; lg.lineWidth = 2; lg.beginPath(); lg.moveTo(0, ey); lg.lineTo(28, ey); lg.stroke(); }
}
canvas.addEventListener('scroll', drawRulers, { passive: true });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', drawRulers);

/* ---------- render pipeline ---------- */
let notes = [];
function progStart() { clearTimeout(progStart.t); prog.className = 'progress'; prog.getBoundingClientRect(); prog.classList.add('run'); }
function progDone() { prog.classList.add('finish'); progStart.t = setTimeout(() => { prog.className = 'progress'; }, 600); }
let loadWaiters = [];
const nextLoad = () => new Promise(res => loadWaiters.push(res));
function render({ swap = true } = {}) {
  let doc;
  notes = [];
  studio.classList.add('loading'); progStart(); lastSig = ''; state.patched = false; $('tools').hidden = true;
  $('orb').dataset.state = 'idle'; $('verdict').textContent = 'Checking…'; $('verdictSub').textContent = 'Running layout checks'; $('showAll').hidden = true;
  try { doc = transform(state.html, state.scenario, notes); }
  catch (err) { toast('This page could not be prepared: ' + err.message, true); return; }
  if (swap && !RM.matches) screen.classList.add('swapping');
  state.loadedAt = performance.now();
  frame.srcdoc = doc;
}
frame.addEventListener('load', () => {
  if (!frame.contentDocument?.body) return;
  const wait = RM.matches ? 0 : Math.max(0, 110 - (performance.now() - state.loadedAt));
  setTimeout(() => screen.classList.remove('swapping'), wait);
  paintBps(); layout(); inspectNow(); scheduleSweep(true); scheduleScan();
  const hold = RM.matches ? 0 : Math.max(0, 320 - (performance.now() - state.loadedAt));
  setTimeout(() => { studio.classList.remove('loading'); progDone(); loadWaiters.splice(0).forEach(f => f()); }, hold);
});

let inspectT = 0;
function scheduleInspect(ms) { if (!inspectT) inspectT = setTimeout(() => { inspectT = 0; inspectNow({ quiet: true }); }, ms); }
function settle() { writeHash(); clearTimeout(inspectT); inspectT = 0; layout(); inspectNow(); overlay.classList.remove('busy'); paintOverlay(); scheduleSweep(); }

const allF = () => state.findings.concat(state.advice);
let lastSig = '';
function inspectNow({ quiet = false } = {}) {
  const d = frame.contentDocument; if (!d?.body) return;
  const keyOf = f => f.kind + '|' + f.element;
  const openKey = allF()[state.open] && keyOf(allF()[state.open]);
  state.findings = missing().length ? [] : inspect(d); state.advice = missing().length ? [] : audit(d);
  state.open = openKey ? allF().findIndex(f => keyOf(f) === openKey) : -1;
  const over = d.documentElement.scrollWidth - d.documentElement.clientWidth;
  const bleed = $('bleed'); bleed.classList.toggle('on', over > 1 && !missing().length); $('bleedTag').textContent = '+' + Math.max(0, Math.round(over)) + ' px';
  const sig = allF().map(f => f.kind + f.element + f.detail).join('~') + state.patched + state.scenario + Math.round(view.tw) + notes.join();
  if (sig !== lastSig) { lastSig = sig; renderPanel(); }
  if (!state.patched) { state.sweep[state.scenario] = state.findings.length; paintBadges(); }
  if (!quiet) paintOverlay();
}

/* ---------- findings panel ---------- */
const GLYPH = {
  'Page overflow': '<path d="M3 10h14M13.5 6.5L17 10l-3.5 3.5"/>',
  'Overflow source': '<rect x="3" y="5" width="9" height="10" rx="2"/><path d="M12 10h5M15 8l2 2-2 2"/>',
  'Clipped content': '<path d="M4 6h8M4 10h6M4 14h8"/><path d="M15 4v12" stroke-dasharray="2 2.5"/>',
  'Small tap target': '<circle cx="10" cy="10" r="3"/><circle cx="10" cy="10" r="7" stroke-dasharray="2 2.5"/>',
  'Tiny text': '<path d="M3 15l3.5-9L10 15M4.5 12h4M13 15l2.2-5.5L17.5 15"/>',
  'Missing alt': '<rect x="3" y="4" width="14" height="12" rx="2.5"/><path d="M3 13l4-4 3 3 2-2 5 5"/>'
};
function renderPanel() {
  const f = state.findings, n = f.length, w = Math.round(view.tw), info = scenarioInfo[state.scenario];
  const orb = $('orb'); orb.dataset.state = n ? 'flag' : 'ok';
  orb.style.animation = 'none'; orb.offsetWidth; orb.style.animation = '';
  const primary = f.filter(x => x.kind !== 'Overflow source').length + f.filter(x => x.kind === 'Overflow source').length;
  $('verdict').textContent = n ? `${n} ${n === 1 ? 'issue' : 'issues'} at ${w} px` : `Fits at ${w} px`;
  $('verdictSub').textContent = state.patched ? `Fixes applied · was ${state.before} ${state.before === 1 ? 'issue' : 'issues'}` : info.label + (n ? ' · select a finding to see it on the canvas' : '');
  $('tools').hidden = !allF().length && !state.patched; $('tryFix').textContent = state.patched ? 'Undo fixes' : 'Try fixes'; $('tryFix').setAttribute('aria-pressed', state.patched);
  $('notes').replaceChildren(...notes.map(t => el('li', '', t.charAt(0).toUpperCase() + t.slice(1))));
  $('empty').hidden = n > 0;
  $('showAll').hidden = n === 0;
  if (missing().length) {
    const one = missing().length === 1;
    orb.dataset.state = 'idle'; orb.style.animation = 'none';
    $('verdict').textContent = `Can’t judge this yet`;
    $('verdictSub').textContent = `Its stylesheet${one ? ' is' : 's are'} missing`;
    $('emptyTitle').textContent = one ? 'Add the stylesheet' : 'Add the stylesheets';
    $('emptyBody').textContent = `This page gets its layout from ${missing().join(', ')}. Choose Open files and add ${one ? 'it' : 'them'}, then the checks will run.`;
  } else if (!n) {
    const bad = scenarios.filter(s => state.sweep[s] > 0);
    $('emptyTitle').textContent = 'No overflow or clipping';
    $('emptyBody').textContent = bad.length ? `Still breaks in ${bad.map(s => scenarioInfo[s].label.toLowerCase()).join(', ')}. Try that scenario.` : 'Try narrower widths or drag the edge of the frame.';
  }
  const list = $('findings');
  const rows = []; allF().forEach((x, i) => {
    if (x.advice && !allF()[i - 1]?.advice) rows.push(el('li', 'advice-head', 'Also worth a look · not counted above'));
    const li = el('li', 'finding' + (x.advice ? ' advice' : '') + (x.kind === 'Overflow source' ? ' sub' : '') + (i === state.open ? ' open' : '')); li.style.setProperty('--i', Math.min(i, 8)); li.dataset.i = i;
    const b = el('button'); b.type = 'button'; b.setAttribute('aria-expanded', i === state.open); b.id = 'f' + i;
    b.innerHTML = `<span class="glyph"><svg viewBox="0 0 20 20" aria-hidden="true">${GLYPH[x.kind] || GLYPH['Clipped content']}</svg></span><span class="kind"></span><svg class="chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg><span class="sel"></span>`;
    b.querySelector('.kind').textContent = x.kind + ' · ' + x.detail;
    b.querySelector('.sel').textContent = x.element;
    const more = el('div', 'more'); more.id = 'm' + i; const inner = el('div');
    inner.append(el('p', '', x.explain));
    const fix = el('p', 'fix'); fix.innerHTML = '<b>Fix </b>'; fix.append(x.fix); inner.append(fix);
    const row = el('div', 'row'); const c1 = el('button', 'chip', 'Locate'); c1.type = 'button'; c1.dataset.act = 'locate'; const c2 = el('button', 'chip', 'Copy selector'); c2.type = 'button'; c2.dataset.act = 'copy';
    row.append(c1, c2); inner.append(row); more.append(inner);
    li.append(b, more); rows.push(li);
  });
  list.replaceChildren(...rows);
}
const listEl = $('findings');
listEl.addEventListener('click', e => {
  const li = e.target.closest('.finding'); if (!li) return; const i = +li.dataset.i;
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'copy') { copyText(allF()[i].element); return; }
  if (act === 'locate') { locate(i); return; }
  state.open = state.open === i ? -1 : i;
  listEl.querySelectorAll('.finding').forEach((n, k) => { const o = k === state.open; n.classList.toggle('open', o); n.querySelector('button').setAttribute('aria-expanded', o); });
  paintOverlay(); if (state.open === i) locate(i, true);
});
listEl.addEventListener('pointerover', e => { const li = e.target.closest('.finding'); const i = li ? +li.dataset.i : -1; if (i !== state.hover) { state.hover = i; paintOverlay(); } });
listEl.addEventListener('pointerleave', () => { state.hover = -1; paintOverlay(); });
listEl.addEventListener('focusin', e => { const li = e.target.closest('.finding'); state.hover = li ? +li.dataset.i : -1; paintOverlay(); });
listEl.addEventListener('focusout', () => { state.hover = -1; paintOverlay(); });
async function copyText(t, label) { try { await navigator.clipboard.writeText(t); toast(label ? 'Copied ' + label : 'Copied ' + t); } catch { toast(label ? 'Copy is blocked in this browser. Use the JSON report instead.' : 'Copy is blocked here. Selector: ' + t, !!label); } }

function targets(f) { return f.group?.length ? f.group : f.el && f.kind !== 'Page overflow' ? [f.el] : []; }
function drawFinding(f, { soft = false, tag = true } = {}) {
  const cw = frame.clientWidth;
  targets(f).forEach(t => {
    if (!t.getBoundingClientRect) return;
    const r = t.getBoundingClientRect();
    const put = (rect, cls) => { const b = el('div', 'hl ' + cls); Object.assign(b.style, { left: rect.left + 'px', top: rect.top + 'px', width: Math.max(rect.width, 2) + 'px', height: Math.max(rect.height, 2) + 'px' }); return b; };
    const off = r.left > cw - 24;
    const main = put(off ? { left: cw - 24, top: r.top, width: 24, height: r.height } : r, soft ? 'soft' : '');
    if (off) main.classList.add('edge');
    if (r.top < 26) main.classList.add('flip');
    if (tag && f.kind !== 'Page overflow') main.append(el('span', 'tag', f.element));
    overlay.append(main);
    if (f.kind === 'Clipped content' && t.scrollWidth > t.clientWidth) overlay.append(put({ left: r.right, top: r.top, width: t.scrollWidth - t.clientWidth, height: r.height }, 'ghost'));
    if (f.kind === 'Clipped content' && f.axis === 'y') overlay.append(put({ left: r.left, top: r.bottom, width: r.width, height: t.scrollHeight - t.clientHeight }, 'ghost'));
  });
}
function paintOverlay() {
  overlay.replaceChildren();
  if (view.dragging || raf) return;
  const seen = new Set();
  if (state.showAll) state.findings.forEach((f, i) => { if (f.kind !== 'Page overflow') { seen.add(i); drawFinding(f, { soft: true, tag: false }); } });
  [state.open, state.hover].forEach((i, pass) => {
    const f = allF()[i]; if (!f || (seen.has(i) && !pass && !state.showAll)) return;
    if (pass && i === state.open) return;
    drawFinding(f, { soft: !!pass });
  });
}
function locate(i, passive) {
  const f = allF()[i], t = targets(f)[0]; if (!t?.getBoundingClientRect) return;
  state.open = i; paintOverlay();
  const r = t.getBoundingClientRect(), s = view.s;
  const y = sizer.offsetTop + (parseFloat(getComputedStyle(device).paddingTop) + r.top) * s - canvas.clientHeight / 3;
  canvas.scrollTo({ top: Math.max(0, y), behavior: RM.matches ? 'auto' : 'smooth' });
  if (!passive) toast('Highlighted ' + f.element);
}

/* ---------- scenario dock ---------- */
function markScenario(s) { dock.querySelectorAll('button').forEach(b => { const on = b.dataset.s === s; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; }); }
function setScenario(s) {
  if (s === state.scenario) return;
  state.scenario = s; state.open = -1;
  markScenario(s); placeThumb(dock, dock.querySelector('[aria-checked=true]'));
  writeHash(); render();
}
function writeHash() { try { history.replaceState(null, '', `#w=${Math.round(view.tw)}&s=${state.scenario}`); } catch {} }
dock.addEventListener('click', e => { const b = e.target.closest('button'); if (b) setScenario(b.dataset.s); });
roving(dock, b => setScenario(b.dataset.s));
function paintBadges() {
  dock.querySelectorAll('button').forEach(b => {
    const n = missing().length ? null : state.sweep[b.dataset.s], badge = b.querySelector('.badge');
    if (n == null) { b.setAttribute('aria-label', scenarioInfo[b.dataset.s].label); badge.classList.remove('show'); return; }
    badge.textContent = n ? n : '✓'; badge.classList.toggle('ok', !n); badge.classList.add('show');
    b.setAttribute('aria-label', `${scenarioInfo[b.dataset.s].label}: ${n ? n + (n === 1 ? ' issue' : ' issues') : 'no issues'}`);
  });
}

/* ---------- sweep: run all six scenarios offscreen at the current width ---------- */
let sweepT = 0, sweepTok = 0;
function scheduleSweep(reset) {
  if (reset) { state.sweepHtml = null; }
  dock.classList.add('stale'); clearTimeout(sweepT); sweepT = setTimeout(runSweep, 320);
}
const loadProbe = src => new Promise(res => { probe.addEventListener('load', res, { once: true }); probe.srcdoc = src; });
async function runSweep() {
  const tok = ++sweepTok, w = Math.round(view.tw), html = state.html;
  if (missing().length) { state.sweep = {}; dock.classList.remove('stale'); paintBadges(); return; }
  probe.style.width = w + 'px';
  const next = {};
  for (const s of scenarios) {
    if (tok !== sweepTok) return;
    try { await loadProbe(transform(html, s)); next[s] = inspect(probe.contentDocument).length; } catch { next[s] = null; }
  }
  if (tok !== sweepTok) return;
  next[state.scenario] = state.patched ? state.before : state.findings.length;
  state.sweep = next; dock.classList.remove('stale'); paintBadges();
  if (!state.findings.length) renderPanel();
}

/* ---------- files ---------- */
const isCss = f => /\.css$/i.test(f.name) || f.type === 'text/css';
/** Opens a page with its stylesheets. Stylesheets on their own are added to the page that is already open. */
async function loadFiles(list) {
  const files = [...(list || [])], css = files.filter(isCss), page = files.find(f => !isCss(f));
  if (!files.length) return;
  const big = css.find(f => f.size > 2e6); if (big) { toast(`“${big.name}” is ${(big.size / 1e6).toFixed(1)} MB. Choose CSS files under 2 MB.`, true); return; }
  const read = Object.fromEntries(await Promise.all(css.map(async f => [f.name.toLowerCase(), await f.text()])));
  if (page) { await loadFile(page, read); return; }
  if (state.html === sample) { toast('Open the HTML page together with its CSS.', true); return; }
  state.sheets = { ...state.sheets, ...read }; state.missing = missingSheets(state.html, state.sheets);
  state.sweep = {}; state.open = -1; paintBadges(); const p = nextLoad(); render(); await p; toast('Added ' + css.map(f => f.name).join(', '));
}
async function loadFile(f, sheets = {}) {
  if (!/\.html?$/i.test(f.name) && !/html/.test(f.type)) { toast(`“${f.name}” isn’t an HTML file. Choose a .html or .htm file.`, true); return; }
  if (f.size > 2e6) { toast(`“${f.name}” is ${(f.size / 1e6).toFixed(1)} MB. Choose an HTML file under 2 MB.`, true); return; }
  const text = await f.text();
  if (!/<[a-z!][\s\S]*>/i.test(text)) { toast(`“${f.name}” has no HTML tags to render.`, true); return; }
  state.html = text; state.sheets = sheets; state.missing = missingSheets(text, sheets); state.fileName = f.name; $('fileName').textContent = f.name; $('chromeLabel').textContent = f.name;
  state.sweep = {}; state.open = -1; paintBadges(); const p = nextLoad(); render(); await p; toast('Loaded ' + f.name);
}
async function feedback(btn, work, min = 420) {
  btn.classList.remove('done'); btn.classList.add('loading'); btn.setAttribute('aria-busy', 'true');
  const t0 = performance.now();
  try { await work(); } finally {
    await new Promise(r => setTimeout(r, RM.matches ? 0 : Math.max(0, min - (performance.now() - t0))));
    btn.classList.remove('loading'); btn.removeAttribute('aria-busy'); btn.classList.add('done');
    setTimeout(() => btn.classList.remove('done'), 1000);
  }
}
$('open').onclick = () => $('file').click();
$('file').addEventListener('change', async e => { const files = [...e.target.files]; e.target.value = ''; if (files.length) await feedback($('open'), () => loadFiles(files)); });
$('reset').onclick = () => feedback($('reset'), () => {
  state.html = sample; state.sheets = {}; state.missing = []; state.fileName = 'Northstar sample'; $('fileName').textContent = state.fileName; state.sweep = {};
  state.scenario = 'default'; markScenario('default'); placeThumb(dock, dock.querySelector('[aria-checked=true]')); setWidth(390);
  const p = nextLoad(); render(); return p;
}, 380);
$('rotate').onclick = () => {
  const b = $('rotate');
  if (state.rotFrom) { const w = state.rotFrom; state.rotFrom = null; b.setAttribute('aria-pressed', 'false'); setWidth(w); return; }
  const w = Math.round(view.tw); state.rotFrom = w; state.rotTo = clamp(LAND[w] || Math.round(w * 1.78), MIN, MAX);
  b.setAttribute('aria-pressed', 'true'); setWidth(state.rotTo);
};
$('showAll').onclick = () => { state.showAll = !state.showAll; $('showAll').setAttribute('aria-pressed', state.showAll); paintOverlay(); };
let dragDepth = 0;
addEventListener('dragenter', e => { if (e.dataTransfer?.types?.includes('Files')) { dragDepth++; $('drop').hidden = false; } });
addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('drop').hidden = true; } });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); dragDepth = 0; $('drop').hidden = true; loadFiles(e.dataTransfer?.files); });

/* ---------- exports ---------- */
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type })); const a = document.createElement('a');
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('exportJson').onclick = () => feedback($('exportJson'), () => {
  const report = { tool: 'foldcheck', file: state.fileName, viewport: Math.round(view.tw), scenario: state.scenario, judged: !missing().length, missingStylesheets: missing(), notes, findings: state.findings, advice: state.advice, breakpoints: state.bps, scenarios: state.sweep, widthMap: state.map.map(m => ({ width: m.w, issues: m.n })) };
  download('foldcheck-report.json', JSON.stringify(report, null, 2), 'application/json'); toast('Report saved');
});
$('exportSpec').onclick = () => feedback($('exportSpec'), () => {
  download('foldcheck.spec.js', playwrightSpec(transform(state.html, state.scenario), Math.round(view.tw), state.scenario), 'text/javascript'); toast('Playwright test saved');
});

/* ---------- width map: scan every width for the current scenario ---------- */
const wmStrip = $('wmStrip'), wmEl = $('widthmap');
let scanTok = 0, scanT = 0;
function placeMarker() {
  const f = clamp((view.tw - MIN) / (MAX - MIN), 0, 1);
  $('wmMarker').style.transform = `translateX(${f * (wmStrip.clientWidth - 1)}px)`;
}
function scheduleScan() { clearTimeout(scanT); wmEl.classList.add('scanning'); $('wmSum').textContent = 'Scanning…'; scanT = setTimeout(runScan, 300); }
const loadProbe2 = src => new Promise(res => { probe2.addEventListener('load', res, { once: true }); probe2.srcdoc = src; });
async function runScan() {
  const tok = ++scanTok; let src;
  if (missing().length) { state.map = []; paintMap(); return; }
  try { src = transform(state.html, state.scenario); } catch { return; }
  await loadProbe2(src); if (tok !== scanTok) return;
  const d = probe2.contentDocument, out = [];
  for (let w = MIN; w <= MAX; w += STEP) {
    probe2.style.width = w + 'px'; out.push({ w, n: inspect(d).length });
    if (out.length % 8 === 0) { await new Promise(requestAnimationFrame); if (tok !== scanTok) return; }
  }
  if (tok !== scanTok) return;
  state.map = out; paintMap();
}
function paintMap() {
  if (!state.map.length) { wmStrip.replaceChildren($('wmMarker')); wmEl.classList.remove('scanning'); $('wmSum').textContent = 'Waiting for the stylesheet'; wmStrip.setAttribute('aria-label', 'Not scanned. The page’s stylesheet is missing.'); placeMarker(); return; }
  const cells = state.map.map((m, i) => { const c = el('i', 'wm-cell' + (m.n ? ' bad' : '')); c.style.setProperty('--i', i); return c; });
  wmStrip.replaceChildren(...cells, $('wmMarker'));
  wmEl.classList.remove('scanning');
  const ranges = []; let cur = null;
  state.map.forEach(m => { if (m.n) { if (!cur) ranges.push(cur = { a: m.w, b: m.w }); cur.b = m.w; } else cur = null; });
  const last = state.map[state.map.length - 1].w;
  let sum;
  if (!ranges.length) sum = `Clean from ${MIN} to ${MAX} px`;
  else if (ranges.length === 1 && ranges[0].a === MIN && ranges[0].b === last) sum = 'Issues at every width';
  else sum = 'Issues ' + ranges.slice(0, 2).map(g => g.a === MIN ? `below ${g.b + STEP} px` : g.b === last ? `above ${g.a - STEP} px` : `${g.a}–${g.b} px`).join(' and ');
  $('wmSum').textContent = sum; wmStrip.setAttribute('aria-label', sum + '. Use the viewport controls to change width.');
  placeMarker();
}
let scrub = false;
const scrubTo = e => { const r = wmStrip.getBoundingClientRect(); setWidth(MIN + clamp((e.clientX - r.left) / r.width, 0, 1) * (MAX - MIN)); };
wmStrip.addEventListener('pointerdown', e => { scrub = true; wmStrip.setPointerCapture(e.pointerId); scrubTo(e); });
wmStrip.addEventListener('pointermove', e => { if (scrub) scrubTo(e); });
['pointerup', 'pointercancel'].forEach(t => wmStrip.addEventListener(t, () => { scrub = false; }));
new ResizeObserver(placeMarker).observe(wmStrip);

/* ---------- breakpoints from the page's CSS ---------- */
function paintBps() {
  const d = frame.contentDocument; state.bps = d ? breakpoints(d) : [];
  BREAKPOINTS = state.bps.length ? [...new Set(state.bps.map(b => b.px))] : DEFAULT_BP;
  const chips = state.bps.map(b => { const c = el('button', 'bp-chip', (b.kind === 'min' ? '≥ ' : '≤ ') + b.px); c.type = 'button'; c.dataset.w = b.px; c.title = `${b.kind}-width: ${b.px}px`; c.setAttribute('aria-label', `Jump to ${b.px} pixels, ${b.kind}-width breakpoint`); return c; });
  $('bpChips').replaceChildren(...chips); $('bpRow').hidden = !chips.length; markBps();
}
function markBps() { $('bpChips').querySelectorAll('button').forEach(c => c.setAttribute('aria-pressed', +c.dataset.w === Math.round(view.tw))); }
$('bpChips').addEventListener('click', e => { const c = e.target.closest('button'); if (c) setWidth(+c.dataset.w); });

/* ---------- fixes, CSS and AI prompt ---------- */
const doc_ = () => frame.contentDocument;
function applyFixes() {
  const d = doc_(), fixes = suggestFixes(state.findings.concat(state.advice));
  state.before = state.findings.length; state.snap = state.findings.concat(state.advice); state.fixList = fixes;
  fixes.forEach((x, i) => x.el.setAttribute('data-fc', i));
  const st = d.createElement('style'); st.id = 'fc-patch';
  st.textContent = fixes.map((x, i) => `[data-fc="${i}"]{${x.css.split('; ').join(' !important; ')} !important}`).join('\n');
  d.head.append(st); state.patched = true; return fixes.length;
}
function undoFixes() {
  const d = doc_(); d.getElementById('fc-patch')?.remove(); d.querySelectorAll('[data-fc]').forEach(n => n.removeAttribute('data-fc')); state.patched = false;
}
$('tryFix').onclick = () => {
  if (!doc_()?.body) return;
  if (state.patched) { undoFixes(); settle(); toast('Fixes removed'); return; }
  const k = applyFixes(); if (!k) { state.patched = false; toast('Nothing here has an automatic fix', true); return; }
  settle(); const now = state.findings.length;
  toast(`Applied ${k} ${k === 1 ? 'fix' : 'fixes'} · ${state.before} → ${now} layout ${now === 1 ? 'issue' : 'issues'}`);
};
const currentCss = () => fixCss(state.patched ? state.fixList : suggestFixes(allF()));
$('copyCss').onclick = () => feedback($('copyCss'), () => copyText(currentCss() || '/* nothing to fix automatically */', 'CSS'), 260);
$('copyAi').onclick = () => feedback($('copyAi'), () => copyText(aiPrompt({
  file: state.fileName, width: Math.round(view.tw), scenario: scenarioInfo[state.scenario].label,
  findings: state.patched ? state.snap : allF(), css: currentCss(),
  note: state.patched ? `Applied in the preview, this took the page from ${state.before} to ${state.findings.length} layout ${state.findings.length === 1 ? 'issue' : 'issues'}:` : 'An untested starting point:', widths: $('wmSum').textContent.replace('…', '')
}), 'prompt for your AI'), 260);

/* ---------- keyboard ---------- */
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
  if (/^[1-6]$/.test(e.key)) { const s = scenarios[+e.key - 1]; setScenario(s); return; }
  if (e.key === '[' || e.key === ']') {
    const i = PRESETS.findIndex(p => p >= view.tw - 1), cur = PRESETS.indexOf(view.tw) >= 0 ? PRESETS.indexOf(view.tw) : (e.key === ']' ? i - 1 : i);
    setWidth(PRESETS[clamp(cur + (e.key === ']' ? 1 : -1), 0, PRESETS.length - 1)]);
  }
  if (e.key.toLowerCase() === 'o') { e.preventDefault(); $('file').click(); }
});

/* ---------- boot ---------- */
(() => {
  const p = new URLSearchParams(location.hash.slice(1)), w = +p.get('w'), sc = p.get('s');
  if (w >= MIN && w <= MAX) view.w = view.tw = w;
  if (scenarios.includes(sc)) state.scenario = sc;
})();
sizer.classList.add('intro'); setTimeout(() => sizer.classList.remove('intro'), 700);
document.documentElement.classList.add('no-anim');
markScenario(state.scenario);
view.ts = view.s = fitScale(view.tw);
syncControls(); placeThumb(dock, dock.querySelector('[aria-checked=true]'), false);
render({ swap: false });
requestAnimationFrame(() => document.documentElement.classList.remove('no-anim'));
