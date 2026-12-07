import { describe, expect, it } from 'vitest';
import { type Doc, type Tree, createDoc, docFromTrees } from '../src/lib/model';
import { parseOpml, parseOutline, toMarkdown, toOpml, toOutline } from '../src/lib/formats';

const outline = (...lines: string[]) => lines.join('\n');

describe('toOutline / parseOutline', () => {
  it('сериализует дерево табами и читает обратно (round-trip)', () => {
    const doc = docFromTrees([
      {
        text: 'Идея',
        children: [
          { text: 'ветка 1', children: [{ text: 'лист', children: [] }] },
          { text: 'ветка 2', children: [] },
        ],
      },
    ]);
    const text = toOutline(doc, [doc.root]);
    expect(text).toBe('Идея\n\tветка 1\n\t\tлист\n\tветка 2');

    const trees = parseOutline(text);
    expect(trees).toHaveLength(1);
    expect(trees[0].text).toBe('Идея');
    expect(trees[0].children.map((c) => c.text)).toEqual(['ветка 1', 'ветка 2']);
    expect(trees[0].children[0].children[0].text).toBe('лист');
  });

  it('берёт поддерево, когда передан не корень', () => {
    const doc = docFromTrees([
      {
        text: 'r',
        children: [
          { text: 'a', children: [{ text: 'a1', children: [] }] },
          { text: 'b', children: [] },
        ],
      },
    ]);
    const child = doc.nodes[doc.root].children[0];
    expect(toOutline(doc, [child])).toBe('a\n\ta1');
  });

  it('склеивает многострочный текст узла в одну строку', () => {
    const doc = createDoc('первая\nвторая');
    expect(toOutline(doc, [doc.root])).toBe('первая вторая');
  });

  it('понимает табы, отступы, маркеры списков и нумерацию', () => {
    const trees = parseOutline(
      outline(
        'Корень',
        '\t- пункт 1',
        '\t\t* подпункт',
        '\t\t1. нумерованный',
        '\t\t• буллет',
        '\t- пункт 2',
      ),
    );
    expect(trees[0].children.map((c) => c.text)).toEqual(['пункт 1', 'пункт 2']);
    expect(trees[0].children[0].children.map((c) => c.text)).toEqual(['подпункт', 'нумерованный', 'буллет']);
  });

  it('понимает Markdown-заголовки как уровни', () => {
    const trees = parseOutline(
      outline('# Глава', 'текст без маркера', '## Раздел', 'ещё текст', '# Вторая глава'),
    );
    expect(trees.map((t) => t.text)).toEqual(['Глава', 'Вторая глава']);
    expect(trees[0].children.map((c) => c.text)).toEqual(['текст без маркера', 'Раздел']);
    expect(trees[0].children[1].children.map((c) => c.text)).toEqual(['ещё текст']);
  });

  it('вытаскивает задачи из [ ] и [x]', () => {
    const trees = parseOutline(outline('Список', '\t- [ ] сделать', '\t- [x] готово'));
    expect(trees).toHaveLength(1);
    expect(trees[0].children.map((c) => c.task)).toEqual(['todo', 'done']);
    expect(trees[0].children.map((c) => c.text)).toEqual(['сделать', 'готово']);
  });

  it('задачи на верхнем уровне становится корнями', () => {
    const trees = parseOutline(outline('- [ ] первая', '- [x] вторая'));
    expect(trees.map((t) => t.text)).toEqual(['первая', 'вторая']);
    expect(trees.map((t) => t.task)).toEqual(['todo', 'done']);
  });

  it('собирает цитаты в заметку предыдущего узла', () => {
    const trees = parseOutline(outline('Узел', '> строка 1', '> строка 2'));
    expect(trees[0].note).toBe('строка 1\nстрока 2');
    expect(trees).toHaveLength(1);
  });

  it('игнорирует пустые строки и CRLF', () => {
    const trees = parseOutline('\r\nПервый\r\n\r\n\tВторой\r\n');
    expect(trees.map((t) => t.text)).toEqual(['Первый']);
    expect(trees[0].children.map((c) => c.text)).toEqual(['Второй']);
  });

  // известная особенность: цитата в начале файла (без предыдущего узла)
  // становится обычным узлом с текстом «> …»
  it('цитата без предыдущего узла не теряется', () => {
    const trees = parseOutline('> висячая цитата\nУзел');
    expect(trees.map((t) => t.text)).toEqual(['> висячая цитата', 'Узел']);
  });

  it('на пустом вводе возвращает пустой массив', () => {
    expect(parseOutline('')).toEqual([]);
    expect(parseOutline('   \n\n \t ')).toEqual([]);
  });
});

describe('toMarkdown', () => {
  it('делает заголовки для двух верхних уровней и маркированные списки дальше', () => {
    const doc = docFromTrees([
      {
        text: 'Проект',
        children: [
          { text: 'Раздел', children: [{ text: 'пункт', children: [{ text: 'глубже', children: [] }] }] },
        ],
      },
    ]);
    const md = toMarkdown(doc);
    expect(md).toContain('# Проект');
    expect(md).toContain('## Раздел');
    expect(md).toContain('- пункт');
    expect(md).toContain('  - глубже');
  });

  it('отмечает задачи и переносит заметки в цитаты', () => {
    const doc = docFromTrees([
      {
        text: 'Задачи',
        children: [
          { text: 'сделать', task: 'todo', children: [], note: 'подробности\nвторая строка' },
          { text: 'готово', task: 'done', children: [] },
        ],
      },
    ]);
    const md = toMarkdown(doc);
    expect(md).toContain('## [ ] сделать');
    expect(md).toContain('## [x] готово');
    expect(md).toContain('> подробности');
    expect(md).toContain('> вторая строка');
  });

  it('результат разбирается обратно с сохранением задач', () => {
    const doc = docFromTrees([
      { text: 'Root', children: [{ text: 'a', task: 'done', children: [{ text: 'a1', children: [] }] }] },
    ]);
    const trees = parseOutline(toMarkdown(doc));
    expect(trees[0].text).toBe('Root');
    expect(trees[0].children[0]).toMatchObject({ text: 'a', task: 'done' });
  });
});

describe('OPML', () => {
  const doc = (): Doc =>
    docFromTrees([
      {
        text: 'Карта & <теги>',
        children: [
          { text: 'ветка', note: 'заметка\nвторая', children: [{ text: 'лист', children: [] }] },
          { text: 'готово', task: 'done', children: [] },
        ],
      },
    ]);

  it('экранирует спецсимволы в toOpml', () => {
    const xml = toOpml(doc());
    expect(xml).toContain('<title>Карта &amp; &lt;теги&gt;</title>');
    expect(xml).toContain('&#10;'); // перенос строки в заметке
    expect(xml).toContain('_note="заметка&#10;вторая"');
    expect(xml).toContain('_status="checked"');
  });

  it('разбирает обратно структуру, заметки и статусы', () => {
    const trees = parseOpml(toOpml(doc()));
    expect(trees[0].text).toBe('Карта & <теги>');
    expect(trees[0].children[0]).toMatchObject({ text: 'ветка', note: 'заметка\nвторая' });
    expect(trees[0].children[0].children[0].text).toBe('лист');
    expect(trees[0].children[1].task).toBe('done');
  });

  it('поддерживает атрибут title вместо text', () => {
    const xml = `<?xml version="1.0"?><opml version="2.0"><body><outline title="Из title"/></body></opml>`;
    expect(parseOpml(xml)[0].text).toBe('Из title');
  });

  it('падает понятной ошибкой на битом XML и на отсутствии body', () => {
    expect(() => parseOpml('<opml><body><outline text="a"></body>')).toThrow('Некорректный XML');
    expect(() => parseOpml('<?xml version="1.0"?><opml/>')).toThrow('В файле нет <body>');
  });

  it('игнорирует посторонние теги внутри body', () => {
    const xml = `<opml><body><other/><outline text="a"><group/><outline text="b"/></outline></body></opml>`;
    const trees: Tree[] = parseOpml(xml);
    expect(trees).toHaveLength(1);
    expect(trees[0].children.map((c: Tree) => c.text)).toEqual(['b']);
  });
});
