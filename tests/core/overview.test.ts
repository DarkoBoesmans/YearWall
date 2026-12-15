import { describe, expect, it } from 'vitest';
import { overviewColumns } from '../../src/core/overview';

describe('overviewColumns', () => {
  it('lays 12 landscape sheets out 4 wide on a 16:9 stage', () => {
    expect(overviewColumns(12, 841 / 594, 16 / 9)).toBe(4);
  });

  it('lays 12 portrait sheets out 6 wide on a 16:9 stage', () => {
    expect(overviewColumns(12, 594 / 841, 16 / 9)).toBe(6);
  });

  it('gives one column for one sheet', () => {
    expect(overviewColumns(1, 841 / 594, 16 / 9)).toBe(1);
    expect(overviewColumns(1, 594 / 841, 0.5)).toBe(1);
  });

  it('breaks ties towards fewer columns', () => {
    // 2 square sheets on a square stage: 1x2 (aspect 1/2) and 2x1 (aspect 2) are equally far off.
    expect(overviewColumns(2, 1, 1)).toBe(1);
  });
});
