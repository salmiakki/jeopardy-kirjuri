// Emulation: the base (same rules as the firmware's GameStateMachine) and a room
// with a host, four players and people who just try their buttons.
'use strict';

let clock = 0;  // virtual ms; runs faster or stops together with the emulation
let rnd = Math.random;
const between = (a, b) => a + rnd() * (b - a);
const pick = (list) => list[Math.floor(rnd() * list.length)];

class Base {
  constructor(emit) { this.emit = emit; this.winner = null; this.set('idle'); }
  set(state) { this.state = state; this.since = clock; }
  get inState() { return clock - this.since; }
  get left() { return Math.max(0, TIMER_MS - this.inState); }
  start() {
    if (this.state === 'running' || this.state === 'answering') return false;
    this.set('running');
    this.emit({ type: 'start' });
    return true;
  }
  reset() { this.set('idle'); this.emit({ type: 'reset' }); }
  // Any press without a running timer still takes the floor, as a false start.
  press(seat) {
    const ms = Math.round(this.inState), running = this.state === 'running';
    if (this.state === 'answering' && this.winner !== null && seat !== this.winner) {
      // The real base ignores this press silently; reporting it needs one more log line in the firmware.
      this.emit({ type: 'late', seat, behind: ms });
      return false;
    }
    if (this.state === 'answering' || (this.state === 'timeout' && ms < 500)) return false;
    this.set('answering');
    this.winner = running ? seat : null;
    this.emit({ type: 'buzz', seat, off: !running, ms: running ? ms : null });
    return true;
  }
  tick() {
    if (this.state === 'running' && this.inState >= TIMER_MS) { this.set('timeout'); this.emit({ type: 'timeout' }); }
    else if ((this.state === 'timeout' && this.inState >= 4000) || (this.state === 'answering' && this.inState >= 5000)) {
      this.set('idle');
      this.emit({ type: 'reset' });
    }
  }
}

const STRAY_MEAN_MS = { none: Infinity, few: 25000, many: 7000 };

// Scripts are generators: `yield 500` waits 500 virtual ms, `yield () => cond` waits for a condition.
class Room {
  constructor(app) {
    this.app = app;
    this.options = { speed: 1, strays: 'many', marks: 'me' };
    this.clear();
  }
  clear() { this.tasks = []; this.lines = []; this.truth = new Map(); this.playing = false; this.finished = false; this.q = 0; }
  begin(fight) {
    this.clear();
    this.fight = fight;
    this.seats = [0, 1, 2, 3].filter((i) => fight.seats[i]);
    this.skill = [0, 1, 2, 3].map(() => between(0.55, 0.9));
    this.playing = true;
    this.run(this.host());
    this.run(this.strays());
  }
  run(script) { this.tasks.push({ script, wait: 0 }); }
  tick() {
    for (const t of [...this.tasks]) {
      while (typeof t.wait === 'function' ? t.wait() : clock >= t.wait) {
        const step = t.script.next();
        if (step.done) { this.tasks = this.tasks.filter((x) => x !== t); break; }
        t.wait = typeof step.value === 'function' ? step.value : clock + step.value;
      }
    }
  }
  say(text) { this.lines = [text, ...this.lines].slice(0, 2); this.app.changed(); }
  name(seat) { return this.fight.seats[seat]; }

  *strays() {
    for (;;) {
      const mean = STRAY_MEAN_MS[this.options.strays];
      if (mean === Infinity) { yield 1000; continue; }
      yield -Math.log(1 - rnd()) * mean;
      const { base } = this.app;
      if (base.state === 'running' && rnd() < 0.75) continue;  // rarer while a question is live
      const seat = pick(this.seats);
      for (let n = rnd() < 0.4 ? Math.ceil(between(1, 4)) : 1; n > 0; n--) {
        base.press(seat);
        yield between(150, 600);
      }
    }
  }

  *host() {
    const { base } = this.app;
    this.say('Все рассаживаются и пробуют кнопки');
    if (this.options.strays !== 'none') {
      for (const seat of this.seats) {
        yield between(300, 900);
        base.press(seat);
        yield between(300, 900);
        base.reset();
      }
    }
    yield 1500;
    for (this.q = 0; this.q < size(this.fight); this.q++) {
      if (this.q % 5 === 0) {
        this.say(`Ведущий объявляет тему ${this.q / 5 + 1}`);
        yield between(2500, 4500);
      }
      yield* this.question(VALUES[this.q % 5]);
    }
    this.say('Бой окончен');
    this.finished = true;
    this.playing = false;
    this.tasks = [];
    this.app.changed();
  }

  *question(value) {
    const { base } = this.app, tried = new Set();
    this.say(`Ведущий читает вопрос за ${value}`);
    const reading = between(3500, 7000);
    yield reading * 0.8;
    if (this.q > 0 && rnd() < 0.08) {  // a real false start: could not wait for the end
      const seat = pick(this.seats);
      if (base.press(seat) && (yield* this.reply(seat, value, tried))) return;
    }
    yield reading * 0.2;
    while (tried.size < this.seats.length) {
      if (base.state === 'answering') {
        this.say('Ведущий сбрасывает левое нажатие');
        base.reset();
        yield 400;
      }
      while (!base.start()) { base.reset(); yield 300; }
      this.say('START');
      // The clue clicks for everybody at about the same moment, hence near-simultaneous presses.
      const moment = clock + between(250, 5000);
      const racers = this.seats.filter((s) => !tried.has(s) && rnd() < 0.66 - value * 0.008)
        .map((seat) => ({ seat, at: moment + between(120, 650) })).sort((a, b) => a.at - b.at);
      let real = false, who = null;
      while (base.state === 'running') {
        if (racers.length && clock >= racers[0].at) { who = racers.shift().seat; real = base.press(who); }
        else yield 20;
      }
      if (real) this.run(this.tooLate(racers));
      if (base.state === 'timeout') {
        this.say('Время вышло, ведущий говорит ответ');
        yield between(2500, 4500);
        return;
      }
      if (real) {
        if (yield* this.reply(who, value, tried)) return;
      } else {
        const id = this.app.lastBuzz, seat = this.app.lastSeat;
        yield 900;
        this.verdict(id, 'void', `${this.name(seat)}: «Ой, я случайно». Не считается`);
        yield* this.settle(id, 'void');
      }
    }
    yield 1500;
  }

  // Those who were already pressing when somebody else got the floor.
  *tooLate(racers) {
    const from = clock;
    for (const x of racers) {
      if (x.at - from > 450) return;
      yield Math.max(0, x.at - clock);
      this.app.base.press(x.seat);
    }
  }

  *reply(seat, value, tried) {
    const id = this.app.lastBuzz;
    this.say(`${this.name(seat)} отвечает`);
    yield between(1200, 6500);  // sometimes longer than the 5 s the base shows the number
    const ok = rnd() < this.skill[seat] - value * 0.004;
    tried.add(seat);
    this.verdict(id, ok ? 'ok' : 'no', `${this.name(seat)}. Ведущий: «${ok ? 'Верно' : 'Неверно'}»`);
    yield* this.settle(id, ok ? 'ok' : 'no');
    return ok;
  }

  verdict(id, result, text) { this.truth.set(id, { result, q: this.q }); this.say(text); }

  // The host goes on without waiting for the laptop, unless asked to.
  *settle(id, result) {
    if (this.options.marks === 'auto') { yield between(400, 1200); this.app.setMark(this.fight, id, result); }
    else if (this.options.marks === 'wait' && result !== 'void') yield () => this.options.marks !== 'wait' || !this.app.waitsFor(this.fight, id);
    yield 700;
    if (this.app.base.state === 'answering') this.app.base.reset();
    yield between(800, 1600);
  }
}
