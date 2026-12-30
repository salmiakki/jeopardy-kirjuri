// Opens every direction on the same moment of a fight, so that they can be compared.
// #idle: a question is being read. Otherwise P2 has just pressed.
GUARD_MS = 0;
{
  const seat = (i) => document.querySelector(`.seat[data-seat="${i}"]`).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
  T.fights.push(fight('Снусмумрик', 'Малышка Мю', 'Муми-тролль', 'Фрёкен Снорк'));
  current = T.fights.length - 1; view = 'fight'; render();
  // question, player, result
  for (const x of [[0, 0, 'ok'], [1, 2, 'no'], [1, 1, 'ok'], [2, 3, 'ok'], [3, 0, 'no'], [3, 2, 'ok'], [4, 1, 'ok'], [5, 3, 'ok'], [6, 2, 'no'], [6, 0, 'ok'], [7, 0, 'no']]) setResult(...x);
  F().q = 7; undo = []; render();
  if (location.hash === '#play') { ACTIONS['sim-new'](); render(); advance(9000); }
  else if (location.hash !== '#idle') seat(1);
  const go = (...codes) => { for (const code of codes) document.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true })); };
  if (location.hash === '#maybe') go('ArrowRight', 'ArrowRight', 'ArrowRight');
  if (location.hash === '#question') go('ArrowUp');
  if (location.hash === '#top') { go('ArrowUp', 'ArrowUp'); go('ArrowRight'); document.head.insertAdjacentHTML('beforeend', '<style>#fhead button:focus::after{opacity:1!important;visibility:visible!important}</style>'); }
  if (location.hash === '#tabs') { go('ArrowUp', 'ArrowUp', 'ArrowUp'); go('ArrowRight'); }
  if (location.hash === '#sheet') document.head.insertAdjacentHTML('beforeend', '<style>#links [data-tip]::after{opacity:1!important;visibility:visible!important}</style>');
  if (location.hash === '#timer') { app.base.reset(); T.fights.at(-1).log.pop(); app.base.start(); render(); }
}
