import { describe, expect, it } from 'vitest';
import { belgianPublicHolidays, easterSunday } from '../../src/core/be-holidays';

describe('easterSunday', () => {
  it('computes known Easter dates', () => {
    expect(easterSunday(2026)).toBe('2026-04-05');
    expect(easterSunday(2027)).toBe('2027-03-28');
    expect(easterSunday(2028)).toBe('2028-04-16');
    expect(easterSunday(2000)).toBe('2000-04-23');
  });
});

describe('belgianPublicHolidays', () => {
  it('returns the 10 holidays sorted by date', () => {
    const h = belgianPublicHolidays(2027);
    expect(h).toHaveLength(10);
    expect(h.map((x) => x.date)).toEqual([
      '2027-01-01', '2027-03-29', '2027-05-01', '2027-05-06', '2027-05-17',
      '2027-07-21', '2027-08-15', '2027-11-01', '2027-11-11', '2027-12-25',
    ]);
    expect(h[1]).toEqual({ date: '2027-03-29', name: 'Easter Monday' });
  });

  it('places Ascension Day 39 days after Easter', () => {
    expect(belgianPublicHolidays(2026).find((x) => x.name === 'Ascension Day')?.date).toBe('2026-05-14');
  });
});
