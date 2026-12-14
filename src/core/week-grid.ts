import { daysInMonth, type IsoDate, toIsoDate, weekdayIndex } from './dates';
import { type Period, periodMonths } from './period';

export interface WeekCellEdges {
  top: boolean;
  right: boolean;
  bottom: boolean;
  left: boolean;
}

export interface WeekCell {
  date: IsoDate | null;
  day: number;
  month: number;
  isWeekend: boolean;
  isMonthStart: boolean;
  edges: WeekCellEdges;
  /** True where the neighbour is an outside (blank) cell or does not exist (grid edge). */
  outer: WeekCellEdges;
}

export interface WeekGrid {
  lines: WeekCell[][];
  /** One label per month: the first line with at least 4 of its days, else the line with the most (earlier on a tie). */
  monthLabels: { month: number; line: number }[];
}

const DAY_MS = 86_400_000;

function utcMs(date: IsoDate): number {
  return Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
}

interface Slot {
  date: IsoDate | null;
  day: number;
  month: number;
}

/**
 * Lays [start, end] out one Monday-first week per line. Edges flag a month
 * boundary between two in-range cells; outside cells never produce edges.
 */
export function buildWeekGrid(range: { start: IsoDate; end: IsoDate }): WeekGrid {
  const offset = weekdayIndex(range.start);
  const dayCount = Math.round((utcMs(range.end) - utcMs(range.start)) / DAY_MS) + 1;
  const lineCount = Math.ceil((offset + dayCount) / 7);
  const startMs = utcMs(range.start);

  const slots: Slot[] = Array.from({ length: lineCount * 7 }, (_, i) => {
    const n = i - offset;
    if (n < 0 || n >= dayCount) return { date: null, day: 0, month: 0 };
    const d = new Date(startMs + n * DAY_MS);
    const month = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    return { date: toIsoDate(d.getUTCFullYear(), month, day), day, month };
  });

  const differs = (i: number, j: number): boolean => {
    const a = slots[i];
    const b = slots[j];
    return a !== undefined && b !== undefined && a.date !== null && b.date !== null && a.month !== b.month;
  };

  const outside = (i: number, inRow: boolean): boolean => {
    if (!inRow) return true;
    const a = slots[i];
    return a === undefined || a.date === null;
  };

  const lines: WeekCell[][] = [];
  const dayCounts = new Map<number, number[]>();
  slots.forEach((slot, i) => {
    const line = Math.floor(i / 7);
    const col = i % 7;
    if (col === 0) lines.push([]);
    const inRange = slot.date !== null;
    const isMonthStart = inRange && slot.day === 1;
    if (inRange) {
      const counts = dayCounts.get(slot.month) ?? Array.from({ length: lineCount }, () => 0);
      counts[line] = (counts[line] ?? 0) + 1;
      dayCounts.set(slot.month, counts);
    }
    lines[line]?.push({
      date: slot.date,
      day: slot.day,
      month: slot.month,
      isWeekend: col >= 5,
      isMonthStart,
      edges: {
        top: differs(i, i - 7),
        bottom: differs(i, i + 7),
        left: col > 0 && differs(i, i - 1),
        right: col < 6 && differs(i, i + 1),
      },
      outer: {
        top: outside(i - 7, i - 7 >= 0),
        bottom: outside(i + 7, i + 7 < slots.length),
        left: outside(i - 1, col > 0),
        right: outside(i + 1, col < 6),
      },
    });
  });

  const monthLabels = [...dayCounts.entries()]
    .sort(([a], [b]) => a - b)
    .map(([month, counts]) => {
      const mostly = counts.findIndex((n) => n >= 4);
      return { month, line: mostly >= 0 ? mostly : counts.indexOf(Math.max(...counts)) };
    });

  return { lines, monthLabels };
}

/** Divisors of the month count, at most 6: the possible segment counts. */
export function segmentCandidates(monthCount: number): number[] {
  return Array.from({ length: Math.min(6, monthCount) }, (_, i) => i + 1).filter((k) => monthCount % k === 0);
}

/**
 * Splits the period's months into k equal consecutive groups, each its own week grid.
 * A week crossing a group boundary appears in both, blank outside its own group.
 */
export function buildWeekSegments(year: number, period: Period, k: number): WeekGrid[] {
  const months = periodMonths(period);
  const size = Math.max(1, Math.floor(months.length / Math.max(1, k)));
  const groups: number[][] = [];
  for (let i = 0; i < months.length; i += size) groups.push(months.slice(i, i + size));
  return groups.map((group) => {
    const first = group[0] ?? 1;
    const last = group[group.length - 1] ?? first;
    return buildWeekGrid({ start: toIsoDate(year, first, 1), end: toIsoDate(year, last, daysInMonth(year, last)) });
  });
}
