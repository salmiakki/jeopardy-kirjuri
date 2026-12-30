// Plays one automatic move of the real app again and again. ?sim#from,how[,slow]
const [from, how, slow] = location.hash.slice(1).split(',');
if (slow) {
  const real = performance.now.bind(performance);
  performance.now = () => real() / 2;
  (function half() { document.getAnimations().forEach((a) => { if (a.playbackRate === 1) a.playbackRate = 0.5; }); requestAnimationFrame(half); })();
}
function play() {
  ACTIONS['sim-new']();
  room.clear();
  room.options = { ...room.options, sound: 'no' };
  autoNext = true;
  scoreMode = 'off';
  setQuestion(+from);
  render();
  scrollTo(0, document.querySelector('#floor').getBoundingClientRect().top + scrollY - 8);
  setTimeout(() => {
    app.base.start();
    if (how === 'time') app.base.leave(1900); else app.base.press(1);
    render();
    if (how === 'right') setTimeout(() => { mark('ok'); render(); }, slow ? 2400 : 1200);
  }, 800);
}
addEventListener('load', () => setTimeout(() => { play(); setInterval(play, slow ? 16000 : 12000); }, 150));
