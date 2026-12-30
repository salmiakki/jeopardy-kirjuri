// The tab of the fight and «Начать бой N» do the same.
addEventListener('load', () => setTimeout(() => {
  const out = [], ok = (is, w) => { if (!is) out.push(w); }, one = (s) => document.querySelector(s), tab = () => one('.pages [data-v=fight]');
  const state = () => JSON.stringify([view, current, T.fights.map((f) => [f.n, f.seats, f.planned]), T.next, T.ready, T.sample, location.hash]);
  const fresh = (next) => { room.clear(); T = { ...newSet(), players: ['А А', 'Б Б', 'В В', 'Г Г', 'Д Д'], way: 'wait', ready: true, sample: false, next, fights: [firstFight()], sheet: null }; current = 0; view = 'fights'; render(); };
  try {
    for (const next of [null, ['Д Д', '', 'А А', 'Б Б']]) {
      fresh(next); one('.add').click(); const a = state(); fresh(next); tab().click(); ok(state() === a, `the same: ${a} ${state()}`); ok(view === 'fight' && F().planned && !F().seats.includes(firstFight().seats[0]), 'the line-up of the page');
      const seats = String(F().seats); one('.pages [data-v=fights]').click(); ok(text2().includes('Начать бой 1') && [0, 1, 2, 3].map((k) => one(`[data-next="${k}"]`).value).join() === seats && !one('.played'), 'the line-up is still there'); tab().click(); ok(T.fights.length === 1 && String(F().seats) === seats, 'the second time only opens');
    }
    fresh(['', '', '', '']); ok(tab().disabled && one('.add').disabled, 'nobody chosen: both are off');
    fresh(null); T.way = null; render(); ok(tab().disabled && one('.add').disabled, 'no way chosen: both are off');
    fresh(null); T.ready = false; T.sample = true; T.players = ['А А', 'Б Б']; render(); tab().click(); ok(view === 'fight' && String(F().seats.filter(Boolean)) === 'А А,Б Б' && T.ready, 'marked, not handed out');
    fresh(null); T.ready = false; T.sample = true; T.players = []; render(); tab().click(); ok(view === 'fight' && !F().planned && F().seats[0] === firstFight().seats[0], 'nobody marked: as before');
    fresh(null); one('.add').click(); setResult(0, 0, 'ok'); ACTIONS.finish(); render(); view = 'fights'; render(); tab().click(); ok(view === 'fight' && F().n === 1 && T.fights.length === 1, 'a finished fight is only opened');
  } catch (e) { out.push(e.stack); }
  document.body.insertAdjacentHTML('beforeend', `<pre>RESULT tab ${out.length ? out.join(' ;; ') : 'ok'} | </pre>`);
}, 100)); const text2 = () => document.querySelector('#page').textContent;
