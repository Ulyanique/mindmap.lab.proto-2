import { beforeAll, describe, expect, it, vi } from 'vitest';
import { addNode, createDoc } from '../src/lib/model';
import {
  type LayoutCache,
  collectGeomInputs,
  computeLayout,
  measureNodeGeom,
  nodeFingerprint,
} from '../src/lib/layout';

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

describe('measureNodeGeom / nodeFingerprint / collectGeomInputs', () => {
  it('measureNodeGeom даёт тот же результат, что и прогрев внутри computeLayout', () => {
    const { d, add } = doc();
    const a = add(d.root, 'ветка подлиннее для переноса строк, чтобы было несколько строк');
    add(a, 'лист');

    const cache: LayoutCache = new Map();
    const layout = computeLayout(d, undefined, undefined, cache);

    // Прогреваем независимый кеш «вручную» через measureNodeGeom (то же, что
    // делает layoutWorkerClient.warmLayoutCacheAsync/воркер) — геометрия и
    // ключ кеша должны совпасть с тем, что сам computeLayout положил бы туда.
    for (const input of collectGeomInputs(d)) {
      const geom = measureNodeGeom(input);
      const cached = cache.get(input.id)!;
      expect(geom).toEqual(cached);
      expect(geom.w).toBe(layout.boxes[input.id].w);
      expect(geom.h).toBe(layout.boxes[input.id].h);
    }
  });

  it('прогретый извне кеш не пересчитывается заново в computeLayout (та же ссылка)', () => {
    const { d, add } = doc();
    add(d.root, 'узел а');
    add(d.root, 'узел б');

    const cache: LayoutCache = new Map();
    for (const input of collectGeomInputs(d)) cache.set(input.id, measureNodeGeom(input));

    const layout = computeLayout(d, undefined, undefined, cache);
    for (const id of layout.order) {
      // та же ссылка на объект геометрии — значит, не было повторного wrapText
      expect(layout.boxes[id].lines).toBe(cache.get(id)!.lines);
    }
  });

  it('nodeFingerprint отличает узлы по тексту/глубине/задаче/заметке', () => {
    const base = { text: 'текст', depth: 1, hasTask: false, hasNote: false, empty: false };
    expect(nodeFingerprint(base)).toBe(nodeFingerprint({ ...base }));
    expect(nodeFingerprint(base)).not.toBe(nodeFingerprint({ ...base, text: 'другой' }));
    expect(nodeFingerprint(base)).not.toBe(nodeFingerprint({ ...base, depth: 2 }));
    expect(nodeFingerprint(base)).not.toBe(nodeFingerprint({ ...base, hasTask: true }));
    expect(nodeFingerprint(base)).not.toBe(nodeFingerprint({ ...base, hasNote: true }));
  });

  it('collectGeomInputs обходит весь документ, включая свёрнутые ветки', () => {
    const { d, add } = doc();
    const a = add(d.root, 'ветка');
    const leaf = add(a, 'лист');
    const collapsed = { ...d, nodes: { ...d.nodes, [a]: { ...d.nodes[a], collapsed: true } } };

    const ids = collectGeomInputs(collapsed).map((i) => i.id);
    // в отличие от computeLayout.order, тут нет пропуска скрытых узлов —
    // раскладка может позже раскрыть ветку, и геометрия уже должна быть готова
    expect(ids.sort()).toEqual([d.root, a, leaf].sort());

    const leafInput = collectGeomInputs(collapsed).find((i) => i.id === leaf)!;
    expect(leafInput.depth).toBe(2);
  });
});
