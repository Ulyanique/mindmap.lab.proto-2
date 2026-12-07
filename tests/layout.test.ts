import { beforeAll, describe, expect, it, vi } from 'vitest';
import { addNode, createDoc } from '../src/lib/model';
import { computeLayout, type LayoutCache } from '../src/lib/layout';

// jsdom не реализует 2D canvas (getContext('2d') возвращает null), а computeLayout
// меряет текст через него. Подменяем на детерминированный стаб: ширина ~
// пропорциональна длине строки, этого достаточно, чтобы проверять поведение
// раскладки и кеша, не завязываясь на точные пиксели реального рендерера.
beforeAll(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () =>
      ({
        font: '',
        measureText: (s: string) => ({ width: s.length * 7 }),
      }) as unknown as CanvasRenderingContext2D,
  );
});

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

describe('computeLayout', () => {
  it('строит бокс для каждого узла и помещает корень в порядок первым', () => {
    const { d, add } = doc();
    const a = add(d.root, 'ветка а');
    add(a, 'лист а1');
    const b = add(d.root, 'ветка б');

    const layout = computeLayout(d);
    expect(layout.order[0]).toBe(d.root);
    expect(Object.keys(layout.boxes).sort()).toEqual(Object.keys(d.nodes).sort());
    expect(layout.boxes[a]).toBeDefined();
    expect(layout.boxes[b]).toBeDefined();
    expect(layout.order).toHaveLength(4);
    for (const id of layout.order) {
      const box = layout.boxes[id];
      expect(box.w).toBeGreaterThan(0);
      expect(box.h).toBeGreaterThan(0);
    }
  });

  it('скрытые потомки свёрнутого узла не попадают в order, но считаются в hidden', () => {
    const { d, add } = doc();
    const a = add(d.root, 'ветка');
    add(a, 'лист 1');
    add(a, 'лист 2');
    const collapsed = { ...d, nodes: { ...d.nodes, [a]: { ...d.nodes[a], collapsed: true } } };

    const layout = computeLayout(collapsed);
    expect(layout.boxes[a].collapsed).toBe(true);
    expect(layout.boxes[a].hidden).toBe(2);
    expect(layout.order).toHaveLength(2); // root + a, без детей
  });

  it('с LayoutCache и без него даёт одинаковую геометрию', () => {
    const { d, add } = doc();
    const a = add(d.root, 'ветка подлиннее для переноса строк, чтобы было несколько строк');
    add(a, 'лист');

    const cache: LayoutCache = new Map();
    const withCache = computeLayout(d, undefined, undefined, cache);
    const withoutCache = computeLayout(d);

    for (const id of withoutCache.order) {
      expect(withCache.boxes[id].w).toBe(withoutCache.boxes[id].w);
      expect(withCache.boxes[id].h).toBe(withoutCache.boxes[id].h);
      expect(withCache.boxes[id].lines).toEqual(withoutCache.boxes[id].lines);
    }
  });

  it('LayoutCache переиспользует геометрию неизменившихся узлов между вызовами', () => {
    const { d, add } = doc();
    const a = add(d.root, 'узел а');
    const b = add(d.root, 'узел б');
    const cache: LayoutCache = new Map();

    const l1 = computeLayout(d, undefined, undefined, cache);
    const l2 = computeLayout(d, undefined, undefined, cache);

    // Узлы не менялись — объект геометрии (массив строк) переиспользован,
    // а не пересчитан заново (та же ссылка).
    expect(l2.boxes[a].lines).toBe(l1.boxes[a].lines);
    expect(l2.boxes[b].lines).toBe(l1.boxes[b].lines);
    expect(l2.boxes[d.root].lines).toBe(l1.boxes[d.root].lines);
  });

  it('LayoutCache корректно инвалидируется при редактировании текста узла', () => {
    const { d, add } = doc();
    const a = add(d.root, 'исходный текст');
    const cache: LayoutCache = new Map();

    const l1 = computeLayout(d, undefined, undefined, cache);
    const l2 = computeLayout(d, a, 'совсем другой текст подлиннее', cache);

    expect(l2.boxes[a].lines).not.toBe(l1.boxes[a].lines);
    expect(l2.boxes[a].lines.join(' ')).toContain('другой');
    // соседний неизменившийся узел (корень) по-прежнему берётся из кеша
    expect(l2.boxes[d.root].lines).toBe(l1.boxes[d.root].lines);
  });

  it('LayoutCache вычищает узлы, удалённые из документа', () => {
    const { d, add } = doc();
    const a = add(d.root, 'временный узел');
    const cache: LayoutCache = new Map();
    computeLayout(d, undefined, undefined, cache);
    expect(cache.has(a)).toBe(true);

    const withoutA = { ...d, nodes: { ...d.nodes }, root: d.root };
    delete withoutA.nodes[a];
    withoutA.nodes[d.root] = { ...withoutA.nodes[d.root], children: [] };
    computeLayout(withoutA, undefined, undefined, cache);

    expect(cache.has(a)).toBe(false);
  });
});
