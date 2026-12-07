import { isRecord } from './model';

/**
 * Версионирование формата, который `src/store/persistence.ts` кладёт в
 * `localStorage` (весь `Persisted`: список карт, активная карта, вид камеры
 * по карте, настройки — не только одна `Doc`). До этого поля формат менялся
 * неявно: `sanitizeDoc` молча терпела отсутствующие/лишние поля, но не было
 * места, куда добавить явный шаг «версия N → версия N+1» для будущих
 * изменений формата (например, вложений в узле, Этап 2 `ROADMAP.md`).
 *
 * `raw.schema` отсутствует у всех данных, записанных до появления этого поля —
 * такие данные считаются версией 0. `CURRENT_SCHEMA` — версия, которую пишет
 * текущий код; `load()` в `persistence.ts` прогоняет миграции до неё перед
 * тем, как отдать данные в `sanitizeDoc`/стору.
 */
export const CURRENT_SCHEMA = 1;

export type Migration = (raw: Record<string, unknown>) => Record<string, unknown>;

/**
 * Прогоняет `migrations[i]` (версия i → версия i+1) начиная с версии в
 * `raw.schema` (по умолчанию 0) до `target`, затем проставляет итоговую
 * версию в `schema`. Чистая функция без побочных эффектов — поэтому
 * тестируется напрямую, без похода в `localStorage`.
 */
export function runMigrations(
  raw: Record<string, unknown>,
  migrations: Migration[],
  target: number = CURRENT_SCHEMA,
): Record<string, unknown> {
  let data = raw;
  let version = Number.isInteger(raw.schema) && (raw.schema as number) >= 0 ? (raw.schema as number) : 0;
  while (version < target && migrations[version]) {
    data = migrations[version](data);
    version += 1;
  }
  return { ...data, schema: version };
}

/**
 * Реальные миграции формата, по порядку от версии 0. Версия 0 (весь формат
 * до появления поля `schema`) и версия 1 (текущая) имеют одинаковую форму —
 * `load()`/`sanitizeDoc` уже полностью приводят старые данные к текущему
 * виду без отдельного шага, так что миграция 0→1 — честная тождественная
 * функция, нужна только для того, чтобы проставить версию. Следующее
 * изменение формата (например, переход `Doc` на поддержку вложений в
 * Этапе 2 `ROADMAP.md`) добавляет сюда настоящую функцию `(raw) => ...`,
 * а не разбирает старые поля ad hoc в `sanitizeDoc`.
 */
export const MIGRATIONS: Migration[] = [(raw) => raw];

/** Приводит сырой объект из `localStorage` к текущей версии схемы. */
export function migrate(raw: unknown): Record<string, unknown> {
  if (!isRecord(raw)) return { schema: CURRENT_SCHEMA };
  return runMigrations(raw, MIGRATIONS);
}
