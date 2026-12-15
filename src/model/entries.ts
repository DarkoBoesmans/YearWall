import { buildMarks } from '../core/marks';
import { weekdayIndex, type IsoDate } from '../core/dates';
import { FALLBACK_CATEGORY, type CalendarDocument, type CalendarEvent } from './document';
import { addTodo, removeTodo } from './todos';

export type EntryKind = 'birthday' | 'vacation' | 'event' | 'todo';

export interface EntryInput {
  kind: EntryKind;
  title: string;
  date: IsoDate;
  /** Vacation only: the last day; defaults to `date`. */
  until?: IsoDate;
  /** Event only; an unknown id falls back to the default category. */
  categoryId?: string;
  /** Birthday only: an explicit birth year. Without it, a date in an earlier year counts as the birth year. */
  sinceYear?: number;
}

export interface DayItem {
  /** Event or to-do id; null for items from a source (holidays, iCal, plan). */
  id: string | null;
  label: string;
  /** A `MarkSource` ('event', 'public-holiday', ...) or 'todo'. */
  kind: string;
  removable: boolean;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** `'2026-03-12'` -> `'Thu 12 Mar 2026'`. */
export function formatDay(date: IsoDate): string {
  const [y = '', m = '1', d = '1'] = date.split('-');
  return `${WEEKDAYS[weekdayIndex(date)]} ${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`;
}

/** Adds one entry the way the sidebar Add does. An empty title leaves the document as it is. */
export function addEntry(doc: CalendarDocument, input: EntryInput, id: string): CalendarDocument {
  const title = input.title.trim();
  if (title === '') return doc;
  if (input.kind === 'todo') return addTodo(doc, input.date, title, id);
  const categoryFor = (wanted: string) => (doc.categories.some((c) => c.id === wanted) ? wanted : FALLBACK_CATEGORY);
  let event: CalendarEvent;
  if (input.kind === 'vacation') {
    event = { id, kind: 'range', title, categoryId: categoryFor('vacation'), start: input.date, end: input.until ?? input.date };
  } else if (input.kind === 'birthday') {
    const [y = 0, m = 1, d = 1] = input.date.split('-').map(Number);
    const sinceYear = input.sinceYear ?? (y < doc.year ? y : undefined);
    event = { id, kind: 'yearly', title, categoryId: categoryFor('birthday'), month: m, day: d, ...(sinceYear === undefined ? {} : { sinceYear }) };
  } else {
    event = { id, kind: 'day', title, categoryId: categoryFor(input.categoryId ?? FALLBACK_CATEGORY), date: input.date };
  }
  return { ...doc, events: [...doc.events, event] };
}

/** Everything shown on `date`: the poster's marks (events, holidays, iCal, plan) in poster order, then that day's to-dos. */
export function itemsOn(doc: CalendarDocument, date: IsoDate): DayItem[] {
  const marks = (buildMarks(doc).get(date) ?? []).map((mark): DayItem => {
    const own = mark.source === 'event' && mark.eventId !== undefined;
    return { id: own ? (mark.eventId ?? null) : null, label: mark.label, kind: mark.source, removable: own };
  });
  const todos = doc.todos.filter((t) => t.date === date).map((t): DayItem => ({ id: t.id, label: t.text, kind: 'todo', removable: true }));
  return [...marks, ...todos];
}

/** Removes the item `itemsOn` listed: a to-do, or the first event with its id. */
export function removeItem(doc: CalendarDocument, item: Pick<DayItem, 'id' | 'kind'>): CalendarDocument {
  if (item.id === null) return doc;
  if (item.kind === 'todo') return removeTodo(doc, item.id);
  const at = doc.events.findIndex((e) => e.id === item.id);
  return at < 0 ? doc : { ...doc, events: doc.events.filter((_, i) => i !== at) };
}
