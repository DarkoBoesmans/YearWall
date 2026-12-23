import { parseBlocks, type Blocks } from '../core/blocks';
import { daysInMonth, isRealDate, type IsoDate } from '../core/dates';
import { DEFAULT_LOCALE, parseLocale, type PosterLocale } from '../core/locale';
import type { Orientation, Paper, SizeMm } from '../core/paper';
import { isValidPeriod, type Period } from '../core/period';
import { FREQS, MAX_ICAL_EVENTS, WEEKDAYS, type IcalEvent, type IcalRule, type Weekday } from '../sources/ical';
import { COMMUNITIES, type Community } from '../sources/school-holidays';
import type { TitleStyle } from '../themes/styles';
import { defaultTheme, parseTheme, type Theme, type ThemeId } from '../themes/theme';
import { emptyHabitLog, parseHabitLog, type HabitLog } from './habits';
import { defaultPlan, parsePlan, type YearPlan } from './plan';
import { parseTodos, type Todo } from './todos';

/**
 * 8: `locale` (poster language, day and month name length); older documents get English, short names. Presets became
 * colour only and the sheet style carries the type: an older Classic document gets the style closest to its preset's
 * former type (V7_PRESET_STYLE), so it keeps its look.
 */
export const DOCUMENT_VERSION = 8;

/**
 * The sheet style closest to a v7 preset's own typography (light lowercase, bold condensed caps, serif title), as the
 * bold concept that replaced it (LEGACY_STYLES in themes/styles.ts): serif → Editorial, light → Graph, condensed → Pop.
 */
const V7_PRESET_STYLE: Record<ThemeId, TitleStyle> = {
  paper: 'swiss',
  wine: 'editorial',
  forest: 'editorial',
  navy: 'editorial',
  sand: 'editorial',
  ochre: 'graph',
  blush: 'graph',
  spectrum: 'pop',
};

/**
 * v7 → v8: Classic kept the preset's own type, so map it to the nearest style; a style the user picked wins. `stored`
 * is the style id as stored (before parseTitle mapped the first-generation ids), so a v7 Classic is told apart.
 */
function migrateTheme(theme: Theme, version: unknown, stored: unknown): Theme {
  const old = !isFiniteNumber(version) || version < 8;
  if (!old || (stored !== undefined && stored !== 'classic')) return theme;
  return { ...theme, title: { ...theme.title, style: V7_PRESET_STYLE[theme.preset] } };
}

/** The style id as stored in a raw document (`theme.title.style`), or undefined. */
function storedStyle(theme: unknown): unknown {
  if (!isObject(theme) || !isObject(theme['title'])) return undefined;
  return theme['title']['style'];
}

export type GridKind = 'months' | 'weeks';
export interface Bleed { enabled: boolean; mm: number }
export const MAX_BLEED_MM = 10;

export interface Category { id: string; name: string; color: string }
/** A birthday's person; `last` is optional. */
export interface Person { first: string; last?: string }
/** `HH:MM`, 24 h. */
export const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
export type CalendarEvent =
  | { id: string; kind: 'day'; title: string; categoryId: string; date: IsoDate; time?: string; location?: string }
  | { id: string; kind: 'range'; title: string; categoryId: string; start: IsoDate; end: IsoDate; location?: string }
  /** `sinceYear` is the birth year (or the first year) when known. */
  | { id: string; kind: 'yearly'; title: string; categoryId: string; month: number; day: number; sinceYear?: number; person?: Person };
export interface IcalSource {
  id: string;
  name: string;
  categoryId: string;
  enabled: boolean;
  origin: { kind: 'url'; url: string } | { kind: 'file'; fileName: string };
  events: IcalEvent[];
  fetchedAt: string | null;
  skippedRules: number;
}
export interface Sources { publicHolidays: boolean; schoolHolidays: { enabled: boolean; community: Community }; ical: IcalSource[] }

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
  /** The language of the text the poster prints; user-typed text is never translated. */
  locale: PosterLocale;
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
    locale: { ...DEFAULT_LOCALE },
    theme: defaultTheme(),
    categories: structuredClone(DEFAULT_CATEGORIES),
    events: [],
    sources: { publicHolidays: true, schoolHolidays: { enabled: false, community: 'BE-NL' }, ical: [] },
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

/** A trimmed, non-empty string, or undefined. */
function optionalText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  return text === '' ? undefined : text;
}

function parsePerson(value: unknown): Person | undefined {
  if (!isObject(value)) return undefined;
  const first = optionalText(value.first);
  if (first === undefined) return undefined;
  const last = optionalText(value.last);
  return last === undefined ? { first } : { first, last };
}

function parseEvent(e: unknown, categoryIds: Set<string>): CalendarEvent | undefined {
  if (!isObject(e) || typeof e.id !== 'string' || e.id === '' || typeof e.title !== 'string') return undefined;
  const title = e.title.trim();
  if (title === '') return undefined;
  const categoryId = typeof e.categoryId === 'string' && categoryIds.has(e.categoryId) ? e.categoryId : FALLBACK_CATEGORY;
  const base = { id: e.id, title, categoryId };
  const location = optionalText(e.location);
  const where = location === undefined ? {} : { location };
  if (e.kind === 'day') {
    if (!isRealDate(e.date)) return undefined;
    const time = typeof e.time === 'string' && TIME_PATTERN.test(e.time) ? { time: e.time } : {};
    return { ...base, kind: 'day', date: e.date, ...time, ...where };
  }
  if (e.kind === 'range') {
    if (!isRealDate(e.start) || !isRealDate(e.end) || e.end < e.start) return undefined;
    return { ...base, kind: 'range', start: e.start, end: e.end, ...where };
  }
  if (e.kind === 'yearly') {
    const { month, day, sinceYear } = e;
    if (!Number.isInteger(month) || !Number.isInteger(day)) return undefined;
    const m = month as number;
    const d = day as number;
    if (m < 1 || m > 12 || d < 1 || d > daysInMonth(2000, m)) return undefined;
    const valid = Number.isInteger(sinceYear) && (sinceYear as number) >= MIN_YEAR && (sinceYear as number) <= MAX_YEAR;
    const person = parsePerson(e.person);
    return { ...base, kind: 'yearly', month: m, day: d, ...(valid ? { sinceYear: sinceYear as number } : {}), ...(person ? { person } : {}) };
  }
  return undefined;
}

function parseEvents(value: unknown, categories: Category[]): CalendarEvent[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set(categories.map((c) => c.id));
  return (value as unknown[]).flatMap((e) => parseEvent(e, ids) ?? []);
}

function parseIcalRule(value: unknown): IcalRule | undefined {
  if (!isObject(value) || !FREQS.includes(value.freq as IcalRule['freq'])) return undefined;
  if (!Number.isInteger(value.interval) || (value.interval as number) < 1) return undefined;
  const rule: IcalRule = { freq: value.freq as IcalRule['freq'], interval: value.interval as number };
  if (value.count !== undefined) {
    if (!Number.isInteger(value.count) || (value.count as number) < 1) return undefined;
    rule.count = value.count as number;
  }
  if (value.until !== undefined) {
    if (!isRealDate(value.until)) return undefined;
    rule.until = value.until;
  }
  if (value.byDay !== undefined) {
    if (!Array.isArray(value.byDay) || value.byDay.length === 0 || !value.byDay.every((d) => WEEKDAYS.includes(d as Weekday))) return undefined;
    rule.byDay = [...(value.byDay as Weekday[])];
  }
  if (value.byMonthDay !== undefined) {
    if (!Number.isInteger(value.byMonthDay) || (value.byMonthDay as number) < 1 || (value.byMonthDay as number) > 31) return undefined;
    rule.byMonthDay = value.byMonthDay as number;
  }
  return rule;
}

function parseIcalEvent(e: unknown): IcalEvent | undefined {
  if (!isObject(e) || typeof e.uid !== 'string' || typeof e.summary !== 'string') return undefined;
  if (!isRealDate(e.start) || !isRealDate(e.end) || e.end < e.start) return undefined;
  if (!Array.isArray(e.exdates) || !e.exdates.every((d) => isRealDate(d))) return undefined;
  const event: IcalEvent = { uid: e.uid, summary: e.summary, start: e.start, end: e.end, exdates: [...(e.exdates as IcalEvent['exdates'])] };
  if (e.rule !== undefined) {
    const rule = parseIcalRule(e.rule);
    if (!rule) return undefined;
    event.rule = rule;
  }
  return event;
}

function parseIcalOrigin(value: unknown): IcalSource['origin'] | undefined {
  if (!isObject(value)) return undefined;
  if (value.kind === 'file' && typeof value.fileName === 'string') return { kind: 'file', fileName: value.fileName };
  if (value.kind === 'url' && typeof value.url === 'string' && /^https?:\/\//i.test(value.url)) return { kind: 'url', url: value.url };
  return undefined;
}

function parseIcalSources(value: unknown, categories: Category[]): IcalSource[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set(categories.map((c) => c.id));
  const seen = new Set<string>();
  const result: IcalSource[] = [];
  for (const s of value as unknown[]) {
    if (!isObject(s) || typeof s.id !== 'string' || s.id === '' || seen.has(s.id) || !Array.isArray(s.events)) continue;
    const name = typeof s.name === 'string' ? s.name.trim() : '';
    const origin = parseIcalOrigin(s.origin);
    if (name === '' || !origin) continue;
    seen.add(s.id);
    result.push({
      id: s.id,
      name,
      categoryId: typeof s.categoryId === 'string' && ids.has(s.categoryId) ? s.categoryId : FALLBACK_CATEGORY,
      enabled: isBoolean(s.enabled) ? s.enabled : true,
      origin,
      events: (s.events as unknown[]).flatMap((e) => parseIcalEvent(e) ?? []).slice(0, MAX_ICAL_EVENTS),
      fetchedAt: isIsoDate(s.fetchedAt) ? s.fetchedAt : null,
      skippedRules: Number.isInteger(s.skippedRules) && (s.skippedRules as number) >= 0 ? (s.skippedRules as number) : 0,
    });
  }
  return result;
}

function parseSources(input: Obj, fallback: Sources, categories: Category[]): Sources {
  const sources = section(input, 'sources');
  const school = section(sources, 'schoolHolidays');
  return {
    publicHolidays: isBoolean(sources.publicHolidays) ? sources.publicHolidays : fallback.publicHolidays,
    schoolHolidays: {
      enabled: isBoolean(school.enabled) ? school.enabled : fallback.schoolHolidays.enabled,
      community: isCommunity(school.community) ? school.community : fallback.schoolHolidays.community,
    },
    ical: parseIcalSources(sources.ical, categories),
  };
}

/** Removes a category; its events fall back to 'event', which itself cannot be removed. */
export function removeCategory(doc: CalendarDocument, categoryId: string): CalendarDocument {
  if (categoryId === FALLBACK_CATEGORY) return doc;
  const copy = structuredClone(doc);
  copy.categories = copy.categories.filter((c) => c.id !== categoryId);
  copy.events = copy.events.map((e) => (e.categoryId === categoryId ? { ...e, categoryId: FALLBACK_CATEGORY } : e));
  copy.sources.ical = copy.sources.ical.map((s) => (s.categoryId === categoryId ? { ...s, categoryId: FALLBACK_CATEGORY } : s));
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
      locale: parseLocale(input.locale),
      theme: migrateTheme(parseTheme(input.theme), input.version, storedStyle(input.theme)),
      categories,
      events: parseEvents(input.events, categories),
      sources: parseSources(input, d.sources, categories),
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
