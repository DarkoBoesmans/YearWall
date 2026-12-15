import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mountEditor } from '../../src/editor/editor';
import type { DocUpdate } from '../../src/editor/editor';
import { createDefaultDocument, type CalendarDocument } from '../../src/model/document';

function setup(doc: CalendarDocument = createDefaultDocument(2027)) {
  const root = document.createElement('div');
  document.body.append(root);
  const onChange = vi.fn<(u: DocUpdate) => void>();
  mountEditor(root, doc, onChange, vi.fn());
  const q = <T extends HTMLElement>(sel: string) => root.querySelector(sel) as T;
  const kind = (value: string) => q<HTMLInputElement>(`[name=periodKind][value=${value}]`).click();
  const pick = (el: HTMLSelectElement, value: string) => {
    el.value = value;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const last = (): CalendarDocument => {
    if (onChange.mock.calls.length === 0) throw new Error('no change');
    return onChange.mock.calls.reduce((d, [update]) => update(d), doc);
  };
  return { root, q, kind, pick, last, onChange };
}

const texts = (el: HTMLElement) => [...el.querySelectorAll('option')].map((o) => o.textContent);

describe('layout panel', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('has a Layout section with exact labels', () => {
    const { root, q } = setup();
    const headings = [...root.querySelectorAll('.editor__subheading')].map((h) => h.textContent);
    expect(headings.slice(0, 2)).toEqual(['Poster settings', 'Layout']);
    const period = q('[name=periodKind]').closest('fieldset');
    expect(period?.querySelector('legend')?.textContent).toBe('Period');
    expect([...(period?.querySelectorAll('label') ?? [])].map((l) => l.textContent)).toEqual(['Year', 'Half', 'Third', 'Quarter', 'Month']);
    expect(root.querySelector('select[name=periodKind]')).toBeNull();
    const radios = (name: string) =>
      [...root.querySelectorAll<HTMLInputElement>(`input[type=radio][name=${name}]`)].map((r) => r.value);
    expect(radios('periodKind')).toEqual(['year', 'half', 'third', 'quarter', 'month']);
    expect(radios('orientation')).toEqual(['landscape', 'portrait']);
    expect(radios('grid')).toEqual(['months', 'weeks']);
    const layout = root.querySelector('.layout-panel');
    expect(layout?.querySelector('[name=paper], [name=bleed], [name=bleedMm], [name=cropMarks], [name=split]')).toBeNull();
    expect(layout?.textContent).not.toContain('Print set');
  });

  it('hides Which for Year and lists Q1-Q4 for Quarter', () => {
    const { q, kind, pick, last } = setup();
    expect(q('[name=period]').closest('label')?.hidden).toBe(true);
    kind('quarter');
    expect(q('[name=period]').closest('label')?.hidden).toBe(false);
    expect(texts(q('[name=period]'))).toEqual([
      'Q1 (Jan – Mar)', 'Q2 (Apr – Jun)', 'Q3 (Jul – Sep)', 'Q4 (Oct – Dec)',
    ]);
    expect(last().poster.period).toEqual({ kind: 'quarter', index: 1 });
    pick(q('[name=period]'), '2');
    expect(last().poster.period).toEqual({ kind: 'quarter', index: 3 });
  });

  it('hides Grid and shows the note for Month', () => {
    const { q, kind, last } = setup();
    expect(q('[name=grid]').closest('fieldset')?.hidden).toBe(false);
    kind('month');
    expect(q('[name=grid]').closest('fieldset')?.hidden).toBe(true);
    expect(q('.layout-panel .editor__note:not([hidden])')?.textContent).toBe('Month posters use weeks.');
    expect(last().poster.period).toEqual({ kind: 'month', index: 1 });
  });

  it('emits grid changes', () => {
    const { q, last } = setup();
    q<HTMLInputElement>('[name=grid][value=weeks]').click();
    expect(last().layout.grid).toBe('weeks');
  });

  it('keeps title and subtitle typed earlier when the layout changes', () => {
    const { q, last } = setup();
    const title = q<HTMLInputElement>('[name=title]');
    title.value = 'Kept';
    title.dispatchEvent(new Event('input', { bubbles: true }));
    q<HTMLInputElement>('[name=orientation][value=portrait]').click();
    expect(last().title).toBe('Kept');
    expect(last().poster.orientation).toBe('portrait');
  });

  it('refreshes the max cell hints when the layout changes', () => {
    const { root, q } = setup();
    const hint = () => root.querySelector('.editor__hint')?.textContent;
    const before = hint();
    q<HTMLInputElement>('[name=orientation][value=portrait]').click();
    expect(hint()).not.toBe(before);
  });

  it('keeps the utilities stylesheet rule that makes [hidden] win over component display rules', async () => {
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('src/styles/utilities/_hidden.css', 'utf8')).toMatch(/\[hidden\]\s*\{\s*display:\s*none\s*!important/);
  });

  it('orientation change moves blocks', () => {
    const { q, last } = setup();
    const before = createDefaultDocument(2027).layout.blocks;
    q<HTMLInputElement>('[name=orientation][value=portrait]').click();
    expect(last().layout.blocks).toEqual({ ...before, position: 'bottom' });
    q<HTMLInputElement>('[name=orientation][value=landscape]').click();
    expect(last().layout.blocks).toEqual({ ...before, position: 'right' });
  });

  it('a grid change keeps a manual blocks position', () => {
    const start = createDefaultDocument(2027);
    start.layout = { ...start.layout, blocks: { ...start.layout.blocks, position: 'bottom' } }; // not the landscape default ('right')
    const { q, last } = setup(start);
    q<HTMLInputElement>('[name=grid][value=weeks]').click();
    expect(last().layout.grid).toBe('weeks');
    expect(last().layout.blocks.position).toBe('bottom');
  });

  it('emits updates that keep fields it does not own', () => {
    const { q, onChange } = setup();
    q<HTMLInputElement>('[name=orientation][value=portrait]').click();
    const [call] = onChange.mock.calls;
    if (!call) throw new Error('no update');
    const live = createDefaultDocument(2027);
    live.title = 'Changed elsewhere';
    const next = call[0](live);
    expect(next.title).toBe('Changed elsewhere');
    expect(next.poster.orientation).toBe('portrait');
  });

  it('follows a period change made outside the panel (the stage overview)', () => {
    const root = document.createElement('div');
    document.body.append(root);
    const doc = createDefaultDocument(2027);
    doc.poster = { ...doc.poster, period: { kind: 'month', index: 1 } };
    const editor = mountEditor(root, doc, vi.fn(), vi.fn());
    editor.refresh({ ...doc, poster: { ...doc.poster, period: { kind: 'month', index: 3 } } });
    expect(root.querySelector<HTMLSelectElement>('[name=period]')?.value).toBe('2');
    expect(root.querySelector<HTMLInputElement>('[name=periodKind][value=month]')?.checked).toBe(true);
  });
});
