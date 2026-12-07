import type { StateCreator } from 'zustand';
import { type Doc, type LayoutMode, type MNode, type Shape, type Task, type Tree } from '../lib/model';
import { type ThemeName } from '../lib/theme';
import { type Drop, type EdgeStyle } from '../lib/layout';
import { type View } from '../lib/view';

/**
 * Состояние разбито на слайсы (по одному файлу на домен: документы, история,
 * выбор, правка, связи, буфер обмена, вид, интерфейс) — см. store/index.ts.
 * Это чисто организационное разделение: все слайсы работают с одним и тем же
 * zustand-стором через общие `set`/`get`, поэтому методы одного слайса
 * свободно вызывают методы другого (как и раньше, когда всё было в одном
 * файле). Экспортируемое поведение (`useStore`, `STORAGE_KEY`, `cancelFly`)
 * не изменилось.
 */

export interface Settings {
  theme: ThemeName;
  edge: EdgeStyle;
  grid: boolean;
  wheel: 'zoom' | 'pan';
  sidebar: boolean;
  inspector: boolean;
  minimap: boolean;
}

export interface Editing {
  id: string;
  draft: string;
  base: Doc;
  isNew: boolean;
  caret: 'all' | 'end';
}

export interface Clip {
  trees: Tree[];
  text: string;
}

export type PaletteMode = 'all' | 'nodes' | null;

/** Что именно было нажато правой кнопкой/долгим тапом — контекст для меню. */
export type ContextMenuTarget =
  { kind: 'node'; id: string } | { kind: 'link'; id: string } | { kind: 'canvas' };

export interface ContextMenuState {
  x: number;
  y: number;
  target: ContextMenuTarget;
}

/**
 * Единый модальный диалог подтверждения для деструктивных действий без
 * постоянного якоря в интерфейсе (например, команда «Удалить карту…» из
 * палитры Ctrl/⌘+K) — замена блокирующему `window.confirm`. Для действий
 * с якорем (кнопка в списке) предпочтительнее вооружаемая кнопка-таймер
 * (см. `useArmedConfirm`) — она не прерывает поток работы модалкой.
 */
export interface ConfirmState {
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}

export interface Hist {
  past: Doc[];
  future: Doc[];
}

export interface Persisted {
  docs: Doc[];
  activeId: string;
  views: Record<string, View>;
  settings: Partial<Settings>;
  /** Версия формата (см. `lib/schema.ts`) — пишется при сохранении, читается `load()`. */
  schema?: number;
}

export interface DocsSlice {
  docs: Record<string, Doc>;
  order: string[];
  activeId: string;

  newDoc: () => void;
  openDoc: (id: string) => void;
  deleteDoc: (id: string) => void;
  duplicateDoc: (id: string) => void;
  importDocs: (docs: Doc[]) => void;
}

export interface HistorySlice {
  history: Record<string, Hist>;
  undo: () => void;
  redo: () => void;
}

export interface SelectionSlice {
  sel: string[];
  focus: string | null;
  selLink: string | null;

  select: (ids: string[], focus?: string) => void;
  toggleSelect: (id: string) => void;
  selectLink: (id: string) => void;
  selectAll: () => void;
}

export interface EditingSlice {
  editing: Editing | null;

  startNew: (parentId: string, index?: number) => void;
  addChild: () => void;
  addSibling: (after?: boolean) => void;
  startEdit: (id?: string, initial?: string) => void;
  setDraft: (text: string) => void;
  commitEdit: (follow?: 'child' | 'sibling') => void;
  cancelEdit: () => void;
  deleteSel: () => void;
  duplicate: () => void;
  patch: (patch: Partial<MNode>, ids?: string[]) => void;
  setColor: (color: string | undefined) => void;
  setShape: (shape: Shape) => void;
  setTask: (task: Task | undefined) => void;
  cycleTask: () => void;
  toggleDone: (id: string) => void;
  toggleCollapse: (id?: string) => void;
  setExpandDepth: (n: number) => void;
  reveal: (id: string) => void;
  moveSel: (delta: -1 | 1) => void;
  indent: () => void;
  outdent: () => void;
  dropNodes: (ids: string[], drop: Drop) => void;
  setLayoutMode: (m: LayoutMode) => void;
}

export interface LinksSlice {
  linkFrom: string | null;

  startLink: () => void;
  cancelLink: () => void;
  finishLink: (target: string) => void;
  deleteLink: (id: string) => void;
}

export interface ClipboardSlice {
  clip: Clip | null;

  copySel: () => string;
  cutSel: () => string;
  paste: (text: string) => void;
}

export interface ViewSlice {
  views: Record<string, View>;
  viewport: { w: number; h: number };

  setView: (v: View) => void;
  flyTo: (v: View) => void;
  zoomBy: (factor: number) => void;
  setViewport: (w: number, h: number) => void;
}

export interface UiSlice {
  settings: Settings;
  palette: PaletteMode;
  help: boolean;
  toast: { id: number; text: string } | null;
  contextMenu: ContextMenuState | null;
  confirm: ConfirmState | null;
  /** Узел, на котором включён фокус-режим («показать только эту ветку»); `null` — выключен. */
  branchFocus: string | null;

  setSetting: <K extends keyof Settings>(k: K, v: Settings[K]) => void;
  openPalette: (m: PaletteMode) => void;
  setHelp: (v: boolean) => void;
  notify: (text: string) => void;
  openContextMenu: (x: number, y: number, target: ContextMenuTarget) => void;
  closeContextMenu: () => void;
  /** Включает фокус-режим на `id` (по умолчанию — текущий `focus`); без цели — no-op. */
  enterBranchFocus: (id?: string) => void;
  /** Выключает фокус-режим (Escape или клик по пустому холсту). */
  exitBranchFocus: () => void;
  /** Открывает единый диалог подтверждения; `onConfirm` выполняется только по явному согласию. */
  requestConfirm: (
    message: string,
    onConfirm: () => void,
    opts?: Partial<Omit<ConfirmState, 'message' | 'onConfirm'>>,
  ) => void;
  /** `true` — выполнить `onConfirm` и закрыть; `false` — просто закрыть. */
  resolveConfirm: (ok: boolean) => void;
}

export type State = DocsSlice &
  HistorySlice &
  SelectionSlice &
  EditingSlice &
  LinksSlice &
  ClipboardSlice &
  ViewSlice &
  UiSlice;

/** Обычный тип создателя слайса в комбинированном сторе (см. zustand "slices pattern"). */
export type Slice<T> = StateCreator<State, [], [], T>;
