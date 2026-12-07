import {
  addNode,
  expandPath,
  extractTree,
  indentNode,
  insertTree,
  isInside,
  moveNode,
  outdentNode,
  patchNodes,
  removeNodes,
  setDepth,
  shiftSibling,
  sortByDoc,
  type Task,
  topLevel,
  visibleIds,
} from '../lib/model';
import { makeApply, makeCur } from './helpers';
import type { EditingSlice, Slice, State } from './types';

/**
 * Создание и правка узлов «на холсте» (F2/Enter/Tab, инспектор, drag&drop),
 * плюс режим раскладки дерева (`doc.layout`) — он меняет сам документ через
 * тот же `apply()`, поэтому логически ближе к этому слайсу, чем к `ViewSlice`
 * (камера) или `UiSlice` (настройки интерфейса).
 */
export function createEditingSlice(): Slice<EditingSlice> {
  return (set, get) => {
    const cur = makeCur(get);
    const apply = makeApply(set, get);
    return {
      editing: null,

      startNew: (parentId, index) => {
        const s = get();
        const base = cur();
        if (!base.nodes[parentId]) return;
        const r = addNode(base, parentId, index, '');
        set({
          docs: { ...s.docs, [s.activeId]: r.doc },
          sel: [r.id],
          focus: r.id,
          selLink: null,
          linkFrom: null,
          editing: { id: r.id, draft: '', base, isNew: true, caret: 'end' },
        });
      },
      addChild: () => {
        const s = get();
        if (s.editing) s.commitEdit();
        const doc = cur();
        get().startNew(get().focus && doc.nodes[get().focus!] ? get().focus! : doc.root);
      },
      addSibling: (after = true) => {
        const s = get();
        if (s.editing) s.commitEdit();
        const doc = cur();
        const id = get().focus;
        if (!id || !doc.nodes[id]) return get().addChild();
        const node = doc.nodes[id];
        if (!node.parent) return get().startNew(id);
        const i = doc.nodes[node.parent].children.indexOf(id);
        get().startNew(node.parent, i + (after ? 1 : 0));
      },
      startEdit: (id, initial) => {
        if (get().editing) get().commitEdit();
        const s = get();
        const doc = cur();
        const target = id ?? s.focus;
        if (!target || !doc.nodes[target]) return;
        set({
          sel: [target],
          focus: target,
          selLink: null,
          linkFrom: null,
          editing: {
            id: target,
            draft: initial ?? doc.nodes[target].text,
            base: doc,
            isNew: false,
            caret: initial !== undefined ? 'end' : 'all',
          },
        });
      },
      setDraft: (text) => {
        const e = get().editing;
        if (e) set({ editing: { ...e, draft: text } });
      },
      commitEdit: (follow) => {
        const s = get();
        const e = s.editing;
        if (!e) return;
        const doc = cur();
        const text = e.draft.replace(/\s+$/, '');
        if (!text.trim()) {
          if (e.isNew) {
            const node = doc.nodes[e.id];
            const parent = node?.parent ?? doc.root;
            const sibs = doc.nodes[parent].children;
            const i = sibs.indexOf(e.id);
            const target = i > 0 ? sibs[i - 1] : parent;
            set({ docs: { ...s.docs, [s.activeId]: e.base }, editing: null, sel: [target], focus: target });
          } else set({ editing: null });
          return;
        }
        if (e.isNew || text !== doc.nodes[e.id]?.text) {
          apply(patchNodes(doc, [e.id], { text }), { base: e.base, extra: { editing: null } });
        } else set({ editing: null });
        if (follow === 'child') get().addChild();
        else if (follow === 'sibling') get().addSibling(true);
      },
      cancelEdit: () => {
        const s = get();
        const e = s.editing;
        if (!e) return;
        if (e.isNew) {
          const doc = cur();
          const parent = doc.nodes[e.id]?.parent ?? doc.root;
          set({ docs: { ...s.docs, [s.activeId]: e.base }, editing: null, sel: [parent], focus: parent });
        } else {
          // черновик живёт только в editing.draft, документ не менялся — достаточно закрыть
          set({ editing: null });
        }
      },
      deleteSel: () => {
        const s = get();
        const doc = cur();
        if (s.selLink && !s.sel.length) {
          get().deleteLink(s.selLink);
          return;
        }
        const ids = topLevel(doc, s.sel).filter((i) => i !== doc.root);
        if (!ids.length) {
          if (s.sel.includes(doc.root)) get().notify('Корневой узел удалить нельзя');
          return;
        }
        const removed = new Set(ids);
        const last = sortByDoc(doc, ids).pop()!;
        const parent = doc.nodes[last].parent!;
        const sibs = doc.nodes[parent].children;
        const i = sibs.indexOf(last);
        const pick =
          sibs.slice(i + 1).find((x) => !removed.has(x)) ??
          sibs
            .slice(0, i)
            .reverse()
            .find((x) => !removed.has(x)) ??
          parent;
        apply(removeNodes(doc, ids), { extra: { sel: [pick], focus: pick, selLink: null } });
      },
      duplicate: () => {
        const s = get();
        let doc = cur();
        const ids = sortByDoc(doc, topLevel(doc, s.sel)).filter((i) => i !== doc.root);
        if (!ids.length) return;
        const created: string[] = [];
        for (const id of ids.reverse()) {
          const parent = doc.nodes[id].parent!;
          const idx = doc.nodes[parent].children.indexOf(id) + 1;
          const r = insertTree(doc, parent, extractTree(doc, id), idx);
          doc = r.doc;
          created.unshift(r.id);
        }
        apply(doc, { extra: { sel: created, focus: created[created.length - 1] } });
      },
      patch: (patch, ids) => {
        const s = get();
        const targets = ids ?? s.sel;
        if (!targets.length) return;
        apply(patchNodes(cur(), targets, patch));
      },
      setColor: (color) => get().patch({ color }),
      setShape: (shape) => get().patch({ shape: shape === 'auto' ? undefined : shape }),
      setTask: (task) => get().patch({ task }),
      cycleTask: () => {
        const s = get();
        const doc = cur();
        const f = s.focus && doc.nodes[s.focus];
        if (!f) return;
        const next: Task | undefined = !f.task ? 'todo' : f.task === 'todo' ? 'done' : undefined;
        get().patch({ task: next });
      },
      toggleDone: (id) => {
        const doc = cur();
        const n = doc.nodes[id];
        if (!n) return;
        apply(patchNodes(doc, [id], { task: n.task === 'done' ? 'todo' : 'done' }), {
          extra: { sel: [id], focus: id, selLink: null },
        });
      },
      toggleCollapse: (id) => {
        const s = get();
        const doc = cur();
        const ids = (id ? [id] : s.sel).filter((i) => doc.nodes[i]?.children.length);
        if (!ids.length) return;
        const collapse = ids.some((i) => !doc.nodes[i].collapsed);
        const next = patchNodes(doc, ids, { collapsed: collapse });
        let extra: Partial<State> = {};
        if (collapse) {
          const vis = new Set(visibleIds(next));
          const hiddenBy =
            s.focus && !vis.has(s.focus) ? ids.find((i) => isInside(doc, i, s.focus!)) : undefined;
          const sel = s.sel.filter((i) => vis.has(i));
          if (hiddenBy) extra = { sel: [hiddenBy], focus: hiddenBy };
          else if (sel.length !== s.sel.length) extra = { sel: sel.length ? sel : [ids[0]] };
        }
        apply(next, { extra });
      },
      setExpandDepth: (n) => {
        const doc = cur();
        const next = setDepth(doc, n);
        const vis = new Set(visibleIds(next));
        const s = get();
        const sel = s.sel.filter((i) => vis.has(i));
        apply(next, {
          extra: { sel: sel.length ? sel : [doc.root], focus: sel.length ? s.focus : doc.root },
        });
      },
      reveal: (id) => {
        const doc = cur();
        if (!doc.nodes[id]) return;
        const next = expandPath(doc, id);
        apply(next, { silent: true, extra: { sel: [id], focus: id, selLink: null } });
      },
      moveSel: (delta) => {
        const s = get();
        if (!s.focus) return;
        const next = shiftSibling(cur(), s.focus, delta);
        if (next) apply(next);
      },
      indent: () => {
        const s = get();
        if (!s.focus) return;
        const next = indentNode(cur(), s.focus);
        if (next) apply(next);
      },
      outdent: () => {
        const s = get();
        if (!s.focus) return;
        const next = outdentNode(cur(), s.focus);
        if (next) apply(next);
      },
      dropNodes: (ids, drop) => {
        let doc = cur();
        const target = doc.nodes[drop.id];
        if (!target) return;
        const parent = drop.zone === 'child' ? drop.id : target.parent;
        if (!parent) return;
        let ref: { id: string; pos: 'before' | 'after' } | undefined =
          drop.zone === 'child' ? undefined : { id: drop.id, pos: drop.zone };
        let changed = false;
        for (const id of sortByDoc(doc, ids)) {
          const r = moveNode(doc, id, parent, ref);
          if (!r) continue;
          doc = r;
          changed = true;
          if (ref) ref = { id, pos: 'after' };
        }
        if (changed) apply(doc);
      },
      setLayoutMode: (m) => {
        const doc = cur();
        if (doc.layout === m) return;
        apply({ ...doc, layout: m }, { extra: {} });
        set({ views: Object.fromEntries(Object.entries(get().views).filter(([k]) => k !== get().activeId)) });
      },
    };
  };
}
