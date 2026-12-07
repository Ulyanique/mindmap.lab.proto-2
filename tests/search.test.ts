import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../src/store';
import { createDoc } from '../src/lib/model';
import { searchNodes } from '../src/lib/search';

/** Две карты: «Рецепты» (с узлом «Яблочный пирог») и «Покупки» (с «Яблоки»). */
function setup() {
  const a = createDoc('Рецепты');
  useStore.setState({
    docs: { [a.id]: a },
    order: [a.id],
    activeId: a.id,
    history: {},
    views: {},
    sel: [a.root],
    focus: a.root,
    selLink: null,
    editing: null,
    linkFrom: null,
    clip: null,
    toast: null,
  });
  useStore.getState().addChild();
  useStore.getState().setDraft('Яблочный пирог');
  useStore.getState().commitEdit();
  const pieId = useStore.getState().focus!;

  useStore.getState().newDoc(); // создаёт вторую карту и сразу начинает правку её корня
  useStore.getState().setDraft('Покупки');
  useStore.getState().commitEdit();
  const bId = useStore.getState().activeId;
  useStore.getState().addChild();
  useStore.getState().setDraft('Яблоки');
  useStore.getState().commitEdit();

  return { aId: a.id, bId, pieId };
}

beforeEach(() => {
  localStorage.clear();
});

describe('searchNodes', () => {
  it('пустой запрос листает дерево активной карты (поведение до межкарточного поиска)', () => {
    const { aId } = setup();
    const hits = searchNodes(useStore.getState().docs, useStore.getState().order, aId, '');
    expect(hits.map((h) => h.label)).toEqual(['Рецепты', 'Яблочный пирог']);
    expect(hits.every((h) => h.docId === aId)).toBe(true);
    expect(hits.every((h) => h.mapHint === undefined)).toBe(true);
  });

  it('находит совпадение в активной карте без mapHint', () => {
    const { aId } = setup();
    const hits = searchNodes(useStore.getState().docs, useStore.getState().order, aId, 'пирог');
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ docId: aId, label: 'Яблочный пирог', mapHint: undefined });
  });

  it('расширяет поиск на другие карты, когда в активной совпадений нет', () => {
    const { aId, bId } = setup();
    const hits = searchNodes(useStore.getState().docs, useStore.getState().order, aId, 'яблоки');
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ docId: bId, label: 'Яблоки', mapHint: 'Покупки' });
  });

  it('совпадения активной карты идут раньше совпадений из других карт', () => {
    const { aId } = setup();
    // «Яблоч...» матчит оба узла («Яблочный пирог» в активной, «Яблоки» в другой)
    const hits = searchNodes(useStore.getState().docs, useStore.getState().order, aId, 'ябло');
    expect(hits.map((h) => h.mapHint)).toEqual([undefined, 'Покупки']);
  });

  it('ищет и по заметке узла, не только по тексту', () => {
    const { aId } = setup();
    useStore.getState().openDoc(aId);
    useStore.getState().patch({ note: 'секретный ингредиент — корица' });
    const hits = searchNodes(useStore.getState().docs, useStore.getState().order, aId, 'корица');
    expect(hits).toHaveLength(1);
    expect(hits[0].label).toBe('Рецепты');
  });

  it('несуществующий activeId не падает — просто ищет по остальным картам из order', () => {
    const { bId } = setup();
    const hits = searchNodes(
      useStore.getState().docs,
      useStore.getState().order,
      'нет-такой-карты',
      'яблоки',
    );
    expect(hits).toHaveLength(1);
    expect(hits[0].docId).toBe(bId);
  });

  it('ничего не находит на запрос, которого нет ни в одной карте', () => {
    const { aId } = setup();
    const hits = searchNodes(useStore.getState().docs, useStore.getState().order, aId, 'квантовый компьютер');
    expect(hits).toHaveLength(0);
  });

  it('у узла первого уровня нет pathHint — его бы продублировал mapHint/название карты', () => {
    const { aId, bId } = setup();
    const activeHit = searchNodes(useStore.getState().docs, useStore.getState().order, aId, 'пирог')[0];
    expect(activeHit.pathHint).toBeUndefined();
    const otherHit = searchNodes(useStore.getState().docs, useStore.getState().order, aId, 'яблоки')[0];
    expect(otherHit).toMatchObject({ docId: bId, mapHint: 'Покупки', pathHint: undefined });
  });

  it('у вложенного узла pathHint показывает промежуточные уровни без корня', () => {
    const { aId, pieId } = setup();
    useStore.getState().openDoc(aId);
    useStore.getState().select([pieId]);
    useStore.getState().addChild(); // дочерний к «Яблочный пирог»
    useStore.getState().setDraft('Тесто');
    useStore.getState().commitEdit();
    const hit = searchNodes(useStore.getState().docs, useStore.getState().order, aId, 'тесто')[0];
    expect(hit).toMatchObject({ label: 'Тесто', pathHint: 'Яблочный пирог' });
  });
});
