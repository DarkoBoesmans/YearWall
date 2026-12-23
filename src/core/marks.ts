import { EVENT_COLOR, FALLBACK_CATEGORY, type CalendarDocument, type CalendarEvent } from '../model/document';
import { occurrencesInYear } from '../sources/ical';
import { schoolHolidays, type DateRange, type SchoolHolidayData } from '../sources/school-holidays';
import { belgianPublicHolidays } from './be-holidays';
import { daysInMonth, isLeapYear, toIsoDate, type IsoDate } from './dates';
import { schoolHolidayName, type Lang } from './locale';

export type MarkSource = 'event' | 'public-holiday' | 'school-holiday' | 'adventure' | 'ical';

export interface DayMark {
  source: MarkSource;
  label: string;
  color: string;
  position: 'single' | 'start' | 'middle' | 'end';
  eventId?: string;
}

export const PUBLIC_HOLIDAY_COLOR = '#8E6C8A';
export const SCHOOL_HOLIDAY_COLOR = '#E0A458';
export const ADVENTURE_COLOR = 'var(--color-accent)';

function addDays(date: IsoDate, days: number): IsoDate {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return toIsoDate(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

type Position = DayMark['position'];

/** Clips a range to `year` and yields each day with its band position. */
function clippedDays(range: { start: IsoDate; end: IsoDate }, year: number): Array<[IsoDate, Position]> {
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  const start = range.start < yearStart ? yearStart : range.start;
  const end = range.end > yearEnd ? yearEnd : range.end;
  if (start > end) return [];
  const startClipped = start !== range.start;
  const endClipped = end !== range.end;
  const result: Array<[IsoDate, Position]> = [];
  for (let day = start; day <= end; day = addDays(day, 1)) {
    let position: Position = 'middle';
    if (start === end) position = startClipped === endClipped ? (startClipped ? 'middle' : 'single') : startClipped ? 'end' : 'start';
    else if (day === start && !startClipped) position = 'start';
    else if (day === end && !endClipped) position = 'end';
    result.push([day, position]);
  }
  return result;
}

type YearlyEvent = Extract<CalendarEvent, { kind: 'yearly' }>;

/** The day a yearly event falls on in `year`: 29 Feb moves to 28 Feb in other years. */
export function yearlyDate(event: Pick<YearlyEvent, 'month' | 'day'>, year: number): IsoDate {
  const day = event.month === 2 && event.day === 29 && !isLeapYear(year) ? 28 : Math.min(event.day, daysInMonth(year, event.month));
  return toIsoDate(year, event.month, day);
}

/** The age turned (or years since) in `year`; null without a birth year or before it. Never negative or NaN. */
export function ageOn(event: Pick<YearlyEvent, 'sinceYear'>, year: number): number | null {
  const since = event.sinceYear;
  return since !== undefined && Number.isInteger(since) && since <= year ? year - since : null;
}

/** The poster label: "19:30 Concert", "Anna (34)" (first name and the age turned), or the title. */
export function markLabel(event: CalendarEvent, year: number): string {
  if (event.kind === 'day') return event.time ? `${event.time} ${event.title}` : event.title;
  if (event.kind === 'range') return event.title;
  const name = event.person?.first ?? event.title;
  const age = ageOn(event, year);
  return age !== null && age >= 1 ? `${name} (${age})` : name;
}

function eventMarks(doc: CalendarDocument): Array<[IsoDate, DayMark]> {
  const colors = new Map(doc.categories.map((c) => [c.id, c.color]));
  const fallback = colors.get(FALLBACK_CATEGORY) ?? EVENT_COLOR;
  const result: Array<[IsoDate, DayMark]> = [];
  for (const event of doc.events) {
    const base = { source: 'event' as const, color: colors.get(event.categoryId) ?? fallback, eventId: event.id };
    if (event.kind === 'range') {
      for (const [day, position] of clippedDays(event, doc.year)) {
        result.push([day, { ...base, label: event.title, position }]);
      }
      continue;
    }
    if (event.kind === 'day' && !event.date.startsWith(`${doc.year}-`)) continue;
    const date = event.kind === 'day' ? event.date : yearlyDate(event, doc.year);
    result.push([date, { ...base, label: markLabel(event, doc.year), position: 'single' }]);
  }
  return result;
}

/** Most marks one source, and the whole document, may add; the rest of a runaway calendar is ignored. */
const MAX_SOURCE_MARKS = 20_000;
const MAX_ICAL_MARKS = 50_000;

function icalMarks(doc: CalendarDocument): Array<[IsoDate, DayMark]> {
  const colors = new Map(doc.categories.map((c) => [c.id, c.color]));
  const result: Array<[IsoDate, DayMark]> = [];
  for (const source of doc.sources.ical) {
    if (!source.enabled) continue;
    const color = colors.get(source.categoryId) ?? colors.get(FALLBACK_CATEGORY) ?? EVENT_COLOR;
    const limit = Math.min(result.length + MAX_SOURCE_MARKS, MAX_ICAL_MARKS);
    events: for (const event of source.events) {
      for (const range of occurrencesInYear(event, doc.year)) {
        for (const [day, position] of clippedDays(range, doc.year)) {
          if (result.length >= limit) break events;
          result.push([day, { source: 'ical', label: event.summary, color, position }]);
        }
      }
    }
  }
  return result;
}

function schoolMarks(ranges: DateRange[], year: number, lang: Lang): Array<[IsoDate, DayMark]> {
  return ranges.flatMap((range) =>
    clippedDays(range, year).map(([day, position]): [IsoDate, DayMark] => [
      day,
      { source: 'school-holiday', label: schoolHolidayName(range.name, lang), color: SCHOOL_HOLIDAY_COLOR, position },
    ]),
  );
}

function adventureMarks(doc: CalendarDocument): Array<[IsoDate, DayMark]> {
  const result: Array<[IsoDate, DayMark]> = [];
  for (const { title, start, end } of doc.plan.adventures.items) {
    if (start === undefined) continue;
    const base = { source: 'adventure' as const, label: title, color: ADVENTURE_COLOR };
    if (end === undefined || end === start) {
      if (start.startsWith(`${doc.year}-`)) result.push([start, { ...base, position: 'single' }]);
      continue;
    }
    for (const [day, position] of clippedDays({ start, end }, doc.year)) result.push([day, { ...base, position }]);
  }
  return result;
}

/** One-day marks first, then ranges; by title within each. */
const bySingleThenTitle = (a: DayMark, b: DayMark): number =>
  Number(b.position === 'single') - Number(a.position === 'single') || a.label.localeCompare(b.label);

/** Marks per day of `doc.year`; holiday names in the poster language. Order per day: public holiday, single-day events, ranges, iCal, adventures, school holiday. */
export function buildMarks(doc: CalendarDocument, schoolData?: SchoolHolidayData): Map<IsoDate, DayMark[]> {
  const groups = new Map<IsoDate, { holiday: DayMark[]; events: DayMark[]; ical: DayMark[]; adventures: DayMark[]; school: DayMark[] }>();
  const group = (date: IsoDate) => {
    let g = groups.get(date);
    if (!g) groups.set(date, (g = { holiday: [], events: [], ical: [], adventures: [], school: [] }));
    return g;
  };

  if (doc.sources.publicHolidays) {
    for (const h of belgianPublicHolidays(doc.year, doc.locale.lang)) {
      group(h.date).holiday.push({ source: 'public-holiday', label: h.name, color: PUBLIC_HOLIDAY_COLOR, position: 'single' });
    }
  }
  for (const [date, mark] of eventMarks(doc)) group(date).events.push(mark);
  for (const [date, mark] of icalMarks(doc)) group(date).ical.push(mark);
  for (const [date, mark] of adventureMarks(doc)) group(date).adventures.push(mark);
  if (doc.sources.schoolHolidays.enabled) {
    const ranges = schoolHolidays(doc.year, doc.sources.schoolHolidays.community, schoolData);
    for (const [date, mark] of schoolMarks(ranges, doc.year, doc.locale.lang)) group(date).school.push(mark);
  }

  const result = new Map<IsoDate, DayMark[]>();
  for (const [date, g] of groups) {
    result.set(date, [...g.holiday, ...g.events.sort(bySingleThenTitle), ...g.ical.sort(bySingleThenTitle), ...g.adventures, ...g.school]);
  }
  return result;
}
