import { describe, expect, it } from 'vitest';
import { blockArea, blockMetrics, DEFAULT_BLOCKS, PLAN_MIN_ROWS } from '../../src/core/blocks';
import { paperScale } from '../../src/core/paper';

describe('blockArea', () => {
  const a1 = { widthMm: 841, heightMm: 594 };
  it('reserves a fraction of the content box plus a gap', () => {
    expect(blockArea(DEFAULT_BLOCKS, a1, 15, 60, 1)).toEqual({ widthMm: 220.8, heightMm: 0 });
    expect(blockArea({ ...DEFAULT_BLOCKS, position: 'bottom', size: 's' }, a1, 15, 60, 1)).toEqual({ widthMm: 0, heightMm: 110.8 });
  });
  it('gives a bottom plan block room for its habits even when small', () => {
    const a4 = { widthMm: 297, heightMm: 210 };
    const small = { ...DEFAULT_BLOCKS, position: 'bottom' as const, size: 's' as const };
    const { pitchMm, gapMm, titleMm } = blockMetrics(paperScale('A4', 'landscape'));
    const withPlan = blockArea(small, a4, 15, 22, paperScale('A4', 'landscape'));
    expect(withPlan.heightMm).toBeGreaterThanOrEqual(Math.floor((titleMm + PLAN_MIN_ROWS * pitchMm + gapMm) * 10) / 10);
    const noPlan = blockArea({ ...small, items: ['notes'] }, a4, 15, 22, paperScale('A4', 'landscape'));
    expect(noPlan.heightMm).toBeLessThan(withPlan.heightMm);
  });
  it('reserves nothing without items', () => {
    expect(blockArea({ ...DEFAULT_BLOCKS, items: [] }, a1, 15, 60, 1)).toEqual({ widthMm: 0, heightMm: 0 });
  });
});
