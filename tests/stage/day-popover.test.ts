import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DocUpdate } from '../../src/editor/editor';
import { createDefaultDocument, type CalendarDocument } from '../../src/model/document';
import { itemsOn } from '../../src/model/entries';
import { openDayPopover } from '../../src/stage/day-popover';

function setup(date = '2026-03-12') {
  document.body.innerHTML = '';
  const stage = document.createElement('div');
  stage.className = 'sheet-stage';
  const poster = document.createElement('div');
  poster.className = 'poster';
  const cell = document.createElement('div');
  cell.className = 'year-grid__cell';
  cell.dataset['date'] = date;
  poster.append(cell);
  stage.append(poster);
  const returnFocus = document.createElement('button');
  document.body.append(stage, returnFocus);
  let doc: CalendarDocument = createDefaultDocument(2026);
  const emit = vi.fn((u: DocUpdate) => {
    doc = u(doc);
  });
  const onClose = vi.fn();
  const handle = openDayPopover(stage, date, { doc: () => doc, emit, returnFocus, onClose });
  const dialog = () => stage.querySelector<HTMLElement>('[role=dialog]');
  const q = <T extends HTMLElement>(sel: string) => stage.querySelector(sel) as T;
  return { stage, poster, cell, handle, emit, onClose, dialog, q, returnFocus, doc: () => doc };
}

describe('openDayPopover', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('opens a dialog headed with the formatted date, outside the poster', () => {
    const { dialog, cell } = setup();
    expect(dialog()?.getAttribute('aria-label')).toBe('Thu 12 Mar 2026');
    expect(dialog()?.querySelector('h2')?.textContent).toBe('Thu 12 Mar 2026');
    expect(dialog()?.closest('.poster')).toBeNull();
    expect(cell.classList.contains('is-open-day')).toBe(true);
  });

  it('Add "Dentist" emits an update that lists it, clears the title and stays open', () => {
    const { q, emit, doc, dialog } = setup();
    const title = q<HTMLInputElement>('[name=dayTitle]');
    title.value = 'Dentist';
    title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(emit).toHaveBeenCalledTimes(1);
    expect(itemsOn(doc(), '2026-03-12').map((i) => i.label)).toContain('Dentist');
    expect(title.value).toBe('');
    expect(dialog()?.textContent).toContain('Dentist');
  });

  it('Remove emits a removal', () => {
    const { q, doc, dialog } = setup();
    const title = q<HTMLInputElement>('[name=dayTitle]');
    title.value = 'Dentist';
    q<HTMLButtonElement>('.day-popover__add').click();
    dialog()?.querySelector<HTMLButtonElement>('[aria-label="Remove Dentist"]')?.click();
    expect(itemsOn(doc(), '2026-03-12')).toEqual([]);
  });

  it('Escape closes it and focuses returnFocus', () => {
    const { dialog, returnFocus, onClose, cell } = setup();
    expect(dialog()?.contains(document.activeElement)).toBe(true);
    dialog()?.querySelector('input')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(returnFocus);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(cell.classList.contains('is-open-day')).toBe(false);
  });

  it('a press outside closes it; a press on a day cell does not', () => {
    const { dialog, cell, returnFocus } = setup();
    cell.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(dialog()).not.toBeNull();
    returnFocus.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(dialog()).toBeNull();
  });

  it('Escape from outside the stage (the sidebar) leaves it open', () => {
    const { dialog } = setup();
    const outside = document.createElement('input');
    document.body.append(outside);
    outside.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(dialog()).not.toBeNull();
  });

  it('Escape with the body as target (focus lost by clicking popover text) closes it', () => {
    const { dialog } = setup();
    (document.activeElement as HTMLElement | null)?.blur();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(dialog()).toBeNull();
  });

  it('a pan from the stage keeps it open; a click without drag closes it', () => {
    const { dialog, stage, poster } = setup();
    const press = (x: number, y: number) => poster.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: x, clientY: y }));
    const release = (x: number, y: number) => window.dispatchEvent(new PointerEvent('pointerup', { clientX: x, clientY: y }));
    press(10, 10);
    release(60, 40);
    expect(dialog()).not.toBeNull();
    expect(stage.contains(dialog())).toBe(true);
    press(10, 10);
    release(11, 10);
    expect(dialog()).toBeNull();
  });

  it('shows Until only for Vacation, defaulting to the same day', () => {
    const { q } = setup();
    const until = q<HTMLInputElement>('[name=dayUntil]');
    expect(until.closest('label')?.hidden).toBe(true);
    q<HTMLInputElement>('[name=dayType][value=vacation]').click();
    expect(until.closest('label')?.hidden).toBe(false);
    expect(until.value).toBe('2026-03-12');
    q<HTMLInputElement>('[name=dayType][value=todo]').click();
    expect(until.closest('label')?.hidden).toBe(true);
  });

  it('swaps the fields per type and focuses the first field of the type', () => {
    const { q, dialog } = setup();
    const shown = (name: string) => q<HTMLInputElement>(`[name=${name}]`).closest<HTMLElement>('.editor__field')?.hidden === false;
    expect(document.activeElement).toBe(q('[name=dayTitle]'));
    expect(['dayTitle', 'dayTime', 'dayLocation', 'dayEndDate'].every(shown)).toBe(true);
    expect(shown('dayFirst')).toBe(false);
    q<HTMLInputElement>('[name=dayType][value=birthday]').click();
    expect(document.activeElement).toBe(q('[name=dayFirst]'));
    expect(['dayFirst', 'dayLast', 'dayBirthDate'].every(shown)).toBe(true);
    expect(shown('dayTitle')).toBe(false);
    q<HTMLInputElement>('[name=dayType][value=vacation]').click();
    expect(q<HTMLInputElement>('[name=dayTitle]').placeholder).toBe('Where to?');
    expect(dialog()?.textContent).toContain('Destination');
    q<HTMLInputElement>('[name=dayType][value=todo]').click();
    expect(dialog()?.textContent).toContain('What needs doing?');
    expect(['dayTime', 'dayLocation', 'dayUntil', 'dayFirst'].some(shown)).toBe(false);
  });

  it('adds a birthday on Enter with a live hint, and lists the full name and age', () => {
    const { q, doc, dialog } = setup();
    q<HTMLInputElement>('[name=dayType][value=birthday]').click();
    const birth = q<HTMLInputElement>('[name=dayBirthDate]');
    expect(birth.value).toBe('2026-03-12');
    birth.value = '1992-03-12';
    birth.dispatchEvent(new Event('input', { bubbles: true }));
    expect(dialog()?.textContent).toContain('Turns 34 on Thu 12 Mar 2026');
    const unknown = q<HTMLInputElement>('[name=dayYearUnknown]');
    unknown.click();
    expect(dialog()?.textContent).toContain('Birthday on Thu 12 Mar');
    unknown.click();
    q<HTMLInputElement>('[name=dayFirst]').value = 'Anna';
    q<HTMLInputElement>('[name=dayLast]').value = 'Peeters';
    q('[name=dayLast]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(doc().events[0]).toMatchObject({ kind: 'yearly', title: 'Anna Peeters', sinceYear: 1992, person: { first: 'Anna', last: 'Peeters' } });
    expect(dialog()?.textContent).toContain('Anna Peeters · turns 34');
    expect(dialog()?.querySelector('[aria-label="Remove Anna Peeters"]')).not.toBeNull();
  });

  it('a pre-filled birth date starts as Year unknown: name + Enter stores no birth year', () => {
    const { q, doc, dialog } = setup();
    q<HTMLInputElement>('[name=dayType][value=birthday]').click();
    expect(q<HTMLInputElement>('[name=dayYearUnknown]').checked).toBe(true);
    expect(dialog()?.textContent).toContain('Birthday on Thu 12 Mar');
    q<HTMLInputElement>('[name=dayFirst]').value = 'Anna';
    q('[name=dayFirst]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(doc().events[0]).toMatchObject({ kind: 'yearly', month: 3, day: 12, person: { first: 'Anna' } });
    expect(doc().events[0]).not.toHaveProperty('sinceYear');
    // After the add the next birthday starts unknown again.
    expect(q<HTMLInputElement>('[name=dayYearUnknown]').checked).toBe(true);
  });

  it('editing the birth date unticks Year unknown and stores the year', () => {
    const { q, doc } = setup();
    q<HTMLInputElement>('[name=dayType][value=birthday]').click();
    const birth = q<HTMLInputElement>('[name=dayBirthDate]');
    birth.value = '1992-03-12';
    birth.dispatchEvent(new Event('input', { bubbles: true }));
    expect(q<HTMLInputElement>('[name=dayYearUnknown]').checked).toBe(false);
    q<HTMLInputElement>('[name=dayFirst]').value = 'Anna';
    q('[name=dayFirst]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(doc().events[0]).toMatchObject({ sinceYear: 1992 });
  });

  it('hides Time while "Ends on" is a later day, and shows it again without one', () => {
    const { q } = setup();
    const timeField = q<HTMLInputElement>('[name=dayTime]').closest<HTMLElement>('.editor__field');
    const end = q<HTMLInputElement>('[name=dayEndDate]');
    end.value = '2026-03-14';
    end.dispatchEvent(new Event('input', { bubbles: true }));
    expect(timeField?.hidden).toBe(true);
    end.value = '';
    end.dispatchEvent(new Event('input', { bubbles: true }));
    expect(timeField?.hidden).toBe(false);
  });

  it('shows Time again for the next event after a multi-day add', () => {
    const { q, doc } = setup();
    const timeField = q<HTMLInputElement>('[name=dayTime]').closest<HTMLElement>('.editor__field');
    q<HTMLInputElement>('[name=dayTitle]').value = 'Fest';
    const end = q<HTMLInputElement>('[name=dayEndDate]');
    end.value = '2026-03-14';
    end.dispatchEvent(new Event('input', { bubbles: true }));
    expect(timeField?.hidden).toBe(true);
    q<HTMLButtonElement>('.day-popover__add').click();
    expect(doc().events[0]).toMatchObject({ kind: 'range' });
    expect(end.value).toBe('');
    expect(timeField?.hidden).toBe(false);
  });

  it('Enter does nothing until the required fields are filled', () => {
    const { q, emit, dialog } = setup();
    q<HTMLInputElement>('[name=dayType][value=birthday]').click();
    q('[name=dayLast]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(emit).not.toHaveBeenCalled();
    expect(dialog()).not.toBeNull();
  });

  it('adds an event with time and location, listed as "19:30 Concert · AB"', () => {
    const { q, doc, dialog } = setup();
    q<HTMLInputElement>('[name=dayTitle]').value = 'Concert';
    q<HTMLInputElement>('[name=dayTime]').value = '19:30';
    q<HTMLInputElement>('[name=dayLocation]').value = 'AB';
    q('[name=dayLocation]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(doc().events[0]).toMatchObject({ kind: 'day', time: '19:30', location: 'AB' });
    expect(dialog()?.textContent).toContain('19:30 Concert · AB');
  });

  it('an event that ends on a later day becomes a range; an end before the day is refused', () => {
    const { q, doc, dialog, emit } = setup();
    q<HTMLInputElement>('[name=dayTitle]').value = 'Fest';
    const end = q<HTMLInputElement>('[name=dayEndDate]');
    end.value = '2026-03-10';
    q<HTMLButtonElement>('.day-popover__add').click();
    expect(emit).not.toHaveBeenCalled();
    expect(dialog()?.textContent).toContain('"Ends on" must be on or after this day.');
    end.value = '2026-03-14';
    q<HTMLButtonElement>('.day-popover__add').click();
    expect(doc().events[0]).toMatchObject({ kind: 'range', start: '2026-03-12', end: '2026-03-14' });
  });

  it('reposition closes when the day is gone', () => {
    const { stage, handle, dialog, onClose } = setup();
    stage.querySelector('.poster')?.replaceChildren();
    handle.reposition();
    expect(dialog()).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
