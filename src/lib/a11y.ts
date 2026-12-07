/**
 * Небольшие чистые помощники для доступности: поиск фокусируемых элементов и
 * циклическая ловушка Tab внутри контейнера (диалоги — Palette/Help, а также
 * подменю ContextMenu). Вынесены из компонентов, чтобы логику можно было
 * проверить тестами без рендера React (см. AGENTS.md, правило про lib/*.ts).
 */

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * Видимые (без `display:none`/`visibility:hidden`/`hidden`) фокусируемые
 * элементы внутри контейнера, в порядке DOM. Проверяется вычисленный стиль,
 * а не геометрия (`getClientRects`) — она недоступна в jsdom и не нужна
 * здесь: нам важно не выбирать элементы, явно скрытые CSS/атрибутом.
 */
export function focusablesIn(container: ParentNode): HTMLElement[] {
  const nodes = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return nodes.filter((el) => {
    if (el.hasAttribute('hidden')) return false;
    const style = getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  });
}

/**
 * Реализует стандартное поведение модального диалога для клавиши Tab:
 * на последнем элементе Tab переносит фокус на первый, на первом Shift+Tab —
 * на последний. Если внутри нет фокусируемых элементов — ничего не делает.
 * Возвращает `true`, если событие было обработано (стоит вызвать `preventDefault`).
 */
export function trapTabKey(
  shiftKey: boolean,
  container: ParentNode,
  active: Element | null,
): HTMLElement | null {
  const items = focusablesIn(container);
  if (!items.length) return null;
  const first = items[0];
  const last = items[items.length - 1];
  if (!shiftKey && active === last) return first;
  if (shiftKey && active === first) return last;
  if (!active || !items.includes(active as HTMLElement)) return shiftKey ? last : first;
  return null;
}
