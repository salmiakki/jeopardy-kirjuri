import assert from 'node:assert/strict';
import { test } from 'node:test';
import { csvRows, fightsIn, sheetId, tabsOf, usualPlayers } from '../prototype/src/public-sheet.js';

const ID = 'made-up_spreadsheet_id_0123456789';
const fight = (n, ...names) => [`${n} бой,,,,,,,,,,,,,,,,`, ...names.map((x) => `${x},1,10,10,0,1,0,1,,,,,,,,,`)];
const tab = (...lines) => ['Игрок,Место,Очки,,,,,10', 'Снифф,1', ...lines].join('\r\n');
const page = (...tabs) => tabs.map(([name, gid]) => `items.push({name: "${name}", pageUrl: "https:\\/\\/docs.google.com\\/x?gid\\x3d${gid}", gid: "${gid}"});`).join('');
const answers = { htmlview: page(['Турнир 1', 11], ['Турнир \\"2\\"', 12], ['Общий', 13]),
  'gid=11': tab(...fight(1, 'Хемуль', 'Снифф')), 'gid=12': tab(...fight(1, 'Снифф', '"Мю, Малышка"'), ...fight(2, 'Снифф', ' Муми-мама ')), 'gid=13': 'Снифф,3' };
const get = async (url) => ({ ok: true, text: async () => answers[Object.keys(answers).find((k) => url.endsWith(k))] });

test('the id from a link', () => {
  assert.equal(sheetId(`https://docs.google.com/spreadsheets/d/${ID}/edit?gid=1`), ID);
  assert.equal(sheetId('https://example.com/'), null);
});
test('tabs', () => assert.deepEqual(tabsOf(answers.htmlview).map((x) => x.name), ['Турнир 1', 'Турнир "2"', 'Общий']));
test('csv', () => assert.deepEqual(csvRows('a,"b, ""c""",\r\nd'), [['a', 'b, "c"', ''], ['d']]));
test('a prepared fight that was not played does not count', () => assert.equal(fightsIn(csvRows('1 бой\nСнифф,,,,,,,,,\nХемуль')).size, 0));
test('fights in all the tabs', async () => assert.deepEqual(await usualPlayers(ID, { get }), { tournaments: 2, players: [{ name: 'Снифф', fights: 3 }, { name: 'Мю, Малышка', fights: 1 }, { name: 'Муми-мама', fights: 1 }, { name: 'Хемуль', fights: 1 }] }));
test('only the last ones', async () => assert.deepEqual((await usualPlayers(ID, { get, tournaments: 1 })).players.map((x) => x.name), ['Снифф', 'Мю, Малышка', 'Муми-мама']));
test('a closed sheet', async () => assert.rejects(usualPlayers(ID, { get: async () => ({ ok: false, status: 401 }) }), /закрыта/));
