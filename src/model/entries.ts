import { ageOn, buildMarks, markLabel, yearlyDate } from '../core/marks';
import { weekdayIndex, type IsoDate } from '../core/dates';
import { FALLBACK_CATEGORY, MAX_YEAR, MIN_YEAR, TIME_PATTERN, type CalendarDocument, type CalendarEvent } from './document';
import { addTodo, removeTodo } from './todos';

export type EntryKind = 'birthday' | 'vacation' | 'event' | 'todo';

export interface EntryInput {
  kind: EntryKind;
  /** Event, vacation (the destination) and to-do. A birthday's title is the person's name. */
  title?: string;
  date: IsoDate;
  /** Vacation only: the last day; defaults to `date`. */
  until?: IsoDate;
  /** Event only; an unknown id falls back to the default category. */
  categoryId?: string;
  /** Birthday only: an explicit birth year. Without it, a date in an earlier year counts as the birth year. */
  sinceYear?: number;
  /** Birthday only: the person's names; `first` is required for a person. */
  first?: string;
  last?: string;
  /** Birthday only: sets month, day and the birth year (`date` is then unused). */
  birthDate?: IsoDate;
  /** Event only: `HH:MM`, kept on one-day events. */
  time?: string;
  /** Event only. */
  location?: string;
  /** Event only: a later last day makes it a range. */
  endDate?: IsoDate;
}

export interface DayItem {
  /** Event or to-do id; null for items from a source (holidays, iCal, plan). */
  id: string | null;
  /** The line shown: "19:30 Concert · AB", "Anna Peeters · turns 34". */
  label: string;
  /** The plain name, for "Remove …". */
  title: string;
  /** A `MarkSource` ('event', 'public-holiday', ...) or 'todo'. */
  kind: string;
  removable: boolean;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** `'2026-03-12'` -> `'Thu 12 Mar 2026'`; without the year: `'Thu 12 Mar'`. */
export function formatDay(date: IsoDate, withYear = true): string {
  const [y = '', m = '1', d = '1'] = date.split('-');
  const day = `${WEEKDAYS[weekdayIndex(date)]} ${Number(d)} ${MONTHS[Number(m) - 1]}`;
  return withYear ? `${day} ${y}` : day;
}

/** The live hint under a birth date: "Turns 34 on Thu 12 Mar 2026", "Birthday on Thu 12 Mar", or "Born on …". */
export function birthdayHint(birthDate: IsoDate | '', yearUnknown: boolean, year: number): string {
  const [y = Number.NaN, month = 1, day = 1] = birthDate.split('-').map(Number);
  if (birthDate === '' || !Number.isInteger(y)) return '';
  const on = yearlyDate({ month, day }, year);
  if (yearUnknown) return `Birthday on ${formatDay(on, false)}`;
  const age = ageOn({ sinceYear: y }, year);
  return age !== null && age >= 1 ? `Turns ${age} on ${formatDay(on)}` : `Born on ${formatDay(birthDate)}`;
}

/** Extra facts for a list: "turns 34" for a birthday with a year, then an event's time and location. */
export function eventDetails(event: CalendarEvent, year: number): string[] {
  if (event.kind === 'yearly') {
    const age = ageOn(event, year);
    return event.person && age !== null && age >= 1 ? [`turns ${age}`] : [];
  }
  return [...(event.kind === 'day' && event.time ? [event.time] : []), ...(event.location ? [event.location] : [])];
}

/** The popover line: "19:30 Concert · AB", "Anna Peeters · turns 34"; a yearly event without a person keeps its poster label. */
export function eventLine(event: CalendarEvent, year: number): string {
  if (event.kind === 'yearly') return event.person ? [event.title, ...eventDetails(event, year)].join(' · ') : markLabel(event, year);
  return [markLabel(event, year), ...(event.location ? [event.location] : [])].join(' · ');
}

const isYear = (y: number) => Number.isInteger(y) && y >= MIN_YEAR && y <= MAX_YEAR;

/** Adds one entry the way the sidebar Add and the day popover do. An empty title (or first name) leaves the document as it is. */
export function addEntry(doc: CalendarDocument, input: EntryInput, id: string): CalendarDocument {
  const first = input.first?.trim() ?? '';
  const last = input.last?.trim() ?? '';
  const person = input.kind === 'birthday' && first !== '' ? { first, ...(last === '' ? {} : { last }) } : undefined;
  const title = person ? [first, last].filter(Boolean).join(' ') : (input.title ?? '').trim();
  if (title === '') return doc;
  if (input.kind === 'todo') return addTodo(doc, input.date, title, id);
  const categoryFor = (wanted: string) => (doc.categories.some((c) => c.id === wanted) ? wanted : FALLBACK_CATEGORY);
  const location = input.location?.trim() ?? '';
  const where = location === '' ? {} : { location };
  let event: CalendarEvent;
  if (input.kind === 'vacation') {
    event = { id, kind: 'range', title, categoryId: categoryFor('vacation'), start: input.date, end: input.until ?? input.date };
  } else if (input.kind === 'birthday') {
    const [y = 0, m = 1, d = 1] = (input.birthDate ?? input.date).split('-').map(Number);
    const derived = input.birthDate !== undefined ? y : y < doc.year ? y : undefined;
    const candidate = input.sinceYear ?? derived;
    // A birth year after the viewed year is treated as unknown.
    const sinceYear = candidate !== undefined && isYear(candidate) && candidate <= doc.year ? candidate : undefined;
    event = {
      id, kind: 'yearly', title, categoryId: categoryFor('birthday'), month: m, day: d,
      ...(sinceYear === undefined ? {} : { sinceYear }),
      ...(person ? { person } : {}),
    };
  } else {
    const categoryId = categoryFor(input.categoryId ?? FALLBACK_CATEGORY);
    if (input.endDate !== undefined && input.endDate > input.date) {
      event = { id, kind: 'range', title, categoryId, start: input.date, end: input.endDate, ...where };
    } else {
      const time = input.time !== undefined && TIME_PATTERN.test(input.time) ? { time: input.time } : {};
      event = { id, kind: 'day', title, categoryId, date: input.date, ...time, ...where };
    }
  }
  return { ...doc, events: [...doc.events, event] };
}

/** Everything shown on `date`: the poster's marks (events, holidays, iCal, plan) in poster order, then that day's to-dos. */
export function itemsOn(doc: CalendarDocument, date: IsoDate): DayItem[] {
  const marks = (buildMarks(doc).get(date) ?? []).map((mark): DayItem => {
    const event = mark.source === 'event' && mark.eventId !== undefined ? doc.events.find((e) => e.id === mark.eventId) : undefined;
    if (!event) return { id: null, label: mark.label, title: mark.label, kind: mark.source, removable: false };
    return { id: event.id, label: eventLine(event, doc.year), title: event.title, kind: mark.source, removable: true };
  });
  const todos = doc.todos.filter((t) => t.date === date).map((t): DayItem => ({ id: t.id, label: t.text, title: t.text, kind: 'todo', removable: true }));
  return [...marks, ...todos];
}

/** Removes the item `itemsOn` listed: a to-do, or the first event with its id. */
export function removeItem(doc: CalendarDocument, item: Pick<DayItem, 'id' | 'kind'>): CalendarDocument {
  if (item.id === null) return doc;
  if (item.kind === 'todo') return removeTodo(doc, item.id);
  const at = doc.events.findIndex((e) => e.id === item.id);
  return at < 0 ? doc : { ...doc, events: doc.events.filter((_, i) => i !== at) };
}
