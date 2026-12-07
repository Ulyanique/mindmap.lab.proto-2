import { sanitizeDoc, type Doc } from '../lib/model';
import { CURRENT_SCHEMA, migrate } from '../lib/schema';
import type { Persisted, Settings, State } from './types';
import type { StoreApi } from 'zustand';

const KEY = 'mindmap:v1';
export const STORAGE_KEY = KEY;

export function load(): Persisted | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const p = migrate(JSON.parse(raw));
    const docs = (Array.isArray(p.docs) ? p.docs : []).map(sanitizeDoc).filter(Boolean) as Doc[];
    if (!docs.length) return null;
    return {
      docs,
      activeId: docs.some((d) => d.id === p.activeId) ? (p.activeId as string) : docs[0].id,
      views: p.views && typeof p.views === 'object' ? (p.views as Persisted['views']) : {},
      settings: p.settings && typeof p.settings === 'object' ? (p.settings as Partial<Settings>) : {},
    };
  } catch {
    return null;
  }
}

export const defaultSettings = (): Settings => ({
  theme: window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  edge: 'curve',
  grid: true,
  wheel: 'zoom',
  sidebar: window.innerWidth >= 1100,
  inspector: false,
  minimap: false,
});

let saveFailed = false;

function save(store: StoreApi<State>) {
  const s = store.getState();
  try {
    const data: Persisted = {
      schema: CURRENT_SCHEMA,
      docs: s.order.map((id) => s.docs[id]),
      activeId: s.activeId,
      views: s.views,
      settings: s.settings,
    };
    localStorage.setItem(KEY, JSON.stringify(data));
    saveFailed = false;
  } catch (e) {
    // хранилище переполнено (лимит ~5 МБ) или недоступно (приватный режим)
    // флаг живёт в памяти: запись флага в localStorage при квоте тоже упадёт
    if (!saveFailed) {
      saveFailed = true;
      store.getState().notify('Не удалось сохранить: хранилище переполнено');
    }
    console.warn('mindmap: save failed', e);
  }
}

/** Автосохранение в localStorage: дебаунс на изменение + сохранение перед уходом со страницы. */
export function attachAutosave(store: StoreApi<State>) {
  let saveTimer: number | undefined;
  store.subscribe((s, p) => {
    if (
      s.docs === p.docs &&
      s.order === p.order &&
      s.activeId === p.activeId &&
      s.views === p.views &&
      s.settings === p.settings
    )
      return;
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => save(store), 400);
  });
  window.addEventListener('pagehide', () => save(store));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') save(store);
  });
}
