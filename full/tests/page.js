// Runs inside index.html (added at its end), next to the real fight. Writes «RESULT full ok | …» into the page, as the checks of the fight do.
(async () => {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms)), bad = [], same = (what, got, want) => { if (got !== want) bad.push(`${what}: ${got}, not ${want}`); };
  addEventListener('error', (e) => bad.push(e.message)); addEventListener('unhandledrejection', (e) => bad.push(String(e.reason)));
  try {
    for (let i = 0; i < 100 && !(() => { try { return frame.contentWindow.eval('Boolean(F() && app.base)'); } catch { return false; } })(); i++) await wait(50);
    const wide = () => Math.round(document.querySelector('#pane').offsetWidth), before = wide(), at = () => document.querySelector('#fold').getBoundingClientRect().x, x = at();
    fold(true, false); same('folded', wide(), 52); same('its button stays where it was', at(), x);
    fold(false, false); same('open again', wide(), before);
    setShare(50); same('the border moves', Math.abs(wide() - innerWidth / 2) < 2, true);
  } catch (e) { bad.push(e.message); }
  const el = document.createElement('pre'); el.id = 'result'; el.textContent = `RESULT full${/[?&]sim\b/.test(location.search) ? ' sim' : ''} ${bad.length ? 'FAILED' : 'ok'} | ${bad.join('; ')}`; document.body.append(el);
})();
