import { DOCUMENT_VERSION, type CalendarDocument } from './document';

/** Largest stored year strictly before `target`, or null. */
export function pickPreviousYear(years: readonly number[], target: number): number | null {
  const earlier = years.filter((y) => y < target);
  return earlier.length > 0 ? Math.max(...earlier) : null;
}

/** Starts `year` from `previous`: keeps setup, yearly events and ranges still running in `year`; drops other one-off events. */
export function createYearFrom(previous: CalendarDocument, year: number, now: Date = new Date()): CalendarDocument {
  const copy = structuredClone(previous);
  return {
    ...copy,
    version: DOCUMENT_VERSION,
    year,
    title: previous.title === String(previous.year) ? String(year) : previous.title,
    events: copy.events.filter((e) => e.kind === 'yearly' || (e.kind === 'range' && e.end >= `${year}-01-01`)),
    updatedAt: now.toISOString(),
  };
}
