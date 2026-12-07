import { useEffect, useState } from 'react';

/**
 * «Вооружаемая» кнопка-подтверждение для деструктивных действий, у которых
 * есть постоянный якорь в интерфейсе (кнопка в списке) — первый клик
 * «взводит» действие (кнопка на несколько секунд превращается в явный
 * «удалить?»), второй клик по тому же элементу подтверждает его. Не
 * прерывает работу модалкой — используется там, где это уместнее
 * `ConfirmDialog`/`requestConfirm` (действия без анкера, см. `store/types.ts`).
 *
 * Было инлайн-состоянием в `Sidebar.tsx`; вынесено сюда, чтобы тот же
 * паттерн не пришлось копировать в следующий список с удалением.
 */
export function useArmedConfirm(timeoutMs = 3000) {
  const [armed, setArmed] = useState<string | null>(null);

  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(null), timeoutMs);
    return () => window.clearTimeout(t);
  }, [armed, timeoutMs]);

  return {
    armed,
    isArmed: (id: string) => armed === id,
    arm: (id: string) => setArmed(id),
    disarm: () => setArmed(null),
  };
}
