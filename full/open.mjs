// Opens a real pack in the browser, nothing is sent anywhere. Its text is read to follow the fight.
import * as pdfjs from './vendor/pdf/pdf.min.mjs';
import { split, join, N as clean } from './pack-parse.mjs';
pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf/pdf.worker.min.mjs', import.meta.url).href;
const vendor = new URL('./vendor/pdf/', import.meta.url).href, box = $('#original');
const VALUES_ = [10, 20, 30, 40, 50];

// lines: { text }, empty for a gap
function toPack(name, lines) {
  const { themes, questions } = split(lines.map((l) => l.text).join('\n'));
  const spans = themes.map((t, n) => VALUES_.map((v) => questions.find((x) => x.t === n && x.v === v)));
  const title = (s) => (s || 'Без названия').replace(/^тема\s*№?\s*\d*\s*[:.]?\s*/i, '').replace(/^\d{1,2}\s*[.)]\s*/, '') || s;
  // An author on a line of their own, between the name and the first question.
  // An author after the last question and nowhere else wrote the theme.
  const last = (n) => { const all = questions.filter((x) => x.t === n), x = all.at(-1); return x?.author && !all.some((y) => y !== x && y.author) ? x : null; };
  const author = (t, n) => { const a = lines.slice(t.at + 1, t.q[0].i).map((l) => l.text.normalize('NFC').match(/^\s*Автор(?:ы)?:\s*(.+?)\.?\s*$/)).find(Boolean); const by = a?.[1] || last(n)?.author; return by && !/Автор/.test(t.title) ? ` (${by.replace(/[.\s]+$/, '')})` : ''; };
  // What the editors say about the whole theme, for the host.
  const about = (t) => lines.slice(t.at + 1, t.q[0].i).map((l) => l.text.normalize('NFC').trim()).filter((s) => s && !/^Автор(ы)?:/.test(s)).reduce((x, y) => (x ? join([x, y]) : y), '').slice(0, 600);
  const list = (row) => row.map((x) => (x ? Object.assign([x.question || '—', x.answer || 'не нашёлся, смотрите файл', x.also || '', x.comment || '', x.host || '', x.form || '', x.reject || '', x.source || '', lines.slice(x.from, x.to).some((l) => l.pic), x.author && last(x.t) !== x ? x.author : ''], { found: Boolean(x.question && x.answer) }) : ['Вопрос не нашёлся, смотрите файл', '—', '', '', '']));
  return { name, themes: themes.map((t, n) => [title(t.title && lines[t.at] ? clean(lines[t.at].text) : t.title) + author(t, n), list(spans[n]), about(t)]) };
}

async function openPdf(name, data) {
  const doc = await pdfjs.getDocument({ data, wasmUrl: `${vendor}wasm/` }).promise;
  const lines = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n), view = page.getViewport({ scale: 1 });
    let line = null, last = null;
    const end = () => { if (line?.text.trim()) {
      if (last && line.top - last.bottom > 0.55 * (line.bottom - line.top)) lines.push({ text: '' });
      lines.push({ text: line.text });
      last = line;
    } line = null; };
    for (const it of (await page.getTextContent()).items) {
      if (it.str === undefined) continue;
      const [x, y] = view.convertToViewportPoint(it.transform[4], it.transform[5]), h = Math.hypot(it.transform[2], it.transform[3]) || it.height;
      if (line && it.str.trim() && Math.abs(line.base - y) > h * 0.6) end();
      if (it.str) {
        line ??= { text: '', base: y, top: y - h * 0.85, bottom: y + h * 0.25 };
        line.text += it.str;
        if (it.str.trim()) { line.top = Math.min(line.top, y - h * 0.85); line.bottom = Math.max(line.bottom, y + h * 0.25); }
      }
      if (it.hasEOL) end();
    }
    end();
  }
  doc.loadingTask.destroy();
  return toPack(name, lines);
}

async function openDocx(name, data) {
  const sheet = document.createElement('div');
  box.replaceChildren(sheet);  // it has to be in the page: the numbers of lists come from the styles
  box.hidden = false;
  await docx.renderAsync(data, sheet, null, { inWrapper: true, breakPages: true, ignoreLastRenderedPageBreak: false, renderChanges: false, renderComments: false });
  const lines = [], counts = {};
  for (const p of sheet.querySelectorAll('section.docx article p')) {
    let str = '';
    const end = () => {
      const pic = !!p.querySelector('img, svg, canvas') && !lines.some((l) => l.p === p);
      lines.push(str.trim() || pic ? { p, pic, text: str } : { text: '' });
      str = '';
    };
    // The number of a list item is drawn by a style and is not in the text.
    const num = [...p.classList].map((c) => c.match(/-num-(\d+)-(\d+)$/)).find(Boolean);
    if (num && /counter/.test(getComputedStyle(p, '::before').content)) {
      const [, id, level] = num, row = (counts[id] ??= []);
      row[level] = (row[level] || 0) + 1;
      row.length = +level + 1;
      str = `${row[level]}. `;
    }
    const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (n.nodeName === 'BR') end();
      else if (n.nodeType === 3) str += n.data;
    }
    end();
  }
  box.hidden = true;
  box.replaceChildren();
  return toPack(name, lines);
}

// The pack that was open stays; the line with its name tells what is wrong until another file is opened.
const fail = (why) => { PACK = { ...PACK, name: why }; show(); };
// The opened file is kept in this browser, so that it is still here after a reload.
const kept = (mode, act) => new Promise((done, fail_) => {
  const ask = indexedDB.open('kirjuri-pack', 1);
  ask.onupgradeneeded = () => ask.result.createObjectStore('file');
  ask.onerror = () => fail_(ask.error);
  ask.onsuccess = () => { const db = ask.result, tx = db.transaction('file', mode), r = act(tx.objectStore('file')); tx.oncomplete = () => { db.close(); done(r.result); }; tx.onerror = tx.onabort = () => { db.close(); fail_(tx.error); }; };
});
const keep = (name, data) => kept('readwrite', (s) => s.put({ name, data }, 'last')).catch((e) => fail(`Открыт, но не сохранится: ${e?.name || e}`));
const forgetFile = () => kept('readwrite', (s) => s.delete('last')).catch(() => {});
async function open(name, data, save = true) {
  data = new Uint8Array(data).slice();  // a file dropped on the fight comes from another window, the viewers want their own kind of data
  const copy = data.slice();  // the viewer takes the first one for itself
  let next;
  try { next = /\.pdf$/i.test(name) ? await openPdf(name, data) : /\.docx$/i.test(name) ? await openDocx(name, data) : null; } catch (e) { console.error(e); fail(`Не открылся: ${name}`); return; }
  if (!next) { fail(/\.doc$/i.test(name) ? 'Старый .doc: сохраните как DOCX или PDF' : 'Нужен PDF или DOCX'); return; }
  original = { name };
  PACK = next;
  if (save) fold(false);  // a file that was just opened has to be seen
  start();
  if (save) await keep(name, copy);
}
function start() { played.length = 0; try { share_(); } catch { /* the fight is still loading */ } drawn = ''; show(); }
async function closeFile() { original = null; PACK = { name: '', themes: [] }; start(); await forgetFile(); }
$('#open').onclick = () => $('#file').click();
$('#file').onchange = async (e) => { const f = e.target.files[0]; if (f) await open(f.name, await f.arrayBuffer()); e.target.value = ''; };
// A file can be dropped anywhere in the window, on the fight too: its frame gets the same listeners. The outline is on the left.
let calm = 0;
const hot = (on) => { clearTimeout(calm); document.body.classList.toggle('dropping', on); app.classList.toggle('dropping', on); if (on) calm = setTimeout(hot, 400, false); };
function takesFiles(target) {
  const files = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  for (const type of ['dragenter', 'dragover']) target.addEventListener(type, (e) => { if (files(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; hot(true); } });
  target.addEventListener('drop', async (e) => { if (!files(e)) return; e.preventDefault(); hot(false); const f = e.dataTransfer.files[0]; if (f) await open(f.name, await f.arrayBuffer()); });
}
takesFiles(window);
takesFiles(frame.contentWindow);
frame.addEventListener('load', () => takesFiles(frame.contentWindow));
$('#invite [data-open]').onclick = () => $('#file').click();
Object.assign(globalThis, { openPack: open });
$('#close').onclick = closeFile;
const last = await kept('readonly', (s) => s.get('last')).catch(() => null);
if (last) await open(last.name, last.data, false);
if (!original) start();
