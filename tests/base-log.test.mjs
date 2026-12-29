import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BaseLog, LineSplitter } from '../prototype/src/base-log.js';

test('lines survive any split into chunks', () => {
  const text = 'один\r\nдва\nтри\n';
  for (let n = 1; n < 8; n++) {
    const s = new LineSplitter(), out = [];
    for (let i = 0; i < text.length; i += n) out.push(...s.push(text.slice(i, i + n)));
    assert.deepEqual(out, ['один', 'два', 'три']);
  }
});

test('events of a round', () => {
  const log = new BaseLog();
  const read = (l) => log.read(l);
  assert.deepEqual(read('[game] round 3 started (10000 ms)'), { type: 'start', round: 3, ms: 10000 });
  assert.deepEqual(read('[game] player 2 pressed first (reaction 700 ms)'), { type: 'buzz', player: 2, ms: 700 });
  assert.equal(read('[lamp] P2 colour'), null);
  assert.equal(read('[game] answer display over').type, 'over');
  assert.deepEqual(read('[game] reset'), { type: 'reset', auto: true });
  assert.deepEqual(read('[game] reset'), { type: 'reset', auto: false });
  assert.deepEqual(read('[game] player 4 FALSE START'), { type: 'buzz', player: 4, ms: null });
  assert.equal(read('[game] time out').type, 'timeout');
  assert.equal(read('[game] time up display over').type, 'over');
  assert.equal(read('[game] reset').auto, true);
  assert.equal(read('[game] START ignored: timer already running').type, 'ignored');
  for (const l of ['[usb] START', '[usb] RESET', '[usb] unknown command']) assert.deepEqual(read(l), { type: 'commands' });
  assert.deepEqual(read('[game] player 1 was first by 120 ms (handicap)'), { type: 'handicap', player: 1, ms: 120 });
});
