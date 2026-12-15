import { parseDocument, type CalendarDocument } from '../model/document';
import type { Storage } from './storage';

export const DOC_PREFIX = 'yearwall:doc:';
const CORRUPT_PREFIX = 'yearwall:corrupt:';

export class LocalStorageAdapter implements Storage {
  private readonly store: globalThis.Storage;
  /** True when the most recent load() found unreadable data and set it aside. */
  lastLoadWasCorrupt = false;

  /** A viewer (display mode) never writes: unreadable data is reported through lastLoadWasCorrupt and left in place. */
  private readonly readOnly: boolean;

  constructor(store: globalThis.Storage = window.localStorage, options: { readOnly?: boolean } = {}) {
    this.store = store;
    this.readOnly = options.readOnly ?? false;
  }

  listYears(): Promise<number[]> {
    const years: number[] = [];
    for (let i = 0; i < this.store.length; i++) {
      const key = this.store.key(i);
      if (key === null || !key.startsWith(DOC_PREFIX)) continue;
      const suffix = key.slice(DOC_PREFIX.length);
      if (/^\d+$/.test(suffix)) years.push(Number(suffix));
    }
    return Promise.resolve(years.sort((a, b) => a - b));
  }

  load(year: number): Promise<CalendarDocument | null> {
    this.lastLoadWasCorrupt = false;
    const key = DOC_PREFIX + year;
    const raw = this.store.getItem(key);
    if (raw === null) return Promise.resolve(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      this.quarantine(year, key, raw);
      return Promise.resolve(null);
    }
    const result = parseDocument(parsed);
    if (!result.ok || result.doc.year !== year) {
      this.quarantine(year, key, raw);
      return Promise.resolve(null);
    }
    return Promise.resolve(result.doc);
  }

  save(doc: CalendarDocument): Promise<void> {
    try {
      this.store.setItem(DOC_PREFIX + doc.year, JSON.stringify(doc));
      return Promise.resolve();
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      return Promise.reject(new Error(`Saving failed: ${reason}`));
    }
  }

  private quarantine(year: number, key: string, raw: string): void {
    this.lastLoadWasCorrupt = true;
    if (this.readOnly) return;
    try {
      this.store.setItem(`${CORRUPT_PREFIX}${year}:${Date.now()}`, raw);
      this.store.removeItem(key);
    } catch {
      // Storage unavailable: leave the original value untouched.
    }
  }
}
