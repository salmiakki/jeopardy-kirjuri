# Jeopardy Kirjuri

Приложение для ведения боёв «Своей игры»: кто нажал, кто ответил, счёт и протокол боя.
Kirjuri по-фински: писарь, тот, кто ведёт записи и счёт на игре.

Работает с беспроводными кнопками, их прошивка: [wireless-jeopardy-esp32](https://github.com/alexander-krotov/wireless-jeopardy-esp32).

Пока это макет: игра эмулируется, настоящая база и Google-таблица ещё не подключены.

Макет, его версии и проверки лежат в ветке [`mockups`](https://github.com/salmiakki/jeopardy-kirjuri/tree/mockups).

[Проба базы](https://salmiakki.github.io/jeopardy-kirjuri/probe/): показывает всё, что база пишет по USB (Chrome или Edge на компьютере).

Запуск на своём компьютере: `./run.sh`, затем http://localhost:8000/probe/. Проверки: `node --test tests/`.
