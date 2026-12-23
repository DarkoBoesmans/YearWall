import { toIsoDate, type IsoDate } from './dates';
import { PUBLIC_HOLIDAY_NAMES, type Lang, type PublicHolidayId } from './locale';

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

/** Belgium's ten public holidays, named in `lang`. */
export function belgianPublicHolidays(year: number, lang: Lang = 'en'): Holiday[] {
  const easter = easterSunday(year);
  const days: Array<[IsoDate, PublicHolidayId]> = [
    [toIsoDate(year, 1, 1), 'newYear'],
    [addDays(easter, 1), 'easterMonday'],
    [toIsoDate(year, 5, 1), 'labourDay'],
    [addDays(easter, 39), 'ascension'],
    [addDays(easter, 50), 'whitMonday'],
    [toIsoDate(year, 7, 21), 'nationalDay'],
    [toIsoDate(year, 8, 15), 'assumption'],
    [toIsoDate(year, 11, 1), 'allSaints'],
    [toIsoDate(year, 11, 11), 'armistice'],
    [toIsoDate(year, 12, 25), 'christmas'],
  ];
  return days.map(([date, id]) => ({ date, name: PUBLIC_HOLIDAY_NAMES[id][lang] })).sort((x, y) => x.date.localeCompare(y.date));
}
