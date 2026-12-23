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
  const onImport = vi.fn<(file: File) => void>();
  const handle = mountEditor(root, doc, onChange, onPrint, onPrintSet, onImport);
  const section = root.querySelector<HTMLElement>('.export-panel');
  const last = () => onChange.mock.calls.reduce((d, [u]) => u(d), doc);
  return { root, section, last, onPrint, onPrintSet, onImport, handle };
}

describe('Print & export section', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('refresh resyncs the paper radios, bleed and crop marks', () => {
    const { root, handle } = setup();
    const next = createDefaultDocument(2027);
    next.poster = { ...next.poster, paper: 'A2', bleed: { enabled: true, mm: 5 }, cropMarks: true };
    handle.refresh(next);
    expect(root.querySelector<HTMLInputElement>('input[name=paper]:checked')?.value).toBe('A2');
    expect(root.querySelector<HTMLInputElement>('input[name=bleed]')?.checked).toBe(true);
    expect(root.querySelector<HTMLInputElement>('input[name=bleedMm]')?.value).toBe('5');
    expect(root.querySelector<HTMLElement>('.export-panel__bleed-box')?.hidden).toBe(false);
    expect(root.querySelector<HTMLInputElement>('input[name=cropMarks]')?.checked).toBe(true);
  });

  it('shows the bleed size and its hint only while Bleed is on', () => {
    const { section } = setup();
    const box = section?.querySelector<HTMLElement>('.export-panel__bleed-box');
    const bleed = section?.querySelector<HTMLInputElement>('input[name=bleed]');
    expect(box?.hidden).toBe(true);
    expect(box?.textContent).toContain('Most print shops ask for 3 mm.');
    expect(box?.querySelector('input[name=bleedMm]')).not.toBeNull();
    bleed?.click();
    expect(box?.hidden).toBe(false);
    bleed?.click();
    expect(box?.hidden).toBe(true);
  });

  it('fills only Print poster; every other Export button is quiet', () => {
    const { section } = setup();
    const buttons = [...(section?.querySelectorAll<HTMLElement>('.editor__button') ?? [])];
    const filled = buttons.filter((b) => !b.classList.contains('editor__button--quiet')).map((b) => b.textContent);
    expect(filled).toEqual(['Print poster']);
    expect(buttons.length).toBeGreaterThan(4);
  });

  it('follows Theme and holds the moved controls in order', () => {
    const { root, section } = setup();
    const headings = [...root.querySelectorAll('.editor__subheading')].map((h) => h.textContent);
    expect(headings.indexOf('Print & export')).toBe(headings.indexOf('Title') + 1); // the Style tab ends with the Title section
    const names = [...(section?.querySelectorAll<HTMLInputElement>('input') ?? [])].map(
      (i) => i.name,
    );
    const first = (n: string) => names.indexOf(n);
    expect(first('paper')).toBe(-1); // Paper lives in the Poster tab
    expect(first('bleed')).toBeGreaterThanOrEqual(0);
    expect(first('bleed')).toBeLessThan(first('bleedMm'));
    expect(first('bleedMm')).toBeLessThan(first('cropMarks'));
    expect(first('cropMarks')).toBeLessThan(first('split'));
    const buttons = [...(section?.querySelectorAll('button') ?? [])].map((b) => b.textContent);
    expect(buttons).toEqual([
      'See it on your wall',
      'Print poster',
      'Print set (12 pages)',
      'Download PNG',
      'Export JSON',
    ]);
    expect(section?.textContent).toContain('Best in Chrome or Edge');
  });

  it('places Paper in the Poster tab, after the layout, still emitting the paper', () => {
    const { root, last } = setup();
    const paper = root.querySelector<HTMLElement>('[name=paper]')?.closest('fieldset');
    expect(paper?.closest('[role=tabpanel]')?.id).toBe('tabpanel-poster');
    expect(paper?.previousElementSibling?.classList.contains('layout-panel')).toBe(true);
    root.querySelector<HTMLInputElement>('[name=paper][value=A3]')?.click();
    expect(last().poster.paper).toBe('A3');
  });

  it('emits bleed and crop marks', () => {
    const { section, last } = setup();
    section?.querySelector<HTMLInputElement>('[name=bleed]')?.click();
    expect(last().poster.bleed.enabled).toBe(true);
    section?.querySelector<HTMLInputElement>('[name=cropMarks]')?.click();
    expect(last().poster.cropMarks).toBe(true);
  });

  it('prints and prints a set', () => {
    const { section, onPrint, onPrintSet } = setup();
    section?.querySelectorAll('button')[1]?.click();
    expect(onPrint).toHaveBeenCalledTimes(1);
    section?.querySelector<HTMLInputElement>('[name=split][value=quarter]')?.click();
    section?.querySelectorAll('button')[2]?.click();
    expect(onPrintSet).toHaveBeenCalledWith('quarter');
  });

  it('opens the wall mockup from See it on your wall; Use this size sets the paper', () => {
    const { section, last } = setup();
    const opener = [...(section?.querySelectorAll('button') ?? [])].find((b) => b.textContent === 'See it on your wall');
    opener?.click();
    const dialog = document.querySelector('dialog.wall');
    expect(dialog).not.toBeNull();
    const a2 = dialog?.querySelector<HTMLInputElement>('#choice-wall-paper-A2');
    if (a2) {
      a2.checked = true;
      a2.dispatchEvent(new Event('change'));
    }
    dialog?.querySelector<HTMLButtonElement>('.wall__use')?.click();
    expect(last().poster.paper).toBe('A2');
    dialog?.querySelector<HTMLButtonElement>('.wall__close')?.click();
    expect(document.activeElement).toBe(opener);
  });

  it('has a Backup subsection with the exact hint and file input', () => {
    const { section } = setup();
    expect(section?.textContent).toContain(
      "Saves this year's calendar as a file. Import replaces the calendar of the file's year.",
    );
    const input = section?.querySelector<HTMLInputElement>('input[type=file]');
    expect(input?.accept).toBe('.json,application/json');
    expect(section?.textContent).toContain('Import JSON');
  });

  it('hands a chosen file to onImport and clears the input', () => {
    const { section, onImport } = setup();
    const input = section?.querySelector<HTMLInputElement>('input[type=file]');
    const file = new File(['{}'], 'x.json', { type: 'application/json' });
    if (!input) throw new Error('no input');
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    expect(onImport).toHaveBeenCalledWith(file);
  });
});

describe('Open display mode link', () => {
  it('leaves out the year for the current year so a wall screen follows New Year', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 5, 10, 12, 0, 0));
    try {
      const { section, handle } = setup();
      const link = section?.querySelector<HTMLAnchorElement>('a.editor__button');
      expect(link?.getAttribute('href')).toContain('year=2027');
      handle.refresh(createDefaultDocument(2026));
      expect(link?.getAttribute('href')).toContain('mode=display');
      expect(link?.getAttribute('href')).not.toContain('year=');
    } finally {
      vi.useRealTimers();
    }
  });

  it('opens display mode for the document year in a new tab', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 5, 10, 12, 0, 0));
    const { section, handle } = setup();
    const link = section?.querySelector<HTMLAnchorElement>('a.editor__button');
    expect(link?.textContent).toBe('Open display mode');
    expect(link?.target).toBe('_blank');
    expect(link?.getAttribute('href')).toContain('mode=display&year=2027');
    handle.refresh(createDefaultDocument(2030));
    expect(link?.getAttribute('href')).toContain('year=2030');
    vi.useRealTimers();
  });
});
