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
  const last = (base: CalendarDocument = doc): CalendarDocument =>
    onChange.mock.calls.reduce((d, [update]) => update(d), base);
  const click = (el: HTMLInputElement) => {
    el.click();
  };
  return { root, q, last, click, onChange, handle };
}

const box = (root: HTMLElement, kind: string) =>
  root.querySelector<HTMLInputElement>(`input[name=block][value=${kind}]`) as HTMLInputElement;

describe('blocks panel', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('sits after Layout with exact labels', () => {
    const { root } = setup();
    const headings = [...root.querySelectorAll('.editor__subheading')].map((h) => h.textContent);
    expect(headings.slice(0, 3)).toEqual(['Poster settings', 'Layout', 'Blocks']);
    const labels = [...root.querySelectorAll('.blocks-panel__check')].map((l) => l.textContent);
    expect(labels).toEqual(['Year plan', 'To-do', 'Notes', 'Legend']);
    expect([...root.querySelectorAll<HTMLInputElement>('input[name=block]')].map((i) => i.checked)).toEqual([
      true,
      false,
      true,
      true,
    ]);
    const radios = (n: string) =>
      [...root.querySelectorAll<HTMLInputElement>(`input[type=radio][name=${n}]`)].map((r) => r.value);
    expect(radios('position')).toEqual(['right', 'bottom']);
    expect(radios('size')).toEqual(['s', 'm', 'l']);
    expect(radios('lines')).toEqual(['narrow', 'normal', 'wide']);
    expect(root.textContent).toContain('Line spacing');
    expect(root.textContent).toContain('Size is how much of the sheet the blocks take.');
    expect(root.textContent).toContain('Normal and Wide a whiteboard marker');
    expect(root.textContent).toContain('Printed in the Notes block. Leave it empty to write on the glass.');
  });

  it('emits the chosen line spacing', () => {
    const { root, last } = setup();
    root.querySelector<HTMLInputElement>('input[name=lines][value=wide]')?.click();
    expect(last().layout.blocks.lines).toBe('wide');
    expect(last().layout.blocks.items).toEqual(['plan', 'notes', 'legend']);
  });

  it('unchecking Notes drops it and keeps the order; checking To-do inserts in order', () => {
    const { root, click, last } = setup();
    click(box(root, 'notes'));
    expect(last().layout.blocks.items).toEqual(['plan', 'legend']);
    click(box(root, 'todo'));
    expect(last().layout.blocks.items).toEqual(['plan', 'todo', 'legend']);
  });

  it('updates position and size', () => {
    const { root, last } = setup();
    root.querySelector<HTMLInputElement>('input[name=position][value=bottom]')?.click();
    root.querySelector<HTMLInputElement>('input[name=size][value=l]')?.click();
    expect(last().layout.blocks).toMatchObject({ position: 'bottom', size: 'l' });
  });

  it('disables position, size and line spacing when no block is checked', () => {
    const { root, click } = setup();
    const fieldsets = () => [...root.querySelectorAll<HTMLFieldSetElement>('.blocks-panel .choice')];
    expect(fieldsets().map((f) => f.disabled)).toEqual([false, false, false]);
    for (const k of ['plan', 'notes', 'legend']) click(box(root, k));
    expect(fieldsets().map((f) => f.disabled)).toEqual([true, true, true]);
  });

  it('typing notes emits notes', () => {
    const { q, last } = setup();
    const area = q<HTMLTextAreaElement>('textarea[name=notes]');
    area.value = 'Hello';
    area.dispatchEvent(new Event('input', { bubbles: true }));
    expect(last().notes).toBe('Hello');
  });

  it('keeps unrelated fields (stale copy)', () => {
    const { root, click, onChange } = setup();
    click(box(root, 'notes'));
    const newer = { ...createDefaultDocument(2027), title: 'Newer', notes: 'kept' };
    const update = onChange.mock.calls[0]?.[0];
    const out = update?.(newer);
    expect(out?.title).toBe('Newer');
    expect(out?.notes).toBe('kept');
    expect(out?.layout.blocks.position).toBe('right');
  });

  it('refresh resyncs the radios and checkboxes', () => {
    const { root, handle } = setup();
    const next = createDefaultDocument(2027);
    next.layout.blocks = { items: ['todo'], position: 'bottom', size: 'l', lines: 'wide' };
    handle.refresh(next);
    const on = (name: string) => root.querySelector<HTMLInputElement>(`input[name=${name}]:checked`)?.value;
    expect([on('position'), on('size'), on('lines')]).toEqual(['bottom', 'l', 'wide']);
    expect(box(root, 'todo').checked).toBe(true);
    expect(box(root, 'plan').checked).toBe(false);
  });

  it('refresh does not clobber a focused textarea but updates it otherwise', () => {
    const { q, handle } = setup();
    const area = q<HTMLTextAreaElement>('textarea[name=notes]');
    document.body.append(area.closest('form') as HTMLElement);
    area.focus();
    area.value = 'typing';
    handle.refresh({ ...createDefaultDocument(2027), notes: 'remote' });
    expect(area.value).toBe('typing');
    area.blur();
    handle.refresh({ ...createDefaultDocument(2027), notes: 'remote' });
    expect(area.value).toBe('remote');
  });
});
