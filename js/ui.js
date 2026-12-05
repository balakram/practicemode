// Small UI helpers: DOM, charts, keyboard, sound, dialogs.
export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];

export function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null) n.append(c.nodeType ? c : document.createTextNode(c));
  return n;
}

export const fmtTime = (s) => {
  s = Math.max(0, Math.round(s));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
export const fmtDate = (ts) => new Date(ts).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const round = (n, d = 0) => (Number.isFinite(n) ? Number(n.toFixed(d)) : 0);
export const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// ---------------- toast & dialog ----------------
let toastT;
export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200);
}
export function confirmBox(msg, okText = 'OK') {
  const d = $('#dlg');
  $('#dlgMsg').textContent = msg; $('#dlgOk').textContent = okText;
  d.returnValue = '';
  d.showModal();
  return new Promise((res) => d.addEventListener('close', () => res(d.returnValue === 'ok'), { once: true }));
}

// ---------------- sound ----------------
let actx;
export function click(bad = false) {
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = bad ? 'square' : 'triangle';
    o.frequency.value = bad ? 140 : 520 + Math.random() * 120;
    g.gain.setValueAtTime(bad ? 0.05 : 0.04, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + 0.06);
    o.connect(g).connect(actx.destination);
    o.start(); o.stop(actx.currentTime + 0.07);
  } catch { /* audio not available */ }
}

// ---------------- line chart ----------------
/**
 * series: [{ points:[{x,y}], color, width, fill, dash, dots, axis:'left'|'right' }]
 * opts: { xFmt, yMin, yMaxRight, xLabelCount }
 */
export function lineChart(canvas, series, opts = {}) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 600, h = canvas.clientHeight || 220;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr); ctx.clearRect(0, 0, w, h);
  const fg = cssVar('--muted'), grid = cssVar('--line');
  const pad = { l: 38, r: opts.right ? 40 : 12, t: 12, b: 26 };
  const all = series.filter((s) => s.axis !== 'right').flatMap((s) => s.points);
  const allX = series.flatMap((s) => s.points.map((p) => p.x));
  if (!allX.length) {
    ctx.fillStyle = fg; ctx.font = '14px Space Grotesk, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(opts.empty || 'No data yet', w / 2, h / 2); return;
  }
  const xMin = Math.min(...allX), xMax = Math.max(...allX, xMin + 1);
  let yMax = Math.max(10, ...all.map((p) => p.y)); yMax = Math.ceil(yMax / 10) * 10 + (yMax % 10 > 7 ? 10 : 0);
  const yMin = opts.yMin ?? 0;
  const X = (x) => pad.l + ((x - xMin) / (xMax - xMin)) * (w - pad.l - pad.r);
  const Y = (y, max = yMax, min = yMin) => h - pad.b - ((y - min) / (max - min || 1)) * (h - pad.t - pad.b);

  ctx.font = '11px JetBrains Mono, monospace'; ctx.fillStyle = fg; ctx.strokeStyle = grid; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const v = yMin + ((yMax - yMin) * i) / 4, y = Y(v);
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.setLineDash([3, 4]); ctx.stroke(); ctx.setLineDash([]);
    ctx.textAlign = 'right'; ctx.fillText(Math.round(v), pad.l - 6, y + 4);
    if (opts.right) { ctx.textAlign = 'left'; ctx.fillText(Math.round(opts.right.min + ((opts.right.max - opts.right.min) * i) / 4) + (opts.right.suffix || ''), w - pad.r + 6, y + 4); }
  }
  const n = Math.max(1, Math.min(opts.xLabelCount || 6, Math.round(xMax - xMin)));
  ctx.textAlign = 'center';
  for (let i = 0; i <= n; i++) {
    const v = xMin + ((xMax - xMin) * i) / n;
    ctx.fillText(opts.xFmt ? opts.xFmt(v, i) : Math.round(v), X(v), h - 8);
  }
  for (const s of series) {
    if (!s.points.length) continue;
    const yf = s.axis === 'right' ? (y) => Y(y, opts.right.max, opts.right.min) : (y) => Y(y);
    const color = s.color.startsWith('--') ? cssVar(s.color) : s.color;
    if (s.dots) {
      ctx.fillStyle = color;
      for (const p of s.points) { ctx.beginPath(); ctx.arc(X(p.x), yf(p.y), s.r || 3.5, 0, Math.PI * 2); ctx.fill(); }
      continue;
    }
    ctx.beginPath();
    s.points.forEach((p, i) => (i ? ctx.lineTo(X(p.x), yf(p.y)) : ctx.moveTo(X(p.x), yf(p.y))));
    ctx.strokeStyle = color; ctx.lineWidth = s.width || 2; ctx.lineJoin = 'round';
    if (s.dash) ctx.setLineDash(s.dash);
    ctx.stroke(); ctx.setLineDash([]);
    if (s.fill) {
      ctx.lineTo(X(s.points.at(-1).x), Y(yMin)); ctx.lineTo(X(s.points[0].x), Y(yMin)); ctx.closePath();
      const g = ctx.createLinearGradient(0, pad.t, 0, h - pad.b);
      g.addColorStop(0, color + '55'); g.addColorStop(1, color + '00');
      ctx.fillStyle = g; ctx.fill();
    }
    if (s.points.length < 40 && s.markers) {
      ctx.fillStyle = color;
      for (const p of s.points) { ctx.beginPath(); ctx.arc(X(p.x), yf(p.y), 3, 0, Math.PI * 2); ctx.fill(); }
    }
  }
}

// ---------------- on-screen keyboard ----------------
const ROWS = [
  ['`1', '1!', '2@', '3#', '4$', '5%', '6^', '7&', '8*', '9(', '0)', '-_', '=+'],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[{', ']}'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';:', "'\""],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',<', '.>', '/?'],
];
ROWS[0][0] = '`~';
export function buildKeyboard(root) {
  root.innerHTML = '';
  for (const r of ROWS) {
    root.append(el('div', { class: 'kbd-row' }, r.map((k) => el('div', {
      class: 'key' + ('fj'.includes(k) && k.length === 1 ? ' home' : ''), 'data-k': k,
    }, k[0].toUpperCase()))));
  }
  root.append(el('div', { class: 'kbd-row' }, el('div', { class: 'key space', 'data-k': ' ' }, 'space')));
}
export function keyFor(root, ch) {
  if (ch == null) return null;
  const c = ch.toLowerCase();
  return $$('.key', root).find((k) => k.dataset.k.includes(c)) || null;
}
export function heatKeyboard(root, stats) {
  buildKeyboard(root);
  const bad = cssVar('--bad');
  for (const k of $$('.key', root)) {
    let hit = 0, miss = 0;
    for (const ch of k.dataset.k) {
      const s = stats[ch]; if (s) { hit += s.hit; miss += s.miss; }
    }
    if (!hit && !miss) continue;
    const rate = miss / Math.max(hit, 1);
    const a = Math.min(1, rate * 6);
    k.style.background = `color-mix(in srgb, ${bad} ${Math.round(a * 85)}%, var(--bg2))`;
    if (a > 0.45) k.style.color = '#fff';
    if (miss) k.append(el('small', {}, `${Math.round(rate * 100)}%`));
    k.title = `${k.dataset.k[0]} — ${Math.round(miss)} missed of ${hit}`;
  }
}
