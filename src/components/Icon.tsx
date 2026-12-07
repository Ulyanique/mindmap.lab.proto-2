const PATHS: Record<string, string[]> = {
  sidebar: ['M3 3h18v18H3z', 'M9 3v18'],
  inspector: ['M3 3h18v18H3z', 'M15 3v18'],
  undo: ['M3 7v6h6', 'M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13'],
  redo: ['M21 7v6h-6', 'M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13'],
  search: ['M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'M21 21l-4.3-4.3'],
  sun: [
    'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    'M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4',
  ],
  moon: ['M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z'],
  help: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3', 'M12 17h.01'],
  plus: ['M12 5v14M5 12h14'],
  minus: ['M5 12h14'],
  x: ['M18 6L6 18M6 6l12 12'],
  trash: ['M3 6h18', 'M8 6V4h8v2', 'M19 6l-1 14H6L5 6'],
  copy: ['M9 9h12v12H9z', 'M5 15H3V3h12v2'],
  fit: ['M8 3H3v5M21 8V3h-5M3 16v5h5M16 21h5v-5'],
  right: ['M4 12h5', 'M9 12c3 0 3-6 7-6h4', 'M9 12c3 0 3 6 7 6h4', 'M2 10h2v4H2z'],
  both: [
    'M10 12c-3 0-3-6-7-6',
    'M10 12c-3 0-3 6-7 6',
    'M14 12c3 0 3-6 7-6',
    'M14 12c3 0 3 6 7 6',
    'M10 10h4v4h-4z',
  ],
  down: ['M12 4v5', 'M12 9c0 3-6 3-6 7v4', 'M12 9c0 3 6 3 6 7v4', 'M10 2h4v2h-4z'],
  download: ['M12 3v12', 'M7 10l5 5 5-5', 'M5 21h14'],
  upload: ['M12 15V3', 'M7 8l5-5 5 5', 'M5 21h14'],
  link: [
    'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7',
    'M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  ],
  chevron: ['M9 18l6-6-6-6'],
  check: ['M20 6L9 17l-5-5'],
  map: ['M14 2H6v20h12V8z', 'M14 2v6h6'],
  command: ['M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3'],
  grid: ['M4 4h.01M12 4h.01M20 4h.01M4 12h.01M12 12h.01M20 12h.01M4 20h.01M12 20h.01M20 20h.01'],
  minimap: ['M3 3h18v18H3z', 'M12 12h9v9h-9z'],
  edit: ['M3 21l4-1 11-11-3-3L4 17z', 'M14 4l3 3'],
  palette: [
    'M12 3a9 9 0 1 0 0 18c1.2 0 2-.9 2-2 0-.5-.2-1-.5-1.4-.3-.4-.5-.9-.5-1.4 0-1.1.9-2 2-2H16a4 4 0 0 0 4-4 9 9 0 0 0-8-7.2z',
    'M7.5 10.5h.01',
    'M10.5 7.5h.01',
    'M14.5 8h.01',
  ],
  shape: ['M12 3l9 9-9 9-9-9z'],
  focus: ['M12 2v4', 'M12 18v4', 'M2 12h4', 'M18 12h4', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'],
  checkbox: ['M4 4h16v16H4z', 'M8 12.5l2.5 2.5L16 9'],
  move: [
    'M12 3v18',
    'M3 12h18',
    'M12 3l-2.5 2.5M12 3l2.5 2.5',
    'M12 21l-2.5-2.5M12 21l2.5-2.5',
    'M3 12l2.5-2.5M3 12l2.5 2.5',
    'M21 12l-2.5-2.5M21 12l2.5 2.5',
  ],
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden
      className="shrink-0"
    >
      {PATHS[name].map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}
