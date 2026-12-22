import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mountDataPanel } from '../../src/editor/data-panel';
import type { DocUpdate } from '../../src/editor/editor';
import { createDefaultDocument, type CalendarDocument } from '../../src/model/document';

const bases = new WeakMap<object, CalendarDocument>();

function setup(doc: CalendarDocument = createDefaultDocument(2027)) {
  const root = document.createElement('form');
  document.body.append(root);
  const onChange = vi.fn<(u: DocUpdate) => void>();
  bases.set(onChange, doc);
  const handle = mountDataPanel(root, doc, onChange);
  const q = <T extends HTMLElement>(sel: string) => root.querySelector(sel) as T;
  const set = (el: HTMLInputElement | HTMLSelectElement, value: string, event = 'input') => {
    el.value = value;
    el.dispatchEvent(new Event(event, { bubbles: true }));
  };
  const clickButton = (label: string) => {
    const b = [...root.querySelectorAll('button')].find((x) => x.textContent === label || x.getAttribute('aria-label') === label);
    if (!b) throw new Error(`No button ${label}`);
    b.click();
  };
  return { root, handle, onChange, q, set, clickButton };
}

/** Applies every emitted update in order to the document the panel was mounted with. */
const last = (fn: ReturnType<typeof vi.fn<(u: DocUpdate) => void>>): CalendarDocument => {
  const base = bases.get(fn);
  if (fn.mock.calls.length === 0 || !base) throw new Error('onChange was not called');
  return fn.mock.calls.reduce((d, [update]) => update(d), base);
};

describe('mountDataPanel', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('adds a birthday with first and last name and a birth date', () => {
    const { q, set, clickButton, onChange } = setup();
    q<HTMLInputElement>('[name=type][value=birthday]').click();
    set(q('[name=eventFirst]'), 'Ana');
    set(q('[name=eventLast]'), 'Peeters');
    set(q('[name=eventBirthDate]'), '1990-02-14');
    clickButton('Add');
    const ev = last(onChange).events[0];
    expect(ev).toEqual({ id: expect.any(String), kind: 'yearly', title: 'Ana Peeters', categoryId: 'birthday', month: 2, day: 14, sinceYear: 1990, person: { first: 'Ana', last: 'Peeters' } });
  });

  it('drops the birth year when it is unknown, and shows the live hint', () => {
    const { q, set, clickButton, onChange, root } = setup();
    q<HTMLInputElement>('[name=type][value=birthday]').click();
    set(q('[name=eventFirst]'), 'Cy');
    set(q('[name=eventBirthDate]'), '1990-03-01');
    expect(root.textContent).toContain('Turns 37 on Mon 1 Mar 2027');
    q<HTMLInputElement>('[name=eventYearUnknown]').click();
    expect(root.textContent).toContain('Birthday on Mon 1 Mar');
    clickButton('Add');
    expect(last(onChange).events[0]).toMatchObject({ month: 3, day: 1, person: { first: 'Cy' } });
    expect(last(onChange).events[0]).not.toHaveProperty('sinceYear');
  });

  it('starts with Year unknown off (no pre-filled date) and drops a birth year after the viewed year', () => {
    const { q, set, clickButton, onChange } = setup();
    q<HTMLInputElement>('[name=type][value=birthday]').click();
    expect(q<HTMLInputElement>('[name=eventYearUnknown]').checked).toBe(false);
    expect(q<HTMLInputElement>('[name=eventBirthDate]').value).toBe('');
    set(q('[name=eventFirst]'), 'Kid');
    set(q('[name=eventBirthDate]'), '2030-03-01');
    clickButton('Add');
    expect(last(onChange).events[0]).not.toHaveProperty('sinceYear');
  });

  it('requires a first name and a birth date for a birthday', () => {
    const { q, clickButton, onChange, root } = setup();
    q<HTMLInputElement>('[name=type][value=birthday]').click();
    clickButton('Add');
    expect(onChange).not.toHaveBeenCalled();
    expect(root.textContent).toContain('Add a first name.');
    expect(root.textContent).toContain('Pick a birth date.');
  });

  it('adds an event with time, location and an end date', () => {
    const { q, set, clickButton, onChange } = setup();
    set(q('[name=eventTitle]'), 'Concert');
    set(q('[name=eventDate]'), '2027-05-01');
    set(q('[name=eventTime]'), '19:30');
    set(q('[name=eventLocation]'), 'AB');
    clickButton('Add');
    expect(last(onChange).events[0]).toMatchObject({ kind: 'day', date: '2027-05-01', time: '19:30', location: 'AB' });
    set(q('[name=eventTitle]'), 'Fest');
    set(q('[name=eventDate]'), '2027-07-01');
    set(q('[name=eventEndDate]'), '2027-07-03');
    clickButton('Add');
    expect(last(onChange).events[1]).toMatchObject({ kind: 'range', start: '2027-07-01', end: '2027-07-03' });
  });

  it('lists "turns N" for a birthday with a year, and time and location for an event', () => {
    const doc = createDefaultDocument(2027);
    doc.events = [
      { id: 'a', kind: 'yearly', title: 'Anna Peeters', categoryId: 'birthday', month: 3, day: 12, sinceYear: 1992, person: { first: 'Anna', last: 'Peeters' } },
      { id: 'c', kind: 'day', title: 'Concert', categoryId: 'event', date: '2027-05-01', time: '19:30', location: 'AB' },
    ];
    const { root } = setup(doc);
    const rows = [...root.querySelectorAll('.data-panel__item')].slice(0, 2).map((r) => r.textContent);
    expect(rows[0]).toContain('Anna Peeters');
    expect(rows[0]).toContain('turns 35');
    expect(rows[1]).toContain('19:30');
    expect(rows[1]).toContain('AB');
  });

  it('adds a vacation range and rejects To before From', () => {
    const { q, set, clickButton, onChange, root } = setup();
    q<HTMLInputElement>('[name=type][value=vacation]').click();
    set(q('[name=eventTitle]'), 'Spain');
    set(q('[name=eventFrom]'), '2027-07-10');
    set(q('[name=eventUntil]'), '2027-07-01');
    clickButton('Add');
    expect(onChange).not.toHaveBeenCalled();
    expect(root.textContent).toContain('"Until" must be on or after "From".');
    set(q('[name=eventUntil]'), '2027-07-20');
    clickButton('Add');
    expect(last(onChange).events[0]).toMatchObject({ kind: 'range', categoryId: 'vacation', start: '2027-07-10', end: '2027-07-20' });
  });

  it('validates date and name', () => {
    const { root, clickButton, onChange } = setup();
    clickButton('Add');
    expect(onChange).not.toHaveBeenCalled();
    expect(root.textContent).toContain('Pick a date.');
    expect(root.textContent).toContain('Add a title.');
  });

  it('deletes only the clicked item even with duplicate ids', () => {
    const doc = createDefaultDocument(2027);
    doc.events = [
      { id: 'x', kind: 'day', title: 'First', categoryId: 'event', date: '2027-01-02' },
      { id: 'x', kind: 'day', title: 'Second', categoryId: 'event', date: '2027-01-03' },
    ];
    const { clickButton, onChange } = setup(doc);
    clickButton('Delete Second');
    expect(last(onChange).events.map((e) => e.title)).toEqual(['First']);
  });

  it('lists only events affecting the year, sorted by date', () => {
    const doc = createDefaultDocument(2027);
    doc.events = [
      { id: '1', kind: 'day', title: 'Late', categoryId: 'event', date: '2027-09-01' },
      { id: '2', kind: 'day', title: 'Other year', categoryId: 'event', date: '2026-09-01' },
      { id: '3', kind: 'range', title: 'Xmas', categoryId: 'vacation', start: '2026-12-24', end: '2027-01-06' },
      { id: '4', kind: 'yearly', title: 'Ana', categoryId: 'birthday', month: 5, day: 1 },
    ];
    const { root } = setup(doc);
    const titles = [...root.querySelectorAll('.data-panel__item-title')].map((n) => n.textContent);
    expect(titles).toEqual(['Xmas', 'Ana', 'Late']);
  });

  it('removing a custom category remaps its events', () => {
    const doc = createDefaultDocument(2027);
    doc.categories = [...doc.categories, { id: 'work', name: 'Work', color: '#123456' }];
    doc.events = [{ id: '4', kind: 'day', title: 'Ana', categoryId: 'work', date: '2027-05-01' }];
    const { clickButton, onChange } = setup(doc);
    clickButton('Remove category Work');
    const next = last(onChange);
    expect(next.categories.map((c) => c.id)).toEqual(['birthday', 'vacation', 'event']);
    expect(next.events[0]?.categoryId).toBe('event');
  });

  it('gives the built-in categories a disabled Remove, so every row lines up, and can add one', () => {
    const { root, clickButton, onChange } = setup();
    const rows = [...root.querySelectorAll('.data-panel__item')].filter((r) => r.querySelector('[name=categoryName]'));
    expect(rows).toHaveLength(3);
    for (const name of ['Birthday', 'Vacation', 'Event']) {
      const remove = root.querySelector<HTMLButtonElement>(`[aria-label="Remove category ${name}"]`);
      expect(remove?.disabled).toBe(true);
      expect(remove?.title).toBe('Built-in category');
    }
    clickButton('Add category');
    const added = last(onChange).categories.at(-1);
    expect(added).toMatchObject({ name: 'New category', color: '#6A994E' });
  });

  it('toggles public holidays', () => {
    const { q, onChange } = setup();
    const box = q<HTMLInputElement>('[name=publicHolidays]');
    box.checked = false;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    expect(last(onChange).sources.publicHolidays).toBe(false);
  });

  it('shows the no-data note for a year without school holiday data', () => {
    const noteOf = (r: HTMLElement) =>
      [...r.querySelectorAll<HTMLElement>('.editor__note')].find((n) => n.textContent === 'No school holiday data for this year');
    const withSchool = (year: number) => {
      const d = createDefaultDocument(year);
      d.sources.schoolHolidays.enabled = true;
      return d;
    };
    const none = setup(withSchool(2100));
    expect(noteOf(none.root)?.hidden).toBe(false);
    const ok = setup(withSchool(2027));
    expect(noteOf(ok.root)?.hidden).toBe(true);
    expect(ok.root.textContent).toContain('School holidays: OpenHolidays API (ODbL)');
  });

  it('defaults a new Event to the event category', () => {
    const { q, set, clickButton, onChange } = setup();
    set(q('[name=eventTitle]'), 'Party');
    set(q('[name=eventDate]'), '2027-06-01');
    clickButton('Add');
    expect(last(onChange).events[0]?.categoryId).toBe('event');
  });

  it('has no Category choice while only the built-in categories exist', () => {
    const { root } = setup();
    expect(root.querySelector('[name=category]')).toBeNull();
  });

  it('offers custom categories for an Event only, as radios up to 5 options', () => {
    const doc = createDefaultDocument(2027);
    doc.categories = [...doc.categories, { id: 'work', name: 'Work', color: '#123456' }];
    const { q, root, set, clickButton, onChange } = setup(doc);
    const radios = [...root.querySelectorAll<HTMLInputElement>('input[name=category]')];
    expect(radios.map((r) => r.value)).toEqual(['event', 'work']);
    expect(radios.every((r) => r.type === 'radio')).toBe(true);
    const field = () => radios[0]?.closest<HTMLElement>('.data-panel__category');
    expect(field()?.hidden).toBe(false);
    q<HTMLInputElement>('input[name=type][value=birthday]').click();
    expect(field()?.hidden).toBe(true);
    q<HTMLInputElement>('input[name=type][value=event]').click();
    q<HTMLInputElement>('#choice-category-work').click();
    set(q('[name=eventTitle]'), 'Standup');
    set(q('[name=eventDate]'), '2027-06-01');
    clickButton('Add');
    expect(last(onChange).events[0]).toMatchObject({ kind: 'day', categoryId: 'work' });
  });

  it('uses a select past 5 Event categories', () => {
    const doc = createDefaultDocument(2027);
    doc.categories = [...doc.categories, ...[1, 2, 3, 4, 5].map((n) => ({ id: `c${n}`, name: `C${n}`, color: '#123456' }))];
    const { q } = setup(doc);
    const node = q<HTMLSelectElement>('select[name=category]');
    expect([...node.options].map((o) => o.value)).toEqual(['event', 'c1', 'c2', 'c3', 'c4', 'c5']);
  });

  it('falls back to event when the chosen category is removed', () => {
    const doc = createDefaultDocument(2027);
    doc.categories = [...doc.categories, { id: 'work', name: 'Work', color: '#123456' }, { id: 'home', name: 'Home', color: '#654321' }];
    const { q, clickButton } = setup(doc);
    q<HTMLInputElement>('#choice-category-work').click();
    clickButton('Remove category Work');
    expect(q<HTMLInputElement>('input[name=category]:checked').value).toBe('event');
  });

  it('emits school holiday settings', () => {
    const { q, root, onChange } = setup();
    const box = q<HTMLInputElement>('[name=schoolHolidays]');
    const choice = () => q<HTMLInputElement>('[name=community]').closest('fieldset');
    expect(box.checked).toBe(false);
    expect(root.textContent).toContain('Off by default. Turn on to shade Belgian school holidays on the poster.');
    expect(choice()?.hidden).toBe(true);
    box.checked = true;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    expect(choice()?.hidden).toBe(false);
    q<HTMLInputElement>('[name=community][value=BE-FR]').click();
    expect(last(onChange).sources.schoolHolidays).toEqual({ enabled: true, community: 'BE-FR' });
    box.checked = false;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    expect(last(onChange).sources.schoolHolidays).toEqual({ enabled: false, community: 'BE-FR' });
  });

  it('deletes a range item', () => {
    const doc = createDefaultDocument(2027);
    doc.events = [{ id: 'r', kind: 'range', title: 'Xmas', categoryId: 'vacation', start: '2026-12-24', end: '2027-01-06' }];
    const { clickButton, onChange } = setup(doc);
    clickButton('Delete Xmas');
    expect(last(onChange).events).toEqual([]);
  });

  it('rejects an Event outside the viewed year', () => {
    const { q, set, clickButton, onChange, root } = setup();
    set(q('[name=eventTitle]'), 'Far');
    set(q('[name=eventDate]'), '2028-01-05');
    clickButton('Add');
    expect(onChange).not.toHaveBeenCalled();
    expect(root.textContent).toContain('Pick a date in 2027.');
  });

  it('rejects a Vacation range that misses the viewed year but accepts one that overlaps', () => {
    const { q, set, clickButton, onChange, root } = setup();
    q<HTMLInputElement>('[name=type][value=vacation]').click();
    set(q('[name=eventTitle]'), 'Away');
    set(q('[name=eventFrom]'), '2025-07-01');
    set(q('[name=eventUntil]'), '2025-07-10');
    clickButton('Add');
    expect(onChange).not.toHaveBeenCalled();
    expect(root.textContent).toContain('Pick a date in 2027.');
    set(q('[name=eventFrom]'), '2026-12-24');
    set(q('[name=eventUntil]'), '2027-01-03');
    clickButton('Add');
    expect(last(onChange).events[0]).toMatchObject({ kind: 'range', start: '2026-12-24' });
  });

  it('uses the fallback category when birthday or vacation categories were removed', () => {
    const doc = createDefaultDocument(2027);
    doc.categories = doc.categories.filter((c) => c.id === 'event');
    const { q, set, clickButton, onChange } = setup(doc);
    q<HTMLInputElement>('[name=type][value=birthday]').click();
    set(q('[name=eventFirst]'), 'Ana');
    set(q('[name=eventBirthDate]'), '2027-02-14');
    clickButton('Add');
    expect(last(onChange).events[0]?.categoryId).toBe('event');
    q<HTMLInputElement>('[name=type][value=vacation]').click();
    set(q('[name=eventTitle]'), 'Away');
    set(q('[name=eventFrom]'), '2027-07-01');
    set(q('[name=eventUntil]'), '2027-07-02');
    clickButton('Add');
    expect(last(onChange).events[1]?.categoryId).toBe('event');
  });

  it('adds on Enter in an Add field without submitting the editor form', () => {
    const { root, q, set, onChange } = setup();
    const submitted = vi.fn((e: Event) => e.preventDefault());
    root.addEventListener('submit', submitted);
    set(q('[name=eventTitle]'), 'Party');
    set(q('[name=eventDate]'), '2027-06-01');
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    q('[name=eventTitle]').dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    expect(last(onChange).events[0]).toMatchObject({ title: 'Party', date: '2027-06-01' });
    expect(submitted).not.toHaveBeenCalled();
  });

  it('add emits an update that keeps fields it does not own', () => {
    const { q, set, clickButton, onChange } = setup();
    set(q('[name=eventTitle]'), 'Party');
    set(q('[name=eventDate]'), '2027-06-01');
    clickButton('Add');
    const [call] = onChange.mock.calls;
    if (!call) throw new Error('no update');
    const live = createDefaultDocument(2027);
    live.title = 'Changed elsewhere';
    const next = call[0](live);
    expect(next.title).toBe('Changed elsewhere');
    expect(next.events[0]).toMatchObject({ title: 'Party' });
  });

  it('refresh re-renders the list unless focus is inside it', () => {
    const { handle, root } = setup();
    const next = createDefaultDocument(2027);
    next.events = [{ id: 'e1', kind: 'day', title: 'Fresh', categoryId: 'event', date: '2027-03-03' }];
    handle.refresh(next);
    expect(root.textContent).toContain('Fresh');
    const del = [...root.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Delete Fresh');
    del?.focus();
    handle.refresh({ ...next, events: [] });
    expect(root.textContent).toContain('Fresh');
  });

  it('adds a to-do through an update that keeps a concurrent tick', () => {
    const { q, set, clickButton, onChange, root } = setup();
    const radio = root.querySelector<HTMLInputElement>('input[name=type][value=todo]');
    radio?.click();
    set(q('input[name=eventTitle]'), 'Call mum');
    set(q('input[name=eventDate]'), '2027-03-04');
    expect(root.querySelector('[name=category]')).toBeNull();
    clickButton('Add');
    const update = onChange.mock.calls[0]?.[0];
    if (!update) throw new Error('no update');
    const live = { ...createDefaultDocument(2027), todos: [{ id: 'old', date: '2027-03-01', text: 'Old', done: true }] };
    const next = update(live);
    expect(next.todos.map((t) => [t.text, t.done])).toEqual([['Old', true], ['Call mum', false]]);
    expect(next.todos[1]?.date).toBe('2027-03-04');
    expect(next.events).toEqual([]);
  });

  it('rejects a to-do dated outside the year', () => {
    const { q, set, clickButton, onChange, root } = setup();
    root.querySelector<HTMLInputElement>('input[name=type][value=todo]')?.click();
    set(q('input[name=eventTitle]'), 'Call mum');
    set(q('input[name=eventDate]'), '2026-03-04');
    clickButton('Add');
    expect(onChange).not.toHaveBeenCalled();
    expect(q('.data-panel__error').textContent).toBe('Pick a date in 2027.');
  });

  it('lists to-dos in a To-do section with date, text, Done and Delete', () => {
    const base = {
      ...createDefaultDocument(2027),
      todos: [
        { id: 'b', date: '2027-05-02', text: 'Later', done: false },
        { id: 'a', date: '2027-03-01', text: 'First', done: true },
      ],
    };
    const { root, onChange } = setup(base);
    const rows = [...root.querySelectorAll('.data-panel__todo')];
    expect(rows.map((r) => r.querySelector('.data-panel__item-title')?.textContent)).toEqual(['First', 'Later']);
    expect(rows[0]?.querySelector('.editor__hint')?.textContent).toBe('2027-03-01');
    const boxes = rows.map((r) => r.querySelector<HTMLInputElement>('input[type=checkbox]'));
    expect(boxes.map((b) => b?.checked)).toEqual([true, false]);
    expect(boxes[0]?.getAttribute('aria-label')).toBe('Done: First');
    boxes[1]?.click();
    rows[0]?.querySelector<HTMLButtonElement>('button')?.click();
    const next = onChange.mock.calls.reduce((d, [u]) => u(d), base);
    expect(next.todos).toEqual([{ id: 'b', date: '2027-05-02', text: 'Later', done: true }]);
  });

  it('requires a title for a to-do', () => {
    const { q, set, clickButton, onChange, root } = setup();
    root.querySelector<HTMLInputElement>('input[name=type][value=todo]')?.click();
    set(q('input[name=eventDate]'), '2027-03-04');
    clickButton('Add');
    expect(onChange).not.toHaveBeenCalled();
    expect(q('.data-panel__error').textContent).toContain('Add a to-do.');
  });
});
