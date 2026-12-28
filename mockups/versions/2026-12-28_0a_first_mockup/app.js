// Clickable mockup: everything lives in memory, nothing is saved or sent.
'use strict';

const VALUES = [10, 20, 30, 40, 50], USUAL_THEMES = 6, MAX_THEMES = 20, TIMER_MS = 10000;
const SEAT = [['--p1', '#fff'], ['--p2', '#fff'], ['--p3', '#1a1600'], ['--p4', '#fff']];
const RESULT = { ok: 'верно', no: 'неверно', void: 'не считать', dis: 'спорный', '': 'без отметки' };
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
const fight = (...seats) => ({ seats, answers: [], q: 0, cut: [], status: 'new', themes: USUAL_THEMES });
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
live.status = 'live';
live.q = 7;
live.answers = [
  answer(0, 10, 3, 'ok', 640), answer(1, 20, 0, 'ok', 1210), answer(2, 30, 3, 'no', 380), answer(2, 30, 0, 'ok', 2050),
  answer(4, 50, 3, 'dis', 1730), answer(5, 10, 1, 'ok', 890), answer(6, 20, 3, 'ok', 455),
];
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
let view = 'fight', current = 3, phase = 'idle', floorId = null, startedAt = 0, undo = [];
let base = true, online = true, queue = 0;
const F = () => T.fights[current];
const floor = () => F().answers.find((a) => a.id === floorId);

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

const isOpen = (a) => a.result === '' || a.result === 'dis';

function toast(text) {
  $('#toast').textContent = text;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { $('#toast').textContent = ''; }, 2600);
}

function remember() {
  undo.push(JSON.stringify({ f: F(), current, phase: phase === 'running' ? 'idle' : phase, floorId }));
  queue++;
}

function flush() {
  if (!online || !queue) return;
  queue = 0;
  renderTop();
}

// ---- Game actions ----
function goTo(q) {
  F().q = Math.max(0, Math.min(size(F()), q));
  phase = 'idle';
  floorId = null;
}

function start() {
  if (F().q >= size(F()) || F().status === 'done') return;
  F().status = 'live';
  phase = 'running';
  floorId = null;
  startedAt = performance.now();
}

function buzz(seat) {
  const f = F();
  if (f.q >= size(f) || f.status === 'done') return;
  if (!f.seats[seat]) return toast(`За P${seat + 1} никого нет`);
  if (phase === 'answer' && floor()?.result === '') return toast('Сначала отметьте ответ или начните заново');
  if (f.answers.some((a) => a.q === f.q && a.seat === seat && a.result !== 'void'))
    return toast(`${f.seats[seat]} уже отвечает на этот вопрос`);
  remember();
  f.status = 'live';
  const falseStart = phase !== 'running';
  const a = answer(f.q, VALUES[f.q % 5], seat, '', falseStart ? null : Math.round(performance.now() - startedAt), falseStart);
  f.answers.push(a);
  floorId = a.id;
  phase = 'answer';
}

function mark(result) {
  const a = floor();
  if (phase !== 'answer' || !a) return;
  remember();
  a.result = result;
  if (result === 'ok') goTo(a.q + 1);
  else { phase = 'idle'; floorId = null; }
}

const ACTIONS = {
  view: (d) => { view = d.v; },
  start,
  buzz: (d) => buzz(+d.seat),
  mark: (d) => mark(d.r),
  next: () => { remember(); goTo(F().q + 1); },
  goto: (d) => { remember(); goTo(+d.q); },
  cut: () => {
    const f = F(), q = f.q;
    remember();
    f.cut = [...f.cut, q];
    f.answers = f.answers.filter((a) => a.q !== q);
    goTo(q + 1);
    toast('Вопрос снят, очки за него убраны');
  },
  undo: () => {
    if (!undo.length) return toast('Отменять нечего');
    const s = JSON.parse(undo.pop());
    current = s.current;
    T.fights[current] = s.f;
    ({ phase, floorId } = s);
    queue++;
  },
  open: (d) => { current = +d.i; phase = 'idle'; floorId = null; undo = []; view = 'fight'; },
  finish: () => {
    const left = F().answers.filter(isOpen).length;
    if (left) return toast(`Сначала решите ${left} ${plural(left, 'ответ', 'ответа', 'ответов')} в списке справа`);
    remember();
    F().themes = usedThemes(F());  // ended early: drop the themes nobody played
    F().status = 'done';
    phase = 'idle';
    view = 'setup';
    toast(`${current + 1} бой завершён`);
  },
  reopen: () => { remember(); F().status = 'live'; },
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
    remember();
    f.themes = n;
    goTo(f.q);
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
  'toggle-base': () => { base = !base; },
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
  $('#links').innerHTML = [[base ? '--ok' : '--no', base ? 'База подключена' : 'База не подключена'], net]
    .map(([c, t]) => `<button data-act="open-link" style="--c:var(${c})">${t}</button>`).join('');
  $('#base-btn').textContent = base ? 'Отключить (для макета)' : 'Выбрать базу';
  $('#net-btn').textContent = online ? 'Показать, как будет без сети' : 'Вернуть сеть';
}

function floorHtml(f) {
  const theme = Math.floor(f.q / 5) + 1, value = VALUES[f.q % 5];
  const head = f.q < size(f) ? `<div class="q"><span>Тема ${theme} из ${f.themes}</span><b>${value}</b></div>` : '';
  if (f.status === 'done') {
    return `<section class="floor"><div class="who">Бой завершён</div><div class="idle">
      <button class="primary" data-act="view" data-v="setup">Следующий бой</button><button data-act="view" data-v="results">Итоги</button><button data-act="reopen">Вернуться к правке</button></div></section>`;
  }
  if (f.q >= size(f)) {
    return `<section class="floor"><div class="who">Вопросы закончились</div><div class="idle">
      <button class="primary" data-act="finish">Завершить бой</button><button data-act="themes" data-step="1">Ещё одна тема</button><button data-act="undo">Отменить <kbd>U</kbd></button></div></section>`;
  }
  const a = floor();
  if (phase === 'answer' && a) {
    const how = a.falseStart ? 'фальстарт' : `${(a.ms / 1000).toFixed(2).replace('.', ',')} с`;
    return `<section class="floor p" ${seatStyle(a.seat)} aria-live="assertive">${head}
      <div class="who">${esc(f.seats[a.seat])}<small>${how}</small></div>
      <div class="marks">
        <button class="ok" data-act="mark" data-r="ok">Верно, +${a.value} <kbd>Y</kbd></button>
        <button class="no" data-act="mark" data-r="no">Неверно, −${a.value} <kbd>N</kbd></button>
        <button data-act="mark" data-r="void">Не считать <kbd>0</kbd></button>
        <button data-act="mark" data-r="dis">Спорный <kbd>D</kbd></button>
      </div></section>`;
  }
  const running = phase === 'running';
  return `<section class="floor ${running ? 'running' : ''}">${head}
    <div class="who">${running ? '<span id="clock">10</span>' : 'Ждём START'}<small>${running ? 'Можно нажимать' : 'Ведущий запускает таймер с пульта'}</small></div>
    <div class="idle">
      ${running ? '' : '<button class="primary" data-act="start">START <kbd>S</kbd></button>'}
      <button data-act="next">Следующий вопрос <kbd>→</kbd></button>
      <button data-act="cut">Снять вопрос <kbd>X</kbd></button>
      <button data-act="undo" ${undo.length ? '' : 'disabled'}>Отменить <kbd>U</kbd></button>
    </div></section>`;
}

function boardHtml(f) {
  let h = '<span></span>' + VALUES.map((v) => `<span style="text-align:center">${v}</span>`).join('');
  for (let q = 0; q < size(f); q++) {
    if (q % 5 === 0) h += `<span>Тема ${q / 5 + 1}</span>`;
    const pips = f.answers.filter((a) => a.q === q && a.result !== 'void').map((a) =>
      `<i class="pip ${a.result === 'no' ? 'no' : isOpen(a) ? 'open' : ''}" ${seatStyle(a.seat)} style="font-style:normal">${a.seat + 1}</i>`).join('');
    const cls = f.cut.includes(q) ? 'cut' : q === f.q ? 'now' : q < f.q ? 'past' : '';
    h += `<button class="cell ${cls}" data-act="goto" data-q="${q}" ${f.status === 'done' ? 'disabled' : ''}
      aria-label="Тема ${Math.floor(q / 5) + 1}, ${VALUES[q % 5]}">${pips || (q < f.q ? '–' : VALUES[q % 5])}</button>`;
  }
  return `<div class="board">${h}</div>`.replace(/(style="--pc[^"]*)" style="/g, '$1;');
}

function renderFight() {
  const f = F(), now = f && floor();
  if (!f) return '<div class="head"><h1>Боёв ещё не было</h1></div><p><button class="primary" data-act="view" data-v="setup">Выбрать состав</button></p>';
  const seats = f.seats.map((name, i) => {
    if (!name) return `<div class="seat empty" ${seatStyle(i)}><span class="d">P${i + 1}</span><span class="n">Никого</span></div>`;
    const s = seatStats(f, i);
    return `<button class="seat ${now?.seat === i ? 'on' : ''}" ${seatStyle(i)} data-act="buzz" data-seat="${i}">
      <span class="d">P${i + 1} <kbd>${i + 1}</kbd></span><span class="n">${esc(name)}</span>
      <span class="s">${num(s.total)}</span><span class="d">верно ${s.ok}, неверно ${s.no}</span></button>`;
  }).join('');
  const open = f.answers.filter(isOpen).length;
  const log = [...f.answers].reverse().map((a) => `<li ${seatStyle(a.seat)}>
      <span>${esc(f.seats[a.seat])}</span>
      <select data-answer="${a.id}" class="${isOpen(a) ? 'open' : ''}" aria-label="Результат: ${esc(f.seats[a.seat])}, ${a.value}">
        ${Object.entries(RESULT).map(([k, t]) => `<option value="${k}" ${k === a.result ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <span class="hint">${a.q === null ? '' : `тема ${Math.floor(a.q / 5) + 1}, `}${a.value}${a.falseStart ? ', фальстарт' : a.ms ? `, ${(a.ms / 1000).toFixed(2).replace('.', ',')} с` : ''}</span></li>`).join('');
  return `<div class="head"><h1>${current + 1} бой</h1>
      ${f.status === 'new' ? '<button class="quiet" data-act="edit-lineup">Изменить состав</button>' : f.status === 'done' || f.q >= size(f) ? '' : '<button class="quiet" data-act="finish">Завершить бой</button>'}</div>
    <div class="fight"><div>${floorHtml(f)}<div class="seats">${seats}</div>${f.answers.some((a) => a.q === null) ? '' : boardHtml(f) + (f.status === 'done' ? '' : themeStepper(f.themes, usedThemes(f)))}</div>
    <aside class="log"><h2>Ответы</h2><p class="${open ? 'warn' : 'hint'}" style="margin-top:4px">${open ? `Ждут решения: ${open}` : 'Любой результат можно изменить'}</p>
      <ol>${log}</ol></aside></div>`;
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
  $('#main').innerHTML = { setup: renderSetup, fight: renderFight, results: renderResults }[view]();
}

// ---- Events ----
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  ACTIONS[b.dataset.act](b.dataset);
  render();
});

document.addEventListener('change', (e) => {
  const d = e.target.dataset;
  if (d.answer) {
    remember();
    const a = F().answers.find((x) => x.id === +d.answer);
    a.result = e.target.value;
    if (a.id === floorId && a.result) { if (a.result === 'ok') goTo(a.q + 1); else { phase = 'idle'; floorId = null; } }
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
  current = 0; phase = 'idle'; floorId = null; undo = []; view = 'setup';
  toast('Вкладка создана (в макете ничего не отправлено)');
  render();
});

// e.code is the key's position, so the keys work with the Russian layout too.
const KEYS = {
  KeyS: () => start(), KeyY: () => mark('ok'), KeyN: () => mark('no'), Digit0: () => mark('void'), KeyD: () => mark('dis'),
  KeyU: ACTIONS.undo, KeyX: ACTIONS.cut, ArrowRight: ACTIONS.next,
  Digit1: () => buzz(0), Digit2: () => buzz(1), Digit3: () => buzz(2), Digit4: () => buzz(3),
};
document.addEventListener('keydown', (e) => {
  const f = F(), editing = /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || document.querySelector('dialog[open]');
  if (view !== 'fight' || editing || e.repeat || e.metaKey || e.ctrlKey || e.altKey || !KEYS[e.code]) return;
  if (!f || (f.status === 'done') || (f.q >= size(f) && e.code !== 'KeyU')) return;
  e.preventDefault();
  KEYS[e.code]();
  render();
});

setInterval(() => {
  if (phase !== 'running') return;
  const left = TIMER_MS - (performance.now() - startedAt);
  if (left > 0) { const c = $('#clock'); if (c) c.textContent = Math.ceil(left / 1000); return; }
  remember();
  goTo(F().q + 1);
  toast('Время вышло, следующий вопрос');
  render();
}, 100);
setInterval(flush, 1200);
if (['#setup', '#results'].includes(location.hash)) view = location.hash.slice(1);
render();
