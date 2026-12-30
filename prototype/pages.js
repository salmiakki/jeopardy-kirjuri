// The pages around the fight: who is here and who plays next («Бои»), and the results («Итоги»).
// Loaded before app.js, which draws them; everything here is called after both have loaded.
'use strict';

// ---- People ----
// T.players: everybody who has been here in this set of fights; T.away: those of them who are not here now.
// People: all the names ever entered on this computer, to be picked with one click. No name is written in the code.
const PEOPLE_STORE = 'kirjuri-people', SETS_STORE = 'kirjuri-sets';
const readStore = (key) => { try { return SIM ? [] : JSON.parse(localStorage.getItem(key)) || []; } catch { return []; } };
const writeStore = (key, value) => { if (!mayStore) return true; try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { toast(`Не удалось сохранить: ${e.message}`); return false; } };
let people = null, archive = null;  // { name, fights, last, sheet: fights in the spreadsheet, was: other spellings, forgotten }; { name, fights, themes, text }
const regulars = () => people ??= SIM ? simPeople().map((name, i, all) => ({ name, fights: all.length - i })) : readStore(PEOPLE_STORE);
const oldSets = () => archive ??= readStore(SETS_STORE);
const tidy = (s) => s.trim().replace(/\s+/g, ' ');
const today = () => new Date().toLocaleDateString('ru', { day: '2-digit', month: '2-digit', year: 'numeric' });
const newSet = (name = `Игра ${today()}`) => ({ name, players: [], away: [], ready: false, since: {}, way: null, next: null, note: '' });  // note: what was played, in any words
const regularOf = (name) => regulars().find((x) => [x.name, ...x.was || []].some((n) => sameName(n, name)));
// Called by people.js. A name that was corrected or removed here stays so.
function addUsual(list) {
  for (const p of regulars()) p.sheet = 0;
  for (const { name, fights } of list) {
    const p = regularOf(name) || (regulars().push({ name, fights: 0 }), regulars().at(-1));
    p.sheet = (p.sheet || 0) + fights;
  }
  writeStore(PEOPLE_STORE, regulars());
}
const isSample = (name) => WHOLE.includes(name) || firstFight().seats.includes(name);  // never among the usual ones
function remember(name, fights = 0) {
  if (SIM || isSample(name)) return;
  const p = regularOf(name) || (regulars().push({ name, fights: 0 }), regulars().at(-1));
  p.fights += fights; p.last = Date.now(); p.forgotten = false;
  writeStore(PEOPLE_STORE, regulars());
}
// By the surname, the last word of the name; then by the first name.
const surname = (name) => name.split(' ').at(-1);
const byName = (a, b) => surname(a).localeCompare(surname(b), 'ru') || a.localeCompare(b, 'ru');
const often = () => regulars().filter((x) => !x.forgotten).sort((a, b) => Math.max(b.fights, b.sheet || 0) - Math.max(a.fights, a.sheet || 0) || byName(a.name, b.name)).map((x) => x.name);
const present = () => T.players.filter((p) => !T.away.includes(p));
// Have not been here today, the ones who come most often first. Those who have left stay on the list of today.
const absent = () => often().filter((n) => !T.players.some((p) => sameName(p, n)));

// ---- The next fight ----
const isPlayed = (f) => f.log.length > 0 || f.status === 'done';
const past = () => T.fights.filter(isPlayed);
const blank = () => { const f = T.fights.at(-1); return f && !isPlayed(f) ? f : null; };  // there is always a fight to show, even before the first one
const going = () => T.fights.find((f) => isPlayed(f) && f.status !== 'done');
const nextNumber = () => blank()?.n ?? (T.fights.at(-1)?.n ?? 0) + 1;

// "2–3" for two players who share the second and third places; the average, 2.5, is for the sums.
function placeText(f, seat) {
  const mine = seatStats(f, seat).total, all = f.seats.flatMap((p, i) => (p ? [seatStats(f, i).total] : []));
  const first = all.filter((x) => x > mine).length + 1, last = first + all.filter((x) => x === mine).length - 1;
  return first === last ? String(first) : `${first}–${last}`;
}
const won = (f, seat) => /^1(–|$)/.test(placeText(f, seat));
function places(f) {
  const t = f.seats.map((p, i) => (p ? seatStats(f, i).total : NaN));  // NaN: an empty seat never ranks
  return t.map((x) => t.filter((y) => y > x).length + (t.filter((y) => y === x).length + 1) / 2);
}

// Longest wait first; then whoever has played fewer fights in a row, then fewer fights in total.
// Whoever has just come waits from that moment, not from the first fight.
function turnOf(p, fights = past()) {
  const plays = fights.map((f) => f.seats.includes(p)), n = plays.length, last = plays.lastIndexOf(true);
  let streak = 0;
  while (streak < n && plays[n - 1 - streak]) streak++;
  const since = Math.max(last + 1, T.since[p] || 0);
  return { wait: Math.max(0, n - since), streak: since > last + 1 ? 0 : streak, total: plays.filter(Boolean).length };
}
const queueOrder = () => present().map((p) => ({ p, ...turnOf(p) }))
  .sort((a, b) => (a.streak > 0) - (b.streak > 0) || b.wait - a.wait || a.streak - b.streak || a.total - b.total).map((x) => x.p);
const lastSeats = () => past().at(-1)?.seats || ['', '', '', ''];
const waiting = () => queueOrder().filter((p) => !lastSeats().includes(p));

// Lets in everyone who is waiting, four at most. Out go the ones with the longest run of fights,
// the lower place in the last fight breaking ties. Whoever stays keeps their button.
// T.way: 'wait' is this one, 'round' the one below. T.next: chosen by hand, then the page moves nobody.
function suggest() {
  if (!T.way) return ['', '', '', ''];  // no way has been chosen yet: the places are free
  const f = past().at(-1), seats = lastSeats(), here = present();
  if (T.way === 'round' && f) return aroundCircle(seats, here);
  const queue = waiting();
  if (!f) return seats.map(() => queue.shift() || '');
  const place = places(f), next = [...seats];
  const out = seats.map((p, i) => ({ p, i, place: place[i], ...turnOf(p) })).sort((a, b) =>
    here.includes(a.p) - here.includes(b.p) || b.streak - a.streak || b.total - a.total || b.place - a.place).map((x) => x.i);
  const gone = seats.filter((p) => !here.includes(p)).length;
  out.slice(0, Math.max(gone, queue.length)).forEach((i) => { next[i] = queue.shift() || ''; });
  return next;
}
// By turns in a circle: the players sit on a ring in the order they came, four in a row play, and every fight
// the row moves on by as many as are waiting, four at most. Where it ends now is seen from the last fight, so nothing else has to be kept:
// it is the player after whom the ring goes on with somebody who did not play. After a line-up chosen by hand
// there may be several; then it is the one who came in last.
function circle(seats) {
  const ring = T.players, plays = (p) => seats.includes(p), n = ring.length;
  const ends = ring.map((p, i) => ({ p, i })).filter(({ p, i }) => plays(p) && !plays(ring[(i + 1) % n]));
  const end = ends.sort((a, b) => turnOf(a.p).streak - turnOf(b.p).streak)[0]?.i ?? n - 1;
  return [...ring.slice(end + 1), ...ring.slice(0, end + 1)];
}
function aroundCircle(seats, here) {
  const order = circle(seats), queue = order.filter((p) => here.includes(p) && !seats.includes(p)), next = [...seats];
  const out = [...order.filter((p) => seats.includes(p) && !here.includes(p)), ...order.filter((p) => seats.includes(p) && here.includes(p))];
  const empty = seats.flatMap((p, i) => (p ? [] : [i])), gone = out.filter((p) => !here.includes(p)).length;
  for (const i of empty) next[i] = queue.shift() || '';
  for (const p of out.slice(0, Math.max(gone, queue.length))) next[seats.indexOf(p)] = queue.shift() || '';
  return next;
}
// The line-up of a fight that was opened (`planned`) stays until the first press: one can come back here and change it.
const nextSeats = () => { const b = blank(), here = present(); return T.next || (b?.planned ? b.seats.map((p) => (here.includes(p) ? p : '')) : suggest()); };
const byHand = () => nextSeats().join('|') !== suggest().join('|');
const tally = (f, by) => f.seats.filter(Boolean).forEach((p) => { const r = regularOf(p); if (r) r.fights = Math.max(0, r.fights + by); });
// The page suggests again.
function suggestAgain() { const b = blank(); if (b?.planned) { tally(b, -1); b.planned = false; } T.next = null; }
// The next fight, with the line-up of the page. One that nobody has begun is used again.
function nextFight() {
  const seats = [...nextSeats()], n = nextNumber();
  let f = blank();
  if (f?.planned) tally(f, -1);
  if (!f) T.fights.push(f = { ...fight(), n });
  Object.assign(f, { seats, planned: true });
  replay(f);
  seats.filter(Boolean).forEach((p) => remember(p, 1));
  Object.assign(T, { next: null, sample: false });  // the way and how many change stay until they are reset
  return f;
}

// The same person under another spelling is still one: «ё» and «е», spaces, capital letters.
const find = (name) => T.players.find((x) => sameName(x, name)) || regularOf(name)?.name;
function come(name) {
  const p = find(name) || name;
  if (!T.players.includes(p)) T.players.push(p);
  else if (!T.away.includes(p)) return false;
  T.away = T.away.filter((x) => x !== p);
  T.since[p] = past().length;
  remember(p);
  return true;
}
function leave(p) {
  if (gathering()) { T.players = T.players.filter((x) => x !== p); delete T.since[p]; } else T.away.push(p);
  T.next = T.next && T.next.map((x) => (x === p ? '' : x));
}
const isUnused = (p) => !T.fights.some((f) => isPlayed(f) && f.seats.includes(p));
// Names typed in one go: a list from a message, separated by commas or new lines.
const typed = (s) => s.split(/[,;\n]/).map(tidy).filter(Boolean);

// The names of a fight were corrected in its form. A new name in place of one that nobody knows was a slip:
// that one is not here. Somebody known stays here: another person took the seat.
function corrected(was, now) {
  was.forEach((p, i) => {
    if (!p || !now[i] || now.includes(p) || !T.players.includes(p) || !isUnused(p) || T.fights.some((f) => f.seats.includes(p))) return;
    const old = regularOf(p);
    if (find(now[i]) || (old && (old.fights > 1 || old.sheet))) return;
    T.players = T.players.map((x) => (x === p ? now[i] : x));
    T.since[now[i]] = T.since[p] || 0;
    delete T.since[p];
    if (old) { people = regulars().filter((x) => x !== old); remember(now[i], old.fights); }
  });
}
// What follows from the first press of a fight. If it was played under the names it opened with, these are the players.
function settle() {
  if (!T.sample || !T.fights.some(isPlayed)) return;
  T.players = [...new Set([...T.players, ...T.fights.filter(isPlayed).flatMap((f) => f.seats)])].filter(Boolean);
  T.sample = false;
}

// Another name for the same person, in the fights of this set too.
function rename(from, to) {
  for (const f of T.fights) f.seats = f.seats.map((p) => (p === from ? to : p));
  T.players = T.players.map((p) => (p === from ? to : p));
  T.away = T.away.map((p) => (p === from ? to : p));
  T.next = T.next && T.next.map((p) => (p === from ? to : p));
  if (from in T.since) { T.since[to] = T.since[from]; delete T.since[from]; }
  const p = regulars().find((x) => x.name === from);
  if (p) { p.was = [...p.was || [], from]; p.name = to; }
}

// ---- What was played: packs and themes ----
// f.packs: for each theme of the fight { pack, no, name } or null: the pack, its number there, its name. A fight may take themes of several packs.
// THEMES: the themes of the opened file, written by the page around (inline-questions/): { short, full, pack, no } for each theme of the fight.
const themeAt = (f) => Math.floor(f.q / 5);
// A theme that is over keeps its record, whatever file is opened later.
const isOver = (f, t) => f.status === 'done' || t < themeAt(f);
const themeData = (f, t) => (isOver(f, t) && f.packs[t]) || globalThis.THEMES?.[t] || f.packs[t];
function recordThemes(f) {
  if (f.status === 'done') return;
  for (let t = 0; t < f.themes; t++) {
    const x = globalThis.THEMES?.[t];
    if (x?.pack && !(isOver(f, t) && f.packs[t])) f.packs[t] = { pack: x.pack, no: x.no, name: x.short };
  }
}
const playedOf = (f) => (isPlayed(f) ? f.packs.slice(0, f.status === 'done' ? f.themes : usedThemes(f)).filter((x) => x?.pack) : []);
const themeKey = (x) => `${x.pack}\n${x.no}`;
// The themes of the other fights, of the old sets too: a new fight goes on after them.
const playedElsewhere = (f) => [...T.fights.filter((x) => x !== f).flatMap(playedOf).map(themeKey), ...oldSets().flatMap((s) => s.themes || [])];
// «Пакет: 1–3, 5»
const packsText = (f) => packsLine(playedOf(f));
function packsLine(packs) {
  const by = new Map();
  for (const x of packs) if (x?.pack) by.set(x.pack, [...by.get(x.pack) || [], +x.no]);
  return [...by].map(([pack, all]) => {
    const runs = [];
    for (const n of all) if (n) { if (runs.at(-1)?.[1] === n - 1) runs.at(-1)[1] = n; else runs.push([n, n]); }
    return `${pack}${runs.length ? `: ${all.length > 1 ? 'темы' : 'тема'} ${runs.map(([a, b]) => (a === b ? a : `${a}–${b}`)).join(', ')}` : ''}`;
  }).join('; ');
}
// The same line typed by hand, for a pack that was not opened or could not be read: a map for packsFrom, or what is wrong.
function readLine(line, f) {
  const d = new Map();
  let t = 0;
  for (const part of line.split(/[;\n]/).map(tidy).filter(Boolean)) {
    const [, pack, list] = /^(.+?)[\s:,]*(?<![\p{L}])тем[аы]?[\s:]*(\d[\d\s,–—-]*)$/iu.exec(part) || /^(.+?)\s*:\s*(\d[\d\s,–—-]*)$/.exec(part) || [, part.replace(/\s*:$/, ''), ''];
    const runs = list.replace(/\s*[–—-]\s*/g, '-').split(/[\s,]+/).filter(Boolean).map((x) => /^(\d+)(?:-(\d+))?$/.exec(x));
    if (runs.some((r) => !r || !+r[1] || +(r[2] ?? r[1]) < +r[1])) return `Не получилось разобрать номера: ${list}`;
    const count = runs.reduce((s, r) => s + (+(r[2] ?? r[1]) - r[1]) + 1, 0);
    if (t + Math.max(1, count) > f.themes) return `Тем получается больше, чем в бою: в нём ${f.themes}`;
    d.set(`pack${t}`, pack);
    if (!count) t++;
    for (const [, a, b = a] of runs) for (let no = +a; no <= +b; no++) { d.set(`pack${t}`, pack); d.set(`no${t}`, String(no)); t++; }
  }
  // A theme that stays the same keeps its name.
  if (t) packsFrom(d, f).forEach((x, i) => { const old = f.packs.find((o) => o?.pack && x && themeKey(o) === themeKey(x)); if (old?.name) { d.set(`pack${i}`, x.pack); d.set(`no${i}`, String(x.no || '')); d.set(`name${i}`, old.name); } });
  return d;
}
function packForm(f) {
  const packs = [...new Set([...T.fights.flatMap((x) => x.packs), ...oldSets().flatMap((s) => (s.themes || []).map((x) => ({ pack: x.split('\n')[0] })))].map((x) => x?.pack).filter(Boolean))];
  const row = (t) => { const x = f.packs[t] || {}; return `<tr><th>${t + 1}</th><td><input name="pack${t}" value="${esc(x.pack || '')}" list="packs" autocomplete="off" aria-label="Пакет темы ${t + 1}"></td>
    <td><input name="no${t}" type="number" min="1" value="${x.no || ''}" aria-label="Номер в пакете"></td><td><input name="name${t}" value="${esc(x.name || '')}" autocomplete="off" aria-label="Название темы ${t + 1}"></td></tr>`; };
  return `<label class="pack-line">Что играли <input name="line" value="${esc(packsLine(f.packs))}" autocomplete="off" placeholder="Название пакета: темы 7–12"></label><p class="hint wrong" id="line-note"></p><table class="pack-form"><thead><tr><th>Тема</th><th>Пакет</th><th>№ в пакете</th><th>Название</th></tr></thead><tbody>${Array.from({ length: f.themes }, (_, t) => row(t)).join('')}</tbody></table>
    <datalist id="packs">${packs.map((p) => `<option>${esc(p)}</option>`).join('')}</datalist>
    <p class="hint">Достаточно заполнить первую строку: пустые продолжают предыдущую, тот же пакет и следующая тема.</p>`;
}
function packsFrom(d, f) {
  const out = [];
  for (let t = 0; t < f.themes; t++) {
    const [pack, no, name] = ['pack', 'no', 'name'].map((k) => tidy(d.get(`${k}${t}`) || '')), up = out[t - 1];
    if (pack || no || name) out.push({ pack: pack || up?.pack || '', no: +no || (up && up.no && (!pack || pack === up.pack) ? up.no + 1 : null), name });
    else out.push(up?.pack ? { pack: up.pack, no: up.no ? up.no + 1 : null, name: '' } : null);
  }
  return out;
}

// ---- «Бои» ----
const manyFights = (n) => `${n} ${plural(n, 'бой', 'боя', 'боёв')}`;
let sought = '';  // what is typed in the field: the list shows only those
let cursor = null;  // the row the arrows are on: a name, or NEW, the row that adds what is typed
const NEW = '+';
// One field and one column of names, the same before the first fight and later. The focus stays in the field.
const pool = () => (gathering() ? [...often(), ...T.players.filter((p) => !regularOf(p) || regularOf(p).forgotten)] : [...absent(), ...T.away]).sort(byName);
function rows() {
  const q = plain(sought), list = pool().filter((p) => !q || plain(p).startsWith(q) || plain(p).split(' ').some((w) => w.startsWith(q)));
  return q && !find(sought) ? [...list, NEW] : list;
}
const pointed = (list = rows()) => (list.includes(cursor) ? cursor : sought ? list[0] : null);
function pickHtml() {
  const list = rows(), at = pointed(list), here = present();
  const row = (p, i) => `<button type="button" role="option" id="who-${i}" tabindex="-1" class="${p === at ? 'at' : ''}" aria-selected="${here.includes(p)}" ${p === NEW ? `data-act="add" data-p="${esc(tidy(sought))}">Добавить: ${esc(tidy(sought))}` : `data-act="${here.includes(p) ? 'leave' : 'come'}" data-p="${esc(p)}">${esc(p)}`}</button>`;
  return `<form id="who"><input name="n" role="combobox" aria-expanded="true" aria-controls="who-list" ${at ? `aria-activedescendant="who-${list.indexOf(at)}"` : ''} placeholder="${gathering() ? 'Найти или вписать' : 'Добавить ещё'}" aria-label="Кто пришёл: найти в списке или вписать нового" autocomplete="off">
    <div id="who-list" role="listbox" aria-label="Игроки" aria-multiselectable="true">${list.map(row).join('') || `<p class="hint">${sought ? 'Уже здесь' : gathering() ? 'Впишите имена. В следующий раз их можно будет выбрать' : 'Впишите имя'}</p>`}</div></form>`;
}

// Before the first fight the names stay where they are and are only marked, so that one can go through them quickly.
// The fight beside them is there as soon as somebody has come. T.ready: it has been opened.
const gathering = () => !T.ready && !past().length;
function gatherHtml() {
  const n = present().length, key = (k, text) => `<span><kbd>${k}</kbd> ${text}</span>`;
  return `<section class="gather"><h3>Кто пришёл: ${n}</h3>
    ${pickHtml()}
    <p class="hint keys">${key('↑', '')}${key('↓', 'выбрать')}${key('Enter', 'или')}${key('пробел', 'отметить')}</p>
    <p class="links-of"><button class="link" data-act="unmark" ${n ? '' : 'disabled'}>Сбросить отметки</button>${SIM ? '' : '<button class="link" data-act="people">Список и таблица…</button>'}</p></section>`;
}

function fightsHtml() {
  const seats = nextSeats(), here = present(), now = going(), n = nextNumber();
  const count = Object.fromEntries(T.players.map((p) => [p, past().filter((f) => f.seats.includes(p)).length]));
  const byFights = (a, b) => count[a] - count[b] || byName(a, b), listed = [...here].sort(byFights);  // whoever has played less is higher
  const person = (p) => {
    const total = count[p];
    const left = T.away.includes(p);
    return `<li class="${left ? 'left' : ''}"><i>${left ? '' : `${listed.indexOf(p) + 1}.`}</i><span title="${esc(p)}">${esc(p)}</span><b>${total ? manyFights(total) : ''}</b><button role="switch" aria-checked="${!left}" data-act="${left ? 'come' : 'leave'}" data-p="${esc(p)}" aria-label="${esc(p)} играет"></button></li>`;
  };
  // Changes places with the neighbour. The ends have no way out: the arrow is hidden, its room is kept.
  const move = (k, by) => `<button type="button" class="move ${seats[k + by] === undefined ? 'none' : ''}" data-act="move" data-k="${k}" data-by="${by}" ${seats[k] || seats[k + by] ? '' : 'disabled'} aria-label="${`P${k + 1}: поменять местами с P${k + 1 + by}`}" title="Поменять местами с P${k + 1 + by}">${icon(by < 0 ? 'left' : 'right')}</button>`;
  const cards = seats.map((p, k) => `<label class="pick" ${seatStyle(k)}><span>P${k + 1}<i>${move(k, -1)}${move(k, 1)}</i></span><select data-next="${k}" aria-label="P${k + 1}"><option value="" aria-label="Никого">—</option>${[...here].sort(byName).map((x) => `<option>${esc(x)}</option>`).join('')}</select></label>`).join('');
  const some = seats.filter(Boolean).length;
  const ways = [['random', '', `${icon('dice')}Случайно`, 'Посадить случайных из тех, кто здесь, на случайные места. Ещё раз: другой состав.'],
    ['scheme', 'wait', `${icon('hourglass')}Кто дольше ждёт`, 'Садятся те, кто дольше ждёт, при равенстве те, кто меньше играл. Встают те, кто играл подряд дольше.'],
    ['scheme', 'round', `${icon('round')}По кругу`, 'Все по очереди, в том порядке, в котором пришли: каждый бой садятся следующие по кругу.']].map(([act, v, text, tip]) =>
    `<button class="quiet" data-act="${act}" data-v="${v}" data-tip="${tip}" ${here.length ? '' : 'disabled'}>${text}</button>`).join('');
  // In the order they were played. The whole row opens the fight, not only its button.
  const played = (f, i) => { const packs = packsText(f); return `<tr class="with-packs ${f === now ? 'now' : ''}" data-act="open" data-i="${i}"><th scope="row">${f.n}</th>${f.seats.map((p, k) =>
    `<td>${p ? `<div><span title="${esc(p)}">${esc(p)}</span><b class="${won(f, k) && f.status === 'done' ? 'won' : ''}">${num(seatStats(f, k).total)}</b></div>` : ''}</td>`).join('')}<td><button class="quiet" data-act="open" data-i="${i}" aria-label="Открыть бой ${f.n}">Открыть</button></td></tr><tr class="packs" data-act="open" data-i="${i}"><td></td><td colspan="4">${esc(packs)}</td><td><button class="link" data-act="to-results" data-i="${i}" aria-label="Бой ${f.n} в итогах">Итоги</button></td></tr>`; };
  const rows = T.fights.map((f, i) => (isPlayed(f) ? played(f, i) : '')).join('');
  const seatHeads = [0, 1, 2, 3].map((k) => `<th scope="col" ${seatStyle(k)}>P${k + 1}</th>`).join('');
  const old = oldSets().map((s, i) => `<li><span>${esc(s.name)}</span><small>${manyFights(s.fights)}</small><button class="quiet" data-act="open-set" data-i="${i}">Открыть</button></li>`).reverse().join('');
  const head = `<div class="head"><h2 class="set-name">${esc(T.name)}</h2><button class="quiet" data-act="new-set">Новая игра</button></div>`;
  const sets = old ? `<details class="sets"><summary>Прошлые игры: ${oldSets().length}</summary><ul>${old}</ul></details>` : '';
  const first = gathering(), people = first ? gatherHtml() : `<section class="people" aria-label="Кто здесь">
      <ul>${[...listed, ...[...T.away].sort(byFights)].map(person).join('')}</ul>
      ${pickHtml()}${SIM ? '' : '<p class="links-of"><button class="link" data-act="people">Список и таблица…</button></p>'}</section>`;
  return `${head}
    <div class="setup ${first ? 'first' : ''}">${people}
    <div>${first && !here.length ? '' : `<section class="next"><div class="head"><h3>Следующий: бой ${n}</h3></div><div class="scheme"><div class="ways" role="group" aria-label="Кого посадить">${ways}</div><button class="link reset" data-act="clear" data-tip="Освободить все места и забыть, как выбирали состав." ${some || T.way ? '' : 'disabled'}>Сбросить</button></div>
      <div class="picks">${cards}</div>
      <div class="go">${now ? `<button class="primary add" data-act="open" data-i="${T.fights.indexOf(now)}">Продолжить бой ${now.n}</button>` : `<button class="primary add" data-act="start-next" ${some ? '' : 'disabled'}>Начать бой ${n}${first ? '<kbd>⌘ Enter</kbd>' : ''}</button>`}<span class="warn">${some || now ? '' : 'Выберите, кто играет'}</span></div></section>`}
    ${rows ? `<section class="history"><h3>Сыграно</h3><div class="scroll"><table class="played"><thead><tr><th scope="col" aria-label="Бой"></th>${seatHeads}<td></td></tr></thead><tbody>${rows}</tbody></table></div></section>` : ''}
    ${sets}</div></div>`;
}

// ---- «Итоги» ----
// Colour means only right or wrong here: players change seats from fight to fight.
const comma = (x, digits) => x.toFixed(digits).replace('.', ',');
function totals() {
  const fights = past();
  return [...new Set(fights.flatMap((f) => f.seats).filter(Boolean))].map((p) => {
    const mine = fights.filter((f) => f.seats.includes(p));
    const s = stats(mine.flatMap((f) => f.answers.filter((a) => f.seats[a.seat] === p)));
    return { p, s, place: mine.reduce((x, f) => x + places(f)[f.seats.indexOf(p)], 0) / mine.length, fights: mine.length, themes: mine.reduce((x, f) => x + f.themes, 0) };
  }).sort((a, b) => a.place - b.place || b.s.total - a.s.total);
}
// Right and wrong answers theme by theme, to the right of the results of a fight. Fights differ in length: only the themes that were played.
const themesOf = (f) => (f.status === 'done' ? f.themes : usedThemes(f));
const answerAt = (f, seat, q) => f.answers.findLast((a) => a.seat === seat && a.q === q && /^(ok|no)$/.test(a.result));
const SQUARE = 28;  // px: a cell with an answer or a count is square, see pages.css
const splitWidths = (f) => Array.from({ length: themesOf(f) }, () => [8, ...VALUES.map(() => SQUARE), 38]).flat();
// What the tables of the fights show next to the score: how many answers of each value, the themes one by one, or both.
const DETAILS = { values: 'По номиналам', themes: 'По темам', both: 'И то и другое' };
let details = 'both';
try { const kept = localStorage.getItem('kirjuri-details'); if (DETAILS[kept]) details = kept; } catch { /* both */ }
// In the header, on the results only.
const detailsHtml = () => (view !== 'results' || !past().length ? '' : `<div class="details" role="group" aria-label="Что показывать в боях">${Object.entries(DETAILS).map(([k, text]) => `<button data-act="details" data-v="${k}" aria-pressed="${details === k}">${text}</button>`).join('')}</div>`);
function splitOf(f) {
  const gap = '<td class="gap"></td>', each = (one) => Array.from({ length: themesOf(f) }, (_, t) => gap + one(t)).join('');
  const title = (t) => esc(f.packs[t]?.name ? `${t + 1}. ${f.packs[t].name}` : `Тема ${t + 1}`);
  return {
    // The name of a theme, if it is written down, is only on the page and never in the file.
    names: each((t) => `<th colspan="6" class="theme-name">${title(t)}</th>`),
    // As high as the longest name, also when the themes are not shown: the rows stay where they are.
    room: `<div class="room" aria-hidden="true">${Array.from({ length: themesOf(f) }, (_, t) => `<i>${title(t)}</i>`).join('')}</div>`,
    values: each((t) => `${VALUES.map((v) => `<th>${v}</th>`).join('')}<th class="total" aria-label="Очки за тему ${t + 1}">Σ<sub>${t + 1}</sub></th>`),
    row: (k) => each((t) => {
      const mine = VALUES.map((v, i) => answerAt(f, k, t * 5 + i)), all = stats(f.answers.filter((a) => a.seat === k && Math.floor(a.q / 5) === t));
      return mine.map((a, i) => (a ? `<td class="${a.result === 'ok' ? 'good' : 'bad'} some" aria-label="${VALUES[i]}: ${a.result === 'ok' ? 'верно' : 'неверно'}">${a.result === 'ok' ? '+' : '−'}</td>` : '<td></td>')).join('') + `<td class="part">${mine.some(Boolean) ? num(all.total) : ''}</td>`;
    }),
  };
}
function resultsHtml() {
  const fights = past(), all = totals(), cell = (x, cls = '') => `<td class="${cls}">${x}</td>`, gap = '<td class="gap"></td>';
  if (!all.length) return '<div class="head"><h2>Итоги</h2></div><p class="hint">Появятся после первого ответа.</p>';
  const counts = (list, cls) => gap + list.map((x) => cell(x || '', `${cls} ${x ? 'some' : ''}`)).join('');
  const answers = (s) => counts(s.right, 'good') + counts(s.wrong, 'bad');
  const values = gap + VALUES.map((v) => `<th>${v}</th>`).join('') + gap + VALUES.map((v) => `<th>−${v}</th>`).join('');
  // The columns go as in the spreadsheet; the scores by fight are not in it, so they come last.
  const sums = (s) => cell(num(s.total)) + cell(num(s.plus)) + cell(num(s.minus)) + cell(s.ok) + cell(s.no);
  const sumHead = '<th>Место</th><th class="total" aria-label="Очки">Σ</th><th class="total" aria-label="Очки за верные ответы">Σ+</th><th class="total" aria-label="Очки за неверные ответы">Σ−</th>';
  const both = '<th colspan="2" class="both">Ответы<span><i>+</i><i>−</i></span></th>';
  // One set of widths for all the tables here, so the same columns stand one under another.
  const five = [8, ...VALUES.map(() => SQUARE)], shared = [208, 46, 46, 46, 46, 34, 34, ...five, ...five], each1 = Math.max(50, Math.ceil(92 / fights.length));
  const table = (cls, widths) => `<table class="grid ${cls}" style="width:${widths.reduce((a, b) => a + b)}px"><colgroup>${widths.map((w) => `<col style="width:${w}px">`).join('')}</colgroup>`;
  const name = (p) => `<span title="${esc(p)}">${esc(p)}</span>`;
  const rows = all.map(({ p, s, place, fights: n, themes }) => `<tr><th><div>${name(p)}</div></th>${cell(comma(place, 2))}${sums(s)}${answers(s)}${gap}${cell(n)}${cell(themes)}${cell(s.ok + s.no ? `${comma(100 * s.ok / (s.ok + s.no), 1)}%` : '')}${gap}${fights.map((f) => {
    const k = f.seats.indexOf(p);
    return k < 0 ? cell('') : cell(num(seatStats(f, k).total), `seat-cell ${f.status === 'done' && won(f, k) ? 'won' : ''}`);
  }).join('')}</tr>`).join('');
  const each = fights.map((f) => {
    const place = places(f), order = [0, 1, 2, 3].filter((k) => f.seats[k]).sort((a, b) => place[a] - place[b]);
    const packs = packsText(f), i = T.fights.indexOf(f), split = splitOf(f), counted = details !== 'themes', themed = details !== 'values', two = (html) => !themed ? html : html.replaceAll('<th', '<th rowspan="2"').replaceAll('<td', '<td rowspan="2"');
    return `<section data-fight="${i}"><h4>Бой ${f.n}${f.status === 'done' ? '' : ' (идёт)'}${packs ? `. ${esc(packs)}` : ''}<button class="link ${packs ? 'pen' : ''}" ${packs ? 'title="Изменить"' : ''} data-act="packs" data-i="${i}" aria-label="${packs ? 'Изменить' : 'Записать'}, что играли в бою ${f.n}">${packs ? icon('edit') : 'Записать, что играли'}</button></h4>
      <div class="scroll">${table('one', [...(counted ? shared : shared.slice(0, 7)), ...(themed ? splitWidths(f) : [])])}<thead><tr>${two(`<th>${split.room}</th>${sumHead}${both}${counted ? values : ''}`)}${themed ? `${split.names}</tr><tr class="second">${split.values}` : ''}</tr></thead><tbody>
      ${order.map((k) => `<tr><th><div><small>P${k + 1}</small>${name(f.seats[k])}</div></th>${cell(placeText(f, k))}${sums(seatStats(f, k))}${counted ? answers(seatStats(f, k)) : ''}${themed ? split.row(k) : ''}</tr>`).join('')}</tbody></table></div></section>`;
  }).join('');
  return `<div class="head"><h2 class="set-name">${esc(T.name)}</h2><button class="quiet" data-act="csv">Скачать CSV</button></div>
    <div class="note">${T.note ? `<p>${esc(T.note)}</p>` : ''}<button class="link ${T.note ? 'pen' : ''}" ${T.note ? 'title="Изменить"' : ''} data-act="note" aria-label="${T.note ? 'Изменить запись' : 'Записать'}, что играли за всю игру">${T.note ? icon('edit') : 'Записать, что играли'}</button></div>
    <div class="scroll">${table('', [...shared, 8, 34, 40, 66, 8, ...fights.map(() => each1)])}<thead><tr><th></th>${sumHead}${both}${values}${gap}<th>Бои</th><th>Темы</th><th>Точность</th>${gap}${fights.map((f) => `<th>Бой ${f.n}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
    <h3 class="by">По боям</h3><div class="fights">${each}</div>`;
}
// Semicolons and decimal commas: Excel and Google Sheets with Russian or Finnish settings open it as a table.
function csvText() {
  const fights = past(), q = (x) => (/[";\n]/.test(x) ? `"${String(x).replaceAll('"', '""')}"` : x);
  const counts = (s) => [s.total, s.plus, s.minus, s.ok, s.no, ...s.right, ...s.wrong], head = ['Место', 'Очки', 'Очки+', 'Очки-', 'Ответы+', 'Ответы-', ...VALUES, ...VALUES.map((v) => -v)];
  // Every question is a column to the right: the points won or lost. The names of the themes stay out of the file.
  const questions = (f) => [...Array(themesOf(f) * 5).keys()], points = (f, k) => questions(f).map((q) => { const a = answerAt(f, k, q); return a ? (a.result === 'ok' ? 1 : -1) * VALUES[q % 5] : ''; });
  const rows = [['Игрок', ...head, 'Бои', 'Темы', ...fights.map((f) => `Бой ${f.n}`)],
    ...totals().map(({ p, s, place, fights: n, themes }) => [p, comma(place, 2), ...counts(s), n, themes, ...fights.map((f) => { const k = f.seats.indexOf(p); return k < 0 ? '' : seatStats(f, k).total; })]),
    ...fights.flatMap((f) => [[], [`Бой ${f.n}${packsText(f) ? `. ${packsText(f)}` : ''}`], ['Игрок', ...head, ...questions(f).map((q) => `Тема ${Math.floor(q / 5) + 1}: ${VALUES[q % 5]}`)], ...f.seats.flatMap((p, k) => (p ? [[p, placeText(f, k), ...counts(seatStats(f, k)), ...points(f, k)]] : []))]),
    ...(T.note ? [[], ['Что играли', T.note]] : [])];
  return `\ufeff${rows.map((r) => r.map(q).join(';')).join('\r\n')}`;
}

const PAGES = { fights: fightsHtml, results: resultsHtml };
// Drawn piece by piece, so that what is typed, the focus and the place on the page survive.
let asked = false;  // the field has the focus as soon as the page asks who has come
// The names of the next line-up in motion. Only pictures of the names move, over the page: the lists already show
// the new ones and can be used at once. `motion` is set by a button and starts after the page has been redrawn.
let motion = null, moving = [], arrive = null;  // arrive: where to scroll on the page that opens
function stopMotion() { moving.forEach((x) => x.remove()); moving = []; document.querySelectorAll('[data-next]').forEach((s) => s.getAnimations().forEach((a) => a.id === 'hide' && a.cancel())); }
function picture(k, names, frames, options) {
  const s = document.querySelector(`[data-next="${k}"]`), r = s.getBoundingClientRect(), g = getComputedStyle(s), box = document.createElement('div'), tape = document.createElement('div');
  box.className = 'moving'; box.ariaHidden = 'true';
  Object.assign(box.style, { left: `${r.left + scrollX}px`, top: `${r.top + scrollY}px`, width: `${r.width - parseFloat(g.paddingRight)}px`, height: `${r.height}px`, lineHeight: `${r.height}px`, paddingLeft: `${parseFloat(g.paddingLeft) + parseFloat(g.borderLeftWidth)}px`, font: '', fontFamily: g.fontFamily, fontSize: g.fontSize, fontWeight: g.fontWeight });
  tape.append(...names.map((p) => Object.assign(document.createElement('div'), { textContent: p || '—' })));
  box.append(tape); document.body.append(box); moving.push(box);
  s.animate([{ color: 'transparent' }, { color: 'transparent' }], { duration: options.duration, id: 'hide' });
  const turn = tape.animate(frames(), { fill: 'forwards', ...options });
  turn.onfinish = () => { box.remove(); moving = moving.filter((x) => x !== box); };
  return box;
}
// Two players change places: one goes a little above, the other below, so that they do not cover each other.
function fly(a, b) {
  const at = (k) => document.querySelector(`[data-next="${k}"]`).getBoundingClientRect(), seats = nextSeats();
  for (const [k, from, up] of [[a, b, 1], [b, a, -1]]) {
    const was = at(from), now = at(k), x = was.left - now.left, y = was.top - now.top;
    picture(k, [seats[k]], () => [{ transform: `translate(${x}px, ${y}px)` }, { transform: `translate(${x / 2}px, ${y / 2 + 15 * up}px)` }, { transform: 'none' }], { duration: 380, easing: 'ease-in-out' }).classList.add('free');
  }
}
// By chance: the names roll by like the digits of the score, and stop one after another.
function reel(was) {
  const here = present();
  nextSeats().forEach((p, k) => {
    const between = Array.from({ length: 5 + 2 * k }, () => here[Math.floor(Math.random() * here.length)]), names = [was[k], ...between, p];
    picture(k, names, () => [{ transform: 'none' }, { transform: `translateY(${-100 * (names.length - 1)}%)` }], { duration: 550 + 170 * k, easing: 'cubic-bezier(.2,.75,.25,1)' });
  });
}
function renderPage(el) {
  const fresh = document.createElement('div');
  fresh.innerHTML = PAGES[view]();
  sync(el, fresh);
  const ask = view === 'fights' && gathering();
  if (ask && !asked) $('#who').n.focus({ preventScroll: true });
  asked = ask;
  if (el.querySelector('[data-next]')) nextSeats().forEach((p, k) => { el.querySelector(`[data-next="${k}"]`).value = p; });
  if (motion && el.querySelector('[data-next]') && !still.matches) { stopMotion(); motion(); }
  motion = null;
  arrive?.();
  arrive = null;
}
// The tab of a fight that nobody has started does the same as «Начать бой N», with the line-up on the page.
// Not if its names were typed in by hand before anybody was marked, or if the emulator is already at it.
const tabStarts = () => /fights|results/.test(view) && F() === blank() && !going() && present().length > 0
  && !(gathering() && !T.sample) && !(room.tasks.length && room.fight === F());
// The way between the pages, in the top bar. The room for the number is kept.
const navHtml = (f) => {
  const at = view === 'setup' ? 'fight' : view, off = tabStarts() && !nextSeats().some(Boolean), b = (v, text) => `<button data-act="view" data-v="${v}" ${off && v === 'fight' ? 'disabled' : ''} ${v === at ? 'aria-current="page"' : ''}>${text}</button>`;
  return `<nav class="pages ${view === 'fight' && doubts(f).length ? 'beside-doubt' : ''}" aria-label="Разделы">${b('fights', 'Бои')}<h1>${b('fight', `Бой ${f.n}`)}</h1>${b('results', 'Итоги')}</nav>`;
};

// The address of the page: #fights, #fight-6, #results. «Back» goes to the page before; inline-questions/ repeats it, and the title, in its own.
let address = null;
const addressNow = () => (view === 'fights' || view === 'results' ? `#${view}` : `#fight-${F().n}`);
function writeAddress() {
  const now = addressNow();
  document.title = `${{ fights: 'Бои', results: 'Итоги' }[view] || `Бой ${F().n}`} · Kirjuri`;
  if (now === address) return;
  stopMotion();
  // The first time nothing is added: the page has just been opened at some address.
  if (address !== null) history.pushState(null, '', now);
  address = now;
}
function readAddress() {
  const [, page, n] = /^#(fights|results|fight)(?:-(\d+))?$/.exec(location.hash) || [];
  if (!page) return false;
  const i = T.fights.findIndex((f) => f.n === +n);
  if (i >= 0) current = i;
  view = page; editing = false; asked = false;
  return true;
}
addEventListener('popstate', () => { if (!app.second && readAddress()) { address = addressNow(); render(); } });

// ---- What the buttons do ----
const PAGE_ACTIONS = {
  come: (d) => { come(d.p); afterPick(d.p); },
  add: (d) => { come(d.p); toast(`Новый игрок: ${d.p}`); afterPick(d.p); },
  leave: (d) => leave(d.p),

  random: () => {
    const left = present(), draw = () => left.splice(Math.floor(Math.random() * left.length), 1)[0] || '', old = nextSeats(), before = old.join('|');
    motion = () => reel(old);
    T.next = [draw(), draw(), draw(), draw()];
    if (present().length > 1 && T.next.join('|') === before) PAGE_ACTIONS.random();  // the same again would look like a dead button
  },
  clear: () => Object.assign(T, { way: null, next: ['', '', '', ''] }),
  move: (d) => {
    const k = +d.k, to = k + +d.by, s = [...nextSeats()];
    if (s[to] === undefined) return;
    [s[k], s[to]] = [s[to], s[k]];
    T.next = s;
    motion = () => fly(k, to);
    // From the keyboard the same player can be moved on.
    const b = (by) => document.querySelector(`.move[data-k="${to}"][data-by="${by}"]:not(.none)`);
    (b(d.by) || b(-d.by))?.focus({ preventScroll: true });
  },
  unmark: () => { T.players = []; T.since = {}; T.next = null; cursor = null; },
  'to-results': (d) => { view = 'results'; arrive = () => document.querySelector(`.fights [data-fight="${d.i}"]`)?.scrollIntoView({ block: 'start' }); },
  scheme: (d) => { T.way = d.v; suggestAgain(); },
  'start-next': () => {
    if (going() || !nextSeats().some(Boolean)) return;
    const f = nextFight();
    T.ready = true;
    ACTIONS.open({ i: T.fights.indexOf(f) });
  },
  details: (d) => { details = d.v; try { localStorage.setItem('kirjuri-details', details); } catch { /* until the page is closed */ } },
  note: () => { const box = $('#dlg-note'); box.returnValue = 'cancel'; $('#note-text').value = T.note || ''; box.showModal(); },
  packs: (d) => {
    const f = T.fights[+d.i], box = $('#dlg-packs');
    box.returnValue = 'cancel'; box.dataset.i = d.i;
    $('#packs-of').textContent = `Что играли в бою ${f.n}`;
    $('#packs-line').value = packsLine(f.packs);
    checkLine();
    box.showModal();
    $('#packs-line').select();
  },
  csv: () => {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csvText()], { type: 'text/csv' })), download: `${T.name}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
  people: () => {
    listPeople();
    $('#dlg-people').returnValue = 'cancel';
    $('#dlg-people').showModal();
  },
  'new-set': () => {
    $('#dlg-set').returnValue = 'cancel';
    $('#set-name').value = `Игра ${today()}`;
    $('#dlg-set').showModal();
  },
  'open-set': (d) => {
    const s = oldSets()[+d.i];
    if (going()) return toast(`Сначала закончите бой ${going().n}`);
    if (!putAway(+d.i)) return;
    load(s.text);
    room.clear(); undo = []; view = 'fights';
  },
};
function listPeople() {
  $('#people-list').innerHTML = regulars().filter((x) => !x.forgotten).sort((a, b) => byName(a.name, b.name)).map((x) => `<li><input value="${esc(x.name)}" data-was-name="${esc(x.name)}" aria-label="Имя"><button type="button" class="quiet" data-forget aria-label="Забыть: ${esc(x.name)}" title="Забыть. На сыгранные бои не влияет">×</button></li>`).join('');
}
globalThis.addEventListener('people', () => { if ($('#dlg-people').open) listPeople(); });
// The set on the screen goes to the old ones; the one that is opened leaves them. False: it could not be saved, so nothing changes.
function putAway(opening = -1) {
  const before = oldSets(), rest = before.filter((_, i) => i !== opening);
  archive = past().length ? [...rest, { name: T.name, fights: past().length, themes: past().flatMap(playedOf).map(themeKey), text: pack() }] : rest;
  if (writeStore(SETS_STORE, archive)) return true;
  archive = before;
  return false;
}

function afterPick(p) {
  cursor = gathering() ? find(p) : null;
  sought = $('#who').n.value = '';
}
document.addEventListener('input', (e) => { if (e.target.closest('#who')) { sought = /[,;]/.test(e.target.value) ? '' : e.target.value.trim(); cursor = null; render(); } });
// A press on a row leaves the focus in the field, so that the keyboard goes on from there.
document.addEventListener('mousedown', (e) => { if (e.target.closest?.('#who-list')) { e.preventDefault(); $('#who').n.focus({ preventScroll: true }); } });
document.addEventListener('keydown', (e) => {
  if (view !== 'fights' || document.querySelector('dialog[open]')) return;
  if (gathering() && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); PAGE_ACTIONS['start-next'](); return render(); }
  const field = e.target;
  if (!field.closest?.('#who') || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
  const list = rows(), i = list.indexOf(pointed(list));
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') cursor = list[e.key === 'ArrowDown' ? (i + 1) % list.length : (i <= 0 ? list.length : i) - 1] ?? null;
  else if (e.key === ' ' && !field.value && i >= 0) return e.preventDefault(), take(list[i]);
  else if (e.key === 'Escape') { if (!field.value) return field.blur(); field.value = sought = ''; cursor = null; } else return;
  e.preventDefault();
  render();
  $('#who-list .at')?.scrollIntoView({ block: 'nearest' });
});
// What Enter does with a row. Somebody found by typing is only marked: a second Enter would take the mark off.
function take(p) {
  if (p === NEW) PAGE_ACTIONS.add({ p: tidy(sought) });
  else if (sought) { if (!come(p)) toast(`${p}: уже здесь`); afterPick(p); } else if (present().includes(p)) leave(p); else { come(p); afterPick(p); }
  render();
  $('#who-list .at')?.scrollIntoView({ block: 'nearest' });
}
document.addEventListener('paste', (e) => {  // a list with a name on each line: the field itself would glue them together
  const text = e.clipboardData?.getData('text') || '';
  if (!e.target.closest?.('#who') || !text.includes('\n')) return;
  e.preventDefault();
  e.target.value = typed(text).join(', ');
  sought = '';
  render();
});
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'who') return;
  e.preventDefault();
  const field = e.target.n, names = typed(field.value);
  if (names.length < 2 && !/[,;]/.test(field.value)) { const p = pointed(); if (p) take(p); else if (names.length) { toast(`${find(names[0])}: уже здесь`); afterPick(names[0]); render(); } return; }
  for (const name of names) if (!come(name)) toast(`${find(name)}: уже здесь`);
  field.value = sought = ''; cursor = null;
  render();
  field.focus();
});
document.addEventListener('change', (e) => {
  if (!e.target.dataset.next) return;
  // Picking someone who already has a seat swaps the two.
  const seats = [...nextSeats()], k = +e.target.dataset.next, other = e.target.value ? seats.indexOf(e.target.value) : -1;
  if (other >= 0) { seats[other] = seats[k]; motion = () => fly(k, other); }
  seats[k] = e.target.value;
  T.next = seats;
  render();
});
document.querySelector('#people-list').addEventListener('click', (e) => e.target.closest('[data-forget]')?.parentElement.remove());
document.querySelector('#dlg-people').addEventListener('close', () => {
  if ($('#dlg-people').returnValue !== 'ok') return;
  const rows = [...document.querySelectorAll('#people-list input')].map((x) => [x.dataset.wasName, tidy(x.value) || x.dataset.wasName]);
  const twin = rows.find(([, a], i) => rows.some(([, b], k) => k < i && sameName(a, b)));
  if (twin) { toast(`Два игрока записаны одинаково: ${twin[1]}`); $('#dlg-people').showModal(); return; }
  for (const x of regulars()) if (!rows.some(([was]) => was === x.name)) x.forgotten = true;
  for (const [was, now] of rows) if (was !== now) rename(was, now);
  writeStore(PEOPLE_STORE, regulars());
  render();
});
// What will be written is shown while it is typed; what cannot be read cannot be saved.
function checkLine() {
  const f = T.fights[+$('#dlg-packs').dataset.i], d = readLine($('#packs-line').value, f), bad = typeof d === 'string';
  $('#packs-note').textContent = bad ? d : d.size ? `Запишется: ${packsLine(packsFrom(d, f))}` : 'Запись будет пустой';
  $('#packs-ok').disabled = bad;
}
document.querySelector('#dlg-note').addEventListener('close', () => { if ($('#dlg-note').returnValue === 'ok') { T.note = $('#note-text').value.trim(); render(); } });
document.querySelector('#packs-line').addEventListener('input', checkLine);
document.querySelector('#dlg-packs').addEventListener('close', () => {
  const f = T.fights[+$('#dlg-packs').dataset.i], line = $('#packs-line').value;
  if ($('#dlg-packs').returnValue !== 'ok' || line === packsLine(f.packs)) return;
  const d = readLine(line, f);
  if (typeof d === 'string') return;
  f.packs = d.size ? packsFrom(d, f) : [];
  render();
});
// In the form of a fight the line and the rows are two ways to write the same.
document.addEventListener('input', (e) => {
  const form = e.target.closest?.('#lineup');
  if (!form || !/^(line|pack|no)\d*$/.test(e.target.name)) return;
  const f = F();
  if (e.target.name !== 'line') { form.line.value = packsLine(packsFrom(new FormData(form), f)); $('#line-note').textContent = ''; form.line.setCustomValidity(''); return; }
  const d = readLine(form.line.value, f), bad = typeof d === 'string';
  $('#line-note').textContent = bad ? d : '';
  form.line.setCustomValidity(bad ? d : '');
  if (!bad) for (let t = 0; t < f.themes; t++) for (const k of ['pack', 'no', 'name']) form[`${k}${t}`].value = d.get(`${k}${t}`) || '';
});
document.querySelector('#dlg-set').addEventListener('close', () => {
  if ($('#dlg-set').returnValue !== 'ok') return;
  if (going()) return toast(`Сначала закончите бой ${going().n}`);
  const here = $('#set-keep').checked ? present() : [];
  if (!putAway()) return;
  // The spreadsheet is chosen again: the first fight must not be written over the first fight of the old set.
  T = { ...newSet(tidy($('#set-name').value) || undefined), way: T.way, players: here, fights: [fight('', '', '', '')], sheet: null };
  current = 0; undo = []; view = 'fights';
  room.clear();
  render();
});
