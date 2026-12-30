import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linkWith, linksFrom, linksIn } from '../prototype/src/links.js';

const A = 'made-up_spreadsheet_id_0123456789', B = 'another_made-up_id_9876543210';

test('several links', () => assert.deepEqual(linksIn(`#sheet=${A}&doc=${B}`), { sheet: A, doc: B }));
test('whole addresses, with their own marks inside', () => assert.deepEqual(
  linksIn(`#sheet=https://docs.google.com/spreadsheets/d/${A}/edit?gid=12#gid=12&doc=https://docs.google.com/document/d/${B}/edit?usp=sharing&folder=https://drive.google.com/drive/folders/${A}`),
  { sheet: A, doc: B, folder: A }));
test('other sites and pages of the app are not links', () => { for (const x of ['', '#fights', '#fight-6', `#sheet=https://example.com/d/${A}`]) assert.deepEqual(linksIn(x), {}); });
test('there and back', () => assert.deepEqual(linksIn(linkWith('https://example.com/', { sheet: A, doc: B })), { sheet: A, doc: B }));
test('settings', () => assert.deepEqual(linksFrom({ sheet: `https://docs.google.com/spreadsheets/d/${A}/edit#gid=1`, doc: '' }), { sheet: A }));
