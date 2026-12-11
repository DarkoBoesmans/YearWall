import { toIsoDate, type IsoDate } from './dates';

export interface Holiday {
  date: IsoDate;
  name: string;
}

/** Anonymous Gregorian algorithm (Meeus/Jones/Butcher). */
export function easterSunday(year: number): IsoDate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return toIsoDate(year, month, day);
}

function addDays(date: IsoDate, days: number): IsoDate {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  const d = Number(date.slice(8, 10));
  const shifted = new Date(Date.UTC(y, m - 1, d + days));
  return toIsoDate(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
}

export function belgianPublicHolidays(year: number): Holiday[] {
  const easter = easterSunday(year);
  const holidays: Holiday[] = [
    { date: toIsoDate(year, 1, 1), name: "New Year's Day" },
    { date: addDays(easter, 1), name: 'Easter Monday' },
    { date: toIsoDate(year, 5, 1), name: 'Labour Day' },
    { date: addDays(easter, 39), name: 'Ascension Day' },
    { date: addDays(easter, 50), name: 'Whit Monday' },
    { date: toIsoDate(year, 7, 21), name: 'Belgian National Day' },
    { date: toIsoDate(year, 8, 15), name: 'Assumption Day' },
    { date: toIsoDate(year, 11, 1), name: "All Saints' Day" },
    { date: toIsoDate(year, 11, 11), name: 'Armistice Day' },
    { date: toIsoDate(year, 12, 25), name: 'Christmas Day' },
  ];
  return holidays.sort((x, y) => x.date.localeCompare(y.date));
}
