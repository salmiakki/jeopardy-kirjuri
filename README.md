# Jeopardy Kirjuri: прототип

Приложение для ведения боёв «Своей игры»: кто нажал, кто ответил, счёт и протокол боя.
Kirjuri по-фински: писарь, тот, кто ведёт записи и счёт на игре.

Работает с беспроводными кнопками, их прошивка: [wireless-jeopardy-esp32](https://github.com/alexander-krotov/wireless-jeopardy-esp32).

**[Открыть приложение](https://salmiakki.github.io/jeopardy-kirjuri/prototype/)** (Chrome или Edge на компьютере) или [попробовать с эмуляцией игры](https://salmiakki.github.io/jeopardy-kirjuri/prototype/?sim), без кнопок.

Это прототип:

- пока только экран боя: без турнира, очереди игроков и общих итогов;
- слушает базу по USB. START и сброс отсюда работают, если прошивка базы [принимает команды](https://github.com/alexander-krotov/wireless-jeopardy-esp32/pull/2), иначе с пульта. То, чего база пока не умеет, помечено 🔧;
- хранит текущий бой в браузере на этом компьютере, списка сыгранных боёв пока нет;
- пишет бой в выбранную Google-таблицу. Пока не настроено, см. `prototype/config.js`.

Макет, его версии и проверки лежат в ветке [`mockups`](https://github.com/salmiakki/jeopardy-kirjuri/tree/mockups).

[Проба базы](https://salmiakki.github.io/jeopardy-kirjuri/probe/): показывает всё, что база пишет по USB.

Запуск на своём компьютере: `./run.sh`, затем http://localhost:8000. Проверки: `tests/run.sh` (нужны Node и Chrome).
