import { beforeAll, describe, expect, it } from 'vitest';
import { warmLayoutCacheAsync } from '../src/lib/layoutWorkerClient';
import { type LayoutCache, measureNodeGeom } from '../src/lib/layout';

// jsdom не реализует 2D canvas — тот же детерминированный стаб, что в
// layout.test.ts (ширина ~ пропорциональна длине строки).
beforeAll(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (HTMLCanvasElement.prototype as any).getContext = () => ({
    font: '',
    measureText: (s: string) => ({ width: s.length * 7 }),
  });
});

/**
 * jsdom не предоставляет глобальный `Worker` (см. AGENTS.md) — здесь
 * проверяется именно синхронный запасной путь `warmLayoutCacheAsync`
 * (тот же результат, что дал бы `layout.worker.ts` в настоящем браузере).
 * Сам воркер — что `self.onmessage` действительно переносит измерение на
 * `OffscreenCanvas` и не блокирует главный поток при импорте тысяч узлов —
 * проверен отдельно вручную через `@sparticuz/chromium` (см. «Визуальная
 * проверка» в AGENTS.md): `page.workers()` показывал новый воркер ровно при
 * импорте карты из ~500 узлов и ни одного — при импорте карты из нескольких.
 */
describe('warmLayoutCacheAsync (запасной синхронный путь без Worker)', () => {
  it('прогревает кеш геометрией, идентичной measureNodeGeom', async () => {
    const cache: LayoutCache = new Map();
    const items = [
      { id: 'a', text: 'первый узел', depth: 0, hasTask: false, hasNote: false, empty: false },
      {
        id: 'b',
        text: 'второй узел подлиннее, чтобы были переносы строк',
        depth: 1,
        hasTask: true,
        hasNote: false,
        empty: false,
      },
    ];
    await warmLayoutCacheAsync(items, cache);

    expect(cache.size).toBe(2);
    for (const it of items) {
      expect(cache.get(it.id)).toEqual(measureNodeGeom(it));
    }
  });

  it('пустой список узлов не трогает кеш', async () => {
    const cache: LayoutCache = new Map();
    cache.set('x', measureNodeGeom({ text: 't', depth: 0, hasTask: false, hasNote: false, empty: false }));
    await warmLayoutCacheAsync([], cache);
    expect(cache.size).toBe(1);
  });
});
