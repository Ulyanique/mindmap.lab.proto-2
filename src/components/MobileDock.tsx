import { useStore } from '../store';
import { Icon, type IconName } from './Icon';

/**
 * Нижняя панель действий для сенсорных экранов — то, что на клавиатуре было
 * Tab/Enter/Del/⌘Z, на телефоне нужно показать большими кнопками в зоне
 * досягаемости большого пальца (по образцу Snapseed: один ряд крупных иконок
 * внизу экрана, а не меню/клавиши). На широких экранах (`lg+`) не рендерится —
 * там те же действия доступны в Toolbar/Inspector и с клавиатуры.
 */
export function MobileDock() {
  const canUndo = useStore((s) => !!s.history[s.activeId]?.past.length);
  const canRedo = useStore((s) => !!s.history[s.activeId]?.future.length);
  const hasSel = useStore((s) => s.sel.length > 0 || !!s.selLink);
  const isRoot = useStore((s) => s.sel.length === 1 && s.sel[0] === s.docs[s.activeId]?.root);
  const st = useStore.getState;

  const items: { key: string; title: string; icon: IconName; disabled?: boolean; onClick: () => void }[] = [
    { key: 'undo', title: 'Отменить', icon: 'undo', disabled: !canUndo, onClick: () => st().undo() },
    { key: 'add', title: 'Добавить узел', icon: 'plus', onClick: () => st().addChild() },
    {
      key: 'delete',
      title: 'Удалить',
      icon: 'trash',
      disabled: !hasSel || isRoot,
      onClick: () => st().deleteSel(),
    },
    { key: 'redo', title: 'Повторить', icon: 'redo', disabled: !canRedo, onClick: () => st().redo() },
    { key: 'more', title: 'Все команды', icon: 'command', onClick: () => st().openPalette('all') },
  ];

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center pb-3 lg:hidden [padding-bottom:calc(0.75rem+env(safe-area-inset-bottom))]">
      <div className="pointer-events-auto flex items-center gap-0.5 border border-ink bg-paper px-1 py-1 shadow-xl">
        {items.map((it) => (
          <button
            key={it.key}
            type="button"
            title={it.title}
            aria-label={it.title}
            disabled={it.disabled}
            onClick={it.onClick}
            className="flex h-12 w-12 items-center justify-center text-ink select-none disabled:opacity-30 active:bg-hover"
          >
            <Icon name={it.icon} size={20} />
          </button>
        ))}
      </div>
    </div>
  );
}
