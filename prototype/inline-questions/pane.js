'use strict';
// The text on the left follows the fight on the right. The fight is the page of the prototype itself, in a frame.
let original = null;  // the opened file as it is: { el, place(theme, question), at(y), zoom(k), layout() }
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
let PACK = { name: '', themes: [] };  // the opened one; pack-parse.mjs says what is in it
const $ = (s) => document.querySelector(s), frame = $('#fight'), text = $('#text'), VALUES = [10, 20, 30, 40, 50];
const inApp = (code) => frame.contentWindow.eval(code);
let chosen = 'theme', mode = 'both', listed = false, sizePx = 18, q = 0, drawn = '';
// Which theme of the pack is played as which theme of the fight.
const played = [];
const opened = new Set(), begun = new Set(), homes = new Map();  // questions of the pack whose answer is open; those the time was started on; the question each press was made on
let packOf = null;
const themeOf = (n) => played[Math.floor(n / 5)] ?? null;

// The file a theme is from, and its number there.
const fileOf = (t) => PACK.files?.findLast((f) => t >= f.from) ?? { name: PACK.name, from: 0 }, placeIn = (t) => t - fileOf(t).from + 1;

// An answer or a form is not a sentence: no full stop at its end, unless it belongs to the word: «С.С.С.Р.», «и т. д.», «XX в.», «Агент К.».
const SHORT = new RegExp([
  String.raw`(?:^|[\s«"“(\[])(?:(?:\p{L}{1,3}\.)+\p{L}{1,3}|(?:\p{L}\.\s?)+\p{L})$`,  // С.С.С.Р., т. д., н. э.
  String.raw`(?:\d|[IVXLC])\s*(?:г|гг|в|вв|р|руб|коп|ч|мин|сек|тыс|стр|см|кг)$`,  // after a number
  String.raw`(?:^|\s)(?:др|пр|проч|св|обл|Inc|Ltd|Co|Corp|Jr|Sr|Mr|Mrs|Dr|St|etc|мл|ст)$`,
  String.raw`\p{Lu}[\p{L}\u0301]+\s(?![IVXАЕЁИОУЫЭЮЯ])\p{Lu}$`,  // a name and an initial, but not «Карл V»
].join('|'), 'u');
const bare = (s) => { const t = String(s ?? '').trim(); const cut = t.replace(/(?<!\.)\.{1,2}$/, '').trimEnd(); return SHORT.test(cut) ? t : cut; };  // two are a slip, three are meant
const fields = (x) => x.slice(0, 7).map((s, i) => esc([1, 2, 5, 6].includes(i) ? bare(s) : s));
const dot = (s) => (/[.!?»]$/.test(s) && !/»$/.test(s) ? s : `${s}.`);
// Stands blurred in place of a hidden text. Its length says nothing about the real one, and it is the same each time.
const NOISE = 'мягкая булка ещё тёплая и чай с лимоном на столе у окна';
function fake(real, lengths) {
  let n = 0;
  for (const c of real) n = (n * 31 + c.charCodeAt(0)) % 9973;
  const fit = lengths.filter((l) => Math.abs(l - real.length) > 3);
  return `<i class="fake" aria-hidden="true">${NOISE.slice(n % 7, n % 7 + fit[n % fit.length]).trim()}</i>`;
}
// The form is what the players have to name: a part of the question, so it is never hidden.
const parts = (x) => { const [ask, answer, also, comment, host, form, reject] = fields(x), pic = x[8], author = esc(x[9]); return { ask, form: (pic ? '<p class="host pic">В вопросе картинка, она в исходнике.</p>' : '') + (form ? `<p class="form"><span class="l">Форма: </span><span>${form}</span></p>` : ''), host: host ? `<p class="host">Ведущему: ${dot(host)}</p>` : '',
  ans: `<p class="ans"><span class="l">Ответ: </span>${fake(answer, [7, 11, 15, 19])}<b>${answer}</b></p>`, more: `${also ? `<p class="more also"><span class="l">Зачёт: </span>${fake(also, [9, 14, 19, 24])}<span>${also}</span></p>` : ''}${reject ? `<p class="more also"><span class="l"><span class="long">Незачёт:</span><span class="short">Незач.:</span> </span>${fake(reject, [9, 14, 19, 24])}<span>${reject}</span></p>` : ''}${comment ? `<p class="more com"><span class="l"><span class="long">Комментарий:</span><span class="short">Комм.:</span> </span>${fake(comment, [22, 28, 34, 40])}<span>${dot(comment)}</span></p>` : ''}${author ? `<p class="more by"><span class="l">Автор: </span>${fake(author, [9, 14, 19, 24])}<span>${dot(author)}</span></p>` : ''}` }; };
const prevHtml = () => `<div class="prev"><p>${esc(brief(PACK.themes[themeOf(was)][0]))}</p>${articleHtml(themeOf(was), was % 5)}</div>`;
// One and the same card alone and in the list of the theme.
const articleHtml = (t, i) => `<article class="q${opened.has(`${t}.${i}`) ? ' open' : ''}" data-t="${t}" data-i="${i}">${oneHtml(t, i)}</article>`;
const themeHtml = (t) => PACK.themes[t][1].map((_, i) => articleHtml(t, i)).join('');
function oneHtml(t, i) {
  const p = parts(PACK.themes[t][1][i]);
  return `<div class="stack"><div class="big"><span class="v">${VALUES[i]}</span>${i === 0 && PACK.themes[t][2] ? `<p class="about">${esc(PACK.themes[t][2])}</p>` : ''}${p.host}<p>${p.ask}</p>${p.form}</div><div class="reply">${p.ans}${p.more}</div></div>`;
}

// Every theme of the file. A theme opens on the spot to be read; the fight does not notice.
let listOf = null;
function drawList() {
  const el = $('#list'), key = PACK;
  if (listOf !== key) {
    listOf = key;
    el.innerHTML = PACK.themes.map(([full, list], t) => { const { name, note } = titleParts(full), file = PACK.files?.length > 1 && fileOf(t);
      return `${file && file.from === t ? `<p class="of-file">${esc(file.name)}</p>` : ''}<details data-list="${t}"><summary><b>${placeIn(t)}.</b><span class="t">${esc(name)}</span><span class="by">${esc(note)}</span><span class="in"></span></summary>${PACK.themes[t][2] ? `<p class="about">${esc(PACK.themes[t][2])}</p>` : ''}${[...list.map((x, i) => [VALUES[i], x]), ...(PACK.themes[t][3] || []).map(([v, x]) => [v, x, true])].map(([v, x, extra]) => { const p = parts(x);
        return `<div class="row"><b>${v}</b><div>${extra ? '<p class="host">Запасной</p>' : ''}${p.host}<p>${p.ask}</p>${p.form}${p.ans}${p.more}</div></div>`; }).join('')}</details>`; }).join('');
    el.scrollTop = 0;
  }
  const here = Math.floor(q / 5);
  for (const x of el.querySelectorAll('details')) { const at = played.indexOf(+x.dataset.list); x.classList.toggle('cur', at >= 0 && at === here); x.querySelector('.in').textContent = at < 0 ? '' : at === here ? 'играем' : `в бою ${at + 1}`; }
}

function show() {
  const t = themeOf(q), i = q % 5;
  // The made-up pack has no file, so there is only its text.
  const lack = t === null && PACK.themes.length > 0 && q < inApp('F().themes') * 5;  // the file has run out, the fight has not
  const now_ = original && !lack ? mode : 'parsed', variant = chosen;
  for (const b of $('#modes').children) { b.ariaPressed = b.dataset.mode === (original ? mode : 'parsed'); b.disabled = !original && b.dataset.mode !== 'parsed'; }
  const empty = !original && !PACK.themes.length;
  $('#close').hidden = !original;
  document.body.className = `${chosen} ${now_}${empty ? ' empty' : ''}${document.body.classList.contains('dropping') ? ' dropping' : ''}`;
  document.body.style.setProperty('--size', `${sizePx}px`);
  $('#only').checked = chosen === 'one';
  $('#hide').disabled = listed;
  $('#only').disabled = listed || now_ === 'source';  // no text to change there
  const here = Math.floor(q / 5);
  $('#tabs').innerHTML = played.map((n, at) => `<button data-theme="${at}" title="${esc(PACK.themes[n][0])}${placeIn(n) === at + 1 ? '' : `, в файле ${placeIn(n)}-я`}" class="${at < here ? 'past' : ''}" aria-current="${at === here}"><b>${at + 1}.</b><span>${esc(brief(PACK.themes[n][0]))}</span></button>`).join('')
    + (PACK.themes.length ? Array.from({ length: Math.max(0, inApp('F().themes') - played.length) }, (_, k) => `<button data-need class="need" aria-current="${played.length + k === here}" title="Тем в файле не хватило. Добавить ещё один"><b>${played.length + k + 1}.</b><span>Нужен ещё файл</span></button>`).join('') : '');
  $('#name').textContent = PACK.files?.length ? fileOf(t ?? PACK.themes.length - 1).name : PACK.name;
  $('#name').title = PACK.files?.length > 1 ? PACK.files.map((f) => f.name).join('\n') : $('#name').textContent;
  // The place in the fight and the place in the file differ when a theme was swapped or added.
  const known = t !== null && PACK.themes[t];
  $('#title').innerHTML = known ? titleHtml(PACK.themes[t][0], Math.floor(q / 5) + 1, placeIn(t)) : lack ? `${here + 1}. Темы в файле кончились` : '';
  $('#tabs').querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  $('#total').textContent = PACK.themes.length;
  $('#all').ariaPressed = listed;
  $('#list').hidden = !listed;
  $('#original').hidden = listed || now_ === 'parsed';
  $('#hgrip').hidden = listed || now_ !== 'both';
  text.hidden = listed || now_ === 'source';
  if (listed) { drawList(); drawn = 'list'; return; }
  if (now_ !== 'parsed') original.place(t, i);
  if (now_ === 'source') { drawn = 'original'; return fitWas(); }
  if (!PACK.themes.length) { text.innerHTML = '<h2>Темы не нашлись</h2><p>Читайте по исходнику. Пакет и номера тем можно записать вручную: кнопка «Имена, номер и темы» над боем.</p>'; drawn = 'none'; return; }
  if (lack) {
    if (drawn !== `lack${here}`) {
      text.innerHTML = `${variant !== 'one' && was !== null ? prevHtml() : ''}<div class="lack"><div><b>Темы в файле кончились</b><span>Перетащите сюда ещё один. Сыгранное останется</span><button data-need>Выбрать файл…</button></div></div>`;
      text.scrollTop = 0; drawn = `lack${here}`;
    }
    return fitWas();
  }
  if (t === null || !PACK.themes[t]) { text.innerHTML = '<h2>Вопросы закончились</h2>'; drawn = ''; return fitWas(); }
  const want = variant === 'one' ? `one${t}.${i}` : `theme${t}`, fresh = want !== drawn;
  const from = variant === 'one' || text.hidden ? null : text.querySelector('.q.cur'), start = from?.getBoundingClientRect().top;  // where it is seen now, also in the middle of a move
  moves.splice(0).forEach((x) => x.cancel());
  if (fresh) {
    text.innerHTML = variant === 'one' ? oneHtml(t, i) : themeHtml(t);
    // The last question of the theme before, just finished: its answer is still to be read out.
    if (variant !== 'one' && i === 0 && was !== null && was === q - 1) text.insertAdjacentHTML('afterbegin', prevHtml());
    drawn = want;
  }
  const before = text.querySelector('.q.cur'), now = text.querySelector(`.q[data-t="${t}"][data-i="${i}"]`);
  if (!now) { fitWas(); if (fresh) text.scrollTop = 0; return; }
  before?.classList.remove('cur');
  now.classList.add('cur');
  fitWas();  // measures, so only after the mark: an answer that is to be hidden must not be drawn even once
  if (fresh) text.scrollTop = 0;  // only now: until the question is marked, a layout would show its answer for a moment
  // Another theme starts at the top; within a theme the text moves only if the question is not fully seen.
  const box = text.getBoundingClientRect(), r = now.getBoundingClientRect();
  // The question before stays in sight too: all of it, or at least its answer, if there is room for that.
  const last = variant === 'one' ? null : now.previousElementSibling?.closest('.q') || text.querySelector('.prev .q');
  const room = box.height - 20, tops = [last, last?.querySelector('.ans')].filter(Boolean).map((x) => x.getBoundingClientRect().top);
  const top = i === 0 && last ? text.firstElementChild.getBoundingClientRect().top : tops.find((y) => r.bottom - y <= room) ?? r.top;
  if (i === 0 && last && r.bottom - top > room) text.scrollTop += (tops.find((y) => r.bottom - y <= room) ?? r.top) - box.top - 12;
  else if (r.bottom > box.bottom - 8 || top < box.top) text.scrollTop += top - box.top - 12;
  if (from) slide(from.dataset, start, now);
}

// Another question: the text is already in its new place and is only drawn moving there, so scrolling by hand is never fought with.
const MOVE_MS = 300, moves = [], still = matchMedia('(prefers-reduced-motion: reduce)');
function slide({ t, i }, start, now) {
  const same = text.querySelector(`.q[data-t="${t}"][data-i="${i}"]`);
  if (still.matches || same === now) return;
  const by = same ? start - same.getBoundingClientRect().top : 0;
  const steps = same ? [{ transform: `translateY(${by}px)` }, { transform: 'none' }] : [{ opacity: 0 }, { opacity: 1 }];
  if (same && Math.abs(by) < 1) return;
  for (const x of text.children) moves.push(x.animate(steps, { duration: MOVE_MS, easing: 'cubic-bezier(.3, 0, .2, 1)' }));
}

// The fight shows the names of its themes. Added themes are the next ones of the pack that are not in the fight yet.
let sent = '';
const brief = (s) => s.replace(/\s*Автор:.*$/, '').replace(/\s*\([^()]*\)\s*$/, '').replace(/([^.\s]{2,})\.$/, '$1') || s;
// What the host in the emulator reads: the questions of the opened file, if all five of the theme were found.
const plain = (s) => s.replace(/\u0301/g, '');
function toRead(t) {
  const five = original ? PACK.themes[t][1] : [];
  return five.length === 5 && five.every((x) => x.found) ? five.map((x) => ({ text: plain(x[0]), answer: plain(bare(x[1])) })) : undefined;
}
// Without a file the emulator makes the questions up; the same ones are shown here.
let madeUp = null, madeUpThemes = 0;
function takeMadeUp() {
  if (original) { madeUp = null; return; }
  const now = inApp("typeof emulated === 'function' ? emulated() : null");
  if (now === madeUp && (now?.length ?? 0) === madeUpThemes) return;
  if (now !== madeUp) { played.length = 0; was = null; }
  madeUp = now; madeUpThemes = now?.length ?? 0;
  const next = { name: now ? 'Вопросы эмулятора' : '', themes: (now || []).map((t) => [t.title, t.questions.map((x) => [x.text, x.answer, '', '', '']), '']) };
  if (packOf === PACK) packOf = next;  // one more theme: what has been opened stays open
  PACK = next; drawn = '';
}
// Which themes the fight plays: those written down for it, then the next ones nobody has played yet, in this fight or another.
let fightOf = null;
function choose() {
  const f = inApp('F()'), key = (t) => (original ? `${packName(t)}\n${placeIn(t)}` : ''), n = f.themes;
  if (fightOf !== f) { if (fightOf && original) { played.length = 0; was = null; } fightOf = f; }
  if (played.length >= n) return;
  const elsewhere = original ? new Set(inApp('playedElsewhere(F())')) : new Set(), all = PACK.themes.map((_, t) => t);
  while (played.length < n) {
    const x = original && f.packs[played.length], mine = x ? all.find((t) => key(t) === `${x.pack}\n${x.no}` && !played.includes(t)) : undefined;
    const next = mine ?? (f.status === 'done' ? undefined : all.find((t) => !played.includes(t) && !elsewhere.has(key(t))));
    if (next === undefined) break;
    played.push(next);
  }
}
const packName = (t) => fileOf(t).name.replace(/\.(pdf|docx)$/i, '');
function share_() {
  const n = inApp('F().themes');
  if (played.length > n) played.length = n;
  choose();
  // Stress marks are for the one who reads aloud: on the left only.
  const names = JSON.stringify(played.map((t) => PACK.themes[t] && { short: plain(brief(PACK.themes[t][0])), full: plain(PACK.themes[t][0]), questions: toRead(t), ...(original && { pack: packName(t), no: placeIn(t) }) }));
  if (names === sent) return;
  sent = names;
  frame.contentWindow.THEMES = JSON.parse(names);
  inApp('render()');
  drawn = '';
  queueMicrotask(() => setTop(topShare));  // another row of themes may have appeared
}
const goTo = (n) => { inApp(`ACTIONS.goto({ q: ${n} }); render()`); follow(); };
let was = null;
function drawWas() {
  const x = was === null ? null : PACK.themes[themeOf(was)]?.[1][was % 5], el = $('#was');
  el.classList.toggle('none', !x);
  if (!x) { el.innerHTML = ''; return fitWas(); }
  const [ask, answer, also, comment, , form, reject] = fields(x), v = VALUES[was % 5];
  const more = (label, value) => (value ? ` <span class="z"><i class="l">${label}: </i>${value}</span>` : '');
  el.innerHTML = `<div><p class="ask"><i class="l">${v} </i>${ask}</p>${form ? `<p class="ask"><i class="l">Форма: </i>${form}</p>` : ''}<p class="w"><i class="l v">${v} </i><i class="l a">Ответ: </i><b>${answer}</b>${more('Зачёт', also)}${more('Незач.', reject)}</p>${comment ? `<p class="c"><i class="l">Комм.: </i>${dot(comment)}</p>` : ''}</div>`;
  fitWas();
}
// It lies at the bottom and is as high as it needs to be; the free room is above it. The question itself is shown when there is room
// for it, what else is accepted has a line of its own when that fits. The current question is served first.
const WAS = 114, LEAST_WAS = 61;  // its usual share when the border is dragged; the least it takes: the answer and a line of the comment
function fitWas() {
  const box = $('#was > div'), set = (px) => document.body.style.setProperty('--was', `${px}px`);
  if (!box) return set(0);
  const both = document.body.classList.contains('both'), stack = text.querySelector(':scope > .stack');
  const all = both ? parseFloat(pane.style.getPropertyValue('--top')) + WAS : pane.clientHeight - pane.querySelector('header').offsetHeight;
  const card = stack ? [...stack.children].reduce((n, x) => n + Math.max(x.scrollHeight, x.offsetHeight), 16) + 36 : 90;
  const free = text.hidden ? WAS : all - card;
  const high = (name) => { box.className = `${name} measure`; const h = box.offsetHeight; box.className = name; return h + 1; };
  let h = high('full split');
  if (h > free) h = high('split');
  if (h > free) h = Math.min(high(''), Math.max(free, LEAST_WAS));  // the comment is cut, all of it is there under the mouse
  box.style.setProperty('--lines', Math.max(1, Math.floor((h - 41) / 20)));
  set(text.hidden ? WAS : h);
}
new ResizeObserver(fitWas).observe($('#pane'));
// The question the fight shows: when the time is up, it stays a little longer than F().q does.
const SHOWN = "zeroOn(F()) || typeof firstHalf === 'function' && firstHalf(F()) ? zero.q : F().q";
function follow() {
  let n;
  try { n = inApp(SHOWN); takeMadeUp(); share_(); } catch { return; }  // still loading
  const { hash } = frame.contentWindow.location;  // the page of the app: fights, a fight, results
  if (hash && hash !== location.hash) history.replaceState(null, '', hash);
  if (document.title !== frame.contentDocument.title) document.title = frame.contentDocument.title;
  document.documentElement.dataset.theme = frame.contentDocument.documentElement.dataset.theme || 'dark';  // the switch is in the app
  if (n !== q) listed = false;  // the game went on: back to the question
  if (n !== q) {
    // Finished in the game, not left with the arrows: its answer and comment are still to be read out.
    was = n === q + 1 && inApp("F().log.at(-1)?.type") !== 'goto' ? q : null;
    // An arrow forward may also mean «nobody knew»: only if the time was started on that question. Leafing opens nothing,
    // and with a press that has no mark yet the fight is only ever moved by hand.
    const leafed = was !== null && inApp("Boolean(target(F())) || (({ type, ended }) => type === 'next' && ended === undefined)(F().log.at(-1) ?? {})") && !begun.has(keyOf(was));
    if (was !== null && !leafed) opened.add(keyOf(was));
    if (hiding && was !== null && !opened.has(keyOf(was))) was = null;
    drawWas();
    q = n;
    light();  // before the question is drawn: its answer must not flash
    show();
  }
  if (!drawn) show();
  light();
}
// The answer is quiet while the question is read and lights up when it is needed: somebody has pressed, or the time is up and the fight has stayed on this question.
// It can also be hidden until then, so that the host plays along. It opens only for a question somebody has pressed on or whose time is up,
// and stays open there. Going through the questions with the arrows opens nothing, also when a press without a mark goes along.
let hiding = false, fight = null, covered = '';
const keyOf = (n) => `${themeOf(n)}.${n % 5}`;
function light() {
  const f = inApp('F()'), a = inApp('target(F())'), here = a?.q === f.q;
  if (fight !== f || packOf !== PACK) { fight = f; packOf = PACK; opened.clear(); begun.clear(); homes.clear(); }
  if (inApp('app.base.state') === 'running') begun.add(keyOf(q));
  if (here && !homes.has(a.id)) homes.set(a.id, f.q);
  const out = inApp(`zeroOn(F()) || (${SHOWN}) !== F().q || app.base.state === 'timeout' && F().log.at(-1)?.type === 'timeout' && F().log.at(-1).stay`);
  text.classList.toggle('lit', Boolean(here || out));
  if (out || here && homes.get(a.id) === q) opened.add(keyOf(q));
  document.body.dataset.hide = !hiding ? 'no' : opened.has(keyOf(q)) ? 'later' : 'all';
  const paper = $('#original');
  if (original && !paper.hidden) {
    const now = [q, themeOf(q), document.body.dataset.hide, opened.size, PACK.themes.length, paper.scrollHeight, paper.clientWidth, paper.firstChild?.childElementCount > 0].join();
    if (covered !== now) { original.cover(themeOf(q), q % 5, document.body.dataset.hide); covered = now; }
  } else covered = '';
  for (const x of text.querySelectorAll('.q')) x.classList.toggle('open', opened.has(`${x.dataset.t}.${x.dataset.i}`));
}
setInterval(follow, 60);

document.addEventListener('click', (e) => {
  const b = e.target.closest('button, .q');
  if (!b) return;
  const d = b.dataset;
  if ('all' in d) { listed = !listed; original?.forget(); show(); original?.layout(); show(); }
  else if (d.mode) { listed = false; mode = d.mode; drawn = ''; original?.forget(); show(); original?.layout(); show(); }
  else if (d.size && mode === 'source' && original) original.zoom(d.size);
  else if (d.size) { sizePx = Math.min(30, Math.max(14, sizePx + 2 * d.size)); show(); }
  else if (d.theme) { listed = false; drawn = ''; original?.forget(); goTo(+d.theme * 5); }
  else if (d.i && !String(getSelection())) { const at = played.indexOf(+d.t); if (at >= 0) goTo(at * 5 + +d.i); }
  if (b.tagName === 'BUTTON') b.blur();
});
function setHiding(on) { hiding = on; opened.delete(keyOf(q)); if (on && was !== null && !opened.has(keyOf(was))) { was = null; drawWas(); } $('#hide').ariaPressed = on; }
$('#hide').onclick = (e) => { setHiding(!hiding); try { localStorage.setItem('kirjuri-pack-hide', hiding ? 'yes' : 'no'); } catch { /* until the page is closed */ } light(); e.currentTarget.blur(); };
let keptHide;
try { keptHide = localStorage.getItem('kirjuri-pack-hide'); } catch { /* the usual */ }
setHiding(keptHide !== 'no');  // hidden, unless the host has chosen otherwise
$('#original').addEventListener('click', (e) => { if (document.body.dataset.hide === 'all' && (!document.body.classList.contains('source') || e.target.closest('.cover.now'))) { opened.add(keyOf(q)); light(); } });
const setOnly = (on) => { chosen = on ? 'one' : 'theme'; drawn = ''; show(); };
$('#only').addEventListener('change', (e) => {
  setOnly(e.target.checked);
  try { localStorage.setItem('kirjuri-pack-one', e.target.checked ? 'yes' : 'no'); } catch { /* until the page is closed */ }
  e.target.blur();  // the space bar belongs to the fight
});
// The hotkeys of the fight work wherever the last click was.
document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const W = frame.contentWindow, copy = new W.KeyboardEvent('keydown', { code: e.code, key: e.key, shiftKey: e.shiftKey, repeat: e.repeat, bubbles: true, cancelable: true });
  W.document.body.dispatchEvent(copy);
  if (copy.defaultPrevented) e.preventDefault();
  follow();
});
// Folded, the left part is a narrow strip with the same button in the same place.
function fold(on, keep = true) {
  $('.app').classList.toggle('folded', on);
  $('#fold').ariaExpanded = !on;
  $('#fold').title = on ? 'Показать пакет' : 'Свернуть';
  if (keep) try { localStorage.setItem('kirjuri-pack-fold', on ? 'yes' : 'no'); } catch { /* until the page is closed */ }
  if (!on) { original?.layout(); original?.forget(); drawn = ''; show(); setTop(topShare); }
}
$('#fold').addEventListener('click', () => fold(!$('.app').classList.contains('folded')));
// The border between the text and the fight: a share of the window, kept on this computer.
const LEFT = 42, LEAST_TEXT = 320, LEAST_FIGHT = 560, app = $('.app'), grip = $('#grip');
let share = LEFT;
try { share = +localStorage.getItem('kirjuri-pack-left') || LEFT; } catch { /* the usual one */ }
function setShare(pc) {
  const w = innerWidth;
  share = pc;
  app.style.setProperty('--left', `${Math.round(Math.max(LEAST_TEXT, Math.min(w - LEAST_FIGHT, w * pc / 100)))}px`);
}
const keepShare = () => { try { localStorage.setItem('kirjuri-pack-left', share); } catch { /* until the page is closed */ } };
grip.addEventListener('pointerdown', (e) => { e.preventDefault(); grip.setPointerCapture(e.pointerId); app.classList.add('dragging'); });
grip.addEventListener('pointermove', (e) => { if (app.classList.contains('dragging')) setShare(e.clientX / innerWidth * 100); });
for (const end of ['pointerup', 'pointercancel']) grip.addEventListener(end, () => { app.classList.remove('dragging'); keepShare(); original?.layout(); show(); });
grip.addEventListener('dblclick', () => { setShare(LEFT); keepShare(); original?.layout(); show(); });
// The same between the text and the document, when both are shown.
const TOP = 55, LEAST_PART = 150, hgrip = $('#hgrip'), pane = $('#pane');
let topShare = TOP;
try { topShare = +localStorage.getItem('kirjuri-pack-top') || TOP; } catch { /* the usual one */ }
const setTop = (pc) => { topShare = pc; const h = pane.clientHeight - pane.querySelector('header').offsetHeight; pane.style.setProperty('--top', `${Math.round(Math.max(LEAST_PART, Math.min(h - WAS - LEAST_PART, h * pc / 100)))}px`); fitWas(); };
const keepTop = () => { try { localStorage.setItem('kirjuri-pack-top', topShare); } catch { /* until the page is closed */ } show(); };
hgrip.addEventListener('pointerdown', (e) => { e.preventDefault(); hgrip.setPointerCapture(e.pointerId); app.classList.add('dragging', 'rows'); });
hgrip.addEventListener('pointermove', (e) => { if (!app.classList.contains('rows')) return; const from = pane.querySelector('header').getBoundingClientRect().bottom; setTop((e.clientY - from - WAS) / (pane.getBoundingClientRect().bottom - from) * 100); });
for (const end of ['pointerup', 'pointercancel']) hgrip.addEventListener(end, () => { app.classList.remove('dragging', 'rows'); keepTop(); });
hgrip.addEventListener('dblclick', () => { setTop(TOP); keepTop(); });
setTop(topShare);
addEventListener('resize', () => { setShare(share); setTop(topShare); original?.layout(); });
setShare(share);
frame.addEventListener('load', () => { drawn = ''; sent = ''; follow(); });

try { if (localStorage.getItem('kirjuri-pack-fold') === 'yes') fold(true, false); } catch { /* open */ }
try { if (localStorage.getItem('kirjuri-pack-one') === 'yes') setOnly(true); } catch { /* the whole theme */ }
