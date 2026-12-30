// Emulation: the base (same rules as the firmware's GameStateMachine) and a room
// with a host, four players and people who just try their buttons.
'use strict';

let clock = 0;  // virtual ms; runs faster or stops together with the emulation
let rnd = Math.random;
const between = (a, b) => a + rnd() * (b - a);
const pick = (list) => list[Math.floor(rnd() * list.length)];

class Base {
  can = { commands: true };
  limit = 7000;  // «Answer time» in the settings of the base; a new base has 10 s
  constructor(emit) { this.emit = emit; this.winner = null; this.set('idle'); }
  // As in the firmware: 3 to 60 s, also while the timer is running.
  setLimit(ms) { this.limit = Math.min(60000, Math.max(3000, ms)); }
  set(state) { this.state = state; this.since = clock; }
  get inState() { return clock - this.since; }
  get left() { return Math.max(0, this.limit - this.inState); }
  start() {
    if (this.state === 'running' || this.state === 'answering') return false;
    this.set('running');
    this.emit({ type: 'start' });
    return true;
  }
  reset() { this.set('idle'); this.emit({ type: 'reset' }); }
  leave(ms) { this.since -= Math.max(0, this.left - ms); }  // the timer jumps close to its end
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
    if (this.state === 'running' && this.inState >= this.limit) { this.set('timeout'); this.emit({ type: 'timeout' }); }
    else if ((this.state === 'timeout' && this.inState >= 4000) || (this.state === 'answering' && this.inState >= 5000)) {
      this.set('idle');
      this.emit({ type: 'reset', auto: true });
    }
  }
}

// The people in the room, aloud, only with the voices of the computer: those from the internet are late and hang.
// There may be only one, so the players differ in pitch. It is real time, so it works only at the usual speed.
const mouth = {
  busy: false, pace: 70,  // ms per character, measured as it speaks
  now: null,
  voices: () => synth.getVoices().filter((v) => v.localService && v.lang.toLowerCase().startsWith('ru')),
  say(text, seat = null, again = false) {
    const all = this.voices(), others = all.slice(1);
    if (!all.length) return;
    const u = new SpeechSynthesisUtterance(text.replace(/[А-ЯЁ]{2,}/g, (x) => x.toLowerCase()).replace(/[…«»„“”"]/g, ''));  // the voice reads quotation marks aloud
    u.lang = 'ru-RU';
    const own = seat !== null && seat % 2 && others.length ? others[(seat >> 1) % others.length] : all[0];
    if (own instanceof SpeechSynthesisVoice) u.voice = own;
    u.pitch = seat === null ? 1 : [0.6, 1.2, 1.6, 0.85][seat];
    u.rate = seat === null ? 1.15 : 1.05;
    let from = 0;
    const over = () => { if (this.now === u) { this.now = null; this.busy = false; } };
    u.onstart = () => { from = performance.now(); watch(2000 + text.length * 130); };
    u.onend = () => {
      if (this.now === u && from && seat === null && text.length > 40) this.pace = Math.min(120, Math.max(40, (performance.now() - from) / text.length));
      over();
    };
    u.onerror = over;
    // A phrase may hang without any event, and then all the later ones wait for it in silence.
    let timer = 0;
    const watch = (ms) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (this.now !== u) return;
        const wait = appSpeaks() - performance.now();
        if (!from && wait > 0) return watch(wait + 1500);  // it only waits for its turn
        this.now = null;
        this.busy = false;
        synth.cancel();
        synth.resume();
        if (!from && !again) this.say(text, seat, true);
      }, ms);
    };
    watch(3000);
    this.now = u;
    this.busy = true;
    synth.speak(u);
  },
  hush() { if (this.now) { this.now = null; this.busy = false; synth.cancel(); } },
};

const DOUBT = 0.1;  // how often the host is not sure about an answer
// The sounds of the base, as in its firmware (base/src/main.cpp): the number of the player, and START.
const COUNTDOWN_BEEPS = 3;  // the default of the base: short ones at 2 and 1, a long one at the end
const speaker = {
  audio: null,
  beep(hz, ms, times = 1, gap = 100) {
    if (!globalThis.AudioContext) return;
    this.audio ??= new AudioContext();
    this.audio.resume();
    for (let i = 0; i < times; i++) {
      const tone = this.audio.createOscillator(), volume = this.audio.createGain(), at = this.audio.currentTime + 0.02 + i * (ms + gap) / 1000, end = at + ms / 1000;
      tone.frequency.value = hz;
      volume.gain.setValueAtTime(0, at);  // short slopes, or it clicks
      volume.gain.linearRampToValueAtTime(0.15, at + 0.005);
      volume.gain.setValueAtTime(0.15, end - 0.005);
      volume.gain.linearRampToValueAtTime(0, end);
      tone.connect(volume).connect(this.audio.destination);
      tone.start(at);
      tone.stop(end);
    }
  },
  start() { this.beep(2500, 120); },
  number(n) { this.beep(2000, 80, n); },
  tick() { this.beep(1500, 100); },
  timeUp() { this.beep(1000, 400); },
};
// What the host says. Never the same words twice in a row.
const WORDS = {
  ok: [(x) => `Верно, ${x}.`, (x) => `Да, ${x}.`, (x) => `Правильно, ${x}.`, (x) => `Точно, ${x}.`, (x) => `Совершенно верно, ${x}.`, () => 'Да, это верный ответ.', () => 'Верно!', () => 'Абсолютно правильно.', () => 'Да, принимаю.'],
  no: [() => 'Неверно.', () => 'Нет.', () => 'К сожалению, нет.', () => 'Увы, неверно.', () => 'Нет, это неправильный ответ.', () => 'Мимо.', (x) => `Нет, не ${x}.`, () => 'Не то.', () => 'Нет, неверно.'],
  // a player who needs time
  think: [() => 'Так, секунду…', () => 'Сейчас, сейчас…', () => 'Ну это…', () => 'Как же его…', () => 'Крутится на языке…', () => 'Эм, ну…', () => 'Сейчас вспомню…', () => 'Ой, знаю же…'],
  hurry: [() => 'Пора.', () => 'Пора отвечать.', () => 'Нужен ответ.', () => 'Скажи что-нибудь.', () => 'Время, отвечай.'],
  silence: [() => 'Увы, это минус.', () => 'К сожалению, это минус.', () => 'Увы, пора. Это минус.', () => 'К сожалению, пора. Это минус.'],
};
const lastWords = {};
function words(kind, x) {
  const say = pick(WORDS[kind].filter((w) => w !== lastWords[kind]));
  lastWords[kind] = say;
  return say(x);
}
const SILENT = 0.1;  // how often a player presses and has nothing to say; half of them find an answer when hurried
const quiet = () => !mouth.busy && !(room.loud && appTalks());  // nobody talks over anybody
const LINES = 300;  // about a fight and a half; the log can be scrolled and copied
const STRAY_MEAN_MS = { none: Infinity, few: 60000, many: 20000 };

// Scripts are generators: `yield 500` waits 500 virtual ms, `yield () => cond` waits for a condition.
class Room {
  constructor(app) {
    this.app = app;
    this.from = 'start';  // where a new game begins
    this.loop = null;  // or a situation that comes on every question, over and over: 'oops', 'many', 'timeout'; 'theme' goes from the last question of a theme into the next one
    this.straysBefore = null;
    this.options = { speed: 1, strays: 'few', wrong: 'usual', marks: 'auto', sound: 'yes', log: 2 };
    this.clear();
  }
  clear() { mouth.hush(); this.tasks = []; this.lines = []; this.truth = new Map(); this.playing = false; this.finished = false; this.replying = null; this.deciding = null; this.doubts = []; this.calls = []; this.q = 0; this.lapsed = false; this.wish = null; this.again = false; }
  // The themes belong to the fight, so whoever shows them beside it sees what the host is going to read.
  themesOf(fight) {
    if (this.made?.fight !== fight) this.made = { fight, themes: [], used: new Set() };
    return this.made;
  }
  // The next theme: from the opened pack, if the page around has one, otherwise a made-up one.
  themeAt(t) {
    const pack = globalThis.THEMES?.[t];
    if (pack?.questions?.length === 5) {
      if (this.packed?.pack !== pack) {
        // Wrong answers are the other answers of the theme, then something quite different.
        const words = [...pack.questions, ...Questions.theme().questions].map((x) => x.answer);
        this.packed = { pack, title: pack.short, questions: pack.questions.map((x) => ({ ...x, wrong: [...new Set(words)].filter((w) => w !== x.answer) })) };
      }
      return this.packed;
    }
    const { themes, used } = this.themesOf(this.fight);
    while (themes.length <= t) themes.push(Questions.theme(used));
    return themes[t];
  }
  // Where several press or nobody does, a stray press would only confuse: there are none until another choice.
  repeat(loop) {
    const { options } = this, alone = loop === 'many' || loop === 'timeout';
    this.loop = loop;
    if (alone) { this.straysBefore ??= options.strays; options.strays = 'none'; }
    else if (this.straysBefore) { options.strays = this.straysBefore; this.straysBefore = null; }
  }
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
      if (this.waiting) return;  // nobody presses in the moment between the host's word and the mark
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
    if (this.options.marks === 'wait' && this.lapsed && this.app.isOut(this.fight)) return true;  // for the next question
    const a = this.options.marks === 'wait' && this.fight ? this.app.target(this.fight) : null, t = a && this.truth.get(a.id);
    return Boolean(t && (t.result !== 'void' || this.fight.started));
  }
  *oops(seat, id) {
    yield 600;
    this.verdict(id, 'void', seat, 'Ой, я случайно.');
    if (this.options.marks === 'auto') { yield between(300, 700); yield* this.mark(id, 'void'); }
  }
  // 'slow' is the usual speed, but the host takes time before each button, so that it can be followed.
  get rate() { return this.options.speed === 'slow' ? 1 : this.options.speed; }
  // The score is offered. The comment is over by now, so in the demo it is pressed; a person gets a few seconds for it.
  *scoreTime() {
    const due = () => this.app.scoreDue(this.fight), auto = this.options.marks === 'auto';
    const free = () => !auto || !this.app.target(this.fight);  // a press by mistake only hides the button
    if (this.skipping || this.rate > 1) return;
    yield free;
    if (!due()) return;
    yield between(700, 1500);
    if (auto) {
      for (let i = 0; i < 5; i++) {
        yield free;
        if (!due()) break;
        this.app.push('score');
        yield 350;
        if (due()) { this.app.score(); break; }
      }
    } else {
      const end = clock + 4000;
      yield () => !due() || clock > end;
    }
    yield quiet;
    yield 500;
  }
  *breath() { if (this.options.speed === 'slow' && !this.skipping) yield between(2500, 3500); }
  get beeps() { return SIM && this.options.sound === 'yes' && this.rate === 1; }
  get loud() { return this.options.sound === 'yes' && this.rate === 1 && Boolean(synth); }
  aloud(text, seat) { if (this.loud) mouth.say(text, seat); }
  // Paused: the speech stops at once, the rest of the question is read afterwards.
  hush() { mouth.hush(); this.broken = true; }
  // The log: 'say' is what people say, 'key' a pressed button, 'tech' what the base does.
  // `who` is a seat, 'host', 'app' (a button of Kirjuri), 'voice' (Kirjuri speaks) or null.
  note(kind, who, text) {
    const line = { kind, who, text };
    this.lines = [line, ...this.lines].slice(0, LINES);
    return line;
  }
  say(who, text) {
    this.broken = true;  // whoever speaks, interrupts the reading
    const line = this.note('say', who, text);
    this.app.changed();
    return line;
  }
  // What people say is written and spoken at once, so the two never differ. Only the reading of a question grows word by word.
  tell(who, text) {
    this.say(who, text);
    this.aloud(text, who === 'host' ? null : who);
  }
  // Like the base: a beep as each of the last seconds appears on the screen.
  countdown() {
    const { state, left } = this.app.base, second = Math.ceil(left / 1000);
    if (!this.beeps || state !== 'running' || second < 1 || second >= COUNTDOWN_BEEPS || second === this.beeped) return;
    this.beeped = second;
    speaker.tick();
  }
  byHost(action) { this.hostActs = true; try { return this.app.base[action](); } finally { this.hostActs = false; } }
  onBase(e) {
    const name = e.type === 'start' ? 'Старт' : 'Сброс', by = this.hostActs ? 'host' : 'app';
    if (this.beeps && e.type === 'start') speaker.start();
    if (this.beeps && e.type === 'buzz') speaker.number(e.seat + 1);
    if (this.beeps && e.type === 'timeout') speaker.timeUp();
    this.beeped = 0;
    if (e.type === 'start') {
      this.note('key', by, name);
      this.note('tech', null, `база: таймер ${this.app.base.limit / 1000} с`);
    } else if (e.type === 'reset') {
      if (!e.auto && !(by === 'app' && this.lines[0]?.text === 'Ой')) this.note('key', by, name);  // «Ой» frees the base itself
      this.note('tech', null, e.auto ? 'база: погасила экран сама' : 'база: свободна');
    } else if (e.type === 'timeout') this.note('key', null, 'время вышло');
    else if (e.type === 'buzz') {
      this.broken = true;
      this.note('key', e.seat, e.ms === null ? 'таймер не шёл' : `${(e.ms / 1000).toFixed(1).replace('.', ',')} с после старта`);
      this.note('tech', null, `база: P${e.seat + 1} первый`);
    } else if (e.type === 'late') this.note('key', e.seat, `на ${e.behind} мс позже`);
  }
  // The question appears as it is read, and stops where somebody presses. The rest goes to a new line.
  read(value, text, part) {
    const words = text.split(' '), n = Math.min(words.length, Math.ceil(part * words.length));
    if (this.reading && this.broken) {  // interrupted: goes on from there, sometimes from a word or two before
      const again = this.words < words.length && rnd() < 0.4 ? (rnd() < 0.5 ? 1 : 2) : 0;
      this.heard = Math.max(0, this.words - again);
      this.reading = null;
    }
    if ((this.reading && n === this.words) || n <= this.heard) return;  // nothing new was read
    if (!this.reading) {
      this.reading = this.say('host', '');
      this.aloud(`${this.heard ? '' : `За ${value}. `}${words.slice(this.heard).join(' ')}`);
    }
    this.broken = false;
    this.words = n;
    this.reading.text = `${this.heard ? '…' : `За ${value}. `}${words.slice(this.heard, n).join(' ').replace(/,$/, n < words.length ? '' : ',')}${n < words.length ? '…' : ''}`;
    this.app.changed();
  }
  name(seat) { return this.fight.seats[seat]; }

  *strays() {
    for (;;) {
      const mean = STRAY_MEAN_MS[this.options.strays];
      if (mean === Infinity) { yield 1000; continue; }
      yield -Math.log(1 - rnd()) * mean;
      const { base } = this.app;
      if (this.wish === 'timeout') continue;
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
    this.say(null, 'Все рассаживаются и пробуют кнопки');
    if (this.options.strays !== 'none') {
      for (const seat of this.seats) {
        yield between(300, 900);
        base.press(seat);
        yield between(300, 900);
        if (this.options.marks === 'auto') yield* this.mark(this.app.lastBuzz, 'void');
        if (base.state === 'answering') this.byHost('reset');
      }
    }
    yield 1500;
    for (this.q = 0; this.q < size(this.fight); this.q++) {
      if (this.skipping && this.q === this.skipTo) {
        while (this.app.target(this.fight)) yield 100;  // somebody has just pressed by mistake: not in the middle of that
        this.skipping = false;
        yield 500;
      }
      yield quiet;
      if (this.q % 5 === 0) {
        // Marks made by a person may be missing, then the app is still in the old theme: the host sees it and waits.
        const behind = () => this.options.marks !== 'auto' && this.fight.q < this.q;
        if (behind()) { this.note('key', null, `ведущий ждёт: в Kirjuri ещё тема ${Math.floor(this.fight.q / 5) + 1}, ${VALUES[this.fight.q % 5]}`); yield () => !behind(); yield 800; }
      }
      yield* this.scoreTime();
      if (this.q % 5 === 0) {
        const text = `Тема ${this.q / 5 + 1}. ${this.themeAt(this.q / 5).title.replace(/\.$/, '')}.`;  // a title may end with an initial
        this.tell('host', text);
        yield between(2500, 4500);
        yield quiet;
      }
      this.theme = this.themeAt(Math.floor(this.q / 5));  // another file may have been opened meanwhile
      yield* this.question(VALUES[this.q % 5]);
      yield* this.sortOut();
      if (this.loop === 'theme' && !this.skipping && this.q > this.skipTo) { yield 3000; this.again = true; yield () => false; }  // begins once more
    }
    yield* this.scoreTime();
    this.tell('host', 'Бой окончен.');
    if (this.loop) { yield 4000; this.again = true; }  // begins once more
    this.finished = true;
    this.playing = false;
    this.tasks = [];
    this.app.changed();
  }

  // Anybody may answer at any moment. After a wrong answer the reading goes on; at the end the
  // timer runs, again after each wrong answer, while there is someone who has not tried yet.
  *question(value) {
    const { base } = this.app, tried = new Set(), { text, answer } = this.theme.questions[this.q % 5];
    this.reading = null;
    this.words = this.heard = 0;
    this.said = new Set();
    const length = text.length * (this.loud ? mouth.pace : between(55, 80));  // about as fast as people read aloud
    // The clue clicks for several people at about the same moment, hence near-simultaneous presses.
    const clue = between(0.4, 1.5) * length;
    let plans = this.seats.filter(() => rnd() < 0.7 - value * 0.007)
      .map((seat) => ({ seat, at: rnd() < 0.7 ? clue + between(120, 650) : between(0.4, 1.7) * length }));
    this.wish = this.loop === 'theme' ? null : this.loop;
    const when = { oops: 0.35, many: 0.6 }[this.wish] * length;  // nobody else presses before it
    let time = 0;  // of reading and thinking; stands still while somebody answers
    const step = function* () {  // returns true when the question is over
      if (base.state === 'answering') {
        yield between(900, 1800);
        yield* this.breath();
        if (base.state === 'answering') this.byHost('reset');
        yield 200;
        return false;
      }
      if (this.wish && (this.wish === 'timeout' || time < when)) { yield 20; time += 20; return false; }
      if (this.wish === 'oops') {
        const seat = pick(this.seats);
        this.wish = null;
        if (base.press(seat)) this.run(this.oops(seat, this.app.lastBuzz));
        return false;
      }
      if (this.wish === 'many') {
        this.wish = null;
        let at = time;
        plans = [...this.seats].sort(() => rnd() - 0.5).slice(0, Math.ceil(between(1, this.seats.length))).map((seat) => ({ seat, at: at += between(20, 150) }));
      }
      const next = plans.filter((x) => x.at <= time).sort((a, b) => a.at - b.at)[0];
      if (!next || !base.press(next.seat)) { yield 20; time += 20; return false; }
      plans = plans.filter((x) => x !== next);
      this.run(this.tooLate(plans.map((x) => ({ seat: x.seat, at: clock + x.at - next.at }))));
      return yield* this.reply(next.seat, value, tried);
    }.bind(this);
    if (this.wish === 'timeout') {  // it is only the end of the timer that matters
      this.tell('host', `За ${value}. …${text.split(' ').slice(-3).join(' ')}`);  // the end of the reading
      this.words = text.split(' ').length;
      time = length;
      yield 1000;
    }
    while (time < length && base.state !== 'running') {
      if (base.state === 'idle' || base.state === 'timeout') this.read(value, text, time / length);  // the base may still show the end of the last question
      if (yield* step()) return;
    }  // or somebody started the timer early
    yield quiet;
    while (tried.size < this.seats.length) {
      if (base.state === 'answering') { yield* step(); continue; }
      if (base.state !== 'running') {
        yield* this.breath();
        if (base.state === 'answering') continue;
        this.app.push('start');
        yield 350;
        if (base.state === 'answering') continue;  // somebody was faster
        while (!this.byHost('start')) yield 100;
        if (this.wish === 'timeout') base.leave(3000);
        if (this.words < text.split(' ').length) { this.read(value, text, 1); yield quiet; if (base.state !== 'idle') continue; }
      }
      while (base.state === 'running') {
        if (yield* step()) return;
      }
      if (base.state === 'timeout') {
        if (this.wish === 'timeout') this.wish = null;
        if (this.beeps) yield 500;  // after the long beep
        this.tell('host', `Время вышло. Ответ: ${answer}.`);
        const stays = () => this.app.isOut(this.fight);
        this.lapsed = stays();
        yield between(2500, 4500);
        yield quiet;
        if (stays()) {  // the app does not go on by itself: somebody presses the arrow, and the host waits for it
          yield* this.breath();
          if (this.options.marks === 'auto' && stays()) {
            this.app.push('next');
            yield 350;
            if (stays()) this.app.next();
          }
          yield () => !stays() || this.options.marks === 'auto';
          if (stays()) this.app.next();  // the mode was changed meanwhile
          yield between(800, 1600);
        }
        this.lapsed = false;
        return;
      }
    }
    this.tell('host', `Ответ: ${answer}.`);
    yield 1500;
    yield quiet;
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

  // How likely the answer is right, with the setting of the emulation taken into account.
  chance(seat, value) {
    const p = Math.max(0, this.skill[seat] - value * 0.004);
    return { none: 1, few: 1 - (1 - p) * 0.4, many: p * 0.4, all: 0 }[this.options.wrong] ?? p;
  }
  *reply(seat, value, tried) {
    const id = this.app.lastBuzz, sure = ['none', 'all'].includes(this.options.wrong);  // then no answer is left for later
    this.replying = seat;
    // Sometimes longer than the 5 s the base shows the number. Nobody is silent that long, it would look as if all had stopped.
    let left = between(800, 6000);
    while (left > 2200) {
      const pause = between(900, 1500), hem = words('think');
      yield pause;
      this.tell(seat, hem);
      yield quiet;
      left -= pause;
      if (left < 3000) break;
      yield 1200;
      left -= 1200;
    }
    yield left;
    const mute = rnd() < SILENT;
    if (mute) {
      yield between(500, 1000);
      const hurry = words('hurry');
      this.tell('host', hurry);
      yield quiet;
      yield between(1200, 3000);
      if (rnd() < 0.5 && this.options.wrong !== 'none') {
        const enough = words('silence');
        tried.add(seat);
        this.verdict(id, 'no', 'host', enough);
        this.replying = null;
        yield* this.settle(id, 'no');
        return false;
      }
    }
    const unsure = rnd() < DOUBT && !sure, ok = !unsure && rnd() < this.chance(seat, value);
    tried.add(seat);
    const result = unsure ? 'maybe' : ok ? 'ok' : 'no';
    const { answer, wrong } = this.theme.questions[this.q % 5], word = ok ? answer : wrong.find((x) => !this.said.has(x));
    if (!ok) this.said.add(word);
    const reply = unsure ? Questions.vague(word) : Questions.cap(word), doubt = 'Не уверен, потом проверим. Пока минус, играем дальше.';
    this.tell(seat, `${reply}.`);
    yield 500;
    yield quiet;
    if (unsure) this.doubts.push({ id, seat, word });
    const verdict = unsure ? doubt : ok ? words('ok', answer) : words('no', word);
    this.verdict(id, result, 'host', verdict);
    this.replying = null;
    yield* this.settle(id, result);
    return ok;
  }

  // After the question: the doubtful answers in turn. Once one is right, the rest do not matter.
  *sortOut() {
    for (const { id, word } of this.doubts) {
      if (id === null || this.truth.get(id).result !== 'maybe') continue;
      yield 1500;
      const ok = rnd() < 0.5;
      if (ok) for (const [k, t] of this.truth) if (k > id && t.q === this.q) t.result = 'void';
      this.deciding = id;
      const text = `Проверили ответ «${word}»: ${ok ? 'тоже подходит, верно' : 'не подходит, неверно'}.`;
      this.verdict(id, ok ? 'ok' : 'no', 'host', text);
      yield* this.settle(id, ok ? 'ok' : 'no');
      this.deciding = null;
    }
    this.doubts = [];
  }

  verdict(id, result, who, text) {
    if (id !== null) this.truth.set(id, { result, q: this.q });
    if (id !== null) this.calls.push({ id, result });
    this.tell(who, text);
  }

  // The host goes on without waiting for the laptop, unless asked to.
  // The emulation marks by itself: the button goes down first, as under a finger.
  *mark(id, result) {
    yield* this.breath();
    if (result === 'void' && this.app.target(this.fight)?.id !== id) return;  // it is not asked about any more
    this.app.push(this.deciding === id ? `decide-${result}` : { void: 'reset' }[result] || result);
    yield 350;
    if (result === 'void') this.app.drop(this.fight, id); else this.app.setMark(this.fight, id, result);
  }
  *settle(id, result) {
    if (this.options.marks === 'auto') { yield between(400, 1200); yield* this.mark(id, result); }
    yield 700;
    yield quiet;
    yield* this.breath();
    if (this.app.base.state === 'answering') this.byHost('reset');
    yield between(800, 1600);
  }
}

// What the emulator is going to read in the fight on the screen: for a page that shows the questions beside it.
function emulated() {
  if (!SIM) return null;
  const f = F(), { themes, used } = room.themesOf(f);
  while (themes.length < f.themes) themes.push(Questions.theme(used));
  return themes;
}
