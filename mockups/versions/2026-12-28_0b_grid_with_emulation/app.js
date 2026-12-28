// Clickable mockup: everything lives in memory, nothing is saved or sent.
'use strict';

const VALUES = [10, 20, 30, 40, 50], USUAL_THEMES = 6, LATE_MS = 1500, MAX_THEMES = 20, TIMER_MS = 10000;
const SEAT = [['--p1', '#fff'], ['--p2', '#fff'], ['--p3', '#1a1600'], ['--p4', '#fff']];
const RESULT = { ok: 'верно', no: 'неверно', void: 'не считать', '': 'без отметки' };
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
  log: [], marks: {}, moved: {}, at: {}, journal: [], from: 0, strays: [], soft: null, fresh: null, started: false });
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
let view = 'fight', current = 3, undo = [], editing = null;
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

const isOpen = (a) => a.result === '';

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
// log:   what the base said (start, buzz, timeout) and manual changes (next, goto, cut,
//        shift = this question and all after it by one, manual = an answer without a buzz)
// marks: buzz id -> result given by a person
// moved: buzz id -> true if this answer ended its question
// at:    buzz id -> question it was moved to by hand
// Presses without a timer, or by someone who has already answered, are "strays":
// they need no action, but can still be marked if they were a real answer.
function replay(f) {
  if (!f.log.length && f.status === 'done') return;  // sample fights have answers only
  let q = 0, seenQ = 0;
  Object.assign(f, { answers: [], strays: [], cut: [], journal: [], from: 0, soft: null, fresh: null, started: false });
  const seats = f.seats.filter(Boolean).length;
  for (const [i, e] of f.log.entries()) {
    if (q !== seenQ) { seenQ = q; f.from = i; }  // where the current question begins in the log
    if (e.type === 'late') {
      const a = f.answers.at(-1);
      if (a?.id === e.to && e.behind <= LATE_MS && !a.late.some((x) => x.seat === e.seat)) a.late.push(e);
      continue;
    }
    if (e.type !== 'buzz') f.soft = null;
    if (e.type === 'start') { f.started = true; f.fresh = null; }
    else if (e.type === 'timeout') {
      if (!f.answers.some((a) => a.slot === q)) f.journal.push({ q, text: 'никто не нажал', from: f.from });
      q++;
    }
    else if (e.type === 'next') { if (!f.moved[e.over]) q++; f.fresh = null; }
    else if (e.type === 'goto') { q = e.q; f.fresh = null; }
    else if (e.type === 'shift') q = Math.max(0, q + e.by);
    else if (e.type === 'manual') {
      const a = { id: e.id, slot: e.q, q: e.q, value: VALUES[e.q % 5], seat: e.seat, result: f.marks[e.id], ms: null, late: [], manual: true };
      f.answers.push(a);
      f.journal.push({ q: e.q, a, from: null });
      if (e.moves && q === e.q) q++;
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
      const a = { id: e.id, slot: q, q: at, value: VALUES[at % 5], late: [], seat: e.seat, result: mark ?? '', ms: e.ms, falseStart: e.off, again };
      if (mark === undefined && (e.off || again)) {
        f.strays.push(a);
        f.journal.push({ q, stray: a, from: f.from });
        if (f.started) f.soft = a;  // before the first START people only try the buttons
        continue;
      }
      f.answers.push(a);
      f.journal.push({ q: a.q, a, from: a.q === q ? f.from : null });
      f.soft = null;
      if (!e.off) f.fresh = a.id;
      const failed = new Set(f.answers.filter((x) => x.slot === now && x.result === 'no').map((x) => x.seat));
      if (f.moved[e.id] || failed.size === seats) q++;
    }
    q = Math.min(q, size(f));
  }
  if (q !== seenQ) f.from = f.log.length;
  f.q = q;
}

// The answer that + / − / 0 apply to right now.
function target(f = F()) { return f.answers.findLast((a) => a.result === '') || f.soft; }

function setMark(f, id, result) {
  const i = f.log.findIndex((e) => e.id === id), prev = f.marks[id];
  if (i < 0) { f.answers.find((a) => a.id === id).result = result; return; }  // sample fight
  const goneOn = f.log.slice(i + 1).some((e) => ['start', 'timeout', 'next'].includes(e.type));
  undo.push({ f, id, prev, moved: f.moved[id] });
  f.marks[id] = result;
  // A late first "right" moves everything after it to the next question. Changing an
  // earlier decision (an appeal) does not: the game has gone on from there already.
  if (f.log[i].type !== 'manual') f.moved[id] = result === 'ok' ? f.moved[id] || !prev || !goneOn : goneOn && f.moved[id];
  queue++;
  replay(f);
}

function addMove(e, at = F().log.length) {
  const f = F();
  if (f.status === 'done') return;
  f.log.splice(at, 0, e);
  undo.push({ f, event: e });
  queue++;
  replay(f);
}

// "This question is really worth `value`": moves the question being played, with its answers.
function setValue(value) {
  const f = F(), a = target(f), i = VALUES.indexOf(value);
  if (i < 0 || f.status === 'done') return;
  if (a && a !== f.soft && a.slot !== f.q) return moveQuestion(a.q, a.q - a.q % 5 + i);
  if (f.q < size(f) && f.q % 5 !== i) addMove({ type: 'goto', q: f.q - f.q % 5 + i }, f.from);
}
// Moves the answers of one question to another; the rest of the fight stays.
function moveQuestion(q, to) {
  const f = F();
  undo.push({ f, at: { ...f.at }, log: [...f.log] });
  f.answers.filter((a) => a.q === q).forEach((a) => {
    const e = f.log.find((x) => x.id === a.id);
    if (e.type === 'manual') f.log[f.log.indexOf(e)] = { ...e, q: to };
    else f.at[a.id] = to;
  });
  queue++;
  replay(f);
}
// Sets a player's result on any question, whether or not there was a buzz.
function setResult(q, seat, result) {
  const f = F(), a = f.answers.findLast((x) => x.q === q && x.seat === seat);
  if (a) return setMark(f, a.id, result);
  const id = nextId++;
  f.marks[id] = result;
  addMove({ type: 'manual', id, q, seat, moves: result === 'ok' && q === f.q });
}
const stepValue = (step) => {
  const a = target(), now = a && a !== F().soft ? a.value : VALUES[F().q % 5];
  setValue(VALUES[VALUES.indexOf(now) + step]);
};

// The buttons can change under the finger when someone buzzes: ignore marks right after that.
let GUARD_MS = 250, targetId = null, targetAt = 0;
function mark(result) {
  const a = target();
  if (!a || F().status === 'done') return;
  if (performance.now() - targetAt < GUARD_MS) return;
  setMark(F(), a.id, result);
}

// ---- What the base reports ----
const hits = [0, 0, 0, 0];
const app = {
  lastBuzz: null, lastSeat: null, setMark: (...a) => { setMark(...a); render(); }, changed: () => render(),
};
app.base = new Base((e) => {
  const f = F();
  if (e.type === 'buzz' || e.type === 'late') hits[e.seat] = performance.now();
  if (f && f.status !== 'done' && f.q < size(f) && e.type !== 'reset' && !(e.seat !== undefined && !f.seats[e.seat])) {
    if (e.type === 'start') f.status = 'live';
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
    const value = VALUES[t.q % 5], mine = f.strays.includes(a) ? 'void' : a.result;
    score[a.seat] += t.result === 'ok' ? value : t.result === 'no' ? -value : 0;
    if (mine !== t.result || (a.q !== t.q && t.result !== 'void')) rows.push({ a, t, value, mine });
  }
  for (const a of f.answers) if (!room.truth.has(a.id) && a.result !== 'void') rows.push({ a, t: { result: 'void', q: a.q }, value: a.value, mine: a.result });
  return { rows, score };
}

const ACTIONS = {
  view: (d) => { view = d.v; },
  start: () => { app.base.start(); },
  reset: () => { app.base.reset(); },
  buzz: (d) => { app.base.press(+d.seat); },
  mark: (d) => mark(d.r),
  value: (d) => setValue(+d.v),
  set: (d) => setMark(F(), +d.id, d.r),
  edit: (d) => { editing = editing === +d.q ? null : +d.q; },
  result: (d) => setResult(editing, +d.seat, d.r),
  shift: (d) => addMove({ type: 'shift', by: +d.by }, +d.from),
  count: (d) => setMark(F(), +d.id, ''),
  next: () => { const a = target(); addMove({ type: 'next', over: a && a !== F().soft && a.q === F().q ? a.id : null }); },
  goto: (d) => { addMove({ type: 'goto', q: +d.q }); editing = null; },
  cut: () => { addMove({ type: 'cut' }); toast('Вопрос снят, очки за него убраны'); },
  undo: () => {
    const u = undo.pop();
    if (!u) return toast('Отменять нечего');
    if (u.event) u.f.log = u.f.log.filter((e) => e !== u.event);
    else if (u.themes) u.f.themes = u.themes;
    else if (u.at) { u.f.at = u.at; u.f.log = u.log.concat(u.f.log.filter((e) => !u.log.includes(e) && !(e.type === 'manual' && u.log.some((x) => x.id === e.id)))); }
    else {
      if (u.prev === undefined) delete u.f.marks[u.id]; else u.f.marks[u.id] = u.prev;
      u.f.moved[u.id] = u.moved;
    }
    queue++;
    replay(u.f);
  },
  'sim-play': () => {
    if (room.tasks.length) { room.playing = !room.playing; return; }
    ACTIONS['sim-new']();
  },
  'sim-new': () => {
    const f = F();
    T.fights[current] = { ...fight(...f.seats), themes: f.themes };
    undo = [];
    app.base.set('idle');
    room.begin(F());
  },
  'sim-set': (d) => { room.options[d.k] = d.k === 'speed' ? +d.v : d.v; },
  open: (d) => { if (+d.i !== current) room.clear(); current = +d.i; undo = []; editing = null; view = 'fight'; },
  finish: () => {
    const left = F().answers.filter(isOpen).length;
    if (left) return toast(`Сначала решите ${left} ${plural(left, 'ответ', 'ответа', 'ответов')} в списке справа`);
    F().themes = usedThemes(F());  // ended early: drop the themes nobody played
    F().status = 'done';
    room.playing = false;
    queue++;
    view = 'setup';
    toast(`${current + 1} бой завершён`);
  },
  reopen: () => { F().status = 'live'; },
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
const lateText = (f, a) => a.late.map((x) => `${esc(f.seats[x.seat])} на ${secs(x.behind)}`).join(', ');
const markButtons = (a) => `<div class="marks">
  <button class="ok" data-act="mark" data-r="ok" data-fast>Верно, +${a.value} <kbd>+</kbd></button>
  <button class="no" data-act="mark" data-r="no" data-fast>Неверно, −${a.value} <kbd>−</kbd></button>
  <button data-act="mark" data-r="void" data-fast>Не считать <kbd>0</kbd></button></div>`;

function floorHtml(f) {
  if (f.status === 'done') {
    return `<section class="floor"><div class="who">Бой завершён</div><div class="idle">
      <button class="primary" data-act="view" data-v="setup">Следующий бой</button><button data-act="view" data-v="results">Итоги</button><button data-act="reopen">Вернуться к правке</button></div></section>`;
  }
  const a = target(f), big = a && a.id === f.fresh, state = app.base.state, over = f.q >= size(f);
  const q = big ? a.q : f.q;
  const head = over && !big ? '' : `<div class="q"><span>Тема ${Math.floor(q / 5) + 1} из ${f.themes}</span><div class="values" role="group" aria-label="Номинал вопроса"><kbd>↓</kbd>${VALUES.map((v, i) =>
    `<button data-act="value" data-v="${v}" aria-pressed="${i === q % 5}" title="Этот вопрос за ${v}">${v}</button>`).join('')}<kbd>↑</kbd></div></div>`;
  if (big) {
    return `<section class="floor p" ${seatStyle(a.seat)} aria-live="assertive">${head}
      <div class="who">${esc(f.seats[a.seat])}<small>${secs(a.ms)}</small></div>
      <p class="late">${a.late.length ? `Опоздали: ${lateText(f, a)}` : ''}</p>${markButtons(a)}</section>`;
  }
  const running = state === 'running' && !over;
  const title = over ? 'Вопросы закончились' : running ? '<span id="clock"></span>' : state === 'timeout' ? 'Время вышло' : f.started ? 'Ждём START' : 'Проверка кнопок';
  const note = over ? '' : running ? 'Можно нажимать' : f.started ? '' : 'Нажатия до первого START в счёт не идут';
  let strip = '';
  if (a) {
    const n = f.strays.length - 1 - f.strays.findLastIndex((x) => x.seat !== a.seat);
    const why = a !== f.soft ? `не отмечен ответ за ${a.value}` : a.again ? 'уже отвечал(а) на этот вопрос' : `нажатие без таймера${n > 1 ? ` ×${n}` : ''}`;
    strip = `<div class="strip ${a === f.soft ? 'soft' : ''}" ${seatStyle(a.seat)}><p><b>${esc(f.seats[a.seat])}</b> ${why}</p>${markButtons(a)}</div>`;
  }
  const tools = over
    ? '<button class="primary" data-act="finish">Завершить бой</button><button data-act="themes" data-step="1">Ещё одна тема</button>'
    : `<button data-act="next">Следующий вопрос <kbd>→</kbd></button><button data-act="cut">Снять вопрос <kbd>X</kbd></button>`;
  return `<section class="floor ${running ? 'running' : ''}">${head}<div class="who">${title}${note ? `<small>${note}</small>` : ''}</div>
    ${strip || `<div class="idle">${tools}<button data-act="undo" ${undo.length ? '' : 'disabled'}>Отменить <kbd>U</kbd></button></div>`}</section>`;
}

function boardHtml(f) {
  let h = '<span></span>' + VALUES.map((v) => `<span style="text-align:center">${v}</span>`).join('');
  for (let q = 0; q < size(f); q++) {
    if (q % 5 === 0) h += `<span>Тема ${q / 5 + 1}</span>`;
    const pips = f.answers.filter((a) => a.q === q && a.result !== 'void').map((a) =>
      `<i class="pip ${a.result === 'no' ? 'no' : isOpen(a) ? 'open' : ''}" ${seatStyle(a.seat)} style="font-style:normal">${a.seat + 1}</i>`).join('');
    const cls = f.cut.includes(q) ? 'cut' : q === f.q ? 'now' : q < f.q ? 'past' : '';
    h += `<button class="cell ${cls}" data-act="edit" data-q="${q}" aria-expanded="${editing === q}" ${f.status === 'done' ? 'disabled' : ''}
      aria-label="Тема ${Math.floor(q / 5) + 1}, ${VALUES[q % 5]}">${pips || (q < f.q ? '–' : VALUES[q % 5])}</button>`;
  }
  return `<div class="board">${h}</div>`.replace(/(style="--pc[^"]*)" style="/g, '$1;');
}

function seatsHtml(f) {
  const on = target(f);
  return f.seats.map((name, i) => {
    if (!name) return `<div class="seat empty" ${seatStyle(i)}><span class="d">P${i + 1}</span><span class="n">Никого</span></div>`;
    const s = seatStats(f, i), strays = f.strays.filter((a) => a.seat === i).length;
    const hit = performance.now() - hits[i] < 250;
    const foot = !f.started && f.log.length ? (strays ? 'кнопка работает ✓' : 'кнопка не проверена') : `верно ${s.ok}, неверно ${s.no}`;
    return `<button class="seat ${on?.seat === i && on.id === f.fresh ? 'on' : ''} ${hit ? 'hit' : ''}" ${seatStyle(i)} data-act="buzz" data-seat="${i}" data-fast>
      <span class="d">P${i + 1} <kbd>${i + 1}</kbd></span><span class="n">${esc(name)}</span>
      <span class="s">${num(s.total)}</span><span class="d">${foot}</span></button>`;
  }).join('');
}

const SIGN = { ok: ['+', 'верно'], no: ['−', 'неверно'], void: ['0', 'не считать'] };

function logHtml(f) {
  const open = f.answers.filter(isOpen).length, sum = [0, 0, 0, 0];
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
    const shown = isOpen(a) ? '?' : delta > 0 ? `+${delta}` : num(delta);
    const how = [a.falseStart ? 'фальстарт' : a.ms ? secs(a.ms) : a.manual ? 'вписано вручную' : '', a.late?.length ? `опоздали: ${lateText(f, a)}` : ''].filter(Boolean).join('; ');
    g.rows.push(`<div class="ev" ${seatStyle(a.seat)}><b class="pm ${isOpen(a) ? 'open' : a.result}">${shown}</b>
      <span>${name}<small>${how}</small></span><span class="sum" title="Счёт после ответа">${num(sum[a.seat])}</span>
      <div class="set" role="group" aria-label="${name}, результат">${Object.entries(SIGN).map(([k, [t, title]]) =>
        `<button data-act="set" data-id="${a.id}" data-r="${k}" aria-pressed="${a.result === k}" title="${title}" aria-label="${title}">${t}</button>`).join('')}</div></div>`);
  }
  const html = groups.reverse().map((g) => {
    const by = new Map();
    g.strays.forEach((a) => by.set(a.seat, (by.get(a.seat) || 0) + 1));
    const label = (q) => `Тема ${Math.floor(q / 5) + 1}, ${VALUES[q % 5]}`;
    const canEdit = g.q !== null && f.status !== 'done', from = g.from ?? null;
    const title = g.q === null ? '' : !canEdit ? `<h3>${label(g.q)}</h3>` : `<h3>${f.answers.some((a) => a.q === g.q)
      ? `<select data-q="${g.q}" aria-label="Перенести только этот вопрос" title="Перенести только этот вопрос">${[...Array(size(f)).keys()].map((q) => `<option value="${q}" ${q === g.q ? 'selected' : ''}>${label(q)}</option>`).join('')}</select>` : label(g.q)}
      ${from === null ? '' : `<span class="shift"><button data-act="shift" data-by="-1" data-from="${from}" ${g.q ? '' : 'disabled'} title="Этот вопрос и всё после него на один раньше" aria-label="Сдвинуть раньше">◀</button>всё отсюда<button data-act="shift" data-by="1" data-from="${from}" title="Здесь пропущен вопрос: этот и всё после него на один позже" aria-label="Сдвинуть позже">▶</button></span>`}</h3>`;
    return `<section>${title}${g.rows.reverse().join('')}${by.size ? `<p class="hint">Лишние: ${[...by].map(([seat, n]) => esc(f.seats[seat]) + (n > 1 ? ` ×${n}` : '')).join(', ')}</p>` : ''}</section>`;
  }).join('');
  const strays = [...f.strays].reverse().map((a) => `<li ${seatStyle(a.seat)}><span>${esc(f.seats[a.seat])}<small>тема ${Math.floor(a.q / 5) + 1}, ${a.value}</small></span>
      <button data-act="count" data-id="${a.id}">Это ответ</button></li>`).join('');
  return `<h2>Журнал</h2><p class="${open ? 'warn' : 'hint'}">${open ? `Не отмечено: ${open}` : 'Любую запись можно изменить'}</p>
    ${strays ? `<details ${logHtml.open ? 'open' : ''}><summary>Лишние нажатия: ${f.strays.length}</summary><ol>${strays}</ol></details>` : ''}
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
  return `<div class="controls"><button class="${on && room.playing ? '' : 'primary'}" data-act="sim-play">${!on ? 'Запустить эмуляцию' : room.playing ? 'Пауза' : 'Продолжить'}</button>
      ${on ? '<button class="quiet" data-act="sim-new">Заново</button>' : ''}
      ${group('speed', 'Скорость', [[1, '×1'], [3, '×3'], [10, '×10']])}
      ${group('strays', 'Лишние нажатия', [['none', 'нет'], ['few', 'мало'], ['many', 'много']])}
      ${group('marks', 'Отмечаю', [['me', 'я'], ['wait', 'я, ведущий ждёт'], ['auto', 'само']])}</div>
    <div class="say" aria-live="off">${room.lines.map((t) => `<p>${esc(t)}</p>`).join('') || '<p>Здесь будет видно, что происходит в комнате</p>'}</div>${report}`;
}

// Only the parts that changed are replaced, so clicks and open lists survive the running game.
function part(id, html) {
  const el = $(id);
  if (el.html === html || (id === '#log' && el.contains(document.activeElement) && document.activeElement.tagName === 'SELECT')) return;
  const top = $('.journal')?.scrollTop;
  el.html = html;
  el.innerHTML = html;
  if (id === '#log') $('.journal').scrollTop = top || 0;
}

function renderFight() {
  const f = F();
  if (!f) {
    $('#main').innerHTML = '<div class="head"><h1>Боёв ещё не было</h1></div><p><button class="primary" data-act="view" data-v="setup">Выбрать состав</button></p>';
    return;
  }
  if (!$('#floor')) $('#main').innerHTML = `<section class="sim" id="sim"></section><div class="head" id="fhead"></div>
    <div class="fight"><div><div id="floor"></div><div class="seats" id="seats"></div><div id="board"></div></div><aside class="log" id="log"></aside></div>`;
  const id = target(f)?.id ?? null;
  if (id !== targetId) { targetId = id; targetAt = performance.now(); }
  const old = f.status === 'done' && !f.log.length;
  part('#sim', old ? '' : simHtml());
  part('#fhead', `<h1>${current + 1} бой</h1>${f.status === 'new' && !f.log.length ? '<button class="quiet" data-act="edit-lineup">Изменить состав</button>' : f.status === 'done' ? '' : '<button class="quiet" data-act="reset">RESET <kbd>R</kbd></button><button class="quiet" data-act="start">START <kbd>S</kbd></button><button class="quiet" data-act="finish">Завершить бой</button>'}`);
  part('#floor', floorHtml(f));
  part('#seats', seatsHtml(f));
  part('#board', f.answers.some((a) => a.q === null) ? '' : boardHtml(f) + editorHtml(f) + (f.status === 'done' ? '' : themeStepper(f.themes, usedThemes(f))));
  part('#log', logHtml(f));
  showClock();
}
function showClock() { const c = $('#clock'); if (c) c.textContent = Math.ceil(app.base.left / 1000); }

function editorHtml(f) {
  if (editing === null || editing >= size(f) || f.status === 'done') return '';
  const rows = f.seats.map((name, seat) => {
    if (!name) return '';
    const now = f.answers.findLast((a) => a.q === editing && a.seat === seat)?.result;
    return `<div class="fix" ${seatStyle(seat)}><span>${esc(name)}</span><div class="set">${Object.entries(SIGN).map(([k, [t, title]]) =>
      `<button data-act="result" data-seat="${seat}" data-r="${k}" aria-pressed="${now === k}" aria-label="${esc(name)}: ${title}" title="${title}">${t}</button>`).join('')}</div></div>`;
  }).join('');
  return `<section class="editor"><div class="head"><h2>Тема ${Math.floor(editing / 5) + 1}, ${VALUES[editing % 5]}</h2>
    ${editing === f.q ? '<span class="hint">сейчас играется</span>' : `<button class="quiet" data-act="goto" data-q="${editing}">Играть отсюда</button>`}
    <button class="quiet" data-act="edit" data-q="${editing}">Закрыть <kbd>Esc</kbd></button></div>${rows}</section>`;
}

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
  const block = going >= 0 ? `Сначала завершите ${going + 1} бой` : missing > 1 ? 'Нужно хотя бы три игрока' : '';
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
document.addEventListener('toggle', (e) => { if (e.target.closest('#log')) logHtml.open = e.target.open; }, true);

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
  KeyS: ACTIONS.start, KeyR: ACTIONS.reset, KeyY: () => mark('ok'), KeyN: () => mark('no'), Digit0: () => mark('void'),
  Equal: () => mark('ok'), NumpadAdd: () => mark('ok'), Minus: () => mark('no'), NumpadSubtract: () => mark('no'),
  ArrowUp: () => stepValue(1), ArrowDown: () => stepValue(-1), 
  KeyU: ACTIONS.undo, KeyX: ACTIONS.cut, ArrowRight: ACTIONS.next, Space: ACTIONS['sim-play'], Escape: () => { editing = null; },
  Digit1: () => app.base.press(0), Digit2: () => app.base.press(1), Digit3: () => app.base.press(2), Digit4: () => app.base.press(3),
};
document.addEventListener('keydown', (e) => {
  const f = F(), typing = /INPUT|SELECT|TEXTAREA|SUMMARY/.test(e.target.tagName) || document.querySelector('dialog[open]');
  if (view === 'fight' && !typing && e.code === 'KeyZ' && (e.metaKey || e.ctrlKey) && !e.shiftKey) {
    e.preventDefault();
    ACTIONS.undo();
    return render();
  }
  if (/^(Space|Enter)$/.test(e.code) && e.target.closest?.('button')) return;  // a button chosen with Tab
  if (view !== 'fight' || typing || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  const run = KEYS[e.code] || KEYS[e.code.replace('Numpad', 'Digit')];
  if (!run) return;
  if (!f || f.status === 'done') return;
  e.preventDefault();
  run();
  render();
});

// Virtual time: 20 ms steps, so high speed does not change the outcome.
function advance(ms) {
  for (const end = clock + ms; clock < end;) {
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
