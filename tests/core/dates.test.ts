import { describe, expect, it } from 'vitest';
import {
  daysInMonth,
  isLeapYear,
  isWeekend,
  toIsoDate,
  todayIso,
  weekdayIndex,
  weekdayInitial,
  weekdayShort,
} from '../../src/core/dates';

describe('dates', () => {
  it('detects leap years', () => {
    expect(isLeapYear(2028)).toBe(true);
    expect(isLeapYear(2027)).toBe(false);
    expect(isLeapYear(2100)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
  });

  it('counts days in a month', () => {
    expect(daysInMonth(2027, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2027, 4)).toBe(30);
    expect(daysInMonth(2027, 12)).toBe(31);
  });

  it('formats ISO dates', () => {
    expect(toIsoDate(2027, 3, 5)).toBe('2027-03-05');
  });

  it('computes Monday-based weekdays independent of DST', () => {
    expect(weekdayIndex('2027-01-01')).toBe(4);
    expect(weekdayInitial('2027-01-04')).toBe('M');
    expect(weekdayShort('2027-01-04')).toBe('Mo');
    expect(weekdayShort('2026-01-01')).toBe('Th');
    expect(weekdayShort('2027-10-31')).toBe('Su');
    expect(isWeekend('2027-03-27')).toBe(true);
    expect(weekdayIndex('2027-03-28')).toBe(6);
    expect(weekdayIndex('2027-10-31')).toBe(6);
  });

  it('returns the local calendar date of now', () => {
    expect(todayIso(new Date(2027, 0, 1, 0, 30))).toBe('2027-01-01');
  });
});
