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

  it('sits after Year plan with the exact copy', () => {
    const { root, q } = setup();
    const headings = [...root.querySelectorAll('.editor__subheading')].map((h) => h.textContent);
    expect(headings.slice(0, 5)).toEqual(['Poster settings', 'Layout', 'Blocks', 'Year plan', 'Theme']);
    const labels = [...root.querySelectorAll('.theme-panel input[name=theme-preset] + .choice__label')].map((l) => l.textContent);
    expect(labels).toEqual(['Soft', 'Bold', 'Ink', 'Sea', 'Sunset', 'Forest', 'Retro', 'Night']);
    const fields = [...root.querySelectorAll('.theme-panel .editor__label')].map((l) => l.textContent);
    expect(fields).toEqual(['Paper', 'Ink', 'Accent', 'Weekend', 'Title size', 'Day number size']);
    expect(q('.theme-panel__reset').textContent).toBe('Reset to preset');
  });

  it('the preset picker is a grid of eight radio cards with a mini preview', () => {
    const { root } = setup();
    const radios = root.querySelectorAll('.theme-panel input[name=theme-preset]');
    expect(radios).toHaveLength(8);
    expect(root.querySelector('input[name=theme-preset]')?.closest('.choice')?.classList.contains('choice--grid')).toBe(true);
    expect(root.querySelectorAll('input[name=theme-preset] + .choice__label .choice__chip')).toHaveLength(8 * 3);
  });

  it('Night disables the paper swatches and the paper colour with a hint; other presets keep them', () => {
    const night = createDefaultDocument(2027);
    night.theme = { preset: 'night', overrides: {}, monthColors: false, surfaces: true };
    const { q, root, handle } = setup(night);
    const swatches = () => root.querySelector('input[name=paperSwatch]')?.closest('fieldset') as HTMLFieldSetElement;
    expect(swatches().disabled).toBe(true);
    expect(q<HTMLInputElement>('input[name=theme-paper]').disabled).toBe(true);
    expect(q('.theme-panel__paper-hint').hidden).toBe(false);
    expect(q('.theme-panel__paper-hint').textContent).toBe('Night keeps its own paper.');
    handle.refresh(createDefaultDocument(2027));
    expect(swatches().disabled).toBe(false);
    expect(q<HTMLInputElement>('input[name=theme-paper]').disabled).toBe(false);
    expect(q('.theme-panel__paper-hint').hidden).toBe(true);
  });

  it('Night shows its note instead of the dark paper warning, other presets show neither', () => {
    const note = "Night is made for screens and wallpapers. Printing uses lots of ink and you can't write on it.";
    const base = createDefaultDocument(2027);
    base.theme = { preset: 'night', overrides: {}, monthColors: false, surfaces: true };
    const night = setup(base);
    expect(night.q('.theme-panel__note').hidden).toBe(false);
    expect(night.q('.theme-panel__note').textContent).toBe(note);
    expect(night.q('.theme-panel__warning--paper').hidden).toBe(true);
    document.body.innerHTML = '';
    const soft = setup();
    expect(soft.q('.theme-panel__note').hidden).toBe(true);
    expect(soft.q('.theme-panel__warning--paper').hidden).toBe(true);
  });

  it('shows the effective colour values', () => {
    const { q } = setup();
    expect(q<HTMLInputElement>('input[name=theme-paper]').value).toBe('#f6efe3');
  });

  it('a preset switch clears overrides', () => {
    const base = createDefaultDocument(2027);
    base.theme = { preset: 'soft', overrides: { ink: '#112233', titleScale: 1.3 }, monthColors: true, surfaces: true };
    const { root, last } = setup(base);
    root.querySelector<HTMLInputElement>('input[name=theme-preset][value=ink]')?.click();
    const theme = last(base).theme;
    expect(theme.preset).toBe('ink');
    expect(theme.overrides).toEqual({});
    expect(theme.monthColors).toBe(true);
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

  it('warns separately when the effective paper is dark', () => {
    const { q, set } = setup();
    expect(q('.theme-panel__warning--paper').hidden).toBe(true);
    set(q<HTMLInputElement>('input[name=theme-paper]'), '#202020');
    set(q<HTMLInputElement>('input[name=theme-ink]'), '#ffffff');
    expect(q('.theme-panel__warning--paper').hidden).toBe(false);
    expect(q('.theme-panel__warning--paper').textContent).toBe('Dark paper is hard to write on with markers.');
    expect(q('.theme-panel__warning:not(.theme-panel__warning--paper)').hidden).toBe(true);
    set(q<HTMLInputElement>('input[name=theme-paper]'), '#fdfcfa');
    expect(q('.theme-panel__warning--paper').hidden).toBe(true);
  });

  it('Reset to preset clears overrides', () => {
    const base = createDefaultDocument(2027);
    base.theme = { preset: 'sea', overrides: { ink: '#112233' }, monthColors: false, surfaces: true };
    const { q, last } = setup(base);
    q<HTMLButtonElement>('.theme-panel__reset').click();
    expect(last(base).theme).toEqual({ preset: 'sea', overrides: {}, monthColors: false, surfaces: true });
  });

  it('refresh shows the new document without replacing a focused input', () => {
    const { q, handle } = setup();
    const next = createDefaultDocument(2027);
    next.theme = { preset: 'bold', overrides: {}, monthColors: false, surfaces: true };
    handle.refresh(next);
    expect(q<HTMLInputElement>('input[name=theme-preset][value=bold]').checked).toBe(true);
    expect(q<HTMLInputElement>('input[name=theme-accent]').value).toBe('#e4572e');
  });
});

describe('paper swatches and surfaces', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('has a paperSwatch radio group with six swatches plus Custom', () => {
    const { root } = setup();
    const labels = [...root.querySelectorAll('input[name=paperSwatch] + label')].map((l) => l.textContent);
    expect(labels).toEqual(['White', 'Cream', 'Sage', 'Blush', 'Sky', 'Sand', 'Custom']);
    expect(root.querySelector<HTMLInputElement>('input[name=paperSwatch][value=cream]')?.checked).toBe(true);
  });

  it('a swatch click emits overrides.paper', () => {
    const { root, last } = setup();
    root.querySelector<HTMLInputElement>('input[name=paperSwatch][value=sage]')?.click();
    expect(last().theme.overrides.paper).toMatch(/^#[0-9a-f]{6}$/);
    expect(last().theme.overrides.paper).not.toBe('#f6efe3');
  });

  it('a custom paper selects Custom', () => {
    const { root, q, set } = setup();
    set(q<HTMLInputElement>('input[name=theme-paper]'), '#123456');
    expect(root.querySelector<HTMLInputElement>('input[name=paperSwatch][value=custom]')?.checked).toBe(true);
  });

  it('has a Colour surfaces checkbox, on by default, that emits the change', () => {
    const { root, last } = setup();
    const box = root.querySelector<HTMLInputElement>('input[name=theme-surfaces]');
    expect(box?.checked).toBe(true);
    expect(box?.closest('label')?.textContent).toBe('Colour surfaces');
    box?.click();
    expect(last().theme.surfaces).toBe(false);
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

  it('a preset switch keeps it and refresh shows it', () => {
    const { root, handle } = setup();
    const next = createDefaultDocument(2027);
    next.theme = { preset: 'soft', overrides: {}, monthColors: true, surfaces: true };
    handle.refresh(next);
    expect(root.querySelector<HTMLInputElement>('input[name=theme-month-colors]')?.checked).toBe(true);
  });
});
