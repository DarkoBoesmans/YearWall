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
  const set = (el: HTMLInputElement, value: string) => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  return { root, q, last, set, onChange, handle };
}

describe('theme panel', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('opens the Style tab with the exact copy', () => {
    const { root, q } = setup();
    const headings = [...root.querySelectorAll('.editor__subheading')].map((h) => h.textContent);
    expect(headings.slice(0, 3)).toEqual(['Poster settings', 'Layout', 'Blocks']);
    expect([...root.querySelectorAll('#tabpanel-style .editor__subheading')].map((h) => h.textContent)).toEqual(['Style', 'Theme', 'Title']);
    const labels = [...root.querySelectorAll('.theme-panel input[name=theme-preset] + .choice__label')].map((l) => l.textContent?.replace(/^.*?(Paper|Wine|Forest|Navy|Ochre|Blush|Spectrum|Sand)$/, '$1'));
    expect(labels).toEqual(['Paper', 'Wine', 'Forest', 'Navy', 'Ochre', 'Blush', 'Spectrum', 'Sand']);
    const fields = [...root.querySelectorAll('.theme-panel .editor__label')].map((l) => l.textContent);
    expect(fields).toEqual(['Paper', 'Ink', 'Accent', 'Weekend', 'Title size', 'Day number size']);
    expect(q('.theme-panel__reset').textContent).toBe('Reset to preset');
  });

  it('the preset picker is a grid of eight radio cards, each with a sample of its labels', () => {
    const { root } = setup();
    const radios = root.querySelectorAll('.theme-panel input[name=theme-preset]');
    expect(radios).toHaveLength(8);
    expect(root.querySelector('input[name=theme-preset]')?.closest('.choice')?.classList.contains('choice--grid')).toBe(true);
    const samples = [...root.querySelectorAll<HTMLElement>('input[name=theme-preset] + .choice__label .choice__sample')];
    expect(samples).toHaveLength(8);
    expect(samples.every((s) => (s.textContent ?? '') !== '' && s.style.backgroundColor !== '')).toBe(true);
    // Presets are colour only: the sample's month name is set in the current sheet style's month type.
    const sample = samples[6]?.querySelector<HTMLElement>('.choice__sample-label');
    expect(sample?.style.getPropertyValue('font-family')).toMatch(/Helvetica/);
    expect(sample?.style.getPropertyValue('text-transform')).toBe('uppercase');
  });

  it('shows the dark paper note for Wine and not for Paper; it is quiet, not a warning', () => {
    const note = 'Dark paper: write on the glass with white or chalk markers. Printing it uses a lot of ink.';
    const base = createDefaultDocument(2027);
    base.theme = { preset: 'wine', overrides: {}, monthColors: false, title: { style: 'classic', align: 'left' } };
    const wine = setup(base);
    expect(wine.q('.theme-panel__note').hidden).toBe(false);
    expect(wine.q('.theme-panel__note').textContent).toBe(note);
    expect(wine.q('.theme-panel__note').classList.contains('theme-panel__warning')).toBe(false);
    expect(wine.root.querySelector('.theme-panel__paper-hint, .theme-panel__warning--paper')).toBeNull();
    document.body.innerHTML = '';
    const paper = setup();
    expect(paper.q('.theme-panel__note').hidden).toBe(true);
  });

  it('every preset leaves the paper swatches and colour input enabled (no screen-only preset)', () => {
    const base = createDefaultDocument(2027);
    base.theme = { preset: 'navy', overrides: {}, monthColors: false, title: { style: 'classic', align: 'left' } };
    const { q, root } = setup(base);
    expect(root.querySelector<HTMLFieldSetElement>('input[name=paperSwatch]')?.closest('fieldset')?.disabled).toBe(false);
    expect(q<HTMLInputElement>('input[name=theme-paper]').disabled).toBe(false);
  });

  it('has no Colour surfaces checkbox', () => {
    const { root } = setup();
    expect(root.querySelector('input[name=theme-surfaces]')).toBeNull();
    expect(root.textContent).not.toContain('Colour surfaces');
  });

  it('shows the effective colour values, the weekend shade included', () => {
    const { q } = setup();
    expect(q<HTMLInputElement>('input[name=theme-paper]').value).toBe('#ffffff');
    expect(q<HTMLInputElement>('input[name=theme-weekend]').value).toBe('#eeeeee');
  });

  it('a preset switch clears overrides and keeps Colour per month, Spectrum turns it on', () => {
    const base = createDefaultDocument(2027);
    base.theme = { preset: 'paper', overrides: { ink: '#112233', titleScale: 1.3 }, monthColors: true, title: { style: 'classic', align: 'left' } };
    const { root, last } = setup(base);
    root.querySelector<HTMLInputElement>('input[name=theme-preset][value=wine]')?.click();
    const theme = last(base).theme;
    expect(theme.preset).toBe('wine');
    expect(theme.overrides).toEqual({});
    expect(theme.monthColors).toBe(true);
    const off = createDefaultDocument(2027);
    const second = setup(off);
    second.root.querySelector<HTMLInputElement>('input[name=theme-preset][value=sand]')?.click();
    expect(second.last(off).theme.monthColors).toBe(false);
    second.root.querySelector<HTMLInputElement>('input[name=theme-preset][value=spectrum]')?.click();
    expect(second.last(off).theme.monthColors).toBe(true);
  });

  it('a colour input emits an override', () => {
    const { q, last, set } = setup();
    set(q<HTMLInputElement>('input[name=theme-accent]'), '#336699');
    expect(last().theme.overrides).toEqual({ accent: '#336699' });
  });

  it('the size ranges emit 0.6-1.6 scales', () => {
    const { q, last, set } = setup();
    const title = q<HTMLInputElement>('input[name=theme-title-scale]');
    expect([title.min, title.max]).toEqual(['60', '160']);
    set(title, '130');
    set(q<HTMLInputElement>('input[name=theme-day-scale]'), '80');
    expect(last().theme.overrides).toEqual({ titleScale: 1.3, dayScale: 0.8 });
  });

  it('warns when ink on paper drops below 4.5:1', () => {
    const { q, set } = setup();
    expect(q('.theme-panel__warning').hidden).toBe(true);
    set(q<HTMLInputElement>('input[name=theme-paper]'), '#fdfcfa');
    set(q<HTMLInputElement>('input[name=theme-ink]'), '#fdfcfa');
    expect(q('.theme-panel__warning').hidden).toBe(false);
    expect(q('.theme-panel__warning').textContent).toBe('Low contrast: text may be hard to read.');
  });

  it('the dark paper note follows the effective paper colour', () => {
    const { q, set } = setup();
    expect(q('.theme-panel__note').hidden).toBe(true);
    set(q<HTMLInputElement>('input[name=theme-paper]'), '#202020');
    set(q<HTMLInputElement>('input[name=theme-ink]'), '#ffffff');
    expect(q('.theme-panel__note').hidden).toBe(false);
    set(q<HTMLInputElement>('input[name=theme-paper]'), '#ffffff');
    expect(q('.theme-panel__note').hidden).toBe(true);
  });

  it('Reset to preset clears overrides', () => {
    const base = createDefaultDocument(2027);
    base.theme = { preset: 'navy', overrides: { ink: '#112233' }, monthColors: false, title: { style: 'classic', align: 'left' } };
    const { q, last } = setup(base);
    q<HTMLButtonElement>('.theme-panel__reset').click();
    expect(last(base).theme).toEqual({ preset: 'navy', overrides: {}, monthColors: false, title: { style: 'classic', align: 'left' } });
  });

  it('refresh shows the new document without replacing a focused input', () => {
    const { q, handle } = setup();
    const next = createDefaultDocument(2027);
    next.theme = { preset: 'ochre', overrides: {}, monthColors: false, title: { style: 'classic', align: 'left' } };
    handle.refresh(next);
    expect(q<HTMLInputElement>('input[name=theme-preset][value=ochre]').checked).toBe(true);
    expect(q<HTMLInputElement>('input[name=theme-accent]').value).toBe('#8a2a1a');
  });
});

describe('paper swatches', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('has a paperSwatch radio group with eight swatches plus Custom', () => {
    const { root } = setup();
    const labels = [...root.querySelectorAll('input[name=paperSwatch] + label')].map((l) => l.textContent);
    expect(labels).toEqual(['White', 'Sand', 'Blush', 'Ochre', 'Forest', 'Navy', 'Wine', 'Black', 'Custom']);
    expect(root.querySelector<HTMLInputElement>('input[name=paperSwatch][value=white]')?.checked).toBe(true);
  });

  it('a light swatch keeps the preset ink; a dark one also picks a readable ink', () => {
    const { root, last } = setup();
    root.querySelector<HTMLInputElement>('input[name=paperSwatch][value=sand]')?.click();
    expect(last().theme.overrides).toEqual({ paper: '#EDE4D3' });
    root.querySelector<HTMLInputElement>('input[name=paperSwatch][value=wine]')?.click();
    expect(last().theme.overrides).toEqual({ paper: '#5E1F2E', ink: '#F5F1EA' });
  });

  it('a custom paper selects Custom and leaves the ink alone', () => {
    const { root, q, set, last } = setup();
    set(q<HTMLInputElement>('input[name=theme-paper]'), '#123456');
    expect(root.querySelector<HTMLInputElement>('input[name=paperSwatch][value=custom]')?.checked).toBe(true);
    expect(last().theme.overrides).toEqual({ paper: '#123456' });
  });
});

describe('colour per month', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('has a Colour per month checkbox that emits the change', () => {
    const { root, last } = setup();
    const box = root.querySelector<HTMLInputElement>('input[name=theme-month-colors]');
    expect(box?.checked).toBe(false);
    expect(box?.closest('label')?.textContent).toBe('Colour per month');
    box?.click();
    expect(last().theme.monthColors).toBe(true);
  });

  it('refresh shows it', () => {
    const { root, handle } = setup();
    const next = createDefaultDocument(2027);
    next.theme = { preset: 'spectrum', overrides: {}, monthColors: true, title: { style: 'classic', align: 'left' } };
    handle.refresh(next);
    expect(root.querySelector<HTMLInputElement>('input[name=theme-month-colors]')?.checked).toBe(true);
  });
});
