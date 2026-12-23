import { daysInMonth, toIsoDate, type IsoDate } from './dates';
import { MONTH_SHORT } from './grid';
import { monthName as localMonthName, monthNames, WORDS, type PosterLocale } from './locale';

export type PeriodKind = 'year' | 'half' | 'third' | 'quarter' | 'month';

export type Period =
  | { kind: 'year' }
  | { kind: 'half'; index: 1 | 2 }
  | { kind: 'third'; index: 1 | 2 | 3 }
  | { kind: 'quarter'; index: 1 | 2 | 3 | 4 }
  | { kind: 'month'; index: number };

export const PERIOD_KIND_LABELS: Record<PeriodKind, string> = {
  year: 'Year',
  half: 'Half year',
  third: 'Third of a year',
  quarter: 'Quarter',
  month: 'Month',
};

/** English month names, for the editor's options. */
export const MONTH_NAMES = monthNames('en', 'long');

/** Months per chunk for the chunked kinds. */
const CHUNK: Record<'half' | 'third' | 'quarter', number> = { half: 6, third: 4, quarter: 3 };

function monthName(month: number): string {
  return MONTH_NAMES[month - 1] ?? '';
}

function shortName(month: number): string {
  return MONTH_SHORT[month - 1] ?? '';
}

export function periodMonths(period: Period): number[] {
  if (period.kind === 'year') return Array.from({ length: 12 }, (_, i) => i + 1);
  if (period.kind === 'month') return [period.index];
  const size = CHUNK[period.kind];
  const first = (period.index - 1) * size + 1;
  return Array.from({ length: size }, (_, i) => first + i);
}

export function periodRange(year: number, period: Period): { start: IsoDate; end: IsoDate } {
  const months = periodMonths(period);
  const first = months[0] ?? 1;
  const last = months[months.length - 1] ?? 12;
  return {
    start: toIsoDate(year, first, 1),
    end: toIsoDate(year, last, daysInMonth(year, last)),
  };
}

function isInteger(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

export function isValidPeriod(value: unknown): value is Period {
  if (typeof value !== 'object' || value === null || !('kind' in value)) return false;
  const index = 'index' in value ? value.index : undefined;
  switch (value.kind) {
    case 'year':
      return true;
    case 'half':
      return isInteger(index, 1, 2);
    case 'third':
      return isInteger(index, 1, 3);
    case 'quarter':
      return isInteger(index, 1, 4);
    case 'month':
      return isInteger(index, 1, 12);
    default:
      return false;
  }
}

function rangeLabel(first: number, last: number): string {
  return `${shortName(first)} – ${shortName(last)}`;
}

export function periodOptionLabel(period: Period): string {
  if (period.kind === 'year') return 'Year';
  if (period.kind === 'month') return monthName(period.index);
  const months = periodMonths(period);
  const label = rangeLabel(months[0] ?? 1, months[months.length - 1] ?? 12);
  return period.kind === 'quarter' ? `Q${period.index} (${label})` : label;
}

/**
 * The period as the poster prints it, in the poster language: a month sheet always gives the full month name (it is a heading);
 * a range uses the chosen month length ("Jan – Mar" or "January – March"); a quarter adds its letter (Q1, K1 in Dutch, T1 in French).
 */
export function periodTitle(period: Period, locale: Pick<PosterLocale, 'lang' | 'months'>): string {
  const { lang, months: length } = locale;
  if (period.kind === 'year') return '';
  if (period.kind === 'month') return localMonthName(period.index, lang, 'long');
  const months = periodMonths(period);
  const label = `${localMonthName(months[0] ?? 1, lang, length)} – ${localMonthName(months[months.length - 1] ?? 12, lang, length)}`;
  return period.kind === 'quarter' ? `${WORDS[lang].quarter}${period.index} (${label})` : label;
}

export function periodOptions(kind: PeriodKind): Period[] {
  switch (kind) {
    case 'year':
      return [{ kind: 'year' }];
    case 'half':
      return [{ kind: 'half', index: 1 }, { kind: 'half', index: 2 }];
    case 'third':
      return [{ kind: 'third', index: 1 }, { kind: 'third', index: 2 }, { kind: 'third', index: 3 }];
    case 'quarter':
      return [
        { kind: 'quarter', index: 1 },
        { kind: 'quarter', index: 2 },
        { kind: 'quarter', index: 3 },
        { kind: 'quarter', index: 4 },
      ];
    case 'month':
      return Array.from({ length: 12 }, (_, i) => ({ kind: 'month' as const, index: i + 1 }));
  }
}
