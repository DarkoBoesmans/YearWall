import { describe, expect, it } from 'vitest';
import { buildYearGrid, type GridCell, type YearGrid } from '../../src/core/grid';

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
});
