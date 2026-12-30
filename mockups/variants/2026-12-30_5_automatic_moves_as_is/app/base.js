// The real base over USB: opens the port, reads the log and passes its events to the fight.
/* global app, SIM, render, toast */
import { BaseLog, LineSplitter } from './src/base-log.js';

const ESPRESSIF = 0x303a;  // USB vendor id of the base
const RAW = 'kirjuri-raw', RAW_LINES = 4000;
let port = null, reader = null, writer = null, wanted = true;
let raw = [];
try { raw = JSON.parse(localStorage.getItem(RAW)) || []; } catch { /* start a new one */ }

let rawTimer = null;
function keep(line) {
  raw.push(`${new Date().toISOString()}\t${line}`);
  if (raw.length > RAW_LINES) raw = raw.slice(-RAW_LINES);
  rawTimer ??= setTimeout(() => {
    rawTimer = null;
    try { localStorage.setItem(RAW, JSON.stringify(raw)); } catch { /* the fights matter more */ }
  }, 1000);
}

// Asks whether the firmware takes commands: it answers every line, an unknown one changes nothing.
// Firmware that reads nothing leaves the lines in its small buffer, so no other line is sent before the answer.
const ask = () => app.base.send('HELLO');
function plug() {
  writer = port.writable.getWriter();
  const encoder = new TextEncoder();
  // Not awaited: a base that does not read may never take the line.
  app.base.send = (line) => { writer.write(encoder.encode(`${line}\n`)).catch(() => {}); };
  ask();
}
async function unplug() {
  app.base.send = () => {};
  app.base.can.commands = false;
  try { await writer.abort(); } catch { /* the cable is already out */ }
  try { writer.releaseLock(); } catch { /* same */ }
  writer = null;
}

function show(colour, text, connected = false) {
  link.state = [colour, text];
  link.connected = connected;
  render();
}

// When a port closes, the system drops its lines DTR and RTS, and an ESP32 restarts if RTS stays up a moment longer.
// So both go down now, RTS first, and closing the page changes nothing.
async function calm(port) {
  try {
    await port.setSignals({ requestToSend: false });
    await port.setSignals({ dataTerminalReady: false });
  } catch { /* not every port has them */ }
}

async function open(chosen) {
  if (port) return;
  port = chosen;
  try { await port.open({ baudRate: 115200 }); } catch (e) {
    port = null;
    keep(`-- cannot open: ${e.message}`);
    show('--no', 'База не открылась');
    toast('Порт базы занят другой программой или вкладкой');
    return;
  }
  await calm(port);
  keep('-- connected');
  show('--ok', 'База подключена', true);
  const text = new TextDecoder(), split = new LineSplitter(), log = new BaseLog();
  let lost = false;
  plug();
  try {
    reader = port.readable.getReader();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      for (const line of split.push(text.decode(value, { stream: true }))) {
        keep(line);
        const e = log.read(line);
        if (e?.type === 'boot') ask();  // a line sent before the restart is gone
        if (e) app.base.on(e);
      }
    }
  } catch (e) {
    lost = true;
    keep(`-- lost: ${e.message}`);
  }
  await unplug();
  try { reader?.releaseLock(); await port.close(); } catch { /* the cable is already out */ }
  port = reader = null;
  app.base.set('idle');  // the timer on the screen would never end
  if (lost) toast('Связь с базой пропала. Проверьте кабель, а ответы пока вписывайте щелчком по клетке таблицы');
  show(lost ? '--no' : '--muted', lost ? 'Связь с базой пропала' : 'База отключена');
}

const link = {
  state: ['--no', 'База не подключена'], connected: false,
  async connect() {
    if (!navigator.serial) return toast('Этот браузер не умеет читать USB. Нужен Chrome или Edge');
    let chosen;
    try { chosen = await navigator.serial.requestPort({ filters: [{ usbVendorId: ESPRESSIF }] }); } catch { return; }  // the window was closed
    wanted = true;
    await open(chosen);
  },
  close() { wanted = false; reader?.cancel(); },
  save() {
    if (!raw.length) return toast('Лог пуст');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([`${raw.join('\n')}\n`], { type: 'text/plain' }));
    a.download = `base-log-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.txt`;
    a.click();
  },
};

if (!SIM) {
  app.link = link;
  if (!navigator.serial) link.state = ['--no', 'USB только в Chrome и Edge'];
  else {
    // A base chosen before is opened again by itself: after a reload and when the cable is back.
    const again = async () => {
      const [known] = await navigator.serial.getPorts();
      if (known && wanted && !port && !app.second) open(known);
    };
    navigator.serial.addEventListener('connect', () => setTimeout(again, 300));
    again();
  }
  render();
}
