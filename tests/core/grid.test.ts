import { describe, expect, it } from 'vitest';
import { buildMonthGrid, buildYearGrid, type GridCell, type YearGrid } from '../../src/core/grid';

function cellAt(grid: YearGrid, row: number, col: number): GridCell {
  const cell = grid.rows[row]?.[col];
  if (!cell) throw new Error(`no cell at ${row},${col}`);
  return cell;
}

describe('buildYearGrid', () => {
  it('builds landscape grid', () => {
    const l = buildYearGrid(2027, 'landscape');
    expect(l.rows).toHaveLength(12);
    expect(l.rows[0]).toHaveLength(31);
    expect(l.rowLabels[0]).toBe('Jan');
    expect(l.columnLabels[0]).toBe('1');
    expect(cellAt(l, 1, 28).date).toBeNull();
    expect(cellAt(buildYearGrid(2028, 'landscape'), 1, 28).date).toBe('2028-02-29');
    expect(cellAt(l, 0, 1).isWeekend).toBe(true);
  });

  it('builds portrait grid', () => {
    const p = buildYearGrid(2027, 'portrait');
    expect(p.rows).toHaveLength(31);
    expect(p.rows[0]).toHaveLength(12);
    expect(cellAt(p, 30, 3).date).toBeNull();
    expect(p.columnLabels[11]).toBe('Dec');
    expect(p.rowLabels[30]).toBe('31');
  });

  it('fills missing days with placeholder positions', () => {
    const cell = cellAt(buildYearGrid(2027, 'landscape'), 1, 28);
    expect(cell).toEqual({ date: null, day: 29, month: 2, weekdayInitial: '', isWeekend: false });
  });

  it('portrait and landscape agree cell for cell', () => {
    for (const year of [2027, 2028]) {
      const p = buildYearGrid(year, 'portrait');
      const l = buildYearGrid(year, 'landscape');
      for (let d = 0; d < 31; d++) {
        for (let m = 0; m < 12; m++) {
          expect(cellAt(p, d, m)).toEqual(cellAt(l, m, d));
        }
      }
    }
  });

  it('handles 29 Feb in portrait by year', () => {
    expect(cellAt(buildYearGrid(2028, 'portrait'), 28, 1).date).toBe('2028-02-29');
    expect(cellAt(buildYearGrid(2100, 'portrait'), 28, 1).date).toBeNull();
    expect(cellAt(buildYearGrid(2000, 'portrait'), 28, 1).date).toBe('2000-02-29');
  });
});

describe('buildMonthGrid', () => {
  it('restricts landscape rows to the given months', () => {
    const g = buildMonthGrid(2026, [5, 6], 'landscape');
    expect(g.rows).toHaveLength(2);
    expect(g.rowLabels).toEqual(['May', 'Jun']);
    expect(cellAt(g, 1, 30).date).toBeNull();
    expect(cellAt(g, 0, 30).date).toBe('2026-05-31');
  });

  it('restricts portrait columns to the given months', () => {
    const g = buildMonthGrid(2026, [5, 6], 'portrait');
    expect(g.rows).toHaveLength(31);
    expect(g.rows[0]).toHaveLength(2);
    expect(g.columnLabels).toEqual(['May', 'Jun']);
  });
});
