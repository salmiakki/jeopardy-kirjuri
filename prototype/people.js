// Fills the list of the usual players from a public spreadsheet. Which one is not in the code: it comes with a personal link
// (see src/links.js), from the dialog or, on one's own computer, from KIRJURI_SHEET (see serve.py), and stays in this browser.
/* global SIM, mayStore, toast, render, addUsual, addressNow */
import { linkWith, linksFrom, linksIn } from './src/links.js';
import { sheetId, usualPlayers } from './src/public-sheet.js';

const LINKS = 'kirjuri-links', READ = 'kirjuri-sheet-read', DAY = 24 * 3600 * 1000, $ = (s) => document.querySelector(s);
const saved = (key) => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
const save = (key, value) => { if (mayStore) localStorage.setItem(key, JSON.stringify(value)); };
const link = $('#people-sheet'), button = $('#people-read'), copy = $('#people-link'), note = $('#people-note');
let links = saved(LINKS), busy = false;

function show(text) {
  const { read, found, tournaments } = saved(READ);
  note.textContent = text ?? (read ? `Прочитано ${new Date(read).toLocaleDateString('ru')}: игроков ${found}, последних турниров ${tournaments}` : 'Подходит таблица, открытая всем, у кого есть ссылка. Приложение только читает её.');
  button.disabled = busy;
  copy.disabled = !Object.keys(links).length;
}
async function read(id, quiet) {
  if (busy) return;
  busy = true; show('Читаю…');
  let problem;
  try {
    const { players, tournaments } = await usualPlayers(id);
    addUsual(players);
    links = { ...links, sheet: id };
    save(LINKS, links);
    save(READ, { id, read: Date.now(), found: players.length, tournaments });
    if (!quiet) globalThis.dispatchEvent(new Event('people'));
  } catch (e) { problem = e.message; if (quiet) toast(`Список игроков не обновился: ${e.message}`); }
  busy = false; show(problem);
  render();
}
button.addEventListener('click', () => { const id = sheetId(link.value); if (id) read(id); else show('Это не похоже на ссылку на таблицу Google'); });
copy.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(linkWith(location.href.split(/[?#]/)[0], links)); show('Ссылка скопирована. Кто её откроет, у того будут те же таблицы.'); } catch { show('Не удалось скопировать'); }
});
$('#dlg-people').addEventListener('toggle', () => { if ($('#dlg-people').open) { link.value ||= links.sheet ? `https://docs.google.com/spreadsheets/d/${links.sheet}/` : ''; show(); } });
if (!SIM) {
  const given = linksIn(location.hash), names = Object.keys(given);
  if (names.length) {
    // Out of the address at once: it is seen on the screen and stays in the history.
    history.replaceState(null, '', addressNow());
    const other = names.some((x) => links[x] && links[x] !== given[x]);
    if (!other || confirm('Ссылка меняет таблицы, которые уже запомнены в этом браузере. Заменить?')) { links = { ...links, ...given }; save(LINKS, links); toast(`Ссылки запомнены: ${names.length}`); }
  }
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) links = { ...links, ...linksFrom(await fetch('/env.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}))) };
  const last = saved(READ);
  if (links.sheet && (links.sheet !== last.id || Date.now() - last.read > DAY)) read(links.sheet, true);
}
show();
