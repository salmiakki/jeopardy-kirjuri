// One state of the fight, shown from the question panel down to the cards.
const scene = (k) => {
  autoNext = true; scoreMode = 'off'; voice.mode = 'off'; ACTIONS['sim-new'](); room.clear(); setResult(0, 1, 'ok');
  if (k === 'clock' || k === 'out') { app.base.start(); advance(k === 'out' ? app.base.limit + 100 : 400); }
  if (k === 'name') { app.base.start(); advance(400); app.base.press(2); for (const [i, d] of [[0, 40], [1, 180], [3, 1300]]) { advance(d); app.base.press(i); } }
  render(); scrollTo(0, document.querySelector('.floor').getBoundingClientRect().top + scrollY - 6);
};
addEventListener('message', (e) => scene(e.data));
addEventListener('load', () => { document.body.classList.add(location.hash.slice(1)); setTimeout(() => scene('name'), 150); });
