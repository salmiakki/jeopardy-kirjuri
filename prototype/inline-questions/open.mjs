// Opens a real pack in the browser, nothing is sent anywhere. The file is drawn as it is; its text is read only to follow the fight.
import * as pdfjs from './vendor/pdf/pdf.min.mjs';
import { split, join, N as clean } from './pack-parse.mjs';
pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf/pdf.worker.min.mjs', import.meta.url).href;
const vendor = new URL('./vendor/pdf/', import.meta.url).href, box = $('#original'), PAD = 10;
const VALUES_ = [10, 20, 30, 40, 50];

// lines: { text, rect() } where rect() gives { top, bottom, left, right } in pixels of `pages`, or null for a gap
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
  // More questions of the same value: spare ones, only in the list of all themes.
  const spare = (t, n) => questions.filter((x) => x.t === n && !spans[n].includes(x)).map((x) => [x.v, list([x])[0]]);
  const list = (row) => row.map((x) => (x ? Object.assign([x.question || '—', x.answer || 'не нашёлся, смотрите исходник', x.also || '', x.comment || '', x.host || '', x.form || '', x.reject || '', x.source || '', lines.slice(x.from, x.to).some((l) => l.pic), x.author && last(x.t) !== x ? x.author : ''], { found: Boolean(x.question && x.answer) }) : ['Вопрос не нашёлся, смотрите исходник', '—', '', '', '']));
  return { pack: { name, themes: themes.map((t, n) => [title(t.title && lines[t.at] ? clean(lines[t.at].text) : t.title) + author(t, n), list(spans[n]), about(t), spare(t, n)]) }, spans, heads: themes.map((t) => t.at) };
}

function viewer(pages, lines, found, extra) {
  let was = null;
  const rects = (from, to) => {
    const out = [];
    for (const l of lines.slice(from, to)) {
      const r = l.text.trim() && l.rect();
      if (!r) continue;
      const last = out.at(-1);
      if (last && last.page === r.page) Object.assign(last, { bottom: Math.max(last.bottom, r.bottom), top: Math.min(last.top, r.top) });
      else out.push({ ...r });
    }
    return out;
  };
  const self = {
    ...extra, pages,
    place(t, i) {
      pages.querySelectorAll('.mark').forEach((x) => x.remove());
      const x = found.spans[t]?.[i];
      if (!x) return;
      const rs = rects(x.from, x.to);
      if (!rs.length) return;
      for (const r of rs) {
        const m = document.createElement('div');
        m.className = 'mark';
        const from = Math.max(r.left - 12, r.from ?? -Infinity), to = Math.min(r.right + 12, r.to ?? Infinity);  // not over the edge of the page
        Object.assign(m.style, { left: `${from}px`, width: `${to - from}px`, top: `${r.top - 3}px`, height: `${r.bottom - r.top + 6}px` });
        pages.append(m);
      }
      // A new theme goes to the top with its title; within a theme the page moves only if the question is not fully seen.
      const top = rs[0].top, bottom = rs.at(-1).bottom, head = rects(found.heads[t], found.heads[t] + 1)[0];
      if (was !== t && head) box.scrollTop = head.top - 14;
      if (bottom > box.scrollTop + box.clientHeight - 8 || top < box.scrollTop) box.scrollTop = top - 14;
      was = t;
    },
    forget() { was = null; },
    // Hidden answers: what has not been played yet is blurred in the document too. All of it below the current question,
    // the unplayed ones above, and the answer of the current one until somebody presses.
    cover(t, i, hide, isOpen) {
      pages.querySelectorAll('.cover').forEach((x) => x.remove());
      const now = found.spans[t]?.[i];
      if (hide === 'no' || !now) return;
      const put = (top, bottom, kind = '') => { for (let y = top; y < bottom; y += 900) { const c = document.createElement('div'); c.className = `cover ${kind}`; c.style.top = `${y}px`; c.style.height = `${Math.min(900, bottom - y)}px`; pages.append(c); } };
      const all = rects(now.from, now.to);
      if (!all.length) return;
      const end = all.at(-1).bottom + 2;
      put(end, pages.scrollHeight);
      if (hide === 'all') {
        const text = lines.slice(now.from, now.to).map((l) => clean(l.text).toLowerCase()), key = clean(now.answer || '').toLowerCase().slice(0, 12);
        let k = text.findIndex((s) => /^ответы?\s*[:.–—-]/.test(s));
        if (k < 0 && key) k = text.findLastIndex((s) => s.includes(key));
        const at = k < 0 ? null : rects(now.from + k, now.to)[0];
        if (at) put(at.top - 1, end, 'now');
      }
      found.spans.forEach((row, a) => row.forEach((x, b) => {
        if (!x || x.from >= now.from || isOpen(a, b)) return;
        for (const r of rects(x.from, x.to)) put(r.top - 1, r.bottom + 2);
      }));
    },
  };
  return self;
}

async function openPdf(name, data) {
  const doc = await pdfjs.getDocument({ data, wasmUrl: `${vendor}wasm/` }).promise;
  const pages = document.createElement('div'), lines = [], list = [];
  pages.className = 'pages';
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n), view = page.getViewport({ scale: 1 }), el = document.createElement('div'), p = { page, view, el, drawn: 0 };
    el.className = 'page';
    pages.append(el);
    list.push(p);
    let line = null, last = null;
    const end = () => { if (line?.text.trim()) {
      if (last && line.top - last.bottom > 0.55 * (line.bottom - line.top)) lines.push({ text: '' });
      const l = line;
      lines.push({ text: l.text, rect: () => { const k = p.el.offsetWidth / view.width; return { page: n, top: p.el.offsetTop + l.top * k, bottom: p.el.offsetTop + l.bottom * k, left: p.el.offsetLeft + p.left * k, right: p.el.offsetLeft + p.right * k }; } });
      last = l;
    } line = null; };
    p.left = view.width; p.right = 0;
    for (const it of (await page.getTextContent()).items) {
      if (it.str === undefined) continue;
      const [x, y] = view.convertToViewportPoint(it.transform[4], it.transform[5]), h = Math.hypot(it.transform[2], it.transform[3]) || it.height;
      if (line && it.str.trim() && Math.abs(line.base - y) > h * 0.6) end();
      if (it.str) {
        line ??= { text: '', base: y, top: y - h * 0.85, bottom: y + h * 0.25 };
        line.text += it.str;
        if (it.str.trim()) { line.top = Math.min(line.top, y - h * 0.85); line.bottom = Math.max(line.bottom, y + h * 0.25); p.left = Math.min(p.left, x); p.right = Math.max(p.right, x + it.width); }
      }
      if (it.hasEOL) end();
    }
    end();
  }
  let k = 1;
  const seen = new Set();
  const draw = async (p) => {
    const width = Math.round(p.el.offsetWidth * devicePixelRatio);
    if (p.drawn === width) return;
    p.drawn = width;
    const canvas = document.createElement('canvas'), viewport = p.page.getViewport({ scale: width / p.view.width });
    canvas.width = width; canvas.height = Math.round(viewport.height);
    await p.page.render({ canvas, viewport }).promise;
    if (p.drawn !== width) return;
    p.el.querySelector('canvas')?.remove();
    p.el.prepend(canvas);
    if (p.layer) return;
    // The page is a picture; the same text lies over it, transparent, to be selected and copied.
    p.layer = document.createElement('div');
    p.layer.className = 'textLayer';
    p.el.append(p.layer);
    await new pdfjs.TextLayer({ textContentSource: p.page.streamTextContent(), container: p.layer, viewport: p.page.getViewport({ scale: 1 }) }).render();
  };
  const watch = new IntersectionObserver((es) => { for (const e of es) { const p = list.find((x) => x.el === e.target); if (e.isIntersecting) { seen.add(p); draw(p); } else seen.delete(p); } }, { root: box, rootMargin: '600px' });
  const layout = () => {
    const width = (box.clientWidth || $('#pane').clientWidth - 15) - 2 * PAD;
    for (const p of list) { p.el.style.setProperty('--total-scale-factor', Math.round(width * k) / p.view.width); p.el.style.width = `${Math.round(width * k)}px`; p.el.style.height = `${Math.round(width * k * p.view.height / p.view.width)}px`; }
    seen.forEach(draw);
  };
  const found = toPack(name, lines);
  return { pack: found.pack, lines, original: viewer(pages, lines, found, { layout, shown: () => list.forEach((p) => watch.observe(p.el)), close: () => { watch.disconnect(); doc.loadingTask.destroy(); },
    zoom(by) { k = Math.min(3, Math.max(0.6, k + by * 0.1)); layout(); show(); } }) };
}

async function openDocx(name, data) {
  const pages = document.createElement('div'), sheet = document.createElement('div');
  pages.className = 'pages';
  pages.append(sheet);
  box.replaceChildren(pages);  // it has to be in the page: the numbers of lists come from the styles
  const wasHidden = box.hidden;
  box.hidden = false;
  await docx.renderAsync(data, sheet, null, { inWrapper: true, breakPages: true, ignoreLastRenderedPageBreak: false, renderChanges: false, renderComments: false });
  const lines = [], counts = {}, known = new Map();
  // Where the text of a page begins and ends, as shares of its width. The margins do not tell: a paragraph may hang out of them.
  const sides = (sec) => {
    if (known.has(sec)) return known.get(sec);
    const s = sec.getBoundingClientRect(), r = document.createRange(), article = sec.querySelector('article'), m = article.getBoundingClientRect();
    let left = m.left, right = m.right;
    for (const p of article.querySelectorAll('p')) if (p.textContent.trim()) { r.selectNodeContents(p); for (const b of r.getClientRects()) if (b.width) { left = Math.min(left, b.left); right = Math.max(right, b.right); } }
    const out = [Math.max(0, (left - s.left) / s.width), Math.min(1, (right - s.left) / s.width)];
    if (s.width) known.set(sec, out);
    return out;
  };
  for (const p of sheet.querySelectorAll('section.docx article p')) {
    let range = null, str = '';
    const end = () => {
      const { first, last } = range || {}, sec = p.closest('section');  // kept as nodes: a live range is lost when the page is put in again
      const pic = !!p.querySelector('img, svg, canvas') && !lines.some((l) => l.p === p);
      lines.push(str.trim() || pic ? { p, pic, text: str, rect: () => { if (!first) return null; const r = document.createRange(); r.setStart(first, 0); r.setEnd(last, last.length); const a = r.getBoundingClientRect(), o = pages.getBoundingClientRect(), s = sec.getBoundingClientRect(), [x, y] = sides(sec); return { page: sec, top: a.top - o.top, bottom: a.bottom - o.top, left: s.left - o.left + x * s.width, right: s.left - o.left + y * s.width, from: s.left - o.left, to: s.right - o.left }; } } : { text: '' });
      range = null; str = '';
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
      else if (n.nodeType === 3) { range ??= { first: n }; range.last = n; str += n.data; }
    }
    end();
  }
  box.hidden = wasHidden;
  let k = 1;
  const wide = parseFloat(sheet.querySelector('section.docx')?.style.width) * 96 / 72 || 794;  // the width is in points
  const layout = () => { sheet.style.zoom = ((box.clientWidth || $('#pane').clientWidth - 15) - 2 * PAD) / wide * k; };
  const found = toPack(name, lines);
  return { pack: found.pack, lines, original: viewer(pages, lines, found, { layout, shown() {}, close() {}, zoom(by) { k = Math.min(3, Math.max(0.6, k + by * 0.1)); layout(); show(); } }) };
}

// The pack that was open stays; the line with its name tells what is wrong until another file is opened.
const fail = (why) => { PACK = { ...PACK, name: why }; show(); };
// The opened files are kept in this browser, so that they are still here after a reload.
const kept = (mode, act) => new Promise((done, fail_) => {
  const ask = indexedDB.open('kirjuri-pack', 1);
  ask.onupgradeneeded = () => ask.result.createObjectStore('file');
  ask.onerror = () => fail_(ask.error);
  ask.onsuccess = () => { const db = ask.result, tx = db.transaction('file', mode), r = act(tx.objectStore('file')); tx.oncomplete = () => { db.close(); done(r.result); }; tx.onerror = tx.onabort = () => { db.close(); fail_(tx.error); }; };
});
const keep = () => kept('readwrite', (s) => s.put({ files: parts.map(({ name, data }) => ({ name, data })) }, 'last')).catch((e) => fail(`Открыт, но не сохранится: ${e?.name || e}`));
const forgetFile = () => kept('readwrite', (s) => s.delete('last')).catch(() => {});
// A fight may outlast its file, then one more is added. Every file keeps its own document; their themes go one after another.
let parts = [];  // { name, data, original, pack, from } where from is the place of its first theme
const joined = () => {
  let on = null;
  const put = (p) => { if (on === p) return; on = p; box.replaceChildren(p.original.pages); p.original.layout(); p.original.shown(); p.original.forget(); };
  return {
    place(t, i) { const p = t === null ? null : parts.findLast((x) => t >= x.from); if (p) put(p); (p || on)?.original.place(p ? t - p.from : -1, i); },
    layout() { on?.original.layout(); },
    cover(t, i, hide) { const p = t === null ? null : parts.findLast((x) => t >= x.from); if (p && p === on) p.original.cover(t - p.from, i, hide, (a, b) => opened.has(`${a + p.from}.${b}`)); },
    zoom(by) { on?.original.zoom(by); },
    forget() { for (const p of parts) p.original.forget(); },
    close() { for (const p of parts) p.original.close(); parts = []; },
    again() { const p = on || parts[0]; on = null; if (p) put(p); },  // another file was drawn in its place meanwhile
  };
};
const together = () => ({ name: parts[0].name, themes: parts.flatMap((p) => p.pack.themes), files: parts.map(({ name, from }) => ({ name, from })) });
const playing = () => { try { return inApp("F().status !== 'done' && Boolean(F().started || F().answers.some((a) => !isOpen(a)))"); } catch { return false; } };
// how: 'ask' in the middle of a fight, 'replace', or 'add'
async function open(name, data, how = 'ask', save = true) {
  data = new Uint8Array(data).slice();  // a file dropped on the fight comes from another window, the viewers want their own kind of data
  const copy = data.slice();  // the viewer takes the first one for itself
  let next;
  try { next = /\.pdf$/i.test(name) ? await openPdf(name, data) : /\.docx$/i.test(name) ? await openDocx(name, data) : null; } catch (e) { console.error(e); original?.again(); fail(`Не открылся: ${name}`); return; }
  if (!next) { fail(/\.doc$/i.test(name) ? 'Старый .doc: сохраните как DOCX или PDF' : 'Нужен PDF или DOCX'); return; }
  if (how === 'ask') {
    how = parts.length && playing() ? await asked(name, next.pack.themes.length) : 'replace';
    if (!how) { next.original.close(); original?.again(); show(); return; }
  }
  if (how === 'replace' || !parts.length) { original?.close(); parts = []; }
  const first = !parts.length;
  parts.push({ name, data: copy, original: next.original, pack: next.pack, from: parts.reduce((n, p) => n + p.pack.themes.length, 0) });
  if (first) original = joined();
  PACK = together();
  if (save) fold(false);  // a file that was just opened has to be seen
  globalThis.packLines = next.lines;
  if (first) { original.again(); start(); } else { packOf = PACK; drawn = ''; original.again(); share_(); drawWas(); }
  original.layout();
  show();
  if (save) await keep();
}
// In the middle of a fight nothing that was played may be lost by a wrong move.
let answer = null;
function asked(name, count) {
  answer?.(null);
  fold(false);
  const need = Math.max(0, inApp('F().themes') - played.length), el = $('#ask');
  el.querySelector('b').textContent = 'Бой уже идёт';
  el.querySelector('.file-name').textContent = `${name}, тем: ${count}`;
  el.querySelector('[data-how=add] span').textContent = need ? `Сыгранное останется, недостающие темы (${need}) возьмутся из нового файла` : 'Сыгранное останется, новые темы встанут после нынешних';
  el.hidden = false;
  el.querySelector('[data-how=add]').focus();
  return new Promise((done) => { answer = (how) => { answer = null; el.hidden = true; done(how); }; });
}
$('#ask').addEventListener('click', (e) => { const b = e.target.closest('[data-how]'); if (b) answer?.(b.dataset.how || null); });
$('#ask').addEventListener('keydown', (e) => { if (e.key === 'Escape') answer?.(null); });
function start() { played.length = 0; try { share_(); } catch { /* the fight is still loading */ } drawn = ''; was = null; drawWas(); show(); }
async function closeFile() { original?.close(); original = null; PACK = { name: '', themes: [] }; start(); await forgetFile(); }
$('#open').onclick = () => $('#file').click();
$('#pane').addEventListener('click', (e) => { if (e.target.closest('[data-need]')) $('#file').click(); });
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
for (const [k, f] of (last?.files || (last ? [last] : [])).entries()) await open(f.name, f.data, k ? 'add' : 'replace', false);
if (!original) start();
