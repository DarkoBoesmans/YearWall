import { describe, expect, it } from 'vitest';
import {
  DOCUMENT_VERSION,
  createDefaultDocument,
  parseDocument,
  touch,
} from '../../src/model/document';

const NOW = new Date('2026-12-10T10:00:00.000Z');

describe('createDefaultDocument', () => {
  it('uses the default values', () => {
    expect(createDefaultDocument(2027, NOW)).toEqual({
      version: DOCUMENT_VERSION,
      year: 2027,
      title: '2027',
      subtitle: 'Make it a big one.',
      poster: { paper: 'A1', orientation: 'landscape', marginMm: 15 },
      layout: { cell: {}, gutterMm: 0 },
      theme: { preset: 'soft' },
      updatedAt: '2026-12-10T10:00:00.000Z',
    });
  });
});

describe('parseDocument', () => {
  it('round-trips a default document', () => {
    const doc = createDefaultDocument(2027, NOW);
    const result = parseDocument(doc);
    expect(result).toEqual({ ok: true, doc });
    if (result.ok) expect(result.doc).not.toBe(doc);
  });

  it('fills defaults for missing fields', () => {
    const result = parseDocument({ year: 2027 });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.doc.title).toBe('2027');
      expect(result.doc.poster.paper).toBe('A1');
      expect(result.doc.layout.cell).toEqual({});
    }
  });

  it('keeps valid cell sizes and drops invalid ones', () => {
    const result = parseDocument({
      year: 2027,
      layout: { cell: { widthMm: 12, heightMm: -1 }, gutterMm: 2 },
    });
    expect(result.ok && result.doc.layout).toEqual({ cell: { widthMm: 12 }, gutterMm: 2 });
  });

  it('drops unknown fields', () => {
    const result = parseDocument({ year: 2027, extra: 1, poster: { foo: 1 } });
    expect(result.ok && 'extra' in result.doc).toBe(false);
    expect(result.ok && 'foo' in result.doc.poster).toBe(false);
  });

  it.each([
    ['non-numeric year', { year: 'x' }],
    ['null', null],
    ['year too large', { year: 3000 }],
    ['year too small', { year: 1899 }],
    ['fractional year', { year: 2027.5 }],
    ['non-string title', { year: 2027, title: 5 }],
    ['bad paper', { year: 2027, poster: { paper: 'A5' } }],
    ['bad orientation', { year: 2027, poster: { orientation: 'diagonal' } }],
    ['non-finite margin', { year: 2027, poster: { marginMm: Infinity } }],
    ['non-finite gutter', { year: 2027, layout: { gutterMm: NaN } }],
  ])('rejects %s', (_name, input) => {
    expect(parseDocument(input).ok).toBe(false);
  });
});

describe('touch', () => {
  it('changes only updatedAt and does not mutate', () => {
    const doc = createDefaultDocument(2027, NOW);
    const before = structuredClone(doc);
    const later = new Date('2027-01-01T00:00:00.000Z');
    const result = touch(doc, later);
    expect(doc).toEqual(before);
    expect(result).toEqual({ ...before, updatedAt: later.toISOString() });
    expect(result.poster).not.toBe(doc.poster);
  });
});
