import { create } from 'zustand';
import { sampleDoc } from '../lib/sample';
import { attachAutosave, defaultSettings, load } from './persistence';
import { createClipboardSlice } from './clipboardSlice';
import { createDocsSlice } from './docsSlice';
import { createEditingSlice } from './editingSlice';
import { createHistorySlice } from './historySlice';
import { createLinksSlice } from './linksSlice';
import { createSelectionSlice } from './selectionSlice';
import { createUiSlice } from './uiSlice';
import { createViewSlice } from './viewSlice';
import type { Doc } from '../lib/model';
import type { State } from './types';

export { STORAGE_KEY } from './persistence';
export { cancelFly } from './viewSlice';
export type {
  Settings,
  Editing,
  Clip,
  PaletteMode,
  Hist,
  State,
  DocsSlice,
  HistorySlice,
  SelectionSlice,
  EditingSlice,
  LinksSlice,
  ClipboardSlice,
  ViewSlice,
  UiSlice,
} from './types';

const persisted = load();
const docsArr = persisted?.docs ?? [sampleDoc()];
const activeId = persisted?.activeId ?? docsArr[0].id;
const docs: Record<string, Doc> = {};
docsArr.forEach((d) => (docs[d.id] = d));
const order = docsArr.map((d) => d.id);
const settings = { ...defaultSettings(), ...(persisted?.settings ?? {}) };

/**
 * Один zustand-стор, собранный из слайсов (см. комментарий в ./types.ts).
 * Каждый `create...Slice(...)` — фабрика `StateCreator`, вызывается с теми
 * же (set, get, api), что и весь стор, поэтому методы разных слайсов видят
 * друг друга через `get()` в точности так же, как раньше, когда всё было
 * в одном объекте.
 */
export const useStore = create<State>((set, get, api) => ({
  ...createDocsSlice({ docs, order, activeId })(set, get, api),
  ...createHistorySlice()(set, get, api),
  ...createSelectionSlice({ root: docs[activeId].root })(set, get, api),
  ...createEditingSlice()(set, get, api),
  ...createLinksSlice()(set, get, api),
  ...createClipboardSlice()(set, get, api),
  ...createViewSlice({ views: persisted?.views ?? {} })(set, get, api),
  ...createUiSlice({ settings })(set, get, api),
}));

attachAutosave(useStore);
