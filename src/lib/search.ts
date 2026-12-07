import { type Doc, descendants, pathTo, titleOf } from './model';

export interface NodeSearchHit {
  docId: string;
  id: string;
  label: string;
  /** Название карты — только если узел не в активной (`Palette.tsx` поясняет, куда уведёт переход). */
  mapHint?: string;
  /** Путь от корня до родителя узла (последние два уровня), если узел не на первом уровне. */
  pathHint?: string;
}

const MAX_HITS = 60;

/**
 * Ищет узлы по тексту/заметке сразу во всех открытых картах — сначала в
 * активной (пустой запрос просто листает её дерево, как до появления
 * межкарточного поиска), затем в остальных по порядку `order`. Результаты
 * активной карты не перемешиваются с чужими и не вытесняются ими: поиск
 * «расширяется наружу» только тогда, когда совпадений в текущей карте не
 * хватает до `MAX_HITS`. Используется в `Palette.tsx` (режим `'nodes'`,
 * `Ctrl+F`).
 */
export function searchNodes(
  docs: Record<string, Doc>,
  order: string[],
  activeId: string,
  query: string,
): NodeSearchHit[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  const match = (s: string) => tokens.every((t) => s.includes(t));
  // Пустой запрос — это просто «пролистать дерево активной карты» (как было
  // до межкарточного поиска), а не обзор всех карт сразу; остальные карты
  // подключаются, только когда реально что-то ищут.
  const docIds = tokens.length ? [activeId, ...order.filter((id) => id !== activeId)] : [activeId];
  const out: NodeSearchHit[] = [];

  outer: for (const docId of docIds) {
    const doc = docs[docId];
    if (!doc) continue;
    for (const id of descendants(doc, doc.root)) {
      const node = doc.nodes[id];
      if (tokens.length && !match((node.text + ' ' + (node.note ?? '')).toLowerCase())) continue;
      // Без корня: для узла первого уровня `pathTo` вернул бы только корень,
      // чей текст — это и есть название карты (`titleOf`), уже показанное
      // отдельно в `mapHint` для чужих карт — повторять его тут незачем.
      const p = pathTo(doc, id).slice(1, -1);
      const pathHint = p.length
        ? p
            .map((x) => doc.nodes[x].text.replace(/\s+/g, ' '))
            .slice(-2)
            .join(' / ')
        : undefined;
      out.push({
        docId,
        id,
        label: node.text.replace(/\s+/g, ' ') || '…',
        mapHint: docId !== activeId ? titleOf(doc) : undefined,
        pathHint,
      });
      if (out.length >= MAX_HITS) break outer;
    }
  }
  return out;
}
