/**
 * Sheet styles: each one designs the whole sheet (type, lines, header, blocks, legend); the theme gives the colours.
 * Everything a style sets lives here: the poster gets it as custom properties (styleVars) plus data attributes
 * (styleData) that components/_sheet-style.css reads. The stored id is `theme.title.style` (unchanged since v8).
 *
 * Each style is grounded in one of the owner's reference reels (Videos/Inspo/Calender):
 * Classic: the2027.store / bnfane_ (neutral grotesk, even grid, a solid header strip).
 * Condensed: justrachelvthings (big condensed caps month names, bold numerals).
 * Light: kaleidoscope_living (big thin lowercase month names, fine lines, lots of paper).
 * Serif: scorpiorisingmedia (serif headline, spaced caps labels, fine editorial rules).
 * Rounded: squigglylines.shop (chunky rounded numerals and caps, soft corners).
 */
export const TITLE_STYLE_IDS = ['classic', 'condensed', 'light', 'serif', 'rounded'] as const;
export type TitleStyle = (typeof TITLE_STYLE_IDS)[number];
export type TitleAlign = 'left' | 'center';

export interface TitleSettings {
  style: TitleStyle;
  align: TitleAlign;
}

type Case = 'none' | 'uppercase' | 'lowercase';

export interface StyleSpec {
  label: string;
  /**
   * Cap height of the label and numeral face, as a share of the font size: the OS/2 sCapHeight / unitsPerEm of the
   * bundled @fontsource face (tests/themes/cap-height.test.ts reads them). Classic uses system type: Liberation Sans
   * (0.688), the smallest in its stack (Helvetica 0.717, Arial 0.716).
   */
  capRatio: number;
  title: {
    family: string;
    weight: number;
    transform: Case;
    tracking: string;
    /**
     * Average glyph width in em for the title fit, measured for the bundled face (self-hosted; print, print set and PNG
     * wait for it). Styles that keep the typed case need more for capitals: see titleCharEm.
     */
    charEm: number;
  };
  /** Weekday and date-axis names, block titles and the legend. `upperEm` / `lowerEm`: widest glyph average measured for month and weekday names. */
  labels: { family: string; weight: number; case: Case; tracking: number; upperEm: number; lowerEm: number };
  /** Month names: their own weight, slant, case and size (the label track grows with `scale`). */
  months: { weight: number; italic: boolean; case: Case; tracking: number; scale: number; upperEm: number; lowerEm: number };
  /** Day numbers and the date header; `size` is the week grid day number as a share of the cell's short side. */
  numerals: { family: string; weight: number; size: number };
  /** Running text on the sheet (notes, plan, to-dos, day labels). */
  text: { family: string; weight: number };
  /** mm at A1 (scaled with the paper). Inner lines, their style and ink share; the outer frame, its style and corner radius (0: none). */
  lines: { inner: number; style: 'solid' | 'dotted'; ink: number; frame: number; frameStyle: 'solid' | 'double'; radius: number };
  /** The weekday / date header: a light ink tint on the paper, a heavy rule under it, or plain. */
  header: 'tint' | 'rule' | 'none';
  /** Block titles: an ink band, a heavy rule, spaced small caps over a fine rule, plain over a dotted line, or a pill. */
  blockHeading: 'band' | 'rule' | 'caps' | 'plain' | 'pill';
  /** Legend swatches. */
  swatch: 'square' | 'circle' | 'bar';
}

const GROTESK = "'Helvetica Neue', Helvetica, 'Liberation Sans', Arial, sans-serif";
const OSWALD = "'Oswald', 'Arial Narrow', 'Roboto Condensed', sans-serif";
const JOST = "'Jost', 'Futura', 'Century Gothic', 'Helvetica Neue', Arial, sans-serif";
const FRAUNCES = "'Fraunces', Georgia, 'Times New Roman', serif";
const FREDOKA = "'Fredoka', 'Arial Rounded MT Bold', 'Helvetica Neue', Arial, sans-serif";

/** Display fonts are self-hosted (@fontsource, imported in main.ts); each stack falls back to a similar system face. */
export const STYLES: Record<TitleStyle, StyleSpec> = {
  classic: {
    label: 'Classic',
    capRatio: 0.688,
    title: { family: GROTESK, weight: 700, transform: 'none', tracking: '-0.02em', charEm: 0.72 },
    labels: { family: GROTESK, weight: 500, case: 'uppercase', tracking: 0.06, upperEm: 0.75, lowerEm: 0.63 },
    months: { weight: 700, italic: false, case: 'uppercase', tracking: 0.04, scale: 1, upperEm: 0.75, lowerEm: 0.63 },
    numerals: { family: GROTESK, weight: 500, size: 0.28 },
    text: { family: GROTESK, weight: 400 },
    lines: { inner: 0.35, style: 'solid', ink: 0.45, frame: 0, frameStyle: 'solid', radius: 0 },
    header: 'tint',
    blockHeading: 'band',
    swatch: 'square',
  },
  condensed: {
    label: 'Condensed',
    capRatio: 0.81,
    title: { family: OSWALD, weight: 700, transform: 'uppercase', tracking: '0.01em', charEm: 0.55 },
    labels: { family: OSWALD, weight: 500, case: 'uppercase', tracking: 0.05, upperEm: 0.58, lowerEm: 0.52 },
    months: { weight: 700, italic: false, case: 'uppercase', tracking: 0.02, scale: 1.6, upperEm: 0.6, lowerEm: 0.54 },
    numerals: { family: OSWALD, weight: 700, size: 0.32 },
    text: { family: OSWALD, weight: 400 },
    lines: { inner: 0.2, style: 'solid', ink: 0.4, frame: 1.2, frameStyle: 'solid', radius: 0 },
    header: 'rule',
    blockHeading: 'rule',
    swatch: 'square',
  },
  light: {
    label: 'Light',
    capRatio: 0.7,
    title: { family: JOST, weight: 200, transform: 'lowercase', tracking: '0', charEm: 0.55 },
    labels: { family: JOST, weight: 300, case: 'lowercase', tracking: 0.03, upperEm: 0.7, lowerEm: 0.54 },
    months: { weight: 200, italic: false, case: 'lowercase', tracking: 0, scale: 1.6, upperEm: 0.7, lowerEm: 0.54 },
    numerals: { family: JOST, weight: 300, size: 0.24 },
    text: { family: JOST, weight: 300 },
    lines: { inner: 0.35, style: 'dotted', ink: 0.6, frame: 0, frameStyle: 'solid', radius: 0 },
    header: 'none',
    blockHeading: 'plain',
    swatch: 'circle',
  },
  serif: {
    label: 'Serif',
    capRatio: 0.7,
    title: { family: FRAUNCES, weight: 600, transform: 'none', tracking: '-0.01em', charEm: 0.62 },
    labels: { family: FRAUNCES, weight: 400, case: 'uppercase', tracking: 0.12, upperEm: 0.77, lowerEm: 0.62 },
    months: { weight: 400, italic: true, case: 'none', tracking: 0, scale: 1.25, upperEm: 0.72, lowerEm: 0.6 },
    numerals: { family: FRAUNCES, weight: 400, size: 0.28 },
    text: { family: FRAUNCES, weight: 400 },
    lines: { inner: 0.2, style: 'solid', ink: 0.4, frame: 1, frameStyle: 'double', radius: 0 },
    header: 'rule',
    blockHeading: 'caps',
    swatch: 'square',
  },
  rounded: {
    label: 'Rounded',
    capRatio: 0.7,
    title: { family: FREDOKA, weight: 700, transform: 'uppercase', tracking: '0.01em', charEm: 0.75 },
    labels: { family: FREDOKA, weight: 600, case: 'uppercase', tracking: 0.04, upperEm: 0.7, lowerEm: 0.6 },
    months: { weight: 700, italic: false, case: 'uppercase', tracking: 0.02, scale: 1.3, upperEm: 0.7, lowerEm: 0.6 },
    numerals: { family: FREDOKA, weight: 600, size: 0.34 },
    text: { family: FREDOKA, weight: 500 },
    lines: { inner: 0.35, style: 'solid', ink: 0.4, frame: 0.8, frameStyle: 'solid', radius: 4 },
    header: 'none',
    blockHeading: 'pill',
    swatch: 'bar',
  },
};

/** Legend swatch size (share of the line pitch) and corner radius per shape. */
const SWATCHES = {
  square: { w: 0.34, h: 0.34, radius: '0' },
  circle: { w: 0.36, h: 0.36, radius: '50%' },
  bar: { w: 0.7, h: 0.24, radius: '999px' },
} as const;

/** Width factor for text that is mostly capitals in a style that keeps the typed case. */
const CAPS_CHAR_EM = 0.72;

/**
 * Width factor (em) for fitting `text` in `style`. A style that keeps the typed case (transform none) uses 0.72 when
 * at least half the letters are capitals, since capitals run wider than its mixed-case average; otherwise the table value.
 */
export function titleCharEm(style: TitleStyle, text: string): number {
  const { transform, charEm } = STYLES[style].title;
  if (transform !== 'none') return charEm;
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  const capitals = text.match(/\p{Lu}/gu)?.length ?? 0;
  return letters > 0 && capitals * 2 >= letters ? Math.max(charEm, CAPS_CHAR_EM) : charEm;
}

/** Average glyph width (em, tracking included) of the label type; `cased` false is for text that ignores the label case. */
export function labelCharEm(style: TitleStyle, cased = true): number {
  const { case: textCase, tracking, upperEm, lowerEm } = STYLES[style].labels;
  return (cased && textCase === 'uppercase' ? upperEm : lowerEm) + tracking;
}

/** Average glyph width (em, tracking included) of the month names. */
export function monthCharEm(style: TitleStyle): number {
  const { months } = STYLES[style];
  return (months.case === 'uppercase' ? months.upperEm : months.lowerEm) + months.tracking;
}

/** Cap height (share of the font size) of the style's label and numeral face. */
export function capRatioOf(style: TitleStyle): number {
  return STYLES[style].capRatio;
}

/** Size of the month names; the label track that holds them grows with it. */
export function monthLabelScaleOf(style: TitleStyle): number {
  return STYLES[style].months.scale;
}

export function defaultTitle(): TitleSettings {
  return { style: 'classic', align: 'left' };
}

/** Missing or unknown values fall back to Classic, left. */
export function parseTitle(value: unknown): TitleSettings {
  const input = typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const style = TITLE_STYLE_IDS.find((id) => id === input['style']) ?? 'classic';
  const align: TitleAlign = input['align'] === 'center' ? 'center' : 'left';
  return { style, align };
}

const mm = (value: number): string => `${value}mm`;

/** The style's custom properties: type, lines, frame and legend swatch (mm values at A1; the CSS scales them with the paper). */
export function styleVars(style: TitleStyle): Record<string, string> {
  const s = STYLES[style];
  const swatch = SWATCHES[s.swatch];
  return {
    '--font-title': s.title.family,
    '--title-weight': String(s.title.weight),
    '--title-transform': s.title.transform,
    '--title-tracking': s.title.tracking,
    '--font-label': s.labels.family,
    '--label-weight': String(s.labels.weight),
    '--label-case': s.labels.case,
    '--label-tracking': `${s.labels.tracking}em`,
    '--month-weight': String(s.months.weight),
    '--month-style': s.months.italic ? 'italic' : 'normal',
    '--month-case': s.months.case,
    '--month-tracking': `${s.months.tracking}em`,
    '--month-label-scale': String(s.months.scale),
    '--font-numeral': s.numerals.family,
    '--numeral-weight': String(s.numerals.weight),
    '--numeral-size': String(s.numerals.size),
    '--font-text': s.text.family,
    '--text-weight': String(s.text.weight),
    '--line-base': mm(s.lines.inner),
    '--line-style': s.lines.style,
    '--line-ink': `${Math.round(s.lines.ink * 100)}%`,
    '--frame-base': mm(s.lines.frame),
    '--frame-style': s.lines.frameStyle,
    '--frame-radius-base': mm(s.lines.radius),
    '--swatch-w': String(swatch.w),
    '--swatch-h': String(swatch.h),
    '--swatch-radius': swatch.radius,
  };
}

/** The data attributes components/_sheet-style.css keys the header and block-title treatments on. */
export function styleData(style: TitleStyle): Record<string, string> {
  const s = STYLES[style];
  return { style, head: s.header, blockHead: s.blockHeading };
}

/** CSS font shorthands that load every self-hosted face a style uses (for document.fonts.load); none for Classic. */
export function styleFontQueries(style: TitleStyle): string[] {
  const s = STYLES[style];
  if (s.title.family === GROTESK) return [];
  const faces = [
    `${s.title.weight} 16px ${s.title.family}`,
    `${s.labels.weight} 16px ${s.labels.family}`,
    `${s.months.italic ? 'italic ' : ''}${s.months.weight} 16px ${s.labels.family}`,
    `${s.numerals.weight} 16px ${s.numerals.family}`,
    `${s.text.weight} 16px ${s.text.family}`,
  ];
  return [...new Set(faces)];
}
