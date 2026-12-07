import { describe, expect, it } from 'vitest';
import { focusablesIn, trapTabKey } from '../src/lib/a11y';

function makeDialog() {
  const el = document.createElement('div');
  el.innerHTML = `
    <button id="a">A</button>
    <input id="b" />
    <button id="c" disabled>C (disabled)</button>
    <a id="d" href="#">D</a>
  `;
  document.body.appendChild(el);
  return el;
}

describe('focusablesIn', () => {
  it('находит кнопки/поля/ссылки, пропускает disabled', () => {
    const el = makeDialog();
    const ids = focusablesIn(el).map((n) => n.id);
    expect(ids).toEqual(['a', 'b', 'd']);
    el.remove();
  });

  it('не учитывает элементы с [hidden]', () => {
    const el = document.createElement('div');
    el.innerHTML = `<button id="x">X</button><button id="y" hidden>Y</button>`;
    document.body.appendChild(el);
    expect(focusablesIn(el).map((n) => n.id)).toEqual(['x']);
    el.remove();
  });
});

describe('trapTabKey', () => {
  it('Tab на последнем элементе переносит фокус на первый', () => {
    const el = makeDialog();
    const last = el.querySelector<HTMLElement>('#d')!;
    expect(trapTabKey(false, el, last)?.id).toBe('a');
    el.remove();
  });

  it('Shift+Tab на первом элементе переносит фокус на последний', () => {
    const el = makeDialog();
    const first = el.querySelector<HTMLElement>('#a')!;
    expect(trapTabKey(true, el, first)?.id).toBe('d');
    el.remove();
  });

  it('фокус внутри диапазона — ничего не делает (вернёт null)', () => {
    const el = makeDialog();
    const middle = el.querySelector<HTMLElement>('#b')!;
    expect(trapTabKey(false, el, middle)).toBeNull();
    expect(trapTabKey(true, el, middle)).toBeNull();
    el.remove();
  });

  it('фокус вне контейнера (или потерян) — возвращает на край по направлению', () => {
    const el = makeDialog();
    expect(trapTabKey(false, el, document.body)?.id).toBe('a');
    expect(trapTabKey(true, el, null)?.id).toBe('d');
    el.remove();
  });

  it('без фокусируемых элементов — возвращает null', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    expect(trapTabKey(false, el, null)).toBeNull();
    el.remove();
  });
});
