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

  it('reposition closes when the day is gone', () => {
    const { stage, handle, dialog, onClose } = setup();
    stage.querySelector('.poster')?.replaceChildren();
    handle.reposition();
    expect(dialog()).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
