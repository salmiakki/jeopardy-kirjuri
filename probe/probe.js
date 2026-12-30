import { BaseLog, LineSplitter } from '../prototype/src/base-log.js';

const $ = (id) => document.getElementById(id);
const ESPRESSIF = 0x303a;  // USB vendor id of the base
const rows = [];
let port = null, reader = null, openedAt = 0, saved = 0;

const TEXT = {
  boot: () => 'база запустилась', start: (e) => `старт, отсчёт ${e.ms / 1000} с`,
  buzz: (e) => `нажал игрок ${e.player}${e.ms === null ? ', без отсчёта' : `, ${e.ms} мс`}`,
  handicap: (e) => `игрок ${e.player} был раньше на ${e.ms} мс`, timeout: () => 'время вышло', over: () => 'номер убран',
  reset: (e) => (e.auto ? 'сброс сам' : 'сброс'), ignored: () => 'старт не подействовал', commands: () => 'база принимает команды', battery: (e) => `садится батарея, id ${e.id}`,
};

function add(line, meaning = '') {
  const time = new Date().toLocaleTimeString('ru', { hour12: false }) + '.' + String(Date.now() % 1000).padStart(3, '0');
  rows.push(`${time}\t${line}${meaning && `\t# ${meaning}`}`);
  const log = $('log'), row = document.createElement('div'), atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  for (const [tag, text] of [['time', time], ['span', line], ['b', meaning]]) row.append(Object.assign(document.createElement(tag), { textContent: text }));
  log.append(row);
  if (atEnd) log.scrollTop = log.scrollHeight;
}

function show(text) {
  $('state').textContent = text;
  $('open').disabled = $('any').disabled = !!port;
  $('close').disabled = !port;
}

// When a port closes, the system drops its lines DTR and RTS, and an ESP32 restarts if RTS stays up a moment longer.
// So both go down now, RTS first, and closing the page changes nothing.
async function calm(port) {
  try {
    await port.setSignals({ requestToSend: false });
    await port.setSignals({ dataTerminalReady: false });
  } catch { /* not every port has them */ }
}

async function connect(filters) {
  let chosen;
  try { chosen = await navigator.serial.requestPort({ filters }); } catch { return; }  // the window was closed
  try { await chosen.open({ baudRate: 115200 }); } catch (e) {
    show('Не удалось открыть порт. Возможно, его держит другая программа');
    add(`-- не открылся: ${e.message}`);
    return;
  }
  await calm(chosen);
  port = chosen;
  openedAt = performance.now();
  $('boot').textContent = '';
  show('Подключена, слушаю');
  add('-- подключились');
  await listen();
}

async function listen() {
  const text = new TextDecoder(), split = new LineSplitter(), log = new BaseLog();
  let why = 'отключили';
  reader = port.readable.getReader();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      for (const line of split.push(text.decode(value, { stream: true }))) {
        const e = log.read(line);
        add(line, e ? TEXT[e.type](e) : '');
        if (e?.type === 'boot') {
          const s = (performance.now() - openedAt) / 1000;
          $('boot').textContent = s < 5 ? 'База перезапустилась при подключении' : `База перезапустилась через ${Math.round(s)} с после подключения`;
        }
      }
    }
  } catch (e) { why = `связь пропала: ${e.message}`; }
  reader.releaseLock();
  try { await port.close(); } catch { /* the cable is already out */ }
  port = reader = null;
  add(`-- ${why}`);
  show(why === 'отключили' ? 'Отключена' : 'Связь пропала. Проверьте кабель и подключите снова');
}

$('open').onclick = () => connect([{ usbVendorId: ESPRESSIF }]);
$('any').onclick = () => connect([]);
$('close').onclick = () => reader?.cancel();
$('note').onclick = () => { const t = prompt('Что произошло? Запишем в лог с текущим временем.'); if (t) add(`-- замечание: ${t}`); };
$('save').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([rows.join('\n') + '\n'], { type: 'text/plain' }));
  a.download = `base-log-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.txt`;
  a.click();
  saved = rows.length;
};
addEventListener('beforeunload', (e) => { if (rows.length > saved) e.preventDefault(); });
if (!navigator.serial) { show('Этот браузер не умеет читать USB. Откройте страницу в Chrome или Edge'); $('open').disabled = $('any').disabled = true; }
