import { describe, expect, it } from 'vitest';
import { periodRange } from '../../src/core/period';
import { buildWeekGrid, type WeekCell } from '../../src/core/week-grid';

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
    const jun = g.monthStarts.find((m) => m.month === 6);
    expect(jun).toBeDefined();
    const line = jun?.line ?? -1;
    for (let c = 0; c < 7; c++) expect(edgeNames(cell(g.lines, line, c))).toEqual(['top']);
    for (let c = 0; c < 7; c++) expect(edgeNames(cell(g.lines, line - 1, c))).toEqual(['bottom']);
  });

  it('month period May 2026: 5 lines, outside cells never get edges', () => {
    const g = buildWeekGrid(periodRange(2026, { kind: 'month', index: 5 }));
    expect(g.lines).toHaveLength(5);
    expect(g.monthStarts).toEqual([{ month: 5, line: 0 }]);
    expect(cell(g.lines, 0, 3).date).toBeNull();
    expect(cell(g.lines, 0, 4).date).toBe('2026-05-01');
    expect(g.lines.flat().every((c) => edgeNames(c).length === 0)).toBe(true);
  });

  it('Q2 2026: 14 lines, monthStarts, trailing outside cells keep weekend flags', () => {
    const g = buildWeekGrid(periodRange(2026, { kind: 'quarter', index: 2 }));
    expect(g.lines).toHaveLength(14);
    expect(g.monthStarts).toEqual([
      { month: 4, line: 0 },
      { month: 5, line: 4 },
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
