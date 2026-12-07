import { visibleIds } from '../lib/model';
import { makeCur } from './helpers';
import type { Doc } from '../lib/model';
import type { Slice, SelectionSlice } from './types';

export interface SelectionInit {
  root: string;
}

/** Выбор узлов/связей на холсте. */
export function createSelectionSlice(init: SelectionInit): Slice<SelectionSlice> {
  return (set, get) => {
    const cur = makeCur(get) as () => Doc;
    return {
      sel: [init.root],
      focus: init.root,
      selLink: null,

      select: (ids, focus) => set({ sel: ids, focus: focus ?? ids[ids.length - 1] ?? null, selLink: null }),
      toggleSelect: (id) => {
        const s = get();
        if (s.sel.includes(id)) {
          const sel = s.sel.filter((i) => i !== id);
          set({ sel, focus: sel[sel.length - 1] ?? null, selLink: null });
        } else set({ sel: [...s.sel, id], focus: id, selLink: null });
      },
      selectLink: (id) => set({ sel: [], focus: null, selLink: id }),
      selectAll: () => {
        const ids = visibleIds(cur());
        set({ sel: ids, focus: ids[0], selLink: null });
      },
    };
  };
}
