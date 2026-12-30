// The emulator on the pages: every state of the evening and everything that can happen in it, in any order.
addEventListener('load', () => setTimeout(() => {
  const errs = [], ok = (is, what) => { if (!is) errs.push(what); }, one = (s) => document.querySelector(s), text1 = (s) => one(s).textContent, all = (s) => [...document.querySelectorAll(s)];
  addEventListener('error', (e) => errs.push(e.message));
  const set = (k, v) => one(`[data-act=sim-evening][data-k=${k}][data-v="${v}"]`).click(), event = (v) => one(`[data-act=sim-event][data-v=${v}]`);
  const top = () => one('.top').getBoundingClientRect().top;
  const sound = (what) => {
    const s = nextSeats().filter(Boolean);
    ok(new Set(s).size === s.length && s.every((p) => T.players.includes(p)), `${what}: seats ${s}`); ok(T.fights.every((f, i) => f.n === i + 1), `${what}: numbers`); ok(T.fights.includes(F()), `${what}: a fight to show`);
    ok(T.fights.filter((f) => isPlayed(f) && f.status !== 'done').length <= 1, `${what}: one fight at a time`);
  };
  try {
    const at = top(); one('.pages [data-v=fights]').click(); ok(top() === at, 'the app stays where it was'); ok(JSON.stringify(eveningNow()) === JSON.stringify(USUAL_EVENING) && past()[0].status === 'done' && packsText(past()[0]), `one fight is over at first: ${JSON.stringify(eveningNow())}`);
    ok(all('.evening button').every((b) => b.dataset.tip) && all('.evening button').length === 28, `explained ${all('.evening button').length}`);
    for (const people of [0, 3, 4, 5, 7, 12]) for (const played of [0, 1, 3, 5, 7, 10, 12]) for (const now of played === 3 ? [0, 1, 2, 3] : [0, 1]) {
      if (!people && (played || now)) continue;
      const e = { people, played, now, packs: 0 }, what = JSON.stringify(e); makeEvening(people ? e : { people }); render();
      const is = eveningNow(); ok(is.people === people && is.played === played && is.now === now, `${what} is ${JSON.stringify(is)}`); sound(what); ok(people < 1 || !nextSeats().some(Boolean), `${what}: nobody is chosen yet`);
      for (const v of Object.keys(EVENTS).sort(() => Math.random() - 0.5)) { if (!event(v).disabled) event(v).click(); sound(`${what} ${v}`); }
      { view = 'results'; render(); view = 'fight'; render(); view = 'fights'; render(); }
    }
    makeEvening({ people: 7, played: 2, now: 0 }); T.way = 'wait'; view = 'fights'; render(); {
      const line = () => [0, 1, 2, 3].map((k) => one(`[data-next="${k}"]`).value), arrow = (k, by) => one(`.move[data-k="${k}"][data-by="${by}"]`), at = () => all('.pick, .move, .next button').map((x) => { const r = x.getBoundingClientRect(); return [r.x, r.y, r.width]; }).join(), [a, b, c, d] = line(), place = at();
      arrow(0, 1).click(); ok(String(line()) === String([b, a, c, d]), 'to the right'); ok(document.activeElement === arrow(1, 1), 'the arrow goes with the player');
      arrow(1, 1).click(); arrow(2, 1).click(); ok(String(line()) === String([b, c, d, a]), 'to the end'); ok(document.activeElement === arrow(3, -1), 'and back'); arrow(3, -1).click(); ok(String(line()) === String([b, c, a, d]), 'to the left');
      ok(at() === place, 'nothing moves but the names'); ok(getComputedStyle(arrow(0, -1)).visibility === 'hidden' && getComputedStyle(arrow(3, 1)).visibility === 'hidden', 'the ends');
      one('[data-act=clear]').click(); ok(all('.move').every((x) => x.disabled), 'nobody to move'); one('[data-act=scheme]').click(); arrow(0, 1).click(); const s = String(line()); one('.add').click(); ok(String(F().seats) === s, 'the fight begins so'); view = 'fights';
    }
    set('people', 7); set('now', 0); set('played', 5); ok(all('.played tbody tr:not(.packs)').length === 5 && one('[data-k=played][data-v="5"]').ariaPressed === 'true', 'five fights'); set('packs', 1); ok(all('.packs td[colspan]').filter((x) => x.textContent).length === 5, 'themes');
    set('now', 1); const seat = atTable(); event('table').click(); ok(T.away.length === 1 && seat.includes(T.away[0]), 'left from the table'); event('back').click(); ok(!T.away.length && event('back').disabled, 'back again');
    event('tie').click(); { const f = past().filter((x) => x.status === 'done').at(-1); ok(f.seats.filter((p, k) => won(f, k)).length === 2, 'two winners'); }
    event('three').click(); ok(present().length === 3 && event('three').disabled, 'three left'); set('played', 0); set('now', 0); ok(one('.gather') && one('.next') && !past().length, 'from the beginning'); set('people', 0); ok(!all('.gather [aria-selected=true]').length && all('.gather [role=option]').length > 7, 'nobody yet'); ok(!one('.next'), 'no fight yet');
    ok(one('[data-act=sim-play]').disabled, 'nothing to run yet');
    for (const [now, n] of [[0, 6], [1, 6], [2, 6]]) {
      makeEvening({ people: 7, played: 5, now }); view = 'fights'; render();
      const logs = () => JSON.stringify(T.fights.slice(0, 5).map((f) => [f.n, f.status, f.log])), before = logs(), count = Math.max(6, T.fights.length), seats = going() && String(going().seats);
      one('[data-act=sim-play]').click(); const what = `run ${now}`;
      ok(view === 'fight' && F().n === n && (seats ? String(F().seats) === seats : F().seats.every(Boolean)) && room.playing, `${what}: fight ${F().n}`); ok(logs() === before, `${what}: the played ones are kept`); ok(T.fights.length === count, `${what}: one more at most`);
      sound(what); room.clear();
    }
    makeEvening({ people: 7, played: 5, now: 0 }); view = 'results'; render();
    { const widths = (s) => new Set(all(s).map((x) => Math.round(x.getBoundingClientRect().width))); const w = widths('.grid:not(.one) :is(td.good, td.bad), .one td:nth-child(-n+19):is(.good, .bad)'); ok(w.size === 1, `right and wrong are as wide, in all the tables: ${[...w]}`);
      const places = (g) => [...g.querySelectorAll('tbody tr:first-child > *')].slice(0, 19).map((x) => { const r = x.getBoundingClientRect(); return [r.x, r.width, r.height].map(Math.round); }).join(' '), [top1, ...others] = all('.grid').map(places); ok(others.length === 5 && others.every((x) => x === top1), 'the columns stand one under another'); const heads = all('.grid').map((g) => [...g.querySelectorAll('thead th')].slice(1, 16).map((x) => { const r = x.getBoundingClientRect(); return [x.textContent, ...[r.x, r.width].map(Math.round)]; }).join(' ')); ok(new Set(heads).size === 1, 'the headings are the same in all the tables'); { const wide = all('.grid thead th:not(:first-child, .both)').filter((x) => { const r = document.createRange(); r.selectNodeContents(x); return r.getBoundingClientRect().width > x.clientWidth - 2; }).map((x) => x.textContent); ok(!wide.length, `the headings fit: ${wide}`); }
      ok(all('.grid th span').every((x) => x.scrollWidth <= x.clientWidth), 'the names are whole'); const f = widths('.grid:not(.one) .seat-cell'); ok(f.size === 1, `the fights too: ${[...f]}`); }
    makeEvening({ people: 7, played: 6, now: 1, packs: 1, long: 1 }); view = 'results'; render(); {
      const parts = all('.fights section'), want = [4, 9, 6, 13, 3, 7, themesOf(T.fights[6])], count = (x, s) => x.querySelectorAll(s).length, wins = (f, r) => f.answers.filter((a) => a.result === r).length;
      ok(parts.length === 7 && parts.every((x, i) => count(x, '.theme-name') === want[i]), `themes of each: ${parts.map((x) => count(x, '.theme-name'))}`);
      parts.forEach((x, i) => { const f = T.fights[i], signs = (c) => [...x.querySelectorAll(`td.${c}`)].filter((c2) => /[+−]/.test(c2.textContent)).length;
        ok(signs('good') === wins(f, 'ok') && signs('bad') === wins(f, 'no'), `every answer of fight ${i + 1}`); ok(x.querySelector('h4').textContent.startsWith(`Бой ${f.n}${i < 6 ? '' : ' (идёт)'}. ${packsText(f)}`), 'the heading');
        const rows = [...x.querySelectorAll('tbody tr')], ends = [...x.querySelectorAll('.second th')].map((c) => Math.round(c.getBoundingClientRect().right)).join(), cells = [...rows[0].children].slice(19).filter((c) => !c.classList.contains('gap')).map((c) => Math.round(c.getBoundingClientRect().right)).join(); ok(ends === cells, 'the values stand over the answers'); });
      ok(text1('.theme-name') === `1. ${THEME_NAMES[0]}`, 'the names of the themes'); const box = parts[3].querySelector('.scroll'), edge = () => Math.round(box.querySelector('tbody th').getBoundingClientRect().left); { const was = edge(); box.scrollLeft = 500; ok(box.scrollLeft === 500 && edge() === was, 'the names of the players stay'); }
      { const odd = all('.grid td.some').map((x) => x.getBoundingClientRect()).filter((r) => Math.abs(r.width - r.height) > .6); ok(!odd.length, `square cells: ${odd.length && [odd[0].width, odd[0].height]}`); ok(all('.theme-name').every((x) => x.scrollWidth <= x.clientWidth) && all('.theme-name').some((x) => x.offsetHeight > 40), 'long names take several lines'); ok(text1('.second .total') === 'Σ1', 'the sum has the number of its theme'); }
      { const file = csvText(), at = () => all('#links button, .fights h4, .fights tbody th').map((x) => { const r = x.getBoundingClientRect(); return [r.x, r.y + scrollY, r.width, r.height].map(Math.round); }).join(), all3 = () => [all('.one .theme-name').length > 0, all('.one tbody tr:first-child').every((r) => r.children.length > 19 || details !== 'both'), all('.one').every((x) => [...x.querySelectorAll('thead th')].some((c) => c.textContent === '−50'))].join(); parts[3].querySelector('.scroll').scrollLeft = 0; const was = at();
        for (const [v, want] of [['values', 'false,true,true'], ['themes', 'true,true,false'], ['both', 'true,true,true']]) { one(`[data-act=details][data-v=${v}]`).click(); ok(all3() === want && one(`[data-act=details][data-v=${v}]`).ariaPressed === 'true', `shown ${v}: ${all3()}`); ok(at() === was, `nothing moves: ${v}`); ok(csvText() === file, 'the file has everything'); } }
      const file = csvText(), lines = file.split('\r\n'); ok(!THEME_NAMES.some((x) => file.includes(x)), 'no names of the themes in the file'); ok(T.fights.every((f) => lines.some((x) => x.replaceAll('"', '') === `Бой ${f.n}. ${packsText(f)}`)), 'the headings are in the file');
      const at = lines.findIndex((x) => x.includes('Тема 1: 10')), first = T.fights[0], rows = lines.slice(at + 1, at + 5).map((x) => x.split(';')); ok(lines[at].split(';').length === 37 && rows.every((r, k) => r[0] === first.seats[k] && r.slice(17).reduce((s, x) => s + +x, 0) === seatStats(first, k).total), `the file adds up: ${rows[0]}`);
      set('packs', 0); ok(past().length === 7 && past().every((f) => f.seats.every(Boolean)), 'everybody is still there'); ok(text1('.theme-name') === 'Тема 1' && text1('.fights h4 .link') === 'Записать, что играли', 'nothing is written down');
    }
    makeEvening({ people: 7, played: 12, now: 0 }); view = 'results'; render();
    ok(one('#page').clientWidth >= document.documentElement.clientWidth - 48, `the whole window is used: ${one('#page').clientWidth} of ${document.documentElement.clientWidth}`);
    { const box = one('.grid').closest('.scroll'), left = () => Math.round(one('.grid tbody th').getBoundingClientRect().left - box.getBoundingClientRect().left), first = left(); box.style.width = '700px'; box.scrollLeft = 300; ok(box.scrollLeft === 300 && first === 0 && left() === 0, `the names stay at the edge: ${box.scrollLeft} ${left()}`); box.style.width = ''; }
    { view = 'results'; render(); set('people', 5); set('played', 3); set('long', 1); set('packs', 1); one('[data-act=details][data-v=themes]').click(); const kept = JSON.stringify(eveningNow()); ok(localStorage.getItem('kirjuri-details') === 'themes', 'the view is kept'); one('[data-act=details][data-v=both]').click();
      T = { ...newSet(), fights: [firstFight()], sheet: null }; current = 0; begun = false; beginEvening(); ok(JSON.stringify(eveningNow()) === kept, `the evening is kept: ${JSON.stringify(eveningNow())} ${kept} ${location.hash}`); set('people', 0); begun = false; beginEvening(); ok(!present().length, 'an empty one too'); makeEvening({ people: 7, played: 2, now: 0 }); }
    { makeEvening({ people: 7, played: 7, now: 0, packs: 1, long: 0 }); view = 'fights'; render(); const links = all('.played [data-act=to-results]'); ok(links.length === 7, 'a link to the results for each fight'); links[5].click();
      const at = one('[data-fight="5"]').getBoundingClientRect(); ok(view === 'results' && location.hash === '#results' && text1('[data-fight="5"] h4').startsWith('Бой 6') && at.top >= 0 && at.top < innerHeight, `to the table of that fight ${at.top}`); scrollTo(0, 0); }
    { makeEvening({ people: 7, played: 1, now: 1, packs: 1, long: 0 }); view = 'fight'; const f = F(); f.packs[1].name = f.packs[5].name = THEME_NAMES[5]; render();
      const full = (x) => x.scrollWidth <= x.clientWidth + 1 && x.scrollHeight <= x.clientHeight + 1, place = () => all('.floor .where, .seats, .protocol, .protocol tr').map((x) => { const r = x.getBoundingClientRect(); return [r.x, r.y, r.height].map(Math.round); }).join(), seen = new Set();
      for (let t = 0; t < 6; t++) { ACTIONS.goto({ q: t * 5 }); render(); delete one('.floor .theme .num i').dataset.was;  /* not while the old name slides away */ seen.add(place()); ok(one('.floor .theme .num i').textContent === themeTitle(t) && full(one('.floor .theme .num i')), `the whole name above: ${t}`); }
      ok(seen.size === 1, `nothing moves from theme to theme: ${seen.size}`); ok(all('.protocol .theme button').every((b) => full(b) && getComputedStyle(b).textOverflow !== 'ellipsis'), 'whole names in the table'); }
    view = 'fights'; render(); one('.pages [data-v=fight]').click(); ok(getComputedStyle(one('.evening')).visibility === 'hidden' && top() === at, 'the desk of the fight');
  } catch (e) { errs.push(e.stack); }
  document.body.insertAdjacentHTML('beforeend', `<pre>RESULT evening ${errs.length ? errs.slice(0, 10).join(' ;; ') : 'ok'} | </pre>`);
}, 100));
