import { daysInMonth, isRealDate, toIsoDate, weekdayIndex, type IsoDate } from '../core/dates';

export type Weekday = 'MO' | 'TU' | 'WE' | 'TH' | 'FR' | 'SA' | 'SU';

export interface IcalRule {
  freq: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  interval: number;
  count?: number;
  until?: IsoDate;
  byDay?: Weekday[];
  byMonthDay?: number;
}

export interface IcalEvent {
  uid: string;
  summary: string;
  start: IsoDate;
  /** Inclusive. */
  end: IsoDate;
  rule?: IcalRule;
  exdates: IsoDate[];
}

export class IcalError extends Error {
  override name = 'IcalError';
}

const MAX_OCCURRENCES = 1000;
/** A repeating event longer than this is clipped before expansion. */
const MAX_EVENT_DAYS = 366;
export const MAX_ICAL_EVENTS = 5000;
const DAY_MS = 86_400_000;
export const WEEKDAYS: Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
export const FREQS = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'] as const;

interface Line {
  name: string;
  params: Record<string, string>;
  value: string;
}

/** Days since the epoch, so date math is plain integer arithmetic. */
function toDay(date: IsoDate): number {
  return Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / DAY_MS;
}

function fromDay(day: number): IsoDate {
  const d = new Date(day * DAY_MS);
  return toIsoDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

function parseLine(raw: string): Line | null {
  let inQuotes = false;
  let colon = -1;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === ':' && !inQuotes) {
      colon = i;
      break;
    }
  }
  if (colon < 1) return null;
  const [name = '', ...paramParts] = raw.slice(0, colon).split(';');
  const params: Record<string, string> = {};
  for (const part of paramParts) {
    const eq = part.indexOf('=');
    if (eq > 0) params[part.slice(0, eq).toUpperCase()] = part.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return { name: name.toUpperCase(), params, value: raw.slice(colon + 1) };
}

function unescapeText(value: string): string {
  return value.replace(/\\([nN,;\\])/g, (_, ch: string) => (ch === 'n' || ch === 'N' ? '\n' : ch));
}

/** The date part as written; no timezone conversion. */
function parseDateValue(value: string): { date: IsoDate; timed: boolean; midnight: boolean } | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z?)?$/i.exec(value.trim());
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  if (!isRealDate(date) || Number(m[1]) < 1900) return null;
  const timed = m[4] !== undefined;
  return { date, timed, midnight: timed && m[4] === '00' && m[5] === '00' && m[6] === '00' };
}

/** Returns the rule, `null` when it uses anything outside the supported subset. */
function parseRule(value: string): IcalRule | null {
  const parts = new Map<string, string>();
  for (const part of value.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 1) return null;
    parts.set(part.slice(0, eq).toUpperCase(), part.slice(eq + 1));
  }
  const freq = FREQS.find((f) => f === parts.get('FREQ')?.toUpperCase());
  if (!freq) return null;
  const rule: IcalRule = { freq, interval: 1 };
  for (const [key, raw] of parts) {
    if (key === 'FREQ') continue;
    if (key === 'WKST' && raw.toUpperCase() === 'MO') continue; // our weeks start on Monday anyway
    if (key === 'INTERVAL' || key === 'COUNT') {
      if (!/^\d+$/.test(raw) || Number(raw) < 1) return null;
      if (key === 'INTERVAL' && Number(raw) > 1000) return null;
      if (key === 'COUNT' && Number(raw) > 100000) return null;
      if (key === 'INTERVAL') rule.interval = Number(raw);
      else rule.count = Number(raw);
    } else if (key === 'UNTIL') {
      const until = parseDateValue(raw);
      if (!until) return null;
      rule.until = until.date;
    } else if (key === 'BYDAY' && freq === 'WEEKLY') {
      const days = raw.split(',').map((d) => WEEKDAYS.find((w) => w === d.toUpperCase()));
      if (days.some((d) => d === undefined)) return null;
      rule.byDay = [...new Set(days.filter((d): d is Weekday => d !== undefined))];
      if (rule.byDay.length === 0) return null;
    } else if (key === 'BYMONTHDAY' && freq === 'MONTHLY') {
      if (!/^\d{1,2}$/.test(raw) || Number(raw) < 1 || Number(raw) > 31) return null;
      rule.byMonthDay = Number(raw);
    } else {
      return null;
    }
  }
  return rule;
}

interface RawEvent {
  lines: Line[];
}

function buildEvent(raw: RawEvent, index: number): { event: IcalEvent; skippedRule: boolean } | null {
  const first = (name: string): Line | undefined => raw.lines.find((l) => l.name === name);
  const dtstart = first('DTSTART');
  const start = dtstart ? parseDateValue(dtstart.value) : null;
  if (!dtstart || !start) return null;

  let end = start.date;
  const dtend = first('DTEND');
  const endValue = dtend ? parseDateValue(dtend.value) : null;
  if (endValue) {
    if (!endValue.timed) end = fromDay(toDay(endValue.date) - 1);
    else end = endValue.midnight && endValue.date > start.date ? fromDay(toDay(endValue.date) - 1) : endValue.date;
    if (end < start.date) end = start.date;
  }

  const event: IcalEvent = {
    uid: first('UID')?.value.trim() || `event-${index}`,
    summary: unescapeText(first('SUMMARY')?.value ?? ''),
    start: start.date,
    end,
    exdates: [],
  };
  for (const line of raw.lines) {
    if (line.name !== 'EXDATE') continue;
    for (const item of line.value.split(',')) {
      const parsed = parseDateValue(item);
      if (parsed) event.exdates.push(parsed.date);
    }
  }
  const rrule = first('RRULE');
  let skippedRule = false;
  if (rrule) {
    const rule = parseRule(rrule.value);
    if (rule) event.rule = rule;
    else skippedRule = true;
  }
  return { event, skippedRule };
}

export function parseIcal(text: string): { events: IcalEvent[]; skippedRules: number } {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  if (!lines.some((l) => l.trim().toUpperCase() === 'BEGIN:VCALENDAR')) {
    throw new IcalError("This file isn't a calendar (.ics).");
  }

  const events: IcalEvent[] = [];
  let skippedRules = 0;
  let current: RawEvent | null = null;
  let depth = 0; // nested components (VALARM) inside the event

  for (const rawLine of lines) {
    const line = parseLine(rawLine);
    if (!line) continue;
    if (line.name === 'BEGIN') {
      const kind = line.value.trim().toUpperCase();
      if (kind === 'VEVENT') {
        current = { lines: [] }; // a VEVENT that never closed is dropped here
        depth = 0;
      } else if (current) {
        depth++;
      }
    } else if (line.name === 'END') {
      const kind = line.value.trim().toUpperCase();
      if (kind === 'VEVENT' && current) {
        const built = buildEvent(current, events.length);
        if (built) {
          events.push(built.event);
          if (built.skippedRule) skippedRules++;
        }
        current = null;
      } else if (current && depth > 0) {
        depth--;
      }
    } else if (current && depth === 0) {
      current.lines.push(line);
    }
  }
  return { events, skippedRules };
}

/**
 * Candidate start days (epoch days) of the rule, ascending and endless; the caller stops.
 * Without COUNT, DAILY and WEEKLY jump arithmetically to just before `from` instead of walking from the series start.
 */
function* candidates(event: IcalEvent, rule: IcalRule, yearEnd: number, from: number): Generator<number> {
  const startDay = toDay(event.start);
  const year = Number(event.start.slice(0, 4));
  const month = Number(event.start.slice(5, 7));
  const day = Number(event.start.slice(8, 10));

  if (rule.freq === 'DAILY') {
    const skip = rule.count === undefined ? Math.max(0, Math.floor((from - startDay) / rule.interval)) : 0;
    for (let n = skip; ; n++) yield startDay + n * rule.interval;
  } else if (rule.freq === 'WEEKLY') {
    const days = rule.byDay?.length ? rule.byDay : [WEEKDAYS[weekdayIndex(event.start)] ?? 'MO'];
    const offsets = days
      .map((d) => WEEKDAYS.indexOf(d))
      .sort((a, b) => a - b);
    const monday = startDay - weekdayIndex(event.start);
    const skip = rule.count === undefined ? Math.max(0, Math.floor((from - monday) / (7 * rule.interval))) : 0;
    for (let n = skip; ; n++) {
      for (const offset of offsets) {
        const candidate = monday + n * rule.interval * 7 + offset;
        if (candidate >= startDay) yield candidate;
      }
    }
  } else if (rule.freq === 'MONTHLY') {
    const wanted = rule.byMonthDay ?? day;
    for (let n = 0; ; n++) {
      const index = month - 1 + n * rule.interval;
      const y = year + Math.floor(index / 12);
      const m = (index % 12) + 1;
      if (!(Date.UTC(y, m - 1, 1) / DAY_MS <= yearEnd)) return; // every step counts, even skipped ones
      if (wanted > daysInMonth(y, m)) continue; // short month: no occurrence
      const candidate = toDay(toIsoDate(y, m, wanted));
      if (candidate >= startDay) yield candidate;
    }
  } else {
    for (let n = 0; ; n++) {
      const y = year + n * rule.interval;
      if (!(Date.UTC(y, month - 1, 1) / DAY_MS <= yearEnd)) return;
      if (day > daysInMonth(y, month)) continue; // 29 Feb in a non-leap year
      yield toDay(toIsoDate(y, month, day));
    }
  }
}

/** Occurrences overlapping `year`, unclipped (multi-day ones may start before it). */
export function occurrencesInYear(event: IcalEvent, year: number): Array<{ start: IsoDate; end: IsoDate }> {
  const yearStart = toDay(toIsoDate(year, 1, 1));
  const yearEnd = toDay(toIsoDate(year, 12, 31));
  const fullLength = toDay(event.end) - toDay(event.start);
  const length = event.rule ? Math.min(fullLength, MAX_EVENT_DAYS) : fullLength; // a one-off is clipped to the year later, not shortened
  const excluded = new Set(event.exdates);
  const result: Array<{ start: IsoDate; end: IsoDate }> = [];

  const add = (startDay: number): void => {
    if (startDay + length < yearStart || startDay > yearEnd) return;
    const start = fromDay(startDay);
    if (excluded.has(start)) return;
    result.push({ start, end: fromDay(startDay + length) });
  };

  const rule = event.rule;
  if (!rule) {
    add(toDay(event.start));
    return result;
  }
  const untilDay = rule.until ? toDay(rule.until) : Infinity;
  let counted = 0;
  for (const startDay of candidates(event, rule, yearEnd, yearStart - length - 1)) {
    if (startDay > yearEnd || startDay > untilDay) break;
    counted++;
    if (rule.count !== undefined && counted > rule.count) break;
    add(startDay);
    if (result.length >= MAX_OCCURRENCES) break;
  }
  return result;
}
