import { $, $$, el, round, fmtDate, fmtTime, toast, confirmBox, lineChart, heatKeyboard } from './ui.js';
import { LESSONS, EXERCISES, targets, makeExercise, freeText } from './course.js';
import { initTutor, startRun, stopRun, running, buildKeyboard, buildHands, focusTutor } from './tutor.js';

// ---------------- storage ----------------
// Theme, text size and key statistics are shared with the typing-test site (same origin).
const K = { progress: 'practice.progress', sessions: 'practice.sessions', prefs: 'practice.prefs', shared: 'typing.settings', keys: 'typing.keystats' };
const read = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full / blocked */ } };

let prefs = { stopOnError: true, keyboard: true, hands: true, sound: false, ...read(K.prefs, {}) };
const shared = () => ({ theme: 'dark', size: 22, ...read(K.shared, {}) });
let progress = read(K.progress, {}); // { "3": { keys:{stars,wpm,acc}, ... } }
let WORDS = [];

function addKeyStats(delta) {
  const ks = read(K.keys, {});
  for (const [k, v] of Object.entries(delta)) {
    const c = ks[k] || { hit: 0, miss: 0 };
    c.hit = Math.round(c.hit * 0.97) + v.hit;
    c.miss = Math.round(c.miss * 0.97 * 100) / 100 + v.miss;
    ks[k] = c;
  }
  write(K.keys, ks);
}

// ---------------- appearance ----------------
const THEMES = ['dark', 'light', 'paper', 'contrast'];
function applyAppearance() {
  const s = shared();
  document.documentElement.dataset.theme = s.theme;
  document.documentElement.style.setProperty('--text-size', `${Math.min(s.size, 26)}px`);
  $('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
}

// ---------------- helpers ----------------
const starsOf = (lid) => EXERCISES.reduce((n, e) => n + (progress[lid]?.[e.id]?.stars || 0), 0);
const totalStars = () => LESSONS.reduce((n, l) => n + starsOf(l.id), 0);
const MAX_STARS = LESSONS.length * EXERCISES.length * 3;
const starStr = (n, max = 3) => { const s = el('span', { class: 'stars' }); s.append(el('b', {}, '★'.repeat(n)), '★'.repeat(max - n)); return s; };
const caps = (keys) => [...keys].map((k) => el('span', { class: 'cap' }, k === ' ' ? 'space' : k.toUpperCase()));

function nextStep() {
  for (const l of LESSONS) for (const e of EXERCISES) if (!progress[l.id]?.[e.id]) return { l, e };
  // everything done: suggest the lowest-starred exercise
  let best = null;
  for (const l of LESSONS) for (const e of EXERCISES) { const s = progress[l.id][e.id].stars; if (!best || s < best.s) best = { l, e, s }; }
  return best;
}

// ---------------- router ----------------
const routes = {};
let lastHash = '#/';
async function route() {
  const parts = (location.hash.slice(2) || '').split('/');
  const name = parts[0] || 'home';
  const target = routes[name] ? name : 'home';
  if (running() && location.hash !== lastHash && !(await confirmBox('Leave this exercise? Progress on it will be lost.', 'Leave'))) { history.replaceState(null, '', lastHash); return; }
  lastHash = location.hash || '#/';
  stopRun();
  $$('.view').forEach((v) => v.classList.toggle('on', v.dataset.view === target));
  $$('#nav a[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === (target === 'lesson' ? 'home' : target)));
  window.scrollTo(0, 0);
  routes[target](parts.slice(1));
}

// ---------------- home ----------------
routes.home = () => {
  const n = nextStep();
  const btn = $('#continueBtn');
  const started = Object.keys(progress).length > 0;
  btn.textContent = started ? `Continue: lesson ${n.l.id} · ${n.e.name}` : 'Start lesson 1';
  btn.href = `#/lesson/${n.l.id}/${n.e.id}`;
  const pct = Math.round((totalStars() / MAX_STARS) * 100);
  $('#meterPct').textContent = `${pct}%`;
  $('#meterBar').style.width = `${pct}%`;
  const sessions = read(K.sessions, []);
  const recent = sessions.slice(-10);
  const best = sessions.reduce((m, s) => Math.max(m, s.wpm), 0);
  $('#homeKpis').replaceChildren(
    kpi(`${totalStars()}/${MAX_STARS}`, 'stars'), kpi(LESSONS.filter((l) => EXERCISES.every((e) => progress[l.id]?.[e.id])).length + '/18', 'lessons done'),
    kpi(sessions.length ? round(best) : '—', 'best wpm'), kpi(recent.length ? `${round(recent.reduce((a, s) => a + s.acc, 0) / recent.length)}%` : '—', 'recent accuracy'),
  );
  const card = (l) => {
    const st = starsOf(l.id), done = EXERCISES.every((e) => progress[l.id]?.[e.id]);
    const bottom = el('div', { class: 'stars' }, starStr(Math.round(st / 5), 3), done ? el('span', { class: 'done-tag' }, '✓ done') : el('span', { class: 'muted small' }, `${st}/15 ★`));
    return el('a', { class: 'lcard' + (l.id === n.l.id ? ' next' : ''), href: `#/lesson/${l.id}` },
      el('span', { class: 'num' }, `LESSON ${l.id}`), el('h3', {}, l.title), el('div', { class: 'caps' }, caps(l.keys)), bottom);
  };
  $('#gridLetters').replaceChildren(...LESSONS.filter((l) => l.kind === 'letters').map(card));
  $('#gridMore').replaceChildren(...LESSONS.filter((l) => l.kind !== 'letters').map(card));
};
const kpi = (v, l) => el('div', { class: 'kpi' }, el('b', {}, String(v)), el('span', {}, l));

// ---------------- runner mounting ----------------
function mountRunner(slot) {
  const old = $('.runner');
  if (old && old.parentElement === slot) return;
  if (old) slot.append(old); else slot.append($('#runnerTpl').content.cloneNode(true));
  if (!mountRunner.inited) {
    mountRunner.inited = true;
    initTutor();
    for (const [id, key] of [['optStop', 'stopOnError'], ['optKbd', 'keyboard'], ['optHands', 'hands'], ['optSound', 'sound']]) {
      const c = $('#' + id); c.checked = prefs[key];
      c.addEventListener('change', () => {
        prefs[key] = c.checked; write(K.prefs, prefs);
        if (key === 'keyboard') $('#tKeyboard').hidden = !c.checked;
        if (key === 'hands') $('#tHands').hidden = !c.checked || current?.lesson?.kind === 'keypad';
        if (key === 'stopOnError' || key === 'sound') restartCurrent();
        else focusTutor();
      });
    }
    buildHands($('#tHands'));
    $('#tInput').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); restartCurrent(); } });
  }
}

let current = null; // { lesson, exId, text, free }
function run(text, extra = {}) {
  current = { ...current, text, ...extra };
  $('#tResult').hidden = true;
  startRun({
    text, keypad: current.lesson?.kind === 'keypad', stopOnError: prefs.stopOnError, sound: prefs.sound,
    showKeyboard: prefs.keyboard, showHands: prefs.hands, onDone,
  });
}
function restartCurrent() { if (current) run(current.text); }

function onDone(r) {
  addKeyStats(r.keyDelta);
  const sessions = read(K.sessions, []);
  const label = current.free ? 'Free practice' : `L${current.lesson.id} · ${EXERCISES.find((e) => e.id === current.exId).name}`;
  sessions.push({ date: Date.now(), label, wpm: round(r.wpm, 1), acc: round(r.acc, 1), secs: round(r.secs), errors: r.errors });
  write(K.sessions, sessions.slice(-500));

  let stars = 0, msg = '';
  if (!current.free) {
    const L = current.lesson;
    if (current.exId === 'test') {
      const t = targets(L);
      stars = r.acc < 90 ? 0 : r.wpm >= t.three && r.acc >= t.acc ? 3 : r.wpm >= t.two && r.acc >= 93 ? 2 : r.wpm >= t.one ? 1 : 0;
      msg = stars === 3 ? 'Lesson mastered!' : `For 3 stars: ${t.three}+ wpm at ${t.acc}%+ accuracy.`;
      if (!stars) msg = r.acc < 90 ? 'Accuracy below 90% — slow down and try again.' : `Reach ${t.one} wpm for your first star.`;
    } else {
      stars = r.acc >= 98 ? 3 : r.acc >= 94 ? 2 : r.acc >= 85 ? 1 : 0;
      msg = stars === 3 ? 'Spot on — move to the next exercise.' : stars ? 'Aim for 98% accuracy for 3 stars.' : 'Below 85% accuracy — try once more, a little slower.';
    }
    const prev = progress[L.id]?.[current.exId];
    if (stars && (!prev || stars > prev.stars || (stars === prev.stars && r.wpm > prev.wpm))) {
      (progress[L.id] ||= {})[current.exId] = { stars, wpm: round(r.wpm, 1), acc: round(r.acc, 1) };
      write(K.progress, progress);
      renderTabs();
    }
  }
  const box = $('#tResult');
  const missed = [...new Set(r.missed)].slice(0, 12);
  const nextEx = !current.free && nextExercise();
  box.replaceChildren(el('div', { class: 'inner' },
    current.free ? el('h2', {}, 'Done!') : el('div', { class: 'big-stars' }, el('b', {}, '★'.repeat(stars)), '★'.repeat(3 - stars)),
    msg ? el('p', { class: 'muted' }, msg) : null,
    el('div', { class: 'nums' },
      el('div', {}, el('b', {}, String(round(r.wpm))), el('span', {}, 'wpm')),
      el('div', {}, el('b', {}, `${round(r.acc, 1)}%`), el('span', {}, 'accuracy')),
      el('div', {}, el('b', {}, String(r.errors)), el('span', {}, 'errors')),
      el('div', {}, el('b', {}, fmtTime(r.secs)), el('span', {}, 'time'))),
    missed.length ? el('div', { class: 'missed muted small' }, 'Missed: ', missed.map((c) => el('span', { class: 'cap' }, c === ' ' ? '␣' : c))) : null,
    el('div', { class: 'row' },
      el('button', { class: 'btn' + (stars >= 2 && nextEx ? '' : ' primary'), onclick: () => run(current.free ? current.text : makeExercise(current.lesson, current.exId, WORDS)) }, current.free ? 'Again' : 'Retry'),
      current.free ? el('button', { class: 'btn primary', onclick: () => newFree() }, 'New text')
        : nextEx ? el('a', { class: 'btn' + (stars >= 2 ? ' primary' : ''), href: `#/lesson/${nextEx.l}/${nextEx.e}` }, nextEx.label) : el('a', { class: 'btn', href: '#/' }, 'All lessons'))));
  box.hidden = false;
  box.querySelector('.btn.primary')?.focus();
}

function nextExercise() {
  const L = current.lesson, i = EXERCISES.findIndex((e) => e.id === current.exId);
  if (i < EXERCISES.length - 1) return { l: L.id, e: EXERCISES[i + 1].id, label: `Next: ${EXERCISES[i + 1].name} →` };
  const nl = LESSONS.find((l) => l.id === L.id + 1);
  return nl ? { l: nl.id, e: 'keys', label: `Lesson ${nl.id} →` } : null;
}

// ---------------- lesson ----------------
function renderTabs() {
  if (!current?.lesson) return;
  const L = current.lesson;
  $('#exTabs').replaceChildren(...EXERCISES.map((e) => el('button', {
    class: 'ex-tab' + (e.id === current.exId ? ' on' : ''),
    onclick: () => { location.hash = `#/lesson/${L.id}/${e.id}`; },
  }, starStr(progress[L.id]?.[e.id]?.stars || 0), el('b', {}, e.name), el('span', {}, e.id === 'test' ? `${targets(L).three} wpm for ★★★` : e.desc))));
}

routes.lesson = ([id, exId]) => {
  const L = LESSONS.find((l) => l.id === +id) || LESSONS[0];
  const ex = EXERCISES.find((e) => e.id === exId) ? exId : (EXERCISES.find((e) => !progress[L.id]?.[e.id]) || EXERCISES[0]).id;
  current = { lesson: L, exId: ex, free: false };
  $('#lhNum').textContent = `Lesson ${L.id} of ${LESSONS.length}`;
  $('#lhTitle').textContent = L.title;
  $('#lhNote').textContent = L.note;
  $('#lhKeys').replaceChildren(...caps(L.keys));
  renderTabs();
  mountRunner($('#runnerSlot'));
  run(makeExercise(L, ex, WORDS));
};

// ---------------- free practice ----------------
let freeSrc = 'words';
function newFree() {
  current = { free: true, lesson: null };
  run(freeText(WORDS, { caps: $('#frCaps').checked, punct: $('#frPunct').checked, numbers: $('#frNum').checked }));
}
routes.free = () => { mountRunner($('#freeSlot')); if (freeSrc === 'words') newFree(); else { current = { free: true }; $('#frText').focus(); } };
function initFree() {
  $('#freeSrc').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    freeSrc = b.dataset.v;
    $$('#freeSrc button').forEach((x) => x.classList.toggle('on', x === b));
    $('#freeWordOpts').hidden = freeSrc !== 'words';
    $('#freeCustom').hidden = freeSrc !== 'custom';
    if (freeSrc === 'words') newFree();
  });
  for (const id of ['frCaps', 'frPunct', 'frNum']) $('#' + id).addEventListener('change', newFree);
  $('#frGo').addEventListener('click', newFree);
  $('#frUse').addEventListener('click', () => {
    const t = $('#frText').value.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
    if (!t) { toast('Paste some text first'); return; }
    current = { free: true }; run(t.slice(0, 3000));
  });
}

// ---------------- guide ----------------
routes.guide = () => {
  const kb = $('#gKeyboard');
  if (!kb.children.length) { buildKeyboard(kb); buildHands($('#gHands')); $$('#gHands .fg').forEach((f) => f.classList.add('on')); }
};

// ---------------- stats ----------------
routes.stats = () => {
  const s = read(K.sessions, []);
  const mins = s.reduce((a, x) => a + x.secs, 0) / 60;
  const recent = s.slice(-10);
  $('#stKpis').replaceChildren(
    kpi(s.length, 'exercises'), kpi(`${totalStars()}/${MAX_STARS}`, 'stars'),
    kpi(s.length ? round(Math.max(...s.map((x) => x.wpm))) : '—', 'best wpm'),
    kpi(recent.length ? round(recent.reduce((a, x) => a + x.wpm, 0) / recent.length) : '—', 'avg wpm (last 10)'),
    kpi(recent.length ? `${round(recent.reduce((a, x) => a + x.acc, 0) / recent.length)}%` : '—', 'avg accuracy (last 10)'),
    kpi(round(mins), 'minutes practised'),
  );
  const pts = s.slice(-80);
  requestAnimationFrame(() => lineChart($('#stChart'), [
    { points: pts.map((x, i) => ({ x: i + 1, y: x.acc })), color: '--dim', width: 1.5, dash: [4, 4], axis: 'right' },
    { points: pts.map((x, i) => ({ x: i + 1, y: x.wpm })), color: '--accent', width: 2.5, fill: true, markers: true },
  ], { xFmt: (v) => `#${Math.round(v)}`, right: { min: 50, max: 100, suffix: '%' }, empty: 'Finish an exercise to see your progress' }));
  const ks = read(K.keys, {});
  heatKeyboard($('#stKeyboard'), ks);
  const weak = Object.entries(ks).filter(([k, v]) => /[a-z]/.test(k) && v.hit >= 8).map(([k, v]) => [k, v.miss / v.hit]).filter(([, r]) => r > 0.02).sort((a, b) => b[1] - a[1]).slice(0, 5);
  $('#stWeak').replaceChildren(...(weak.length ? ['Weakest keys: ', ...weak.map(([k]) => el('span', { class: 'cap' }, k.toUpperCase())), ' — ',
    el('a', { href: 'https://balakram.github.io/typing/#/practice?src=weak' }, 'drill them on the typing site')] : ['Not enough data yet.']));
  const t = $('#stTable');
  t.replaceChildren(el('tr', {}, ['When', 'Exercise', 'WPM', 'Accuracy', 'Errors', 'Time'].map((h) => el('th', {}, h))),
    ...(s.length ? s.slice().reverse().slice(0, 100).map((x) => el('tr', {}, el('td', {}, fmtDate(x.date)), el('td', {}, x.label),
      el('td', { class: 'num' }, x.wpm), el('td', { class: 'num' }, `${x.acc}%`), el('td', { class: 'num' }, x.errors), el('td', { class: 'num' }, fmtTime(x.secs))))
      : [el('tr', {}, el('td', { class: 'empty', colspan: 6 }, 'No sessions yet.'))]));
};
function initStats() {
  $('#stExport').addEventListener('click', () => {
    const data = { app: 'typing-practice', version: 2, exported: new Date().toISOString(), progress, sessions: read(K.sessions, []), prefs };
    const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })), download: `typing-practice-backup-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a); a.click(); a.remove();
  });
  $('#stImport').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d.app !== 'typing-practice') throw new Error();
      progress = d.progress || {}; write(K.progress, progress); write(K.sessions, d.sessions || []);
      toast('Backup imported'); routes.stats();
    } catch { toast('That file is not a practice backup'); }
    e.target.value = '';
  });
  $('#stReset').addEventListener('click', async () => {
    if (!(await confirmBox('Reset all lesson stars and session history? This cannot be undone.', 'Reset'))) return;
    progress = {}; write(K.progress, {}); write(K.sessions, []); routes.stats(); toast('Progress reset');
  });
}

// ---------------- boot ----------------
async function boot() {
  applyAppearance();
  $('#year').textContent = new Date().getFullYear();
  try { WORDS = await fetch('data/words.json').then((r) => r.json()); }
  catch { WORDS = 'the of and to in is you that it he was for on are as with his they at be this have from or one had by word but not what all were we when your can said there use an each which she do how their if will up other about out many then them these so some her would make like him into time has look two more write go see number no way could people my than first water been call who oil its now find long down day did get come made may part'.split(' '); }
  initFree(); initStats();
  $('#themeToggle').addEventListener('click', () => {
    const s = read(K.shared, {});
    s.theme = THEMES[(THEMES.indexOf(s.theme || 'dark') + 1) % THEMES.length];
    write(K.shared, s); applyAppearance();
    if ($('[data-view="stats"]').classList.contains('on')) routes.stats();
  });
  window.addEventListener('storage', (e) => { if (e.key === K.shared) applyAppearance(); });
  window.addEventListener('hashchange', route);
  route();
}
boot();
