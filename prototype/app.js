// The fight screen. Based on mockup 15; the presses come from the real base (see base.js)
// or, with ?sim in the address, from the emulation (see sim.js).
'use strict';

const SIM = new URLSearchParams(location.search).has('sim');

const VALUES = [10, 20, 30, 40, 50], USUAL_THEMES = 6, MAX_THEMES = 20, TIMER_MS = 10000;
const SEAT = [['--p1', '#fff'], ['--p2', '#fff'], ['--p3', '#000'], ['--p4', '#fff']];
const RESULT = { ok: 'верно', no: 'неверно', maybe: 'пока минус', void: 'левое нажатие', '': 'ещё не отмечено' };

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const num = (n) => String(n).replace('-', '−');
const seatStyle = (i) => `style="--pc:var(${SEAT[i][0]});--pt:${SEAT[i][1]}"`;
const plural = (n, one, few, many) =>
  n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;

// ---- Fights ----
let nextId = 1;
const fight = (...seats) => ({ seats, answers: [], q: 0, cut: [], status: 'new', themes: USUAL_THEMES, n: 1, sent: null, packs: [], planned: false,
  log: [], marks: {}, moved: {}, at: {}, final: {}, journal: [], from: 0, strays: [], soft: null, fresh: null, started: false });
const size = (f) => f.themes * VALUES.length;  // questions in the fight
// Themes that cannot be removed: already played or being played now.
const usedThemes = (f) => Math.max(1, Math.ceil(f.q / 5), ...f.answers.map((a) => Math.floor((a.q ?? 0) / 5) + 1));

const [LITTLE_MY, MOOMINMAMMA, SNUFKIN, MOOMINPAPPA, MOOMIN, HEMULEN, SNORKMAIDEN, SNIFF] = ['Малышка Мю', 'Муми-мама', 'Снусмумрик',
  'Муми-папа', 'Муми-тролль', 'Хемуль', 'Фрёкен Снорк', 'Снифф'];
// sheet: { id, name, tab, tabs } of the chosen Google spreadsheet
// There is always a fight: the page opens ready to play, with names to replace.
// While developing: made-up people, two of them with the same first name.
const PEOPLE = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !globalThis.KIRJURI_MOOMINS;
const firstFight = () => (PEOPLE ? fight('Саша Рябинина', 'Саша Клёнов', 'Екатерина Ольховская', 'Игорь Тихонов') : fight(SNUFKIN, LITTLE_MY, MOOMIN, SNORKMAIDEN));
// These are not a first and a last name.
const WHOLE = [LITTLE_MY, MOOMINMAMMA, SNUFKIN, MOOMINPAPPA, MOOMIN, HEMULEN, SNORKMAIDEN, SNIFF];
// The rest is in pages.js: who is here, who plays next. sample: nobody has entered a name yet.
let T = { ...newSet(), fights: [firstFight()], sheet: null, sample: !SIM };
if (SIM) T.players = simPeople().slice(0, 7);

// ---- Names: "Саша Рябинина" is just "Саша", unless another player of the fight has the same first name ----
const plain = (s) => s.trim().toLowerCase().replaceAll('ё', 'е');
const sameName = (a, b) => plain(a) === plain(b);
function shortName(f, seat, spoken = false) {
  const name = f.seats[seat], [first, ...rest] = name.split(' ');
  if (!rest.length || WHOLE.includes(name)) return name;
  const twins = f.seats.filter((x, i) => x && i !== seat && !WHOLE.includes(x) && sameName(x.split(' ')[0], first));
  if (!twins.length) return first;
  // An initial is enough to read, but aloud the whole name is clearer.
  const last = rest.join(' '), others = twins.map((x) => x.slice(x.indexOf(' ') + 1 || x.length));
  return spoken || others.some((x) => sameName(x[0] || '', last[0])) ? name : `${first} ${last[0]}.`;
}

// ---- Kept on this computer after every change ----
const STORE = 'kirjuri', KEPT = ['n', 'seats', 'themes', 'status', 'log', 'marks', 'moved', 'at', 'final', 'sent', 'packs', 'planned'];
let stored = '', mayStore = !SIM;
const SET = ['name', 'players', 'away', 'ready', 'since', 'way', 'note', 'next', 'sample'];
const pack = () => JSON.stringify({ v: 1, fights: T.fights.map((f) => Object.fromEntries(KEPT.map((k) => [k, f[k]]))), sheet: T.sheet, current, nextId, set: Object.fromEntries(SET.map((k) => [k, T[k]])) });
function load(text) {
  const d = JSON.parse(text), fights = d.fights.map((x) => ({ ...fight(...x.seats), ...x }));
  fights.forEach(replay);
  // For a day several fights could be added ahead; only one waits now.
  const spare = fights.filter((f) => !isPlayed(f)).slice(1), shown = fights[d.current];
  spare.forEach((f) => fights.splice(fights.indexOf(f), 1));
  // Kept before there were pages: whoever has played is here.
  const set = d.set || { ...newSet(), players: [...new Set(fights.filter(isPlayed).flatMap((f) => f.seats).filter(Boolean))], sample: !fights.some(isPlayed) };
  set.name = set.name?.replace(/^Бои (?=\d)/, 'Игра ');
  T = { ...newSet(), ...set, fights: fights.length ? fights : [firstFight()], sheet: d.sheet };
  current = Math.max(0, spare.includes(shown) ? T.fights.length - 1 : T.fights.indexOf(shown));
  nextId = Math.max(nextId, d.nextId);
}
function store() {
  if (!mayStore) return;
  const text = pack();
  if (text === stored) return;
  try { localStorage.setItem(STORE, text); stored = text; } catch (e) { toast(`Не удалось сохранить бой: ${e.message}`); }
}
function restore() {
  const text = SIM ? null : localStorage.getItem(STORE);
  if (!text) return;
  try {
    load(text);
  } catch (e) {
    localStorage.setItem(`${STORE}-broken-${Date.now()}`, text);  // never lose it, even if it cannot be read
    toast('Сохранённые бои не читаются, копия оставлена в браузере');
  }
}

// ---- State of the screen ----
let view = 'fight', current = 0, undo = [], editing = false;
const F = () => T.fights[current];
const stateOf = (a) => (a.maybe ? 'maybe' : a.result);
const isOpen = (a) => a.result === '';  // on the floor right now, no + or − yet

function toast(text) {
  $('#toast').textContent = text;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { $('#toast').textContent = ''; }, 2600);
}

// ---- One fight: everything is replayed from its log ----
// log:   what the base said (start, buzz, timeout; with `stay` the question was not over) and manual changes (next, goto, cut, drop,
//        shift = this question and all after it by one, manual = an answer without a buzz)
// marks: buzz id -> result given by a person
// moved: buzz id -> true if this answer ended its question
// final: buzz id -> true if a minus was later decided to be right: what came after it on the
//        same question does not count
// A mark can also be "maybe": a minus for now, to be decided later.
// at:    buzz id -> question it was moved to by hand
// Answers are allowed at any moment, with or without the timer, so every press waits for a
// mark until the next press or the end of the question. Unmarked ones are "strays".
// A question has at most one right answer and at most one answer from each player: presses
// are recorded anyway, but marks that break this are refused (see `problem`).
const marked = (mark) => ({ result: mark === 'maybe' ? 'no' : mark ?? '', maybe: mark === 'maybe' });

function replay(f) {
  let q = 0, seenQ = 0, timed = false, closed = null;
  Object.assign(f, { answers: [], strays: [], cut: [], journal: [], from: 0, dropped: new Set(), soft: null, fresh: null, started: false, out: null });
  const seats = f.seats.filter(Boolean).length;
  const ignoreUnmarked = () => {
    for (const a of f.answers.filter(isOpen)) {
      f.strays.push(a);
      Object.assign(f.journal.find((x) => x.a === a), { a: undefined, stray: a });
    }
    f.answers = f.answers.filter((a) => !isOpen(a));
  };
  const nobody = () => { if (!f.answers.some((a) => a.slot === q)) f.journal.push({ q, text: 'никто не ответил', from: f.from }); };
  for (const [i, e] of f.log.entries()) {
    if (q !== seenQ) { seenQ = q; f.from = i; }  // where the current question begins in the log
    if (e.type === 'late') {
      const a = [f.answers.at(-1), f.soft].find((x) => x?.id === e.to);
      if (a && !a.late.some((x) => x.seat === e.seat)) a.late.push(e);
      continue;
    }
    if (e.type !== 'buzz' && !(e.type === 'drop' && e.id !== f.soft?.id)) f.soft = null;
    if (['buzz', 'timeout', 'next', 'goto', 'cut'].includes(e.type) || (e.type === 'drop' && f.answers.some((a) => a.id === e.id && isOpen(a)))) ignoreUnmarked();
    if (['start', 'goto', 'shift'].includes(e.type)) f.out = null;
    if (e.type === 'start') { f.started = timed = true; f.fresh = null; }
    else if (e.type === 'timeout') {
      if (!timed) continue;  // the question had been closed while its timer was running
      if (e.stay) { f.out = q; continue; }  // the host goes on by hand
      nobody();
      q++;
    }
    else if (e.type === 'next') { if (f.out === q) nobody(); if (!f.moved[e.over]) q++; f.fresh = null; if (e.ended) timed = false; }
    else if (e.type === 'goto') { q = e.q; f.fresh = null; closed = null; }
    else if (e.type === 'drop') {
      f.dropped.add(e.id);
      if (f.fresh === e.id) f.fresh = null;
    }
    else if (e.type === 'tried') { if (!f.started && f.fresh === e.id) f.fresh = null; }
    else if (e.type === 'shift') q = Math.max(0, q + e.by);
    else if (e.type === 'manual') {
      if (f.marks[e.id] === 'void') continue;
      f.started = true;
      const a = { id: e.id, slot: e.q, q: e.q, value: VALUES[e.q % 5], seat: e.seat, ...marked(f.marks[e.id]), ms: null, late: [], manual: true };
      f.answers.push(a);
      f.journal.push({ q: e.q, a, from: null });
      if (f.moved[e.id] && q === e.q) q++;
    }
    else if (e.type === 'cut') {
      const now = q;
      f.cut.push(now);
      f.answers = f.answers.filter((a) => a.slot !== now);
      f.journal = f.journal.filter((x) => x.a?.slot !== now);
      f.journal.push({ q, text: 'вопрос снят', from: f.from });
      q++;
      f.fresh = null;
    } else if (e.type === 'buzz') {
      const mark = f.marks[e.id], now = q;
      const again = f.answers.some((a) => a.slot === now && a.seat === e.seat && a.result === 'no');
      const at = f.at[e.id] ?? q;
      const a = { id: e.id, slot: q, q: at, value: VALUES[at % 5], late: [], seat: e.seat, ...marked(mark), ms: e.ms, again, final: f.final[e.id] };
      if (closed === now && mark && mark !== 'void') Object.assign(a, { result: 'void', maybe: false, moot: true, was: mark });
      if (a.final) closed = now;
      if (mark === undefined && again) {
        f.strays.push(a);
        f.journal.push({ q, stray: a, from: f.from });
        f.soft = a;
        f.fresh = a.id;
        continue;
      }
      if (mark) f.started = true;
      if (mark === 'void') {  // the mark was taken back
        f.strays.push(a);
        f.journal.push({ q, stray: a, from: f.from });
        f.soft = null;
        if (f.moved[e.id]) q = Math.min(q + 1, size(f));
        continue;
      }
      f.answers.push(a);
      f.journal.push({ q: a.q, a, from: a.q === q ? f.from : null });
      f.soft = null;
      f.fresh = a.id;
      const failed = new Set(f.answers.filter((x) => x.slot === now && (x.result === 'no' || x.final || x.moot)).map((x) => x.seat));
      if (f.moved[e.id] || failed.size === seats) q++;
    }
    q = Math.min(q, size(f));
  }
  if (f.status === 'done') ignoreUnmarked();
  if (q !== seenQ) f.from = f.log.length;
  f.q = q;
}

// The answer that + / − / 0 apply to right now.
let picked = null;  // an earlier press chosen by hand instead of the latest one
function target(f = F()) {
  return (picked && f.strays.find((a) => a.id === picked)) || f.answers.findLast(isOpen) || f.soft;
}
// Somebody else's earlier press on the same question that nobody has dealt with yet.
function before(f, a) {
  const end = f.log.findIndex((e) => e.id === a.id);
  if (!f.started) return null;
  const e = f.log.slice(f.from, end).findLast((x) => x.type === 'buzz' && x.seat !== a.seat && !f.marks[x.id] && !f.dropped.has(x.id));
  return (e && f.strays.find((x) => x.id === e.id && !x.again)) || null;
}

// What is wrong with the marks, if anything: two right answers or two answers of one player.
function problem(f) {
  const right = new Map(), seen = new Set();
  for (const a of f.answers) {
    if (a.q === null || a.q >= size(f) || !['ok', 'no'].includes(a.result)) continue;
    const name = f.seats[a.seat], key = `${a.q} ${a.seat}`;
    if (seen.has(key)) return `${name}: на этот вопрос уже есть ответ`;
    seen.add(key);
    if (a.result !== 'ok') continue;
    if (right.has(a.q)) return `Верный ответ на этот вопрос уже есть: ${right.get(a.q)}`;
    right.set(a.q, name);
  }
  return '';
}
// Replays the fight after a manual change and takes the change back if it breaks the rules.
function commit(f) {
  replay(f);
  const text = problem(f);
  if (!text) return true;
  ACTIONS.undo();
  toast(text);
  return false;
}

function setMark(f, id, result) {
  const i = f.log.findIndex((e) => e.id === id), prev = f.marks[id];
  const now = [...f.answers, ...f.strays].find((a) => a.id === id), slot = now ? now.slot : f.log[i].q;
  const other = f.answers.find((a) => a.id !== id && a.q === now?.q && a.result === 'ok');
  if (now?.moot || (result === 'ok' && prev === 'no' && other)) {
    toast(`Верный ответ на этот вопрос уже есть: ${f.seats[(other || now).seat]}`);
    return false;
  }
  const isEnd = (e) => ['start', 'timeout', 'next'].includes(e.type) && !e.stay || ['ok', 'no', 'maybe'].includes(f.marks[e.id]);
  const goneOn = f.log.slice(i + 1).some((e) => e.ended !== id && isEnd(e));
  const u = { f, id, prev, moved: f.moved[id], final: f.final[id] };
  undo.push(u);
  f.marks[id] = result;
  if (SIM && now) room.note('key', 'app', { ok: `Верно +${now.value}`, no: `Неверно −${now.value}`, maybe: 'Пока −' }[result] || 'Отметка снята').seat = now.seat;
  if (picked === id) picked = null;
  const minus = prev === 'no' || prev === 'maybe';
  if (result === 'ok' && minus) {
    // Decided after a discussion. The numbering stays; if the question is still open, it is over now.
    f.final[id] = true;
    if (slot === f.q) f.log.push(u.added = { type: 'next', ended: id });
  } else {
    delete f.final[id];
    // A right answer ends the question. If the mark was forgotten, all that follows moves to the next one.
    const ends = (!prev && f.log[i].type !== 'manual') || slot === f.q;
    f.moved[id] = result === 'ok' ? f.moved[id] || ends : goneOn && f.moved[id];
    const k = f.log.findIndex((e) => e.ended === id);
    if (k >= 0 && !f.log.slice(k + 1).some(isEnd)) [u.removed] = f.log.splice(u.at = k, 1);
  }
  const done = commit(f);
  if (done && u.added && app.base.state === 'running') app.base.reset();
  const moot = f.answers.filter((a) => a.moot && a.slot === slot).map((a) => f.seats[a.seat]);
  if (done && f.final[id] && moot.length) toast(`После верного ответа не считаются: ${moot.join(', ')}`);
  return done;
}
// Minuses that are still to be decided; on one question the earliest comes first.
const doubts = (f) => f.answers.filter((a) => a.maybe && a.q !== null).sort((a, b) => a.q - b.q);

// A fight that is over is corrected only after a question, and stays over. Leaving its page ends that.
let fixing = null;
const frozen = (f) => f.status === 'done' && fixing !== f;

function addMove(e, at = F().log.length) {
  const f = F();
  if (f.status === 'done' && !(fixing === f && e.type === 'manual')) return;
  if (SIM && e.type === 'drop') room.note('key', 'app', 'Ой').seat = [...f.answers, ...f.strays].find((a) => a.id === e.id)?.seat;
  f.log.splice(at, 0, e);
  undo.push({ f, event: e });
  return commit(f);
}

// Corrects which question is being played. Somebody waiting for a decision moves along;
// answers that are already marked stay where they are.
function setQuestion(q) {
  const f = F();
  if (f.status === 'done' || q < 0 || q > size(f) || q === f.q) return;
  addMove({ type: 'goto', q }, target(f) ? f.log.findIndex((e) => e.id === target(f).id) : undefined);
}
// Moves the answers of one question to another; the rest of the fight stays.
function moveQuestion(q, to) {
  const f = F();
  undo.push({ f, places: { ...f.at }, log: [...f.log] });
  f.answers.filter((a) => a.q === q).forEach((a) => {
    const e = f.log.find((x) => x.id === a.id);
    if (e.type === 'manual') f.log[f.log.indexOf(e)] = { ...e, q: to };
    else f.at[a.id] = to;
  });
  commit(f);
}
// Sets a player's result on any question, whether or not there was a buzz.
function setResult(q, seat, result) {
  const f = F(), here = (x) => x.q === q && x.seat === seat;
  const a = f.answers.findLast(here) || f.strays.findLast((x) => here(x) && f.marks[x.id] === 'void');
  if (!a && result === 'void') return;
  if (a) return setMark(f, a.id, result);
  const id = nextId++;
  f.marks[id] = result;
  f.moved[id] = result === 'ok' && q === f.q;
  addMove({ type: 'manual', id, q, seat });
}
// The buttons can change under the finger when someone buzzes: ignore marks right after that.
let GUARD_MS = 250, targetId = null, targetAt = 0;
const guarded = () => performance.now() - targetAt < GUARD_MS;
function mark(result) {
  const a = target();
  if (a?.again) return toast(`${F().seats[a.seat]}: на этот вопрос уже есть ответ`);
  if (a && F().status !== 'done' && !guarded()) setMark(F(), a.id, result);
}

// The big buttons. Left and right arrows only move the choice, Enter presses the chosen one.
const CHOICES = { answer: ['ok', 'no', 'reset', 'maybe'], again: ['next', 'reset'], timer: ['stop'], idle: ['next', 'start'] };
// The row: START, which is the reset while the timer runs, then the four answers, always the same. The digits 1-5 press them by place.
const PLACES = ['start', 'ok', 'no', 'reset', 'maybe'];
let choice = 0;
// Up from the big buttons: the arrows change the question until Down, Enter or Escape.
let onQuestion = false, lastTarget;
const toTop = () => $('.top button:not(:disabled)').focus();
// The top bar: left and right choose, Enter opens, Down goes back to the page.
function topKey(code) {
  const at = document.activeElement?.closest('.top button');
  if (!at) {
    // From the fight in play the way up leads through the question.
    if (code !== 'ArrowUp' || view === 'fight' && F() && F().status !== 'done' || scrollY > 0 || document.activeElement?.closest('main')) return false;
    toTop();
    return true;
  }
  const all = [...document.querySelectorAll('.top button:not(:disabled)')], by = { ArrowLeft: -1, ArrowRight: 1 }[code];
  if (by) all[all.indexOf(at) + by]?.focus();
  else if (code === 'ArrowDown' || code === 'Escape') {
    at.blur();
    if (code === 'ArrowDown' && view === 'fight') onQuestion = Boolean($('.where'));
    else if (code === 'ArrowDown') $('main button:not(:disabled)')?.focus();
  }
  return Boolean(by) || /^(ArrowUp|ArrowDown|Escape)$/.test(code);
}
function questionKey(code) {
  if (!onQuestion) {
    if (code !== 'ArrowUp' || document.activeElement?.matches('.c') || !$('.where')) return false;
    document.activeElement?.blur();
    return onQuestion = true;
  }
  if (code === 'ArrowLeft' || code === 'ArrowRight') { ACTIONS.step({ by: code === 'ArrowRight' ? 1 : -1 }); return true; }
  if (code === 'ArrowUp') {
    onQuestion = false;
    toTop();
    return true;
  }
  onQuestion = false;
  return /^(ArrowDown|Enter|NumpadEnter|Space|Escape)$/.test(code);  // any other key does its usual work
}
// A second press of the same player on a question ("again") is a stray or already the next question.
const mode = (f = F()) => (target(f) ? (target(f).again ? 'again' : 'answer') : app.base.state === 'running' ? 'timer' : 'idle');
function allowed(name, f = F()) {
  const m = mode(f);
  if (name === 'next') return f.q < size(f) && (m === 'again' || isOut(f));  // otherwise the question is changed with the arrows beside it
  return name === 'start' ? m === 'idle' || onlyTried(f) : name === 'stop' ? m === 'timer' : name === 'reset' ? Boolean(target(f)) : m === 'answer';
}
// Pressed before the fight, and the base has been reset since: most likely somebody only tried the button.
const onlyTried = (f) => !f.started && Boolean(target(f)) && !f.fresh && !picked;
// The time is up and the question has stayed: Enter goes on instead of starting the timer again.
const isOut = (f) => f.out !== null && f.out === f.q;
const usual = (f) => ({ answer: onlyTried(f) ? 2 : 0, again: 1, timer: 0, idle: isOut(f) ? 0 : 1 }[mode(f)]);
function moveChoice(step) {
  const names = CHOICES[mode()];
  let i = choice + step;
  while (names[i] && !allowed(names[i])) i += step;  // over a button that is off now
  if (names[i]) choice = i;
}
function confirmChoice() {
  const f = F(), name = CHOICES[mode(f)][choice];
  if (!f || f.q >= size(f) && !target(f)) return;
  // A second Enter right after a mark must not start the timer.
  if (!target(f) && performance.now() - targetAt < 2 * GUARD_MS) return;
  if (['ok', 'no', 'maybe'].includes(name)) mark(name);
  else if (name === 'next') ACTIONS.step({ by: 1 });
  else ACTIONS[name]();
}

// Digits press the big buttons by their place, from left to right.
function pressButton(i) {
  const name = i === 0 && mode() === 'timer' ? 'stop' : PLACES[i];
  if (!name || !allowed(name) || document.activeElement?.matches('.c')) return;
  if (i === 0) return ACTIONS[name]();
  choice = CHOICES[mode()].indexOf(name);
  confirmChoice();
}

// ---- What the base reports ----
const hits = [-1e9, -1e9, -1e9, -1e9];
const app = {
  lastBuzz: null, lastSeat: null, target: (f) => target(f), setMark: (...a) => { setMark(...a); render(); }, changed: () => render(),
  drop: (f, id) => { if (f === F() && target(f)?.id === id) { addMove({ type: 'drop', id }); if (app.lastBuzz === id && app.base.state === 'answering') app.base.reset(); render(); } },
  next: () => { ACTIONS.step({ by: 1 }); render(); }, score: () => { ACTIONS.score(); render(); }, scoreDue: (f) => scoreDue(f), isOut: (f) => isOut(f),
  // The emulation presses a button of the app: it is shown pressed for a moment.
  push: (name) => { if (room.skipping) return; pushed = name; clearTimeout(app.up); app.up = setTimeout(() => { pushed = null; render(); }, PUSH_MS); render(); showTap(); },
};
let pushed = null;
const PUSH_MS = 700;
// A finger over the pressed button. It lies above the page, so it plays to the end even if the button changes meanwhile.
function showTap() {
  const button = $('.answers .pushed, .doubt .pushed, .where .pushed, .hint-score.pushed');
  $('#tap')?.remove();
  if (!button) return;
  const r = button.getBoundingClientRect(), tap = document.createElement('div');
  tap.id = 'tap';
  tap.setAttribute('aria-hidden', 'true');
  tap.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
  tap.innerHTML = '<i></i><i></i><b></b>';
  document.body.append(tap);
  setTimeout(() => tap.remove(), 1100);
}
const isPushed = (key) => key === pushed;
// Follows the real base by the lines of its log. The base does not report presses
// after the first one, and older firmware takes no commands; what needs that is shown with the 🔧 mark.
class LiveBase {
  can = { commands: false };
  constructor(emit) { this.emit = emit; this.limit = TIMER_MS; this.set('idle'); }
  set(state) { this.state = state; this.since = performance.now(); }
  get left() { return Math.max(0, this.limit - (performance.now() - this.since)); }
  send() {}  // writes a line to the base; base.js sets it while the cable is in
  // The answer comes back as a line of the log, like after a button of the master console.
  start() { if (this.can.commands) this.send('START'); }
  reset() { if (this.can.commands) this.send('RESET'); }
  tick() {}
  on(e) {  // an event from base-log.js
    if (e.type === 'commands') { if (!this.can.commands) { this.can.commands = true; render(); } }
    else if (e.type === 'start') { this.limit = e.ms; this.set('running'); this.emit({ type: 'start' }); }
    else if (e.type === 'buzz') { this.set('answering'); this.emit({ type: 'buzz', seat: e.player - 1, ms: e.ms }); }
    else if (e.type === 'timeout') { this.set('timeout'); this.emit({ type: 'timeout' }); }
    // The base clears its screen by itself after 5 s: the player still waits for a mark.
    else if (e.type === 'reset' || e.type === 'boot') { this.set('idle'); this.emit({ type: 'reset' }); }
  }
}
const remoteOnly = () => `<p class="needs"><b>🔧 «Старт» и «Сбросить» пока нажимайте на пульте ведущего.</b>
  <span>${app.link?.connected ? 'Чтобы работали здесь, перепрошейте базу: эта прошивка не принимает команды по USB.' : 'Здесь они заработают, когда подключите базу с новой прошивкой.'}</span></p>`;
const refuse = (what, button) => toast(app.link?.connected ? `Эта прошивка базы не принимает ${what} отсюда. Нажмите ${button} на пульте ведущего.`
  : `База не подключена. Подключите её или нажмите ${button} на пульте ведущего.`);
const locked = (name) => !app.base.can.commands && (name === 'start' || name === 'stop');

app.base = new (SIM ? Base : LiveBase)((e) => {
  const f = F();
  if (SIM) room.onBase(e);
  // Before the fight people try their buttons, and the host resets the base at once, earlier than it does by itself.
  // The player is not shown as answering any more, but the press can still be marked.
  if (e.type === 'buzz') app.buzzAt = SIM ? clock : performance.now();
  if (e.type === 'reset' && f && !f.started && f.fresh && (SIM ? clock : performance.now()) - app.buzzAt < 4900) { f.log.push({ type: 'tried', id: f.fresh }); replay(f); }
  if (e.type === 'buzz' || e.type === 'start') { telling = null; synth?.cancel(); }  // the score is not read over the game
  if (e.type === 'start' && told.has(f)) told.get(f).fresh = false;
  if (e.type === 'buzz') app.lastBuzz = null;  // stays so if the fight is over and the press is not recorded
  if (e.type === 'buzz' || e.type === 'late') hits[e.seat] = performance.now();
  if (f && f.status !== 'done' && f.q < size(f) && e.type !== 'reset' && !(e.seat !== undefined && !f.seats[e.seat])) {
    if (e.type === 'start') f.status = 'live';
    if (e.type !== 'late') picked = null;
    if (e.type === 'buzz') { e.id = nextId++; app.lastBuzz = e.id; app.lastSeat = e.seat; }
    if (e.type === 'late') e.to = app.lastBuzz;
    if (e.type === 'timeout' && !autoNext) e.stay = true;  // kept with the event, so the switch does not change the past
    const q = f.q;
    f.log.push(e);
    replay(f);
    if (e.type === 'timeout') Object.assign(zero, { f, q, next: f.q, until: ticks() + ZERO_MS, then: ticks() + ZERO_MS + FIRST_MS });
    if (e.type === 'buzz' && voice.mode === 'on') sayWho(f, e.seat);
    if (e.type === 'late' && voice.mode === 'many' && e.to && e.to !== voice.said && e.behind < CLOSE_MS) {
      voice.said = e.to;  // once, however many pressed
      sayWho(f, app.lastSeat);
    }
  }
  render();
});
const room = new Room(app);

function check() {
  const f = room.fight, seen = [...f.answers, ...f.strays], rows = [], score = [0, 0, 0, 0];
  for (const [id, t] of room.truth) {
    const a = seen.find((x) => x.id === id);
    if (!a) continue;
    const value = VALUES[t.q % 5], mine = f.strays.includes(a) ? 'void' : a.result || 'void';
    score[a.seat] += t.result === 'ok' ? value : t.result === 'no' ? -value : 0;
    if (mine !== t.result || (a.q !== t.q && t.result !== 'void')) rows.push({ a, t, value, mine });
  }
  for (const a of f.answers) if (!room.truth.has(a.id) && !['void', ''].includes(a.result)) rows.push({ a, t: { result: 'void', q: a.q }, value: a.value, mine: a.result });
  return { rows, score };
}

// Whether the end of the timer ends the question.
let autoNext = true;
try { autoNext = localStorage.getItem('kirjuri-auto-next') !== 'no'; } catch { /* yes */ }

// ---- Voice: says who answers, only the first name if nobody else in the fight has it. ----
// Always, never, or only if somebody else pressed almost at once and it is not clear who was first.
const VOICE = {  // in the order of the clicks
  many: ['voice', 'при споре', 'Называет первого, только если почти сразу нажал кто-то ещё. Нажмите, чтобы называл всегда.'],
  on: ['voice', 'всегда', 'Называет каждого, кто отвечает. Нажмите, чтобы выключить.'],
  off: ['mute', 'нет', 'Выключено. Нажмите, чтобы называл, кто отвечает, если нажали несколько.'],
};
// When the panel offers to read the score. Whatever is chosen but "off", also before the last theme, before each of the last two questions and at the end.
const SCORE = {
  each: { label: 'каждую тему', themes: 1, tip: 'Кнопка «Напомнить счёт» появляется после каждой темы, перед двумя последними вопросами и в конце. Нажмите, чтобы после каждых двух тем.' },
  second: { label: 'каждые две темы', themes: 2, tip: 'Кнопка «Напомнить счёт» появляется после каждых двух тем, перед последней темой, перед двумя последними вопросами и в конце. Нажмите, чтобы не напоминать.' },
  off: { label: 'нет', themes: NaN, tip: 'Кнопка «Напомнить счёт» не появляется. Счёт читает кнопка «Счёт». Нажмите, чтобы напоминать после каждой темы.' },
};
let scoreMode = 'second';
try { const kept = localStorage.getItem('kirjuri-score'); if (SCORE[kept]) scoreMode = kept; } catch { /* every second theme */ }
const CLOSE_MS = 1000;  // a later press is not a dispute
const voice = { mode: 'off', said: null };
try { const kept = localStorage.getItem('kirjuri-voice'); if (VOICE[kept]) voice.mode = kept; } catch { /* silent */ }
const synth = globalThis.speechSynthesis;
synth?.getVoices();  // Chrome loads the list only after the first request
function voiceFor(name) {
  const lang = /[а-яё]/i.test(name) ? 'ru' : (navigator.language || 'en').slice(0, 2);
  const all = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang));
  return [lang, all.find((v) => v.localService)];  // those from the internet are late and may hang
}
function announce(name) { return !room.skipping && voice.mode !== 'off' && synth ? speak(name) : undefined; }
const logVoice = (text) => { if (SIM) room.note('say', 'voice', text); };  // what the app says, in the log of the emulation
function sayWho(f, seat) {
  const name = shortName(f, seat, true);
  if (announce(name)) logVoice(name);
}
let appSpeaksUntil = 0;  // about when the app itself will have finished talking
const appSpeaks = () => appSpeaksUntil;
function speak(text, sample = text, queue = false) {  // the sample tells the language
  const [lang, found] = voiceFor(sample), words = new SpeechSynthesisUtterance(text);
  if (!found && synth.getVoices().length) return;  // better silent than with a voice for another language
  words.lang = found?.lang || lang;
  if (found) words.voice = found;
  if (!queue && (synth.speaking || synth.pending)) synth.cancel();  // only the last one matters
  appSpeaksUntil = performance.now() + 1000 + text.length * 110;
  synth.speak(words);
  return words;
}
// At the moments when everybody wants to know the score a button for it appears in the panel. It is read only when somebody presses:
// the host usually comments on the answer first, and the app cannot know when that is over.
let telling = null;
// The browser's voice may hang: it takes the words and says nothing, without an error. Then it is woken up once,
// and if that does not help, the host is told: silence alone explains nothing.
let HUNG_MS = 1500;
function tell(text, again = true) {
  const said = speak(text, 'счёт');
  if (!said) return toast('В этом браузере нет русского голоса, поэтому счёт не звучит. Его можно добавить в настройках системы');
  let begun = false;
  telling = said;
  said.onstart = () => { begun = true; };
  said.onend = () => { if (telling === said) telling = null; };
  said.onerror = (e) => {
    if (telling !== said) return;
    telling = null;
    if (!/^(canceled|interrupted)$/.test(e.error)) toast(`Голос браузера не сработал: ${e.error}`);
  };
  setTimeout(() => {
    if (begun || telling !== said) return;
    telling = null;
    synth.cancel();
    synth.resume();
    if (again) tell(text, false);
    else toast('Голос браузера не отвечает. Перезапустите браузер: после этого он обычно оживает');
  }, HUNG_MS);
}
const appTalks = () => telling !== null && performance.now() < appSpeaksUntil;
const told = new WeakMap();  // fight -> the question seen last, whether its moment is still on, and the scores read, by question
const AFTER = ['', 'первой темы', 'двух тем', 'трёх тем', 'четырёх тем', 'пяти тем', 'шести тем', 'семи тем', 'восьми тем', 'девяти тем', 'десяти тем'];
function moment(f) {
  const left = size(f) - f.q, themes = f.q / 5;
  if (left <= 0) return doubts(f).length || target(f) ? null : 'Финальный счёт';  // not before the last minus is decided
  if (left === 1) return 'Счёт перед последним вопросом';
  if (left === 2) return 'Счёт перед предпоследним вопросом';
  if (left === 5) return 'Счёт перед последней темой';
  return f.q && themes % SCORE[scoreMode].themes === 0 ? `Счёт после ${AFTER[themes] || `${themes} тем`}` : null;
}
function watchScore(f) {
  const s = told.get(f);
  if (!s) return void told.set(f, { q: f.q, fresh: false, read: {} });  // just opened
  if (f.q !== s.q) s.fresh = f.q > s.q && s.read[f.q] !== scoreWords(f);  // back and forth again: not twice
  s.q = f.q;
}
// What that button is about to announce, or null. START removes it; while somebody answers it is only hidden.
const scoreDue = (f) => (scoreMode !== 'off' && told.get(f)?.fresh && !target(f) ? moment(f) : null);
// In the order of the seats, so that it can be checked against the cards.
function scoreWords(f) {
  const all = f.seats.map((name, i) => (name ? { n: seatStats(f, i).total, played: valueStats(f, i).by.some((x) => x.ok || x.no) } : null)).filter(Boolean);
  if (all.every((x) => !x.n)) return 'У всех по нулям.';
  // "Minus 100. 20" sounds like minus 120, so after a round hundred it is "plus 20".
  const merges = (n, last) => n > 0 && n < 100 && last && last % 100 === 0;
  const words = ({ n, played }, last) => (n < 0 ? `минус ${-n}` : n ? `${merges(n, last) ? 'плюс ' : ''}${n}` : played ? 'боевой ноль' : 'ноль');
  return all.map((x, i) => words(x, all[i - 1]?.n)).join('.\n\n') + '.';  // a new line is a longer pause than a full stop
}

// Where the emulation may begin: the question the host is about to read.
const POINTS = {
  first: () => 0,
  middle: (f) => Math.floor(f.themes / 2) * 5 + (f.themes > 1 ? 2 : 0),
  theme: (f) => Math.floor(f.themes / 2) * 5,
  themeEnd: (f) => (f.themes > 2 ? 9 : 4),  // after the second theme the score is offered in both modes
  last: (f) => size(f) - 2,
};
// Plays the fight up to that question at once: unseen, unheard, and marked by the emulation.
function skipTo(f, q) {
  const options = room.options;
  room.options = { ...options, speed: 1, sound: 'no', marks: 'auto' };
  room.skipTo = q;
  room.skipping = true;
  for (let i = 0; room.skipping && !room.finished && i < 50000; i++) advance(100);
  room.skipping = false;
  room.options = options;
  hits.fill(-1e9);
  told.set(f, { q: f.q - 1, fresh: false, read: {} });  // the button appears here as if the fight had been watched
}

// Begins again at once, but does not run if nothing was running.
function anew() {
  const runs = room.tasks.length > 0 && room.playing;
  ACTIONS['sim-new']();
  room.playing = runs;
  room.ready = !runs;  // waits for its first run
}

const ACTIONS = {
  voice: () => {
    if (!synth) return toast('Этот браузер не умеет говорить');
    voice.mode = { many: 'on', on: 'off', off: 'many' }[voice.mode];
    try { localStorage.setItem('kirjuri-voice', voice.mode); } catch { /* until the page is closed */ }
    if (voice.mode === 'off') return synth.cancel();
    // Not a name: that would sound as if somebody had pressed.
    const sample = `Имя: ${VOICE[voice.mode][1]}`;
    if (speak(sample)) logVoice(sample);
    if (voice.mode === 'many') return SIM ? undefined : toast('🔧 Этот режим пока молчит: база не сообщает, кто нажал следом. Нужна новая прошивка.');
    const name = shortName(F(), F().seats.findIndex(Boolean), true);
    if (synth.getVoices().length && !voiceFor(name)[1]) toast('На этом компьютере нет голоса для этого языка, поэтому имена не звучат. Его можно добавить в настройках системы');
  },
  'score-mode': () => {
    scoreMode = { each: 'second', second: 'off', off: 'each' }[scoreMode];
    try { localStorage.setItem('kirjuri-score', scoreMode); } catch { /* until the page is closed */ }
  },
  // Asked for by hand, so it speaks even if the voice is off. The second click stops it.
  score: () => {
    if (!synth) return toast('Этот браузер не умеет говорить');
    const f = F(), s = told.get(f), words = scoreDue(f), score = scoreWords(f);
    if (!words && appTalks()) { telling = null; return synth.cancel(); }  // only the score itself is stopped, not the people of the emulation
    const same = words && size(f) - f.q === 1 && s.read[f.q - 1] === score;
    const text = same ? 'Счёт не изменился.' : words ? `${words}. ${score}` : score;
    tell(text);
    logVoice(text);
    if (s) { s.fresh = false; s.read[f.q] = score; }
  },
  'auto-next': () => {
    const f = F();
    autoNext = !autoNext;
    if (autoNext && f && f.status !== 'done' && isOut(f) && mode(f) === 'idle') addMove({ type: 'next', over: null });  // it is waiting just for this
    try { localStorage.setItem('kirjuri-auto-next', autoNext ? 'yes' : 'no'); } catch { /* until the page is closed */ }
  },
  view: (d) => {
    if (d.v === 'fight' && tabStarts()) return PAGE_ACTIONS['start-next']();
    if (d.v !== 'fight') beginEvening();
    view = d.v; editing = false; asked = false;
  },
  start: () => {
    if (locked('start')) return refuse('старт', '«Старт»');
    if (app.base.state === 'answering' && !target()) app.base.reset();  // the number is still shown, but it is dealt with
    app.base.start();
  },
  // Takes the place of START, so the second click of a double click must not stop the timer.
  stop: () => { if (!guarded()) ACTIONS.reset(); },
  reset: () => {
    const f = F(), a = target(f);
    if (a && f.status !== 'done') {
      if (guarded()) return;
      const earlier = before(f, a);
      addMove({ type: 'drop', id: a.id });
      picked = earlier?.id ?? null;  // back to the one who was interrupted
    } else if (locked('stop') && app.base.state === 'running') return refuse('сброс', '«Сброс»');
    app.base.reset();
  },
  buzz: (d) => { if (SIM) app.base.press(+d.seat); },  // the button of a player, only in the emulation
  mark: (d) => mark(d.r),
  set: (d) => {  // the same sign again takes the mark back
    const a = F().answers.find((x) => x.id === +d.id);
    setMark(F(), +d.id, a && stateOf(a) === d.r ? 'void' : d.r);
  },
  decide: (d) => setMark(F(), +d.id, d.r),
  cell: (d) => {  // empty -> + -> - -> empty; no plus if somebody else has it; a minus to be decided becomes a plus
    const a = F().answers.findLast((x) => x.q === +d.q && x.seat === +d.seat), now = a?.result;
    const taken = F().answers.some((a) => a.q === +d.q && a.seat !== +d.seat && a.result === 'ok');
    setResult(+d.q, +d.seat, a?.maybe ? 'ok' : a?.moot || now === 'ok' ? 'no' : now === 'no' ? 'void' : taken ? 'no' : 'ok');
  },
  shift: (d) => addMove({ type: 'shift', by: +d.by }, +d.from),
  pick: (d) => { picked = +d.id; },
  theme: () => { const all = Object.keys(THEME_MODES); themeMode = all[(all.indexOf(themeMode) + 1) % all.length]; showTheme(); try { localStorage.setItem('kirjuri-theme', themeMode); } catch { /* until the page is closed */ } },
  step: (d) => {
    const f = F(), by = +d.by;
    turned.byHand = true;
    if (SIM && f.status !== 'done') room.note('key', 'app', by > 0 ? 'Следующий вопрос' : 'Предыдущий вопрос');
    if (by > 0 && !target(f)) addMove({ type: 'next', over: null }); else setQuestion(f.q + by);
  },
  goto: (d) => {
    const f = F(), q = +d.q;
    if (q === f.q) return;
    turned.byHand = true;
    if (SIM && f.status !== 'done') room.note('key', 'app', `${themeName(q)}, ${VALUES[q % 5]}`);
    setQuestion(q);
  },
  cut: () => { addMove({ type: 'cut' }); toast('Вопрос снят, очки за него убраны'); },
  undo: () => {
    const u = undo.pop();
    turned.byHand = true;
    if (!u) return toast('Отменять нечего');
    if (u.event) u.f.log = u.f.log.filter((e) => e !== u.event);
    else if (u.themes) u.f.themes = u.themes;
    else if (u.places) { u.f.at = u.places; u.f.log = u.log.concat(u.f.log.filter((e) => !u.log.includes(e) && !(e.type === 'manual' && u.log.some((x) => x.id === e.id)))); }
    else {
      if (u.prev === undefined) delete u.f.marks[u.id]; else u.f.marks[u.id] = u.prev;
      u.f.moved[u.id] = u.moved;
      if (u.final) u.f.final[u.id] = true; else delete u.f.final[u.id];
      if (u.added) u.f.log = u.f.log.filter((e) => e !== u.added);
      if (u.removed) u.f.log.splice(u.at, 0, u.removed);
    }
    replay(u.f);
  },
  'sim-play': () => {
    if (room.tasks.length) { room.playing = !room.playing; room.ready = false; if (!room.playing) room.hush(); return; }
    if (view !== 'fight' && !openToRun()) return;
    ACTIONS['sim-new']();
  },
  'sim-new': () => { logOpen.clear();
    if (telling) { telling = null; synth.cancel(); }  // the score of the previous fight
    picked = null;
    const f = F();
    T.fights[current] = { ...fight(...f.seats), themes: f.themes, n: f.n, planned: f.planned, packs: f.packs };
    undo = [];
    app.base.set('idle');
    room.begin(F());
    room.ready = false;
    const from = room.loop === 'theme' ? 'themeEnd' : room.loop ? 'first' : room.from;
    if (from !== 'start') skipTo(F(), POINTS[from](F()));
  },
  // Where to begin, or a situation to repeat: one or the other.
  'sim-from': (d) => { room.from = d.v; room.repeat(null); anew(); },
  'sim-loop': (d) => { room.repeat(d.v); anew(); },
  'sim-help': () => { simHelp = !simHelp; },
  'sim-time': (d) => { app.base.setLimit(app.base.limit + +d.by); },
  'sim-set': (d) => {
    if (d.k === 'strays') room.straysBefore = null;  // chosen by hand, so it stays
    room.options[d.k] = /^(speed|log)$/.test(d.k) && d.v !== 'slow' ? +d.v : d.v;
    if (!room.loud) mouth.hush();
  },
  open: (d) => { if (+d.i !== current) room.clear(); current = +d.i; undo = []; picked = null; view = 'fight'; editing = false; },
  finish: () => {
    F().themes = usedThemes(F());  // ended early: drop the themes nobody played
    F().packs.length = Math.min(F().packs.length, F().themes);
    F().status = 'done';
    replay(F());
    room.playing = false;
  },
  fix: () => { const box = $('#dlg-fix'); $('#fix-of').textContent = `Бой ${F().n} завершён`; box.showModal(); },
  fixed: () => { fixing = null; undo = []; },
  themes: (d) => {
    const step = +d.step;
    const f = F(), n = f.themes + step;
    if (n > MAX_THEMES) return;
    if (n < usedThemes(f)) return toast('Эту тему уже играют, убрать её нельзя');
    undo.push({ f, themes: f.themes });
    f.themes = n;
    replay(f);
  },
  edit: () => { editing = true; view = 'setup'; },
  cancel: () => { editing = false; view = 'fight'; },
  // Ends the fight early and goes on to choose who plays next.
  another: () => { ACTIONS.finish(); editing = false; view = 'fights'; },
  ...PAGE_ACTIONS,
  // Filled in by base.js and sheet.js
  'base-connect': () => app.link?.connect(),
  'base-close': () => app.link?.close(),
  'base-log': () => app.link?.save(),
  'sheet-choose': () => app.sheet?.choose(),
  'sheet-write': () => app.sheet?.write(F()),
  'open-link': () => $('#dlg-link').showModal(),
};

// ---- Numbers, with the same rules as the sheet ----
function stats(answers) {
  const right = VALUES.map((v) => answers.filter((a) => a.value === v && a.result === 'ok').length);
  const wrong = VALUES.map((v) => answers.filter((a) => a.value === v && a.result === 'no').length);
  const sum = (c) => c.reduce((s, n, i) => s + n * VALUES[i], 0), count = (c) => c.reduce((s, n) => s + n, 0);
  return { right, wrong, plus: sum(right), minus: -sum(wrong), total: sum(right) - sum(wrong), ok: count(right), no: count(wrong) };
}
const seatStats = (f, seat) => stats(f.answers.filter((a) => a.seat === seat));
// ---- Rendering ----
// A switch of what the app says. All its words lie in one place, so nothing moves when it is changed.
// Light or dark, for the whole page. The button shows what is chosen.
// «Авто» follows the system, also when it changes in the evening.
const THEME_MODES = { auto: ['auto', 'как в системе', 'светлая'], light: ['sun', 'светлая', 'тёмная'], dark: ['moon', 'тёмная', 'как в системе'] };
const systemLight = matchMedia('(prefers-color-scheme: light)');
let themeMode = 'auto';
try { const kept = localStorage.getItem('kirjuri-theme'); if (THEME_MODES[kept]) themeMode = kept; } catch { /* as in the system */ }
const showTheme = () => { document.documentElement.dataset.theme = themeMode === 'auto' ? (systemLight.matches ? 'light' : 'dark') : themeMode; };
systemLight.addEventListener('change', () => { showTheme(); render(); });
const speechSwitch = (act, name, full, modes, now, tip, [on, off] = ['voice', 'mute']) => `<button class="voice" data-act="${act}" aria-pressed="${now !== 'off'}" data-tip="${tip}" aria-label="${full}: ${modes.find(([k]) => k === now)[1]}">${icon(now === 'off' ? off : on)}<span><i>${full}</i><u>${name}</u><s>: </s><span class="modes">${modes.map(([k, text]) => `<b class="${k === now ? 'now' : ''}">${text}</b>`).join('')}</span></span></button>`;
function renderTop() {
  const link = app.link?.state || ['--muted', 'База'], sheet = app.sheet?.state() || ['--muted', 'Таблица'], ready = app.sheet?.ready;
  const [shade, now, then] = THEME_MODES[themeMode], inFight = view === 'fight' || view === 'setup';  // what the app says and when it goes on matters only in a fight
  part('#links', `${!inFight ? detailsHtml() : `<button class="voice auto-next" data-act="auto-next" aria-pressed="${autoNext}" data-tip="${TIPS.next[autoNext ? 1 : 0]}" aria-label="Время вышло: сразу следующий вопрос">${icon('after')}<span>Время вышло → дальше</span></button>
    ${speechSwitch('voice', 'Имя', 'Имя вслух', Object.entries(VOICE).map(([k, v]) => [k, v[1]]), voice.mode, VOICE[voice.mode][2])}
    ${speechSwitch('score-mode', 'Счёт', 'Напоминать о счёте', Object.entries(SCORE).map(([k, v]) => [k, v.label]), scoreMode, SCORE[scoreMode].tip, ['bell', 'bell-off'])}`}
    <button class="voice shade" data-act="theme" aria-label="Тема: ${now}" data-tip="Тема: ${now}. Нажмите, чтобы стала ${then}.">${icon(shade)}</button>
    ${SIM ? '<button data-act="open-link" class="fixed connected" title="База подключена" disabled>База ✓</button>' : `<button data-act="open-link" class="${app.link?.connected ? 'connected' : 'off'}" style="--c:var(${link[0]})" title="${esc(link[1])}" aria-label="${esc(link[1])}">${app.link?.connected ? 'База ✓' : 'Нет базы'}</button>`}
    <button data-act="open-link" style="--c:var(${sheet[0]})" ${ready ? '' : `data-tip="${TIPS.sheet}"`}>${ready ? esc(sheet[1]) : '<s>Таблица</s>'}</button>`);
  const on = app.link?.connected;
  $('#base-btn').textContent = on ? 'Отключить' : 'Подключить базу';
  $('#base-btn').dataset.act = on ? 'base-close' : 'base-connect';
  app.sheet?.render();
}
// Where the fight stands with the spreadsheet.
const blockKey = (f) => JSON.stringify([f.n, f.seats, f.seats.map((_, i) => { const x = seatStats(f, i); return [x.right, x.wrong]; })]);
const sentText = (f) => (!app.sheet?.ready ? '' : !f.sent ? 'в таблицу не записан' : f.sent.key === blockKey(f) ? `записан в таблицу в ${f.sent.time}` : 'изменён после записи в таблицу');

const secs = (ms) => `${(ms / 1000).toFixed(2).replace('.', ',')} с`;
// Close finishes in milliseconds; from a second on the exact number does not matter.
const behind = (ms) => (ms < 1000 ? `+${Math.round(ms)} мс` : `+${(ms / 1000).toFixed(1).replace('.', ',')} с`);
const lateList = (f, a) => (a.late || []).map((x) => `${esc(shortName(f, x.seat))} ${behind(x.behind)}`);
// Line icons, 24 × 24.
const ICONS = {
  auto: '<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500a8.500 8.500 0 0 1 0 17z" fill="currentColor"/>',
  sun: '<circle cx="12" cy="12" r="4.500"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.900 4.900l1.400 1.400M17.700 17.700l1.400 1.400M4.900 19.100l1.400-1.400M17.700 6.300l1.400-1.400"/>',
  moon: '<path d="M20.500 14.500A8.700 8.700 0 1 1 9.500 3.500a7 7 0 0 0 11 11z"/>',
  ok: '<path d="M4 12.5l5.5 5.5L20 6.5"/>',
  no: '<path d="M6 6l12 12M18 6L6 18"/>',
  maybe: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5.2l3.4 2"/>',
  reset: '<g fill="currentColor" stroke="none"><ellipse cx="5" cy="11" rx="2" ry="2.7" transform="rotate(-20 5 11)"/><ellipse cx="9.3" cy="6.3" rx="2.1" ry="2.9"/><ellipse cx="14.7" cy="6.3" rx="2.1" ry="2.9"/><ellipse cx="19" cy="11" rx="2" ry="2.7" transform="rotate(20 19 11)"/><path d="M12 11.3c3 0 5.8 3.6 5.8 6.3 0 2-1.4 2.9-3 2.9-1.200 0-1.800-.5-2.800-.5s-1.600.5-2.800.5c-1.600 0-3-.9-3-2.900 0-2.700 2.800-6.300 5.800-6.300z"/></g>',  // a cat's paw: pressed by accident
  stop: '<path d="M5.2 8.5A8 8 0 1 1 4 12.6"/><path d="M4.6 3.8v5h5"/>',
  start: '<path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/>',
  prev: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>',
  undo: '<path d="M9 5L4 10l5 5"/><path d="M4 10h10a5.5 5.5 0 0 1 0 11h-3"/>',
  cut: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
  finish: '<path d="M5 21V4h13l-3 4.5 3 4.5H5"/>',
  voice: '<path d="M4 9.5v5h3.5L12 19V5L7.500 9.500z"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6"/><path d="M18.300 6.300a8 8 0 0 1 0 11.400"/>',
  mute: '<path d="M4 9.5v5h3.5L12 19V5L7.500 9.500z"/><path d="M16 9.500l5 5M21 9.500l-5 5"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2.500h-15z"/><path d="M10 21.500h4"/>',
  'bell-off': '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2.500h-15z"/><path d="M10 21.500h4M3.500 4l17 17"/>',
  after: '<circle cx="9" cy="13.5" r="6.5"/><path d="M9 10v3.5l2.2 1.500M7 3.500h4M18.500 9l3.500 4.500-3.500 4.500"/>',
  edit: '<path d="M4 20l1-4.5L16.5 4 20 7.5 8.5 19z"/>',
  left: '<path d="M19 12H5M11 6l-6 6 6 6"/>', right: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  dice: '<rect x="2" y="9" width="13" height="13" rx="3"/><path d="M8.500 5.200l1.600-2.100a2.500 2.500 0 0 1 3.500-.5l7.300 5.600a2.500 2.500 0 0 1 .5 3.500L19 15"/><g fill="currentColor" stroke="none"><circle cx="5.700" cy="12.700" r="1.500"/><circle cx="11.300" cy="18.300" r="1.500"/><circle cx="14.800" cy="7.700" r="1.500"/></g>',
  hourglass: '<path d="M5.500 2.500h13M5.500 21.500h13M7 2.500v4c0 2.500 5 3.500 5 5.500s-5 3-5 5.500v4M17 2.500v4c0 2.500-5 3.500-5 5.500s5 3 5 5.500v4"/><path d="M9.500 21l2.500-3 2.500 3z" fill="currentColor" stroke-width="1"/>',
  round: '<path d="M18.800 8.500A8 8 0 1 0 20 12.600"/><path d="M19.400 3.800v5h-5"/>',
};
const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

const isChosen = (key, f) => CHOICES[mode(f)][choice] === key && !onQuestion;
function bigButton(key, f, text, kbds, attrs) {
  const off = locked(key), chosen = isChosen(key, f) && !off;
  // Not available without a base that takes commands: marked, can be pressed, and a toast says so.
  if (off) return `<button class="${key} todo" ${attrs.replace(/ data-tip="[^"]*"/, '')} data-fast><b>${icon(key)}${text}</b><span><kbd>${kbds[0]}</kbd> 🔧 с пульта</span></button>`;
  return `<button class="${key} ${chosen ? 'chosen' : ''} ${isPushed(key) ? 'pushed' : ''}" ${attrs} data-fast ${allowed(key, f) ? '' : 'disabled'}><b>${icon(key)}${text}</b>
    <span>${kbds.map((k) => `<kbd>${k}</kbd>`).join(' ')}</span></button>`;
}
function answersHtml(f) {
  const value = target(f)?.value ?? VALUES[shownNow(f) % 5];
  return `<div class="answers">${mode(f) === 'timer' ? bigButton('stop', f, 'Сбросить', ['1'], 'data-act="stop" data-tip="Остановить отсчёт. Вопрос останется тем же."')
    : bigButton('start', f, 'Старт', ['1'], 'data-act="start"')}
    ${bigButton('ok', f, `Верно +${value}`, ['2'], 'data-act="mark" data-r="ok"')}
    ${bigButton('no', f, `Неверно −${value}`, ['3'], 'data-act="mark" data-r="no"')}
    ${bigButton('reset', f, 'Ой', ['4'], 'data-act="reset" data-tip="Это был не ответ. Нажатие не считается, вопрос останется тем же."')}
    ${bigButton('maybe', f, 'Пока −', ['5'], 'data-act="mark" data-r="maybe" aria-label="Пока минус" data-tip="Пока минус: ведущий не уверен. Пока считается минусом, решение можно принять позже: напоминание останется наверху."')}</div>${locked('start') ? remoteOnly() : ''}`;
}
// Beside the name: the way out when the same player answers twice.
function barButton(f) {
  if (mode(f) !== 'again') return '';
  const q = f.q + 1, text = q < size(f) ? `Это уже ${q % 5 ? '' : `тема ${q / 5 + 1}, `}${VALUES[q % 5]}` : 'Это уже конец';
  return `<div class="answers side">${bigButton('next', f, text, [], 'data-act="step" data-by="1"')}</div>`;
}

// The oldest minus that is still to be decided.
function doubtHtml(f) {
  const [a, ...rest] = doubts(f);
  if (!a) return '';
  const button = (res, text) => `<button class="${res} ${isPushed(`decide-${res}`) ? 'pushed' : ''}" data-act="decide" data-id="${a.id}" data-r="${res}" aria-label="${text}" title="${text}">${icon(res)}<span>${text}</span></button>`;
  return `<div class="doubt" ${seatStyle(a.seat)}><span class="what-for"><small>Пока минус${rest.length ? `, ещё ${rest.length}` : ''}</small>
    <b>${esc(shortName(f, a.seat))}</b>, тема ${Math.floor(a.q / 5) + 1}, ${a.value}</span>${button('ok', 'Верно')}${button('no', 'Неверно')}</div>`;
}

function noteFor(f, a) {
  const b = before(f, a);
  return (a.again ? 'На этот вопрос уже есть ответ этого игрока' : '')
    + (b ? ` <button data-act="pick" data-id="${b.id}">До этого без отметки: ${esc(shortName(f, b.seat))}</button>` : '');
}

// Who pressed after the one who answers and how much later, in the order of pressing. The place is kept while it is empty.
const latesHtml = (a) => `<div class="lates">${(a.late || []).map((x) => `<i>P${x.seat + 1}</i><span>${esc(shortName(F(), x.seat))}</span><b>${behind(x.behind)}</b>`).join('')}</div>`;

// The question has changed by itself: said beside it for a few seconds; after "time is up"
// until the next START, press or change of question, also when the base has already cleared its screen.
// When the time is up the zero stays for a moment and rings like an alarm clock. Then it is said for which
// question the time is up, and a little later the next one is shown: two pieces of news, one after the other.
const ZERO_MS = 1000, FIRST_MS = 700, zero = { f: null, q: null, next: null, until: 0, then: 0 };
const ticks = () => (SIM ? clock : performance.now());
const timeIsUp = (f) => zero.f === f && zero.next === f.q && app.base.state === 'timeout';
const zeroOn = (f) => timeIsUp(f) && ticks() < zero.until;
const firstHalf = (f) => timeIsUp(f) && !zeroOn(f) && ticks() < zero.then && f.q !== zero.q && f.q < size(f);
const shownNow = (f) => (zeroOn(f) || firstHalf(f) ? zero.q : Math.min(f.q, size(f) - 1));  // on the strip and on the buttons
const NEWS_MS = 4000;
const news = { f: null, q: null, was: null, withTimer: false, past: false, until: 0 };  // past: the time was up on another question
const movedOn = () => news.withTimer || performance.now() < news.until;
function noticeMove(f) {
  const { state } = app.base;
  if (state !== 'timeout') news.past = false;  // that timer is over
  if (state === 'running' || state === 'answering') news.withTimer = false;
  if (state === 'running') news.until = 0;
  if (news.f === f && news.q === f.q) return;
  const itself = news.f === f && !turned.byHand;
  Object.assign(news, { f, q: f.q, was: news.q, withTimer: itself && app.base.state === 'timeout', past: !itself && app.base.state === 'timeout', until: 0 });
  if (!itself || news.withTimer) return;
  news.until = performance.now() + NEWS_MS;
  clearTimeout(news.timer);
  news.timer = setTimeout(render, NEWS_MS + 20);
}

// Offered from the end of the question to the next START.
const scoreHint = (f) => (scoreDue(f) ? `<button class="hint-score ${isPushed('score') ? 'pushed' : ''}" data-act="score">${icon('bell')}${f.q < size(f) ? 'Напомнить счёт' : 'Прочитать финальный счёт'}</button>` : '');
// The names from the pack, see themeData in pages.js; without a pack a theme has only its number.
const themeTitle = (t, key = 'short') => { const x = themeData(F(), t), name = x?.[key] || x?.name; return name ? `${t + 1}. ${name}` : `Тема ${t + 1}`; };
const themeName = (q) => themeTitle(Math.floor(q / 5));
function floorHtml(f) {
  const bar = (cls, style, where, title, note, tools = '') => `<section class="floor ${cls}" ${style} aria-live="assertive">
    ${where}<div class="what"><b class="who">${title}</b><span class="note">${note}</span></div>${cls === 'p' ? latesHtml(target(f)) : ''}${where && barButton(f)}${tools}</section>`;
  if (f.status === 'done') {
    return bar('', '', '', `Бой ${f.n} завершён`, fixing === f ? 'Нажмите на клетку: +, ещё раз −, ещё раз пусто.' : sentText(f), `<div class="idle">${app.sheet?.ready ? `<button class="${f.sent?.key === blockKey(f) ? '' : 'primary'}" data-act="sheet-write">Записать в таблицу</button>` : ''}
      ${f === past().at(-1) && !going() ? `<button data-act="view" data-v="fights" title="Открыть «Бои» и выбрать, кто играет дальше">Состав на бой ${nextNumber()}</button>` : ''}${fixing === f ? '<button data-act="fixed">Готово</button>' : ''}</div>`);
  }
  const a = target(f), big = a && (a.id === f.fresh || a.id === picked), state = app.base.state, over = f.q >= size(f);
  // The two arrows are never chosen by themselves: either the whole place is, or a big button.
  const arrow = (key, by, title, off) => `<button class="${isPushed(key) ? 'pushed' : ''}" tabindex="-1" data-act="step" data-by="${by}" ${off ? 'disabled' : ''} title="${title}" aria-label="${title.split(' (')[0]}">${icon(key)}</button>`;
  const where = (q) => `<div class="theme" title="${esc(themeTitle(Math.floor(q / 5), 'full'))}"><i class="num"><i>${esc(themeName(q))}</i></i>${Array.from({ length: f.themes }, (_, k) => `<i class="room" data-name="${esc(themeTitle(k))}" aria-hidden="true"></i>`).join('')}</div>
    <div class="where ${mode(f)} ${onQuestion || mode(f) === 'idle' && isChosen('next', f) ? 'picking' : ''}" data-shown="${q}">${arrow('prev', -1, 'Предыдущий вопрос (Shift + ←)', !q)}
    <span><b><i class="num"><i>${VALUES[q % 5]}</i></i></b><em class="tape" style="--at:${q % 5}" aria-hidden="true"><i></i>${VALUES.map((v, i) => `<u class="${i === q % 5 ? 'now' : ''}" data-act="goto" data-q="${q - q % 5 + i}">${v}</u>`).join('')}</em></span>${arrow('next', 1, 'Следующий вопрос (Shift + →)')}</div>`;
  if (big) return bar('p', seatStyle(a.seat), where(a.q), `<i class="who-no">P${a.seat + 1}</i><span class="who-name">${esc(f.seats[a.seat])}</span>`, noteFor(f, a)) + answersHtml(f);
  if (zeroOn(f)) return bar('running zero', '', where(shownNow(f)), '<span id="clock"></span>', '') + answersHtml(f);
  if (over && !a) {
    return bar('', '', '', 'Вопросы закончились', scoreHint(f), `<div class="idle"><button class="primary" data-act="finish">Завершить бой</button>
      <button data-act="themes" data-step="1">Ещё одна тема</button></div>`);
  }
  const running = state === 'running', first = firstHalf(f);
  // The number is that of the question whose time is up; the new one is shown on the left.
  const timeUp = isOut(f) || news.withTimer || state === 'timeout' && !news.past, moved = movedOn() || Boolean(scoreDue(f));
  const title = running ? '<span id="clock"></span>' : timeUp ? (moved && !isOut(f) ? `<span class="said">За ${VALUES[news.was % 5]} время вышло. <span class="then ${first ? 'later' : ''}">${f.q % 5 ? 'Следующий…' : 'Новая тема'}</span></span>` : '<span class="said">Время вышло</span>') : !moved ? '' : f.q % 5 ? 'Следующий вопрос' : 'Новая тема';
  let note = running || first ? '' : scoreHint(f);
  if (a) {
    note = `<i class="tag" ${seatStyle(a.seat)}>${esc(shortName(f, a.seat))}</i> ещё не отмечен`;
  }
  return bar(running ? 'running' : '', '', where(shownNow(f)), title, note) + answersHtml(f);
}

// The score sheet: a row per player, a column per question, as many themes side by side as fit.
// Three may be narrow, more only if they are comfortable. Shared out evenly: seven are four and three.
// The cells are square. They get smaller, and then the names shorter, if the window is narrow.
const LEAST = 20, COMFY = 36;  // px: a smaller cell is hard to hit; more than three themes side by side need room for these
const pen = document.createElement('canvas').getContext('2d');
function boardSize(f) {
  const small = innerWidth <= 1000, best = innerHeight <= 700 ? 23 : small || innerHeight <= 900 ? 29 : COMFY;
  const sum = small ? 38 : 48, width = $('#board')?.clientWidth || 1000;
  pen.font = `500 ${small ? 13 : 15}px ${getComputedStyle(document.body).fontFamily}`;
  const wide = (s) => Math.ceil(pen.measureText(s).width) + (small ? 38 : 54);  // with the badge
  const full = Math.max(...f.seats.map(wide)), least = Math.max(...f.seats.map((name, i) => wide(name && shortName(f, i))));
  const fit = (name, cell) => Math.floor((width - name) / (5 * cell + sum));
  const most = Math.max(1, fit(full, COMFY), Math.min(3, fit(least, LEAST)));
  const inRow = Math.ceil(f.themes / Math.ceil(f.themes / most));  // 7 themes are 4 and 3, not 6 and 1
  const spare = width - inRow * (5 * LEAST + sum);
  const names = f.seats.map((name, i) => (name && wide(name) > spare ? shortName(f, i) : name));
  const name = Math.max(...names.map(wide)), cell = Math.max(LEAST, Math.min(best, Math.floor(((width - name) / inRow - sum) / 5)));
  const col = (px, n = 1) => `<col span="${n}" style="width:${px}px">`;
  return { inRow, names, open: (n) => `<table class="protocol" style="--cell:${cell}px;width:${name + n * (5 * cell + sum)}px">
    <colgroup>${col(name)}${(col(cell, 5) + col(sum)).repeat(n)}</colgroup>` };
}
const perRow = (f) => boardSize(f).inRow;
function boardHtml(f) {
  const { inRow: PER_ROW, names, open } = boardSize(f);
  const cellOf = (q, seat) => f.answers.findLast((a) => a.q === q && a.seat === seat);
  // When it is over, a click anywhere in the table asks first.
  const locked = f.status === 'done', shut = frozen(f), go = (q) => (locked ? 'tabindex="-1"' : `data-act="goto" data-q="${q}"`);
  let html = '';
  for (let from = 0; from < f.themes; from += PER_ROW) {
    const themes = [...Array(Math.min(PER_ROW, f.themes - from)).keys()].map((i) => from + i);
    const now = (t) => (!locked && f.q < size(f) && Math.floor(f.q / 5) === t ? 'now' : '');
    const head = `<tr><th></th>${themes.map((t) => `<th class="theme ${now(t)}" colspan="6"><button ${go(t * 5)} title="${esc(themeTitle(t, 'full'))}${locked ? '' : '. Перейти к этой теме'}" data-name="${esc(themeTitle(t))}"><span>${esc(themeTitle(t))}</span></button></th>`).join('')}</tr>
      <tr class="vals"><th></th>${themes.map((t) => VALUES.map((v, i) => { const q = t * 5 + i; return `<th class="${i ? '' : 'first'} ${!locked && q === f.q ? 'cur' : ''} ${f.cut.includes(q) ? 'cut' : ''}">
        <button ${go(q)} ${locked ? '' : `title="Сделать текущим: тема ${t + 1}, ${v}"`}>${v}</button></th>`; }).join('') + `<th class="part">Σ<sub>${t + 1}</sub></th>`).join('')}</tr>`;
    const rows = f.seats.map((name, seat) => {
      if (!name) return '';
      const cells = themes.map((t) => {
        let sum = 0, any = false;
        const row = VALUES.map((v, i) => {
          const q = t * 5 + i, all = f.answers.filter((a) => a.q === q && a.seat === seat), a = cellOf(q, seat);
          all.forEach((x) => { sum += x.result === 'ok' ? v : x.result === 'no' ? -v : 0; });
          any ||= Boolean(a);
          const res = !a ? '' : a.moot ? 'moot' : isOpen(a) ? 'open' : stateOf(a), sign = { ok: '+', no: '−', maybe: '−?', open: '?', moot: a?.was === 'ok' ? '+' : '−' }[res] || '';
          return `<td class="${i ? '' : 'first'} ${!locked && q === f.q ? 'cur' : ''} ${f.cut.includes(q) ? 'cut' : ''}"><button class="c ${res}" ${shut ? '' : 'data-act="cell"'} data-q="${q}" data-seat="${seat}"
            aria-label="${esc(name)}, тема ${t + 1}, ${v}: ${!a ? 'пусто' : a.moot ? 'не считается' : RESULT[stateOf(a)]}">${sign}</button></td>`;
        }).join('');
        return `${row}<td class="part">${any ? num(sum) : ''}</td>`;
      }).join('');
      return `<tr ${seatStyle(seat)}><th class="name" title="${esc(name)}"><i class="seat-no">P${seat + 1}</i>${esc(names[seat])}</th>${cells}</tr>`;
    }).join('');
    html += `${open(themes.length)}${head}${rows}</table>`;
  }
  const least = usedThemes(f);
  return `<div class="scroll" ${shut ? 'data-act="fix"' : ''}>${html}</div>${locked ? '' : `<p class="tools"><button data-act="themes" data-step="1" ${f.themes >= MAX_THEMES ? 'disabled' : ''}>Добавить тему</button>
    <button data-act="themes" data-step="-1" ${f.themes <= least ? 'disabled' : ''}>Убрать последнюю тему</button>
    <span>Нажмите на клетку: +, ещё раз −, ещё раз пусто.</span></p>`}`;
}

// Points won and lost, and how many answers of each value: the counts that go to the sheet.
function valueStats(f, seat) {
  const mine = f.answers.filter((a) => a.seat === seat);
  const count = (v, result) => mine.filter((a) => a.value === v && a.result === result).length;
  const by = VALUES.map((v) => ({ v, ok: count(v, 'ok'), no: count(v, 'no') }));
  return { by, plus: by.reduce((s, x) => s + x.v * x.ok, 0), minus: by.reduce((s, x) => s + x.v * x.no, 0) };
}
const plusMinus = (plus, minus) => `<span class="plus">${plus ? `+${plus}` : 0}</span> <span class="minus">${minus ? `−${minus}` : 0}</span>`;

function statsHtml(f) {
  const cell = (n, sign) => `<td class="${sign}">${n || ''}</td>`;
  const rows = f.seats.map((name, seat) => {
    if (!name) return '';
    const { by, plus, minus } = valueStats(f, seat), sum = (k) => by.reduce((s, x) => s + x[k], 0);
    return `<tr ${seatStyle(seat)}><th class="name">${esc(name)}</th><td class="total">${num(plus - minus)}</td><td class="plus">${plus ? `+${plus}` : 0}</td><td class="minus">${minus ? `−${minus}` : 0}</td>
      <td class="plus">${sum('ok')}</td><td class="minus">${sum('no')}</td>${by.map((x) => cell(x.ok, 'plus')).join('')}${by.map((x) => cell(x.no, 'minus')).join('')}</tr>`;
  }).join('');
  // The columns go as in the sheet: points, answers, right ones by value, wrong ones by value.
  return `<section class="stats"><h3>Статистика по номиналам</h3>
    <table><tr><th></th><th>Всего</th><th>Σ+</th><th>Σ−</th><th title="Верных ответов"><span>Верно</span></th><th title="Неверных ответов"><span>Неверно</span></th>${VALUES.map((v) => `<th>${v}</th>`).join('')}${VALUES.map((v) => `<th>−${v}</th>`).join('')}</tr>${rows}</table></section>`;
}

function seatsHtml(f) {
  const on = target(f);
  return f.seats.map((name, i) => {
    if (!name) return `<div class="seat empty" ${seatStyle(i)}><span class="p">P${i + 1}</span><span class="n" aria-label="Никого">—</span></div>`;
    const s = seatStats(f, i), v = valueStats(f, i), strays = f.log.some((e) => e.type === 'buzz' && e.seat === i);
    const hit = performance.now() - hits[i] < 250;
    const foot = !f.started && f.log.length ? (strays ? '<b title="Кнопка работает">✓</b>' : '') : '';
    // Only in the emulation a card is the player's button; in a real fight presses come from the base alone.
    const [tag, does] = SIM ? ['button', `data-act="buzz" data-seat="${i}" data-fast`] : ['div', `data-seat="${i}"`];
    return `<${tag} class="seat ${on?.seat === i && on.id === f.fresh ? 'on' : ''} ${hit ? 'hit' : ''}" ${seatStyle(i)} ${does} title="${esc(name)}: ${v.plus ? `+${v.plus}` : 0} и ${v.minus ? `−${v.minus}` : 0}">
      <span class="p">P${i + 1}</span><span class="n">${esc(name)}${foot && ` ${foot}`}</span><span class="sc"><span class="s"><b>${num(s.total)}</b></span><small>${plusMinus(v.plus, v.minus)}</small></span></${tag}>`;
  }).join('') + `<button class="aloud" data-act="score" aria-label="Озвучить счёт" data-tip="Озвучить счёт: прочитать вслух числа, по порядку игроков. Ещё раз — замолчать.">${icon('voice')}<span>Счёт</span><kbd>C</kbd></button>`;
}

const SIGN = { ok: ['+', 'верно'], no: ['−', 'неверно'], maybe: ['−?', 'пока минус'] };

const signButtons = (a, name) => `<div class="set" role="group" aria-label="${name}, результат">${Object.entries(SIGN).map(([k, [t, title]]) =>
  `<button data-act="set" data-id="${a.id}" data-r="${k}" aria-pressed="${stateOf(a) === k}" title="${title}" aria-label="${title}">${t}</button>`).join('')}</div>`;

// One line per question, the newest on top; a click opens the details and the rare repairs.
const logOpen = new Set();
function logHtml(f) {
  const sum = [0, 0, 0, 0], groups = [];
  for (const x of f.journal) {
    if (groups.at(-1)?.q !== x.q) groups.push({ q: x.q, from: x.from, chips: [], more: [], strays: new Map() });
    const g = groups.at(-1);
    g.from ??= x.from;
    if (x.stray) { g.strays.set(x.stray.seat, (g.strays.get(x.stray.seat) || 0) + 1); continue; }
    if (x.text) { g.chips.push(`<span class="nobody">${x.text}</span>`); continue; }
    const { a } = x, name = esc(f.seats[a.seat]);
    const delta = a.result === 'ok' ? a.value : a.result === 'no' ? -a.value : 0;
    sum[a.seat] += delta;
    const shown = a.moot ? `${a.was === 'ok' ? '+' : '−'}${a.value}` : a.maybe ? `−${a.value}?` : isOpen(a) ? '?' : delta > 0 ? `+${delta}` : num(delta);
    const chip = `${name} <b class="pm ${isOpen(a) ? 'open' : a.result}">${shown}</b>`;
    g.chips.push(`<span class="chip" ${seatStyle(a.seat)}>${a.moot ? `<s>${chip}</s>` : chip}</span>`);
    const facts = [a.moot ? 'не считается: раньше ответили верно' : '', a.ms ? `нажатие через ${secs(a.ms).replace(' с', ' с')}` : a.manual ? 'вписано вручную' : '',
      a.late?.length ? `следом: ${lateList(f, a).join(', ')}` : '', `счёт после ответа ${num(sum[a.seat])}`].filter(Boolean).join('; ');
    g.more.push(`<div class="ev" ${seatStyle(a.seat)}><b>${name}</b>${a.moot ? '<i></i>' : signButtons(a, name)}<small>${facts}</small></div>`);
  }
  const label = (q) => `Тема ${Math.floor(q / 5) + 1}, ${VALUES[q % 5]}`;
  const html = groups.reverse().map((g, i) => {
    if (g.q === null) return `<section class="line">${g.chips.join('')}</section>`;
    const canEdit = f.status !== 'done', from = g.from ?? null, theme = Math.floor(g.q / 5);
    const strays = g.strays.size ? `<p>Левые нажатия: ${[...g.strays].map(([seat, n]) => esc(shortName(f, seat)) + (n > 1 ? ` ×${n}` : '')).join(', ')}</p>` : '';
    const move = canEdit && f.answers.some((a) => a.q === g.q) ? `<label>Это был вопрос <select data-q="${g.q}">${[...Array(size(f)).keys()].map((q) => `<option value="${q}" ${q === g.q ? 'selected' : ''}>${label(q)}</option>`).join('')}</select></label>` : '';
    const shift = canEdit && from !== null ? `<span class="shift">Этот вопрос и все после него: <button data-act="shift" data-by="-1" data-from="${from}" ${g.q ? '' : 'disabled'}>${icon('prev')}на один раньше</button>
      <button data-act="shift" data-by="1" data-from="${from}">на один позже${icon('next')}</button></span>` : '';
    return `<section class="${groups[i - 1] && Math.floor(groups[i - 1].q / 5) === theme ? '' : 'new-theme'}"><details data-log="${g.q}" ${logOpen.has(g.q) ? 'open' : ''}><summary class="line"><span class="at">Тема ${theme + 1}</span><b class="worth">${VALUES[g.q % 5]}</b>
      <span class="chips">${g.chips.join('')}</span><span class="fix">${canEdit ? 'исправить' : 'подробнее'}</span></summary><div class="more">${g.more.join('')}${strays}${move || shift ? `<div class="repair">${move}${shift}</div>` : ''}</div></details></section>`;
  }).join('');
  const strays = [...f.strays].reverse().map((a) => `<li ${seatStyle(a.seat)}><span class="chip">${esc(f.seats[a.seat])}</span><small>${label(a.q)}</small>${signButtons(a, esc(f.seats[a.seat]))}</li>`).join('');
  return `<details class="whole" ${logHtml.whole ? 'open' : ''}><summary>Журнал</summary><div class="journal">${html || '<p class="hint">Пока пусто.</p>'}</div>
    ${strays ? `<details class="strays" ${logHtml.open ? 'open' : ''}><summary>Левые нажатия: ${f.strays.length}. Если какое-то было ответом, отметьте его</summary><ol>${strays}</ol></details>` : ''}</details>`;
}

// One column in the order of events: words in the font of the app, buttons and equipment in monospace.
// A line stays the same element while it is shown, so it can be selected and copied during the game.
const drawn = new Map();  // line -> its element
function drawLog() {
  const el = $('#simlog'), f = room.fight || F(), level = { say: 1, key: 2, tech: 3 };
  if (!el) return;
  // Most redraws of the page bring nothing new here, and this one is expensive.
  const latest = room.lines[0], state = [room.lines.slice(0, 4).map((x) => x.text), room.options.log, room.playing && room.waiting, f.seats].join('|');
  if (drawLog.el === el && drawLog.latest === latest && drawLog.state === state) return;
  Object.assign(drawLog, { el, latest, state });
  const name = (seat) => `<i class="seat-no" ${seatStyle(seat)}>P${seat + 1}</i> ${esc(shortName(f, seat))}`;
  const html = (x) => {
    if (x.who === 'voice') return `<b aria-label="Kirjuri вслух">🤖:</b> ${esc(x.text)}`;
    if (x.kind === 'say') return `${x.who === 'host' ? '<b>Ведущий:</b> ' : x.who === null ? '' : `<b>${name(x.who)}:</b> `}${esc(x.text)}`;
    if (x.who === 'host' || x.who === 'app') return `Ведущий нажал <kbd>${x.text}</kbd>${x.seat === undefined ? '' : ` ${name(x.seat)}`}`;
    return x.who === null ? esc(x.text) : `Нажата кнопка ${name(x.who)}, ${esc(x.text)}`;
  };
  const lines = room.lines.filter((x) => level[x.kind] <= room.options.log).reverse();
  if (!lines.length) lines.push(drawLog.none ??= { kind: 'note', text: 'Здесь появится разговор за столом и нажатия кнопок' });
  if (room.playing && room.waiting) lines.push(drawLog.waits ??= { kind: 'waits', text: 'Игра ждёт тебя' });
  // Where the last line is on the screen now, also in the middle of a move
  const anchor = [...drawn.values()].findLast((n) => n.parentNode === el && !/note|waits/.test(n.className)), from = anchor?.getBoundingClientRect().top;
  for (const a of drawLog.moves || []) a.cancel();
  drawLog.moves = [];
  const wanted = new Set(lines), atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 6;
  for (const [x, node] of drawn) if (!wanted.has(x) || node.parentNode !== el) { node.remove(); drawn.delete(x); }
  let next = el.firstChild;
  for (const x of lines) {
    let node = drawn.get(x);
    if (!node) {
      drawn.set(x, node = document.createElement('div'));
      node.className = { say: 'words', key: 'event', tech: 'event' }[x.kind] || x.kind;
    }
    const text = /note|waits/.test(x.kind) ? x.text : html(x);
    if (node.html !== text) node.innerHTML = node.html = text;
    if (node === next) next = next.nextSibling; else el.insertBefore(node, next);
  }
  const selection = getSelection(), selecting = !selection.isCollapsed && el.contains(selection.anchorNode);
  if (!atEnd || selecting) return;
  el.scrollTop = el.scrollHeight;
  const by = anchor?.isConnected && !still.matches ? from - anchor.getBoundingClientRect().top : 0;
  if (Math.abs(by) < 1 || Math.abs(by) > el.clientHeight) return;
  drawLog.moves = [...el.children].slice(-25).map((n) => n.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: 350, easing: 'cubic-bezier(.2,.8,.2,1)' }));
}

// What each choice of the emulation means, shown on hover.
let simHelp = false;
const MARKS = [
  ['auto', 'Автоматическое демо', 'Эмулятор играет за всех: и за ведущего с игроками, и за того, кто ведёт счёт. Он сам нажимает «Верно», «Неверно» и остальные кнопки. Нажатия видно на экране.'],
  ['me', 'Ты нажимаешь', 'Счёт ведёшь ты, а игра не ждёт, как в настоящем бою. Ведущий читает дальше, и следующий игрок может нажать раньше, чем ты отметишь ответ. После боя видно, что отмечено неверно.'],
  ['wait', 'Ты нажимаешь с паузой', 'Счёт ведёшь ты. После каждого ответа игра останавливается и ждёт твоей отметки. Удобно, чтобы освоиться с кнопками.'],
];
const SIM_TIPS = {
  from: { start: 'Все рассаживаются и пробуют кнопки, потом первая тема.', first: 'Кнопки уже проверены, ведущий объявляет первую тему.', middle: 'Половина тем сыграна, идёт третий вопрос следующей.', theme: 'Тема только что закончилась, сейчас ведущий объявит новую.', last: 'Осталось два вопроса, за 40 и за 50.' },
  loop: { theme: 'Последний вопрос темы, напоминание о счёте, новая тема и её первый вопрос. Потом сначала.', oops: 'На каждом вопросе кто-нибудь нажимает случайно и говорит: «Ой».', many: 'На каждом вопросе несколько игроков нажимают почти одновременно.', timeout: 'Никто не нажимает, и время кончается. Каждый вопрос начинается за 3 секунды до конца отсчёта. Следующий вопрос сам или по кнопке, как настроено в приложении.' },
  speed: { slow: 'Говорят как в жизни, но перед каждой кнопкой ведущий ждёт около трёх секунд: видно, что он нажал и что изменилось.', 1: 'Как в жизни.', 3: 'Втрое быстрее, без озвучки.', 10: 'В десять раз быстрее, без озвучки. Удобно, чтобы дойти до конца боя.' },
  sound: { yes: 'Ведущий читает вопросы вслух, игроки отвечают, база пищит: старт, номер игрока и последние секунды отсчёта. Только при скорости ×1.', no: 'Разговор только в журнале, база молчит. «Имя вслух» и «Счёт» в приложении работают отдельно.' },
  wrong: { none: 'Все отвечают верно.', few: 'Ошибаются редко.', usual: 'Кто-то играет сильнее, кто-то слабее, на дорогих вопросах ошибаются чаще.', many: 'Большинство ответов неверные.', all: 'Верно не отвечает никто.' },
  strays: { none: 'Никто не нажимает случайно и не пробует кнопки перед боем.', few: 'Примерно раз в минуту кто-нибудь нажимает случайно.', many: 'Примерно раз в 20 секунд, иногда несколько раз подряд.' },
  marks: { auto: 'Всё нажимает эмулятор, ты смотришь.', me: 'Ответы отмечаешь ты, игра не ждёт. Ждёт только перехода к следующему вопросу, если он не автоматический, и новой темы.', wait: 'Ответы отмечаешь ты, игра ждёт каждой отметки.' },
  log: { 1: 'Только то, что говорят ведущий и игроки, и что Kirjuri произносит вслух: 🤖.', 2: 'Ещё и нажатия: «Старт» и «Сброс» ведущего, кнопки игроков, кто на сколько опоздал, отметки в Kirjuri.', 3: 'Ещё и то, что делает база: таймер, кто первый, когда освободилась.' },
};
// All the words lie in one place and one is visible, so the button does not change its size.
const oneOf = (words, now) => `<span class="one-of">${words.map((w, i) => `<span class="${i === now ? 'now' : ''}">${w}</span>`).join('')}</span>`;
function simHtml() {
  const o = room.options, on = room.tasks.length > 0, page = view === 'fights' || view === 'results';  // the pages have a desk of their own, in the same place
  const group = (k, label, items, more = '') => `<div class="swap by-${k}" role="group" aria-label="${label}"><span>${label}</span>${items.map(([v, t]) =>
    `<button data-act="sim-set" data-k="${k}" data-v="${v}" data-tip="${SIM_TIPS[k][v]}" aria-pressed="${String(o[k]) === String(v)}">${t}</button>`).join('')}${more}</div>`;
  let report = '';
  if (room.finished && room.fight === F()) {
    const { rows, score } = check(), f = F();
    report = `<div class="report"><b>${rows.length ? `Расхождений с тем, что было в комнате: ${rows.length}` : 'Всё отмечено верно'}</b>
      <p class="hint">Правильный счёт: ${room.seats.map((s) => `${esc(f.seats[s])} ${num(score[s])}`).join(', ')}</p>
      ${rows.length ? `<ul>${rows.map((x) => `<li>${esc(f.seats[x.a.seat])}, тема ${Math.floor(x.t.q / 5) + 1}, ${x.value}: было «${RESULT[x.t.result]}», отмечено «${RESULT[x.mine]}»${x.a.q !== x.t.q ? `, записано в тему ${Math.floor(x.a.q / 5) + 1}, ${x.a.value}` : ''}</li>`).join('')}</ul>` : ''}</div>`;
  }
  return `<div class="controls"><div class="remote"><p><button class="${on && room.playing ? '' : 'primary'}" data-act="sim-play" ${page && !on && !canRun() ? 'disabled' : ''}>${oneOf(['Запустить', 'Пауза', 'Продолжить'], !on || room.ready ? 0 : room.playing ? 1 : 2)} <kbd>P</kbd></button>
      <button data-act="sim-new" ${on ? '' : 'disabled'}>Заново</button></p>
      <div class="desks"><div class="opts ${page ? 'off' : ''}"><div class="swap from" role="group" aria-label="Начать с"><span>Начать с</span>${[['start', 'начала'], ['first', '1-го вопроса'], ['middle', 'середины'], ['theme', 'новой темы'], ['last', '2 последних']].map(([v, t]) =>
        `<button data-act="sim-from" data-v="${v}" data-tip="${SIM_TIPS.from[v]}" aria-pressed="${!room.loop && room.from === v}">${t}</button>`).join('')}</div>
      <div class="swap by-loop" role="group" aria-label="Ситуации"><span>Ситуации</span>${[['oops', 'нажатие по ошибке'], ['many', 'несколько сразу'], ['timeout', 'время вышло'], ['theme', 'конец темы']].map(([v, t]) =>
        `<button data-act="sim-loop" data-v="${v}" data-tip="${SIM_TIPS.loop[v]}" aria-pressed="${room.loop === v}">${t}</button>`).join('')}</div>
      ${group('speed', 'Скорость', [['slow', 'не спеша'], [1, '×1'], [3, '×3'], [10, '×10']])}
      <div class="swap" role="group" aria-label="Отсчёт"><span>Отсчёт</span><button data-act="sim-time" data-by="-1000" aria-label="На секунду меньше" data-tip="На секунду меньше. Как в настройках базы: от 3 до 60 секунд." ${app.base.limit <= 3000 ? 'disabled' : ''}>−</button><output>${app.base.limit / 1000} с</output><button data-act="sim-time" data-by="1000" aria-label="На секунду больше" data-tip="На секунду больше. Как в настройках базы: от 3 до 60 секунд." ${app.base.limit >= 60000 ? 'disabled' : ''}>+</button></div>
      ${group('sound', 'Озвучка, при ×1', [['yes', 'да'], ['no', 'нет']])}
      ${group('strays', 'Левые нажатия', [['none', 'нет'], ['few', 'мало'], ['many', 'много']])}
      ${group('wrong', 'Неверные ответы', [['none', 'нет'], ['few', 'мало'], ['usual', 'обычно'], ['many', 'много'], ['all', 'все']])}
      ${group('marks', 'Режим', MARKS.map(([v, t]) => [v, t]), `<button class="help" data-act="sim-help" aria-label="Что значат режимы" aria-expanded="${simHelp}">?</button>
        <dl class="helpbox ${simHelp ? 'open' : ''}">${MARKS.map(([, t, about]) => `<dt>${t}</dt><dd>${about}</dd>`).join('')}</dl>`)}
      ${group('log', 'Журнал', [[1, 'реплики'], [2, '+ кнопки'], [3, 'всё']])}</div>
      <div class="opts evening ${page ? '' : 'off'}">${eveningHtml()}</div></div></div>
      <div class="say" id="simlog" aria-live="off"></div></div>${report}`;
}

// Makes the children of `el` equal to those of `to` without replacing elements that can stay:
// a replaced button would lose the mouse and the keyboard for a moment and flicker.
function sync(el, to) {
  const now = [...el.childNodes], next = [...to.childNodes];
  next.forEach((b, i) => {
    const a = now[i];
    if (!a) return el.append(b);
    if (a.nodeName !== b.nodeName) return a.replaceWith(b);
    if (b.nodeType !== 1) { if (a.data !== b.data) a.data = b.data; return; }
    for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && !name.startsWith('data-was')) a.removeAttribute(name);
    for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
    if (b.id !== 'simlog') sync(a, b);  // it is drawn line by line
  });
  now.slice(next.length).forEach((a) => a.remove());
}

// Only the parts that changed are replaced, so clicks and open lists survive the running game.
function part(id, html) {
  const el = $(id);
  if (el.html === html || (id === '#log' && el.contains(document.activeElement) && document.activeElement.tagName === 'SELECT')) return;
  const cell = el.contains(document.activeElement) && document.activeElement.matches('.c') ? { ...document.activeElement.dataset } : null;
  el.html = html;
  if (/^#(floor|fhead|seats|sim|nav|links)$/.test(id)) {
    const fresh = document.createElement('div');
    fresh.innerHTML = html;
    sync(el, fresh);
  } else el.innerHTML = html;
  if (cell) focusCell(+cell.q, +cell.seat);
}

const focusCell = (q, seat) => $(`.c[data-q="${q}"][data-seat="${seat}"]`)?.focus();

// Keys while a cell of the table is chosen. Returns false if the key is not for the table.
function tableKey(code) {
  const f = F(), at = document.activeElement?.matches('.c') ? document.activeElement : null;
  const seats = [0, 1, 2, 3].filter((i) => f.seats[i]);
  if (!at) {
    if (code !== 'ArrowDown') return false;
    focusCell(Math.min(f.q, size(f) - 1), target(f)?.seat ?? seats[0]);
    return true;
  }
  const q = +at.dataset.q, seat = +at.dataset.seat, row = seats.indexOf(seat), step = perRow(f) * 5, last = size(f) - 1;
  const go = { ArrowLeft: [q - 1, seat], ArrowRight: [q + 1, seat],
    ArrowUp: row ? [q, seats[row - 1]] : [q - step, seats.at(-1)],
    ArrowDown: row < seats.length - 1 ? [q, seats[row + 1]] : [Math.floor(q / step) < Math.floor(last / step) ? Math.min(q + step, last) : q + step, seats[0]] }[code];
  const result = { Equal: 'ok', NumpadAdd: 'ok', Minus: 'no', NumpadSubtract: 'no', KeyM: 'maybe', Digit0: 'void', Numpad0: 'void', Delete: 'void', Backspace: 'void' }[code];
  if (code === 'ArrowUp' && !row && q < step) at.blur();  // back to the big buttons
  else if (go) focusCell(...go);
  else if (result) setResult(q, seat, result);
  else if (code === 'Escape') at.blur();
  else return false;
  return true;
}

let mainHtml = null;
function setMain(html) {
  if (html === mainHtml) return;  // what is being typed survives the events of the base
  mainHtml = html;
  $('#main').innerHTML = html;
}

const TIPS = {
  sheet: 'Пока не работает. После каждого боя приложение будет само записывать результаты в таблицу Google.',
  undo: 'Отменить последнее действие: отметку, исправление или переход. Можно нажать несколько раз.',
  cut: 'Вопрос не считается ни для кого: все плюсы и минусы за него убираются. Например, если вопрос оказался с ошибкой.',
  edit: 'Исправить имена игроков, номер боя или записать, какие темы играли.',
  next: ['Выключено. Когда отсчёт закончился, вопрос остаётся. К следующему переходите сами: Enter или Shift + →. Нажмите, чтобы переходил сам.', 'Когда отсчёт закончился, текущим сразу становится следующий вопрос. Нажмите, чтобы переходить самому.'],
};
$('#dlg-fix form').addEventListener('submit', (e) => { if (e.submitter?.value === 'ok') { fixing = F(); undo = []; render(); } });
function renderFight() {
  const f = F();
  if (!$('#floor')) setMain(`<div id="floor"></div><div class="seats" id="seats"></div><div id="board"></div><div id="stats"></div><section class="log" id="log"></section>`);
  watchScore(f);
  const now = target(f), id = now ? `${now.id} ${now.again} ${onlyTried(f)}` : `${mode(f)} ${f.q}`;
  if (now?.id !== lastTarget || f.q >= size(f) && !now) onQuestion = false;  // somebody has just pressed
  lastTarget = now?.id;
  if (id !== targetId) {
    targetId = id;
    targetAt = performance.now();
    choice = usual(f);
    if (now && document.activeElement !== document.body) document.activeElement?.matches('button') && document.activeElement.blur();
  }
  if (SIM) { part('#sim', simHtml()); drawLog(); }
  const small = (act, text, key = '') => `<button class="quiet" data-act="${act}" data-tip="${TIPS[act]}" aria-label="${text}" ${act === 'undo' && !undo.length ? 'disabled' : ''}>${icon(act)}<span>${text}</span>${key && ` <kbd>${key}</kbd>`}</button>`;
  part('#fhead', `${navHtml(f)}${f.status === 'done' ? (fixing === f ? small('undo', 'Отменить', 'U') : '') : small('edit', 'Имена, номер и темы')
    + (f.log.length ? small('undo', 'Отменить', 'U') + small('cut', 'Снять вопрос', 'X') : '')}${doubtHtml(f)}`);  // the fight is finished from the bar, after the last question
  noticeMove(f);
  const said = app.base.state === 'running' && !still.matches ? $('.floor .said') : null, left = said && copyOf(said);
  part('#floor', floorHtml(f));
  if (left) giveWay(left);
  part('#seats', seatsHtml(f));
  part('#board', boardHtml(f));
  roll(f);
  turn(f);
  part('#stats', statsHtml(f));
  part('#log', logHtml(f));
  showClock();
}
// Another question: its value slides over, the next one comes from the right. In a wide window there are all five instead, and the mark moves (.tape).
const turned = { f: null, q: null, byHand: false, light: null };
function turn(f) {
  const el = $('.floor .where'), q = el ? +el.dataset.shown : null, { f: before, q: was } = turned;
  if (q === null) return;  // not on the screen now
  Object.assign(turned, { f, q, byHand: false });
  if (before === f && was === q) return;
  delete el.querySelector('.num i').dataset.was;
  delete $('.theme .num i').dataset.was;
  turned.light?.cancel();
  if (before !== f) return;
  slide(el, was, q);
  // The arrow of that direction lights up for a moment, whoever has changed the question.
  const lit = { boxShadow: '0 0 0 3px #f0f3ea', filter: 'brightness(1.45)' };
  turned.light = el.querySelector(`[data-by="${q > was ? 1 : -1}"]`).animate([lit, { ...lit, offset: 0.5 }, {}], { id: 'turn', duration: 900, easing: 'ease-out' });
}
// Another theme: all five values leave to the left and the same five come from the right; back, the other way round.
// The leaving row is a copy above the page, so drawing the page again does not disturb it.
function newRow(tape, at, ahead) {
  $('#old-row')?.remove();
  tape.getAnimations({ subtree: true }).forEach((x) => (x.id === 'row' ? x.cancel() : x.finish()));  // the mark does not run along the new row
  if (still.matches || !tape.offsetWidth) return;
  const r = tape.getBoundingClientRect(), old = document.createElement('div'), copy = tape.cloneNode(true);
  copy.style.setProperty('--at', at);
  copy.querySelectorAll('u').forEach((u, i) => { u.className = i === at ? 'now' : ''; u.removeAttribute('data-act'); });
  Object.assign(old, { id: 'old-row', className: 'where' });
  old.setAttribute('aria-hidden', 'true');
  old.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px`;
  old.append(copy);
  document.body.append(old);
  const side = (n) => ({ transform: `translateX(${n}%)`, clipPath: `inset(0 ${Math.max(0, n)}% 0 ${Math.max(0, -n)}%)` });  // only what is inside the strip is seen
  const how = { id: 'row', duration: 450, easing: 'cubic-bezier(.3,.7,.2,1)' }, to = ahead ? 100 : -100;
  tape.animate([side(to), side(0)], how);
  copy.animate([side(0), side(-to)], { ...how, fill: 'forwards' }).onfinish = () => old.remove();
}
// START: the text goes out and the first digit comes up in its place. The text that goes out is a copy above the page;
// the next drawing of the panel removes it, so a name is never covered.
function copyOf(el) {
  const { left, top, width } = el.getBoundingClientRect(), { color, fontSize, fontWeight, lineHeight } = getComputedStyle(el), copy = el.cloneNode(true);
  Object.assign(copy.style, { left: `${left}px`, top: `${top}px`, width: `${Math.ceil(width) + 1}px`, color, fontSize, fontWeight, lineHeight });
  copy.className = 'old-text';
  copy.setAttribute('aria-hidden', 'true');
  return copy;
}
function giveWay(copy) {
  $('.floor').append(copy);
  copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 100, fill: 'forwards' }).onfinish = () => copy.remove();
  $('#clock')?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1 }], 200);
}
// Shows the way from one value to another.
function slide(el, was, q) {
  if (still.matches) return;
  const num = el.querySelector('.num i'), theme = $('.theme .num i'), tape = el.querySelector('.tape');
  if (was % 5 !== q % 5 && num.offsetWidth) {
    num.toggleAttribute('data-was-ahead', q < was);  // back: the old one leaves to the right
    rollFrom(num, VALUES[was % 5]);
  }
  if (themeName(was) !== themeName(q)) {
    theme.toggleAttribute('data-was-ahead', q < was);
    rollFrom(theme, themeName(was));
    newRow(tape, was % 5, q > was);
  }
}
// A changed score rolls over like a counter: the old number goes up, the new one comes from below.
const still = matchMedia('(prefers-reduced-motion: reduce)');
function rollFrom(el, was) {
  delete el.dataset.was;
  void el.offsetWidth;  // begins again if it is still rolling
  el.dataset.was = was;
  el.onanimationend = () => { delete el.dataset.was; };
}
const rolled = { f: null, seen: {} };
function roll(f) {
  if (rolled.f !== f) {
    Object.assign(rolled, { f, seen: {} });
    for (const b of document.querySelectorAll('[data-was]')) delete b.dataset.was;
  }
  for (const id of ['#seats', '#board']) {
    const all = [...document.querySelectorAll(`${id} .s b`)], was = rolled.seen[id];
    rolled.seen[id] = all.map((b) => b.textContent);
    if (still.matches || was?.length !== all.length) continue;
    all.forEach((b, i) => {
      if (b.textContent === was[i]) return;
      rollFrom(b, was[i]);
    });
  }
}
let ticked = null;  // the second shown last
function showClock() {
  const rings = zeroOn(F());
  if (!rings && $('.floor.zero') || !firstHalf(F()) && $('.floor .later')) return render();
  const el = rings || app.base.state === 'running' ? $('#clock') : null;
  if (!el) return void (ticked = null);
  const n = rings ? '0' : String(Math.max(1, Math.ceil(app.base.left / 1000)));
  if (el.textContent === n) return;
  if (!el.firstElementChild) el.innerHTML = '<i class="num"><i></i></i>';
  const digit = el.querySelector('.num i');
  digit.textContent = n;
  if (ticked !== null && ticked !== n && !still.matches) rollFrom(digit, ticked);
  ticked = n;
}

// ---- The form: the names and number of this fight ----
function setupHtml() {
  const f = F(), names = [...new Set([...present(), ...absent(), ...f.seats])].filter(Boolean).sort(byName);
  const picks = f.seats.map((p, i) => `<label class="pick" ${seatStyle(i)}>P${i + 1}<input name="p${i}" value="${esc(p)}" list="names" autocomplete="off" placeholder="—"></label>`).join('');
  return `<form class="next" id="lineup"><div class="head"><h2>Бой ${f.n}: имена, номер и темы</h2></div>
      <div class="picks">${picks}</div><datalist id="names">${names.map((n) => `<option>${esc(n)}</option>`).join('')}</datalist>
      <div class="go"><label>Номер боя <input name="n" type="number" min="1" max="99" required value="${f.n}"></label>
        </div>${packForm(f)}<div class="go"><button class="primary">Сохранить</button>
        <button type="button" class="quiet" data-act="cancel">Отмена</button>
        ${f.answers.length ? '<button type="button" class="quiet" data-act="another">Закончить этот бой и начать новый</button>' : ''}</div></form>
    ${SIM ? '' : '<p class="hint foot"><a href="?sim">Попробовать с эмуляцией</a>, без базы. Бои в эмуляции не сохраняются.</p>'}`;
}
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'lineup') return;
  e.preventDefault();
  const d = new FormData(e.target), f = F(), n = +d.get('n');
  const seats = [0, 1, 2, 3].map((i) => tidy(d.get(`p${i}`))), named = seats.filter(Boolean);
  if (!named.length) return toast('Нужен хотя бы один игрок');
  const twin = named.find((p, i) => named.some((x, k) => k < i && sameName(x, p)));
  if (twin) return toast(`Два игрока записаны одинаково: ${twin}. Добавьте одному фамилию или букву, чтобы их различать.`);
  if (T.fights.some((x) => x !== f && x.n === n)) return toast(`Бой ${n} уже есть`);
  const lost = f.seats.find((p, i) => p && !seats[i] && f.log.some((x) => x.seat === i));
  if (lost) return toast(`У игрока уже есть нажатия: ${lost}`);
  const was = f.seats;
  Object.assign(f, { n, seats, packs: packsFrom(d, f) });
  replay(f);
  corrected(was, seats);
  named.forEach(come);
  Object.assign(T, { next: null, sample: false });
  view = 'fight';
  editing = false;
  render();
});

function render() {
  if (view !== 'fight' || fixing !== F()) fixing = null;
  if (app.second || room.skipping) return;
  writeAddress();
  settle();
  recordThemes(F());
  renderTop();
  $('#main').dataset.view = view;
  if (view === 'fight') renderFight();
  else {
    if (SIM) part('#sim', simHtml());
    part('#fhead', navHtml(F()));
    if (view === 'setup') setMain(setupHtml()); else { if (!$('#page')) setMain('<div id="page"></div>'); renderPage($('#page')); }
  }
  store();
}

// ---- Events ----
function act(b) {
  ACTIONS[b.dataset.act](b.dataset);
  render();
}
// Marks and buzzers react to the press itself, not to its release.
document.addEventListener('pointerdown', (e) => {
  if (onQuestion && !e.target.closest('.where')) { onQuestion = false; render(); }
  if (simHelp && !e.target.closest('.emu .help, .helpbox')) { simHelp = false; render(); }
  const b = e.target.closest('[data-fast]');
  if (b && e.button === 0) act(b);
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  if (e.detail > 0) b.blur();  // after a mouse click Space and Enter must not press it again
  if (!(b.hasAttribute('data-fast') && e.detail > 0)) act(b);
  if (b.closest('#fhead') && (b.dataset.act !== 'undo' || b.disabled) || b.dataset.act === 'score') b.blur();  // Enter and Space belong to the big buttons
});
document.addEventListener('toggle', (e) => {
  const q = e.target.dataset.log;
  if (q !== undefined) return void (e.target.open ? logOpen.add(+q) : logOpen.delete(+q));
  if (e.target.matches('.whole')) return void (logHtml.whole = e.target.open);
  (e.target.closest('#log') ? logHtml : simHtml).open = e.target.open; }, true);

document.addEventListener('change', (e) => {
  const d = e.target.dataset;
  if (d.q) {
    e.target.blur();
    moveQuestion(+d.q, +e.target.value);
  } else return;
  render();
});

// e.code is the key's position, so the keys work with the Russian layout too.
const KEYS = {
  KeyS: ACTIONS.start, KeyR: ACTIONS.reset, KeyY: () => mark('ok'), KeyN: () => mark('no'), KeyM: () => mark('maybe'), Digit0: ACTIONS.reset, Escape: ACTIONS.reset,
  ArrowLeft: () => moveChoice(-1), ArrowRight: () => moveChoice(1), Enter: confirmChoice, NumpadEnter: confirmChoice, Space: confirmChoice,
  Equal: () => mark('ok'), NumpadAdd: () => mark('ok'), Minus: () => mark('no'), NumpadSubtract: () => mark('no'),
  KeyU: ACTIONS.undo, KeyX: ACTIONS.cut, KeyC: ACTIONS.score, KeyP: () => SIM && ACTIONS['sim-play'](),
};
// Plus and minus are the exception: they go by the character, because a Finnish keyboard has
// "+" where an English or Russian one has "-".
function keyOf(e) {
  if (e.key === '+' || e.key === '=') return 'Equal';
  if (e.key === '-' || e.key === '_') return 'Minus';
  return e.key && /^(Equal|Minus)$/.test(e.code) ? '' : e.code;
}
// As in vim: h j k l are the arrows, by their place on the keyboard, so in any layout.
const HJKL = { KeyH: 'ArrowLeft', KeyJ: 'ArrowDown', KeyK: 'ArrowUp', KeyL: 'ArrowRight' };
document.addEventListener('keydown', (e) => {
  let code = keyOf(e);
  const f = F(), typing = /INPUT|SELECT|TEXTAREA|SUMMARY/.test(e.target.tagName) || document.querySelector('dialog[open]');
  if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey) code = HJKL[code] || code;
  if (view === 'fight' && !typing && code === 'KeyZ' && (e.metaKey || e.ctrlKey) && !e.shiftKey) {
    e.preventDefault();
    ACTIONS.undo();
    return render();
  }
  if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && topKey(code)) {
    e.preventDefault();
    return render();
  }
  if (view === 'fight' && !typing && f && f.status !== 'done' && e.shiftKey && /^Arrow(Left|Right)$/.test(code)) {
    e.preventDefault();
    ACTIONS.step({ by: code === 'ArrowRight' ? 1 : -1 });
    return render();
  }
  if (view === 'fight' && !typing && f && f.status !== 'done' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && !(/Enter|Space/.test(code) && e.target.closest?.('button')) && questionKey(code)) {
    e.preventDefault();
    return render();
  }
  if (view === 'fight' && !typing && f && f.status !== 'done' && !e.metaKey && !e.ctrlKey && !e.altKey &&
      !(/Enter$/.test(code) && e.target.closest?.('button')) && tableKey(code)) {
    e.preventDefault();
    return render();
  }
  if (/^(Space|Enter)$/.test(code) && e.target.closest?.('button')) return;  // a button chosen with Tab
  // On the other pages the browser scrolls by the arrows itself, but not by letters.
  if (view !== 'fight' && !typing && HJKL[e.code] && /Up|Down/.test(code) && !e.metaKey && !e.ctrlKey && !e.altKey) return scrollBy(0, code === 'ArrowDown' ? 60 : -60);
  if (view !== 'fight' || typing || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  const n = /^(Digit|Numpad)[1-5]$/.test(code) ? code.at(-1) - 1 : -1;
  // Shift + digit is the button of a player, only in the emulation.
  const run = n >= 0 ? () => (e.shiftKey ? SIM && n < 4 && app.base.press(n) : pressButton(n)) : KEYS[code] || KEYS[code.replace('Numpad', 'Digit')];
  if (!run) return;
  if (!f || f.status === 'done' && !(fixing === f && code === 'KeyU')) return;
  e.preventDefault();
  run();
  render();
});

// Virtual time: 20 ms steps, so high speed does not change the outcome.
function advance(ms) {
  for (const end = clock + ms; clock < end;) {
    if (room.playing && room.waiting) return;  // everything stands still until the press is dealt with
    clock = Math.min(end, clock + 20);
    app.base.tick();
    room.countdown();
    if (room.playing) room.tick();
    if (room.again) return ACTIONS['sim-new']();
  }
}
let lastTick = performance.now();
// Another number of themes may fit side by side now.
addEventListener('resize', () => { if (view === 'fight') render(); });
setInterval(() => {
  const now = performance.now(), dt = Math.min(now - lastTick, 200);
  lastTick = now;
  if (room.tasks.length && !room.playing) return;  // paused: the base's timers stop too
  advance(dt * (room.playing ? room.rate : 1));
  showClock();
}, 40);
$('#emulator').hidden = !SIM;
restore();
if (/^#(fights|results)/.test(location.hash)) beginEvening();
readAddress();
// Two tabs would overwrite each other's fights.
if (!SIM && navigator.locks) {
  navigator.locks.request('kirjuri', { ifAvailable: true }, (lock) => {
    if (lock) return new Promise(() => {});
    mayStore = false;
    app.second = true;
    document.body.innerHTML = '<main><h1>Kirjuri уже открыт в другой вкладке</h1><p>Закройте её или продолжайте там.</p></main>';
    return null;
  });
}
render();
