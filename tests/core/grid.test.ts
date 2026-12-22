import { describe, expect, it } from 'vitest';
import { weekdayIndex } from '../../src/core/dates';
import { buildMonthGrid, buildYearGrid, type GridCell, type YearGrid } from '../../src/core/grid';

function cellAt(grid: YearGrid, row: number, col: number): GridCell {
  const cell = grid.rows[row]?.[col];
  if (!cell) throw new Error(`no cell at ${row},${col}`);
  return cell;
}

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

describe('buildYearGrid', () => {
  it('aligns weekdays in landscape: Jan 2026 starts on Thursday, slot 3', () => {
    const l = buildYearGrid(2026, 'landscape');
    expect(l.rows).toHaveLength(12);
    expect(l.rowLabels[0]).toBe('Jan');
    expect(cellAt(l, 0, 2).date).toBeNull();
    expect(cellAt(l, 0, 3).date).toBe('2026-01-01');
    expect(cellAt(l, 0, 33).date).toBe('2026-01-31');
    expect(cellAt(l, 0, 34).date).toBeNull();
  });

  it('uses as many slots as the longest month needs (37 in 2026: March starts on Sunday)', () => {
    const l = buildYearGrid(2026, 'landscape');
    expect(l.columnLabels).toHaveLength(37);
    expect(l.rows.every((r) => r.length === 37)).toBe(true);
    expect(cellAt(l, 2, 6).date).toBe('2026-03-01');
    expect(cellAt(l, 2, 36).date).toBe('2026-03-31');
  });

  it('labels slots with repeating weekday initials and marks the weekend slots', () => {
    const l = buildYearGrid(2026, 'landscape');
    expect(l.columnLabels).toEqual(Array.from({ length: 37 }, (_, i) => WEEK[i % 7]));
    expect(l.slotWeekends.slice(0, 7)).toEqual([false, false, false, false, false, true, true]);
    expect(l.slotWeekends).toHaveLength(37);
  });

  it('lines up Mondays: every real cell in a slot shares that slot weekday', () => {
    for (const year of [2026, 2027, 2028, 2100]) {
      const l = buildYearGrid(year, 'landscape');
      for (const row of l.rows) {
        row.forEach((c, s) => {
          if (c.date !== null) {
            expect(weekdayIndex(c.date)).toBe(s % 7);
            expect(c.isWeekend).toBe(l.slotWeekends[s]);
          }
        });
      }
    }
  });

  it('shows every date of the year exactly once', () => {
    for (const year of [2026, 2028]) {
      for (const orientation of ['landscape', 'portrait'] as const) {
        const dates = buildYearGrid(year, orientation).rows.flat().flatMap((c) => (c.date === null ? [] : [c.date]));
        expect(dates).toHaveLength(year === 2028 ? 366 : 365);
        expect(new Set(dates).size).toBe(dates.length);
      }
    }
  });

  it('builds the portrait grid as the transpose', () => {
    for (const year of [2026, 2027, 2028]) {
      const p = buildYearGrid(year, 'portrait');
      const l = buildYearGrid(year, 'landscape');
      expect(p.rowLabels).toEqual(l.columnLabels);
      expect(p.columnLabels).toEqual(l.rowLabels);
      expect(p.slotWeekends).toEqual(l.slotWeekends);
      expect(p.rows).toHaveLength(l.columnLabels.length);
      for (let s = 0; s < l.columnLabels.length; s++) {
        for (let m = 0; m < 12; m++) expect(cellAt(p, s, m)).toEqual(cellAt(l, m, s));
      }
    }
  });

  it('fills slots outside a month with empty placeholders', () => {
    const l = buildYearGrid(2026, 'landscape');
    expect(cellAt(l, 0, 0)).toEqual({ date: null, day: 0, month: 1, isWeekend: false });
    expect(cellAt(l, 1, 34)).toEqual({ date: null, day: 0, month: 2, isWeekend: false });
  });

  it('handles 29 Feb by year', () => {
    // Feb 2028 starts on Tuesday (slot 1), so the 29th sits in slot 29.
    expect(cellAt(buildYearGrid(2028, 'portrait'), 29, 1).date).toBe('2028-02-29');
    // Feb 2100 starts on Monday: no 29th, slot 28 is empty.
    expect(cellAt(buildYearGrid(2100, 'portrait'), 28, 1).date).toBeNull();
  });
});

describe('buildMonthGrid', () => {
  it('only uses the slots the given months need', () => {
    expect(buildMonthGrid(2026, [1, 2, 3], 'landscape').columnLabels).toHaveLength(37);
    expect(buildMonthGrid(2027, [1, 2, 3], 'landscape').columnLabels).toHaveLength(35);
    // Jun 2026 starts on Monday: 30 slots.
    expect(buildMonthGrid(2026, [6], 'landscape').columnLabels).toHaveLength(30);
  });

  it('restricts landscape rows to the given months', () => {
    const g = buildMonthGrid(2026, [5, 6], 'landscape');
    expect(g.rows).toHaveLength(2);
    expect(g.rowLabels).toEqual(['May', 'Jun']);
    // May 2026 starts on Friday (slot 4) and runs to slot 34; June starts on Monday.
    expect(g.columnLabels).toHaveLength(35);
    expect(cellAt(g, 0, 34).date).toBe('2026-05-31');
    expect(cellAt(g, 1, 0).date).toBe('2026-06-01');
    expect(cellAt(g, 1, 30).date).toBeNull();
  });

  it('restricts portrait columns to the given months', () => {
    const g = buildMonthGrid(2026, [5, 6], 'portrait');
    expect(g.rows).toHaveLength(35);
    expect(g.rows[0]).toHaveLength(2);
    expect(g.columnLabels).toEqual(['May', 'Jun']);
  });
});
