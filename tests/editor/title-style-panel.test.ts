import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mountEditor, type DocUpdate } from '../../src/editor/editor';
import { mountTitleStylePanel } from '../../src/editor/title-style-panel';
import { createDefaultDocument, type CalendarDocument } from '../../src/model/document';
import { TITLE_STYLES } from '../../src/themes/title-styles';

function setup(doc: CalendarDocument = createDefaultDocument(2027)) {
  const onChange = vi.fn<(u: DocUpdate) => void>();
  const panel = mountTitleStylePanel(doc, onChange);
  document.body.append(panel.root);
  const last = (base: CalendarDocument = doc): CalendarDocument => onChange.mock.calls.reduce((d, [update]) => update(d), base);
  const pick = (name: string, value: string) => {
    const input = panel.root.querySelector<HTMLInputElement>(`#choice-${name}-${value}`);
    if (!input) throw new Error(`no ${name} ${value}`);
    input.checked = true;
    input.dispatchEvent(new Event('change'));
  };
  return { panel, onChange, last, pick };
}

describe('title style panel', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('has a Title heading, a Position choice and a Style choice of five', () => {
    const { panel } = setup();
    expect(panel.root.querySelector('.editor__subheading')?.textContent).toBe('Title');
    const legends = [...panel.root.querySelectorAll('.choice__legend')].map((l) => l.textContent);
    expect(legends).toEqual(['Position', 'Style']);
    const positions = [...panel.root.querySelectorAll('input[name=title-align] + .choice__label')].map((l) => l.textContent);
    expect(positions).toEqual(['Left', 'Centred']);
    expect(panel.root.querySelectorAll('input[name=title-style]')).toHaveLength(5);
    expect(panel.root.querySelector<HTMLInputElement>('#choice-title-style-classic')?.checked).toBe(true);
    expect(panel.root.querySelector<HTMLInputElement>('#choice-title-align-left')?.checked).toBe(true);
  });

  it('labels each style with "2027" set in its own font', () => {
    const { panel } = setup();
    const previews = [...panel.root.querySelectorAll<HTMLElement>('input[name=title-style] + .choice__label .choice__preview')];
    expect(previews.map((p) => p.textContent)).toEqual(['2027', '2027', '2027', '2027', '2027']);
    expect(previews[1]?.style.getPropertyValue('font-family')).toContain('Oswald');
    expect(previews[2]?.style.getPropertyValue('font-weight')).toBe('200');
    expect(previews[3]?.style.getPropertyValue('font-family')).toContain('Fraunces');
    expect(previews[4]?.style.getPropertyValue('font-family')).toContain('Fredoka');
    const names = [...panel.root.querySelectorAll('input[name=title-style] + .choice__label')].map((l) => l.textContent?.replace('2027', ''));
    expect(names).toEqual(['Classic', 'Condensed', 'Thin', 'Serif', 'Chunky']);
  });

  it('emits theme.title only', () => {
    const doc = createDefaultDocument(2027);
    doc.theme = { ...doc.theme, preset: 'navy', overrides: { accent: '#112233' }, monthColors: true };
    const { pick, last } = setup(doc);
    pick('title-style', 'rounded');
    pick('title-align', 'center');
    const next = last();
    expect(next.theme).toEqual({ ...doc.theme, title: { style: 'rounded', align: 'center' } });
    expect({ ...next, theme: doc.theme }).toEqual(doc);
    // Updates apply to the latest document, not a stale copy.
    const changed = { ...doc, theme: { ...doc.theme, preset: 'wine' as const } };
    expect(last(changed).theme.preset).toBe('wine');
  });

  it('refresh shows the latest document', () => {
    const { panel } = setup();
    const next = createDefaultDocument(2027);
    next.theme = { ...next.theme, title: { style: 'serif', align: 'center' } };
    panel.refresh(next);
    expect(panel.root.querySelector<HTMLInputElement>('#choice-title-style-serif')?.checked).toBe(true);
    expect(panel.root.querySelector<HTMLInputElement>('#choice-title-align-center')?.checked).toBe(true);
  });

  it('sits in the Style tab after the theme section', () => {
    const root = document.createElement('div');
    document.body.append(root);
    mountEditor(root, createDefaultDocument(2027), vi.fn(), vi.fn());
    const headings = [...root.querySelectorAll('#tabpanel-style .editor__subheading')].map((h) => h.textContent);
    expect(headings.slice(0, 2)).toEqual(['Theme', 'Title']);
    expect(TITLE_STYLES.classic.label).toBe('Classic');
  });
});
