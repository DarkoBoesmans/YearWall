import { describe, expect, it } from 'vitest';
import { clampCells, cropMarkGapMm, fitCells, pageSize, sheetSize } from '../../src/core/paper';

const a1 = { widthMm: 841, heightMm: 594 };

describe('pageSize', () => {
  it('returns A1 landscape and A4 portrait', () => {
    expect(pageSize('A1', 'landscape')).toEqual({ widthMm: 841, heightMm: 594 });
    expect(pageSize('A4', 'portrait')).toEqual({ widthMm: 210, heightMm: 297 });
  });

  it('defines A3 and A2', () => {
    expect(pageSize('A3', 'portrait')).toEqual({ widthMm: 297, heightMm: 420 });
    expect(pageSize('A2', 'landscape')).toEqual({ widthMm: 594, heightMm: 420 });
  });
});

describe('fitCells', () => {
  const base = {
    page: a1,
    marginMm: 15,
    headerMm: 60,
    columns: 31,
    rows: 12,
    gutterMm: 0,
    labelColumnMm: 20,
    labelRowMm: 8,
  };

  it('fits the A1 grid, rounding down to 0.01 mm', () => {
    const f = fitCells(base);
    expect(f.widthMm).toBe(25.51);
    expect(f.heightMm).toBe(41.33);
  });

  it('shrinks the cells by the reserved block space', () => {
    const f = fitCells({ ...base, reservedWidthMm: 220.8, reservedHeightMm: 100 });
    expect(f.widthMm).toBeLessThan(fitCells(base).widthMm);
    expect(f.heightMm).toBeLessThan(fitCells(base).heightMm);
  });

  it('counts gutters columns-1 and rows-1 times', () => {
    const f = fitCells({ ...base, gutterMm: 1 });
    // (841-30-20-30*1)/31 = 24.54 ; (594-30-60-8-11*1)/12 = 40.41
    expect(f.widthMm).toBe(24.54);
    expect(f.heightMm).toBe(40.41);
  });

  it('does not floor exact values down by float error', () => {
    const f = fitCells({
      ...base,
      page: { widthMm: 100, heightMm: 100 },
      marginMm: 0,
      headerMm: 0,
      columns: 4,
      rows: 4,
      labelColumnMm: 0,
      labelRowMm: 0,
      gutterMm: 0,
    });
    expect(f.widthMm).toBe(25);
    const g = fitCells({
      ...base,
      page: { widthMm: 25.5 * 3, heightMm: 25.5 * 3 },
      marginMm: 0,
      headerMm: 0,
      columns: 3,
      rows: 3,
      labelColumnMm: 0,
      labelRowMm: 0,
    });
    expect(g.widthMm).toBe(25.5);
  });
});

describe('clampCells', () => {
  const f = { widthMm: 25.5, heightMm: 41.3 };

  it('clamps oversize values to the fitted size', () => {
    expect(clampCells({ widthMm: 100 }, f)).toEqual({ widthMm: 25.5, heightMm: 41.3 });
    expect(clampCells({ widthMm: 100, heightMm: 500 }, f)).toEqual(f);
  });

  it('keeps smaller values and fills missing ones', () => {
    expect(clampCells({ widthMm: 20 }, f)).toEqual({ widthMm: 20, heightMm: 41.3 });
    expect(clampCells({}, f)).toEqual(f);
  });
});

describe('sheetSize', () => {
  const off = { enabled: false, mm: 3 };
  const on = { enabled: true, mm: 3 };

  it('equals the page without bleed or crop marks', () => {
    expect(sheetSize('A1', 'landscape', off, false)).toEqual({ sheet: a1, trimOffsetMm: 0 });
  });

  it('adds the bleed on every side', () => {
    expect(sheetSize('A1', 'landscape', on, false)).toEqual({
      sheet: { widthMm: 847, heightMm: 600 },
      trimOffsetMm: 3,
    });
  });

  it('crop marks without bleed need 7 mm per side', () => {
    expect(sheetSize('A1', 'landscape', off, true)).toEqual({
      sheet: { widthMm: 855, heightMm: 608 },
      trimOffsetMm: 7,
    });
  });

  it('crop marks start outside the bleed: bleed 3 gives gap 3 and offset 8', () => {
    expect(cropMarkGapMm(on)).toBe(3);
    expect(cropMarkGapMm(off)).toBe(2);
    expect(cropMarkGapMm({ enabled: true, mm: 1 })).toBe(2);
    expect(sheetSize('A3', 'landscape', on, true)).toEqual({
      sheet: { widthMm: 436, heightMm: 313 },
      trimOffsetMm: 8,
    });
    expect(sheetSize('A3', 'landscape', { enabled: true, mm: 12 }, true).trimOffsetMm).toBe(17);
  });
});
