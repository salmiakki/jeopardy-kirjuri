// What a fight looks like in the spreadsheet. No network here, so it can be tested alone.
//
// Column A: "4 бой" and under it four names. Columns H-L: how many right answers of 10-50,
// M-Q: how many wrong ones. Everything else in the block is formulas and is not touched.

export const VALUES = [10, 20, 30, 40, 50];
const FIRST = 7, WIDTH = 10, SEATS = 4;  // H is the 7th column counted from A = 0
const HEADERS = [...VALUES, ...VALUES.map((v) => -v)];

// Rows of the fight: [name, ten counts]. An empty seat is an empty row, a zero is an empty cell.
export function fightRows(seats, answers) {
  return seats.map((name, seat) => {
    if (!name) return Array(WIDTH + 1).fill('');
    const count = (v, result) => answers.filter((a) => a.seat === seat && a.value === v && a.result === result).length || '';
    return [name, ...VALUES.map((v) => count(v, 'ok')), ...VALUES.map((v) => count(v, 'no'))];
  });
}

const clean = (x) => { const s = String(x ?? '').trim(); return s === '0' ? '' : s; };
const plain = (x) => clean(x).toLowerCase().replaceAll('ё', 'е').replace(/\s+/g, ' ');
const isFight = (x) => /^(\d+) бой$/.exec(clean(x));

// Finds the block of a fight in the values of A1:Q… Throws if the tab does not look as expected.
export function findBlock(rows, n) {
  const head = (rows[0] || []).slice(FIRST, FIRST + WIDTH).map(clean);
  if (head.join() !== HEADERS.join()) throw new Error('В столбцах H–Q первой строки ждали 10…50 и −10…−50. Возможно, столбцы сдвинуты');
  const found = rows.map((r, i) => [isFight(r[0]), i]).filter(([m]) => m && +m[1] === n);
  if (!found.length) throw new Error(`В столбце A нет строки «${n} бой»`);
  if (found.length > 1) throw new Error(`Строка «${n} бой» встречается ${found.length} раза`);
  const at = found[0][1] + 1;
  const old = [...Array(SEATS).keys()].map((i) => { const r = rows[at + i] || []; return [r[0], ...Array.from({ length: WIDTH }, (_, k) => r[FIRST + k])].map(clean); });
  if (old.some((r) => isFight(r[0]))) throw new Error(`Под строкой «${n} бой» меньше четырёх строк для игроков`);
  const first = at + 1;  // rows are counted from 1
  return { old, first, names: `A${first}:A${first + SEATS - 1}`, counts: `H${first}:Q${first + SEATS - 1}` };
}

// The players of the summary table on top: their formulas look names up letter by letter.
export function knownNames(rows) {
  const end = rows.findIndex((r) => isFight(r[0]));
  return rows.slice(1, end < 0 ? undefined : end).map((r) => clean(r[0])).filter((x) => /[\p{L}]{2}/u.test(x));
}
// Names the summary will not count, each with a similar one if there is any.
export function unknownNames(rows, seats) {
  const known = knownNames(rows);
  return seats.filter((p) => p && !known.includes(p)).map((name) => ({ name, like: known.find((k) => plain(k) === plain(name)) || null }));
}

export const sameRows = (a, b) => JSON.stringify(a.map((r) => r.map(clean))) === JSON.stringify(b.map((r) => r.map(clean)));
export const isEmpty = (rows) => rows.every((r) => r.every((x) => clean(x) === ''));
