import { describe, expect, it } from 'vitest';
import { todayList } from '../../src/model/todos';
import { createDefaultDocument, type CalendarDocument } from '../../src/model/document';
import { createYearFrom, pickPreviousYear } from '../../src/model/new-year';

const NOW = new Date('2026-12-10T10:00:00.000Z');
const LATER = new Date('2027-01-02T08:00:00.000Z');

function previous(title = '2026'): CalendarDocument {
  const doc = createDefaultDocument(2026, NOW);
  doc.title = title;
  doc.sources.schoolHolidays.community = 'BE-FR';
  doc.categories.push({ id: 'work', name: 'Work', color: '#112233' });
  doc.events = [
    { id: 'a', kind: 'yearly', title: 'Mum', categoryId: 'birthday', month: 5, day: 3, sinceYear: 1960 },
    { id: 'b', kind: 'day', title: 'Dentist', categoryId: 'event', date: '2026-03-04' },
    { id: 'c', kind: 'range', title: 'Spain', categoryId: 'vacation', start: '2026-07-01', end: '2026-07-14' },
  ];
  return doc;
}

describe('createYearFrom iCal', () => {
  it('keeps iCal sources including their events', () => {
    const prev = previous();
    prev.sources.ical = [{
      id: 's1', name: 'Bins', categoryId: 'event', enabled: true, origin: { kind: 'file', fileName: 'a.ics' },
      events: [{ uid: 'u', summary: 'Bin', start: '2026-01-05', end: '2026-01-05', exdates: [] }], fetchedAt: null, skippedRules: 0,
    }];
    expect(createYearFrom(prev, 2027, LATER).sources.ical).toEqual(prev.sources.ical);
  });
});

describe('createYearFrom', () => {
  it('rolls a year-only title, keeps yearly events, drops day and past range events', () => {
    const prev = previous();
    const next = createYearFrom(prev, 2027, LATER);
    expect(next.year).toBe(2027);
    expect(next.title).toBe('2027');
    expect(next.events).toEqual([prev.events[0]]);
    expect(next.categories).toEqual(prev.categories);
    expect(next.sources).toEqual(prev.sources);
    expect(next.subtitle).toBe(prev.subtitle);
    expect(next.poster).toEqual(prev.poster);
    expect(next.layout).toEqual(prev.layout);
    expect(next.theme).toEqual(prev.theme);
    expect(next.version).toBe(prev.version);
    expect(next.updatedAt).toBe(LATER.toISOString());
  });

  it('carries over a range event that reaches the new year', () => {
    const prev = previous();
    const reaching = { id: 'd', kind: 'range', title: 'Xmas', categoryId: 'vacation', start: '2026-12-24', end: '2027-01-06' } as const;
    const ending = { id: 'e', kind: 'range', title: 'Old', categoryId: 'vacation', start: '2026-12-20', end: '2026-12-31' } as const;
    prev.events.push(reaching, ending);
    const ids = createYearFrom(prev, 2027, LATER).events.map((e) => e.id);
    expect(ids).toEqual(['a', 'd']);
  });

  it('keeps a custom title as is', () => {
    expect(createYearFrom(previous('Family 2026 plan'), 2027, LATER).title).toBe('Family 2026 plan');
  });

  it('shares no references with the previous document', () => {
    const prev = previous();
    const next = createYearFrom(prev, 2027, LATER);
    next.categories.splice(0, 1);
    next.sources.schoolHolidays.community = 'BE-DE';
    next.events.splice(0, 1);
    expect(prev.categories.map((c) => c.id)).toContain('birthday');
    expect(prev.sources.schoolHolidays.community).toBe('BE-FR');
    expect(prev.events).toHaveLength(3);
  });
});

describe('pickPreviousYear', () => {
  it('returns the largest year below the target', () => {
    expect(pickPreviousYear([2024, 2026, 2025, 2028], 2027)).toBe(2026);
  });

  it('returns null when no earlier year exists', () => {
    expect(pickPreviousYear([2028, 2027], 2027)).toBeNull();
    expect(pickPreviousYear([], 2027)).toBeNull();
  });
});

describe('createYearFrom v4 parts', () => {
  it('keeps blocks, theme and plan structure; clears texts, notes and habit log', () => {
    const prev = previous();
    prev.layout.blocks = { items: ['todo'], position: 'bottom', size: 's', lines: 'normal' };
    prev.theme = { preset: 'wine', overrides: { accent: '#112233' }, monthColors: true, title: { style: 'classic', align: 'left' } };
    prev.plan.title = 'My year';
    prev.plan.goal = { label: 'Dream', text: 'Run a marathon', show: false };
    prev.plan.adventures = { label: 'Trips', show: true, slots: 8, items: [{ id: 'a', title: 'Spain' }] };
    prev.plan.habits = { label: 'Routines', show: true, items: { q1: 'Walk', q2: 'Read', q3: '', q4: 'Sleep' } };
    prev.plan.tracking = true;
    prev.habitLog.q1 = ['2026-01-05'];
    prev.todos = [{ id: 't', date: '2026-12-01', text: 'x', done: false }];
    prev.notes = 'note';
    const next = createYearFrom(prev, 2027, LATER);
    expect(next.layout.blocks).toEqual(prev.layout.blocks);
    expect(next.theme).toEqual(prev.theme);
    expect(next.plan).toEqual({
      title: 'My year',
      goal: { label: 'Dream', text: '', show: false },
      adventures: { label: 'Trips', show: true, slots: 8, items: [] },
      habits: { label: 'Routines', show: true, items: { q1: '', q2: '', q3: '', q4: '' } },
      tracking: true,
    });
    expect(next.todos).toEqual([{ id: 't', date: '2026-12-01', text: 'x', done: false }]);
    expect(next.notes).toBe('');
    expect(next.habitLog).toEqual({ q1: [], q2: [], q3: [], q4: [] });
  });

  it('carries unfinished to-dos into the new year and drops done ones', () => {
    const prev = createDefaultDocument(2026);
    prev.todos = [
      { id: 'a', date: '2026-12-30', text: 'Open one', done: false },
      { id: 'b', date: '2026-11-02', text: 'Open two', done: false },
      { id: 'c', date: '2026-12-31', text: 'Done', done: true },
    ];
    const next = createYearFrom(prev, 2027);
    expect(next.todos.map((t) => t.id)).toEqual(['a', 'b']);
    expect(todayList(next.todos, '2027-01-02').map((t) => t.id).sort()).toEqual(['a', 'b']);
  });
});
