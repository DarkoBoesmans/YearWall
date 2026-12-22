import { daysInMonth, type IsoDate, isWeekend, toIsoDate, weekdayShort } from './dates';
import type { Orientation } from './paper';

export interface GridCell {
  date: IsoDate | null;
  day: number;
  month: number;
  /** Two-letter weekday (Mo ... Su); empty for a day the month does not have. */
  weekdayShort: string;
  isWeekend: boolean;
}

export interface YearGrid {
  orientation: Orientation;
  rowLabels: string[];
  columnLabels: string[];
  rows: GridCell[][];
}

export const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The date header: 1 ... 31 (columns in landscape, rows in portrait). The corner says "Date" so it never reads as weekdays. */
const DAY_LABELS = Array.from({ length: 31 }, (_, i) => String(i + 1));

function buildCell(year: number, month: number, day: number): GridCell {
  if (day > daysInMonth(year, month)) {
    return { date: null, day, month, weekdayShort: '', isWeekend: false };
  }
  const date = toIsoDate(year, month, day);
  return { date, day, month, weekdayShort: weekdayShort(date), isWeekend: isWeekend(date) };
}

export function buildMonthGrid(year: number, months: number[], orientation: Orientation): YearGrid {
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  const monthLabels = months.map((m) => MONTH_SHORT[m - 1] ?? '');
  if (orientation === 'landscape') {
    return {
      orientation,
      rowLabels: monthLabels,
      columnLabels: [...DAY_LABELS],
      rows: months.map((m) => days.map((d) => buildCell(year, m, d))),
    };
  }
  return {
    orientation,
    rowLabels: [...DAY_LABELS],
    columnLabels: monthLabels,
    rows: days.map((d) => months.map((m) => buildCell(year, m, d))),
  };
}

export function buildYearGrid(year: number, orientation: Orientation): YearGrid {
  return buildMonthGrid(year, Array.from({ length: 12 }, (_, i) => i + 1), orientation);
}
