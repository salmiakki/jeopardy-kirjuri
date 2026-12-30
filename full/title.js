'use strict';
// The line with the theme: its number in the fight, the name, the author or another note, its number in the file if that is another one.
const safe = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function titleParts(full) {
  const by = full.match(/^(.*?)[.\s]*Автор(?:ы)?:\s*(.+?)\.?$/), tail = !by && full.match(/^(.*\S)\s*\(([^()]*)\)\s*$/), [, name, note] = by || tail || [0, full, ''];
  return { name: name.replace(/([^.\s]{2,})\.$/, '$1'), note };
}
function titleHtml(full, inFight, inFile) {
  const { name, note } = titleParts(full);
  return `<span class="title" title="${safe(full)}"><span class="n">${inFight}.</span><span class="t">${safe(name)}</span>${note && `<span class="by">${safe(note)}</span>`}${inFile === inFight ? '' : `<span class="f">в файле ${inFile}-я</span>`}</span>`;
}
