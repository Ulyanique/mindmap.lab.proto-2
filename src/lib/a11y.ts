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

/**
 * id узла дерева, который должен быть «роувинг»-элементом (единственный
 * `tabIndex=0` среди всех `treeitem`, остальные — `-1`, как у нативного
 * `<ul role="tree">`). Без выделения откатывается на корень — иначе, когда
 * `sel`/`focus` пусты (после `Escape`/клика по пустому холсту), в дереве не
 * осталось бы ни одного элемента, достижимого клавишей `Tab`.
 *
 * Общая точка для `MapGraphic` (расставляет `tabIndex`) и `Canvas`
 * (переносит туда реальный DOM-фокус) — обе стороны обязаны совпадать,
 * иначе фокус физически уедет не на тот узел, которому выставлен `tabIndex=0`.
 */
export function rovingNodeId(focus: string | null, root: string): string {
  return focus ?? root;
}

/** Часть состояния стора, которая решает, можно ли сейчас трогать DOM-фокус дерева. */
export interface TreeFocusGate {
  editing: unknown;
  palette: unknown;
  help: unknown;
  confirm: unknown;
  contextMenu: unknown;
}

/**
 * Можно ли сейчас синхронизировать реальный DOM-фокус холста с «текущим»
 * узлом (`rovingNodeId`)? `false`, пока открыт редактор текста узла
 * (`textarea` в `Canvas.tsx` сам управляет своим фокусом) или любой
 * модальный оверлей (палитра команд, справка, диалог подтверждения,
 * контекстное меню — у них свой focus-trap, см. `useFocusTrap`/`trapTabKey`
 * выше). Иначе мы бы выдёргивали фокус из-под них на каждое изменение
 * выделения в сторе.
 */
export function shouldSyncTreeFocus(s: TreeFocusGate): boolean {
  return !s.editing && !s.palette && !s.help && !s.confirm && !s.contextMenu;
}

/**
 * `true`, если `el` — один из узлов карты (`data-node`, см. `Canvas.tsx`/
 * `MapGraphic.tsx`). Используется, чтобы `Escape` без выделения мог убрать
 * реальный DOM-фокус из дерева обратно в остальной интерфейс: раз узлы
 * теперь настоящие `tabIndex` цели (roving tabindex, см. `rovingNodeId`),
 * `Tab`/`Shift+Tab` на них намеренно означают «дочерний узел»/«понизить
 * уровень», а не переход фокуса — без этого выхода клавиатурный пользователь
 * не смог бы вообще покинуть дерево без мыши (ловушка фокуса, WCAG 2.1.2).
 */
export function isTreeNodeElement(el: Element | null): boolean {
  return !!el && el.hasAttribute('data-node');
}
