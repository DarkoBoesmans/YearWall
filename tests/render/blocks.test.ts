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
    expect(poster.querySelectorAll('.block__body .block__lines')).toHaveLength(3);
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
