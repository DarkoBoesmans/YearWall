import { SOFA_CAP_MM, TYPE_FLOOR_MM } from '../core/legibility';
import type { SizeMm } from '../core/paper';
import { capRatioOf, DEFAULT_STYLE, TITLE_STYLE_IDS } from '../themes/styles';

export { SOFA_CAP_MM, TYPE_FLOOR_MM };

/** How sizes are shown in the wall mockup. */
export type Units = 'metric' | 'imperial';
export const UNITS_KEY = 'yearwall:ui:units';

export function parseUnits(value: unknown): Units {
  return value === 'imperial' ? 'imperial' : 'metric';
}

export function readUnits(): Units {
  try {
    return parseUnits(localStorage.getItem(UNITS_KEY));
  } catch {
    return 'metric';
  }
}

export function writeUnits(units: Units): void {
  try {
    localStorage.setItem(UNITS_KEY, units);
  } catch {
    // storage blocked: the choice lasts until the dialog closes
  }
}

/**
 * Benchmarks for a poster on a living-room wall, written on with markers.
 * Writing: a whiteboard marker needs about 10 mm between lines, a fine marker 8 mm, a pen 6 mm.
 * Reading: from the sofa (about 1.5 m) capitals and numerals need to be about 4 mm tall; nothing prints under the 2.2 mm type floor.
 */
export const MARKER_PITCH_MM = 10;
export const FINE_MARKER_PITCH_MM = 8;
export const PEN_PITCH_MM = 6;

export type Tone = 'good' | 'fair' | 'poor';
export interface Verdict {
  tone: Tone;
  text: string;
}

export function pitchVerdict(pitchMm: number): Verdict {
  if (pitchMm >= MARKER_PITCH_MM - 0.05) return { tone: 'good', text: 'Good for markers' };
  if (pitchMm >= FINE_MARKER_PITCH_MM - 0.05) return { tone: 'good', text: 'Good for a fine marker' };
  if (pitchMm >= PEN_PITCH_MM - 0.05) return { tone: 'fair', text: 'Pen only' };
  return { tone: 'poor', text: 'Too tight to write on' };
}

/** Writing in a day cell: its shorter side is the line you write on. */
export function cellVerdict(cell: SizeMm): Verdict {
  const side = Math.min(cell.widthMm, cell.heightMm);
  if (side >= MARKER_PITCH_MM - 0.05) return { tone: 'good', text: 'Good for markers' };
  if (side >= PEN_PITCH_MM - 0.05) return { tone: 'fair', text: 'Pen only' };
  return { tone: 'poor', text: 'Too small to write in' };
}

/** Cap (and numeral) height in mm: the font size times the face's cap ratio (STYLES[style].capRatio, from OS/2). */
export function capMm(fontMm: number, capRatio: number): number {
  return fontMm * capRatio;
}

/** The sofa distance, written in the chosen units (no break before the unit). */
export function sofaDistance(units: Units): string {
  return units === 'metric' ? '1.5\u00a0m' : '5\u00a0ft';
}

export function textVerdict(fontMm: number, capRatio: number, units: Units = 'metric'): Verdict {
  if (capMm(fontMm, capRatio) >= SOFA_CAP_MM - 0.02) return { tone: 'good', text: `Readable from ${sofaDistance(units)}` };
  if (fontMm >= TYPE_FLOOR_MM - 0.02) return { tone: 'fair', text: `Too small to read from ${sofaDistance(units)}` };
  return { tone: 'poor', text: 'Below the 2.2 mm print floor' };
}

const trim = (value: number, digits: number): string => String(Number(value.toFixed(digits)));

/** A small size (type, lines, cells): mm with one decimal, or inches with two. */
export function formatSmall(mm: number, units: Units): string {
  return units === 'metric' ? `${trim(mm, 1)} mm` : `${trim(mm / 25.4, 2)} in`;
}

/** A room-scale size (poster, sofa, height on the wall): cm or inches. */
export function formatLarge(mm: number, units: Units): string {
  return units === 'metric' ? `${trim(mm / 10, 1)} cm` : `${trim(mm / 25.4, 1)} in`;
}

/** `59.4 × 84.1 cm`: both sides in the same unit, written once at the end. */
export function formatSize(size: SizeMm, units: Units, format: (mm: number, units: Units) => string): string {
  return `${format(size.widthMm, units).split(' ')[0]} \u00d7 ${format(size.heightMm, units)}`;
}

/** What the poster measures, read from a rendered sheet (mm; fonts are the smallest of their kind). Missing parts stay undefined. */
export interface PosterMetrics {
  cellMm: SizeMm;
  /** Cap height share of the sheet style's label and numeral face. */
  capRatio: number;
  dateFontMm?: number;
  monthFontMm?: number;
  weekdayFontMm?: number;
  blockTitleFontMm?: number;
  legendFontMm?: number;
  pitchMm?: number;
}

export interface RealSizeRow {
  label: string;
  value: string;
  verdict?: Verdict;
}

const TEXT_ROWS = [
  ['Date numerals', 'dateFontMm'],
  ['Month names', 'monthFontMm'],
  ['Weekday names', 'weekdayFontMm'],
  ['Block titles', 'blockTitleFontMm'],
  ['Legend', 'legendFontMm'],
] as const;

export function realSizeRows(m: PosterMetrics, units: Units): RealSizeRow[] {
  const rows: RealSizeRow[] = [{ label: 'Day cell', value: formatSize(m.cellMm, units, formatSmall), verdict: cellVerdict(m.cellMm) }];
  for (const [label, key] of TEXT_ROWS) {
    const font = m[key];
    if (font === undefined) continue;
    rows.push({ label, value: `${formatSmall(capMm(font, m.capRatio), units)} tall`, verdict: textVerdict(font, m.capRatio, units) });
  }
  rows.push(
    m.pitchMm === undefined
      ? { label: 'Writing lines', value: 'No blocks on this sheet' }
      : { label: 'Writing lines', value: `${formatSmall(m.pitchMm, units)} apart`, verdict: pitchVerdict(m.pitchMm) },
  );
  return rows;
}

/** The benchmarks in a sentence, in the chosen units. */
export function benchmarkNote(units: Units): string {
  const f = (mm: number) => formatSmall(mm, units);
  return `Markers need about ${f(MARKER_PITCH_MM)} between lines (a fine marker ${f(FINE_MARKER_PITCH_MM)}, a pen ${f(PEN_PITCH_MM)}). From the sofa, about ${sofaDistance(units)} away, letters and numbers need to be about ${f(SOFA_CAP_MM)} tall.`;
}

const PX_TO_MM = 25.4 / 96;

/** Reads the real sizes from a rendered poster that is in the document (CSS mm are exact; any transform is ignored). */
export function measurePoster(poster: HTMLElement): PosterMetrics {
  const font = (selector: string): number | undefined => {
    const sizes = [...poster.querySelectorAll(selector)]
      .filter((node) => (node.textContent ?? '').trim() !== '')
      .map((node) => parseFloat(getComputedStyle(node).fontSize))
      .filter((px) => Number.isFinite(px) && px > 0);
    return sizes.length === 0 ? undefined : Math.min(...sizes) * PX_TO_MM;
  };
  // The pitch the renderer set (exact mm); without blocks there is none.
  const pitch = parseFloat(poster.querySelector<HTMLElement>('.poster__blocks')?.closest<HTMLElement>('.poster__body')?.style.getPropertyValue('--block-pitch') ?? '');
  const style = TITLE_STYLE_IDS.find((id) => id === poster.dataset['style']) ?? DEFAULT_STYLE;
  return {
    cellMm: {
      widthMm: parseFloat(poster.style.getPropertyValue('--cell-w')) || 0,
      heightMm: parseFloat(poster.style.getPropertyValue('--cell-h')) || 0,
    },
    capRatio: capRatioOf(style),
    dateFontMm: font('.year-grid__label--date, .week-grid__day'),
    monthFontMm: font('.year-grid__label--month, .week-grid__rail-label'),
    weekdayFontMm: font('.year-grid__weekday, .week-grid__label, .year-grid__corner'),
    blockTitleFontMm: font('.block__title'),
    legendFontMm: font('.legend__item'),
    pitchMm: Number.isFinite(pitch) && pitch > 0 ? pitch : undefined,
  };
}
