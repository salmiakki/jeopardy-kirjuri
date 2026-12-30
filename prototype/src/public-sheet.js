// Who usually plays, from a public Google spreadsheet: one tab per tournament, column A with «4 бой» and four names under it.
// Read without signing in, so it works only for a sheet that anybody with the link may see. Nothing is written there.

export const sheetId = (s) => /\/spreadsheets\/d\/([\w-]{20,})/.exec(s)?.[1] || /^\s*([\w-]{30,})\s*$/.exec(s)?.[1] || null;

// The tabs, from the page Google shows to those who only read. [] if it looks different one day.
export function tabsOf(html) {
  return [...html.matchAll(/items\.push\(\{name: "((?:[^"\\]|\\.)*)", pageUrl: "[^"]*?gid(?:=|\\x3d|\\u003d)(\d+)/g)].map(([, name, gid]) => ({ name: name.replace(/\\(.)/g, '$1'), gid }));
}

export function csvRows(text) {
  const rows = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += c; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); }
    else cell += c;
  }
  rows.at(-1).push(cell);
  return rows;
}

// How many fights each has in one tab. A tab without fights gives nothing.
export function fightsIn(rows) {
  const count = new Map(), a = rows.map((r) => (r[0] || '').trim().replace(/\s+/g, ' '));
  a.forEach((x, i) => {
    if (!/^\d+ бой$/.test(x)) return;
    // A block that was prepared but not played has names and no answers.
    const block = [1, 2, 3, 4].map((k) => rows[i + k] || []);
    if (!block.some((r) => r.slice(7, 17).some((v) => +v))) return;
    for (const k of [1, 2, 3, 4]) { const name = a[i + k]; if (!name || /^\d+ бой$/.test(name)) break; if (/\p{L}{2}/u.test(name)) count.set(name, (count.get(name) || 0) + 1); }
  });
  return count;
}

// The last tournaments only: whoever has not come for long is not looked for among the usual ones.
export async function usualPlayers(id, { tournaments = 15, get = (url) => fetch(url, { credentials: 'omit' }) } = {}) {
  const base = `https://docs.google.com/spreadsheets/d/${id}`, text = async (url) => {
    let r;
    try { r = await get(url); } catch { throw new Error('Таблица не открылась. Проверьте интернет и доступ «все, у кого есть ссылка»'); }
    if (!r.ok) throw new Error(r.status === 404 ? 'Такой таблицы нет' : 'Таблица закрыта: нужен доступ «все, у кого есть ссылка»');
    return r.text();
  };
  const tabs = tabsOf(await text(`${base}/htmlview`));
  if (!tabs.length) throw new Error('Не нашлись вкладки таблицы. Открыт ли к ней доступ по ссылке?');
  const total = new Map(), left = tabs.reverse();
  let found = 0;
  while (left.length && found < tournaments) {
    const some = await Promise.all(left.splice(0, 4).map((t) => text(`${base}/export?format=csv&gid=${t.gid}`)));
    for (const x of some) { const one = fightsIn(csvRows(x)); if (one.size && found < tournaments) { found++; for (const [name, n] of one) total.set(name, (total.get(name) || 0) + n); } }
  }
  if (!total.size) throw new Error('В таблице не нашлись бои: в столбце A ждали «1 бой» и имена под ним');
  return { players: [...total].map(([name, fights]) => ({ name, fights })), tournaments: found };
}
