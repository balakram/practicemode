// Touch-typing curriculum and exercise generators (US QWERTY).

export const FINGERS = {
  L5: 'left little finger', L4: 'left ring finger', L3: 'left middle finger', L2: 'left index finger', L1: 'left thumb',
  R1: 'right thumb', R2: 'right index finger', R3: 'right middle finger', R4: 'right ring finger', R5: 'right little finger',
};

// main keyboard: key -> finger
const ZONES = {
  L5: '`~1!qQaAzZ', L4: '2@wWsSxX', L3: '3#eEdDcC', L2: '4$5%rRtTfFgGvVbB',
  R2: '6^7&yYuUhHjJnNmM', R3: '8*iIkK,<', R4: '9(oOlL.>', R5: '0)-_=+pP[{]};:\'"/?', R1: ' ',
};
export const fingerOf = (ch) => { for (const [f, s] of Object.entries(ZONES)) if (s.includes(ch)) return f; return null; };

// numeric keypad: key -> finger (right hand)
const PAD = { R2: '147', R3: '258/', R4: '369*.', R5: '-+\n', R1: '0' };
export const padFingerOf = (ch) => { for (const [f, s] of Object.entries(PAD)) if (s.includes(ch)) return f; return null; };

export const isShifted = (ch) => /[A-Z~!@#$%^&*()_+{}:"<>?]/.test(ch);
// shift is pressed with the little finger of the opposite hand
export const shiftFor = (ch) => (isShifted(ch) ? (fingerOf(ch)?.startsWith('L') ? 'R5' : 'L5') : null);

/**
 * Lessons. `keys` = keys introduced in the lesson, learned = all keys up to and including it.
 * kind: 'letters' | 'shift' | 'numbers' | 'keypad'
 */
export const LESSONS = [
  { id: 1, title: 'Home position: F and J', keys: 'fj', note: 'Feel the small bumps on F and J — your index fingers live there.' },
  { id: 2, title: 'D and K', keys: 'dk', note: 'Middle fingers rest on D and K.' },
  { id: 3, title: 'S and L', keys: 'sl', note: 'Ring fingers rest on S and L.' },
  { id: 4, title: 'A and ;', keys: 'a;', note: 'Little fingers on A and semicolon. The whole home row is now covered.' },
  { id: 5, title: 'G and H', keys: 'gh', note: 'Index fingers stretch one key inward, then come straight back.' },
  { id: 6, title: 'E and I', keys: 'ei', note: 'Middle fingers reach up and slightly left.' },
  { id: 7, title: 'R and U', keys: 'ru', note: 'Index fingers reach up from F and J.' },
  { id: 8, title: 'T and Y', keys: 'ty', note: 'Index fingers reach up and inward — the longest reach so far.' },
  { id: 9, title: 'W and O', keys: 'wo', note: 'Ring fingers reach up. Keep your index fingers anchored.' },
  { id: 10, title: 'Q and P', keys: 'qp', note: 'Little fingers reach up. Move the finger, not the whole hand.' },
  { id: 11, title: 'V and M', keys: 'vm', note: 'Index fingers reach down from F and J.' },
  { id: 12, title: 'B and N', keys: 'bn', note: 'Index fingers reach down and inward.' },
  { id: 13, title: 'C and comma', keys: 'c,', note: 'Middle fingers reach down.' },
  { id: 14, title: 'X, Z, period and slash', keys: 'xz./', note: 'Ring and little fingers reach down. That completes every letter!' },
  { id: 15, title: 'Capitals and punctuation', keys: "'?-", kind: 'shift', note: 'Hold Shift with the little finger of the opposite hand to the letter.' },
  { id: 16, title: 'Number row: 1 to 5', keys: '12345', kind: 'numbers', note: 'Reach up two rows from the home row, keeping the other fingers in place.' },
  { id: 17, title: 'Number row: 6 to 0', keys: '67890', kind: 'numbers', note: 'Right hand reaches up two rows.' },
  { id: 18, title: 'Numeric keypad', keys: '4560789123.', kind: 'keypad', note: 'Right index on 4, middle on 5 (the bump), ring on 6, thumb on 0.' },
];
let acc = '';
for (const l of LESSONS) {
  l.kind ||= 'letters';
  if (l.kind === 'letters') acc += l.keys;
  l.learned = l.kind === 'letters' ? acc : l.kind === 'keypad' ? l.keys : acc;
}

export const EXERCISES = [
  { id: 'keys', name: 'New keys', desc: 'Just the new keys, slowly' },
  { id: 'mix', name: 'Key mix', desc: 'New keys mixed with ones you know' },
  { id: 'words', name: 'Words', desc: 'Real words using your keys' },
  { id: 'text', name: 'Text', desc: 'Longer run of words' },
  { id: 'test', name: 'Lesson test', desc: 'Earn up to 3 stars' },
];

// target speeds (net wpm) for stars in the lesson test — rise gently through the course
export function targets(lesson) {
  const base = lesson.kind === 'keypad' ? 18 : Math.min(10 + lesson.id * 1.5, 35);
  return { one: Math.round(base * 0.6), two: Math.round(base * 0.85), three: Math.round(base), acc: 96 };
}

// ---------------- generators ----------------
function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = (r, a) => a[Math.floor(r() * a.length)];

function groups(r, letters, n, minL = 2, maxL = 5, bias = '') {
  const out = [];
  for (let i = 0; i < n; i++) {
    const len = minL + Math.floor(r() * (maxL - minL + 1));
    let g = '';
    for (let k = 0; k < len; k++) g += bias && r() < 0.55 ? pick(r, bias) : pick(r, letters);
    out.push(g);
  }
  return out;
}

const fitLen = (words, chars) => {
  const out = []; let n = 0;
  for (const w of words) { if (n + w.length > chars) break; out.push(w); n += w.length + 1; }
  return out.join(' ');
};

export function makeExercise(lesson, exId, words, seed = Date.now()) {
  const r = rng(seed);
  const learned = lesson.learned, fresh = lesson.keys;
  const charBudget = { keys: 110, mix: 150, words: 170, text: 260, test: 320 }[exId];

  if (lesson.kind === 'keypad') {
    const pool = { keys: '456', mix: '4560', words: '0123456789', text: '0123456789', test: '0123456789' }[exId];
    const out = [];
    if (exId === 'keys') for (const k of '456') out.push(k.repeat(3), k.repeat(2));
    if (exId === 'mix') out.push('000', '404', '505', '606');
    while (out.join(' ').length < charBudget) {
      const g = groups(r, pool, 1, 2, exId === 'keys' || exId === 'mix' ? 3 : 4)[0];
      out.push((exId === 'text' || exId === 'test') && r() < 0.3 ? `${g}.${groups(r, pool, 1, 1, 2)[0]}` : g);
    }
    return fitLen(out, charBudget);
  }

  if (lesson.kind === 'numbers') {
    const digits = lesson.id === 16 ? '12345' : '1234567890';
    const nums = () => groups(r, exId === 'keys' ? fresh : digits, 1, 1, 4)[0];
    const out = [];
    if (exId === 'keys') for (const k of fresh) out.push(k.repeat(3));
    while (out.join(' ').length < charBudget) {
      if (exId === 'keys' || exId === 'mix') out.push(nums());
      else out.push(r() < 0.35 ? nums() : pick(r, words));
    }
    return fitLen(out, charBudget);
  }

  const ok = (w) => [...w].every((c) => learned.includes(c));
  const usable = words.filter(ok);
  const withNew = usable.filter((w) => [...fresh].some((c) => w.includes(c)));

  if (exId === 'keys') {
    // eg "fff jjj fj jf ffj jjf"
    const out = [];
    for (const k of fresh) out.push(k.repeat(3));
    out.push(fresh, [...fresh].reverse().join(''));
    out.push(...groups(r, fresh, 30, 2, 4));
    return fitLen(out, charBudget);
  }
  if (exId === 'mix' || (usable.length < 6 && exId !== 'text' && exId !== 'test')) {
    return fitLen(groups(r, learned.replace(/[,./]/g, ''), 40, 2, 5, fresh), charBudget);
  }

  let pool = exId === 'words' && withNew.length >= 5 ? withNew : usable;
  if (pool.length < 6) pool = pool.concat(groups(r, learned.replace(/[;,./]/g, ''), 20, 3, 5));
  const out = [];
  const shift = lesson.kind === 'shift';
  let sentenceStart = true;
  for (let i = 0; i < 120; i++) {
    let w = pick(r, pool);
    if (shift || lesson.id >= 13) {
      if ((shift && sentenceStart) || (shift && r() < 0.08)) w = w[0].toUpperCase() + w.slice(1);
      sentenceStart = false;
      const p = r();
      if (learned.includes(',') && p < 0.08) w += ',';
      else if (learned.includes('.') && p < 0.15) { w += shift && r() < 0.25 ? '?' : '.'; sentenceStart = true; }
      else if (shift && p < 0.19) w = `'${w}'`;
      else if (shift && p < 0.22) w += '-' + pick(r, pool);
    }
    out.push(w);
  }
  return fitLen(out, charBudget);
}

// free-practice text from the full word list
export function freeText(words, opts, seed = Date.now()) {
  const r = rng(seed);
  const out = [];
  let start = true;
  for (let i = 0; i < 80; i++) {
    let w = opts.numbers && r() < 0.15 ? String(Math.floor(r() * 2000)) : pick(r, words);
    if (opts.caps && (start || r() < 0.1)) w = w[0].toUpperCase() + w.slice(1);
    start = false;
    if (opts.punct) { const p = r(); if (p < 0.08) w += ','; else if (p < 0.15) { w += '.'; start = true; } }
    out.push(w);
  }
  return fitLen(out, opts.chars || 300);
}
