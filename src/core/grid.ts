import { daysInMonth, type IsoDate, isWeekend, toIsoDate, weekdayShort } from './dates';
import { monthNames, type Lang } from './locale';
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

/** English short month names (the editor's); the poster takes its own from the poster language. */
export const MONTH_SHORT = monthNames('en', 'short');

/** The date header: 1 ... 31 (columns in landscape, rows in portrait). The corner says "Date" so it never reads as weekdays. */
const DAY_LABELS = Array.from({ length: 31 }, (_, i) => String(i + 1));

function buildCell(year: number, month: number, day: number, lang: Lang): GridCell {
  if (day > daysInMonth(year, month)) {
    return { date: null, day, month, weekdayShort: '', isWeekend: false };
  }
  const date = toIsoDate(year, month, day);
  return { date, day, month, weekdayShort: weekdayShort(date, lang), isWeekend: isWeekend(date) };
}

/** `lang` names the months and weekdays (short); the renderer swaps in long names where they fit. */
export function buildMonthGrid(year: number, months: number[], orientation: Orientation, lang: Lang = 'en'): YearGrid {
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  const short = monthNames(lang, 'short');
  const monthLabels = months.map((m) => short[m - 1] ?? '');
  if (orientation === 'landscape') {
    return {
      orientation,
      rowLabels: monthLabels,
      columnLabels: [...DAY_LABELS],
      rows: months.map((m) => days.map((d) => buildCell(year, m, d, lang))),
    };
  }
  return {
    orientation,
    rowLabels: [...DAY_LABELS],
    columnLabels: monthLabels,
    rows: days.map((d) => months.map((m) => buildCell(year, m, d, lang))),
  };
}

export function buildYearGrid(year: number, orientation: Orientation, lang: Lang = 'en'): YearGrid {
  return buildMonthGrid(year, Array.from({ length: 12 }, (_, i) => i + 1), orientation, lang);
}
