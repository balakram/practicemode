// Lesson runner: letter-by-letter tutor with finger guide.
import { $, $$, el, round, click } from './ui.js';
import { fingerOf, padFingerOf, shiftFor, isShifted, FINGERS } from './course.js';

// ---------------- keyboard with finger colours ----------------
const ROWS = [
  ['`~', '1!', '2@', '3#', '4$', '5%', '6^', '7&', '8*', '9(', '0)', '-_', '=+', ['⌫', 'bk']],
  [['tab', 'tab'], 'qQ', 'wW', 'eE', 'rR', 'tT', 'yY', 'uU', 'iI', 'oO', 'pP', '[{', ']}', '\\|'],
  [['caps', 'caps'], 'aA', 'sS', 'dD', 'fF', 'gG', 'hH', 'jJ', 'kK', 'lL', ';:', '\'"', ['enter', 'ent']],
  [['shift', 'shL'], 'zZ', 'xX', 'cC', 'vV', 'bB', 'nN', 'mM', ',<', '.>', '/?', ['shift', 'shR']],
  [['space', 'sp']],
];
const PAD_ROWS = [['7', '8', '9', '-'], ['4', '5', '6', '+'], ['1', '2', '3', ''], ['0', '.', '']];

export function buildKeyboard(root, keypad = false) {
  root.innerHTML = '';
  root.classList.toggle('pad', keypad);
  if (keypad) {
    for (const r of PAD_ROWS) root.append(el('div', { class: 'kbd-row' }, r.map((k) => k
      ? el('div', { class: `key f-${padFingerOf(k)}` + (k === '0' ? ' zero' : '') + (k === '5' ? ' home' : ''), 'data-k': k }, k)
      : el('div', { class: 'key ghost' }))));
    return;
  }
  for (const r of ROWS) {
    root.append(el('div', { class: 'kbd-row' }, r.map((k) => {
      if (Array.isArray(k)) {
        const [label, id] = k;
        const f = id === 'shL' ? 'L5' : id === 'shR' ? 'R5' : id === 'sp' ? 'R1' : '';
        return el('div', { class: `key mod ${id}` + (f ? ` f-${f}` : ''), 'data-k': id === 'sp' ? ' ' : id }, label);
      }
      const lab = /[a-z]/.test(k[0]) ? k[0].toUpperCase() : el('span', { class: 'dual' }, el('i', {}, k[1] || ''), el('i', {}, k[0]));
      return el('div', { class: `key f-${fingerOf(k[0])}` + ('fj'.includes(k[0]) ? ' home' : ''), 'data-k': k }, lab);
    })));
  }
}

// ---------------- hands ----------------
// fingertip x positions and lengths for a simple stylised pair of hands
const HAND = {
  L5: [30, 52], L4: [62, 70], L3: [96, 78], L2: [130, 70], L1: [168, 40],
  R1: [252, 40], R2: [290, 70], R3: [324, 78], R4: [358, 70], R5: [390, 52],
};
export function buildHands(root) {
  const fingers = Object.entries(HAND).map(([f, [x, len]]) => {
    const thumb = f.endsWith('1');
    const y = thumb ? 98 : 120 - len;
    const rot = thumb ? (f[0] === 'L' ? 40 : -40) : 0;
    return `<rect class="fg f-${f}" data-f="${f}" x="${x - 12}" y="${y}" width="24" height="${len + 20}" rx="12" transform="rotate(${rot} ${x} ${y + len + 20})"/>`;
  }).join('');
  root.innerHTML = `<svg viewBox="0 0 420 200" role="img" aria-label="Finger guide">
    <rect class="palm" x="18" y="112" width="140" height="78" rx="34"/>
    <rect class="palm" x="262" y="112" width="140" height="78" rx="34"/>
    ${fingers}</svg>`;
}

// ---------------- runner ----------------
let R = null;

export function startRun(opts) {
  // opts: { text, keypad, stopOnError, sound, onDone(result), showHands, showKeyboard }
  stopRun();
  const box = $('#tText');
  R = { ...opts, pos: 0, errs: new Set(), errCount: 0, keys: 0, start: 0, timer: 0, done: false, keyDelta: {}, typed: [] };
  box.innerHTML = '';
  R.spans = [...opts.text].map((c) => el('span', { class: c === ' ' ? 'sp' : '' }, c === ' ' ? '␣' : c));
  // group into words so lines wrap at spaces
  let word = el('span', { class: 'tw' });
  for (const s of R.spans) {
    word.append(s);
    if (s.classList.contains('sp')) { box.append(word); word = el('span', { class: 'tw' }); }
  }
  if (word.childNodes.length) box.append(word);
  buildKeyboard($('#tKeyboard'), !!opts.keypad);
  $('#tKeyboard').hidden = !opts.showKeyboard;
  $('#tHands').hidden = !opts.showHands || !!opts.keypad;
  $('#tStats').replaceChildren(stat('tSpeed', '0', 'wpm'), stat('tAcc', '100%', 'accuracy'), stat('tErr', '0', 'errors'), stat('tTime', '0:00', 'time'));
  $('#tProg').style.width = '0';
  paint();
  $('#tInput').focus({ preventScroll: true });
}
const stat = (id, v, l) => el('div', {}, el('b', { id }, v), el('span', {}, l));

export function stopRun() { if (R) { clearInterval(R.timer); R.done = true; } }
export const running = () => !!(R && R.start && !R.done);

function paint() {
  for (let i = 0; i < R.spans.length; i++) {
    const s = R.spans[i];
    s.classList.toggle('done', i < R.pos);
    s.classList.toggle('bad', R.errs.has(i));
    s.classList.toggle('cur', i === R.pos);
  }
  const cur = R.spans[R.pos];
  if (cur) {
    const box = $('#tText');
    const top = cur.offsetTop - box.offsetTop;
    const lh = cur.offsetHeight || 40;
    box.scrollTop = Math.max(0, top - lh * 0.9);
  }
  guide();
  $('#tProg').style.width = `${(R.pos / R.text.length) * 100}%`;
}

function guide() {
  const ch = R.text[R.pos];
  const kb = $('#tKeyboard');
  $$('.key.next, .key.next-shift', kb).forEach((k) => k.classList.remove('next', 'next-shift'));
  $$('#tHands .fg').forEach((f) => f.classList.remove('on', 'on2'));
  if (ch == null) { $('#tFinger').textContent = ''; return; }
  const f = R.keypad ? padFingerOf(ch) : fingerOf(ch);
  const sh = R.keypad ? null : shiftFor(ch);
  const key = ch === ' ' ? $('.key.sp', kb) : $$('.key:not(.mod):not(.ghost)', kb).find((k) => k.dataset.k.includes(ch));
  key?.classList.add('next');
  if (sh) $(`.key.${sh === 'L5' ? 'shL' : 'shR'}`, kb)?.classList.add('next-shift');
  $(`#tHands [data-f="${f}"]`)?.classList.add('on');
  if (sh) $(`#tHands [data-f="${sh}"]`)?.classList.add('on2');
  const name = ch === ' ' ? 'space' : ch;
  $('#tFinger').innerHTML = '';
  $('#tFinger').append(el('kbd', {}, name), ' ', f ? FINGERS[f] : '', sh ? ` + Shift with ${FINGERS[sh]}` : '');
}

function tick() {
  const secs = (performance.now() - R.start) / 1000;
  const mins = Math.max(secs, 1) / 60;
  const correct = R.pos - R.errs.size;
  $('#tSpeed').textContent = round(Math.max(0, correct) / 5 / mins);
  $('#tAcc').textContent = `${round(R.keys ? ((R.keys - R.errCount) / R.keys) * 100 : 100)}%`;
  $('#tErr').textContent = R.errCount;
  $('#tTime').textContent = `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}`;
}

function logKey(expected, ok) {
  const k = (expected === '\n' ? 'enter' : expected).toLowerCase();
  const s = (R.keyDelta[k] ||= { hit: 0, miss: 0 });
  s.hit++; if (!ok) s.miss++;
}

export function key(ch) {
  if (!R || R.done) return;
  if (!R.start) { R.start = performance.now(); R.timer = setInterval(tick, 250); }
  const want = R.text[R.pos];
  R.keys++;
  const ok = ch === want;
  if (R.sound) click(!ok);
  logKey(want, ok);
  if (!ok) {
    R.errCount++;
    R.errs.add(R.pos);
    const s = R.spans[R.pos];
    s.classList.remove('shake'); void s.offsetWidth; s.classList.add('shake');
    if (R.stopOnError) { paint(); return; }
  }
  R.pos++;
  paint();
  if (R.pos >= R.text.length) finish();
}

export function back() {
  if (!R || R.done || R.stopOnError || R.pos === 0) return;
  R.pos--;
  paint();
}

function finish() {
  R.done = true;
  clearInterval(R.timer);
  tick();
  const secs = (performance.now() - R.start) / 1000;
  const mins = Math.max(secs, 1) / 60;
  const chars = R.text.length;
  const wrongChars = R.errs.size;
  const res = {
    secs, chars, keys: R.keys, errors: R.errCount,
    wpm: Math.max(0, chars - wrongChars) / 5 / mins,
    cpm: Math.max(0, chars - wrongChars) / mins,
    acc: R.keys ? ((R.keys - R.errCount) / R.keys) * 100 : 100,
    keyDelta: R.keyDelta,
    missed: [...R.errs].map((i) => R.text[i]),
  };
  setTimeout(() => R?.onDone(res), 250);
}

export function initTutor() {
  const inp = $('#tInput');
  inp.addEventListener('keydown', (e) => {
    if (!R || R.done) return;
    if (e.key === 'Backspace') { e.preventDefault(); back(); return; }
    if (e.key === 'Enter' && R.keypad) { e.preventDefault(); return; }
    if (e.key === 'Tab' || e.key === 'Escape') return;
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); key(e.key); }
  });
  inp.addEventListener('input', () => { for (const c of inp.value) key(c); inp.value = ''; });
  const area = $('#tArea');
  area.addEventListener('click', () => inp.focus({ preventScroll: true }));
  inp.addEventListener('focus', () => area.classList.remove('blurred'));
  inp.addEventListener('blur', () => area.classList.add('blurred'));
}
export const focusTutor = () => $('#tInput').focus({ preventScroll: true });
export { isShifted };
