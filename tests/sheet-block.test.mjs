import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fightRows, findBlock, isEmpty, sameRows, unknownNames } from '../prototype/src/sheet-block.js';

const HEAD = ['', 'Место', 'Очки', 'Очки+', 'Очки-', 'Ответы+', 'Ответы-', 10, 20, 30, 40, 50, -10, -20, -30, -40, -50];
const line = (name, counts = []) => [name, ...Array(6).fill(1), ...counts];
const sheet = () => [HEAD, line('Снусмумрик'), line('Фрёкен Снорк'), ['🎉', '🎉'], ['1 бой'], line('Снусмумрик', [2, '', 1]), line('Фрёкен Снорк'), [], [], ['2 бой', '🎆'], [''], [], [], []];
const a = (seat, value, result) => ({ seat, value, result });

test('counts, empty seats and presses that do not count', () => {
  const rows = fightRows(['Снусмумрик', '', 'Снифф', ''], [a(0, 10, 'ok'), a(0, 10, 'ok'), a(0, 50, 'no'), a(2, 30, 'void'), a(2, 20, '')]);
  assert.deepEqual(rows[0], ['Снусмумрик', 2, '', '', '', '', '', '', '', '', 1]);
  assert.deepEqual(rows[1], Array(11).fill(''));
  assert.deepEqual(rows[2], ['Снифф', ...Array(10).fill('')]);
});
test('finds the block by its title, wherever it is', () => {
  const b = findBlock(sheet(), 1);
  assert.deepEqual([b.names, b.counts], ['A6:A9', 'H6:Q9']);
  assert.deepEqual(b.old[0], ['Снусмумрик', '2', '', '1', '', '', '', '', '', '', '']);
  assert.ok(isEmpty(findBlock(sheet(), 2).old));
  assert.ok(sameRows([['x', 0, 2]], [['x', '', '2']]));
});
test('refuses a tab that looks different', () => {
  const moved = sheet(); moved[0] = ['', ...HEAD];
  assert.throws(() => findBlock(moved, 1), /сдвинуты/);
  assert.throws(() => findBlock(sheet(), 3), /нет строки/);
  assert.throws(() => findBlock([...sheet(), ['1 бой']], 1), /встречается/);
  assert.throws(() => findBlock([HEAD, ['1 бой'], [], ['2 бой']], 1), /меньше четырёх/);
});
test('names that the summary does not know', () => {
  assert.deepEqual(unknownNames(sheet(), ['Снусмумрик', 'фрекен  снорк', 'Снифф', '']), [{ name: 'фрекен  снорк', like: 'Фрёкен Снорк' }, { name: 'Снифф', like: null }]);
});
