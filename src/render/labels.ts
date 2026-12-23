import { longestMm, monthNames, namesFit, weekdayNames, WORDS, type Lang } from '../core/locale';
import type { SizeMm } from '../core/paper';
import type { CalendarDocument } from '../model/document';
import { dayScaleOf } from '../themes/theme';
import { capRatioOf, labelCharEm, monthCharEm, monthLabelScaleOf } from '../themes/styles';
import { readFloorMm } from '../core/legibility';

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

/** Short names in `lang` (English by default): what the renderers print when they are not told otherwise. */
export function defaultLabels(lang: Lang = 'en'): GridLabels {
  return {
    weekdays: weekdayNames(lang, 'short'),
    weekdayTitles: weekdayNames(lang, 'long'),
    months: monthNames(lang, 'short'),
    monthTags: monthNames(lang, 'short'),
    date: WORDS[lang].date,
  };
}

/** The smallest reading type (mm) on this document's paper: 2.2 mm, or 4 mm capitals in the style's face on A2/A1 (`--read-floor`). */
export function readFloorOf(doc: CalendarDocument, scale: number): number {
  return readFloorMm(scale, capRatioOf(doc.theme.title.style));
}

/**
 * Type sizes (mm) the grid CSS uses; keep in step with components/_year-grid.css and _week-grid.css.
 * `floor` is the paper's reading floor (readFloorOf): the A1 design scaled to the paper never goes under it.
 */
export const typeMm = {
  /** `.year-grid__corner` ("Date" / "Datum") */
  corner: (scale: number, floor = 2.2) => Math.max(2.2, floor, 4 * scale),
  /** `.year-grid__weekday` */
  cellWeekday: (scale: number, dayScale: number, floor = 2.2) => Math.max(2.2, floor, 4 * scale * dayScale),
  /** `.year-grid__label--month.year-grid__label--row` */
  yearRowMonth: (scale: number, monthScale: number, floor = 2.2) => Math.max(2.4, floor, 5 * scale) * monthScale,
  /** `.year-grid__label--month.year-grid__label--column` */
  yearColumnMonth: (scale: number, monthScale: number, floor = 2.2) => Math.max(2.2, floor, 4 * scale) * monthScale,
  /** `.week-grid__label`, 1.5x on a month sheet */
  weekday: (scale: number, monthSheet: boolean, floor = 2.2) => Math.max(2.2, floor, 4.2 * scale) * (monthSheet ? 1.5 : 1),
  /** `.week-grid__rail-label` */
  railMonth: (scale: number, monthScale: number, floor = 2.2) => Math.max(2.4, floor, 5.6 * scale) * monthScale,
};

/**
 * Width (mm) the label rail needs for long names, or 0 when it does not have to grow: long month names on the rail
 * (landscape months grid, portrait weeks), long weekday names in the landscape weeks' label column, and the portrait months grid's
 * "Date" corner at the reading floor.
 */
export function railNeedMm(doc: CalendarDocument, scale: number, weeks: boolean, weeksPortrait: boolean): number {
  const { lang, months, weekdays } = doc.locale;
  const monthScale = monthLabelScaleOf(doc.theme.title.style);
  const em = labelCharEm(doc.theme.title.style);
  const monthEm = monthCharEm(doc.theme.title.style);
  const floor = readFloorOf(doc, scale);
  let need = 0;
  // Month names on the rail (landscape months grid, portrait weeks; the axis rule of poster.ts `monthAxisOf`). Long names
  // widen it; on the wall papers the reading floor makes even the short names big, so they may widen it too. The portrait
  // months grid's label column holds the dates 1 to 31, its month names sit in the column headers: it never widens.
  const monthRail = weeks ? weeksPortrait : doc.poster.orientation === 'landscape';
  if ((months === 'long' || floor > 2.2) && monthRail) {
    const font = weeks ? typeMm.railMonth(scale, monthScale, floor) : typeMm.yearRowMonth(scale, monthScale, floor);
    // The year-grid row pads 3 mm on the left; the rail 2 mm each side (both at A1 scale).
    need = longestMm(monthNames(lang, months), font, monthEm) + (weeks ? 4 : 3) * scale + 1;
  }
  // Portrait months grid: the corner word ("Datum", at the reading floor) heads the narrow date column, which holds it
  // (3 mm pad at A1 scale, 0.5 mm slack). In landscape the month rail is wider than the word on every paper.
  if (!weeks && !monthRail) need = Math.max(need, longestMm([WORDS[lang].date], typeMm.corner(scale, floor), em) + 3 * scale + 0.5);
  if (weekdays === 'long' && weeks && !weeksPortrait) {
    need = Math.max(need, longestMm(weekdayNames(lang, 'long'), typeMm.weekday(scale, false, floor), em) + 1);
  }
  return Math.ceil(need * 10) / 10;
}

/** The months grid: long weekdays in the cell when all seven fit its width, long month names when they fit their track. */
export function monthsGridLabels(doc: CalendarDocument, cell: SizeMm, labelColumnMm: number, scale: number): GridLabels {
  const { lang, months, weekdays } = doc.locale;
  const base = defaultLabels(lang);
  const monthScale = monthLabelScaleOf(doc.theme.title.style);
  const monthEm = monthCharEm(doc.theme.title.style);
  const floor = readFloorOf(doc, scale);
  const cellBoxMm = cell.widthMm - 2 * 1.2 * scale;
  const longDays = weekdayNames(lang, 'long');
  const daysFit = namesFit(longDays, typeMm.cellWeekday(scale, dayScaleOf(doc.theme), floor), cellBoxMm, labelCharEm(doc.theme.title.style, false));
  const longMonths = monthNames(lang, 'long');
  const landscape = doc.poster.orientation === 'landscape';
  const monthsFit = landscape
    ? namesFit(longMonths, typeMm.yearRowMonth(scale, monthScale, floor), labelColumnMm - 3 * scale, monthEm)
    : namesFit(longMonths, typeMm.yearColumnMonth(scale, monthScale, floor), cell.widthMm - 1, monthEm);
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
  const em = labelCharEm(doc.theme.title.style);
  const monthEm = monthCharEm(doc.theme.title.style);
  const floor = readFloorOf(doc, scale);
  const dayFont = typeMm.weekday(scale, monthSheet, floor);
  const dayBox = (portrait ? cell.widthMm : chrome.labelColumnMm) - 1;
  let days = base.weekdays;
  if (weekdays === 'long') {
    const long = weekdayNames(lang, 'long');
    if (namesFit(long, dayFont, dayBox, em)) days = long;
  }
  const longMonths = monthNames(lang, 'long');
  const railFont = portrait ? typeMm.railMonth(scale, monthScale, floor) : Math.max(floor, Math.min(typeMm.railMonth(scale, monthScale, floor), chrome.labelRowMm * 0.62));
  const railBox = (portrait ? chrome.labelColumnMm : cell.widthMm) - 4 * scale;
  return {
    ...base,
    weekdays: days,
    months: months === 'long' && namesFit(longMonths, railFont, railBox, monthEm) ? longMonths : base.months,
  };
}
