import { type Doc } from '../lib/model';
import type { State } from './types';

/** Потолок стека истории: каждый шаг держит полную копию дерева. */
export const MAX_UNDO = 60;

type Get = () => State;
type Set = (partial: Partial<State> | ((s: State) => Partial<State>)) => void;

/** Текущий открытый документ. */
export function makeCur(get: Get) {
  return () => {
    const s = get();
    return s.docs[s.activeId];
  };
}

/** Чинит выбор/фокус после операции, которая могла удалить узлы из документа. */
export function fixSel(doc: Doc, sel: string[], focus: string | null) {
  const ids = sel.filter((id) => doc.nodes[id]);
  const f = focus && doc.nodes[focus] ? focus : (ids[ids.length - 1] ?? doc.root);
  return { sel: ids.length ? ids : [f], focus: f };
}

/** Выключает фокус-режим («показать только эту ветку»), если его узел исчез из документа. */
export function fixBranchFocus(doc: Doc, branchFocus: string | null) {
  return branchFocus && doc.nodes[branchFocus] ? branchFocus : null;
}

/**
 * Единая точка применения изменений документа: кладёт предыдущую версию в
 * историю (если это не «тихая» или пустая правка) и обновляет `updated`.
 * Используется всеми слайсами, которые меняют дерево документа.
 */
export function makeApply(set: Set, get: Get) {
  return (next: Doc, opts: { base?: Doc; extra?: Partial<State>; silent?: boolean } = {}) => {
    const s = get();
    const base = opts.base ?? s.docs[s.activeId];
    if (next === base && !opts.extra) return;
    const h = s.history[s.activeId] ?? { past: [], future: [] };
    const history =
      next === base || opts.silent
        ? s.history
        : { ...s.history, [s.activeId]: { past: [...h.past, base].slice(-MAX_UNDO), future: [] } };
    set({
      docs: { ...s.docs, [s.activeId]: { ...next, updated: Date.now() } },
      history,
      branchFocus: fixBranchFocus(next, s.branchFocus),
      ...opts.extra,
    });
  };
}

let toastTimer: number | undefined;

/**
 * Разовое уведомление снизу экрана. `toastTimer` — модульная переменная,
 * общая для всех слайсов (как и раньше, когда стор был одним файлом):
 * неважно, из какого слайса вызван `notify`, таймер один и тот же.
 */
export function makeNotify(set: Set) {
  return (text: string) => {
    set({ toast: { id: Date.now(), text } });
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => set({ toast: null }), 2400);
  };
}
