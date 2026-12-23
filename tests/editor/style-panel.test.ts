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

  it('has a Style section with six style cards and a Title section with Position', () => {
    const { panel } = setup();
    expect(panel.root.querySelector('.editor__subheading')?.textContent).toBe('Style');
    expect(panel.titleRoot.querySelector('.editor__subheading')?.textContent).toBe('Title');
    expect(panel.root.querySelectorAll('input[name=style]')).toHaveLength(6);
    expect(panel.root.querySelector('select')).toBeNull();
    const names = [...panel.root.querySelectorAll('input[name=style] + .choice__label')].map((l) => l.lastChild?.textContent);
    expect(names).toEqual(['Swiss', 'Brutal', 'Tiles', 'Editorial', 'Graph', 'Pop']);
    expect(panel.root.querySelector<HTMLInputElement>('#choice-style-swiss')?.checked).toBe(true);
    expect([...panel.titleRoot.querySelectorAll('input[name=title-align] + .choice__label')].map((l) => l.textContent)).toEqual(['Left', 'Centred']);
  });

  it('each card shows a miniature of the sheet in that style: "2027", a 3-day header, a 2 x 3 grid and its holiday mark', () => {
    const { panel } = setup();
    const swatches = [...panel.root.querySelectorAll<HTMLElement>('input[name=style] + .choice__label .style-swatch')];
    expect(swatches).toHaveLength(6);
    for (const swatch of swatches) {
      expect(swatch.getAttribute('aria-hidden')).toBe('true');
      expect(swatch.querySelector('.style-swatch__title')?.textContent).toBe('2027');
      expect(swatch.querySelectorAll('.style-swatch__head')).toHaveLength(3);
      expect(swatch.querySelectorAll('.style-swatch__cell')).toHaveLength(6);
      expect(swatch.querySelectorAll('.style-swatch__cell--holiday')).toHaveLength(1);
    }
    expect(swatches.map((s) => s.dataset['style'])).toEqual(['swiss', 'brutal', 'tiles', 'editorial', 'graph', 'pop']);
    expect(swatches.map((s) => s.dataset['head'])).toEqual(['accent', 'invert', 'none', 'rule', 'none', 'none']);
    expect(swatches[5]?.style.getPropertyValue('--font-title')).toBe(STYLES.pop.title.family);
    expect(swatches[3]?.style.getPropertyValue('--title-style')).toBe('italic');
    expect(swatches[1]?.style.getPropertyValue('--frame-base')).toBe('2.4mm');
  });

  it('swatches take the theme colours and follow a theme change', () => {
    const doc = createDefaultDocument(2027);
    doc.theme = { ...doc.theme, preset: 'navy' };
    const { panel } = setup(doc);
    const swatch = panel.root.querySelector<HTMLElement>('.style-swatch');
    expect(swatch?.style.getPropertyValue('--color-paper')).toBe('#1D2F4A');
    expect(swatch?.style.getPropertyValue('--color-accent')).toBe('#C8553D');
    expect(swatch?.style.getPropertyValue('--month-1')).not.toBe('');
    const next = { ...doc, theme: { ...doc.theme, preset: 'ochre' as const } };
    panel.refresh(next);
    expect(swatch?.style.getPropertyValue('--color-paper')).toBe('#D4A444');
    expect(styleSwatch('editorial', next.theme).dataset['blockHead']).toBe('caps');
  });

  it('emits theme.title only', () => {
    const doc = createDefaultDocument(2027);
    doc.theme = { ...doc.theme, preset: 'navy', overrides: { accent: '#112233' }, monthColors: true };
    const { pick, last } = setup(doc);
    pick('style', 'tiles');
    pick('title-align', 'center');
    const next = last();
    expect(next.theme).toEqual({ ...doc.theme, title: { style: 'tiles', align: 'center' } });
    expect({ ...next, theme: doc.theme }).toEqual(doc);
    const changed = { ...doc, theme: { ...doc.theme, preset: 'wine' as const } };
    expect(last(changed).theme.preset).toBe('wine');
  });

  it('refresh shows the latest document', () => {
    const { panel } = setup();
    const next = createDefaultDocument(2027);
    next.theme = { ...next.theme, title: { style: 'editorial', align: 'center' } };
    panel.refresh(next);
    expect(panel.root.querySelector<HTMLInputElement>('#choice-style-editorial')?.checked).toBe(true);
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
