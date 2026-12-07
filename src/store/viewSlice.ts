import { HOME, zoomAt, type View } from '../lib/view';
import type { Slice, ViewSlice } from './types';

let raf = 0;
export const cancelFly = () => cancelAnimationFrame(raf);

export interface ViewInit {
  views: Record<string, View>;
}

/** Камера холста: позиция/масштаб на карту, анимированный перелёт, зум колесом. */
export function createViewSlice(init: ViewInit): Slice<ViewSlice> {
  return (set, get) => ({
    views: init.views,
    viewport: { w: 0, h: 0 },

    setView: (v) => set((s) => ({ views: { ...s.views, [s.activeId]: v } })),
    flyTo: (to) => {
      cancelAnimationFrame(raf);
      const s = get();
      const from = s.views[s.activeId];
      if (!from) return get().setView(to);
      const t0 = performance.now();
      const D = 220;
      const step = (t: number) => {
        const p = Math.min(1, (t - t0) / D);
        const e = 1 - Math.pow(1 - p, 3);
        get().setView({
          x: from.x + (to.x - from.x) * e,
          y: from.y + (to.y - from.y) * e,
          k: from.k + (to.k - from.k) * e,
        });
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    },
    zoomBy: (factor) => {
      const s = get();
      const v = s.views[s.activeId] ?? HOME;
      get().flyTo(zoomAt(v, s.viewport.w / 2, s.viewport.h / 2, factor));
    },
    setViewport: (w, h) => {
      const v = get().viewport;
      if (v.w !== w || v.h !== h) set({ viewport: { w, h } });
    },
  });
}
