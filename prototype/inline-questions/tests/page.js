// Runs inside index.html (added at its end), next to the real fight. Writes «RESULT full ok | …» into the page, as the checks of the fight do.
(async () => {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms)), until = async (is, what) => { for (let i = 0; i < 100; i++) { if (is()) return; await wait(50); } throw new Error(`waited in vain: ${what}`); };
  const bad = [], same = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`); };
  addEventListener('error', (e) => bad.push(e.message)); addEventListener('unhandledrejection', (e) => bad.push(String(e.reason)));
  const sim = /[?&]sim\b/.test(location.search), fight = () => frame.contentWindow, app_ = (code) => fight().eval(code), seen = (el) => getComputedStyle(el).visibility !== 'hidden';
  try {
    await until(() => { try { return app_('Boolean(F() && app.base)') && globalThis.openPack; } catch { return false; } }, 'the fight and the left side');
    document.head.insertAdjacentHTML('beforeend', '<style>* { transition: none !important; }</style>');  // headless Chrome with virtual time does not move them
    await wait(300);
    same('answers are hidden at first', [hiding, document.querySelector('#hide').ariaPressed], [true, 'true']);
    const { LINES } = await import('./made-up-pack.mjs');
    if (sim) {
      await until(() => PACK.themes.length, 'the questions of the emulator');
      const x = app_('emulated()');
      same('themes as in the emulator', PACK.themes.map((t) => t[0]), [...x].map((t) => t.title));
      same('the question on the left', text.querySelector('.q.cur .big p').textContent, x[0].questions[0].text);
    } else same('without a file: the invitation', document.body.classList.contains('empty'), true);
    // A document is made here, so no file is needed.
    const zip = new JSZip(), xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    zip.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
    zip.file('_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    zip.file('word/document.xml', `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${LINES.map((s) => `<w:p><w:r><w:t xml:space="preserve">${xml(s)}</w:t></w:r></w:p>`).join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000"/></w:sectPr></w:body></w:document>`);
    const data = await zip.generateAsync({ type: 'uint8array' });
    await openPack('made-up.docx', data, 'replace', false);
    document.querySelector('[data-mode=both]').click(); setHiding(false); goTo(0); follow(); await wait(200);
    same('themes of the file', PACK.themes.map((t) => t[0]), ['Кухонная. (Туве Чайникова)', 'Погодная. (Снусмумрик)']);
    const card = () => text.querySelector('.q.cur') || text;
    same('no full stop, stress mark kept', card().querySelector('.ans b').textContent, 'ча\u0301йник');
    same('the name in the fight', fight().THEMES[0].short, 'Кухонная');
    app_("ACTIONS.view({ v: 'results' }); render()"); follow(); same('the address is that of the page of the app', [location.hash, document.title], ['#results', 'Итоги · Kirjuri']); app_("ACTIONS.view({ v: 'fight' }); render()"); follow(); same('and of the fight', [location.hash, document.title], ['#fight-1', 'Бой 1 · Kirjuri']);
    app_('render()'); same('written down with the fight', app_('F().packs.slice(0, 2)'), [{ pack: 'made-up', no: 1, name: 'Кухонная' }, { pack: 'made-up', no: 2, name: 'Погодная' }]);
    same('for the emulator: without stress marks', fight().THEMES[0].questions[0], { text: 'В ЭТОМ ПРЕДМЕТЕ кипятят воду.', answer: 'чайник' });
    same('for the emulator: without the note to the host', fight().THEMES[0].questions[1].text, 'ЕЮ едят суп.');
    goTo(4); await wait(100); same('an abbreviation keeps its full stop', card().querySelector('.ans b').textContent, 'духовка и т. д.');
    same('buttons for the themes the file lacks', document.querySelectorAll('.tabs .need').length, app_('F().themes') - 2);
    goTo(10); await wait(100); same('the file has run out', Boolean(text.querySelector('.lack')), true);
    // Hidden answers: going through the questions opens nothing, neither in the text nor in the document.
    goTo(0); setHiding(true); await wait(500);
    same('hidden', seen(card().querySelector('.ans b')), false);
    goTo(1); await wait(500); same('still hidden after an arrow', [...text.querySelectorAll('.q .ans b')].filter(seen).length, 0);
    document.querySelector('[data-mode=source]').click(); await wait(300);
    same('the document is covered below the question', Boolean(document.querySelector('#original .cover')), true);
    setHiding(false); document.querySelector('[data-mode=parsed]').click(); await wait(100);
    app_('ACTIONS.theme()'); follow(); const first = document.documentElement.dataset.theme; app_('ACTIONS.theme()'); follow();
    same('both halves change the theme together', [first, document.documentElement.dataset.theme].sort(), ['dark', 'light']);
    document.querySelector('#close').click(); await wait(300);
    same('the file is closed', sim ? PACK.themes.length > 0 && !original : document.body.classList.contains('empty'), true);
  } catch (e) { bad.push(e.message); }
  const el = document.createElement('pre'); el.id = 'result'; el.textContent = `RESULT full${sim ? ' sim' : ''} ${bad.length ? 'FAILED' : 'ok'} | ${bad.join('; ')}`; document.body.append(el);
})();
