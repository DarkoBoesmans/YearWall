import { daysInMonth, type IsoDate, isWeekend, toIsoDate, weekdayIndex } from './dates';
import type { Orientation } from './paper';

export interface GridCell {
  date: IsoDate | null;
  day: number;
  month: number;
  isWeekend: boolean;
}

export interface YearGrid {
  orientation: Orientation;
  rowLabels: string[];
  columnLabels: string[];
  /** Per slot (column in landscape, row in portrait): true on Saturday and Sunday, so the header can shade the band. */
  slotWeekends: boolean[];
  rows: GridCell[][];
}

export const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const WEEKDAY_INITIALS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** Slot of the 1st: its weekday, Monday = 0, so every month's Mondays share a slot. */
function monthOffset(year: number, month: number): number {
  return weekdayIndex(toIsoDate(year, month, 1));
}

/** The cell in `slot` of a month that starts at `offset`; slots before the 1st or after the last day are empty. */
function buildCell(year: number, month: number, slot: number, offset: number): GridCell {
  const day = slot - offset + 1;
  if (day < 1 || day > daysInMonth(year, month)) return { date: null, day: 0, month, isWeekend: false };
  const date = toIsoDate(year, month, day);
  return { date, day, month, isWeekend: isWeekend(date) };
}

/**
 * Month rows with weekdays aligned: each month starts in the slot of its 1st's weekday, so all Mondays line up and weekends
 * form bands. As many slots as the given months need (at most 37: a 31-day month starting on a Sunday).
 */
export function buildMonthGrid(year: number, months: number[], orientation: Orientation): YearGrid {
  const offsets = months.map((m) => monthOffset(year, m));
  const slotCount = Math.max(0, ...months.map((m, i) => (offsets[i] ?? 0) + daysInMonth(year, m)));
  const slots = Array.from({ length: slotCount }, (_, i) => i);
  const slotLabels = slots.map((s) => WEEKDAY_INITIALS[s % 7] ?? '');
  const slotWeekends = slots.map((s) => s % 7 >= 5);
  const monthLabels = months.map((m) => MONTH_SHORT[m - 1] ?? '');
  const cell = (i: number, s: number): GridCell => buildCell(year, months[i] ?? 1, s, offsets[i] ?? 0);
  if (orientation === 'landscape') {
    return {
      orientation,
      rowLabels: monthLabels,
      columnLabels: slotLabels,
      slotWeekends,
      rows: months.map((_, i) => slots.map((s) => cell(i, s))),
    };
  }
  return {
    orientation,
    rowLabels: slotLabels,
    columnLabels: monthLabels,
    slotWeekends,
    rows: slots.map((s) => months.map((_, i) => cell(i, s))),
  };
}

export function buildYearGrid(year: number, orientation: Orientation): YearGrid {
  return buildMonthGrid(year, Array.from({ length: 12 }, (_, i) => i + 1), orientation);
}
