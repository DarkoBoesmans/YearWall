import { describe, expect, it } from 'vitest';
import { headerHeightMm, monthPeriodWidthMm, periodLabelWidthMm, titleLines, titleSizeMm } from '../../src/core/title';

describe('titleSizeMm with a title scale', () => {
  const fits = (length: number, width: number, size: number) => length * size * 0.72 <= 2 * width * 0.9 + 1e-6;
  it('is the final size, fitted after scaling', () => {
    expect(titleSizeMm(80, 811, 1, 1)).toBe(20);
    expect(titleSizeMm(80, 811, 1, 1.6)).toBe(22.4);
    expect(fits(80, 811, titleSizeMm(80, 811, 1, 1.6))).toBe(true);
  });
  it('keeps a long title within two lines at 160 %', () => {
    for (const length of [40, 80, 100, 120]) {
      const size = titleSizeMm(length, 564, 1, 1.6);
      // the smallest step times the multiplier is the floor; above it the title must fit
      if (size > 10 * 1.6 + 1e-9) expect(fits(length, 564, size)).toBe(true);
    }
    expect(titleSizeMm(100, 811, 1, 1.6)).toBeLessThan(20 * 1.6);
  });
  it('defaults to a multiplier of 1', () => {
    expect(titleSizeMm(110, 811)).toBe(14);
  });
});

describe('titleSizeMm', () => {
  it('keeps short titles at 20 mm', () => {
    expect(titleSizeMm(10, 811)).toBe(20);
    expect(titleSizeMm(0, 564)).toBe(20);
  });

  it('steps down as the title gets longer', () => {
    expect(titleSizeMm(110, 811)).toBe(14);
    expect(titleSizeMm(120, 811)).toBe(14);
    expect(titleSizeMm(120, 564)).toBe(10);
  });

  it('steps down earlier on narrower pages', () => {
    expect(titleSizeMm(80, 564)).toBeLessThan(titleSizeMm(80, 811));
    expect(titleSizeMm(80, 564)).toBe(14);
  });

  it('never goes below 10 mm', () => {
    expect(titleSizeMm(500, 564)).toBe(10);
  });
});

describe('periodLabelWidthMm', () => {
  it('grows with the label length and the paper scale, and is zero for no label', () => {
    expect(periodLabelWidthMm('', 1)).toBe(0);
    expect(periodLabelWidthMm('Q1 (Jan – Mar)', 1)).toBeGreaterThan(periodLabelWidthMm('May', 1));
    expect(periodLabelWidthMm('May', 1)).toBeGreaterThan(periodLabelWidthMm('May', 0.5));
  });
});

describe('titleSizeMm scaling', () => {
  it('scales the steps with the paper and floors at 8 mm', () => {
    expect(titleSizeMm(10, 811, 0.707)).toBeCloseTo(14.1, 1);
    expect(titleSizeMm(10, 270, 0.354)).toBe(8);
    expect(titleSizeMm(500, 100, 0.354)).toBe(8);
  });
});

describe('headerHeightMm', () => {
  it('is title + subtitle + gap at A1', () => {
    expect(headerHeightMm(30, 1, 1)).toBe(43.2); // 30 + 6 x 1.2 + 6
    expect(headerHeightMm(20, 2, 1)).toBe(53.2);
  });
  it('keeps a 3 mm gap and a readable subtitle on A4', () => {
    expect(headerHeightMm(8, 1, 0.28)).toBe(13.9); // 8 + 2.4 x 1.2 + 3
  });
  it('drops the subtitle when there is none', () => {
    expect(headerHeightMm(20, 1, 1, false)).toBe(26);
  });
  it('estimates the line count', () => {
    expect(titleLines(10, 20, 811)).toBe(1);
    expect(titleLines(100, 20, 811)).toBe(2);
  });
});

describe('monthPeriodWidthMm', () => {
  // Layout constants: largest title step 20 mm, glyphs 0.72 em, month name 0.5 em of the title, gap 6 mm x scale.
  it('reserves two numeral digits, the name and the gap at the largest title step', () => {
    expect(titleSizeMm(0, 811)).toBe(20);
    expect(monthPeriodWidthMm('March', 1, 1)).toBe(70.8); // 28.8 + 36 + 6
  });
  it('never sizes below the minimum title', () => {
    expect(titleSizeMm(0, 811, 0.2)).toBe(8);
    expect(monthPeriodWidthMm('May', 0.2, 1)).toBe(21.4); // 11.52 + 8.64 + 1.2
  });
  it('grows with the title multiplier', () => {
    expect(monthPeriodWidthMm('May', 1, 1.5)).toBeGreaterThan(monthPeriodWidthMm('May', 1, 1));
  });
});
