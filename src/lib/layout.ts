import { type Doc, type Task } from './model';
import { FONT_NODE } from './theme';

export type Side = 'c' | 'l' | 'r' | 'd';
export type EdgeStyle = 'curve' | 'elbow' | 'straight';

export interface Box {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
  side: Side;
  lines: string[];
  empty: boolean;
  fs: number;
  fw: number;
  lh: number;
  px: number;
  py: number;
  tx: number; // смещение текста от левого края
  shape: 'none' | 'line' | 'box' | 'fill';
  color?: string; // унаследованный цвет ветки
  kids: boolean;
  collapsed: boolean;
  hidden: number;
  task?: Task;
  note: boolean;
}

export interface Layout {
  boxes: Record<string, Box>;
  order: string[];
  bounds: { x: number; y: number; w: number; h: number };
}

/* ---------- измерение текста ---------- */

/** Минимум общего между `CanvasRenderingContext2D` и его оконным и воркерным
 *  (`OffscreenCanvas`) вариантами — ровно то, что нужно `textWidth`. Позволяет
 *  запускать этот модуль как на главном потоке, так и в `layout.worker.ts`
 *  (см. его комментарий о том, зачем вообще нужен воркер). */
interface TextMeasurer {
  font: string;
  measureText(text: string): { width: number };
}

let ctx: TextMeasurer | null = null;
const cache = new Map<string, number>();

function getMeasurer(): TextMeasurer {
  if (ctx) return ctx;
  // Главный поток: обычный canvas. В воркере `document` не существует —
  // используем `OffscreenCanvas`, который умеет измерять текст точно так же,
  // не имея доступа к DOM (в этом проекте шрифты не грузятся через
  // `@font-face`/Google Fonts, значит системный стек шрифтов разрешается
  // одинаково что в окне, что в воркере — см. AGENTS.md).
  if (typeof document !== 'undefined') {
    ctx = document.createElement('canvas').getContext('2d') as TextMeasurer;
  } else {
    ctx = new OffscreenCanvas(16, 16).getContext('2d') as unknown as TextMeasurer;
  }
  return ctx;
}

function textWidth(text: string, font: string): number {
  const key = font + '|' + text;
  let w = cache.get(key);
  if (w === undefined) {
    const m = getMeasurer();
    m.font = font;
    w = m.measureText(text).width;
    if (cache.size > 30000) cache.clear();
    cache.set(key, w);
  }
  return w;
}

export function wrapText(text: string, font: string, maxW: number): { lines: string[]; w: number } {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    if (para === '') {
      out.push('');
      continue;
    }
    let line = '';
    for (const word of para.split(' ')) {
      const cand = line ? line + ' ' + word : word;
      if (textWidth(cand, font) <= maxW) {
        line = cand;
        continue;
      }
      if (line) out.push(line);
      if (textWidth(word, font) <= maxW) {
        line = word;
      } else {
        let chunk = '';
        for (const ch of word) {
          if (chunk && textWidth(chunk + ch, font) > maxW) {
            out.push(chunk);
            chunk = ch;
          } else chunk += ch;
        }
        line = chunk;
      }
    }
    out.push(line);
  }
  let w = 0;
  for (const l of out) w = Math.max(w, textWidth(l, font));
  return { lines: out, w: Math.ceil(w) };
}

/* ---------- раскладка ---------- */

const STYLES = [
  { fs: 18, fw: 600, px: 18, py: 11 },
  { fs: 15, fw: 500, px: 14, py: 8 },
  { fs: 14, fw: 400, px: 8, py: 5 },
];
const MAX_TEXT_W = 280;
const CHECK_W = 20;
const NOTE_W = 18;

/**
 * Перенос и измерение текста — самая дорогая часть раскладки на больших картах
 * (сотни/тысячи узлов). Пока пользователь печатает в одном узле, computeLayout
 * вызывается на каждое нажатие клавиши, но текст меняется только у одного узла —
 * у остальных геометрия (переносы строк, ширина, высота) гарантированно та же.
 * LayoutCache хранит её по id узла и переиспользует, если «отпечаток» входных
 * данных (глубина/текст/наличие задачи и заметки) не изменился, избавляя от
 * повторного wrapText для всех остальных узлов. Это чистая оптимизация:
 * результат раскладки идентичен версии без кеша.
 */
export interface GeomEntry {
  key: string;
  lines: string[];
  w: number;
  h: number;
  lh: number;
  tx: number;
  empty: boolean;
}
export type LayoutCache = Map<string, GeomEntry>;

/** Минимальные данные одного узла, нужные `measureNodeGeom` — без привязки
 *  к `Doc`/`MNode`, чтобы их можно было отправить воркеру через `postMessage`
 *  (см. `layout.worker.ts`, `collectGeomInputs`). */
export interface NodeGeomInput {
  text: string;
  depth: number;
  hasTask: boolean;
  hasNote: boolean;
  empty: boolean;
}

/** «Отпечаток» входных данных узла — если он не изменился, геометрия в
 *  `LayoutCache` переиспользуется без повторного `wrapText`. */
export function nodeFingerprint(n: NodeGeomInput): string {
  return `${n.depth}|${n.hasTask}|${n.hasNote}|${n.empty ? '\u0000empty' : n.text}`;
}

/**
 * Перенос и измерение текста одного узла — самая дорогая часть раскладки на
 * больших картах (сотни/тысячи узлов): чистая функция, не знает про остальное
 * дерево, поэтому её можно считать где угодно — на главном потоке (как
 * раньше) или в `layout.worker.ts`, которому `computeLayout` ниже не нужен
 * целиком, только эта часть.
 */
export function measureNodeGeom(n: NodeGeomInput): GeomEntry {
  const { depth, hasTask, hasNote, empty, text } = n;
  const st = STYLES[Math.min(depth, 2)];
  const font = `${st.fw} ${st.fs}px ${FONT_NODE}`;
  const { lines, w: tw } = wrapText(empty ? 'Пусто' : text, font, MAX_TEXT_W);
  const lh = Math.round(st.fs * 1.35);
  const tx = st.px + (hasTask ? CHECK_W : 0);
  const w = tx + st.px + (hasNote ? NOTE_W : 0) + Math.max(tw, 24) + 2;
  const h = lines.length * lh + st.py * 2;
  return { key: nodeFingerprint(n), lines, w, h, lh, tx, empty };
}

/**
 * Данные всех узлов документа для прогрева `LayoutCache` целиком — не только
 * видимых (раскрытых) на момент вызова: ветка может быть раскрыта позже, и
 * тогда лучше, чтобы её геометрия уже была посчитана. Порядок/видимость тут
 * не нужны (в отличие от `computeLayout`) — только вход для `measureNodeGeom`.
 */
export function collectGeomInputs(doc: Doc): (NodeGeomInput & { id: string })[] {
  const out: (NodeGeomInput & { id: string })[] = [];
  const walk = (id: string, depth: number) => {
    const n = doc.nodes[id];
    if (!n) return;
    const text = n.text;
    out.push({ id, text, depth, hasTask: !!n.task, hasNote: !!n.note, empty: !text.trim() });
    for (const c of n.children) walk(c, depth + 1);
  };
  walk(doc.root, 0);
  return out;
}

/**
 * Количество узлов, начиная с которого прогрев `LayoutCache` имеет смысл
 * переносить в `layout.worker.ts` (см. `lib/io.tsx` → `importFile`): ниже
 * порога главный поток и так справляется за один кадр, а накладные расходы
 * на сообщение воркеру того не стоят.
 */
export const WORKER_WARM_THRESHOLD = 300;

/** Общий на всё приложение кеш геометрии узлов — переживает переключение
 *  карт и перерисовки `App.tsx` (см. его комментарий о `LayoutCache`), и
 *  именно его прогревает `warmLayoutCacheAsync` до того, как новая карта
 *  попадёт в стор. */
export const sharedLayoutCache: LayoutCache = new Map();

export function computeLayout(doc: Doc, editId?: string, editText?: string, cache?: LayoutCache): Layout {
  const { nodes, root } = doc;
  const boxes: Record<string, Box> = {};
  const order: string[] = [];
  const horizontal = doc.layout !== 'down';
  const CG = horizontal ? 10 : 22; // зазор между соседними поддеревьями
  const gapMain = (depth: number) => (depth === 0 ? 68 : horizontal ? 42 : 40);

  const countDesc = (id: string) => {
    let c = 0;
    const st = [...nodes[id].children];
    while (st.length) {
      const n = nodes[st.pop()!];
      c++;
      st.push(...n.children);
    }
    return c;
  };

  const build = (id: string, depth: number, inherited?: string) => {
    const n = nodes[id];
    const color = n.color ?? inherited;
    const st = STYLES[Math.min(depth, 2)];
    const editing = id === editId;
    const text = editing ? (editText ?? '') : n.text;
    const empty = !text.trim() && !editing;
    const hasTask = !!n.task;
    const hasNote = !!n.note;

    const input: NodeGeomInput = { text, depth, hasTask, hasNote, empty };
    const fp = nodeFingerprint(input);
    let geom = cache?.get(id);
    if (!geom || geom.key !== fp) {
      geom = measureNodeGeom(input);
      cache?.set(id, geom);
    }

    const shape =
      n.shape && n.shape !== 'auto' ? n.shape : depth === 0 ? 'fill' : depth === 1 ? 'box' : 'line';
    boxes[id] = {
      id,
      x: 0,
      y: 0,
      w: geom.w,
      h: geom.h,
      depth,
      side: 'c',
      lines: geom.lines,
      empty: geom.empty,
      fs: st.fs,
      fw: st.fw,
      lh: geom.lh,
      px: st.px,
      py: st.py,
      tx: geom.tx,
      shape,
      color,
      kids: n.children.length > 0,
      collapsed: !!n.collapsed && n.children.length > 0,
      hidden: n.collapsed && n.children.length ? countDesc(id) : 0,
      task: n.task,
      note: hasNote,
    };
    order.push(id);
    if (!n.collapsed) n.children.forEach((c) => build(c, depth + 1, color));
  };
  build(root, 0);

  if (cache) {
    const alive = new Set(order);
    for (const id of cache.keys()) if (!alive.has(id)) cache.delete(id);
  }

  const kidsOf = (id: string) => (nodes[id].collapsed ? [] : nodes[id].children);
  const mainSize = (b: Box) => (horizontal ? b.w : b.h);
  const crossSize = (b: Box) => (horizontal ? b.h : b.w);

  const ext: Record<string, number> = {};
  const extent = (id: string): number => {
    if (ext[id] !== undefined) return ext[id];
    const ks = kidsOf(id);
    let total = 0;
    ks.forEach((k) => (total += extent(k)));
    if (ks.length) total += CG * (ks.length - 1);
    return (ext[id] = Math.max(crossSize(boxes[id]), total));
  };

  const cross: Record<string, number> = {};
  const mainPos: Record<string, number> = {};

  const place = (id: string, main: number, start: number, side: Side): number => {
    boxes[id].side = side;
    mainPos[id] = main;
    const ks = kidsOf(id);
    const band = extent(id);
    if (!ks.length) return (cross[id] = start + band / 2);
    let total = CG * (ks.length - 1);
    ks.forEach((k) => (total += extent(k)));
    let cur = start + (band - total) / 2;
    const centers: number[] = [];
    const childMain = main + mainSize(boxes[id]) + gapMain(boxes[id].depth);
    for (const k of ks) {
      centers.push(place(k, childMain, cur, side));
      cur += extent(k) + CG;
    }
    return (cross[id] = (centers[0] + centers[centers.length - 1]) / 2);
  };

  const rb = boxes[root];
  const rootKids = kidsOf(root);
  const placeSide = (ks: string[], side: Side) => {
    if (!ks.length) return;
    let total = CG * (ks.length - 1);
    ks.forEach((k) => (total += extent(k)));
    let cur = -total / 2;
    for (const k of ks) {
      place(k, mainSize(rb) / 2 + gapMain(0), cur, side);
      cur += extent(k) + CG;
    }
  };

  if (doc.layout === 'down') {
    placeSide(rootKids, 'd');
  } else if (doc.layout === 'both' && rootKids.length > 1) {
    const total = rootKids.reduce((s, k) => s + extent(k), 0);
    let acc = 0;
    let best = 1;
    let bestDiff = Infinity;
    for (let i = 1; i < rootKids.length; i++) {
      acc += extent(rootKids[i - 1]);
      const diff = Math.abs(acc - (total - acc));
      if (diff < bestDiff) {
        bestDiff = diff;
        best = i;
      }
    }
    placeSide(rootKids.slice(0, best), 'r');
    placeSide(rootKids.slice(best), 'l');
  } else {
    placeSide(rootKids, 'r');
  }

  // перевод абстрактных координат в x / y
  for (const id of order) {
    const b = boxes[id];
    if (id === root) {
      b.x = -b.w / 2;
      b.y = -b.h / 2;
      continue;
    }
    if (b.side === 'd') {
      b.y = mainPos[id];
      b.x = cross[id] - b.w / 2;
    } else {
      b.x = b.side === 'l' ? -mainPos[id] - b.w : mainPos[id];
      b.y = cross[id] - b.h / 2;
    }
  }

  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const id of order) {
    const b = boxes[id];
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w);
    y1 = Math.max(y1, b.y + b.h);
  }
  return { boxes, order, bounds: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } };
}

/* ---------- геометрия линий ---------- */

export const anchorY = (b: Box) => (b.shape === 'line' ? b.y + b.h : b.y + b.h / 2);

export function edgePath(p: Box, c: Box, style: EdgeStyle): string {
  let x1: number, y1: number, x2: number, y2: number;
  const vertical = c.side === 'd';
  if (vertical) {
    x1 = p.x + p.w / 2;
    y1 = p.y + p.h;
    x2 = c.x + c.w / 2;
    y2 = c.y;
  } else {
    const right = c.side === 'r';
    x1 = right ? p.x + p.w : p.x;
    y1 = anchorY(p);
    x2 = right ? c.x : c.x + c.w;
    y2 = anchorY(c);
  }
  if (style === 'straight') return `M${x1} ${y1}L${x2} ${y2}`;
  if (!vertical) {
    const mx = (x1 + x2) / 2;
    return style === 'elbow'
      ? `M${x1} ${y1}H${mx}V${y2}H${x2}`
      : `M${x1} ${y1}C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`;
  }
  const my = (y1 + y2) / 2;
  return style === 'elbow'
    ? `M${x1} ${y1}V${my}H${x2}V${y2}`
    : `M${x1} ${y1}C${x1} ${my} ${x2} ${my} ${x2} ${y2}`;
}

export interface Pt {
  x: number;
  y: number;
}

function clipToBox(b: Box, toward: Pt): Pt {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const dx = toward.x - cx;
  const dy = toward.y - cy;
  if (!dx && !dy) return { x: cx, y: cy };
  const sx = dx ? b.w / 2 / Math.abs(dx) : Infinity;
  const sy = dy ? b.h / 2 / Math.abs(dy) : Infinity;
  const s = Math.min(sx, sy);
  return { x: cx + dx * s, y: cy + dy * s };
}

export function linkGeom(a: Box, b: Box) {
  const ac = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
  const bc = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const p1 = clipToBox(a, bc);
  const p2 = clipToBox(b, ac);
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy) || 1;
  const off = Math.min(70, len * 0.22);
  const c = { x: (p1.x + p2.x) / 2 - (dy / len) * off, y: (p1.y + p2.y) / 2 + (dx / len) * off };
  const tx = p2.x - c.x;
  const ty = p2.y - c.y;
  const tl = Math.hypot(tx, ty) || 1;
  const ux = tx / tl;
  const uy = ty / tl;
  const bx = p2.x - ux * 9;
  const by = p2.y - uy * 9;
  const arrow = `${p2.x},${p2.y} ${bx - uy * 4},${by + ux * 4} ${bx + uy * 4},${by - ux * 4}`;
  return { d: `M${p1.x} ${p1.y}Q${c.x} ${c.y} ${p2.x} ${p2.y}`, arrow, p1, p2 };
}

/* ---------- навигация и перетаскивание ---------- */

export type ArrowKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';

export function navigate(layout: Layout, doc: Doc, id: string, key: ArrowKey): string | null {
  const b = layout.boxes[id];
  if (!b) return null;
  const node = doc.nodes[id];
  const kids = node.collapsed ? [] : node.children;
  const horizontal = doc.layout !== 'down';
  const crossC = (x: Box) => (horizontal ? x.y + x.h / 2 : x.x + x.w / 2);

  if (id === doc.root) {
    const want = key === 'ArrowRight' ? 'r' : key === 'ArrowLeft' ? 'l' : key === 'ArrowDown' ? 'd' : null;
    if (!want) return null;
    const side = kids.filter((k) => layout.boxes[k]?.side === want);
    if (!side.length) return null;
    return side.reduce((best, k) =>
      Math.abs(crossC(layout.boxes[k])) < Math.abs(crossC(layout.boxes[best])) ? k : best,
    );
  }

  const childKey = b.side === 'r' ? 'ArrowRight' : b.side === 'l' ? 'ArrowLeft' : 'ArrowDown';
  const parentKey = b.side === 'r' ? 'ArrowLeft' : b.side === 'l' ? 'ArrowRight' : 'ArrowUp';
  if (key === childKey) {
    if (!kids.length) return null;
    const c = crossC(b);
    return kids.reduce((best, k) =>
      Math.abs(crossC(layout.boxes[k]) - c) < Math.abs(crossC(layout.boxes[best]) - c) ? k : best,
    );
  }
  if (key === parentKey) return node.parent;

  const sign = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1;
  const me = crossC(b);
  let best: string | null = null;
  let bestD = Infinity;
  for (const oid of layout.order) {
    if (oid === id) continue;
    const o = layout.boxes[oid];
    if (o.depth !== b.depth || o.side !== b.side) continue;
    const diff = (crossC(o) - me) * sign;
    if (diff > 0.5 && diff < bestD) {
      bestD = diff;
      best = oid;
    }
  }
  return best;
}

export interface Drop {
  id: string;
  zone: 'child' | 'before' | 'after';
}

export function dropTarget(
  layout: Layout,
  doc: Doc,
  x: number,
  y: number,
  exclude: Set<string>,
): Drop | null {
  const vertical = doc.layout !== 'down';
  const m = 6;
  for (const id of layout.order) {
    if (exclude.has(id)) continue;
    const b = layout.boxes[id];
    if (x < b.x - m || x > b.x + b.w + m || y < b.y - m || y > b.y + b.h + m) continue;
    if (id === doc.root) return { id, zone: 'child' };
    const t = vertical ? (y - b.y) / b.h : (x - b.x) / b.w;
    return { id, zone: t < 0.28 ? 'before' : t > 0.72 ? 'after' : 'child' };
  }
  return null;
}
