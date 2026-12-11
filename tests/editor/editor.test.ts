import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mountEditor } from '../../src/editor/editor';
import { createDefaultDocument, type CalendarDocument } from '../../src/model/document';

function setup(doc: CalendarDocument = createDefaultDocument(2027)) {
  const root = document.createElement('div');
  const onChange = vi.fn<(d: CalendarDocument) => void>();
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

const last = (fn: ReturnType<typeof vi.fn<(d: CalendarDocument) => void>>): CalendarDocument => {
  const call = fn.mock.calls.at(-1);
  if (!call) throw new Error('onChange was not called');
  return call[0];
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
    const { q, type, onChange } = setup();
    type(q<HTMLSelectElement>('[name=orientation]'), 'portrait');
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
    expect(q('.editor__note').textContent).toBe('Best in Chrome or Edge \u2014 choose Save as PDF.');
  });

  it('shows the maximum cell size and updates it when the orientation changes', () => {
    const { q, type, root } = setup();
    const hints = () => [...root.querySelectorAll('.editor__hint')].map((n) => n.textContent);
    const before = hints();
    expect(before).toHaveLength(2);
    expect(before.every((t) => /^Max \d+(\.\d)? mm$/.test(t ?? ''))).toBe(true);
    type(q<HTMLSelectElement>('[name=orientation]'), 'portrait');
    expect(hints()).not.toEqual(before);
  });

  it('calls onPrint from the Print poster button without submitting', () => {
    const { q, onPrint } = setup();
    q<HTMLButtonElement>('button').click();
    expect(onPrint).toHaveBeenCalledTimes(1);
    expect(q<HTMLButtonElement>('button').textContent).toBe('Print poster');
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
    const { root, type, onChange } = setup();
    const [pageTitle, addTitle] = root.querySelectorAll<HTMLInputElement>('[name=title]');
    if (!pageTitle || !addTitle) throw new Error('title inputs missing');
    type(addTitle, 'Draft');
    type(pageTitle, 'New title');
    expect(onChange).toHaveBeenCalled();
    expect(root.querySelectorAll<HTMLInputElement>('[name=title]')[1]?.value).toBe('Draft');
  });
});
