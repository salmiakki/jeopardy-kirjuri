# Themes beside the fight

The page for a host who reads from the same laptop: the themes of the pack on the left, the fight (`../score-only/`) on the right, in a frame.

- **Pack:** PDF or DOCX, chosen or dropped anywhere in the window. It stays in this browser (IndexedDB) and is sent nowhere.
- **Without a file:** with `?sim` the questions the emulator is reading, otherwise an invitation to open a file.
- **Views:** the text (`pack-parse.mjs` finds the parts), the document as it is, or both.

## What it uses of the fight

`app.js` has to stay an ordinary script, not a module: the left side reads its names directly.

- reads `F()`, `target()`, `isOpen()`, `zeroOn()`, `firstHalf()`, `zero.q`, `app.base.state`, `F().packs`, `playedElsewhere()`, `emulated()` and `data-theme` of the page;
- calls `render()` and `ACTIONS.goto({ q })`;
- writes `THEMES`: for each theme of the fight `{ short, full, pack, no, questions: [{ text, answer }, …] }` or `null`. `pack` and `no` (the file and the theme's number there) are written down with the fight. Without `questions` the emulator reads its own.

## Checks

`tests/pack.test.mjs` runs in Node, `tests/page.js` in the page, next to the real fight. Both use a made-up pack.
