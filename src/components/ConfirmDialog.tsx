import { useRef } from 'react';
import { useStore } from '../store';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { cn } from '../utils/cn';

/**
 * Единый модальный диалог подтверждения деструктивных действий без
 * постоянного якоря в интерфейсе (см. `store/types.ts: ConfirmState`) —
 * замена `window.confirm`. Для действий с якорем (кнопка в списке) в
 * `Sidebar.tsx` используется `useArmedConfirm` — вооружаемая кнопка-таймер,
 * которая не прерывает работу модалкой.
 */
export function ConfirmDialog() {
  const confirm = useStore((s) => s.confirm);
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(panelRef, !!confirm);
  if (!confirm) return null;

  const resolve = (ok: boolean) => useStore.getState().resolveConfirm(ok);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-paper/70 p-3"
      onMouseDown={() => resolve(false)}
    >
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-label={confirm.message}
        className="w-[420px] max-w-full border border-ink bg-paper"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-5 text-sm">{confirm.message}</div>
        <div className="flex justify-end gap-2 border-t border-line p-2">
          <button type="button" onClick={() => resolve(false)} className="h-8 px-3 text-xs hover:bg-hover">
            {confirm.cancelLabel ?? 'Отмена'}
          </button>
          <button
            type="button"
            onClick={() => resolve(true)}
            className={cn(
              'h-8 px-3 text-xs text-paper',
              confirm.danger !== false ? 'bg-red-600 hover:bg-red-700' : 'bg-ink hover:opacity-90',
            )}
          >
            {confirm.confirmLabel ?? 'Удалить'}
          </button>
        </div>
      </div>
    </div>
  );
}
