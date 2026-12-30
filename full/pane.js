'use strict';
// The themes are on the left, the fight on the right. The fight is the page of the prototype itself, in a frame.
const $ = (s) => document.querySelector(s), frame = $('#fight');

// The hotkeys of the fight work wherever the last click was.
document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const W = frame.contentWindow, copy = new W.KeyboardEvent('keydown', { code: e.code, key: e.key, shiftKey: e.shiftKey, repeat: e.repeat, bubbles: true, cancelable: true });
  W.document.body.dispatchEvent(copy);
  if (copy.defaultPrevented) e.preventDefault();
});
// Folded, the left part is a narrow strip with the same button in the same place.
function fold(on, keep = true) {
  $('.app').classList.toggle('folded', on);
  $('#fold').ariaExpanded = !on;
  $('#fold').title = on ? 'Показать пакет' : 'Свернуть';
  if (keep) try { localStorage.setItem('kirjuri-pack-fold', on ? 'yes' : 'no'); } catch { /* until the page is closed */ }
}
$('#fold').addEventListener('click', () => fold(!$('.app').classList.contains('folded')));
// The border between the text and the fight: a share of the window, kept on this computer.
const LEFT = 42, LEAST_TEXT = 320, LEAST_FIGHT = 560, app = $('.app'), grip = $('#grip');
let share = LEFT;
try { share = +localStorage.getItem('kirjuri-pack-left') || LEFT; } catch { /* the usual one */ }
function setShare(pc) {
  const w = innerWidth;
  share = pc;
  app.style.setProperty('--left', `${Math.round(Math.max(LEAST_TEXT, Math.min(w - LEAST_FIGHT, w * pc / 100)))}px`);
}
const keepShare = () => { try { localStorage.setItem('kirjuri-pack-left', share); } catch { /* until the page is closed */ } };
grip.addEventListener('pointerdown', (e) => { e.preventDefault(); grip.setPointerCapture(e.pointerId); app.classList.add('dragging'); });
grip.addEventListener('pointermove', (e) => { if (app.classList.contains('dragging')) setShare(e.clientX / innerWidth * 100); });
for (const end of ['pointerup', 'pointercancel']) grip.addEventListener(end, () => { app.classList.remove('dragging'); keepShare(); });
grip.addEventListener('dblclick', () => { setShare(LEFT); keepShare(); });
addEventListener('resize', () => { setShare(share); });
setShare(share);

try { if (localStorage.getItem('kirjuri-pack-fold') === 'yes') fold(true, false); } catch { /* open */ }
