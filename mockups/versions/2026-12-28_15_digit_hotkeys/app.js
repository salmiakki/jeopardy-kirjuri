// Clickable mockup: everything lives in memory, nothing is saved or sent.
'use strict';

const VALUES = [10, 20, 30, 40, 50], USUAL_THEMES = 6, MAX_THEMES = 20, TIMER_MS = 10000;
const SEAT = [['--p1', '#fff'], ['--p2', '#07131f'], ['--p3', '#1a1600'], ['--p4', '#fff']];
const RESULT = { ok: 'верно', no: 'неверно', maybe: 'пока минус', void: 'левое нажатие', '': 'ещё не отмечено' };
const EMOJI = ['🎉', '🎆', '🌲', '✨'];

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const num = (n) => String(n).replace('-', '−');
const seatStyle = (i) => `style="--pc:var(${SEAT[i][0]});--pt:${SEAT[i][1]}"`;
const plural = (n, one, few, many) =>
  n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;

// ---- Sample data: tournament 51, fights 1-3 as in the sheet, fight 4 in progress ----
let nextId = 1;
const answer = (q, value, seat, result, ms, falseStart = false) => ({ id: nextId++, q, value, seat, result, ms, falseStart });
const fight = (...seats) => ({ seats, answers: [], q: 0, cut: [], status: 'new', themes: USUAL_THEMES,
  log: [], marks: {}, moved: {}, at: {}, final: {}, journal: [], from: 0, strays: [], soft: null, fresh: null, started: false });
const size = (f) => f.themes * VALUES.length;  // questions in the fight
// Themes that cannot be removed: already played or being played now.
const usedThemes = (f) => Math.max(1, Math.ceil(f.q / 5), ...f.answers.map((a) => Math.floor((a.q ?? 0) / 5) + 1));

function played(seats, counts) {
  const f = { ...fight(...seats), status: 'done', q: USUAL_THEMES * VALUES.length };
  counts.forEach(([right, wrong], seat) => {
    right.forEach((n, v) => { for (let i = 0; i < n; i++) f.answers.push(answer(null, VALUES[v], seat, 'ok')); });
    wrong.forEach((n, v) => { for (let i = 0; i < n; i++) f.answers.push(answer(null, VALUES[v], seat, 'no')); });
  });
  return f;
}

const [LITTLE_MY, MOOMINMAMMA, SNUFKIN, MOOMINPAPPA, MOOMIN, TOO_TICKY, SNORKMAIDEN, SNIFF] = ['Малышка Мю', 'Муми-мама', 'Снусмумрик',
  'Муми-папа', 'Муми-тролль', 'Туу-тикки', 'Фрёкен Снорк', 'Снифф'];
const live = fight(SNUFKIN, LITTLE_MY, MOOMIN, SNORKMAIDEN);
let T = {
  name: 'Турнир 51 (27.12.2026)',
  players: [LITTLE_MY, MOOMINMAMMA, SNUFKIN, MOOMINPAPPA, MOOMIN, TOO_TICKY, SNORKMAIDEN, SNIFF],
  fights: [
    played([MOOMINPAPPA, SNUFKIN, LITTLE_MY, MOOMINMAMMA], [[[5, 3, 2], [1, 2, 1]], [[0, 0, 1, 1], [0, 1]], [[], []], [[1, 1], [0, 0, 0, 1, 1]]]),
    played([TOO_TICKY, SNIFF, MOOMIN, SNORKMAIDEN], [[[3, 3, 3, 2, 2], [1]], [[0, 1, 1], [2]], [[2], []], [[1, 0, 0, 1], []]]),
    played([MOOMINPAPPA, TOO_TICKY, MOOMINMAMMA, SNIFF], [[[0, 2, 1], []], [[5, 4, 2], [0, 0, 0, 1]], [[], []], [[1], []]]),
    live,
  ],
  away: [TOO_TICKY],   // left, or not here yet
  since: {},     // player -> number of fights already played when they (last) arrived
  themes: USUAL_THEMES,  // for the next fight
  swap: null,    // how many players change before the next fight; null = everyone waiting
  next: null,    // hand-picked seats of the next fight; null = use the suggestion
};

// ---- State of the screen ----
let view = 'fight', current = 3, undo = [];
let linked = true, online = true, queue = 0;
const F = () => T.fights[current];
// ---- Who plays next ----
// Longest wait first; then whoever has played fewer fights in a row, then fewer fights in total.
function turn(p) {
  const n = T.fights.length, plays = T.fights.map((f) => f.seats.includes(p));
  const last = plays.lastIndexOf(true);
  let streak = 0;
  while (streak < n && plays[n - 1 - streak]) streak++;
  return { wait: streak ? 0 : n - Math.max(last + 1, T.since[p] || 0), streak, total: plays.filter(Boolean).length };
}
const present = () => T.players.filter((p) => !T.away.includes(p));
function queueOrder() {
  return present().map((p) => ({ p, ...turn(p) }))
    .sort((a, b) => (a.streak > 0) - (b.streak > 0) || b.wait - a.wait || a.streak - b.streak || a.total - b.total).map((x) => x.p);
}
// Those who are not sitting now, the longest wait first.
const lastSeats = () => T.fights.at(-1)?.seats || ['', '', '', ''];
const waiting = () => queueOrder().filter((p) => !lastSeats().includes(p));
const maxSwap = () => Math.min(4, waiting().length);

// Lets T.swap players in (null = everyone waiting). Out go the ones with the longest run of fights,
// the lower place in the last fight breaking ties. Whoever stays keeps their button.
function suggest() {
  const f = T.fights.at(-1), seats = lastSeats(), queue = waiting();
  if (!f) return seats.map(() => queue.shift() || '');
  const place = places(f), here = present();
  const out = seats.map((p, i) => ({ p, i, place: place[i], ...turn(p) })).sort((a, b) =>
    here.includes(a.p) - here.includes(b.p) || b.streak - a.streak ||
    (T.swap === null ? b.total - a.total : 0) || b.place - a.place).map((x) => x.i);
  const gone = seats.filter((p) => !here.includes(p)).length;
  const next = [...seats];
  out.slice(0, Math.max(gone, Math.min(T.swap ?? 4, queue.length))).forEach((i) => { next[i] = queue.shift() || ''; });
  return next;
}
const nextSeats = () => T.next || suggest();
const unfinished = () => T.fights.findIndex((f) => f.status !== 'done');

const stateOf = (a) => (a.maybe ? 'maybe' : a.result);
const isOpen = (a) => a.result === '';  // on the floor right now, no + or − yet

function toast(text) {
  $('#toast').textContent = text;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { $('#toast').textContent = ''; }, 2600);
}

function flush() {
  if (!online || !queue) return;
  queue = 0;
  renderTop();
}

// ---- One fight: everything is replayed from its log ----
// log:   what the base said (start, buzz, timeout) and manual changes (next, goto, cut, drop,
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
  if (!f.log.length && f.status === 'done') return;  // sample fights have answers only
  let q = 0, seenQ = 0, timed = false, closed = null;
  Object.assign(f, { answers: [], strays: [], cut: [], journal: [], from: 0, dropped: new Set(), soft: null, fresh: null, started: false });
  const seats = f.seats.filter(Boolean).length;
  const ignoreUnmarked = () => {
    for (const a of f.answers.filter(isOpen)) {
      f.strays.push(a);
      Object.assign(f.journal.find((x) => x.a === a), { a: undefined, stray: a });
    }
    f.answers = f.answers.filter((a) => !isOpen(a));
  };
  for (const [i, e] of f.log.entries()) {
    if (q !== seenQ) { seenQ = q; f.from = i; }  // where the current question begins in the log
    if (e.type === 'late') {
      const a = [f.answers.at(-1), f.soft].find((x) => x?.id === e.to);
      if (a && !a.late.some((x) => x.seat === e.seat)) a.late.push(e);
      continue;
    }
    if (e.type !== 'buzz' && !(e.type === 'drop' && e.id !== f.soft?.id)) f.soft = null;
    if (['buzz', 'timeout', 'next', 'goto', 'cut'].includes(e.type) || (e.type === 'drop' && f.answers.some((a) => a.id === e.id && isOpen(a)))) ignoreUnmarked();
    if (e.type === 'start') { f.started = timed = true; f.fresh = null; }
    else if (e.type === 'timeout') {
      if (!timed) continue;  // the question had been closed while its timer was running
      if (!f.answers.some((a) => a.slot === q)) f.journal.push({ q, text: 'никто не ответил', from: f.from });
      q++;
    }
    else if (e.type === 'next') { if (!f.moved[e.over]) q++; f.fresh = null; if (e.ended) timed = false; }
    else if (e.type === 'goto') { q = e.q; f.fresh = null; closed = null; }
    else if (e.type === 'drop') {
      f.dropped.add(e.id);
      if (f.fresh === e.id) f.fresh = null;
    }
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
  queue++;
  replay(f);
  const text = problem(f);
  if (!text) return true;
  ACTIONS.undo();
  toast(text);
  return false;
}

function setMark(f, id, result) {
  const i = f.log.findIndex((e) => e.id === id), prev = f.marks[id];
  if (i < 0) { f.answers.find((a) => a.id === id).result = result; return true; }  // sample fight
  const now = [...f.answers, ...f.strays].find((a) => a.id === id), slot = now ? now.slot : f.log[i].q;
  const other = f.answers.find((a) => a.id !== id && a.q === now?.q && a.result === 'ok');
  if (now?.moot || (result === 'ok' && prev === 'no' && other)) {
    toast(`Верный ответ на этот вопрос уже есть: ${f.seats[(other || now).seat]}`);
    return false;
  }
  const isEnd = (e) => ['start', 'timeout', 'next'].includes(e.type) || ['ok', 'no', 'maybe'].includes(f.marks[e.id]);
  const goneOn = f.log.slice(i + 1).some((e) => e.ended !== id && isEnd(e));
  const u = { f, id, prev, moved: f.moved[id], final: f.final[id] };
  undo.push(u);
  f.marks[id] = result;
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

function addMove(e, at = F().log.length) {
  const f = F();
  if (f.status === 'done') return;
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
const CHOICES = { answer: ['ok', 'no', 'reset', 'maybe'], again: ['next', 'reset'], timer: ['reset'], idle: ['prev', 'start', 'next'] };
let choice = 0;
// A second press of the same player on a question ("again") is a stray or already the next question.
const mode = (f = F()) => (target(f) ? (target(f).again ? 'again' : 'answer') : app.base.state === 'running' ? 'timer' : 'idle');
function allowed(name, f = F()) {
  return name === 'prev' ? f.q > 0 : name === 'next' ? f.q < size(f) : true;
}
const usual = (f) => ({ answer: 0, again: 1, timer: 0, idle: 1 }[mode(f)]);
function moveChoice(step) {
  const name = CHOICES[mode()][choice + step];
  if (name && allowed(name)) choice += step;
}
function confirmChoice() {
  const f = F(), name = CHOICES[mode(f)][choice];
  if (f.q >= size(f) && !target(f)) return;
  // A second Enter right after a mark must not start the timer.
  if (!target(f) && performance.now() - targetAt < 2 * GUARD_MS) return;
  if (['ok', 'no', 'maybe'].includes(name)) mark(name);
  else if (name === 'prev' || name === 'next') ACTIONS.step({ by: name === 'next' ? 1 : -1 });
  else ACTIONS[name]();
}

// Digits press the big buttons by their place, from left to right.
function pressButton(i) {
  const name = CHOICES[mode()][i];
  if (!name || !allowed(name) || document.activeElement?.matches('.c')) return;
  choice = i;
  confirmChoice();
}

// ---- What the base reports ----
const hits = [-1e9, -1e9, -1e9, -1e9];
const app = {
  lastBuzz: null, lastSeat: null, target: (f) => target(f), setMark: (...a) => { setMark(...a); render(); }, changed: () => render(),
};
app.base = new Base((e) => {
  const f = F();
  if (e.type === 'buzz') app.lastBuzz = null;  // stays so if the fight is over and the press is not recorded
  if (e.type === 'buzz' || e.type === 'late') hits[e.seat] = performance.now();
  if (f && f.status !== 'done' && f.q < size(f) && e.type !== 'reset' && !(e.seat !== undefined && !f.seats[e.seat])) {
    if (e.type === 'start') f.status = 'live';
    if (e.type !== 'late') picked = null;
    if (e.type === 'buzz') { e.id = nextId++; app.lastBuzz = e.id; app.lastSeat = e.seat; }
    if (e.type === 'late') e.to = app.lastBuzz;
    f.log.push(e);
    queue++;
    replay(f);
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

const ACTIONS = {
  view: (d) => { view = d.v; },
  start: () => {
    if (app.base.state === 'answering' && !target()) app.base.reset();  // the number is still shown, but it is dealt with
    app.base.start();
  },
  reset: () => {
    const f = F(), a = target(f);
    if (a && f.status !== 'done') {
      if (guarded()) return;
      const earlier = before(f, a);
      addMove({ type: 'drop', id: a.id });
      picked = earlier?.id ?? null;  // back to the one who was interrupted
    }
    app.base.reset();
  },
  buzz: (d) => { app.base.press(+d.seat); },
  mark: (d) => mark(d.r),
  set: (d) => {  // the same sign again takes the mark back
    const a = F().answers.find((x) => x.id === +d.id);
    setMark(F(), +d.id, a && stateOf(a) === d.r ? 'void' : d.r);
  },
  decide: (d) => setMark(F(), +d.id, d.r),
  cell: (d) => {  // empty -> - -> + -> empty: a minus changed after a discussion is one click
    const a = F().answers.findLast((x) => x.q === +d.q && x.seat === +d.seat), now = a?.result;
    const taken = F().answers.some((a) => a.q === +d.q && a.seat !== +d.seat && a.result === 'ok');
    setResult(+d.q, +d.seat, now === 'no' && (!taken || a.maybe) ? 'ok' : now && !a.moot ? 'void' : 'no');
  },
  shift: (d) => addMove({ type: 'shift', by: +d.by }, +d.from),
  pick: (d) => { picked = +d.id; },
  step: (d) => {
    const f = F(), by = +d.by;
    if (by > 0 && !target(f)) addMove({ type: 'next', over: null }); else setQuestion(f.q + by);
  },
  goto: (d) => setQuestion(+d.q),
  cut: () => { addMove({ type: 'cut' }); toast('Вопрос снят, очки за него убраны'); },
  undo: () => {
    const u = undo.pop();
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
    queue++;
    replay(u.f);
  },
  'sim-play': () => {
    if (room.tasks.length) { room.playing = !room.playing; return; }
    ACTIONS['sim-new']();
  },
  'sim-new': () => {
    picked = null;
    const f = F();
    T.fights[current] = { ...fight(...f.seats), themes: f.themes };
    undo = [];
    app.base.set('idle');
    room.begin(F());
  },
  'sim-set': (d) => { room.options[d.k] = d.k === 'speed' ? +d.v : d.v; },
  open: (d) => { if (+d.i !== current) room.clear(); current = +d.i; undo = []; picked = null; view = 'fight'; },
  finish: () => {
    F().themes = usedThemes(F());  // ended early: drop the themes nobody played
    F().status = 'done';
    replay(F());
    room.playing = false;
    queue++;
    view = 'setup';
    toast(`${current + 1} бой завершён`);
  },
  reopen: () => { F().status = 'live'; replay(F()); },
  presence: (d) => {
    const p = T.players[+d.i], back = T.away.includes(p);
    T.away = back ? T.away.filter((x) => x !== p) : [...T.away, p];
    if (back) T.since[p] = T.fights.length;
    if (T.next && !back) {
      const spare = queueOrder().filter((x) => !T.next.includes(x));
      T.next = T.next.map((x) => (x === p ? spare.shift() || '' : x));
    }
  },
  themes: (d) => {
    const step = +d.step;
    if (d.next) { T.themes = Math.max(1, Math.min(MAX_THEMES, T.themes + step)); return; }
    const f = F(), n = f.themes + step;
    if (n > MAX_THEMES) return;
    if (n < usedThemes(f)) return toast('Эту тему уже играют, убрать её нельзя');
    undo.push({ f, themes: f.themes });
    f.themes = n;
    queue++;
    replay(f);
  },
  suggest: () => { T.next = null; },
  swap: (d) => { T.swap = d.n === '' ? null : +d.n; T.next = null; },
  'start-next': () => {
    T.fights.push({ ...fight(...nextSeats()), themes: T.themes });
    T.next = T.swap = null;
    queue++;
    ACTIONS.open({ i: T.fights.length - 1 });
  },
  'edit-lineup': () => { T.next = T.fights.pop().seats; current = Math.max(0, T.fights.length - 1); queue++; view = 'setup'; },
  'open-new': () => { $('#new-players').value = T.players.join('\n'); $('#dlg-new').showModal(); },
  'open-link': () => $('#dlg-link').showModal(),
  'toggle-base': () => { linked = !linked; },
  'toggle-net': () => { online = !online; },
};

// ---- Numbers, with the same rules as the sheet ----
function stats(answers) {
  const right = VALUES.map((v) => answers.filter((a) => a.value === v && a.result === 'ok').length);
  const wrong = VALUES.map((v) => answers.filter((a) => a.value === v && a.result === 'no').length);
  const sum = (c) => c.reduce((s, n, i) => s + n * VALUES[i], 0), count = (c) => c.reduce((s, n) => s + n, 0);
  return { right, wrong, plus: sum(right), minus: -sum(wrong), total: sum(right) - sum(wrong), ok: count(right), no: count(wrong) };
}
const seatStats = (f, seat) => stats(f.answers.filter((a) => a.seat === seat));
function places(f) {
  const t = f.seats.map((p, i) => (p ? seatStats(f, i).total : NaN));  // NaN: an empty seat never ranks
  return t.map((x) => t.filter((y) => y > x).length + (t.filter((y) => y === x).length + 1) / 2);
}

// ---- Rendering ----
function renderTop() {
  $('#tname').textContent = T.name;
  $('#nav').innerHTML = [['setup', 'Турнир'], ['fight', 'Бой'], ['results', 'Итоги']]
    .map(([v, t]) => `<button data-act="view" data-v="${v}" ${v === view ? 'aria-current="page"' : ''}>${t}</button>`).join('');
  const net = !online ? ['--no', `Нет сети, ждут отправки: ${queue}`] : queue ? ['--wait', 'Отправляю…'] : ['--ok', 'Таблица обновлена'];
  $('#links').innerHTML = [[linked ? '--ok' : '--no', linked ? 'База подключена' : 'База не подключена'], net]
    .map(([c, t]) => `<button data-act="open-link" style="--c:var(${c})">${t}</button>`).join('');
  $('#base-btn').textContent = linked ? 'Отключить (для макета)' : 'Выбрать базу';
  $('#net-btn').textContent = online ? 'Показать, как будет без сети' : 'Вернуть сеть';
}

const secs = (ms) => `${(ms / 1000).toFixed(2).replace('.', ',')} с`;
// Close finishes in milliseconds; from a second on the exact number does not matter.
const behind = (ms) => (ms < 1000 ? `+${Math.round(ms)} мс` : `+${(ms / 1000).toFixed(1).replace('.', ',')} с`);
const lateList = (f, a) => (a.late || []).map((x) => `${esc(f.seats[x.seat])} ${behind(x.behind)}`);
function answersHtml(f) {
  const a = target(f), m = mode(f);
  const name = (q) => (Math.floor(q / 5) === Math.floor(f.q / 5) ? '' : `Тема ${Math.floor(q / 5) + 1}, `) + VALUES[q % 5];
  const about = {
    ok: () => [`Верно +${a.value}`, '+', 'data-act="mark" data-r="ok"'],
    no: () => [`Неверно −${a.value}`, '−', 'data-act="mark" data-r="no"'],
    maybe: () => ['Пока минус', 'M', 'data-act="mark" data-r="maybe" title="Ведущий не уверен: решим позже"'],
    reset: () => [a ? 'Сбросить' : 'Сбросить отсчёт', 'R', 'data-act="reset"'],
    start: () => ['START', 'S', 'data-act="start"'],
    prev: () => [f.q ? `◀ ${name(f.q - 1)}` : '◀', '', 'data-act="step" data-by="-1" aria-label="Предыдущий вопрос"'],
    next: () => [f.q + 1 < size(f) ? `${a ? `Это уже ${name(f.q + 1).replace('Т', 'т')}` : name(f.q + 1)} ▶` : 'Конец ▶', '', 'data-act="step" data-by="1" aria-label="Следующий вопрос"'],
  };
  return `<div class="answers m-${m}">${CHOICES[m].map((key, i) => {
    const [text, kbd, attrs] = about[key](), chosen = choice === i;
    return `<button class="${key} ${chosen ? 'chosen' : ''}" ${attrs} data-fast ${allowed(key, f) ? '' : 'disabled'}><b>${text}</b>
      <span><kbd>${i + 1}</kbd>${kbd && ` <kbd>${kbd}</kbd>`}${chosen ? ' <kbd class="enter">Enter</kbd> <kbd class="enter">Пробел</kbd>' : ''}</span></button>`;
  }).join('')}</div>`;
}

// The oldest minus that is still to be decided.
function doubtHtml(f) {
  const [a, ...rest] = doubts(f);
  if (!a) return '';
  const button = (res, text) => `<button class="${res}" data-act="decide" data-id="${a.id}" data-r="${res}">${text}</button>`;
  return `<div class="doubt" ${seatStyle(a.seat)}><span><small>Пока минус${rest.length ? `, ещё ${rest.length}` : ''}</small>
    <b>${esc(f.seats[a.seat])}</b>, тема ${Math.floor(a.q / 5) + 1}, ${a.value}</span>${button('ok', 'Верно')}${button('no', 'Неверно')}</div>`;
}

function noteFor(f, a) {
  const b = before(f, a);
  return (a.again ? 'На этот вопрос уже есть ответ этого игрока' : a.ms ? `${secs(a.ms)} отсчёта` : '')
    + (b ? ` <button data-act="pick" data-id="${b.id}">До этого без отметки: ${esc(f.seats[b.seat])}</button>` : '');
}

function floorHtml(f) {
  const bar = (cls, style, where, title, note, tools = '') => `<section class="floor ${cls}" ${style} aria-live="assertive">
    ${where}<div class="what"><b class="who">${title}</b><span class="note">${note}</span></div>${tools}</section>`;
  if (f.status === 'done') {
    return bar('', '', '', 'Бой завершён', '', `<div class="idle"><button class="primary" data-act="view" data-v="setup">Следующий бой</button>
      <button data-act="view" data-v="results">Итоги</button><button data-act="reopen">Вернуться к правке</button></div>`);
  }
  const a = target(f), big = a && (a.id === f.fresh || a.id === picked), state = app.base.state, over = f.q >= size(f);
  const where = (q) => `<div class="where ${mode(f)}"><button data-act="step" data-by="-1" ${q ? '' : 'disabled'} title="Предыдущий вопрос (Shift + ←)" aria-label="Предыдущий вопрос">◀</button>
    <span>Тема ${Math.floor(q / 5) + 1}<b>${VALUES[q % 5]}</b></span><button data-act="step" data-by="1" title="Следующий вопрос (Shift + →)" aria-label="Следующий вопрос">▶</button></div>`;
  if (big) return bar('p', seatStyle(a.seat), where(a.q), esc(f.seats[a.seat]), noteFor(f, a)) + answersHtml(f);
  if (over && !a) {
    return bar('', '', '', 'Вопросы закончились', '', `<div class="idle"><button class="primary" data-act="finish">Завершить бой</button>
      <button data-act="themes" data-step="1">Ещё одна тема</button></div>`);
  }
  const running = state === 'running';
  const title = running ? '<span id="clock"></span>' : state === 'timeout' ? 'Время вышло' : f.started ? 'Читают вопрос' : 'Бой не начался';
  let note = '';
  if (a) {
    note = `<i class="tag" ${seatStyle(a.seat)}>${esc(f.seats[a.seat])}</i> ещё не отмечен`;
  }
  return bar(running ? 'running' : '', '', where(Math.min(f.q, size(f) - 1)), title, note) + answersHtml(f);
}

// The score sheet: a row per player, a column per question, three themes side by side.
const PER_ROW = 3;
function boardHtml(f) {
  const cellOf = (q, seat) => f.answers.findLast((a) => a.q === q && a.seat === seat);
  const locked = f.status === 'done' ? 'disabled' : '', totals = [0, 0, 0, 0];
  let html = '';
  for (let from = 0; from < f.themes; from += PER_ROW) {
    const themes = [...Array(Math.min(PER_ROW, f.themes - from)).keys()].map((i) => from + i);
    const pad = PER_ROW - themes.length ? `<td class="pad" colspan="${(PER_ROW - themes.length) * 6}"></td>` : '';
    const now = (t) => (f.q < size(f) && Math.floor(f.q / 5) === t ? 'now' : '');
    const head = `<tr><th></th>${themes.map((t) => `<th class="theme ${now(t)}" colspan="6"><button data-act="goto" data-q="${t * 5}" ${locked} title="Перейти к этой теме">Тема ${t + 1}</button></th>`).join('')}${pad}<th></th></tr>
      <tr class="vals"><th></th>${themes.map((t) => VALUES.map((v, i) => { const q = t * 5 + i; return `<th class="${i ? '' : 'first'} ${q === f.q ? 'cur' : ''} ${f.cut.includes(q) ? 'cut' : ''}">
        <button data-act="goto" data-q="${q}" ${locked} title="Сделать текущим: тема ${t + 1}, ${v}">${v}</button></th>`; }).join('') + '<th class="part">Σ</th>').join('')}${pad}<th class="total">Всего</th></tr>`;
    const rows = f.seats.map((name, seat) => {
      if (!name) return '';
      const cells = themes.map((t) => {
        let sum = 0, any = false;
        const row = VALUES.map((v, i) => {
          const q = t * 5 + i, all = f.answers.filter((a) => a.q === q && a.seat === seat), a = cellOf(q, seat);
          all.forEach((x) => { sum += x.result === 'ok' ? v : x.result === 'no' ? -v : 0; });
          any ||= Boolean(a);
          const res = !a ? '' : a.moot ? 'moot' : isOpen(a) ? 'open' : stateOf(a), sign = { ok: '+', no: '−', maybe: '−?', open: '?', moot: a?.was === 'ok' ? '+' : '−' }[res] || '';
          return `<td class="${i ? '' : 'first'} ${q === f.q ? 'cur' : ''} ${f.cut.includes(q) ? 'cut' : ''}"><button class="c ${res}" data-act="cell" data-q="${q}" data-seat="${seat}" ${locked}
            aria-label="${esc(name)}, тема ${t + 1}, ${v}: ${!a ? 'пусто' : a.moot ? 'не считается' : RESULT[stateOf(a)]}">${sign}</button></td>`;
        }).join('');
        totals[seat] += sum;
        return `${row}<td class="part">${any ? num(sum) : ''}</td>`;
      }).join('');
      return `<tr ${seatStyle(seat)}><th class="name">${esc(name)}</th>${cells}${pad}<td class="total">${num(totals[seat])}</td></tr>`;
    }).join('');
    html += `<table class="protocol">${head}${rows}</table>`;
  }
  const least = usedThemes(f);
  return `<div class="scroll">${html}</div>${locked ? '' : `<p class="tools"><button data-act="themes" data-step="1" ${f.themes >= MAX_THEMES ? 'disabled' : ''}>Добавить тему</button>
    <button data-act="themes" data-step="-1" ${f.themes <= least ? 'disabled' : ''}>Убрать последнюю тему</button>
    <span>Нажмите на клетку: −, ещё раз +, ещё раз пусто. С клавиатуры: <kbd>↓</kbd> войти в таблицу, <kbd>Esc</kbd> выйти. <kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd> сменить текущий вопрос.</span></p>`}`;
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
  const pair = (x) => `<td>${x.ok ? `<span class="plus">+${x.ok}</span>` : ''} ${x.no ? `<span class="minus">−${x.no}</span>` : ''}</td>`;
  const rows = f.seats.map((name, seat) => {
    if (!name) return '';
    const { by, plus, minus } = valueStats(f, seat);
    const all = by.reduce((s, x) => ({ ok: s.ok + x.ok, no: s.no + x.no }), { ok: 0, no: 0 });
    return `<tr ${seatStyle(seat)}><th class="name">${esc(name)}</th>${by.map(pair).join('')}${pair(all)}<td>${plusMinus(plus, minus)}</td><td class="total">${num(plus - minus)}</td></tr>`;
  }).join('');
  return `<details class="stats" ${statsHtml.open ? 'open' : ''}><summary>Статистика по номиналам</summary>
    <table><tr><th></th>${VALUES.map((v) => `<th>${v}</th>`).join('')}<th>Ответов</th><th>Очков</th><th>Всего</th></tr>${rows}</table></details>`;
}

function seatsHtml(f) {
  // How far behind the others were: stays after a wrong answer, until the next press.
  const last = target(f) || f.answers.findLast((a) => a.slot === f.q && !a.manual);
  const on = target(f);
  return f.seats.map((name, i) => {
    if (!name) return `<div class="seat empty" ${seatStyle(i)}><span class="p">P${i + 1}</span><span class="n">Никого</span></div>`;
    const s = seatStats(f, i), v = valueStats(f, i), lag = last?.late?.find((x) => x.seat === i), strays = f.log.some((e) => e.type === 'buzz' && e.seat === i);
    const hit = performance.now() - hits[i] < 250;
    const foot = !f.started && f.log.length ? (strays ? '<b title="Кнопка работает">✓</b>' : '') : '';
    return `<button class="seat ${on?.seat === i && on.id === f.fresh ? 'on' : ''} ${hit ? 'hit' : ''}" ${seatStyle(i)} data-act="buzz" data-seat="${i}" data-fast>
      <span class="p" title="В макете: Shift + ${i + 1} нажимает за игрока">P${i + 1}</span><span class="n">${esc(name)}${foot && ` ${foot}`}</span><span class="lag">${lag ? behind(lag.behind) : ''}</span><span class="sc"><span class="s">${num(s.total)}</span><small>${plusMinus(v.plus, v.minus)}</small></span></button>`;
  }).join('');
}

const SIGN = { ok: ['+', 'верно'], no: ['−', 'неверно'], maybe: ['−?', 'пока минус'] };

const signButtons = (a, name) => `<div class="set" role="group" aria-label="${name}, результат">${Object.entries(SIGN).map(([k, [t, title]]) =>
  `<button data-act="set" data-id="${a.id}" data-r="${k}" aria-pressed="${stateOf(a) === k}" title="${title}" aria-label="${title}">${t}</button>`).join('')}</div>`;

function logHtml(f) {
  const sum = [0, 0, 0, 0];
  const items = f.log.length ? f.journal : f.answers.map((a) => ({ q: null, a }));
  const groups = [];
  for (const x of items) {
    if (groups.at(-1)?.q !== x.q) groups.push({ q: x.q, from: x.from, rows: [], strays: [] });
    const g = groups.at(-1);
    g.from ??= x.from;
    if (x.stray) { g.strays.push(x.stray); continue; }
    if (x.text) { g.rows.push(`<p class="hint">${x.text}</p>`); continue; }
    const { a } = x, name = esc(f.seats[a.seat]);
    const delta = a.result === 'ok' ? a.value : a.result === 'no' ? -a.value : 0;
    sum[a.seat] += delta;
    const shown = a.moot ? `<s>${a.was === 'ok' ? '+' : '−'}${a.value}</s>` : a.maybe ? `−${a.value}?` : isOpen(a) ? '?' : delta > 0 ? `+${delta}` : num(delta);
    const how = [a.moot ? 'не считается, раньше ответили верно' : '', a.ms ? `${secs(a.ms)} отсчёта` : a.manual ? 'вписано вручную' : '', ...lateList(f, a)].filter(Boolean).join(', ');
    g.rows.push(`<div class="ev" ${seatStyle(a.seat)}><b class="pm ${isOpen(a) ? 'open' : a.result}">${shown}</b>
      <span>${name}<small>${how}</small></span><span class="sum" title="Счёт после ответа">${num(sum[a.seat])}</span>
      ${a.moot ? '' : signButtons(a, name)}</div>`);
  }
  const html = groups.reverse().map((g) => {
    const by = new Map();
    g.strays.forEach((a) => by.set(a.seat, (by.get(a.seat) || 0) + 1));
    const label = (q) => `Тема ${Math.floor(q / 5) + 1}, ${VALUES[q % 5]}`;
    const canEdit = g.q !== null && f.status !== 'done', from = g.from ?? null;
    const title = g.q === null ? '' : !canEdit ? `<h3>${label(g.q)}</h3>` : `<h3>${f.answers.some((a) => a.q === g.q)
      ? `<select data-q="${g.q}" aria-label="Перенести только этот вопрос" title="Перенести только этот вопрос">${[...Array(size(f)).keys()].map((q) => `<option value="${q}" ${q === g.q ? 'selected' : ''}>${label(q)}</option>`).join('')}</select>` : label(g.q)}
      ${from === null ? '' : `<span class="shift"><button data-act="shift" data-by="-1" data-from="${from}" ${g.q ? '' : 'disabled'} title="Этот вопрос и всё после него на один раньше" aria-label="Сдвинуть раньше">◀</button>всё отсюда<button data-act="shift" data-by="1" data-from="${from}" title="Здесь пропущен вопрос: этот и всё после него на один позже" aria-label="Сдвинуть позже">▶</button></span>`}</h3>`;
    return `<section>${title}${g.rows.reverse().join('')}${by.size ? `<p class="hint">Левые: ${[...by].map(([seat, n]) => esc(f.seats[seat]) + (n > 1 ? ` ×${n}` : '')).join(', ')}</p>` : ''}</section>`;
  }).join('');
  const strays = [...f.strays].reverse().map((a) => `<li ${seatStyle(a.seat)}><span>${esc(f.seats[a.seat])}<small>тема ${Math.floor(a.q / 5) + 1}, ${a.value}</small></span>
      ${signButtons(a, esc(f.seats[a.seat]))}</li>`).join('');
  return `<h2>Журнал</h2>
    ${strays ? `<details ${logHtml.open ? 'open' : ''}><summary>Левые нажатия: ${f.strays.length}</summary><ol>${strays}</ol></details>` : ''}
    <div class="journal">${html}</div>`;
}

function simHtml() {
  const o = room.options, on = room.tasks.length > 0;
  const group = (k, label, items) => `<div class="swap" role="group" aria-label="${label}"><span>${label}</span>${items.map(([v, t]) =>
    `<button data-act="sim-set" data-k="${k}" data-v="${v}" aria-pressed="${String(o[k]) === String(v)}">${t}</button>`).join('')}</div>`;
  let report = '';
  if (room.finished && room.fight === F()) {
    const { rows, score } = check(), f = F();
    report = `<div class="report"><b>${rows.length ? `Расхождений с тем, что было в комнате: ${rows.length}` : 'Всё отмечено верно'}</b>
      <p class="hint">Правильный счёт: ${room.seats.map((s) => `${esc(f.seats[s])} ${num(score[s])}`).join(', ')}</p>
      ${rows.length ? `<ul>${rows.map((x) => `<li>${esc(f.seats[x.a.seat])}, тема ${Math.floor(x.t.q / 5) + 1}, ${x.value}: было «${RESULT[x.t.result]}», отмечено «${RESULT[x.mine]}»${x.a.q !== x.t.q ? `, записано в тему ${Math.floor(x.a.q / 5) + 1}, ${x.a.value}` : ''}</li>`).join('')}</ul>` : ''}</div>`;
  }
  return `<div class="controls"><button class="${on && room.playing ? '' : 'primary'}" data-act="sim-play">${!on ? 'Запустить эмуляцию' : room.playing ? 'Пауза' : 'Продолжить'} <kbd>P</kbd></button>
      ${on ? '<button class="quiet" data-act="sim-new">Заново</button>' : ''}
      <details class="opts" ${simHtml.open ? 'open' : ''}><summary>Настройки эмуляции</summary><div>${group('speed', 'Скорость', [[1, '×1'], [3, '×3'], [10, '×10']])}
      ${group('strays', 'Левые нажатия', [['none', 'нет'], ['few', 'мало'], ['many', 'много']])}
      ${group('marks', 'Отмечаю', [['wait', 'я, игра ждёт'], ['me', 'я, игра не ждёт'], ['auto', 'само']])}</div></details>
      <div class="say" aria-live="off">${room.lines.map((t, i) => `<p>${esc(t)}${!i && room.playing && room.waiting ? ' <b>Игра ждёт вас</b>' : ''}</p>`).join('')}</div></div>${report}`;
}

// Only the parts that changed are replaced, so clicks and open lists survive the running game.
function part(id, html) {
  const el = $(id);
  if (el.html === html || (id === '#log' && el.contains(document.activeElement) && document.activeElement.tagName === 'SELECT')) return;
  const cell = el.contains(document.activeElement) && document.activeElement.matches('.c') ? { ...document.activeElement.dataset } : null;
  el.html = html;
  el.innerHTML = html;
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
  const q = +at.dataset.q, seat = +at.dataset.seat, row = seats.indexOf(seat), step = PER_ROW * 5;
  const go = { ArrowLeft: [q - 1, seat], ArrowRight: [q + 1, seat],
    ArrowUp: row ? [q, seats[row - 1]] : [q - step, seats.at(-1)],
    ArrowDown: row < seats.length - 1 ? [q, seats[row + 1]] : [q + step, seats[0]] }[code];
  const result = { Equal: 'ok', NumpadAdd: 'ok', Minus: 'no', NumpadSubtract: 'no', KeyM: 'maybe', Digit0: 'void', Numpad0: 'void', Delete: 'void', Backspace: 'void' }[code];
  if (code === 'ArrowUp' && !row && q < step) at.blur();  // back to the big buttons
  else if (go) focusCell(...go);
  else if (result) setResult(q, seat, result);
  else if (code === 'Escape') at.blur();
  else return false;
  return true;
}

function renderFight() {
  const f = F();
  if (!f) {
    $('#main').innerHTML = '<div class="head"><h1>Боёв ещё не было</h1></div><p><button class="primary" data-act="view" data-v="setup">Выбрать состав</button></p>';
    return;
  }
  if (!$('#floor')) $('#main').innerHTML = `<section class="sim" id="sim"></section><div class="head" id="fhead"></div>
    <div id="floor"></div><div class="seats" id="seats"></div><div id="board"></div><div id="stats"></div><section class="log" id="log"></section>`;
  const now = target(f), id = now ? `${now.id} ${now.again}` : `${mode(f)} ${f.q}`;
  if (id !== targetId) {
    targetId = id;
    targetAt = performance.now();
    choice = usual(f);
    if (now && document.activeElement !== document.body) document.activeElement?.matches('button') && document.activeElement.blur();
  }
  const old = f.status === 'done' && !f.log.length;
  part('#sim', old ? '' : simHtml());
  const small = (act, text, key = '') => `<button class="quiet" data-act="${act}" ${act === 'undo' && !undo.length ? 'disabled' : ''}>${text}${key && ` <kbd>${key}</kbd>`}</button>`;
  part('#fhead', `<h1>${current + 1} бой</h1>${doubtHtml(f)}${f.status === 'done' ? '' : (f.log.length ? small('undo', 'Отменить', 'U') + small('cut', 'Снять вопрос', 'X') : small('edit-lineup', 'Изменить состав'))
    + (f.log.length ? small('finish', 'Завершить бой') : '')}`);
  part('#floor', floorHtml(f));
  part('#seats', seatsHtml(f));
  part('#board', f.answers.some((a) => a.q === null) ? '' : boardHtml(f));
  part('#stats', statsHtml(f));
  part('#log', logHtml(f));
  showClock();
}
function showClock() { const c = $('#clock'); if (c) c.textContent = Math.ceil(app.base.left / 1000); }

const themeStepper = (n, min, attrs = '') => `<div class="stepper"><span>Тем в бою</span>
  <button data-act="themes" data-step="-1" ${attrs} ${n <= min ? 'disabled' : ''} aria-label="Меньше тем">−</button><b>${n}</b>
  <button data-act="themes" data-step="1" ${attrs} ${n >= MAX_THEMES ? 'disabled' : ''} aria-label="Больше тем">+</button></div>`;

function renderSetup() {
  const fights = (n) => `${n} ${plural(n, 'бой', 'боя', 'боёв')}`;
  const person = (p) => {
    const i = T.players.indexOf(p), here = !T.away.includes(p), t = turn(p), going = unfinished() >= 0 && T.fights.at(-1).seats.includes(p);
    const now = !here ? 'не здесь' : going ? 'играет' : t.streak ? `боёв подряд: ${t.streak}` : t.wait ? `ждёт ${fights(t.wait)}` : 'ждёт';
    return `<li class="${here ? '' : 'gone'}"><button role="switch" aria-checked="${here}" data-act="presence" data-i="${i}" aria-label="${esc(p)} здесь"></button>
      <span>${esc(p)}<small>${now}</small></span><b title="Сыграно боёв">${t.total}</b></li>`;
  };
  const here = present(), seats = nextSeats(), missing = seats.filter((s) => !s).length, going = unfinished();
  const cards = seats.map((p, k) => `<label class="pick" ${seatStyle(k)}><span>P${k + 1}</span>
    <select data-next="${k}"><option value="">Никого</option>${here.map((x) => `<option ${x === p ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>`).join('');
  const rest = queueOrder().filter((p) => !seats.includes(p));
  const history = T.fights.map((f, i) => `<tr class="${f.status}"><td>${i + 1} бой</td>${f.seats.map((p, k) => `<td>${!p ? '–' : `${esc(p)}<b>${num(seatStats(f, k).total)}</b>`}</td>`).join('')}
    <td><button data-act="open" data-i="${i}" class="${f.status === 'done' ? '' : 'primary'}">${f.status === 'done' ? 'Посмотреть' : 'Продолжить'}</button></td></tr>`).reverse().join('');
  const block = going >= 0 ? `Сначала завершите ${going + 1} бой` : missing > 3 ? 'Нужен хотя бы один игрок' : '';
  const swaps = T.fights.length && maxSwap() ? `<div class="swap" role="group" aria-label="Сколько игроков меняем"><span>Меняем</span>${[...Array(maxSwap() + 1).keys()].map((n) =>
    `<button data-act="swap" data-n="${n}" aria-pressed="${!T.next && (T.swap ?? maxSwap()) === n}">${n || 'никого'}</button>`).join('')}</div>` : '';
  return `<div class="head"><h1>${esc(T.name)}</h1><button class="quiet" data-act="open-new">Новый турнир</button></div>
    <div class="setup"><section class="people"><h2>Кто здесь: ${here.length}</h2>
      <ul>${[...here, ...T.players.filter((p) => T.away.includes(p))].map(person).join('')}</ul>
      <form id="add-player"><input name="n" placeholder="Имя и фамилия" aria-label="Новый игрок" required><button>Добавить</button></form></section>
    <div><section class="next"><div class="head"><h2>Следующий, ${T.fights.length + 1} бой</h2>
        ${swaps}</div>
      <div class="picks">${cards}</div>
      <p class="hint">${rest.length ? `Отдыхают: ${rest.map(esc).join(', ')}` : 'Никто не отдыхает'}${missing === 1 ? '. Бой втроём.' : ''}${T.next ? ' <button class="link" data-act="suggest">Вернуть предложенный состав</button>' : ''}</p>
      <div class="go">${themeStepper(T.themes, 1, 'data-next="1"')}<button class="primary" data-act="start-next" ${block ? 'disabled' : ''}>Начать ${T.fights.length + 1} бой</button>${block ? `<span class="warn">${block}</span>` : ''}</div></section>
    ${history ? `<section class="history"><h2>Бои</h2><div class="scroll"><table class="lineup"><tbody>${history}</tbody></table></div></section>` : ''}</div></div>`;
}

function renderResults() {
  const n = (x) => `<td class="${x ? '' : 'z'}">${num(x)}</td>`;
  const counts = (s) => s.right.map((x, i) => `<td class="${x ? '' : 'z'} ${i ? '' : 'sep'}">${x || ''}</td>`).join('') +
    s.wrong.map((x, i) => `<td class="${i ? '' : 'sep'}">${x || ''}</td>`).join('');
  const begun = T.fights.filter((f) => f.status !== 'new');
  const total = T.players.map((p) => {
    const mine = begun.filter((f) => f.seats.includes(p));
    const s = stats(mine.flatMap((f) => f.answers.filter((a) => f.seats[a.seat] === p)));
    const place = mine.reduce((x, f) => x + places(f)[f.seats.indexOf(p)], 0);
    return { p, s, place, fights: mine.length, themes: mine.reduce((x, f) => x + f.themes, 0) };
  }).filter((r) => r.fights).sort((a, b) => a.place / a.fights - b.place / b.fights || b.s.total - a.s.total);
  const head = (last) => `<tr><th></th><th>Место</th><th>Очки</th><th>Очки+</th><th>Очки−</th><th>Ответы+</th><th>Ответы−</th>
    ${VALUES.map((v, i) => `<th class="${i ? '' : 'sep'}">${v}</th>`).join('')}${VALUES.map((v, i) => `<th class="${i ? '' : 'sep'}">−${v}</th>`).join('')}${last}</tr>`;
  const row = (name, place, s, last = '') => `<tr><td>${esc(name)}</td><td>${place}</td><td class="sum">${num(s.total)}</td>${n(s.plus)}${n(s.minus)}${n(s.ok)}${n(s.no)}${counts(s)}${last}</tr>`;
  const blocks = T.fights.map((f, i) => f.status === 'new' ? '' : `<tr class="t"><td colspan="17">${i + 1} бой ${EMOJI[i % 4]}${f.status === 'live' ? ' <span class="hint">идёт</span>' : ''}</td></tr>` +
    f.seats.map((p, k) => !p ? '' : row(p, num(places(f)[k]).replace('.', ','), seatStats(f, k))).join('')).join('');
  return `<div class="head"><h1>Итоги</h1><button class="quiet" data-act="csv">Скачать CSV</button></div>
    <div class="scroll"><table class="sheet"><thead>${head('<th class="sep">Бои</th><th>Темы</th><th>Точность</th>')}</thead><tbody>
      ${total.map((r) => row(r.p, (r.place / r.fights).toFixed(2).replace('.', ','), r.s,
        `<td class="sep">${r.fights}</td><td>${r.themes}</td><td>${r.s.ok + r.s.no ? (100 * r.s.ok / (r.s.ok + r.s.no)).toFixed(1).replace('.', ',') + '%' : ''}</td>`)).join('')}
    </tbody></table></div>
    <h2 style="margin:30px 0 0">По боям</h2><div class="scroll"><table class="sheet"><thead>${head('')}</thead><tbody>${blocks}</tbody></table></div>`;
}
ACTIONS.csv = () => toast('В макете файл не создаётся');

function render() {
  renderTop();
  if (view === 'fight') renderFight();
  else $('#main').innerHTML = view === 'setup' ? renderSetup() : renderResults();
}

// ---- Events ----
function act(b) {
  ACTIONS[b.dataset.act](b.dataset);
  render();
}
// Marks and buzzers react to the press itself, not to its release.
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('[data-fast]');
  if (b && e.button === 0) act(b);
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  if (e.detail > 0) b.blur();  // after a mouse click Space and Enter must not press it again
  if (!(b.hasAttribute('data-fast') && e.detail > 0)) act(b);
});
document.addEventListener('toggle', (e) => { (e.target.closest('#log') ? logHtml : e.target.closest('#stats') ? statsHtml : simHtml).open = e.target.open; }, true);

document.addEventListener('change', (e) => {
  const d = e.target.dataset;
  if (d.q) {
    e.target.blur();
    moveQuestion(+d.q, +e.target.value);
  } else if (d.next) {
    // Picking someone who already has a seat swaps the two.
    const seats = [...nextSeats()], k = +d.next, other = e.target.value ? seats.indexOf(e.target.value) : -1;
    if (other >= 0) seats[other] = seats[k];
    seats[k] = e.target.value;
    T.next = seats;
  } else return;
  render();
});

document.addEventListener('submit', (e) => {
  if (e.target.id !== 'add-player') return;
  e.preventDefault();
  const name = e.target.n.value.trim();
  if (T.players.includes(name)) toast('Такой игрок уже есть');
  else if (name) { T.players.push(name); T.since[name] = T.fights.length; queue++; }
  render();
});

$('#dlg-new').addEventListener('close', () => {
  if ($('#dlg-new').returnValue !== 'ok') return;
  const [y, m, d] = $('#new-date').value.split('-');
  const players = [...new Set($('#new-players').value.split('\n').map((s) => s.trim()).filter(Boolean))];
  T = { name: `Турнир ${$('#new-num').value} (${d}.${m}.${y})`, players, fights: [], away: [], since: {}, next: null, swap: null, themes: USUAL_THEMES };
  current = 0; undo = []; room.clear(); view = 'setup';
  toast('Вкладка создана (в макете ничего не отправлено)');
  render();
});

// e.code is the key's position, so the keys work with the Russian layout too.
const KEYS = {
  KeyS: ACTIONS.start, KeyR: ACTIONS.reset, KeyY: () => mark('ok'), KeyN: () => mark('no'), KeyM: () => mark('maybe'), Digit0: ACTIONS.reset, Escape: ACTIONS.reset,
  ArrowLeft: () => moveChoice(-1), ArrowRight: () => moveChoice(1), Enter: confirmChoice, NumpadEnter: confirmChoice, Space: confirmChoice,
  Equal: () => mark('ok'), NumpadAdd: () => mark('ok'), Minus: () => mark('no'), NumpadSubtract: () => mark('no'),
  KeyU: ACTIONS.undo, KeyX: ACTIONS.cut, KeyP: ACTIONS['sim-play'],
};
// Plus and minus are the exception: they go by the character, because a Finnish keyboard has
// "+" where an English or Russian one has "-".
function keyOf(e) {
  if (e.key === '+' || e.key === '=') return 'Equal';
  if (e.key === '-' || e.key === '_') return 'Minus';
  return e.key && /^(Equal|Minus)$/.test(e.code) ? '' : e.code;
}
document.addEventListener('keydown', (e) => {
  const code = keyOf(e);
  const f = F(), typing = /INPUT|SELECT|TEXTAREA|SUMMARY/.test(e.target.tagName) || document.querySelector('dialog[open]');
  if (view === 'fight' && !typing && code === 'KeyZ' && (e.metaKey || e.ctrlKey) && !e.shiftKey) {
    e.preventDefault();
    ACTIONS.undo();
    return render();
  }
  if (view === 'fight' && !typing && f && f.status !== 'done' && e.shiftKey && /^Arrow(Left|Right)$/.test(code)) {
    e.preventDefault();
    ACTIONS.step({ by: code === 'ArrowRight' ? 1 : -1 });
    return render();
  }
  if (view === 'fight' && !typing && f && f.status !== 'done' && !e.metaKey && !e.ctrlKey && !e.altKey &&
      !(/Enter$/.test(code) && e.target.closest?.('button')) && tableKey(code)) {
    e.preventDefault();
    return render();
  }
  if (/^(Space|Enter)$/.test(code) && e.target.closest?.('button')) return;  // a button chosen with Tab
  if (view !== 'fight' || typing || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  const n = /^(Digit|Numpad)[1-4]$/.test(code) ? code.at(-1) - 1 : -1;
  // Shift + digit stands in for a player's button in this mockup.
  const run = n >= 0 ? () => (e.shiftKey ? app.base.press(n) : pressButton(n)) : KEYS[code] || KEYS[code.replace('Numpad', 'Digit')];
  if (!run) return;
  if (!f || f.status === 'done') return;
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
    if (room.playing) room.tick();
  }
}
let lastTick = performance.now();
setInterval(() => {
  const now = performance.now(), dt = Math.min(now - lastTick, 200);
  lastTick = now;
  if (room.tasks.length && !room.playing) return;  // paused: the base's timers stop too
  advance(dt * (room.playing ? room.options.speed : 1));
  showClock();
}, 40);
setInterval(flush, 1200);
if (['#setup', '#results'].includes(location.hash)) view = location.hash.slice(1);
render();
