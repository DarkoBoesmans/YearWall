import { weekdayInitialOf, weekdayName, type Lang } from './locale';

export type IsoDate = string;

const pad = (n: number, width: number): string => String(n).padStart(width, '0');

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function toIsoDate(year: number, month: number, day: number): IsoDate {
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

/** 0 = Monday ... 6 = Sunday. */
export function weekdayIndex(date: IsoDate): number {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  const sundayBased = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return (sundayBased + 6) % 7;
}

export function weekdayInitial(date: IsoDate, lang: Lang = 'en'): string {
  return weekdayInitialOf(weekdayIndex(date), lang);
}

/** Two-letter weekday (Mo ... Su; Ma ... Zo in Dutch), so a day cell says plainly which day it is. */
export function weekdayShort(date: IsoDate, lang: Lang = 'en'): string {
  return weekdayName(weekdayIndex(date), lang, 'short');
}

export function isWeekend(date: IsoDate): boolean {
  return weekdayIndex(date) >= 5;
}

export function todayIso(now: Date = new Date()): IsoDate {
  return toIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function isRealDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  return (m ?? 0) >= 1 && (m ?? 0) <= 12 && (d ?? 0) >= 1 && (d ?? 0) <= daysInMonth(y ?? 0, m ?? 0);
}
