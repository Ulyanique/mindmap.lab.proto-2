import { makeNotify } from './helpers';
import type { Settings, Slice, UiSlice } from './types';

export interface UiInit {
  settings: Settings;
}

/** Настройки интерфейса, палитра команд, справка, тосты. */
export function createUiSlice(init: UiInit): Slice<UiSlice> {
  return (set) => ({
    settings: init.settings,
    palette: null,
    help: false,
    toast: null,
    contextMenu: null,

    setSetting: (k, v) => set((s) => ({ settings: { ...s.settings, [k]: v } })),
    openPalette: (m) => set({ palette: m }),
    setHelp: (v) => set({ help: v }),
    notify: makeNotify(set),
    openContextMenu: (x, y, target) => set({ contextMenu: { x, y, target } }),
    closeContextMenu: () => set({ contextMenu: null }),
  });
}
