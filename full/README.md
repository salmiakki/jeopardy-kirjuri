# Themes beside the fight

The page for a host who reads from the same laptop: the themes of the pack on the left, the fight (`../prototype/`) on the right, in a frame.

- **Questions:** with `?sim` those the emulator is reading.

## What it uses of the fight

`app.js` has to stay an ordinary script, not a module: the left side reads its names directly.

- reads `F()`, `target()`, `zeroOn()`, `firstHalf()`, `zero.q`, `app.base.state` and `emulated()`;
- calls `render()` and `ACTIONS.goto({ q })`;
- writes `THEMES`: for each theme of the fight `{ short, full }`.

## Checks

`tests/pack.test.mjs` runs in Node on a made-up pack, `tests/page.js` in the page, next to the real fight.
