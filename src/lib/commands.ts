import { useStore } from '../store';
import { PALETTE } from './theme';
import { ALT, MOD } from './view';
import { centerOnFocus, copyAs, copyText, exportAs, fitToScreen, pickAndImport, zoomTo100 } from './io';
import { titleOf, type Shape } from './model';

export interface Command {
  id: string;
  group: string;
  label: string;
  keys?: string;
  run: () => void;
}

export function getCommands(): Command[] {
  const s = useStore.getState();
  const doc = s.docs[s.activeId];
  const set = s.setSetting;
  const out: Command[] = [];
  const add = (group: string, label: string, run: () => void, keys?: string) =>
    out.push({ id: group + ':' + label, group, label, run, keys });

  // Узел
  add('Узел', 'Добавить дочерний узел', () => s.addChild(), 'Tab');
  add('Узел', 'Добавить соседний узел ниже', () => s.addSibling(true), 'Enter');
  add('Узел', 'Добавить соседний узел выше', () => s.addSibling(false), 'Shift+Enter');
  add('Узел', 'Редактировать текст', () => s.startEdit(), 'F2');
  add('Узел', 'Удалить выбранное', () => s.deleteSel(), 'Del');
  add('Узел', 'Дублировать ветку', () => s.duplicate(), `${MOD}+D`);
  add('Узел', 'Свернуть / развернуть ветку', () => s.toggleCollapse(), 'Space');
  add('Узел', 'Переместить выше среди соседних', () => s.moveSel(-1), `${ALT}+↑`);
  add('Узел', 'Переместить ниже среди соседних', () => s.moveSel(1), `${ALT}+↓`);
  add('Узел', 'Повысить уровень (вынести из родителя)', () => s.outdent(), `${ALT}+←`);
  add('Узел', 'Понизить уровень (вложить в предыдущий)', () => s.indent(), `${ALT}+→`);
  add('Узел', 'Задача: переключить состояние', () => s.cycleTask(), `${MOD}+Enter`);
  add('Узел', 'Создать связь с другим узлом', () => s.startLink(), `${MOD}+L`);
  add('Узел', 'Выделить всё', () => s.selectAll(), `${MOD}+A`);
  add(
    'Узел',
    'Копировать',
    () => {
      const t = s.copySel();
      if (t) void copyText(t, 'Скопировано');
    },
    `${MOD}+C`,
  );
  add(
    'Узел',
    'Вырезать',
    () => {
      const t = s.cutSel();
      if (t) void copyText(t, 'Вырезано');
    },
    `${MOD}+X`,
  );
  add(
    'Узел',
    'Вставить',
    () => {
      navigator.clipboard
        ?.readText()
        .then((t) => s.paste(t))
        .catch(() => s.notify(`Используйте ${MOD}+V`));
    },
    `${MOD}+V`,
  );

  // Оформление
  add('Оформление', 'Цвет: по умолчанию', () => s.setColor(undefined));
  PALETTE.forEach((p) => add('Оформление', `Цвет: ${p.label.toLowerCase()}`, () => s.setColor(p.key)));
  (
    [
      ['auto', 'авто'],
      ['none', 'без рамки'],
      ['line', 'подчёркивание'],
      ['box', 'рамка'],
      ['fill', 'заливка'],
    ] as [Shape, string][]
  ).forEach(([v, l]) => add('Оформление', `Форма: ${l}`, () => s.setShape(v)));
  add('Оформление', 'Задача: убрать отметку', () => s.setTask(undefined));

  // Вид
  add('Вид', 'Вписать в экран', fitToScreen, `${MOD}+0`);
  add('Вид', 'Масштаб 100%', zoomTo100, `${MOD}+1`);
  add('Вид', 'Приблизить', () => s.zoomBy(1.25), `${MOD}+=`);
  add('Вид', 'Отдалить', () => s.zoomBy(0.8), `${MOD}+−`);
  add('Вид', 'Центрировать на выбранном узле', centerOnFocus);
  add(
    'Вид',
    s.branchFocus ? 'Фокус-режим: выключить' : 'Фокус-режим: показать только эту ветку',
    () => (s.branchFocus ? s.exitBranchFocus() : s.enterBranchFocus()),
    `${ALT}+F`,
  );
  add('Вид', 'Показать до уровня 1', () => s.setExpandDepth(1));
  add('Вид', 'Показать до уровня 2', () => s.setExpandDepth(2));
  add('Вид', 'Показать до уровня 3', () => s.setExpandDepth(3));
  add('Вид', 'Развернуть все ветки', () => s.setExpandDepth(Infinity));
  add('Вид', 'Раскладка: вправо', () => s.setLayoutMode('right'));
  add('Вид', 'Раскладка: в обе стороны', () => s.setLayoutMode('both'));
  add('Вид', 'Раскладка: вниз', () => s.setLayoutMode('down'));
  add('Вид', 'Линии: кривые', () => set('edge', 'curve'));
  add('Вид', 'Линии: ломаные', () => set('edge', 'elbow'));
  add('Вид', 'Линии: прямые', () => set('edge', 'straight'));
  add('Вид', `Сетка: ${s.settings.grid ? 'скрыть' : 'показать'}`, () => set('grid', !s.settings.grid));
  add(
    'Вид',
    `Миникарта: ${s.settings.minimap ? 'скрыть' : 'показать'}`,
    () => set('minimap', !s.settings.minimap),
    `${ALT}+3`,
  );
  add('Вид', `Колесо мыши: ${s.settings.wheel === 'zoom' ? 'прокрутка' : 'масштаб'}`, () =>
    set('wheel', s.settings.wheel === 'zoom' ? 'pan' : 'zoom'),
  );
  add('Вид', `Тема: ${s.settings.theme === 'dark' ? 'светлая' : 'тёмная'}`, () =>
    set('theme', s.settings.theme === 'dark' ? 'light' : 'dark'),
  );
  add(
    'Вид',
    `Панель карт: ${s.settings.sidebar ? 'скрыть' : 'показать'}`,
    () => set('sidebar', !s.settings.sidebar),
    `${ALT}+1`,
  );
  add(
    'Вид',
    `Инспектор: ${s.settings.inspector ? 'скрыть' : 'показать'}`,
    () => set('inspector', !s.settings.inspector),
    `${ALT}+2`,
  );

  // Карта
  add('Карта', 'Новая карта', () => s.newDoc(), `${ALT}+N`);
  add('Карта', 'Дублировать карту', () => s.duplicateDoc(s.activeId));
  add('Карта', 'Удалить карту…', () => {
    const id = s.activeId;
    s.requestConfirm(`Удалить карту «${titleOf(doc)}»?`, () => s.deleteDoc(id));
  });
  add('Карта', 'Импортировать файл…', pickAndImport);
  add('Карта', 'Экспорт: PNG', () => void exportAs('png'));
  add('Карта', 'Экспорт: SVG', () => void exportAs('svg'));
  add('Карта', 'Экспорт: JSON', () => void exportAs('json'));
  add('Карта', 'Экспорт: Markdown', () => void exportAs('md'));
  add('Карта', 'Экспорт: OPML', () => void exportAs('opml'));
  add('Карта', 'Экспорт: текстовый список', () => void exportAs('txt'));
  add('Карта', 'Экспорт: резервная копия всех карт', () => void exportAs('json-all'));
  add('Карта', 'Копировать как Markdown', () => copyAs('md'));
  add('Карта', 'Копировать как текст', () => copyAs('txt'));

  // Правка и справка
  add('Правка', 'Отменить', () => s.undo(), `${MOD}+Z`);
  add('Правка', 'Повторить', () => s.redo(), `${MOD}+Shift+Z`);
  add('Справка', 'Горячие клавиши', () => s.setHelp(true), '?');
  add('Справка', 'Поиск по узлам', () => s.openPalette('nodes'), `${MOD}+F`);

  return out;
}
