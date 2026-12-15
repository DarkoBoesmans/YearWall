import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { IcalError, occurrencesInYear, parseIcal, type IcalEvent } from '../../src/sources/ical';

const fixture = (name: string): string =>
  readFileSync(resolve(process.cwd(), 'tests/fixtures/ical', name), 'utf8');

const wrap = (...lines: string[]): string =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', ...lines, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');

const one = (...lines: string[]): IcalEvent => {
  const { events } = parseIcal(wrap(...lines));
  const [event] = events;
  if (!event) throw new Error('no event parsed');
  return event;
};

const starts = (event: IcalEvent, year: number): string[] =>
  occurrencesInYear(event, year).map((o) => o.start);

describe('parseIcal', () => {
  it('rejects text without a VCALENDAR', () => {
    expect(() => parseIcal('hello world')).toThrow(IcalError);
    expect(() => parseIcal('hello world')).toThrow("This file isn't a calendar (.ics).");
  });

  it('unfolds lines (CRLF or LF, space or tab)', () => {
    expect(one('DTSTART;VALUE=DATE:20260105', 'SUMMARY:Hello', ' world').summary).toBe('Hello' + 'world');
    const lf = parseIcal('BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART;VALUE=DATE:20260105\nSUMMARY:A\n\tB\nEND:VEVENT\nEND:VCALENDAR');
    expect(lf.events[0]?.summary).toBe('AB');
  });

  it('reads uid and unescapes the summary', () => {
    const e = one('UID:abc', 'DTSTART;VALUE=DATE:20260105', 'SUMMARY:a\\, b\\; c\\nd\\\\e');
    expect(e.uid).toBe('abc');
    expect(e.summary).toBe('a, b; c\nd\\e');
  });

  it('treats VALUE=DATE as all-day with an exclusive DTEND', () => {
    const e = one('DTSTART;VALUE=DATE:20260810', 'DTEND;VALUE=DATE:20260814', 'SUMMARY:x');
    expect(e.start).toBe('2026-08-10');
    expect(e.end).toBe('2026-08-13');
  });

  it('treats an all-day event without DTEND as a single day', () => {
    const e = one('DTSTART;VALUE=DATE:20260810', 'SUMMARY:x');
    expect(e.end).toBe('2026-08-10');
  });

  it('uses the written date of date-times, with an inclusive end', () => {
    const e = one('DTSTART;TZID=Europe/Brussels:20260310T230000', 'DTEND;TZID=Europe/Brussels:20260311T010000', 'SUMMARY:x');
    expect([e.start, e.end]).toEqual(['2026-03-10', '2026-03-11']);
    const z = one('DTSTART:20260310T233000Z', 'DTEND:20260311T003000Z', 'SUMMARY:x');
    expect([z.start, z.end]).toEqual(['2026-03-10', '2026-03-11']);
  });

  it('treats a timed event without DTEND as a single day', () => {
    expect(one('DTSTART:20260310T090000Z', 'SUMMARY:x').end).toBe('2026-03-10');
  });

  it('ends a timed event at T000000 on a later date the previous day', () => {
    const e = one('DTSTART:20260310T180000', 'DTEND:20260312T000000', 'SUMMARY:x');
    expect(e.end).toBe('2026-03-11');
    const same = one('DTSTART:20260310T000000', 'DTEND:20260310T000000', 'SUMMARY:x');
    expect(same.end).toBe('2026-03-10');
  });

  it('parses RRULE parts and EXDATE', () => {
    const e = one(
      'DTSTART;VALUE=DATE:20260105',
      'RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=5;BYDAY=MO,WE;UNTIL=20261231T000000Z',
      'EXDATE;VALUE=DATE:20260107,20260119',
      'EXDATE;VALUE=DATE:20260121',
      'SUMMARY:x',
    );
    expect(e.rule).toEqual({ freq: 'WEEKLY', interval: 2, count: 5, until: '2026-12-31', byDay: ['MO', 'WE'] });
    expect(e.exdates).toEqual(['2026-01-07', '2026-01-19', '2026-01-21']);
    const m = one('DTSTART;VALUE=DATE:20260105', 'RRULE:FREQ=MONTHLY;BYMONTHDAY=31', 'SUMMARY:x');
    expect(m.rule).toEqual({ freq: 'MONTHLY', interval: 1, byMonthDay: 31 });
  });

  it('keeps events with unsupported rules as a first occurrence and counts them', () => {
    for (const rrule of [
      'FREQ=HOURLY',
      'FREQ=DAILY;BYSETPOS=1',
      'FREQ=MONTHLY;BYDAY=1MO',
      'FREQ=DAILY;BYDAY=MO',
      'FREQ=WEEKLY;BYMONTHDAY=3',
      'FREQ=MONTHLY;BYMONTHDAY=1,15',
      'FREQ=MONTHLY;BYMONTHDAY=-1',
    ]) {
      const { events, skippedRules } = parseIcal(wrap('DTSTART;VALUE=DATE:20260105', `RRULE:${rrule}`, 'SUMMARY:x'));
      expect(skippedRules, rrule).toBe(1);
      expect(events[0]?.rule, rrule).toBeUndefined();
      expect(occurrencesInYear(events[0] as IcalEvent, 2026)).toHaveLength(1);
    }
  });

  it('ignores an unterminated VEVENT', () => {
    const { events } = parseIcal(fixture('broken.ics'));
    expect(events.map((e) => e.summary)).toEqual(['Complete']);
  });

  it('ignores events without a usable DTSTART', () => {
    expect(parseIcal(wrap('SUMMARY:x')).events).toEqual([]);
    expect(parseIcal(wrap('DTSTART:garbage', 'SUMMARY:x')).events).toEqual([]);
  });

  it('parses the google fixture', () => {
    const { events, skippedRules } = parseIcal(fixture('google.ics'));
    expect(events.map((e) => e.uid)).toEqual(['weekly-standup@google.com', 'late-night@google.com', 'odd-rule@google.com']);
    expect(events[1]?.summary).toBe(
      'Planning the quarterly review, including budget; roadmap and a very long title that Google folds over several lines so the parser must unfold it',
    );
    expect([events[1]?.start, events[1]?.end]).toEqual(['2026-03-10', '2026-03-11']);
    expect(events[0]?.rule?.byDay).toEqual(['MO', 'WE']);
    expect(events[0]?.exdates).toEqual(['2026-12-30']);
    expect(skippedRules).toBe(1);
  });

  it('parses the outlook all-day fixture', () => {
    const { events, skippedRules } = parseIcal(fixture('outlook-allday.ics'));
    expect(skippedRules).toBe(0);
    expect([events[0]?.start, events[0]?.end]).toEqual(['2026-08-10', '2026-08-13']);
    expect(starts(events[1] as IcalEvent, 2028)).toEqual(['2028-01-01']);
  });

  it('parses the waste fixture', () => {
    const { events } = parseIcal(fixture('waste.ics'));
    expect(events).toHaveLength(6);
    expect(events.every((e) => e.start === e.end)).toBe(true);
    expect(events[5]?.start).toBe('2026-02-22');
  });
});

describe('occurrencesInYear', () => {
  const daily = (rule: string, start = '20260105'): IcalEvent =>
    one(`DTSTART;VALUE=DATE:${start}`, `RRULE:${rule}`, 'SUMMARY:x');

  it('returns a plain event only in its year', () => {
    const e = one('DTSTART;VALUE=DATE:20260105', 'SUMMARY:x');
    expect(occurrencesInYear(e, 2026)).toEqual([{ start: '2026-01-05', end: '2026-01-05' }]);
    expect(occurrencesInYear(e, 2027)).toEqual([]);
  });

  it('returns multi-day events that cross into the year unclipped', () => {
    const e = one('DTSTART;VALUE=DATE:20261228', 'DTEND;VALUE=DATE:20270104', 'SUMMARY:x');
    expect(occurrencesInYear(e, 2027)).toEqual([{ start: '2026-12-28', end: '2027-01-03' }]);
    expect(occurrencesInYear(e, 2026)).toEqual([{ start: '2026-12-28', end: '2027-01-03' }]);
    expect(occurrencesInYear(e, 2028)).toEqual([]);
  });

  it('expands DAILY with interval and count', () => {
    expect(starts(daily('FREQ=DAILY;INTERVAL=3;COUNT=4'), 2026)).toEqual(['2026-01-05', '2026-01-08', '2026-01-11', '2026-01-14']);
  });

  it('keeps the duration of repeating multi-day events', () => {
    const e = one('DTSTART;VALUE=DATE:20260105', 'DTEND;VALUE=DATE:20260107', 'RRULE:FREQ=WEEKLY;COUNT=2', 'SUMMARY:x');
    expect(occurrencesInYear(e, 2026)).toEqual([
      { start: '2026-01-05', end: '2026-01-06' },
      { start: '2026-01-12', end: '2026-01-13' },
    ]);
  });

  it('expands WEEKLY with BYDAY and the start weekday by default', () => {
    expect(starts(daily('FREQ=WEEKLY;BYDAY=WE,MO;COUNT=4'), 2026)).toEqual(['2026-01-05', '2026-01-07', '2026-01-12', '2026-01-14']);
    expect(starts(daily('FREQ=WEEKLY;COUNT=3', '20260107'), 2026)).toEqual(['2026-01-07', '2026-01-14', '2026-01-21']);
  });

  it('does not emit BYDAY days before DTSTART', () => {
    expect(starts(daily('FREQ=WEEKLY;BYDAY=MO,SU;COUNT=2', '20260107'), 2026)).toEqual(['2026-01-11', '2026-01-12']);
  });

  it('honours WEEKLY intervals', () => {
    expect(starts(daily('FREQ=WEEKLY;INTERVAL=2;COUNT=3'), 2026)).toEqual(['2026-01-05', '2026-01-19', '2026-02-02']);
  });

  it('expands MONTHLY on the start day or BYMONTHDAY', () => {
    expect(starts(daily('FREQ=MONTHLY;COUNT=3', '20261115'), 2027)).toEqual(['2027-01-15']);
    expect(starts(daily('FREQ=MONTHLY;BYMONTHDAY=10;COUNT=3'), 2026)).toEqual(['2026-01-10', '2026-02-10', '2026-03-10']);
  });

  it('skips short months for BYMONTHDAY=31 and for a 31st start', () => {
    const e = daily('FREQ=MONTHLY;BYMONTHDAY=31');
    expect(starts(e, 2026)).toEqual(['2026-01-31', '2026-03-31', '2026-05-31', '2026-07-31', '2026-08-31', '2026-10-31', '2026-12-31']);
    expect(starts(daily('FREQ=MONTHLY', '20260131'), 2026)).toHaveLength(7);
  });

  it('has no 29 February occurrence in non-leap years', () => {
    const e = daily('FREQ=YEARLY', '20240229');
    expect(starts(e, 2025)).toEqual([]);
    expect(starts(e, 2028)).toEqual(['2028-02-29']);
  });

  it('expands YEARLY and respects intervals', () => {
    const e = daily('FREQ=YEARLY;INTERVAL=2', '20240301');
    expect(starts(e, 2026)).toEqual(['2026-03-01']);
    expect(starts(e, 2027)).toEqual([]);
  });

  it('shows a weekly event across New Year only in the doc year', () => {
    const e = parseIcal(fixture('google.ics')).events[0] as IcalEvent;
    expect(starts(e, 2026)).toEqual(['2026-12-28']); // 30 Dec is an EXDATE
    expect(starts(e, 2027).slice(0, 3)).toEqual(['2027-01-04', '2027-01-06', '2027-01-11']);
  });

  it('counts COUNT from DTSTART even when earlier years are skipped', () => {
    const e = daily('FREQ=DAILY;COUNT=400', '20260101');
    expect(starts(e, 2026)).toHaveLength(365);
    expect(starts(e, 2027)).toHaveLength(35);
    expect(starts(e, 2028)).toEqual([]);
  });

  it('stops at UNTIL (inclusive)', () => {
    const e = daily('FREQ=DAILY;UNTIL=20260108T235959Z');
    expect(starts(e, 2026)).toEqual(['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08']);
  });

  it('removes EXDATE occurrences by date without shifting COUNT', () => {
    const e = one('DTSTART;VALUE=DATE:20260105', 'RRULE:FREQ=DAILY;COUNT=3', 'EXDATE;VALUE=DATE:20260106', 'SUMMARY:x');
    expect(starts(e, 2026)).toEqual(['2026-01-05', '2026-01-07']);
  });

  it('returns promptly for rules that never produce a date', () => {
    const monthly = daily('FREQ=MONTHLY;INTERVAL=12;BYMONTHDAY=31', '20260228');
    expect(starts(monthly, 2026)).toEqual([]);
    expect(starts(monthly, 2030)).toEqual([]);
    expect(starts(daily('FREQ=MONTHLY;INTERVAL=24;BYMONTHDAY=30', '20260215'), 2040)).toEqual([]);
  });

  it('treats absurd INTERVAL or COUNT as unsupported and returns promptly', () => {
    for (const rrule of ['FREQ=MONTHLY;INTERVAL=1000000000', 'FREQ=YEARLY;INTERVAL=300000', 'FREQ=DAILY;COUNT=100001']) {
      const { events, skippedRules } = parseIcal(wrap('DTSTART;VALUE=DATE:20260105', `RRULE:${rrule}`, 'SUMMARY:x'));
      expect(skippedRules, rrule).toBe(1);
      expect(occurrencesInYear(events[0] as IcalEvent, 2026)).toEqual([{ start: '2026-01-05', end: '2026-01-05' }]);
    }
  });

  it('stops on a non-finite bound even if a rule slips through', () => {
    const e: IcalEvent = { uid: 'x', summary: 'x', start: '2026-01-05', end: '2026-01-05', exdates: [], rule: { freq: 'MONTHLY', interval: 1e9 } };
    const y: IcalEvent = { ...e, rule: { freq: 'YEARLY', interval: 300000 } };
    expect(occurrencesInYear(e, 2030)).toEqual([]);
    expect(occurrencesInYear(y, 2030)).toEqual([]);
  });

  it('finds 29 February for YEARLY INTERVAL=4 from a non-leap start', () => {
    const e = daily('FREQ=YEARLY;INTERVAL=4', '20250301');
    const feb = one('DTSTART;VALUE=DATE:20240229', 'RRULE:FREQ=YEARLY;INTERVAL=4', 'SUMMARY:x');
    expect(starts(feb, 2028)).toEqual(['2028-02-29']);
    expect(starts(feb, 2026)).toEqual([]);
    const never = one('DTSTART;VALUE=DATE:20250228', 'RRULE:FREQ=YEARLY;INTERVAL=4', 'SUMMARY:x');
    expect(starts(never, 2029)).toEqual(['2029-02-28']);
    expect(starts(e, 2029)).toEqual(['2029-03-01']);
  });

  it('honours COUNT for MONTHLY and UNTIL for YEARLY', () => {
    expect(starts(daily('FREQ=MONTHLY;COUNT=2'), 2026)).toEqual(['2026-01-05', '2026-02-05']);
    const y = daily('FREQ=YEARLY;UNTIL=20280105', '20260105');
    expect(starts(y, 2028)).toEqual(['2028-01-05']);
    expect(starts(y, 2029)).toEqual([]);
  });

  it('dedupes BYDAY, reads FREQ/WKST case-insensitively, rejects years below 1900', () => {
    expect(daily('FREQ=weekly;BYDAY=MO,MO;WKST=mo').rule?.byDay).toEqual(['MO']);
    expect(parseIcal(wrap('DTSTART;VALUE=DATE:00500101', 'SUMMARY:x')).events).toEqual([]);
    expect(new IcalError('x').name).toBe('IcalError');
  });

  it('never returns more than 1000 occurrences for a year', () => {
    const e = daily('FREQ=DAILY', '20240101');
    expect(occurrencesInYear(e, 2026).length).toBeLessThanOrEqual(1000);
    expect(occurrencesInYear(e, 2026)).toHaveLength(365);
  });
});

describe('bounded expansion', () => {
  it('fast-forwards an old DAILY series to the target year', () => {
    const event = one('DTSTART;VALUE=DATE:19000101', 'RRULE:FREQ=DAILY;INTERVAL=3', 'SUMMARY:x');
    const t0 = performance.now();
    const days = starts(event, 2027);
    expect(performance.now() - t0).toBeLessThan(200);
    expect(days.length).toBeGreaterThan(100);
    // series stays aligned: day offset from 1900-01-01 is a multiple of 3
    const base = Date.UTC(1900, 0, 1);
    for (const d of days) expect((Date.parse(d) - base) / 86_400_000 % 3).toBe(0);
  });

  it('fast-forwards an old WEEKLY series and keeps its weekday', () => {
    const event = one('DTSTART;VALUE=DATE:19000101', 'RRULE:FREQ=WEEKLY;BYDAY=MO,TH', 'SUMMARY:x');
    const days = starts(event, 2027);
    expect(days.length).toBeGreaterThan(100);
    expect(days[0]).toBe('2027-01-04');
  });

  it('clips the length of a repeating event to 366 days', () => {
    const event = one('DTSTART;VALUE=DATE:20250101', 'DTEND;VALUE=DATE:20271231', 'RRULE:FREQ=YEARLY', 'SUMMARY:x');
    const [range] = occurrencesInYear(event, 2025);
    expect(range?.end).toBe('2026-01-02');
  });

  it('keeps a long one-off event whole so it still fills the year', () => {
    const event = one('DTSTART;VALUE=DATE:20240601', 'DTEND;VALUE=DATE:20270602', 'SUMMARY:x');
    expect(occurrencesInYear(event, 2026)).toEqual([{ start: '2024-06-01', end: '2027-06-01' }]);
  });

  it('expands 200 daily 3-year events quickly', () => {
    const event = one('DTSTART;VALUE=DATE:19000101', 'RRULE:FREQ=DAILY', 'SUMMARY:x');
    const t0 = performance.now();
    for (let i = 0; i < 200; i++) occurrencesInYear(event, 2027);
    expect(performance.now() - t0).toBeLessThan(1000);
  });

  it('a WEEKLY rule with empty byDay in a crafted event cannot hang', () => {
    const event: IcalEvent = {
      uid: 'u', summary: 'x', start: '2027-01-04', end: '2027-01-04', exdates: [],
      rule: { freq: 'WEEKLY', interval: 1, byDay: [] },
    };
    expect(starts(event, 2027).length).toBeGreaterThan(40);
  });
});
