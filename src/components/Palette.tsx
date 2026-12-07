import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { getCommands } from '../lib/commands';
import { centerOnFocus } from '../lib/io';
import { descendants, pathTo } from '../lib/model';
import { cn } from '../utils/cn';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { Icon } from './Icon';

interface Item {
  key: string;
  group: string;
  label: string;
  hint?: string;
  run: () => void;
}

export function Palette() {
  const mode = useStore((s) => s.palette);
  const doc = useStore((s) => s.docs[s.activeId]);
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(panelRef, mode !== null);
  const cmds = useMemo(() => (mode === 'all' ? getCommands() : []), [mode]);

  const items = useMemo<Item[]>(() => {
    const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
    const match = (s: string) => tokens.every((t) => s.includes(t));
    const out: Item[] = [];
    for (const c of cmds) {
      if (match((c.group + ' ' + c.label).toLowerCase()))
        out.push({ key: c.id, group: c.group, label: c.label, hint: c.keys, run: c.run });
    }
    if (mode === 'nodes' || tokens.length) {
      let n = 0;
      for (const id of descendants(doc, doc.root)) {
        const node = doc.nodes[id];
        if (tokens.length && !match((node.text + ' ' + (node.note ?? '')).toLowerCase())) continue;
        const p = pathTo(doc, id).slice(0, -1);
        out.push({
          key: 'n:' + id,
          group: 'Узлы',
          label: node.text.replace(/\s+/g, ' ') || '…',
          hint: p.length
            ? p
                .map((x) => doc.nodes[x].text.replace(/\s+/g, ' '))
                .slice(-2)
                .join(' / ')
            : undefined,
          run: () => {
            useStore.getState().reveal(id);
            setTimeout(centerOnFocus, 30);
          },
        });
        if (++n >= 60) break;
      }
    }
    return out;
  }, [q, cmds, doc, mode]);

  useEffect(() => setIdx(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [idx, items]);

  if (!mode) return null;

  const close = () => useStore.getState().openPalette(null);
  const run = (it: Item | undefined) => {
    if (!it) return;
    close();
    setTimeout(it.run, 0);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-paper/70 px-3 pt-[12vh]"
      onMouseDown={close}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'all' ? 'Палитра команд' : 'Поиск по узлам'}
        className="w-[580px] max-w-full border border-ink bg-paper"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Icon name={mode === 'all' ? 'command' : 'search'} size={14} />
          <input
            value={q}
            spellCheck={false}
            onChange={(e) => setQ(e.target.value)}
            placeholder={mode === 'all' ? 'Команда или узел…' : 'Найти узел…'}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setIdx((i) => Math.min(items.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                run(items[idx]);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                close();
              } else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
                e.preventDefault();
                close();
              }
            }}
            className="h-11 min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-mute"
          />
        </div>

        <ul ref={listRef} className="max-h-[52vh] overflow-y-auto">
          {items.length === 0 && <li className="px-4 py-6 text-center text-mute">Ничего не найдено</li>}
          {items.map((it, i) => (
            <li key={it.key}>
              {(i === 0 || items[i - 1].group !== it.group) && (
                <div className="px-4 pt-3 pb-1 text-[10px] tracking-[0.16em] text-mute uppercase">
                  {it.group}
                </div>
              )}
              <button
                type="button"
                data-active={i === idx}
                onMouseMove={() => setIdx(i)}
                onClick={() => run(it)}
                className={cn(
                  'flex h-8 w-full items-center justify-between gap-4 px-4 text-left text-xs',
                  i === idx ? 'bg-ink text-paper' : 'text-ink',
                )}
              >
                <span className="truncate">{it.label}</span>
                {it.hint && (
                  <span className={cn('shrink-0 text-[10px]', i === idx ? 'opacity-70' : 'text-mute')}>
                    {it.hint}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>

        <div className="flex justify-between border-t border-line px-4 py-1.5 text-[10px] text-mute">
          <span>↑↓ выбор · Enter выполнить</span>
          <span>Esc закрыть</span>
        </div>
      </div>
    </div>
  );
}
