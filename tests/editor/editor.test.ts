import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mountEditor } from '../../src/editor/editor';
import type { DocUpdate } from '../../src/editor/editor';
import { createDefaultDocument, type CalendarDocument } from '../../src/model/document';

const bases = new WeakMap<object, CalendarDocument>();

function setup(doc: CalendarDocument = createDefaultDocument(2027)) {
  const root = document.createElement('div');
  document.body.append(root);
  const onChange = vi.fn<(u: DocUpdate) => void>();
  bases.set(onChange, doc);
  const onPrint = vi.fn();
  const editor = mountEditor(root, doc, onChange, onPrint);
  const q = <T extends HTMLElement>(sel: string) => root.querySelector(sel) as T;
  const type = (el: HTMLInputElement | HTMLSelectElement, value: string) => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  return { root, editor, onChange, onPrint, q, type };
}

/** Applies every emitted update in order to the document the panel was mounted with. */
const last = (fn: ReturnType<typeof vi.fn<(u: DocUpdate) => void>>): CalendarDocument => {
  const base = bases.get(fn);
  if (fn.mock.calls.length === 0 || !base) throw new Error('onChange was not called');
  return fn.mock.calls.reduce((d, [update]) => update(d), base);
};

describe('mountEditor', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('renders a .editor form with the current values', () => {
    const { q } = setup();
    expect(q<HTMLFormElement>('form.editor')).not.toBeNull();
    expect(q<HTMLInputElement>('[name=title]').value).toBe('2027');
    expect(q<HTMLInputElement>('[name=year]').value).toBe('2027');
  });

  it('reports a typed title', () => {
    const { q, type, onChange } = setup();
    type(q<HTMLInputElement>('[name=title]'), 'Our year');
    expect(last(onChange).title).toBe('Our year');
  });

  it('sets cell width to undefined when cleared, a number otherwise', () => {
    const doc = createDefaultDocument(2027);
    doc.layout.cell = { widthMm: 20 };
    const { q, type, onChange } = setup(doc);
    type(q<HTMLInputElement>('[name=cellWidth]'), '');
    expect(last(onChange).layout.cell.widthMm).toBeUndefined();
    type(q<HTMLInputElement>('[name=cellWidth]'), '18');
    expect(last(onChange).layout.cell.widthMm).toBe(18);
    type(q<HTMLInputElement>('[name=cellHeight]'), '0');
    expect(last(onChange).layout.cell.heightMm).toBeUndefined();
  });

  it('updates orientation', () => {
    const { q, onChange } = setup();
    q<HTMLInputElement>('[name=orientation][value=portrait]').click();
    expect(last(onChange).poster.orientation).toBe('portrait');
  });

  it('ignores invalid years and accepts valid ones', () => {
    const { q, type, onChange } = setup();
    type(q<HTMLInputElement>('[name=year]'), '1800');
    type(q<HTMLInputElement>('[name=year]'), '20.5');
    type(q<HTMLInputElement>('[name=year]'), '');
    expect(onChange).not.toHaveBeenCalled();
    type(q<HTMLInputElement>('[name=year]'), '2028');
    expect(last(onChange).year).toBe(2028);
  });

  it('tells the user which browsers print best', () => {
    const { q } = setup();
    expect(q('.export-panel').textContent).toContain('Best in Chrome or Edge \u2014 choose Save as PDF.');
  });

  it('shows the maximum cell size and updates it when the orientation changes', () => {
    const { q, root } = setup();
    const hints = () => [...root.querySelectorAll('.editor__hint')].map((n) => n.textContent);
    const before = hints();
    expect(before).toHaveLength(2);
    expect(before.every((t) => /^Max \d+(\.\d)? mm$/.test(t ?? ''))).toBe(true);
    q<HTMLInputElement>('[name=orientation][value=portrait]').click();
    expect(hints()).not.toEqual(before);
  });

  it('calls onPrint from the Print poster button without submitting', () => {
    const { onPrint } = setup();
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Print poster');
    button?.click();
    expect(onPrint).toHaveBeenCalledTimes(1);
    expect(button?.closest('.export-panel')).not.toBeNull();
  });

  it('shows and clears a status message', () => {
    const { q, editor } = setup();
    expect(q('.editor__status').textContent).toBe('');
    editor.setStatus('Could not save.');
    expect(q('.editor__status').textContent).toBe('Could not save.');
    editor.setStatus('');
    expect(q('.editor__status').textContent).toBe('');
  });

  it('keeps a single editor when mounted again', () => {
    const { root, editor } = setup();
    editor.setStatus('old');
    mountEditor(root, createDefaultDocument(2028), vi.fn(), vi.fn());
    expect(root.querySelectorAll('.editor')).toHaveLength(1);
    expect(root.querySelector('.editor__status')?.textContent).toBe('');
  });

  it('keeps a half-filled Add form when another field is edited', () => {
    const { q, type, onChange } = setup();
    type(q<HTMLInputElement>('[name=eventTitle]'), 'Draft');
    type(q<HTMLInputElement>('[name=title]'), 'New title');
    expect(onChange).toHaveBeenCalled();
    expect(q<HTMLInputElement>('[name=eventTitle]').value).toBe('Draft');
  });

  it('emits updates that keep fields it does not own', () => {
    const { q, type, onChange } = setup();
    type(q<HTMLInputElement>('[name=title]'), 'Mine');
    const [call] = onChange.mock.calls;
    if (!call) throw new Error('no update');
    const live = createDefaultDocument(2027);
    live.events = [{ id: 'e1', kind: 'day', title: 'Added later', categoryId: 'event', date: '2027-02-02' }];
    const next = call[0](live);
    expect(next.title).toBe('Mine');
    expect(next.events).toEqual(live.events);
  });

  it('refresh updates the Max hints', () => {
    const { q, editor } = setup();
    const before = q('.editor__hint').textContent;
    const next = createDefaultDocument(2027);
    next.poster = { ...next.poster, paper: 'A4' };
    editor.refresh(next);
    expect(q('.editor__hint').textContent).not.toBe(before);
    expect(q('.editor__hint').textContent).toMatch(/^Max \d/);
  });
});
