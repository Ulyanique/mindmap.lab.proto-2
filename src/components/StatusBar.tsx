import { useStore } from '../store';
import { pathTo } from '../lib/model';
import { HOME } from '../lib/view';
import { fitToScreen, zoomTo100 } from '../lib/io';
import { Icon } from './Icon';
import { Btn } from './ui';

export function StatusBar() {
  const doc = useStore((s) => s.docs[s.activeId]);
  const focus = useStore((s) => s.focus);
  const sel = useStore((s) => s.sel);
  const view = useStore((s) => s.views[s.activeId]) ?? HOME;
  const minimap = useStore((s) => s.settings.minimap);
  const set = useStore((s) => s.setSetting);
  const zoomBy = useStore((s) => s.zoomBy);
  const select = useStore((s) => s.select);
  const branchFocus = useStore((s) => s.branchFocus);
  const exitBranchFocus = useStore((s) => s.exitBranchFocus);

  const path = focus && doc.nodes[focus] ? pathTo(doc, focus) : [];
  const count = Object.keys(doc.nodes).length;
  const tasks = Object.values(doc.nodes).filter((n) => n.task);
  const done = tasks.filter((n) => n.task === 'done').length;

  return (
    <footer className="flex min-h-7 coarse:min-h-12 shrink-0 items-center gap-3 border-t border-line pr-1 pl-3 text-[10px] text-mute [padding-bottom:env(safe-area-inset-bottom)]">
      <nav className="flex min-w-0 flex-1 items-center overflow-hidden whitespace-nowrap">
        {path.map((id, i) => (
          <span key={id} className="flex min-w-0 items-center">
            {i > 0 && <span className="px-1.5 opacity-50">/</span>}
            <button
              type="button"
              onClick={() => select([id])}
              className={`max-w-[160px] truncate hover:text-ink ${i === path.length - 1 ? 'text-ink' : ''}`}
            >
              {doc.nodes[id].text.replace(/\s+/g, ' ') || '…'}
            </button>
          </span>
        ))}
        {sel.length > 1 && <span className="pl-3">выбрано: {sel.length}</span>}
      </nav>
      {branchFocus && doc.nodes[branchFocus] && (
        <button
          type="button"
          title="Выйти из фокус-режима (Esc)"
          onClick={exitBranchFocus}
          className="flex shrink-0 items-center gap-1 rounded border border-line px-1.5 py-0.5 text-ink hover:bg-hover"
        >
          <Icon name="focus" size={11} />
          Только ветка
        </button>
      )}
      <span className="hidden shrink-0 sm:inline">
        узлов: {count}
        {doc.links.length > 0 && ` · связей: ${doc.links.length}`}
        {tasks.length > 0 && ` · задач: ${done}/${tasks.length}`}
      </span>
      <div className="flex shrink-0 items-center">
        <Btn title="Отдалить" onClick={() => zoomBy(0.8)} className="h-6 min-w-6 coarse:h-10 coarse:min-w-10">
          <Icon name="minus" size={12} />
        </Btn>
        <button
          type="button"
          title="Масштаб 100%"
          onClick={zoomTo100}
          className="h-6 w-11 coarse:h-10 coarse:w-14 text-center text-[10px] coarse:text-xs text-ink hover:bg-hover"
        >
          {Math.round(view.k * 100)}%
        </button>
        <Btn
          title="Приблизить"
          onClick={() => zoomBy(1.25)}
          className="h-6 min-w-6 coarse:h-10 coarse:min-w-10"
        >
          <Icon name="plus" size={12} />
        </Btn>
        <Btn
          title="Вписать в экран"
          onClick={fitToScreen}
          className="h-6 min-w-6 coarse:h-10 coarse:min-w-10"
        >
          <Icon name="fit" size={13} />
        </Btn>
        <Btn
          title="Миникарта"
          active={minimap}
          onClick={() => set('minimap', !minimap)}
          className="h-6 min-w-6 coarse:h-10 coarse:min-w-10"
        >
          <Icon name="minimap" size={13} />
        </Btn>
      </div>
    </footer>
  );
}
