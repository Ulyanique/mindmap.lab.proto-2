export type Shape = 'auto' | 'none' | 'line' | 'box' | 'fill';
export type Task = 'todo' | 'done';
export type LayoutMode = 'right' | 'both' | 'down';

export interface MNode {
  id: string;
  parent: string | null;
  children: string[];
  text: string;
  note?: string;
  color?: string;
  shape?: Shape;
  collapsed?: boolean;
  task?: Task;
}

export interface Link {
  id: string;
  from: string;
  to: string;
}

export interface Doc {
  id: string;
  root: string;
  nodes: Record<string, MNode>;
  links: Link[];
  layout: LayoutMode;
  created: number;
  updated: number;
}

/** Сериализуемое поддерево (для буфера обмена и импорта). */
export interface Tree {
  text: string;
  note?: string;
  color?: string;
  shape?: Shape;
  collapsed?: boolean;
  task?: Task;
  children: Tree[];
}

let counter = 0;
export const uid = () =>
  Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3) + (counter++).toString(36);

export function createDoc(text = 'Центральная идея'): Doc {
  const id = uid();
  const root = uid();
  const now = Date.now();
  return {
    id,
    root,
    nodes: { [root]: { id: root, parent: null, children: [], text } },
    links: [],
    layout: 'both',
    created: now,
    updated: now,
  };
}

export const titleOf = (doc: Doc) => doc.nodes[doc.root]?.text.replace(/\s+/g, ' ').trim() || 'Без названия';

/* ---------- обход ---------- */

export function descendants(doc: Doc, id: string): string[] {
  const out: string[] = [];
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    const n = doc.nodes[cur];
    if (!n) continue;
    out.push(cur);
    for (let i = n.children.length - 1; i >= 0; i--) stack.push(n.children[i]);
  }
  return out;
}

export function pathTo(doc: Doc, id: string): string[] {
  const out: string[] = [];
  let cur: string | null | undefined = id;
  while (cur && doc.nodes[cur]) {
    out.unshift(cur);
    cur = doc.nodes[cur].parent;
  }
  return out;
}

export function depthOf(doc: Doc, id: string): number {
  return pathTo(doc, id).length - 1;
}

export function isInside(doc: Doc, ancestor: string, id: string): boolean {
  let cur: string | null | undefined = id;
  while (cur) {
    if (cur === ancestor) return true;
    cur = doc.nodes[cur]?.parent;
  }
  return false;
}

/**
 * Узлы, которые остаются «в фокусе» для режима «показать только эту ветку»:
 * сам узел, все его предки (чтобы путь от корня был виден) и все потомки.
 * Всё остальное вызывающий код должен затемнить, не меняя структуру дерева
 * и не трогая раскладку — набор used только для визуальной непрозрачности.
 */
export function focusBranch(doc: Doc, id: string): Set<string> {
  const out = new Set(pathTo(doc, id));
  for (const d of descendants(doc, id)) out.add(d);
  return out;
}

export function topLevel(doc: Doc, ids: string[]): string[] {
  const set = new Set(ids);
  return ids.filter((id) => {
    if (!doc.nodes[id]) return false;
    let p = doc.nodes[id].parent;
    while (p) {
      if (set.has(p)) return false;
      p = doc.nodes[p]?.parent ?? null;
    }
    return true;
  });
}

export function sortByDoc(doc: Doc, ids: string[]): string[] {
  const order = new Map(descendants(doc, doc.root).map((id, i) => [id, i] as const));
  return [...ids].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
}

export function visibleIds(doc: Doc): string[] {
  const out: string[] = [];
  const walk = (id: string) => {
    out.push(id);
    const n = doc.nodes[id];
    if (!n.collapsed) n.children.forEach(walk);
  };
  walk(doc.root);
  return out;
}

export function maxDepth(doc: Doc): number {
  let m = 0;
  const walk = (id: string, d: number) => {
    m = Math.max(m, d);
    doc.nodes[id].children.forEach((c) => walk(c, d + 1));
  };
  walk(doc.root, 0);
  return m;
}

/* ---------- правки (чистые функции) ---------- */

export function addNode(doc: Doc, parentId: string, index?: number, text = ''): { doc: Doc; id: string } {
  const parent = doc.nodes[parentId];
  const id = uid();
  const kids = parent.children.slice();
  const at = index === undefined ? kids.length : Math.max(0, Math.min(index, kids.length));
  kids.splice(at, 0, id);
  return {
    id,
    doc: {
      ...doc,
      nodes: {
        ...doc.nodes,
        [id]: { id, parent: parentId, children: [], text },
        [parentId]: { ...parent, children: kids, collapsed: false },
      },
    },
  };
}

export function patchNodes(doc: Doc, ids: string[], patch: Partial<MNode>): Doc {
  const nodes = { ...doc.nodes };
  for (const id of ids) if (nodes[id]) nodes[id] = { ...nodes[id], ...patch };
  return { ...doc, nodes };
}

export function removeNodes(doc: Doc, ids: string[]): Doc {
  const tops = topLevel(doc, ids).filter((id) => id !== doc.root);
  if (!tops.length) return doc;
  const removed = new Set<string>();
  tops.forEach((t) => descendants(doc, t).forEach((d) => removed.add(d)));
  const nodes = { ...doc.nodes };
  removed.forEach((id) => delete nodes[id]);
  for (const t of tops) {
    const pid = doc.nodes[t].parent;
    if (pid && nodes[pid]) {
      nodes[pid] = { ...nodes[pid], children: nodes[pid].children.filter((c) => !removed.has(c)) };
    }
  }
  return { ...doc, nodes, links: doc.links.filter((l) => !removed.has(l.from) && !removed.has(l.to)) };
}

export function moveNode(
  doc: Doc,
  id: string,
  newParent: string,
  ref?: { id: string; pos: 'before' | 'after' },
): Doc | null {
  if (id === doc.root || !doc.nodes[id] || !doc.nodes[newParent]) return null;
  if (isInside(doc, id, newParent)) return null;
  const node = doc.nodes[id];
  const oldParent = doc.nodes[node.parent!];
  const nodes = { ...doc.nodes };
  nodes[oldParent.id] = { ...oldParent, children: oldParent.children.filter((c) => c !== id) };
  const np = nodes[newParent];
  const kids = np.children.slice();
  let at = kids.length;
  if (ref) {
    const i = kids.indexOf(ref.id);
    if (i >= 0) at = i + (ref.pos === 'after' ? 1 : 0);
  }
  kids.splice(at, 0, id);
  nodes[newParent] = { ...np, children: kids, collapsed: false };
  nodes[id] = { ...node, parent: newParent };
  return { ...doc, nodes };
}

export function shiftSibling(doc: Doc, id: string, delta: -1 | 1): Doc | null {
  const node = doc.nodes[id];
  if (!node?.parent) return null;
  const parent = doc.nodes[node.parent];
  const i = parent.children.indexOf(id);
  const j = i + delta;
  if (j < 0 || j >= parent.children.length) return null;
  const kids = parent.children.slice();
  [kids[i], kids[j]] = [kids[j], kids[i]];
  return { ...doc, nodes: { ...doc.nodes, [parent.id]: { ...parent, children: kids } } };
}

export function indentNode(doc: Doc, id: string): Doc | null {
  const node = doc.nodes[id];
  if (!node?.parent) return null;
  const sibs = doc.nodes[node.parent].children;
  const i = sibs.indexOf(id);
  if (i <= 0) return null;
  return moveNode(doc, id, sibs[i - 1]);
}

export function outdentNode(doc: Doc, id: string): Doc | null {
  const node = doc.nodes[id];
  if (!node?.parent) return null;
  const parent = doc.nodes[node.parent];
  if (!parent.parent) return null;
  return moveNode(doc, id, parent.parent, { id: parent.id, pos: 'after' });
}

export function setDepth(doc: Doc, n: number): Doc {
  const nodes = { ...doc.nodes };
  const walk = (id: string, d: number) => {
    const nd = nodes[id];
    const want = nd.children.length > 0 && d >= n;
    if (!!nd.collapsed !== want) nodes[id] = { ...nd, collapsed: want };
    nd.children.forEach((c) => walk(c, d + 1));
  };
  walk(doc.root, 0);
  return { ...doc, nodes };
}

export function expandPath(doc: Doc, id: string): Doc {
  const anc = pathTo(doc, id)
    .slice(0, -1)
    .filter((a) => doc.nodes[a].collapsed);
  return anc.length ? patchNodes(doc, anc, { collapsed: false }) : doc;
}

/* ---------- поддеревья ---------- */

export function extractTree(doc: Doc, id: string): Tree {
  const n = doc.nodes[id];
  const t: Tree = { text: n.text, children: n.children.map((c) => extractTree(doc, c)) };
  if (n.note) t.note = n.note;
  if (n.color) t.color = n.color;
  if (n.shape) t.shape = n.shape;
  if (n.collapsed) t.collapsed = true;
  if (n.task) t.task = n.task;
  return t;
}

export function insertTree(doc: Doc, parentId: string, tree: Tree, index?: number): { doc: Doc; id: string } {
  const nodes = { ...doc.nodes };
  const build = (t: Tree, parent: string): string => {
    const id = uid();
    const kids = t.children.map((c) => build(c, id));
    const n: MNode = { id, parent, children: kids, text: t.text };
    if (t.note) n.note = t.note;
    if (t.color) n.color = t.color;
    if (t.shape) n.shape = t.shape;
    if (t.collapsed) n.collapsed = true;
    if (t.task) n.task = t.task;
    nodes[id] = n;
    return id;
  };
  const id = build(tree, parentId);
  const p = nodes[parentId];
  const kids = p.children.slice();
  kids.splice(index === undefined ? kids.length : index, 0, id);
  nodes[parentId] = { ...p, children: kids, collapsed: false };
  return { doc: { ...doc, nodes }, id };
}

export function docFromTrees(trees: Tree[], fallbackTitle = 'Импорт'): Doc {
  const d = createDoc(fallbackTitle);
  let out = d;
  if (trees.length === 1) {
    const t = trees[0];
    out = patchNodes(out, [d.root], {
      text: t.text,
      note: t.note,
      color: t.color,
      shape: t.shape,
      task: t.task,
    });
    for (const c of t.children) out = insertTree(out, d.root, c).doc;
  } else {
    for (const t of trees) out = insertTree(out, d.root, t).doc;
  }
  return out;
}

/* ---------- валидация импортируемых данных ---------- */

export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const SHAPES: Shape[] = ['auto', 'none', 'line', 'box', 'fill'];
const LAYOUTS: LayoutMode[] = ['right', 'both', 'down'];

/**
 * Приводит произвольный объект (импорт файла, localStorage, буфер) к валидной карте.
 * Узлы вне графа потомков корня и циклы отбрасываются, поэтому на вход можно подавать
 * недоверенные данные любого размера и формы.
 */
export function sanitizeDoc(raw: unknown): Doc | null {
  if (!isRecord(raw) || !isRecord(raw.nodes)) return null;
  const src = raw.nodes;
  const rootId =
    typeof raw.root === 'string' && isRecord(src[raw.root])
      ? raw.root
      : Object.keys(src).find((k) => isRecord(src[k]) && src[k].parent == null);
  if (!rootId) return null;

  const nodes: Record<string, MNode> = {};
  const visit = (id: string, parent: string | null): boolean => {
    const s = src[id];
    // `nodes[id]` защищает от циклов и повторного входа
    if (nodes[id] || !isRecord(s)) return false;
    const n: MNode = { id, parent, children: [], text: typeof s.text === 'string' ? s.text : '' };
    if (typeof s.note === 'string' && s.note) n.note = s.note;
    if (typeof s.color === 'string' && s.color) n.color = s.color;
    if (typeof s.shape === 'string' && SHAPES.includes(s.shape as Shape) && s.shape !== 'auto')
      n.shape = s.shape as Shape;
    if (s.collapsed === true) n.collapsed = true;
    if (s.task === 'todo' || s.task === 'done') n.task = s.task;
    nodes[id] = n;
    for (const c of Array.isArray(s.children) ? s.children : []) {
      if (typeof c === 'string' && visit(c, id)) n.children.push(c);
    }
    return true;
  };
  visit(rootId, null);

  const links: Link[] = (Array.isArray(raw.links) ? raw.links : [])
    .filter((l): l is Record<string, unknown> => isRecord(l) && typeof l.from === 'string' && !!nodes[l.from])
    .filter((l) => typeof l.to === 'string' && !!nodes[l.to] && l.from !== l.to)
    .map((l) => ({
      id: typeof l.id === 'string' ? l.id : uid(),
      from: l.from as string,
      to: l.to as string,
    }));

  const now = Date.now();
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : uid(),
    root: rootId,
    nodes,
    links,
    layout:
      typeof raw.layout === 'string' && LAYOUTS.includes(raw.layout as LayoutMode)
        ? (raw.layout as LayoutMode)
        : 'both',
    created: typeof raw.created === 'number' ? raw.created : now,
    updated: typeof raw.updated === 'number' ? raw.updated : now,
  };
}
