import { uid } from '../lib/model';
import { makeApply, makeCur } from './helpers';
import type { LinksSlice, Slice } from './types';

/** Произвольные связи между узлами (не только дерево родитель/ребёнок). */
export function createLinksSlice(): Slice<LinksSlice> {
  return (set, get) => {
    const cur = makeCur(get);
    const apply = makeApply(set, get);
    return {
      linkFrom: null,

      startLink: () => {
        const s = get();
        if (!s.focus) return get().notify('Сначала выберите узел');
        set({ linkFrom: s.focus });
        get().notify('Выберите целевой узел · Esc — отмена');
      },
      cancelLink: () => set({ linkFrom: null }),
      finishLink: (target) => {
        const s = get();
        const doc = cur();
        const from = s.linkFrom;
        set({ linkFrom: null });
        if (!from || !doc.nodes[from] || !doc.nodes[target]) return;
        if (from === target) return get().notify('Нельзя связать узел с самим собой');
        if (
          doc.links.some((l) => (l.from === from && l.to === target) || (l.from === target && l.to === from))
        )
          return get().notify('Связь уже существует');
        apply(
          { ...doc, links: [...doc.links, { id: uid(), from, to: target }] },
          { extra: { sel: [target], focus: target } },
        );
      },
      deleteLink: (id) => {
        const doc = cur();
        apply({ ...doc, links: doc.links.filter((l) => l.id !== id) }, { extra: { selLink: null } });
      },
    };
  };
}
