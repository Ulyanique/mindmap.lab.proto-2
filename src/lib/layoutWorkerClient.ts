import { measureNodeGeom, type LayoutCache, type NodeGeomInput } from './layout';
import type { WarmRequest, WarmResponse } from './layout.worker';
// `?worker&inline` встраивает код воркера в основной бандл base64-строкой
// (см. vite/client.d.ts) — совместимо с `vite-plugin-singlefile`: отдельного
// файла воркера на выходе сборки не появляется, Worker создаётся из Blob URL
// в рантайме. Если окружение вообще не поддерживает Worker (часть тестов,
// очень старые браузеры) — ниже есть синхронный запасной путь.
import LayoutWorkerCtor from './layout.worker.ts?worker&inline';

let worker: Worker | null | undefined;
let nextReqId = 0;

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  worker = typeof Worker === 'undefined' ? null : new LayoutWorkerCtor();
  return worker;
}

/**
 * Прогревает `cache` геометрией всех переданных узлов — см. `WORKER_WARM_THRESHOLD`
 * в `layout.ts` и вызов из `lib/io.tsx` (`importFile`). Переносит измерение
 * текста (`measureNodeGeom`) в `layout.worker.ts`, когда это оправдано
 * размером (главный поток в это время свободен для остального интерфейса);
 * ниже порога или без поддержки `Worker` считает синхронно тут же — результат
 * идентичен в обоих случаях, это чистая оптимизация времени отклика.
 */
export function warmLayoutCacheAsync(
  items: (NodeGeomInput & { id: string })[],
  cache: LayoutCache,
): Promise<void> {
  if (!items.length) return Promise.resolve();
  const w = getWorker();
  if (!w) {
    for (const it of items) cache.set(it.id, measureNodeGeom(it));
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const reqId = ++nextReqId;
    const onMessage = (e: MessageEvent<WarmResponse>) => {
      if (e.data.reqId !== reqId) return;
      w.removeEventListener('message', onMessage);
      for (const { id, geom } of e.data.items) cache.set(id, geom);
      resolve();
    };
    w.addEventListener('message', onMessage);
    const req: WarmRequest = { reqId, items };
    w.postMessage(req);
  });
}
