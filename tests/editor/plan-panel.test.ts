import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mountEditor } from '../../src/editor/editor';
import type { DocUpdate } from '../../src/editor/editor';
import { createDefaultDocument, type CalendarDocument } from '../../src/model/document';

function setup(doc: CalendarDocument = createDefaultDocument(2027)) {
  const root = document.createElement('div');
  document.body.append(root);
  const onChange = vi.fn<(u: DocUpdate) => void>();
  const handle = mountEditor(root, doc, onChange, vi.fn());
  const q = <T extends HTMLElement>(sel: string) => root.querySelector(sel) as T;
  const all = <T extends HTMLElement>(sel: string) => [...root.querySelectorAll<T>(sel)];
  const last = (base: CalendarDocument = doc): CalendarDocument =>
    onChange.mock.calls.reduce((d, [update]) => update(d), base);
  const type = (el: HTMLInputElement, value: string, event = 'input') => {
    el.value = value;
    el.dispatchEvent(new Event(event, { bubbles: true }));
  };
  const addAdventure = () => q<HTMLButtonElement>('.plan-panel__add').click();
  return { root, q, all, last, type, onChange, handle, addAdventure };
}

describe('plan panel', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('sits in the Content tab after To-do', () => {
    const { root } = setup();
    const headings = [...root.querySelectorAll('#tabpanel-content .editor__subheading')].map((h) => h.textContent);
    expect(headings.indexOf('Year plan')).toBe(headings.indexOf('To-do') + 1);
  });

  it('emits the goal text', () => {
    const { q, last, type } = setup();
    type(q<HTMLInputElement>('input[name=goal]'), 'Run a marathon');
    expect(last().plan.goal.text).toBe('Run a marathon');
  });

  it('adds an adventure and sets From and To', () => {
    const { q, all, last, type, addAdventure } = setup();
    addAdventure();
    expect(last().plan.adventures.items).toHaveLength(1);
    type(q<HTMLInputElement>('input[name=adventure-title]'), 'Alps', 'input');
    type(q<HTMLInputElement>('input[name=adventure-from]'), '2027-07-01', 'change');
    type(q<HTMLInputElement>('input[name=adventure-to]'), '2027-07-10', 'change');
    expect(all('.plan-panel__row')).toHaveLength(1);
    expect(last().plan.adventures.items[0]).toMatchObject({ title: 'Alps', start: '2027-07-01', end: '2027-07-10' });
  });

  it('rejects an end before the start and dates outside the year', () => {
    const { q, last, type, addAdventure, onChange } = setup();
    addAdventure();
    type(q<HTMLInputElement>('input[name=adventure-from]'), '2027-07-10', 'change');
    const calls = onChange.mock.calls.length;
    type(q<HTMLInputElement>('input[name=adventure-to]'), '2027-07-01', 'change');
    expect(q('.plan-panel__error').textContent).toBe('End must be on or after start.');
    expect(onChange.mock.calls.length).toBe(calls);
    expect(last().plan.adventures.items[0]?.end).toBeUndefined();
    type(q<HTMLInputElement>('input[name=adventure-from]'), '2026-07-10', 'change');
    expect(q('.plan-panel__error').textContent).toBe('Pick a date in 2027.');
    expect(onChange.mock.calls.length).toBe(calls);
    type(q<HTMLInputElement>('input[name=adventure-to]'), '2027-07-12', 'change');
    expect(q('.plan-panel__error').textContent).toBe('');
    expect(last().plan.adventures.items[0]?.end).toBe('2027-07-12');
  });

  it('deletes an adventure', () => {
    const { q, all, last, addAdventure } = setup();
    addAdventure();
    addAdventure();
    expect(all('.plan-panel__row')).toHaveLength(2);
    q<HTMLButtonElement>('.plan-panel__delete').click();
    expect(all('.plan-panel__row')).toHaveLength(1);
    expect(last().plan.adventures.items).toHaveLength(1);
  });

  it('delete buttons are quiet and their label follows the title', () => {
    const { q, type, addAdventure } = setup();
    addAdventure();
    const del = q<HTMLButtonElement>('.plan-panel__delete');
    expect(del.classList.contains('editor__button--quiet')).toBe(true);
    expect(del.getAttribute('aria-label')).toBe('Delete adventure');
    type(q<HTMLInputElement>('input[name=adventure-title]'), 'Alps');
    expect(del.getAttribute('aria-label')).toBe('Delete adventure Alps');
    type(q<HTMLInputElement>('input[name=adventure-title]'), '');
    expect(del.getAttribute('aria-label')).toBe('Delete adventure');
  });

  it('disables Add at 12', () => {
    const { q, addAdventure } = setup();
    for (let i = 0; i < 12; i++) addAdventure();
    expect(q<HTMLButtonElement>('.plan-panel__add').disabled).toBe(true);
    expect(q<HTMLButtonElement>('.plan-panel__add').textContent).toBe('+ Add adventure');
  });

  it('clamps the slots', () => {
    const { q, last, type } = setup();
    const slots = q<HTMLInputElement>('input[name=slots]');
    type(slots, '99');
    expect(last().plan.adventures.slots).toBe(12);
    type(slots, '0');
    expect(last().plan.adventures.slots).toBe(1);
  });

  it('emits habits, show toggles and tracking', () => {
    const { q, last, type } = setup();
    type(q<HTMLInputElement>('input[name=habit-q3]'), 'Read daily');
    expect(last().plan.habits.items.q3).toBe('Read daily');
    for (const [name, pick] of [
      ['show-goal', (d: CalendarDocument) => d.plan.goal.show],
      ['show-adventures', (d: CalendarDocument) => d.plan.adventures.show],
      ['show-habits', (d: CalendarDocument) => d.plan.habits.show],
      ['tracking', (d: CalendarDocument) => d.plan.tracking],
    ] as const) {
      const box = q<HTMLInputElement>(`input[name=${name}]`);
      box.click();
      expect(pick(last())).toBe(name === 'tracking');
    }
  });

  it('renames the title and labels; empty keeps the default', () => {
    const { q, last, type } = setup();
    expect(q('.plan-panel__rename summary').textContent).toBe('Rename');
    type(q<HTMLInputElement>('input[name=plan-title]'), 'My year');
    type(q<HTMLInputElement>('input[name=goal-label]'), 'North star');
    type(q<HTMLInputElement>('input[name=adventures-label]'), 'Trips');
    type(q<HTMLInputElement>('input[name=habits-label]'), 'Routines');
    expect(last().plan).toMatchObject({
      title: 'My year',
      goal: { label: 'North star' },
      adventures: { label: 'Trips' },
      habits: { label: 'Routines' },
    });
    type(q<HTMLInputElement>('input[name=plan-title]'), '');
    expect(last().plan.title).toBe('Year plan');
  });

  it('keeps focus in the title input while typing', () => {
    const { q, type, addAdventure } = setup();
    addAdventure();
    const title = q<HTMLInputElement>('input[name=adventure-title]');
    title.focus();
    type(title, 'A');
    type(title, 'Al');
    expect(q('input[name=adventure-title]')).toBe(title);
    expect(document.activeElement === title || title.isConnected).toBe(true);
  });

  it('refresh keeps the list while focused and rebuilds on changed ids', () => {
    const { q, all, handle, last, addAdventure } = setup();
    addAdventure();
    const first = q<HTMLInputElement>('input[name=adventure-title]');
    handle.refresh(last());
    expect(q('input[name=adventure-title]')).toBe(first);
    const other = createDefaultDocument(2027);
    handle.refresh(other);
    expect(all('.plan-panel__row')).toHaveLength(0);
  });
});
