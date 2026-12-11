import { describe, expect, it } from 'vitest';
import {
  hasSchoolHolidayData,
  SCHOOL_HOLIDAY_ATTRIBUTION,
  schoolHolidays,
  type SchoolHolidayData,
} from '../../src/sources/school-holidays';

const data: SchoolHolidayData = {
  source: 'x',
  fetchedAt: '2026-12-11T00:00:00Z',
  holidays: [
    { community: 'BE-NL', start: '2026-12-21', end: '2027-01-03', name: 'Winter Holidays' },
    { community: 'BE-NL', start: '2027-02-08', end: '2027-02-14', name: 'Carnival Holidays' },
    { community: 'BE-FR', start: '2027-02-22', end: '2027-03-07', name: 'Carnival Holidays' },
  ],
};

describe('school holidays', () => {
  it('returns overlapping ranges for a community, sorted, unclipped', () => {
    const ranges = schoolHolidays(2027, 'BE-NL', data);
    expect(ranges.map((r) => r.name)).toEqual(['Winter Holidays', 'Carnival Holidays']);
    expect(ranges[0]).toEqual({ start: '2026-12-21', end: '2027-01-03', name: 'Winter Holidays' });
    expect(schoolHolidays(2027, 'BE-FR', data)).toHaveLength(1);
  });

  it('returns nothing for missing community or year', () => {
    expect(schoolHolidays(2027, 'BE-DE', data)).toEqual([]);
    expect(schoolHolidays(2030, 'BE-NL', data)).toEqual([]);
  });

  it('reports data availability', () => {
    expect(hasSchoolHolidayData(2027, 'BE-NL', data)).toBe(true);
    expect(hasSchoolHolidayData(2026, 'BE-NL', data)).toBe(true);
    expect(hasSchoolHolidayData(2027, 'BE-DE', data)).toBe(false);
    expect(hasSchoolHolidayData(2030, 'BE-NL', data)).toBe(false);
    // 2028 is only reached by a range that started in 2027: no data of its own
    expect(hasSchoolHolidayData(2028, 'BE-NL', { ...data, holidays: [{ community: 'BE-NL', start: '2027-12-20', end: '2028-01-02', name: 'W' }] })).toBe(false);
  });

  it('exposes the attribution text', () => {
    expect(SCHOOL_HOLIDAY_ATTRIBUTION).toBe('School holidays: OpenHolidays API (ODbL)');
  });

  it('bundled data has Flemish holidays for the current year', () => {
    expect(hasSchoolHolidayData(new Date().getFullYear(), 'BE-NL')).toBe(true);
  });
});
