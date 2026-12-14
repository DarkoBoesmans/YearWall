import { describe, expect, it } from 'vitest';
import { titleSizeMm } from '../../src/core/title';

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

describe('titleSizeMm scaling', () => {
  it('scales the steps with the paper and floors at 8 mm', () => {
    expect(titleSizeMm(10, 811, 0.707)).toBeCloseTo(14.1, 1);
    expect(titleSizeMm(10, 270, 0.354)).toBe(8);
    expect(titleSizeMm(500, 100, 0.354)).toBe(8);
  });
});
