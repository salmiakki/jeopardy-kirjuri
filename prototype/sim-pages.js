// The emulator on the pages «Бои» and «Итоги»: an evening in any state, and what can happen in the middle of it.
// Everything goes through the same functions as the real buttons, so what is seen here is what will happen in the game.
'use strict';

const simPeople = () => (PEOPLE
  ? [...firstFight().seats, 'Марк Ветлугин', 'Инна Сойкина', 'Тимур Лозовой', 'Вера Небылица', 'Пётр Выдумкин', 'Анна Выдумкина', 'Олег Сказкин', 'Марк Присказкин', 'Ольга Побаскина', 'Глеб Байкин']
  : [...WHOLE, 'Туу-тикки', 'Филифьонка', 'Морра', 'Тофсла', 'Вифсла', 'Мюмла']);
const LONG_NAME = () => (PEOPLE ? 'Александра-Виктория Преображенская-Заозёрская' : 'Мюмла, старшая сестра Малышки Мю');

// Answers up to question `end`; the strong and the weak differ, so the results are not all alike.
function simAnswers(f, end) {
  const seats = [0, 1, 2, 3].filter((k) => f.seats[k]);
  f.log = []; f.marks = {};
  for (let q = 0; q < end; q++) for (const seat of [...seats].sort(() => Math.random() - 0.5).slice(0, Math.floor(Math.random() * 2.6))) {
    const id = nextId++, ok = Math.random() < 0.55 + 0.1 * (simPeople().indexOf(f.seats[seat]) % 4);
    f.log.push({ type: 'manual', id, q, seat }); f.marks[id] = ok ? 'ok' : 'no';
    if (ok) break;
  }
}
// How far the fight has gone: 0 there is none, 1 the middle, 2 the last question, 3 all the questions are over, but it has not been ended yet.
const stageOf = (f) => (!f ? 0 : f.q >= size(f) ? 3 : f.q === size(f) - 1 ? 2 : 1);
const eveningNow = () => ({ people: present().length, played: past().filter((f) => f.status === 'done').length, now: stageOf(going()), packs: Number(past().some((f) => playedOf(f).length)), long: Number(past().some((f) => f.themes !== USUAL_THEMES)) });
const LENGTHS = [4, 9, 6, 13, 3, 7];  // themes in the fights of an evening where they differ
const THEME_NAMES = ['Каша из топора', 'Рыцари без страха и утюга', 'Чайники', 'Не тот поезд', 'Коты учёные', 'Длинные предлинные названия тем, которые никуда не помещаются', 'Соль', 'Пятница', 'Мосты', 'Всё на букву Ы', 'Забытые зонты', 'Вторые места', 'Бутерброды', 'Лифты', 'Эхо'];
function makeEvening(change) {
  const e = { ...eveningNow(), ...change }, fresh = change.people === 0;
  if (fresh) Object.assign(e, { played: 0, now: 0 });
  if ((change.packs || change.long) && !e.played) e.played = 1;
  const begun = Boolean(e.played || e.now);  // somebody has played, so the line-ups are suggested
  if (begun) e.people ||= 7;
  const pool = simPeople();
  people = pool.map((name, i) => ({ name, fights: pool.length - i }));
  Object.assign(T, { players: pool.slice(0, e.people), away: [], since: {}, next: null, ready: false, way: begun ? 'wait' : null, fights: [firstFight()] });
  let theme = 0;
  const packs = (f) => { f.packs = e.packs ? Array.from({ length: f.themes }, () => ({ pack: theme < 15 ? 'Кубок сгоревшего чайника' : 'Ночь длинных кнопок', no: (theme % 15) + 1, name: THEME_NAMES[theme++ % 15] })) : []; };
  for (let i = 0; i < e.played; i++) { const f = nextFight(); if (e.long) f.themes = LENGTHS[i % LENGTHS.length]; simAnswers(f, size(f)); f.status = 'done'; packs(f); replay(f); }
  if (e.now) { const f = nextFight(), q = [0, 12, size(f) - 1, size(f)][e.now]; simAnswers(f, q); if (!f.log.length) f.log.push({ type: 'manual', id: nextId++, q: 0, seat: f.seats.findIndex(Boolean) }); f.log.push({ type: 'goto', q }); packs(f); replay(f); }
  Object.assign(T, { way: null, next: null });  // who plays next is still to be chosen
  current = T.fights.length - 1;
  undo = []; cursor = null; sought = '';
  room.clear();
}

const any = (list) => list[Math.floor(Math.random() * list.length)];
// Who is playing now or, between the fights, is about to.
const atTable = () => (going() || { seats: nextSeats() }).seats.filter((p) => present().includes(p));
const newcomer = () => simPeople().find((p) => !T.players.includes(p));
// What can happen: [name, tip, is it possible now, what happens].
const EVENTS = {
  new: ['пришёл новый', 'Человек пришёл посреди вечера. Он ждёт с этого момента, а не с первого боя.', () => newcomer(), () => come(newcomer())],
  back: ['вернулся', 'Кто-то из ушедших снова здесь.', () => T.away.length, () => come(T.away[0])],
  long: ['длинное имя', 'Пришёл человек с очень длинным именем: видно, где оно не помещается.', () => !present().includes(LONG_NAME()), () => come(LONG_NAME())],
  rest: ['ушёл, кто отдыхал', 'Уходит тот, кто сейчас не играет и не должен играть следующим.', () => present().some((p) => !atTable().includes(p)), () => leave(any(present().filter((p) => !atTable().includes(p))))],
  table: ['ушёл, кто играет', 'Уходит тот, кто играет сейчас, а между боями тот, кто выбран на следующий.', () => atTable().length, () => leave(any(atTable()))],
  three: ['осталось трое', 'Почти все разошлись: четверых на бой уже не набрать.', () => present().length > 3, () => { while (present().length > 3) leave(present().at(-1)); }],
  tie: ['ничья', 'В последнем сыгранном бою двое делят первое место.', () => past().some((f) => f.status === 'done' && f.seats.filter(Boolean).length > 1), () => {
    const f = past().filter((x) => x.status === 'done').at(-1), [a, b, ...rest] = [0, 1, 2, 3].filter((k) => f.seats[k]);
    f.log = []; f.marks = {};
    [[a, 4, 'ok'], [b, 9, 'ok'], ...rest.map((k, i) => [k, 10 + i, i ? 'no' : 'ok'])].forEach(([seat, q, mark]) => { const id = nextId++; f.log.push({ type: 'manual', id, q, seat }); f.marks[id] = mark; });
    replay(f);
  }],
};
const EVENING = [
  ['people', 'Пришли', [[0, 'никто', 'Пустой список, никто ещё не отмечен.'], ...[3, 4, 5, 7, 12].map((n) => [n, String(n), n === 3 ? 'Меньше четырёх: одно место пустое.' : n === 4 ? 'Ровно на один бой, никто не отдыхает.' : `Играют четверо, ${n - 4} ждут.`])]],
  ['played', 'Сыграно боёв', [[0, 'нет', 'Вечер только начинается.'], ...[1, 3, 5, 7, 10, 12].map((n) => [n, String(n), 'Составы предложены очередью, ответы выдуманные.'])]],
  ['now', 'Идёт бой', [[0, 'нет', 'Перерыв между боями: состав следующего ещё не выбран.'], [1, 'середина', 'Сыграно две темы с небольшим.'], [2, 'перед концом', 'Остался последний вопрос.'], [3, 'конец', 'Вопросы закончились, но бой ещё не завершён.']]],
  ['long', 'Длина боёв', [[0, 'по 6 тем', 'Все бои обычной длины.'], [1, 'разная', 'В боях от 3 до 13 тем.']]],
  ['packs', 'Темы записаны', [[0, 'нет', 'Что играли, не записано.'], [1, 'да', 'У каждого боя есть пакет и номера тем.']]],
];
// The first time these pages are opened there is an evening to look at: the settings chosen last, else one fight that is over.
// Only the settings are kept, not the fights: after a reload a like evening is made up again.
const EVENING_STORE = 'kirjuri-sim-evening', USUAL_EVENING = { people: 7, played: 1, now: 0, packs: 1, long: 0 };
let begun = false;
function beginEvening() {
  if (!SIM || begun) return;
  begun = true;
  if (globalThis.THEMES || past().length || room.playing) return;  // a real pack is open beside it, or something has been played already: that is the evening
  let kept;
  try { kept = JSON.parse(localStorage.getItem(EVENING_STORE)); } catch { /* the usual one */ }
  const good = kept && EVENING.every(([k, , items]) => items.some(([v]) => v === kept[k]) || k === 'people' && Number.isInteger(kept[k]));
  makeEvening(good ? kept : USUAL_EVENING);
}
function eveningHtml() {
  const now = eveningNow(), row = (label, buttons, wide = '') => `<div class="swap ${wide}" role="group" aria-label="${label}"><span>${label}</span>${buttons}</div>`;
  const events = (label, keys) => row(label, keys.map((k) => `<button data-act="sim-event" data-v="${k}" data-tip="${EVENTS[k][1]}" ${EVENTS[k][2]() ? '' : 'disabled'}>${EVENTS[k][0]}</button>`).join(''), 'wide');
  return EVENING.map(([k, label, items]) => row(label, items.map(([v, text, tip]) => `<button data-act="sim-evening" data-k="${k}" data-v="${v}" data-tip="${tip}" aria-pressed="${now[k] === v}">${text}</button>`).join(''))).join('')
    + events('Случилось', ['new', 'back', 'long', 'tie']) + events('Уходят', ['rest', 'table', 'three']);
}
// «Запустить» on a page: the fight that is going on, else the next one. Never one that has been played.
const canRun = () => Boolean(going() || present().length);
function openToRun() {
  if (!canRun()) return false;
  const f = going();
  if (f) ACTIONS.open({ i: T.fights.indexOf(f) }); else {
    if (!nextSeats().some(Boolean)) { const { way } = T; Object.assign(T, { way: 'wait', next: null }); T.next = suggest(); T.way = way; }  // nobody has been chosen: those who have waited longest
    PAGE_ACTIONS['start-next']();
  }
  return true;
}
Object.assign(PAGE_ACTIONS, {
  'sim-evening': (d) => { makeEvening({ [d.k]: +d.v }); try { localStorage.setItem(EVENING_STORE, JSON.stringify(eveningNow())); } catch { /* until the page is closed */ } },
  'sim-event': (d) => { const [, , can, happen] = EVENTS[d.v]; if (can()) happen(); },
});
