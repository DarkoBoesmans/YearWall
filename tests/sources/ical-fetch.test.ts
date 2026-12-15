import { describe, expect, it, vi } from 'vitest';
import { fetchIcal, ICAL_BLOCKED, ICAL_TIMEOUT, ICAL_TOO_LARGE, normaliseIcalUrl, readIcalFile } from '../../src/sources/ical-fetch';
import { IcalError } from '../../src/sources/ical';

describe('normaliseIcalUrl', () => {
  it('turns webcal into https and keeps http(s)', () => {
    expect(normaliseIcalUrl('webcal://example.com/a.ics')).toBe('https://example.com/a.ics');
    expect(normaliseIcalUrl(' http://example.com/a.ics ')).toBe('http://example.com/a.ics');
    expect(normaliseIcalUrl('https://example.com/a.ics')).toBe('https://example.com/a.ics');
  });
  it('refuses other schemes and junk', () => {
    for (const bad of ['javascript:alert(1)', 'file:///etc/passwd', 'ftp://x.org/a.ics', 'nonsense', '']) {
      expect(normaliseIcalUrl(bad)).toBeNull();
    }
  });
});

describe('fetchIcal', () => {
  it('returns the body', async () => {
    const fetchFn = vi.fn(async () => new Response('BEGIN:VCALENDAR')) as unknown as typeof fetch;
    await expect(fetchIcal('https://x.org/a.ics', fetchFn)).resolves.toBe('BEGIN:VCALENDAR');
  });
  it('gives the CORS message when fetch rejects', async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    await expect(fetchIcal('https://x.org/a.ics', fetchFn)).rejects.toThrow(ICAL_BLOCKED);
    await expect(fetchIcal('https://x.org/a.ics', fetchFn)).rejects.toBeInstanceOf(IcalError);
  });
  it('gives the timeout message when the request times out, and passes a signal', async () => {
    const fetchFn = vi.fn(async () => {
      throw new DOMException('t', 'TimeoutError');
    }) as unknown as typeof fetch;
    await expect(fetchIcal('https://x.org/a.ics', fetchFn)).rejects.toThrow(ICAL_TIMEOUT);
    expect(fetchFn).toHaveBeenCalledWith('https://x.org/a.ics', { signal: expect.any(AbortSignal) });
  });
  it('gives the CORS message on a 404', async () => {
    const fetchFn = vi.fn(async () => new Response('nope', { status: 404 })) as unknown as typeof fetch;
    await expect(fetchIcal('https://x.org/a.ics', fetchFn)).rejects.toThrow(ICAL_BLOCKED);
  });
  it('refuses a 3 MB body', async () => {
    const fetchFn = vi.fn(async () => new Response('x'.repeat(3 * 1024 * 1024))) as unknown as typeof fetch;
    await expect(fetchIcal('https://x.org/a.ics', fetchFn)).rejects.toThrow(ICAL_TOO_LARGE);
  });
});

describe('readIcalFile', () => {
  it('reads a small file', async () => {
    await expect(readIcalFile(new File(['BEGIN:VCALENDAR'], 'a.ics'))).resolves.toBe('BEGIN:VCALENDAR');
  });
  it('refuses a 3 MB file', async () => {
    await expect(readIcalFile(new File(['x'.repeat(3 * 1024 * 1024)], 'a.ics'))).rejects.toThrow(ICAL_TOO_LARGE);
  });
});
