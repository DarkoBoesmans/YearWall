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
  const pick = (el: HTMLSelectElement, value: string) => {
    el.value = value;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const last = (): CalendarDocument => {
    if (onChange.mock.calls.length === 0) throw new Error('no change');
    return onChange.mock.calls.reduce((d, [update]) => update(d), doc);
  };
  return { root, q, pick, last, onChange };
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
    expect(texts(q('[name=periodKind]'))).toEqual(['Year', 'Half year', 'Third of a year', 'Quarter', 'Month']);
    const radios = (name: string) =>
      [...root.querySelectorAll<HTMLInputElement>(`input[type=radio][name=${name}]`)].map((r) => r.value);
    expect(radios('paper')).toEqual(['A4', 'A3', 'A2', 'A1']);
    expect(radios('orientation')).toEqual(['landscape', 'portrait']);
    expect(radios('grid')).toEqual(['months', 'weeks']);
    expect(root.textContent).toContain('Bleed for a print shop');
    expect(root.textContent).toContain('Most print shops ask for 3 mm.');
    expect(root.textContent).toContain('Crop marks');
  });

  it('hides Which for Year and lists Q1-Q4 for Quarter', () => {
    const { q, pick, last } = setup();
    expect(q('[name=period]').closest('label')?.hidden).toBe(true);
    pick(q('[name=periodKind]'), 'quarter');
    expect(q('[name=period]').closest('label')?.hidden).toBe(false);
    expect(texts(q('[name=period]'))).toEqual([
      'Q1 (Jan – Mar)', 'Q2 (Apr – Jun)', 'Q3 (Jul – Sep)', 'Q4 (Oct – Dec)',
    ]);
    expect(last().poster.period).toEqual({ kind: 'quarter', index: 1 });
    pick(q('[name=period]'), '2');
    expect(last().poster.period).toEqual({ kind: 'quarter', index: 3 });
  });

  it('hides Grid and shows the note for Month', () => {
    const { q, pick, last } = setup();
    expect(q('[name=grid]').closest('fieldset')?.hidden).toBe(false);
    pick(q('[name=periodKind]'), 'month');
    expect(q('[name=grid]').closest('fieldset')?.hidden).toBe(true);
    expect(q('.layout-panel .editor__note:not([hidden])')?.textContent).toBe('Month posters use weeks.');
    expect(last().poster.period).toEqual({ kind: 'month', index: 1 });
  });

  it('emits paper, grid, bleed and crop marks changes', () => {
    const { q, last } = setup();
    q<HTMLInputElement>('[name=paper][value=A3]').click();
    expect(last().poster.paper).toBe('A3');
    q<HTMLInputElement>('[name=grid][value=weeks]').click();
    expect(last().layout.grid).toBe('weeks');
    expect(q<HTMLInputElement>('[name=bleedMm]').disabled).toBe(true);
    q<HTMLInputElement>('[name=bleed]').click();
    expect(q<HTMLInputElement>('[name=bleedMm]').disabled).toBe(false);
    expect(last().poster.bleed.enabled).toBe(true);
    const mm = q<HTMLInputElement>('[name=bleedMm]');
    mm.value = '5';
    mm.dispatchEvent(new Event('input', { bubbles: true }));
    expect(last().poster.bleed.mm).toBe(5);
    q<HTMLInputElement>('[name=cropMarks]').click();
    expect(last().poster.cropMarks).toBe(true);
  });

  it('clamps a bleed outside 0-10 mm on change and shows the clamped value', () => {
    const { q, last } = setup();
    q<HTMLInputElement>('[name=bleed]').click();
    const mm = q<HTMLInputElement>('[name=bleedMm]');
    for (const [typed, clamped] of [['25', 10], ['-3', 0]] as const) {
      mm.value = typed;
      mm.dispatchEvent(new Event('change', { bubbles: true }));
      expect(mm.value).toBe(String(clamped));
      expect(last().poster.bleed.mm).toBe(clamped);
    }
  });

  it('keeps title and subtitle typed earlier when the layout changes', () => {
    const { q, last } = setup();
    const title = q<HTMLInputElement>('[name=title]');
    title.value = 'Kept';
    title.dispatchEvent(new Event('input', { bubbles: true }));
    q<HTMLInputElement>('[name=paper][value=A3]').click();
    expect(last().title).toBe('Kept');
    expect(last().poster.paper).toBe('A3');
  });

  it('refreshes the max cell hints when the layout changes', () => {
    const { root, q } = setup();
    const hint = () => root.querySelector('.editor__hint')?.textContent;
    const before = hint();
    q<HTMLInputElement>('[name=paper][value=A4]').click();
    expect(hint()).not.toBe(before);
  });

  it('keeps the utilities stylesheet rule that makes [hidden] win over component display rules', async () => {
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('src/styles/utilities/_hidden.css', 'utf8')).toMatch(/\[hidden\]\s*\{\s*display:\s*none\s*!important/);
  });

  it('emits updates that keep fields it does not own', () => {
    const { q, onChange } = setup();
    q<HTMLInputElement>('[name=paper][value=A3]').click();
    const [call] = onChange.mock.calls;
    if (!call) throw new Error('no update');
    const live = createDefaultDocument(2027);
    live.title = 'Changed elsewhere';
    const next = call[0](live);
    expect(next.title).toBe('Changed elsewhere');
    expect(next.poster.paper).toBe('A3');
  });
});

describe('layout panel print set', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('offers a split choice and a button whose label follows it', () => {
    const root = document.createElement('div');
    document.body.append(root);
    const onPrintSet = vi.fn();
    mountEditor(root, createDefaultDocument(2027), vi.fn(), vi.fn(), onPrintSet);
    const button = root.querySelector<HTMLButtonElement>('.layout-panel__print-set button');
    expect(button?.textContent).toBe('Print set (12 pages)');
    const labels = [...root.querySelectorAll('.layout-panel__print-set .choice__option')].map((n) => n.textContent?.trim());
    expect(labels).toEqual(['Months', 'Quarters', 'Thirds', 'Halves']);
    const quarters = root.querySelector<HTMLInputElement>('[name=split][value=quarter]');
    quarters?.click();
    expect(button?.textContent).toBe('Print set (4 pages)');
    button?.click();
    expect(onPrintSet).toHaveBeenCalledWith('quarter');
  });
});
