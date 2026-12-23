import type { PeriodKind } from './period';

const SIZES_MM = [20, 14, 10];
/** Smallest title we allow on small papers. */
const MIN_TITLE_MM = 8;
/** Conservative average glyph width in em; covers all-caps text in the display font. Sheet styles pass their own (STYLES in themes/styles.ts). */
const CHAR_EM = 0.72;
/** Share of two full lines we allow ourselves to fill (word wrap wastes space). */
const FILL = 0.9;

/**
 * Final title size (mm): the largest step that, times `titleScale`, still fits `length` characters of `charEm` in two
 * lines of `textWidthMm`. Steps scale with `scale`, never below 8 mm before the multiplier. A sheet style's `boost`
 * adds the same steps times the boost on top, so a short title ("2027") is set huge and a long one falls back to the
 * standard steps. `capMm` caps the boosted steps (never the standard ones), so a title with accented capitals keeps its
 * accents inside the top margin (see accentCapMm).
 */
export function titleSizeMm(length: number, textWidthMm: number, scale = 1, titleScale = 1, charEm = CHAR_EM, boost = 1, capMm = Infinity): number {
  const base = SIZES_MM.map((size) => Math.max(MIN_TITLE_MM, Math.round(size * scale * 10) / 10));
  const boosted = base.map((size) => Math.round(Math.min(size * boost, Math.max(capMm, size)) * 10) / 10);
  const sizes = [...new Set([...boosted, ...base])].sort((a, b) => b - a);
  const final = (size: number): number => Math.round(size * titleScale * 100) / 100;
  for (const size of sizes) {
    if (length * final(size) * charEm <= 2 * textWidthMm * FILL) return final(size);
  }
  return final(base[base.length - 1] as number);
}

/** How far accents and rings over capitals (É, Å) reach above the cap height, in em: the bundled faces reach about 0.38. */
const ACCENT_ROOM_EM = 0.4;

/**
 * The largest boosted title (mm) whose accents stay inside the top margin: the title's cap top sits on the margin, so a
 * title with marks above its letters (É, Å, Ö) is boosted at most to margin / 0.4 em. Infinity when it has none.
 */
export function accentCapMm(title: string, marginMm: number): number {
  return /\p{M}/u.test(title.normalize('NFD')) ? Math.round((marginMm / ACCENT_ROOM_EM) * 10) / 10 : Infinity;
}

/** Period label font size (mm); keep in step with `.poster__period` in components/_poster.css. */
function periodFontMm(scale: number): number {
  return Math.max(9, 26 * scale);
}

/** Width (mm) to reserve for the period label beside the title, including the gap; 0 for no label. */
export function periodLabelWidthMm(label: string, scale = 1, charEm = CHAR_EM): number {
  if (label === '') return 0;
  return Math.round((label.length * periodFontMm(scale) * charEm + 4 * scale) * 10) / 10;
}

/** Share of the title size the month name takes beside the month numeral; keep in step with `.poster__period-name`. */
const MONTH_NAME_EM = 0.5;

/**
 * Width (mm) to reserve beside the title for a month sheet's numeral ("03", at title size) and name (half the title
 * size), including the gap. Both use `charEm` per glyph. Sized from the largest title step (never below MIN_TITLE_MM),
 * so a smaller title always fits.
 */
export function monthPeriodWidthMm(name: string, scale = 1, titleScale = 1, charEm = CHAR_EM): number {
  const size = Math.max(MIN_TITLE_MM, Math.round((SIZES_MM[0] as number) * scale * 10) / 10) * titleScale;
  return Math.round((2 * size * charEm + name.length * size * MONTH_NAME_EM * charEm + 6 * scale) * 10) / 10;
}

/** Subtitle font size (mm); keep in step with `.poster__subtitle` in components/_poster.css. */
function subtitleFontMm(scale: number): number {
  return Math.max(2.4, 6 * scale);
}

/** Lines the title takes at `sizeMm` in `textWidthMm`: 1 when the conservative estimate fits one line, else 2. */
export function titleLines(length: number, sizeMm: number, textWidthMm: number, charEm = CHAR_EM): 1 | 2 {
  return length * sizeMm * charEm <= textWidthMm ? 1 : 2;
}

/**
 * Height (mm) of the period line under a centred title: the month numeral at title size, the period label at its
 * own size, nothing for a year.
 */
export function periodLineMm(kind: PeriodKind, titleMm: number, scale: number): number {
  if (kind === 'year') return 0;
  return kind === 'month' ? titleMm : periodFontMm(scale);
}

/**
 * Header height (mm) from its content: title lines at line-height 1.0, the subtitle line (1.2) and a gap of
 * `max(3mm, 6mm x scale)` below. Pass `hasSubtitle = false` for an empty subtitle. A centred title puts the period
 * on its own line under the subtitle: `periodMm` (periodLineMm) plus a gap of 2 mm x scale; keep in step with
 * `.poster--title-center` in components/_poster.css.
 */
export function headerHeightMm(sizeMm: number, lines: 1 | 2, scale: number, hasSubtitle = true, periodMm = 0): number {
  const subtitle = hasSubtitle ? subtitleFontMm(scale) * 1.2 : 0;
  const gap = Math.max(3, 6 * scale);
  const period = periodMm > 0 ? periodMm + 2 * scale : 0;
  return Math.round((lines * sizeMm + subtitle + period + gap) * 10) / 10;
}
