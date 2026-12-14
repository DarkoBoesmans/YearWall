import { describe, expect, it } from 'vitest';
import { blockArea, DEFAULT_BLOCKS } from '../../src/core/blocks';

describe('blockArea', () => {
  const a1 = { widthMm: 841, heightMm: 594 };
  it('reserves a fraction of the content box plus a gap', () => {
    expect(blockArea(DEFAULT_BLOCKS, a1, 15, 60, 1)).toEqual({ widthMm: 220.8, heightMm: 0 });
    expect(blockArea({ ...DEFAULT_BLOCKS, position: 'bottom', size: 's' }, a1, 15, 60, 1)).toEqual({ widthMm: 0, heightMm: 110.8 });
  });
  it('reserves nothing without items', () => {
    expect(blockArea({ ...DEFAULT_BLOCKS, items: [] }, a1, 15, 60, 1)).toEqual({ widthMm: 0, heightMm: 0 });
  });
});
