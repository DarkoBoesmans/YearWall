import type { Orientation, Paper, SizeMm } from '../core/paper';

export const DOCUMENT_VERSION = 1;

export interface CalendarDocument {
  version: number;
  year: number;
  title: string;
  subtitle: string;
  poster: { paper: Paper; orientation: Orientation; marginMm: number };
  layout: { cell: Partial<SizeMm>; gutterMm: number };
  theme: { preset: string };
  updatedAt: string;
}

export type ParseResult = { ok: true; doc: CalendarDocument } | { ok: false; error: string };

const PAPERS: readonly Paper[] = ['A4', 'A3', 'A2', 'A1'];
const ORIENTATIONS: readonly Orientation[] = ['landscape', 'portrait'];
const MIN_YEAR = 1900;
const MAX_YEAR = 2200;

export function createDefaultDocument(year: number, now: Date = new Date()): CalendarDocument {
  return {
    version: DOCUMENT_VERSION,
    year,
    title: `${year}`,
    subtitle: 'Make it a big one.',
    poster: { paper: 'A1', orientation: 'landscape', marginMm: 15 },
    layout: { cell: {}, gutterMm: 0 },
    theme: { preset: 'soft' },
    updatedAt: now.toISOString(),
  };
}

type Obj = Record<string, unknown>;

function isObject(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Reads an optional field: undefined -> fallback, wrong type -> throws. */
function read<T>(obj: Obj, key: string, fallback: T, valid: (v: unknown) => v is T, label: string): T {
  const value = obj[key];
  if (value === undefined) return fallback;
  if (!valid(value)) throw new Error(`Invalid ${label}`);
  return value;
}

function section(obj: Obj, key: string): Obj {
  const value = obj[key];
  if (value === undefined) return {};
  if (!isObject(value)) throw new Error(`Invalid ${key}`);
  return value;
}

const isString = (v: unknown): v is string => typeof v === 'string';
const isIsoDate = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v));
const isPaper = (v: unknown): v is Paper => PAPERS.includes(v as Paper);
const isOrientation = (v: unknown): v is Orientation => ORIENTATIONS.includes(v as Orientation);

export function parseDocument(input: unknown): ParseResult {
  if (!isObject(input)) return { ok: false, error: 'Document must be an object' };
  const year = input.year;
  if (!Number.isInteger(year) || (year as number) < MIN_YEAR || (year as number) > MAX_YEAR) {
    return { ok: false, error: `Year must be an integer between ${MIN_YEAR} and ${MAX_YEAR}` };
  }
  try {
    const d = createDefaultDocument(year as number);
    const poster = section(input, 'poster');
    const layout = section(input, 'layout');
    const theme = section(input, 'theme');
    const cellIn = section(layout, 'cell');

    const cell: Partial<SizeMm> = {};
    if (isFiniteNumber(cellIn.widthMm) && cellIn.widthMm > 0) cell.widthMm = cellIn.widthMm;
    if (isFiniteNumber(cellIn.heightMm) && cellIn.heightMm > 0) cell.heightMm = cellIn.heightMm;

    const doc: CalendarDocument = {
      version: DOCUMENT_VERSION,
      year: year as number,
      title: read(input, 'title', d.title, isString, 'title'),
      subtitle: read(input, 'subtitle', d.subtitle, isString, 'subtitle'),
      poster: {
        paper: read(poster, 'paper', d.poster.paper, isPaper, 'poster.paper'),
        orientation: read(poster, 'orientation', d.poster.orientation, isOrientation, 'poster.orientation'),
        marginMm: read(poster, 'marginMm', d.poster.marginMm, isFiniteNumber, 'poster.marginMm'),
      },
      layout: {
        cell,
        gutterMm: read(layout, 'gutterMm', d.layout.gutterMm, isFiniteNumber, 'layout.gutterMm'),
      },
      theme: { preset: read(theme, 'preset', d.theme.preset, isString, 'theme.preset') },
      updatedAt: isIsoDate(input.updatedAt) ? input.updatedAt : d.updatedAt,
    };
    return { ok: true, doc };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Invalid document' };
  }
}

export function touch(doc: CalendarDocument, now: Date = new Date()): CalendarDocument {
  return { ...structuredClone(doc), updatedAt: now.toISOString() };
}
