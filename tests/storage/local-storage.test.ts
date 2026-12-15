import { beforeEach, describe, expect, it } from 'vitest';
import { createDefaultDocument } from '../../src/model/document';
import { LocalStorageAdapter } from '../../src/storage/local-storage';

class MemoryStore implements globalThis.Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

describe('LocalStorageAdapter', () => {
  let store: MemoryStore;
  let adapter: LocalStorageAdapter;

  beforeEach(() => {
    store = new MemoryStore();
    adapter = new LocalStorageAdapter(store);
  });

  const corruptKeys = (): string[] => {
    const keys: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key?.startsWith('yearwall:corrupt:2027:')) keys.push(key);
    }
    return keys;
  };

  it('round-trips a saved document', async () => {
    const doc = createDefaultDocument(2027, new Date('2026-01-01T00:00:00Z'));
    await adapter.save(doc);
    expect(await adapter.load(2027)).toEqual(doc);
  });

  it('lists saved years ascending, ignoring corrupt and non-numeric keys', async () => {
    await adapter.save(createDefaultDocument(2028));
    await adapter.save(createDefaultDocument(2027));
    store.setItem('yearwall:corrupt:2029:123', 'x');
    store.setItem('yearwall:doc:abc', 'x');
    store.setItem('other', 'x');
    expect(await adapter.listYears()).toEqual([2027, 2028]);
  });

  it('returns null for a missing year', async () => {
    expect(await adapter.load(2030)).toBeNull();
  });

  it('backs up invalid JSON and returns null', async () => {
    store.setItem('yearwall:doc:2027', '{not json');
    expect(await adapter.load(2027)).toBeNull();
    const keys = corruptKeys();
    expect(keys).toHaveLength(1);
    expect(store.getItem(keys[0] ?? '')).toBe('{not json');
    expect(store.getItem('yearwall:doc:2027')).toBeNull();
  });

  it('backs up valid JSON that fails parseDocument', async () => {
    store.setItem('yearwall:doc:2027', JSON.stringify({ year: 'nope' }));
    expect(await adapter.load(2027)).toBeNull();
    expect(corruptKeys()).toHaveLength(1);
  });

  it('rejects with a clear error when setItem throws', async () => {
    store.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    await expect(adapter.save(createDefaultDocument(2027))).rejects.toThrow(/saving failed/i);
  });

  it('treats a document whose year differs from its key as corrupt', async () => {
    store.setItem('yearwall:doc:2027', JSON.stringify(createDefaultDocument(2030)));
    expect(await adapter.load(2027)).toBeNull();
    expect(store.getItem('yearwall:doc:2027')).toBeNull();
    expect(corruptKeys()).toHaveLength(1);
    expect(adapter.lastLoadWasCorrupt).toBe(true);
  });

  it('reports lastLoadWasCorrupt per load call', async () => {
    store.setItem('yearwall:doc:2027', '{nope');
    await adapter.load(2027);
    expect(adapter.lastLoadWasCorrupt).toBe(true);
    await adapter.load(2027);
    expect(adapter.lastLoadWasCorrupt).toBe(false);
  });
});

describe('LocalStorageAdapter readOnly', () => {
  it('reports unreadable data without quarantining or removing it', async () => {
    const store = new MemoryStore();
    store.setItem('yearwall:doc:2026', '{not json');
    const adapter = new LocalStorageAdapter(store, { readOnly: true });
    expect(await adapter.load(2026)).toBeNull();
    expect(adapter.lastLoadWasCorrupt).toBe(true);
    expect(store.getItem('yearwall:doc:2026')).toBe('{not json');
    expect(store.length).toBe(1);
  });
});
