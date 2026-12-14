import { isRealDate, type IsoDate } from '../core/dates';
import type { CalendarDocument } from './document';

export type Quarter = 'q1' | 'q2' | 'q3' | 'q4';
export const QUARTERS: readonly Quarter[] = ['q1', 'q2', 'q3', 'q4'];
export type HabitLog = Record<Quarter, IsoDate[]>;

export function emptyHabitLog(): HabitLog {
  return { q1: [], q2: [], q3: [], q4: [] };
}

export function parseHabitLog(value: unknown): HabitLog {
  const input = typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const log = emptyHabitLog();
  for (const q of QUARTERS) {
    const dates = input[q];
    if (Array.isArray(dates)) log[q] = [...new Set((dates as unknown[]).filter(isRealDate))].sort();
  }
  return log;
}

export function quarterOf(date: IsoDate): Quarter {
  const month = Number(date.slice(5, 7));
  return QUARTERS[Math.min(3, Math.max(0, Math.floor((month - 1) / 3)))] ?? 'q1';
}

/** Adds the day to the quarter's log, or removes it when already there. The log stays sorted. */
export function toggleHabitDay(doc: CalendarDocument, quarter: Quarter, date: IsoDate): CalendarDocument {
  const days = doc.habitLog[quarter];
  const next = days.includes(date) ? days.filter((d) => d !== date) : [...days, date].sort();
  return { ...doc, habitLog: { ...doc.habitLog, [quarter]: next } };
}

export function daysInQuarter(log: HabitLog, quarter: Quarter): number {
  return log[quarter].length;
}
