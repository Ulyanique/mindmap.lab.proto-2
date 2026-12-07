import { describe, expect, it } from 'vitest';
import { SWIPE_MAX_DURATION_MS, SWIPE_MIN_DIST, detectSwipe } from '../src/lib/gestures';

describe('detectSwipe', () => {
  it('распознаёт быстрый свайп влево', () => {
    expect(detectSwipe({ dx: -80, dy: 2, durationMs: 150 })).toBe('left');
  });

  it('распознаёт быстрый свайп вправо', () => {
    expect(detectSwipe({ dx: 80, dy: -2, durationMs: 150 })).toBe('right');
  });

  it('отклоняет слишком медленный жест (это перетаскивание, не флик)', () => {
    expect(detectSwipe({ dx: 200, dy: 0, durationMs: 2000 })).toBeNull();
  });

  it('отклоняет слишком короткое расстояние (дрожание при тапе)', () => {
    expect(detectSwipe({ dx: SWIPE_MIN_DIST - 1, dy: 0, durationMs: 50 })).toBeNull();
  });

  it('пограничная дистанция ровно на пороге — засчитывается', () => {
    expect(detectSwipe({ dx: -SWIPE_MIN_DIST, dy: 0, durationMs: 50 })).toBe('left');
  });

  it('отклоняет преимущественно вертикальное движение', () => {
    expect(detectSwipe({ dx: 10, dy: 100, durationMs: 100 })).toBeNull();
  });

  it('отклоняет движение точно по диагонали 45° (нет преобладания горизонтали)', () => {
    expect(detectSwipe({ dx: 60, dy: 60, durationMs: 100 })).toBeNull();
  });

  it('засчитывает диагональ с явным преобладанием горизонтали', () => {
    expect(detectSwipe({ dx: 90, dy: 20, durationMs: 150 })).toBe('right');
  });

  it('отклоняет нулевую/отрицательную длительность (защита от деления на ноль)', () => {
    expect(detectSwipe({ dx: -80, dy: 0, durationMs: 0 })).toBeNull();
    expect(detectSwipe({ dx: -80, dy: 0, durationMs: -10 })).toBeNull();
  });

  it('отклоняет жест ровно на границе длительности, если скорости не хватает', () => {
    // На максимальной длительности нужная дистанция намного больше минимальной
    expect(detectSwipe({ dx: -SWIPE_MIN_DIST, dy: 0, durationMs: SWIPE_MAX_DURATION_MS })).toBeNull();
  });
});
