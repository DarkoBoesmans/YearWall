import { type IsoDate, toIsoDate, weekdayIndex } from './dates';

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
}

export interface WeekGrid {
  lines: WeekCell[][];
  monthStarts: { month: number; line: number }[];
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

  const lines: WeekCell[][] = [];
  const monthStarts: { month: number; line: number }[] = [];
  slots.forEach((slot, i) => {
    const line = Math.floor(i / 7);
    const col = i % 7;
    if (col === 0) lines.push([]);
    const inRange = slot.date !== null;
    const isMonthStart = inRange && slot.day === 1;
    if (isMonthStart) monthStarts.push({ month: slot.month, line });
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
    });
  });

  return { lines, monthStarts };
}
