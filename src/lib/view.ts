export interface View {
  x: number;
  y: number;
  k: number;
}

export const HOME: View = { x: 0, y: 0, k: 1 };
export const MIN_K = 0.08;
export const MAX_K = 4;

export const clampK = (k: number) => Math.max(MIN_K, Math.min(MAX_K, k));

export function fitView(
  bounds: { x: number; y: number; w: number; h: number },
  vp: { w: number; h: number },
  maxK = 1.1,
  pad = 64,
): View {
  pad = Math.min(pad, Math.min(vp.w, vp.h) * 0.08);
  const k = clampK(
    Math.min(maxK, (vp.w - pad * 2) / Math.max(1, bounds.w), (vp.h - pad * 2) / Math.max(1, bounds.h)),
  );
  return {
    k,
    x: vp.w / 2 - (bounds.x + bounds.w / 2) * k,
    y: vp.h / 2 - (bounds.y + bounds.h / 2) * k,
  };
}

export function zoomAt(v: View, px: number, py: number, factor: number): View {
  const k = clampK(v.k * factor);
  const f = k / v.k;
  return { k, x: px - (px - v.x) * f, y: py - (py - v.y) * f };
}

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const MOD = isMac ? '⌘' : 'Ctrl';
export const ALT = isMac ? '⌥' : 'Alt';
