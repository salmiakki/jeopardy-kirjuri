// Runs inside index.html (added at its end), next to the real fight. Writes «RESULT full ok | …» into the page, as the checks of the fight do.
(async () => {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms)), until = async (is, what) => { for (let i = 0; i < 100; i++) { if (is()) return; await wait(50); } throw new Error(`waited in vain: ${what}`); };
  const bad = [], same = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`); };
  addEventListener('error', (e) => bad.push(e.message)); addEventListener('unhandledrejection', (e) => bad.push(String(e.reason)));
  const sim = /[?&]sim\b/.test(location.search), fight = () => frame.contentWindow, app_ = (code) => fight().eval(code);
  try {
    await until(() => { try { return app_('Boolean(F() && app.base)'); } catch { return false; } }, 'the fight and the left side');
    document.head.insertAdjacentHTML('beforeend', '<style>* { transition: none !important; }</style>');  // headless Chrome with virtual time does not move them
    await wait(300);
    if (sim) {
      await until(() => PACK.themes.length, 'the questions of the emulator');
      const x = app_('emulated()');
      same('themes as in the emulator', PACK.themes.map((t) => t[0]), [...x].map((t) => t.title));
      same('the question on the left', text.querySelector('.q.cur .big p').textContent, x[0].questions[0].text);
    } else same('without the emulator: no themes', document.body.classList.contains('empty'), true);
  } catch (e) { bad.push(e.message); }
  const el = document.createElement('pre'); el.id = 'result'; el.textContent = `RESULT full${sim ? ' sim' : ''} ${bad.length ? 'FAILED' : 'ok'} | ${bad.join('; ')}`; document.body.append(el);
})();
