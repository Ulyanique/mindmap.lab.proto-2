import { useEffect, useMemo, useRef } from 'react';
import { useStore } from './store';
import { computeLayout, sharedLayoutCache } from './lib/layout';
import { titleOf } from './lib/model';
import { useClipboardAndDrop, useShortcuts } from './hooks/useGlobal';
import { Canvas } from './components/Canvas';
import { Toolbar } from './components/Toolbar';
import { StatusBar } from './components/StatusBar';
import { Sidebar } from './components/Sidebar';
import { Inspector } from './components/Inspector';
import { Minimap } from './components/Minimap';
import { Palette } from './components/Palette';
import { Help } from './components/Help';
import { MobileDock } from './components/MobileDock';
import { ContextMenu } from './components/ContextMenu';
import { ConfirmDialog } from './components/ConfirmDialog';

export default function App() {
  const doc = useStore((s) => s.docs[s.activeId]);
  const editId = useStore((s) => s.editing?.id);
  const draft = useStore((s) => s.editing?.draft);
  const settings = useStore((s) => s.settings);
  const palette = useStore((s) => s.palette);
  const help = useStore((s) => s.help);
  const toast = useStore((s) => s.toast);
  const linkFrom = useStore((s) => s.linkFrom);

  // Общий на всё приложение кеш (см. sharedLayoutCache в lib/layout.ts):
  // позволяет computeLayout не пересчитывать перенос текста для узлов,
  // которые не менялись, и его же прогревает lib/io.tsx при импорте больших
  // карт через layout.worker.ts, пока карта ещё не попала в стор.
  const layout = useMemo(() => computeLayout(doc, editId, draft, sharedLayoutCache), [doc, editId, draft]);
  const ref = useRef({ doc, layout });
  ref.current = { doc, layout };

  useShortcuts(ref);
  useClipboardAndDrop();

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings.theme]);

  const title = titleOf(doc);
  useEffect(() => {
    document.title = `${title} — mindmap`;
  }, [title]);

  const setSetting = useStore((s) => s.setSetting);
  // На широком экране (lg+) панели встроены в раскладку и бэкдроп не нужен —
  // класс lg:hidden убирает его именно там, оставляя клик-затемнение только
  // на телефонах/планшетах, где Sidebar/Inspector выезжают поверх холста.
  const overlayOpen = settings.sidebar || settings.inspector;

  return (
    <div className="flex h-full w-full flex-col bg-paper text-ink">
      <Toolbar />
      <div className="flex min-h-0 flex-1">
        {overlayOpen && (
          <div
            className="fixed inset-0 z-30 bg-ink/30 lg:hidden"
            onClick={() => {
              setSetting('sidebar', false);
              setSetting('inspector', false);
            }}
          />
        )}
        {settings.sidebar && <Sidebar />}
        <main className="relative min-w-0 flex-1 overflow-hidden">
          <Canvas doc={doc} layout={layout} />
          {settings.minimap && <Minimap layout={layout} />}
          <MobileDock />
          {linkFrom && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 border border-ink bg-paper px-3 py-1.5 text-[11px]">
              Связь: выберите целевой узел · Esc — отмена
            </div>
          )}
          {toast && (
            <div
              key={toast.id}
              role="status"
              aria-live="polite"
              className="toast pointer-events-none absolute bottom-3 left-3 border border-ink bg-ink px-3 py-1.5 text-[11px] text-paper"
            >
              {toast.text}
            </div>
          )}
        </main>
        {settings.inspector && <Inspector />}
      </div>
      <StatusBar />
      {palette && <Palette key={palette} />}
      {help && <Help />}
      <ContextMenu />
      <ConfirmDialog />
    </div>
  );
}
