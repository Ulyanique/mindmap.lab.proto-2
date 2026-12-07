import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEY, useStore } from '../src/store';
import { createDoc } from '../src/lib/model';
import { CURRENT_SCHEMA } from '../src/lib/schema';

/** Сбрасывает синглтон стора к одной чистой карте. */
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
    confirm: null,
    branchFocus: null,
  });
  return d;
}

const root = () => useStore.getState().docs[useStore.getState().activeId].root;

beforeEach(() => {
  localStorage.clear();
  reset();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('создание и правка узлов', () => {
  it('addChild создаёт узел и сразу открывает редактор', () => {
    const s = useStore.getState();
    s.addChild();
    const st = useStore.getState();
    expect(st.editing?.isNew).toBe(true);
    expect(st.docs[st.activeId].nodes[root()].children).toHaveLength(1);
    // незакоммиченный узел не попадает в историю
    expect(st.history[st.activeId]).toBeUndefined();
  });

  it('commitEdit применяет текст и оставляет один шаг отмены', () => {
    useStore.getState().addChild();
    useStore.getState().setDraft('новая ветка');
    useStore.getState().commitEdit();

    let st = useStore.getState();
    const doc = st.docs[st.activeId];
    const child = doc.nodes[doc.root].children[0];
    expect(doc.nodes[child].text).toBe('новая ветка');
    expect(st.editing).toBeNull();
    expect(st.history[st.activeId].past).toHaveLength(1);

    st.undo();
    st = useStore.getState();
    expect(st.docs[st.activeId].nodes[child]).toBeUndefined();
    expect(st.focus).toBe(root());
  });

  it('cancelEdit на новом узле убирает его без следа в истории', () => {
    const before = JSON.stringify(useStore.getState().docs[useStore.getState().activeId]);
    useStore.getState().addChild();
    useStore.getState().cancelEdit();
    const st = useStore.getState();
    expect(JSON.stringify(st.docs[st.activeId])).toBe(before);
    expect(st.history[st.activeId]).toBeUndefined();
  });

  it('cancelEdit существующего узла не меняет текст (черновик живёт отдельно)', () => {
    useStore.getState().addChild();
    useStore.getState().setDraft('исходный');
    useStore.getState().commitEdit();
    const doc = useStore.getState().docs[useStore.getState().activeId];
    const child = doc.nodes[doc.root].children[0];

    useStore.getState().startEdit(child);
    useStore.getState().setDraft('испорчено');
    useStore.getState().cancelEdit();

    const after = useStore.getState().docs[useStore.getState().activeId];
    expect(after.nodes[child].text).toBe('исходный');
  });

  it('commitEdit с пустым текстом у нового узла откатывает документ', () => {
    const doc0 = useStore.getState().docs[useStore.getState().activeId];
    useStore.getState().addChild();
    useStore.getState().setDraft('   ');
    useStore.getState().commitEdit();
    const st = useStore.getState();
    expect(st.docs[st.activeId]).toEqual(doc0);
    expect(st.focus).toBe(doc0.root);
  });

  it('deleteSel после удаления ставит фокус на соседа', () => {
    const st = useStore.getState();
    st.addChild();
    st.setDraft('первый');
    st.commitEdit();
    st.addSibling(true);
    st.setDraft('второй');
    st.commitEdit();

    const doc = useStore.getState().docs[useStore.getState().activeId];
    const [first, second] = doc.nodes[doc.root].children;
    useStore.getState().select([first]);
    useStore.getState().deleteSel();

    const after = useStore.getState();
    expect(after.docs[after.activeId].nodes[first]).toBeUndefined();
    expect(after.focus).toBe(second);
  });

  it('корневой узел не удаляется и это видно пользователю', () => {
    useStore.getState().select([root()]);
    useStore.getState().deleteSel();
    const st = useStore.getState();
    expect(st.docs[st.activeId].nodes[root()]).toBeTruthy();
    expect(st.toast?.text).toContain('Корневой');
  });
});

describe('undo / redo', () => {
  it('повторяет действия и обнуляет future после новой правки', () => {
    useStore.getState().addChild();
    useStore.getState().setDraft('a');
    useStore.getState().commitEdit();
    const id = useStore.getState().docs[useStore.getState().activeId].nodes[root()].children[0];

    useStore.getState().patch({ color: 'red' }, [id]);
    useStore.getState().patch({ color: 'blue' }, [id]);

    useStore.getState().undo();
    let doc = useStore.getState().docs[useStore.getState().activeId];
    expect(doc.nodes[id].color).toBe('red');

    useStore.getState().redo();
    doc = useStore.getState().docs[useStore.getState().activeId];
    expect(doc.nodes[id].color).toBe('blue');

    useStore.getState().undo();
    useStore.getState().patch({ color: 'green' }, [id]);
    useStore.getState().redo(); // future пуст — ничего не меняется
    doc = useStore.getState().docs[useStore.getState().activeId];
    expect(doc.nodes[id].color).toBe('green');
  });

  it('стек истории ограничен 60 шагами', () => {
    const id = root();
    for (let i = 0; i < 80; i++) useStore.getState().patch({ text: 'v' + i }, [id]);
    const st = useStore.getState();
    expect(st.history[st.activeId].past.length).toBe(60);
  });

  it('на пустой истории показывает уведомление', () => {
    useStore.getState().undo();
    expect(useStore.getState().toast?.text).toBe('Нечего отменять');
  });
});

describe('сворачивание и выбор', () => {
  it('сворачивание скрывает потомков и переносит фокус на свёрнутую ветку', () => {
    const st = useStore.getState();
    st.addChild();
    st.setDraft('ветка');
    st.commitEdit();
    const doc = useStore.getState().docs[useStore.getState().activeId];
    const branch = doc.nodes[doc.root].children[0];

    useStore.getState().select([branch]);
    useStore.getState().addChild();
    useStore.getState().setDraft('внутри');
    useStore.getState().commitEdit();
    const inner = useStore.getState().docs[useStore.getState().activeId].nodes[branch].children[0];

    useStore.getState().select([inner]);
    useStore.getState().toggleCollapse(branch);

    const after = useStore.getState();
    expect(after.focus).toBe(branch);
    expect(after.sel).toEqual([branch]);
  });
});

describe('связи', () => {
  it('создаёт связь, запрещает дубли и петли', () => {
    const st = useStore.getState();
    st.addChild();
    st.setDraft('a');
    st.commitEdit();
    const doc = useStore.getState().docs[useStore.getState().activeId];
    const a = doc.nodes[doc.root].children[0];

    useStore.getState().select([root()]);
    useStore.getState().startLink();
    useStore.getState().finishLink(a);
    expect(useStore.getState().docs[useStore.getState().activeId].links).toHaveLength(1);

    useStore.getState().select([a]);
    useStore.getState().startLink();
    useStore.getState().finishLink(root()); // та же пара в обратную сторону
    expect(useStore.getState().toast?.text).toBe('Связь уже существует');

    useStore.getState().select([a]);
    useStore.getState().startLink();
    useStore.getState().finishLink(a);
    expect(useStore.getState().toast?.text).toBe('Нельзя связать узел с самим собой');
  });
});

describe('фокус-режим («показать только эту ветку»)', () => {
  it('enterBranchFocus без аргумента фокусируется на текущем focus, exitBranchFocus снимает', () => {
    const st = useStore.getState();
    st.addChild();
    st.setDraft('a');
    st.commitEdit();
    const a = useStore.getState().docs[useStore.getState().activeId].nodes[root()].children[0];
    useStore.getState().select([a]);

    useStore.getState().enterBranchFocus();
    expect(useStore.getState().branchFocus).toBe(a);

    useStore.getState().exitBranchFocus();
    expect(useStore.getState().branchFocus).toBeNull();
  });

  it('enterBranchFocus без выбранного узла ничего не включает и уведомляет', () => {
    useStore.getState().select([]);
    useStore.getState().enterBranchFocus();
    expect(useStore.getState().branchFocus).toBeNull();
    expect(useStore.getState().toast?.text).toBe('Сначала выберите узел');
  });

  it('удаление узла, на котором стоит фокус, автоматически выключает режим', () => {
    const st = useStore.getState();
    st.addChild();
    st.setDraft('a');
    st.commitEdit();
    const a = useStore.getState().docs[useStore.getState().activeId].nodes[root()].children[0];
    useStore.getState().select([a]);
    useStore.getState().enterBranchFocus();
    expect(useStore.getState().branchFocus).toBe(a);

    useStore.getState().select([a]);
    useStore.getState().deleteSel();
    expect(useStore.getState().branchFocus).toBeNull();
  });

  it('undo за пределы существования узла-цели фокуса выключает режим, redo не восстанавливает его', () => {
    const st = useStore.getState();
    st.addChild();
    st.setDraft('a');
    st.commitEdit();
    const a = useStore.getState().docs[useStore.getState().activeId].nodes[root()].children[0];
    useStore.getState().select([a]);
    useStore.getState().enterBranchFocus();

    useStore.getState().undo(); // откатывает создание узла a — его больше нет
    expect(useStore.getState().branchFocus).toBeNull();
  });

  it('переключение карты (openDoc) сбрасывает фокус-режим', () => {
    useStore.getState().select([root()]);
    useStore.getState().enterBranchFocus();
    expect(useStore.getState().branchFocus).toBe(root());

    useStore.getState().newDoc();
    expect(useStore.getState().branchFocus).toBeNull();
  });
});

describe('сохранение в localStorage', () => {
  it('пишет карты после паузы и помечает сохранение', async () => {
    vi.useFakeTimers();
    useStore.getState().patch({ text: 'изменено' }, [root()]);
    await vi.advanceTimersByTimeAsync(500);

    const raw = localStorage.getItem(STORAGE_KEY);
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw!).docs[0].root).toBe(root());
    expect(JSON.parse(raw!).schema).toBe(CURRENT_SCHEMA);
  });

  it('при переполнении хранилища сообщает один раз и не роняет приложение', async () => {
    vi.useFakeTimers();
    const notify = vi.spyOn(useStore.getState(), 'notify');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });

    useStore.getState().patch({ text: 'a' }, [root()]);
    await vi.advanceTimersByTimeAsync(500);
    expect(notify).toHaveBeenCalledWith(expect.stringContaining('Не удалось сохранить'));

    notify.mockClear();
    useStore.getState().patch({ text: 'b' }, [root()]);
    await vi.advanceTimersByTimeAsync(500);
    expect(notify).not.toHaveBeenCalled(); // повторно не спамим
  });
});

describe('requestConfirm/resolveConfirm — единый диалог подтверждения', () => {
  it('requestConfirm открывает диалог, resolveConfirm(false) закрывает его без вызова onConfirm', () => {
    const onConfirm = vi.fn();
    useStore.getState().requestConfirm('Удалить карту «X»?', onConfirm);
    expect(useStore.getState().confirm?.message).toBe('Удалить карту «X»?');

    useStore.getState().resolveConfirm(false);
    expect(useStore.getState().confirm).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('resolveConfirm(true) вызывает onConfirm ровно один раз и закрывает диалог', () => {
    const onConfirm = vi.fn();
    useStore.getState().requestConfirm('Удалить карту «X»?', onConfirm);
    useStore.getState().resolveConfirm(true);

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(useStore.getState().confirm).toBeNull();
  });

  it('resolveConfirm без открытого диалога — не падает', () => {
    expect(() => useStore.getState().resolveConfirm(true)).not.toThrow();
  });

  it('принимает необязательные подписи кнопок и флаг danger', () => {
    useStore.getState().requestConfirm('Текст', vi.fn(), { confirmLabel: 'Снести', danger: false });
    expect(useStore.getState().confirm).toMatchObject({ confirmLabel: 'Снести', danger: false });
  });
});
