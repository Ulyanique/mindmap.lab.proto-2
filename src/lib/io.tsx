import { renderToStaticMarkup } from 'react-dom/server';
import { MapGraphic } from '../components/MapGraphic';
import { useStore } from '../store';
import { type Doc, docFromTrees, sanitizeDoc, titleOf } from './model';
import {
  type EdgeStyle,
  type Layout,
  WORKER_WARM_THRESHOLD,
  collectGeomInputs,
  computeLayout,
  sharedLayoutCache,
} from './layout';
import { warmLayoutCacheAsync } from './layoutWorkerClient';
import { toMarkdown, toOpml, toOutline, parseOpml, parseOutline } from './formats';
import { THEMES, type ThemeName } from './theme';
import { FONT_NODE } from './theme';
import { fitView, zoomAt, HOME } from './view';

export type ExportKind = 'png' | 'svg' | 'json' | 'json-all' | 'md' | 'opml' | 'txt';

export function download(name: string, data: Blob | string, mime = 'text/plain;charset=utf-8') {
  const blob = typeof data === 'string' ? new Blob([data], { type: mime }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const safeName = (doc: Doc) =>
  titleOf(doc)
    .replace(/[\\/:*?"<>|]+/g, '')
    .trim()
    .slice(0, 60) || 'mindmap';

export function buildSvg(doc: Doc, layout: Layout, theme: ThemeName, edge: EdgeStyle) {
  const pad = 48;
  const { x, y, w, h } = layout.bounds;
  const W = Math.ceil(w + pad * 2);
  const H = Math.ceil(h + pad * 2);
  const inner = renderToStaticMarkup(
    <MapGraphic doc={doc} layout={layout} theme={theme} edge={edge} exporting />,
  );
  const vx = Math.floor(x - pad);
  const vy = Math.floor(y - pad);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${vx} ${vy} ${W} ${H}" font-family='${FONT_NODE.replace(/"/g, '&quot;')}'>` +
    `<rect x="${vx}" y="${vy}" width="${W}" height="${H}" fill="${THEMES[theme].paper}"/>` +
    inner +
    `</svg>`;
  return { svg, W, H };
}

function svgToPng(svg: string, W: number, H: number): Promise<Blob> {
  const scale = Math.min(2, 8000 / Math.max(W, H));
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = Math.round(W * scale);
      c.height = Math.round(H * scale);
      const g = c.getContext('2d')!;
      g.scale(scale, scale);
      g.drawImage(img, 0, 0, W, H);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('Не удалось создать PNG'))), 'image/png');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Не удалось отрисовать изображение'));
    };
    img.src = url;
  });
}

export async function exportAs(kind: ExportKind) {
  const st = useStore.getState();
  if (st.editing) st.commitEdit();
  const s = useStore.getState();
  const doc = s.docs[s.activeId];
  const name = safeName(doc);
  try {
    switch (kind) {
      case 'json':
        download(
          `${name}.mindmap.json`,
          JSON.stringify({ app: 'mindmap', version: 1, docs: [doc] }, null, 2),
          'application/json',
        );
        break;
      case 'json-all':
        download(
          'mindmap-backup.json',
          JSON.stringify({ app: 'mindmap', version: 1, docs: s.order.map((id) => s.docs[id]) }, null, 2),
          'application/json',
        );
        break;
      case 'md':
        download(`${name}.md`, toMarkdown(doc), 'text/markdown;charset=utf-8');
        break;
      case 'opml':
        download(`${name}.opml`, toOpml(doc), 'text/x-opml;charset=utf-8');
        break;
      case 'txt':
        download(`${name}.txt`, toOutline(doc, [doc.root]));
        break;
      case 'svg':
      case 'png': {
        // Без этого первый экспорт сразу после загрузки страницы иногда
        // измеряет текст ещё не готовым шрифтом (canvas `measureText` в
        // `computeLayout`, см. `lib/layout.ts`), а рисует (растеризация PNG
        // через <img>, нативный текст в SVG) уже загруженным — ширины узлов
        // «прыгают» между измерением и отрисовкой. `document.fonts` нет в
        // jsdom/старых браузерах — опциональный доступ, тогда просто не ждём.
        await document.fonts?.ready;
        const { svg, W, H } = buildSvg(doc, computeLayout(doc), s.settings.theme, s.settings.edge);
        if (kind === 'svg') download(`${name}.svg`, svg, 'image/svg+xml;charset=utf-8');
        else download(`${name}.png`, await svgToPng(svg, W, H));
        break;
      }
    }
    s.notify(`Экспорт: ${kind === 'json-all' ? 'все карты (JSON)' : kind.toUpperCase()}`);
  } catch (e) {
    s.notify('Ошибка экспорта: ' + (e as Error).message);
  }
}

export async function copyText(text: string, message = 'Скопировано') {
  const notify = useStore.getState().notify;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  notify(message);
}

export function copyAs(kind: 'txt' | 'md') {
  const s = useStore.getState();
  const doc = s.docs[s.activeId];
  void copyText(
    kind === 'md' ? toMarkdown(doc) : toOutline(doc, [doc.root]),
    kind === 'md' ? 'Markdown скопирован' : 'Текст скопирован',
  );
}

/* ---------- импорт ---------- */

/** Предел размера импортируемого файла: защита от случайного «битого» выбора. */
const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

export async function readImport(file: File): Promise<Doc[]> {
  if (file.size > MAX_IMPORT_BYTES) throw new Error('файл больше 20 МБ');
  const text = await file.text();
  const name = file.name.toLowerCase();
  const base = file.name.replace(/\.[^.]+$/, '') || 'Импорт';
  const head = text.trim();
  if (!head) throw new Error('файл пуст');
  if (name.endsWith('.json') || head.startsWith('{') || head.startsWith('[')) {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('некорректный JSON');
    }
    const bag = data as { docs?: unknown; doc?: unknown } | null;
    const raws: unknown[] = Array.isArray(data)
      ? data
      : Array.isArray(bag?.docs)
        ? bag.docs
        : bag?.doc
          ? [bag.doc]
          : [data];
    const docs = raws.map(sanitizeDoc).filter((d): d is Doc => d !== null);
    if (!docs.length) throw new Error('в файле нет карт');
    return docs;
  }
  if (name.endsWith('.opml') || name.endsWith('.xml') || head.startsWith('<')) {
    const trees = parseOpml(text);
    if (!trees.length) throw new Error('в OPML нет узлов');
    return [docFromTrees(trees, base)];
  }
  const trees = parseOutline(text);
  if (!trees.length) throw new Error('не удалось разобрать структуру');
  return [docFromTrees(trees, base)];
}

export async function importFile(file: File) {
  try {
    const docs = await readImport(file);
    // Большие карты (импорт тысяч узлов разом) иначе заставили бы
    // computeLayout на главном потоке измерить текст каждого нового узла
    // синхронно и подряд — заметная заморозка интерфейса именно в момент
    // появления карты. Прогреваем LayoutCache заранее через layout.worker.ts,
    // пока карты ещё нет в сторе: когда App.tsx впервые вызовет computeLayout
    // для неё, измерять будет почти нечего (см. WORKER_WARM_THRESHOLD).
    const total = docs.reduce((n, d) => n + Object.keys(d.nodes).length, 0);
    if (total > WORKER_WARM_THRESHOLD) {
      await warmLayoutCacheAsync(docs.flatMap(collectGeomInputs), sharedLayoutCache);
    }
    useStore.getState().importDocs(docs);
  } catch (e) {
    useStore.getState().notify('Ошибка импорта: ' + (e as Error).message);
  }
}

export function pickAndImport() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,.opml,.xml,.md,.markdown,.txt,text/*,application/json';
  input.onchange = () => {
    const f = input.files?.[0];
    if (f) void importFile(f);
  };
  input.click();
}

/* ---------- вид ---------- */

export function fitToScreen() {
  const s = useStore.getState();
  const layout = computeLayout(s.docs[s.activeId]);
  s.flyTo(fitView(layout.bounds, s.viewport, 1.1));
}

export function zoomTo100() {
  const s = useStore.getState();
  const v = s.views[s.activeId] ?? HOME;
  s.flyTo(zoomAt(v, s.viewport.w / 2, s.viewport.h / 2, 1 / v.k));
}

export function centerOnFocus() {
  const s = useStore.getState();
  if (!s.focus) return;
  const b = computeLayout(s.docs[s.activeId]).boxes[s.focus];
  if (!b) return;
  const v = s.views[s.activeId] ?? HOME;
  s.flyTo({
    k: v.k,
    x: s.viewport.w / 2 - (b.x + b.w / 2) * v.k,
    y: s.viewport.h / 2 - (b.y + b.h / 2) * v.k,
  });
}
