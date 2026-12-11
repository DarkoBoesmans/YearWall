import type { IsoDate } from '../core/dates';
import bundled from './data/school-holidays-be.json';

export type Community = 'BE-NL' | 'BE-FR' | 'BE-DE';

export interface DateRange {
  start: IsoDate;
  end: IsoDate; // inclusive
  name: string;
}

export interface SchoolHolidayData {
  source: string;
  fetchedAt: string;
  holidays: Array<DateRange & { community: Community }>;
}

export const SCHOOL_HOLIDAY_ATTRIBUTION = 'School holidays: OpenHolidays API (ODbL)';

export const COMMUNITIES: readonly Community[] = ['BE-NL', 'BE-FR', 'BE-DE'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isHoliday(value: unknown): value is SchoolHolidayData['holidays'][number] {
  return (
    isRecord(value) &&
    typeof value.community === 'string' &&
    (COMMUNITIES as readonly string[]).includes(value.community) &&
    typeof value.start === 'string' &&
    typeof value.end === 'string' &&
    typeof value.name === 'string'
  );
}

/** Narrow untrusted JSON once; malformed entries are dropped, never thrown on. */
function parseData(value: unknown): SchoolHolidayData {
  if (!isRecord(value) || !Array.isArray(value.holidays)) {
    return { source: '', fetchedAt: '', holidays: [] };
  }
  return {
    source: typeof value.source === 'string' ? value.source : '',
    fetchedAt: typeof value.fetchedAt === 'string' ? value.fetchedAt : '',
    holidays: value.holidays.filter(isHoliday),
  };
}

const BUNDLED_DATA = parseData(bundled);

/** Ranges overlapping `year` (unclipped), sorted by start. */
export function schoolHolidays(
  year: number,
  community: Community,
  data: SchoolHolidayData = BUNDLED_DATA,
): DateRange[] {
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  return data.holidays
    .filter((h) => h.community === community && h.start <= yearEnd && h.end >= yearStart)
    .sort((a, b) => a.start.localeCompare(b.start))
    .map(({ start, end, name }) => ({ start, end, name }));
}

/** True when some range starts in `year` (a range carried over from last year alone is not data for this one). */
export function hasSchoolHolidayData(
  year: number,
  community: Community,
  data: SchoolHolidayData = BUNDLED_DATA,
): boolean {
  return schoolHolidays(year, community, data).some((r) => r.start.startsWith(`${year}-`));
}
