// Made-up questions for the emulation, put together from independent parts. Nothing here is from a real game.
// Every trait is a verb in the present tense, so it agrees with any subject.
'use strict';

const Questions = (() => {
  const KINDS = [
    // No words that the voice reads as another one: Milena says «берет» as «берёт», «уха» as «у́ха», «сторожа», «отпуска» and «места» as if there were many of them, and ignores stress marks.
    // Also rejected by ear: щи, харчо, гаспачо, минестроне, сомбреро, осина, зонты, сам с собой.
    ['Звери', 'ЭТОТ ЗВЕРЬ', ['барсук', 'выдра', 'енот', 'ёж', 'лось', 'бобр', 'рысь', 'хорёк', 'суслик', 'крот']],
    ['Птицы', 'ЭТА ПТИЦА', ['цапля', 'дятел', 'сова', 'снегирь', 'удод', 'пеликан', 'чиж', 'ворона', 'фламинго', 'кулик']],
    ['Рыбы', 'ЭТА РЫБА', ['щука', 'карась', 'сом', 'камбала', 'налим', 'ёрш', 'окунь', 'форель', 'угорь', 'пескарь']],
    ['Овощи', 'ЭТОТ ОВОЩ', ['репа', 'кабачок', 'редис', 'свёкла', 'патиссон', 'морковь', 'баклажан', 'брюква', 'огурец', 'тыква']],
    ['Мебель', 'ЭТОТ ПРЕДМЕТ МЕБЕЛИ', ['комод', 'табурет', 'диван', 'сервант', 'кресло', 'шкаф', 'тумбочка', 'этажерка', 'раскладушка', 'буфет']],
    ['Инструменты', 'ЭТОТ МУЗЫКАЛЬНЫЙ ИНСТРУМЕНТ', ['фагот', 'арфа', 'баян', 'тромбон', 'валторна', 'виолончель', 'треугольник', 'гобой', 'балалайка', 'туба']],
    ['Супы', 'ЭТОТ СУП', ['борщ', 'рассольник', 'окрошка', 'солянка', 'похлёбка', 'свекольник', 'бульон', 'лапша']],
    ['Головные уборы', 'ЭТОТ ГОЛОВНОЙ УБОР', ['цилиндр', 'папаха', 'ушанка', 'котелок', 'панама', 'феска', 'кепка', 'шляпа', 'тюбетейка', 'чепчик']],
    ['Танцы', 'ЭТОТ ТАНЕЦ', ['полька', 'вальс', 'танго', 'мазурка', 'гопак', 'фокстрот', 'менуэт', 'румба', 'чечётка', 'кадриль']],
    ['Деревья', 'ЭТО ДЕРЕВО', ['липа', 'дуб', 'берёза', 'клён', 'рябина', 'ольха', 'ясень', 'пихта', 'вяз', 'кедр']],
    ['Инвентарь', 'ЭТОТ ИНВЕНТАРЬ', ['швабра', 'лопата', 'ведро', 'грабли', 'лейка', 'стремянка', 'веник', 'тачка', 'секатор', 'шланг']],
    ['Транспорт', 'ЭТО ТРАНСПОРТНОЕ СРЕДСТВО', ['самокат', 'трамвай', 'дирижабль', 'телега', 'катамаран', 'дрезина', 'троллейбус', 'сани', 'мопед', 'фургон']],
  ].map(([name, subject, answers]) => ({ name, subject, answers }));
  const TWISTS = ['в отпуске', 'на пенсии', 'и почта', 'в тумане', 'по вторникам', 'без спроса', 'и соседи', 'под лестницей', 'на совещании', 'и луна', 'в архиве', 'перед грозой'];
  const SOURCES = ['По слухам,', 'Если верить почтальону,', 'По мнению ночного дежурного,', 'Как пишет стенгазета,', 'По данным домоуправления,', 'Судя по старой открытке,',
    'Согласно забытой инструкции,', 'По словам смотрителя маяка,', 'Как утверждает вахтёр,', 'Если верить будильнику,', 'По версии библиотекаря,', 'Судя по следам на ковре,'];
  const WHEN = ['в полнолуние', 'по четвергам', 'накануне праздника', 'в сильный туман', 'после обеда', 'при включённом чайнике', 'в високосный год', 'на лестничной клетке',
    'в отсутствие начальства', 'во время ремонта', 'за час до рассвета', 'в день зарплаты', 'при виде глобуса', 'в очереди за марками'];
  const TRAITS = ['не выносит сквозняков', 'коллекционирует пуговицы', 'поёт басом', 'отвечает на открытки', 'притворяется вешалкой', 'боится калькуляторов', 'спорит с радио',
    'прячется за шторой', 'считает ступеньки', 'требует жалобную книгу', 'светится изнутри', 'пахнет корицей', 'теряет ключи', 'смотрит на север', 'ворчит на прохожих', 'занимает два стула',
    'просит добавки', 'тайно учит эсперанто', 'пишет мемуары', 'путает право и лево', 'скрипит в ля миноре', 'играет в шашки с кошкой', 'выписывает журнал о погоде', 'мечтает о море',
    'никогда не опаздывает', 'обижается на дождь', 'прячет чужие тапки', 'опережает график', 'засыпает стоя', 'раздаёт советы'];
  // [what the pattern uses: a source, a time, how many traits; the text]
  const FORMS = [
    ['sw', 2, (p) => `${p.source} ${p.when} ${p.subject} ${p.a} и ${p.b}`],
    ['sw', 2, (p) => `${p.source} ${p.subject} ${p.a}, а ${p.when} ещё и ${p.b}`],
    ['w', 2, (p) => `${cap(p.when)} ${p.subject} ${p.a}, но при этом ${p.b}`],
    ['w', 2, (p) => `${p.subject} ${p.a} только ${p.when}, зато ${p.b} круглый год`],
    ['sw', 1, (p) => `${p.source} именно ${p.subject} ${p.when} ${p.a}`],
    ['', 3, (p) => `${p.subject} ${p.a}, ${p.b} и вдобавок ${p.c}`],
    ['w', 2, (p) => `Запись в жалобной книге: «${cap(p.when)} ${p.a} и ${p.b}». Так ведёт себя ${p.subject}`],
    ['s', 2, (p) => `${p.source} если кто-то ${p.a} и ${p.b}, значит, перед вами ${p.subject}`],
    ['w', 2, (p) => `Раньше считалось, что ${p.subject} ${p.a}. Теперь известно, что ${p.when} ${p.subject} ${p.b}`],
    ['sw', 2, (p) => `${p.source} ${p.subject} не только ${p.a}, но и ${p.when} ${p.b}`],
  ];
  // Two words with the given initials. All are masculine, so any of the first goes with any of the second.
  const FIRST = {
    С: ['сонный', 'старый', 'сердитый', 'синий', 'скромный', 'солидный'], Б: ['бодрый', 'бледный', 'бравый', 'болтливый', 'бывалый', 'бархатный'],
    В: ['важный', 'весёлый', 'вежливый', 'ворчливый', 'воздушный', 'вечерний'], Т: ['тихий', 'толстый', 'таинственный', 'терпеливый', 'тёмный', 'трусливый'],
    П: ['печальный', 'пыльный', 'пушистый', 'полосатый', 'простой', 'праздничный'], Г: ['гордый', 'громкий', 'грустный', 'голодный', 'гладкий', 'главный'],
  };
  const SECOND = {
    К: ['кот', 'крот', 'кулик', 'комод', 'карась', 'кабачок'], Б: ['барсук', 'баян', 'бублик', 'бобр', 'борщ', 'буфет'], С: ['суслик', 'сом', 'сервант', 'самокат', 'секатор', 'снегирь'],
    Т: ['трамвай', 'табурет', 'тромбон', 'троллейбус', 'треугольник', 'тюлень'], П: ['пеликан', 'павлин', 'патиссон', 'пескарь', 'пингвин', 'попугай'], Д: ['дятел', 'дуб', 'диван', 'дирижабль', 'дикобраз', 'домовой'],
  };
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const mix = (list) => {
    const from = [...list], out = [];
    while (from.length) out.push(from.splice(Math.floor(rnd() * from.length), 1)[0]);
    return out;
  };

  const ALL = KINDS.flatMap((kind) => kind.answers.map((answer) => ({ answer, kind })));
  // Questions about the given answers: [{ answer, subject, wrong }]. No trait is met twice in a theme.
  function ask(items) {
    const traits = mix(TRAITS), when = mix(WHEN), sources = mix(SOURCES), forms = mix(FORMS);
    return items.map(({ answer, subject, wrong }, i) => ({
      text: `${forms[i % forms.length][2]({ subject, source: sources[i], when: when[i], a: traits[3 * i], b: traits[3 * i + 1], c: traits[3 * i + 2] })}.`,
      answer, wrong: mix(wrong.filter((x) => x !== answer)),
    }));
  }
  // Themes of other kinds. Each comes once in a fight.
  const SPECIAL = {
    // every answer is two words with the same initials
    initials(n) {
      const a = pick(Object.keys(FIRST)), b = pick(Object.keys(SECOND)), first = mix(FIRST[a]), second = mix(SECOND[b]);
      const every = first.flatMap((x) => second.map((y) => `${x} ${y}`));
      return { title: `Инициальная ${a}. ${b}.`, questions: ask(Array.from({ length: n }, (_, i) => ({ answer: `${first[i]} ${second[i]}`, subject: 'ОН', wrong: every }))) };
    },
    // answers of different categories that begin with the same letter
    letter(n) {
      const by = Object.groupBy(ALL, (x) => x.answer[0]), letter = pick(Object.keys(by).filter((k) => by[k].length >= n + 2));
      const list = mix(by[letter]), every = list.map((x) => x.answer);
      return { title: `Всё на букву ${letter.toUpperCase()}`, questions: ask(list.slice(0, n).map((x) => ({ answer: x.answer, subject: x.kind.subject, wrong: every }))) };
    },
    // one of the five is not like the others
    odd(n) {
      const kinds = mix(KINDS), rows = kinds.slice(0, n);
      return { title: 'Кто здесь лишний', questions: rows.map((kind, i) => {
        const odd = pick(kinds[(i + 1) % kinds.length].answers), others = mix(kind.answers).slice(0, 4);
        return { text: `${cap(mix([odd, ...others]).join(', '))}. Назовите лишнее слово.`, answer: odd, wrong: others };
      }) };
    },
    // a word read from its end
    reverse(n) {
      const list = mix(ALL.filter((x) => x.answer.length > 3 && x.answer.length < 8 && !/[ьъ]/.test(x.answer)));
      return { title: 'Задом наперёд', questions: list.slice(0, n).map((x) => ({
        text: `${pick(['Прочитайте наоборот:', 'На витрине с обратной стороны написано:', 'Попугай выучил слово с конца:', 'В зеркале видно слово'])} ${[...x.answer].reverse().join('').toUpperCase()}.`,
        answer: x.answer, wrong: mix(x.kind.answers.filter((y) => y !== x.answer)),
      })) };
    },
  };
  // A theme of `n` questions, no answer is met twice in it. `used` holds the names of the themes the fight has had,
  // a category comes again only when there are no others left.
  function theme(used = new Set(), n = 5) {
    const special = Object.keys(SPECIAL).filter((x) => !used.has(x));
    if (special.length && rnd() < 0.45) {
      const name = !used.has('initials') && rnd() < 0.5 ? 'initials' : pick(special);  // these are the most like a real game
      used.add(name);
      return SPECIAL[name](n);
    }
    if (KINDS.every((x) => used.has(x.name))) for (const x of KINDS) used.delete(x.name);
    const kind = pick(KINDS.filter((x) => !used.has(x.name)));
    used.add(kind.name);
    return { title: `${kind.name} ${pick(TWISTS)}`, questions: ask(mix(kind.answers).slice(0, n).map((answer) => ({ answer, subject: kind.subject, wrong: kind.answers }))) };
  }
  // An answer the host has to look up: not the expected one, but it might do.
  const VAGUE = [(x) => `наверное, ${x}`, (x) => `${x}, вроде бы`, (x) => `может, ${x}`, (x) => `допустим, ${x}`, (x) => `что-то вроде: ${x}`];
  const vague = (x) => cap(pick(VAGUE)(x));
  // Different texts of the questions about a category or about initials.
  const count = () => {
    const a = TRAITS.length, traits = [1, a, a * (a - 1), a * (a - 1) * (a - 2)];
    return (KINDS.length + 1) * FORMS.reduce((sum, [uses, n]) => sum + (uses.includes('s') ? SOURCES.length : 1) * (uses.includes('w') ? WHEN.length : 1) * traits[n], 0);
  };
  return { theme, vague, cap, count, kinds: KINDS.map((x) => x.name), special: Object.keys(SPECIAL) };
})();
