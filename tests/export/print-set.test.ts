import { beforeEach, describe, expect, it, vi } from 'vitest';
import { periodsFor, printSet, renderPrintSet } from '../../src/export/print-set';
import { createDefaultDocument } from '../../src/model/document';

describe('print set', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    document.documentElement.className = '';
  });

  it('periodsFor gives 12/4/3/2 periods in order', () => {
    expect(periodsFor('month')).toHaveLength(12);
    expect(periodsFor('quarter')).toHaveLength(4);
    expect(periodsFor('half')).toHaveLength(2);
    expect(periodsFor('third')).toEqual([
      { kind: 'third', index: 1 },
      { kind: 'third', index: 2 },
      { kind: 'third', index: 3 },
    ]);
  });

  it('renders one poster per quarter with its period label', () => {
    const set = renderPrintSet(createDefaultDocument(2026), 'quarter', '2026-03-01');
    expect(set.classList.contains('print-set')).toBe(true);
    const labels = [...set.querySelectorAll('.poster__period')].map((n) => n.textContent);
    expect(labels).toEqual(['Q1 (Jan – Mar)', 'Q2 (Apr – Jun)', 'Q3 (Jul – Sep)', 'Q4 (Oct – Dec)']);
  });

  it('removes a leftover set (and the class) before building a new one', async () => {
    const doc = createDefaultDocument(2026);
    const stale = document.createElement('div');
    stale.className = 'print-set';
    document.body.append(stale);
    document.documentElement.classList.add('is-printing-set');
    const win = Object.assign(new EventTarget(), { document, print: vi.fn() }) as unknown as Window;
    await printSet(doc, 'quarter', '2026-03-01', win);
    expect(document.querySelectorAll('.print-set')).toHaveLength(1);
    expect(document.querySelector('.print-set')).not.toBe(stale);
    expect(document.querySelectorAll('.print-set .poster')).toHaveLength(4);
    expect(document.documentElement.classList.contains('is-printing-set')).toBe(true);
    win.dispatchEvent(new Event('afterprint'));
    expect(document.querySelector('.print-set')).toBeNull();
  });

  it('prints once and cleans up on afterprint', async () => {
    const doc = createDefaultDocument(2026);
    const win = Object.assign(new EventTarget(), { document, print: vi.fn() }) as unknown as Window;
    await printSet(doc, 'month', "2026-03-01", win);
    expect(win.print).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll('.print-set .poster')).toHaveLength(12);
    expect(document.documentElement.classList.contains('is-printing-set')).toBe(true);
    win.dispatchEvent(new Event('afterprint'));
    expect(document.querySelector('.print-set')).toBeNull();
    expect(document.documentElement.classList.contains('is-printing-set')).toBe(false);
  });
});
