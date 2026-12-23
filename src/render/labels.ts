import { longestMm, monthNames, namesFit, weekdayNames, WORDS, type Lang } from '../core/locale';
import type { SizeMm } from '../core/paper';
import type { CalendarDocument } from '../model/document';
import { dayScaleOf } from '../themes/theme';
import { labelCharEm as styleLabelEm, monthCharEm, monthLabelScaleOf } from '../themes/styles';

/** The names a grid prints, already in the poster language and at the length that fits. */
export interface GridLabels {
  /** Weekday labels, Monday first: the months grid cell weekday, or the week grid header. */
  weekdays: string[];
  /** Full weekday names, for the header's tooltip. */
  weekdayTitles: string[];
  /** Month names for the month labels (the rail or label row), January first. */
  months: string[];
  /** The small month tag on the 1st of a month in a week cell: always short. */
  monthTags: string[];
  /** The months grid corner over the dates. */
  date: string;
}

/** English, short: what the renderers print when they are not told otherwise. */
export function defaultLabels(lang: Lang = 'en'): GridLabels {
  return {
    weekdays: weekdayNames(lang, 'short'),
    weekdayTitles: weekdayNames(lang, 'long'),
    months: monthNames(lang, 'short'),
    monthTags: monthNames(lang, 'short'),
    date: WORDS[lang].date,
  };
}

/**
 * Average glyph width (em, tracking included) of the style's label type: capitals are wider, condensed type narrower.
 * `cased` false is for text that ignores the label case (the months grid cell weekday).
 */
export function labelCharEm(doc: CalendarDocument, cased = true): number {
  return styleLabelEm(doc.theme.title.style, cased);
}

/** Type sizes (mm) the grid CSS uses; keep in step with components/_year-grid.css and _week-grid.css. */
export const typeMm = {
  /** `.year-grid__weekday` */
  cellWeekday: (scale: number, dayScale: number) => Math.max(2.2, 4 * scale * dayScale),
  /** `.year-grid__label--month.year-grid__label--row` */
  yearRowMonth: (scale: number, monthScale: number) => Math.max(2.4, 5 * scale) * monthScale,
  /** `.year-grid__label--month.year-grid__label--column` */
  yearColumnMonth: (scale: number, monthScale: number) => Math.max(2.2, 4 * scale) * monthScale,
  /** `.week-grid__label`, 1.5x on a month sheet */
  weekday: (scale: number, monthSheet: boolean) => Math.max(2.2, 4.2 * scale) * (monthSheet ? 1.5 : 1),
  /** `.week-grid__rail-label` */
  railMonth: (scale: number, monthScale: number) => Math.max(2.4, 5.6 * scale) * monthScale,
};

/**
 * Width (mm) the label rail needs for long names, or 0 when it does not have to grow: long month names on the rail
 * (landscape months grid, portrait weeks) and long weekday names in the landscape weeks' label column.
 */
export function railNeedMm(doc: CalendarDocument, scale: number, weeks: boolean, weeksPortrait: boolean): number {
  const { lang, months, weekdays } = doc.locale;
  const monthScale = monthLabelScaleOf(doc.theme.title.style);
  const em = labelCharEm(doc);
  const monthEm = monthCharEm(doc.theme.title.style);
  let need = 0;
  if (months === 'long' && (!weeks || weeksPortrait)) {
    const font = weeks ? typeMm.railMonth(scale, monthScale) : typeMm.yearRowMonth(scale, monthScale);
    // The year-grid row pads 3 mm on the left; the rail 2 mm each side (both at A1 scale).
    need = longestMm(monthNames(lang, 'long'), font, monthEm) + (weeks ? 4 : 3) * scale + 1;
  }
  if (weekdays === 'long' && weeks && !weeksPortrait) {
    need = Math.max(need, longestMm(weekdayNames(lang, 'long'), typeMm.weekday(scale, false), em) + 1);
  }
  return Math.ceil(need * 10) / 10;
}

/** The months grid: long weekdays in the cell when all seven fit its width, long month names when they fit their track. */
export function monthsGridLabels(doc: CalendarDocument, cell: SizeMm, labelColumnMm: number, scale: number): GridLabels {
  const { lang, months, weekdays } = doc.locale;
  const base = defaultLabels(lang);
  const monthScale = monthLabelScaleOf(doc.theme.title.style);
  const monthEm = monthCharEm(doc.theme.title.style);
  const cellBoxMm = cell.widthMm - 2 * 1.2 * scale;
  const longDays = weekdayNames(lang, 'long');
  const daysFit = namesFit(longDays, typeMm.cellWeekday(scale, dayScaleOf(doc.theme)), cellBoxMm, labelCharEm(doc, false));
  const longMonths = monthNames(lang, 'long');
  const landscape = doc.poster.orientation === 'landscape';
  const monthsFit = landscape
    ? namesFit(longMonths, typeMm.yearRowMonth(scale, monthScale), labelColumnMm - 3 * scale, monthEm)
    : namesFit(longMonths, typeMm.yearColumnMonth(scale, monthScale), cell.widthMm - 1, monthEm);
  return {
    ...base,
    weekdays: weekdays === 'long' && daysFit ? longDays : base.weekdays,
    months: months === 'long' && monthsFit ? longMonths : base.months,
  };
}

/**
 * The week grid. Short weekdays are the two-letter names (Mo Tu We, Ma Di Wo, Lu Ma Me, Mo Di Mi); long ones print where
 * all seven fit the column (portrait) or the label column (landscape), else the short names.
 */
export function weekGridLabels(
  doc: CalendarDocument,
  cell: SizeMm,
  chrome: { labelColumnMm: number; labelRowMm: number },
  scale: number,
  portrait: boolean,
  monthSheet: boolean,
): GridLabels {
  const { lang, months, weekdays } = doc.locale;
  const base = defaultLabels(lang);
  const monthScale = monthLabelScaleOf(doc.theme.title.style);
  const em = labelCharEm(doc);
  const monthEm = monthCharEm(doc.theme.title.style);
  const dayFont = typeMm.weekday(scale, monthSheet);
  const dayBox = (portrait ? cell.widthMm : chrome.labelColumnMm) - 1;
  let days = base.weekdays;
  if (weekdays === 'long') {
    const long = weekdayNames(lang, 'long');
    if (namesFit(long, dayFont, dayBox, em)) days = long;
  }
  const longMonths = monthNames(lang, 'long');
  const railFont = portrait ? typeMm.railMonth(scale, monthScale) : Math.min(typeMm.railMonth(scale, monthScale), chrome.labelRowMm * 0.62);
  const railBox = (portrait ? chrome.labelColumnMm : cell.widthMm) - 4 * scale;
  return {
    ...base,
    weekdays: days,
    months: months === 'long' && namesFit(longMonths, railFont, railBox, monthEm) ? longMonths : base.months,
  };
}
