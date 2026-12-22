import { describe, expect, it, vi } from 'vitest';
import { mountDataPanel } from '../../src/editor/data-panel';
import type { DocUpdate } from '../../src/editor/editor';
import { createDefaultDocument } from '../../src/model/document';
import { buildMarks } from '../../src/core/marks';
import { addEntry, birthdayHint, formatDay, itemsOn, removeItem, type EntryInput } from '../../src/model/entries';

vi.mock('../../src/model/id', () => ({ newId: () => 'fixed-id' }));

const base = createDefaultDocument(2027, new Date('2027-01-01T00:00:00Z'));

/** Adds through the sidebar Add form and returns the resulting document. */
function sidebarAdd(fields: Record<string, string>, kind: string) {
  document.body.innerHTML = '';
  const root = document.createElement('form');
  document.body.append(root);
  const updates: DocUpdate[] = [];
  mountDataPanel(root, base, (u) => updates.push(u));
  root.querySelector<HTMLInputElement>(`[name=type][value=${kind}]`)?.click();
  for (const [name, value] of Object.entries(fields)) {
    const node = root.querySelector<HTMLInputElement | HTMLSelectElement>(`[name=${name}]`);
    if (!node) throw new Error(`No field ${name}`);
    if (node instanceof HTMLInputElement && node.type === 'checkbox') node.checked = value === 'on';
    else node.value = value;
  }
  [...root.querySelectorAll('button')].find((b) => b.textContent === 'Add')?.click();
  return updates.reduce((d, u) => u(d), base);
}

describe('addEntry', () => {
  const cases: Array<[string, Record<string, string>, EntryInput]> = [
    ['birthday', { eventFirst: 'Anna', eventLast: 'Peeters', eventBirthDate: '1992-03-12' }, { kind: 'birthday', first: 'Anna', last: 'Peeters', date: '1992-03-12', birthDate: '1992-03-12' }],
    ['birthday', { eventFirst: 'Bo', eventBirthDate: '2027-03-01', eventYearUnknown: 'on' }, { kind: 'birthday', first: 'Bo', date: '2027-03-01' }],
    ['vacation', { eventTitle: 'Sea', eventFrom: '2027-07-01', eventUntil: '2027-07-10' }, { kind: 'vacation', title: 'Sea', date: '2027-07-01', until: '2027-07-10' }],
    ['event', { eventTitle: 'Concert', eventDate: '2027-03-12', eventTime: '19:30', eventLocation: 'AB' }, { kind: 'event', title: 'Concert', date: '2027-03-12', time: '19:30', location: 'AB', categoryId: 'event' }],
    ['event', { eventTitle: 'Fest', eventDate: '2027-07-01', eventEndDate: '2027-07-03' }, { kind: 'event', title: 'Fest', date: '2027-07-01', endDate: '2027-07-03', categoryId: 'event' }],
    ['todo', { eventTitle: 'Call', eventDate: '2027-03-12' }, { kind: 'todo', title: 'Call', date: '2027-03-12' }],
  ];
  it.each(cases)('%s gives the same document as the sidebar Add', (kind, fields, input) => {
    expect(sidebarAdd(fields, kind)).toEqual(addEntry(base, input, 'fixed-id'));
    expect(addEntry(base, input, 'fixed-id')).not.toEqual(base);
  });

  it('vacation defaults to one day, an empty title changes nothing', () => {
    expect(addEntry(base, { kind: 'vacation', title: 'Off', date: '2027-05-04' }, 'v').events[0]).toMatchObject({ start: '2027-05-04', end: '2027-05-04', categoryId: 'vacation' });
    expect(addEntry(base, { kind: 'event', title: '  ', date: '2027-05-04' }, 'x')).toBe(base);
  });
});

describe('richer entries', () => {
  const y2026 = createDefaultDocument(2026);
  const anna = addEntry(y2026, { kind: 'birthday', first: 'Anna', last: 'Peeters', date: '2026-03-12', birthDate: '1992-03-12' }, 'a');

  it('a birthday with a birth date keeps month, day, birth year and the person', () => {
    expect(anna.events[0]).toEqual({ id: 'a', kind: 'yearly', title: 'Anna Peeters', categoryId: 'birthday', month: 3, day: 12, sinceYear: 1992, person: { first: 'Anna', last: 'Peeters' } });
  });

  it('labels it Anna (34) in 2026, and Anna when the year is unknown', () => {
    expect(buildMarks(anna).get('2026-03-12')?.[0]?.label).toBe('Anna (34)');
    const unknown = addEntry(y2026, { kind: 'birthday', first: 'Anna', date: '2026-03-12' }, 'u');
    expect(unknown.events[0]).not.toHaveProperty('sinceYear');
    expect(buildMarks(unknown).get('2026-03-12')?.[0]?.label).toBe('Anna');
  });

  it('lists the full name and the age they turn', () => {
    expect(itemsOn(anna, '2026-03-12')[0]).toMatchObject({ id: 'a', label: 'Anna Peeters · turns 34', title: 'Anna Peeters' });
  });

  it('an event with time and location: label "19:30 Concert", listed with the location', () => {
    const doc = addEntry(y2026, { kind: 'event', title: 'Concert', date: '2026-05-01', time: '19:30', location: 'AB' }, 'c');
    expect(doc.events[0]).toEqual({ id: 'c', kind: 'day', title: 'Concert', categoryId: 'event', date: '2026-05-01', time: '19:30', location: 'AB' });
    expect(buildMarks(doc).get('2026-05-01')?.find((m) => m.eventId === 'c')?.label).toBe('19:30 Concert');
    expect(itemsOn(doc, '2026-05-01').find((i) => i.id === 'c')?.label).toBe('19:30 Concert · AB');
  });

  it('an event with an end date becomes a range', () => {
    const doc = addEntry(y2026, { kind: 'event', title: 'Fest', date: '2026-07-01', endDate: '2026-07-03', location: 'Werchter' }, 'f');
    expect(doc.events[0]).toEqual({ id: 'f', kind: 'range', title: 'Fest', categoryId: 'event', start: '2026-07-01', end: '2026-07-03', location: 'Werchter' });
  });

  it('never stores a birth year after the viewed year', () => {
    const future = addEntry(y2026, { kind: 'birthday', first: 'Kid', date: '2030-03-12', birthDate: '2030-03-12' }, 'k');
    expect(future.events[0]).not.toHaveProperty('sinceYear');
    expect(addEntry(y2026, { kind: 'birthday', title: 'Old', date: '2026-03-12', sinceYear: 2027 }, 'o').events[0]).not.toHaveProperty('sinceYear');
    const same = addEntry(y2026, { kind: 'birthday', first: 'Baby', date: '2026-03-12', birthDate: '2026-03-12' }, 'b');
    expect(same.events[0]).toMatchObject({ sinceYear: 2026 });
  });

  it('a birthday without a first name or title changes nothing', () => {
    expect(addEntry(y2026, { kind: 'birthday', first: ' ', date: '2026-03-12', birthDate: '1992-03-12' }, 'x')).toBe(y2026);
  });
});

describe('birthdayHint', () => {
  it('says the age they turn, the day without a year, or when they were born', () => {
    expect(birthdayHint('1992-03-12', false, 2026)).toBe('Turns 34 on Thu 12 Mar 2026');
    expect(birthdayHint('1992-03-12', true, 2026)).toBe('Birthday on Thu 12 Mar');
    expect(birthdayHint('2026-03-12', false, 2026)).toBe('Born on Thu 12 Mar 2026');
    expect(birthdayHint('1992-02-29', false, 2027)).toBe('Turns 35 on Sun 28 Feb 2027');
    expect(birthdayHint('', false, 2026)).toBe('');
  });
});

describe('itemsOn', () => {
  it('lists a range on its middle day, a yearly birthday, a public holiday and a to-do', () => {
    let doc = createDefaultDocument(2027);
    doc = addEntry(doc, { kind: 'vacation', title: 'Sea', date: '2027-05-01', until: '2027-05-10' }, 'r');
    doc = addEntry(doc, { kind: 'birthday', title: 'Ana', date: '1990-05-05' }, 'b');
    doc = addEntry(doc, { kind: 'todo', title: 'Pack', date: '2027-05-05' }, 't');
    expect(itemsOn(doc, '2027-05-05')).toEqual(
      expect.arrayContaining([
        { id: 'r', label: 'Sea', title: 'Sea', kind: 'event', removable: true },
        { id: 'b', label: 'Ana (37)', title: 'Ana', kind: 'event', removable: true },
        { id: 't', label: 'Pack', title: 'Pack', kind: 'todo', removable: true },
      ]),
    );
    const holiday = itemsOn(doc, '2027-05-01').find((i) => i.kind === 'public-holiday');
    expect(holiday).toMatchObject({ id: null, removable: false });
  });

  it('removeItem drops an event or a to-do', () => {
    let doc = createDefaultDocument(2027);
    doc = addEntry(doc, { kind: 'event', title: 'A', date: '2027-01-02' }, 'a');
    doc = addEntry(doc, { kind: 'todo', title: 'B', date: '2027-01-02' }, 'b');
    for (const item of itemsOn(doc, '2027-01-02')) doc = removeItem(doc, item);
    expect(itemsOn(doc, '2027-01-02').filter((i) => i.removable)).toEqual([]);
  });
});

describe('formatDay', () => {
  it('formats an ISO date', () => {
    expect(formatDay('2026-03-12')).toBe('Thu 12 Mar 2026');
    expect(formatDay('2027-01-01')).toBe('Fri 1 Jan 2027');
  });
});
