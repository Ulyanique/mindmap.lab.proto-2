import { useRef } from 'react';
import { useStore } from '../store';
import { ALT, MOD } from '../lib/view';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { Icon } from './Icon';
import { Kbd } from './ui';

const SECTIONS: { title: string; rows: [string, string[]][] }[] = [
  {
    title: 'Узлы',
    rows: [
      ['Дочерний узел', ['Tab']],
      ['Соседний ниже / выше', ['Enter', 'Shift+Enter']],
      ['Редактировать', ['F2', '2×клик']],
      ['Заменить текст', ['любая клавиша']],
      ['Удалить ветку', ['Del']],
      ['Дублировать', [`${MOD}+D`]],
      ['Задача: нет → в работе → готово', [`${MOD}+Enter`]],
      ['Связь с другим узлом', [`${MOD}+L`]],
    ],
  },
  {
    title: 'Ввод текста',
    rows: [
      ['Применить (в новом узле — следующий)', ['Enter']],
      ['Перенос строки', ['Shift+Enter']],
      ['Применить и создать дочерний', ['Tab']],
      ['Отмена', ['Esc']],
    ],
  },
  {
    title: 'Навигация и выбор',
    rows: [
      ['Перейти к узлу', ['← ↑ → ↓']],
      ['Расширить выделение', ['Shift+стрелки']],
      ['Выбрать несколько', ['Shift+клик']],
      ['Выделить рамкой', ['Shift+тащить фон']],
      ['К корневому узлу', ['Home']],
      ['Выделить всё', [`${MOD}+A`]],
      ['Свернуть / развернуть', ['Space']],
      ['Снять выделение, затем выйти из карты в интерфейс', ['Esc', 'Esc']],
    ],
  },
  {
    title: 'Структура',
    rows: [
      ['Перенести ветку', ['тащить на узел']],
      ['Свайп по узлу (сенсорный экран)', ['← удалить', '→ свернуть']],
      ['Порядок среди соседних', [`${ALT}+↑`, `${ALT}+↓`]],
      ['Повысить / понизить уровень', [`${ALT}+←`, `${ALT}+→`]],
      ['Копировать / вырезать / вставить', [`${MOD}+C`, `${MOD}+X`, `${MOD}+V`]],
      ['Вставка списка из текста', [`${MOD}+V`]],
    ],
  },
  {
    title: 'Вид',
    rows: [
      ['Вписать в экран', [`${MOD}+0`]],
      ['Масштаб 100%', [`${MOD}+1`]],
      ['Приблизить / отдалить', [`${MOD}+=`, `${MOD}+−`]],
      ['К выбранному узлу', [`${MOD}+.`]],
      ['Панель карт', [`${ALT}+1`]],
      ['Инспектор', [`${ALT}+2`]],
      ['Миникарта', [`${ALT}+3`]],
      ['Фокус-режим: показать только ветку', [`${ALT}+F`]],
      ['Выйти из фокус-режима', ['Esc', 'клик по холсту']],
    ],
  },
  {
    title: 'Общее',
    rows: [
      ['Все команды', [`${MOD}+K`]],
      ['Поиск по узлам (по всем картам)', [`${MOD}+F`]],
      ['Отменить / повторить', [`${MOD}+Z`, `${MOD}+Shift+Z`]],
      ['Новая карта', [`${ALT}+N`]],
      ['Справка', ['?', 'F1']],
    ],
  },
];

export function Help() {
  const close = () => useStore.getState().setHelp(false);
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(panelRef, true);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-paper/70 p-3" onMouseDown={close}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Горячие клавиши"
        className="flex max-h-full w-[860px] max-w-full flex-col border border-ink bg-paper"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-line pl-4">
          <span className="text-[10px] tracking-[0.2em] uppercase">Горячие клавиши</span>
          <button
            type="button"
            onClick={close}
            title="Закрыть (Esc)"
            className="flex h-10 w-10 items-center justify-center hover:bg-hover"
          >
            <Icon name="x" size={14} />
          </button>
        </div>
        <div className="grid grid-cols-1 gap-x-10 gap-y-6 overflow-y-auto p-5 md:grid-cols-2">
          {SECTIONS.map((sec) => (
            <section key={sec.title}>
              <h3 className="mb-2 border-b border-line pb-1 text-[10px] tracking-[0.16em] text-mute uppercase">
                {sec.title}
              </h3>
              <ul className="space-y-1.5">
                {sec.rows.map(([label, keys]) => (
                  <li key={label} className="flex items-start justify-between gap-4 text-xs">
                    <span>{label}</span>
                    <span className="flex shrink-0 flex-wrap justify-end gap-1">
                      {keys.map((k) => (
                        <Kbd key={k}>{k}</Kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
