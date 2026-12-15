import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  displayUrl,
  parseDisplayYear,
  startDisplay,
  CURSOR_IDLE_MS,
} from '../../src/display/display';
import { createDefaultDocument, type CalendarDocument } from '../../src/model/document';
import { LocalStorageAdapter } from '../../src/storage/local-storage';

const flush = () => vi.advanceTimersByTimeAsync(0);

function setup(now = new Date(2026, 5, 10, 12, 0, 0)) {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  localStorage.clear();
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.getElementById('app') as HTMLElement;
  const storage = new LocalStorageAdapter();
  return { root, storage };
}

async function save(storage: LocalStorageAdapter, doc: CalendarDocument) {
  await storage.save(doc);
}

describe('displayUrl', () => {
  it('adds mode and year', () => {
    expect(displayUrl('http://localhost:5173/YearWall/', 2026)).toBe(
      'http://localhost:5173/YearWall/?mode=display&year=2026',
    );
  });
  it('replaces earlier values', () => {
    expect(displayUrl('http://x.test/?mode=display&year=2020', 2026)).toBe(
      'http://x.test/?mode=display&year=2026',
    );
  });
});

describe('parseDisplayYear', () => {
  it('accepts whole years in range only', () => {
    expect(parseDisplayYear('2026')).toBe(2026);
    for (const bad of [null, '', 'abc', '2026.5', '1899', '2201', '9999'])
      expect(parseDisplayYear(bad)).toBeUndefined();
  });
});

describe('startDisplay', () => {
  let handle: { stop(): void } | null = null;
  afterEach(() => {
    handle?.stop();
    handle = null;
    vi.useRealTimers();
  });

  it('mounts no editor and shows the poster capture-style', async () => {
    const { root, storage } = setup();
    handle = startDisplay(root, storage, { year: 2026 });
    await flush();
    expect(root.querySelector('.editor')).toBeNull();
    expect(root.querySelector('.zoom-controls')).toBeNull();
    expect(root.querySelector('.poster.poster--capture')).not.toBeNull();
  });

  it('scales the poster to fit the viewport and centres it', async () => {
    const { root, storage } = setup();
    window.innerWidth = 1920;
    window.innerHeight = 1080;
    handle = startDisplay(root, storage, { year: 2026 });
    await flush();
    const poster = root.querySelector<HTMLElement>('.poster');
    const w = parseFloat(poster?.style.getPropertyValue('--sheet-w') ?? '0') * (96 / 25.4);
    const h = parseFloat(poster?.style.getPropertyValue('--sheet-h') ?? '0') * (96 / 25.4);
    const scale = Math.min(window.innerWidth / w, window.innerHeight / h);
    expect(poster?.style.transform).toBe(`scale(${scale})`);
    expect(parseFloat(poster?.style.left ?? 'x')).toBe(
      Math.round((window.innerWidth - w * scale) / 2),
    );
    expect(parseFloat(poster?.style.top ?? 'x')).toBe(
      Math.round((window.innerHeight - h * scale) / 2),
    );
  });

  it('refits on resize', async () => {
    const { root, storage } = setup();
    handle = startDisplay(root, storage, { year: 2026 });
    await flush();
    const before = root.querySelector<HTMLElement>('.poster')?.style.transform;
    window.innerWidth = 400;
    window.innerHeight = 300;
    window.dispatchEvent(new Event('resize'));
    expect(root.querySelector<HTMLElement>('.poster')?.style.transform).not.toBe(before);
  });

  it('re-renders on a storage event for this year only', async () => {
    const { root, storage } = setup();
    const doc = createDefaultDocument(2026);
    doc.title = 'Before';
    await save(storage, doc);
    handle = startDisplay(root, storage, { year: 2026 });
    await flush();
    expect(root.querySelector('.poster__title')?.textContent).toBe('Before');

    await save(storage, { ...doc, title: 'After' });
    window.dispatchEvent(new StorageEvent('storage', { key: 'yearwall:doc:2025' }));
    await flush();
    expect(root.querySelector('.poster__title')?.textContent).toBe('Before');
    window.dispatchEvent(new StorageEvent('storage', { key: 'yearwall:doc:2026' }));
    await flush();
    expect(root.querySelector('.poster__title')?.textContent).toBe('After');
  });

  it('moves today past midnight without a reload', async () => {
    const { root, storage } = setup(new Date(2026, 5, 10, 23, 59, 0));
    handle = startDisplay(root, storage, { year: 2026 });
    await flush();
    const todayDate = () =>
      root.querySelector<HTMLElement>('.year-grid__cell--today, .week-grid__cell--today')?.dataset[
        'date'
      ];
    expect(todayDate()).toBe('2026-06-10');
    await vi.advanceTimersByTimeAsync(2 * 60 * 1000);
    expect(todayDate()).toBe('2026-06-11');
  });

  it('hides the cursor after 3 s idle and shows it on mousemove', async () => {
    const { root, storage } = setup();
    handle = startDisplay(root, storage, { year: 2026 });
    await flush();
    const screen = root.querySelector('.display');
    expect(screen?.classList.contains('display--idle')).toBe(false);
    await vi.advanceTimersByTimeAsync(CURSOR_IDLE_MS);
    expect(screen?.classList.contains('display--idle')).toBe(true);
    window.dispatchEvent(new MouseEvent('mousemove'));
    expect(screen?.classList.contains('display--idle')).toBe(false);
    await vi.advanceTimersByTimeAsync(CURSOR_IDLE_MS);
    expect(screen?.classList.contains('display--idle')).toBe(true);
  });

  it('re-checks the date when the tab becomes visible again', async () => {
    const { root, storage } = setup(new Date(2026, 5, 10, 12, 0, 0));
    handle = startDisplay(root, storage, { year: 2026 });
    await flush();
    const todayDate = () =>
      root.querySelector<HTMLElement>('.year-grid__cell--today, .week-grid__cell--today')?.dataset['date'];
    expect(todayDate()).toBe('2026-06-10');
    vi.setSystemTime(new Date(2026, 5, 12, 8, 0, 0)); // the machine slept through midnight
    document.dispatchEvent(new Event('visibilitychange'));
    expect(todayDate()).toBe('2026-06-12');
  });

  it('re-checks the date on a 60 s interval', async () => {
    const { root, storage } = setup(new Date(2026, 5, 10, 12, 0, 0));
    handle = startDisplay(root, storage, { year: 2026 });
    await flush();
    const todayDate = () =>
      root.querySelector<HTMLElement>('.year-grid__cell--today, .week-grid__cell--today')?.dataset['date'];
    vi.setSystemTime(new Date(2026, 5, 12, 8, 0, 0));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(todayDate()).toBe('2026-06-12');
  });

  it('stop removes the view and the timers', async () => {
    const { root, storage } = setup();
    handle = startDisplay(root, storage, { year: 2026 });
    await flush();
    handle.stop();
    expect(root.querySelector('.display')).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('wakes the cursor on touchstart and keydown', async () => {
    const { root, storage } = setup();
    handle = startDisplay(root, storage, { year: 2026 });
    await flush();
    const screen = root.querySelector('.display');
    for (const event of [new Event('touchstart'), new KeyboardEvent('keydown', { key: 'a' })]) {
      await vi.advanceTimersByTimeAsync(CURSOR_IDLE_MS);
      expect(screen?.classList.contains('display--idle')).toBe(true);
      window.dispatchEvent(event);
      expect(screen?.classList.contains('display--idle')).toBe(false);
    }
  });

  it('keeps the last good doc and writes nothing when the stored doc is from a newer version', async () => {
    const { root } = setup();
    const storage = new LocalStorageAdapter(localStorage, { readOnly: true });
    const doc = createDefaultDocument(2026);
    doc.title = 'Good';
    await storage.save(doc);
    handle = startDisplay(root, storage, { year: 2026 });
    await flush();
    const newer = JSON.stringify({ ...doc, title: 'Future', version: 999 });
    localStorage.setItem('yearwall:doc:2026', newer);
    window.dispatchEvent(new StorageEvent('storage', { key: 'yearwall:doc:2026' }));
    await flush();
    expect(root.querySelector('.poster__title')?.textContent).toBe('Good');
    expect(localStorage.getItem('yearwall:doc:2026')).toBe(newer);
    expect(Object.keys(localStorage).filter((k) => k.startsWith('yearwall:corrupt:'))).toEqual([]);
  });

  it('shows the default doc when another tab deletes the stored one', async () => {
    const { root, storage } = setup();
    const doc = createDefaultDocument(2026);
    doc.title = 'Stored';
    await save(storage, doc);
    handle = startDisplay(root, storage, { year: 2026 });
    await flush();
    localStorage.removeItem('yearwall:doc:2026');
    window.dispatchEvent(new StorageEvent('storage', { key: 'yearwall:doc:2026' }));
    await flush();
    expect(root.querySelector('.poster__title')?.textContent).toBe(
      createDefaultDocument(2026).title,
    );
  });

  it('rounds the poster position', async () => {
    const { root, storage } = setup();
    handle = startDisplay(root, storage, { year: 2026 });
    await flush();
    const poster = root.querySelector<HTMLElement>('.poster');
    expect(Number.isInteger(parseFloat(poster?.style.left ?? 'x'))).toBe(true);
    expect(Number.isInteger(parseFloat(poster?.style.top ?? 'x'))).toBe(true);
  });

  it('follows the new year after 31 Dec when no year is given', async () => {
    const { root, storage } = setup(new Date(2026, 11, 31, 23, 59, 0));
    const next = createDefaultDocument(2027);
    next.title = 'Next year';
    await save(storage, next);
    handle = startDisplay(root, storage);
    await flush();
    expect(root.querySelector('.poster__title')?.textContent).not.toBe('Next year');
    await vi.advanceTimersByTimeAsync(2 * 60 * 1000);
    expect(root.querySelector('.poster__title')?.textContent).toBe('Next year');
    window.dispatchEvent(new StorageEvent('storage', { key: 'yearwall:doc:2027' }));
    await flush();
    expect(root.querySelector('.poster__title')?.textContent).toBe('Next year');
  });

  it('keeps a given year after 31 Dec', async () => {
    const { root, storage } = setup(new Date(2026, 11, 31, 23, 59, 0));
    const doc = createDefaultDocument(2026);
    doc.title = 'This year';
    await save(storage, doc);
    handle = startDisplay(root, storage, { year: 2026 });
    await flush();
    await vi.advanceTimersByTimeAsync(2 * 60 * 1000);
    expect(root.querySelector('.poster__title')?.textContent).toBe('This year');
  });
});
