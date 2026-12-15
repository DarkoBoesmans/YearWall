import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mountSourcesPanel } from '../../src/editor/sources-panel';
import type { DocUpdate } from '../../src/editor/editor';
import { createDefaultDocument, type CalendarDocument, type IcalSource } from '../../src/model/document';

const ICS = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT',
  'UID:a',
  'SUMMARY:Bins',
  'DTSTART;VALUE=DATE:20270105',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:b',
  'SUMMARY:Weekly',
  'DTSTART;VALUE=DATE:20270106',
  'RRULE:FREQ=WEEKLY;BYSETPOS=1',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

function source(over: Partial<IcalSource> = {}): IcalSource {
  return {
    id: 's1',
    name: 'Bins',
    categoryId: 'event',
    enabled: true,
    origin: { kind: 'url', url: 'https://x.org/a.ics' },
    events: [],
    fetchedAt: '2027-01-02T10:00:00.000Z',
    skippedRules: 0,
    ...over,
  };
}

function setup(doc: CalendarDocument = createDefaultDocument(2027), fetchFn?: typeof fetch) {
  const onChange = vi.fn<(u: DocUpdate) => void>();
  const handle = mountSourcesPanel(doc, onChange, fetchFn);
  document.body.append(handle.root);
  const q = <T extends HTMLElement>(sel: string) => handle.root.querySelector(sel) as T;
  const button = (label: string) => {
    const b = [...handle.root.querySelectorAll('button')].find((x) => x.textContent === label || x.getAttribute('aria-label') === label);
    if (!b) throw new Error(`No button ${label}`);
    return b;
  };
  const result = () => onChange.mock.calls.reduce((d, [u]) => u(d), doc);
  const addFile = (name = 'Bins', file = new File([ICS], 'bins.ics')) => {
    const nameInput = q<HTMLInputElement>('input[name=sourceName]');
    nameInput.value = name;
    q<HTMLInputElement>('input[name=sourceOrigin][value=file]').click();
    const fileInput = q<HTMLInputElement>('input[name=sourceFile]');
    Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
    button('Add calendar').click();
  };
  return { handle, onChange, q, button, result, addFile };
}

describe('mountSourcesPanel', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('emits a doc with the new source and its events (file)', async () => {
    const t = setup();
    t.addFile();
    await vi.waitFor(() => expect(t.onChange).toHaveBeenCalled());
    const sources = t.result().sources;
    expect(sources.ical).toHaveLength(1);
    expect(sources.ical[0]).toMatchObject({ name: 'Bins', enabled: true, origin: { kind: 'file', fileName: 'bins.ics' }, skippedRules: 1 });
    expect(sources.ical[0]?.events).toHaveLength(2);
    expect(sources.publicHolidays).toBe(true);
    await vi.waitFor(() => expect(t.handle.root.textContent).toContain('2 events'));
    expect(t.handle.root.textContent).toContain('from bins.ics');
    expect(t.handle.root.textContent).toContain("Some repeating events use rules YearWall doesn't support yet; only their first date is shown.");
  });

  it('adds a source from a link', async () => {
    const fetchFn = vi.fn(async () => new Response(ICS)) as unknown as typeof fetch;
    const t = setup(undefined, fetchFn);
    t.q<HTMLInputElement>('input[name=sourceName]').value = 'Link';
    t.q<HTMLInputElement>('input[name=sourceUrl]').value = 'webcal://x.org/a.ics';
    t.button('Add calendar').click();
    await vi.waitFor(() => expect(t.onChange).toHaveBeenCalled());
    expect(fetchFn).toHaveBeenCalledWith('https://x.org/a.ics');
    const added = t.result().sources.ical[0];
    expect(added?.origin).toEqual({ kind: 'url', url: 'https://x.org/a.ics' });
    expect(added?.fetchedAt).not.toBeNull();
  });

  it('refresh replaces events and fetchedAt', async () => {
    const fetchFn = vi.fn(async () => new Response(ICS)) as unknown as typeof fetch;
    const doc = createDefaultDocument(2027);
    doc.sources.ical = [source()];
    const t = setup(doc, fetchFn);
    t.button('Refresh').click();
    await vi.waitFor(() => expect(t.onChange).toHaveBeenCalled());
    const refreshed = t.result().sources.ical[0];
    expect(refreshed?.events).toHaveLength(2);
    expect(refreshed?.fetchedAt).not.toBe('2027-01-02T10:00:00.000Z');
  });

  it('remove deletes the source', () => {
    const doc = createDefaultDocument(2027);
    doc.sources.ical = [source(), source({ id: 's2', name: 'Other' })];
    const t = setup(doc);
    t.button('Remove Bins').click();
    expect(t.result().sources.ical.map((s) => s.id)).toEqual(['s2']);
  });

  it('Show toggles enabled', () => {
    const doc = createDefaultDocument(2027);
    doc.sources.ical = [source()];
    const t = setup(doc);
    const box = t.q<HTMLInputElement>('input[name=sourceShow]');
    box.checked = false;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    expect(t.result().sources.ical[0]?.enabled).toBe(false);
  });

  it('an error is shown inline and leaves the doc unchanged', async () => {
    const t = setup();
    t.addFile('Bad', new File(['not a calendar'], 'bad.txt'));
    await vi.waitFor(() => expect(t.q('[role=alert]').textContent).toBe("This file isn't a calendar (.ics)."));
    expect(t.onChange).not.toHaveBeenCalled();
  });

  it('a blocked link shows the CORS message and leaves the doc unchanged', async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError('x');
    }) as unknown as typeof fetch;
    const t = setup(undefined, fetchFn);
    t.q<HTMLInputElement>('input[name=sourceUrl]').value = 'https://x.org/a.ics';
    t.button('Add calendar').click();
    await vi.waitFor(() => expect(t.q('[role=alert]').textContent).toContain("can't be loaded from the browser"));
    expect(t.onChange).not.toHaveBeenCalled();
  });

  it('refuses a javascript: link', async () => {
    const fetchFn = vi.fn() as unknown as typeof fetch;
    const t = setup(undefined, fetchFn);
    t.q<HTMLInputElement>('input[name=sourceUrl]').value = 'javascript:alert(1)';
    t.button('Add calendar').click();
    await vi.waitFor(() => expect(t.q('[role=alert]').textContent).not.toBe(''));
    expect(fetchFn).not.toHaveBeenCalled();
    expect(t.onChange).not.toHaveBeenCalled();
  });
});
