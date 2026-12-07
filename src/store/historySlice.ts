import { fixBranchFocus, fixSel, makeCur } from './helpers';
import type { HistorySlice, Slice } from './types';

/** Undo/redo по документам: у каждой карты свой стек (см. helpers.makeApply). */
export function createHistorySlice(): Slice<HistorySlice> {
  return (set, get) => {
    const cur = makeCur(get);
    return {
      history: {},

      undo: () => {
        const s = get();
        const h = s.history[s.activeId];
        if (!h?.past.length) return get().notify('Нечего отменять');
        const prev = h.past[h.past.length - 1];
        set({
          docs: { ...s.docs, [s.activeId]: prev },
          history: {
            ...s.history,
            [s.activeId]: { past: h.past.slice(0, -1), future: [cur(), ...h.future] },
          },
          editing: null,
          linkFrom: null,
          selLink: null,
          branchFocus: fixBranchFocus(prev, s.branchFocus),
          ...fixSel(prev, s.sel, s.focus),
        });
      },
      redo: () => {
        const s = get();
        const h = s.history[s.activeId];
        if (!h?.future.length) return get().notify('Нечего повторять');
        const next = h.future[0];
        set({
          docs: { ...s.docs, [s.activeId]: next },
          history: { ...s.history, [s.activeId]: { past: [...h.past, cur()], future: h.future.slice(1) } },
          editing: null,
          linkFrom: null,
          selLink: null,
          branchFocus: fixBranchFocus(next, s.branchFocus),
          ...fixSel(next, s.sel, s.focus),
        });
      },
    };
  };
}
