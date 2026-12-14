import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createDefaultDocument } from '../../src/model/document';
import { fittedCell, renderPoster } from '../../src/render/poster';

const doc = createDefaultDocument(2027, new Date('2026-12-10T00:00:00Z'));
const text = (nodes: NodeListOf<Element>): (string | null)[] => [...nodes].map((n) => n.textContent);

describe('poster blocks', () => {
  it('renders the default blocks in order next to the grid', () => {
    const poster = renderPoster(doc, '2027-03-04');
    const blocks = poster.querySelector('.poster__trim > .poster__body > .poster__blocks--right');
    expect(blocks).not.toBeNull();
    expect([...poster.querySelectorAll('.block')].map((b) => b.className)).toEqual(['block block--plan', 'block block--notes', 'block block--legend']);
    expect(text(poster.querySelectorAll('.block__title'))).toEqual(['Year plan', 'Notes', 'Legend']);
    expect(poster.querySelectorAll('.block__body .block__lines')).toHaveLength(2);
  });

  it('renders no block area without items', () => {
    const empty = { ...doc, layout: { ...doc.layout, blocks: { ...doc.layout.blocks, items: [] } } };
    expect(renderPoster(empty, '2027-03-04').querySelector('.poster__blocks')).toBeNull();
  });

  it('places blocks below and shrinks the cells', () => {
    const bottom = { ...doc, layout: { ...doc.layout, blocks: { ...doc.layout.blocks, position: 'bottom' as const, size: 'l' as const } } };
    const poster = renderPoster(bottom, '2027-03-04');
    expect(poster.querySelector('.poster__blocks--bottom')).not.toBeNull();
    const none = { ...doc, layout: { ...doc.layout, blocks: { ...doc.layout.blocks, items: [] } } };
    expect(fittedCell(bottom).heightMm).toBeLessThan(fittedCell(none).heightMm);
    expect(fittedCell(doc).widthMm).toBeLessThan(fittedCell(none).widthMm);
  });
});

describe('notes and legend blocks', () => {
  const withBlocks = (d: typeof doc, over: Partial<typeof doc> = {}) => ({ ...d, ...over });
  const legend = (d: typeof doc): (string | null)[] => text(renderPoster(d, '2027-03-04').querySelectorAll('.legend__item'));
  const cat = doc.categories[0];
  if (!cat) throw new Error('no categories');
  const day = { id: 'e1', kind: 'day' as const, title: 'Dentist', categoryId: cat.id, date: '2027-03-05' };
  const range = { id: 'e2', kind: 'range' as const, title: 'Trip', categoryId: cat.id, start: '2027-07-01', end: '2027-07-10' };

  it('renders notes text over the ruled lines', () => {
    const poster = renderPoster(withBlocks(doc, { notes: 'Call Sam\nBook train' }), '2027-03-04');
    const note = poster.querySelector('.block--notes .block__body > .block__text');
    expect(note?.textContent).toBe('Call Sam\nBook train');
    expect(poster.querySelectorAll('.block--notes .block__line').length).toBeGreaterThan(0);
  });

  it('clips a 2,000-character note inside the body', () => {
    const poster = renderPoster(withBlocks(doc, { notes: 'word '.repeat(400) }), '2027-03-04');
    expect(poster.querySelector('.block--notes .block__text')?.textContent).toHaveLength(2000);
    const css = readFileSync('src/styles/components/_blocks.css', 'utf8');
    expect(css).toMatch(/\.block__body\s*\{[^}]*overflow:\s*hidden/);
    expect(css).toMatch(/\.block__text\s*\{[^}]*line-height:\s*var\(--block-pitch\)/);
  });

  it('lists used categories, then holidays, then adventures', () => {
    const adv = { ...doc.plan, adventures: { ...doc.plan.adventures, items: [{ id: 'a', title: 'Alps', start: '2027-08-01' as const }] } };
    const d = withBlocks(doc, { events: [day, range], plan: adv });
    expect(legend(d)).toEqual([cat.name, 'Public holidays', 'School holidays', 'Adventures']);
  });

  it('uses a band swatch for a category with a range and a dot otherwise', () => {
    const other = doc.categories[1];
    if (!other) throw new Error('no second category');
    const d = withBlocks(doc, { events: [range, { ...day, categoryId: other.id }] });
    const poster = renderPoster(d, '2027-03-04');
    const swatches = [...poster.querySelectorAll('.legend__swatch')].map((s) => s.className);
    expect(swatches[0]).toContain('legend__swatch--band');
    expect(swatches[1]).toContain('legend__swatch--dot');
  });

  it('omits unused categories, undated adventures and switched-off sources', () => {
    const off = { ...doc.sources, publicHolidays: false, schoolHolidays: { ...doc.sources.schoolHolidays, enabled: false } };
    const adv = { ...doc.plan, adventures: { ...doc.plan.adventures, items: [{ id: 'a', title: 'Alps' }] } };
    expect(legend(withBlocks(doc, { sources: off, plan: adv }))).toEqual([]);
    expect(legend(withBlocks(doc, { sources: off, events: [day] }))).toEqual([cat.name]);
  });

  it('shows only the title for an empty legend', () => {
    const off = { ...doc.sources, publicHolidays: false, schoolHolidays: { ...doc.sources.schoolHolidays, enabled: false } };
    const block = renderPoster(withBlocks(doc, { sources: off }), '2027-03-04').querySelector('.block--legend');
    expect(block?.querySelector('.block__body')).toBeNull();
    expect(block?.querySelector('.block__title')?.textContent).toBe('Legend');
  });
});
