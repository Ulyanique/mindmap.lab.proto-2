/// <reference lib="webworker" />
// Этот файл компилируется и как обычный модуль (импортируется через
// `?worker&inline`, см. `layoutWorkerClient.ts`), и типизируется как воркер —
// `self` ниже переобъявлен под `DedicatedWorkerGlobalScope`, не конфликтуя
// с глобальным `lib: ["DOM", ...]` в tsconfig (стандартный приём Vite+TS для
// одного воркер-файла в проекте, который иначе целиком собирается под окно).
export {};
declare const self: DedicatedWorkerGlobalScope;

import { measureNodeGeom, type NodeGeomInput } from './layout';

/**
 * Прогрев `LayoutCache` вне главного потока — см. `WORKER_WARM_THRESHOLD`
 * и комментарий в `layout.ts` про то, зачем это вообще нужно: вставка/
 * импорт дерева в тысячи узлов иначе блокирует интерфейс на время, пока
 * `computeLayout` меряет текст каждого нового узла через `canvas`. Здесь —
 * то же самое измерение (`measureNodeGeom`, чистая функция), но на
 * `OffscreenCanvas` воркера, без доступа к DOM и без блокировки окна.
 */
export interface WarmRequest {
  reqId: number;
  items: (NodeGeomInput & { id: string })[];
}

export interface WarmResponse {
  reqId: number;
  items: { id: string; geom: ReturnType<typeof measureNodeGeom> }[];
}

self.onmessage = (e: MessageEvent<WarmRequest>) => {
  const { reqId, items } = e.data;
  const out: WarmResponse['items'] = items.map((it) => ({ id: it.id, geom: measureNodeGeom(it) }));
  const res: WarmResponse = { reqId, items: out };
  self.postMessage(res);
};
