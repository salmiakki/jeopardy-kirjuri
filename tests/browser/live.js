// The app with a pretend base on USB and a pretend Google. Loaded before the app's modules.
const errs = [], ok = (c, m) => { if (!c) errs.push(m); };
addEventListener('error', (e) => errs.push(`${e.message}:${e.lineno}`));
addEventListener('unhandledrejection', (e) => errs.push(`rejected ${e.reason?.stack}`));
GUARD_MS = 0;
const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));
// Waits for something to happen; a check that never comes true fails right after.
const until = async (f) => { for (let i = 0; i < 100 && !f(); i++) await wait(10); await wait(10); };
const key = (code, o = {}) => document.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...o }));
const click = (sel) => document.querySelector(sel).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
const press = (sel) => document.querySelector(sel).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
const text = (sel) => document.querySelector(sel)?.textContent || '';
const score = () => [0, 1, 2, 3].map((i) => seatStats(F(), i).total).join();
let wire = null, known = [], plugged = null;
// The firmware: old one reads nothing, so a line sent to it is never taken; new one follows docs/protocol.md.
let commands = false, sent = [], closed = 0, floor = 'idle', round = 50;
const reply = (...lines) => { for (const l of lines) wire.enqueue(new TextEncoder().encode(`${l}\r\n`)); };
function obey(line) {
  if (line === 'START') {
    reply('[usb] START');
    if (floor === 'running') reply('[game] START ignored: timer already running');
    else if (floor === 'answering') reply('[game] START ignored: player number on screen');
    else { floor = 'running'; reply(`[game] round ${++round} started (10000 ms)`); }
  } else if (line === 'RESET') { floor = 'idle'; reply('[usb] RESET', '[game] reset'); } else reply('[usb] unknown command');
}
const newPort = () => ({
  open: async function () {
    this.readable = new ReadableStream({ start: (c) => { wire = c; } });
    this.writable = new WritableStream({ write(chunk, c) {
      const text = new TextDecoder().decode(chunk); sent.push(text.trim());
      if (!commands) return new Promise((_, no) => { c.signal.addEventListener('abort', () => no(new Error('aborted'))); });
      if (!text.endsWith('\n')) errs.push('a line without its end');
      obey(text.trim());
    } });
  },
  close: async function () { if (this.readable.locked || this.writable.locked) errs.push('closed while in use'); closed++; },
});
Object.defineProperty(navigator, 'serial', { value: { requestPort: async () => { known = [newPort()]; return known[0]; }, getPorts: async () => known, addEventListener: (_, f) => { plugged = f; } } });
const say = async (...lines) => { for (const l of lines) wire.enqueue(new TextEncoder().encode(`${l}\r\n`)); await wait(); };

// Chrome reports a closed dialog together with the next drawn frame, and there may be none here.
const nativeClose = HTMLDialogElement.prototype.close;
HTMLDialogElement.prototype.close = function (value) { nativeClose.call(this, value); setTimeout(() => this.dispatchEvent(new Event('close'))); };
document.addEventListener('close', (e) => { if (e.isTrusted) e.stopImmediatePropagation(); }, true);

// Google: one spreadsheet with a "Турнир" tab, fights 1 and 2
globalThis.KIRJURI_CONFIG = { CLIENT_ID: 'id', API_KEY: 'key', PROJECT_NUMBER: '1' };
const cells = [['', '', '', '', '', '', '', 10, 20, 30, 40, 50, -10, -20, -30, -40, -50], ['Снусмумрик'], ['Малышка Мю'], ['🎉'], ['1 бой'], [], [], [], [], ['2 бой'], [], [], [], [], []];
let writes = 0, down = false, scope = '', signIns = 0;
globalThis.google = {
  accounts: { oauth2: { initTokenClient: (o) => ({ requestAccessToken: () => { scope = o.scope; signIns++; o.callback({ access_token: 't', expires_in: 3600 }); } }) } },
  picker: { ViewId: {}, DocsViewMode: {}, Action: { PICKED: 'p', CANCEL: 'c' }, DocsView: class { setMode() { return this; } },
    PickerBuilder: class { constructor() { return new Proxy(this, { get: (t, k) => k === 'build' ? () => ({ setVisible: () => t.cb({ action: 'p', docs: [{ id: 'S' }] }) }) : (x) => { if (k === 'setCallback') t.cb = x; return this.self || new Proxy(t, { get: (_, kk) => this.next(t, kk) }); } }); } next(t, k) { return k === 'build' ? () => ({ setVisible: () => t.cb({ action: 'p', docs: [{ id: 'S' }] }) }) : (x) => { if (k === 'setCallback') t.cb = x; return new Proxy(t, { get: (_, kk) => this.next(t, kk) }); }; } } },
};
const json = (x) => ({ ok: true, status: 200, json: async () => structuredClone(x) });
globalThis.fetch = async (url, o) => {
  if (down) throw new TypeError('offline');
  if (url.includes('?fields=')) return json({ properties: { title: 'Копия' }, sheets: [{ properties: { title: 'Турнир' } }, { properties: { title: 'Шаблон' } }] });
  if (o.method === 'GET') return json({ values: cells });
  writes++;
  for (const { range, values } of JSON.parse(o.body).data) {
    const [, col, row] = /!([A-Z])(\d+):/.exec(range);
    values.forEach((r, i) => r.forEach((x, k) => { (cells[+row - 1 + i] ||= [])[col.charCodeAt(0) - 65 + k] = x; }));
  }
  return json({});
};

addEventListener('load', async () => {
  try {
    await wait(100);
    // the first fight
    ok(text('h1') === '1 бой' && F().seats.every(Boolean) && document.querySelector('.c') && document.querySelector('.answers'), 'opens on a ready fight'); click('[data-act=edit]'); ok(!document.querySelector('[data-act=another]'), 'nothing to end yet');
    const form = () => document.querySelector('#lineup'), fill = (names, n) => { names.forEach((x, i) => { form()[`p${i}`].value = x; }); if (n) form().n.value = n; form().requestSubmit(); };
    fill(['Снифф', 'снифф ', '', '']); ok(view === 'setup' && text('#toast').includes('дважды'), 'same name twice');
    fill(['', '', '', '']); ok(view === 'setup' && F().seats[0] === 'Снусмумрик', 'nobody');
    fill(['Снусмумрик', ' Малышка  Мю', 'Муми-тролль', 'Снифф']); ok(F()?.seats[1] === 'Малышка Мю' && view === 'fight', 'fight starts');
    // what the firmware of today cannot do is visible and marked
    ok(text('.answers .start').includes('🔧') && text('.needs').includes('новой прошивкой'), 'START marked');
    press('.answers .start'); ok(text('#toast').includes('База не подключена') && !F().log.length, 'START explains'); key('KeyS'); key('Enter'); ok(!F().log.length, 'keys too');
    // the base
    ok(text('#links').includes('База не подключена'), 'not connected'); click('#base-btn'); await wait(); ok(text('#links').includes('База подключена'), 'connected');
    press('.answers .start'); ok(text('#toast').includes('Эта прошивка базы не принимает START') && text('.needs').includes('перепрошейте') && !F().log.length, 'old firmware explains');
    await say('=== Quiz base ===', '[game] reset', '[game] round 1 started (8000 ms)');
    ok(app.base.state === 'running' && text('#clock') === '8', `clock ${text('#clock')}`); ok(text('.answers .stop').includes('🔧'), 'reset of the timer marked');
    key('KeyR'); ok(app.base.state === 'running' && text('#toast').includes('не принимает сброс') && sent.every((x) => x === 'HELLO'), `no pretend reset ${sent}`);
    await say('[game] player 2 pressed first (reaction 700 ms)', '[lamp] P2 colour');
    ok(target()?.seat === 1 && text('.who') === 'P2Малышка Мю' && text('.note').includes('0,70'), 'press'); ok(document.querySelectorAll('.lag .todo').length === 3, 'lag marked on the others');
    ok(!text('.answers .reset').includes('🔧'), 'reset of a press works');
    await say('[game] answer display over', '[game] reset'); ok(target()?.seat === 1, 'the player is not lost after 5 s');
    key('Equal'); ok(score() === '0,10,0,0' && VALUES[F().q % 5] === 20, 'right');
    // while the question is read, without the timer
    await say('[game] player 1 FALSE START'); ok(target()?.seat === 0 && !text('.note'), 'an answer like any other'); key('KeyM'); await say('[game] reset');
    await say('[game] round 2 started (10000 ms)', '[game] player 4 pressed first (reaction 55 ms)'); key('Minus'); await say('[game] reset', '[game] round 3 started (10000 ms)');
    ok(app.base.state === 'running', 'third time'); click('.doubt [data-r=ok]'); ok(score() === '20,10,0,0' && VALUES[F().q % 5] === 30, `decided ${score()}`);
    await say('[game] time out', '[game] time up display over', '[game] reset'); ok(VALUES[F().q % 5] === 30, 'the timer of a closed question changes nothing');
    await say('[game] round 4 started (10000 ms)', '[game] time out'); ok(VALUES[F().q % 5] === 40, 'nobody answered');
    // stray press: only the app forgets it
    await say('[game] reset', '[game] player 3 FALSE START'); key('KeyR'); ok(!target() && score() === '20,10,0,0', 'stray');
    // the cable is out in the middle of the timer, then back
    await say('[game] reset', '[game] round 5 started (10000 ms)'); wire.error(new Error('gone')); await wait();
    ok(text('#links').includes('пропала') && app.base.state === 'idle' && closed === 1, 'lost'); press('.seat[data-seat="2"]'); ok(target()?.seat === 2, 'by hand'); key('Equal'); ok(score() === '20,10,40,0', 'marked by hand');
    plugged(); await wait(400); ok(text('#links').includes('База подключена'), 'connected again by itself'); await say('[game] round 6 started (10000 ms)', '[game] player 1 pressed first (reaction 900 ms)'); ok(target()?.seat === 0, 'works again');
    // reload
    const was = [score(), F().q, F().log.length, nextId, target().id].join(); T = { fights: [], sheet: null }; current = 0; nextId = 1; restore(); render();
    ok([score(), F().q, F().log.length, nextId, target()?.id].join() === was, `after a reload ${was}`); key('Minus'); ok(score() === '20,10,40,-0'.replace('-0', '0') || score() === '-30,10,40,0', `marks go on ${score()}`);
    // typing survives events
    click('[data-act=edit]'); form().p3.value = 'Хемуль'; await say('[game] reset', '[game] player 2 FALSE START'); ok(form().p3.value === 'Хемуль', 'typing survives'); form().p2.value = ''; form().requestSubmit(); ok(F().seats[2] === 'Муми-тролль', 'who has pressed cannot be removed'); form().p2.value = 'Муми-тролль'; form().requestSubmit(); ok(F().seats[3] === 'Хемуль' && view === 'fight', 'renamed');
    key('KeyR');
    click('[data-act=edit]'); form().p0.value = 'Сниф'; click('[data-act=cancel]'); ok(view === 'fight' && F().seats[0] === 'Снусмумрик', 'cancel changes nothing');
    // the spreadsheet
    ACTIONS.finish(), render(); ok(text('.floor').includes('не записан'), 'finished'); click('[data-act=sheet-write]'); await wait(); ok(!writes, 'no table yet');
    click('#sheet-btn'); await until(() => T.sheet); ok(T.sheet?.tab === 'Турнир' && scope.endsWith('/auth/drive.file'), `picked ${scope}`); document.querySelector('#dlg-link').close();
    click('[data-act=sheet-write]'); await until(() => document.querySelector('#dlg-write').open); ok(document.querySelector('#dlg-write').open && text('#write-body').includes('Хемуль'), 'unknown names are shown'); ok(!writes, 'asks first');
    document.querySelector('#dlg-write').close('cancel'); await until(() => !text('#links').includes('Таблица…')); ok(!writes && !F().sent, 'cancel');
    click('[data-act=sheet-write]'); await until(() => document.querySelector('#dlg-write').open); document.querySelector('#dlg-write').close('ok'); await until(() => !text('#links').includes('Таблица…'));
    ok(writes === 1 && cells[5][0] === 'Снусмумрик' && cells[8][0] === 'Хемуль' && text('.floor').includes('записан в таблицу в'), 'written');
    ok(VALUES.reduce((x, v, k) => x + v * ((+cells[5][7 + k] || 0) - (+cells[5][12 + k] || 0)), 0) === seatStats(F(), 0).total, 'same score in the sheet');
    click('[data-act=sheet-write]'); await until(() => !text('#links').includes('Таблица…')); ok(writes === 1 && !document.querySelector('#dlg-write').open, 'again: nothing to change'); ok(signIns === 1, 'one sign-in');
    click('[data-act=reopen]'); setResult(20, 3, 'ok'); render(); ACTIONS.finish(), render(); ok(text('.floor').includes('изменён после записи'), 'changed since');
    down = true; click('[data-act=sheet-write]'); await until(() => !text('#links').includes('Таблица…')); ok(text('#toast').includes('Нет связи') && F().log.length, 'offline'); down = false;
    click('[data-act=sheet-write]'); await until(() => document.querySelector('#dlg-write').open); ok(document.querySelector('#dlg-write').open && text('#write-body').includes('будут заменены'), 'difference is shown'); document.querySelector('#dlg-write').close('ok'); await until(() => !text('#links').includes('Таблица…')); ok(writes === 2, 'replaced');
    // the next fight
    click('[data-act=view][data-v=setup]'); ok(form().n.value === '2' && form().p0.value === 'Снусмумрик', 'next number'); form().requestSubmit(); ok(T.fights.length === 2 && F().n === 2 && score() === '0,0,0,0', 'second fight');
    await say('[game] reset', '[game] player 1 FALSE START'); key('Equal'); ok(score() === '10,0,0,0' && T.fights[0].sent, 'separate');
    // a new fight before the end of this one: the old one is kept
    click('[data-act=edit]'); click('[data-act=another]'); ok(text('h1') === 'Новый бой' && F().status === 'done' && form().n.value === '3', 'ended early'); click('[data-act=cancel]'); ok(view === 'fight' && score() === '10,0,0,0', 'back to it');
    click('[data-act=view][data-v=setup]'); form().requestSubmit(); ok(T.fights.length === 3 && F().n === 3, 'third fight');
    // firmware that takes commands: found out by itself after connecting
    wire.error(new Error('gone')); await wait(); commands = true; sent = []; plugged(); await wait(400);
    ok(sent.join() === 'HELLO' && !text('.answers').includes('🔧') && !document.querySelector('.needs'), `marks are gone ${sent}`);
    const q = () => VALUES[F().q % 5], buzz = async (n) => { floor = 'answering'; await say(`[game] player ${n} pressed first (reaction 400 ms)`); };
    press('.answers .start'); await wait(); ok(app.base.state === 'running' && text('.answers .stop').includes('Сбросить') && text('#clock') === '10', 'START starts');
    key('KeyR'); await wait(); ok(app.base.state === 'idle' && floor === 'idle' && q() === 10 && text('.answers .start'), 'reset stops the timer');
    key('KeyS'); await wait(); await buzz(2); key('Equal'); ok(score() === '0,10,0,0' && q() === 20, 'right');
    // the number is still on the base's screen: START has to clear it first
    sent = []; key('KeyS'); await wait(); ok(sent.join() === 'RESET,START' && app.base.state === 'running', `next question at once ${sent}`);
    await buzz(3); key('KeyR'); await wait(); ok(!target() && floor === 'idle' && score() === '0,10,0,0' && q() === 20, 'a stray press is cleared on the base too');
    floor = 'running'; await say('[game] round 90 started (10000 ms)'); ok(app.base.state === 'running', 'the master console still works');
    sent = []; await say('=== Quiz base ==='); ok(sent.join() === 'HELLO', 'asks again after a restart'); floor = 'idle';
    // the old one again: the marks come back
    wire.error(new Error('gone')); await wait(); ok(text('.answers .start').includes('🔧'), 'marked without a cable'); commands = false; plugged(); await wait(400); ok(text('.answers .start').includes('🔧'), 'marked with old firmware');
    document.title = 'done';
  } catch (e) { errs.push(e.stack); }
  document.body.insertAdjacentHTML('beforeend', `<pre>RESULT live ${errs.length ? errs.slice(0, 12).join(' ;; ') : 'ok'} | </pre>`);
});
