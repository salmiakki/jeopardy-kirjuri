import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BaseLog } from '../prototype/src/base-log.js';

// The log was recorded from the firmware itself (commit 6109f2f, run in its simulator):
// START, P2, P3 too late; P4 without the timer, RESET; START and nobody; START twice, RESET.
test('reads the log of the real firmware', () => {
  const log = new BaseLog(), lines = fs.readFileSync(new URL('firmware-log.txt', import.meta.url), 'utf8').split('\n');
  const events = [];
  for (const l of lines) {
    const e = log.read(l);
    if (l.startsWith('[game]')) assert.ok(e, `not understood: ${l}`);
    if (e) events.push(e.type === 'buzz' ? `P${e.player}${e.ms === null ? ' no timer' : ''}` : e.type === 'reset' && e.auto ? 'auto reset' : e.type);
  }
  assert.deepEqual(events.slice(events.indexOf('start')), ['start', 'P2', 'over', 'auto reset', 'P4 no timer', 'reset', 'start', 'timeout', 'over', 'auto reset', 'start', 'ignored', 'reset']);
});
