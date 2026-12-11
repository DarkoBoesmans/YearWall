import { afterEach, describe, expect, it, vi } from 'vitest';
import { newId } from '../../src/model/id';

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('newId', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('uses crypto.randomUUID when available', () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'fixed-id' });
    expect(newId()).toBe('fixed-id');
  });

  it('falls back to a v4 UUID from getRandomValues (insecure context)', () => {
    vi.stubGlobal('crypto', { getRandomValues: (a: Uint8Array) => a.fill(0xff) });
    expect(newId()).toMatch(V4);
    vi.stubGlobal('crypto', { getRandomValues: (a: Uint8Array) => a.fill(0) });
    expect(newId()).toBe('00000000-0000-4000-8000-000000000000');
  });

  it('returns unique ids on the real crypto', () => {
    expect(newId()).toMatch(V4);
    expect(newId()).not.toBe(newId());
  });
});
