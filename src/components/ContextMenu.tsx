import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { buildContextMenu, type MenuNode } from '../lib/contextMenu';
import { cn } from '../utils/cn';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { Icon, type IconName } from './Icon';

const MENU_W = 236;

/** Зажимает левый верхний угол меню шириной/высотой w×h внутри окна с отступом m. */
function clamp(x: number, y: number, w: number, h: number, m = 6) {
  const cx = Math.min(Math.max(x, m), Math.max(m, window.innerWidth - w - m));
  const cy = Math.min(Math.max(y, m), Math.max(m, window.innerHeight - h - m));
  return { x: cx, y: cy };
}

function MenuList({ items, onDone, depth }: { items: MenuNode[]; onDone: () => void; depth: number }) {
  const [openSub, setOpenSub] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={ref}
      role="menu"
      className="w-[236px] border border-ink bg-paper py-1 text-[12px] shadow-[2px_2px_0_0_var(--tw-shadow-color)] shadow-ink/10"
      onMouseDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((it, i) => {
        if (it.type === 'separator') return <div key={'sep' + i} className="my-1 border-t border-line" />;
        if (it.type === 'submenu') {
          const open = openSub === it.id;
          return (
            <div key={it.id} className="relative">
              <button
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={() => setOpenSub(open ? null : it.id)}
                onMouseEnter={() => setOpenSub(it.id)}
                className={cn(
                  'flex h-8 w-full items-center gap-2.5 px-3 text-left',
                  open ? 'bg-ink text-paper' : 'text-ink hover:bg-ink hover:text-paper',
                )}
              >
                {it.icon && <Icon name={it.icon as IconName} size={14} />}
                <span className="flex-1 truncate">{it.label}</span>
                <Icon name="chevron" size={12} />
              </button>
              {open && (
                <div className="absolute top-0 left-full z-10 pl-1">
                  <MenuList items={it.items} onDone={onDone} depth={depth + 1} />
                </div>
              )}
            </div>
          );
        }
        return (
          <button
            key={it.id}
            type="button"
            role="menuitem"
            disabled={it.disabled}
            onClick={() => {
              if (it.disabled) return;
              it.onRun();
              onDone();
            }}
            className={cn(
              'flex h-8 w-full items-center gap-2.5 px-3 text-left',
              it.disabled
                ? 'cursor-default text-mute/50'
                : it.danger
                  ? 'text-ink hover:bg-red-600 hover:text-white'
                  : 'text-ink hover:bg-ink hover:text-paper',
            )}
          >
            {it.swatch ? (
              <span
                className="h-3 w-3 shrink-0 rounded-full border border-ink/30"
                style={{ background: it.swatch }}
              />
            ) : it.icon ? (
              <Icon name={it.icon as IconName} size={14} />
            ) : (
              <span className="w-[14px] shrink-0" />
            )}
            <span className="flex-1 truncate">{it.label}</span>
            {it.checked && <Icon name="check" size={12} />}
            {it.keys && !it.checked && <span className="shrink-0 text-[10px] text-mute">{it.keys}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function ContextMenu() {
  const menu = useStore((s) => s.contextMenu);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const outerRef = useRef<HTMLDivElement>(null);
  const close = () => useStore.getState().closeContextMenu();
  useFocusTrap(outerRef, !!menu);

  // Повторно считаем пункты при каждом открытии/изменении состояния документа,
  // чтобы список отражал актуальный контекст (выбор, буфер обмена, история).
  const items = menu ? buildContextMenu(menu.target) : [];

  useLayoutEffect(() => {
    if (!menu) {
      setPos(null);
      return;
    }
    const h = outerRef.current?.offsetHeight ?? 40 * Math.min(items.length, 10);
    setPos(clamp(menu.x, menu.y, MENU_W, h));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menu?.x, menu?.y, menu?.target]);

  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu]);

  if (!menu || items.length === 0) return null;

  return (
    <div
      className="fixed inset-0 z-50"
      onMouseDown={close}
      onContextMenu={(e) => {
        e.preventDefault();
        close();
      }}
      onWheel={close}
    >
      <div
        ref={outerRef}
        className="absolute"
        style={{ left: pos?.x ?? menu.x, top: pos?.y ?? menu.y, visibility: pos ? 'visible' : 'hidden' }}
      >
        <MenuList items={items} onDone={close} depth={0} />
      </div>
    </div>
  );
}
