import { describe, expect, it, vi } from 'vitest';
import { IMPORT_TOO_LARGE, exportJson, planImport, readImport, readImportFile } from '../../src/export/json';
import { createDefaultDocument, DOCUMENT_VERSION, type CalendarDocument } from '../../src/model/document';
import type { Storage } from '../../src/storage/storage';

function richDoc(year: number): CalendarDocument {
  const d = createDefaultDocument(year);
  d.title = 'Our year';
  d.theme = { preset: 'paper', overrides: { accent: '#112233' }, monthColors: true, title: { style: 'classic', align: 'left' } } as CalendarDocument['theme'];
  d.todos = [{ id: 't1', date: `${year}-03-04`, text: 'Call', done: true }];
  d.habitLog = { q1: [`${year}-01-02`], q2: [], q3: [], q4: [] };
  d.notes = 'hello';
  d.sources.ical = [{
    id: 's1', name: 'Bins', categoryId: 'vacation', enabled: true,
    origin: { kind: 'url', url: 'https://example.com/a.ics' },
    events: [
      { uid: 'u1', summary: 'Bin day', start: `${year}-01-04`, end: `${year}-01-04`, rule: { freq: 'WEEKLY', interval: 2, byDay: ['MO'], until: `${year}-12-01` }, exdates: [`${year}-01-18`] },
      { uid: 'u2', summary: 'Trip', start: `${year}-02-01`, end: `${year}-02-03`, exdates: [] },
    ],
    fetchedAt: `${year}-01-01T00:00:00.000Z`, skippedRules: 1,
  }];
  return d;
}

function fakeStorage(years: number[]): Storage {
  return {
    listYears: async () => years,
    load: async () => null,
    save: async () => {},
  };
}

describe('exportJson', () => {
  it('names the file after the year and pretty-prints with 2 spaces', () => {
    const { fileName, text } = exportJson(createDefaultDocument(2026));
    expect(fileName).toBe('yearwall-2026.json');
    expect(text).toContain('\n  "year": 2026');
  });
});

describe('readImport', () => {
  it('round-trips a feature-rich document', () => {
    const doc = richDoc(2026);
    const result = readImport(exportJson(doc).text);
    expect(result).toEqual({ ok: true, doc });
  });

  it('rejects garbage with the exact message', () => {
    const expected = { ok: false, error: "This file isn't a YearWall calendar." };
    expect(readImport('not json at all')).toEqual(expected);
    expect(readImport('{"year":"x"}')).toEqual(expected);
    expect(readImport('[1,2]')).toEqual(expected);
  });

  it('migrates an older version to the current one', () => {
    const old = { ...createDefaultDocument(2024), version: 4 };
    const result = readImport(JSON.stringify(old));
    expect(result.ok && result.doc.version).toBe(DOCUMENT_VERSION);
  });
});

describe('planImport', () => {
  const text = exportJson(createDefaultDocument(2027)).text;

  it('asks before replacing a stored year, and cancel changes nothing', async () => {
    const confirm = vi.fn(() => false);
    const plan = await planImport(text, fakeStorage([2026, 2027]), confirm);
    expect(confirm).toHaveBeenCalledWith('Replace your 2027 calendar with this file?');
    expect(plan).toEqual({ kind: 'cancelled' });
  });

  it('replaces when confirmed', async () => {
    const plan = await planImport(text, fakeStorage([2027]), () => true);
    expect(plan.kind).toBe('replace');
  });

  it('does not ask when the year is not stored', async () => {
    const confirm = vi.fn(() => false);
    const plan = await planImport(text, fakeStorage([2026]), confirm);
    expect(confirm).not.toHaveBeenCalled();
    expect(plan.kind).toBe('replace');
  });

  it('reports an invalid file without asking', async () => {
    const confirm = vi.fn(() => true);
    const plan = await planImport('nope', fakeStorage([2027]), confirm);
    expect(plan).toEqual({ kind: 'error', message: "This file isn't a YearWall calendar." });
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe('readImportFile', () => {
  it('accepts the app\'s own export of two full iCal sources', async () => {
    const doc = createDefaultDocument(2026);
    const events = Array.from({ length: 5000 }, (_, i) => ({
      uid: `uid-${i}@example.com`, summary: `Event number ${i} with a reasonably long description`, start: '2026-01-05' as const, end: '2026-01-05' as const, exdates: [],
    }));
    doc.sources.ical = ['a', 'b'].map((id) => ({
      id, name: id, categoryId: 'event', enabled: true,
      origin: { kind: 'file' as const, fileName: `${id}.ics` }, events, fetchedAt: null, skippedRules: 0,
    }));
    const { text } = exportJson(doc);
    expect(text.length).toBeGreaterThan(2 * 1024 * 1024);
    const read = await readImportFile(new File([text], 'yearwall-2026.json'));
    expect(read.ok).toBe(true);
    const parsed = readImport(read.ok ? read.text : '');
    expect(parsed.ok && parsed.doc.sources.ical.map((s) => s.events.length)).toEqual([5000, 5000]);
  });

  it('refuses a file over 2 MB without reading it', async () => {
    const file = new File(['{}'], 'big.json');
    Object.defineProperty(file, 'size', { value: 20 * 1024 * 1024 + 1 });
    const read = vi.spyOn(file, 'text');
    expect(await readImportFile(file)).toEqual({ ok: false, error: 'This file is larger than 20 MB.' });
    expect(IMPORT_TOO_LARGE).toBe('This file is larger than 20 MB.');
    expect(read).not.toHaveBeenCalled();
  });

  it('reads a small file', async () => {
    expect(await readImportFile(new File(['{"a":1}'], 'a.json'))).toEqual({ ok: true, text: '{"a":1}' });
  });
});
