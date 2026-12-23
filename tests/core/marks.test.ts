import { describe, expect, it } from 'vitest';
import { ageOn, buildMarks } from '../../src/core/marks';
import { createDefaultDocument, type CalendarDocument, type CalendarEvent } from '../../src/model/document';
import type { IcalSource } from '../../src/model/document';
import type { SchoolHolidayData } from '../../src/sources/school-holidays';

const fixture: SchoolHolidayData = {
  source: 'test',
  fetchedAt: '2026-01-01',
  holidays: [
    { community: 'BE-NL', start: '2027-07-01', end: '2027-07-31', name: 'Summer' },
    { community: 'BE-NL', start: '2026-12-21', end: '2027-01-02', name: 'Christmas' },
  ],
};

function docWith(events: CalendarEvent[], year = 2027): CalendarDocument {
  const doc = createDefaultDocument(year);
  doc.events = events;
  doc.sources.schoolHolidays.enabled = false;
  return doc;
}

function icalSource(over: Partial<IcalSource> = {}): IcalSource {
  return {
    id: 's1', name: 'Bins', categoryId: 'vacation', enabled: true,
    origin: { kind: 'url', url: 'https://example.com/a.ics' },
    events: [{ uid: 'u1', summary: 'Bin day', start: '2027-01-04', end: '2027-01-04', rule: { freq: 'WEEKLY', interval: 1, byDay: ['MO'] }, exdates: [] }],
    fetchedAt: null, skippedRules: 0, ...over,
  };
}

describe('buildMarks iCal', () => {
  it('marks a weekly source on the right days in the category colour', () => {
    const doc = docWith([]);
    doc.sources.ical = [icalSource()];
    const marks = buildMarks(doc, fixture);
    expect(marks.get('2027-01-04')).toEqual([{ source: 'ical', label: 'Bin day', color: '#3A7CA5', position: 'single' }]);
    expect(marks.get('2027-01-11')?.[0]?.source).toBe('ical');
    expect(marks.get('2027-01-05')).toBeUndefined();
  });

  it('makes no marks for a disabled source', () => {
    const doc = docWith([]);
    doc.sources.ical = [icalSource({ enabled: false })];
    expect(buildMarks(doc, fixture).get('2027-01-04')).toBeUndefined();
  });

  it('clips a range running over New Year to the year', () => {
    const doc = docWith([]);
    const ev = { uid: 'u', summary: 'Trip', start: '2026-12-30', end: '2027-01-02', exdates: [] };
    doc.sources.ical = [icalSource({ events: [ev] })];
    const marks = buildMarks(doc, fixture);
    expect(marks.get('2027-01-01')?.find((m) => m.source === 'ical')).toMatchObject({ position: 'middle' });
    expect(marks.get('2027-01-02')?.find((m) => m.source === 'ical')).toMatchObject({ position: 'end' });
    expect(marks.get('2026-12-31')).toBeUndefined();
  });

  it('orders event, ical, public holiday on one day', () => {
    const doc = docWith([{ id: 'e', kind: 'day', title: 'Own', categoryId: 'event', date: '2027-07-21' }]);
    const ev = { uid: 'u', summary: 'Feed', start: '2027-07-21', end: '2027-07-21', exdates: [] };
    doc.sources.ical = [icalSource({ events: [ev] })];
    const sources = buildMarks(doc, fixture).get('2027-07-21')?.map((m) => m.source);
    expect(sources).toEqual(['public-holiday', 'event', 'ical']);
  });
});

describe('buildMarks', () => {
  it('marks public holidays as dots', () => {
    const marks = buildMarks(docWith([]), fixture).get('2027-07-21');
    expect(marks).toEqual([
      { source: 'public-holiday', label: 'Belgian National Day', color: '#8E6C8A', position: 'single' },
    ]);
  });

  it('omits public holidays when disabled', () => {
    const doc = docWith([]);
    doc.sources.publicHolidays = false;
    expect(buildMarks(doc, fixture).get('2027-07-21')).toBeUndefined();
  });

  it('moves a 29 Feb yearly event to 28 Feb in non-leap years and appends the age', () => {
    const ev: CalendarEvent = { id: 'a', kind: 'yearly', title: 'Ana', categoryId: 'birthday', month: 2, day: 29, sinceYear: 1990 };
    const marks = buildMarks(docWith([ev]), fixture);
    expect(marks.get('2027-02-28')?.[0]).toMatchObject({ label: 'Ana (37)', color: '#C8553D', eventId: 'a' });
    expect(marks.get('2027-02-29')).toBeUndefined();
    const leap = buildMarks(docWith([ev], 2028), fixture);
    expect(leap.get('2028-02-29')?.[0]?.label).toBe('Ana (38)');
    expect(leap.get('2028-02-28')).toBeUndefined();
  });

  it('omits the count when N < 1', () => {
    const ev: CalendarEvent = { id: 'a', kind: 'yearly', title: 'Ana', categoryId: 'birthday', month: 3, day: 1, sinceYear: 2027 };
    expect(buildMarks(docWith([ev]), fixture).get('2027-03-01')?.[0]?.label).toBe('Ana');
  });

  it('labels a birthday with a person by first name and the age they turn', () => {
    const anna: CalendarEvent = { id: 'a', kind: 'yearly', title: 'Anna Peeters', categoryId: 'birthday', month: 3, day: 12, sinceYear: 1992, person: { first: 'Anna', last: 'Peeters' } };
    expect(buildMarks(docWith([anna], 2026), fixture).get('2026-03-12')?.[0]?.label).toBe('Anna (34)');
    const unknown: CalendarEvent = { ...anna, sinceYear: undefined };
    delete unknown.sinceYear;
    expect(buildMarks(docWith([unknown], 2026), fixture).get('2026-03-12')?.[0]?.label).toBe('Anna');
    expect(buildMarks(docWith([{ ...anna, sinceYear: 2030 }], 2026), fixture).get('2026-03-12')?.[0]?.label).toBe('Anna');
  });

  it('puts the time before an event title', () => {
    const ev: CalendarEvent = { id: 'c', kind: 'day', title: 'Concert', categoryId: 'event', date: '2027-05-01', time: '19:30', location: 'AB' };
    expect(buildMarks(docWith([ev]), fixture).get('2027-05-01')?.find((m) => m.eventId === 'c')?.label).toBe('19:30 Concert');
  });

  it('ageOn gives the age turned that year, or null without a past birth year', () => {
    const base: CalendarEvent = { id: 'a', kind: 'yearly', title: 'Anna', categoryId: 'birthday', month: 3, day: 12 };
    expect(ageOn({ ...base, sinceYear: 1992 }, 2026)).toBe(34);
    expect(ageOn({ ...base, sinceYear: 2026 }, 2026)).toBe(0);
    expect(ageOn({ ...base, sinceYear: 2030 }, 2026)).toBeNull();
    expect(ageOn(base, 2026)).toBeNull();
  });

  it('clips a cross-year range to the year with middle edges', () => {
    const ev: CalendarEvent = { id: 'r', kind: 'range', title: 'Ski', categoryId: 'vacation', start: '2026-12-24', end: '2027-01-06' };
    const marks = buildMarks(docWith([ev]), fixture);
    const days = [...marks.keys()].filter((d) => marks.get(d)?.some((m) => m.eventId === 'r'));
    expect(days).toEqual(['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06']);
    const pos = days.map((d) => marks.get(d)?.find((m) => m.eventId === 'r')?.position);
    expect(pos).toEqual(['middle', 'middle', 'middle', 'middle', 'middle', 'end']);
  });

  it('mirrors clipping at the year end and uses end/start for one-day remainders', () => {
    const tail: CalendarEvent = { id: 't', kind: 'range', title: 'T', categoryId: 'vacation', start: '2027-12-29', end: '2028-01-03' };
    const m1 = buildMarks(docWith([tail]), fixture);
    expect(m1.get('2027-12-29')?.find((m) => m.eventId === 't')?.position).toBe('start');
    expect(m1.get('2027-12-31')?.find((m) => m.eventId === 't')?.position).toBe('middle');
    const oneEnd: CalendarEvent = { id: 'e', kind: 'range', title: 'E', categoryId: 'vacation', start: '2027-12-31', end: '2028-01-03' };
    expect(buildMarks(docWith([oneEnd]), fixture).get('2027-12-31')?.find((m) => m.eventId === 'e')?.position).toBe('start');
    const oneStart: CalendarEvent = { id: 's', kind: 'range', title: 'S', categoryId: 'vacation', start: '2026-12-20', end: '2027-01-01' };
    expect(buildMarks(docWith([oneStart]), fixture).get('2027-01-01')?.find((m) => m.eventId === 's')?.position).toBe('end');
  });

  it('positions an in-year range start, middle, end', () => {
    const ev: CalendarEvent = { id: 'r', kind: 'range', title: 'Trip', categoryId: 'vacation', start: '2027-05-10', end: '2027-05-12' };
    const marks = buildMarks(docWith([ev]), fixture);
    expect(['2027-05-10', '2027-05-11', '2027-05-12'].map((d) => marks.get(d)?.find((m) => m.eventId === 'r')?.position)).toEqual([
      'start',
      'middle',
      'end',
    ]);
    expect(marks.get('2027-05-10')?.find((m) => m.eventId === 'r')?.position).toBe('start');
  });

  it('uses single for a one-day range', () => {
    const ev: CalendarEvent = { id: 'r', kind: 'range', title: 'X', categoryId: 'vacation', start: '2027-05-10', end: '2027-05-10' };
    expect(buildMarks(docWith([ev]), fixture).get('2027-05-10')?.[0]?.position).toBe('single');
  });

  it('falls back to the event category color for unknown categories', () => {
    const ev: CalendarEvent = { id: 'd', kind: 'day', title: 'D', categoryId: 'gone', date: '2027-05-10' };
    expect(buildMarks(docWith([ev]), fixture).get('2027-05-10')?.[0]?.color).toBe('#6A994E');
  });

  it('adds school holidays as clipped bands', () => {
    const doc = docWith([]);
    doc.sources.schoolHolidays.enabled = true;
    const marks = buildMarks(doc, fixture);
    expect(marks.get('2027-07-01')).toEqual([
      { source: 'school-holiday', label: 'Summer', color: '#E0A458', position: 'start' },
    ]);
    expect(marks.get('2027-01-01')?.at(-1)).toMatchObject({ label: 'Christmas', position: 'middle' });
    expect(marks.get('2027-01-02')?.at(-1)).toMatchObject({ position: 'end' });
    expect(marks.get('2026-12-31')).toBeUndefined();
  });

  it('orders holiday, event dots, event bands, school holiday', () => {
    const doc = docWith([
      { id: 'v', kind: 'range', title: 'Vacation', categoryId: 'vacation', start: '2027-07-20', end: '2027-07-22' },
      { id: 'b', kind: 'yearly', title: 'Bday', categoryId: 'birthday', month: 7, day: 21 },
      { id: 'a', kind: 'day', title: 'Alpha', categoryId: 'event', date: '2027-07-21' },
    ]);
    doc.sources.schoolHolidays.enabled = true;
    const marks = buildMarks(doc, fixture).get('2027-07-21') ?? [];
    expect(marks.map((m) => `${m.source}:${m.position}:${m.label}`)).toEqual([
      'public-holiday:single:Belgian National Day',
      'event:single:Alpha',
      'event:single:Bday',
      'event:middle:Vacation',
      'school-holiday:middle:Summer',
    ]);
  });
});

describe('adventure marks', () => {
  const withAdventures = (items: CalendarDocument['plan']['adventures']['items']) => {
    const doc = docWith([]);
    doc.sources.publicHolidays = false;
    doc.plan.adventures.items = items;
    return doc;
  };

  it('turns a dated range into accent bands', () => {
    const marks = buildMarks(withAdventures([{ id: 'a', title: 'Alps', start: '2027-08-03', end: '2027-08-09' }]));
    expect(marks.get('2027-08-03')).toEqual([{ source: 'adventure', label: 'Alps', color: 'var(--color-accent)', position: 'start' }]);
    expect(marks.get('2027-08-06')?.[0]).toMatchObject({ source: 'adventure', position: 'middle' });
    expect(marks.get('2027-08-09')?.[0]).toMatchObject({ position: 'end' });
    expect(marks.get('2027-08-10')).toBeUndefined();
  });

  it('turns a single date into a dot', () => {
    const marks = buildMarks(withAdventures([{ id: 'a', title: 'Fest', start: '2027-05-16' }]));
    expect(marks.get('2027-05-16')).toEqual([{ source: 'adventure', label: 'Fest', color: 'var(--color-accent)', position: 'single' }]);
  });

  it('gives no mark to an undated adventure and clips to the year', () => {
    expect(buildMarks(withAdventures([{ id: 'a', title: 'Someday' }])).size).toBe(0);
    const clipped = buildMarks(withAdventures([{ id: 'a', title: 'Far', start: '2027-12-30', end: '2028-01-05' }]));
    expect(clipped.get('2027-12-31')?.[0]).toMatchObject({ position: 'middle' });
    expect(clipped.get('2028-01-01')).toBeUndefined();
  });
});

describe('buildMarks iCal budget', () => {
  const heavy = (n: number, start: string, end: string): IcalSource['events'] =>
    Array.from({ length: n }, (_, i) => ({
      uid: `u${i}`, summary: `e${i}`, start, end, rule: { freq: 'DAILY' as const, interval: 1 }, exdates: [],
    }));

  it('stays bounded for 200 long daily events', () => {
    const doc = docWith([]);
    doc.sources.ical = [icalSource({ events: heavy(200, '2025-01-01', '2027-12-31') })];
    const t0 = performance.now();
    const marks = buildMarks(doc);
    expect(performance.now() - t0).toBeLessThan(1000);
    let total = 0;
    for (const list of marks.values()) total += list.filter((m) => m.source === 'ical').length;
    expect(total).toBeLessThanOrEqual(20_000);
  });

  it('is fast for 200 daily events starting in 1900', () => {
    const doc = docWith([]);
    doc.sources.ical = [icalSource({ events: heavy(200, '1900-01-01', '1900-01-01') })];
    const t0 = performance.now();
    buildMarks(doc);
    expect(performance.now() - t0).toBeLessThan(1000);
  });

  it('caps the whole document at 50000 marks', () => {
    const doc = docWith([]);
    doc.sources.ical = ['a', 'b', 'c', 'd'].map((id) => icalSource({ id, events: heavy(200, '2025-01-01', '2027-12-31') }));
    const marks = buildMarks(doc);
    let total = 0;
    for (const list of marks.values()) total += list.filter((m) => m.source === 'ical').length;
    expect(total).toBeLessThanOrEqual(50_000);
  });
});

describe('buildMarks in the poster language', () => {
  it('names public and known school holidays in the poster language', () => {
    const doc = docWith([]);
    doc.locale = { lang: 'fr', weekdays: 'short', months: 'short' };
    doc.sources.schoolHolidays.enabled = true;
    const data: SchoolHolidayData = { ...fixture, holidays: [{ community: 'BE-NL', start: '2027-07-01', end: '2027-08-31', name: 'Summer Holidays' }] };
    const labels = buildMarks(doc, data).get('2027-07-21')?.map((m) => m.label);
    expect(labels).toEqual(['Fête nationale', "Vacances d'été"]);
  });
});
