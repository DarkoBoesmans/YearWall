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
