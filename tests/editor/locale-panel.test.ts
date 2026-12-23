import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mountEditor, type DocUpdate } from '../../src/editor/editor';
import { createDefaultDocument, type CalendarDocument } from '../../src/model/document';

function setup(doc: CalendarDocument = createDefaultDocument(2027)) {
  const root = document.createElement('div');
  document.body.append(root);
  const onChange = vi.fn<(u: DocUpdate) => void>();
  const handle = mountEditor(root, doc, onChange, vi.fn());
  const last = (): CalendarDocument => onChange.mock.calls.reduce((d, [update]) => update(d), doc);
  const radio = (name: string, value: string) => root.querySelector<HTMLInputElement>(`#choice-${name}-${value}`) as HTMLInputElement;
  return { root, last, radio, handle, onChange };
}

describe('locale panel', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('sits in the Poster tab with three radio groups and the hint, no select', () => {
    const { root } = setup();
    const panel = root.querySelector('.locale-panel') as HTMLElement;
    expect(panel.querySelector('.editor__subheading')?.textContent).toBe('Language');
    expect([...panel.querySelectorAll('legend')].map((l) => l.textContent)).toEqual(['Poster language', 'Day names', 'Month names']);
    const values = (n: string) => [...panel.querySelectorAll<HTMLInputElement>(`input[type=radio][name=${n}]`)].map((r) => r.value);
    expect(values('lang')).toEqual(['en', 'nl', 'fr', 'de']);
    expect(values('weekdays')).toEqual(['short', 'long']);
    expect(values('months')).toEqual(['short', 'long']);
    expect([...panel.querySelectorAll('label')].map((l) => l.textContent).slice(0, 4)).toEqual(['English', 'Nederlands', 'Français', 'Deutsch']);
    expect(panel.textContent).toContain('Long names show where they fit.');
    // The hint describes both name groups.
    const [, days, months] = [...panel.querySelectorAll('fieldset')];
    const hintId = days?.getAttribute('aria-describedby');
    expect(hintId).toBeTruthy();
    expect(months?.getAttribute('aria-describedby')).toBe(hintId);
    expect(panel.querySelector(`#${hintId}`)?.textContent).toBe('Long names show where they fit.');
    expect(panel.querySelector('select')).toBeNull();
  });

  it('emits only the locale, one field at a time', () => {
    const { radio, last } = setup();
    radio('lang', 'nl').click();
    radio('weekdays', 'long').click();
    radio('months', 'long').click();
    const doc = last();
    expect(doc.locale).toEqual({ lang: 'nl', weekdays: 'long', months: 'long' });
    expect(doc.title).toBe('2027');
  });

  it('follows a refreshed document', () => {
    const { radio, handle } = setup();
    const next = createDefaultDocument(2027);
    next.locale = { lang: 'de', weekdays: 'long', months: 'short' };
    handle.refresh(next);
    expect(radio('lang', 'de').checked).toBe(true);
    expect(radio('weekdays', 'long').checked).toBe(true);
    expect(radio('months', 'short').checked).toBe(true);
  });
});
