export type ThemeName = 'light' | 'dark';

export interface Theme {
  paper: string;
  ink: string;
  mute: string;
  edge: string;
  faint: string;
}

export const THEMES: Record<ThemeName, Theme> = {
  light: { paper: '#ffffff', ink: '#0a0a0a', mute: '#737373', edge: '#a8a8a8', faint: '#dcdcdc' },
  dark: { paper: '#0a0a0a', ink: '#f2f2f2', mute: '#8c8c8c', edge: '#5a5a5a', faint: '#2a2a2a' },
};

export interface PaletteColor {
  key: string;
  label: string;
  light: string;
  dark: string;
}

export const PALETTE: PaletteColor[] = [
  { key: 'red', label: 'Красный', light: '#c42b1c', dark: '#ff6e60' },
  { key: 'orange', label: 'Оранжевый', light: '#b85c00', dark: '#ff9d3d' },
  { key: 'green', label: 'Зелёный', light: '#17803d', dark: '#4fd484' },
  { key: 'blue', label: 'Синий', light: '#1f4fd8', dark: '#78a2ff' },
  { key: 'violet', label: 'Фиолетовый', light: '#6d32d1', dark: '#b996f7' },
  { key: 'gray', label: 'Серый', light: '#6b6b6b', dark: '#a6a6a6' },
];

export function colorOf(key: string | undefined, theme: ThemeName): string | undefined {
  if (!key) return undefined;
  const c = PALETTE.find((p) => p.key === key);
  return c ? c[theme] : undefined;
}

export const FONT_NODE =
  '"Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
export const FONT_UI =
  'ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, "Liberation Mono", monospace';
