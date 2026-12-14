import { parseBlocks, type Blocks } from '../core/blocks';
import { daysInMonth, isRealDate, type IsoDate } from '../core/dates';
import type { Orientation, Paper, SizeMm } from '../core/paper';
import { isValidPeriod, type Period } from '../core/period';
import { COMMUNITIES, type Community } from '../sources/school-holidays';
import { defaultTheme, parseTheme, type Theme } from '../themes/theme';
import { emptyHabitLog, parseHabitLog, type HabitLog } from './habits';
import { defaultPlan, parsePlan, type YearPlan } from './plan';
import { parseTodos, type Todo } from './todos';

export const DOCUMENT_VERSION = 5;

export type GridKind = 'months' | 'weeks';
export interface Bleed { enabled: boolean; mm: number }
export const MAX_BLEED_MM = 10;

export interface Category { id: string; name: string; color: string }
export type CalendarEvent =
  | { id: string; kind: 'day'; title: string; categoryId: string; date: IsoDate }
  | { id: string; kind: 'range'; title: string; categoryId: string; start: IsoDate; end: IsoDate }
  | { id: string; kind: 'yearly'; title: string; categoryId: string; month: number; day: number; sinceYear?: number };
export interface Sources { publicHolidays: boolean; schoolHolidays: { enabled: boolean; community: Community } }

export const FALLBACK_CATEGORY = 'event';
export const EVENT_COLOR = '#6A994E';
export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'birthday', name: 'Birthday', color: '#C8553D' },
  { id: 'vacation', name: 'Vacation', color: '#3A7CA5' },
  { id: FALLBACK_CATEGORY, name: 'Event', color: EVENT_COLOR },
];

export interface CalendarDocument {
  version: number;
  year: number;
  title: string;
  subtitle: string;
  poster: {
    paper: Paper;
    orientation: Orientation;
    marginMm: number;
    period: Period;
    bleed: Bleed;
    cropMarks: boolean;
  };
  layout: { cell: Partial<SizeMm>; gutterMm: number; grid: GridKind; blocks: Blocks };
  theme: Theme;
  categories: Category[];
  events: CalendarEvent[];
  sources: Sources;
  plan: YearPlan;
  habitLog: HabitLog;
  todos: Todo[];
  notes: string;
  updatedAt: string;
}

export type ParseResult = { ok: true; doc: CalendarDocument } | { ok: false; error: string };

const PAPERS: readonly Paper[] = ['A4', 'A3', 'A2', 'A1'];
const ORIENTATIONS: readonly Orientation[] = ['landscape', 'portrait'];
export const MIN_YEAR = 1900;
export const MAX_YEAR = 2200;

export function createDefaultDocument(year: number, now: Date = new Date()): CalendarDocument {
  return {
    version: DOCUMENT_VERSION,
    year,
    title: `${year}`,
    subtitle: 'Make it a big one.',
    poster: { paper: 'A1', orientation: 'landscape', marginMm: 15,
      period: { kind: 'year' },
      bleed: { enabled: false, mm: 3 },
      cropMarks: false,
    },
    layout: { cell: {}, gutterMm: 0, grid: 'months', blocks: parseBlocks(undefined) },
    theme: defaultTheme(),
    categories: structuredClone(DEFAULT_CATEGORIES),
    events: [],
    sources: { publicHolidays: true, schoolHolidays: { enabled: true, community: 'BE-NL' } },
    plan: defaultPlan(),
    habitLog: emptyHabitLog(),
    todos: [],
    notes: '',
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

const isGrid = (v: unknown): v is GridKind => v === 'months' || v === 'weeks';
const isBoolean = (v: unknown): v is boolean => typeof v === 'boolean';
const isCommunity = (v: unknown): v is Community => COMMUNITIES.includes(v as Community);

function parseBleed(value: unknown, fallback: Bleed): Bleed {
  if (!isObject(value)) return { ...fallback };
  const mm = isFiniteNumber(value.mm) ? Math.min(MAX_BLEED_MM, Math.max(0, value.mm)) : fallback.mm;
  return { enabled: isBoolean(value.enabled) ? value.enabled : fallback.enabled, mm };
}

function parseCategories(value: unknown, fallback: Category[]): Category[] {
  if (!Array.isArray(value)) return fallback;
  const seen = new Set<string>();
  const result: Category[] = [];
  for (const c of value as unknown[]) {
    if (!isObject(c) || typeof c.id !== 'string' || c.id === '' || seen.has(c.id)) continue;
    const name = typeof c.name === 'string' ? c.name.trim() : '';
    if (name === '' || typeof c.color !== 'string' || !/^#[0-9A-Fa-f]{6}$/.test(c.color)) continue;
    seen.add(c.id);
    result.push({ id: c.id, name, color: c.color });
  }
  if (!seen.has(FALLBACK_CATEGORY)) {
    const fb = DEFAULT_CATEGORIES.find((c) => c.id === FALLBACK_CATEGORY);
    if (fb) result.push({ ...fb });
  }
  return result;
}

function parseEvent(e: unknown, categoryIds: Set<string>): CalendarEvent | undefined {
  if (!isObject(e) || typeof e.id !== 'string' || e.id === '' || typeof e.title !== 'string') return undefined;
  const title = e.title.trim();
  if (title === '') return undefined;
  const categoryId = typeof e.categoryId === 'string' && categoryIds.has(e.categoryId) ? e.categoryId : FALLBACK_CATEGORY;
  const base = { id: e.id, title, categoryId };
  if (e.kind === 'day') return isRealDate(e.date) ? { ...base, kind: 'day', date: e.date } : undefined;
  if (e.kind === 'range') {
    if (!isRealDate(e.start) || !isRealDate(e.end) || e.end < e.start) return undefined;
    return { ...base, kind: 'range', start: e.start, end: e.end };
  }
  if (e.kind === 'yearly') {
    const { month, day, sinceYear } = e;
    if (!Number.isInteger(month) || !Number.isInteger(day)) return undefined;
    const m = month as number;
    const d = day as number;
    if (m < 1 || m > 12 || d < 1 || d > daysInMonth(2000, m)) return undefined;
    const valid = Number.isInteger(sinceYear) && (sinceYear as number) >= MIN_YEAR && (sinceYear as number) <= MAX_YEAR;
    return { ...base, kind: 'yearly', month: m, day: d, ...(valid ? { sinceYear: sinceYear as number } : {}) };
  }
  return undefined;
}

function parseEvents(value: unknown, categories: Category[]): CalendarEvent[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set(categories.map((c) => c.id));
  return (value as unknown[]).flatMap((e) => parseEvent(e, ids) ?? []);
}

function parseSources(input: Obj, fallback: Sources): Sources {
  const sources = section(input, 'sources');
  const school = section(sources, 'schoolHolidays');
  return {
    publicHolidays: isBoolean(sources.publicHolidays) ? sources.publicHolidays : fallback.publicHolidays,
    schoolHolidays: {
      enabled: isBoolean(school.enabled) ? school.enabled : fallback.schoolHolidays.enabled,
      community: isCommunity(school.community) ? school.community : fallback.schoolHolidays.community,
    },
  };
}

/** Removes a category; its events fall back to 'event', which itself cannot be removed. */
export function removeCategory(doc: CalendarDocument, categoryId: string): CalendarDocument {
  if (categoryId === FALLBACK_CATEGORY) return doc;
  const copy = structuredClone(doc);
  copy.categories = copy.categories.filter((c) => c.id !== categoryId);
  copy.events = copy.events.map((e) => (e.categoryId === categoryId ? { ...e, categoryId: FALLBACK_CATEGORY } : e));
  return copy;
}

/** A validated period copied field by field, so stray keys never reach the document. */
function rebuildPeriod(period: Period): Period {
  return period.kind === 'year' ? { kind: 'year' } : ({ kind: period.kind, index: period.index } as Period);
}

export function parseDocument(input: unknown): ParseResult {
  if (!isObject(input)) return { ok: false, error: 'Document must be an object' };
  if (isFiniteNumber(input.version) && input.version > DOCUMENT_VERSION) {
    return { ok: false, error: 'Document is from a newer version of YearWall' };
  }
  const year = input.year;
  if (!Number.isInteger(year) || (year as number) < MIN_YEAR || (year as number) > MAX_YEAR) {
    return { ok: false, error: `Year must be an integer between ${MIN_YEAR} and ${MAX_YEAR}` };
  }
  try {
    const d = createDefaultDocument(year as number);
    const poster = section(input, 'poster');
    const layout = section(input, 'layout');
    const cellIn = section(layout, 'cell');

    const cell: Partial<SizeMm> = {};
    if (isFiniteNumber(cellIn.widthMm) && cellIn.widthMm > 0) cell.widthMm = cellIn.widthMm;
    if (isFiniteNumber(cellIn.heightMm) && cellIn.heightMm > 0) cell.heightMm = cellIn.heightMm;

    const categories = parseCategories(input.categories, d.categories);
    const doc: CalendarDocument = {
      version: DOCUMENT_VERSION,
      year: year as number,
      title: read(input, 'title', d.title, isString, 'title'),
      subtitle: read(input, 'subtitle', d.subtitle, isString, 'subtitle'),
      poster: {
        paper: read(poster, 'paper', d.poster.paper, isPaper, 'poster.paper'),
        orientation: read(poster, 'orientation', d.poster.orientation, isOrientation, 'poster.orientation'),
        marginMm: read(poster, 'marginMm', d.poster.marginMm, isFiniteNumber, 'poster.marginMm'),
        period: isValidPeriod(poster.period) ? rebuildPeriod(poster.period) : d.poster.period,
        bleed: parseBleed(poster.bleed, d.poster.bleed),
        cropMarks: isBoolean(poster.cropMarks) ? poster.cropMarks : d.poster.cropMarks,
      },
      layout: {
        cell,
        gutterMm: read(layout, 'gutterMm', d.layout.gutterMm, isFiniteNumber, 'layout.gutterMm'),
        grid: isGrid(layout.grid) ? layout.grid : d.layout.grid,
        blocks: parseBlocks(layout.blocks),
      },
      theme: parseTheme(input.theme),
      categories,
      events: parseEvents(input.events, categories),
      sources: parseSources(input, d.sources),
      plan: parsePlan(input.plan),
      habitLog: parseHabitLog(input.habitLog),
      todos: parseTodos(input.todos),
      notes: isString(input.notes) ? input.notes : '',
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
