import { create } from 'zustand';
import {
  type Doc,
  type LayoutMode,
  type MNode,
  type Shape,
  type Task,
  type Tree,
  addNode,
  createDoc,
  expandPath,
  extractTree,
  indentNode,
  insertTree,
  isInside,
  moveNode,
  outdentNode,
  patchNodes,
  removeNodes,
  sanitizeDoc,
  setDepth,
  shiftSibling,
  sortByDoc,
  topLevel,
  uid,
  visibleIds,
} from './lib/model';
import { parseOutline, toOutline } from './lib/formats';
import { sampleDoc } from './lib/sample';
import { type ThemeName } from './lib/theme';
import { type Drop, type EdgeStyle } from './lib/layout';
import { HOME, type View, zoomAt } from './lib/view';

const KEY = 'mindmap:v1';

/** Потолок стека истории: каждый шаг держит полную копию дерева. */
const MAX_UNDO = 60;

export interface Settings {
  theme: ThemeName;
  edge: EdgeStyle;
  grid: boolean;
  wheel: 'zoom' | 'pan';
  sidebar: boolean;
  inspector: boolean;
  minimap: boolean;
}

export interface Editing {
  id: string;
  draft: string;
  base: Doc;
  isNew: boolean;
  caret: 'all' | 'end';
}

export interface Clip {
  trees: Tree[];
  text: string;
}

export type PaletteMode = 'all' | 'nodes' | null;

interface Hist {
  past: Doc[];
  future: Doc[];
}

interface Persisted {
  docs: Doc[];
  activeId: string;
  views: Record<string, View>;
  settings: Partial<Settings>;
}

function load(): Persisted | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    const docs = (Array.isArray(p.docs) ? p.docs : []).map(sanitizeDoc).filter(Boolean) as Doc[];
    if (!docs.length) return null;
    return {
      docs,
      activeId: docs.some((d) => d.id === p.activeId) ? p.activeId : docs[0].id,
      views: p.views && typeof p.views === 'object' ? p.views : {},
      settings: p.settings && typeof p.settings === 'object' ? p.settings : {},
    };
  } catch {
    return null;
  }
}

const defaultSettings = (): Settings => ({
  theme: window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  edge: 'curve',
  grid: true,
  wheel: 'zoom',
  sidebar: window.innerWidth >= 1100,
  inspector: false,
  minimap: false,
});

interface State {
  docs: Record<string, Doc>;
  order: string[];
  activeId: string;
  views: Record<string, View>;
  settings: Settings;
  history: Record<string, Hist>;

  sel: string[];
  focus: string | null;
  selLink: string | null;
  editing: Editing | null;
  linkFrom: string | null;
  clip: Clip | null;
  palette: PaletteMode;
  help: boolean;
  toast: { id: number; text: string } | null;
  viewport: { w: number; h: number };

  // выбор
  select: (ids: string[], focus?: string) => void;
  toggleSelect: (id: string) => void;
  selectLink: (id: string) => void;
  selectAll: () => void;
  // правка
  startNew: (parentId: string, index?: number) => void;
  addChild: () => void;
  addSibling: (after?: boolean) => void;
  startEdit: (id?: string, initial?: string) => void;
  setDraft: (text: string) => void;
  commitEdit: (follow?: 'child' | 'sibling') => void;
  cancelEdit: () => void;
  deleteSel: () => void;
  duplicate: () => void;
  patch: (patch: Partial<MNode>, ids?: string[]) => void;
  setColor: (color: string | undefined) => void;
  setShape: (shape: Shape) => void;
  setTask: (task: Task | undefined) => void;
  cycleTask: () => void;
  toggleDone: (id: string) => void;
  toggleCollapse: (id?: string) => void;
  setExpandDepth: (n: number) => void;
  reveal: (id: string) => void;
  moveSel: (delta: -1 | 1) => void;
  indent: () => void;
  outdent: () => void;
  dropNodes: (ids: string[], drop: Drop) => void;
  setLayoutMode: (m: LayoutMode) => void;
  // связи
  startLink: () => void;
  cancelLink: () => void;
  finishLink: (target: string) => void;
  deleteLink: (id: string) => void;
  // буфер
  copySel: () => string;
  cutSel: () => string;
  paste: (text: string) => void;
  // история
  undo: () => void;
  redo: () => void;
  // документы
  newDoc: () => void;
  openDoc: (id: string) => void;
  deleteDoc: (id: string) => void;
  duplicateDoc: (id: string) => void;
  importDocs: (docs: Doc[]) => void;
  // вид и интерфейс
  setView: (v: View) => void;
  flyTo: (v: View) => void;
  zoomBy: (factor: number) => void;
  setViewport: (w: number, h: number) => void;
  setSetting: <K extends keyof Settings>(k: K, v: Settings[K]) => void;
  openPalette: (m: PaletteMode) => void;
  setHelp: (v: boolean) => void;
  notify: (text: string) => void;
}

let raf = 0;
export const cancelFly = () => cancelAnimationFrame(raf);
let toastTimer: number | undefined;

export const STORAGE_KEY = KEY;

export const useStore = create<State>((set, get) => {
  const persisted = load();
  const docsArr = persisted?.docs ?? [sampleDoc()];
  const activeId = persisted?.activeId ?? docsArr[0].id;
  const docs: Record<string, Doc> = {};
  docsArr.forEach((d) => (docs[d.id] = d));
  const settings = { ...defaultSettings(), ...(persisted?.settings ?? {}) };

  const cur = () => {
    const s = get();
    return s.docs[s.activeId];
  };

  const fixSel = (doc: Doc, sel: string[], focus: string | null) => {
    const ids = sel.filter((id) => doc.nodes[id]);
    const f = focus && doc.nodes[focus] ? focus : (ids[ids.length - 1] ?? doc.root);
    return { sel: ids.length ? ids : [f], focus: f };
  };

  const apply = (next: Doc, opts: { base?: Doc; extra?: Partial<State>; silent?: boolean } = {}) => {
    const s = get();
    const base = opts.base ?? s.docs[s.activeId];
    if (next === base && !opts.extra) return;
    const h = s.history[s.activeId] ?? { past: [], future: [] };
    const history =
      next === base || opts.silent
        ? s.history
        : { ...s.history, [s.activeId]: { past: [...h.past, base].slice(-MAX_UNDO), future: [] } };
    set({ docs: { ...s.docs, [s.activeId]: { ...next, updated: Date.now() } }, history, ...opts.extra });
  };

  const notify = (text: string) => {
    set({ toast: { id: Date.now(), text } });
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => set({ toast: null }), 2400);
  };

  return {
    docs,
    order: docsArr.map((d) => d.id),
    activeId,
    views: persisted?.views ?? {},
    settings,
    history: {},

    sel: [docs[activeId].root],
    focus: docs[activeId].root,
    selLink: null,
    editing: null,
    linkFrom: null,
    clip: null,
    palette: null,
    help: false,
    toast: null,
    viewport: { w: 0, h: 0 },

    /* ---------- выбор ---------- */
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

    /* ---------- создание и правка ---------- */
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
        if (s.sel.includes(doc.root)) notify('Корневой узел удалить нельзя');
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
        const hiddenBy = s.focus && !vis.has(s.focus) ? ids.find((i) => isInside(doc, i, s.focus!)) : undefined;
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
      apply(next, { extra: { sel: sel.length ? sel : [doc.root], focus: sel.length ? s.focus : doc.root } });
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

    /* ---------- связи ---------- */
    startLink: () => {
      const s = get();
      if (!s.focus) return notify('Сначала выберите узел');
      set({ linkFrom: s.focus });
      notify('Выберите целевой узел · Esc — отмена');
    },
    cancelLink: () => set({ linkFrom: null }),
    finishLink: (target) => {
      const s = get();
      const doc = cur();
      const from = s.linkFrom;
      set({ linkFrom: null });
      if (!from || !doc.nodes[from] || !doc.nodes[target]) return;
      if (from === target) return notify('Нельзя связать узел с самим собой');
      if (doc.links.some((l) => (l.from === from && l.to === target) || (l.from === target && l.to === from)))
        return notify('Связь уже существует');
      apply({ ...doc, links: [...doc.links, { id: uid(), from, to: target }] }, {
        extra: { sel: [target], focus: target },
      });
    },
    deleteLink: (id) => {
      const doc = cur();
      apply({ ...doc, links: doc.links.filter((l) => l.id !== id) }, { extra: { selLink: null } });
    },

    /* ---------- буфер обмена ---------- */
    copySel: () => {
      const s = get();
      const doc = cur();
      const ids = sortByDoc(doc, topLevel(doc, s.sel));
      if (!ids.length) return '';
      const text = toOutline(doc, ids);
      set({ clip: { trees: ids.map((i) => extractTree(doc, i)), text } });
      return text;
    },
    cutSel: () => {
      const text = get().copySel();
      get().deleteSel();
      return text;
    },
    paste: (text) => {
      const s = get();
      const trees = s.clip && s.clip.text === text ? s.clip.trees : parseOutline(text);
      if (!trees.length) return;
      let doc = cur();
      const parent = s.focus && doc.nodes[s.focus] ? s.focus : doc.root;
      const ids: string[] = [];
      for (const t of trees) {
        const r = insertTree(doc, parent, t);
        doc = r.doc;
        ids.push(r.id);
      }
      apply(doc, { extra: { sel: ids, focus: ids[0], selLink: null } });
      notify(`Вставлено узлов: ${trees.length}`);
    },

    /* ---------- история ---------- */
    undo: () => {
      const s = get();
      const h = s.history[s.activeId];
      if (!h?.past.length) return notify('Нечего отменять');
      const prev = h.past[h.past.length - 1];
      set({
        docs: { ...s.docs, [s.activeId]: prev },
        history: { ...s.history, [s.activeId]: { past: h.past.slice(0, -1), future: [cur(), ...h.future] } },
        editing: null,
        linkFrom: null,
        selLink: null,
        ...fixSel(prev, s.sel, s.focus),
      });
    },
    redo: () => {
      const s = get();
      const h = s.history[s.activeId];
      if (!h?.future.length) return notify('Нечего повторять');
      const next = h.future[0];
      set({
        docs: { ...s.docs, [s.activeId]: next },
        history: { ...s.history, [s.activeId]: { past: [...h.past, cur()], future: h.future.slice(1) } },
        editing: null,
        linkFrom: null,
        selLink: null,
        ...fixSel(next, s.sel, s.focus),
      });
    },

    /* ---------- документы ---------- */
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
      }));
      get().startEdit(d.root);
    },
    openDoc: (id) => {
      const s = get();
      if (!s.docs[id] || id === s.activeId) return;
      if (s.editing) s.commitEdit();
      set({ activeId: id, sel: [s.docs[id].root], focus: s.docs[id].root, selLink: null, linkFrom: null, editing: null });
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
          ? { sel: [docs[active].root], focus: docs[active].root, selLink: null, linkFrom: null, editing: null }
          : {}),
      });
      notify('Карта удалена');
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
      });
      notify(list.length === 1 ? 'Карта импортирована' : `Импортировано карт: ${list.length}`);
    },

    /* ---------- вид и интерфейс ---------- */
    setView: (v) => set((s) => ({ views: { ...s.views, [s.activeId]: v } })),
    flyTo: (to) => {
      cancelAnimationFrame(raf);
      const s = get();
      const from = s.views[s.activeId];
      if (!from) return get().setView(to);
      const t0 = performance.now();
      const D = 220;
      const step = (t: number) => {
        const p = Math.min(1, (t - t0) / D);
        const e = 1 - Math.pow(1 - p, 3);
        get().setView({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, k: from.k + (to.k - from.k) * e });
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    },
    zoomBy: (factor) => {
      const s = get();
      const v = s.views[s.activeId] ?? HOME;
      get().flyTo(zoomAt(v, s.viewport.w / 2, s.viewport.h / 2, factor));
    },
    setViewport: (w, h) => {
      const v = get().viewport;
      if (v.w !== w || v.h !== h) set({ viewport: { w, h } });
    },
    setSetting: (k, v) => set((s) => ({ settings: { ...s.settings, [k]: v } })),
    openPalette: (m) => set({ palette: m }),
    setHelp: (v) => set({ help: v }),
    notify,
  };
});

/* ---------- автосохранение ---------- */

function save() {
  const s = useStore.getState();
  try {
    const data: Persisted = {
      docs: s.order.map((id) => s.docs[id]),
      activeId: s.activeId,
      views: s.views,
      settings: s.settings,
    };
    localStorage.setItem(KEY, JSON.stringify(data));
    localStorage.removeItem('mindmap:save-error');
  } catch (e) {
    // хранилище переполнено (лимит ~5 МБ) или недоступно (приватный режим)
    const first = !localStorage.getItem('mindmap:save-error');
    try {
      localStorage.setItem('mindmap:save-error', '1');
    } catch {
      /* хранилище недоступно целиком */
    }
    if (first) useStore.getState().notify('Не удалось сохранить: хранилище переполнено');
    console.warn('mindmap: save failed', e);
  }
}

let saveTimer: number | undefined;
useStore.subscribe((s, p) => {
  if (
    s.docs === p.docs &&
    s.order === p.order &&
    s.activeId === p.activeId &&
    s.views === p.views &&
    s.settings === p.settings
  )
    return;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(save, 400);
});
window.addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') save();
});
