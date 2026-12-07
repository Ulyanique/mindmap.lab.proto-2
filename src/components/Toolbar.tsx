import { useStore } from '../store';
import { titleOf } from '../lib/model';
import { ALT, MOD } from '../lib/view';
import { Icon } from './Icon';
import { Btn, Sep } from './ui';

export function Toolbar() {
  const settings = useStore((s) => s.settings);
  const doc = useStore((s) => s.docs[s.activeId]);
  const canUndo = useStore((s) => !!s.history[s.activeId]?.past.length);
  const canRedo = useStore((s) => !!s.history[s.activeId]?.future.length);
  const set = useStore((s) => s.setSetting);
  const s = useStore.getState;

  return (
    <header className="flex min-h-10 coarse:min-h-14 shrink-0 items-center gap-0.5 border-b border-line px-2 [padding-top:env(safe-area-inset-top)]">
      <Btn
        title={`Карты (${ALT}+1)`}
        active={settings.sidebar}
        onClick={() => set('sidebar', !settings.sidebar)}
      >
        <Icon name="sidebar" />
      </Btn>
      <span className="hidden px-2 text-[11px] font-semibold tracking-[0.24em] uppercase sm:inline">
        mindmap
      </span>
      <Sep />
      <button
        type="button"
        title="Переименовать карту"
        onClick={() => s().startEdit(doc.root)}
        className="min-w-0 truncate px-2 py-1 text-xs text-mute hover:text-ink"
      >
        {titleOf(doc)}
      </button>

      <div className="flex-1" />

      <div className="hidden items-center md:flex">
        <Btn
          title="Раскладка: вправо"
          active={doc.layout === 'right'}
          onClick={() => s().setLayoutMode('right')}
        >
          <Icon name="right" />
        </Btn>
        <Btn
          title="Раскладка: в обе стороны"
          active={doc.layout === 'both'}
          onClick={() => s().setLayoutMode('both')}
        >
          <Icon name="both" />
        </Btn>
        <Btn title="Раскладка: вниз" active={doc.layout === 'down'} onClick={() => s().setLayoutMode('down')}>
          <Icon name="down" />
        </Btn>
        <Sep />
      </div>

      <Btn title={`Отменить (${MOD}+Z)`} disabled={!canUndo} onClick={() => s().undo()}>
        <Icon name="undo" />
      </Btn>
      <Btn title={`Повторить (${MOD}+Shift+Z)`} disabled={!canRedo} onClick={() => s().redo()}>
        <Icon name="redo" />
      </Btn>
      <Sep />
      <Btn title={`Поиск по узлам (${MOD}+F)`} onClick={() => s().openPalette('nodes')}>
        <Icon name="search" />
      </Btn>
      <Btn
        title={`Все команды (${MOD}+K)`}
        onClick={() => s().openPalette('all')}
        className="mx-0.5 hidden border border-line text-mute sm:inline-flex"
      >
        {MOD}+K
      </Btn>
      <Btn
        title={settings.theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
        onClick={() => set('theme', settings.theme === 'dark' ? 'light' : 'dark')}
      >
        <Icon name={settings.theme === 'dark' ? 'sun' : 'moon'} />
      </Btn>
      <Btn title="Горячие клавиши (?)" onClick={() => s().setHelp(true)}>
        <Icon name="help" />
      </Btn>
      <Btn
        title={`Инспектор (${ALT}+2)`}
        active={settings.inspector}
        onClick={() => set('inspector', !settings.inspector)}
      >
        <Icon name="inspector" />
      </Btn>
    </header>
  );
}
