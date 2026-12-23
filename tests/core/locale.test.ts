import { describe, expect, it } from 'vitest';
import { belgianPublicHolidays } from '../../src/core/be-holidays';
import { weekdayInitial, weekdayShort } from '../../src/core/dates';
import { buildYearGrid } from '../../src/core/grid';
import {
  DEFAULT_LOCALE,
  LANGS,
  longestMm,
  monthName,
  monthNames,
  namesFit,
  parseLocale,
  PUBLIC_HOLIDAY_NAMES,
  schoolHolidayName,
  weekdayInitials,
  weekdayName,
  weekdayNames,
  WORDS,
} from '../../src/core/locale';
import { periodOptionLabel, periodTitle } from '../../src/core/period';

describe('locale tables', () => {
  it('has seven weekdays and twelve months, short and long, in every language', () => {
    for (const lang of LANGS) {
      for (const length of ['short', 'long'] as const) {
        expect(weekdayNames(lang, length)).toHaveLength(7);
        expect(monthNames(lang, length)).toHaveLength(12);
        expect(new Set(monthNames(lang, length)).size).toBe(12);
      }
      expect(weekdayNames(lang, 'short').every((n) => n.length === 2)).toBe(true);
      expect(monthNames(lang, 'short').every((n) => n.length >= 3 && n.length <= 5)).toBe(true);
    }
  });

  it('capitalises every name and every fixed word (one rule: poster labels start with a capital)', () => {
    const capital = (s: string) => s.charAt(0) === s.charAt(0).toUpperCase() && s.charAt(0) !== s.charAt(0).toLowerCase();
    for (const lang of LANGS) {
      const names = [...weekdayNames(lang, 'short'), ...weekdayNames(lang, 'long'), ...monthNames(lang, 'short'), ...monthNames(lang, 'long'), ...weekdayInitials(lang)];
      expect(names.filter((n) => !capital(n))).toEqual([]);
      const w = WORDS[lang];
      const words = [w.date, w.yearPlan, w.bigGoal, w.adventures, w.habits, w.todo, w.notes, w.legend, w.publicHolidays, w.schoolHolidays, w.doneToday, ...Object.values(w.categories)];
      expect(words.filter((n) => !capital(n))).toEqual([]);
      expect(Object.values(PUBLIC_HOLIDAY_NAMES).map((h) => h[lang]).filter((n) => !capital(n))).toEqual([]);
    }
  });

  it('spells the agreed names', () => {
    expect(weekdayNames('nl', 'short')).toEqual(['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo']);
    expect(weekdayNames('fr', 'short')).toEqual(['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di']);
    expect(weekdayNames('de', 'short')).toEqual(['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']);
    expect(weekdayNames('en', 'short')).toEqual(['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']);
    expect(monthNames('nl', 'short')).toEqual(['Jan', 'Feb', 'Mrt', 'Apr', 'Mei', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dec']);
    expect(monthNames('fr', 'short')).toEqual(['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.']);
    expect(monthNames('de', 'short')).toEqual(['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']);
    expect(monthName(3, 'nl', 'long')).toBe('Maart');
    expect(monthName(2, 'fr', 'long')).toBe('Février');
    expect(monthName(12, 'de', 'long')).toBe('Dezember');
    expect(weekdayName(2, 'de', 'long')).toBe('Mittwoch');
    expect(weekdayInitials('en')).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S']);
    expect(weekdayInitials('nl')).toEqual(['M', 'D', 'W', 'D', 'V', 'Z', 'Z']);
    expect(weekdayInitials('fr')).toEqual(['L', 'M', 'M', 'J', 'V', 'S', 'D']);
  });

  it('out of range gives an empty string', () => {
    expect(weekdayName(7, 'en')).toBe('');
    expect(monthName(0, 'nl')).toBe('');
  });
});

describe('parseLocale', () => {
  it('defaults to English with short names', () => {
    expect(parseLocale(undefined)).toEqual(DEFAULT_LOCALE);
    expect(parseLocale(undefined)).not.toBe(DEFAULT_LOCALE);
    expect(parseLocale({ lang: 'de', weekdays: 'long' })).toEqual({ lang: 'de', weekdays: 'long', months: 'short' });
    expect(parseLocale({ lang: 'es', weekdays: 'tiny', months: 'long' })).toEqual({ lang: 'en', weekdays: 'short', months: 'long' });
    expect(parseLocale([1])).toEqual(DEFAULT_LOCALE);
  });
});

describe('names in use', () => {
  it('dates and the months grid name weekdays in the given language, English by default', () => {
    expect(weekdayShort('2027-01-01')).toBe('Fr');
    expect(weekdayShort('2027-01-01', 'nl')).toBe('Vr');
    expect(weekdayInitial('2027-01-03', 'fr')).toBe('D');
    const nl = buildYearGrid(2027, 'landscape', 'nl');
    expect(nl.rowLabels.slice(0, 3)).toEqual(['Jan', 'Feb', 'Mrt']);
    expect(nl.rows[0]?.[0]?.weekdayShort).toBe('Vr');
    expect(buildYearGrid(2027, 'portrait', 'de').columnLabels[2]).toBe('Mär');
  });

  it('period titles: month sheets in full, ranges at the chosen length, the quarter letter per language', () => {
    expect(periodTitle({ kind: 'month', index: 3 }, { lang: 'nl', months: 'short' })).toBe('Maart');
    expect(periodTitle({ kind: 'quarter', index: 1 }, { lang: 'en', months: 'short' })).toBe(periodOptionLabel({ kind: 'quarter', index: 1 }));
    expect(periodTitle({ kind: 'quarter', index: 2 }, { lang: 'nl', months: 'short' })).toBe('K2 (Apr – Jun)');
    expect(periodTitle({ kind: 'quarter', index: 1 }, { lang: 'fr', months: 'long' })).toBe('T1 (Janvier – Mars)');
    expect(periodTitle({ kind: 'half', index: 2 }, { lang: 'de', months: 'short' })).toBe('Jul – Dez');
    expect(periodTitle({ kind: 'year' }, { lang: 'de', months: 'long' })).toBe('');
  });

  it('Belgian public holidays in four languages, same dates', () => {
    const en = belgianPublicHolidays(2027);
    for (const lang of LANGS) expect(belgianPublicHolidays(2027, lang).map((h) => h.date)).toEqual(en.map((h) => h.date));
    expect(belgianPublicHolidays(2027, 'nl').find((h) => h.date === '2027-07-21')?.name).toBe('Nationale feestdag');
    expect(belgianPublicHolidays(2027, 'fr').find((h) => h.date === '2027-12-25')?.name).toBe('Noël');
    expect(belgianPublicHolidays(2027, 'de').find((h) => h.date === '2027-01-01')?.name).toBe('Neujahr');
    expect(en.find((h) => h.date === '2027-07-21')?.name).toBe('Belgian National Day');
  });

  it('school-holiday names: known ones translated, unknown ones kept', () => {
    expect(schoolHolidayName('Summer Holidays', 'nl')).toBe('Zomervakantie');
    expect(schoolHolidayName('Carnival Holidays', 'fr')).toBe('Vacances de détente');
    expect(schoolHolidayName('Summer Holidays', 'en')).toBe('Summer Holidays');
    expect(schoolHolidayName('Something new', 'de')).toBe('Something new');
  });
});

describe('fit', () => {
  it('namesFit compares the estimated width of every name with the box', () => {
    expect(namesFit(['Monday'], 4, 6 * 4 * 0.6, 0.6)).toBe(true);
    expect(namesFit(['Monday', 'Wednesday'], 4, 6 * 4 * 0.6, 0.6)).toBe(false);
    expect(longestMm(['Mo', 'Wednesday'], 2, 0.5)).toBe(9);
  });
});
