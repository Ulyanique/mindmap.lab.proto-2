import { useEffect, type RefObject } from 'react';
import { focusablesIn, trapTabKey } from '../lib/a11y';

/**
 * Делает контейнер модальным для клавиатуры, пока `active` истинно: при
 * открытии переносит фокус внутрь (на первый фокусируемый элемент), Tab/
 * Shift+Tab циклически остаются внутри контейнера, а при закрытии фокус
 * возвращается туда, откуда был открыт диалог (элемент, который был в
 * фокусе до монтирования). Используется в `Palette`/`Help`/подменю
 * `ContextMenu` — везде, где по ARIA Authoring Practices нужен модальный
 * диалог/меню.
 */
export function useFocusTrap(ref: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    if (!active) return;
    const el = ref.current;
    const prev = document.activeElement as HTMLElement | null;
    const first = el ? focusablesIn(el)[0] : undefined;
    (first ?? el)?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !el) return;
      const next = trapTabKey(e.shiftKey, el, document.activeElement);
      if (next) {
        e.preventDefault();
        next.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      prev?.focus?.({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
}
