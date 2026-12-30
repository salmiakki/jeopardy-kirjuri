// Reads the text that the base prints over USB. No page or port code here, so it can be tested alone.

// Turns chunks of text into whole lines: a chunk may end in the middle of a line.
export class LineSplitter {
  rest = '';
  push(text) {
    const lines = (this.rest + text).split('\n');
    this.rest = lines.pop();
    return lines.map((l) => l.replace(/\r$/, ''));
  }
}

const RULES = [
  [/=== Quiz base ===/, () => ({ type: 'boot' })],
  [/\[game\] round (\d+) started \((\d+) ms\)/, (m) => ({ type: 'start', round: +m[1], ms: +m[2] })],
  [/\[game\] player (\d) pressed first \(reaction (-?\d+) ms\)/, (m) => ({ type: 'buzz', player: +m[1], ms: +m[2] })],
  // No timer was running. By our rules it is a normal answer.
  [/\[game\] player (\d) FALSE START/, (m) => ({ type: 'buzz', player: +m[1], ms: null })],
  [/\[game\] player (\d) was first by (\d+) ms \(handicap\)/, (m) => ({ type: 'handicap', player: +m[1], ms: +m[2] })],
  [/\[game\] time out/, () => ({ type: 'timeout' })],
  // The base prints "reset" right after these two; that one is not the host's decision.
  [/\[game\] (?:answer|time up) display over/, () => ({ type: 'over' })],
  [/\[game\] reset/, () => ({ type: 'reset' })],
  // The reply to any line sent to the base, even an unknown one. Older firmware reads nothing and stays silent.
  [/\[usb\] /, () => ({ type: 'commands' })],
  [/\[game\] START ignored/, () => ({ type: 'ignored' })],
  [/\[consoles\] id (\d+) LOW BATTERY \((\d+) mV\)/, (m) => ({ type: 'battery', id: +m[1], mv: +m[2] })],
];

// One reader per connection. read() returns the event of a line, or null for any other line.
export class BaseLog {
  auto = false;
  read(line) {
    for (const [re, make] of RULES) {
      const m = line.match(re);
      if (!m) continue;
      const e = make(m);
      if (e.type === 'reset') e.auto = this.auto;
      this.auto = e.type === 'over';
      return e;
    }
    return null;
  }
}
