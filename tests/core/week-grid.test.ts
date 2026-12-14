import { describe, expect, it } from 'vitest';
import { periodRange } from '../../src/core/period';
import { buildWeekGrid, buildWeekSegments, segmentCandidates, type WeekCell } from '../../src/core/week-grid';

const cell = (lines: WeekCell[][], line: number, col: number): WeekCell => {
  const c = lines[line]?.[col];
  if (!c) throw new Error(`no cell ${line},${col}`);
  return c;
};
const edgeNames = (c: WeekCell): string[] =>
  (Object.entries(c.edges) as [string, boolean][]).filter(([, on]) => on).map(([k]) => k).sort();

describe('buildWeekGrid', () => {
  it('2026 (starts Thursday) has 53 lines of 7 and leading outside cells', () => {
    const g = buildWeekGrid(periodRange(2026, { kind: 'year' }));
    expect(g.lines).toHaveLength(53);
    expect(g.lines.every((l) => l.length === 7)).toBe(true);
    for (let c = 0; c < 3; c++) {
      const o = cell(g.lines, 0, c);
      expect(o).toMatchObject({ date: null, day: 0, month: 0, isMonthStart: false });
      expect(edgeNames(o)).toEqual([]);
    }
    expect(cell(g.lines, 0, 3).date).toBe('2026-01-01');
    expect(cell(g.lines, 0, 3).isMonthStart).toBe(true);
    expect(cell(g.lines, 52, 3).date).toBe('2026-12-31');
    expect(cell(g.lines, 52, 4).date).toBeNull();
  });

  it('2027 (starts Friday) has 53 lines, 2028 (leap, starts Saturday) 53 full to Sunday', () => {
    expect(buildWeekGrid(periodRange(2027, { kind: 'year' })).lines).toHaveLength(53);
    const g = buildWeekGrid(periodRange(2028, { kind: 'year' }));
    expect(g.lines).toHaveLength(53);
    expect(cell(g.lines, 52, 6).date).toBe('2028-12-31');
    const feb29 = g.lines.flat().find((c) => c.date === '2028-02-29');
    expect(feb29?.day).toBe(29);
  });

  it('flags both sides of the Feb to Mar 2026 step (Mar 1 is a Sunday)', () => {
    const g = buildWeekGrid(periodRange(2026, { kind: 'year' }));
    const at = (d: string): { line: number; col: number } => {
      for (let l = 0; l < g.lines.length; l++) {
        const col = g.lines[l]?.findIndex((c) => c.date === d) ?? -1;
        if (col >= 0) return { line: l, col };
      }
      throw new Error(d);
    };
    const mar1 = at('2026-03-01');
    expect(mar1.col).toBe(6);
    expect(edgeNames(cell(g.lines, mar1.line, 6))).toEqual(['left', 'top']);
    expect(edgeNames(cell(g.lines, mar1.line, 5))).toEqual(['bottom', 'right']); // 28 Feb
    expect(edgeNames(cell(g.lines, mar1.line - 1, 6))).toEqual(['bottom']); // 22 Feb
    expect(edgeNames(cell(g.lines, mar1.line + 1, 0))).toEqual(['top']); // 2 Mar
    expect(edgeNames(cell(g.lines, mar1.line + 1, 6))).toEqual([]); // 8 Mar
  });

  it('a month starting on Monday (June 2026) has only top edges on its first line', () => {
    const g = buildWeekGrid(periodRange(2026, { kind: 'year' }));
    const jun = g.monthLabels.find((m) => m.month === 6);
    expect(jun).toBeDefined();
    const line = jun?.line ?? -1;
    for (let c = 0; c < 7; c++) expect(edgeNames(cell(g.lines, line, c))).toEqual(['top']);
    for (let c = 0; c < 7; c++) expect(edgeNames(cell(g.lines, line - 1, c))).toEqual(['bottom']);
  });

  it('month period May 2026: 5 lines, outside cells never get edges', () => {
    const g = buildWeekGrid(periodRange(2026, { kind: 'month', index: 5 }));
    expect(g.lines).toHaveLength(5);
    expect(g.monthLabels).toEqual([{ month: 5, line: 1 }]);
    expect(cell(g.lines, 0, 3).date).toBeNull();
    expect(cell(g.lines, 0, 4).date).toBe('2026-05-01');
    expect(g.lines.flat().every((c) => edgeNames(c).length === 0)).toBe(true);
  });

  it('Q2 2026: 14 lines, month labels, trailing outside cells keep weekend flags', () => {
    const g = buildWeekGrid(periodRange(2026, { kind: 'quarter', index: 2 }));
    expect(g.lines).toHaveLength(14);
    expect(g.monthLabels).toEqual([
      { month: 4, line: 0 },
      { month: 5, line: 5 },
      { month: 6, line: 9 },
    ]);
    expect(cell(g.lines, 13, 1).date).toBe('2026-06-30');
    const sat = cell(g.lines, 13, 5);
    const sun = cell(g.lines, 13, 6);
    expect(sat).toMatchObject({ date: null, isWeekend: true });
    expect(sun).toMatchObject({ date: null, isWeekend: true });
    expect(cell(g.lines, 13, 2).isWeekend).toBe(false);
    expect(cell(g.lines, 0, 5).isWeekend).toBe(true); // Sat 4 Apr
  });
});

describe('outer flags', () => {
  const g = buildWeekGrid(periodRange(2026, { kind: 'year' }));
  const outer = (c: WeekCell): string[] =>
    (Object.entries(c.outer) as [string, boolean][]).filter(([, on]) => on).map(([k]) => k).sort();

  it('Jan 1 2026 has a top (grid edge) and a left (blank Wednesday) outer side', () => {
    expect(outer(cell(g.lines, 0, 3))).toEqual(['left', 'top']);
  });

  it('Jan 5 has an outer top: the Monday above it is blank', () => {
    expect(outer(cell(g.lines, 1, 0))).toEqual(['left', 'top']);
    expect(cell(g.lines, 1, 0).date).toBe('2026-01-05');
    expect(outer(cell(g.lines, 1, 4))).toEqual([]); // Jan 9, in the middle
  });

  it('the last day Dec 31 has outer right and bottom', () => {
    expect(outer(cell(g.lines, 52, 3))).toEqual(['bottom', 'right']);
  });
});

describe('monthLabels', () => {
  it('Feb 2026 (starts on a Sunday) is labelled on the Feb 2-8 line, not Jan 26', () => {
    const g = buildWeekGrid(periodRange(2026, { kind: 'year' }));
    const feb = g.monthLabels.find((l) => l.month === 2);
    expect(g.lines[feb?.line ?? -1]?.[0]?.date).toBe('2026-02-02');
    expect(g.monthLabels).toHaveLength(12);
  });

  it('labels the first line with at least 4 days: Jan 2026 on the Jan 1 line, Mar on Mar 2, Jul on Jul 1', () => {
    const g = buildWeekGrid(periodRange(2026, { kind: 'year' }));
    const firstDate = (month: number): string | null => {
      const line = g.monthLabels.find((l) => l.month === month)?.line ?? -1;
      return g.lines[line]?.find((c) => c.date !== null)?.date ?? null;
    };
    expect(g.lines[g.monthLabels.find((l) => l.month === 1)?.line ?? -1]?.[3]?.date).toBe('2026-01-01');
    expect(firstDate(2)).toBe('2026-02-02');
    expect(firstDate(3)).toBe('2026-03-02');
    expect(g.lines[g.monthLabels.find((l) => l.month === 7)?.line ?? -1]?.[2]?.date).toBe('2026-07-01');
  });

  it('with no line of 4 days (clipped period) the line with the most days wins', () => {
    const g = buildWeekGrid({ start: '2026-01-05', end: '2026-01-07' });
    expect(g.monthLabels).toEqual([{ month: 1, line: 0 }]);
  });

  it('a tie picks the earlier line', () => {
    // Feb 2027 starts on a Monday: four full lines of 7.
    const g = buildWeekGrid({ start: '2027-02-01', end: '2027-02-28' });
    expect(g.monthLabels).toEqual([{ month: 2, line: 0 }]);
  });
});

describe('buildWeekSegments', () => {
  it('k = 1 equals the single grid', () => {
    const [only, ...rest] = buildWeekSegments(2026, { kind: 'year' }, 1);
    expect(rest).toHaveLength(0);
    expect(only?.lines).toHaveLength(53);
  });

  it('k = 3 covers Jan-Apr, May-Aug, Sep-Dec; the Apr 27 - May 3 week is in segments 1 and 2', () => {
    const segs = buildWeekSegments(2026, { kind: 'year' }, 3);
    expect(segs).toHaveLength(3);
    const dates = (g: (typeof segs)[number]): string[] => g.lines.flat().flatMap((c) => (c.date ? [c.date] : []));
    expect(dates(segs[0] as (typeof segs)[number])[0]).toBe('2026-01-01');
    expect(dates(segs[0] as (typeof segs)[number]).at(-1)).toBe('2026-04-30');
    expect(dates(segs[1] as (typeof segs)[number])[0]).toBe('2026-05-01');
    expect(dates(segs[1] as (typeof segs)[number]).at(-1)).toBe('2026-08-31');
    expect(dates(segs[2] as (typeof segs)[number])[0]).toBe('2026-09-01');
    expect(dates(segs[2] as (typeof segs)[number]).at(-1)).toBe('2026-12-31');
    const weekOf = (g: (typeof segs)[number]): WeekCell[] | undefined =>
      g.lines.find((l) => l.some((c) => c.date === '2026-04-30'));
    const w1 = weekOf(segs[0] as (typeof segs)[number]);
    expect(w1?.map((c) => c.date)).toEqual(['2026-04-27', '2026-04-28', '2026-04-29', '2026-04-30', null, null, null]);
    const w2 = (segs[1] as (typeof segs)[number]).lines[0];
    expect(w2?.map((c) => c.date)).toEqual([null, null, null, null, '2026-05-01', '2026-05-02', '2026-05-03']);
    const all = segs.flatMap(dates);
    expect(new Set(all).size).toBe(365);
  });

  it('segment candidates are the divisors of the month count, at most 6', () => {
    expect(segmentCandidates(12)).toEqual([1, 2, 3, 4, 6]);
    expect(segmentCandidates(6)).toEqual([1, 2, 3, 6]);
    expect(segmentCandidates(4)).toEqual([1, 2, 4]);
    expect(segmentCandidates(3)).toEqual([1, 3]);
    expect(segmentCandidates(1)).toEqual([1]);
  });
});
