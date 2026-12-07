import { describe, expect, it } from 'vitest';
import {
  addNode,
  createDoc,
  depthOf,
  descendants,
  docFromTrees,
  expandPath,
  extractTree,
  indentNode,
  insertTree,
  focusBranch,
  isInside,
  maxDepth,
  moveNode,
  outdentNode,
  patchNodes,
  pathTo,
  removeNodes,
  sanitizeDoc,
  setDepth,
  shiftSibling,
  sortByDoc,
  titleOf,
  topLevel,
  visibleIds,
} from '../src/lib/model';

/** Собирает карту из outline-подобной структуры: 'a' -> [ 'a1' ]. */
function doc(text = 'root') {
  const d = createDoc(text);
  const add = (parent: string, t: string) => {
    const r = addNode(d, parent, undefined, t);
    Object.assign(d, r.doc);
    return r.id;
  };
  return { d, add };
}

describe('обход дерева', () => {
  it('descendants обходит всё поддерево в порядке документа', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    const a1 = add(a, 'a1');
    const b = add(d.root, 'b');
    expect(descendants(d, d.root)).toEqual([d.root, a, a1, b]);
  });

  it('pathTo возвращает путь от корня, depthOf — его длину', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    const a1 = add(a, 'a1');
    expect(pathTo(d, a1)).toEqual([d.root, a, a1]);
    expect(depthOf(d, a1)).toBe(2);
  });

  it('isInside: узел внутри самого себя и предка', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    const a1 = add(a, 'a1');
    expect(isInside(d, a, a1)).toBe(true);
    expect(isInside(d, a, a)).toBe(true);
    expect(isInside(d, a1, a)).toBe(false);
  });

  it('focusBranch собирает предков, сам узел и потомков — и никого больше', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    const a1 = add(a, 'a1');
    const a2 = add(a1, 'a2');
    const b = add(d.root, 'b'); // соседняя ветка — не должна попасть в набор
    const set = focusBranch(d, a1);
    expect([...set].sort()).toEqual([a, a1, a2, d.root].sort());
    expect(set.has(b)).toBe(false);
  });

  it('focusBranch на корне возвращает весь документ', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    const b = add(d.root, 'b');
    const set = focusBranch(d, d.root);
    expect([...set].sort()).toEqual([a, b, d.root].sort());
  });

  it('topLevel отбрасывает потомков выбранных узлов', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    const a1 = add(a, 'a1');
    expect(topLevel(d, [a, a1])).toEqual([a]);
    expect(topLevel(d, [a1, a])).toEqual([a]);
  });

  it('topLevel игнорирует несуществующие id', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    expect(topLevel(d, ['нет-такого', a])).toEqual([a]);
  });

  it('sortByDoc упорядочивает по документу, а не по входу', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    const b = add(d.root, 'b');
    expect(sortByDoc(d, [b, a])).toEqual([a, b]);
  });

  it('visibleIds скрывает потомков свёрнутых веток', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    const a1 = add(a, 'a1');
    expect(visibleIds(d)).toEqual([d.root, a, a1]);
    const collapsed = patchNodes(d, [a], { collapsed: true });
    expect(visibleIds(collapsed)).toEqual([d.root, a]);
    expect(maxDepth(collapsed)).toBe(2); // глубина считается по всей карте
  });

  it('titleOf схлопывает пробелы и даёт фолбэк', () => {
    const { d } = doc('  Много \n пробелов  ');
    expect(titleOf(d)).toBe('Много пробелов');
    expect(titleOf(patchNodes(d, [d.root], { text: '' }))).toBe('Без названия');
  });
});

describe('правки дерева (чистые функции)', () => {
  it('addNode вставляет по индексу и разворачивает родителя', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    const b = add(d.root, 'b');
    const r = addNode(patchNodes(d, [d.root], { collapsed: true }), d.root, 0, 'первый');
    expect(r.doc.nodes[d.root].children[0]).toBe(r.id);
    expect(r.doc.nodes[d.root].collapsed).toBe(false);
    expect(r.doc.nodes[d.root].children).toEqual([r.id, a, b]);
  });

  it('addNode не мутирует исходный документ', () => {
    const { d } = doc();
    const before = JSON.stringify(d);
    addNode(d, d.root, 0, 'x');
    expect(JSON.stringify(d)).toBe(before);
  });

  it('patchNodes меняет только переданные узлы', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    const b = add(d.root, 'b');
    const next = patchNodes(d, [a], { color: 'red' });
    expect(next.nodes[a].color).toBe('red');
    expect(next.nodes[b].color).toBeUndefined();
    expect(next.nodes[b]).toBe(d.nodes[b]);
  });

  it('removeNodes удаляет поддерево целиком и чистит связи', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    const a1 = add(a, 'a1');
    const b = add(d.root, 'b');
    const withLinks = {
      ...d,
      links: [
        { id: 'l1', from: a1, to: b },
        { id: 'l2', from: d.root, to: b },
      ],
    };
    const next = removeNodes(withLinks, [a]);
    expect(next.nodes[a]).toBeUndefined();
    expect(next.nodes[a1]).toBeUndefined();
    expect(next.nodes[d.root].children).toEqual([b]);
    expect(next.links.map((l) => l.id)).toEqual(['l2']);
  });

  it('removeNodes не удаляет корень и не трогает документ без целей', () => {
    const { d } = doc();
    expect(removeNodes(d, [d.root])).toBe(d);
    expect(removeNodes(d, [])).toBe(d);
  });

  it('moveNode переносит ветку и убирает из прежнего родителя', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    const a1 = add(a, 'a1');
    const b = add(d.root, 'b');
    const next = moveNode(d, a1, b)!;
    expect(next.nodes[a].children).toEqual([]);
    expect(next.nodes[b].children).toEqual([a1]);
    expect(next.nodes[a1].parent).toBe(b);
  });

  it('moveNode вставляет before/after относительно соседа', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    const b = add(d.root, 'b');
    const c = add(d.root, 'c');
    const next = moveNode(d, c, d.root, { id: a, pos: 'before' })!;
    expect(next.nodes[d.root].children).toEqual([c, a, b]);
  });

  it('moveNode запрещает перенос в собственного потомка и корень', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    const a1 = add(a, 'a1');
    expect(moveNode(d, a, a1)).toBeNull();
    expect(moveNode(d, d.root, a)).toBeNull();
    expect(moveNode(d, a, 'нет-такого')).toBeNull();
  });

  it('shiftSibling меняет порядок и упирается в границы', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    const b = add(d.root, 'b');
    expect(shiftSibling(d, b, -1)!.nodes[d.root].children).toEqual([b, a]);
    expect(shiftSibling(d, a, -1)).toBeNull();
    expect(shiftSibling(d, b, 1)).toBeNull();
    expect(shiftSibling(d, d.root, 1)).toBeNull();
  });

  it('indentNode вкладывает в предыдущего соседа, первый сосед — нельзя', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    const b = add(d.root, 'b');
    const next = indentNode(d, b)!;
    expect(next.nodes[a].children).toEqual([b]);
    expect(indentNode(d, a)).toBeNull();
  });

  it('outdentNode выносит на уровень родителя сразу после него', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    const a1 = add(a, 'a1');
    const a2 = add(a, 'a2');
    const next = outdentNode(d, a1)!;
    expect(next.nodes[d.root].children).toEqual([a, a1]);
    expect(next.nodes[a].children).toEqual([a2]);
    expect(outdentNode(d, a)).toBeNull(); // родитель — корень
  });

  it('setDepth сворачивает всё глубже n, не трогая листья', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    const a1 = add(a, 'a1');
    const a11 = add(a1, 'a11');
    const next = setDepth(d, 1);
    expect(next.nodes[a].collapsed).toBe(true); // у a есть дети
    expect(next.nodes[a1].collapsed).toBe(true);
    expect(next.nodes[a11].collapsed).toBeUndefined(); // лист
    expect(setDepth(next, Infinity).nodes[a].collapsed).toBe(false);
  });

  it('expandPath разворачивает только предков, не сам узел', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    const a1 = add(a, 'a1');
    const collapsed = patchNodes(d, [a], { collapsed: true });
    const next = expandPath(collapsed, a1);
    expect(next.nodes[a].collapsed).toBe(false);
  });
});

describe('поддеревья и буфер', () => {
  it('extractTree сохраняет оформление и структуру', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    add(a, 'a1');
    const styled = patchNodes(d, [a], { note: 'заметка', color: 'blue', task: 'done' });
    const tree = extractTree(styled, a);
    expect(tree).toMatchObject({ text: 'a', note: 'заметка', color: 'blue', task: 'done' });
    expect(tree.children[0].text).toBe('a1');
  });

  it('insertTree вставляет по индексу, разворачивая родителя', () => {
    const { d, add } = doc();
    const a = add(d.root, 'a');
    const tree = { text: 'копия', children: [{ text: 'вложенный', children: [] }] };
    const r = insertTree(patchNodes(d, [d.root], { collapsed: true }), d.root, tree, 0);
    expect(r.doc.nodes[d.root].collapsed).toBe(false);
    expect(r.doc.nodes[d.root].children).toEqual([r.id, a]);
    expect(r.doc.nodes[r.doc.nodes[r.id].children[0]].text).toBe('вложенный');
  });

  it('docFromTrees: одно дерево становится корнем, много — детьми', () => {
    const single = docFromTrees([{ text: 'Идея', children: [{ text: 'шаг', children: [] }] }]);
    expect(single.nodes[single.root].text).toBe('Идея');
    expect(single.nodes[single.root].children).toHaveLength(1);

    const many = docFromTrees(
      [
        { text: 'A', children: [] },
        { text: 'B', children: [] },
      ],
      'Заголовок',
    );
    expect(many.nodes[many.root].text).toBe('Заголовок');
    expect(many.nodes[many.root].children.map((c) => many.nodes[c].text)).toEqual(['A', 'B']);
  });
});

describe('sanitizeDoc: недоверенные данные', () => {
  it('отклоняет мусор', () => {
    expect(sanitizeDoc(null)).toBeNull();
    expect(sanitizeDoc(undefined)).toBeNull();
    expect(sanitizeDoc('строка')).toBeNull();
    expect(sanitizeDoc({})).toBeNull();
    expect(sanitizeDoc({ nodes: {} })).toBeNull();
    // один узел без root — это валидная карта из одного узла
    expect(sanitizeDoc({ nodes: { a: {} } })!.root).toBe('a');
  });

  it('находит корень, если root не указан', () => {
    const d = sanitizeDoc({ nodes: { x: { text: 'r', children: [] } } })!;
    expect(d.root).toBe('x');
  });

  it('обрезает циклы и узлы вне графа', () => {
    const d = sanitizeDoc({
      root: 'a',
      nodes: {
        a: { text: 'a', children: ['b', 'a'] }, // самоссылка
        b: { text: 'b', children: ['a'] }, // цикл назад
        c: { text: 'c', children: [] }, // осиротевший
      },
    })!;
    expect(Object.keys(d.nodes).sort()).toEqual(['a', 'b']);
    expect(d.nodes[d.root].children).toEqual(['b']);
    expect(d.nodes[d.nodes[d.root].children[0]].children).toEqual([]); // цикл обрезан
  });

  it('фильтрует связи на несуществующие узлы и петли', () => {
    const d = sanitizeDoc({
      nodes: {
        a: { text: 'a', children: ['b'] },
        b: { text: 'b', children: [] },
      },
      links: [
        { id: 'ok', from: 'a', to: 'b' },
        { id: 'loop', from: 'a', to: 'a' },
        { id: 'ghost', from: 'a', to: 'нет' },
        { from: 'b', to: 'a' }, // id сгенерируется
        null,
      ],
    })!;
    expect(d.links).toHaveLength(2);
    expect(d.links.map((l) => l.id).slice(0, 1)).toEqual(['ok']);
    expect(d.links[1].id).toBeTruthy();
  });

  it('приводит поля к допустимым значениям', () => {
    const d = sanitizeDoc({
      root: 'a',
      nodes: {
        a: {
          text: 42,
          children: [],
          shape: 'bedazzled',
          layout: 'circular',
          task: 'maybe',
          collapsed: 'yes',
          color: 'red',
          note: 'n',
        },
      },
      layout: 'down',
      created: 5,
    })!;
    expect(d.nodes.a.text).toBe('');
    expect(d.nodes.a.shape).toBeUndefined();
    expect(d.nodes.a.task).toBeUndefined();
    expect(d.nodes.a.collapsed).toBeUndefined();
    expect(d.nodes.a.color).toBe('red');
    expect(d.nodes.a.note).toBe('n');
    expect(d.layout).toBe('down');
    expect(d.created).toBe(5);
    expect(typeof d.updated).toBe('number');
  });

  it('не падает на глубокой цепочке из тысячи узлов', () => {
    const nodes: Record<string, unknown> = {};
    for (let i = 0; i < 1000; i++) {
      nodes['n' + i] = { text: 'узел ' + i, children: i < 999 ? ['n' + (i + 1)] : [] };
    }
    const d = sanitizeDoc({ root: 'n0', nodes })!;
    expect(Object.keys(d.nodes)).toHaveLength(1000);
  });
});
