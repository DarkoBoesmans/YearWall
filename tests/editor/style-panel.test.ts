import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mountEditor, type DocUpdate } from '../../src/editor/editor';
import { mountStylePanel, styleSwatch } from '../../src/editor/style-panel';
import { createDefaultDocument, type CalendarDocument } from '../../src/model/document';
import { STYLES } from '../../src/themes/styles';

function setup(doc: CalendarDocument = createDefaultDocument(2027)) {
  const onChange = vi.fn<(u: DocUpdate) => void>();
  const panel = mountStylePanel(doc, onChange);
  document.body.append(panel.root, panel.titleRoot);
  const last = (base: CalendarDocument = doc): CalendarDocument => onChange.mock.calls.reduce((d, [update]) => update(d), base);
  const pick = (name: string, value: string) => {
    const input = document.querySelector<HTMLInputElement>(`#choice-${name}-${value}`);
    if (!input) throw new Error(`no ${name} ${value}`);
    input.checked = true;
    input.dispatchEvent(new Event('change'));
  };
  return { panel, onChange, last, pick };
}

describe('style panel', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('has a Style section with five style cards and a Title section with Position', () => {
    const { panel } = setup();
    expect(panel.root.querySelector('.editor__subheading')?.textContent).toBe('Style');
    expect(panel.titleRoot.querySelector('.editor__subheading')?.textContent).toBe('Title');
    expect(panel.root.querySelectorAll('input[name=style]')).toHaveLength(5);
    expect(panel.root.querySelector('select')).toBeNull();
    const names = [...panel.root.querySelectorAll('input[name=style] + .choice__label')].map((l) => l.lastChild?.textContent);
    expect(names).toEqual(['Classic', 'Condensed', 'Light', 'Serif', 'Rounded']);
    expect(panel.root.querySelector<HTMLInputElement>('#choice-style-classic')?.checked).toBe(true);
    expect([...panel.titleRoot.querySelectorAll('input[name=title-align] + .choice__label')].map((l) => l.textContent)).toEqual(['Left', 'Centred']);
  });

  it('each card shows a miniature of the sheet in that style: "2027", a 3-day header and a 2 x 3 grid', () => {
    const { panel } = setup();
    const swatches = [...panel.root.querySelectorAll<HTMLElement>('input[name=style] + .choice__label .style-swatch')];
    expect(swatches).toHaveLength(5);
    for (const swatch of swatches) {
      expect(swatch.getAttribute('aria-hidden')).toBe('true');
      expect(swatch.querySelector('.style-swatch__title')?.textContent).toBe('2027');
      expect(swatch.querySelectorAll('.style-swatch__head')).toHaveLength(3);
      expect(swatch.querySelectorAll('.style-swatch__cell')).toHaveLength(6);
    }
    expect(swatches.map((s) => s.dataset['style'])).toEqual(['classic', 'condensed', 'light', 'serif', 'rounded']);
    expect(swatches.map((s) => s.dataset['head'])).toEqual(['band', 'rule', 'none', 'rule', 'none']);
    expect(swatches[1]?.style.getPropertyValue('--font-title')).toBe(STYLES.condensed.title.family);
    expect(swatches[2]?.style.getPropertyValue('--line-style')).toBe('dotted');
    expect(swatches[4]?.style.getPropertyValue('--frame-radius-base')).toBe('4mm');
  });

  it('swatches take the theme colours and follow a theme change', () => {
    const doc = createDefaultDocument(2027);
    doc.theme = { ...doc.theme, preset: 'navy' };
    const { panel } = setup(doc);
    const swatch = panel.root.querySelector<HTMLElement>('.style-swatch');
    expect(swatch?.style.getPropertyValue('--color-paper')).toBe('#1D2F4A');
    const next = { ...doc, theme: { ...doc.theme, preset: 'ochre' as const } };
    panel.refresh(next);
    expect(swatch?.style.getPropertyValue('--color-paper')).toBe('#D4A444');
    expect(styleSwatch('serif', next.theme).dataset['blockHead']).toBe('caps');
  });

  it('emits theme.title only', () => {
    const doc = createDefaultDocument(2027);
    doc.theme = { ...doc.theme, preset: 'navy', overrides: { accent: '#112233' }, monthColors: true };
    const { pick, last } = setup(doc);
    pick('style', 'rounded');
    pick('title-align', 'center');
    const next = last();
    expect(next.theme).toEqual({ ...doc.theme, title: { style: 'rounded', align: 'center' } });
    expect({ ...next, theme: doc.theme }).toEqual(doc);
    const changed = { ...doc, theme: { ...doc.theme, preset: 'wine' as const } };
    expect(last(changed).theme.preset).toBe('wine');
  });

  it('refresh shows the latest document', () => {
    const { panel } = setup();
    const next = createDefaultDocument(2027);
    next.theme = { ...next.theme, title: { style: 'serif', align: 'center' } };
    panel.refresh(next);
    expect(panel.root.querySelector<HTMLInputElement>('#choice-style-serif')?.checked).toBe(true);
    expect(panel.titleRoot.querySelector<HTMLInputElement>('#choice-title-align-center')?.checked).toBe(true);
  });

  it('sits first in the Style tab, then the theme, then the title position', () => {
    const root = document.createElement('div');
    document.body.append(root);
    mountEditor(root, createDefaultDocument(2027), vi.fn(), vi.fn());
    const headings = [...root.querySelectorAll('#tabpanel-style .editor__subheading')].map((h) => h.textContent);
    expect(headings).toEqual(['Style', 'Theme', 'Title']);
  });
});
