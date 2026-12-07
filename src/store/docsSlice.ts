import { createDoc, sanitizeDoc, uid, type Doc } from '../lib/model';
import type { DocsSlice, Slice } from './types';

export interface DocsInit {
  docs: Record<string, Doc>;
  order: string[];
  activeId: string;
}

/** Список открытых карт: создание, переключение, удаление, дублирование, импорт. */
export function createDocsSlice(init: DocsInit): Slice<DocsSlice> {
  return (set, get) => ({
    docs: init.docs,
    order: init.order,
    activeId: init.activeId,

    newDoc: () => {
      const s = get();
      if (s.editing) s.commitEdit();
      const d = createDoc();
      set((st) => ({
        docs: { ...st.docs, [d.id]: d },
        order: [...st.order, d.id],
        activeId: d.id,
        sel: [d.root],
        focus: d.root,
        selLink: null,
        linkFrom: null,
        editing: null,
        branchFocus: null,
      }));
      get().startEdit(d.root);
    },
    openDoc: (id) => {
      const s = get();
      if (!s.docs[id] || id === s.activeId) return;
      if (s.editing) s.commitEdit();
      set({
        activeId: id,
        sel: [s.docs[id].root],
        focus: s.docs[id].root,
        selLink: null,
        linkFrom: null,
        editing: null,
        branchFocus: null,
      });
    },
    deleteDoc: (id) => {
      const s = get();
      if (!s.docs[id]) return;
      const docs = { ...s.docs };
      const history = { ...s.history };
      const views = { ...s.views };
      delete docs[id];
      delete history[id];
      delete views[id];
      let order = s.order.filter((i) => i !== id);
      if (!order.length) {
        const d = createDoc();
        docs[d.id] = d;
        order = [d.id];
      }
      let active = s.activeId;
      if (id === s.activeId) active = order[Math.min(s.order.indexOf(id), order.length - 1)];
      set({
        docs,
        history,
        views,
        order,
        activeId: active,
        ...(id === s.activeId
          ? {
              sel: [docs[active].root],
              focus: docs[active].root,
              selLink: null,
              linkFrom: null,
              editing: null,
              branchFocus: null,
            }
          : {}),
      });
      get().notify('Карта удалена');
    },
    duplicateDoc: (id) => {
      const s = get();
      const src = s.docs[id];
      if (!src) return;
      const copy = sanitizeDoc(JSON.parse(JSON.stringify(src)));
      if (!copy) return;
      copy.id = uid();
      copy.nodes[copy.root] = { ...copy.nodes[copy.root], text: copy.nodes[copy.root].text + ' (копия)' };
      copy.created = copy.updated = Date.now();
      const order = [...s.order];
      order.splice(order.indexOf(id) + 1, 0, copy.id);
      set({
        docs: { ...s.docs, [copy.id]: copy },
        order,
        activeId: copy.id,
        sel: [copy.root],
        focus: copy.root,
        selLink: null,
        editing: null,
        branchFocus: null,
      });
    },
    importDocs: (list) => {
      if (!list.length) return;
      const s = get();
      const docs = { ...s.docs };
      const order = [...s.order];
      let first = '';
      for (const d of list) {
        const nd = docs[d.id] ? { ...d, id: uid() } : d;
        docs[nd.id] = nd;
        order.push(nd.id);
        if (!first) first = nd.id;
      }
      set({
        docs,
        order,
        activeId: first,
        sel: [docs[first].root],
        focus: docs[first].root,
        selLink: null,
        editing: null,
        linkFrom: null,
        branchFocus: null,
      });
      get().notify(list.length === 1 ? 'Карта импортирована' : `Импортировано карт: ${list.length}`);
    },
  });
}
