import { describe, expect, it } from 'vitest';
import { BLOCK_LINES, blockArea, blockMetrics, DEFAULT_BLOCKS, parseBlocks, PLAN_MIN_ROWS } from '../../src/core/blocks';
import { paperScale } from '../../src/core/paper';

describe('blockMetrics', () => {
  it('pitch per line spacing at A1, with floors on small paper', () => {
    expect(blockMetrics(1, 'narrow').pitchMm).toBe(12);
    expect(blockMetrics(1, 'normal').pitchMm).toBe(16);
    expect(blockMetrics(1, 'wide').pitchMm).toBe(20);
    const a4 = paperScale('A4', 'landscape');
    expect(blockMetrics(a4, 'narrow').pitchMm).toBe(6);
    expect(blockMetrics(a4, 'normal').pitchMm).toBe(7);
    expect(blockMetrics(a4, 'wide').pitchMm).toBe(8);
  });
  // Benchmarks: a marker needs 8 mm (fine) to 10 mm (whiteboard) between lines, a pen 6 mm; printed type at least 2.2 mm.
  const PAPERS = ['A4', 'A3', 'A2', 'A1'] as const;
  const MARKER_PAPERS: readonly string[] = ['A2', 'A1'];
  it.each(PAPERS.flatMap((paper) => (['portrait', 'landscape'] as const).map((o) => [paper, o] as const)))(
    'pitch on %s %s: 8 mm or more on A2/A1, 6 mm or more on A4/A3; Normal 10 mm on A2/A1',
    (paper, orientation) => {
      const scale = paperScale(paper, orientation);
      const min = MARKER_PAPERS.includes(paper) ? 8 : 6;
      for (const lines of BLOCK_LINES) {
        const { pitchMm } = blockMetrics(scale, lines);
        expect(pitchMm).toBeGreaterThanOrEqual(min);
        // Block text is 0.46-0.5 of the pitch (_blocks.css): never under the 2.2 mm type floor.
        expect(pitchMm * 0.46).toBeGreaterThanOrEqual(2.2);
      }
      if (MARKER_PAPERS.includes(paper)) expect(blockMetrics(scale, 'normal').pitchMm).toBeGreaterThanOrEqual(10);
    },
  );
  it('exact pitch per paper (mm): A4 6/7/8, A3 6/8/10, A2 8.48/11.31/14.14, A1 12/16/20', () => {
    const mm = (paper: (typeof PAPERS)[number]) => BLOCK_LINES.map((l) => Math.round(blockMetrics(paperScale(paper, 'portrait'), l).pitchMm * 100) / 100);
    expect(mm('A4')).toEqual([6, 7, 8]);
    expect(mm('A3')).toEqual([6, 8, 10]);
    expect(mm('A2')).toEqual([8.48, 11.31, 14.14]);
    expect(mm('A1')).toEqual([12, 16, 20]);
  });
  it('parseBlocks defaults lines to normal and rejects unknown values', () => {
    expect(DEFAULT_BLOCKS.lines).toBe('normal');
    expect(parseBlocks({ lines: 'wide' }).lines).toBe('wide');
    expect(parseBlocks({ lines: 'huge' }).lines).toBe('normal');
  });
});

describe('blockArea', () => {
  const a1 = { widthMm: 841, heightMm: 594 };
  it('reserves a fraction of the content box plus a gap', () => {
    expect(blockArea(DEFAULT_BLOCKS, a1, 15, 60, 1)).toEqual({ widthMm: 220.8, heightMm: 0 });
    expect(blockArea({ ...DEFAULT_BLOCKS, position: 'bottom', size: 's' }, a1, 15, 60, 1)).toEqual({ widthMm: 0, heightMm: 117 });
  });
  it('gives a bottom plan block room for its habits even when small', () => {
    const a4 = { widthMm: 297, heightMm: 210 };
    const small = { ...DEFAULT_BLOCKS, position: 'bottom' as const, size: 's' as const };
    const { pitchMm, gapMm, titleMm } = blockMetrics(paperScale('A4', 'landscape'), 'normal');
    const withPlan = blockArea(small, a4, 15, 22, paperScale('A4', 'landscape'));
    expect(withPlan.heightMm).toBeGreaterThanOrEqual(Math.floor((titleMm + PLAN_MIN_ROWS * pitchMm + gapMm) * 10) / 10);
    const noPlan = blockArea({ ...small, items: ['notes'] }, a4, 15, 22, paperScale('A4', 'landscape'));
    expect(noPlan.heightMm).toBeLessThan(withPlan.heightMm);
  });
  it('reserves nothing without items', () => {
    expect(blockArea({ ...DEFAULT_BLOCKS, items: [] }, a1, 15, 60, 1)).toEqual({ widthMm: 0, heightMm: 0 });
  });
});
