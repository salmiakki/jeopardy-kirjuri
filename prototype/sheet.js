// Writes finished fights to the chosen Google spreadsheet, as the person who signed in.
// The only permission asked for is drive.file: the files that person picks here, no others.
/* global app, SIM, T, render, toast, blockKey, esc */
import { API_KEY, CLIENT_ID, PROJECT_NUMBER } from './config.js';
import { fightRows, findBlock, isEmpty, sameRows, unknownNames } from './src/sheet-block.js';

const SCOPE = 'https://www.googleapis.com/auth/drive.file', API = 'https://sheets.googleapis.com/v4/spreadsheets';
const cfg = globalThis.KIRJURI_CONFIG || { CLIENT_ID, API_KEY, PROJECT_NUMBER };  // tests set their own
const ready = Boolean(cfg.CLIENT_ID && cfg.API_KEY && cfg.PROJECT_NUMBER);
const $ = (s) => document.querySelector(s);
let token = null, expires = 0, busy = false;

const loading = {};
const load = (src) => loading[src] ??= new Promise((done, fail) => {
  const s = Object.assign(document.createElement('script'), { src, onload: done });
  s.onerror = () => { delete loading[src]; s.remove(); fail(new Error('Google не отвечает. Проверьте интернет')); };
  document.head.append(s);
});

// Google gives a key for about an hour and shows its window when a new one is needed.
async function signIn() {
  if (token && Date.now() < expires - 60000) return;
  if (!globalThis.google?.accounts?.oauth2) await load('https://accounts.google.com/gsi/client');
  const answer = await new Promise((done, fail) => {
    google.accounts.oauth2.initTokenClient({
      client_id: cfg.CLIENT_ID, scope: SCOPE, callback: done,
      error_callback: (e) => fail(new Error(e.type === 'popup_closed' ? 'Окно входа закрыто' : e.type === 'popup_failed_to_open' ? 'Браузер не дал открыть окно входа. Нажмите ещё раз' : `Вход не удался: ${e.type}`)),
    }).requestAccessToken({ prompt: '' });
  });
  if (answer.error) throw new Error(`Вход не удался: ${answer.error}`);
  token = answer.access_token;
  expires = Date.now() + answer.expires_in * 1000;
}

async function call(path, body) {
  let r;
  try {
    r = await fetch(`${API}/${path}`, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
      headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) } });
  } catch { throw new Error('Нет связи с Google. Бой сохранён на этом компьютере, запишите его позже'); }
  if (r.ok) return r.json();
  if (r.status === 401) { token = null; throw new Error('Вход истёк. Нажмите ещё раз'); }
  if (r.status === 403 || r.status === 404) throw new Error('Нет доступа к таблице. Выберите её заново в «Подключениях»');
  throw new Error(`Google ответил ошибкой ${r.status}`);
}

async function pickFile() {
  if (!globalThis.google?.picker) {
    await load('https://apis.google.com/js/api.js');
    await new Promise((done, fail) => gapi.load('picker', { callback: done, onerror: () => fail(new Error('Окно выбора файла не загрузилось')) }));
  }
  return new Promise((done) => {
    const p = google.picker, view = new p.DocsView(p.ViewId.SPREADSHEETS).setMode(p.DocsViewMode.LIST);
    new p.PickerBuilder().addView(view).setOAuthToken(token).setDeveloperKey(cfg.API_KEY).setAppId(cfg.PROJECT_NUMBER).setLocale('ru')
      .setTitle('Таблица для результатов').setCallback((d) => {
        if (d.action === p.Action.PICKED) done(d.docs[0]);
        if (d.action === p.Action.CANCEL) done(null);
      }).build().setVisible(true);
  });
}

const inTab = (range) => `'${T.sheet.tab.replaceAll("'", "''")}'!${range}`;
const read = async () => (await call(`${T.sheet.id}/values/${encodeURIComponent(inTab('A1:Q1000'))}?valueRenderOption=UNFORMATTED_VALUE`)).values || [];

// Shows what is in the sheet now and what would replace it.
function ask(f, block, rows, unknown) {
  const row = (r, old) => `<tr>${r.map((x, i) => { const was = String(old[i] ?? ''), now = String(x ?? ''); return `<td class="${was === now ? '' : 'diff'}">${was !== now && was ? `<s>${esc(was)}</s> ` : ''}${esc(now)}</td>`; }).join('')}</tr>`;
  $('#write-title').textContent = `Бой ${f.n} → «${T.sheet.tab}»`;
  $('#write-body').innerHTML = `${unknown.map((u) => `<p class="warn">${esc(u.name)}: в верхней таблице такого имени нет, общий счёт его не учтёт.${u.like ? ` Есть похожее: ${esc(u.like)}` : ''}</p>`).join('')}
    ${isEmpty(block.old) ? '' : '<p class="hint">В таблице уже есть другие данные этого боя. Они будут заменены:</p>'}
    <div class="scroll"><table><tr><th>Игрок</th>${[10, 20, 30, 40, 50, -10, -20, -30, -40, -50].map((v) => `<th>${String(v).replace('-', '−')}</th>`).join('')}</tr>${rows.map((r, i) => row(r, block.old[i])).join('')}</table></div>`;
  const d = $('#dlg-write');
  d.returnValue = 'cancel';
  d.showModal();
  return new Promise((done) => { d.addEventListener('close', () => done(d.returnValue === 'ok'), { once: true }); });
}

// One thing at a time; an error becomes a message and never touches the fight.
async function guarded(work) {
  if (busy) return;
  busy = true;
  render();
  try { await work(); } catch (e) { toast(e.message); } finally { busy = false; render(); }
}

app.sheet = {
  ready,
  state: () => (!ready ? ['--muted', '🔧 Таблица не настроена'] : busy ? ['--wait', 'Таблица…'] : T.sheet ? ['--ok', `${T.sheet.name}: ${T.sheet.tab}`] : ['--no', 'Таблица не выбрана']),
  render() {
    $('#sheet-part').hidden = !ready;
    $('#sheet-note').textContent = !ready ? '🔧 Ещё не настроено: нужен проект в Google Cloud. Бои пока хранятся только на этом компьютере.'
      : T.sheet ? `Выбрана «${T.sheet.name}». Другие ваши файлы приложению не видны.` : 'Приложение увидит только ту таблицу, которую вы выберете.';
    $('#sheet-btn').disabled = !ready || busy;
    $('#sheet-btn').textContent = T.sheet ? 'Выбрать другую' : 'Войти и выбрать таблицу';
    $('#tab-label').hidden = !T.sheet;
    const html = (T.sheet?.tabs || []).map((t) => `<option ${t === T.sheet.tab ? 'selected' : ''}>${esc(t)}</option>`).join('');
    if ($('#sheet-tab').html !== html) { $('#sheet-tab').html = html; $('#sheet-tab').innerHTML = html; }
  },
  choose: () => guarded(async () => {
    await signIn();
    $('#dlg-link').close();  // Google's window would open under it
    const file = await pickFile();
    if (!file) return;
    const d = await call(`${file.id}?fields=properties.title,sheets.properties.title`);
    const tabs = d.sheets.map((s) => s.properties.title);
    T.sheet = { id: file.id, name: d.properties.title, tabs, tab: tabs[0] };
    $('#dlg-link').showModal();
  }),
  async write(f) {
    if (!ready) return toast('Таблица ещё не настроена. Бой сохранён на этом компьютере');
    if (!T.sheet) { $('#dlg-link').showModal(); return toast('Сначала выберите таблицу'); }
    await guarded(async () => {
      await signIn();
      const rows = fightRows(f.seats, f.answers), key = blockKey(f), before = await read();
      const block = findBlock(before, f.n), unknown = unknownNames(before, f.seats);
      if (!sameRows(block.old, rows)) {
        if ((unknown.length || !isEmpty(block.old)) && !(await ask(f, block, rows, unknown))) return;
        await call(`${T.sheet.id}/values:batchUpdate`, { valueInputOption: 'RAW', data: [
          { range: inTab(block.names), values: rows.map((r) => r.slice(0, 1)) },
          { range: inTab(block.counts), values: rows.map((r) => r.slice(1)) }] });
        if (!sameRows(findBlock(await read(), f.n).old, rows)) throw new Error('В таблице оказалось не то, что записывали. Проверьте её');
      }
      f.sent = { key, time: new Date().toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' }) };
      toast(`Бой ${f.n} записан и проверен`);
    });
  },
};
$('#sheet-tab').addEventListener('change', (e) => { T.sheet.tab = e.target.value; render(); });
if (ready && !globalThis.google) load('https://accounts.google.com/gsi/client').catch(() => {});  // so that the sign-in window opens right on the click
render();
