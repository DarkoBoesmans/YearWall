import { describe, expect, it } from 'vitest';
import { buildMarks } from '../../src/core/marks';
import { DEFAULT_BLOCKS } from '../../src/core/blocks';
import { defaultPlan } from '../../src/model/plan';
import {
  DEFAULT_CATEGORIES,
  DOCUMENT_VERSION,
  createDefaultDocument,
  parseDocument,
  removeCategory,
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
      poster: {
        paper: 'A1',
        orientation: 'landscape',
        marginMm: 15,
        period: { kind: 'year' },
        bleed: { enabled: false, mm: 3 },
        cropMarks: false,
      },
      layout: { cell: {}, gutterMm: 0, grid: 'months', blocks: DEFAULT_BLOCKS },
      locale: { lang: 'en', weekdays: 'short', months: 'short' },
      theme: { preset: 'paper', overrides: {}, monthColors: false, title: { style: 'swiss', align: 'left' } },
      categories: DEFAULT_CATEGORIES,
      events: [],
      sources: { publicHolidays: true, schoolHolidays: { enabled: false, community: 'BE-NL' }, ical: [] },
      plan: defaultPlan(),
      habitLog: { q1: [], q2: [], q3: [], q4: [] },
      todos: [],
      notes: '',
      updatedAt: '2026-12-10T10:00:00.000Z',
    });
    expect(DOCUMENT_VERSION).toBe(8);
    expect(DEFAULT_CATEGORIES.map((c) => c.id)).toEqual(['birthday', 'vacation', 'event']);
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
    expect(result.ok && result.doc.layout).toEqual({ cell: { widthMm: 12 }, gutterMm: 2, grid: 'months', blocks: DEFAULT_BLOCKS });
  });

  it('drops unknown fields', () => {
    const result = parseDocument({ year: 2027, extra: 1, poster: { foo: 1 } });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect('extra' in result.doc).toBe(false);
      expect('foo' in result.doc.poster).toBe(false);
    }
  });

  it('shares no references with its input', () => {
    const input = { year: 2027, layout: { cell: { widthMm: 12 }, gutterMm: 1 } };
    const result = parseDocument(input);
    expect(result.ok).toBe(true);
    if (result.ok) {
      input.layout.cell.widthMm = 99;
      expect(result.doc.layout.cell).toEqual({ widthMm: 12 });
    }
  });

  it('keeps a valid updatedAt and defaults an unparsable one', () => {
    const good = parseDocument({ year: 2027, updatedAt: '2026-01-02T03:04:05.000Z' });
    expect(good.ok && good.doc.updatedAt).toBe('2026-01-02T03:04:05.000Z');
    const bad = parseDocument({ year: 2027, updatedAt: 'not a date' });
    expect(bad.ok).toBe(true);
    if (bad.ok) expect(Number.isFinite(Date.parse(bad.doc.updatedAt))).toBe(true);
    if (bad.ok) expect(bad.doc.updatedAt).not.toBe('not a date');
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

const ev = (extra: Record<string, unknown>) => ({ id: 'e1', title: 'T', categoryId: 'event', ...extra });
const parseEvents = (events: unknown[]) => {
  const r = parseDocument({ year: 2027, events });
  if (!r.ok) throw new Error(r.error);
  return r.doc.events;
};

describe('migration', () => {
  it('migrates a v5 document: old preset id mapped, surfaces dropped, everything else kept', () => {
    const v5 = createDefaultDocument(2027, new Date('2026-12-10T10:00:00Z')) as unknown as { theme: Record<string, unknown>; version: number };
    v5.version = 5;
    v5.theme = { preset: 'sea', overrides: { accent: '#112233' }, monthColors: true, surfaces: false };
    const r = parseDocument(v5);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.doc.version).toBe(DOCUMENT_VERSION);
    expect(r.doc.theme).toEqual({ preset: 'navy', overrides: { accent: '#112233' }, monthColors: true, title: { style: 'editorial', align: 'left' } });
    expect('surfaces' in r.doc.theme).toBe(false);
  });
  it('gives a document without theme.title the Swiss, left title, and keeps a saved one', () => {
    const old = createDefaultDocument(2027, new Date('2026-12-10T10:00:00Z')) as unknown as { theme: Record<string, unknown>; version: number };
    old.version = 6;
    delete old.theme['title'];
    const r = parseDocument(old);
    if (!r.ok) throw new Error(r.error);
    expect(r.doc.theme.title).toEqual({ style: 'swiss', align: 'left' });
    const saved = createDefaultDocument(2027, new Date('2026-12-10T10:00:00Z'));
    saved.theme = { ...saved.theme, title: { style: 'pop', align: 'center' } };
    const again = parseDocument(JSON.parse(JSON.stringify(saved)));
    if (!again.ok) throw new Error(again.error);
    expect(again.doc.theme.title).toEqual({ style: 'pop', align: 'center' });
  });
  it('migrates a v4 document with lines normal, otherwise deep-equal', () => {
    const v4 = createDefaultDocument(2027, new Date('2026-12-10T10:00:00Z')) as unknown as { layout: { blocks: Record<string, unknown> }; theme: Record<string, unknown>; version: number };
    v4.version = 4;
    delete v4.layout.blocks.lines;
    v4.layout.blocks.size = 'l';
    const r = parseDocument(v4);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const expected = createDefaultDocument(2027, new Date('2026-12-10T10:00:00Z'));
    expected.layout.blocks.size = 'l';
    expect(r.doc).toEqual(expected);
    expect(r.doc.layout.blocks.lines).toBe('normal');
  });
  it('falls back on junk block lines', () => {
    const j = parseDocument({ year: 2027, layout: { blocks: { lines: 7 } } });
    expect(j.ok && j.doc.layout.blocks.lines).toBe('normal');
  });
  it('migrates a v1 document without data loss', () => {
    const r = parseDocument({ version: 1, year: 2027, title: 'Old', poster: { paper: 'A3' } });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.doc.version).toBe(DOCUMENT_VERSION);
      expect(r.doc.title).toBe('Old');
      expect(r.doc.poster.paper).toBe('A3');
      expect(r.doc.categories).toEqual(DEFAULT_CATEGORIES);
      expect(r.doc.events).toEqual([]);
      expect(r.doc.sources.schoolHolidays.community).toBe('BE-NL');
    }
  });

  it('migrates a v7 document to v8: English, short names, everything else deep-equal', () => {
    const v7 = createDefaultDocument(2027, new Date('2026-12-10T10:00:00Z')) as unknown as Record<string, unknown>;
    v7['version'] = 7;
    delete v7['locale'];
    const r = parseDocument(v7);
    if (!r.ok) throw new Error(r.error);
    expect(DOCUMENT_VERSION).toBe(8);
    expect(r.doc).toEqual(createDefaultDocument(2027, new Date('2026-12-10T10:00:00Z')));
    expect(r.doc.locale).toEqual({ lang: 'en', weekdays: 'short', months: 'short' });
  });
  describe('v7 → v8 keeps the preset\'s former type', () => {
    const v7With = (theme: Record<string, unknown>) => {
      const doc = createDefaultDocument(2027, new Date('2026-12-10T10:00:00Z')) as unknown as Record<string, unknown>;
      doc['version'] = 7;
      delete doc['locale'];
      doc['theme'] = { title: { style: 'classic', align: 'left' }, ...theme };
      const r = parseDocument(doc);
      if (!r.ok) throw new Error(r.error);
      return r.doc.theme;
    };
    it.each([
      ['paper', 'swiss'],
      ['ochre', 'graph'],
      ['blush', 'graph'],
      ['spectrum', 'pop'],
      ['wine', 'editorial'],
      ['forest', 'editorial'],
      ['navy', 'editorial'],
      ['sand', 'editorial'],
    ])('a Classic %s poster becomes %s', (preset, style) => {
      const theme = v7With({ preset });
      expect(theme.preset).toBe(preset);
      expect(theme.title).toEqual({ style, align: 'left' });
    });
    it('a v7 Classic poster with no title settings migrates too', () => {
      expect(v7With({ preset: 'ochre', title: undefined }).title.style).toBe('graph');
    });
    it('a style the user picked in v7 wins', () => {
      expect(v7With({ preset: 'ochre', title: { style: 'rounded', align: 'center' } }).title).toEqual({ style: 'tiles', align: 'center' });
      expect(v7With({ preset: 'wine', title: { style: 'condensed' } }).title.style).toBe('pop');
    });
    it('a v8 document keeps its style on any preset; a stored first-generation id becomes its bold concept', () => {
      const doc = createDefaultDocument(2027, new Date('2026-12-10T10:00:00Z'));
      doc.theme.preset = 'ochre';
      const r = parseDocument(structuredClone(doc));
      expect(r.ok && r.doc.theme.title.style).toBe('swiss');
      const stored = (style: string) => {
        const raw = JSON.parse(JSON.stringify(doc)) as { theme: { title: { style: string } } };
        raw.theme.title.style = style;
        const parsed = parseDocument(raw);
        return parsed.ok ? parsed.doc.theme.title.style : undefined;
      };
      expect(['classic', 'condensed', 'light', 'serif', 'rounded'].map(stored)).toEqual(['swiss', 'pop', 'graph', 'editorial', 'tiles']);
    });
  });

  it('keeps a saved locale and repairs junk fields one by one', () => {
    const saved = parseDocument({ year: 2027, locale: { lang: 'fr', weekdays: 'long', months: 'long' } });
    expect(saved.ok && saved.doc.locale).toEqual({ lang: 'fr', weekdays: 'long', months: 'long' });
    const junk = parseDocument({ year: 2027, locale: { lang: 'xx', weekdays: 'long', months: 3 } });
    expect(junk.ok && junk.doc.locale).toEqual({ lang: 'en', weekdays: 'long', months: 'short' });
    const notObject = parseDocument({ year: 2027, locale: 'nl' });
    expect(notObject.ok && notObject.doc.locale).toEqual({ lang: 'en', weekdays: 'short', months: 'short' });
  });

  it('rejects a newer version', () => {
    expect(parseDocument({ version: DOCUMENT_VERSION + 1, year: 2027 })).toEqual({
      ok: false,
      error: 'Document is from a newer version of YearWall',
    });
  });
});

describe('events', () => {
  it('keeps valid events of every kind', () => {
    const events = [
      ev({ id: 'a', kind: 'day', date: '2027-03-04' }),
      ev({ id: 'b', kind: 'range', start: '2026-12-24', end: '2027-01-06' }),
      ev({ id: 'c', kind: 'yearly', month: 5, day: 6, sinceYear: 1990 }),
    ];
    expect(parseEvents(events)).toEqual(events);
  });

  it('drops invalid events', () => {
    expect(
      parseEvents([
        ev({ kind: 'weekly' }),
        ev({ kind: 'day', date: '2027-02-30' }),
        ev({ kind: 'day', date: '2027-2-3' }),
        ev({ kind: 'range', start: '2027-02-02', end: '2027-02-01' }),
        ev({ kind: 'day', date: '2027-03-04', title: '  ' }),
        ev({ kind: 'day', date: '2027-03-04', id: '' }),
        ev({ kind: 'yearly', month: 2, day: 30 }),
        ev({ kind: 'yearly', month: 13, day: 1 }),
        'junk',
      ]),
    ).toEqual([]);
  });

  it('keeps a one-day range and 29 Feb yearly', () => {
    expect(
      parseEvents([
        ev({ id: 'a', kind: 'range', start: '2027-02-02', end: '2027-02-02' }),
        ev({ id: 'b', kind: 'yearly', month: 2, day: 29 }),
      ]),
    ).toHaveLength(2);
  });

  it('drops an invalid sinceYear but keeps the event', () => {
    const [e] = parseEvents([ev({ kind: 'yearly', month: 1, day: 1, sinceYear: 1500 })]);
    expect(e && 'sinceYear' in e).toBe(false);
  });

  it('parses a v6 document to v7 with identical events and no new fields', () => {
    const events = [
      ev({ id: 'a', kind: 'day', date: '2027-03-04' }),
      ev({ id: 'b', kind: 'range', start: '2027-07-01', end: '2027-07-10' }),
      ev({ id: 'c', kind: 'yearly', month: 3, day: 12, sinceYear: 1992 }),
    ];
    const r = parseDocument({ version: 6, year: 2027, events });
    if (!r.ok) throw new Error(r.error);
    expect(r.doc.version).toBe(DOCUMENT_VERSION);
    expect(r.doc.events).toEqual(events);
    for (const e of r.doc.events) {
      expect(Object.keys(e).sort()).toEqual(Object.keys(events.find((x) => x.id === e.id) ?? {}).sort());
    }
  });

  it('keeps a valid time, location and person', () => {
    const events = [
      ev({ id: 'a', kind: 'day', date: '2027-03-04', time: '19:30', location: 'Ancienne Belgique' }),
      ev({ id: 'b', kind: 'range', start: '2027-07-01', end: '2027-07-10', location: 'Ghent' }),
      ev({ id: 'c', kind: 'yearly', month: 3, day: 12, sinceYear: 1992, person: { first: 'Anna', last: 'Peeters' } }),
      ev({ id: 'd', kind: 'yearly', month: 3, day: 13, person: { first: 'Bo' } }),
    ];
    expect(parseEvents(events)).toEqual(events);
  });

  it('drops an invalid time or a non-string location but keeps the event', () => {
    const [a, b, c] = parseEvents([
      ev({ id: 'a', kind: 'day', date: '2027-03-04', time: '25:00', location: 42 }),
      ev({ id: 'b', kind: 'day', date: '2027-03-04', time: '7:5', location: '  ' }),
      ev({ id: 'c', kind: 'range', start: '2027-07-01', end: '2027-07-10', time: '10:00', location: ' Ghent ' }),
    ]);
    expect(a).toEqual(ev({ id: 'a', kind: 'day', date: '2027-03-04' }));
    expect(b).toEqual(ev({ id: 'b', kind: 'day', date: '2027-03-04' }));
    expect(c).toEqual(ev({ id: 'c', kind: 'range', start: '2027-07-01', end: '2027-07-10', location: 'Ghent' }));
  });

  it('drops a person whose first name is empty, and an empty last name', () => {
    const [a, b, c] = parseEvents([
      ev({ id: 'a', kind: 'yearly', month: 1, day: 2, person: { first: '  ', last: 'Peeters' } }),
      ev({ id: 'b', kind: 'yearly', month: 1, day: 2, person: { first: ' Anna ', last: ' ' } }),
      ev({ id: 'c', kind: 'yearly', month: 1, day: 2, person: 'Anna' }),
    ]);
    expect(a && 'person' in a).toBe(false);
    expect(b).toMatchObject({ person: { first: 'Anna' } });
    expect(b && b.kind === 'yearly' && b.person && 'last' in b.person).toBe(false);
    expect(c && 'person' in c).toBe(false);
  });

  it('trims titles and remaps unknown categories to event', () => {
    const [e] = parseEvents([ev({ kind: 'day', date: '2027-03-04', title: ' Hi ', categoryId: 'nope' })]);
    expect(e?.title).toBe('Hi');
    expect(e?.categoryId).toBe('event');
  });
});

describe('categories and sources', () => {
  const parseCats = (categories: unknown[]) => {
    const r = parseDocument({ year: 2027, categories });
    if (!r.ok) throw new Error(r.error);
    return r.doc.categories;
  };

  it('re-adds event, drops invalid and duplicate categories', () => {
    const cats = parseCats([
      { id: 'a', name: ' Work ', color: '#aabbcc' },
      { id: 'a', name: 'Dup', color: '#112233' },
      { id: 'b', name: '', color: '#112233' },
      { id: 'c', name: 'Bad', color: 'red' },
    ]);
    expect(cats.map((c) => c.id)).toEqual(['a', 'event']);
    expect(cats[0]?.name).toBe('Work');
  });

  it('falls back to BE-NL for an unknown community', () => {
    const kept = parseDocument({ year: 2027, sources: { schoolHolidays: { enabled: true, community: 'BE-FR' } } });
    expect(kept.ok && kept.doc.sources.schoolHolidays).toEqual({ enabled: true, community: 'BE-FR' });
    const missing = parseDocument({ year: 2027, sources: { schoolHolidays: { community: 'BE-FR' } } });
    expect(missing.ok && missing.doc.sources.schoolHolidays.enabled).toBe(false);
    const r = parseDocument({ year: 2027, sources: { schoolHolidays: { community: 'XX', enabled: false } } });
    expect(r.ok && r.doc.sources.schoolHolidays).toEqual({ enabled: false, community: 'BE-NL' });
  });
});

describe('iCal sources', () => {
  const source = (over: Record<string, unknown> = {}) => ({
    id: 's1', name: 'Bins', categoryId: 'vacation', enabled: true,
    origin: { kind: 'url', url: 'https://example.com/a.ics' },
    events: [{ uid: 'u1', summary: 'Bin day', start: '2027-01-04', end: '2027-01-04', rule: { freq: 'WEEKLY', interval: 1, byDay: ['MO'] }, exdates: ['2027-01-11'] }],
    fetchedAt: '2027-01-01T00:00:00.000Z', skippedRules: 0, ...over,
  });
  const ical = (sources: unknown) => {
    const r = parseDocument({ year: 2027, sources });
    if (!r.ok) throw new Error(r.error);
    return r.doc.sources.ical;
  };

  it('defaults to an empty list when missing', () => {
    expect(ical({})).toEqual([]);
    const r = parseDocument({ year: 2027 });
    expect(r.ok && r.doc.sources.ical).toEqual([]);
  });

  it('keeps a valid source with its events', () => {
    expect(ical({ ical: [source()] })).toEqual([source()]);
  });

  it('falls back to event for an unknown category', () => {
    expect(ical({ ical: [source({ categoryId: 'nope' })] })[0]?.categoryId).toBe('event');
  });

  it('drops malformed sources and events', () => {
    const bad = [
      null, 'x', source({ id: '' }), source({ name: '  ' }), source({ origin: { kind: 'ftp' } }),
      source({ origin: { kind: 'url', url: 'javascript:alert(1)' } }), source({ events: 'no' }),
      source({ id: 's2', events: [{ uid: 'u', summary: 's', start: '2027-02-30', end: '2027-02-30', exdates: [] }, ...source().events] }),
    ];
    const result = ical({ ical: [...bad, source({ id: 's3', origin: { kind: 'file', fileName: 'a.ics' }, fetchedAt: null })] });
    expect(result.map((s) => s.id)).toEqual(['s2', 's3']);
    expect(result[0]?.events).toHaveLength(1);
  });

  it('drops an event whose WEEKLY rule has an empty byDay, so nothing hangs or renders', () => {
    const rule = { freq: 'WEEKLY', interval: 1, byDay: [] };
    const events = [{ uid: 'u', summary: 's', start: '2027-01-04', end: '2027-01-04', rule, exdates: [] }];
    const result = ical({ ical: [source({ events })] });
    expect(result[0]?.events).toEqual([]);
    const doc = createDefaultDocument(2027, NOW);
    doc.sources.ical = result;
    doc.sources.schoolHolidays.enabled = false;
    expect([...buildMarks(doc).values()].flat().filter((m) => m.source === 'ical')).toEqual([]);
  });
});

describe('removeCategory', () => {
  const base = () => {
    const doc = createDefaultDocument(2027, NOW);
    doc.events = [
      { id: '1', kind: 'day', title: 'B', categoryId: 'birthday', date: '2027-01-01' },
      { id: '2', kind: 'day', title: 'V', categoryId: 'vacation', date: '2027-01-02' },
    ];
    return doc;
  };

  it('remaps events to event and removes the category without mutating', () => {
    const doc = base();
    const before = structuredClone(doc);
    const out = removeCategory(doc, 'birthday');
    expect(doc).toEqual(before);
    expect(out.categories.map((c) => c.id)).toEqual(['vacation', 'event']);
    expect(out.events.map((e) => e.categoryId)).toEqual(['event', 'vacation']);
  });

  it('remaps iCal sources of the removed category to event', () => {
    const doc = base();
    doc.sources.ical = [
      { id: 's1', name: 'A', categoryId: 'birthday', enabled: true, origin: { kind: 'file', fileName: 'a.ics' }, events: [], fetchedAt: null, skippedRules: 0 },
      { id: 's2', name: 'B', categoryId: 'vacation', enabled: true, origin: { kind: 'file', fileName: 'b.ics' }, events: [], fetchedAt: null, skippedRules: 0 },
    ];
    const out = removeCategory(doc, 'birthday');
    expect(out.sources.ical.map((x) => x.categoryId)).toEqual(['event', 'vacation']);
    expect(doc.sources.ical[0]?.categoryId).toBe('birthday');
  });

  it('cannot remove event', () => {
    const doc = base();
    expect(removeCategory(doc, 'event')).toEqual(doc);
  });
});

describe('migration v2 -> v3 and v3 fields', () => {
  const v2 = {
    version: 2,
    year: 2027,
    title: 'Two',
    subtitle: 's',
    poster: { paper: 'A3', orientation: 'portrait', marginMm: 10 },
    layout: { cell: { widthMm: 12 }, gutterMm: 2 },
    theme: { preset: 'soft' },
    categories: DEFAULT_CATEGORIES,
    events: [{ id: 'e1', kind: 'day', title: 'T', categoryId: 'event', date: '2027-03-04' }],
    sources: { publicHolidays: false, schoolHolidays: { enabled: false, community: 'BE-FR' } },
    updatedAt: '2026-01-02T03:04:05.000Z',
  };

  it('migrates v2 to v3 with defaults and keeps everything else', () => {
    const r = parseDocument(v2);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.doc.version).toBe(DOCUMENT_VERSION);
    expect(r.doc.poster).toEqual({
      paper: 'A3',
      orientation: 'portrait',
      marginMm: 10,
      period: { kind: 'year' },
      bleed: { enabled: false, mm: 3 },
      cropMarks: false,
    });
    expect(r.doc.layout).toEqual({ cell: { widthMm: 12 }, gutterMm: 2, grid: 'months', blocks: DEFAULT_BLOCKS });
    expect(r.doc).toMatchObject({ ...v2, version: DOCUMENT_VERSION, poster: r.doc.poster, layout: r.doc.layout, theme: r.doc.theme });
    expect(r.doc.theme.preset).toBe('sand');
  });

  it('round-trips valid v3 fields', () => {
    const doc = createDefaultDocument(2027, NOW);
    doc.poster.period = { kind: 'quarter', index: 3 };
    doc.poster.bleed = { enabled: true, mm: 5 };
    doc.poster.cropMarks = true;
    doc.layout.grid = 'weeks';
    expect(parseDocument(doc)).toEqual({ ok: true, doc });
  });

  it('rebuilds the period from validated fields only', () => {
    const r = parseDocument({ year: 2027, poster: { period: { kind: 'year', index: 7, junk: true } } });
    expect(r.ok && r.doc.poster.period).toEqual({ kind: 'year' });
    const q = parseDocument({ year: 2027, poster: { period: { kind: 'quarter', index: 2, junk: true } } });
    expect(q.ok && Object.keys(q.doc.poster.period)).toEqual(['kind', 'index']);
  });

  it('falls back to defaults for invalid optional values', () => {
    const r = parseDocument({
      year: 2027,
      poster: { period: { kind: 'half', index: 3 }, bleed: 'yes', cropMarks: 'x' },
      layout: { grid: 'diagonal' },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.doc.poster.period).toEqual({ kind: 'year' });
    expect(r.doc.poster.bleed).toEqual({ enabled: false, mm: 3 });
    expect(r.doc.poster.cropMarks).toBe(false);
    expect(r.doc.layout.grid).toBe('months');
  });

  it('clamps bleed mm to 0-10 and defaults a non-number', () => {
    const mm = (v: unknown) => {
      const r = parseDocument({ year: 2027, poster: { bleed: { enabled: true, mm: v } } });
      return r.ok ? r.doc.poster.bleed : undefined;
    };
    expect(mm(25)).toEqual({ enabled: true, mm: 10 });
    expect(mm(-2)).toEqual({ enabled: true, mm: 0 });
    expect(mm('a')).toEqual({ enabled: true, mm: 3 });
  });
});

describe('migration v3 -> v4', () => {
  const v3 = {
    version: 3,
    year: 2027,
    title: 'Three',
    subtitle: 's',
    poster: {
      paper: 'A3', orientation: 'portrait', marginMm: 10, period: { kind: 'half', index: 1 },
      bleed: { enabled: true, mm: 4 }, cropMarks: true,
    },
    layout: { cell: { widthMm: 12 }, gutterMm: 2, grid: 'weeks' },
    theme: { preset: 'soft' },
    categories: DEFAULT_CATEGORIES,
    events: [{ id: 'e1', kind: 'day', title: 'T', categoryId: 'event', date: '2027-03-04' }],
    sources: { publicHolidays: false, schoolHolidays: { enabled: false, community: 'BE-FR' } },
    updatedAt: '2026-01-02T03:04:05.000Z',
  };

  it('adds the v4 defaults and keeps everything else', () => {
    const r = parseDocument(v3);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.doc).toEqual({
      ...v3,
      version: DOCUMENT_VERSION,
      layout: { ...v3.layout, blocks: DEFAULT_BLOCKS },
      locale: { lang: 'en', weekdays: 'short', months: 'short' },
      theme: { preset: 'sand', overrides: {}, monthColors: false, title: { style: 'editorial', align: 'left' } },
      sources: { ...v3.sources, ical: [] },
      plan: defaultPlan(),
      habitLog: { q1: [], q2: [], q3: [], q4: [] },
      todos: [],
      notes: '',
    });
  });

  it('round-trips a full v4 document', () => {
    const doc = createDefaultDocument(2027, NOW);
    doc.layout.blocks = { items: ['todo', 'legend'], position: 'bottom', size: 'l', lines: 'wide' };
    doc.theme = { preset: 'navy', overrides: { paper: '#ffffff', titleScale: 1.2 }, monthColors: true, title: { style: 'swiss', align: 'left' } };
    doc.plan.goal.text = 'Run';
    doc.plan.adventures.items = [{ id: 'a1', title: 'Trip', start: '2027-05-01', end: '2027-05-09' }];
    doc.plan.habits.items.q2 = 'Walk';
    doc.plan.tracking = true;
    doc.habitLog.q2 = ['2027-04-02', '2027-04-03'];
    doc.todos = [{ id: 't1', date: '2027-01-02', text: 'Call', done: true }];
    doc.notes = 'hello';
    const r = parseDocument(JSON.parse(JSON.stringify(doc)));
    expect(r).toEqual({ ok: true, doc });
  });

  it('falls back to defaults for invalid new parts', () => {
    const r = parseDocument({ ...v3, layout: { ...v3.layout, blocks: 5 }, theme: 'x', plan: [], habitLog: 3, todos: 'a', notes: 4 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.doc.layout.blocks).toEqual(DEFAULT_BLOCKS);
    expect(r.doc.theme).toEqual({ preset: 'paper', overrides: {}, monthColors: false, title: { style: 'swiss', align: 'left' } });
    expect(r.doc.plan).toEqual(defaultPlan());
    expect(r.doc.todos).toEqual([]);
    expect(r.doc.notes).toBe('');
  });
});
