import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { titleOf } from '../lib/model';
import { exportAs, pickAndImport } from '../lib/io';
import { cn } from '../utils/cn';
import { Icon } from './Icon';
import { Btn } from './ui';

export function Sidebar() {
  const order = useStore((s) => s.order);
  const docs = useStore((s) => s.docs);
  const activeId = useStore((s) => s.activeId);
  const { openDoc, newDoc, duplicateDoc, deleteDoc, setSetting } = useStore.getState();
  const [confirm, setConfirm] = useState<string | null>(null);

  useEffect(() => {
    if (!confirm) return;
    const t = setTimeout(() => setConfirm(null), 3000);
    return () => clearTimeout(t);
  }, [confirm]);

  return (
    <aside
      className={cn(
        // На узком экране — выезжающая панель поверх холста (см. бэкдроп в App.tsx),
        // на широком — обычная колонка слева, как раньше.
        'fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-line bg-paper shadow-2xl',
        'lg:static lg:z-auto lg:w-60 lg:shrink-0 lg:shadow-none',
      )}
    >
      <div className="flex h-9 coarse:h-12 shrink-0 items-center justify-between border-b border-line pr-1 pl-3 text-[10px] tracking-[0.16em] text-mute uppercase [padding-top:env(safe-area-inset-top)]">
        <span>Карты · {order.length}</span>
        <div className="flex items-center">
          <Btn title="Новая карта (Alt+N)" onClick={newDoc}>
            <Icon name="plus" size={14} />
          </Btn>
          <Btn title="Закрыть" onClick={() => setSetting('sidebar', false)} className="lg:hidden">
            <Icon name="x" size={14} />
          </Btn>
        </div>
      </div>

      <ul className="min-h-0 flex-1 overflow-y-auto">
        {order.map((id) => {
          const d = docs[id];
          if (!d) return null;
          const active = id === activeId;
          return (
            <li key={id} className="group relative">
              <button
                type="button"
                onClick={() => openDoc(id)}
                className={cn(
                  'flex w-full flex-col gap-0.5 border-l-2 px-3 py-2 text-left hover:bg-hover',
                  active ? 'border-ink bg-hover' : 'border-transparent',
                )}
              >
                <span className="truncate pr-12 text-xs">{titleOf(d)}</span>
                <span className="text-[10px] text-mute">
                  {Object.keys(d.nodes).length} узл. · {new Date(d.updated).toLocaleDateString('ru-RU')}
                </span>
              </button>
              <div
                className={cn(
                  'absolute top-1.5 right-1 items-center bg-hover',
                  confirm === id ? 'flex' : 'hidden group-focus-within:flex group-hover:flex',
                )}
              >
                {confirm === id ? (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirm(null);
                      deleteDoc(id);
                    }}
                    className="h-6 bg-ink px-2 text-[10px] text-paper"
                  >
                    удалить?
                  </button>
                ) : (
                  <>
                    <Btn
                      title="Дублировать"
                      onClick={() => duplicateDoc(id)}
                      className="h-6 min-w-6 coarse:h-10 coarse:min-w-10"
                    >
                      <Icon name="copy" size={13} />
                    </Btn>
                    <Btn
                      title="Удалить"
                      onClick={() => setConfirm(id)}
                      className="h-6 min-w-6 coarse:h-10 coarse:min-w-10"
                    >
                      <Icon name="trash" size={13} />
                    </Btn>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex shrink-0 flex-col border-t border-line p-1">
        <Btn onClick={pickAndImport} className="justify-start">
          <Icon name="upload" size={14} />
          Импорт файла
        </Btn>
        <Btn onClick={() => void exportAs('json-all')} className="justify-start">
          <Icon name="download" size={14} />
          Резервная копия
        </Btn>
      </div>
    </aside>
  );
}
