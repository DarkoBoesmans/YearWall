import { longestMm, monthNames, namesFit, weekdayInitials, weekdayNames, WORDS, type Lang } from '../core/locale';
import type { SizeMm } from '../core/paper';
import type { CalendarDocument } from '../model/document';
import { dayScaleOf, PRESETS } from '../themes/theme';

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
export function defaultLabels(lang: Lang = 'en', weekdays: 'short' | 'initial' = 'short'): GridLabels {
  return {
    weekdays: weekdays === 'initial' ? weekdayInitials(lang) : weekdayNames(lang, 'short'),
    weekdayTitles: weekdayNames(lang, 'long'),
    months: monthNames(lang, 'short'),
    monthTags: monthNames(lang, 'short'),
    date: WORDS[lang].date,
  };
}

/**
 * Average glyph width (em, tracking included) of the preset's label type: capitals are wider, condensed type narrower.
 * `cased` false is for text that ignores the preset's text-transform (the months grid cell weekday).
 */
export function labelCharEm(doc: CalendarDocument, cased = true): number {
  const vars = PRESETS[doc.theme.preset].vars;
  const upper = cased && vars['--label-case'] === 'uppercase';
  const tracking = Number.parseFloat(vars['--label-tracking']) || 0;
  const stretch = vars['--label-stretch'] === 'condensed' ? 0.82 : 1;
  return (upper ? 0.72 : 0.6) * stretch + tracking;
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
  const monthScale = PRESETS[doc.theme.preset].monthLabelScale;
  const em = labelCharEm(doc);
  let need = 0;
  if (months === 'long' && (!weeks || weeksPortrait)) {
    const font = weeks ? typeMm.railMonth(scale, monthScale) : typeMm.yearRowMonth(scale, monthScale);
    // The year-grid row pads 3 mm on the left; the rail 2 mm each side (both at A1 scale).
    need = longestMm(monthNames(lang, 'long'), font, em) + (weeks ? 4 : 3) * scale + 1;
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
  const monthScale = PRESETS[doc.theme.preset].monthLabelScale;
  const em = labelCharEm(doc);
  const cellBoxMm = cell.widthMm - 2 * 1.2 * scale;
  const longDays = weekdayNames(lang, 'long');
  const daysFit = namesFit(longDays, typeMm.cellWeekday(scale, dayScaleOf(doc.theme)), cellBoxMm, labelCharEm(doc, false));
  const longMonths = monthNames(lang, 'long');
  const landscape = doc.poster.orientation === 'landscape';
  const monthsFit = landscape
    ? namesFit(longMonths, typeMm.yearRowMonth(scale, monthScale), labelColumnMm - 3 * scale, em)
    : namesFit(longMonths, typeMm.yearColumnMonth(scale, monthScale), cell.widthMm - 1, em);
  return {
    ...base,
    weekdays: weekdays === 'long' && daysFit ? longDays : base.weekdays,
    months: months === 'long' && monthsFit ? longMonths : base.months,
  };
}

/**
 * The week grid. Short weekdays are initials here (the header is one letter per column, as before); long ones print where
 * all seven fit the column (portrait) or the label column (landscape), else the two-letter names, else initials.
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
  const base = defaultLabels(lang, 'initial');
  const monthScale = PRESETS[doc.theme.preset].monthLabelScale;
  const em = labelCharEm(doc);
  const dayFont = typeMm.weekday(scale, monthSheet);
  const dayBox = (portrait ? cell.widthMm : chrome.labelColumnMm) - 1;
  let days = base.weekdays;
  if (weekdays === 'long') {
    const long = weekdayNames(lang, 'long');
    const short = weekdayNames(lang, 'short');
    days = namesFit(long, dayFont, dayBox, em) ? long : namesFit(short, dayFont, dayBox, em) ? short : days;
  }
  const longMonths = monthNames(lang, 'long');
  const railFont = portrait ? typeMm.railMonth(scale, monthScale) : Math.min(typeMm.railMonth(scale, monthScale), chrome.labelRowMm * 0.62);
  const railBox = (portrait ? chrome.labelColumnMm : cell.widthMm) - 4 * scale;
  return {
    ...base,
    weekdays: days,
    months: months === 'long' && namesFit(longMonths, railFont, railBox, em) ? longMonths : base.months,
  };
}
