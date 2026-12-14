import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mountEditor, type DocUpdate } from '../../src/editor/editor';
import { createDefaultDocument } from '../../src/model/document';

function setup() {
  document.body.innerHTML = '';
  const root = document.createElement('div');
  document.body.append(root);
  const doc = createDefaultDocument(2027);
  const onChange = vi.fn<(u: DocUpdate) => void>();
  const onPrint = vi.fn();
  const onPrintSet = vi.fn();
  mountEditor(root, doc, onChange, onPrint, onPrintSet);
  const section = root.querySelector<HTMLElement>('.export-panel');
  const last = () => onChange.mock.calls.reduce((d, [u]) => u(d), doc);
  return { root, section, last, onPrint, onPrintSet };
}

describe('Print & export section', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('follows Theme and holds the moved controls in order', () => {
    const { root, section } = setup();
    const headings = [...root.querySelectorAll('.editor__subheading')].map((h) => h.textContent);
    expect(headings.indexOf('Print & export')).toBe(headings.indexOf('Theme') + 1);
    const names = [...(section?.querySelectorAll<HTMLInputElement>('input') ?? [])].map((i) => i.name);
    const first = (n: string) => names.indexOf(n);
    expect(first('paper')).toBeGreaterThanOrEqual(0);
    expect(first('paper')).toBeLessThan(first('bleed'));
    expect(first('bleed')).toBeLessThan(first('bleedMm'));
    expect(first('bleedMm')).toBeLessThan(first('cropMarks'));
    expect(first('cropMarks')).toBeLessThan(first('split'));
    const buttons = [...(section?.querySelectorAll('button') ?? [])].map((b) => b.textContent);
    expect(buttons).toEqual(['Print poster', 'Print set (12 pages)']);
    expect(section?.textContent).toContain('Best in Chrome or Edge');
  });

  it('emits paper, bleed and crop marks', () => {
    const { section, last } = setup();
    section?.querySelector<HTMLInputElement>('[name=paper][value=A3]')?.click();
    expect(last().poster.paper).toBe('A3');
    section?.querySelector<HTMLInputElement>('[name=bleed]')?.click();
    expect(last().poster.bleed.enabled).toBe(true);
    section?.querySelector<HTMLInputElement>('[name=cropMarks]')?.click();
    expect(last().poster.cropMarks).toBe(true);
  });

  it('prints and prints a set', () => {
    const { section, onPrint, onPrintSet } = setup();
    section?.querySelectorAll('button')[0]?.click();
    expect(onPrint).toHaveBeenCalledTimes(1);
    section?.querySelector<HTMLInputElement>('[name=split][value=quarter]')?.click();
    section?.querySelectorAll('button')[1]?.click();
    expect(onPrintSet).toHaveBeenCalledWith('quarter');
  });
});
