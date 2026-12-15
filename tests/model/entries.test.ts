import { describe, expect, it, vi } from 'vitest';
import { mountDataPanel } from '../../src/editor/data-panel';
import type { DocUpdate } from '../../src/editor/editor';
import { createDefaultDocument } from '../../src/model/document';
import { addEntry, formatDay, itemsOn, removeItem, type EntryInput } from '../../src/model/entries';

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
    node.value = value;
  }
  [...root.querySelectorAll('button')].find((b) => b.textContent === 'Add')?.click();
  return updates.reduce((d, u) => u(d), base);
}

describe('addEntry', () => {
  const cases: Array<[string, Record<string, string>, EntryInput]> = [
    ['birthday', { eventTitle: 'Ana', date: '1990-02-14' }, { kind: 'birthday', title: 'Ana', date: '1990-02-14' }],
    ['birthday', { eventTitle: 'Bo', date: '2027-03-01', bornIn: '2000' }, { kind: 'birthday', title: 'Bo', date: '2027-03-01', sinceYear: 2000 }],
    ['vacation', { eventTitle: 'Sea', from: '2027-07-01', to: '2027-07-10' }, { kind: 'vacation', title: 'Sea', date: '2027-07-01', until: '2027-07-10' }],
    ['event', { eventTitle: 'Dentist', date: '2027-03-12', category: 'birthday' }, { kind: 'event', title: 'Dentist', date: '2027-03-12', categoryId: 'birthday' }],
    ['todo', { eventTitle: 'Call', date: '2027-03-12' }, { kind: 'todo', title: 'Call', date: '2027-03-12' }],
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

describe('itemsOn', () => {
  it('lists a range on its middle day, a yearly birthday, a public holiday and a to-do', () => {
    let doc = createDefaultDocument(2027);
    doc = addEntry(doc, { kind: 'vacation', title: 'Sea', date: '2027-05-01', until: '2027-05-10' }, 'r');
    doc = addEntry(doc, { kind: 'birthday', title: 'Ana', date: '1990-05-05' }, 'b');
    doc = addEntry(doc, { kind: 'todo', title: 'Pack', date: '2027-05-05' }, 't');
    expect(itemsOn(doc, '2027-05-05')).toEqual(
      expect.arrayContaining([
        { id: 'r', label: 'Sea', kind: 'event', removable: true },
        { id: 'b', label: 'Ana (37)', kind: 'event', removable: true },
        { id: 't', label: 'Pack', kind: 'todo', removable: true },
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
