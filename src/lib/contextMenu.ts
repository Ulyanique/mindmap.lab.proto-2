import { useStore } from '../store';
import { PALETTE } from './theme';
import { ALT, MOD } from './view';
import { centerOnFocus, copyAs, copyText, exportAs, fitToScreen, pickAndImport, zoomTo100 } from './io';
import { indentNode, outdentNode, shiftSibling, topLevel, type Shape, type Task } from './model';
import type { ContextMenuTarget } from '../store/types';

/**
 * Контекстное меню — не плоский список всех команд (это уже есть, Ctrl/⌘+K),
 * а то, что применимо именно здесь и сейчас: правый клик по узлу, по связи
 * или по пустому холсту даёт три разных дерева пунктов. Пункты, которые
 * ничего не изменят (нечего отменять, у узла нет потомков, буфер обмена
 * пуст, корень нельзя удалить/переместить), не показываются вовсе —
 * «постепенное раскрытие» через подменю (Цвет/Форма/Задача/Переместить/
 * Раскладка/Экспорт), а не одна длинная лента пунктов.
 */

export interface ActionItem {
  type: 'action';
  id: string;
  label: string;
  icon?: string;
  swatch?: string; // цветной кружок вместо иконки (палитра цвета ветки)
  keys?: string;
  danger?: boolean;
  checked?: boolean;
  disabled?: boolean;
  onRun: () => void;
}

export interface SubmenuItem {
  type: 'submenu';
  id: string;
  label: string;
  icon?: string;
  items: MenuNode[];
}

export type MenuNode = ActionItem | SubmenuItem | { type: 'separator' };

const sep = (): MenuNode => ({ type: 'separator' });

function action(id: string, label: string, onRun: () => void, extra: Partial<ActionItem> = {}): ActionItem {
  return { type: 'action', id, label, onRun, ...extra };
}

function submenu(id: string, label: string, items: MenuNode[], icon?: string): SubmenuItem {
  return { type: 'submenu', id, label, icon, items };
}

const SHAPES: { value: Shape; label: string }[] = [
  { value: 'auto', label: 'Авто' },
  { value: 'none', label: 'Без рамки' },
  { value: 'line', label: 'Подчёркивание' },
  { value: 'box', label: 'Рамка' },
  { value: 'fill', label: 'Заливка' },
];

const TASKS: { value: Task | undefined; label: string }[] = [
  { value: undefined, label: 'Нет' },
  { value: 'todo', label: 'В работе' },
  { value: 'done', label: 'Готово' },
];

function colorSubmenu(current: string | undefined, onPick: (c: string | undefined) => void): SubmenuItem {
  return submenu(
    'color',
    'Цвет',
    [
      action('color:none', 'По умолчанию', () => onPick(undefined), { checked: !current }),
      sep(),
      ...PALETTE.map((p) =>
        action(`color:${p.key}`, p.label, () => onPick(p.key), {
          swatch: p.light,
          checked: current === p.key,
        }),
      ),
    ],
    'palette',
  );
}

function shapeSubmenu(current: Shape | undefined, onPick: (s: Shape) => void): SubmenuItem {
  return submenu(
    'shape',
    'Форма',
    SHAPES.map((o) =>
      action(`shape:${o.value}`, o.label, () => onPick(o.value), {
        checked: (current ?? 'auto') === o.value,
      }),
    ),
    'shape',
  );
}

function taskSubmenu(current: Task | undefined, onPick: (t: Task | undefined) => void): SubmenuItem {
  return submenu(
    'task',
    'Задача',
    TASKS.map((o) =>
      action(`task:${String(o.value)}`, o.label, () => onPick(o.value), { checked: current === o.value }),
    ),
    'checkbox',
  );
}

function nodeMenu(id: string): MenuNode[] {
  const s0 = useStore.getState();
  const doc0 = s0.docs[s0.activeId];
  if (!doc0.nodes[id]) return [];
  // Правый клик/долгое нажатие по узлу вне текущего выделения выбирает его —
  // так действия меню (удалить, копировать, цвет…) применяются к тому узлу,
  // на котором открыто меню, а не к ранее выбранному. Если узел уже входит
  // в множественное выделение, оно сохраняется (меню покажет групповые пункты).
  if (!s0.sel.includes(id)) s0.select([id], id);
  const s = useStore.getState();
  const doc = s.docs[s.activeId];
  const node = doc.nodes[id];
  const isRoot = id === doc.root;
  const multi = s.sel.length > 1;
  const items: MenuNode[] = [];

  if (!multi) {
    items.push(action('edit', 'Редактировать текст', () => s.startEdit(id), { icon: 'edit', keys: 'F2' }));
    items.push(
      action('add-child', 'Добавить дочерний узел', () => s.addChild(), { icon: 'plus', keys: 'Tab' }),
    );
    if (!isRoot) {
      items.push(action('add-after', 'Добавить соседний снизу', () => s.addSibling(true), { keys: 'Enter' }));
      items.push(
        action('add-before', 'Добавить соседний сверху', () => s.addSibling(false), { keys: 'Shift+Enter' }),
      );
    }
    items.push(sep());

    const moveItems: MenuNode[] = [];
    if (outdentNode(doc, id))
      moveItems.push(action('outdent', 'Повысить уровень', () => s.outdent(), { keys: `${ALT}+←` }));
    if (indentNode(doc, id))
      moveItems.push(action('indent', 'Понизить уровень', () => s.indent(), { keys: `${ALT}+→` }));
    if (shiftSibling(doc, id, -1))
      moveItems.push(action('up', 'Выше среди соседних', () => s.moveSel(-1), { keys: `${ALT}+↑` }));
    if (shiftSibling(doc, id, 1))
      moveItems.push(action('down', 'Ниже среди соседних', () => s.moveSel(1), { keys: `${ALT}+↓` }));
    if (moveItems.length) {
      items.push(submenu('move', 'Переместить', moveItems, 'move'));
    }

    items.push(
      action('duplicate', 'Дублировать ветку', () => s.duplicate(), { icon: 'copy', keys: `${MOD}+D` }),
    );
    items.push(
      action('link', 'Связать с другим узлом', () => s.startLink(), { icon: 'link', keys: `${MOD}+L` }),
    );
    items.push(
      action(
        'focus',
        s.branchFocus === id ? 'Показать всю карту' : 'Показать только эту ветку',
        () => (s.branchFocus === id ? s.exitBranchFocus() : s.enterBranchFocus(id)),
        { icon: 'focus', keys: `${ALT}+F`, checked: s.branchFocus === id },
      ),
    );
    items.push(sep());
    if (node.children.length > 0) {
      items.push(
        action(
          'collapse',
          node.collapsed ? 'Развернуть ветку' : 'Свернуть ветку',
          () => s.toggleCollapse(id),
          { keys: 'Space' },
        ),
      );
      items.push(sep());
    }
  }

  items.push(colorSubmenu(node.color, (c) => s.setColor(c)));
  if (!multi) items.push(shapeSubmenu(node.shape, (sh) => s.setShape(sh)));
  items.push(taskSubmenu(node.task, (t) => s.setTask(t)));
  items.push(sep());

  items.push(
    action(
      'copy',
      'Копировать',
      () => {
        const t = s.copySel();
        if (t) void copyText(t, 'Скопировано');
      },
      { icon: 'copy', keys: `${MOD}+C` },
    ),
  );
  const canDelete = topLevel(doc, s.sel).some((i) => i !== doc.root);
  if (canDelete) {
    items.push(
      action(
        'cut',
        'Вырезать',
        () => {
          const t = s.cutSel();
          if (t) void copyText(t, 'Вырезано');
        },
        { keys: `${MOD}+X` },
      ),
    );
  }
  if (s.clip) {
    items.push(action('paste', 'Вставить', () => s.paste(s.clip!.text), { keys: `${MOD}+V` }));
  }

  if (canDelete) {
    items.push(sep());
    items.push(
      action('delete', multi ? 'Удалить выбранное' : 'Удалить ветку', () => s.deleteSel(), {
        icon: 'trash',
        keys: 'Del',
        danger: true,
      }),
    );
  }

  return items;
}

function linkMenu(id: string): MenuNode[] {
  const s = useStore.getState();
  const doc = s.docs[s.activeId];
  const link = doc.links.find((l) => l.id === id);
  if (!link) return [];
  if (s.selLink !== id) s.selectLink(id);
  return [action('delete-link', 'Удалить связь', () => s.deleteLink(id), { icon: 'trash', danger: true })];
}

function canvasMenu(): MenuNode[] {
  const s = useStore.getState();
  const doc = s.docs[s.activeId];
  const canUndo = !!s.history[s.activeId]?.past.length;
  const canRedo = !!s.history[s.activeId]?.future.length;
  const items: MenuNode[] = [];

  if (s.clip) items.push(action('paste', 'Вставить', () => s.paste(s.clip!.text), { keys: `${MOD}+V` }));
  items.push(action('select-all', 'Выделить всё', () => s.selectAll(), { keys: `${MOD}+A` }));
  if (s.branchFocus) {
    items.push(
      action('unfocus', 'Показать всю карту', () => s.exitBranchFocus(), { icon: 'focus', keys: 'Esc' }),
    );
  }
  items.push(sep());
  items.push(action('fit', 'Вписать в экран', fitToScreen, { icon: 'fit', keys: `${MOD}+0` }));
  items.push(action('zoom-100', 'Масштаб 100%', zoomTo100, { keys: `${MOD}+1` }));
  if (s.focus) items.push(action('center', 'Центрировать на выбранном', centerOnFocus));
  items.push(
    submenu(
      'layout',
      'Раскладка',
      [
        action('layout:right', 'Вправо', () => s.setLayoutMode('right'), {
          icon: 'right',
          checked: doc.layout === 'right',
        }),
        action('layout:both', 'В обе стороны', () => s.setLayoutMode('both'), {
          icon: 'both',
          checked: doc.layout === 'both',
        }),
        action('layout:down', 'Вниз', () => s.setLayoutMode('down'), {
          icon: 'down',
          checked: doc.layout === 'down',
        }),
      ],
      'map',
    ),
  );
  items.push(sep());
  items.push(action('new-doc', 'Новая карта', () => s.newDoc(), { icon: 'plus', keys: `${ALT}+N` }));
  items.push(action('import', 'Импортировать файл…', pickAndImport, { icon: 'upload' }));
  items.push(
    submenu(
      'export',
      'Экспорт',
      [
        action('export:png', 'PNG', () => void exportAs('png')),
        action('export:svg', 'SVG', () => void exportAs('svg')),
        action('export:json', 'JSON', () => void exportAs('json')),
        action('export:md', 'Markdown', () => void exportAs('md')),
        action('export:opml', 'OPML', () => void exportAs('opml')),
        action('export:txt', 'Текстовый список', () => void exportAs('txt')),
        sep(),
        action('export:copy-md', 'Копировать как Markdown', () => copyAs('md')),
        action('export:copy-txt', 'Копировать как текст', () => copyAs('txt')),
        sep(),
        action('export:all', 'Резервная копия всех карт', () => void exportAs('json-all')),
      ],
      'download',
    ),
  );
  items.push(sep());
  items.push(
    action('undo', 'Отменить', () => s.undo(), { icon: 'undo', keys: `${MOD}+Z`, disabled: !canUndo }),
  );
  items.push(
    action('redo', 'Повторить', () => s.redo(), { icon: 'redo', keys: `${MOD}+Shift+Z`, disabled: !canRedo }),
  );
  items.push(sep());
  items.push(action('help', 'Горячие клавиши', () => s.setHelp(true), { icon: 'help', keys: '?' }));

  return items;
}

export function buildContextMenu(target: ContextMenuTarget): MenuNode[] {
  if (target.kind === 'node') return nodeMenu(target.id);
  if (target.kind === 'link') return linkMenu(target.id);
  return canvasMenu();
}
