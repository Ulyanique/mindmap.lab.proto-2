import { describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA, type Migration, migrate, runMigrations } from '../src/lib/schema';

describe('runMigrations', () => {
  it('без поля schema считает данные версией 0 и прогоняет все шаги до target', () => {
    const steps: Migration[] = [(raw) => ({ ...raw, step0: true }), (raw) => ({ ...raw, step1: true })];
    const out = runMigrations({ value: 1 }, steps, 2);
    expect(out).toEqual({ value: 1, step0: true, step1: true, schema: 2 });
  });

  it('начинает с указанной версии schema, а не с нуля', () => {
    const steps: Migration[] = [(raw) => ({ ...raw, step0: true }), (raw) => ({ ...raw, step1: true })];
    const out = runMigrations({ schema: 1 }, steps, 2);
    expect(out).toEqual({ schema: 2, step1: true });
    expect(out.step0).toBeUndefined();
  });

  it('данные уже на целевой версии — миграции не запускаются, объект не меняется по содержимому', () => {
    const steps: Migration[] = [(raw) => ({ ...raw, step0: true })];
    const out = runMigrations({ schema: 1, value: 42 }, steps, 1);
    expect(out).toEqual({ schema: 1, value: 42 });
  });

  it('данные новее, чем известно коду (schema > target) — миграции не запускаются, версия не понижается', () => {
    const steps: Migration[] = [(raw) => ({ ...raw, step0: true })];
    const out = runMigrations({ schema: 5, value: 1 }, steps, 1);
    expect(out).toEqual({ schema: 5, value: 1 });
  });

  it('отрицательная/нечисловая schema трактуется как версия 0', () => {
    const steps: Migration[] = [(raw) => ({ ...raw, fixed: true })];
    expect(runMigrations({ schema: -3 }, steps, 1)).toEqual({ schema: 1, fixed: true });
    expect(runMigrations({ schema: 'oops' }, steps, 1)).toEqual({ schema: 1, fixed: true });
  });

  it('останавливается, если для текущей версии нет зарегистрированного шага', () => {
    const out = runMigrations({ schema: 0 }, [], 3);
    expect(out).toEqual({ schema: 0 });
  });
});

describe('migrate', () => {
  it('не объект (null/массив/примитив) — возвращает пустую оболочку текущей версии', () => {
    expect(migrate(null)).toEqual({ schema: CURRENT_SCHEMA });
    expect(migrate([1, 2])).toEqual({ schema: CURRENT_SCHEMA });
    expect(migrate('x')).toEqual({ schema: CURRENT_SCHEMA });
  });

  it('данные без schema (весь формат до появления этого поля) доходят до CURRENT_SCHEMA', () => {
    const out = migrate({ docs: [], activeId: 'a' });
    expect(out.schema).toBe(CURRENT_SCHEMA);
    expect(out.docs).toEqual([]);
    expect(out.activeId).toBe('a');
  });
});
