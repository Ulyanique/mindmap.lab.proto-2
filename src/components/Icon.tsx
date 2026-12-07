import type { LucideIcon } from 'lucide-react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowRight,
  Check,
  ChevronRight,
  CircleHelp,
  Command,
  Copy,
  Download,
  Expand,
  Focus,
  Grid3x3,
  Link2,
  Map,
  Minus,
  Moon,
  Move,
  Network,
  PanelLeft,
  PanelRight,
  Palette,
  Pencil,
  Plus,
  Redo2,
  Search,
  Shapes,
  SquareCheck,
  Sun,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';

// Карта «имя из редактора» → компонент lucide-react. Имена ключей — часть
// публичного API (используются как строковые id в lib/contextMenu.ts,
// MobileDock.tsx и т. п.), сами компоненты можно менять на другие из lucide
// без правок в остальном коде.
const ICONS: Record<string, LucideIcon> = {
  sidebar: PanelLeft,
  inspector: PanelRight,
  undo: Undo2,
  redo: Redo2,
  search: Search,
  sun: Sun,
  moon: Moon,
  help: CircleHelp,
  plus: Plus,
  minus: Minus,
  x: X,
  trash: Trash2,
  copy: Copy,
  fit: Expand,
  right: ArrowRight,
  both: ArrowLeftRight,
  down: ArrowDown,
  download: Download,
  upload: Upload,
  link: Link2,
  chevron: ChevronRight,
  check: Check,
  map: Network,
  command: Command,
  grid: Grid3x3,
  minimap: Map,
  edit: Pencil,
  palette: Palette,
  shape: Shapes,
  focus: Focus,
  checkbox: SquareCheck,
  move: Move,
};

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  const Lucide = ICONS[name];
  return <Lucide size={size} strokeWidth={1.75} aria-hidden className="shrink-0" />;
}
