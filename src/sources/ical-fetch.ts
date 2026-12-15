import { IcalError } from './ical';

export const MAX_ICAL_BYTES = 2 * 1024 * 1024;
export const ICAL_TOO_LARGE = 'This calendar is larger than 2 MB.';
export const ICAL_TIMEOUT = 'This calendar took too long to respond.';
export const FETCH_TIMEOUT_MS = 20_000;
export const ICAL_BLOCKED =
  "This calendar can't be loaded from the browser — its site blocks it. Download the .ics file and upload it instead.";

/** `webcal(s)://` becomes `https://`; only http(s) URLs pass. Anything else is null. */
export function normaliseIcalUrl(input: string): string | null {
  const trimmed = input.trim().replace(/^webcals?:/i, 'https:');
  try {
    const url = new URL(trimmed);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

const byteLength = (text: string): number => new TextEncoder().encode(text).length;

export async function fetchIcal(url: string, fetchFn: typeof fetch = fetch): Promise<string> {
  let response: Response;
  try {
    response = await fetchFn(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  } catch (error) {
    throw new IcalError(error instanceof Error && error.name === 'TimeoutError' ? ICAL_TIMEOUT : ICAL_BLOCKED);
  }
  if (!response.ok) throw new IcalError(ICAL_BLOCKED);
  const declared = Number(response.headers.get('content-length'));
  if (declared > MAX_ICAL_BYTES) throw new IcalError(ICAL_TOO_LARGE);
  let text: string;
  try {
    text = await response.text();
  } catch {
    throw new IcalError(ICAL_BLOCKED);
  }
  if (byteLength(text) > MAX_ICAL_BYTES) throw new IcalError(ICAL_TOO_LARGE);
  return text;
}

export async function readIcalFile(file: File): Promise<string> {
  if (file.size > MAX_ICAL_BYTES) throw new IcalError(ICAL_TOO_LARGE);
  const text = await file.text();
  if (byteLength(text) > MAX_ICAL_BYTES) throw new IcalError(ICAL_TOO_LARGE);
  return text;
}
