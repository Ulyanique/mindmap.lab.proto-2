import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../src/store';
import { createDoc } from '../src/lib/model';
import { buildContextMenu, type MenuNode } from '../src/lib/contextMenu';

/** Сбрасывает синглтон стора к одной карте: корень + два дочерних узла. */
function reset() {
  const d = createDoc('root');
  useStore.setState({
    docs: { [d.id]: d },
    order: [d.id],
    activeId: d.id,
    history: {},
    views: {},
    sel: [d.root],
    focus: d.root,
    selLink: null,
    editing: null,
    linkFrom: null,
    clip: null,
    toast: null,
    contextMenu: null,
    branchFocus: null,
  });
  useStore.getState().addChild();
  useStore.getState().setDraft('первый');
  useStore.getState().commitEdit();
  useStore.getState().select([d.root], d.root);
  useStore.getState().addChild();
  useStore.getState().setDraft('второй');
  useStore.getState().commitEdit();
  return d;
}

const root = () => useStore.getState().docs[useStore.getState().activeId].root;
const children = () => useStore.getState().docs[useStore.getState().activeId].nodes[root()].children;

/** Собирает id всех пунктов (включая вложенные в подменю) в плоский список. */
function flatIds(items: MenuNode[]): string[] {
  const out: string[] = [];
  for (const it of items) {
    if (it.type === 'separator') continue;
    out.push(it.id);
    if (it.type === 'submenu') out.push(...flatIds(it.items).map((x) => `${it.id}/${x}`));
  }
  return out;
}

function findAction(items: MenuNode[], id: string): Extract<MenuNode, { type: 'action' }> | undefined {
  for (const it of items) {
    if (it.type === 'action' && it.id === id) return it;
    if (it.type === 'submenu') {
      const found = findAction(it.items, id);
      if (found) return found;
    }
  }
  return undefined;
}

beforeEach(() => {
  reset();
});

describe('buildContextMenu — контекст холста', () => {
  it('не содержит пунктов, применимых только к узлу', () => {
    const ids = flatIds(buildContextMenu({ kind: 'canvas' }));
    expect(ids).not.toContain('edit');
    expect(ids).not.toContain('delete');
    expect(ids).not.toContain('duplicate');
    expect(ids).toContain('fit');
    expect(ids).toContain('select-all');
  });

  it('не предлагает «Вставить», если буфер обмена пуст', () => {
    const ids = flatIds(buildContextMenu({ kind: 'canvas' }));
    expect(ids).not.toContain('paste');
  });

  it('предлагает «Вставить», когда в буфере что-то есть', () => {
    useStore.setState({ clip: { trees: [], text: 'x' } });
    const ids = flatIds(buildContextMenu({ kind: 'canvas' }));
    expect(ids).toContain('paste');
  });

  it('отменить/повторить недоступны (disabled), когда нечего отменять', () => {
    useStore.setState({ history: {} });
    const items = buildContextMenu({ kind: 'canvas' });
    const undo = findAction(items, 'undo');
    const redo = findAction(items, 'redo');
    expect(undo?.disabled).toBe(true);
    expect(redo?.disabled).toBe(true);
  });
});

describe('buildContextMenu — контекст узла', () => {
  it('корневой узел нельзя удалить или вырезать — пункты скрыты', () => {
    const ids = flatIds(buildContextMenu({ kind: 'node', id: root() }));
    expect(ids).not.toContain('delete');
    expect(ids).not.toContain('cut');
    expect(ids).toContain('edit');
    expect(ids).toContain('add-child');
  });

  it('у дочернего узла без детей скрыт пункт «свернуть/развернуть», но есть удаление', () => {
    const child = children()[0];
    const ids = flatIds(buildContextMenu({ kind: 'node', id: child }));
    expect(ids).not.toContain('collapse');
    expect(ids).toContain('delete');
    expect(ids).toContain('cut');
  });

  it('у узла с детьми показан пункт «свернуть/развернуть»', () => {
    useStore.getState().select([root()], root());
    useStore.getState().addChild();
    const grandchild = useStore.getState().editing!.id;
    useStore.getState().setDraft('внук');
    useStore.getState().commitEdit();
    const parentWithChild = useStore.getState().docs[useStore.getState().activeId].nodes[grandchild].parent!;
    const ids = flatIds(buildContextMenu({ kind: 'node', id: parentWithChild }));
    expect(ids).toContain('collapse');
  });

  it('первый узел без соседа сверху не показывает «выше среди соседних»', () => {
    const [first] = children();
    const items = buildContextMenu({ kind: 'node', id: first });
    const move = items.find((it) => it.type === 'submenu' && it.id === 'move');
    expect(move && move.type === 'submenu' ? flatIds(move.items) : []).not.toContain('up');
  });

  it('содержит подменю «Цвет» и «Форма» для одиночного узла', () => {
    const items = buildContextMenu({ kind: 'node', id: root() });
    expect(items.some((it) => it.type === 'submenu' && it.id === 'color')).toBe(true);
    expect(items.some((it) => it.type === 'submenu' && it.id === 'shape')).toBe(true);
  });

  it('фокус-режим: пункт включает его, повторный клик — выключает', () => {
    let items = buildContextMenu({ kind: 'node', id: root() });
    let focus = findAction(items, 'focus');
    expect(focus?.checked).toBeFalsy();
    focus!.onRun();
    expect(useStore.getState().branchFocus).toBe(root());

    items = buildContextMenu({ kind: 'node', id: root() });
    focus = findAction(items, 'focus');
    expect(focus?.checked).toBe(true);
    focus!.onRun();
    expect(useStore.getState().branchFocus).toBeNull();
  });

  it('холст предлагает «Показать всю карту», только когда фокус-режим включён', () => {
    expect(flatIds(buildContextMenu({ kind: 'canvas' }))).not.toContain('unfocus');
    useStore.setState({ branchFocus: root() });
    expect(flatIds(buildContextMenu({ kind: 'canvas' }))).toContain('unfocus');
  });

  it('выбор цвета в подменю применяет его к узлу', () => {
    const items = buildContextMenu({ kind: 'node', id: root() });
    const colorMenu = items.find((it) => it.type === 'submenu' && it.id === 'color');
    expect(colorMenu?.type).toBe('submenu');
    const action = findAction(items, 'color:red');
    expect(action).toBeDefined();
    action!.onRun();
    expect(useStore.getState().docs[useStore.getState().activeId].nodes[root()].color).toBe('red');
  });
});

describe('buildContextMenu — множественное выделение', () => {
  it('скрывает «редактировать» и «форму», но оставляет «цвет» и «удалить»', () => {
    const [a, b] = children();
    useStore.getState().select([a, b], a);
    const ids = flatIds(buildContextMenu({ kind: 'node', id: a }));
    expect(ids).not.toContain('edit');
    expect(ids).not.toContain('shape');
    expect(ids).not.toContain('link');
    expect(ids).toContain('color');
    expect(ids).toContain('delete');
    expect(ids).toContain('copy');
  });
});

describe('buildContextMenu — контекст связи', () => {
  it('даёт только удаление связи', () => {
    const [a, b] = children();
    useStore.getState().select([a], a);
    useStore.getState().startLink();
    useStore.getState().finishLink(b);
    const link = useStore.getState().docs[useStore.getState().activeId].links[0];
    expect(link).toBeDefined();
    const items = buildContextMenu({ kind: 'link', id: link.id });
    expect(flatIds(items)).toEqual(['delete-link']);
  });

  it('возвращает пустой список для несуществующей связи', () => {
    expect(buildContextMenu({ kind: 'link', id: 'nope' })).toEqual([]);
  });
});
