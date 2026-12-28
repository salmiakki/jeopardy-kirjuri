// Emulation: the base (same rules as the firmware's GameStateMachine) and a room
// with a host, four players and people who just try their buttons.
'use strict';

let clock = 0;  // virtual ms; runs faster or stops together with the emulation
let rnd = Math.random;
const between = (a, b) => a + rnd() * (b - a);
const pick = (list) => list[Math.floor(rnd() * list.length)];

class Base {
  can = { commands: true, late: true };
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
  // A press without a running timer (while the question is read) takes the floor too.
  press(seat) {
    const ms = Math.round(this.inState), running = this.state === 'running';
    if (this.state === 'answering' && this.winner !== null && seat !== this.winner) {
      // The real base ignores this press silently; reporting it needs one more log line in the firmware.
      this.emit({ type: 'late', seat, behind: ms });
      return false;
    }
    if (this.state === 'answering' || (this.state === 'timeout' && ms < 500)) return false;
    this.set('answering');
    this.winner = seat;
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

const DOUBT = 0.1;  // how often the host is not sure about an answer
const STRAY_MEAN_MS = { none: Infinity, few: 60000, many: 20000 };

// Scripts are generators: `yield 500` waits 500 virtual ms, `yield () => cond` waits for a condition.
class Room {
  constructor(app) {
    this.app = app;
    this.options = { speed: 1, strays: 'few', marks: 'wait' };
    this.clear();
  }
  clear() { this.tasks = []; this.lines = []; this.truth = new Map(); this.playing = false; this.finished = false; this.replying = null; this.deciding = null; this.doubts = []; this.calls = []; this.q = 0; }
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
  // The room waits for a decision on the press, once it is clear what the decision should be.
  // Before the fight has started people only try their buttons, nobody waits for that.
  get waiting() {
    if (this.options.marks === 'wait' && this.deciding !== null) {
      const d = this.fight.answers.find((x) => x.id === this.deciding);
      if (d && (this.truth.get(d.id).result === 'ok' ? d.result === 'no' : d.maybe)) return true;
    }
    const a = this.options.marks === 'wait' && this.fight ? this.app.target(this.fight) : null, t = a && this.truth.get(a.id);
    return Boolean(t && (t.result !== 'void' || this.fight.started));
  }
  *oops(seat, id) {
    yield 600;
    this.verdict(id, 'void', `${this.name(seat)}: «Ой, я случайно»`);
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
      if (this.replying !== null && !this.fight.started) continue;
      const seat = pick(this.seats);
      for (let n = this.options.strays === 'many' && rnd() < 0.4 ? Math.ceil(between(1, 4)) : 1; n > 0; n--) {
        if (seat !== this.replying && base.press(seat)) this.run(this.oops(seat, this.app.lastBuzz));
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
      yield* this.sortOut();
    }
    this.say('Бой окончен');
    this.finished = true;
    this.playing = false;
    this.tasks = [];
    this.app.changed();
  }

  // Anybody may answer at any moment. After a wrong answer the reading goes on; at the end the
  // timer runs, again after each wrong answer, while there is someone who has not tried yet.
  *question(value) {
    const { base } = this.app, tried = new Set();
    this.say(`Ведущий читает вопрос за ${value}`);
    const length = between(4000, 9000);
    // The clue clicks for several people at about the same moment, hence near-simultaneous presses.
    const clue = between(0.4, 1.5) * length;
    let plans = this.seats.filter(() => rnd() < 0.7 - value * 0.007)
      .map((seat) => ({ seat, at: rnd() < 0.7 ? clue + between(120, 650) : between(0.4, 1.7) * length }));
    let time = 0;  // of reading and thinking; stands still while somebody answers
    const step = function* () {  // returns true when the question is over
      if (base.state === 'answering') {
        yield between(900, 1800);
        if (base.state === 'answering') { this.say('Ведущий сбрасывает левое нажатие'); base.reset(); }
        yield 200;
        return false;
      }
      const next = plans.filter((x) => x.at <= time).sort((a, b) => a.at - b.at)[0];
      if (!next || !base.press(next.seat)) { yield 20; time += 20; return false; }
      plans = plans.filter((x) => x !== next);
      this.run(this.tooLate(plans.map((x) => ({ seat: x.seat, at: clock + x.at - next.at }))));
      return yield* this.reply(next.seat, value, tried);
    }.bind(this);
    while (time < length && base.state !== 'running') if (yield* step()) return;  // or somebody started the timer early
    while (tried.size < this.seats.length) {
      if (base.state === 'answering') { yield* step(); continue; }
      if (base.state !== 'running') {
        while (!base.start()) yield 100;
        this.say('Вопрос дочитан, START');
      }
      while (base.state === 'running') if (yield* step()) return;
      if (base.state === 'timeout') {
        this.say('Время вышло, ведущий говорит ответ');
        yield between(2500, 4500);
        return;
      }
    }
    this.say('Ответили все, ведущий говорит ответ');
    yield 1500;
  }

  // Those who were already pressing when somebody else got the floor.
  *tooLate(racers) {
    const from = clock;
    for (const x of racers.sort((a, b) => a.at - b.at)) {
      if (x.at - from > 450) return;
      yield Math.max(0, x.at - clock);
      this.app.base.press(x.seat);
    }
  }

  *reply(seat, value, tried) {
    const id = this.app.lastBuzz;
    this.replying = seat;
    this.say(`${this.name(seat)} отвечает`);
    yield between(1200, 6500);  // sometimes longer than the 5 s the base shows the number
    const unsure = rnd() < DOUBT, ok = !unsure && rnd() < this.skill[seat] - value * 0.004;
    tried.add(seat);
    const result = unsure ? 'maybe' : ok ? 'ok' : 'no';
    if (unsure) this.doubts.push({ id, seat });
    this.verdict(id, result, `${this.name(seat)}. Ведущий: «${unsure ? 'Не уверен. Пока минус' : ok ? 'Верно' : 'Неверно'}»`);
    this.replying = null;
    yield* this.settle(id, result);
    return ok;
  }

  // After the question: the doubtful answers in turn. Once one is right, the rest do not matter.
  *sortOut() {
    for (const { id, seat } of this.doubts) {
      if (id === null || this.truth.get(id).result !== 'maybe') continue;
      yield 1500;
      const ok = rnd() < 0.5;
      if (ok) for (const [k, t] of this.truth) if (k > id && t.q === this.q) t.result = 'void';
      this.deciding = id;
      this.verdict(id, ok ? 'ok' : 'no', `Ведущий проверил ответ. ${this.name(seat)}: «${ok ? 'Всё-таки верно' : 'Неверно'}»`);
      yield* this.settle(id, ok ? 'ok' : 'no');
      this.deciding = null;
    }
    this.doubts = [];
  }

  verdict(id, result, text) {
    if (id !== null) this.truth.set(id, { result, q: this.q });
    if (id !== null) this.calls.push({ id, result });
    this.say(text);
  }

  // The host goes on without waiting for the laptop, unless asked to.
  *settle(id, result) {
    if (this.options.marks === 'auto') { yield between(400, 1200); this.app.setMark(this.fight, id, result); }
    yield 700;
    if (this.app.base.state === 'answering') this.app.base.reset();
    yield between(800, 1600);
  }
}
