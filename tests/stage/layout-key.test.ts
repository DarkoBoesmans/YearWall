import { describe, expect, it } from 'vitest';
import { layoutKey } from '../../src/stage/layout-key';
import { createDefaultDocument } from '../../src/model/document';

describe('layoutKey', () => {
  const doc = createDefaultDocument(2026);
  it('changes on orientation, period and grid', () => {
    expect(layoutKey({ ...doc, poster: { ...doc.poster, orientation: 'portrait' } })).not.toBe(layoutKey(doc));
    expect(layoutKey({ ...doc, poster: { ...doc.poster, period: { kind: 'half', index: 1 } as never } })).not.toBe(layoutKey(doc));
    expect(layoutKey({ ...doc, layout: { ...doc.layout, grid: 'weeks' } })).not.toBe(layoutKey(doc));
  });
  it('stays the same on a title change', () => {
    expect(layoutKey({ ...doc, title: 'Other', subtitle: 'x' })).toBe(layoutKey(doc));
  });
});
