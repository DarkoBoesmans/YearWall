import { isRealDate, type IsoDate } from '../core/dates';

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
